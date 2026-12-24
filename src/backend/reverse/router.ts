import { spawn as nodeSpawn } from "node:child_process";
import nodeFs from "node:fs";
import nodeOs from "node:os";
import path from "node:path";
import express, { type Router } from "express";
import { isValidProjectId, sanitizeSafeFileName } from "../../shared/contracts";
import { HttpError, errorMessage } from "../core/errors";
import { isPathInsideRoot, isSymlink, resolveContainedPath, type BackendPaths } from "../core/paths";
import type { SettingsService } from "../core/settings";
import type { ApprovedExportDirStore } from "../export/approved-dirs";
import { JobRegistry } from "../jobs/registry";
import type { DirectLinkRegistry } from "../media/direct-links";
import type { MediaProbeService } from "../media/ffprobe";
import { buildProxyFfmpegArgs, getProxyPreset } from "../media/proxy";
import type { EncoderSpec, RuntimeService } from "../platform/runtime";
import { spawnWithAbort } from "../platform/stt-runner";
import { resolveProjectMediaPath } from "../projects/media-path";
import type { ProjectStore } from "../projects/store";

export interface ReverseRouterDeps {
  paths: BackendPaths;
  settings: Pick<SettingsService, "read">;
  runtime: Pick<
    RuntimeService,
    "getFFmpegBin" | "getSpawnEnv" | "getProxyEncoderChain" | "getSafeHwDecodeFlag" | "markEncoderFailed"
  >;
  mediaProbe: Pick<MediaProbeService, "probeVideo" | "probeAudio">;
  projectStore: Pick<ProjectStore, "findExistingProjectDir" | "readProjectConfig">;
  directLinks?: Pick<DirectLinkRegistry, "isAllowed">;
  approvedExportDirs?: Pick<ApprovedExportDirStore, "getAllowedRoots">;
  fs?: typeof nodeFs;
  spawnFn?: typeof nodeSpawn;
  totalMemBytes?: number;
  cpuCount?: number;
  now?: () => number;
}

export interface ReverseRouterHandle {
  router: Router;
  dispose: () => void;
}

interface ReverseProgressEntry {
  progress: number;
  stage: string;
  updatedAt: number;
}

interface ReverseJobState {
  controller: AbortController;
}

const SAFE_REVERSE_JOB_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

function getReverseEncodeFlags(encoder: EncoderSpec, cpuThreads: number): string[] {
  const name = encoder.name || "";
  if (encoder.isGpu) {
    if (name.includes("NVENC")) {
      return [
        "-c:v",
        "h264_nvenc",
        "-preset",
        "p1",
        "-rc",
        "vbr",
        "-cq",
        "26",
        "-b:v",
        "0",
        "-maxrate",
        "25M",
        "-bufsize",
        "50M",
        "-pix_fmt",
        "yuv420p",
        "-g",
        "30",
      ];
    }
    if (name.includes("AMF")) {
      return [
        "-c:v",
        "h264_amf",
        "-quality",
        "speed",
        "-rc",
        "cqp",
        "-qp_i",
        "25",
        "-qp_p",
        "25",
        "-pix_fmt",
        "yuv420p",
        "-g",
        "30",
      ];
    }
    if (name.includes("QuickSync")) {
      return ["-c:v", "h264_qsv", "-preset", "veryfast", "-global_quality", "25", "-pix_fmt", "nv12", "-g", "30"];
    }
    if (name.includes("MediaFoundation")) {
      return ["-c:v", "h264_mf", "-scenario", "1", "-b:v", "18M", "-pix_fmt", "yuv420p", "-g", "30"];
    }
  }
  return [
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-crf",
    "23",
    "-threads",
    String(cpuThreads),
    "-pix_fmt",
    "yuv420p",
    "-g",
    "30",
  ];
}

function computeReverseCpuThreads(cpuCount: number): number {
  const safeCpus = Math.max(2, cpuCount || 4);
  return Math.max(2, Math.min(6, Math.floor(safeCpus * 0.6)));
}

