import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import legacyIpcSnapshot from "../snapshots/legacy-ipc-preload.snapshot.json";
import {
  CACHE_DIR_NAMES,
  DEFAULT_MEDIA_FILTERS,
  UNTRUSTED_IPC_ERROR,
  assertTrustedIpcSender,
  isTrustedOrigin,
  registerIpcHandlers,
  type AppIpcFsLike,
  type IpcSenderEventLike,
  type MainWindowIpcLike,
  type RegisterIpcHandlersDeps,
} from "../../src/main/ipc";

type HandleFn = (event: IpcSenderEventLike, ...args: unknown[]) => unknown;
type OnFn = (event: IpcSenderEventLike, ...args: unknown[]) => void;

const TRUSTED_ORIGIN = "http://127.0.0.1:6500";
const TRUSTED_EVENT: IpcSenderEventLike = {
  sender: { id: 1 },
  senderFrame: { url: `${TRUSTED_ORIGIN}/dashboard` },
};
const UNTRUSTED_EVENT: IpcSenderEventLike = {
  sender: { id: 2 },
  senderFrame: { url: "https://evil.example/page" },
};

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function createHarness(overrides?: Partial<RegisterIpcHandlersDeps>) {
  const handles = new Map<string, HandleFn>();
  const listeners = new Map<string, OnFn>();
  const userDataDir = makeTempDir("catcut-ipc-userdata-");
  const localAppData = makeTempDir("catcut-ipc-local-");

  const session = {
    clearCache: vi.fn(async () => {}),
    clearCodeCaches: vi.fn(async () => {}),
    clearStorageData: vi.fn(async () => {}),
  };
  let maximized = false;
  const mockWindow: MainWindowIpcLike = {
    minimize: vi.fn(),
    maximize: vi.fn(() => {
      maximized = true;
    }),
    unmaximize: vi.fn(() => {
      maximized = false;
    }),
    close: vi.fn(),
    isMaximized: vi.fn(() => maximized),
    isDestroyed: vi.fn(() => false),
    webContents: {
      send: vi.fn(),
      session,
    },
  };

  let activeWindow: MainWindowIpcLike | null = mockWindow;
  let trustedOrigin: string | null = TRUSTED_ORIGIN;

  const dialog = {
    showOpenDialog: vi.fn(async () => ({ canceled: false, filePaths: [path.join(userDataDir, "clip.mp4")] })),
  };
  const shell = {
    showItemInFolder: vi.fn(),
    openPath: vi.fn(async () => ""),
    openExternal: vi.fn(async () => {}),
  };
  const updater = {
    checkForUpdates: vi.fn(async () => ({
      hasUpdate: false,
      currentVersion: "1.2.0",
      requiresFullInstaller: false,
      manifest: null,
    })),
    performHotUpdate: vi.fn(async () => ({ success: true })),
    markBootVerified: vi.fn(),
    relaunchApp: vi.fn(),
  };
  const logger = { log: vi.fn() };
  const app = {
    getVersion: vi.fn(() => "1.0.3"),
    getPath: vi.fn((name: "userData" | "home" | "appData") => {
      if (name === "userData") return userDataDir;
      if (name === "home") return localAppData;
      return localAppData;
    }),
  };
  const BrowserWindow = {
    fromWebContents: vi.fn((wc: unknown) => (wc ? activeWindow : null)),
  };

  const deps: RegisterIpcHandlersDeps = {
    ipcMain: {
      handle: (channel, listener) => {
        handles.set(channel, listener);
      },
      on: (channel, listener) => {
        listeners.set(channel, listener);
      },
    },
    app,
    BrowserWindow,
    dialog,
    shell,
    getMainWindow: () => activeWindow,
    getTrustedOrigin: () => trustedOrigin,
    getBackendPort: () => 6500,
    paths: { resourcesDir: path.join(userDataDir, "resources") },
    isPackaged: false,
    platform: "win32",
    currentVersion: "1.2.0",
    factoryVersion: "1.0.3",
    updater,
    logger,
    env: { LOCALAPPDATA: localAppData },
    ...overrides,
  };

  registerIpcHandlers(deps);

  return {
    handles,
    listeners,
    userDataDir,
    localAppData,
    mockWindow,
    session,
    dialog,
    shell,
    updater,
    logger,
    app,
    BrowserWindow,
    setWindow: (w: MainWindowIpcLike | null) => {
      activeWindow = w;
    },
    setTrustedOrigin: (origin: string | null) => {
      trustedOrigin = origin;
    },
  };
}

