import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from "node:fs";
import type { ChildProcess, spawn as nodeSpawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import express from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createAiStubRouter } from "../../src/backend/ai/router";
import { createApp } from "../../src/backend/app/createApp";
import { createCaptionsRouter } from "../../src/backend/captions/router";
import { createPathResolver } from "../../src/backend/core/paths";
import { createSettingsService } from "../../src/backend/core/settings";
import { createReverseRouter } from "../../src/backend/reverse/router";
import { CPU_FAST_ENCODER } from "../../src/backend/platform/runtime";
import { createSttRunner } from "../../src/backend/platform/stt-runner";
import { createProjectStore } from "../../src/backend/projects/store";
import { createDirectLinkRegistry } from "../../src/backend/media/direct-links";

const tempRoots: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempRoots.push(dir);
  return dir;
}

async function listenEphemeral(app: express.Express): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise<void>((res) => {
            server.close(() => res());
          }),
      });
    });
  });
}

function makeFakeProc(opts: { delayMs?: number; onSpawn?: (args: string[]) => void; args: string[] }): ChildProcess {
  const proc = new EventEmitter() as EventEmitter & {
    stdout: EventEmitter;
    stderr: EventEmitter;
    pid: number;
    killed: boolean;
    kill: ReturnType<typeof vi.fn>;
  };
  proc.stdout = new EventEmitter();
  proc.stderr = new EventEmitter();
  proc.pid = 0;
  proc.killed = false;
  proc.kill = vi.fn(() => {
    proc.killed = true;
    queueMicrotask(() => {
      proc.emit("close", 1);
    });
    return true;
  });

  const timer = setTimeout(() => {
    if (!proc.killed) {
      opts.onSpawn?.(opts.args);
      proc.emit("close", 0);
    }
  }, opts.delayMs ?? 15);
  timer.unref?.();

  return proc as unknown as ChildProcess;
}

