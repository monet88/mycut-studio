import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createApp } from "../../src/backend/app/createApp";
import { buildGlSeamExtractFilter } from "../../src/backend/export/seam-filter";
import { createExportVideoRouter } from "../../src/backend/export/video-export-router";
import { buildAtempoFilters, promoteTempFileAtomically } from "../../src/backend/export/video-export-helpers";
import { createExportJobManager } from "../../src/backend/export/jobs";
import { createExportReportStore } from "../../src/backend/export/runner";
import { createApprovedExportDirStore } from "../../src/backend/export/approved-dirs";
import { createPathResolver } from "../../src/backend/core/paths";
import { createDirectLinkRegistry } from "../../src/backend/media/direct-links";
import { createProxyJobQueue } from "../../src/backend/media/proxy";
import { createSettingsService } from "../../src/backend/core/settings";
import { createProjectStore } from "../../src/backend/projects/store";
import { EventEmitter } from "node:events";
import express from "express";
import { createTempDirManager } from "../helpers/temp-dir";

const ROOT = path.resolve(__dirname, "../..");
const { makeTempDir, cleanupTempDirs } = createTempDirManager("catcut-videxp-");

function resolveNativeBinDir(): string | null {
  const candidates = [path.join(ROOT, "native", "bin"), path.join(ROOT, "out", "runtime", "bin")];
  for (const dir of candidates) {
    if (existsSync(path.join(dir, "ffmpeg.exe")) && existsSync(path.join(dir, "ffprobe.exe"))) {
      return dir;
    }
  }
  return null;
}

async function listenEphemeral(app: http.RequestListener): Promise<{
  baseUrl: string;
  close: () => Promise<void>;
}> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Expected ephemeral port");
  }
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

function createSyntheticMp4(ffmpegBin: string, outPath: string, durationSec = 1.2): void {
  execFileSync(
    ffmpegBin,
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      `color=c=blue:s=320x240:r=30:d=${durationSec}`,
      "-f",
      "lavfi",
      "-i",
      `sine=frequency=440:sample_rate=44100:duration=${durationSec}`,
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-shortest",
      outPath,
    ],
    { windowsHide: true, stdio: "pipe" },
  );
}

function ffprobeJson(ffprobeBin: string, filePath: string): {
  streams: Array<{ codec_type?: string; codec_name?: string; bit_rate?: string; width?: number; height?: number }>;
  format: { format_name?: string; duration?: string };
} {
  const raw = execFileSync(
    ffprobeBin,
    ["-v", "error", "-show_entries", "format=format_name,duration:stream=codec_type,codec_name,bit_rate,width,height", "-of", "json", filePath],
    { encoding: "utf8", windowsHide: true },
  );
  return JSON.parse(raw) as {
    streams: Array<{ codec_type?: string; codec_name?: string; bit_rate?: string; width?: number; height?: number }>;
    format: { format_name?: string; duration?: string };
  };
}

afterEach(() => {
  cleanupTempDirs();
});

const binDir = resolveNativeBinDir();

