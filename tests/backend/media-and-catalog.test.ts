import { EventEmitter } from "node:events";
import fs, {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import http from "node:http";
import path from "node:path";
import { Readable } from "node:stream";
import express from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTempDirManager } from "../helpers/temp-dir";
import { createApp } from "../../src/backend/app/createApp";
import { createR2CatalogService, DEFAULT_MODELS_CATALOG } from "../../src/backend/catalog/r2";
import { createCatalogRouter } from "../../src/backend/catalog/router";
import { createSealedCatalogLoader } from "../../src/backend/catalog/sealed";
import { createPathResolver } from "../../src/backend/core/paths";
import { createSettingsService } from "../../src/backend/core/settings";
import { createDirectLinkRegistry } from "../../src/backend/media/direct-links";
import {
  createMediaProbeService,
  getColorFlags,
  parseFfprobeAudioJson,
  parseFfprobeVideoJson,
} from "../../src/backend/media/ffprobe";
import {
  buildProxyFfmpegArgs,
  createProxyJobQueue,
  getProxyPreset,
  isLegacyContainerFormat,
} from "../../src/backend/media/proxy";
import { createMediaRouter } from "../../src/backend/media/router";
import { createMediaStaticRouter } from "../../src/backend/media/static-routes";
import {
  buildMediaStreamUrl,
  parseMediaStreamPath,
  resolveMediaFilePath,
} from "../../src/backend/media/url";
import type { ShellAdapter } from "../../src/backend/platform/adapters";
import {
  CPU_FAST_ENCODER,
  STANDARD_BT709_COLOR_FLAGS,
  type EncoderSpec,
} from "../../src/backend/platform/runtime";

const { makeTempDir, cleanupTempDirs } = createTempDirManager("catcut-media-");

async function listenEphemeral(app: express.Express): Promise<{ baseUrl: string; close: () => Promise<void> }> {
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

afterEach(() => {
  cleanupTempDirs();
});

describe("media/url", () => {
  it("parses and builds /api/media/stream?path= URLs and resolves project/direct media", () => {
    const temp = makeTempDir();
    const file = path.join(temp, "clip 1.mp4");
    writeFileSync(file, "video");

    const streamUrl = buildMediaStreamUrl(file);
    expect(streamUrl).toBe(`/api/media/stream?path=${encodeURIComponent(file)}`);
    expect(parseMediaStreamPath(`http://127.0.0.1:6500${streamUrl}&t=1`)).toBe(path.resolve(file));
    expect(parseMediaStreamPath(`${streamUrl}#t=10`)).toBe(path.resolve(file));
    expect(parseMediaStreamPath(`${streamUrl}&t=1#t=10`)).toBe(path.resolve(file));
    expect(parseMediaStreamPath(`/api/other?path=${encodeURIComponent(file)}`)).toBeNull();
    expect(parseMediaStreamPath(`/api/media/stream-other?path=${encodeURIComponent(file)}`)).toBeNull();
    expect(parseMediaStreamPath("/api/media/stream?path=bad%00.mp4")).toBeNull();
    expect(parseMediaStreamPath("/api/media/stream")).toBeNull();
    expect(parseMediaStreamPath("/api/media/stream?path=%E0%A4%A")).toBeNull();

    expect(resolveMediaFilePath(streamUrl)).toBe(path.resolve(file));
    expect(
      resolveMediaFilePath(
        { assetId: "a1" },
        [{ id: "a1", isDirectLink: true, filePath: file }],
      ),
    ).toBe(path.resolve(file));
    expect(
      resolveMediaFilePath(
        { url: "/projects/proj1/videos/clip%201.mp4" },
        [],
        {
          projectId: "proj1",
          resolveProjectDir: () => {
            const p = path.join(temp, "proj1");
            mkdirSync(path.join(p, "videos"), { recursive: true });
            const target = path.join(p, "videos", "clip 1.mp4");
            writeFileSync(target, "v");
            return p;
          },
        },
      ),
    ).toBe(path.join(temp, "proj1", "videos", "clip 1.mp4"));
  });
});

describe("media/ffprobe", () => {
  it("parses rotation, side_data Display Matrix, VFR, HDR color flags, and audio metadata", () => {
    const rotatedTag = parseFfprobeVideoJson(
      JSON.stringify({
        streams: [
          {
            width: 1920,
            height: 1080,
            tags: { rotate: "90" },
            r_frame_rate: "60/1",
            avg_frame_rate: "30/1",
            duration: "4.5",
            codec_name: "H264",
            profile: "High",
            pix_fmt: "yuv420p",
          },
        ],
        format: { format_name: "mov,mp4,m4a", bit_rate: "5000000" },
      }),
      "rotated.mp4",
    );
    expect(rotatedTag).toMatchObject({
      codedW: 1920,
      codedH: 1080,
      displayW: 1080,
      displayH: 1920,
      rotation: 90,
      fps: 60,
      avgFps: 30,
      fpsNum: 60,
      fpsDen: 1,
      nbFrames: 270,
      isVfr: true,
      codec: "h264",
      duration: 4.5,
      bitrate: 5000000,
    });

    const rotatedSideData = parseFfprobeVideoJson(
      JSON.stringify({
        streams: [
          {
            width: 1280,
            height: 720,
            side_data_list: [{ side_data_type: "Display Matrix", rotation: -90 }],
            r_frame_rate: "30000/1001",
            avg_frame_rate: "30000/1001",
            duration: "2",
            nb_frames: "60",
            color_space: "bt2020nc",
            color_transfer: "smpte2084",
          },
        ],
        format: { format_name: "mp4" },
      }),
      "hdr.mp4",
    );
    expect(rotatedSideData).toMatchObject({
      displayW: 720,
      displayH: 1280,
      rotation: -90,
      isVfr: false,
      nbFrames: 60,
    });
    expect(getColorFlags(rotatedSideData)).toBe("");
    expect(getColorFlags(rotatedTag)).toBe(STANDARD_BT709_COLOR_FLAGS);

    expect(
      parseFfprobeAudioJson(
        JSON.stringify({
          streams: [{ codec_name: "AAC", profile: "LC", channels: 2, sample_rate: "48000" }],
        }),
      ),
    ).toEqual({ codec: "aac", profile: "LC", channels: 2, sampleRate: 48000 });
  });

  it("caches by path:mtime:size, dedupes in-flight async probes, and uses execFile without shell interpolation", async () => {
    const temp = makeTempDir();
    const trickyPath = path.join(temp, "clip; echo PWNED.mp4");
    writeFileSync(trickyPath, "1234");

    const calls: Array<{ file: string; args: readonly string[] }> = [];
    const execFileFn = vi.fn(
      (
        file: string,
        args: readonly string[],
        _opts: unknown,
        cb: (err: Error | null, stdout: string, stderr: string) => void,
      ) => {
        calls.push({ file, args });
        setTimeout(() => {
          const isAudio = args.includes("a:0");
          const isDuration = args.includes("format=duration");
          if (isDuration) {
            cb(null, "12.34\n", "");
          } else if (isAudio) {
            cb(
              null,
              JSON.stringify({ streams: [{ codec_name: "aac", profile: "LC", channels: 2, sample_rate: "44100" }] }),
              "",
            );
          } else {
            cb(
              null,
              JSON.stringify({
                streams: [
                  {
                    width: 640,
                    height: 360,
                    r_frame_rate: "30/1",
                    avg_frame_rate: "30/1",
                    duration: "12.34",
                    codec_name: "h264",
                  },
                ],
                format: { format_name: "mp4" },
              }),
              "",
            );
          }
        }, 10);
      },
    );

    const probe = createMediaProbeService({
      runtime: {
        getFFprobeBin: () => "ffprobe-bin",
        getSpawnEnv: () => ({}),
      },
      execFile: execFileFn as unknown as typeof import("node:child_process").execFile,
    });

    const [p1, p2] = await Promise.all([probe.probeVideo(trickyPath), probe.probeVideo(trickyPath)]);
    expect(p1).toEqual(p2);
    expect(p1?.codedW).toBe(640);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.file).toBe("ffprobe-bin");
    expect(calls[0]?.args[calls[0].args.length - 1]).toBe(trickyPath);
    expect(probe.getCacheSize()).toBe(1);

    // Same file/mtime/size hits cache.
    const p3 = await probe.probeVideo(trickyPath);
    expect(p3?.codedH).toBe(360);
    expect(calls).toHaveLength(1);

    // Mutating size + mtime busts cache key.
    writeFileSync(trickyPath, "123456789");
    const bumped = new Date(Date.now() + 5_000);
    utimesSync(trickyPath, bumped, bumped);
    await probe.probeVideo(trickyPath);
    expect(calls).toHaveLength(2);
    expect(probe.getCacheSize()).toBe(2);

    expect(await probe.probeAudio(trickyPath)).toEqual({
      codec: "aac",
      profile: "LC",
      channels: 2,
      sampleRate: 44100,
    });
    expect(await probe.probeDuration(trickyPath)).toBe(12.34);

    probe.clearCache();
    expect(probe.getCacheSize()).toBe(0);
  });
});

