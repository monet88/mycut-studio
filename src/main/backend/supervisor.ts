import type nodeChildProcess from "node:child_process";
import nodeFs from "node:fs";
import type nodeHttp from "node:http";
import path from "node:path";
import {
  APPROVE_EXPORT_DIR_MESSAGE_TYPE,
  isSafeStorageRequestMessage,
  SAFE_STORAGE_RESPONSE_MESSAGE_TYPE,
  type SafeStorageRequestMessage,
  type SafeStorageResponseMessage,
} from "../../shared/contracts";
import { BACKEND_READY_TIMEOUT_MS } from "../paths";
import { buildBackendEnv, type ServerMode } from "./env";
import { killProcessTree } from "./process-tree";

const CHILD_PROCESS_METHODS = ["spawn", "exec", "execFile", "fork"] as const;
const DEFAULT_READY_SIGNAL_TIMEOUT_MS = 8_000;
const DEFAULT_POLL_INTERVAL_MS = 25;
const HEALTH_CHECK_TIMEOUT_MS = 1_500;

export interface UtilityProcessLike {
  pid?: number;
  stdout?: NodeJS.ReadableStream | null;
  stderr?: NodeJS.ReadableStream | null;
  postMessage?(message: unknown): void;
  on(event: "message", listener: (message: unknown) => void): unknown;
  once(event: "spawn", listener: () => void): unknown;
  once(event: "exit", listener: (code: number) => void): unknown;
  kill(): boolean | void;
}

export type UtilityProcessForkFn = (
  modulePath: string,
  args?: string[],
  options?: {
    env?: NodeJS.ProcessEnv;
    cwd?: string;
    stdio?: "pipe" | "ignore" | "inherit";
    serviceName?: string;
  },
) => UtilityProcessLike;

export interface BackendSupervisorLogger {
  log: (...args: unknown[]) => void;
  pushServerLog: (chunk: unknown) => void;
  getRecentServerLogs: (count?: number) => string[];
}

export interface MainSafeStorageLike {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

export interface BackendSupervisorOptions {
  mode: ServerMode;
  backendEntry: string;
  userDataDir: string;
  resourcesDir: string;
  appPath: string;
  activeDistDir: string;
  activeVersion: string;
  sessionToken: string;
  logger: BackendSupervisorLogger;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  fs?: Pick<typeof nodeFs, "existsSync">;
  safeStorage?: MainSafeStorageLike | null;
  utilityProcessFork?: UtilityProcessForkFn;
  inprocessLoader?: (entryPath: string) => unknown;
  killTree?: (pid: number | undefined) => void;
  httpGet?: typeof nodeHttp.get;
  onUnexpectedExit?: (message: string, code: number) => void;
  onInprocessExportDirApproved?: (dir: string) => void;
  readySignalTimeoutMs?: number;
  readyTimeoutMs?: number;
  pollIntervalMs?: number;
}

interface GlobalWithReadyHook {
  __catcutServerReady?: () => void;
}

interface PatchedGlobals {
  childProcessModule: Record<string, unknown>;
  originalChildMethods: Map<(typeof CHILD_PROCESS_METHODS)[number], unknown>;
  httpModule: Record<string, unknown>;
  originalCreateServer: unknown;
}

function getHttpModule(): typeof nodeHttp {
  // Use CJS module reference so inprocess tracking matches backend require("node:http").
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("node:http") as typeof nodeHttp;
}

function getChildProcessModule(): typeof nodeChildProcess {
  // Use CJS module reference so inprocess tracking matches backend require("node:child_process").
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("node:child_process") as typeof nodeChildProcess;
}

function defaultUtilityProcessFork(): UtilityProcessForkFn {
  // Lazy load so backend supervisor remains importable under plain Node/Vitest.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const electron = require("electron") as typeof import("electron");
  return (modulePath, args, options) => electron.utilityProcess.fork(modulePath, args, options);
}

function loadMainSafeStorage(): MainSafeStorageLike | null {
  if (!process.versions?.electron) return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const electron = require("electron") as typeof import("electron");
    return electron.safeStorage ?? null;
  } catch {
    return null;
  }
}

export class BackendSupervisor {
  private readonly options: BackendSupervisorOptions;
  private readonly fs: Pick<typeof nodeFs, "existsSync">;
  private readonly killTree: (pid: number | undefined) => void;
  private readonly readySignalTimeoutMs: number;
  private readonly readyTimeoutMs: number;
  private readonly pollIntervalMs: number;

