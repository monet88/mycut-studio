import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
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
});