describe("media/direct-links", () => {
  it("refcounts add/remove/syncProject/removeProject, handles Windows case-insensitivity, and rebuilds from disk", () => {
    const temp = makeTempDir();
    const draftsDir = path.join(temp, "Projects");
    const projA = path.join(draftsDir, "projA");
    const projB = path.join(draftsDir, "projB");
    const externalA = path.join(temp, "External Media", "VideoA.mp4");
    const externalB = path.join(temp, "External Media", "VideoB.mp4");
    mkdirSync(projA, { recursive: true });
    mkdirSync(projB, { recursive: true });
    mkdirSync(path.dirname(externalA), { recursive: true });
    writeFileSync(externalA, "a");
    writeFileSync(externalB, "b");

    writeFileSync(
      path.join(projA, "project_config.json"),
      JSON.stringify({ id: "projA", mediaAssets: [{ id: "m1", filePath: externalA }] }),
    );
    writeFileSync(
      path.join(projB, "project_config.json"),
      JSON.stringify({ id: "projB", mediaAssets: [{ id: "m2", filePath: externalA }, { id: "m3", filePath: externalB }] }),
    );

    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp });
    const registry = createDirectLinkRegistry({ paths, platform: "win32" });

    registry.rebuildFromDisk([draftsDir]);
    expect(registry.size).toBe(2);
    expect(registry.isAllowed(externalA.toUpperCase())).toBe(true);
    expect(registry.isAllowed(externalB.toLowerCase())).toBe(true);

    // Refcount: removing projA leaves externalA allowed because projB still owns it.
    const ownerA = realpathSync.native(projA).toLowerCase();
    const ownerB = realpathSync.native(projB).toLowerCase();
    registry.remove(externalA, ownerA);
    expect(registry.isAllowed(externalA)).toBe(true);
    registry.remove(externalA.toUpperCase(), ownerB);
    expect(registry.isAllowed(externalA)).toBe(false);

    // syncProject replaces prior links owned by that project cleanly.
    registry.syncProject("projC", [externalA]);
    expect(registry.isAllowed(externalA)).toBe(true);
    registry.syncProject("projC", []);
    expect(registry.isAllowed(externalA)).toBe(false);

    // removeProject drops all links owned by projB.
    registry.removeProject(ownerB);
    expect(registry.isAllowed(externalB)).toBe(false);
    expect(registry.size).toBe(0);

    // Symlink target escape: authorizing linkDir/target resolves to real target path.
    const symTarget = path.join(temp, "real.mp4");
    const symPath = path.join(temp, "link.mp4");
    writeFileSync(symTarget, "real");
    let createdSymlink = false;
    try {
      symlinkSync(symTarget, symPath, "file");
      createdSymlink = true;
    } catch {
      // Skip if host OS requires elevation for file symlinks.
    }
    if (createdSymlink) {
      registry.add(symPath, "projS");
      expect(registry.isAllowed(symTarget)).toBe(true);
      expect(registry.isAllowed(symPath)).toBe(true);
      rmSync(symPath, { force: true });
      const other = path.join(temp, "other.mp4");
      writeFileSync(other, "other");
      symlinkSync(other, symPath, "file");
      expect(registry.isAllowed(symPath)).toBe(false);
      // Retargeted symlink still revokes original canonical target without revoking other owned by projS.
      registry.add(other, "projS");
      registry.remove(symPath, "projS");
      expect(registry.isAllowed(symTarget)).toBe(false);
      expect(registry.isAllowed(other)).toBe(true);
      registry.remove(other, "projS");
    }

    registry.clear();
    expect(registry.size).toBe(0);
  });
});

describe("media/proxy", () => {
  it("builds safe argv arrays, queues smallest-first, cancels via JobRegistry, and disposes timers cleanly", async () => {
    const temp = makeTempDir();
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp });
    const settings = createSettingsService({ paths });
    const small = path.join(temp, "small.mp4");
    const large = path.join(temp, "large.mp4");
    writeFileSync(small, Buffer.alloc(100));
    writeFileSync(large, Buffer.alloc(5000));

    expect(isLegacyContainerFormat("clip.mkv")).toBe(true);
    expect(isLegacyContainerFormat("clip.mp4")).toBe(false);
    expect(getProxyPreset("360P").tag).toBe("proxy360p");
    expect(getProxyPreset("540P").tag).toBe("proxy540p");
    expect(getProxyPreset("720P").tag).toBe("proxy720p");

    const args = buildProxyFfmpegArgs(CPU_FAST_ENCODER, getProxyPreset("720P"), small, path.join(temp, "out.mp4"), "", {
      readRate: 2,
    });
    expect(args).toContain("-i");
    expect(args).toContain(small);
    expect(args).toContain("libx264");

    const startedOrder: string[] = [];
    const killedPids: Array<number | undefined> = [];
    const activeProc = Object.assign(new EventEmitter(), {
      pid: 777,
      kill: vi.fn(() => true),
    });
    let releaseFirst: (() => void) | null = null;
    const onComplete = vi.fn();

    const queue = createProxyJobQueue({
      settings,
      debounceMs: 5,
      killTree: (pid) => killedPids.push(pid),
      probeHeight: () => 1080,
      onComplete,
      encodeProxy: async (task, _preset, ctx) => {
        startedOrder.push(path.basename(task.inputPath));
        ctx.onSpawn(activeProc, `${task.proxyPath}.tmp`);
        await new Promise<void>((resolve) => {
          releaseFirst = resolve;
          if (ctx.isAborted()) resolve();
        });
        return {
          success: !ctx.isAborted(),
          usedEncoder: CPU_FAST_ENCODER.name,
          fallbacksCount: 0,
          wallSec: 0.01,
        };
      },
    });

    queue.enqueue({
      projectId: "p1",
      assetId: "a-large",
      inputPath: large,
      proxyPath: path.join(temp, "large_proxy720p.mp4"),
      proxyPublicUrl: "/projects/p1/cache/proxies/large_proxy720p.mp4",
      resolution: "720P",
    });
    queue.enqueue({
      projectId: "p1",
      assetId: "a-small",
      inputPath: small,
      proxyPath: path.join(temp, "small_proxy720p.mp4"),
      proxyPublicUrl: "/projects/p1/cache/proxies/small_proxy720p.mp4",
      resolution: "720P",
    });

    await vi.waitFor(
      () => {
        expect(startedOrder).toEqual(["small.mp4"]);
      },
      { timeout: 2000, interval: 15 },
    );
    expect(queue.isTaskPending(path.join(temp, "large_proxy720p.mp4"))).toBe(true);

    // Cancel pending task before it starts, then cancel active task via dispose().
    expect(queue.cancelTask("a-large", "p1")).toBe(true);
    expect(queue.isTaskPending(path.join(temp, "large_proxy720p.mp4"))).toBe(false);

    queue.dispose();
    (releaseFirst as (() => void) | null)?.();
    await vi.waitFor(
      () => {
        expect(killedPids).toEqual([777]);
        expect(queue.getActiveCount()).toBe(0);
      },
      { timeout: 2000, interval: 15 },
    );
    expect(onComplete).not.toHaveBeenCalled();
    expect(queue.getPendingCount()).toBe(0);
  });
});

