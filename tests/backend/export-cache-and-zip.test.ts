import { spawn as nodeSpawn, type SpawnOptions } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import express from "express";
import { createApp } from "../../src/backend/app/createApp";
import { createPathResolver } from "../../src/backend/core/paths";
import { createExportCacheRouter } from "../../src/backend/export/cache-router";
import { createExportJobManager } from "../../src/backend/export/jobs";
import { createExportTimelineZipRouter } from "../../src/backend/export/timeline-zip-router";
import { createDirectLinkRegistry } from "../../src/backend/media/direct-links";
import { createApprovedExportDirStore } from "../../src/backend/export/approved-dirs";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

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

function buildBatchPayload(entries: Array<{ key: string; bytes: Buffer }>): Buffer {
  let total = 4;
  for (const e of entries) {
    total += 2 + Buffer.byteLength(e.key, "utf8") + 4 + e.bytes.length;
  }
  const out = Buffer.allocUnsafe(total);
  let offset = 0;
  out.writeUInt32LE(entries.length, offset);
  offset += 4;
  for (const e of entries) {
    const keyBuf = Buffer.from(e.key, "utf8");
    out.writeUInt16LE(keyBuf.length, offset);
    offset += 2;
    keyBuf.copy(out, offset);
    offset += keyBuf.length;
    out.writeUInt32LE(e.bytes.length, offset);
    offset += 4;
    e.bytes.copy(out, offset);
    offset += e.bytes.length;
  }
  return out;
}

function buildLengthPrefixedFrames(frames: Buffer[]): Buffer {
  let total = 4;
  for (const f of frames) total += 4 + f.length;
  const out = Buffer.allocUnsafe(total);
  let offset = 0;
  out.writeUInt32LE(frames.length, offset);
  offset += 4;
  for (const f of frames) {
    out.writeUInt32LE(f.length, offset);
    offset += 4;
    f.copy(out, offset);
    offset += f.length;
  }
  return out;
}

function parseZipEntries(zipBuf: Buffer): Array<{ name: string; method: number; data: Buffer }> {
  const entries: Array<{ name: string; method: number; data: Buffer }> = [];
  let offset = 0;
  while (offset + 30 <= zipBuf.length) {
    const sig = zipBuf.readUInt32LE(offset);
    if (sig !== 0x04034b50) break;
    const method = zipBuf.readUInt16LE(offset + 8);
    const compSize = zipBuf.readUInt32LE(offset + 18);
    const nameLen = zipBuf.readUInt16LE(offset + 26);
    const extraLen = zipBuf.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const name = zipBuf.subarray(nameStart, nameStart + nameLen).toString("utf8");
    const dataStart = nameStart + nameLen + extraLen;
    const data = zipBuf.subarray(dataStart, dataStart + compSize);
    entries.push({ name, method, data });
    offset = dataStart + compSize;
  }
  return entries;
}

function makeFakeFfmpegSpawn(tempDir: string, mode: "normal" | "hang" = "normal"): typeof nodeSpawn {
  const scriptPath = path.join(tempDir, `fake-ffmpeg-${mode}.cjs`);
  const code =
    mode === "hang"
      ? `setInterval(() => {}, 1000);`
      : `
const fs = require("node:fs");
const path = require("node:path");
const args = process.argv.slice(2);
const out = args[args.length - 1];
if (args.includes("pipe:0")) {
  const chunks = [];
  process.stdin.on("data", (c) => chunks.push(c));
  process.stdin.on("end", () => {
    const total = Buffer.concat(chunks);
    if (out && out !== "-") {
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, Buffer.concat([Buffer.from("FAKEVIDEO"), total.subarray(0, 600)]));
    }
    process.stderr.write("fps=120.0 speed=4.00x\\n");
    process.exit(0);
  });
} else if (out && out.includes("%04d.jpg")) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out.replace("%04d.jpg", "0001.jpg"), Buffer.alloc(128, 0xff));
  fs.writeFileSync(out.replace("%04d.jpg", "0002.jpg"), Buffer.alloc(128, 0xee));
  process.exit(0);
} else {
  if (out && out !== "-") {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, Buffer.alloc(1024, 0xaa));
  }
  process.stderr.write("fps=120.0 speed=4.00x\\n");
  process.exit(0);
}
`;
  fs.writeFileSync(scriptPath, code, "utf8");
  return ((bin: string, args: readonly string[] = [], opts: SpawnOptions = {}) =>
    bin === "taskkill"
      ? nodeSpawn(bin, args, opts)
      : nodeSpawn(process.execPath, [scriptPath, ...args], opts)) as unknown as typeof nodeSpawn;
}

