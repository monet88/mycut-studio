import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MAIN_LOG_MAX_BYTES,
  PERF_LOG_MAX_BYTES,
  SERVER_LOG_RING_SIZE,
  createMainLogger,
} from "../../src/main/logging";
import {
  PROTECTED_ROOT_DIRS,
  WEB_STORAGE_DIRS,
  runPostLoadCleanup,
  schedulePostLoadCleanup,
  scheduleSessionStorageCleanup,
} from "../../src/main/bootstrap/cleanup";

const tempDirs: string[] = [];

function createTempDir(prefix = "catcut-main-log-"): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  vi.useRealTimers();
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("main logger", () => {
  it("disables file logging when packaged unless CATCUT_DEBUG_LOG=1", () => {
    const userDataDir = createTempDir();
    const consoleLog = vi.fn();

    const disabled = createMainLogger({
      userDataDir,
      isPackaged: true,
      env: {},
      consoleLog,
    });
    expect(disabled.getMainLogPath()).toBeNull();
    expect(disabled.getPerfLogPath()).toBeNull();
    disabled.log("hello");
    disabled.logPerf("boot_when_ready", "ms=10");
    disabled.close();
    expect(consoleLog).not.toHaveBeenCalled();
    expect(existsSync(path.join(userDataDir, "logs"))).toBe(false);

    const enabled = createMainLogger({
      userDataDir,
      isPackaged: true,
      env: { CATCUT_DEBUG_LOG: "1" },
      consoleLog,
    });
    expect(enabled.getMainLogPath()).toBe(path.join(userDataDir, "logs", "catcut-main.log"));
    expect(enabled.getPerfLogPath()).toBe(path.join(userDataDir, "logs", "catcut-perf.log"));
    enabled.log("debug enabled");
    enabled.close();
    expect(consoleLog).not.toHaveBeenCalled();
  });

  it("truncates oversized main (>2MB) and perf (>512KB) logs on init and writes perf entries", async () => {
    const userDataDir = createTempDir();
    const logsDir = path.join(userDataDir, "logs");
    mkdirSync(logsDir, { recursive: true });
    const mainLogPath = path.join(logsDir, "catcut-main.log");
    const perfLogPath = path.join(logsDir, "catcut-perf.log");

    writeFileSync(mainLogPath, Buffer.alloc(MAIN_LOG_MAX_BYTES + 1, 0x41));
    writeFileSync(perfLogPath, Buffer.alloc(PERF_LOG_MAX_BYTES + 1, 0x42));

    const consoleLog = vi.fn();
    const logger = createMainLogger({
      userDataDir,
      isPackaged: false,
      totalMemBytes: 6 * 1024 * 1024 * 1024,
      consoleLog,
    });

    logger.log("fresh start");
    logger.warn("careful");
    logger.error("boom");
    logger.logPerf("boot_when_ready", "ms=42");

    await vi.waitFor(() => {
      const perf = readFileSync(perfLogPath, "utf-8");
      expect(perf).toContain("[boot_when_ready]");
      expect(perf).toContain("lowRam=true");
      expect(perf).toContain("ms=42");
      expect(perf.length).toBeLessThan(1024);
    });

    // Wait for write stream flush via close().
    logger.close();
    logger.close(); // idempotent

    await vi.waitFor(() => {
      const content = readFileSync(mainLogPath, "utf-8");
      expect(content).toContain("fresh start");
      expect(content).toContain("careful");
      expect(content).toContain("boom");
      expect(content.length).toBeLessThan(2048);
    });
    expect(consoleLog).toHaveBeenCalledTimes(3);
  });

  it("does not truncate logs at or below the rotation thresholds", () => {
    const userDataDir = createTempDir();
    const logsDir = path.join(userDataDir, "logs");
    mkdirSync(logsDir, { recursive: true });
    const mainLogPath = path.join(logsDir, "catcut-main.log");
    const perfLogPath = path.join(logsDir, "catcut-perf.log");

    writeFileSync(mainLogPath, Buffer.alloc(MAIN_LOG_MAX_BYTES, 0x43));
    writeFileSync(perfLogPath, Buffer.alloc(PERF_LOG_MAX_BYTES, 0x44));

    const logger = createMainLogger({ userDataDir, isPackaged: false, consoleLog: vi.fn() });
    logger.close();

    expect(readFileSync(mainLogPath).length).toBe(MAIN_LOG_MAX_BYTES);
    expect(readFileSync(perfLogPath).length).toBe(PERF_LOG_MAX_BYTES);
  });

  it("maintains a 40-line backend log ring buffer and skips blank lines", () => {
    const userDataDir = createTempDir();
    const logger = createMainLogger({ userDataDir, isPackaged: true, env: {} });

    expect(SERVER_LOG_RING_SIZE).toBe(40);
    const lines: string[] = [];
    for (let i = 1; i <= 45; i += 1) {
      lines.push(`line-${i}`);
      if (i % 10 === 0) lines.push("   ");
    }
    logger.pushServerLog(lines.join("\r\n"));

    expect(logger.getRecentServerLogs(100)).toEqual(
      Array.from({ length: 40 }, (_, idx) => `line-${idx + 6}`),
    );
    expect(logger.getRecentServerLogs()).toEqual(
      Array.from({ length: 12 }, (_, idx) => `line-${idx + 34}`),
    );
    expect(logger.getRecentServerLogs(0)).toEqual([]);
    logger.close();
  });
});

