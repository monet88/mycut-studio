import childProcess from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import net, { type AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BackendSupervisor,
  buildBackendEnv,
  findAvailablePort,
  generateSessionToken,
  isLoopbackPortAvailable,
  killProcessTree,
  resolveServerMode,
  type BackendSupervisorLogger,
  type UtilityProcessLike,
} from "../../src/main/backend";

const nodeRequire = createRequire(import.meta.url);
const tempDirs: string[] = [];
const activeServers: Array<net.Server | http.Server> = [];
const originalEnv = { ...process.env };

function createTempDir(prefix = "catcut-backend-sup-"): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createFakeLogger(): BackendSupervisorLogger & {
  logs: string[];
  ring: string[];
} {
  const logs: string[] = [];
  const ring: string[] = [];
  return {
    logs,
    ring,
    log: (...args: unknown[]) => {
      logs.push(args.map(String).join(" "));
    },
    pushServerLog: (chunk: unknown) => {
      for (const line of String(chunk).split(/\r?\n/)) {
        if (!line.trim()) continue;
        ring.push(line);
        if (ring.length > 40) ring.shift();
      }
    },
    getRecentServerLogs: (count = 12) => (count <= 0 ? [] : ring.slice(-count)),
  };
}

function createFakeUtilityProcess(pid = 43210) {
  const emitter = new EventEmitter();
  const stdout = new EventEmitter();
  const stderr = new EventEmitter();
  const postMessage = vi.fn();
  const proc: UtilityProcessLike = {
    pid,
    stdout: stdout as unknown as NodeJS.ReadableStream,
    stderr: stderr as unknown as NodeJS.ReadableStream,
    postMessage,
    on: (event, listener) => emitter.on(event, listener),
    once: (event, listener) => emitter.once(event, listener),
    kill: vi.fn(() => true),
  };
  return { proc, emitter, stdout, stderr, postMessage };
}

async function createTempBackendEntry(): Promise<string> {
  const dir = createTempDir();
  const entry = path.join(dir, "server.cjs");
  writeFileSync(entry, "// fake backend", "utf-8");
  return entry;
}

async function listenHttp(handler: http.RequestListener): Promise<{ server: http.Server; port: number }> {
  const server = http.createServer(handler);
  activeServers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, port: (server.address() as AddressInfo).port };
}