function isCancelledError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const typed = err as { isCancelled?: unknown; name?: unknown; message?: unknown };
  if (typed.isCancelled === true || typed.name === "AbortError") return true;
  return typeof typed.message === "string" && /cancel|abort/i.test(typed.message);
}

export function createReverseRouter(deps: ReverseRouterDeps): ReverseRouterHandle {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const spawnFn = deps.spawnFn ?? nodeSpawn;
  const now = deps.now ?? Date.now;
  const jsonParser = express.json({ limit: "2mb" });
  const registry = new JobRegistry<ReverseProgressEntry, ReverseJobState>({ now });
  const activeJobIds = new Set<string>();

  const setProgress = (jobId: string | undefined, progress: number, stage: string) => {
    if (!jobId) return;
    registry.setProgress(jobId, {
      progress: Math.max(0, Math.min(100, Math.round(progress))),
      stage,
      updatedAt: now(),
    });
  };

  router.get("/api/video/reverse/progress/:jobId", (req, res) => {
    const jobId = String(req.params.jobId || "");
    const entry = registry.getProgress(jobId);
    res.json(entry ?? { progress: 0, stage: "preparing" });
  });

  router.post("/api/video/reverse/cancel", jsonParser, (req, res) => {
    const bodyJobId = typeof req.body?.jobId === "string" ? req.body.jobId.slice(0, 64) : "";
    const targets = bodyJobId ? [bodyJobId] : Array.from(activeJobIds);
    let killed = 0;
    for (const id of targets) {
      const job = registry.getJob(id);
      if (job) {
        job.state?.controller.abort();
        killed += 1;
      }
    }
    if (targets.length > 0) {
      registry.cancel(targets);
    }
    res.json({ success: true, killed });
  });

  router.post("/api/video/reverse", jsonParser, async (req, res) => {
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as {
      videoUrl?: unknown;
      projectId?: unknown;
      jobId?: unknown;
      clipStart?: unknown;
      clipDuration?: unknown;
      reverseAudio?: unknown;
    };

    const rawVideoUrl = typeof body.videoUrl === "string" ? body.videoUrl.trim() : "";
    if (!rawVideoUrl) {
      res.status(400).json({ error: "No videoUrl provided" });
      return;
    }

    const rawProjectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
    if (rawProjectId && !isValidProjectId(rawProjectId)) {
      res.status(400).json({ error: "Invalid projectId" });
      return;
    }

    const rawJobId = typeof body.jobId === "string" ? body.jobId.trim() : "";
    if (rawJobId && !SAFE_REVERSE_JOB_ID_RE.test(rawJobId)) {
      res.status(400).json({ error: "Invalid jobId" });
      return;
    }
    const jobId = rawJobId || `rev_${now()}_${Math.random().toString(36).slice(2, 7)}`;
    if (activeJobIds.has(jobId)) {
      res.status(409).json({ error: "Reverse job is already running" });
      return;
    }

    const controller = new AbortController();
    const job = registry.register(jobId, {
      state: { controller },
      onCancel: () => controller.abort(),
    });
    activeJobIds.add(jobId);

    const onClientClose = () => {
      if (!res.writableEnded) {
        controller.abort();
        registry.cancel([jobId]);
      }
    };
    res.on("close", onClientClose);

    let tempDir: string | null = null;
    let outputPath: string | null = null;
    let tempOutputPath: string | null = null;

    const cleanupTempDir = () => {
      if (tempDir && fsImpl.existsSync(tempDir)) {
        try {
          fsImpl.rmSync(tempDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 50 });
        } catch {
          // Ignore temp dir cleanup failure.
        }
        tempDir = null;
      }
    };

    const cleanupOutputFile = () => {
      for (const p of [tempOutputPath, outputPath]) {
        if (p && fsImpl.existsSync(p)) {
          try {
            fsImpl.unlinkSync(p);
          } catch {
            // Ignore partial output cleanup failure.
          }
        }
      }
    };

    try {
      setProgress(jobId, 4, "preparing");

      const targetProjectId = rawProjectId || "default";
      const existingProjectDir = rawProjectId ? deps.projectStore.findExistingProjectDir(rawProjectId) : null;
      if (rawProjectId && !existingProjectDir) {
        res.status(404).json({ error: "Target project not found" });
        return;
      }
      const projectDir = existingProjectDir ?? path.join(deps.paths.draftsDir, targetProjectId);
      if (!isPathInsideRoot(deps.paths.draftsDir, projectDir) && existingProjectDir === null) {
        res.status(403).json({ error: "Access denied: invalid project directory" });
        return;
      }

      let mediaAssets: Array<{ id?: string; url?: string; filePath?: string }> = [];
      if (rawProjectId && existingProjectDir) {
        try {
          const cfg = deps.projectStore.readProjectConfig(rawProjectId);
          if (cfg && Array.isArray(cfg.mediaAssets)) {
            mediaAssets = cfg.mediaAssets as Array<{ id?: string; url?: string; filePath?: string }>;
          }
        } catch {
          // Proceed with direct path resolution if config is unavailable.
        }
      }

      const inputPath = resolveProjectMediaPath({
        paths: deps.paths,
        directLinks: deps.directLinks,
        approvedExportDirs: deps.approvedExportDirs,
        projectId: targetProjectId,
        projectDir,
        rawUrl: rawVideoUrl,
        mediaAssets,
        resolveProjectDir: (id) => deps.projectStore.findExistingProjectDir(id),
        fs: fsImpl,
      });

      if (!inputPath || !fsImpl.existsSync(inputPath)) {
        res.status(404).json({ error: "Input media file not found" });
        return;
      }

      const videosDir = path.join(projectDir, "videos");
      if (isSymlink(projectDir, fsImpl) || isSymlink(videosDir, fsImpl)) {
        res.status(403).json({ error: "Access denied: symlinked project directory" });
        return;
      }
      if (!fsImpl.existsSync(videosDir)) {
        fsImpl.mkdirSync(videosDir, { recursive: true });
      }
      if (!resolveContainedPath(videosDir, [projectDir], fsImpl)) {
        res.status(403).json({ error: "Access denied: invalid videos directory" });
        return;
      }

      const safeBaseName = sanitizeSafeFileName(path.basename(inputPath)) || "video.mp4";
      const fileName = `reversed_${now()}_${safeBaseName}`;
      outputPath = path.join(videosDir, fileName);
      tempOutputPath = path.join(videosDir, `${fileName}.tmp.mp4`);
      if (!isPathInsideRoot(videosDir, outputPath) || isSymlink(outputPath, fsImpl) || isSymlink(tempOutputPath, fsImpl)) {
        res.status(403).json({ error: "Access denied: invalid output path" });
        return;
      }

      const [probe, audioMeta] = await Promise.all([
        deps.mediaProbe.probeVideo(inputPath),
        deps.mediaProbe.probeAudio(inputPath),
      ]);
      const hasAudio = Boolean(audioMeta);

      if (controller.signal.aborted || job.isCancelled()) {
        res.status(499).json({ error: "Reverse cancelled" });
        return;
      }

      const probedDur = probe?.duration && Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 0;
      const clipStartRaw = Number(body.clipStart);
      const clipDurRaw = Number(body.clipDuration);
      const hasClipRange =
        Number.isFinite(clipStartRaw) &&
        clipStartRaw >= 0 &&
        Number.isFinite(clipDurRaw) &&
        clipDurRaw > 0.05 &&
        probedDur > 0;
      const trimStart = hasClipRange ? Math.min(Math.max(0, clipStartRaw), Math.max(0, probedDur - 0.05)) : 0;
      const trimEnd = hasClipRange ? Math.min(probedDur, trimStart + clipDurRaw) : probedDur;
      const reverseDur = trimEnd > trimStart ? trimEnd - trimStart : probedDur;
      const trimmedToClip = Boolean(hasClipRange && (trimStart > 0.02 || trimEnd < probedDur - 0.05));

      const displayW = probe?.displayW || 1920;
      const displayH = probe?.displayH || 1080;
      const fps = probe?.fps || 30;
      const totalMemGb = (deps.totalMemBytes ?? nodeOs.totalmem()) / 1024 ** 3;
      const is4k = displayW * displayH > 2_500_000;
      const chunkSec =
        totalMemGb >= 14
          ? is4k
            ? 4.5
            : fps > 45
              ? 6
              : 8
          : totalMemGb >= 7.5
            ? is4k
              ? 3.5
              : fps > 45
                ? 5
                : 6
            : is4k
              ? 2.5
              : 4.5;
      const concurrency = Math.max(displayW, displayH) >= 3840 ? 1 : totalMemGb >= 14 ? (is4k ? 2 : 3) : totalMemGb >= 7.5 ? 2 : 1;
      const reverseAudio = body.reverseAudio !== false;
      const totalThreads = computeReverseCpuThreads(deps.cpuCount ?? nodeOs.cpus()?.length ?? 4);
      const workerThreads = Math.max(2, Math.floor(totalThreads / concurrency));

      const encoderChain = await deps.runtime.getProxyEncoderChain();
      let encoderIdx = 0;
      const rawHwFlag = probe
        ? await deps.runtime.getSafeHwDecodeFlag(encoderChain[0]!, probe, inputPath)
        : "";
      const hwDecodeArgs = rawHwFlag.trim() ? rawHwFlag.trim().split(/\s+/) : [];

      const runWithEncoderFallback = async (
        buildArgs: (encodeFlags: string[], hwArgs: string[]) => string[],
        threads: number,
      ): Promise<void> => {
        let localIdx = encoderIdx;
        let allowHwDecode = hwDecodeArgs.length > 0;
        while (localIdx < encoderChain.length) {
          const encoder = encoderChain[localIdx]!;
          const encodeFlags = getReverseEncodeFlags(encoder, threads);
          const hwArgs = encoder.isGpu && allowHwDecode ? hwDecodeArgs : [];
          try {
            await spawnWithAbort(deps.runtime.getFFmpegBin(), buildArgs(encodeFlags, hwArgs), {
              env: deps.runtime.getSpawnEnv(),
              timeoutMs: 300_000,
              signal: controller.signal,
              spawnFn,
            });
            return;
          } catch (err) {
            if (controller.signal.aborted || job.isCancelled() || isCancelledError(err)) {
              throw err;
            }
            if (allowHwDecode) {
              allowHwDecode = false;
              continue;
            }
            if (encoder.isGpu && localIdx < encoderChain.length - 1) {
              deps.runtime.markEncoderFailed(encoder.name);
              localIdx += 1;
              if (encoderIdx < localIdx) encoderIdx = localIdx;
              continue;
            }
            throw err;
          }
        }
      };

      setProgress(jobId, 8, "reversing");

      if (reverseDur > chunkSec + 0.75) {
        tempDir = path.join(videosDir, `.rev_tmp_${now()}_${Math.random().toString(36).slice(2, 7)}`);
        fsImpl.mkdirSync(tempDir, { recursive: true });

        const slices: Array<{ start: number; dur: number }> = [];
        for (let cursor = trimStart; cursor < trimEnd - 0.02; cursor += chunkSec) {
          const dur = Math.min(chunkSec, trimEnd - cursor);
          if (dur > 0.02) slices.push({ start: cursor, dur });
        }

        const totalChunks = slices.length;
        const tasks = slices
          .map((slice, idx) => ({ slice, outIdx: totalChunks - 1 - idx }))
          .sort((a, b) => a.outIdx - b.outIdx);
        const chunkOutputs = Array.from<string>({ length: totalChunks });
        let nextTask = 0;
        let completedChunks = 0;

        const runWorker = async () => {
          for (;;) {
            if (controller.signal.aborted || job.isCancelled()) {
              throw new Error("Reverse cancelled");
            }
            const taskIdx = nextTask++;
            if (taskIdx >= tasks.length) return;
            const { slice, outIdx } = tasks[taskIdx]!;
            const chunkPath = path.join(tempDir!, `chunk_${String(outIdx).padStart(4, "0")}.mp4`);
            await runWithEncoderFallback(
              (encodeFlags, hwArgs) => [
                "-y",
                ...hwArgs,
                "-ss",
                slice.start.toFixed(3),
                "-t",
                slice.dur.toFixed(3),
                "-i",
                inputPath,
                "-map",
                "0:v:0",
                "-vf",
                "reverse,setpts=PTS-STARTPTS",
                ...encodeFlags,
                "-video_track_timescale",
                "90000",
                "-an",
                "-dn",
                "-sn",
                chunkPath,
              ],
              workerThreads,
            );
            chunkOutputs[outIdx] = chunkPath;
            completedChunks += 1;
            setProgress(jobId, 8 + (completedChunks / totalChunks) * 78, "reversing");
          }
        };

        const workerResults = await Promise.allSettled(
          Array.from({ length: Math.min(concurrency, totalChunks) }, () => runWorker()),
        );
        const firstRejected = workerResults.find((r): r is PromiseRejectedResult => r.status === "rejected");
        if (firstRejected) {
          throw firstRejected.reason;
        }
        if (controller.signal.aborted || job.isCancelled()) {
          throw new Error("Reverse cancelled");
        }

        setProgress(jobId, 88, "merging");
        const concatPath = path.join(tempDir, "concat.txt");
        const concatBody = chunkOutputs
          .map((p) => `file '${path.basename(p).replace(/'/g, "'\\''")}'`)
          .join("\n");
        fsImpl.writeFileSync(concatPath, concatBody, "utf8");

        const mergeArgs = ["-y", "-f", "concat", "-safe", "0", "-i", concatPath];
        if (hasAudio) {
          if (trimmedToClip) {
            mergeArgs.push("-ss", trimStart.toFixed(3), "-t", reverseDur.toFixed(3));
          }
          const safeDur = Math.max(0.05, reverseDur).toFixed(3);
          const audioFilter = `apad=whole_dur=${safeDur},atrim=0:${safeDur},asetpts=PTS-STARTPTS${reverseAudio ? ",areverse,asetpts=PTS-STARTPTS" : ""}`;
          mergeArgs.push(
            "-i",
            inputPath,
            "-map",
            "0:v:0",
            "-map",
            "1:a:0",
            "-c:v",
            "copy",
            "-af",
            audioFilter,
            "-c:a",
            "aac",
            "-b:a",
            "128k",
            "-dn",
            "-sn",
            "-movflags",
            "+faststart",
            tempOutputPath,
          );
        } else {
          mergeArgs.push(
            "-map",
            "0:v:0",
            "-c:v",
            "copy",
            "-an",
            "-dn",
            "-sn",
            "-movflags",
            "+faststart",
            tempOutputPath,
          );
        }

        await spawnWithAbort(deps.runtime.getFFmpegBin(), mergeArgs, {
          env: deps.runtime.getSpawnEnv(),
          timeoutMs: 300_000,
          signal: controller.signal,
          spawnFn,
        });
        cleanupTempDir();
        setProgress(jobId, 92, "finalizing");
      } else {
        const trimArgs = trimmedToClip ? ["-ss", trimStart.toFixed(3), "-t", reverseDur.toFixed(3)] : [];
        await runWithEncoderFallback(
          (encodeFlags, hwArgs) => [
            "-y",
            ...hwArgs,
            ...trimArgs,
            "-i",
            inputPath,
            "-map",
            "0:v:0",
            ...(hasAudio ? ["-map", "0:a:0"] : []),
            "-vf",
            "reverse,setpts=PTS-STARTPTS",
            ...(hasAudio && reverseAudio ? ["-af", "areverse,asetpts=PTS-STARTPTS"] : []),
            ...encodeFlags,
            ...(hasAudio ? ["-c:a", "aac", "-b:a", "128k"] : ["-an"]),
            "-dn",
            "-sn",
            "-movflags",
            "+faststart",
            tempOutputPath!,
          ],
          totalThreads,
        );
        setProgress(jobId, 90, "finalizing");
      }

      if (controller.signal.aborted || job.isCancelled()) {
        cleanupTempDir();
        cleanupOutputFile();
        res.status(499).json({ error: "Reverse cancelled" });
        return;
      }

      if (fsImpl.existsSync(tempOutputPath)) {
        fsImpl.renameSync(tempOutputPath, outputPath);
      }

      const urlProjectSlug = encodeURIComponent(path.basename(projectDir));
      const urlFileName = encodeURIComponent(fileName);
      const reversedUrl = `/projects/${urlProjectSlug}/videos/${urlFileName}`;
      let proxyUrl: string | undefined;

      if (Math.max(displayW, displayH) > 1920) {
        const preset = getProxyPreset(deps.settings.read().proxyResolution);
        const proxyFileName = `${path.basename(fileName, path.extname(fileName))}_${preset.tag}.mp4`;
        const proxyPath = path.join(videosDir, proxyFileName);
        if (isPathInsideRoot(videosDir, proxyPath) && !isSymlink(proxyPath, fsImpl)) {
          try {
            setProgress(jobId, 95, "proxy");
            const proxyEncoder = encoderChain[encoderIdx] ?? encoderChain[0]!;
            const proxyArgs = buildProxyFfmpegArgs(proxyEncoder, preset, outputPath, proxyPath, "");
            await spawnWithAbort(deps.runtime.getFFmpegBin(), proxyArgs, {
              env: deps.runtime.getSpawnEnv(),
              timeoutMs: 300_000,
              signal: controller.signal,
              spawnFn,
            });
            if (fsImpl.existsSync(proxyPath)) {
              proxyUrl = `/projects/${urlProjectSlug}/videos/${encodeURIComponent(proxyFileName)}`;
            }
          } catch (err) {
            if (controller.signal.aborted || job.isCancelled() || isCancelledError(err)) {
              throw err;
            }
            // Proxy generation failure should not fail the reverse result.
          }
        }
      }

      setProgress(jobId, 100, "done");
      job.complete();
      registry.scheduleTimeout(() => registry.deleteProgress(jobId), 5_000);

      res.json({
        success: true,
        reversedUrl,
        proxyUrl,
        trimmedToClip,
        fileName,
      });
    } catch (err) {
      cleanupTempDir();
      if (controller.signal.aborted || job.isCancelled() || isCancelledError(err)) {
        cleanupOutputFile();
        registry.deleteProgress(jobId);
        if (!res.writableEnded) {
          res.status(499).json({ error: "Reverse cancelled" });
        }
        return;
      }
      registry.deleteProgress(jobId);
      if (err instanceof HttpError) {
        if (!res.writableEnded) {
          res.status(err.status).json({ error: err.message });
        }
        return;
      }
      if (!res.writableEnded) {
        res.status(500).json({ error: "FFmpeg reverse processing failed", details: errorMessage(err) });
      }
    } finally {
      res.off("close", onClientClose);
      activeJobIds.delete(jobId);
    }
  });

  return {
    router,
    dispose: () => {
      const ids = Array.from(activeJobIds);
      for (const id of ids) {
        registry.getJob(id)?.state?.controller.abort();
      }
      registry.dispose();
      activeJobIds.clear();
    },
  };
}
