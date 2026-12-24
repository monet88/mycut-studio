import nodeChildProcess from "node:child_process";
import nodeFs from "node:fs";
import nodeOs from "node:os";
import path from "node:path";
import type { SettingsService } from "../core/settings";
import { JobRegistry, type ChildProcessLike, type KillTreeFn } from "../jobs/registry";
import type { EncoderSpec, RuntimeService } from "../platform/runtime";
import type { MediaProbeService } from "./ffprobe";

export interface ProxyPreset {
  height: number;
  scaleFilter: string;
  maxrate: string;
  bufsize: string;
  tag: "proxy360p" | "proxy540p" | "proxy720p";
  seekOffset?: number;
  trimDuration?: number;
}

export interface ProxyTask {
  projectId: string;
  assetId?: string;
  inputPath: string;
  proxyPath: string;
  proxyPublicUrl: string;
  configPath?: string;
  resolution?: string;
  sourceHeight?: number;
  silent?: boolean;
}

export interface ProxyJobProgress {
  status: "queued" | "generating" | "ready" | "failed" | "cancelled";
  proxyUrl: string;
  updatedAt: number;
}

export interface ProxyEncodeResult {
  success: boolean;
  usedEncoder: string;
  fallbacksCount: number;
  wallSec: number;
}

export interface ProxyEncodeContext {
  onSpawn: (child: ChildProcessLike, tempPath: string) => void;
  onExit?: (child: ChildProcessLike) => void;
  isAborted: () => boolean;
}

export interface ProxyJobQueueOptions {
  settings: Pick<SettingsService, "read">;
  runtime?: Pick<
    RuntimeService,
    "getFFmpegBin" | "getSpawnEnv" | "getProxyEncoderChain" | "getSafeHwDecodeFlag" | "markEncoderFailed"
  >;
  probe?: Pick<MediaProbeService, "probeVideo" | "probeVideoSync">;
  probeHeight?: (inputPath: string) => number;
  encodeProxy?: (task: ProxyTask, preset: ProxyPreset, ctx: ProxyEncodeContext) => Promise<ProxyEncodeResult>;
  onComplete?: (task: ProxyTask, result: ProxyEncodeResult) => void | Promise<void>;
  onSkip?: (task: ProxyTask, status: "none" | "ready") => void | Promise<void>;
  fs?: Pick<typeof nodeFs, "existsSync" | "statSync" | "mkdirSync" | "unlinkSync" | "renameSync" | "readdirSync">;
  spawn?: typeof nodeChildProcess.spawn;
  killTree?: KillTreeFn;
  env?: NodeJS.ProcessEnv;
  debounceMs?: number;
  maxConcurrent?: number;
  now?: () => number;
}

export interface ProxyJobQueue {
  readonly registry: JobRegistry<ProxyJobProgress, ProxyTask>;
  enqueue(task: ProxyTask): boolean;
  cancelTask(identifier: string, projectId?: string): boolean;
  pauseForExport(): void;
  resumeAfterExport(): void;
  isTaskPending(proxyPath: string): boolean;
  getStatus(id: string): ProxyJobProgress | undefined;
  getPendingCount(): number;
  getActiveCount(): number;
  dispose(): void;
}

const LEGACY_CONTAINER_RE = /\.(avi|mkv|wmv|flv|ts|m2ts|mts|vob|mpg|mpeg|asf|rmvb|rm|ogv|3gp|divx|xvid)$/i;
const MIN_VALID_PROXY_BYTES = 1_000;

export function isLegacyContainerFormat(filePath: string): boolean {
  return Boolean(filePath && LEGACY_CONTAINER_RE.test(String(filePath).split("?")[0] || ""));
}

export function getProxyPreset(resolution?: string): ProxyPreset {
  const normalized = (resolution || "720P").toUpperCase().trim();
  if (normalized === "360P") {
    return {
      height: 360,
      scaleFilter: "scale=-2:'min(360,trunc(ih/2)*2)',format=yuv420p",
      maxrate: "500k",
      bufsize: "1000k",
      tag: "proxy360p",
    };
  }
  if (normalized === "540P") {
    return {
      height: 540,
      scaleFilter: "scale=-2:'min(540,trunc(ih/2)*2)',format=yuv420p",
      maxrate: "800k",
      bufsize: "1600k",
      tag: "proxy540p",
    };
  }
  return {
    height: 720,
    scaleFilter: "scale=-2:'min(720,trunc(ih/2)*2)',format=yuv420p",
    maxrate: "1000k",
    bufsize: "2000k",
    tag: "proxy720p",
  };
}