afterEach(async () => {
  vi.useRealTimers();
  await Promise.all(
    activeServers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          if (!server.listening) {
            resolve();
            return;
          }
          server.close(() => resolve());
        }),
    ),
  );
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, originalEnv);
  delete (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady;
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("ports", () => {
  it("skips a busy loopback port and throws when the port range is exhausted", async () => {
    const blocker = net.createServer();
    activeServers.push(blocker);
    await new Promise<void>((resolve) => blocker.listen(0, "127.0.0.1", resolve));
    const busyPort = (blocker.address() as AddressInfo).port;

    expect(await isLoopbackPortAvailable(busyPort)).toBe(false);
    const logs: string[] = [];
    const found = await findAvailablePort(busyPort, 10, (...args) =>
      logs.push(args.map(String).join(" ")),
    );
    expect(found).toBeGreaterThan(busyPort);
    expect(found).toBeLessThan(busyPort + 10);
    expect(logs.some((line) => line.includes(String(busyPort)))).toBe(true);

    await expect(findAvailablePort(busyPort, 1)).rejects.toThrow(
      `Could not find an available port in range ${busyPort}-${busyPort}.`,
    );
  });
});

describe("env and mode", () => {
  it("generates a 64-hex session token and forces utility mode when packaged", () => {
    const tokenA = generateSessionToken();
    const tokenB = generateSessionToken();
    expect(tokenA).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenB).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenA).not.toBe(tokenB);

    expect(resolveServerMode(true, { CATCUT_SERVER_MODE: "inprocess" })).toBe("utility");
    expect(resolveServerMode(true, { FOX_SERVER_MODE: "inprocess" })).toBe("utility");
    expect(resolveServerMode(false, {})).toBe("utility");
    expect(resolveServerMode(false, { CATCUT_SERVER_MODE: "inprocess" })).toBe("inprocess");
    expect(resolveServerMode(false, { FOX_SERVER_MODE: "inprocess" })).toBe("inprocess");
  });

  it("builds all 11 backend env keys with NODE_PATH concatenation", () => {
    const base = createTempDir();
    const appPath = path.join(base, "app");
    const resourcesDir = path.join(base, "resources");
    const userDataDir = path.join(base, "User Data");
    const activeDistDir = path.join(base, "active-dist");
    const token = "a".repeat(64);

    const env = buildBackendEnv({
      port: 6507,
      userDataDir,
      resourcesDir,
      appPath,
      activeDistDir,
      activeVersion: "1.2.3",
      sessionToken: token,
      cwd: path.join(base, "cwd"),
      delimiter: ";",
      baseEnv: { CUSTOM_FLAG: "yes", NODE_PATH: "C:\\extra\\modules" },
    });

    expect(env.CUSTOM_FLAG).toBe("yes");
    expect(env.APP_DATA_DIR).toBe(userDataDir);
    expect(env.ELECTRON_USER_DATA).toBe(userDataDir);
    expect(env.RESOURCES_DIR).toBe(resourcesDir);
    expect(env.PORT).toBe("6507");
    expect(env.NODE_ENV).toBe("production");
    expect(env.CATCUT_EMBEDDED).toBe("1");
    expect(env.CATCUT_ACTIVE_DIST).toBe(activeDistDir);
    expect(env.CATCUT_ACTIVE_VERSION).toBe("1.2.3");
    expect(env.CATCUT_APP_ROOT).toBe(resourcesDir);
    expect(env.CATCUT_SESSION_TOKEN).toBe(token);
    expect(env.NODE_PATH).toBe(
      [
        path.join(appPath, "node_modules"),
        path.join(resourcesDir, "app.asar", "node_modules"),
        path.join(resourcesDir, "node_modules"),
        path.join(base, "cwd", "node_modules"),
        "C:\\extra\\modules",
      ].join(";"),
    );
  });
});

describe("killProcessTree", () => {
  it("uses taskkill + SIGKILL on win32, SIGKILL elsewhere, and skips dead or empty pids", () => {
    const unref = vi.fn();
    const spawnWin = vi.fn(() => ({ unref }) as unknown as childProcess.ChildProcess);
    const killWin = vi.fn(() => true);

    killProcessTree(1234, {
      platform: "win32",
      spawn: spawnWin as unknown as typeof childProcess.spawn,
      kill: killWin as unknown as typeof process.kill,
    });
    expect(killWin).toHaveBeenNthCalledWith(1, 1234, 0);
    expect(spawnWin).toHaveBeenCalledWith("taskkill", ["/PID", "1234", "/T", "/F"], {
      windowsHide: true,
      stdio: "ignore",
      detached: true,
    });
    expect(unref).toHaveBeenCalledTimes(1);
    expect(killWin).toHaveBeenNthCalledWith(2, 1234, "SIGKILL");

    const spawnPosix = vi.fn();
    const killPosix = vi.fn(() => true);
    killProcessTree(5678, {
      platform: "linux",
      spawn: spawnPosix as unknown as typeof childProcess.spawn,
      kill: killPosix as unknown as typeof process.kill,
    });
    expect(spawnPosix).not.toHaveBeenCalled();
    expect(killPosix).toHaveBeenNthCalledWith(1, 5678, 0);
    expect(killPosix).toHaveBeenNthCalledWith(2, 5678, "SIGKILL");

    const killDead = vi.fn(() => {
      throw new Error("ESRCH");
    });
    const spawnDead = vi.fn();
    killProcessTree(9999, {
      platform: "win32",
      spawn: spawnDead as unknown as typeof childProcess.spawn,
      kill: killDead as unknown as typeof process.kill,
    });
    expect(spawnDead).not.toHaveBeenCalled();
    killProcessTree(undefined, {
      platform: "win32",
      spawn: spawnDead as unknown as typeof childProcess.spawn,
      kill: killDead as unknown as typeof process.kill,
    });
    expect(killDead).toHaveBeenCalledTimes(1);
  });
});