describe("media HTTP routes", () => {
  it("serves 200/206/416 on /api/media/stream, honors DirectLinkRegistry, blocks 403/symlink escapes, and delegates reveal-in-folder to ShellAdapter", async () => {
    const temp = makeTempDir("catcut-media-http-");
    const appDataDir = path.join(temp, "appdata");
    const uploadsDir = path.join(appDataDir, "uploads");
    const draftsDir = path.join(appDataDir, "User Data", "Projects");
    const projectDir = path.join(draftsDir, "proj-1");
    const externalDir = path.join(temp, "external");
    const outsideDir = path.join(temp, "outside");
    const distDir = path.join(temp, "dist");
    mkdirSync(uploadsDir, { recursive: true });
    mkdirSync(path.join(projectDir, "cache", "proxies"), { recursive: true });
    mkdirSync(externalDir, { recursive: true });
    mkdirSync(outsideDir, { recursive: true });
    mkdirSync(distDir, { recursive: true });
    writeFileSync(path.join(distDir, "index.html"), "<html><head></head><body>ok</body></html>");

    const mediaFile = path.join(uploadsDir, "sample.mp4");
    writeFileSync(mediaFile, "0123456789ABCDEF");
    const linkedFile = path.join(externalDir, "linked.mp4");
    writeFileSync(linkedFile, "DIRECTLINKDATA!");
    const forbiddenFile = path.join(outsideDir, "secret.mp4");
    writeFileSync(forbiddenFile, "TOPSECRET");

    writeFileSync(
      path.join(projectDir, "project_config.json"),
      JSON.stringify({ id: "proj-1", mediaAssets: [{ id: "m1", isDirectLink: true, filePath: linkedFile }] }),
    );
    writeFileSync(path.join(appDataDir, "server_config.json"), JSON.stringify({ draftsDir }));

    const revealedPaths: string[] = [];
    const shellAdapter: ShellAdapter = {
      showItemInFolder: vi.fn(async (targetPath: string) => {
        revealedPaths.push(targetPath);
        return true;
      }),
      openPath: vi.fn(async () => ""),
    };

    const token = "media-tok";
    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: token,
      shellAdapter,
      env: { LOCALAPPDATA: temp, CATCUT_FORBID_LEGACY_LOAD: "1", R2_PUBLIC_DOMAIN: "off" },
    });
    const srv = await listenEphemeral(instance.app);
    const headers = { "x-catcut-session": token };
    const jsonHeaders = { ...headers, "content-type": "application/json" };

    try {
      // 200 full stream with MIME detection and Accept-Ranges.
      const fullRes = await fetch(`${srv.baseUrl}/api/media/stream?path=${encodeURIComponent(mediaFile)}`, { headers });
      expect(fullRes.status).toBe(200);
      expect(fullRes.headers.get("content-type")).toBe("video/mp4");
      expect(fullRes.headers.get("accept-ranges")).toBe("bytes");
      expect(await fullRes.text()).toBe("0123456789ABCDEF");

      // 206 partial Range request and suffix Range.
      const partRes = await fetch(`${srv.baseUrl}/api/media/stream?path=${encodeURIComponent(mediaFile)}`, {
        headers: { ...headers, range: "bytes=2-5" },
      });
      expect(partRes.status).toBe(206);
      expect(partRes.headers.get("content-range")).toBe("bytes 2-5/16");
      expect(await partRes.text()).toBe("2345");

      const suffixRes = await fetch(`${srv.baseUrl}/api/media/stream?path=${encodeURIComponent(mediaFile)}`, {
        headers: { ...headers, range: "bytes=-4" },
      });
      expect(suffixRes.status).toBe(206);
      expect(suffixRes.headers.get("content-range")).toBe("bytes 12-15/16");
      expect(await suffixRes.text()).toBe("CDEF");

      // 416 on invalid / out-of-bounds Range.
      for (const badRange of ["bytes=99-100", "bytes=5-2", "bytes=-", "items=0-3"]) {
        const badRes = await fetch(`${srv.baseUrl}/api/media/stream?path=${encodeURIComponent(mediaFile)}`, {
          headers: { ...headers, range: badRange },
        });
        expect(badRes.status, badRange).toBe(416);
        expect(badRes.headers.get("content-range")).toBe("bytes */16");
      }

      // DirectLinkRegistry rebuilt from project_config.json authorizes linked external file.
      const linkedRes = await fetch(`${srv.baseUrl}/api/media/stream?path=${encodeURIComponent(linkedFile)}`, { headers });
      expect(linkedRes.status).toBe(200);
      expect(await linkedRes.text()).toBe("DIRECTLINKDATA!");

      // Unapproved external file returns 403.
      const deniedRes = await fetch(`${srv.baseUrl}/api/media/stream?path=${encodeURIComponent(forbiddenFile)}`, {
        headers,
      });
      expect(deniedRes.status).toBe(403);

      // Missing file inside allowed root returns 404.
      const missingRes = await fetch(
        `${srv.baseUrl}/api/media/stream?path=${encodeURIComponent(path.join(uploadsDir, "nope.mp4"))}`,
        { headers },
      );
      expect(missingRes.status).toBe(404);

      // Symlink/junction inside uploadsDir pointing outside returns 403.
      const symDir = path.join(uploadsDir, "escape-link");
      let createdJunction = false;
      try {
        symlinkSync(outsideDir, symDir, process.platform === "win32" ? "junction" : "dir");
        createdJunction = true;
      } catch {
        // Skip if host OS blocks symlink/junction creation.
      }
      if (createdJunction) {
        const symRes = await fetch(
          `${srv.baseUrl}/api/media/stream?path=${encodeURIComponent(path.join(symDir, "secret.mp4"))}`,
          { headers },
        );
        expect(symRes.status).toBe(403);
      }

      // check-file-exists matches legacy shape.
      const existsRes = await fetch(`${srv.baseUrl}/api/media/check-file-exists`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ url: buildMediaStreamUrl(mediaFile) }),
      });
      expect(existsRes.status).toBe(200);
      expect(await existsRes.json()).toEqual({ exists: true, path: realpathSync.native(mediaFile) });

      // reveal-in-folder delegates exclusively to ShellAdapter (including shell metacharacters).
      const trickyFile = path.join(uploadsDir, "clip & echo injected.mp4");
      writeFileSync(trickyFile, "x");
      const revealRes = await fetch(`${srv.baseUrl}/api/media/reveal-in-folder`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ filePath: trickyFile }),
      });
      expect(revealRes.status).toBe(200);
      expect(await revealRes.json()).toEqual({ success: true, path: realpathSync.native(trickyFile) });
      expect(revealedPaths).toEqual([realpathSync.native(trickyFile)]);

      const revealMissing = await fetch(`${srv.baseUrl}/api/media/reveal-in-folder`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ filePath: path.join(uploadsDir, "missing.mp4") }),
      });
      expect(revealMissing.status).toBe(404);

      // generate-proxy returns cached proxy when present and rejects unauthorized path with 403.
      const proxyDenied = await fetch(`${srv.baseUrl}/api/generate-proxy`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ filePath: forbiddenFile }),
      });
      expect(proxyDenied.status).toBe(403);

      const cachedProxy = path.join(projectDir, "cache", "proxies", "sample_proxy720p.mp4");
      writeFileSync(cachedProxy, Buffer.alloc(256));
      const proxyCached = await fetch(`${srv.baseUrl}/api/generate-proxy`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ projectId: "proj-1", assetId: "a1", filePath: mediaFile }),
      });
      expect(proxyCached.status).toBe(200);
      expect(await proxyCached.json()).toEqual({
        success: true,
        proxyUrl: "/projects/proj-1/cache/proxies/sample_proxy720p.mp4",
        assetId: "a1",
        cached: true,
      });

      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });
});

