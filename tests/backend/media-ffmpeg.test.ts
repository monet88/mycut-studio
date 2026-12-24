import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import http from "node:http";
import { createTempDirManager } from "../helpers/temp-dir";
import { createApp } from "../../src/backend/app/createApp";
import { createSettingsService } from "../../src/backend/core/settings";
import { createPathResolver } from "../../src/backend/core/paths";
import { runFfmpeg } from "../../src/backend/export/runner";
import { ChildProcessRegistry } from "../../src/backend/jobs/registry";
import { createMediaProbeService } from "../../src/backend/media/ffprobe";
import { createRuntimeService } from "../../src/backend/platform/runtime";

const ROOT = path.resolve(__dirname, "../..");
const { makeTempDir, cleanupTempDirs } = createTempDirManager("catcut-ffmpeg-");

function resolveNativeBinDir(): string {
  const candidates = [path.join(ROOT, "native", "bin"), path.join(ROOT, "out", "runtime", "bin")];
  for (const dir of candidates) {
    if (existsSync(path.join(dir, "ffmpeg.exe")) && existsSync(path.join(dir, "ffprobe.exe"))) {
      return dir;
    }
  }
  throw new Error("Staged native/bin FFmpeg/ffprobe binaries are missing. Run pnpm native:fetch first.");
}

afterEach(() => {
  cleanupTempDirs();
});