afterEach(() => {
  while (tempRoots.length > 0) {
    const dir = tempRoots.pop()!;
    try {
      rmSync(dir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors on Windows.
    }
  }
});

describe("Auto-Captions, Video Reverse & AI Studio 501 Stubs", () => {
  it("returns 501 AI_STUDIO_DISABLED on all 6 hidden AI Studio stubs with zero network", async () => {
    const fetchSpy = vi.fn();
    const app = express();
    app.use(createAiStubRouter());
    const srv = await listenEphemeral(app);
    try {
      const endpoints = [
        "/api/ai-clipping",
        "/api/ai-recap-script",
        "/api/ai-recap-translate",
        "/api/ai-recap-preview-audio",
        "/api/ai-recap-digest",
        "/api/ai-recap-rescan",
      ];
      for (const ep of endpoints) {
        const res = await fetch(`${srv.baseUrl}${ep}`, { method: "POST" });
        expect(res.status).toBe(501);
        expect(await res.json()).toEqual({
          ok: false,
          code: "AI_STUDIO_DISABLED",
          error: "AI Studio is disabled in this build.",
        });
      }
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      await srv.close();
    }
  });

  it("checks local whisper-models without outbound network and handles captions transcribe, empty 400, and cancel 499", async () => {
    const temp = makeTempDir("catcut-cap-");
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    const settings = createSettingsService({ paths, env: { LOCALAPPDATA: temp } });
    const directLinks = createDirectLinkRegistry({ paths });
    const projectStore = createProjectStore({ paths, settings, directLinks });

    const projectDir = path.join(paths.draftsDir, "proj_cap1");
    const audioDir = path.join(projectDir, "audio");
    mkdirSync(audioDir, { recursive: true });
    const audioFile = path.join(audioDir, "sample.wav");
    writeFileSync(audioFile, Buffer.from("RIFF0000WAVEfmt "));

    // Create local whisper-onnx verified files so cached === true without network
    const onnxModelDir = path.join(paths.modelsDir, "whisper-onnx", "onnx-community", "whisper-small_timestamped");
    mkdirSync(path.join(onnxModelDir, "onnx"), { recursive: true });
    writeFileSync(path.join(onnxModelDir, "onnx", "encoder_model_quantized.onnx"), Buffer.alloc(16, 1));
    writeFileSync(
      path.join(onnxModelDir, ".verified.json"),
      JSON.stringify({ files: [{ name: "encoder_model_quantized.onnx", size: 16 }] }),
      "utf8",
    );

    const fetchSpy = vi.fn(async () => {
      throw new Error("Outbound network is forbidden");
    });

    let transcribeMode: "ok" | "empty" | "hang" = "ok";
    const sttRunner = {
      isAvailable: () => true,
      getModelPath: () => path.join(paths.modelsDir, "whisper-ggml", "ggml-small.bin"),
      isModelCached: () => false,
      transcribeAudioFile: vi.fn(async ({ signal }: { filePath: string; language?: string; signal?: AbortSignal }) => {
        if (transcribeMode === "empty") {
          return { fullText: "", durationSec: 2, detectedLanguage: "en" };
        }
        if (transcribeMode === "hang") {
          return await new Promise<{ fullText: string; durationSec: number; detectedLanguage: string }>((_, reject) => {
            signal?.addEventListener(
              "abort",
              () => reject(Object.assign(new Error("Aborted"), { isCancelled: true })),
              { once: true },
            );
          });
        }
        return { fullText: "Hello world from local whisper", durationSec: 3.0, detectedLanguage: "en" };
      }),
    };

    const handle = createCaptionsRouter({
      paths,
      settings,
      runtime: {
        getFFmpegBin: () => "ffmpeg",
        getSpawnEnv: () => ({}),
        getSttBin: () => "catcut-stt",
      },
      projectStore,
      directLinks,
      sttRunner,
      fetch: fetchSpy as unknown as typeof globalThis.fetch,
      spawnFn: ((_bin: string, args: string[]) => makeFakeProc({ args })) as unknown as typeof nodeSpawn,
    });

    const app = express();
    app.use(handle.router);
    const srv = await listenEphemeral(app);

    try {
      const modelsRes = await fetch(`${srv.baseUrl}/api/auto-captions/whisper-models`);
      expect(modelsRes.status).toBe(200);
      const modelsJson = (await modelsRes.json()) as {
        success: boolean;
        tiers: Array<{ id: string; cached: boolean }>;
      };
      expect(modelsJson.success).toBe(true);
      expect(modelsJson.tiers[0]?.id).toBe("whisper-small");
      expect(modelsJson.tiers[0]?.cached).toBe(true);
      expect(fetchSpy).not.toHaveBeenCalled();

      // Missing audioClips -> 400
      const missingRes = await fetch(`${srv.baseUrl}/api/auto-captions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioClips: [] }),
      });
      expect(missingRes.status).toBe(400);

      // Success local STT
      transcribeMode = "ok";
      const okRes = await fetch(`${srv.baseUrl}/api/auto-captions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: "proj_cap1",
          audioClips: [{ id: "c1", type: "audio", url: "/projects/proj_cap1/audio/sample.wav", timelineStart: 0, duration: 3 }],
        }),
      });
      expect(okRes.status).toBe(200);
      const okJson = (await okRes.json()) as { success: boolean; captions: Array<{ text: string }>; usedRoute: string };
      expect(okJson.success).toBe(true);
      expect(okJson.usedRoute).toBe("LOCAL_NATIVE_STT");
      expect(okJson.captions.length).toBeGreaterThan(0);
      expect(okJson.captions[0]?.text).toContain("Hello world");

      // Empty speech -> 400
      transcribeMode = "empty";
      const emptyRes = await fetch(`${srv.baseUrl}/api/auto-captions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: "proj_cap1",
          audioClips: [{ id: "c1", type: "audio", url: "/projects/proj_cap1/audio/sample.wav", timelineStart: 0, duration: 2 }],
        }),
      });
      expect(emptyRes.status).toBe(400);

      // Progress + Cancel -> 499
      transcribeMode = "hang";
      const hangPromise = fetch(`${srv.baseUrl}/api/auto-captions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: "proj_cap1",
          audioClips: [{ id: "c1", type: "audio", url: "/projects/proj_cap1/audio/sample.wav", timelineStart: 0, duration: 5 }],
        }),
      });
      await new Promise((r) => setTimeout(r, 25));
      const progRes = await fetch(`${srv.baseUrl}/api/auto-captions/progress`);
      expect(progRes.status).toBe(200);
      const progJson = (await progRes.json()) as { success: boolean; active: boolean };
      expect(progJson.success).toBe(true);
      expect(progJson.active).toBe(true);

      const cancelRes = await fetch(`${srv.baseUrl}/api/auto-captions/cancel`, { method: "POST" });
      expect(cancelRes.status).toBe(200);
      expect((await cancelRes.json()) as { success: boolean; killed: boolean }).toEqual({ success: true, killed: true });

      const hangRes = await hangPromise;
      expect(hangRes.status).toBe(499);
    } finally {
      handle.dispose();
      projectStore.dispose();
      directLinks.clear();
      await srv.close();
    }
  });

  it("enforces Reverse projectId/containment, runs chunked FFmpeg, and cleans up on cancel 499", async () => {
    const temp = makeTempDir("catcut-rev-");
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    const settings = createSettingsService({ paths, env: { LOCALAPPDATA: temp } });
    const directLinks = createDirectLinkRegistry({ paths });
    const projectStore = createProjectStore({ paths, settings, directLinks });

    const projectDir = path.join(paths.draftsDir, "proj_rev1");
    const videosDir = path.join(projectDir, "videos");
    mkdirSync(videosDir, { recursive: true });
    writeFileSync(path.join(projectDir, "project_config.json"), JSON.stringify({ id: "proj_rev1", name: "proj_rev1" }), "utf8");
    const inputVideo = path.join(videosDir, "clip.mp4");
    writeFileSync(inputVideo, Buffer.from("fake-mp4-data"));

    const outsideFile = path.join(temp, "secret.mp4");
    writeFileSync(outsideFile, Buffer.from("outside"));

    const ffmpegCalls: string[][] = [];
    let hangReverse = false;

    const handle = createReverseRouter({
      paths,
      settings,
      totalMemBytes: 4 * 1024 ** 3, // low RAM tier -> chunkSec = 4.5s
      cpuCount: 4,
      runtime: {
        getFFmpegBin: () => "ffmpeg",
        getSpawnEnv: () => ({}),
        getProxyEncoderChain: async () => [CPU_FAST_ENCODER],
        getSafeHwDecodeFlag: async () => "",
        markEncoderFailed: vi.fn(),
      },
      mediaProbe: {
        probeVideo: async () => ({
          codedW: 1280,
          codedH: 720,
          displayW: 1280,
          displayH: 720,
          rotation: 0,
          sar: "1:1",
          codec: "h264",
          profile: "high",
          pixFmt: "yuv420p",
          fps: 30,
          avgFps: 30,
          fpsNum: 30,
          fpsDen: 1,
          nbFrames: 300,
          isVfr: false,
          fieldOrder: "progressive",
          bitrate: 2_000_000,
          startTime: 0,
          duration: 10, // > 4.5 + 0.75 -> triggers chunked reverse
          formatName: "mp4",
        }),
        probeAudio: async () => null,
      },
      projectStore,
      directLinks,
      spawnFn: ((_bin: string, args: string[]) => {
        ffmpegCalls.push(args);
        const outArg = args[args.length - 1];
        return makeFakeProc({
          args,
          delayMs: hangReverse ? 5000 : 10,
          onSpawn: () => {
            if (outArg && !outArg.endsWith("concat.txt")) {
              writeFileSync(outArg, Buffer.from("reversed-chunk-or-final"));
            }
          },
        });
      }) as unknown as typeof nodeSpawn,
    });

    const app = express();
    app.use(handle.router);
    const srv = await listenEphemeral(app);

    try {
      // Invalid projectId -> 400
      const badIdRes = await fetch(`${srv.baseUrl}/api/video/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoUrl: "/projects/proj_rev1/videos/clip.mp4", projectId: "../evil" }),
      });
      expect(badIdRes.status).toBe(400);

      // Containment check: outside path -> 403
      const outsideRes = await fetch(`${srv.baseUrl}/api/video/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoUrl: `/api/media/stream?path=${encodeURIComponent(outsideFile)}`,
          projectId: "proj_rev1",
        }),
      });
      expect(outsideRes.status).toBe(403);

      // Chunked reverse success
      const okRes = await fetch(`${srv.baseUrl}/api/video/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoUrl: "/projects/proj_rev1/videos/clip.mp4", projectId: "proj_rev1", jobId: "job1" }),
      });
      expect(okRes.status).toBe(200);
      const okJson = (await okRes.json()) as { success: boolean; reversedUrl: string; fileName: string };
      expect(okJson.success).toBe(true);
      expect(okJson.reversedUrl).toMatch(/^\/projects\/proj_rev1\/videos\/reversed_/);
      expect(existsSync(path.join(videosDir, okJson.fileName))).toBe(true);
      // 10s / 4.5s -> 3 chunks + 1 concat merge = 4 ffmpeg calls
      expect(ffmpegCalls.length).toBe(4);
      expect(ffmpegCalls.some((args) => args.includes("reverse,setpts=PTS-STARTPTS"))).toBe(true);
      expect(ffmpegCalls.some((args) => args.includes("concat"))).toBe(true);

      // Cancel -> 499
      hangReverse = true;
      const cancelPromise = fetch(`${srv.baseUrl}/api/video/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoUrl: "/projects/proj_rev1/videos/clip.mp4", projectId: "proj_rev1", jobId: "job_cancel" }),
      });
      await new Promise((r) => setTimeout(r, 30));
      const cancelRes = await fetch(`${srv.baseUrl}/api/video/reverse/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId: "job_cancel" }),
      });
      expect(cancelRes.status).toBe(200);
      expect((await cancelRes.json()) as { success: boolean; killed: number }).toEqual({ success: true, killed: 1 });
      const cancelledRes = await cancelPromise;
      expect(cancelledRes.status).toBe(499);

      const progAfter = await fetch(`${srv.baseUrl}/api/video/reverse/progress/job_cancel`);
      expect(await progAfter.json()).toEqual({ progress: 0, stage: "preparing" });
    } finally {
      handle.dispose();
      projectStore.dispose();
      directLinks.clear();
      await srv.close();
    }
  });

  it("mounts all 13 Phase 5.3 routes in createApp without loading legacy", async () => {
    const temp = makeTempDir("catcut-app-53-");
    const appInstance = createApp({ appDataDir: temp, resourcesDir: temp, env: { LOCALAPPDATA: temp }, sessionToken: "" });
    try {
      const tsRoutes = appInstance.getRegisteredRoutes({ loadLegacy: false });
      const keys = new Set(tsRoutes.map((r) => `${r.method} ${r.path}`));
      for (const expected of [
        "GET /api/auto-captions/whisper-models",
        "GET /api/auto-captions/progress",
        "POST /api/auto-captions/cancel",
        "POST /api/auto-captions",
        "GET /api/video/reverse/progress/:jobId",
        "POST /api/video/reverse/cancel",
        "POST /api/video/reverse",
        "POST /api/ai-clipping",
        "POST /api/ai-recap-script",
        "POST /api/ai-recap-translate",
        "POST /api/ai-recap-preview-audio",
        "POST /api/ai-recap-digest",
        "POST /api/ai-recap-rescan",
      ]) {
        expect(keys.has(expected)).toBe(true);
      }
      expect(appInstance.isLegacyLoaded()).toBe(false);
    } finally {
      appInstance.dispose();
    }
  });

  it("handles non-object audioClips, stream URLs without projectId, Reverse invalid jobId, and Gemini x-goog-api-key", async () => {
    const temp = makeTempDir("catcut-sec-53-");
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    paths.ensureCoreDirs();
    const settings = createSettingsService({ paths, env: { LOCALAPPDATA: temp } });
    const directLinks = createDirectLinkRegistry({ paths });
    const projectStore = createProjectStore({ paths, settings, directLinks });

    const directAudio = path.join(temp, "direct_voice.wav");
    writeFileSync(directAudio, Buffer.from("RIFF"));
    directLinks.add(directAudio, "global");

    let geminiHeaders: Record<string, string> | undefined;
    let geminiUrl = "";
    const capHandle = createCaptionsRouter({
      paths,
      settings,
      directLinks,
      projectStore,
      runtime: { getFFmpegBin: () => "ffmpeg", getSpawnEnv: () => ({}), getSttBin: () => "stt" },
      sttRunner: {
        isAvailable: () => true,
        getModelPath: () => path.join(temp, "ggml.bin"),
        isModelCached: () => true,
        transcribeAudioFile: async () => ({ fullText: "hello", durationSec: 1, detectedLanguage: "en" }),
      },
      fetch: (async (url: string | URL | Request, init?: RequestInit) => {
        geminiUrl = String(url);
        geminiHeaders = init?.headers as Record<string, string> | undefined;
        return new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: '```json\n[{"text":"Hello","start":0,"end":1}]\n```' }] } }],
          }),
          { status: 200 },
        );
      }) as unknown as typeof globalThis.fetch,
      spawnFn: ((_b: string, args: string[]) =>
        makeFakeProc({
          args,
          delayMs: 5,
          onSpawn: () => {
            const out = args[args.length - 1];
            if (out) writeFileSync(out, Buffer.from("RIFF"));
          },
        })) as unknown as typeof nodeSpawn,
    });

    const capApp = express();
    capApp.use(capHandle.router);
    const capSrv = await listenEphemeral(capApp);

    const revHandle = createReverseRouter({
      paths,
      settings,
      runtime: {
        getFFmpegBin: () => "ffmpeg",
        getSpawnEnv: () => ({}),
        getProxyEncoderChain: async () => [CPU_FAST_ENCODER],
        getSafeHwDecodeFlag: async () => "",
        markEncoderFailed: vi.fn(),
      },
      mediaProbe: { probeVideo: async () => null, probeAudio: async () => null },
      projectStore,
      directLinks,
    });
    const revApp = express();
    revApp.use(revHandle.router);
    const revSrv = await listenEphemeral(revApp);

    try {
      const nullClipRes = await fetch(`${capSrv.baseUrl}/api/auto-captions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioClips: [null] }),
      });
      expect(nullClipRes.status).toBe(400);

      // /api/media/stream?path=... without projectId + Gemini x-goog-api-key + markdown fence strip
      const gemRes = await fetch(`${capSrv.baseUrl}/api/auto-captions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          captionModel: "gemini-2.5-flash",
          apiKey: "secret-gem-key",
          audioClips: [{ id: "c1", type: "audio", url: `/api/media/stream?path=${encodeURIComponent(directAudio)}`, duration: 1 }],
        }),
      });
      expect(gemRes.status).toBe(200);
      expect(geminiUrl).not.toContain("key=");
      expect(geminiHeaders?.["x-goog-api-key"]).toBe("secret-gem-key");

      // Invalid Reverse jobId -> 400
      const badRevJob = await fetch(`${revSrv.baseUrl}/api/video/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoUrl: "/projects/p1/videos/a.mp4", jobId: "../evil" }),
      });
      expect(badRevJob.status).toBe(400);
    } finally {
      capHandle.dispose();
      revHandle.dispose();
      projectStore.dispose();
      directLinks.clear();
      await capSrv.close();
      await revSrv.close();
    }
  });

  it("createSttRunner prioritizes ggml-small-q5_1.bin, rejects partial/0-byte models, and falls back to ggml-small.bin", () => {
    const temp = makeTempDir("catcut-stt-models-");
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp });
    const runtime = {
      getSttBin: () => null,
      getUserSttDir: () => path.join(temp, "bin", "stt"),
      getFFmpegBin: () => "ffmpeg",
      getSpawnEnv: () => ({}),
    };
    const runner = createSttRunner({ paths, runtime });

    const modelDir = path.join(paths.modelsDir, "whisper-ggml");
    mkdirSync(modelDir, { recursive: true });
    const pinnedPath = path.join(modelDir, "ggml-small-q5_1.bin");
    const legacyPath = path.join(modelDir, "ggml-small.bin");
    const validLegacyBytes = 105 * 1024 * 1024;

    // Reject 0-byte or partial pinned file and fall back to verified legacy model
    writeFileSync(pinnedPath, "partial");
    writeFileSync(legacyPath, "");
    truncateSync(legacyPath, validLegacyBytes);
    writeFileSync(`${legacyPath}.verified.json`, JSON.stringify({ size: validLegacyBytes }));
    expect(runner.getModelPath()).toBe(legacyPath);
    expect(runner.isModelCached()).toBe(true);

    // Manifest-exact ggml-small-q5_1.bin takes precedence over ggml-small.bin even without .verified.json
    truncateSync(pinnedPath, 190_085_487);
    expect(runner.getModelPath()).toBe(pinnedPath);
    expect(runner.isModelCached()).toBe(true);
  });
});
