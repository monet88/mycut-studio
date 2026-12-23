import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import express from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/backend/app/createApp";
import { HttpError } from "../../src/backend/core/errors";
import { createPathResolver } from "../../src/backend/core/paths";
import {
  APPROVE_EXPORT_DIR_MESSAGE_TYPE,
  createApprovedExportDirStore,
} from "../../src/backend/export/approved-dirs";
import { createExportJobManager } from "../../src/backend/export/jobs";
import {
  approveExportDir as moduleApproveExportDir,
  startInprocessBackend,
  stopInprocessBackend,
} from "../../src/backend/index";
import {
  createExportReportStore,
  ExportProfiler,
  runFfmpeg,
} from "../../src/backend/export/runner";
import { ChildProcessRegistry, JobRegistry, type ChildProcessLike } from "../../src/backend/jobs/registry";

const tempDirs: string[] = [];

function makeTempDir(prefix = "catcut-export-"): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeFakeChild(pid: number): ChildProcessLike & EventEmitter & { stderrEmitter: EventEmitter } {
  const emitter = new EventEmitter();
  const stderrEmitter = new EventEmitter();
  return Object.assign(emitter, {
    pid,
    stderr: stderrEmitter as unknown as NodeJS.ReadableStream,
    stderrEmitter,
    kill: vi.fn(() => true),
  });
}

async function listenEphemeral(app: express.Express): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Expected numeric loopback address");
  }
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections?.();
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

