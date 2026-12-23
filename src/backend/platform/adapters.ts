import nodeChildProcess from "node:child_process";
import nodeFs from "node:fs";
import path from "node:path";
import {
  isSafeStorageResponseMessage,
  SAFE_STORAGE_REQUEST_MESSAGE_TYPE,
  type SafeStorageOp,
  type SafeStorageRequestMessage,
} from "../../shared/contracts/ipc/backend-messages";

export interface ElectronShellLike {
  showItemInFolder(fullPath: string): void;
  openPath(folderPath: string): Promise<string>;
}

export interface ShellAdapter {
  showItemInFolder(targetPath: string): Promise<boolean>;
  openPath(targetPath: string): Promise<string>;
}

export interface SafeStorageLike {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

export interface SafeStoragePortLike {
  on(event: "message", listener: (event: unknown) => void): unknown;
  off?(event: "message", listener: (event: unknown) => void): unknown;
  removeListener?(event: "message", listener: (event: unknown) => void): unknown;
  postMessage?(message: unknown): void;
}

export interface SecretStore {
  isEncryptionAvailable(): boolean;
  isEncryptionAvailableAsync(): Promise<boolean>;
  readJson<T = unknown>(filePath: string): T | null;
  readJsonAsync<T = unknown>(filePath: string): Promise<T | null>;
  writeJson(filePath: string, value: unknown): boolean;
  writeJsonAsync(filePath: string, value: unknown): Promise<boolean>;
  remove(filePath: string): void;
  dispose(): void;
}

interface ElectronModuleLike {
  shell?: ElectronShellLike;
  safeStorage?: SafeStorageLike;
}

function loadElectronModule(): ElectronModuleLike | null {
  if (!process.versions?.electron) return null;
  try {
    // Only file in src/backend allowed to lazily require("electron") inside a function body.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("electron") as ElectronModuleLike;
  } catch {
    return null;
  }
}

export interface ShellAdapterOptions {
  shell?: ElectronShellLike | null;
  platform?: NodeJS.Platform;
  fs?: Pick<typeof nodeFs, "existsSync" | "statSync">;
  spawn?: typeof nodeChildProcess.spawn;
  execFile?: typeof nodeChildProcess.execFile;
}

export function createElectronShellAdapter(options: ShellAdapterOptions = {}): ShellAdapter {
  const fsImpl = options.fs ?? nodeFs;
  const getPlatform = () => options.platform ?? process.platform;
  const spawnFn = options.spawn ?? nodeChildProcess.spawn;
  const execFileFn = options.execFile ?? nodeChildProcess.execFile;
  const getShell = (): ElectronShellLike | null =>
    options.shell !== undefined ? options.shell : (loadElectronModule()?.shell ?? null);

  return {
    async showItemInFolder(targetPath: string): Promise<boolean> {
      const resolved = path.resolve(targetPath);
      const isFile = fsImpl.existsSync(resolved) && fsImpl.statSync(resolved).isFile();
      const electronShell = getShell();
      if (electronShell) {
        if (isFile) {
          electronShell.showItemInFolder(resolved);
        } else {
          await electronShell.openPath(resolved);
        }
        return true;
      }

      const platform = getPlatform();
      if (platform === "win32") {
        const sanitized = resolved.replace(/\//g, "\\").replace(/"/g, "");
        const args = isFile ? [`/select,"${sanitized}"`] : [`"${sanitized}"`];
        spawnFn("explorer.exe", args, {
          windowsVerbatimArguments: true,
          detached: true,
          stdio: "ignore",
        }).unref?.();
        return true;
      }
      const cmd = platform === "darwin" ? "open" : "xdg-open";
      const args = platform === "darwin" && isFile ? ["-R", resolved] : [resolved];
      return new Promise<boolean>((resolve) => {
        execFileFn(cmd, args, { windowsHide: true }, (err) => {
          resolve(!err);
        });
      });
    },
    async openPath(targetPath: string): Promise<string> {
      const resolved = path.resolve(targetPath);
      const electronShell = getShell();
      if (electronShell) {
        return electronShell.openPath(resolved);
      }
      const platform = getPlatform();
      if (platform === "win32") {
        const sanitized = resolved.replace(/\//g, "\\").replace(/"/g, "");
        spawnFn("explorer.exe", [`"${sanitized}"`], {
          windowsVerbatimArguments: true,
          detached: true,
          stdio: "ignore",
        }).unref?.();
        return "";
      }
      const cmd = platform === "darwin" ? "open" : "xdg-open";
      return new Promise<string>((resolve) => {
        execFileFn(cmd, [resolved], { windowsHide: true }, (err) => {
          resolve(err ? err.message : "");
        });
      });
    },
  };
}

export interface SecretStoreOptions {
  safeStorage?: SafeStorageLike | null;
  parentPort?: SafeStoragePortLike | null;
  rpcTimeoutMs?: number;
  isProduction?: boolean;
  env?: NodeJS.ProcessEnv;
  fs?: Pick<typeof nodeFs, "existsSync" | "readFileSync" | "writeFileSync" | "mkdirSync" | "unlinkSync">;
  logger?: { warn: (...args: unknown[]) => void };
}

const DEFAULT_SAFE_STORAGE_RPC_TIMEOUT_MS = 3_000;

interface PendingRpc {
  resolve: (value: boolean | string | undefined) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

function createSafeStorageRpcClient(port: SafeStoragePortLike, timeoutMs: number) {
  const pending = new Map<string, PendingRpc>();
  let seq = 0;
  let attached = false;
  let disposed = false;

  const listener = (rawEvent: unknown) => {
    const payload =
      rawEvent && typeof rawEvent === "object" && "data" in rawEvent
        ? (rawEvent as { data?: unknown }).data
        : rawEvent;
    if (!isSafeStorageResponseMessage(payload)) return;
    const entry = pending.get(payload.id);
    if (!entry) return;
    pending.delete(payload.id);
    clearTimeout(entry.timer);
    if (payload.ok) {
      entry.resolve(payload.result);
    } else {
      entry.reject(new Error(payload.error || "safeStorage RPC failed"));
    }
  };

  const ensureAttached = () => {
    if (attached || disposed) return;
    port.on("message", listener);
    attached = true;
  };

  return {
    request(op: SafeStorageOp, payload?: string): Promise<boolean | string | undefined> {
      if (disposed || typeof port.postMessage !== "function") {
        return Promise.reject(new Error("safeStorage parentPort RPC unavailable"));
      }
      ensureAttached();
      const id = `ss-${process.pid}-${++seq}`;
      const message: SafeStorageRequestMessage =
        payload === undefined
          ? { type: SAFE_STORAGE_REQUEST_MESSAGE_TYPE, id, op }
          : { type: SAFE_STORAGE_REQUEST_MESSAGE_TYPE, id, op, payload };

      return new Promise<boolean | string | undefined>((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`safeStorage RPC timeout (${op})`));
        }, timeoutMs);
        timer.unref?.();
        pending.set(id, { resolve, reject, timer });
        try {
          port.postMessage!(message);
        } catch (err) {
          clearTimeout(timer);
          pending.delete(id);
          reject(err instanceof Error ? err : new Error(String(err)));
        }
      });
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      if (attached) {
        if (typeof port.off === "function") {
          port.off("message", listener);
        } else {
          port.removeListener?.("message", listener);
        }
        attached = false;
      }
      for (const entry of pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(new Error("SecretStore disposed"));
      }
      pending.clear();
    },
  };
}