afterEach(() => {
  delete (globalThis as { __catcutApprovedExportDirs?: Set<string> }).__catcutApprovedExportDirs;
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("IPC origin guard", () => {
  it("accepts exact trusted origin and rejects missing, malformed, or mismatched origins", () => {
    expect(isTrustedOrigin(`${TRUSTED_ORIGIN}/index.html`, TRUSTED_ORIGIN)).toBe(true);
    expect(isTrustedOrigin("http://127.0.0.1:6501/", TRUSTED_ORIGIN)).toBe(false);
    expect(isTrustedOrigin("https://127.0.0.1:6500/", TRUSTED_ORIGIN)).toBe(false);
    expect(isTrustedOrigin("not-a-url", TRUSTED_ORIGIN)).toBe(false);
    expect(isTrustedOrigin("", TRUSTED_ORIGIN)).toBe(false);
    expect(isTrustedOrigin(`${TRUSTED_ORIGIN}/`, null)).toBe(false);

    expect(() => assertTrustedIpcSender(TRUSTED_EVENT, TRUSTED_ORIGIN)).not.toThrow();
    expect(() => assertTrustedIpcSender(UNTRUSTED_EVENT, TRUSTED_ORIGIN)).toThrowError(
      UNTRUSTED_IPC_ERROR,
    );
    expect(() => assertTrustedIpcSender({ senderFrame: null }, TRUSTED_ORIGIN)).toThrowError(
      UNTRUSTED_IPC_ERROR,
    );
  });
});

describe("IPC handlers", () => {
  it("registers all 26 handle + 1 on channels and rejects untrusted senders", async () => {
    const h = createHarness();
    expect([...h.handles.keys()].sort()).toEqual(legacyIpcSnapshot.main.handle);
    expect([...h.listeners.keys()].sort()).toEqual(legacyIpcSnapshot.main.on);

    for (const [channel, handler] of h.handles.entries()) {
      await expect(Promise.resolve().then(() => handler(UNTRUSTED_EVENT)), channel).rejects.toThrowError(
        UNTRUSTED_IPC_ERROR,
      );
    }

    h.listeners.get("update:boot-verified")!(UNTRUSTED_EVENT);
    expect(h.updater.markBootVerified).not.toHaveBeenCalled();

    h.listeners.get("update:boot-verified")!(TRUSTED_EVENT);
    expect(h.updater.markBootVerified).toHaveBeenCalledTimes(1);
  });

  it("handles window controls on both catcut:* and fox:* aliases", async () => {
    const h = createHarness();

    await h.handles.get("catcut:window-minimize")!(TRUSTED_EVENT);
    await h.handles.get("fox:window-minimize")!(TRUSTED_EVENT);
    expect(h.mockWindow.minimize).toHaveBeenCalledTimes(2);

    expect(await h.handles.get("catcut:window-is-maximized")!(TRUSTED_EVENT)).toBe(false);
    expect(await h.handles.get("catcut:window-maximize")!(TRUSTED_EVENT)).toBe(true);
    expect(await h.handles.get("fox:window-is-maximized")!(TRUSTED_EVENT)).toBe(true);
    expect(await h.handles.get("fox:window-maximize")!(TRUSTED_EVENT)).toBe(false);

    await h.handles.get("catcut:window-close")!(TRUSTED_EVENT);
    await h.handles.get("fox:window-close")!(TRUSTED_EVENT);
    expect(h.mockWindow.close).toHaveBeenCalledTimes(2);

    h.setWindow(null);
    expect(await h.handles.get("catcut:window-maximize")!(TRUSTED_EVENT)).toBe(false);
    expect(await h.handles.get("catcut:window-is-maximized")!(TRUSTED_EVENT)).toBe(false);
  });

  it("preserves distinct version semantics for catcut:get-app-info vs update:get-version", async () => {
    const h = createHarness();
    const appInfo = await h.handles.get("catcut:get-app-info")!(TRUSTED_EVENT);
    const foxInfo = await h.handles.get("fox:get-app-info")!(TRUSTED_EVENT);
    expect(appInfo).toEqual({
      name: "CatCut",
      version: "1.0.3",
      port: 6500,
      userData: h.userDataDir,
      resourcesDir: path.join(h.userDataDir, "resources"),
      isPackaged: false,
      platform: "win32",
    });
    expect(foxInfo).toEqual(appInfo);

    expect(await h.handles.get("update:get-version")!(TRUSTED_EVENT)).toEqual({
      currentVersion: "1.2.0",
      factoryVersion: "1.0.3",
    });
    await h.handles.get("update:check")!(TRUSTED_EVENT);
    expect(h.updater.checkForUpdates).toHaveBeenCalledWith("1.2.0", 6500);
    await h.handles.get("update:start")!(TRUSTED_EVENT);
    expect(h.updater.performHotUpdate).toHaveBeenCalledWith(h.mockWindow, "1.2.0", 6500);
    await h.handles.get("update:relaunch")!(TRUSTED_EVENT);
    expect(h.updater.relaunchApp).toHaveBeenCalledTimes(1);
  });

  it("validates open-files and open-folder with loose nullish Zod schemas and calls onFolderApproved", async () => {
    const approvedFolders: string[] = [];
    const h = createHarness({
      onFolderApproved: (resolvedDir) => approvedFolders.push(resolvedDir),
    });

    const files = await h.handles.get("catcut:open-files")!(TRUSTED_EVENT, null);
    expect(files).toEqual([path.join(h.userDataDir, "clip.mp4")]);
    expect(h.dialog.showOpenDialog).toHaveBeenLastCalledWith(h.mockWindow, {
      title: undefined,
      properties: ["openFile", "multiSelections"],
      filters: DEFAULT_MEDIA_FILTERS,
    });

    await h.handles.get("fox:open-files")!(TRUSTED_EVENT, {
      title: "Pick one",
      multi: false,
      extraUnknown: 123,
    });
    expect(h.dialog.showOpenDialog).toHaveBeenLastCalledWith(h.mockWindow, {
      title: "Pick one",
      properties: ["openFile"],
      filters: DEFAULT_MEDIA_FILTERS,
    });

    h.dialog.showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: [] });
    expect(await h.handles.get("catcut:open-files")!(TRUSTED_EVENT, undefined)).toEqual([]);

    await expect(h.handles.get("catcut:open-files")!(TRUSTED_EVENT, "bad-arg")).rejects.toThrow();

    const exportDir = makeTempDir("catcut-export-dir-");
    h.dialog.showOpenDialog.mockResolvedValueOnce({ canceled: false, filePaths: [exportDir] });
    const selected = await h.handles.get("catcut:open-folder")!(TRUSTED_EVENT, {
      extraFlag: true,
    });
    expect(selected).toBe(exportDir);
    expect(approvedFolders).toEqual([path.resolve(exportDir)]);

    h.dialog.showOpenDialog.mockResolvedValueOnce({ canceled: true, filePaths: [] });
    expect(await h.handles.get("fox:open-folder")!(TRUSTED_EVENT, undefined)).toBeNull();
    await expect(h.handles.get("catcut:open-folder")!(TRUSTED_EVENT, 42)).rejects.toThrow();
  });

  it("handles show-in-folder parent fallback and open-external protocol filtering", async () => {
    const h = createHarness();
    const existingDir = makeTempDir("catcut-show-");
    const existingFile = path.join(existingDir, "video.mp4");
    writeFileSync(existingFile, "data", "utf8");
    const missingFileInExistingDir = path.join(existingDir, "missing.mp4");

    await h.handles.get("catcut:show-in-folder")!(TRUSTED_EVENT, existingFile);
    expect(h.shell.showItemInFolder).toHaveBeenCalledWith(existingFile);

    await h.handles.get("fox:show-in-folder")!(TRUSTED_EVENT, missingFileInExistingDir);
    expect(h.shell.openPath).toHaveBeenCalledWith(existingDir);

    await h.handles.get("catcut:show-in-folder")!(TRUSTED_EVENT, "relative/path.mp4");
    await h.handles.get("catcut:show-in-folder")!(TRUSTED_EVENT, 123);
    expect(h.shell.showItemInFolder).toHaveBeenCalledTimes(1);
    expect(h.shell.openPath).toHaveBeenCalledTimes(1);

    expect(await h.handles.get("catcut:open-external")!(TRUSTED_EVENT, "https://example.com")).toBe(true);
    expect(await h.handles.get("fox:open-external")!(TRUSTED_EVENT, "http://example.com/a")).toBe(true);
    expect(h.shell.openExternal).toHaveBeenCalledTimes(2);

    expect(await h.handles.get("catcut:open-external")!(TRUSTED_EVENT, "javascript:alert(1)")).toBe(false);
    expect(await h.handles.get("catcut:open-external")!(TRUSTED_EVENT, "file:///C:/Windows")).toBe(false);
    expect(await h.handles.get("catcut:open-external")!(TRUSTED_EVENT, null)).toBe(false);
    expect(h.shell.openExternal).toHaveBeenCalledTimes(2);
  });

  it("clears session caches safely and reports cache size across the 7 cache directories in MB and GB", async () => {
    const h = createHarness();

    h.session.clearCache.mockRejectedValueOnce(new Error("cache busy"));
    expect(await h.handles.get("catcut:clear-app-cache")!(TRUSTED_EVENT)).toEqual({ success: true });
    expect(h.logger.log).toHaveBeenCalled();

    expect(await h.handles.get("fox:clear-app-cache")!(TRUSTED_EVENT)).toEqual({ success: true });
    expect(h.session.clearCodeCaches).toHaveBeenCalledWith({});
    expect(h.session.clearStorageData).toHaveBeenCalledWith({
      storages: ["shadercache", "serviceworkers", "cachestorage"],
    });

    for (const name of CACHE_DIR_NAMES) {
      mkdirSync(path.join(h.userDataDir, name), { recursive: true });
    }
    writeFileSync(path.join(h.userDataDir, "Cache", "a.bin"), Buffer.alloc(1024));
    mkdirSync(path.join(h.userDataDir, "Projects"), { recursive: true });
    writeFileSync(path.join(h.userDataDir, "Projects", "ignored.bin"), Buffer.alloc(4096));

    const mbInfo = await h.handles.get("catcut:get-app-cache-info")!(TRUSTED_EVENT);
    expect(mbInfo).toEqual({ bytes: 1024, formattedSize: "0.00 MB" });

    const twoGb = 2 * 1024 * 1024 * 1024;
    const fakeFs: AppIpcFsLike = {
      existsSync: (p: unknown) => path.basename(String(p)) === "GPUCache",
      mkdirSync: vi.fn() as unknown as AppIpcFsLike["mkdirSync"],
      readdirSync: (() => [
        { name: "huge.cache", isDirectory: () => false },
      ]) as unknown as AppIpcFsLike["readdirSync"],
      statSync: (() => ({ size: twoGb })) as unknown as AppIpcFsLike["statSync"],
    };
    const gbHarness = createHarness({ fs: fakeFs });
    expect(await gbHarness.handles.get("fox:get-app-cache-info")!(TRUSTED_EVENT)).toEqual({
      bytes: twoGb,
      formattedSize: "2.00 GB",
    });
  });
});