afterEach(() => {
  vi.useRealTimers();
  while (tempDirs.length > 0) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("jobs/registry", () => {
  it("tracks child processes, deduplicates alias cancellations, prunes stale progress, and unrefs/clears timers", () => {
    const killedPids: Array<number | undefined> = [];
    const childReg = new ChildProcessRegistry((pid) => killedPids.push(pid));
    const c1 = makeFakeChild(101);
    const c2 = makeFakeChild(102);
    childReg.add(c1);
    childReg.add(c2);
    expect(childReg.size).toBe(2);
    c1.emit("exit", 0);
    expect(childReg.size).toBe(1);
    expect(childReg.killAll()).toBe(1);
    expect(killedPids).toEqual([102]);
    expect(childReg.size).toBe(0);

    let now = 1_000;
    const intervalRefs: boolean[] = [];
    const timeoutRefs: boolean[] = [];
    const origSetInterval = globalThis.setInterval;
    const origSetTimeout = globalThis.setTimeout;
    const createdIntervals: ReturnType<typeof setInterval>[] = [];
    const createdTimeouts: ReturnType<typeof setTimeout>[] = [];

    globalThis.setInterval = ((...args: Parameters<typeof setInterval>) => {
      const id = origSetInterval(...args);
      createdIntervals.push(id);
      intervalRefs.push(Boolean(id.hasRef?.()));
      return id;
    }) as typeof setInterval;
    globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
      const id = origSetTimeout(...args);
      createdTimeouts.push(id);
      timeoutRefs.push(Boolean(id.hasRef?.()));
      return id;
    }) as typeof setTimeout;

    const clearedIntervals: unknown[] = [];
    const clearedTimeouts: unknown[] = [];
    const origClearInterval = globalThis.clearInterval;
    const origClearTimeout = globalThis.clearTimeout;
    globalThis.clearInterval = ((id?: ReturnType<typeof setInterval>) => {
      if (id !== undefined) clearedIntervals.push(id);
      return origClearInterval(id);
    }) as typeof clearInterval;
    globalThis.clearTimeout = ((id?: ReturnType<typeof setTimeout>) => {
      if (id !== undefined) clearedTimeouts.push(id);
      return origClearTimeout(id);
    }) as typeof clearTimeout;

    try {
      const registry = new JobRegistry<{ progress: number; stage: string; updatedAt: number }>({
        ttlMs: 1_000,
        cleanupIntervalMs: 60_000,
        now: () => now,
        killTree: (pid) => killedPids.push(pid),
      });

      const onCleanup = vi.fn();
      const job = registry.register("job-1", { aliases: ["proj-1"], onCancel: onCleanup });
      const proc = makeFakeChild(202);
      job.processes.add(proc);
      registry.setProgress("job-1", { progress: 40, stage: "encoding", updatedAt: now });
      registry.setProgress("stale-job", { progress: 10, stage: "old", updatedAt: now });

      const retryFired = vi.fn();
      registry.scheduleTimeout(retryFired, 60_000);

      // Verify cleanup timer and scheduled timeout are unref'd (wait: scheduleTimeout unrefs after returning, so check directly).
      expect(createdIntervals.length).toBeGreaterThanOrEqual(1);
      expect(createdIntervals.every((id) => !id.hasRef?.())).toBe(true);
      expect(createdTimeouts.every((id) => !id.hasRef?.())).toBe(true);
      expect(intervalRefs.length).toBeGreaterThanOrEqual(1);
      expect(timeoutRefs.length).toBeGreaterThanOrEqual(1);

      // Cancelling both jobId and alias projectId must invoke cancel once and kill proc once.
      const killed = registry.cancel(["job-1", "proj-1"]);
      expect(killed).toBe(1);
      expect(job.isCancelled()).toBe(true);
      expect(onCleanup).toHaveBeenCalledTimes(1);
      expect(killedPids).toContain(202);
      expect(registry.getProgress("job-1")).toBeUndefined();

      now = 3_000;
      registry.prune();
      expect(registry.getProgress("stale-job")).toBeUndefined();

      registry.dispose();
      for (const id of createdIntervals) {
        expect(clearedIntervals).toContain(id);
      }
      for (const id of createdTimeouts) {
        expect(clearedTimeouts).toContain(id);
      }
      expect(retryFired).not.toHaveBeenCalled();
    } finally {
      globalThis.setInterval = origSetInterval;
      globalThis.setTimeout = origSetTimeout;
      globalThis.clearInterval = origClearInterval;
      globalThis.clearTimeout = origClearTimeout;
    }
  });

  it("handles complete(), cancelled tombstones, alias collisions, and gl_seams cleanup by projectId", () => {
    const temp = makeTempDir("catcut-job-fix-");
    let now = 1_000;
    const registry = new JobRegistry<{ progress: number; stage: string; updatedAt: number }>({
      ttlMs: 500,
      cleanupIntervalMs: 0,
      now: () => now,
      killTree: vi.fn(),
    });

    const onCancel1 = vi.fn();
    registry.register("j1", { aliases: ["proj-shared"], onCancel: onCancel1 });
    registry.setProgress("j1", { progress: 50, stage: "running", updatedAt: now });
    expect(registry.complete("j1")).toBe(true);
    expect(registry.getJob("j1")).toBeUndefined();
    expect(registry.getJob("proj-shared")).toBeUndefined();
    // Completed job keeps progress until TTL prune and releases onCancel closure.
    expect(registry.getProgress("j1")?.progress).toBe(50);
    expect(onCancel1).not.toHaveBeenCalled();
    now = 2_000;
    registry.prune();
    expect(registry.getProgress("j1")).toBeUndefined();

    // Alias collision cancels superseded job cleanly, while new job can run on shared projectId.
    const onOldCancel = vi.fn();
    const oldJob = registry.register("old-job", { aliases: ["proj-shared"], onCancel: onOldCancel });
    const oldProc = makeFakeChild(901);
    oldJob.processes.add(oldProc);
    const newJob = registry.register("new-job", { aliases: ["proj-shared"] });
    expect(oldJob.isCancelled()).toBe(true);
    expect(onOldCancel).toHaveBeenCalledTimes(1);
    expect(registry.isCancelled("old-job")).toBe(true);
    expect(registry.isCancelled("proj-shared")).toBe(false);
    expect(registry.isCancelled("new-job")).toBe(false);

    // Late progress update cannot resurrect cancelled job.
    registry.setProgress("old-job", { progress: 99, stage: "late", updatedAt: now });
    expect(registry.getProgress("old-job")).toBeUndefined();

    // Tombstone expires after TTL.
    now = 3_000;
    registry.prune();
    expect(registry.isCancelled("old-job")).toBe(false);

    // unregister removes active job and its progress immediately.
    registry.setProgress("new-job", { progress: 15, stage: "prep", updatedAt: now });
    expect(registry.unregister("new-job")).toBe(true);
    expect(registry.getProgress("new-job")).toBeUndefined();
    expect(newJob.isCancelled()).toBe(false);
    registry.dispose();

    // Cancelling only by projectId cleans gl_seams/<job.id>.
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp });
    const manager = createExportJobManager({ paths, killTree: vi.fn() });
    const seamDir = path.join(paths.jobsDir, "gl_seams", "actual-job-id");
    mkdirSync(seamDir, { recursive: true });
    const active = manager.registerJob("actual-job-id", { aliases: ["proj-only"] });
    manager.updateProgress("actual-job-id", 42, "encoding");
    manager.cancelJobs({ projectId: "proj-only" });
    expect(active.isCancelled()).toBe(true);
    expect(existsSync(seamDir)).toBe(false);
    // Late updateProgress cannot resurrect after cancel.
    manager.updateProgress("actual-job-id", 80, "late");
    expect(manager.getProgress("actual-job-id")).toBeUndefined();
    manager.dispose();
  });
});