export function createSecretStore(options: SecretStoreOptions = {}): SecretStore {
  const fsImpl = options.fs ?? nodeFs;
  const logger = options.logger ?? console;
  const rpcTimeoutMs = options.rpcTimeoutMs ?? DEFAULT_SAFE_STORAGE_RPC_TIMEOUT_MS;
  const getIsProduction = (): boolean =>
    options.isProduction !== undefined
      ? options.isProduction
      : (options.env ?? process.env).NODE_ENV === "production";

  const getSafeStorage = (): SafeStorageLike | null => {
    const candidate =
      options.safeStorage !== undefined ? options.safeStorage : (loadElectronModule()?.safeStorage ?? null);
    if (!candidate || typeof candidate.isEncryptionAvailable !== "function") {
      return null;
    }
    try {
      return candidate.isEncryptionAvailable() ? candidate : null;
    } catch {
      return null;
    }
  };

  // In Electron utilityProcess, safeStorage is absent; fall back to main-process parentPort RPC.
  const getRpcPort = (): SafeStoragePortLike | null => {
    const port =
      options.parentPort !== undefined
        ? options.parentPort
        : options.safeStorage === undefined
          ? ((process as NodeJS.Process & { parentPort?: SafeStoragePortLike }).parentPort ?? null)
          : null;
    return port && typeof port.postMessage === "function" && typeof port.on === "function" ? port : null;
  };

  let rpcClient: ReturnType<typeof createSafeStorageRpcClient> | null = null;
  const ensureRpcClient = () => {
    const port = getRpcPort();
    if (!port) return null;
    if (!rpcClient) {
      rpcClient = createSafeStorageRpcClient(port, rpcTimeoutMs);
    }
    return rpcClient;
  };

  const ensureParentDir = (filePath: string) => {
    const dir = path.dirname(filePath);
    if (!fsImpl.existsSync(dir)) {
      fsImpl.mkdirSync(dir, { recursive: true });
    }
  };

  const writePlainOrRefuse = (filePath: string, value: unknown): boolean => {
    if (getIsProduction()) {
      logger.warn(
        `[SecretStore] safeStorage unavailable in production; refusing to write plaintext ${path.basename(filePath)}`,
      );
      return false;
    }
    fsImpl.writeFileSync(filePath, JSON.stringify(value, null, 2), "utf-8");
    return true;
  };

  const writeJson = (filePath: string, value: unknown): boolean => {
    try {
      ensureParentDir(filePath);
      const storage = getSafeStorage();
      if (storage) {
        const dpapi = storage.encryptString(JSON.stringify(value)).toString("base64");
        fsImpl.writeFileSync(filePath, JSON.stringify({ v: 2, dpapi }), "utf-8");
        return true;
      }
      return writePlainOrRefuse(filePath, value);
    } catch (err) {
      logger.warn("[SecretStore] Failed to persist encrypted payload:", err);
      return false;
    }
  };

  const writeJsonAsync = async (filePath: string, value: unknown): Promise<boolean> => {
    try {
      ensureParentDir(filePath);
      const storage = getSafeStorage();
      if (storage) {
        const dpapi = storage.encryptString(JSON.stringify(value)).toString("base64");
        fsImpl.writeFileSync(filePath, JSON.stringify({ v: 2, dpapi }), "utf-8");
        return true;
      }
      const rpc = ensureRpcClient();
      if (rpc) {
        let available = false;
        try {
          available = (await rpc.request("isEncryptionAvailable")) === true;
        } catch {
          available = false;
        }
        if (available) {
          const dpapi = await rpc.request("encryptString", JSON.stringify(value));
          if (typeof dpapi !== "string") {
            throw new Error("Invalid encryptString RPC response");
          }
          fsImpl.writeFileSync(filePath, JSON.stringify({ v: 2, dpapi }), "utf-8");
          return true;
        }
      }
      return writePlainOrRefuse(filePath, value);
    } catch (err) {
      logger.warn("[SecretStore] Failed to persist encrypted payload:", err);
      return false;
    }
  };

  const isEncryptionAvailableAsync = async (): Promise<boolean> => {
    if (getSafeStorage() !== null) return true;
    const rpc = ensureRpcClient();
    if (!rpc) return false;
    try {
      return (await rpc.request("isEncryptionAvailable")) === true;
    } catch {
      return false;
    }
  };

  return {
    isEncryptionAvailable: () => getSafeStorage() !== null,
    isEncryptionAvailableAsync,
    readJson<T = unknown>(filePath: string): T | null {
      try {
        if (!fsImpl.existsSync(filePath)) return null;
        const parsed = JSON.parse(fsImpl.readFileSync(filePath, "utf-8")) as unknown;
        if (
          parsed &&
          typeof parsed === "object" &&
          (parsed as { v?: unknown }).v === 2 &&
          typeof (parsed as { dpapi?: unknown }).dpapi === "string"
        ) {
          const storage = getSafeStorage();
          if (!storage) return null;
          const raw = storage.decryptString(Buffer.from((parsed as { dpapi: string }).dpapi, "base64"));
          return JSON.parse(raw) as T;
        }
        if (parsed !== null && typeof parsed === "object") {
          if (getSafeStorage()) {
            writeJson(filePath, parsed);
          }
          return parsed as T;
        }
      } catch {
        return null;
      }
      return null;
    },
    async readJsonAsync<T = unknown>(filePath: string): Promise<T | null> {
      try {
        if (!fsImpl.existsSync(filePath)) return null;
        const parsed = JSON.parse(fsImpl.readFileSync(filePath, "utf-8")) as unknown;
        if (
          parsed &&
          typeof parsed === "object" &&
          (parsed as { v?: unknown }).v === 2 &&
          typeof (parsed as { dpapi?: unknown }).dpapi === "string"
        ) {
          const dpapi = (parsed as { dpapi: string }).dpapi;
          const storage = getSafeStorage();
          if (storage) {
            return JSON.parse(storage.decryptString(Buffer.from(dpapi, "base64"))) as T;
          }
          const rpc = ensureRpcClient();
          if (!rpc) return null;
          const raw = await rpc.request("decryptString", dpapi);
          if (typeof raw !== "string") return null;
          return JSON.parse(raw) as T;
        }
        if (parsed !== null && typeof parsed === "object") {
          if (await isEncryptionAvailableAsync()) {
            await writeJsonAsync(filePath, parsed);
          }
          return parsed as T;
        }
      } catch {
        return null;
      }
      return null;
    },
    writeJson,
    writeJsonAsync,
    remove(filePath: string): void {
      try {
        if (fsImpl.existsSync(filePath)) {
          fsImpl.unlinkSync(filePath);
        }
      } catch {
        // Ignore removal errors for absent or locked secret files.
      }
    },
    dispose(): void {
      rpcClient?.dispose();
      rpcClient = null;
    },
  };
}
