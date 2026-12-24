import nodeChildProcess from "node:child_process";
import nodeFs from "node:fs";
import nodeOs from "node:os";
import { performance } from "node:perf_hooks";
import { ChildProcessRegistry, defaultKillProcessTree, type KillTreeFn } from "../jobs/registry";

export interface FfmpegProcessProfile {
  label: string;
  command: string;
  startMs: number;
  endMs: number;
  wallMs: number;
  firstProgressMs: number | null;
  speedX: number | null;
  fps: number | null;
  hwNotes: string[];
  retried: boolean;
  exitCode: number | null;
  utimeS?: number;
  stimeS?: number;
  rtimeS?: number;
  stderrTail?: string;
  outputBytes?: number;
}

export interface ExportHardwareStats {
  hasNvidiaGpu: boolean;
  avgCpuPercent: number;
  maxCpuPercent: number;
  maxEventLoopDelayMs: number;
  sampleCount: number;
}

export interface ExportWarning {
  code: string;
  message: string;
}

export interface ExportPerformanceReport {
  jobId: string;
  projectId: string;
  timestamp: string;
  videoDurationSec: number;
  totalFrames: number;
  targetFps: number;
  resolution: string;
  bitrate: string;
  encoder: string;
  isGpu: boolean;
  totalTimeMs: number;
  totalTimeSec: number;
  realtimeFactor: number;
  averageFps: number;
  stages: Record<string, number>;
  deadTimeMs: number;
  deadTimePercent: number;
  processes: FfmpegProcessProfile[];
  hardwareStats: ExportHardwareStats;
  bottleneck: {
    slowestStage: string;
    durationMs: number;
    percentage: number;
    diagnosis: string[];
    recommendations: string[];
  };
  systemInfo: {
    platform: string;
    cpuModel: string;
    totalMemoryMb: number;
    freeMemoryMb: number;
  };
  warnings?: ExportWarning[];
}

export interface ExportReportStore {
  record(report: ExportPerformanceReport): void;
  get(jobId: string): ExportPerformanceReport | null;
  getLatest(): ExportPerformanceReport | null;
}

const MAX_STORED_REPORTS = 20;

export function createExportReportStore(maxReports = MAX_STORED_REPORTS): ExportReportStore {
  const reports = new Map<string, ExportPerformanceReport>();
  let latest: ExportPerformanceReport | null = null;

  return {
    record(report: ExportPerformanceReport): void {
      reports.set(report.jobId, report);
      latest = report;
      if (reports.size > maxReports) {
        const excess = reports.size - maxReports;
        const keys = Array.from(reports.keys());
        for (let i = 0; i < excess; i += 1) {
          const key = keys[i];
          if (key !== undefined) reports.delete(key);
        }
      }
    },
    get: (jobId) => reports.get(jobId) ?? null,
    getLatest: () => latest,
  };
}

export interface RunFfmpegOptions {
  isCancelled?: () => boolean;
  stallMs?: number;
  timeoutMs?: number;
  onProgressSec?: (sec: number) => void;
  getFfmpegPath?: () => string;
  getSpawnEnv?: () => NodeJS.ProcessEnv;
  spawn?: typeof nodeChildProcess.spawn;
  killTree?: KillTreeFn;
  fs?: Pick<typeof nodeFs, "existsSync" | "statSync">;
  profileEnabled?: boolean;
}