describe("post-load cleanup", () => {
  it("clears web storage dirs while preserving unknown sibling dirs by default", () => {
    const catcutRootDir = createTempDir("catcut-cleanup-root-");
    const userDataDir = path.join(catcutRootDir, "User Data");
    mkdirSync(userDataDir, { recursive: true });

    for (const dir of WEB_STORAGE_DIRS) {
      mkdirSync(path.join(userDataDir, dir), { recursive: true });
    }
    for (const dir of PROTECTED_ROOT_DIRS) {
      mkdirSync(path.join(catcutRootDir, dir), { recursive: true });
    }
    const unknownSibling = path.join(catcutRootDir, "UnrelatedUserFolder");
    mkdirSync(unknownSibling, { recursive: true });

    const result = runPostLoadCleanup({ catcutRootDir, userDataDir, env: {} });

    expect(result.siblingPurgeEnabled).toBe(false);
    expect(result.removedSiblingDirs).toEqual([]);
    expect(result.removedStorageDirs).toEqual([...WEB_STORAGE_DIRS]);
    for (const dir of WEB_STORAGE_DIRS) {
      expect(existsSync(path.join(userDataDir, dir))).toBe(false);
    }
    expect(existsSync(unknownSibling)).toBe(true);
    for (const dir of PROTECTED_ROOT_DIRS) {
      expect(existsSync(path.join(catcutRootDir, dir))).toBe(true);
    }
  });

  it("purges unknown sibling dirs only when CATCUT_LEGACY_PURGE_SIBLINGS=1", () => {
    const catcutRootDir = createTempDir("catcut-cleanup-optin-");
    const userDataDir = path.join(catcutRootDir, "User Data");
    for (const dir of PROTECTED_ROOT_DIRS) {
      mkdirSync(path.join(catcutRootDir, dir), { recursive: true });
    }
    const staleSibling = path.join(catcutRootDir, "LegacyJunk");
    mkdirSync(staleSibling, { recursive: true });

    const result = runPostLoadCleanup({
      catcutRootDir,
      userDataDir,
      env: { CATCUT_LEGACY_PURGE_SIBLINGS: "1" },
    });

    expect(result.siblingPurgeEnabled).toBe(true);
    expect(result.removedSiblingDirs).toEqual(["LegacyJunk"]);
    expect(existsSync(staleSibling)).toBe(false);
    for (const dir of PROTECTED_ROOT_DIRS) {
      expect(existsSync(path.join(catcutRootDir, dir))).toBe(true);
    }
  });

  it("schedules post-load and session storage cleanup with default delays", async () => {
    vi.useFakeTimers();
    const catcutRootDir = createTempDir("catcut-cleanup-sched-");
    const userDataDir = path.join(catcutRootDir, "User Data");
    const idbDir = path.join(userDataDir, "IndexedDB");
    mkdirSync(idbDir, { recursive: true });

    schedulePostLoadCleanup({ catcutRootDir, userDataDir, env: {} });
    await vi.advanceTimersByTimeAsync(3499);
    expect(existsSync(idbDir)).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(existsSync(idbDir)).toBe(false);

    const clearStorageData = vi.fn(() => Promise.reject(new Error("ignored")));
    scheduleSessionStorageCleanup({ clearStorageData });
    await vi.advanceTimersByTimeAsync(3999);
    expect(clearStorageData).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(clearStorageData).toHaveBeenCalledWith({
      storages: ["indexdb", "localstorage", "serviceworkers", "cachestorage"],
    });
  });
});
