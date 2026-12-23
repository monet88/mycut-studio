import { CATCUT_IPC_CHANNELS, FOX_IPC_CHANNELS } from "../../../shared/contracts";
import { assertTrustedIpcSender, type IpcSenderEventLike } from "../origin-guard";

export interface WindowControlTarget {
  minimize(): void;
  maximize(): void;
  unmaximize(): void;
  close(): void;
  isMaximized(): boolean;
}

export interface WindowIpcMainLike {
  handle(channel: string, listener: (event: IpcSenderEventLike, ...args: unknown[]) => unknown): void;
}

export interface RegisterWindowHandlersDeps {
  ipcMain: WindowIpcMainLike;
  BrowserWindow: {
    fromWebContents(webContents: unknown): WindowControlTarget | null;
  };
  getTrustedOrigin: () => string | null;
}

export function registerWindowIpcHandlers(deps: RegisterWindowHandlersDeps): void {
  const { ipcMain, BrowserWindow, getTrustedOrigin } = deps;

  const minimize = (event: IpcSenderEventLike): void => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    BrowserWindow.fromWebContents(event.sender)?.minimize();
  };
  ipcMain.handle(CATCUT_IPC_CHANNELS.WINDOW_MINIMIZE, minimize);
  ipcMain.handle(FOX_IPC_CHANNELS.WINDOW_MINIMIZE, minimize);

  const maximize = (event: IpcSenderEventLike): boolean => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return false;
    if (win.isMaximized()) {
      win.unmaximize();
      return false;
    }
    win.maximize();
    return true;
  };
  ipcMain.handle(CATCUT_IPC_CHANNELS.WINDOW_MAXIMIZE, maximize);
  ipcMain.handle(FOX_IPC_CHANNELS.WINDOW_MAXIMIZE, maximize);

  const close = (event: IpcSenderEventLike): void => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    BrowserWindow.fromWebContents(event.sender)?.close();
  };
  ipcMain.handle(CATCUT_IPC_CHANNELS.WINDOW_CLOSE, close);
  ipcMain.handle(FOX_IPC_CHANNELS.WINDOW_CLOSE, close);

  const isMaximized = (event: IpcSenderEventLike): boolean => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    return BrowserWindow.fromWebContents(event.sender)?.isMaximized() ?? false;
  };
  ipcMain.handle(CATCUT_IPC_CHANNELS.WINDOW_IS_MAXIMIZED, isMaximized);
  ipcMain.handle(FOX_IPC_CHANNELS.WINDOW_IS_MAXIMIZED, isMaximized);
}