describe("export/approved-dirs", () => {
  it("syncs approvals via parentPort (raw and MessageEvent), removes listeners on dispose, and blocks escapes", () => {
    const temp = makeTempDir("catcut-approve-");
    const home = path.join(temp, "home");
    const approvedA = path.join(temp, "approved-a");
    const approvedB = path.join(temp, "approved-b");
    const outside = path.join(temp, "outside");
    mkdirSync(home, { recursive: true });
    mkdirSync(approvedA, { recursive: true });
    mkdirSync(approvedB, { recursive: true });
    mkdirSync(outside, { recursive: true });

    const paths = createPathResolver({ appDataDir: path.join(temp, "app"), resourcesDir: temp, homedir: home, cwd: temp });
    const port = new EventEmitter();
    const store = createApprovedExportDirStore({ paths });
    store.attachParentPort(port);

    expect(port.listenerCount("message")).toBe(1);
    expect(() => store.ensureAllowedDir(approvedA)).toThrow(HttpError);

    // Raw message shape.
    port.emit("message", { type: APPROVE_EXPORT_DIR_MESSAGE_TYPE, dir: approvedA });
    expect(store.ensureAllowedDir(path.join(approvedA, "captions"))).toBe(
      path.join(path.resolve(approvedA), "captions"),
    );

    // Electron MessageEvent shape ({ data }).
    port.emit("message", { data: { type: APPROVE_EXPORT_DIR_MESSAGE_TYPE, dir: approvedB } });
    expect(store.isAllowed(approvedB)).toBe(true);
    expect(store.isAllowed(outside)).toBe(false);

    // Symlink escape inside approved dir must be denied with 403.
    const linkDir = path.join(approvedA, "sym-out");
    try {
      symlinkSync(outside, linkDir, process.platform === "win32" ? "junction" : "dir");
      expect(() => store.ensureAllowedDir(path.join(linkDir, "sub"))).toThrow(HttpError);
    } catch {
      // Skip if OS denies symlink/junction creation.
    }

    store.dispose();
    expect(port.listenerCount("message")).toBe(0);
  });

  it("mirrors approved dirs into globalThis.__catcutApprovedExportDirs and cleans only its own entries on dispose", () => {
    const temp = makeTempDir("catcut-approve-mirror-");
    const dirA = path.join(temp, "a");
    const dirB = path.join(temp, "b");
    const preExisting = path.join(temp, "pre");
    mkdirSync(dirA, { recursive: true });
    mkdirSync(dirB, { recursive: true });
    const paths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp });
    const g = globalThis as { __catcutApprovedExportDirs?: Set<string> };
    delete g.__catcutApprovedExportDirs;

    const store = createApprovedExportDirStore({ paths });
    store.approve(dirA);
    expect((g as { __catcutApprovedExportDirs?: Set<string> }).__catcutApprovedExportDirs?.has(path.resolve(dirA))).toBe(true);
    store.dispose();
    expect(g.__catcutApprovedExportDirs).toBeUndefined();

    // Preserve pre-existing entries added outside this store.
    g.__catcutApprovedExportDirs = new Set([path.resolve(preExisting)]);
    const store2 = createApprovedExportDirStore({ paths });
    store2.approve(dirB);
    store2.approve(preExisting);
    store2.dispose();
    expect(g.__catcutApprovedExportDirs?.has(path.resolve(preExisting))).toBe(true);
    expect(g.__catcutApprovedExportDirs?.has(path.resolve(dirB))).toBe(false);
    delete g.__catcutApprovedExportDirs;
  });
});

