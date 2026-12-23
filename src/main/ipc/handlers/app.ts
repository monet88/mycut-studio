import nodeFs from "node:fs";
import path from "node:path";
import {
  CATCUT_IPC_CHANNELS,
  FOX_IPC_CHANNELS,
  OpenExternalUrlSchema,
  OpenFilesArgsSchema,
  OpenFolderArgsSchema,
  ShowInFolderPathSchema,
  type AppCacheInfo,
  type AppInfo,
  type ClearAppCacheResult,
  type OpenFilesFilter,
} from "../../../shared/contracts";
import { APP_NAME } from "../../paths";
import { assertTrustedIpcSender, type IpcSenderEventLike } from "../origin-guard";

export const DEFAULT_MEDIA_FILTERS: OpenFilesFilter[] = [
  {
    name: "Media",
    extensions: [
      "mp4",
      "mov",
      "mkv",
      "webm",
      "avi",
      "flv",
      "wmv",
      "m4v",
      "ts",
      "mp3",
      "wav",
      "aac",
      "flac",
      "ogg",
      "m4a",
      "jpg",
      "jpeg",
      "png",
      "gif",
      "webp",
    ],
  },
  { name: "All files", extensions: ["*"] },
];

export const CACHE_DIR_NAMES = [
  "Cache",
  "Code Cache",
  "DawnGraphiteCache",
  "DawnWebGPUCache",
  "GPUCache",
  "Session Storage",
  "VideoDecodeStats",
] as const;

export type AppClearStorageType =
  | "cookies"
  | "filesystem"
  | "indexdb"
  | "localstorage"
  | "shadercache"
  | "serviceworkers"
  | "cachestorage";

export interface AppIpcWindowLike {
  webContents?: {
    session?: {
      clearCache(): Promise<void>;
      clearCodeCaches(options: Record<string, unknown>): Promise<void>;
      clearStorageData(options: { storages: AppClearStorageType[] }): Promise<void>;
    };
  };
}

export interface OpenDialogOptionsLike {
  title?: string;
  defaultPath?: string;
  properties?: Array<"openFile" | "multiSelections" | "openDirectory" | "createDirectory">;
  filters?: OpenFilesFilter[];
}

export interface OpenDialogResultLike {
  canceled: boolean;
  filePaths: string[];
}

export interface AppIpcDialogLike<TWindow extends AppIpcWindowLike = AppIpcWindowLike> {
  showOpenDialog(window: TWindow, options: OpenDialogOptionsLike): Promise<OpenDialogResultLike>;
  showOpenDialog(options: OpenDialogOptionsLike): Promise<OpenDialogResultLike>;
}

export interface AppIpcFsLike {
  existsSync: typeof nodeFs.existsSync;
  mkdirSync: typeof nodeFs.mkdirSync;
  readdirSync: typeof nodeFs.readdirSync;
  statSync: typeof nodeFs.statSync;
}

export interface RegisterAppHandlersDeps<TWindow extends AppIpcWindowLike = AppIpcWindowLike> {
  ipcMain: {
    handle(channel: string, listener: (event: IpcSenderEventLike, ...args: unknown[]) => unknown): void;
  };
  app: {
    getVersion(): string;
    getPath(name: "userData" | "home" | "appData"): string;
  };
  BrowserWindow: {
    fromWebContents(webContents: unknown): TWindow | null;
  };
  dialog: AppIpcDialogLike<TWindow>;
  shell: {
    showItemInFolder(fullPath: string): void;
    openPath(folderPath: string): Promise<string>;
    openExternal(url: string): Promise<void>;
  };
  getMainWindow: () => TWindow | null;
  getTrustedOrigin: () => string | null;
  getBackendPort: () => number;
  paths: {
    resourcesDir: string;
  };
  isPackaged: boolean;
  platform: NodeJS.Platform;
  logger: {
    log: (...args: unknown[]) => void;
  };
  fs?: AppIpcFsLike;
  env?: NodeJS.ProcessEnv;
}

interface GlobalWithApprovedDirs {
  __catcutApprovedExportDirs?: Set<string>;
}

function getDirectorySize(dirPath: string, fs: AppIpcFsLike): number {
  let total = 0;
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        total += getDirectorySize(fullPath, fs);
      } else {
        try {
          total += fs.statSync(fullPath).size;
        } catch {
          // Skip files removed or locked while measuring cache usage.
        }
      }
    }
  } catch {
    // Skip unreadable cache directories.
  }
  return total;
}