describe("sealed & R2 catalog HTTP routes", () => {
  it("serves 3,647 voices, 12 preview pools, preview-script, guarded elevenlabs, and zero-network R2 routes with CATCUT_FORBID_LEGACY_LOAD=1", async () => {
    const temp = makeTempDir("catcut-catalog-http-");
    const appDataDir = path.join(temp, "appdata");
    const distDir = path.join(temp, "dist");
    mkdirSync(path.join(appDataDir, "public", "audio", "music"), { recursive: true });
    mkdirSync(path.join(appDataDir, "Cache", "r2-catalog"), { recursive: true });
    mkdirSync(distDir, { recursive: true });
    writeFileSync(path.join(distDir, "index.html"), "<html><head></head><body>ok</body></html>");

    // Pre-seed disk cache for "filters" and local static asset for traversal/serving checks.
    writeFileSync(
      path.join(appDataDir, "Cache", "r2-catalog", "filters.json"),
      JSON.stringify({ updatedAt: "2026-01-01", categories: ["Warm"], items: [{ id: "f1" }] }),
    );
    const localAudio = path.join(appDataDir, "public", "audio", "music", "track.mp3");
    writeFileSync(localAudio, "ID3FAKE");

    const fetchMock = vi.fn(async () => {
      throw new Error("Unexpected outbound fetch");
    });

    const token = "cat-tok";
    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: token,
      fetch: fetchMock as unknown as typeof globalThis.fetch,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const srv = await listenEphemeral(instance.app);
    const headers = { "x-catcut-session": token };

    try {
      // Sealed voices catalog (3,647 voices) without legacy load.
      const voicesRes = await fetch(`${srv.baseUrl}/api/tts/voices`, { headers });
      expect(voicesRes.status).toBe(200);
      const voicesBody = (await voicesRes.json()) as { voices: Array<{ id: string; label: string }> };
      expect(voicesBody.voices).toHaveLength(3647);
      expect(voicesBody.voices[0]).toHaveProperty("label");

      // Preview pools (12 language pools) and preview-script shape.
      const poolsRes = await fetch(`${srv.baseUrl}/api/cloned-voices/preview-pools`, { headers });
      expect(poolsRes.status).toBe(200);
      const poolsBody = (await poolsRes.json()) as { pools: Record<string, unknown> };
      expect(Object.keys(poolsBody.pools)).toHaveLength(12);

      const scriptRes = await fetch(
        `${srv.baseUrl}/api/cloned-voices/preview-script?language=English%20(US)&category=NARRATION`,
        { headers },
      );
      expect(scriptRes.status).toBe(200);
      const scriptBody = (await scriptRes.json()) as { text: string; poolSize: number };
      expect(typeof scriptBody.text).toBe("string");
      expect(scriptBody.text.length).toBeGreaterThan(0);
      expect(scriptBody.poolSize).toBeGreaterThan(0);

      // Guarded ElevenLabs: presets without key (zero fetch), minimax presets (zero fetch).
      const elPresetRes = await fetch(`${srv.baseUrl}/api/tts/voices?engine=elevenlabs`, { headers });
      expect(elPresetRes.status).toBe(200);
      const elPreset = (await elPresetRes.json()) as { voices: unknown[]; isPreset: boolean };
      expect(elPreset.isPreset).toBe(true);
      expect(elPreset.voices.length).toBe(7);

      const minimaxRes = await fetch(`${srv.baseUrl}/api/tts/voices?engine=minimax`, { headers });
      expect(minimaxRes.status).toBe(200);
      expect(((await minimaxRes.json()) as { voices: unknown[] }).voices.length).toBe(8);

      // Offline R2 status & all 19 /api/r2/* routes emit zero outbound requests.
      const r2Status = (await (await fetch(`${srv.baseUrl}/api/r2/catalog/status`, { headers })).json()) as {
        configured: boolean;
        publicBaseUrl: string | null;
      };
      expect(r2Status.configured).toBe(false);
      expect(r2Status.publicBaseUrl).toBeNull();

      // Disk cache provenance vs fallback provenance.
      const filtersBody = (await (await fetch(`${srv.baseUrl}/api/r2/catalog/filters`, { headers })).json()) as {
        source: string;
        categories: string[];
        items: unknown[];
      };
      expect(filtersBody).toEqual({
        source: "disk-cache",
        updatedAt: "2026-01-01",
        categories: ["Warm"],
        items: [{ id: "f1" }],
      });

      for (const routePath of [
        "/api/r2/catalog/audio",
        "/api/r2/catalog/models",
        "/api/r2/catalog/promo",
        "/api/r2/catalog/stickers",
        "/api/r2/catalog/transitions",
        "/api/r2/catalog/effects",
        "/api/r2/catalog/voices",
        "/api/r2/catalog/text-effects",
        "/api/r2/catalog/text-animations",
        "/api/r2/catalog/animations",
        "/api/r2/catalog/notifications",
        "/api/r2/catalog/community",
        "/api/r2/catalog/legal",
        "/api/r2/catalog/support",
      ]) {
        const res = await fetch(`${srv.baseUrl}${routePath}`, { headers });
        expect(res.status, routePath).toBe(200);
        expect(res.headers.get("cache-control")).toBe("no-store");
        const body = (await res.json()) as { source: string };
        expect(body.source, routePath).toBe("fallback");
      }

      const cacheStatus = (await (await fetch(`${srv.baseUrl}/api/r2/cache-status`, { headers })).json()) as {
        audio: string[];
        stickers: string[];
      };
      expect(cacheStatus.audio).toContain("audio/music/track.mp3");

      const readRes = await fetch(`${srv.baseUrl}/api/r2/notifications/read`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ ids: ["n1", "n2"] }),
      });
      expect(await readRes.json()).toEqual({ ok: true, readIds: ["n1", "n2"] });

      // Prefetch blocks traversal and returns 404 offline for missing assets.
      const badPrefetch = await fetch(`${srv.baseUrl}/api/r2/prefetch`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ relPath: "stickers/../secret.png" }),
      });
      expect(badPrefetch.status).toBe(400);

      const okLocalPrefetch = await fetch(`${srv.baseUrl}/api/r2/prefetch`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ relPath: "audio/music/track.mp3" }),
      });
      expect(await okLocalPrefetch.json()).toEqual({
        ok: true,
        cached: true,
        fromRemote: false,
        relPath: "audio/music/track.mp3",
        url: "/public/audio/music/track.mp3",
      });

      const missingPrefetch = await fetch(`${srv.baseUrl}/api/r2/prefetch`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ relPath: "audio/music/missing.mp3" }),
      });
      expect(missingPrefetch.status).toBe(404);

      // Static asset routes serve cached/local files and block encoded traversal without waking legacy.
      const staticAudio = await fetch(`${srv.baseUrl}/public/audio/music/track.mp3`, { headers });
      expect(staticAudio.status).toBe(200);
      expect(await staticAudio.text()).toBe("ID3FAKE");

      const parsedBase = new URL(srv.baseUrl);
      const traversalStatus = await new Promise<number>((resolve, reject) => {
        const req = http.request(
          {
            hostname: parsedBase.hostname,
            port: Number(parsedBase.port),
            path: "/public/stickers/%2e%2e/secret.png",
            method: "GET",
            headers,
          },
          (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on("error", reject);
        req.end();
      });
      expect(traversalStatus).toBe(403);

      const missingVoicePreview = await fetch(`${srv.baseUrl}/voice-previews/missing.mp3`, { headers });
      expect(missingVoicePreview.status).toBe(404);
      expect(await missingVoicePreview.json()).toEqual({
        error: "Voice preview not found locally and R2 CDN URL is not configured.",
      });

      expect(fetchMock).not.toHaveBeenCalled();
      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("reports r2 provenance with injectable fetch, scrubs ElevenLabs key errors, and handles R2=off", async () => {
    const temp = makeTempDir("catcut-catalog-r2-");
    const appDataDir = path.join(temp, "appdata");
    const distDir = path.join(temp, "dist");
    mkdirSync(appDataDir, { recursive: true });
    mkdirSync(distDir, { recursive: true });
    writeFileSync(path.join(distDir, "index.html"), "<html><head></head><body>ok</body></html>");

    const seenUrls: string[] = [];
    const seenHeaders: Array<RequestInit["headers"] | undefined> = [];
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const target = String(url);
      seenUrls.push(target);
      seenHeaders.push(init?.headers);
      if (target === "https://cdn.example.test/catalog/effects.json") {
        return new Response(
          JSON.stringify({ updatedAt: "2026-06-01", categories: ["Glow"], items: [{ id: "fx-1" }] }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (target === "https://cdn.example.test/stickers/pack/star.png") {
        return new Response(Buffer.from("PNGDATA"), { status: 200 });
      }
      if (target === "https://api.elevenlabs.io/v1/voices") {
        const keyHeader = (init?.headers as Record<string, string> | undefined)?.["xi-api-key"];
        if (keyHeader === "bad-secret-key") {
          return new Response("Denied bad-secret-key", { status: 401 });
        }
        return new Response(
          JSON.stringify({
            voices: [
              {
                voice_id: "el-1",
                name: "Nova",
                preview_url: "https://example.test/p.mp3",
                labels: { gender: "female", accent: "US", description: "Warm" },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("not found", { status: 404 });
    });

    const token = "r2-tok";
    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: token,
      fetch: fetchMock as unknown as typeof globalThis.fetch,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1", R2_PUBLIC_DOMAIN: "https://cdn.example.test" },
    });
    const srv = await listenEphemeral(instance.app);
    const headers = { "x-catcut-session": token };

    try {
      const fx = (await (await fetch(`${srv.baseUrl}/api/r2/catalog/effects`, { headers })).json()) as {
        source: string;
        items: Array<{ id: string }>;
      };
      expect(fx.source).toBe("r2");
      expect(fx.items).toEqual([{ id: "fx-1" }]);

      const remoteSticker = await fetch(`${srv.baseUrl}/stickers/pack/star.png`, { headers });
      expect(remoteSticker.status).toBe(200);
      expect(await remoteSticker.text()).toBe("PNGDATA");

      const elOk = (await (
        await fetch(`${srv.baseUrl}/api/tts/voices?engine=elevenlabs&apiKey=good-key`, { headers })
      ).json()) as { voices: Array<{ id: string; label: string; gender: string }> };
      expect(elOk.voices).toEqual([
        {
          id: "el-1",
          label: "Nova",
          gender: "Female",
          lang: "US",
          desc: "Warm",
          previewUrl: "https://example.test/p.mp3",
        },
      ]);

      const elErrRes = await fetch(`${srv.baseUrl}/api/tts/voices?engine=elevenlabs&apiKey=bad-secret-key`, {
        headers,
      });
      expect(elErrRes.status).toBe(401);
      const elErrText = await elErrRes.text();
      expect(elErrText).not.toContain("bad-secret-key");
      expect(elErrText).toContain("[REDACTED]");

      // Explicit R2_PUBLIC_DOMAIN=off disables VOICE_PREVIEWS_CDN_URL fallback too.
      const disabledLoader = createSealedCatalogLoader({ dataDirs: [] });
      expect(disabledLoader.getVoices()).toEqual([]);
      expect(seenUrls).toContain("https://cdn.example.test/catalog/effects.json");
      expect(seenUrls).toContain("https://cdn.example.test/stickers/pack/star.png");
      expect(seenHeaders.length).toBeGreaterThanOrEqual(3);
      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await srv.close();
      instance.dispose();
    }

    const offFetch = vi.fn(async () => {
      throw new Error("Should never fetch when R2_PUBLIC_DOMAIN=off");
    });
    const offInstance = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: token,
      fetch: offFetch as unknown as typeof globalThis.fetch,
      env: {
        CATCUT_FORBID_LEGACY_LOAD: "1",
        R2_PUBLIC_DOMAIN: "off",
        VOICE_PREVIEWS_CDN_URL: "https://should-not-use.example.test",
      },
    });
    const offSrv = await listenEphemeral(offInstance.app);
    try {
      const fxCached = (await (await fetch(`${offSrv.baseUrl}/api/r2/catalog/effects`, { headers })).json()) as {
        source: string;
      };
      expect(fxCached.source).toBe("disk-cache");
      expect(offFetch).not.toHaveBeenCalled();
    } finally {
      await offSrv.close();
      offInstance.dispose();
    }
  });
});

describe("review regression fixes", () => {
  it("handles N/A ffprobe fallbacks, 0/1 rates, and cache epoch invalidation on clearCache", async () => {
    const meta = parseFfprobeVideoJson(
      JSON.stringify({
        streams: [
          {
            width: 1280,
            height: 720,
            r_frame_rate: "0/1",
            avg_frame_rate: "0/1",
            duration: "N/A",
            nb_frames: "N/A",
            bit_rate: "N/A",
            start_time: "N/A",
          },
        ],
        format: {
          duration: "10.5",
          nb_frames: "315",
          bit_rate: "2500000",
          start_time: "0.25",
          format_name: "mp4",
        },
      }),
      "na.mp4",
    );
    expect(meta).toMatchObject({
      fps: 30,
      avgFps: 30,
      isVfr: false,
      duration: 10.5,
      nbFrames: 315,
      bitrate: 2_500_000,
      startTime: 0.25,
    });

    const temp = makeTempDir("catcut-epoch-");
    const clip = path.join(temp, "clip.mp4");
    writeFileSync(clip, "abcd");
    let finishExec: ((err: Error | null, stdout: string, stderr: string) => void) | null = null;
    const probe = createMediaProbeService({
      runtime: { getFFprobeBin: () => "ffprobe", getSpawnEnv: () => ({}) },
      execFile: ((_file: string, _args: readonly string[], _opts: unknown, cb: typeof finishExec) => {
        finishExec = cb;
      }) as unknown as typeof import("node:child_process").execFile,
    });
    const pending = probe.probeVideo(clip);
    await new Promise((resolve) => setTimeout(resolve, 10));
    probe.clearCache();
    finishExec!(
      null,
      JSON.stringify({ streams: [{ width: 640, height: 360, r_frame_rate: "30/1", duration: "1" }] }),
      "",
    );
    await pending;
    expect(probe.getCacheSize()).toBe(0);
  });

  it("isolates duplicate project folder names across drafts roots and incrementally syncs changed configs", () => {
    const temp = makeTempDir("catcut-dl-sync-");
    const root1 = path.join(temp, "root1");
    const root2 = path.join(temp, "root2");
    const proj1 = path.join(root1, "same");
    const proj2 = path.join(root2, "same");
    const file1 = path.join(temp, "ext1.mp4");
    const file2 = path.join(temp, "ext2.mp4");
    const file3 = path.join(temp, "ext3.mp4");
    mkdirSync(proj1, { recursive: true });
    mkdirSync(proj2, { recursive: true });
    writeFileSync(file1, "1");
    writeFileSync(file2, "2");
    writeFileSync(file3, "3");
    const cfg1 = path.join(proj1, "project_config.json");
    writeFileSync(cfg1, JSON.stringify({ mediaAssets: [{ filePath: file1 }] }));
    writeFileSync(path.join(proj2, "project_config.json"), JSON.stringify({ mediaAssets: [{ filePath: file2 }] }));

    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp });
    const registry = createDirectLinkRegistry({ paths, platform: "win32" });
    expect(registry.rebuildFromDisk([root1, root2])).toBe(2);
    expect(registry.isAllowed(file1)).toBe(true);
    expect(registry.isAllowed(file2)).toBe(true);

    registry.removeProject(realpathSync.native(proj1).toLowerCase());
    expect(registry.isAllowed(file1)).toBe(false);
    expect(registry.isAllowed(file2)).toBe(true);

    // Update project_config.json with bumped mtimeMs; miss triggers incremental resync.
    writeFileSync(cfg1, JSON.stringify({ mediaAssets: [{ filePath: file1 }, { filePath: file3 }] }));
    const bumped = new Date(Date.now() + 5_000);
    utimesSync(cfg1, bumped, bumped);
    expect(registry.isAllowed(file3)).toBe(true);
  });

  it("prevents aborted GPU blacklisting, retries rename without unlinking, guards activeEntries, clears watchdogs, and tightens cancel matching", async () => {
    const temp = makeTempDir("catcut-proxy-reg-");
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp });
    const settings = createSettingsService({ paths });
    const input = path.join(temp, "clip1.mp4");
    const proxyPath = path.join(temp, "clip1_proxy720p.mp4");
    writeFileSync(input, Buffer.alloc(2_000));
    writeFileSync(proxyPath, "OLDVALIDPROXY");

    const gpuEncoder: EncoderSpec = {
      name: "NVENC (H.264)",
      isGpu: true,
      clipFlags: "",
      getClipFlags: () => "",
      finalVideoFlags: () => "",
    };
    const markEncoderFailed = vi.fn();
    let activeChild: EventEmitter & { pid: number; kill: ReturnType<typeof vi.fn> };
    const spawnCancel = vi.fn((_bin: string, args: readonly string[]) => {
      activeChild = Object.assign(new EventEmitter(), { pid: 901, kill: vi.fn(() => true) });
      const out = args[args.length - 1];
      if (out) writeFileSync(out, Buffer.alloc(2_000));
      return activeChild;
    });
    const cancelQueue = createProxyJobQueue({
      settings,
      debounceMs: 1,
      probeHeight: () => 1080,
      runtime: {
        getFFmpegBin: () => "ffmpeg",
        getSpawnEnv: () => ({}),
        getProxyEncoderChain: async () => [gpuEncoder],
        getSafeHwDecodeFlag: async () => "",
        markEncoderFailed,
      },
      spawn: spawnCancel as unknown as typeof import("node:child_process").spawn,
    });
    // Temporarily delete old proxy to force enqueue, then restore before close.
    rmSync(proxyPath);
    expect(
      cancelQueue.enqueue({
        projectId: "p1",
        assetId: "asset-clip1",
        inputPath: input,
        proxyPath,
        proxyPublicUrl: "/projects/p1/cache/proxies/clip1_proxy720p.mp4",
      }),
    ).toBe(true);
    await vi.waitFor(() => {
      expect(spawnCancel).toHaveBeenCalledTimes(1);
    });
    expect(cancelQueue.cancelTask("1")).toBe(false);
    expect(cancelQueue.cancelTask("mp4")).toBe(false);
    writeFileSync(proxyPath, "OLDVALIDPROXY");
    expect(cancelQueue.cancelTask("asset-clip1", "p1")).toBe(true);
    activeChild!.emit("close", 0);
    await vi.waitFor(() => {
      expect(cancelQueue.getActiveCount()).toBe(0);
    });
    expect(markEncoderFailed).not.toHaveBeenCalled();
    expect(readFileSync(proxyPath, "utf8")).toBe("OLDVALIDPROXY");

    // Re-enqueue after cancel tombstone updates status immediately to "queued".
    rmSync(proxyPath);
    const secondInput = path.join(temp, "clip2.mp4");
    const secondProxy = path.join(temp, "clip2_proxy720p.mp4");
    writeFileSync(secondInput, Buffer.alloc(1_000));
    expect(
      cancelQueue.enqueue({
        projectId: "p1",
        assetId: "asset-clip1",
        inputPath: secondInput,
        proxyPath: secondProxy,
        proxyPublicUrl: "/projects/p1/cache/proxies/clip2_proxy720p.mp4",
      }),
    ).toBe(true);
    expect(cancelQueue.getStatus("asset-clip1")?.status).toBe("queued");
    expect(cancelQueue.cancelTask("asset-clip1", "p1")).toBe(true);
    expect(cancelQueue.getStatus("asset-clip1")).toBeUndefined();
    cancelQueue.dispose();

    // renameSync transient EPERM retries without unlinking existing proxy, and statSync throw in close resolves cleanly.
    writeFileSync(proxyPath, "KEEPOLD");
    const statOnlyFs = {
      existsSync: (p: fs.PathLike) => existsSync(p),
      statSync: (p: fs.PathLike) => {
        if (String(p).includes(".tmp_")) throw new Error("stat boom");
        return fs.statSync(p);
      },
      mkdirSync: fs.mkdirSync,
      unlinkSync: (p: fs.PathLike) => {
        if (existsSync(p)) rmSync(p, { force: true });
      },
      renameSync: fs.renameSync,
      readdirSync: fs.readdirSync,
    };
    const statQueue = createProxyJobQueue({
      settings,
      debounceMs: 1,
      probeHeight: () => 1080,
      fs: statOnlyFs as unknown as typeof fs,
      runtime: {
        getFFmpegBin: () => "ffmpeg",
        getSpawnEnv: () => ({}),
        getProxyEncoderChain: async () => [CPU_FAST_ENCODER],
        getSafeHwDecodeFlag: async () => "",
        markEncoderFailed,
      },
      spawn: (() => {
        const child = Object.assign(new EventEmitter(), { pid: 902, kill: vi.fn(() => true) });
        setTimeout(() => child.emit("close", 0), 5);
        return child;
      }) as unknown as typeof import("node:child_process").spawn,
    });
    expect(
      statQueue.enqueue({
        projectId: "p1",
        assetId: "a-stat",
        inputPath: input,
        proxyPath: path.join(temp, "fresh_proxy720p.mp4"),
        proxyPublicUrl: "/x",
      }),
    ).toBe(true);
    await vi.waitFor(() => {
      expect(statQueue.getStatus("a-stat")?.status).toBe("failed");
    });
    statQueue.dispose();

    const retryOut = path.join(temp, "retry_proxy720p.mp4");
    writeFileSync(retryOut, "OLDPROXY");
    let retryAttempts = 0;
    let unlinkedTarget = false;
    const retryFs = {
      existsSync: (p: fs.PathLike) => existsSync(p),
      statSync: (p: fs.PathLike) => fs.statSync(p),
      mkdirSync: fs.mkdirSync,
      unlinkSync: (p: fs.PathLike) => {
        if (String(p) === retryOut) unlinkedTarget = true;
        if (existsSync(p)) rmSync(p, { force: true });
      },
      renameSync: (src: fs.PathLike, dest: fs.PathLike) => {
        retryAttempts += 1;
        if (retryAttempts === 1) {
          const err = new Error("busy") as NodeJS.ErrnoException;
          err.code = "EPERM";
          throw err;
        }
        fs.renameSync(src, dest);
      },
      readdirSync: fs.readdirSync,
    };
    const retryQueue = createProxyJobQueue({
      settings,
      debounceMs: 1,
      probeHeight: () => 1080,
      fs: retryFs as unknown as typeof fs,
      runtime: {
        getFFmpegBin: () => "ffmpeg",
        getSpawnEnv: () => ({}),
        getProxyEncoderChain: async () => [CPU_FAST_ENCODER],
        getSafeHwDecodeFlag: async () => "",
        markEncoderFailed,
      },
      spawn: ((_bin: string, args: readonly string[]) => {
        const child = Object.assign(new EventEmitter(), { pid: 903, kill: vi.fn(() => true) });
        const out = args[args.length - 1];
        setTimeout(() => {
          if (out) writeFileSync(out, Buffer.alloc(2_000));
          child.emit("close", 0);
        }, 5);
        return child;
      }) as unknown as typeof import("node:child_process").spawn,
    });
    expect(
      retryQueue.enqueue({
        projectId: "p1",
        assetId: "a-retry",
        inputPath: input,
        proxyPath: retryOut,
        proxyPublicUrl: "/r",
      }),
    ).toBe(true);
    await vi.waitFor(() => {
      expect(retryQueue.getStatus("a-retry")?.status).toBe("ready");
    });
    expect(retryAttempts).toBe(2);
    expect(unlinkedTarget).toBe(false);
    expect(fs.statSync(retryOut).size).toBe(2_000);
    retryQueue.dispose();

    // pauseForExport marks queued immediately and stale settle does not delete restarted entry.
    const releases: Array<() => void> = [];
    const pauseQueue = createProxyJobQueue({
      settings,
      debounceMs: 1,
      probeHeight: () => 1080,
      encodeProxy: async (_t, _p, ctx) => {
        await new Promise<void>((resolve) => {
          releases.push(resolve);
          ctx.onSpawn(Object.assign(new EventEmitter(), { pid: 904, kill: vi.fn() }), `${proxyPath}.tmp`);
        });
        return { success: true, usedEncoder: "cpu", fallbacksCount: 0, wallSec: 0.01 };
      },
    });
    pauseQueue.enqueue({
      projectId: "p1",
      assetId: "a-pause",
      inputPath: input,
      proxyPath: path.join(temp, "pause_proxy720p.mp4"),
      proxyPublicUrl: "/p",
    });
    await vi.waitFor(() => {
      expect(releases).toHaveLength(1);
    });
    pauseQueue.pauseForExport();
    expect(pauseQueue.getStatus("a-pause")?.status).toBe("queued");
    pauseQueue.resumeAfterExport();
    await vi.waitFor(() => {
      expect(releases).toHaveLength(2);
      expect(pauseQueue.getActiveCount()).toBe(1);
    });
    releases[0]?.();
    await vi.waitFor(
      () => {
        expect(pauseQueue.getActiveCount()).toBe(1);
      },
      { timeout: 2000, interval: 15 },
    );
    releases[1]?.();
    pauseQueue.dispose();

    // Watchdog invokes killTree on hung encode and clears interval on dispose.
    vi.useFakeTimers();
    try {
      const killed: Array<number | undefined> = [];
      const wdQueue = createProxyJobQueue({
        settings,
        debounceMs: 1,
        probeHeight: () => 1080,
        killTree: (pid) => killed.push(pid),
        runtime: {
          getFFmpegBin: () => "ffmpeg",
          getSpawnEnv: () => ({}),
          getProxyEncoderChain: async () => [CPU_FAST_ENCODER],
          getSafeHwDecodeFlag: async () => "",
          markEncoderFailed,
        },
        spawn: (() => Object.assign(new EventEmitter(), { pid: 555, kill: vi.fn() })) as unknown as typeof import("node:child_process").spawn,
      });
      wdQueue.enqueue({
        projectId: "p1",
        assetId: "a-wd",
        inputPath: input,
        proxyPath: path.join(temp, "wd_proxy720p.mp4"),
        proxyPublicUrl: "/wd",
      });
      await vi.advanceTimersByTimeAsync(100_000);
      expect(killed).toContain(555);
      wdQueue.dispose();
      const afterCount = killed.length;
      await vi.advanceTimersByTimeAsync(30_000);
      expect(killed.length).toBe(afterCount);
    } finally {
      vi.useRealTimers();
    }
  });

  it("enforces reveal/check-file-exists/stream/generate-proxy and static-route security boundaries", async () => {
    const temp = makeTempDir("catcut-sec-http-");
    const appDataDir = path.join(temp, "appdata");
    const uploadsDir = path.join(appDataDir, "uploads");
    const draftsDir = path.join(appDataDir, "User Data", "Projects");
    const projectDir = path.join(draftsDir, "proj-1");
    const exportDir = path.join(temp, "approved-export");
    const externalDir = path.join(temp, "external");
    const outsideDir = path.join(temp, "outside");
    const distDir = path.join(temp, "dist");
    mkdirSync(uploadsDir, { recursive: true });
    mkdirSync(projectDir, { recursive: true });
    mkdirSync(exportDir, { recursive: true });
    mkdirSync(externalDir, { recursive: true });
    mkdirSync(outsideDir, { recursive: true });
    mkdirSync(path.join(appDataDir, "public", "stickers"), { recursive: true });
    mkdirSync(distDir, { recursive: true });
    writeFileSync(path.join(distDir, "index.html"), "<html><head></head><body>SPA</body></html>");
    writeFileSync(path.join(appDataDir, "public", "stickers", "a.png"), "STICKER");

    const exportFile = path.join(exportDir, "done.mp4");
    const outsideFile = path.join(outsideDir, "secret.mp4");
    const projectFile = path.join(projectDir, "clip.mp4");
    const linkedFile = path.join(externalDir, "linked.mp4");
    const uploadFile = path.join(uploadsDir, "up.mp4");
    for (const f of [exportFile, outsideFile, projectFile, linkedFile, uploadFile]) writeFileSync(f, "DATA");
    writeFileSync(
      path.join(projectDir, "project_config.json"),
      JSON.stringify({ id: "proj-1", mediaAssets: [{ isDirectLink: true, filePath: linkedFile }] }),
    );
    writeFileSync(path.join(appDataDir, "server_config.json"), JSON.stringify({ draftsDir, isProxyEnabled: false }));

    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: "sec-tok",
      shellAdapter: { showItemInFolder: vi.fn(async () => true), openPath: vi.fn(async () => "") },
      env: { LOCALAPPDATA: temp, CATCUT_FORBID_LEGACY_LOAD: "1", R2_PUBLIC_DOMAIN: "off" },
    });
    instance.approveExportDir(exportDir);
    const srv = await listenEphemeral(instance.app);
    const headers = { "x-catcut-session": "sec-tok" };
    const jsonHeaders = { ...headers, "content-type": "application/json" };

    try {
      for (const badPath of [outsideFile, "\\\\server\\share\\file.mp4", `${uploadFile}:stream`]) {
        const rev = await fetch(`${srv.baseUrl}/api/media/reveal-in-folder`, {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ filePath: badPath }),
        });
        expect(rev.status, badPath).toBe(403);
        expect(await rev.json()).toEqual({ error: "Access denied" });

        const chk = await fetch(`${srv.baseUrl}/api/media/check-file-exists`, {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ filePath: badPath }),
        });
        expect(chk.status, badPath).toBe(200);
        expect(await chk.json()).toEqual({ exists: false, path: null });
      }

      for (const okPath of [projectFile, uploadFile, exportFile, linkedFile]) {
        const rev = await fetch(`${srv.baseUrl}/api/media/reveal-in-folder`, {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ filePath: okPath }),
        });
        expect(rev.status, okPath).toBe(200);
        const chk = await fetch(`${srv.baseUrl}/api/media/check-file-exists`, {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ filePath: okPath }),
        });
        expect(await chk.json()).toEqual({ exists: true, path: realpathSync.native(okPath) });
      }

      for (const badStream of ["\\\\server\\share\\file.mp4", `${uploadFile}:stream`]) {
        const st = await fetch(`${srv.baseUrl}/api/media/stream?path=${encodeURIComponent(badStream)}`, { headers });
        expect(st.status).toBe(400);
      }

      // generate-proxy returns proxyStatus: "none" when no project config or proxies disabled, never touching externalDir.
      const noProj = await fetch(`${srv.baseUrl}/api/generate-proxy`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ filePath: linkedFile }),
      });
      expect(await noProj.json()).toMatchObject({ success: true, proxyStatus: "none", proxyUrl: null });
      expect(readdirSync(externalDir)).toEqual(["linked.mp4"]);

      const disabledProxy = await fetch(`${srv.baseUrl}/api/generate-proxy`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ projectId: "proj-1", filePath: uploadFile }),
      });
      expect(await disabledProxy.json()).toMatchObject({ success: true, proxyStatus: "none", proxyUrl: null });

      // Static routes: raw encoded traversal blocked, double-encoded blocked, query %2e allowed, /public/ returns 404.
      const parsedBase = new URL(srv.baseUrl);
      const rawGet = (reqPath: string) =>
        new Promise<number>((resolve, reject) => {
          const req = http.request(
            { hostname: parsedBase.hostname, port: Number(parsedBase.port), path: reqPath, method: "GET", headers },
            (res) => {
              res.resume();
              resolve(res.statusCode ?? 0);
            },
          );
          req.on("error", reject);
          req.end();
        });
      expect(await rawGet("/stickers/%2e%2e/secret.png")).toBe(403);
      expect(await rawGet("/stickers/%252e%252e/secret.png")).toBe(403);
      expect(await rawGet("/uploads/%2e%2e/secret.png")).toBe(403);
      expect(await rawGet("/public/stickers/a.png?v=1%2e0")).toBe(200);
      const publicDirRes = await fetch(`${srv.baseUrl}/public/`, { headers });
      expect(publicDirRes.status).toBe(404);
      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await srv.close();
      instance.dispose();
    }

    // Stream error after headers sent destroys response instead of hanging.
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, homedir: temp, cwd: temp });
    const streamApp = express();
    streamApp.use(
      createMediaRouter({
        paths,
        settings: createSettingsService({ paths }),
        directLinks: createDirectLinkRegistry({ paths }),
        proxyQueue: createProxyJobQueue({ settings: createSettingsService({ paths }) }),
        shellAdapter: { showItemInFolder: async () => true, openPath: async () => "" },
        fs: {
          existsSync: fs.existsSync,
          realpathSync: fs.realpathSync,
          lstatSync: fs.lstatSync,
          statSync: (() => ({ isFile: () => true, size: 100 })) as unknown as typeof fs.statSync,
          readFileSync: fs.readFileSync,
          mkdirSync: fs.mkdirSync,
          createReadStream: () => {
            const readable = new Readable({ read() {} });
            setTimeout(() => {
              readable.push("hi");
              setTimeout(() => readable.destroy(new Error("disk boom")), 5);
            }, 5);
            return readable as unknown as fs.ReadStream;
          },
        },
      }),
    );
    const streamSrv = await listenEphemeral(streamApp);
    try {
      await expect(
        fetch(`${streamSrv.baseUrl}/api/media/stream?path=${encodeURIComponent(uploadFile)}`).then((r) => r.text()),
      ).rejects.toThrow();
    } finally {
      await streamSrv.close();
    }

    // Async rejection in static-routes forwards to Express error handler.
    const errApp = express();
    errApp.use(
      createMediaStaticRouter({
        paths,
        r2Catalog: {
          prefetchAsset: async () => {
            throw new Error("static prefetch boom");
          },
        } as unknown as ReturnType<typeof createR2CatalogService>,
      }),
    );
    errApp.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(500).json({ error: err.message });
    });
    const errSrv = await listenEphemeral(errApp);
    try {
      const errRes = await fetch(`${errSrv.baseUrl}/promo/banner.png`);
      expect(errRes.status).toBe(500);
      expect(await errRes.json()).toEqual({ error: "static prefetch boom" });
    } finally {
      await errSrv.close();
    }
  });

  it("hardens sealed names, R2 temp cleanup/dispose guards, and catalog router validation and key scrubbing", async () => {
    const temp = makeTempDir("catcut-cat-reg-");
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp });
    const sealed = createSealedCatalogLoader({ dataDirs: [temp] });
    expect(sealed.load("../secret", "fallback")).toBe("fallback");

    // R2: failed rename unlinks unique temp file; disposed short-circuits; aborted in-flight skips writes.
    const unlinked: string[] = [];
    const written: string[] = [];
    const resolvers: Array<(res: Response) => void> = [];
    const r2 = createR2CatalogService({
      paths,
      env: { R2_PUBLIC_DOMAIN: "https://cdn.example.test" },
      fs: {
        existsSync: fs.existsSync,
        readFileSync: fs.readFileSync,
        mkdirSync: fs.mkdirSync,
        readdirSync: fs.readdirSync,
        statSync: fs.statSync,
        realpathSync: fs.realpathSync,
        writeFileSync: (p: fs.PathOrFileDescriptor, d: string | NodeJS.ArrayBufferView) => {
          written.push(String(p));
          fs.writeFileSync(p, d);
        },
        renameSync: () => {
          throw new Error("rename fail");
        },
        unlinkSync: (p: fs.PathLike) => {
          unlinked.push(String(p));
          if (existsSync(p)) rmSync(p, { force: true });
        },
      } as unknown as typeof fs,
      fetch: vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolvers.push(resolve);
          }),
      ) as unknown as typeof globalThis.fetch,
    });
    const inFlight = r2.loadCatalog("effects", { items: [] });
    const inFlightAsset = r2.prefetchAsset("stickers/pack/aborted.png");
    await new Promise((resolve) => setTimeout(resolve, 10));
    r2.dispose();
    for (const resolve of resolvers) {
      resolve(new Response(JSON.stringify({ items: [{ id: "x" }] }), { status: 200 }));
    }
    expect(await inFlight).toEqual({ data: { items: [] }, source: "fallback" });
    expect(await inFlightAsset).toEqual({ filePath: null, fromRemote: false });
    expect(written).toHaveLength(0);
    expect(await r2.loadCatalog("effects", { items: [] })).toEqual({ data: { items: [] }, source: "fallback" });

    // saveNotificationReadIds triggers writeAtomicJson failure -> unlinks temp file with monotonic suffix.
    r2.saveNotificationReadIds(["n1"]);
    r2.saveNotificationReadIds(["n2"]);
    expect(written.length).toBe(2);
    expect(written[0]).not.toBe(written[1]);
    expect(unlinked).toEqual(written);

    // catalog/router: invalid prefetch body 400, blank ?apiKey= uses saved key, redirect: "error", scrubbed encoded key, async error forwarded.
    const trickyKey = 'sk"a+b';
    let seenInit: RequestInit | undefined;
    const catApp = express();
    catApp.use(
      createCatalogRouter({
        settings: {
          read: () =>
            ({
              ttsSettings: {
                providers: [{ name: "ElevenLabs", enabled: true, savedApiKey: trickyKey }],
              },
            }) as unknown as ReturnType<ReturnType<typeof createSettingsService>["read"]>,
        },
        sealedCatalog: sealed,
        r2Catalog: {
          ...r2,
          loadCatalog: async () => {
            throw new Error("catalog boom");
          },
        } as unknown as ReturnType<typeof createR2CatalogService>,
        fetch: (async (_url: string | URL | Request, init?: RequestInit) => {
          seenInit = init;
          return new Response(
            `${trickyKey} | ${JSON.stringify(trickyKey).slice(1, -1)} | ${encodeURIComponent(trickyKey)}`,
            { status: 401 },
          );
        }) as unknown as typeof globalThis.fetch,
      }),
    );
    catApp.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(500).json({ error: err.message });
    });
    const catSrv = await listenEphemeral(catApp);
    try {
      const badPrefetch = await fetch(`${catSrv.baseUrl}/api/r2/prefetch`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url: { bad: 1 } }),
      });
      expect(badPrefetch.status).toBe(400);

      const elRes = await fetch(`${catSrv.baseUrl}/api/tts/voices?engine=elevenlabs&apiKey=`);
      expect(elRes.status).toBe(401);
      expect(seenInit?.redirect).toBe("error");
      expect(seenInit?.signal).toBeInstanceOf(AbortSignal);
      const elBody = await elRes.text();
      expect(elBody).not.toContain(trickyKey);
      expect(elBody).not.toContain(encodeURIComponent(trickyKey));
      expect(elBody).not.toContain(JSON.stringify(trickyKey).slice(1, -1));

      const asyncErrRes = await fetch(`${catSrv.baseUrl}/api/r2/catalog/audio`);
      expect(asyncErrRes.status).toBe(500);
      expect(await asyncErrRes.json()).toEqual({ error: "catalog boom" });
    } finally {
      await catSrv.close();
    }
  });

  it("keeps DEFAULT_MODELS_CATALOG URLs empty and routes resolveR2BaseUrl through settings and isAllowedServiceUrl", () => {
    for (const entry of Object.values(DEFAULT_MODELS_CATALOG.models)) {
      expect(entry.downloadUrl).toBe("");
    }
    const temp = makeTempDir("catcut-r2-policy-");
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp });
    const rejectedR2 = createR2CatalogService({
      paths,
      env: { R2_PUBLIC_DOMAIN: "http://untrusted.example.test" },
      settings: {
        getExternalEndpoints: () => ({
          telemetryEnabledEnv: false,
          telemetryUrl: "",
          feedbackUrl: "",
          r2PublicDomain: "http://untrusted.example.test",
          voicePreviewsCdnUrl: "",
          supabaseUrl: "",
          supabaseAnonKey: "",
        }),
      },
    });
    expect(rejectedR2.getPublicBaseUrl()).toBe("");
    expect(rejectedR2.isConfigured()).toBe(false);
    rejectedR2.dispose();

    const customSettingsR2 = createR2CatalogService({
      paths,
      env: {},
      settings: {
        getExternalEndpoints: () => ({
          telemetryEnabledEnv: false,
          telemetryUrl: "",
          feedbackUrl: "",
          r2PublicDomain: "https://private-r2.example.test",
          voicePreviewsCdnUrl: "",
          supabaseUrl: "",
          supabaseAnonKey: "",
        }),
      },
    });
    expect(customSettingsR2.getPublicBaseUrl()).toBe("https://private-r2.example.test");
    customSettingsR2.dispose();
  });

  it("invalidates memoryCache when baseUrl changes and refuses voicePreviewsCdnUrl fallback for invalid env.R2_PUBLIC_DOMAIN", async () => {
    const temp = makeTempDir("catcut-r2-cache-");
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp });
    let activeR2 = "";
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => ({ items: [{ url }] }),
    }));
    const r2 = createR2CatalogService({
      paths,
      env: {},
      fetch: fetchMock as unknown as typeof fetch,
      settings: {
        getExternalEndpoints: () => ({
          telemetryEnabledEnv: false,
          telemetryUrl: "",
          feedbackUrl: "",
          r2PublicDomain: activeR2,
          voicePreviewsCdnUrl: "",
          supabaseUrl: "",
          supabaseAnonKey: "",
        }),
      },
    });
    const fallback = { items: [] as Array<{ url: string }> };
    const offRes = await r2.loadCatalog("filters", fallback);
    expect(offRes.source).toBe("fallback");
    expect(fetchMock).not.toHaveBeenCalled();

    activeR2 = "https://cdn-a.example.test";
    const r2Res = await r2.loadCatalog("filters", fallback);
    expect(r2Res.source).toBe("r2");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    activeR2 = "";
    const backOffRes = await r2.loadCatalog("filters", fallback);
    expect(backOffRes.source).not.toBe("r2");
    r2.dispose();

    // Non-empty invalid env.R2_PUBLIC_DOMAIN must NOT fall back to voicePreviewsCdnUrl.
    const invalidEnvR2 = createR2CatalogService({
      paths,
      env: { R2_PUBLIC_DOMAIN: "http://insecure.example.test" },
      settings: {
        getExternalEndpoints: () => ({
          telemetryEnabledEnv: false,
          telemetryUrl: "",
          feedbackUrl: "",
          r2PublicDomain: "",
          voicePreviewsCdnUrl: "https://voice-cdn.example.test",
          supabaseUrl: "",
          supabaseAnonKey: "",
        }),
      },
    });
    expect(invalidEnvR2.getPublicBaseUrl()).toBe("");
    invalidEnvR2.dispose();
  });
});