describe("export/runner", () => {
  it("runs ffmpeg with progress parsing, cancellation, and bounded report history", async () => {
    const childReg = new ChildProcessRegistry();
    const proc = makeFakeChild(303);
    const spawnFn = vi.fn(() => proc);
    const progress: number[] = [];

    const runPromise = runFfmpeg("clip-1", 'ffmpeg -i in.mp4 "out.mp4"', childReg, {
      getFfmpegPath: () => "ffmpeg",
      getSpawnEnv: () => ({}),
      spawn: spawnFn as unknown as typeof import("node:child_process").spawn,
      profileEnabled: false,
      onProgressSec: (sec) => progress.push(sec),
    });

    proc.stderrEmitter.emit("data", "frame=30 fps=60.0 size=10kB time=00:00:02.50 bitrate=100kbits/s speed=2.0x\n");
    proc.stderrEmitter.emit("data", "bench: utime=0.5s stime=0.1s rtime=0.8s\n");
    proc.emit("close", 0);

    const run = await runPromise;
    expect(run.exitCode).toBe(0);
    expect(run.fps).toBe(60);
    expect(run.speedX).toBe(2);
    expect(run.rtimeS).toBe(0.8);
    expect(progress).toEqual([2.5]);
    expect(spawnFn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ detached: process.platform !== "win32", shell: true, windowsHide: true }),
    );

    await expect(
      runFfmpeg("cancelled", "ffmpeg -i a b", childReg, {
        isCancelled: () => true,
        spawn: spawnFn as unknown as typeof import("node:child_process").spawn,
      }),
    ).rejects.toThrow(/cancelled/i);

    const store = createExportReportStore();
    expect(store.getLatest()).toBeNull();
    for (let i = 0; i < 25; i += 1) {
      const profiler = new ExportProfiler(`job-${i}`, "proj-1", { enableSampling: false, reportStore: store });
      profiler.setVideoSpecs({ durationSec: 2, fps: 30, resolution: "1280x720", bitrate: "4000k", encoder: "cpu", isGpu: false });
      profiler.startStage("encode");
      profiler.recordProcess(run);
      profiler.endStage("encode");
      profiler.generateReport();
    }
    expect(store.get("job-0")).toBeNull();
    expect(store.get("job-24")?.jobId).toBe("job-24");
    expect(store.getLatest()?.jobId).toBe("job-24");
  });
});