export function registerAppIpcHandlers<TWindow extends AppIpcWindowLike = AppIpcWindowLike>(
  deps: RegisterAppHandlersDeps<TWindow>,
): void {
  const { ipcMain, app, BrowserWindow, dialog, shell, getMainWindow, getTrustedOrigin, getBackendPort, paths, logger } = deps;
  const fs = deps.fs ?? nodeFs;
  const env = deps.env ?? process.env;

  const getAppInfo = (event: IpcSenderEventLike): AppInfo => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    return {
      name: APP_NAME,
      version: app.getVersion(),
      port: getBackendPort(),
      userData: app.getPath("userData"),
      resourcesDir: paths.resourcesDir,
      isPackaged: deps.isPackaged,
      platform: deps.platform,
    };
  };
  ipcMain.handle(CATCUT_IPC_CHANNELS.GET_APP_INFO, getAppInfo);
  ipcMain.handle(FOX_IPC_CHANNELS.GET_APP_INFO, getAppInfo);

  const openFiles = async (event: IpcSenderEventLike, rawOptions?: unknown): Promise<string[]> => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    const options = OpenFilesArgsSchema.parse(rawOptions === null ? undefined : rawOptions);
    const owner = BrowserWindow.fromWebContents(event.sender) ?? undefined;
    const dialogOptions: OpenDialogOptionsLike = {
      title: options?.title,
      properties: options?.multi === false ? ["openFile"] : ["openFile", "multiSelections"],
      filters: options?.filters ?? DEFAULT_MEDIA_FILTERS,
    };
    const result = owner
      ? await dialog.showOpenDialog(owner, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);
    return result.canceled ? [] : result.filePaths;
  };
  ipcMain.handle(CATCUT_IPC_CHANNELS.OPEN_FILES, openFiles);
  ipcMain.handle(FOX_IPC_CHANNELS.OPEN_FILES, openFiles);

  const openFolder = async (event: IpcSenderEventLike, rawOptions?: unknown): Promise<string | null> => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    const options = OpenFolderArgsSchema.parse(rawOptions === null ? undefined : rawOptions);
    const owner = BrowserWindow.fromWebContents(event.sender) ?? undefined;

    let defaultPath: string;
    if (options?.defaultPath && options.defaultPath.trim()) {
      defaultPath = path.resolve(options.defaultPath.trim());
    } else {
      const localAppData =
        env.LOCALAPPDATA ||
        (deps.platform === "win32"
          ? path.join(app.getPath("home"), "AppData", "Local")
          : app.getPath("appData"));
      defaultPath = path.join(localAppData, APP_NAME, "Videos");
    }

    try {
      if (defaultPath && !fs.existsSync(defaultPath)) {
        fs.mkdirSync(defaultPath, { recursive: true });
      }
    } catch {
      // Ignore folder creation failures; dialog falls back gracefully.
    }
    if (defaultPath && deps.platform === "win32") {
      defaultPath = defaultPath.replace(/\//g, "\\");
    }

    const dialogOptions: OpenDialogOptionsLike = {
      title: options?.title || "Select Folder",
      defaultPath,
      properties: ["openDirectory", "createDirectory"],
    };
    const result = owner
      ? await dialog.showOpenDialog(owner, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);

    if (!result.canceled && result.filePaths[0]) {
      const selected = path.resolve(result.filePaths[0]);
      // Keep inprocess compatibility until Phase 2 replaces global export-dir allowlisting.
      const g = globalThis as GlobalWithApprovedDirs;
      g.__catcutApprovedExportDirs ||= new Set();
      g.__catcutApprovedExportDirs.add(selected);
      return result.filePaths[0];
    }
    return null;
  };
  ipcMain.handle(CATCUT_IPC_CHANNELS.OPEN_FOLDER, openFolder);
  ipcMain.handle(FOX_IPC_CHANNELS.OPEN_FOLDER, openFolder);

  const showInFolder = (event: IpcSenderEventLike, rawPath?: unknown): void => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    const parsed = ShowInFolderPathSchema.safeParse(rawPath);
    if (!parsed.success || !path.isAbsolute(parsed.data)) return;

    const target = parsed.data;
    if (fs.existsSync(target)) {
      shell.showItemInFolder(target);
      return;
    }
    const parent = path.dirname(target);
    if (fs.existsSync(parent)) {
      void shell.openPath(parent);
    }
  };
  ipcMain.handle(CATCUT_IPC_CHANNELS.SHOW_IN_FOLDER, showInFolder);
  ipcMain.handle(FOX_IPC_CHANNELS.SHOW_IN_FOLDER, showInFolder);

  const openExternal = async (event: IpcSenderEventLike, rawUrl?: unknown): Promise<boolean> => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    const parsed = OpenExternalUrlSchema.safeParse(rawUrl);
    if (!parsed.success) return false;
    await shell.openExternal(parsed.data);
    return true;
  };
  ipcMain.handle(CATCUT_IPC_CHANNELS.OPEN_EXTERNAL, openExternal);
  ipcMain.handle(FOX_IPC_CHANNELS.OPEN_EXTERNAL, openExternal);

  const clearAppCache = async (event: IpcSenderEventLike): Promise<ClearAppCacheResult> => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    const targetSession = getMainWindow()?.webContents?.session;
    if (targetSession) {
      try {
        await targetSession.clearCache();
        await targetSession.clearCodeCaches({});
        await targetSession.clearStorageData({
          storages: ["shadercache", "serviceworkers", "cachestorage"],
        });
      } catch (err) {
        logger.log("[cache]", "Error clearing session cache:", err);
      }
    }
    return { success: true };
  };
  ipcMain.handle(CATCUT_IPC_CHANNELS.CLEAR_APP_CACHE, clearAppCache);
  ipcMain.handle(FOX_IPC_CHANNELS.CLEAR_APP_CACHE, clearAppCache);

  const getAppCacheInfo = (event: IpcSenderEventLike): AppCacheInfo => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    const userDataDir = app.getPath("userData");
    let bytes = 0;
    for (const dirName of CACHE_DIR_NAMES) {
      const target = path.join(userDataDir, dirName);
      if (fs.existsSync(target)) {
        bytes += getDirectorySize(target, fs);
      }
    }
    const mb = bytes / (1024 * 1024);
    const formattedSize = mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${mb.toFixed(2)} MB`;
    return { bytes, formattedSize };
  };
  ipcMain.handle(CATCUT_IPC_CHANNELS.GET_APP_CACHE_INFO, getAppCacheInfo);
  ipcMain.handle(FOX_IPC_CHANNELS.GET_APP_CACHE_INFO, getAppCacheInfo);
}