export async function runFfmpeg(
  label: string,
  command: string,
  processes: ChildProcessRegistry,
  options: RunFfmpegOptions = {},
): Promise<FfmpegProcessProfile> {
  const ffmpegPath = options.getFfmpegPath?.() ?? "ffmpeg";
  const profileEnabled = options.profileEnabled ?? false;
  let fullCommand = command;
  if (command.startsWith(ffmpegPath)) {
    const tail = command.slice(ffmpegPath.length);
    if (!tail.includes("-benchmark") && !tail.includes("-stats")) {
      fullCommand = profileEnabled
        ? `${ffmpegPath} -benchmark -stats -loglevel info${tail}`
        : `${ffmpegPath} -stats -loglevel warning${tail}`;
    }
  }

  const spawnFn = options.spawn ?? nodeChildProcess.spawn;
  const killTree = options.killTree ?? defaultKillProcessTree;
  const fsImpl = options.fs ?? nodeFs;
  const startMs = performance.now();
  const profile: FfmpegProcessProfile = {
    label,
    command: fullCommand,
    startMs,
    endMs: 0,
    wallMs: 0,
    firstProgressMs: null,
    speedX: null,
    fps: null,
    hwNotes: [],
    retried: false,
    exitCode: null,
  };

  return new Promise<FfmpegProcessProfile>((resolve, reject) => {
    if (options.isCancelled?.()) {
      reject(new Error(`Export cancelled before starting ffmpeg [${label}]`));
      return;
    }

    const child = spawnFn(fullCommand, {
      shell: true,
      detached: process.platform !== "win32",
      windowsHide: true,
      env: options.getSpawnEnv?.() ?? process.env,
    });
    processes.add(child);

    if (options.isCancelled?.()) {
      processes.delete(child);
      killTree(child.pid);
      reject(new Error(`Export cancelled during ffmpeg spawn [${label}]`));
      return;
    }

    let stderrBuf = "";
    let hardTimer: ReturnType<typeof setTimeout> | null = null;
    let stallTimer: ReturnType<typeof setTimeout> | null = null;
    let killReason: string | null = null;

    const killForReason = (reason: string) => {
      if (killReason) return;
      killReason = reason;
      killTree(child.pid);
    };

    const clearTimers = () => {
      if (hardTimer) {
        clearTimeout(hardTimer);
        hardTimer = null;
      }
      if (stallTimer) {
        clearTimeout(stallTimer);
        stallTimer = null;
      }
    };

    const resetStallTimer = () => {
      if (!options.stallMs || options.stallMs <= 0) return;
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = setTimeout(() => {
        killForReason(`stalled: no progress for ${Math.round(options.stallMs! / 1000)}s`);
      }, options.stallMs);
      stallTimer.unref?.();
    };

    resetStallTimer();
    if (options.timeoutMs && options.timeoutMs > 0) {
      hardTimer = setTimeout(() => {
        killForReason(`hard timeout ${Math.round(options.timeoutMs! / 1000)}s`);
      }, options.timeoutMs);
      hardTimer.unref?.();
    }

    child.stderr?.on("data", (chunk) => {
      const text = String(chunk);
      stderrBuf = (stderrBuf + text).slice(-8_000);
      if (
        /lacking required capabilities|doesn't support hardware accelerated|Function not implemented|Impossible to convert between the formats|Failed setup for format/i.test(
          text,
        )
      ) {
        killForReason("hardware decoder unsupported for this input");
      }
      if (/time=\d/.test(text)) {
        resetStallTimer();
        if (profile.firstProgressMs === null) {
          profile.firstProgressMs = Math.round(performance.now() - startMs);
        }
        if (options.onProgressSec) {
          const re = /time=(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/g;
          let match: RegExpExecArray | null;
          let latestSec: number | null = null;
          while ((match = re.exec(text)) !== null) {
            latestSec =
              Number(match[1]) * 3600 + Number(match[2]) * 60 + Number.parseFloat(match[3] || "0");
          }
          if (latestSec !== null) options.onProgressSec(latestSec);
        }
      }
      const speedMatch = Array.from(text.matchAll(/speed=\s*([\d.]+)x/g)).pop();
      if (speedMatch?.[1]) profile.speedX = Number.parseFloat(speedMatch[1]);
      const fpsMatch = Array.from(text.matchAll(/fps=\s*([\d.]+)/g)).pop();
      if (fpsMatch?.[1]) profile.fps = Number.parseFloat(fpsMatch[1]);
      const benchMatch = /bench: utime=([\d.]+)s stime=([\d.]+)s rtime=([\d.]+)s/.exec(text);
      if (benchMatch) {
        profile.utimeS = Number.parseFloat(benchMatch[1] || "0");
        profile.stimeS = Number.parseFloat(benchMatch[2] || "0");
        profile.rtimeS = Number.parseFloat(benchMatch[3] || "0");
      }
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (
          trimmed &&
          !trimmed.startsWith("configuration:") &&
          !trimmed.startsWith("libav") &&
          /hwaccel|d3d11va|dxva2|cuda|qsv|nvenc|Failed setup|No device|Stream mapping|fallback/i.test(
            trimmed,
          ) &&
          profile.hwNotes.length < 15 &&
          !profile.hwNotes.includes(trimmed)
        ) {
          profile.hwNotes.push(trimmed);
        }
      }
    });

    child.on?.("close", (code: unknown) => {
      clearTimers();
      processes.delete(child);
      const exitCode = typeof code === "number" ? code : null;
      profile.endMs = performance.now();
      profile.wallMs = Math.round(profile.endMs - startMs);
      profile.exitCode = exitCode;
      profile.stderrTail = stderrBuf.slice(-1_500);
      const outputMatch = /"([^"]+\.(?:mp4|mov|wav|mp3|mkv))"$/i.exec(command.trim());
      if (outputMatch?.[1] && fsImpl.existsSync(outputMatch[1])) {
        try {
          profile.outputBytes = fsImpl.statSync(outputMatch[1]).size;
        } catch {
          // Ignore transient stat failures on output file.
        }
      }
      if (exitCode === 0) {
        resolve(profile);
        return;
      }
      const err = Object.assign(
        new Error(`ffmpeg [${label}] exit code ${exitCode}${killReason ? ` (${killReason})` : ""}`),
        { run: profile },
      );
      reject(err);
    });

    child.on?.("error", (err: unknown) => {
      clearTimers();
      processes.delete(child);
      profile.endMs = performance.now();
      profile.wallMs = Math.round(profile.endMs - startMs);
      reject(Object.assign(err instanceof Error ? err : new Error(String(err)), { run: profile }));
    });
  });
}

