import type { UpdaterWindowLike } from "../updater";
import { registerAppIpcHandlers, type AppIpcDialogLike, type AppIpcFsLike, type AppIpcWindowLike } from "./handlers/app";
import { registerUpdateIpcHandlers, type UpdaterIpcTarget } from "./handlers/update";
import { registerWindowIpcHandlers, type WindowControlTarget } from "./handlers/window";
import type { IpcSenderEventLike } from "./origin-guard";

export { UNTRUSTED_IPC_ERROR, assertTrustedIpcSender, isTrustedOrigin, type IpcSenderEventLike } from "./origin-guard";
export { CACHE_DIR_NAMES, DEFAULT_MEDIA_FILTERS, type AppIpcFsLike } from "./handlers/app";

export interface MainWindowIpcLike
  extends WindowControlTarget,
    Omit<AppIpcWindowLike, "webContents">,
    Omit<UpdaterWindowLike, "webContents"> {
  webContents: NonNullable<AppIpcWindowLike["webContents"]> & UpdaterWindowLike["webContents"];
}

export interface RegisterIpcHandlersDeps<TWindow extends MainWindowIpcLike = MainWindowIpcLike> {
  ipcMain: {
    handle(channel: string, listener: (event: IpcSenderEventLike, ...args: unknown[]) => unknown): void;
    on(channel: string, listener: (event: IpcSenderEventLike, ...args: unknown[]) => void): void;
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
  currentVersion: string;
  factoryVersion: string;
  updater: UpdaterIpcTarget;
  logger: {
    log: (...args: unknown[]) => void;
  };
  fs?: AppIpcFsLike;
  env?: NodeJS.ProcessEnv;
  onFolderApproved?: (resolvedDir: string) => void;
}

export function registerIpcHandlers<TWindow extends MainWindowIpcLike = MainWindowIpcLike>(
  deps: RegisterIpcHandlersDeps<TWindow>,
): void {
  registerAppIpcHandlers(deps);
  registerWindowIpcHandlers(deps);
  registerUpdateIpcHandlers(deps);
}