  private utilityChild: UtilityProcessLike | null = null;
  private utilityReadyPromise: Promise<void> | null = null;
  private inprocessReadyPromise: Promise<void> | null = null;
  private readonly inprocessChildren = new Map<number, nodeChildProcess.ChildProcess>();
  private readonly inprocessServers: nodeHttp.Server[] = [];
  private readonly approvedExportDirs = new Set<string>();
  private inprocessApproveExportDir: ((dir: string) => void) | null = null;
  private inprocessStopBackend: (() => Promise<void> | void) | null = null;
  private patchedGlobals: PatchedGlobals | null = null;
  private isQuitting = false;
  private unexpectedExitError: string | null = null;

  constructor(options: BackendSupervisorOptions) {
    this.options = options;
    this.fs = options.fs ?? nodeFs;
    this.killTree = options.killTree ?? ((pid) => killProcessTree(pid));
    this.readySignalTimeoutMs = options.readySignalTimeoutMs ?? DEFAULT_READY_SIGNAL_TIMEOUT_MS;
    this.readyTimeoutMs = options.readyTimeoutMs ?? BACKEND_READY_TIMEOUT_MS;
    this.pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  }

  async start(port: number): Promise<void> {
    const { backendEntry, mode, logger } = this.options;
    if (!this.fs.existsSync(backendEntry)) {
      throw new Error(
        `Backend entry not found: ${backendEntry}\nPlease run "pnpm build" before starting Electron.`,
      );
    }

    this.isQuitting = false;
    this.unexpectedExitError = null;
    const env = buildBackendEnv({
      port,
      userDataDir: this.options.userDataDir,
      resourcesDir: this.options.resourcesDir,
      appPath: this.options.appPath,
      activeDistDir: this.options.activeDistDir,
      activeVersion: this.options.activeVersion,
      sessionToken: this.options.sessionToken,
      baseEnv: this.options.env,
      cwd: this.options.cwd,
    });

    logger.log(`Backend mode=${mode} port=${port} entry=${backendEntry}`);
    logger.log(`APP_DATA_DIR=${env.APP_DATA_DIR} RESOURCES_DIR=${env.RESOURCES_DIR}`);

    if (mode === "inprocess") {
      this.startInProcess(backendEntry, env);
    } else {
      this.startUtilityProcess(backendEntry, env);
    }
  }