export interface ExportProfilerOptions {
  enableSampling?: boolean;
  reportStore?: ExportReportStore;
}

export class ExportProfiler {
  readonly jobId: string;
  readonly projectId: string;
  private readonly startTime = performance.now();
  private videoDurationSec = 0;
  private targetFps = 30;
  private resolution = "1920x1080";
  private bitrate = "8000k";
  private encoder = "Unknown";
  private isGpu = false;
  private readonly stageStarts = new Map<string, number>();
  private readonly stageDurations = new Map<string, number>();
  private readonly processes: FfmpegProcessProfile[] = [];
  private readonly warnings: ExportWarning[] = [];
  private readonly reportStore?: ExportReportStore;
  private readonly samples: number[] = [];
  private prevCpuTimes: { idle: number; total: number } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(jobId: string, projectId: string, options: ExportProfilerOptions = {}) {
    this.jobId = jobId;
    this.projectId = projectId;
    this.reportStore = options.reportStore;
    if (options.enableSampling) {
      this.timer = setInterval(() => {
        this.samples.push(this.readCpuPercent());
      }, 500);
      this.timer.unref?.();
    }
  }

  private readCpuPercent(): number {
    let idle = 0;
    let total = 0;
    for (const cpu of nodeOs.cpus()) {
      for (const value of Object.values(cpu.times)) total += value;
      idle += cpu.times.idle;
    }
    if (!this.prevCpuTimes) {
      this.prevCpuTimes = { idle, total };
      return 0;
    }
    const dIdle = idle - this.prevCpuTimes.idle;
    const dTotal = total - this.prevCpuTimes.total;
    this.prevCpuTimes = { idle, total };
    return dTotal <= 0 ? 0 : Math.max(0, Math.min(100, Math.round(((dTotal - dIdle) / dTotal) * 100)));
  }

  setVideoSpecs(specs: {
    durationSec?: number;
    fps?: number;
    resolution?: string;
    bitrate?: string;
    encoder?: string;
    isGpu?: boolean;
  }): void {
    this.videoDurationSec = Math.max(0.1, specs.durationSec || 0);
    this.targetFps = specs.fps || 30;
    this.resolution = specs.resolution || "1920x1080";
    this.bitrate = specs.bitrate || "8000k";
    this.encoder = specs.encoder || "Unknown";
    this.isGpu = Boolean(specs.isGpu);
  }

  startStage(name: string): void {
    this.stageStarts.set(name, performance.now());
  }

