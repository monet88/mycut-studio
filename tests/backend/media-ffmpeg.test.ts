import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createPathResolver } from "../../src/backend/core/paths";
import { runFfmpeg } from "../../src/backend/export/runner";
import { ChildProcessRegistry } from "../../src/backend/jobs/registry";
import { createMediaProbeService } from "../../src/backend/media/ffprobe";
import { createRuntimeService } from "../../src/backend/platform/runtime";

const ROOT = path.resolve(__dirname, "../..");
const tempDirs: string[] = [];

function resolveNativeBinDir(): string {
  const candidates = [path.join(ROOT, "native", "bin"), path.join(ROOT, "out", "runtime", "bin")];
  for (const dir of candidates) {
    if (existsSync(path.join(dir, "ffmpeg.exe")) && existsSync(path.join(dir, "ffprobe.exe"))) {
      return dir;
    }
  }
  throw new Error("Staged native/bin FFmpeg/ffprobe binaries are missing. Run pnpm native:fetch first.");
}

function makeTempDir(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "catcut-ffmpeg-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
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
      `"${ffmpegBin}" -y -i "${clipPath}" -c:v libx264 -preset ultrafast -c:a copy "${outPath}"`,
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
});