function isLowSpecDevice(): boolean {
  const totalRamGb = nodeOs.totalmem() / 1_073_741_824;
  const cpuCount = nodeOs.cpus()?.length || 4;
  return totalRamGb <= 6.5 || cpuCount <= 4;
}

export function buildProxyFfmpegArgs(
  encoder: EncoderSpec,
  preset: ProxyPreset,
  inputPath: string,
  outputPath: string,
  hwFlag: string,
  opts: { usePureCuda?: boolean; readRate?: number; env?: NodeJS.ProcessEnv } = {},
): string[] {
  const isNvenc = encoder.name.includes("NVENC");
  const isQsv = encoder.name.includes("QuickSync");
  const isAmf = encoder.name.includes("AMF");
  const isMf = encoder.name.includes("MediaFoundation");
  const args = ["-hide_banner", "-y", "-stats"];

  if (opts.usePureCuda) {
    args.push("-hwaccel", "cuda", "-hwaccel_output_format", "cuda");
  } else if (hwFlag && hwFlag.trim().length > 0) {
    args.push(...hwFlag.trim().split(/\s+/).filter(Boolean));
  }

  const defaultReadRate = isLowSpecDevice() ? 2 : 8;
  const envReadRate = Number((opts.env ?? process.env).CATCUT_PROXY_READRATE);
  const readRate = opts.readRate ?? (Number.isFinite(envReadRate) && envReadRate > 0 ? envReadRate : defaultReadRate);
  if (readRate > 0) args.push("-readrate", String(readRate));

  if (typeof preset.seekOffset === "number" && preset.seekOffset > 0.05) {
    args.push("-ss", preset.seekOffset.toFixed(3));
  }
  if (!opts.usePureCuda) args.push("-autorotate");
  args.push("-i", inputPath);
  if (typeof preset.trimDuration === "number" && preset.trimDuration > 0) {
    args.push("-t", preset.trimDuration.toFixed(3));
  }

  args.push(
    "-vf",
    opts.usePureCuda ? `scale_cuda=-2:${preset.height}:format=nv12` : preset.scaleFilter,
    "-colorspace",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    "-color_range",
    "tv",
  );

  if (isNvenc) {
    args.push(
      "-c:v",
      "h264_nvenc",
      "-preset",
      "p1",
      "-rc",
      "vbr",
      "-cq",
      "28",
      "-g",
      "8",
      "-keyint_min",
      "8",
      "-bf",
      "0",
      "-b:v",
      preset.maxrate,
      "-maxrate",
      preset.maxrate,
      "-bufsize",
      preset.bufsize,
    );
  } else if (isQsv) {
    args.push(
      "-c:v",
      "h264_qsv",
      "-preset",
      "veryfast",
      "-global_quality",
      "28",
      "-g",
      "8",
      "-keyint_min",
      "8",
      "-bf",
      "0",
      "-b:v",
      preset.maxrate,
      "-maxrate",
      preset.maxrate,
      "-bufsize",
      preset.bufsize,
    );
  } else if (isAmf) {
    args.push(
      "-c:v",
      "h264_amf",
      "-quality",
      "speed",
      "-rc",
      "cqp",
      "-qp_i",
      "28",
      "-qp_p",
      "28",
      "-g",
      "8",
      "-keyint_min",
      "8",
      "-bf",
      "0",
      "-b:v",
      preset.maxrate,
      "-maxrate",
      preset.maxrate,
      "-bufsize",
      preset.bufsize,
    );
  } else if (isMf) {
    args.push("-c:v", "h264_mf", "-scenario", "1", "-g", "8", "-keyint_min", "8", "-b:v", preset.maxrate);
  } else {
    const cpuCount = nodeOs.cpus()?.length || 4;
    const threads = isLowSpecDevice() ? 1 : Math.max(2, Math.min(3, Math.floor(cpuCount / 3)));
    args.push(
      "-threads",
      String(threads),
      "-c:v",
      "libx264",
      "-preset",
      "ultrafast",
      "-tune",
      "fastdecode",
      "-crf",
      "26",
      "-g",
      "8",
      "-keyint_min",
      "8",
      "-bf",
      "0",
      "-sc_threshold",
      "0",
      "-maxrate",
      preset.maxrate,
      "-bufsize",
      preset.bufsize,
    );
  }

  args.push(
    "-fps_mode",
    "passthrough",
    "-c:a",
    "aac",
    "-ar",
    "44100",
    "-ac",
    "2",
    "-b:a",
    "96k",
    "-movflags",
    "+faststart",
    outputPath,
  );
  return args;
}