describe("core export HTTP routes", () => {
  it("serves check-unique-name, captions containment (403), performance reports, cleanup routes, and auth", async () => {
    const temp = makeTempDir("catcut-be-exp-");
    const home = path.join(temp, "home");
    const approved = path.join(temp, "approved-dir");
    const outside = path.join(temp, "outside-dir");
    const appDataDir = path.join(temp, "appdata");
    const distDir = path.join(temp, "dist");
    mkdirSync(home, { recursive: true });
    mkdirSync(approved, { recursive: true });
    mkdirSync(outside, { recursive: true });
    mkdirSync(path.join(appDataDir, "public", "uploads"), { recursive: true });
    mkdirSync(path.join(appDataDir, "uploads"), { recursive: true });
    mkdirSync(distDir, { recursive: true });
    writeFileSync(path.join(distDir, "index.html"), "<html><head></head><body>ok</body></html>");

    const paths = createPathResolver({ appDataDir, resourcesDir: temp, homedir: home, cwd: temp });
    const reports = createExportReportStore();
    const token = "exp-token";
    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: token,
      paths,
      exportReports: reports,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const srv = await listenEphemeral(instance.app);
    const headers = { "x-catcut-session": token, "content-type": "application/json" };

    try {
      // Auth boundary still protects TS export routes.
      expect((await fetch(`${srv.baseUrl}/api/export-progress/j1`)).status).toBe(403);
      expect((await fetch(`${srv.baseUrl}/api/export-cancel`, { method: "POST" })).status).toBe(403);

      // Performance reports: 404 before any report, 200 after.
      const latest404 = await fetch(`${srv.baseUrl}/api/export-performance-report-latest`, { headers });
      expect(latest404.status).toBe(404);
      expect(await latest404.json()).toEqual({ error: "No export performance report found yet" });

      const byId404 = await fetch(`${srv.baseUrl}/api/export-performance-report/missing-1`, { headers });
      expect(byId404.status).toBe(404);
      expect(await byId404.json()).toEqual({ error: "Report for job missing-1 not found" });

      const profiler = new ExportProfiler("rep-1", "p1", { enableSampling: false, reportStore: reports });
      profiler.generateReport();
      expect(
        ((await (await fetch(`${srv.baseUrl}/api/export-performance-report-latest`, { headers })).json()) as { jobId: string }).jobId,
      ).toBe("rep-1");
      expect(
        ((await (await fetch(`${srv.baseUrl}/api/export-performance-report/rep-1`, { headers })).json()) as { jobId: string }).jobId,
      ).toBe("rep-1");

      // check-unique-name suggests name(1).mp4 when collision exists, rejects unapproved/traversal/reserved, and never mkdirs.
      const missingSubdir = path.join(approved, "never-create");
      const unapprovedUnique = await fetch(`${srv.baseUrl}/api/export/check-unique-name`, {
        method: "POST",
        headers,
        body: JSON.stringify({ dir: outside, name: "demo", format: "mp4" }),
      });
      expect(unapprovedUnique.status).toBe(403);

      instance.approveExportDir(approved);
      const traversalUnique = await fetch(`${srv.baseUrl}/api/export/check-unique-name`, {
        method: "POST",
        headers,
        body: JSON.stringify({ dir: approved, name: "../escape", format: "mp4" }),
      });
      expect(traversalUnique.status).toBe(400);

      const noMkdirRes = await fetch(`${srv.baseUrl}/api/export/check-unique-name`, {
        method: "POST",
        headers: { "x-catcut-session": token, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ dir: missingSubdir, name: "fresh", format: "mp4" }).toString(),
      });
      expect(noMkdirRes.status).toBe(200);
      expect(existsSync(missingSubdir)).toBe(false);

      writeFileSync(path.join(approved, "demo.mp4"), "x");
      const uniqueRes = await fetch(`${srv.baseUrl}/api/export/check-unique-name`, {
        method: "POST",
        headers,
        body: JSON.stringify({ dir: approved, name: "demo", format: "mp4" }),
      });
      expect(uniqueRes.status).toBe(200);
      expect(await uniqueRes.json()).toEqual({
        exists: true,
        suggestedName: "demo(1)",
        fullPath: path.join(approved, "demo(1).mp4").replace(/\\/g, "/"),
      });

      // captions: 400 on empty content or Windows reserved names, 403 outside approved/allowed roots or symlink target, 200 once approved.
      const emptyCap = await fetch(`${srv.baseUrl}/api/export/captions`, {
        method: "POST",
        headers,
        body: JSON.stringify({ dir: approved, name: "cap", content: "   " }),
      });
      expect(emptyCap.status).toBe(400);
      expect(await emptyCap.json()).toEqual({ error: "No caption content to export." });

      const deniedCap = await fetch(`${srv.baseUrl}/api/export/captions`, {
        method: "POST",
        headers,
        body: JSON.stringify({ dir: outside, name: "cap", format: "txt", content: "hello" }),
      });
      expect(deniedCap.status).toBe(403);

      for (const reserved of ["CON", "NUL.srt", "COM1.txt"]) {
        const res = await fetch(`${srv.baseUrl}/api/export/captions`, {
          method: "POST",
          headers,
          body: JSON.stringify({ dir: approved, name: reserved, format: "srt", content: "hello" }),
        });
        expect(res.status).toBe(400);
      }

      const okCap = await fetch(`${srv.baseUrl}/api/export/captions`, {
        method: "POST",
        headers,
        body: JSON.stringify({ dir: approved, name: "my:cap*", format: "txt", content: "hello" }),
      });
      expect(okCap.status).toBe(200);
      const okCapBody = (await okCap.json()) as { success: boolean; savedPath: string; fileName: string };
      expect(okCapBody).toEqual({
        success: true,
        savedPath: path.join(path.resolve(approved), "my_cap_.txt"),
        fileName: "my_cap_.txt",
      });
      expect(readFileSync(okCapBody.savedPath, "utf8")).toBe("hello");

      const outsideTarget = path.join(outside, "victim.srt");
      const symCaption = path.join(approved, "symcap.srt");
      let createdCapSymlink = false;
      try {
        writeFileSync(outsideTarget, "safe");
        symlinkSync(outsideTarget, symCaption, "file");
        createdCapSymlink = true;
      } catch {
        // Skip file symlink assertion if host OS requires elevation for file symlinks.
      }
      if (createdCapSymlink) {
        const symCapRes = await fetch(`${srv.baseUrl}/api/export/captions`, {
          method: "POST",
          headers,
          body: JSON.stringify({ dir: approved, name: "symcap", format: "srt", content: "overwrite" }),
        });
        expect(symCapRes.status).toBe(403);
        expect(readFileSync(outsideTarget, "utf8")).toBe("safe");
      }

      // cleanup-export-file validation + containment.
      expect(
        (await fetch(`${srv.baseUrl}/api/cleanup-export-file`, { method: "POST", headers, body: JSON.stringify({}) })).status,
      ).toBe(400);
      expect(
        (
          await fetch(`${srv.baseUrl}/api/cleanup-export-file`, {
            method: "POST",
            headers,
            body: JSON.stringify({ fileUrl: "/public/evil.exe" }),
          })
        ).status,
      ).toBe(400);

      const outsideMp4 = path.join(outside, "keep.mp4");
      writeFileSync(outsideMp4, "keep");
      const pubMp4 = path.join(appDataDir, "public", "temp.mp4");
      writeFileSync(pubMp4, "12345");
      const traversalRes = await fetch(`${srv.baseUrl}/api/cleanup-export-file`, {
        method: "POST",
        headers,
        body: JSON.stringify({ fileUrl: "../../outside-dir/keep.mp4" }),
      });
      expect(traversalRes.status).toBe(200);
      expect(await traversalRes.json()).toEqual({ success: true, deleted: false, file: "keep.mp4" });
      expect(existsSync(outsideMp4)).toBe(true);

      const delRes = await fetch(`${srv.baseUrl}/api/cleanup-export-file`, {
        method: "POST",
        headers,
        body: JSON.stringify({ fileUrl: "http://127.0.0.1:6500/public/temp.mp4" }),
      });
      expect(await delRes.json()).toEqual({ success: true, deleted: true, file: "temp.mp4" });
      expect(existsSync(pubMp4)).toBe(false);

      // Symlink inside publicDir must never be dereferenced/deleted.
      const innerTarget = path.join(appDataDir, "public", "inner-target.mp4");
      const symInPub = path.join(appDataDir, "public", "sym-del.mp4");
      try {
        let createdPubSymlink = false;
        try {
          writeFileSync(innerTarget, "keep");
          symlinkSync(innerTarget, symInPub, "file");
          createdPubSymlink = true;
        } catch {
          // Skip file symlink assertion if host OS requires elevation for file symlinks.
        }
        if (createdPubSymlink) {
          const symDelRes = await fetch(`${srv.baseUrl}/api/cleanup-export-file`, {
            method: "POST",
            headers,
            body: JSON.stringify({ fileUrl: "/public/sym-del.mp4" }),
          });
          expect(await symDelRes.json()).toEqual({ success: true, deleted: false, file: "sym-del.mp4" });
          expect(existsSync(innerTarget)).toBe(true);
        }
      } finally {
        rmSync(symInPub, { force: true });
        rmSync(innerTarget, { force: true });
      }

      // cleanup-all-old-exports deletes only allowed export files in publicDir.
      writeFileSync(path.join(appDataDir, "public", "old.mp4"), Buffer.alloc(2048));
      writeFileSync(path.join(appDataDir, "public", "keep.txt"), "text");
      const bulkRes = await fetch(`${srv.baseUrl}/api/cleanup-all-old-exports`, {
        method: "POST",
        headers,
        body: JSON.stringify({}),
      });
      expect(await bulkRes.json()).toEqual({
        success: true,
        deletedCount: 1,
        freedBytes: 2048,
        freedMB: 0,
      });
      expect(existsSync(path.join(appDataDir, "public", "keep.txt"))).toBe(true);

      // Zero legacy load triggered for any TS-owned export route!
      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("performs dual-lookup on export-progress and forwards export-cancel to legacy when loaded", async () => {
    const temp = makeTempDir("catcut-be-dual-");
    const appDataDir = path.join(temp, "appdata");
    const distDir = path.join(temp, "dist");
    mkdirSync(appDataDir, { recursive: true });
    mkdirSync(distDir, { recursive: true });
    writeFileSync(path.join(distDir, "index.html"), "<html><head></head><body>ok</body></html>");

    const paths = createPathResolver({ appDataDir, resourcesDir: temp, homedir: temp, cwd: temp });
    const exportJobs = createExportJobManager({ paths, killTree: vi.fn() });
    const legacyCancelCalls: Array<unknown> = [];

    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: "tok",
      paths,
      exportJobs,
      legacyLoader: () => {
        const legacy = express();
        legacy.use(express.json());
        legacy.get("/api/legacy-trigger", (_req, res) => {
          res.json({ ok: true });
        });
        legacy.get("/api/export-progress/:jobId", (req, res) => {
          if (req.params.jobId === "legacy-job-1") {
            res.json({ progress: 73, stage: "legacy-render", updatedAt: 123 });
            return;
          }
          res.json({ progress: 0, stage: "idle" });
        });
        legacy.post("/api/export-cancel", (req, res) => {
          legacyCancelCalls.push(req.body);
          res.json({ success: true, killed: 2 });
        });
        legacy.get("/api/export-performance-report-latest", (_req, res) => {
          res.json({ jobId: "legacy-rep-latest" });
        });
        legacy.get("/api/export-performance-report/:jobId", (req, res) => {
          res.json({ jobId: req.params.jobId, source: "legacy" });
        });
        return legacy;
      },
    });
    const srv = await listenEphemeral(instance.app);
    const headers = { "x-catcut-session": "tok", "content-type": "application/json" };

    try {
      // Before legacy load: missing job returns idle without triggering lazy legacy load.
      expect(await (await fetch(`${srv.baseUrl}/api/export-progress/unknown`, { headers })).json()).toEqual({
        progress: 0,
        stage: "idle",
      });
      expect(instance.isLegacyLoaded()).toBe(false);

      // Register TS job and verify progress + cancel before legacy loads.
      const tsJob = exportJobs.registerJob("ts-job-1", { aliases: ["proj-ts"] });
      tsJob.processes.add(makeFakeChild(404));
      exportJobs.updateProgress("ts-job-1", 55, "ts-stage");
      expect(await (await fetch(`${srv.baseUrl}/api/export-progress/ts-job-1`, { headers })).json()).toMatchObject({
        progress: 55,
        stage: "ts-stage",
      });
      expect(instance.isLegacyLoaded()).toBe(false);

      // Trigger legacy load via an unextracted route.
      expect((await fetch(`${srv.baseUrl}/api/legacy-trigger`, { headers })).status).toBe(200);
      expect(instance.isLegacyLoaded()).toBe(true);

      // Legacy-owned job progress falls through cleanly while TS job stays preferred.
      expect(await (await fetch(`${srv.baseUrl}/api/export-progress/legacy-job-1`, { headers })).json()).toEqual({
        progress: 73,
        stage: "legacy-render",
        updatedAt: 123,
      });
      expect(await (await fetch(`${srv.baseUrl}/api/export-progress/ts-job-1`, { headers })).json()).toMatchObject({
        progress: 55,
        stage: "ts-stage",
      });

      // Cancel forwards to legacy AND kills TS job, merging killed counts.
      const seamDir = path.join(appDataDir, "jobs", "gl_seams", "ts-job-1");
      mkdirSync(seamDir, { recursive: true });
      const cancelRes = await fetch(`${srv.baseUrl}/api/export-cancel`, {
        method: "POST",
        headers,
        body: JSON.stringify({ jobId: "ts-job-1", projectId: "proj-ts" }),
      });
      expect(cancelRes.status).toBe(200);
      expect(await cancelRes.json()).toEqual({ success: true, killed: 3 });
      expect(tsJob.isCancelled()).toBe(true);
      expect(existsSync(seamDir)).toBe(false);
      expect(legacyCancelCalls).toEqual([{ jobId: "ts-job-1", projectId: "proj-ts" }]);

      // Performance reports fall back to legacy when TS store misses and legacy is loaded.
      expect(await (await fetch(`${srv.baseUrl}/api/export-performance-report-latest`, { headers })).json()).toEqual({
        jobId: "legacy-rep-latest",
      });
      expect(await (await fetch(`${srv.baseUrl}/api/export-performance-report/leg-99`, { headers })).json()).toEqual({
        jobId: "leg-99",
        source: "legacy",
      });

      // Cancel with zero TS kills still forwards through merged count path and accepts form-encoded bodies.
      const legacyOnlyCancel = await fetch(`${srv.baseUrl}/api/export-cancel`, {
        method: "POST",
        headers: { "x-catcut-session": "tok", "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ jobId: "legacy-job-1" }).toString(),
      });
      expect(await legacyOnlyCancel.json()).toEqual({ success: true, killed: 2 });
      expect(legacyCancelCalls).toEqual([
        { jobId: "ts-job-1", projectId: "proj-ts" },
        { jobId: "legacy-job-1" },
      ]);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("uses deps.paths.activeDistDir() directly for static UI and SPA fallback and flushes approvals before ready", async () => {
    const temp = makeTempDir("catcut-dist-override-");
    const customDist = path.join(temp, "custom-dist");
    const wrongDist = path.join(temp, "dist");
    mkdirSync(customDist, { recursive: true });
    mkdirSync(wrongDist, { recursive: true });
    writeFileSync(path.join(customDist, "index.html"), "<html><head></head><body>CUSTOM_DIST</body></html>");
    writeFileSync(path.join(customDist, "asset.js"), "console.log('custom');");
    writeFileSync(path.join(wrongDist, "index.html"), "<html><head></head><body>WRONG_DIST</body></html>");

    const basePaths = createPathResolver({ appDataDir: temp, resourcesDir: temp, homedir: temp, cwd: temp });
    const customPaths = { ...basePaths, activeDistDir: () => customDist };
    const instance = createApp({
      paths: customPaths,
      resourcesDir: temp,
      sessionToken: "tok",
      env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const srv = await listenEphemeral(instance.app);
    try {
      const html = await (await fetch(`${srv.baseUrl}/`, { headers: { "x-catcut-session": "tok" } })).text();
      expect(html).toContain("CUSTOM_DIST");
      const asset = await (await fetch(`${srv.baseUrl}/asset.js`, { headers: { "x-catcut-session": "tok" } })).text();
      expect(asset).toContain("console.log('custom');");
    } finally {
      await srv.close();
      instance.dispose();
    }

    // Verify startInprocessBackend flushes pre-start approvals before __catcutServerReady fires.
    const preApproved = path.join(temp, "pre-ready-dir");
    mkdirSync(preApproved, { recursive: true });
    const g = globalThis as { __catcutServerReady?: () => void; __catcutApprovedExportDirs?: Set<string> };
    delete g.__catcutApprovedExportDirs;
    let sawApprovalBeforeReady = false;
    g.__catcutServerReady = () => {
      sawApprovalBeforeReady = Boolean(g.__catcutApprovedExportDirs?.has(path.resolve(preApproved)));
    };
    moduleApproveExportDir(preApproved);
    const started = await startInprocessBackend({
      port: 0,
      appDataDir: temp,
      resourcesDir: temp,
      activeDistDir: customDist,
      sessionToken: "inproc-tok",
      startupCleanupDelayMs: 60_000,
    });
    try {
      expect(started.port).toBeGreaterThan(0);
      expect(sawApprovalBeforeReady).toBe(true);
    } finally {
      delete g.__catcutServerReady;
      await stopInprocessBackend();
    }
    expect(g.__catcutApprovedExportDirs).toBeUndefined();
  });
});