  checkHealth(port: number): Promise<boolean> {
    const httpGet = this.options.httpGet ?? getHttpModule().get;
    return new Promise((resolve) => {
      const req = httpGet(
        {
          host: "127.0.0.1",
          port,
          path: "/api/system/paths",
          timeout: HEALTH_CHECK_TIMEOUT_MS,
          headers: { "x-catcut-session": this.options.sessionToken },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode === 200);
        },
      );
      req.on("error", () => resolve(false));
      req.on("timeout", () => {
        req.destroy();
        resolve(false);
      });
    });
  }

  async waitForReady(port: number, timeoutMs = this.readyTimeoutMs): Promise<void> {
    const readyPromise =
      this.options.mode === "utility" ? this.utilityReadyPromise : this.inprocessReadyPromise;

    if (readyPromise) {
      const signaled = await new Promise<boolean>((resolve) => {
        const timer = setTimeout(
          () => resolve(false),
          Math.min(timeoutMs, this.readySignalTimeoutMs),
        );
        timer.unref?.();
        void readyPromise.then(() => {
          clearTimeout(timer);
          resolve(true);
        });
      });
      if (this.unexpectedExitError) {
        throw new Error(this.unexpectedExitError);
      }
      if (signaled) {
        return;
      }
    }

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (this.unexpectedExitError) {
        throw new Error(this.unexpectedExitError);
      }
      if (await this.checkHealth(port)) {
        return;
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, this.pollIntervalMs);
        timer.unref?.();
      });
    }

    throw new Error(
      `Backend did not respond after ${timeoutMs / 1000}s.\n\n${this.options.logger.getRecentServerLogs(12).join("\n")}`,
    );
  }

  approveExportDir(dir: string): void {
    const trimmed = String(dir ?? "").trim();
    if (!trimmed) return;
    const resolved = path.resolve(trimmed);
    this.approvedExportDirs.add(resolved);
    if (this.options.mode === "utility") {
      this.postApproveExportDir(resolved);
      return;
    }
    this.options.onInprocessExportDirApproved?.(resolved);
    this.inprocessApproveExportDir?.(resolved);
  }

  shutdown(): void {
    this.isQuitting = true;
    this.inprocessApproveExportDir = null;
    this.inprocessReadyPromise = null;

    const stopInprocess = this.inprocessStopBackend;
    this.inprocessStopBackend = null;
    if (stopInprocess) {
      try {
        void Promise.resolve(stopInprocess()).catch(() => {});
      } catch {
        // Ignore teardown errors during shutdown.
      }
    }

    if (this.utilityChild) {
      const child = this.utilityChild;
      this.utilityChild = null;
      this.killTree(child.pid);
      try {
        child.kill();
      } catch {
        // Ignore errors when stopping an already exited utility process.
      }
    }

    for (const pid of Array.from(this.inprocessChildren.keys())) {
      this.killTree(pid);
    }
    this.inprocessChildren.clear();

    for (const server of this.inprocessServers.splice(0)) {
      try {
        server.closeAllConnections?.();
        server.close();
      } catch {
        // Ignore errors closing tracked HTTP servers during teardown.
      }
    }

    this.restoreInProcessGlobals();
    delete (globalThis as GlobalWithReadyHook).__catcutServerReady;
  }

  private startUtilityProcess(backendEntry: string, env: NodeJS.ProcessEnv): void {
    const fork = this.options.utilityProcessFork ?? defaultUtilityProcessFork();
    const { logger } = this.options;
    let resolveReady: (() => void) | null = null;
    this.utilityReadyPromise = new Promise<void>((resolve) => {
      resolveReady = resolve;
    });

    const child = fork(backendEntry, [], {
      env,
      cwd: env.RESOURCES_DIR,
      stdio: "pipe",
      serviceName: "CatCut Server",
    });
    this.utilityChild = child;
    for (const dir of this.approvedExportDirs) {
      this.postApproveExportDir(dir);
    }

    child.stdout?.on("data", (chunk) => logger.pushServerLog(chunk));
    child.stderr?.on("data", (chunk) => logger.pushServerLog(chunk));
    child.on("message", (msg) => {
      if (isSafeStorageRequestMessage(msg)) {
        this.handleSafeStorageRequest(child, msg);
        return;
      }
      if (msg && typeof msg === "object" && (msg as { type?: unknown }).type === "ready" && resolveReady) {
        const done = resolveReady;
        resolveReady = null;
        done();
      }
    });
    child.once("spawn", () => {
      logger.log(`Backend utilityProcess pid=${child.pid}`);
    });
    child.once("exit", (code) => {
      logger.log(`Backend exited with code ${code}`);
      if (!this.isQuitting) {
        const message = `Backend stopped unexpectedly (exit code ${code}).\n\n${logger.getRecentServerLogs(12).join("\n")}`;
        this.unexpectedExitError = message;
        if (resolveReady) {
          const done = resolveReady;
          resolveReady = null;
          done();
        }
        this.options.onUnexpectedExit?.(message, code);
      }
    });
  }

  private startInProcess(backendEntry: string, env: NodeJS.ProcessEnv): void {
    const manualEnv: NodeJS.ProcessEnv = { ...env, CATCUT_INPROCESS_MANUAL: "1" };
    Object.assign(process.env, manualEnv);
    this.patchInProcessGlobals();

    const g = globalThis as GlobalWithReadyHook;
    let resolveReady: (() => void) | null = null;
    this.inprocessReadyPromise = new Promise<void>((resolve) => {
      resolveReady = resolve;
      g.__catcutServerReady = () => {
        delete g.__catcutServerReady;
        const done = resolveReady;
        resolveReady = null;
        done?.();
      };
    });

    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const loadEntry = this.options.inprocessLoader ?? ((entryPath: string) => require(entryPath));
    try {
      const loaded = loadEntry(backendEntry) as
        | {
            approveExportDir?: unknown;
            startInprocessBackend?: unknown;
            stopInprocessBackend?: unknown;
          }
        | undefined;
      if (loaded && typeof loaded.approveExportDir === "function") {
        this.inprocessApproveExportDir = loaded.approveExportDir as (dir: string) => void;
        for (const dir of this.approvedExportDirs) {
          this.inprocessApproveExportDir(dir);
        }
      }
      if (loaded && typeof loaded.startInprocessBackend === "function") {
        this.inprocessStopBackend =
          typeof loaded.stopInprocessBackend === "function"
            ? (loaded.stopInprocessBackend as () => Promise<void> | void)
            : null;
        const port = Number.parseInt(manualEnv.PORT || "", 10);
        void Promise.resolve(
          (loaded.startInprocessBackend as (opts: { port?: number; env: NodeJS.ProcessEnv }) => unknown)({
            port: Number.isInteger(port) && port > 0 ? port : undefined,
            env: manualEnv,
          }),
        ).catch((err) => {
          delete g.__catcutServerReady;
          if (!this.isQuitting) {
            const message = err instanceof Error ? err.message : String(err);
            this.unexpectedExitError = message;
            const done = resolveReady;
            resolveReady = null;
            done?.();
            this.options.onUnexpectedExit?.(message, 1);
          }
        });
      }
    } catch (err) {
      delete g.__catcutServerReady;
      this.inprocessStopBackend = null;
      this.restoreInProcessGlobals();
      throw err;
    }
  }

  private handleSafeStorageRequest(child: UtilityProcessLike, req: SafeStorageRequestMessage): void {
    const reply = (response: SafeStorageResponseMessage): void => {
      try {
        child.postMessage?.(response);
      } catch {
        // Ignore postMessage failures when the utility process is already exiting.
      }
    };

    const storage =
      this.options.safeStorage !== undefined ? this.options.safeStorage : loadMainSafeStorage();
    let available = false;
    if (storage && typeof storage.isEncryptionAvailable === "function") {
      try {
        available = Boolean(storage.isEncryptionAvailable());
      } catch {
        available = false;
      }
    }

    if (req.op === "isEncryptionAvailable") {
      reply({ type: SAFE_STORAGE_RESPONSE_MESSAGE_TYPE, id: req.id, ok: true, result: available });
      return;
    }
    if (!available || !storage) {
      reply({
        type: SAFE_STORAGE_RESPONSE_MESSAGE_TYPE,
        id: req.id,
        ok: false,
        error: "safeStorage unavailable",
      });
      return;
    }

    try {
      if (req.op === "encryptString") {
        const encrypted = storage.encryptString(req.payload ?? "").toString("base64");
        reply({ type: SAFE_STORAGE_RESPONSE_MESSAGE_TYPE, id: req.id, ok: true, result: encrypted });
        return;
      }
      const decrypted = storage.decryptString(Buffer.from(req.payload ?? "", "base64"));
      reply({ type: SAFE_STORAGE_RESPONSE_MESSAGE_TYPE, id: req.id, ok: true, result: decrypted });
    } catch (err) {
      reply({
        type: SAFE_STORAGE_RESPONSE_MESSAGE_TYPE,
        id: req.id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  private postApproveExportDir(resolvedDir: string): void {
    try {
      this.utilityChild?.postMessage?.({
        type: APPROVE_EXPORT_DIR_MESSAGE_TYPE,
        dir: resolvedDir,
      });
    } catch {
      // Ignore postMessage failures when the utility process is already exiting.
    }
  }

  private patchInProcessGlobals(): void {
    if (this.patchedGlobals) return;

    const childProcessModule = getChildProcessModule() as unknown as Record<string, unknown>;
    const httpModule = getHttpModule() as unknown as Record<string, unknown>;
    const originalChildMethods = new Map<(typeof CHILD_PROCESS_METHODS)[number], unknown>();
    const children = this.inprocessChildren;

    const trackChild = <T>(result: T): T => {
      const child = result as unknown as nodeChildProcess.ChildProcess | null;
      if (child && child.pid) {
        const pid = child.pid;
        children.set(pid, child);
        const cleanup = () => {
          children.delete(pid);
        };
        child.once("exit", cleanup);
        child.once("error", cleanup);
      }
      return result;
    };

    for (const method of CHILD_PROCESS_METHODS) {
      const original = childProcessModule[method] as (...args: unknown[]) => unknown;
      originalChildMethods.set(method, original);
      const wrapped = function (this: unknown, ...args: unknown[]) {
        return trackChild(original.apply(this, args));
      } as ((...args: unknown[]) => unknown) & Record<symbol, unknown>;
      for (const sym of Object.getOwnPropertySymbols(original)) {
        wrapped[sym] = (original as unknown as Record<symbol, unknown>)[sym];
      }
      childProcessModule[method] = wrapped;
    }

    const originalCreateServer = httpModule.createServer as (
      ...args: unknown[]
    ) => nodeHttp.Server;
    const servers = this.inprocessServers;
    httpModule.createServer = function (this: unknown, ...args: unknown[]) {
      const server = originalCreateServer.apply(this, args);
      servers.push(server);
      return server;
    };

    this.patchedGlobals = {
      childProcessModule,
      originalChildMethods,
      httpModule,
      originalCreateServer,
    };
  }

  private restoreInProcessGlobals(): void {
    if (!this.patchedGlobals) return;
    const { childProcessModule, originalChildMethods, httpModule, originalCreateServer } =
      this.patchedGlobals;
    this.patchedGlobals = null;

    for (const [method, original] of originalChildMethods) {
      childProcessModule[method] = original;
    }
    httpModule.createServer = originalCreateServer;
  }
}