describe("BackendSupervisor", () => {
  it("checks loopback health with x-catcut-session header (200 vs 403)", async () => {
    const token = generateSessionToken();
    const { port } = await listenHttp((req, res) => {
      if (req.url === "/api/system/paths" && req.headers["x-catcut-session"] === token) {
        res.writeHead(200);
        res.end("{}");
        return;
      }
      res.writeHead(403);
      res.end();
    });

    const entry = await createTempBackendEntry();
    const validSupervisor = new BackendSupervisor({
      mode: "utility",
      backendEntry: entry,
      userDataDir: path.dirname(entry),
      resourcesDir: path.dirname(entry),
      appPath: path.dirname(entry),
      activeDistDir: path.dirname(entry),
      activeVersion: "1.0.3",
      sessionToken: token,
      logger: createFakeLogger(),
    });
    const wrongTokenSupervisor = new BackendSupervisor({
      mode: "utility",
      backendEntry: entry,
      userDataDir: path.dirname(entry),
      resourcesDir: path.dirname(entry),
      appPath: path.dirname(entry),
      activeDistDir: path.dirname(entry),
      activeVersion: "1.0.3",
      sessionToken: "0".repeat(64),
      logger: createFakeLogger(),
    });

    expect(await validSupervisor.checkHealth(port)).toBe(true);
    expect(await wrongTokenSupervisor.checkHealth(port)).toBe(false);
  });

  it("handles utility mode ready IPC handshake, unexpected exit reporting, and silent shutdown", async () => {
    const entry = await createTempBackendEntry();
    const logger = createFakeLogger();
    const { proc, emitter, stdout, stderr } = createFakeUtilityProcess(8888);
    const fork = vi.fn(() => proc);
    const killTree = vi.fn();
    const onUnexpectedExit = vi.fn();

    const supervisor = new BackendSupervisor({
      mode: "utility",
      backendEntry: entry,
      userDataDir: path.dirname(entry),
      resourcesDir: path.join(path.dirname(entry), "resources"),
      appPath: path.dirname(entry),
      activeDistDir: path.dirname(entry),
      activeVersion: "1.0.3",
      sessionToken: generateSessionToken(),
      logger,
      utilityProcessFork: fork,
      killTree,
      onUnexpectedExit,
    });

    await supervisor.start(6510);
    expect(fork).toHaveBeenCalledWith(
      entry,
      [],
      expect.objectContaining({
        cwd: path.join(path.dirname(entry), "resources"),
        stdio: "pipe",
        serviceName: "CatCut Server",
        env: expect.objectContaining({ PORT: "6510", CATCUT_EMBEDDED: "1" }),
      }),
    );

    emitter.emit("spawn");
    expect(logger.logs.some((line) => line.includes("pid=8888"))).toBe(true);

    stdout.emit("data", "boot line 1\nboot line 2\n");
    stderr.emit("data", "warn line");
    emitter.emit("message", { type: "ready" });
    await supervisor.waitForReady(6510, 500);

    // Unexpected crash invokes callback with exit code and last 12 server log lines.
    emitter.emit("exit", 7);
    expect(onUnexpectedExit).toHaveBeenCalledTimes(1);
    const [message, code] = onUnexpectedExit.mock.calls[0];
    expect(code).toBe(7);
    expect(message).toBe("Backend stopped unexpectedly (exit code 7).\n\nboot line 1\nboot line 2\nwarn line");

    // Silent shutdown suppresses unexpected exit notification and kills tree + handle.
    const logger2 = createFakeLogger();
    const second = createFakeUtilityProcess(9999);
    const onUnexpectedExit2 = vi.fn();
    const supervisor2 = new BackendSupervisor({
      mode: "utility",
      backendEntry: entry,
      userDataDir: path.dirname(entry),
      resourcesDir: path.dirname(entry),
      appPath: path.dirname(entry),
      activeDistDir: path.dirname(entry),
      activeVersion: "1.0.3",
      sessionToken: generateSessionToken(),
      logger: logger2,
      utilityProcessFork: () => second.proc,
      killTree,
      onUnexpectedExit: onUnexpectedExit2,
    });
    await supervisor2.start(6511);
    supervisor2.shutdown();
    second.emitter.emit("exit", 0);
    expect(killTree).toHaveBeenCalledWith(9999);
    expect(second.proc.kill).toHaveBeenCalledTimes(1);
    expect(onUnexpectedExit2).not.toHaveBeenCalled();
  });

  it("falls back to HTTP health polling when utility ready IPC is delayed and fails fast on crash", async () => {
    const token = generateSessionToken();
    const { port } = await listenHttp((req, res) => {
      if (req.url === "/api/system/paths" && req.headers["x-catcut-session"] === token) {
        res.writeHead(200);
        res.end();
        return;
      }
      res.writeHead(503);
      res.end();
    });

    const entry = await createTempBackendEntry();
    const first = createFakeUtilityProcess(7777);
    const supervisor = new BackendSupervisor({
      mode: "utility",
      backendEntry: entry,
      userDataDir: path.dirname(entry),
      resourcesDir: path.dirname(entry),
      appPath: path.dirname(entry),
      activeDistDir: path.dirname(entry),
      activeVersion: "1.0.3",
      sessionToken: token,
      logger: createFakeLogger(),
      utilityProcessFork: () => first.proc,
      readySignalTimeoutMs: 20,
      pollIntervalMs: 10,
      killTree: vi.fn(),
    });
    await supervisor.start(port);
    await supervisor.waitForReady(port, 500);
    supervisor.shutdown();

    // Crash before ready IPC fails immediately instead of waiting for timeout.
    const crashed = createFakeUtilityProcess(7778);
    const crashLogger = createFakeLogger();
    const crashSupervisor = new BackendSupervisor({
      mode: "utility",
      backendEntry: entry,
      userDataDir: path.dirname(entry),
      resourcesDir: path.dirname(entry),
      appPath: path.dirname(entry),
      activeDistDir: path.dirname(entry),
      activeVersion: "1.0.3",
      sessionToken: token,
      logger: crashLogger,
      utilityProcessFork: () => crashed.proc,
      readySignalTimeoutMs: 5000,
      pollIntervalMs: 10,
      killTree: vi.fn(),
    });
    await crashSupervisor.start(port);
    crashLogger.pushServerLog("fatal boom");
    const waitPromise = crashSupervisor.waitForReady(port, 5000);
    crashed.emitter.emit("exit", 2);
    await expect(waitPromise).rejects.toThrow("Backend stopped unexpectedly (exit code 2).\n\nfatal boom");
  });

  it("tracks inprocess child processes and HTTP servers and restores monkey-patched globals on shutdown", async () => {
    const entry = await createTempBackendEntry();
    const cpCjs = nodeRequire("node:child_process") as typeof childProcess;
    const httpCjs = nodeRequire("node:http") as typeof http;
    const origSpawn = cpCjs.spawn;
    const origExec = cpCjs.exec;
    const origExecFile = cpCjs.execFile;
    const origFork = cpCjs.fork;
    const origCreateServer = httpCjs.createServer;

    const killedPids: Array<number | undefined> = [];
    const killTree = vi.fn((pid: number | undefined) => {
      killedPids.push(pid);
      if (pid) {
        try {
          process.kill(pid, "SIGKILL");
        } catch {
          // Child may already have exited.
        }
      }
    });
    let createdServer: http.Server | null = null;
    let spawnedPid: number | undefined;

    const supervisor = new BackendSupervisor({
      mode: "inprocess",
      backendEntry: entry,
      userDataDir: path.dirname(entry),
      resourcesDir: path.dirname(entry),
      appPath: path.dirname(entry),
      activeDistDir: path.dirname(entry),
      activeVersion: "1.0.3",
      sessionToken: generateSessionToken(),
      logger: createFakeLogger(),
      killTree,
      inprocessLoader: () => {
        // Trigger tracked child_process.spawn and http.createServer, and invoke global ready callback.
        const child = cpCjs.spawn(process.execPath, ["-e", "setTimeout(() => {}, 10000)"], {
          stdio: "ignore",
          windowsHide: true,
        });
        spawnedPid = child.pid;
        createdServer = httpCjs.createServer((_req, res) => {
          res.writeHead(200);
          res.end("ok");
        });
        createdServer.listen(0, "127.0.0.1");
        const readyHook = (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady;
        expect(typeof readyHook).toBe("function");
        readyHook?.();
      },
    });

    await supervisor.start(6520);
    await supervisor.waitForReady(6520, 500);
    expect(process.env.PORT).toBe("6520");
    expect(process.env.CATCUT_EMBEDDED).toBe("1");
    expect(cpCjs.spawn).not.toBe(origSpawn);
    expect(httpCjs.createServer).not.toBe(origCreateServer);
    expect(spawnedPid).toBeGreaterThan(0);

    // Confirm shutdown kills tracked child pid, closes server, and restores all globals.
    expect(createdServer).not.toBeNull();
    const serverRef = createdServer!;
    const closeAllSpy = vi.spyOn(serverRef, "closeAllConnections");
    const closeSpy = vi.spyOn(serverRef, "close");

    supervisor.shutdown();

    expect(killedPids).toContain(spawnedPid);
    expect(closeAllSpy).toHaveBeenCalledTimes(1);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(cpCjs.spawn).toBe(origSpawn);
    expect(cpCjs.exec).toBe(origExec);
    expect(cpCjs.execFile).toBe(origExecFile);
    expect(cpCjs.fork).toBe(origFork);
    expect(httpCjs.createServer).toBe(origCreateServer);
    expect((globalThis as { __catcutServerReady?: () => void }).__catcutServerReady).toBeUndefined();
  });

  it("throws a clear error when backendEntry does not exist", async () => {
    const missing = path.join(createTempDir(), "missing-server.cjs");
    const supervisor = new BackendSupervisor({
      mode: "utility",
      backendEntry: missing,
      userDataDir: path.dirname(missing),
      resourcesDir: path.dirname(missing),
      appPath: path.dirname(missing),
      activeDistDir: path.dirname(missing),
      activeVersion: "1.0.3",
      sessionToken: generateSessionToken(),
      logger: createFakeLogger(),
    });

    await expect(supervisor.start(6500)).rejects.toThrow(`Backend entry not found: ${missing}`);
  });

  it("syncs approveExportDir via utility postMessage (with pre-spawn queue/flush) and inprocess callback without globals", async () => {
    const entry = await createTempBackendEntry();
    const preSpawnDir = path.join(path.dirname(entry), "pre-approved");
    const liveDir = path.join(path.dirname(entry), "live-approved");
    const { proc, postMessage } = createFakeUtilityProcess(5555);

    const utilitySupervisor = new BackendSupervisor({
      mode: "utility",
      backendEntry: entry,
      userDataDir: path.dirname(entry),
      resourcesDir: path.dirname(entry),
      appPath: path.dirname(entry),
      activeDistDir: path.dirname(entry),
      activeVersion: "1.0.3",
      sessionToken: generateSessionToken(),
      logger: createFakeLogger(),
      utilityProcessFork: () => proc,
      killTree: vi.fn(),
    });

    // Queue before spawn and flush once forked.
    utilitySupervisor.approveExportDir(preSpawnDir);
    utilitySupervisor.approveExportDir(preSpawnDir);
    expect(postMessage).not.toHaveBeenCalled();

    await utilitySupervisor.start(6530);
    expect(postMessage).toHaveBeenCalledTimes(1);
    expect(postMessage).toHaveBeenCalledWith({
      type: "catcut:approve-export-dir",
      dir: path.resolve(preSpawnDir),
    });

    utilitySupervisor.approveExportDir(liveDir);
    expect(postMessage).toHaveBeenNthCalledWith(2, {
      type: "catcut:approve-export-dir",
      dir: path.resolve(liveDir),
    });
    utilitySupervisor.shutdown();

    // In-process mode dispatches directly to callback and loaded module export without globalThis.
    const callbackApproved: string[] = [];
    const moduleApproved: string[] = [];
    const inprocessSupervisor = new BackendSupervisor({
      mode: "inprocess",
      backendEntry: entry,
      userDataDir: path.dirname(entry),
      resourcesDir: path.dirname(entry),
      appPath: path.dirname(entry),
      activeDistDir: path.dirname(entry),
      activeVersion: "1.0.3",
      sessionToken: generateSessionToken(),
      logger: createFakeLogger(),
      killTree: vi.fn(),
      onInprocessExportDirApproved: (dir) => callbackApproved.push(dir),
      inprocessLoader: () => {
        const readyHook = (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady;
        readyHook?.();
        return {
          approveExportDir: (dir: string) => moduleApproved.push(dir),
        };
      },
    });

    inprocessSupervisor.approveExportDir(preSpawnDir);
    await inprocessSupervisor.start(6531);
    await inprocessSupervisor.waitForReady(6531, 500);
    inprocessSupervisor.approveExportDir(liveDir);

    expect(callbackApproved).toContain(path.resolve(preSpawnDir));
    expect(callbackApproved).toContain(path.resolve(liveDir));
    expect(moduleApproved).toEqual([path.resolve(preSpawnDir), path.resolve(liveDir)]);
    expect((globalThis as { __catcutApprovedExportDirs?: unknown }).__catcutApprovedExportDirs).toBeUndefined();
    inprocessSupervisor.shutdown();
  });

  it("handles safeStorage RPC requests in utility mode and manages inprocess start/stop/restart cleanly", async () => {
    const entry = await createTempBackendEntry();
    const { proc, emitter, postMessage } = createFakeUtilityProcess(6666);

    const utilitySupervisor = new BackendSupervisor({
      mode: "utility",
      backendEntry: entry,
      userDataDir: path.dirname(entry),
      resourcesDir: path.dirname(entry),
      appPath: path.dirname(entry),
      activeDistDir: path.dirname(entry),
      activeVersion: "1.0.3",
      sessionToken: generateSessionToken(),
      logger: createFakeLogger(),
      utilityProcessFork: () => proc,
      killTree: vi.fn(),
      safeStorage: {
        isEncryptionAvailable: () => true,
        encryptString: (plain) => Buffer.from(`enc:${plain}`, "utf8"),
        decryptString: (buf) => buf.toString("utf8").replace(/^enc:/, ""),
      },
    });

    await utilitySupervisor.start(6540);
    emitter.emit("message", { type: "catcut:safe-storage-request", id: "1", op: "isEncryptionAvailable" });
    emitter.emit("message", { type: "catcut:safe-storage-request", id: "2", op: "encryptString", payload: "abc" });
    const encBase64 = Buffer.from("enc:abc", "utf8").toString("base64");
    emitter.emit("message", { type: "catcut:safe-storage-request", id: "3", op: "decryptString", payload: encBase64 });

    expect(postMessage).toHaveBeenNthCalledWith(1, {
      type: "catcut:safe-storage-response",
      id: "1",
      ok: true,
      result: true,
    });
    expect(postMessage).toHaveBeenNthCalledWith(2, {
      type: "catcut:safe-storage-response",
      id: "2",
      ok: true,
      result: encBase64,
    });
    expect(postMessage).toHaveBeenNthCalledWith(3, {
      type: "catcut:safe-storage-response",
      id: "3",
      ok: true,
      result: "abc",
    });
    utilitySupervisor.shutdown();

    // Unavailable safeStorage responds ok:false for encryptString without crashing.
    const second = createFakeUtilityProcess(6667);
    const noEncSupervisor = new BackendSupervisor({
      mode: "utility",
      backendEntry: entry,
      userDataDir: path.dirname(entry),
      resourcesDir: path.dirname(entry),
      appPath: path.dirname(entry),
      activeDistDir: path.dirname(entry),
      activeVersion: "1.0.3",
      sessionToken: generateSessionToken(),
      logger: createFakeLogger(),
      utilityProcessFork: () => second.proc,
      killTree: vi.fn(),
      safeStorage: {
        isEncryptionAvailable: () => {
          throw new Error("locked");
        },
        encryptString: (s) => Buffer.from(s),
        decryptString: (b) => b.toString("utf8"),
      },
    });
    await noEncSupervisor.start(6541);
    second.emitter.emit("message", { type: "catcut:safe-storage-request", id: "9", op: "isEncryptionAvailable" });
    second.emitter.emit("message", { type: "catcut:safe-storage-request", id: "10", op: "encryptString", payload: "x" });
    expect(second.postMessage).toHaveBeenNthCalledWith(1, {
      type: "catcut:safe-storage-response",
      id: "9",
      ok: true,
      result: false,
    });
    expect(second.postMessage).toHaveBeenNthCalledWith(2, {
      type: "catcut:safe-storage-response",
      id: "10",
      ok: false,
      error: "safeStorage unavailable",
    });
    noEncSupervisor.shutdown();

    // In-process start/stop/restart lifecycle + rejected start without process.exit(1).
    let startCalls = 0;
    let stopCalls = 0;
    let shouldFail = false;
    const exitSpy = vi.spyOn(process, "exit").mockImplementation((() => undefined) as never);
    try {
      const inprocSupervisor = new BackendSupervisor({
        mode: "inprocess",
        backendEntry: entry,
        userDataDir: path.dirname(entry),
        resourcesDir: path.dirname(entry),
        appPath: path.dirname(entry),
        activeDistDir: path.dirname(entry),
        activeVersion: "1.0.3",
        sessionToken: generateSessionToken(),
        logger: createFakeLogger(),
        killTree: vi.fn(),
        inprocessLoader: () => ({
          startInprocessBackend: async () => {
            startCalls += 1;
            if (shouldFail) throw new Error("EADDRINUSE: busy");
            const readyHook = (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady;
            readyHook?.();
          },
          stopInprocessBackend: async () => {
            stopCalls += 1;
          },
        }),
      });

      await inprocSupervisor.start(6542);
      await inprocSupervisor.waitForReady(6542, 500);
      expect(process.env.CATCUT_INPROCESS_MANUAL).toBe("1");
      expect(startCalls).toBe(1);
      inprocSupervisor.shutdown();
      expect(stopCalls).toBe(1);

      // Restart cleanly after shutdown; rejected start surfaces error without calling process.exit(1).
      shouldFail = true;
      await inprocSupervisor.start(6543);
      await expect(inprocSupervisor.waitForReady(6543, 500)).rejects.toThrow("EADDRINUSE: busy");
      expect(startCalls).toBe(2);
      expect(exitSpy).not.toHaveBeenCalled();
      inprocSupervisor.shutdown();
    } finally {
      exitSpy.mockRestore();
    }
  });
});
