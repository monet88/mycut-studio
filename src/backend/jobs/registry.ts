import { execFile } from "node:child_process";

export interface ChildProcessLike {
  pid?: number;
  stderr?: NodeJS.ReadableStream | null;
  stdout?: NodeJS.ReadableStream | null;
  kill?(signal?: NodeJS.Signals | number): boolean | void;
  once?(event: "exit" | "close" | "error", listener: (...args: unknown[]) => void): unknown;
  on?(event: "exit" | "close" | "error", listener: (...args: unknown[]) => void): unknown;
}

export type KillTreeFn = (pid: number | undefined) => void;

export function defaultKillProcessTree(pid: number | undefined): void {
  if (!pid || !Number.isInteger(pid) || pid <= 0) return;
  try {
    if (process.platform === "win32") {
      execFile("taskkill", ["/pid", String(pid), "/T", "/F"], { windowsHide: true }, (err) => {
        if (err) {
          try {
            process.kill(pid, "SIGKILL");
          } catch {
            // Process may already have exited.
          }
        }
      });
    } else {
      process.kill(-pid, "SIGKILL");
    }
  } catch {
    try {
      process.kill(pid, "SIGKILL");
    } catch {
      // Process may already have exited.
    }
  }
}

export class ChildProcessRegistry {
  private readonly procs = new Set<ChildProcessLike>();
  private readonly killTree: KillTreeFn;

  constructor(killTree: KillTreeFn = defaultKillProcessTree) {
    this.killTree = killTree;
  }

  get size(): number {
    return this.procs.size;
  }

  add(child: ChildProcessLike): void {
    this.procs.add(child);
    const cleanup = () => {
      this.procs.delete(child);
    };
    child.once?.("exit", cleanup);
    child.once?.("close", cleanup);
    child.once?.("error", cleanup);
  }

  delete(child: ChildProcessLike): boolean {
    return this.procs.delete(child);
  }

  killAll(): number {
    const active = Array.from(this.procs);
    this.procs.clear();
    let killed = 0;
    for (const child of active) {
      killed += 1;
      if (child.pid) {
        this.killTree(child.pid);
      } else {
        try {
          child.kill?.("SIGKILL");
        } catch {
          // Process may already have exited.
        }
      }
    }
    return killed;
  }

  dispose(): void {
    this.killAll();
  }
}

export interface RegisteredJob<TState = unknown> {
  id: string;
  aliases: string[];
  state?: TState;
  processes: ChildProcessRegistry;
  cancel: () => number;
  complete: () => boolean;
  isCancelled: () => boolean;
  updatedAt: number;
}

export interface JobRegistryOptions {
  ttlMs?: number;
  cleanupIntervalMs?: number;
  now?: () => number;
  killTree?: KillTreeFn;
}

export interface RegisterJobOptions<TState = unknown> {
  aliases?: string[];
  state?: TState;
  onCancel?: () => void;
}

const DEFAULT_TTL_MS = 1_800_000;
const DEFAULT_CLEANUP_INTERVAL_MS = 900_000;

export class JobRegistry<TProgress extends { updatedAt: number }, TJobState = unknown> {
  private readonly jobs = new Map<string, RegisteredJob<TJobState>>();
  private readonly progress = new Map<string, TProgress>();
  private readonly cancelledTombstones = new Map<string, number>();
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private cleanupInterval: ReturnType<typeof setInterval> | null = null;
  private readonly ttlMs: number;
  private readonly cleanupIntervalMs: number;
  private readonly now: () => number;
  private readonly killTree: KillTreeFn;
  private disposed = false;

  constructor(options: JobRegistryOptions = {}) {
    this.ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
    this.cleanupIntervalMs = options.cleanupIntervalMs ?? DEFAULT_CLEANUP_INTERVAL_MS;
    this.now = options.now ?? Date.now;
    this.killTree = options.killTree ?? defaultKillProcessTree;
  }

  private ensureCleanupTimer(): void {
    if (this.disposed || this.cleanupInterval || this.cleanupIntervalMs <= 0) return;
    this.cleanupInterval = setInterval(() => {
      this.prune();
    }, this.cleanupIntervalMs);
    this.cleanupInterval.unref?.();
  }