describe("synthetic FFmpeg/ffprobe integration", () => {
  it("probes dimensions, duration, fps, audio, and rotation tag on a generated clip and cancels runFfmpeg cleanly", async () => {
    const temp = makeTempDir();
    const binDir = resolveNativeBinDir();
    const ffmpegBin = path.join(binDir, "ffmpeg.exe");
    const ffprobeBin = path.join(binDir, "ffprobe.exe");
    const rawClipPath = path.join(temp, "synthetic_base.mp4");
    const clipPath = path.join(temp, "synthetic_rotated.mp4");
    const outPath = path.join(temp, "transcoded.mp4");

    execFileSync(
      ffmpegBin,
      [
        "-y",
        "-f",
        "lavfi",
        "-i",
        "testsrc=duration=1.2:size=320x240:rate=30",
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=1.2:sample_rate=44100",
        "-c:v",
        "libx264",
        "-preset",
        "ultrafast",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "64k",
        rawClipPath,
      ],
      { windowsHide: true, stdio: "ignore", timeout: 20_000 },
    );

    execFileSync(
      ffmpegBin,
      ["-y", "-display_rotation:v:0", "90", "-i", rawClipPath, "-c", "copy", clipPath],
      { windowsHide: true, stdio: "ignore", timeout: 20_000 },
    );

    expect(existsSync(clipPath)).toBe(true);

    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp });
    const runtime = createRuntimeService({
      paths,
      env: { FFMPEG_PATH: ffmpegBin, FFPROBE_PATH: ffprobeBin },
    });
    const probe = createMediaProbeService({ runtime });

    const video = await probe.probeVideo(clipPath);
    expect(video).not.toBeNull();
    expect(video?.codedW).toBe(320);
    expect(video?.codedH).toBe(240);
    expect(video?.displayW).toBe(240);
    expect(video?.displayH).toBe(320);
    expect(Math.abs(video?.rotation ?? 0)).toBe(90);
    expect(video?.fps).toBeCloseTo(30, 0);
    expect(video?.duration).toBeGreaterThan(1.0);
    expect(video?.duration).toBeLessThan(2.0);
    expect(video?.codec).toBe("h264");

    const audio = await probe.probeAudio(clipPath);
    expect(audio).toMatchObject({ codec: "aac", sampleRate: 44_100, channels: 1 });

    const duration = await probe.probeDuration(clipPath);
    expect(duration).toBeGreaterThan(1.0);

    // Transcode via export/runner and confirm progress reporting + output file creation.
    const progressSec: number[] = [];
    const childReg = new ChildProcessRegistry();
    const run = await runFfmpeg(
      "synthetic-transcode",
      `"${ffmpegBin}" -y -i "${clipPath}" -c:v libx264 -preset ultrafast -c:a copy -stats_period 0.05 "${outPath}"`,
      childReg,
      {
        getFfmpegPath: () => `"${ffmpegBin}"`,
        getSpawnEnv: () => runtime.getSpawnEnv(),
        onProgressSec: (sec) => progressSec.push(sec),
        timeoutMs: 20_000,
      },
    );
    expect(run.exitCode).toBe(0);
    expect(progressSec.length).toBeGreaterThan(0);
    expect(statSync(outPath).size).toBeGreaterThan(500);
    expect(childReg.size).toBe(0);

    // Cancel a long encode cleanly and confirm child process exits.
    const cancelReg = new ChildProcessRegistry();
    const longOut = path.join(temp, "cancelled.mp4");
    const longPromise = runFfmpeg(
      "synthetic-cancel",
      `"${ffmpegBin}" -y -f lavfi -i testsrc=duration=120:size=640x480:rate=30 -c:v libx264 -preset slow "${longOut}"`,
      cancelReg,
      {
        getFfmpegPath: () => `"${ffmpegBin}"`,
        getSpawnEnv: () => runtime.getSpawnEnv(),
        timeoutMs: 20_000,
      },
    );

    const startedAt = Date.now();
    while (cancelReg.size === 0 && Date.now() - startedAt < 5_000) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    expect(cancelReg.size).toBe(1);
    const killed = cancelReg.killAll();
    expect(killed).toBe(1);
    await expect(longPromise).rejects.toThrow(/exit code/i);
    expect(cancelReg.size).toBe(0);
  }, 30_000);

  it("persists proxyStatus and proxyUrl to project_config.json when createApp proxyQueue skips or completes", async () => {
    const temp = makeTempDir();
    const binDir = resolveNativeBinDir();
    const ffmpegBin = path.join(binDir, "ffmpeg.exe");
    const ffprobeBin = path.join(binDir, "ffprobe.exe");
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp, env: { LOCALAPPDATA: temp } });
    const settings = createSettingsService({ paths, env: {} });
    const token = "proxy-persist-tok";
    const instance = createApp({
      paths,
      settings,
      sessionToken: token,
      env: { FFMPEG_PATH: ffmpegBin, FFPROBE_PATH: ffprobeBin, CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const server = http.createServer(instance.app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("Expected numeric loopback address");
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    const headers = { "x-catcut-session": token, "content-type": "application/json" };

    try {
      const created = instance.projectStore.createProject("Proxy Persist");
      const clipPath = path.join(created.projectDir!, "videos", "src720.mp4");
      execFileSync(
        ffmpegBin,
        [
          "-y",
          "-f",
          "lavfi",
          "-i",
          "testsrc=duration=0.6:size=1280x720:rate=15",
          "-f",
          "lavfi",
          "-i",
          "sine=frequency=440:duration=0.6:sample_rate=44100",
          "-c:v",
          "libx264",
          "-preset",
          "ultrafast",
          "-pix_fmt",
          "yuv420p",
          "-c:a",
          "aac",
          clipPath,
        ],
        { windowsHide: true, stdio: "ignore", timeout: 20_000 },
      );

      const url = `/projects/${encodeURIComponent(created.id)}/videos/src720.mp4`;
      await instance.projectStore.updateConfig(created.id, (cfg) => {
        cfg.mediaAssets = [
          { id: "asset_skip", type: "video", url, filePath: clipPath, proxyStatus: "generating" },
          { id: "asset_done", type: "video", url, filePath: clipPath, proxyStatus: "generating" },
        ];
      });

      // onSkip("none") persists proxyStatus="none" when proxies are disabled.
      settings.write({ isProxyEnabled: false });
      const skipRes = await fetch(`${baseUrl}/api/generate-proxy`, {
        method: "POST",
        headers,
        body: JSON.stringify({ projectId: created.id, assetId: "asset_skip", filePath: clipPath }),
      });
      expect(skipRes.status).toBe(200);
      const skipDeadline = Date.now() + 5_000;
      let skipAsset = instance.projectStore.readProjectConfig(created.id)?.mediaAssets?.find((a) => a.id === "asset_skip");
      while (Date.now() < skipDeadline && skipAsset?.proxyStatus !== "none") {
        await new Promise((resolve) => setTimeout(resolve, 50));
        skipAsset = instance.projectStore.readProjectConfig(created.id)?.mediaAssets?.find((a) => a.id === "asset_skip");
      }
      expect(skipAsset?.proxyStatus).toBe("none");

      // onComplete("ready") persists proxyUrl and proxyStatus="ready".
      settings.write({ isProxyEnabled: true, proxyResolution: "360P" });
      const runRes = await fetch(`${baseUrl}/api/generate-proxy`, {
        method: "POST",
        headers,
        body: JSON.stringify({ projectId: created.id, assetId: "asset_done", filePath: clipPath, resolution: "360P" }),
      });
      expect(runRes.status).toBe(200);
      const deadline = Date.now() + 20_000;
      let doneAsset = instance.projectStore.readProjectConfig(created.id)?.mediaAssets?.find((a) => a.id === "asset_done");
      while (Date.now() < deadline && doneAsset?.proxyStatus !== "ready") {
        await new Promise((resolve) => setTimeout(resolve, 100));
        doneAsset = instance.projectStore.readProjectConfig(created.id)?.mediaAssets?.find((a) => a.id === "asset_done");
      }
      expect(doneAsset?.proxyStatus).toBe("ready");
      expect(doneAsset?.proxyUrl).toBe(`/projects/${created.id}/cache/proxies/src720_proxy360p.mp4`);
    } finally {
      await new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      });
      instance.dispose();
    }
  }, 30_000);

  it("extracts revisioned JPEG poster thumbnails surviving clear-cache and probes real video/audio on upload-stream and link-media", async () => {
    const temp = makeTempDir();
    const binDir = resolveNativeBinDir();
    const ffmpegBin = path.join(binDir, "ffmpeg.exe");
    const ffprobeBin = path.join(binDir, "ffprobe.exe");
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp, env: { LOCALAPPDATA: temp } });
    const settings = createSettingsService({ paths, env: {} });
    const token = "poster-probe-tok";
    const instance = createApp({
      paths,
      settings,
      sessionToken: token,
      env: { FFMPEG_PATH: ffmpegBin, FFPROBE_PATH: ffprobeBin, CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const server = http.createServer(instance.app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("Expected numeric loopback address");
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    const authHeaders = { "x-catcut-session": token };

    try {
      const created = instance.projectStore.createProject("Poster Probe");
      const src1 = path.join(temp, "src1.mp4");
      const src2 = path.join(temp, "src2.mp4");
      const tone = path.join(temp, "tone.wav");
      execFileSync(
        ffmpegBin,
        ["-y", "-f", "lavfi", "-i", "testsrc=duration=0.8:size=640x360:rate=24", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", src1],
        { windowsHide: true, stdio: "ignore", timeout: 20_000 },
      );
      execFileSync(
        ffmpegBin,
        ["-y", "-f", "lavfi", "-i", "color=c=blue:duration=1.2:size=1280x720:rate=30", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", src2],
        { windowsHide: true, stdio: "ignore", timeout: 20_000 },
      );
      execFileSync(
        ffmpegBin,
        ["-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=0.9:sample_rate=44100", tone],
        { windowsHide: true, stdio: "ignore", timeout: 20_000 },
      );

      // 1. upload-stream video probes real metadata + extracts poster in /projects/:id/thumbnails/
      const upRes = await fetch(
        `${baseUrl}/api/projects/${created.id}/upload-stream?name=src1.mp4&type=video&isProxyEnabled=false`,
        {
          method: "POST",
          headers: authHeaders,
          body: readFileSync(src1),
        },
      );
      expect(upRes.status).toBe(200);
      const upJson = (await upRes.json()) as { asset: Record<string, unknown> };
      expect(Number(upJson.asset.duration)).toBeCloseTo(0.8, 1);
      expect(upJson.asset.width).toBe(640);
      expect(upJson.asset.height).toBe(360);
      expect(upJson.asset.fps).toBe(24);
      const upThumb = String(upJson.asset.thumbnailUrl ?? "");
      expect(upThumb).toMatch(new RegExp(`^/projects/${created.id}/thumbnails/.+_poster\\.jpg\\?t=`));

      const thumbGet1 = await fetch(`${baseUrl}${upThumb}`, { headers: authHeaders });
      expect(thumbGet1.status).toBe(200);
      expect(thumbGet1.headers.get("content-type")).toMatch(/image\/jpeg/i);
      expect(thumbGet1.headers.get("cache-control")).toContain("immutable");

      // Poster survives clear-cache
      const clearRes = await fetch(`${baseUrl}/api/projects/${created.id}/clear-cache`, {
        method: "POST",
        headers: authHeaders,
      });
      expect(clearRes.status).toBe(200);
      const thumbGetAfterClear = await fetch(`${baseUrl}${upThumb}`, { headers: authHeaders });
      expect(thumbGetAfterClear.status).toBe(200);

      // 2. link-media audio probes real duration via probeDuration (not 20s fallback)
      const linkAudioRes = await fetch(`${baseUrl}/api/projects/${created.id}/link-media`, {
        method: "POST",
        headers: { ...authHeaders, "content-type": "application/json" },
        body: JSON.stringify({ filePath: tone }),
      });
      expect(linkAudioRes.status).toBe(200);
      const linkAudioJson = (await linkAudioRes.json()) as { asset: Record<string, unknown> };
      expect(Number(linkAudioJson.asset.duration)).toBeCloseTo(0.9, 1);

      // 3. link-media video + relinkAssetId updates poster with new cache-busting token
      const linkVidRes = await fetch(`${baseUrl}/api/projects/${created.id}/link-media`, {
        method: "POST",
        headers: { ...authHeaders, "content-type": "application/json" },
        body: JSON.stringify({ filePath: src1, isProxyEnabled: false }),
      });
      expect(linkVidRes.status).toBe(200);
      const linkVidJson = (await linkVidRes.json()) as { asset: Record<string, unknown> };
      const firstThumb = String(linkVidJson.asset.thumbnailUrl ?? "");
      expect(firstThumb).toMatch(new RegExp(`^/projects/${created.id}/thumbnails/.+_poster\\.jpg\\?t=`));
      expect(linkVidJson.asset.fps).toBe(24);

      const relinkRes = await fetch(`${baseUrl}/api/projects/${created.id}/link-media`, {
        method: "POST",
        headers: { ...authHeaders, "content-type": "application/json" },
        body: JSON.stringify({
          filePath: src2,
          relinkAssetId: linkVidJson.asset.id,
          isProxyEnabled: false,
        }),
      });
      expect(relinkRes.status).toBe(200);
      const relinkJson = (await relinkRes.json()) as { asset: Record<string, unknown> };
      const secondThumb = String(relinkJson.asset.thumbnailUrl ?? "");
      expect(secondThumb).toMatch(new RegExp(`^/projects/${created.id}/thumbnails/.+_poster\\.jpg\\?t=`));
      expect(secondThumb).not.toBe(firstThumb);
      expect(relinkJson.asset.width).toBe(1280);
      expect(relinkJson.asset.height).toBe(720);
      expect(relinkJson.asset.fps).toBe(30);
      const thumbGet2 = await fetch(`${baseUrl}${secondThumb}`, { headers: authHeaders });
      expect(thumbGet2.status).toBe(200);
    } finally {
      await new Promise<void>((resolve) => {
        server.closeAllConnections?.();
        server.close(() => resolve());
      });
      instance.dispose();
    }
  }, 30_000);
});