describe("Export Cache, Benchmark & Timeline ZIP (Phase 5.4)", () => {
  it("handles >100KB raw uploads, binary batch unpack, and strict hex key traversal rejection", async () => {
    const temp = makeTempDir("catcut-export-cache-");
    const spawnFn = makeFakeFfmpegSpawn(temp);
    const token = "test-export-cache-token";
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    paths.ensureCoreDirs();

    const instance = createApp({
      appDataDir: temp,
      resourcesDir: temp,
      paths,
      sessionToken: token,
      env: { LOCALAPPDATA: temp, CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const srv = await listenEphemeral(instance.app);

    const exportJobs = createExportJobManager({ paths });
    const cacheApp = express();
    cacheApp.use(
      createExportCacheRouter({
        paths,
        runtime: { getFFmpegBin: () => "ffmpeg", getSpawnEnv: () => ({ ...process.env, LOCALAPPDATA: temp }) },
        mediaProbe: { probeVideo: async () => null },
        directLinks: instance.directLinks,
        approvedExportDirs: createApprovedExportDirStore({ paths }),
        projectStore: instance.projectStore,
        exportJobs,
        spawnFn,
      }),
    );
    const cacheSrv = await listenEphemeral(cacheApp);

    try {
      const headers = { "x-catcut-session": token };
      const largePng = Buffer.alloc(120 * 1024, 0x89); // > 100 KB

      // 1. Sticker check + raw upload > 100 KB
      const checkRes = await fetch(`${srv.baseUrl}/api/export/sticker-cache-check`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ stickerId: "star-1", animated: false, fps: 30, size: 320 }),
      });
      expect(checkRes.status).toBe(200);
      const checkJson = (await checkRes.json()) as { hit: boolean; cacheKey: string; isVideo: boolean };
      expect(checkJson.hit).toBe(false);
      expect(checkJson.isVideo).toBe(false);
      expect(checkJson.cacheKey).toMatch(/^[a-f0-9]{40}$/);

      const stickerUpload = await fetch(`${srv.baseUrl}/api/export/sticker-upload`, {
        method: "POST",
        headers: {
          ...headers,
          "content-type": "application/octet-stream",
          "x-cache-key": checkJson.cacheKey,
          "x-animated": "0",
        },
        body: largePng,
      });
      expect(stickerUpload.status).toBe(200);
      const stickerJson = (await stickerUpload.json()) as { path: string; isVideo: boolean };
      expect(stickerJson.isVideo).toBe(false);
      expect(fs.statSync(stickerJson.path).size).toBe(largePng.length);

      const checkHit = await fetch(`${srv.baseUrl}/api/export/sticker-cache-check`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ stickerId: "star-1", animated: false, fps: 30, size: 320 }),
      });
      expect(((await checkHit.json()) as { hit: boolean }).hit).toBe(true);

      // 2. Filter overlay upload > 100 KB
      const filterKey = crypto.createHash("sha1").update("filter-1").digest("hex");
      const filterUpload = await fetch(`${srv.baseUrl}/api/export/filter-overlay-upload`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/octet-stream", "x-cache-key": filterKey },
        body: largePng,
      });
      expect(filterUpload.status).toBe(200);
      const filterCheck = await fetch(`${srv.baseUrl}/api/export/filter-overlay-cache-check`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ cacheKey: filterKey }),
      });
      expect(((await filterCheck.json()) as { hit: boolean }).hit).toBe(true);

      // 3. Text overlay binary batch unpack (> 100 KB) + batch cache check
      const key1 = "a".repeat(32);
      const key2 = "b".repeat(32);
      const batchPayload = buildBatchPayload([
        { key: key1, bytes: Buffer.alloc(60 * 1024, 0x11) },
        { key: key2, bytes: Buffer.alloc(60 * 1024, 0x22) },
        { key: "../evil_traversal_key", bytes: Buffer.alloc(128, 0x33) },
      ]);
      const batchUpload = await fetch(`${srv.baseUrl}/api/export/text-overlay-upload-batch`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/octet-stream" },
        body: batchPayload,
      });
      expect(batchUpload.status).toBe(200);
      const batchPaths = ((await batchUpload.json()) as { paths: Record<string, string> }).paths;
      expect(Object.keys(batchPaths).sort()).toEqual([key1, key2]);

      const batchCheck = await fetch(`${srv.baseUrl}/api/export/text-overlay-cache-check-batch`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ keys: [key1, key2, "../evil_traversal_key"] }),
      });
      const batchHits = ((await batchCheck.json()) as { hits: Record<string, string> }).hits;
      expect(Object.keys(batchHits).sort()).toEqual([key1, key2]);

      // 4. gl-seam-bin > 100 KB (MJPEG frame pipe) + gl-seam-cache-check-batch
      const seamCacheKey = "c".repeat(40);
      const mjpegPayload = buildLengthPrefixedFrames([Buffer.alloc(60 * 1024, 0xff), Buffer.alloc(60 * 1024, 0xfe)]);
      const glSeamBin = await fetch(`${cacheSrv.baseUrl}/api/export/gl-seam-bin`, {
        method: "POST",
        headers: {
          "content-type": "application/octet-stream",
          "x-job-id": "job_1",
          "x-seam-key": "seam_1",
          "x-cache-key": seamCacheKey,
          "x-codec": "mjpeg",
        },
        body: mjpegPayload,
      });
      expect(glSeamBin.status).toBe(200);
      const glSeamJson = (await glSeamBin.json()) as { seamPath: string };
      expect(fs.existsSync(glSeamJson.seamPath)).toBe(true);

      // 5. text-anim-upload > 100 KB (raw-rgba) + text-anim-cache-check
      const animKey = "d".repeat(32);
      const rawRgba = Buffer.alloc(160 * 160 * 4, 0x55); // > 100 KB (102,400 bytes)
      const animUpload = await fetch(`${cacheSrv.baseUrl}/api/export/text-anim-upload`, {
        method: "POST",
        headers: {
          "content-type": "application/octet-stream",
          "x-cache-key": animKey,
          "x-format": "raw-rgba",
          "x-width": "160",
          "x-height": "160",
          "x-fps": "30",
        },
        body: rawRgba,
      });
      expect(animUpload.status).toBe(200);
      const animCheck = await fetch(`${srv.baseUrl}/api/export/text-anim-cache-check`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ cacheKey: animKey }),
      });
      expect(((await animCheck.json()) as { hit: boolean }).hit).toBe(true);

      // 6. Strict hex cache-key traversal rejection (400)
      for (const badKey of ["../etc/passwd", "deadbeef/../../x", "not-hex-key!"]) {
        const badFilterCheck = await fetch(`${srv.baseUrl}/api/export/filter-overlay-cache-check`, {
          method: "POST",
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify({ cacheKey: badKey }),
        });
        expect(badFilterCheck.status).toBe(400);

        const badFilterUpload = await fetch(`${srv.baseUrl}/api/export/filter-overlay-upload`, {
          method: "POST",
          headers: { ...headers, "content-type": "application/octet-stream", "x-cache-key": badKey },
          body: Buffer.alloc(64, 1),
        });
        expect(badFilterUpload.status).toBe(400);

        const badStickerUpload = await fetch(`${srv.baseUrl}/api/export/sticker-upload`, {
          method: "POST",
          headers: { ...headers, "content-type": "application/octet-stream", "x-cache-key": badKey },
          body: Buffer.alloc(64, 1),
        });
        expect(badStickerUpload.status).toBe(400);

        const badAnimCheck = await fetch(`${srv.baseUrl}/api/export/text-anim-cache-check`, {
          method: "POST",
          headers: { ...headers, "content-type": "application/json" },
          body: JSON.stringify({ cacheKey: badKey }),
        });
        expect(badAnimCheck.status).toBe(400);
      }

      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await cacheSrv.close();
      exportJobs.dispose();
      await srv.close();
      instance.dispose();
    }
  });

  it("exports streaming STORE timeline ZIP with valid headers and cancels cleanly with 499", async () => {
    const temp = makeTempDir("catcut-export-zip-");
    const spawnFn = makeFakeFfmpegSpawn(temp, "normal");
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    paths.ensureCoreDirs();

    const sampleVideo = path.join(paths.uploadsDir, "clip_a.mp4");
    fs.writeFileSync(sampleVideo, Buffer.alloc(2048, 0x77));

    const exportJobs = createExportJobManager({ paths });
    const zipApp = express();
    zipApp.use(
      createExportTimelineZipRouter({
        paths,
        runtime: {
          getFFmpegBin: () => "ffmpeg",
          getSpawnEnv: () => ({ ...process.env, LOCALAPPDATA: temp }),
          getBestFastEncoder: async () => ({
            name: "CPU (libx264)",
            isGpu: false,
            clipFlags: "-c:v libx264 -preset ultrafast",
            getClipFlags: () => "-c:v libx264 -preset ultrafast",
            finalVideoFlags: () => "-c:v libx264 -preset ultrafast",
          }),
        },
        directLinks: createDirectLinkRegistry({ paths }),
        approvedExportDirs: createApprovedExportDirStore({ paths }),
        projectStore: { findExistingProjectDir: () => null },
        exportJobs,
        spawnFn,
      }),
    );
    const srv = await listenEphemeral(zipApp);

    try {
      // Benchmark 10s
      const benchRes = await fetch(`${srv.baseUrl}/api/export-benchmark-10s`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mediaPath: sampleVideo }),
      });
      expect(benchRes.status).toBe(200);
      const benchJson = (await benchRes.json()) as { status: string; results: unknown[] };
      expect(benchJson.status).toBe("success");
      expect(benchJson.results).toHaveLength(5);

      // Timeline ZIP
      const zipRes = await fetch(`${srv.baseUrl}/api/export-timeline-zip`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectName: "My Test Project",
          overlayClips: [
            { id: "c1", name: "Intro Clip", type: "video", url: sampleVideo, duration: 2.0, mediaOffset: 0 },
          ],
        }),
      });
      expect(zipRes.status).toBe(200);
      const zipJson = (await zipRes.json()) as {
        status: string;
        downloadUrl: string;
        zipName: string;
        totalFiles: number;
      };
      expect(zipJson.status).toBe("success");
      expect(zipJson.totalFiles).toBe(1);
      const zipPath = path.join(paths.publicDir, zipJson.zipName);
      expect(fs.existsSync(zipPath)).toBe(true);

      const zipBuf = fs.readFileSync(zipPath);
      const entries = parseZipEntries(zipBuf);
      expect(entries.every((e) => e.method === 0)).toBe(true);
      const names = entries.map((e) => e.name.replace(/\\/g, "/"));
      expect(names).toContain("project_config.json");
      expect(names).toContain("timeline_summary.json");
      expect(names.some((n) => n.startsWith("videos/") && n.endsWith(".mp4"))).toBe(true);
    } finally {
      await srv.close();
      exportJobs.dispose();
    }

    // Cancel 499 test using a hanging ffmpeg stub
    const hangTemp = makeTempDir("catcut-export-zip-cancel-");
    const hangSpawnFn = makeFakeFfmpegSpawn(hangTemp, "hang");
    const hangPaths = createPathResolver({ appDataDir: hangTemp, resourcesDir: hangTemp, env: { LOCALAPPDATA: hangTemp } });
    hangPaths.ensureCoreDirs();
    const hangVideo = path.join(hangPaths.uploadsDir, "hang.mp4");
    fs.writeFileSync(hangVideo, Buffer.alloc(1024, 0x12));

    const hangJobs = createExportJobManager({ paths: hangPaths });
    const app = express();
    app.use(
      createExportTimelineZipRouter({
        paths: hangPaths,
        runtime: {
          getFFmpegBin: () => "ffmpeg",
          getSpawnEnv: () => ({ ...process.env, LOCALAPPDATA: hangTemp }),
          getBestFastEncoder: async () => ({
            name: "CPU (libx264)",
            isGpu: false,
            clipFlags: "-c:v libx264",
            getClipFlags: () => "-c:v libx264",
            finalVideoFlags: () => "-c:v libx264",
          }),
        },
        directLinks: createDirectLinkRegistry({ paths: hangPaths }),
        approvedExportDirs: createApprovedExportDirStore({ paths: hangPaths }),
        projectStore: { findExistingProjectDir: () => null },
        exportJobs: hangJobs,
        spawnFn: hangSpawnFn,
      }),
    );
    const hangSrv = await listenEphemeral(app);
    try {
      const reqPromise = fetch(`${hangSrv.baseUrl}/api/export-timeline-zip`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jobId: "zip_cancel_job",
          overlayClips: [
            { id: "c1", name: "Hang Clip", type: "video", url: hangVideo, duration: 2.0, mediaOffset: 0 },
          ],
        }),
      });
      await new Promise((r) => setTimeout(r, 150));
      hangJobs.cancelJobs({ jobId: "zip_cancel_job" });
      const res = await reqPromise;
      expect(res.status).toBe(499);
    } finally {
      await hangSrv.close();
      hangJobs.dispose();
    }
  });

  it("matches v:2 sticker cache key parity, handles null exportOptions/options, assetId-only clips, and pinDir guard", async () => {
    const temp = makeTempDir("catcut-export-parity-");
    const spawnFn = makeFakeFfmpegSpawn(temp, "normal");
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, env: { LOCALAPPDATA: temp } });
    paths.ensureCoreDirs();
    const exportJobs = createExportJobManager({ paths });

    // pinDir prevents cleanupSeamDir while pinned
    const seamJobDir = path.join(paths.jobsDir, "gl_seams", "pin_job", "s1_src");
    fs.mkdirSync(seamJobDir, { recursive: true });
    const releasePin = exportJobs.pinDir(seamJobDir);
    exportJobs.cancelJobs({ jobId: "pin_job" });
    expect(fs.existsSync(seamJobDir)).toBe(true);
    releasePin();

    const sampleVideo = path.join(paths.uploadsDir, "asset_only.mp4");
    fs.writeFileSync(sampleVideo, Buffer.alloc(1024, 0x33));

    const instance = createApp({ paths, sessionToken: "tok", env: { CATCUT_FORBID_LEGACY_LOAD: "1" } });
    const zipApp = express();
    zipApp.use(
      createExportTimelineZipRouter({
        paths,
        runtime: {
          getFFmpegBin: () => "ffmpeg",
          getSpawnEnv: () => ({ ...process.env, LOCALAPPDATA: temp }),
          getBestFastEncoder: async () => ({
            name: "CPU (libx264)",
            isGpu: false,
            clipFlags: "-c:v libx264",
            getClipFlags: () => "-c:v libx264",
            finalVideoFlags: () => "-c:v libx264",
          }),
        },
        directLinks: createDirectLinkRegistry({ paths }),
        approvedExportDirs: createApprovedExportDirStore({ paths }),
        projectStore: { findExistingProjectDir: () => null },
        exportJobs,
        spawnFn,
      }),
    );

    const appSrv = await listenEphemeral(instance.app);
    const zipSrv = await listenEphemeral(zipApp);
    try {
      const expectedStickerKey = crypto
        .createHash("sha1")
        .update(
          JSON.stringify({
            v: 2,
            stickerId: "stk_1",
            animated: false,
            loopDur: "1.50",
            loopId: "none",
            loopSpeed: "1.20",
            fps: 30,
            size: 320,
          }),
        )
        .digest("hex");

      const stickerRes = await fetch(`${appSrv.baseUrl}/api/export/sticker-cache-check`, {
        method: "POST",
        headers: { "x-catcut-session": "tok", "content-type": "application/json" },
        body: JSON.stringify({ stickerId: "stk_1", animated: false }),
      });
      expect(stickerRes.status).toBe(200);
      expect(((await stickerRes.json()) as { cacheKey: string }).cacheKey).toBe(expectedStickerKey);

      const zipRes = await fetch(`${zipSrv.baseUrl}/api/export-timeline-zip`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          exportOptions: null,
          options: null,
          projectMediaAssets: [{ id: "a_only", filePath: sampleVideo }],
          overlayClips: [{ id: "c1", assetId: "a_only", type: "video", duration: 1.5, speed: 0.25 }],
        }),
      });
      expect(zipRes.status).toBe(200);
      expect(((await zipRes.json()) as { totalFiles: number }).totalFiles).toBe(1);

      // includeMedia: false skips media copying, options.exportTo enforces approved dirs, and audio speed applies atempo
      const customOutDir = path.join(temp, "ApprovedZipOut");
      const forbiddenOutDir = path.join(temp, "ForbiddenZipOut");
      fs.mkdirSync(customOutDir, { recursive: true });
      fs.mkdirSync(forbiddenOutDir, { recursive: true });
      const approvedStore = createApprovedExportDirStore({ paths });
      approvedStore.approve(customOutDir);
      const audioSrc = path.join(paths.uploadsDir, "voice track.mp3");
      fs.writeFileSync(audioSrc, Buffer.alloc(512, 0x33));
      const audioArgs: string[][] = [];
      const customZipApp = express();
      customZipApp.use(
        createExportTimelineZipRouter({
          paths,
          runtime: {
            getFFmpegBin: () => "ffmpeg",
            getSpawnEnv: () => ({}),
            getBestFastEncoder: async () => ({
              name: "CPU",
              isGpu: false,
              clipFlags: "-c:v libx264",
              getClipFlags: () => "-c:v libx264",
              finalVideoFlags: () => "-c:v libx264",
            }),
          },
          directLinks: { isAllowed: () => false },
          approvedExportDirs: approvedStore,
          projectStore: { findExistingProjectDir: () => null },
          exportJobs,
          spawnFn: ((_bin: string, args: string[]) => {
            audioArgs.push([...args]);
            return makeFakeFfmpegSpawn(temp, "normal")(_bin, args);
          }) as unknown as typeof import("node:child_process").spawn,
        }),
      );
      const customZipSrv = await listenEphemeral(customZipApp);
      try {
        const noMediaRes = await fetch(`${customZipSrv.baseUrl}/api/export-timeline-zip`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            projectName: "No Media #1",
            includeMedia: false,
            options: { exportTo: customOutDir },
            projectMediaAssets: [{ id: "a_only", filePath: sampleVideo }],
            overlayClips: [{ id: "c1", assetId: "a_only", type: "video", duration: 1.5 }],
          }),
        });
        expect(noMediaRes.status).toBe(200);
        const noMediaJson = (await noMediaRes.json()) as { totalFiles: number; zipPath: string };
        expect(noMediaJson.totalFiles).toBe(0);
        const canonicalOutDir = fs.realpathSync.native(customOutDir);
        expect(noMediaJson.zipPath.startsWith(canonicalOutDir)).toBe(true);
        expect(fs.existsSync(noMediaJson.zipPath)).toBe(true);

        const forbiddenRes = await fetch(`${customZipSrv.baseUrl}/api/export-timeline-zip`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            projectName: "Bad",
            includeMedia: false,
            options: { exportTo: forbiddenOutDir },
            overlayClips: [{ id: "c1", type: "video", duration: 1.5 }],
          }),
        });
        expect(forbiddenRes.status).toBe(403);

        const audioZipRes = await fetch(`${customZipSrv.baseUrl}/api/export-timeline-zip`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            projectName: "Audio Speed #1",
            projectMediaAssets: [{ id: "a_aud", filePath: audioSrc }],
            overlayClips: [{ id: "ca", assetId: "a_aud", type: "audio", name: "Voice Track", duration: 2, speed: 2 }],
          }),
        });
        expect(audioZipRes.status).toBe(200);
        const audioZipJson = (await audioZipRes.json()) as { downloadUrl: string; totalFiles: number };
        expect(audioZipJson.totalFiles).toBe(1);
        expect(audioZipJson.downloadUrl).toContain("%231");
        const afIdx = audioArgs[0]!.indexOf("-af");
        expect(audioArgs[0]![afIdx + 1]).toContain("atempo=");
      } finally {
        await customZipSrv.close();
      }
    } finally {
      await zipSrv.close();
      await appSrv.close();
      exportJobs.dispose();
      instance.dispose();
    }
  });
});