describe.skipIf(!binDir)("POST /api/export-video (Phase 5.5 TS Migration & ADR 0008)", () => {
  it("exports MP4, WebM, MP3 320k, and WAV using real FFmpeg/ffprobe with zero legacy load", async () => {
    const temp = makeTempDir();
    const appDataDir = path.join(temp, "User Data");
    const exportDir = path.join(temp, "Exports");
    const clipPath = path.join(temp, "input.mp4");
    mkdirSync(appDataDir, { recursive: true });
    mkdirSync(exportDir, { recursive: true });

    const ffmpegBin = path.join(binDir!, "ffmpeg.exe");
    const ffprobeBin = path.join(binDir!, "ffprobe.exe");
    createSyntheticMp4(ffmpegBin, clipPath, 1.0);

    const token = "export-test-tok";
    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      sessionToken: token,
      env: {
        LOCALAPPDATA: temp,
        FFMPEG_PATH: ffmpegBin,
        FFPROBE_PATH: ffprobeBin,
      },
    });
    instance.approveExportDir(exportDir);
    instance.directLinks.add(clipPath);
    const srv = await listenEphemeral(instance.app);
    const headers = { "x-catcut-session": token, "content-type": "application/json" };

    try {
      const baseClip = {
        id: "clip_1",
        name: "clip_1",
        type: "video",
        filePath: clipPath,
        url: clipPath,
        timelineStart: 0,
        duration: 1.0,
        mediaOffset: 0,
        trackIndex: 1,
      };

      // 1. MP4 export (transcode via 480P)
      const mp4Res = await fetch(`${srv.baseUrl}/api/export-video`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          jobId: "job-mp4",
          overlayClips: [baseClip],
          options: { format: "mp4", resolution: "480P", fps: 30, name: "out_mp4", exportTo: exportDir, skipOpenFolder: true },
        }),
      });
      expect(mp4Res.status).toBe(200);
      const mp4Json = (await mp4Res.json()) as { status: string; savedPath: string; details: { format: string } };
      expect(mp4Json.status).toBe("success");
      expect(mp4Json.details.format).toBe("mp4");
      expect(existsSync(mp4Json.savedPath)).toBe(true);
      const mp4Probe = ffprobeJson(ffprobeBin, mp4Json.savedPath);
      expect(mp4Probe.streams.some((s) => s.codec_type === "video")).toBe(true);
      expect(mp4Probe.streams.some((s) => s.codec_type === "audio")).toBe(true);

      // 2. WebM export (VP9 + Opus)
      const webmRes = await fetch(`${srv.baseUrl}/api/export-video`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          jobId: "job-webm",
          overlayClips: [baseClip],
          options: { format: "webm", resolution: "480P", fps: 30, name: "out_webm", exportTo: exportDir, skipOpenFolder: true },
        }),
      });
      expect(webmRes.status).toBe(200);
      const webmJson = (await webmRes.json()) as { status: string; savedPath: string; details: { format: string } };
      expect(webmJson.status).toBe("success");
      expect(webmJson.details.format).toBe("webm");
      const webmProbe = ffprobeJson(ffprobeBin, webmJson.savedPath);
      expect(webmProbe.streams.some((s) => s.codec_name === "vp9")).toBe(true);
      expect(webmProbe.streams.some((s) => s.codec_name === "opus")).toBe(true);

      // 3. Audio-only MP3 320k
      const mp3Res = await fetch(`${srv.baseUrl}/api/export-video`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          jobId: "job-mp3",
          overlayClips: [baseClip],
          options: { exportAudio: true, exportVideo: false, audioFormat: "mp3", name: "out_audio", exportTo: exportDir, skipOpenFolder: true },
        }),
      });
      expect(mp3Res.status).toBe(200);
      const mp3Json = (await mp3Res.json()) as { status: string; savedPath: string; details: { format: string } };
      expect(mp3Json.details.format).toBe("mp3");
      const mp3Probe = ffprobeJson(ffprobeBin, mp3Json.savedPath);
      expect(mp3Probe.streams.some((s) => s.codec_name === "mp3")).toBe(true);

      // 4. Audio-only WAV
      const wavRes = await fetch(`${srv.baseUrl}/api/export-video`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          jobId: "job-wav",
          overlayClips: [baseClip],
          options: { exportAudio: true, exportVideo: false, audioFormat: "wav", name: "out_audio_wav", exportTo: exportDir, skipOpenFolder: true },
        }),
      });
      expect(wavRes.status).toBe(200);
      const wavJson = (await wavRes.json()) as { status: string; savedPath: string; details: { format: string } };
      expect(wavJson.details.format).toBe("wav");
      const wavProbe = ffprobeJson(ffprobeBin, wavJson.savedPath);
      expect(wavProbe.streams.some((s) => s.codec_name === "pcm_s16le")).toBe(true);

      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await srv.close();
      instance.dispose();
    }
  }, 60_000);

  it("enforces exportTo directory allowlist (403), symlink rejection (403), Windows reserved names (400), and ADR 0008 mask fallback", async () => {
    const temp = makeTempDir();
    const appDataDir = path.join(temp, "User Data");
    const approvedDir = path.join(temp, "ApprovedExports");
    const unapprovedDir = path.join(temp, "OutsideDir");
    const clipPath = path.join(temp, "masked_src.mp4");
    mkdirSync(appDataDir, { recursive: true });
    mkdirSync(approvedDir, { recursive: true });
    mkdirSync(unapprovedDir, { recursive: true });

    const ffmpegBin = path.join(binDir!, "ffmpeg.exe");
    const ffprobeBin = path.join(binDir!, "ffprobe.exe");
    createSyntheticMp4(ffmpegBin, clipPath, 1.0);

    const token = "sec-tok";
    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      sessionToken: token,
      env: {
        LOCALAPPDATA: temp,
        FFMPEG_PATH: ffmpegBin,
        FFPROBE_PATH: ffprobeBin,
      },
    });
    instance.approveExportDir(approvedDir);
    instance.directLinks.add(clipPath);
    const srv = await listenEphemeral(instance.app);
    const headers = { "x-catcut-session": token, "content-type": "application/json" };

    try {
      const clipPayload = {
        id: "masked_1",
        name: "masked_1",
        type: "video",
        filePath: clipPath,
        url: clipPath,
        timelineStart: 0,
        duration: 1.0,
        mediaOffset: 0,
        trackIndex: 1,
        maskEnabled: true,
        masks: [{ type: "pen", closed: true, points: [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.5, y: 0.9 }] }],
      };

      // 1. Unapproved exportTo -> 403
      const unapprovedRes = await fetch(`${srv.baseUrl}/api/export-video`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          overlayClips: [clipPayload],
          options: { format: "mp4", exportTo: path.join(unapprovedDir, "evil.mp4") },
        }),
      });
      expect(unapprovedRes.status).toBe(403);

      // 2. Windows reserved basename -> 400
      const reservedRes = await fetch(`${srv.baseUrl}/api/export-video`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          overlayClips: [clipPayload],
          options: { format: "mp4", exportTo: path.join(approvedDir, "CON.mp4") },
        }),
      });
      expect(reservedRes.status).toBe(400);

      // 3. Symlink TOCTOU destination rejection -> 403
      const symlinkTarget = path.join(unapprovedDir, "real_target.mp4");
      writeFileSync(symlinkTarget, "dummy", "utf8");
      const symlinkPath = path.join(approvedDir, "link_out.mp4");
      let symlinkCreated = false;
      try {
        symlinkSync(symlinkTarget, symlinkPath);
        symlinkCreated = true;
      } catch {
        // Skip symlink creation if Windows privilege is unavailable in this environment.
      }
      if (symlinkCreated) {
        const symlinkRes = await fetch(`${srv.baseUrl}/api/export-video`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            overlayClips: [clipPayload],
            options: { format: "mp4", exportTo: symlinkPath },
          }),
        });
        expect(symlinkRes.status).toBe(403);
      }

      // 4. ADR 0008 masked clip export when Python/render_mask_matte.py is absent -> 200 + MASK_MATTE_UNAVAILABLE warning
      const maskedRes = await fetch(`${srv.baseUrl}/api/export-video`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          jobId: "job-masked-adr0008",
          overlayClips: [clipPayload],
          options: { format: "mp4", resolution: "480P", fps: 30, name: "masked_ok", exportTo: approvedDir, skipOpenFolder: true },
        }),
      });
      expect(maskedRes.status).toBe(200);
      const maskedJson = (await maskedRes.json()) as {
        status: string;
        savedPath: string;
        warnings?: Array<{ code: string; message: string }>;
        details: { perfReport: { warnings?: Array<{ code: string; message: string }> } };
      };
      expect(maskedJson.status).toBe("success");
      expect(existsSync(maskedJson.savedPath)).toBe(true);
      expect(statSync(maskedJson.savedPath).size).toBeGreaterThan(1000);
      expect(maskedJson.warnings?.some((w) => w.code === "MASK_MATTE_UNAVAILABLE")).toBe(true);
      expect(maskedJson.details.perfReport.warnings?.some((w) => w.code === "MASK_MATTE_UNAVAILABLE")).toBe(true);

      const reportRes = await fetch(`${srv.baseUrl}/api/export-performance-report/job-masked-adr0008`, { headers });
      expect(reportRes.status).toBe(200);
      const reportJson = (await reportRes.json()) as { warnings?: Array<{ code: string }> };
      expect(reportJson.warnings?.some((w) => w.code === "MASK_MATTE_UNAVAILABLE")).toBe(true);
    } finally {
      await srv.close();
      instance.dispose();
    }
  }, 60_000);

  it("cancels an active export via POST /api/export-cancel and returns 499", async () => {
    const temp = makeTempDir();
    const appDataDir = path.join(temp, "User Data");
    const exportDir = path.join(temp, "Exports");
    const clipPath = path.join(temp, "long_input.mp4");
    mkdirSync(appDataDir, { recursive: true });
    mkdirSync(exportDir, { recursive: true });

    const ffmpegBin = path.join(binDir!, "ffmpeg.exe");
    const ffprobeBin = path.join(binDir!, "ffprobe.exe");
    createSyntheticMp4(ffmpegBin, clipPath, 6.0);

    const token = "cancel-tok";
    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      sessionToken: token,
      env: {
        LOCALAPPDATA: temp,
        FFMPEG_PATH: ffmpegBin,
        FFPROBE_PATH: ffprobeBin,
      },
    });
    instance.approveExportDir(exportDir);
    instance.directLinks.add(clipPath);
    const srv = await listenEphemeral(instance.app);
    const headers = { "x-catcut-session": token, "content-type": "application/json" };

    try {
      const exportPromise = fetch(`${srv.baseUrl}/api/export-video`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          jobId: "job-cancel-1",
          overlayClips: [
            {
              id: "c1",
              name: "c1",
              type: "video",
              filePath: clipPath,
              url: clipPath,
              timelineStart: 0,
              duration: 6.0,
              mediaOffset: 0,
              trackIndex: 1,
            },
          ],
          options: { format: "webm", resolution: "720P", fps: 30, name: "cancelled_out", exportTo: exportDir, skipOpenFolder: true },
        }),
      });

      await new Promise((r) => setTimeout(r, 250));
      const cancelRes = await fetch(`${srv.baseUrl}/api/export-cancel`, {
        method: "POST",
        headers,
        body: JSON.stringify({ jobId: "job-cancel-1" }),
      });
      expect(cancelRes.status).toBe(200);

      const exportRes = await exportPromise;
      expect(exportRes.status).toBe(499);
    } finally {
      await srv.close();
      instance.dispose();
    }
  }, 30_000);

  it("guards buildAtempoFilters(Infinity/0), preserves 403 on unauthorized project media, and blocks directory overwrite in promoteTempFileAtomically", async () => {
    expect(buildAtempoFilters(Number.POSITIVE_INFINITY)).toEqual([]);
    expect(buildAtempoFilters(0)).toEqual([]);

    const temp = makeTempDir();
    const approvedDir = path.join(temp, "Approved");
    mkdirSync(approvedDir, { recursive: true });
    const existingDirTarget = path.join(approvedDir, "existing_dir.mp4");
    mkdirSync(existingDirTarget, { recursive: true });
    const src = path.join(temp, "src.mp4");
    writeFileSync(src, "data");
    expect(() =>
      promoteTempFileAtomically(src, {
        parentDir: approvedDir,
        fileName: "existing_dir.mp4",
        finalPath: existingDirTarget,
      }),
    ).toThrow(/Access denied/);

    // 403 preserved when clip references sibling project file without DirectLink
    const appDataDir = path.join(temp, "User Data");
    mkdirSync(appDataDir, { recursive: true });
    const instance = createApp({ appDataDir, resourcesDir: temp, sessionToken: "t", env: { LOCALAPPDATA: temp } });
    instance.approveExportDir(approvedDir);
    const projA = instance.projectStore.createProject("ProjA");
    const projB = instance.projectStore.createProject("ProjB");
    const projBDir = instance.projectStore.findExistingProjectDir(projB.id)!;
    const projBFile = path.join(projBDir, "videos", "secret.mp4");
    mkdirSync(path.dirname(projBFile), { recursive: true });
    writeFileSync(projBFile, "secret");

    const srv = await listenEphemeral(instance.app);
    try {
      const res = await fetch(`${srv.baseUrl}/api/export-video`, {
        method: "POST",
        headers: { "x-catcut-session": "t", "content-type": "application/json" },
        body: JSON.stringify({
          projectId: projA.id,
          overlayClips: [
            {
              id: "c1",
              type: "audio",
              url: `/api/media/stream?path=${encodeURIComponent(projBFile)}`,
              duration: 1,
              timelineStart: 0,
            },
          ],
          options: { format: "mp3", exportAudio: true, exportTo: approvedDir, skipOpenFolder: true },
        }),
      });
      expect(res.status).toBe(403);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("resolves placed built-in stickers via stickerMediaMap and on-disk /v2-assets/ fallback during FFmpeg export", async () => {
    const binDir = resolveNativeBinDir();
    if (!binDir) return;
    const temp = makeTempDir();
    const appDataDir = path.join(temp, "User Data");
    const approvedDir = path.join(temp, "Exports");
    const distDir = path.join(temp, "dist");
    const uiNextAssetsDir = path.join(distDir, "ui-next", "v2-assets");
    mkdirSync(appDataDir, { recursive: true });
    mkdirSync(approvedDir, { recursive: true });
    mkdirSync(uiNextAssetsDir, { recursive: true });
    writeFileSync(path.join(distDir, "ui-next", "index.html"), "<html></html>");

    // 1x1 valid PNG bytes (used as both uploaded sticker PNG and on-disk v2-assets sticker)
    const png1x1 = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64",
    );
    const v2StickerPath = path.join(uiNextAssetsDir, "red_heart-test.png");
    writeFileSync(v2StickerPath, png1x1);

    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: "stk-tok",
      env: {
        LOCALAPPDATA: temp,
        R2_PUBLIC_DOMAIN: "off",
        FFMPEG_PATH: path.join(binDir, "ffmpeg.exe"),
        FFPROBE_PATH: path.join(binDir, "ffprobe.exe"),
      },
    });
    instance.approveExportDir(approvedDir);

    const proj = instance.projectStore.createProject("StickerExportProj");
    const projDir = instance.projectStore.findExistingProjectDir(proj.id)!;
    const vidPath = path.join(projDir, "videos", "base.mp4");
    mkdirSync(path.dirname(vidPath), { recursive: true });
    createSyntheticMp4(path.join(binDir, "ffmpeg.exe"), vidPath, 1.0);

    const srv = await listenEphemeral(instance.app);
    const headers = { "x-catcut-session": "stk-tok" };

    try {
      // 1) Cache miss -> upload sticker PNG via /api/export/sticker-upload
      const checkRes = await fetch(`${srv.baseUrl}/api/export/sticker-cache-check`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ stickerId: "red_heart", animated: false, fps: 30, size: 64 }),
      });
      expect(checkRes.status).toBe(200);
      const checkJson = (await checkRes.json()) as { hit: boolean; cacheKey: string };
      expect(checkJson.hit).toBe(false);

      const uploadRes = await fetch(`${srv.baseUrl}/api/export/sticker-upload`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/octet-stream", "x-cache-key": checkJson.cacheKey, "x-animated": "0" },
        body: png1x1,
      });
      expect(uploadRes.status).toBe(200);
      const uploadJson = (await uploadRes.json()) as { path: string; isVideo: boolean };
      expect(uploadJson.path).toBeTruthy();

      // 2) Export with BOTH a stickerMediaMap-mapped sticker AND an unmapped /v2-assets/ sticker
      const exportRes = await fetch(`${srv.baseUrl}/api/export-video`, {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({
          projectId: proj.id,
          jobId: "job-sticker-1",
          overlayClips: [
            { id: "v1", type: "video", url: `/projects/${proj.id}/videos/base.mp4`, timelineStart: 0, duration: 1 },
            { id: "s_mapped", type: "sticker", stickerId: "red_heart", url: "/v2-assets/red_heart-test.png", timelineStart: 0, duration: 1 },
            { id: "s_fallback", type: "sticker", stickerId: "red_heart", url: "/v2-assets/red_heart-test.png", timelineStart: 0, duration: 1 },
          ],
          stickerMediaMap: {
            s_mapped: { path: uploadJson.path, isVideo: uploadJson.isVideo },
          },
          options: { format: "mp4", resolution: "480P", name: "sticker_out", exportTo: approvedDir, skipOpenFolder: true },
        }),
      });
      expect(exportRes.status).toBe(200);

      // Poll until done
      let finalStage = "";
      let finalWarnings: unknown[] = [];
      for (let i = 0; i < 40; i += 1) {
        const progRes = await fetch(`${srv.baseUrl}/api/export-progress/job-sticker-1`, { headers });
        const prog = (await progRes.json()) as {
          stage?: string;
          isExporting?: boolean;
          error?: string;
          warnings?: unknown[];
        };
        finalStage = prog.stage ?? "";
        finalWarnings = Array.isArray(prog.warnings) ? prog.warnings : [];
        if (!prog.isExporting) {
          expect(prog.error).toBeUndefined();
          break;
        }
        await new Promise((r) => setTimeout(r, 150));
      }
      expect(finalStage).toBe("Export completed!");
      // Without portable Python, image overlays cannot be rendered and now emit explicit warnings instead of dropping silently.
      expect(finalWarnings).toEqual([
        { code: "OVERLAY_RENDER_FAILED", message: 'Overlay clip "s_mapped" could not be rendered.' },
        { code: "OVERLAY_RENDER_FAILED", message: 'Overlay clip "s_fallback" could not be rendered.' },
      ]);
    } finally {
      await srv.close();
      instance.dispose();
    }
  }, 30_000);

  it("handles lowercase canvasType, percentage position, uniformScale flips, array track flags, bitrateKbps, speed fade-out, filterTintOverlays containment, and un-keyframed sticker overlay routing", async () => {
    // 1. seam-filter: lowercase canvasType, percentage positionX/positionY, uniformScale flip semantics
    const blurLower = buildGlSeamExtractFilter({
      srcMeta: { displayW: 1280, displayH: 720 },
      isImg: false,
      style: { canvasEnabled: true, canvasType: "blur", canvasBlurLevel: 2, positionX: 10, positionY: -20, uniformScale: true, scale: 100, scaleX: -100, scaleY: -100 },
      safeW: 1920,
      safeH: 1080,
      safeFps: 30,
      headPadSec: 0,
      safeDur: 2,
    });
    expect(blurLower.useFilterComplex).toBe(true);
    expect(blurLower.filterStr).toContain("gblur=");
    expect(blurLower.filterStr).not.toContain("hflip");
    expect(blurLower.filterStr).not.toContain("vflip");
    // positionX = 10% of 1920 = +192px, positionY = -20% of 1080 = -216px -> overlay x=192
    expect(blurLower.filterStr).toContain("overlay=x=192");

    const colorFlipped = buildGlSeamExtractFilter({
      srcMeta: { displayW: 720, displayH: 1280 },
      isImg: false,
      style: { canvasEnabled: true, canvasType: "color", canvasColor: "#112233", uniformScale: true, scale: -100, scaleX: 100, scaleY: 100 },
      safeW: 1920,
      safeH: 1080,
      safeFps: 30,
      headPadSec: 0,
      safeDur: 2,
    });
    expect(colorFlipped.filterStr).toContain("#112233");
    expect(colorFlipped.filterStr).toContain("hflip");
    expect(colorFlipped.filterStr).toContain("vflip");

    // 2. video-export-router: array mutedTracks/hiddenTracks, bitrateKbps, speed!=1 fadeOut, tint rejection, un-keyframed sticker in overlayRaw, /v2-assets/ cached copy
    const temp = makeTempDir();
    const distDir = path.join(temp, "dist");
    const uiNextDir = path.join(temp, "ui-next");
    const uiNextAssetsDir = path.join(uiNextDir, "v2-assets");
    const approvedDir = path.join(temp, "exports");
    const outsideTint = path.join(temp, "outside-secret.png");
    mkdirSync(uiNextAssetsDir, { recursive: true });
    mkdirSync(approvedDir, { recursive: true });
    writeFileSync(path.join(uiNextDir, "index.html"), "<html></html>");
    writeFileSync(path.join(uiNextAssetsDir, "badge.png"), Buffer.from("PNGDATA"));
    writeFileSync(outsideTint, Buffer.from("SECRET"));

    const paths = createPathResolver({ appDataDir: path.join(temp, "UserData"), resourcesDir: temp, homedir: temp, cwd: temp, env: { LOCALAPPDATA: temp, CATCUT_ACTIVE_DIST: distDir } });
    paths.ensureCoreDirs();
    mkdirSync(distDir, { recursive: true });
    const settings = createSettingsService({ paths, env: {} });
    const directLinks = createDirectLinkRegistry({ paths });
    const approvedExportDirs = createApprovedExportDirStore({ paths });
    approvedExportDirs.approve(approvedDir);
    const projectStore = createProjectStore({ paths, settings, directLinks });
    const proj = projectStore.createProject("UnitExport");
    const projDir = projectStore.findExistingProjectDir(proj.id)!;
    const vidPath = path.join(projDir, "videos", "main.mp4");
    const audMutedPath = path.join(projDir, "audio", "muted.mp3");
    const audKeepPath = path.join(projDir, "audio", "keep.mp3");
    mkdirSync(path.dirname(vidPath), { recursive: true });
    mkdirSync(path.dirname(audMutedPath), { recursive: true });
    writeFileSync(vidPath, Buffer.alloc(1024, 1));
    writeFileSync(audMutedPath, Buffer.alloc(1024, 2));
    writeFileSync(audKeepPath, Buffer.alloc(1024, 3));

    const ffmpegCalls: string[][] = [];
    const fakeSpawn = ((_cmd: string, args: string[]) => {
      ffmpegCalls.push([...args]);
      const emitter = new EventEmitter();
      const outPath = args[args.length - 1]!;
      if (outPath && outPath !== "-") {
        setImmediate(() => {
          try {
            mkdirSync(path.dirname(outPath), { recursive: true });
            writeFileSync(outPath, Buffer.alloc(2048, 7));
          } catch {
            // ignore
          }
          emitter.emit("close", 0);
        });
      } else {
        setImmediate(() => emitter.emit("close", 0));
      }
      return Object.assign(emitter, {
        pid: 1234,
        stdout: new EventEmitter(),
        stderr: new EventEmitter(),
        stdin: null,
        kill: () => true,
      });
    }) as unknown as typeof import("node:child_process").spawn;

    const exportJobs = createExportJobManager({ paths });
    const proxyQueue = createProxyJobQueue({ settings });
    const app = express();
    app.use(
      createExportVideoRouter({
        paths,
        runtime: {
          getFFmpegBin: () => "ffmpeg",
          getFFprobeBin: () => "ffprobe",
          getPythonBin: () => "",
          getSpawnEnv: () => ({}),
          getBestFastEncoder: async () => ({
            name: "CPU (libx264)",
            isGpu: false,
            clipFlags: "-c:v libx264",
            finalVideoFlags: (b: number) => `-c:v libx264 -b:v ${b}k`,
          }),
          markEncoderFailed: () => {},
        } as never,
        mediaProbe: {
          probeVideoSync: () => ({ displayW: 1280, displayH: 720, fps: 30, duration: 2 }),
          probeAudio: async () => ({ codec: "aac", sampleRate: 44100, channels: 2 }),
        } as never,
        directLinks,
        approvedExportDirs,
        projectStore,
        exportJobs,
        exportReports: createExportReportStore(),
        proxyQueue,
        shellAdapter: { showItemInFolder: () => true } as never,
        spawnFn: fakeSpawn,
      }),
    );
    const srv = await listenEphemeral(app);
    try {
      const res = await fetch(`${srv.baseUrl}/api/export-video`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: proj.id,
          jobId: "job-audit-a",
          mutedTracks: [2],
          hiddenTracks: [5],
          overlayClips: [
            { id: "v_main", type: "video", url: `/projects/${proj.id}/videos/main.mp4`, timelineStart: 0, duration: 2, trackIndex: 1 },
            { id: "v_hidden", type: "video", url: `/projects/${proj.id}/videos/main.mp4`, timelineStart: 0, duration: 2, trackIndex: 5 },
            { id: "a_muted", type: "audio", url: `/projects/${proj.id}/audio/muted.mp3`, timelineStart: 0, duration: 2, trackIndex: 2 },
            { id: "a_keep", type: "audio", url: `/projects/${proj.id}/audio/keep.mp3`, timelineStart: 0, duration: 2, speed: 2, fadeOut: 0.5, trackIndex: 3 },
            { id: "s_unkf", type: "sticker", url: "/v2-assets/badge.png", timelineStart: 0, duration: 1 },
          ],
          filterTintOverlays: [{ path: outsideTint, start: 0, end: 1 }],
          preRenderedAnimClips: { v_main: outsideTint },
          options: { format: "mp4", resolution: "1080P", bitrateKbps: 25000, name: "audit_a", exportTo: approvedDir, skipOpenFolder: true },
        }),
      });
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        details: { bitrate: string };
        warnings?: Array<{ code: string; message: string }>;
      };
      // bitrateKbps applied as custom bitrate
      expect(json.details.bitrate).toBe("25000kbps");
      // outside filterTintOverlays rejected with warning, and never passed to FFmpeg
      expect(json.warnings?.some((w) => w.code === "OVERLAY_REJECTED")).toBe(true);
      expect(ffmpegCalls.some((args) => args.includes(outsideTint))).toBe(false);
      // sibling ui-next/v2-assets sticker materialized into cacheDir/stickers and routed to overlayRaw (not baseRaw)
      expect(existsSync(path.join(paths.cacheDir, "stickers", "badge.png"))).toBe(true);
      expect(json.warnings?.some((w) => w.code === "OVERLAY_RENDER_FAILED" && w.message.includes("s_unkf"))).toBe(true);
      // mutedTracks: [2] skipped track 2 audio, kept track 3 audio; speed=2 fadeOut=0.5 uses duration=2 -> st=1.500
      expect(ffmpegCalls.some((args) => args.includes(audMutedPath))).toBe(false);
      const keepAudioCall = ffmpegCalls.find((args) => args.includes(audKeepPath));
      expect(keepAudioCall).toBeTruthy();
      const afIdx = keepAudioCall!.indexOf("-af");
      expect(keepAudioCall![afIdx + 1]).toContain("afade=t=out:st=1.500:d=0.500");
      // final FFmpeg command enforces -protocol_whitelist file,pipe
      const finalCall = ffmpegCalls[ffmpegCalls.length - 1]!;
      const pwIdx = finalCall.indexOf("-protocol_whitelist");
      expect(pwIdx).toBeGreaterThan(-1);
      expect(finalCall[pwIdx + 1]).toBe("file,pipe");
    } finally {
      await srv.close();
      exportJobs.dispose();
      proxyQueue.dispose();
      projectStore.dispose();
    }
  });
});
