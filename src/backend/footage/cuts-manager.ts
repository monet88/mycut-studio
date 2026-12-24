import { spawn as nodeSpawn, type ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import nodeFs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";
import { replaceInvalidFileChars, type FootageCutInput, type FootageCutJob } from "../../shared/contracts";
import type { BackendPaths } from "../core/paths";
import type { MediaProbeService } from "../media/ffprobe";
import { killProcessTreeAndWait } from "../platform/stt-runner";
import type { RuntimeService } from "../platform/runtime";
import type { FootageYtDlpRunner } from "./ytdlp-runner";

export interface FootageCutJobRecord extends FootageCutJob {
  tempSectionPath?: string;
}

export interface FootageCutsManagerDeps {
  paths: Pick<BackendPaths, "appDataDir">;
  resolveProjectDir: (projectId: string) => string;
  ytdlp: Pick<FootageYtDlpRunner, "resolveBinary" | "getJsRuntimeArgs">;
  runtime?: Pick<RuntimeService, "getFFmpegBin" | "getSpawnEnv">;
  mediaProbe?: Pick<MediaProbeService, "probeVideoSync">;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  fs?: typeof nodeFs;
  spawnFn?: typeof nodeSpawn;
}

const MAX_CONCURRENT_DOWNLOADS = 2;
const MAX_CONCURRENT_TRIMS = 2;
const STDERR_TAIL_LIMIT = 60;
const SAFE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{1,32}$/;

function formatCutFileName(job: FootageCutJobRecord): string {
  const idx = job.cutIndex && job.cutIndex > 0 ? job.cutIndex : 1;
  const prefix = `cut${String(idx).padStart(2, "0")}`;
  const dur = Math.max(1, Math.round((job.endTime ?? 0) - (job.startTime ?? 0)));
  const rawTitle = replaceInvalidFileChars(String(job.videoTitle || job.videoId || "clip"), "_")
    .replace(/\s+/g, "_")
    .slice(0, 40);
  const title = rawTitle || job.videoId || "clip";
  const dateStr = new Date().toISOString().slice(0, 10);
  return `${prefix}_${dur}s_${title}_${dateStr}.mp4`;
}

function cleanupTempFiles(tempPath: string | undefined, fsImpl: typeof nodeFs): void {
  if (!tempPath) return;
  try {
    if (fsImpl.existsSync(tempPath)) fsImpl.unlinkSync(tempPath);
    const dir = path.dirname(tempPath);
    const base = path.basename(tempPath);
    if (fsImpl.existsSync(dir)) {
      for (const entry of fsImpl.readdirSync(dir)) {
        if (entry.startsWith(base)) {
          try {
            fsImpl.unlinkSync(path.join(dir, entry));
          } catch {
            // Ignore partial file unlink error.
          }
        }
      }
    }
  } catch {
    // Best-effort temp cleanup.
  }
}

function formatYtDlpError(stderrLines: readonly string[], exitCode: number | null): string {
  const joined = stderrLines.join("\n").toLowerCase();
  if (
    joined.includes("sign in to confirm") ||
    joined.includes("not a bot") ||
    joined.includes("http error 429") ||
    joined.includes("too many requests")
  ) {
    return "YouTube đang tạm giới hạn lượt tải (429) hoặc yêu cầu xác minh. Hãy đợi vài phút rồi thử lại.";
  }
  if (joined.includes("private video") || joined.includes("granted access")) {
    return "Video YouTube ở chế độ riêng tư, không thể tải.";
  }
  if (joined.includes("members-only") || joined.includes("join this channel")) {
    return "Video dành riêng cho hội viên kênh YouTube.";
  }
  if (joined.includes("confirm your age") || joined.includes("age-restricted")) {
    return "Video bị giới hạn độ tuổi trên YouTube.";
  }
  if (joined.includes("video unavailable") || joined.includes("removed by the uploader")) {
    return "Video không khả dụng hoặc đã bị xóa trên YouTube.";
  }
  if (joined.includes("requested format is not available")) {
    return "Không tìm thấy độ phân giải đã chọn cho video này.";
  }
  if (
    joined.includes("getaddrinfo failed") ||
    joined.includes("timed out") ||
    joined.includes("connection reset") ||
    joined.includes("unable to download")
  ) {
    return "Lỗi kết nối mạng tới YouTube. Vui lòng kiểm tra mạng và thử lại.";
  }
  const errLine = [...stderrLines].reverse().find((line) => /\berror:/i.test(line));
  if (errLine) {
    const cleaned = errLine
      .replace(/^.*?error:\s*/i, "")
      .replace(/^\[[^\]]+\]\s*[A-Za-z0-9_-]{11}:\s*/, "")
      .trim();
    if (cleaned) return cleaned.slice(0, 140);
  }
  return `Download failed (exit code ${exitCode})`;
}