export function createProxyJobQueue(options: ProxyJobQueueOptions): ProxyJobQueue {
  const fsImpl = options.fs ?? nodeFs;
  const spawnFn = options.spawn ?? nodeChildProcess.spawn;
  const now = options.now ?? Date.now;
  const maxConcurrent = options.maxConcurrent ?? 1;
  const registry = new JobRegistry<ProxyJobProgress, ProxyTask>({
    now,
    killTree: options.killTree,
  });

  const queue: ProxyTask[] = [];
  const activeEntries = new Map<string, { task: ProxyTask; tempPath?: string; aborted: boolean }>();
  const timers = new Map<ReturnType<typeof setTimeout>, (() => void) | undefined>();
  const intervals = new Set<ReturnType<typeof setInterval>>();
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let exportPauseCount = 0;
  let tempSeq = 0;
  let disposed = false;

  const scheduleUnref = (
    fn: () => void,
    delayMs: number,
    onDispose?: () => void,
  ): ReturnType<typeof setTimeout> => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, delayMs);
    timer.unref?.();
    timers.set(timer, onDispose);
    return timer;
  };

  const sleepUnref = (ms: number): Promise<void> =>
    new Promise((resolve) => {
      if (disposed) {
        resolve();
        return;
      }
      scheduleUnref(resolve, ms, resolve);
    });

  const renameWithRetry = async (src: string, dest: string, shouldAbort: () => boolean): Promise<void> => {
    const delays = [50, 150, 300];
    for (let attempt = 0; ; attempt += 1) {
      if (shouldAbort()) throw new Error("Proxy commit aborted");
      try {
        fsImpl.renameSync(src, dest);
        return;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if ((code !== "EPERM" && code !== "EBUSY") || attempt >= delays.length || shouldAbort()) {
          throw err;
        }
        await sleepUnref(delays[attempt]!);
      }
    }
  };

  const safeUnlink = (filePath: string | undefined): void => {
    if (!filePath) return;
    try {
      if (fsImpl.existsSync(filePath)) fsImpl.unlinkSync(filePath);
    } catch {
      // Ignore transient unlink errors on temporary proxy files.
    }
  };

  const readFileSize = (filePath: string): number => {
    try {
      return fsImpl.existsSync(filePath) ? fsImpl.statSync(filePath).size : Number.MAX_SAFE_INTEGER;
    } catch {
      return Number.MAX_SAFE_INTEGER;
    }
  };

  const sortQueueByFileSize = (): void => {
    queue.sort((a, b) => readFileSize(a.inputPath) - readFileSize(b.inputPath));
  };

  const defaultEncodeProxy = async (
    task: ProxyTask,
    preset: ProxyPreset,
    ctx: ProxyEncodeContext,
  ): Promise<ProxyEncodeResult> => {
    const runtime = options.runtime;
    if (!runtime) {
      return { success: false, usedEncoder: "none", fallbacksCount: 0, wallSec: 0 };
    }
    const startMs = now();
    const encoders = await runtime.getProxyEncoderChain();
    const meta = options.probe ? await options.probe.probeVideo(task.inputPath) : null;
    const outDir = path.dirname(task.proxyPath);
    if (!fsImpl.existsSync(outDir)) {
      fsImpl.mkdirSync(outDir, { recursive: true });
    }
    const isLegacy = isLegacyContainerFormat(task.inputPath);
    let fallbacksCount = 0;
    let lastTempPath = "";

    for (const encoder of encoders) {
      if (ctx.isAborted() || disposed) break;
      let hwFlag = "";
      if (encoder.isGpu && !isLegacy && meta) {
        hwFlag = await runtime.getSafeHwDecodeFlag(encoder, meta, task.inputPath);
      }
      const isNvenc = encoder.name.includes("NVENC");
      const rotated = Boolean(meta && (meta.rotation || 0) % 360 !== 0);
      const tiers: Array<{ hwFlag: string; usePureCuda: boolean }> = [];
      if (!isLegacy && isNvenc && !rotated && hwFlag.includes("cuda")) {
        tiers.push({ hwFlag: "-hwaccel cuda", usePureCuda: true });
      }
      if (hwFlag) tiers.push({ hwFlag, usePureCuda: false });
      tiers.push({ hwFlag: "", usePureCuda: false });

      let succeeded = false;
      for (const tier of tiers) {
        if (ctx.isAborted() || disposed) break;
        const tempPath = path.join(
          outDir,
          `${path.basename(task.proxyPath)}.tmp_${now()}_${++tempSeq}.mp4`,
        );
        lastTempPath = tempPath;
        safeUnlink(tempPath);
        const isLarge =
          Math.max(meta?.codedH || 0, meta?.displayH || 0) >= 2_000 ||
          Math.max(meta?.codedW || 0, meta?.displayW || 0) >= 3_600;
        const readRate = isLowSpecDevice() ? 2 : isLarge ? 3 : 6;
        const args = buildProxyFfmpegArgs(encoder, preset, task.inputPath, tempPath, tier.hwFlag, {
          usePureCuda: tier.usePureCuda,
          readRate,
          env: options.env,
        });

        const ok = await new Promise<boolean>((resolve) => {
          if (ctx.isAborted() || disposed) {
            resolve(false);
            return;
          }
          const child = spawnFn(runtime.getFFmpegBin(), args, {
            windowsHide: true,
            shell: false,
            env: runtime.getSpawnEnv(),
          });
          ctx.onSpawn(child, tempPath);

          let settled = false;
          const finish = (valid: boolean) => {
            if (settled) return;
            settled = true;
            stopWatchdog();
            resolve(valid);
          };

          let lastActivityMs = now();
          let lastBytes = 0;
          const hardLimitMs = Math.max(900_000, 4 * ((meta?.duration || 60) * 1_000));
          const stallLimitMs = 90_000;
          const watchdog = setInterval(() => {
            const currentMs = now();
            try {
              if (fsImpl.existsSync(tempPath)) {
                const size = fsImpl.statSync(tempPath).size;
                if (size > lastBytes) {
                  lastBytes = size;
                  lastActivityMs = currentMs;
                }
              }
            } catch {
              // Ignore transient stat errors while ffmpeg writes.
            }
            if (currentMs - lastActivityMs > stallLimitMs || currentMs - startMs > hardLimitMs) {
              stopWatchdog();
              try {
                if (child.pid !== undefined && options.killTree) {
                  options.killTree(child.pid);
                } else {
                  child.kill?.("SIGKILL");
                }
              } catch {
                // Process may already have exited.
              }
            }
          }, 5_000);
          watchdog.unref?.();
          intervals.add(watchdog);
          const stopWatchdog = () => {
            clearInterval(watchdog);
            intervals.delete(watchdog);
          };

          child.stderr?.on("data", () => {
            lastActivityMs = now();
          });
          child.once("close", (code) => {
            ctx.onExit?.(child);
            let valid = false;
            if (code === 0) {
              try {
                valid = fsImpl.existsSync(tempPath) && fsImpl.statSync(tempPath).size > MIN_VALID_PROXY_BYTES;
              } catch {
                valid = false;
              }
            }
            finish(valid);
          });
          child.once("error", () => {
            ctx.onExit?.(child);
            finish(false);
          });
        });

        if (ok) {
          succeeded = true;
          break;
        }
        safeUnlink(tempPath);
      }

      if (ctx.isAborted() || disposed) break;
      if (succeeded) {
        try {
          await renameWithRetry(lastTempPath, task.proxyPath, () => ctx.isAborted() || disposed);
          return {
            success: true,
            usedEncoder: encoder.name,
            fallbacksCount,
            wallSec: Number.parseFloat(((now() - startMs) / 1_000).toFixed(2)),
          };
        } catch {
          safeUnlink(lastTempPath);
          if (ctx.isAborted() || disposed) break;
          return {
            success: false,
            usedEncoder: encoder.name,
            fallbacksCount,
            wallSec: (now() - startMs) / 1_000,
          };
        }
      }
      if (ctx.isAborted() || disposed) break;
      if (encoder.isGpu) runtime.markEncoderFailed(encoder.name);
      fallbacksCount += 1;
    }

    safeUnlink(lastTempPath);
    return {
      success: false,
      usedEncoder: "none",
      fallbacksCount,
      wallSec: (now() - startMs) / 1_000,
    };
  };

  const runTask = (task: ProxyTask): void => {
    const jobId = task.assetId || task.inputPath;
    const entry: { task: ProxyTask; tempPath?: string; aborted: boolean } = {
      task,
      aborted: false,
    };
    activeEntries.set(jobId, entry);
    const job = registry.register(jobId, {
      aliases: [task.proxyPath],
      state: task,
      onCancel: () => {
        entry.aborted = true;
        safeUnlink(entry.tempPath);
      },
    });
    registry.setProgress(jobId, { status: "generating", proxyUrl: task.proxyPublicUrl, updatedAt: now() });

    const preset = getProxyPreset(task.resolution || options.settings.read().proxyResolution || "720P");
    const encoderFn = options.encodeProxy ?? defaultEncodeProxy;
    void encoderFn(task, preset, {
      onSpawn: (child, tempPath) => {
        entry.tempPath = tempPath;
        job.processes.add(child);
      },
      onExit: (child) => {
        job.processes.delete(child);
      },
      isAborted: () => entry.aborted || job.isCancelled() || disposed,
    })
      .then(async (result) => {
        if (activeEntries.get(jobId) === entry) activeEntries.delete(jobId);
        if (entry.aborted || job.isCancelled() || disposed) {
          safeUnlink(entry.tempPath);
          return;
        }
        job.complete();
        registry.setProgress(jobId, {
          status: result.success ? "ready" : "failed",
          proxyUrl: task.proxyPublicUrl,
          updatedAt: now(),
        });
        if (!task.silent && options.onComplete) {
          await options.onComplete(task, result);
        }
      })
      .catch(() => {
        if (activeEntries.get(jobId) === entry) activeEntries.delete(jobId);
        job.complete();
        if (!disposed) {
          registry.setProgress(jobId, { status: "failed", proxyUrl: task.proxyPublicUrl, updatedAt: now() });
        }
      })
      .finally(() => {
        if (!disposed) processNext();
      });
  };

  const processNext = (): void => {
    if (disposed || exportPauseCount > 0) return;
    while (activeEntries.size < maxConcurrent && queue.length > 0) {
      sortQueueByFileSize();
      const next = queue.shift();
      if (!next) break;
      runTask(next);
    }
  };

  const isTaskPending = (proxyPath: string): boolean => {
    for (const active of activeEntries.values()) {
      if (active.task.proxyPath === proxyPath) return true;
    }
    return queue.some((task) => task.proxyPath === proxyPath);
  };

  const matchesTask = (task: ProxyTask, identifier: string, projectId?: string): boolean => {
    if (projectId && task.projectId !== projectId) return false;
    const jobId = task.assetId || task.inputPath;
    return (
      jobId === identifier ||
      task.assetId === identifier ||
      task.inputPath === identifier ||
      task.proxyPath === identifier ||
      path.basename(task.proxyPath) === identifier
    );
  };

  return {
    registry,
    enqueue(task: ProxyTask): boolean {
      if (disposed) return false;
      const settings = options.settings.read();
      const isLegacy = isLegacyContainerFormat(task.inputPath);
      const effectiveTask: ProxyTask = isLegacy && task.silent ? { ...task, silent: false } : { ...task };

      if (!settings.isProxyEnabled && !isLegacy) {
        void options.onSkip?.(effectiveTask, "none");
        return false;
      }

      const resolution = effectiveTask.resolution || settings.proxyResolution || "720P";
      const preset = getProxyPreset(resolution);
      const sourceHeight =
        typeof effectiveTask.sourceHeight === "number" && effectiveTask.sourceHeight > 0
          ? effectiveTask.sourceHeight
          : options.probeHeight
            ? options.probeHeight(effectiveTask.inputPath)
            : (options.probe?.probeVideoSync(effectiveTask.inputPath)?.displayH ?? 0);

      if (!isLegacy && sourceHeight > 0 && sourceHeight < preset.height) {
        void options.onSkip?.(effectiveTask, "none");
        return false;
      }

      if (isTaskPending(effectiveTask.proxyPath)) return false;

      if (fsImpl.existsSync(effectiveTask.proxyPath) && readFileSize(effectiveTask.proxyPath) > MIN_VALID_PROXY_BYTES) {
        if (!effectiveTask.silent) {
          void options.onSkip?.(effectiveTask, "ready");
        }
        return false;
      }

      const jobId = effectiveTask.assetId || effectiveTask.inputPath;
      queue.push({ ...effectiveTask, resolution });
      registry.clearCancelled([jobId, effectiveTask.proxyPath]);
      registry.setProgress(jobId, {
        status: "queued",
        proxyUrl: effectiveTask.proxyPublicUrl,
        updatedAt: now(),
      });
      sortQueueByFileSize();

      if (activeEntries.size === 0 && exportPauseCount === 0) {
        if (debounceTimer) {
          clearTimeout(debounceTimer);
          timers.delete(debounceTimer);
        }
        const delayMs = options.debounceMs ?? (isLowSpecDevice() ? 1_500 : 250);
        debounceTimer = scheduleUnref(() => {
          debounceTimer = null;
          sortQueueByFileSize();
          processNext();
        }, delayMs);
      } else if (exportPauseCount === 0) {
        processNext();
      }
      return true;
    },
    cancelTask(identifier: string, projectId?: string): boolean {
      if (!identifier) return false;
      let cancelled = false;
      for (let i = queue.length - 1; i >= 0; i -= 1) {
        const task = queue[i];
        if (task && matchesTask(task, identifier, projectId)) {
          queue.splice(i, 1);
          registry.cancel([task.assetId || task.inputPath, task.proxyPath]);
          cancelled = true;
        }
      }
      for (const [jobId, entry] of Array.from(activeEntries.entries())) {
        if (matchesTask(entry.task, identifier, projectId)) {
          entry.aborted = true;
          activeEntries.delete(jobId);
          registry.cancel([jobId, entry.task.proxyPath]);
          cancelled = true;
          scheduleUnref(() => processNext(), 50);
        }
      }
      return cancelled;
    },
    pauseForExport(): void {
      exportPauseCount += 1;
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        timers.delete(debounceTimer);
        debounceTimer = null;
      }
      for (const [jobId, entry] of Array.from(activeEntries.entries())) {
        entry.aborted = true;
        activeEntries.delete(jobId);
        registry.cancel([jobId, entry.task.proxyPath]);
        if (!queue.some((item) => item.proxyPath === entry.task.proxyPath)) {
          queue.unshift(entry.task);
        }
        registry.clearCancelled([jobId, entry.task.proxyPath]);
        registry.setProgress(jobId, {
          status: "queued",
          proxyUrl: entry.task.proxyPublicUrl,
          updatedAt: now(),
        });
      }
    },
    resumeAfterExport(): void {
      exportPauseCount = Math.max(0, exportPauseCount - 1);
      if (exportPauseCount === 0 && queue.length > 0 && !disposed) {
        scheduleUnref(() => {
          if (exportPauseCount === 0 && !disposed) processNext();
        }, 600);
      }
    },
    isTaskPending,
    getStatus: (id) => registry.getProgress(id),
    getPendingCount: () => queue.length,
    getActiveCount: () => activeEntries.size,
    dispose(): void {
      disposed = true;
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        timers.delete(debounceTimer);
        debounceTimer = null;
      }
      for (const [timer, onDispose] of timers) {
        clearTimeout(timer);
        onDispose?.();
      }
      timers.clear();
      for (const interval of intervals) {
        clearInterval(interval);
      }
      intervals.clear();
      queue.length = 0;
      for (const entry of activeEntries.values()) {
        entry.aborted = true;
      }
      activeEntries.clear();
      registry.dispose();
    },
  };
}