  endStage(name: string): void {
    const start = this.stageStarts.get(name) ?? performance.now();
    const duration = Math.max(1, Math.round(performance.now() - start));
    this.stageDurations.set(name, (this.stageDurations.get(name) ?? 0) + duration);
  }

  recordProcess(profile: FfmpegProcessProfile): void {
    this.processes.push(profile);
  }

  addWarning(warning: ExportWarning): void {
    if (!this.warnings.some((item) => item.code === warning.code && item.message === warning.message)) {
      this.warnings.push(warning);
    }
  }

  generateReport(): ExportPerformanceReport {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    const totalTimeMs = Math.max(1, Math.round(performance.now() - this.startTime));
    const totalTimeSec = Number.parseFloat((totalTimeMs / 1000).toFixed(2));
    const totalFrames = Math.round(this.videoDurationSec * this.targetFps);
    const averageFps = Number.parseFloat((totalFrames / (totalTimeMs / 1000)).toFixed(1));
    const realtimeFactor = Number.parseFloat((this.videoDurationSec / (totalTimeMs / 1000)).toFixed(2));

    const intervals = this.processes
      .map((p) => ({ start: p.startMs, end: p.endMs }))
      .sort((a, b) => a.start - b.start);
    let busyMs = 0;
    if (intervals.length > 0) {
      let curStart = intervals[0]!.start;
      let curEnd = intervals[0]!.end;
      for (let i = 1; i < intervals.length; i += 1) {
        const next = intervals[i]!;
        if (next.start < curEnd) curEnd = Math.max(curEnd, next.end);
        else {
          busyMs += curEnd - curStart;
          curStart = next.start;
          curEnd = next.end;
        }
      }
      busyMs += curEnd - curStart;
    }

    const deadTimeMs = Math.max(0, Math.round(totalTimeMs - busyMs));
    const deadTimePercent = Number.parseFloat(((deadTimeMs / totalTimeMs) * 100).toFixed(1));
    const stages: Record<string, number> = Object.fromEntries(this.stageDurations.entries());

    let slowestStage = "Final Assembly";
    let slowestMs = 0;
    for (const [name, duration] of this.stageDurations.entries()) {
      if (duration > slowestMs) {
        slowestMs = duration;
        slowestStage = name;
      }
    }
    const slowestPct = Number.parseFloat(((slowestMs / totalTimeMs) * 100).toFixed(1));

    const avgCpuPercent =
      this.samples.length > 0
        ? Math.round(this.samples.reduce((sum, v) => sum + v, 0) / this.samples.length)
        : 0;
    const maxCpuPercent = this.samples.length > 0 ? Math.max(...this.samples) : 0;
    const cpus = nodeOs.cpus();

    const report: ExportPerformanceReport = {
      jobId: this.jobId,
      projectId: this.projectId,
      timestamp: new Date().toISOString(),
      videoDurationSec: Number.parseFloat(this.videoDurationSec.toFixed(2)),
      totalFrames,
      targetFps: this.targetFps,
      resolution: this.resolution,
      bitrate: this.bitrate,
      encoder: this.encoder,
      isGpu: this.isGpu,
      totalTimeMs,
      totalTimeSec,
      realtimeFactor,
      averageFps,
      stages,
      deadTimeMs,
      deadTimePercent,
      processes: this.processes,
      hardwareStats: {
        hasNvidiaGpu: false,
        avgCpuPercent,
        maxCpuPercent,
        maxEventLoopDelayMs: 0,
        sampleCount: this.samples.length,
      },
      bottleneck: {
        slowestStage,
        durationMs: slowestMs,
        percentage: slowestPct,
        diagnosis: [],
        recommendations: [],
      },
      systemInfo: {
        platform: `${nodeOs.platform()} ${nodeOs.arch()}`,
        cpuModel: cpus[0]?.model.trim() || "Unknown CPU",
        totalMemoryMb: Math.round(nodeOs.totalmem() / 1024 / 1024),
        freeMemoryMb: Math.round(nodeOs.freemem() / 1024 / 1024),
      },
      ...(this.warnings.length > 0 ? { warnings: [...this.warnings] } : {}),
    };
    this.reportStore?.record(report);
    return report;
  }

  dispose(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