  register(id: string, opts: RegisterJobOptions<TJobState> = {}): RegisteredJob<TJobState> {
    this.ensureCleanupTimer();
    const aliases = Array.from(new Set([id, ...(opts.aliases ?? [])].filter(Boolean)));
    const collided = new Set<RegisteredJob<TJobState>>();
    for (const key of aliases) {
      const existing = this.jobs.get(key);
      if (existing) collided.add(existing);
    }
    for (const existing of collided) {
      existing.cancel();
    }
    for (const key of aliases) {
      this.cancelledTombstones.delete(key);
    }

    const processes = new ChildProcessRegistry(this.killTree);
    let cancelled = false;
    let completed = false;
    let onCancel = opts.onCancel;

    const detach = () => {
      for (const key of aliases) {
        if (this.jobs.get(key) === job) {
          this.jobs.delete(key);
        }
      }
      onCancel = undefined;
    };

    const job: RegisteredJob<TJobState> = {
      id,
      aliases,
      state: opts.state,
      processes,
      isCancelled: () => cancelled,
      updatedAt: this.now(),
      complete: () => {
        if (cancelled || completed) return false;
        completed = true;
        job.updatedAt = this.now();
        detach();
        return true;
      },
      cancel: () => {
        if (cancelled || completed) return 0;
        cancelled = true;
        const cancelledAt = this.now();
        const killed = processes.killAll();
        const cb = onCancel;
        detach();
        for (const key of aliases) {
          this.progress.delete(key);
          this.cancelledTombstones.set(key, cancelledAt);
        }
        cb?.();
        return killed;
      },
    };

    for (const key of aliases) {
      this.jobs.set(key, job);
    }
    return job;
  }

  complete(id: string): boolean {
    const job = this.jobs.get(id);
    return job ? job.complete() : false;
  }

  unregister(id: string): boolean {
    const job = this.jobs.get(id);
    if (!job) {
      this.progress.delete(id);
      return false;
    }
    const keys = [...job.aliases];
    const done = job.complete();
    for (const key of keys) {
      this.progress.delete(key);
    }
    return done;
  }

  isCancelled(id: string): boolean {
    if (this.jobs.get(id)?.isCancelled()) return true;
    const cancelledAt = this.cancelledTombstones.get(id);
    if (cancelledAt === undefined) return false;
    if (this.now() - cancelledAt <= this.ttlMs) return true;
    this.cancelledTombstones.delete(id);
    return false;
  }

  getJob(id: string): RegisteredJob<TJobState> | undefined {
    return this.jobs.get(id);
  }

  setProgress(id: string, entry: TProgress): void {
    if (this.isCancelled(id)) return;
    this.ensureCleanupTimer();
    const job = this.jobs.get(id);
    if (job) job.updatedAt = entry.updatedAt;
    this.progress.set(id, entry);
  }

  getProgress(id: string): TProgress | undefined {
    return this.progress.get(id);
  }

  deleteProgress(id: string): void {
    this.progress.delete(id);
  }

  clearCancelled(ids: string[]): void {
    for (const id of ids) {
      if (id) this.cancelledTombstones.delete(id);
    }
  }

  cancel(ids: string[]): number {
    const seen = new Set<RegisteredJob<TJobState>>();
    const cancelledAt = this.now();
    let killed = 0;
    for (const id of new Set(ids.filter(Boolean))) {
      const job = this.jobs.get(id);
      if (job && !seen.has(job)) {
        seen.add(job);
        killed += job.cancel();
      }
      this.progress.delete(id);
      this.cancelledTombstones.set(id, cancelledAt);
    }
    return killed;
  }

  prune(nowMs = this.now()): void {
    for (const [id, entry] of this.progress.entries()) {
      if (nowMs - entry.updatedAt > this.ttlMs) {
        this.progress.delete(id);
      }
    }
    for (const [id, cancelledAt] of this.cancelledTombstones.entries()) {
      if (nowMs - cancelledAt > this.ttlMs) {
        this.cancelledTombstones.delete(id);
      }
    }
  }

  scheduleTimeout(fn: () => void, delayMs: number): ReturnType<typeof setTimeout> {
    const timer = setTimeout(() => {
      this.timers.delete(timer);
      fn();
    }, delayMs);
    timer.unref?.();
    this.timers.add(timer);
    return timer;
  }

  dispose(): void {
    this.disposed = true;
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    for (const timer of this.timers) {
      clearTimeout(timer);
    }
    this.timers.clear();

    const uniqueJobs = new Set(this.jobs.values());
    this.jobs.clear();
    for (const job of uniqueJobs) {
      job.cancel();
    }
    this.progress.clear();
    this.cancelledTombstones.clear();
  }
}
