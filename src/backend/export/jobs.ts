import nodeFs from "node:fs";
import path from "node:path";
import type { BackendPaths } from "../core/paths";
import { JobRegistry, type KillTreeFn, type RegisterJobOptions, type RegisteredJob } from "../jobs/registry";

import type { ExportWarning } from "./runner";

export interface ExportProgressState {
  progress: number;
  stage: string;
  updatedAt: number;
  warnings?: ExportWarning[];
}

export interface ExportJobManagerOptions {
  paths: BackendPaths;
  fs?: Pick<typeof nodeFs, "existsSync" | "rmSync">;
  now?: () => number;
  killTree?: KillTreeFn;
  ttlMs?: number;
  cleanupIntervalMs?: number;
}

export interface ExportCancelInput {
  projectId?: unknown;
  jobId?: unknown;
  audioJobId?: unknown;
}

export interface ExportJobManager {
  readonly registry: JobRegistry<ExportProgressState>;
  registerJob(id: string, opts?: RegisterJobOptions): RegisteredJob;
  completeJob(id: string): boolean;
  updateProgress(jobId: string, progress: number, stage: string, reset?: boolean): void;
  addWarning(jobId: string, warning: ExportWarning): void;
  getProgress(jobId: string): ExportProgressState | undefined;
  cancelJobs(input: ExportCancelInput): { killed: number };
  pinDir(dirPath: string): () => void;
  isDirPinned(dirPath: string): boolean;
  dispose(): void;
}

export function createExportJobManager(options: ExportJobManagerOptions): ExportJobManager {
  const { paths } = options;
  const fsImpl = options.fs ?? nodeFs;
  const now = options.now ?? Date.now;
  const registry = new JobRegistry<ExportProgressState>({
    ttlMs: options.ttlMs,
    cleanupIntervalMs: options.cleanupIntervalMs,
    now,
    killTree: options.killTree,
  });
  const pinnedDirs = new Map<string, number>();

  const cleanupSeamDir = (id: string, retriesLeft = 3, delayMs = 400): void => {
    const sanitized = id.replace(/[^a-zA-Z0-9_-]/g, "_");
    if (!sanitized) return;
    const seamDir = path.join(paths.jobsDir, "gl_seams", sanitized);
    const resolvedSeamDir = path.resolve(seamDir);
    const prefix = resolvedSeamDir.endsWith(path.sep) ? resolvedSeamDir : `${resolvedSeamDir}${path.sep}`;
    const hasPin = Array.from(pinnedDirs.entries()).some(
      ([pinned, count]) => count > 0 && (pinned === resolvedSeamDir || pinned.startsWith(prefix)),
    );
    if (hasPin) {
      if (retriesLeft > 0) {
        registry.scheduleTimeout(() => cleanupSeamDir(id, retriesLeft - 1, delayMs * 2), delayMs);
      }
      return;
    }
    try {
      if (fsImpl.existsSync(seamDir)) {
        fsImpl.rmSync(seamDir, { recursive: true, force: true });
      }
    } catch {
      if (retriesLeft > 0) {
        registry.scheduleTimeout(() => cleanupSeamDir(id, retriesLeft - 1, delayMs * 2), delayMs);
      }
    }
  };

  return {
    registry,
    registerJob: (id, opts) => registry.register(id, opts),
    completeJob: (id) => registry.complete(id),
    updateProgress(jobId, progress, stage, reset = false): void {
      if (registry.isCancelled(jobId)) return;
      const existing = registry.getProgress(jobId);
      const prev = reset ? 0 : (existing?.progress ?? 0);
      registry.setProgress(jobId, {
        progress: Math.min(100, Math.max(prev, Math.round(progress))),
        stage,
        updatedAt: now(),
        ...(existing?.warnings && existing.warnings.length > 0 ? { warnings: existing.warnings } : {}),
      });
    },
    addWarning(jobId, warning): void {
      if (registry.isCancelled(jobId)) return;
      const existing = registry.getProgress(jobId);
      const prevWarnings = existing?.warnings ?? [];
      if (prevWarnings.some((item) => item.code === warning.code && item.message === warning.message)) return;
      registry.setProgress(jobId, {
        progress: existing?.progress ?? 0,
        stage: existing?.stage ?? "Preparing export...",
        updatedAt: now(),
        warnings: [...prevWarnings, warning],
      });
    },
    getProgress: (jobId) => registry.getProgress(jobId),
    cancelJobs({ projectId, jobId, audioJobId }): { killed: number } {
      const rawJobId = jobId ? String(jobId) : "";
      const ids = Array.from(
        new Set(
          [
            rawJobId,
            audioJobId ? String(audioJobId) : "",
            rawJobId ? `${rawJobId}_audio` : "",
            projectId ? String(projectId) : "",
          ].filter(Boolean),
        ),
      );
      const seamIds = new Set<string>(ids);
      for (const id of ids) {
        const job = registry.getJob(id);
        if (job) {
          seamIds.add(job.id);
          for (const alias of job.aliases) seamIds.add(alias);
        }
      }
      const killed = registry.cancel(ids);
      for (const id of seamIds) {
        cleanupSeamDir(id);
      }
      return { killed };
    },
    pinDir(dirPath: string): () => void {
      const key = path.resolve(dirPath);
      pinnedDirs.set(key, (pinnedDirs.get(key) ?? 0) + 1);
      let released = false;
      return () => {
        if (released) return;
        released = true;
        const next = (pinnedDirs.get(key) ?? 1) - 1;
        if (next <= 0) {
          pinnedDirs.delete(key);
        } else {
          pinnedDirs.set(key, next);
        }
      };
    },
    isDirPinned: (dirPath: string): boolean => (pinnedDirs.get(path.resolve(dirPath)) ?? 0) > 0,
    dispose: () => {
      pinnedDirs.clear();
      registry.dispose();
    },
  };
}