export interface FootageCutsManager {
  listJobs(): FootageCutJob[];
  listProjectJobs(projectId: string): FootageCutJob[];
  enqueueBatch(projectId: string, cuts: readonly FootageCutInput[], qualityHeight?: number): FootageCutJob[];
  cancelJob(jobId: string): Promise<boolean>;
  subscribeSse(req: Request, res: Response): void;
  waitForJobCompletion(
    jobId: string,
    res: Response,
    timeoutMs?: number,
  ): Promise<{ success: boolean; filePath?: string; error?: string; jobId?: string }>;
  dispose(): void;
}

export function createFootageCutsManager(deps: FootageCutsManagerDeps): FootageCutsManager {
  const fsImpl = deps.fs ?? nodeFs;
  const spawnFn = deps.spawnFn ?? nodeSpawn;
  const platform = deps.platform ?? process.platform;
  const env = deps.env ?? process.env;

  const jobs = new Map<string, FootageCutJobRecord>();
  const activeProcesses = new Map<string, ChildProcess>();
  const activeAborts = new Map<string, AbortController>();
  const downloadQueue: string[] = [];
  const trimQueue: string[] = [];
  const emitter = new EventEmitter();
  emitter.setMaxListeners(100);

  const sseCleanups = new Set<() => void>();
  const waiterCleanups = new Set<() => void>();
  let activeDownloads = 0;
  let activeTrims = 0;
  let disposed = false;

  const sanitizePublicJob = (job: FootageCutJobRecord): FootageCutJob => {
    const { tempSectionPath: _tmp, ...rest } = job;
    return rest;
  };

  const emitUpdate = (job: FootageCutJobRecord): void => {
    job.updatedAt = Date.now();
    emitter.emit("job_update", sanitizePublicJob(job));
  };

  const pumpQueues = (): void => {
    if (disposed) return;
    while (activeDownloads < MAX_CONCURRENT_DOWNLOADS && downloadQueue.length > 0) {
      const jobId = downloadQueue.shift()!;
      const job = jobs.get(jobId);
      if (job && job.status === "queued") {
        activeDownloads += 1;
        void runDownloadJob(job).finally(() => {
          activeDownloads = Math.max(0, activeDownloads - 1);
          pumpQueues();
        });
      }
    }
    while (activeTrims < MAX_CONCURRENT_TRIMS && trimQueue.length > 0) {
      const jobId = trimQueue.shift()!;
      const job = jobs.get(jobId);
      if (job && (job.status === "downloading" || job.status === "queued" || job.status === "trimming")) {
        activeTrims += 1;
        void runTrimJob(job).finally(() => {
          activeTrims = Math.max(0, activeTrims - 1);
          pumpQueues();
        });
      }
    }
  };

  const runDownloadJob = async (job: FootageCutJobRecord): Promise<void> => {
    if (disposed || job.status === "cancelled") return;
    const projectDir = deps.resolveProjectDir(job.projectId || "");
    const cutsDir = path.join(projectDir, "cuts");
    const tmpDir = path.join(cutsDir, ".tmp");
    try {
      if (!fsImpl.existsSync(cutsDir)) fsImpl.mkdirSync(cutsDir, { recursive: true });
      if (!fsImpl.existsSync(tmpDir)) fsImpl.mkdirSync(tmpDir, { recursive: true });
    } catch {
      // Ignore mkdir races.
    }

    const finalFileName = formatCutFileName(job);
    const finalPath = path.join(cutsDir, finalFileName);
    if (fsImpl.existsSync(finalPath) && fsImpl.statSync(finalPath).size > 1000) {
      job.status = "completed";
      job.progress = 100;
      job.stage = "Completed (Cached)";
      job.filePath = finalPath;
      emitUpdate(job);
      return;
    }

    const safeId = job.id.replace(/[^a-zA-Z0-9_-]/g, "_");
    const tempSectionPath = path.join(tmpDir, `${safeId}_sec.mp4`);
    cleanupTempFiles(tempSectionPath, fsImpl);
    job.tempSectionPath = tempSectionPath;
    job.status = "downloading";
    job.progress = 10;
    job.stage = "Connecting to YouTube...";
    emitUpdate(job);

    const ffmpegBin = deps.runtime?.getFFmpegBin() ?? "ffmpeg";
    const ffmpegDir = path.dirname(ffmpegBin);
    const ytdlpBin = deps.ytdlp.resolveBinary();
    if (!ytdlpBin || !fsImpl.existsSync(ytdlpBin)) {
      job.status = "failed";
      job.error = "Unable to prepare Footage download tool. Please install yt-dlp first.";
      emitUpdate(job);
      return;
    }

    const qh = job.qualityHeight ?? 0;
    const formatSelector =
      qh > 0
        ? `bv*[height<=${qh}][vcodec^=avc1]+ba[acodec^=mp4a]/bv*[height<=${qh}]+ba/b[height<=${qh}]/b`
        : "bv*[vcodec^=avc1]+ba[acodec^=mp4a]/bv*+ba/b";
    const startSec = Math.max(0, Number(job.startTime) || 0);
    const endSec = Math.max(startSec + 0.5, Number(job.endTime) || startSec + Math.max(0.5, job.duration || 5));
    const durationSec = Math.max(0.5, endSec - startSec);
    const sectionArg = `*${startSec.toFixed(2)}-${endSec.toFixed(2)}`;

    const args = [
      `https://www.youtube.com/watch?v=${job.videoId}`,
      ...deps.ytdlp.getJsRuntimeArgs(),
      "--ffmpeg-location",
      ffmpegDir,
      "--download-sections",
      sectionArg,
      "--force-keyframes-at-cuts",
      "-f",
      formatSelector,
      "--merge-output-format",
      "mp4",
      "--no-playlist",
      "--newline",
      "-o",
      tempSectionPath,
    ];

    const stderrTail: string[] = [];
    const controller = new AbortController();
    activeAborts.set(job.id, controller);

    await new Promise<void>((resolve) => {
      if (controller.signal.aborted || disposed || job.status === "cancelled") {
        resolve();
        return;
      }
      const proc = spawnFn(ytdlpBin, args, {
        windowsHide: true,
        shell: false,
        env: deps.runtime?.getSpawnEnv() ?? env,
      });
      activeProcesses.set(job.id, proc);

      const handleOutput = (chunk: Buffer | string, isStderr: boolean) => {
        const text = typeof chunk === "string" ? chunk : chunk.toString("utf8");
        if (isStderr) {
          for (const line of text.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (trimmed) {
              stderrTail.push(trimmed);
              if (stderrTail.length > STDERR_TAIL_LIMIT) stderrTail.shift();
            }
          }
        }
        const dlMatch = /\[download\]\s+(\d+(?:\.\d+)?)%/.exec(text);
        if (dlMatch) {
          const pct = Number.parseFloat(dlMatch[1]!);
          if (Number.isFinite(pct)) {
            job.progress = Math.min(85, Math.max(10, Math.round(10 + pct * 0.75)));
            const speedMatch = /at\s+([~0-9.]+[A-Za-z/]+)/.exec(text);
            const etaMatch = /ETA\s+([0-9:]+)/.exec(text);
            const speed = speedMatch ? ` (${speedMatch[1]})` : "";
            const eta = etaMatch ? ` • ETA ${etaMatch[1]}` : "";
            job.stage = `Downloading clip: ${Math.round(pct)}%${speed}${eta}`;
            emitUpdate(job);
            return;
          }
        }
        const timeMatch = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(text);
        if (timeMatch) {
          const elapsed =
            Number.parseInt(timeMatch[1]!, 10) * 3600 +
            Number.parseInt(timeMatch[2]!, 10) * 60 +
            Number.parseFloat(timeMatch[3]!);
          if (Number.isFinite(elapsed) && elapsed >= 0) {
            const ratio = Math.min(1, elapsed / durationSec);
            const nextProgress = Math.min(85, Math.max(job.progress, Math.round(15 + ratio * 70)));
            if (nextProgress !== job.progress) {
              job.progress = nextProgress;
              job.stage = `Downloading clip: ${Math.round(ratio * 100)}%`;
              emitUpdate(job);
            }
          }
        }
      };

      proc.stdout?.on("data", (d: Buffer | string) => handleOutput(d, false));
      proc.stderr?.on("data", (d: Buffer | string) => handleOutput(d, true));
      proc.once("close", (code) => {
        activeProcesses.delete(job.id);
        activeAborts.delete(job.id);
        if (disposed || job.status === "cancelled" || controller.signal.aborted) {
          resolve();
          return;
        }
        if (code === 0 && fsImpl.existsSync(tempSectionPath) && fsImpl.statSync(tempSectionPath).size > 1000) {
          job.progress = 85;
          job.stage = "Finalizing clip...";
          emitUpdate(job);
          trimQueue.push(job.id);
        } else {
          cleanupTempFiles(tempSectionPath, fsImpl);
          job.tempSectionPath = undefined;
          job.status = "failed";
          job.error = formatYtDlpError(stderrTail, code);
          job.stage = "Download failed";
          emitUpdate(job);
        }
        resolve();
      });
      proc.once("error", (err) => {
        activeProcesses.delete(job.id);
        activeAborts.delete(job.id);
        if (job.status === "cancelled" || controller.signal.aborted) {
          resolve();
          return;
        }
        cleanupTempFiles(tempSectionPath, fsImpl);
        job.tempSectionPath = undefined;
        job.status = "failed";
        job.error = err.message;
        job.stage = "Process error";
        emitUpdate(job);
        resolve();
      });
    });
  };

  const runTrimJob = async (job: FootageCutJobRecord): Promise<void> => {
    if (disposed || job.status === "cancelled") return;
    job.status = "trimming";
    job.progress = 88;
    job.stage = "Finalizing clip...";
    emitUpdate(job);

    const projectDir = deps.resolveProjectDir(job.projectId || "");
    const cutsDir = path.join(projectDir, "cuts");
    try {
      if (!fsImpl.existsSync(cutsDir)) fsImpl.mkdirSync(cutsDir, { recursive: true });
    } catch {
      // Ignore mkdir races.
    }

    const finalPath = path.join(cutsDir, formatCutFileName(job));
    const tempSectionPath = job.tempSectionPath;
    if (!tempSectionPath || !fsImpl.existsSync(tempSectionPath)) {
      job.status = "failed";
      job.error = "Downloaded clip section missing";
      emitUpdate(job);
      return;
    }

    const ffmpegBin = deps.runtime?.getFFmpegBin() ?? "ffmpeg";
    const durationSec = Math.max(0.5, (job.endTime ?? 0) - (job.startTime ?? 0));
    let canStreamCopy = false;
    try {
      const probe = deps.mediaProbe?.probeVideoSync(tempSectionPath);
      if (probe) {
        const videoOk = probe.codec === "h264" && (probe.pixFmt === "yuv420p" || probe.pixFmt === "yuvj420p");
        const durOk = probe.duration > 0 && Math.abs(probe.duration - durationSec) <= 0.6;
        canStreamCopy = videoOk && durOk;
      }
    } catch {
      // Fallback to re-encode.
    }

    const args = canStreamCopy
      ? ["-hide_banner", "-y", "-i", tempSectionPath, "-t", durationSec.toFixed(3), "-c", "copy", "-movflags", "+faststart", finalPath]
      : [
          "-hide_banner",
          "-y",
          "-i",
          tempSectionPath,
          "-t",
          durationSec.toFixed(3),
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "18",
          "-colorspace",
          "bt709",
          "-color_primaries",
          "bt709",
          "-color_trc",
          "bt709",
          "-color_range",
          "tv",
          "-pix_fmt",
          "yuv420p",
          "-c:a",
          "aac",
          "-b:a",
          "128k",
          "-movflags",
          "+faststart",
          finalPath,
        ];

    if (job.status === "cancelled" || disposed) {
      cleanupTempFiles(tempSectionPath, fsImpl);
      job.tempSectionPath = undefined;
      return;
    }

    const controller = new AbortController();
    activeAborts.set(job.id, controller);

    await new Promise<void>((resolve) => {
      if (job.status === "cancelled" || controller.signal.aborted || disposed) {
        resolve();
        return;
      }
      const proc = spawnFn(ffmpegBin, args, {
        windowsHide: true,
        shell: false,
        env: deps.runtime?.getSpawnEnv() ?? env,
      });
      activeProcesses.set(job.id, proc);

      proc.once("close", (code) => {
        activeProcesses.delete(job.id);
        activeAborts.delete(job.id);
        cleanupTempFiles(tempSectionPath, fsImpl);
        job.tempSectionPath = undefined;
        if (disposed || job.status === "cancelled" || controller.signal.aborted) {
          resolve();
          return;
        }
        if (code === 0 && fsImpl.existsSync(finalPath) && fsImpl.statSync(finalPath).size > 1000) {
          job.status = "completed";
          job.progress = 100;
          job.stage = "Completed";
          job.filePath = finalPath;
          emitUpdate(job);
        } else {
          job.status = "failed";
          job.error = `FFmpeg finalize failed with exit code ${code}`;
          job.stage = "Trim failed";
          emitUpdate(job);
        }
        resolve();
      });

      proc.once("error", (err) => {
        activeProcesses.delete(job.id);
        activeAborts.delete(job.id);
        cleanupTempFiles(tempSectionPath, fsImpl);
        job.tempSectionPath = undefined;
        if (job.status === "cancelled" || controller.signal.aborted) {
          resolve();
          return;
        }
        job.status = "failed";
        job.error = err.message;
        job.stage = "FFmpeg error";
        emitUpdate(job);
        resolve();
      });
    });
  };

  return {
    listJobs: () => Array.from(jobs.values(), sanitizePublicJob),
    listProjectJobs: (projectId: string) =>
      Array.from(jobs.values())
        .filter((job) => job.projectId === projectId)
        .map(sanitizePublicJob),

    enqueueBatch(projectId: string, cuts: readonly FootageCutInput[], qualityHeight = 1080): FootageCutJob[] {
      const queued: FootageCutJob[] = [];
      for (let i = 0; i < cuts.length; i += 1) {
        const cut = cuts[i]!;
        const videoId = String(cut.videoId || "").replace(/^vid_/, "").trim();
        if (!SAFE_VIDEO_ID_RE.test(videoId)) continue;
        const qh =
          cut.qualityHeight !== undefined && !Number.isNaN(Number(cut.qualityHeight))
            ? Number(cut.qualityHeight)
            : qualityHeight !== undefined
              ? Number(qualityHeight)
              : 0;
        const rawStart = Number(cut.startTime);
        const startTime = Number.isFinite(rawStart) && rawStart >= 0 ? rawStart : 0;
        const rawEnd = Number(cut.endTime);
        const duration =
          Number.isFinite(rawEnd) && rawEnd > startTime ? Math.max(0.5, rawEnd - startTime) : 5;
        const endTime = Number.isFinite(rawEnd) && rawEnd > startTime ? rawEnd : startTime + duration;
        const cutIndex = Number(cut.cutIndex) || i + 1;
        const jobId = `job_${projectId}_${videoId}_${Math.floor(startTime)}_${Math.floor(endTime)}_${qh}`;

        const existing = jobs.get(jobId);
        if (existing && (existing.status === "downloading" || existing.status === "trimming" || existing.status === "completed")) {
          if (!existing.cutIndex) existing.cutIndex = cutIndex;
          queued.push(sanitizePublicJob(existing));
          continue;
        }

        const record: FootageCutJobRecord = {
          id: jobId,
          cutId: cut.id,
          cutIndex,
          videoId,
          videoTitle: cut.videoTitle || cut.title || videoId,
          projectId,
          startTime,
          endTime,
          duration,
          qualityHeight: qh,
          status: "queued",
          progress: 0,
          stage: "Waiting in queue...",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        jobs.set(jobId, record);
        downloadQueue.push(jobId);
        emitUpdate(record);
        queued.push(sanitizePublicJob(record));
      }
      pumpQueues();
      return queued;
    },

    async cancelJob(jobId: string): Promise<boolean> {
      const job = jobs.get(jobId);
      if (!job) return false;

      job.status = "cancelled";
      job.progress = 0;
      job.stage = "Cancelled by user";

      const dlIdx = downloadQueue.indexOf(jobId);
      if (dlIdx !== -1) downloadQueue.splice(dlIdx, 1);
      const trimIdx = trimQueue.indexOf(jobId);
      if (trimIdx !== -1) trimQueue.splice(trimIdx, 1);

      const controller = activeAborts.get(jobId);
      if (controller) {
        controller.abort();
        activeAborts.delete(jobId);
      }
      const proc = activeProcesses.get(jobId);
      if (proc) {
        activeProcesses.delete(jobId);
        await killProcessTreeAndWait(proc, { platform, spawnFn });
      }

      cleanupTempFiles(job.tempSectionPath, fsImpl);
      job.tempSectionPath = undefined;
      emitUpdate(job);
      pumpQueues();
      return true;
    },

    subscribeSse(req: Request, res: Response): void {
      res.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
      });
      res.flushHeaders?.();
      res.write(`data: ${JSON.stringify({ type: "initial", jobs: Array.from(jobs.values(), sanitizePublicJob) })}\n\n`);

      const onUpdate = (job: FootageCutJob) => {
        try {
          if (!res.writableEnded) {
            res.write(`data: ${JSON.stringify({ type: "update", job })}\n\n`);
          }
        } catch {
          // Ignore closed stream write.
        }
      };

      const pingTimer = setInterval(() => {
        try {
          if (!res.writableEnded) res.write(": ping\n\n");
        } catch {
          // Ignore closed stream ping.
        }
      }, 15_000);
      pingTimer.unref?.();

      let cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        clearInterval(pingTimer);
        emitter.off("job_update", onUpdate);
        sseCleanups.delete(cleanup);
        try {
          if (!res.writableEnded) res.end();
        } catch {
          // Ignore end errors.
        }
      };

      sseCleanups.add(cleanup);
      emitter.on("job_update", onUpdate);
      req.on("close", cleanup);
    },

    waitForJobCompletion(
      jobId: string,
      res: Response,
      timeoutMs = 90_000,
    ): Promise<{ success: boolean; filePath?: string; error?: string; jobId?: string }> {
      const current = jobs.get(jobId);
      if (current?.status === "completed" && current.filePath) {
        return Promise.resolve({ success: true, filePath: current.filePath });
      }
      if (current && (current.status === "failed" || current.status === "cancelled")) {
        return Promise.resolve({ success: false, error: current.error || current.stage });
      }

      return new Promise((resolve) => {
        let settled = false;
        let timer: ReturnType<typeof setTimeout> | null = null;

        const finish = (result: { success: boolean; filePath?: string; error?: string; jobId?: string }) => {
          if (settled) return;
          settled = true;
          if (timer) clearTimeout(timer);
          emitter.off("job_update", onUpdate);
          res.off("close", onClose);
          waiterCleanups.delete(onDispose);
          resolve(result);
        };

        const onUpdate = (job: FootageCutJob) => {
          if (job.id !== jobId) return;
          if (job.status === "completed") {
            finish({ success: true, filePath: job.filePath });
          } else if (job.status === "failed" || job.status === "cancelled") {
            finish({ success: false, error: job.error || job.stage });
          }
        };

        const onClose = () => {
          finish({ success: false, error: "Client closed connection", jobId });
        };

        const onDispose = () => {
          finish({ success: false, error: "Server shutting down", jobId });
        };

        timer = setTimeout(() => {
          finish({ success: false, error: "Download timeout", jobId });
        }, timeoutMs);
        timer.unref?.();

        waiterCleanups.add(onDispose);
        emitter.on("job_update", onUpdate);
        res.once("close", onClose);
      });
    },

    dispose(): void {
      disposed = true;
      for (const cleanup of Array.from(sseCleanups)) {
        cleanup();
      }
      for (const cleanup of Array.from(waiterCleanups)) {
        cleanup();
      }
      for (const controller of activeAborts.values()) {
        controller.abort();
      }
      activeAborts.clear();
      for (const proc of activeProcesses.values()) {
        void killProcessTreeAndWait(proc, { platform, spawnFn });
      }
      activeProcesses.clear();
      downloadQueue.length = 0;
      trimQueue.length = 0;
    },
  };
}
