import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import express from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/backend/app/createApp";
import { createR2CatalogService } from "../../src/backend/catalog/r2";
import { createSealedCatalogLoader } from "../../src/backend/catalog/sealed";
import { createPathResolver } from "../../src/backend/core/paths";
import { createSettingsService } from "../../src/backend/core/settings";
import type { MediaProbeService } from "../../src/backend/media/ffprobe";
import { createRuntimeService } from "../../src/backend/platform/runtime";
import { killProcessTreeAndWait, type SttRunner } from "../../src/backend/platform/stt-runner";
import { createModelDownloadManager } from "../../src/backend/voice/download-manager";
import { createVoiceCloneRouter } from "../../src/backend/voice/voice-clone-router";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  vi.restoreAllMocks();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

async function listenEphemeral(app: import("express").Express): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Expected numeric loopback address");
  }
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections?.();
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

describe("Voice Studio & Voice Clone TS routers (Phase 5.1)", () => {
  it("makes zero outbound network requests on all GET endpoints (models/status, audio/:filename, local-sample)", async () => {
    const temp = makeTempDir("catcut-voice-get-");
    const appDataDir = path.join(temp, "appData");
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    paths.ensureCoreDirs();
    mkdirSync(paths.audioDraftsDir, { recursive: true });
    writeFileSync(path.join(paths.audioDraftsDir, "clip.mp3"), Buffer.from("ID3-AUDIO-DATA-0123456789"));

    const sampleFile = path.join(temp, "sample.wav");
    writeFileSync(sampleFile, Buffer.from("RIFF-WAV-DATA-0123456789"));

    const outboundFetchSpy = vi.fn(() => {
      throw new Error("Unexpected outbound fetch during GET");
    });

    const instance = createApp({
      paths,
      sessionToken: "tok",
      fetch: outboundFetchSpy as unknown as typeof globalThis.fetch,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1", R2_PUBLIC_DOMAIN: "https://example.invalid" },
    });
    const srv = await listenEphemeral(instance.app);
    try {
      const linkRes = await fetch(`${srv.baseUrl}/api/cloned-voices/link-sample`, {
        method: "POST",
        headers: { "x-catcut-session": "tok", "content-type": "application/json" },
        body: JSON.stringify({ filePath: sampleFile }),
      });
      expect(linkRes.status).toBe(200);
      const linked = (await linkRes.json()) as { audioUrl: string };

      const statusRes = await fetch(`${srv.baseUrl}/api/voice-studio/models/status`, {
        headers: { "x-catcut-session": "tok" },
      });
      expect(statusRes.status).toBe(200);

      const audioRes = await fetch(`${srv.baseUrl}/api/voice-studio/audio/clip.mp3`, {
        headers: { "x-catcut-session": "tok" },
      });
      expect(audioRes.status).toBe(200);

      const localRes = await fetch(`${srv.baseUrl}${linked.audioUrl}`, {
        headers: { "x-catcut-session": "tok" },
      });
      expect(localRes.status).toBe(200);

      expect(outboundFetchSpy).not.toHaveBeenCalled();
      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("validates upload-sample filenames, percent encoding, 25MB limit, Windows device names, and traversal", async () => {
    const temp = makeTempDir("catcut-voice-upload-");
    const appDataDir = path.join(temp, "appData");
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    const instance = createApp({
      paths,
      sessionToken: "tok",
      env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const srv = await listenEphemeral(instance.app);

    try {
      // Literal % in ?name= must NOT be double-decoded
      const qRes = await fetch(`${srv.baseUrl}/api/cloned-voices/upload-sample?name=${encodeURIComponent("100%clean.wav")}`, {
        method: "POST",
        headers: { "x-catcut-session": "tok", "content-type": "application/octet-stream" },
        body: Buffer.from("RIFF"),
      });
      expect(qRes.status).toBe(200);
      expect(((await qRes.json()) as { name: string }).name).toBe("100%clean.wav");

      // Valid x-file-name decoded once
      const hRes = await fetch(`${srv.baseUrl}/api/cloned-voices/upload-sample`, {
        method: "POST",
        headers: {
          "x-catcut-session": "tok",
          "x-file-name": encodeURIComponent("100%voice.mp3"),
          "content-type": "application/octet-stream",
        },
        body: Buffer.from("ID3"),
      });
      expect(hRes.status).toBe(200);
      expect(((await hRes.json()) as { name: string }).name).toBe("100%voice.mp3");

      // Malformed %ZZ in x-file-name -> 400
      const badPct = await fetch(`${srv.baseUrl}/api/cloned-voices/upload-sample`, {
        method: "POST",
        headers: { "x-catcut-session": "tok", "x-file-name": "%ZZ.wav", "content-type": "application/octet-stream" },
        body: Buffer.from("RIFF"),
      });
      expect(badPct.status).toBe(400);

      // Windows device names, trailing dot, traversal, unsupported ext -> 400
      for (const badName of ["CON.wav", "nul.mp3", "COM1.m4a", "LPT9.wav", "clip.wav.", "..\\x.wav", "a/b.wav", "bad.txt"]) {
        const res = await fetch(`${srv.baseUrl}/api/cloned-voices/upload-sample?name=${encodeURIComponent(badName)}`, {
          method: "POST",
          headers: { "x-catcut-session": "tok", "content-type": "application/octet-stream" },
          body: Buffer.from("data"),
        });
        expect(res.status, `Rejected filename ${badName}`).toBe(400);
      }

      // >25MB -> 413
      const overLimit = await fetch(`${srv.baseUrl}/api/cloned-voices/upload-sample?name=big.wav`, {
        method: "POST",
        headers: { "x-catcut-session": "tok", "content-type": "application/octet-stream" },
        body: Buffer.alloc(25 * 1024 * 1024 + 1),
      });
      expect(overLimit.status).toBe(413);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("blocks symlink and traversal unlinks in temp-sample and history/:id", async () => {
    const temp = makeTempDir("catcut-voice-symlink-");
    const appDataDir = path.join(temp, "appData");
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    paths.ensureCoreDirs();
    mkdirSync(paths.audioDraftsDir, { recursive: true });

    const outsideSecret = path.join(temp, "outside-secret.txt");
    writeFileSync(outsideSecret, "keep-me", "utf8");

    const symlinkInUploads = path.join(paths.uploadsDir, "sym_sample.wav");
    const symlinkInAudio = path.join(paths.audioDraftsDir, "sym_hist.mp3");
    let symlinksCreated = false;
    try {
      symlinkSync(outsideSecret, symlinkInUploads, "file");
      symlinkSync(outsideSecret, symlinkInAudio, "file");
      symlinksCreated = true;
    } catch {
      // Windows without Developer Mode may forbid file symlinks; traversal checks still run.
    }

    writeFileSync(
      path.join(paths.voiceStudioDir, "tts_history.json"),
      JSON.stringify([
        { id: "h_outside", filePath: outsideSecret },
        ...(symlinksCreated ? [{ id: "h_sym", filePath: symlinkInAudio }] : []),
      ]),
      "utf8",
    );

    const instance = createApp({
      paths,
      sessionToken: "tok",
      env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const srv = await listenEphemeral(instance.app);
    try {
      const travRes = await fetch(`${srv.baseUrl}/api/cloned-voices/temp-sample?audioUrl=${encodeURIComponent("/uploads/../outside-secret.txt")}`, {
        method: "DELETE",
        headers: { "x-catcut-session": "tok" },
      });
      expect(travRes.status).toBe(403);

      if (symlinksCreated) {
        const symUploadRes = await fetch(`${srv.baseUrl}/api/cloned-voices/temp-sample?audioUrl=${encodeURIComponent("/uploads/sym_sample.wav")}`, {
          method: "DELETE",
          headers: { "x-catcut-session": "tok" },
        });
        expect(symUploadRes.status).toBe(403);

        const symHistRes = await fetch(`${srv.baseUrl}/api/voice-studio/history/h_sym`, {
          method: "DELETE",
          headers: { "x-catcut-session": "tok" },
        });
        expect(symHistRes.status).toBe(200);
      }

      const outsideHistRes = await fetch(`${srv.baseUrl}/api/voice-studio/history/h_outside`, {
        method: "DELETE",
        headers: { "x-catcut-session": "tok" },
      });
      expect(outsideHistRes.status).toBe(200);
      expect(readFileSync(outsideSecret, "utf8")).toBe("keep-me");
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("handles Range 416 on zero-byte files, clamps open-ended ranges, and rejects start >= size", async () => {
    const temp = makeTempDir("catcut-voice-range-");
    const appDataDir = path.join(temp, "appData");
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    paths.ensureCoreDirs();
    mkdirSync(paths.audioDraftsDir, { recursive: true });

    writeFileSync(path.join(paths.audioDraftsDir, "empty.mp3"), Buffer.alloc(0));
    writeFileSync(path.join(paths.audioDraftsDir, "ten.mp3"), Buffer.from("0123456789"));

    const instance = createApp({
      paths,
      sessionToken: "tok",
      env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const srv = await listenEphemeral(instance.app);
    try {
      const zeroRange = await fetch(`${srv.baseUrl}/api/voice-studio/audio/empty.mp3`, {
        headers: { "x-catcut-session": "tok", range: "bytes=0-10" },
      });
      expect(zeroRange.status).toBe(416);
      expect(zeroRange.headers.get("content-range")).toBe("bytes */0");

      const clampRange = await fetch(`${srv.baseUrl}/api/voice-studio/audio/ten.mp3`, {
        headers: { "x-catcut-session": "tok", range: "bytes=0-999999999" },
      });
      expect(clampRange.status).toBe(206);
      expect(clampRange.headers.get("content-range")).toBe("bytes 0-9/10");
      expect(await clampRange.text()).toBe("0123456789");

      const oobRange = await fetch(`${srv.baseUrl}/api/voice-studio/audio/ten.mp3`, {
        headers: { "x-catcut-session": "tok", range: "bytes=10-20" },
      });
      expect(oobRange.status).toBe(416);
      expect(oobRange.headers.get("content-range")).toBe("bytes */10");
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("registers DELETE /history before :id, persists dismiss-model-prompt, and shifts existing tracks on add-to-editor", async () => {
    const temp = makeTempDir("catcut-voice-editor-");
    const appDataDir = path.join(temp, "appData");
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    paths.ensureCoreDirs();
    mkdirSync(paths.audioDraftsDir, { recursive: true });

    const audioFile = path.join(paths.audioDraftsDir, "voice_out.mp3");
    writeFileSync(audioFile, Buffer.from("ID3-TEST"));
    writeFileSync(
      path.join(paths.voiceStudioDir, "tts_history.json"),
      JSON.stringify([{ id: "hist_1", filePath: audioFile }]),
      "utf8",
    );

    const fakeProbe: Pick<MediaProbeService, "probeDuration" | "probeVideo" | "probeVideoSync" | "probeTiming" | "probeTimingSync" | "probeDimensions" | "probeAudio" | "clearCache" | "getCacheSize"> = {
      probeDuration: async () => 4.25,
      probeVideo: async () => null,
      probeVideoSync: () => null,
      probeTiming: async () => null,
      probeTimingSync: () => null,
      probeDimensions: async () => ({ width: 0, height: 0 }),
      probeAudio: async () => null,
      clearCache: () => {},
      getCacheSize: () => 0,
    };

    const instance = createApp({
      paths,
      sessionToken: "tok",
      mediaProbe: fakeProbe as MediaProbeService,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const srv = await listenEphemeral(instance.app);
    try {
      // dismiss-model-prompt
      const dismissRes = await fetch(`${srv.baseUrl}/api/voice-studio/dismiss-model-prompt`, {
        method: "POST",
        headers: { "x-catcut-session": "tok", "content-type": "application/json" },
        body: "{}",
      });
      expect(dismissRes.status).toBe(200);
      expect(await dismissRes.json()).toEqual({ success: true });

      // Existing project with audio clip at trackIndex 0 -> add-to-editor must shift it to -1
      const proj = instance.projectStore.createProject("ExistingTrackTest");
      await instance.projectStore.updateConfig(proj.id, (cfg) => {
        cfg.overlayClips = [{ id: "old_audio", type: "audio", trackIndex: 0, timelineStart: 0, duration: 2 }];
      });

      const addRes = await fetch(`${srv.baseUrl}/api/voice-studio/add-to-editor`, {
        method: "POST",
        headers: { "x-catcut-session": "tok", "content-type": "application/json" },
        body: JSON.stringify({
          mode: "existing",
          targetProjectId: proj.id,
          placeOnTimeline: true,
          item: { id: "hist_1", filePath: audioFile, durationSec: 4 },
        }),
      });
      expect(addRes.status).toBe(200);
      expect(await addRes.json()).toEqual({ success: true, projectId: proj.id, placedOnTimeline: true });
      expect(instance.directLinks.isAllowed(audioFile)).toBe(true);

      const updated = instance.projectStore.readProjectConfig(proj.id)!;
      const oldClip = (updated.overlayClips as Array<Record<string, unknown>>).find((c) => c.id === "old_audio");
      const newClip = (updated.overlayClips as Array<Record<string, unknown>>).find((c) => c.id !== "old_audio");
      expect(oldClip?.trackIndex).toBe(-1);
      expect(newClip?.trackIndex).toBe(0);

      // DELETE /api/voice-studio/history clears all history
      const clearRes = await fetch(`${srv.baseUrl}/api/voice-studio/history`, {
        method: "DELETE",
        headers: { "x-catcut-session": "tok" },
      });
      expect(clearRes.status).toBe(200);
      expect(await clearRes.json()).toEqual({ success: true, history: [] });
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("respects R2_PUBLIC_DOMAIN=off in ModelDownloadManager and restricts deleteModel to <appDataDir>/models", async () => {
    const temp = makeTempDir("catcut-voice-models-");
    const appDataDir = path.join(temp, "appData");
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    const settings = createSettingsService({ paths, env: { R2_PUBLIC_DOMAIN: "off" } });
    const fetchSpy = vi.fn(async (_input: string | URL | Request) => new Response(Buffer.from("not-a-zip"), { status: 500 }));
    const r2Catalog = createR2CatalogService({
      paths,
      settings,
      env: { R2_PUBLIC_DOMAIN: "off" },
      fetch: fetchSpy as unknown as typeof globalThis.fetch,
    });
    const mgr = createModelDownloadManager({
      paths,
      sealedCatalog: { getVoices: () => [] },
      r2Catalog,
      fetch: fetchSpy as unknown as typeof globalThis.fetch,
    });

    const vieneuDir = path.join(paths.modelsDir, "vieneu-tts-v3-turbo");
    mkdirSync(vieneuDir, { recursive: true });
    writeFileSync(path.join(vieneuDir, "weights.bin"), "ok");

    const status = mgr.getStatus();
    expect(status.models.vieneu?.downloaded).toBe(false); // second dir missing

    const del = mgr.deleteModel("vieneu");
    expect(del).toEqual({ ok: true });
    expect(() => readFileSync(path.join(vieneuDir, "weights.bin"))).toThrow();

    const dlRes = await mgr.startDownload("vieneu");
    expect(dlRes.ok).toBe(true);
    // R2 catalog was NOT hit (R2_PUBLIC_DOMAIN=off); only the fallback release URL was fetched.
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain("github.com/datnvpnp/catcut-models");
    mgr.cancelDownload("vieneu");
    mgr.dispose();
  });

  it("supports mocked generate (elevenlabs), transcribe-sample, and DELETE /api/cloned-voices/:id", async () => {
    const temp = makeTempDir("catcut-voice-gen-");
    const appDataDir = path.join(temp, "appData");
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    paths.ensureCoreDirs();
    const settings = createSettingsService({ paths, env: {} });
    settings.write({ voiceAiKeys: { elevenlabs: "el-test-key" } });

    const sampleUpload = path.join(paths.uploadsDir, "sample_1.wav");
    writeFileSync(sampleUpload, Buffer.from("RIFF"));

    const cloneFile = path.join(paths.clonedVoicesDir, "clone_1_sample.wav");
    writeFileSync(cloneFile, Buffer.from("RIFF"));
    writeFileSync(
      path.join(paths.voiceStudioDir, "cloned_voices.json"),
      JSON.stringify([{ id: "clone_1", name: "MyClone", sampleUrl: "/cloned-voices/clone_1_sample.wav" }]),
      "utf8",
    );

    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("api.elevenlabs.io")) {
        return new Response(Buffer.from("MP3-ELEVENLABS"), { status: 200 });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    });

    const mockStt: SttRunner = {
      isAvailable: () => true,
      getModelPath: () => path.join(paths.modelsDir, "whisper-ggml", "ggml-small.bin"),
      isModelCached: () => true,
      transcribeAudioFile: async () => ({
        fullText: "Xin chao CatCut",
        durationSec: 2.5,
        detectedLanguage: "vi",
      }),
    };

    const instance = createApp({
      paths,
      settings,
      sessionToken: "tok",
      sttRunner: mockStt,
      fetch: mockFetch as unknown as typeof globalThis.fetch,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const srv = await listenEphemeral(instance.app);
    try {
      const genRes = await fetch(`${srv.baseUrl}/api/voice-studio/generate`, {
        method: "POST",
        headers: { "x-catcut-session": "tok", "content-type": "application/json" },
        body: JSON.stringify({ text: "Hello world", engine: "elevenlabs", voice: "pNInz6obpgDQGcFmaJgB" }),
      });
      expect(genRes.status).toBe(200);
      const genJson = (await genRes.json()) as { success: boolean; audioUrl: string };
      expect(genJson.success).toBe(true);
      expect(genJson.audioUrl).toMatch(/^\/api\/voice-studio\/audio\//);

      const transRes = await fetch(`${srv.baseUrl}/api/cloned-voices/transcribe-sample`, {
        method: "POST",
        headers: { "x-catcut-session": "tok", "content-type": "application/json" },
        body: JSON.stringify({ audioUrl: "/uploads/sample_1.wav", language: "vi" }),
      });
      expect(transRes.status).toBe(200);
      expect(await transRes.json()).toEqual({
        transcript: "Xin chao CatCut",
        durationSec: 2.5,
        detectedLanguage: "vi",
      });

      const delCloneRes = await fetch(`${srv.baseUrl}/api/cloned-voices/clone_1`, {
        method: "DELETE",
        headers: { "x-catcut-session": "tok" },
      });
      expect(delCloneRes.status).toBe(200);
      expect(await delCloneRes.json()).toEqual({ success: true, voices: [] });
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("handles HEAD requests and rejects bytes=- / bytes=-0 with 416", async () => {
    const temp = makeTempDir("catcut-voice-head-");
    const appDataDir = path.join(temp, "appData");
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    paths.ensureCoreDirs();
    mkdirSync(paths.audioDraftsDir, { recursive: true });
    writeFileSync(path.join(paths.audioDraftsDir, "ten.mp3"), Buffer.from("0123456789"));

    const instance = createApp({ paths, sessionToken: "tok", env: { CATCUT_FORBID_LEGACY_LOAD: "1" } });
    const srv = await listenEphemeral(instance.app);
    try {
      const head200 = await fetch(`${srv.baseUrl}/api/voice-studio/audio/ten.mp3`, {
        method: "HEAD",
        headers: { "x-catcut-session": "tok" },
      });
      expect(head200.status).toBe(200);
      expect(head200.headers.get("content-length")).toBe("10");
      expect(await head200.text()).toBe("");

      const head206 = await fetch(`${srv.baseUrl}/api/voice-studio/audio/ten.mp3`, {
        method: "HEAD",
        headers: { "x-catcut-session": "tok", range: "bytes=2-5" },
      });
      expect(head206.status).toBe(206);
      expect(head206.headers.get("content-range")).toBe("bytes 2-5/10");
      expect(await head206.text()).toBe("");

      for (const badRange of ["bytes=-", "bytes=-0"]) {
        const res = await fetch(`${srv.baseUrl}/api/voice-studio/audio/ten.mp3`, {
          headers: { "x-catcut-session": "tok", range: badRange },
        });
        expect(res.status, `Range ${badRange}`).toBe(416);
        expect(res.headers.get("content-range")).toBe("bytes */10");
      }
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("enforces download-manager concurrency/cancel/dispose races, pre-extract zip-slip, and win32 PowerShell env fallback", async () => {
    const temp = makeTempDir("catcut-voice-dlrace-");
    const appDataDir = path.join(temp, "appData");
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: { LOCALAPPDATA: temp } });

    let releaseCatalog!: () => void;
    const catalogGate = new Promise<void>((resolve) => {
      releaseCatalog = resolve;
    });
    let fetchCount = 0;
    const mgr = createModelDownloadManager({
      paths,
      sealedCatalog: { getVoices: () => [] },
      r2Catalog: {
        isConfigured: () => true,
        loadCatalog: (async () => {
          await catalogGate;
          return { source: "r2" as const, data: { models: { vieneu: { downloadUrl: "https://example.invalid/v.zip" } } } };
        }) as unknown as ReturnType<typeof createR2CatalogService>["loadCatalog"],
      },
      fetch: vi.fn(async () => {
        fetchCount += 1;
        return new Response(Buffer.from("zip-bytes"), { status: 200 });
      }) as unknown as typeof globalThis.fetch,
    });

    const p1 = mgr.startDownload("vieneu");
    const p2 = mgr.startDownload("vieneu");
    expect((await p2).body.alreadyInProgress).toBe(true);
    releaseCatalog();
    await p1;
    await new Promise((r) => setTimeout(r, 20));
    expect(fetchCount).toBe(1);
    mgr.dispose();
    expect(mgr.getStatus().models.vieneu?.state).toBe("idle");

    const zipBytesHash = createHash("sha256").update("zip-bytes").digest("hex");
    // Pre-extract zip-slip & win32 PowerShell env fallback
    const mgrZip = createModelDownloadManager({
      paths,
      platform: "win32",
      sealedCatalog: { getVoices: () => [] },
      r2Catalog: { isConfigured: () => false, loadCatalog: vi.fn() as never },
      pinnedAssets: { vieneu: { size: 9, sha256: zipBytesHash } },
      fetch: vi.fn(async () => new Response(Buffer.from("zip-bytes"), { status: 200 })) as unknown as typeof globalThis.fetch,
      spawnFn: vi.fn((bin: string, args: string[], opts?: { env?: NodeJS.ProcessEnv }) => {
        const emitter = new EventEmitter() as EventEmitter & {
          pid: number;
          exitCode: number | null;
          signalCode: NodeJS.Signals | null;
          stdout: EventEmitter;
          stderr: EventEmitter;
          stdin: { destroy: () => void };
          kill: () => boolean;
        };
        emitter.pid = 1234;
        emitter.exitCode = null;
        emitter.signalCode = null;
        emitter.stdout = new EventEmitter();
        emitter.stderr = new EventEmitter();
        emitter.stdin = { destroy: () => {} };
        emitter.kill = () => true;
        queueMicrotask(() => {
          if (bin === "tar.exe" && args[0] === "-tf") {
            emitter.stdout.emit("data", Buffer.from("../evil.txt\n"));
            emitter.exitCode = 0;
            emitter.emit("close", 0);
          } else {
            expect(opts?.env?.CATCUT_ZIP).toBeTruthy();
            emitter.exitCode = 0;
            emitter.emit("close", 0);
          }
        });
        return emitter as never;
      }) as never,
    });

    await mgrZip.startDownload("vieneu");
    await new Promise((r) => setTimeout(r, 50));
    expect(String(mgrZip.getStatus().models.vieneu?.error ?? "")).toContain("Unsafe archive entry");
    mgrZip.dispose();

    // Pinned SHA-256 & size enforcement: mismatch, oversized mid-stream abort, truncated EOF, and R2 URL override
    const badHashMgr = createModelDownloadManager({
      paths,
      sealedCatalog: { getVoices: () => [] },
      r2Catalog: {
        isConfigured: () => true,
        loadCatalog: (async () => ({
          source: "r2" as const,
          data: { models: { vieneu: { downloadUrl: "https://cdn.example.invalid/vieneu.zip" } } },
        })) as never,
      },
      pinnedAssets: { vieneu: { size: 9, sha256: "a".repeat(64) } },
      fetch: vi.fn(async () => new Response(Buffer.from("zip-bytes"), { status: 200 })) as unknown as typeof globalThis.fetch,
    });
    await badHashMgr.startDownload("vieneu");
    await new Promise((r) => setTimeout(r, 50));
    expect(badHashMgr.getStatus().models.vieneu?.state).toBe("error");
    expect(String(badHashMgr.getStatus().models.vieneu?.error ?? "")).toContain("SHA-256 mismatch");
    badHashMgr.dispose();

    const oversizedMgr = createModelDownloadManager({
      paths,
      sealedCatalog: { getVoices: () => [] },
      r2Catalog: { isConfigured: () => false, loadCatalog: vi.fn() as never },
      pinnedAssets: { vieneu: { size: 4, sha256: zipBytesHash } },
      fetch: vi.fn(async () => new Response(Buffer.from("zip-bytes-too-long"), { status: 200 })) as unknown as typeof globalThis.fetch,
    });
    await oversizedMgr.startDownload("vieneu");
    await new Promise((r) => setTimeout(r, 50));
    expect(String(oversizedMgr.getStatus().models.vieneu?.error ?? "")).toContain("exceeded expected limit");
    oversizedMgr.dispose();

    const truncatedMgr = createModelDownloadManager({
      paths,
      sealedCatalog: { getVoices: () => [] },
      r2Catalog: { isConfigured: () => false, loadCatalog: vi.fn() as never },
      pinnedAssets: { vieneu: { size: 100, sha256: zipBytesHash } },
      fetch: vi.fn(async () => new Response(Buffer.from("short"), { status: 200 })) as unknown as typeof globalThis.fetch,
    });
    await truncatedMgr.startDownload("vieneu");
    await new Promise((r) => setTimeout(r, 50));
    expect(String(truncatedMgr.getStatus().models.vieneu?.error ?? "")).toContain("size mismatch");
    truncatedMgr.dispose();
  });

  it("returns immediately from killProcessTreeAndWait when proc.pid is missing (ENOENT)", async () => {
    const fakeProc = new EventEmitter() as EventEmitter & {
      pid?: number;
      exitCode: number | null;
      signalCode: NodeJS.Signals | null;
      stdin: { destroy: () => void };
      stdout: { destroy: () => void };
      stderr: { destroy: () => void };
      kill: () => boolean;
    };
    fakeProc.pid = undefined;
    fakeProc.exitCode = null;
    fakeProc.signalCode = null;
    fakeProc.stdin = { destroy: vi.fn() };
    fakeProc.stdout = { destroy: vi.fn() };
    fakeProc.stderr = { destroy: vi.fn() };
    fakeProc.kill = vi.fn(() => false);

    const start = Date.now();
    await killProcessTreeAndWait(fakeProc as never, { timeoutMs: 5_000 });
    expect(Date.now() - start).toBeLessThan(500);
    expect(fakeProc.stdin.destroy).toHaveBeenCalled();
  });

  it("guards voice-clone and voice-studio against array query params, multi-dot DOS names, ADS colons, 0 stability, and FFmpeg mp3 fallback", async () => {
    const temp = makeTempDir("catcut-voice-sec-");
    const appDataDir = path.join(temp, "appData");
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    paths.ensureCoreDirs();
    mkdirSync(paths.audioDraftsDir, { recursive: true });
    writeFileSync(path.join(paths.uploadsDir, "my%20clip.wav"), Buffer.from("RIFF"));
    writeFileSync(path.join(paths.uploadsDir, "bad_sample.mp3"), Buffer.from("ID3-MP3"));
    const modelsDir = path.join(paths.modelsDir);
    mkdirSync(path.join(modelsDir, "vieneu-tts-v3-turbo"), { recursive: true });
    mkdirSync(path.join(modelsDir, "moss-audio-tokenizer-nano-onnx"), { recursive: true });
    writeFileSync(path.join(modelsDir, "vieneu-tts-v3-turbo", "m.bin"), "1");
    writeFileSync(path.join(modelsDir, "moss-audio-tokenizer-nano-onnx", "t.bin"), "1");

    const settings = createSettingsService({ paths, env: { LOCALAPPDATA: temp } });
    settings.write({ voiceAiKeys: { elevenlabs: "el-test-key" } });

    const capturedElBodyRef: { current: Record<string, unknown> | null } = { current: null };
    const mockFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      capturedElBodyRef.current = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      return new Response(Buffer.from("MP3-EL"), { status: 200 });
    });

    const capturedSpawnEnvs: Array<NodeJS.ProcessEnv | undefined> = [];
    const failingSpawn = vi.fn((_bin: string, _args: string[], opts?: { env?: NodeJS.ProcessEnv }) => {
      capturedSpawnEnvs.push(opts?.env);
      const emitter = new EventEmitter() as EventEmitter & {
        pid: number;
        exitCode: number | null;
        signalCode: NodeJS.Signals | null;
        stdout: EventEmitter;
        stderr: EventEmitter;
        stdin: { destroy: () => void };
        kill: () => boolean;
      };
      emitter.pid = 4321;
      emitter.exitCode = null;
      emitter.signalCode = null;
      emitter.stdout = new EventEmitter();
      emitter.stderr = new EventEmitter();
      emitter.stdin = { destroy: () => {} };
      emitter.kill = () => true;
      queueMicrotask(() => {
        emitter.stderr.emit("data", Buffer.from("ffmpeg decode error"));
        emitter.exitCode = 1;
        emitter.emit("close", 1);
      });
      return emitter as never;
    });

    const instance = createApp({
      paths,
      settings,
      sessionToken: "tok",
      fetch: mockFetch as unknown as typeof globalThis.fetch,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const srv = await listenEphemeral(instance.app);
    try {
      // Array query param -> 400
      const arrName = await fetch(`${srv.baseUrl}/api/cloned-voices/upload-sample?name=a.exe&name=b.wav`, {
        method: "POST",
        headers: { "x-catcut-session": "tok", "content-type": "application/octet-stream" },
        body: Buffer.from("RIFF"),
      });
      expect(arrName.status).toBe(400);

      // Multi-dot DOS names & NTFS ADS colons -> 400
      for (const bad of ["CON.foo.wav", "CONIN$.wav", "COM¹.wav", "a.wav:$DATA"]) {
        const upRes = await fetch(`${srv.baseUrl}/api/cloned-voices/upload-sample?name=${encodeURIComponent(bad)}`, {
          method: "POST",
          headers: { "x-catcut-session": "tok", "content-type": "application/octet-stream" },
          body: Buffer.from("RIFF"),
        });
        expect(upRes.status, `upload ${bad}`).toBe(400);

        const audioRes = await fetch(`${srv.baseUrl}/api/voice-studio/audio/${encodeURIComponent(bad)}`, {
          headers: { "x-catcut-session": "tok" },
        });
        expect(audioRes.status, `audio ${bad}`).toBe(400);
      }

      // DELETE /temp-sample strips query & decodes %20
      writeFileSync(path.join(paths.uploadsDir, "my clip.wav"), Buffer.from("RIFF"));
      const delRes = await fetch(
        `${srv.baseUrl}/api/cloned-voices/temp-sample?audioUrl=${encodeURIComponent("/uploads/my%20clip.wav?t=1")}`,
        { method: "DELETE", headers: { "x-catcut-session": "tok" } },
      );
      expect(delRes.status).toBe(200);
      expect(await delRes.json()).toEqual({ success: true, deleted: true });

      // ElevenLabs stability: 0 and similarity: 0 must NOT fallback to 50/75
      const elRes = await fetch(`${srv.baseUrl}/api/voice-studio/generate`, {
        method: "POST",
        headers: { "x-catcut-session": "tok", "content-type": "application/json" },
        body: JSON.stringify({
          text: "Zero check",
          engine: "elevenlabs",
          voice: "pNInz6obpgDQGcFmaJgB",
          stability: 0,
          similarity: 0,
        }),
      });
      expect(elRes.status).toBe(200);
      expect((capturedElBodyRef.current?.voice_settings as { stability: number; similarity_boost: number } | undefined)?.stability).toBe(0);
      expect((capturedElBodyRef.current?.voice_settings as { stability: number; similarity_boost: number } | undefined)?.similarity_boost).toBe(0);
    } finally {
      await srv.close();
      instance.dispose();
    }

    // Direct router test for FFmpeg failure on .mp3 (422) vs .wav (fallback)
    const cloneApp = express();
    const runtime = createRuntimeService({ paths, env: { LOCALAPPDATA: temp } });
    const sealedCatalog = createSealedCatalogLoader({ paths });
    const r2Catalog = createR2CatalogService({ paths, settings, env: { R2_PUBLIC_DOMAIN: "off" } });
    const dlMgr = createModelDownloadManager({ paths, sealedCatalog, r2Catalog });
    cloneApp.use(
      createVoiceCloneRouter({
        paths,
        runtime,
        mediaProbe: { probeDuration: async () => 5 } as never,
        sealedCatalog,
        modelDownloadManager: dlMgr,
        sttRunner: { isAvailable: () => false, transcribeAudioFile: vi.fn() } as never,
        spawnFn: failingSpawn as never,
      }),
    );
    const cloneSrv = await listenEphemeral(cloneApp);
    try {
      const mp3Res = await fetch(`${cloneSrv.baseUrl}/api/cloned-voices`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "BadMp3", audioUrl: "/uploads/bad_sample.mp3", engineId: "vieneu" }),
      });
      expect(mp3Res.status).toBe(422);

      writeFileSync(path.join(paths.uploadsDir, "ok_sample.wav"), Buffer.from("RIFF-WAV"));
      const wavRes = await fetch(`${cloneSrv.baseUrl}/api/cloned-voices`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "OkWav", audioUrl: "/uploads/ok_sample.wav", engineId: "vieneu" }),
      });
      expect(wavRes.status).toBe(200);
    } finally {
      await cloneSrv.close();
      dlMgr.dispose();
    }
  });

  it("resolves custom modelsDir from CATCUT_MODELS_DIR and server_config.json and confines deleteModel to modelsDir", () => {
    const temp = makeTempDir("catcut-custom-models-");
    const appDataDir = path.join(temp, "app");
    const customModelsA = path.join(temp, "d-models-a");
    const customModelsB = path.join(temp, "d-models-b");
    mkdirSync(appDataDir, { recursive: true });
    mkdirSync(path.join(customModelsA, "vieneu-tts-v3-turbo"), { recursive: true });
    mkdirSync(path.join(customModelsA, "moss-audio-tokenizer-nano-onnx"), { recursive: true });
    mkdirSync(path.join(customModelsB, "vieneu-tts-v3-turbo"), { recursive: true });
    mkdirSync(path.join(customModelsB, "moss-audio-tokenizer-nano-onnx"), { recursive: true });
    writeFileSync(path.join(customModelsA, "vieneu-tts-v3-turbo", "config.json"), "{}");
    writeFileSync(path.join(customModelsA, "moss-audio-tokenizer-nano-onnx", "config.json"), "{}");
    writeFileSync(path.join(customModelsB, "vieneu-tts-v3-turbo", "config.json"), "{}");
    writeFileSync(path.join(customModelsB, "moss-audio-tokenizer-nano-onnx", "config.json"), "{}");

    writeFileSync(path.join(appDataDir, "server_config.json"), JSON.stringify({ modelsDir: customModelsB }), "utf8");
    const pathsFromConfig = createPathResolver({ appDataDir, resourcesDir: temp, homedir: temp, cwd: temp, env: {} });
    expect(pathsFromConfig.modelsDir).toBe(path.resolve(customModelsB));

    const pathsFromEnv = createPathResolver({
      appDataDir,
      resourcesDir: temp,
      homedir: temp,
      cwd: temp,
      env: { CATCUT_MODELS_DIR: customModelsA },
    });
    expect(pathsFromEnv.modelsDir).toBe(path.resolve(customModelsA));
    const runtime = createRuntimeService({ paths: pathsFromEnv, env: { LOCALAPPDATA: temp } });
    expect(runtime.getSpawnEnv().CATCUT_MODELS_DIR).toBe(path.resolve(customModelsA));

    const sealedCatalog = createSealedCatalogLoader({ paths: pathsFromEnv });
    const r2Catalog = createR2CatalogService({
      paths: pathsFromEnv,
      settings: createSettingsService({ paths: pathsFromEnv }),
      env: { R2_PUBLIC_DOMAIN: "off" },
    });
    const dlMgr = createModelDownloadManager({ paths: pathsFromEnv, sealedCatalog, r2Catalog });
    try {
      expect(dlMgr.isModelInstalled(["vieneu-tts-v3-turbo", "moss-audio-tokenizer-nano-onnx"])).toBe(true);
      expect(dlMgr.deleteModel("vieneu")).toEqual({ ok: true });
      expect(existsSync(path.join(customModelsA, "vieneu-tts-v3-turbo"))).toBe(false);
      expect(existsSync(path.join(customModelsB, "vieneu-tts-v3-turbo"))).toBe(true);
    } finally {
      dlMgr.dispose();
    }
  });
});
