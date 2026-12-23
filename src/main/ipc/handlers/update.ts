import {
  UPDATE_IPC_CHANNELS,
  type AppVersion,
  type HotUpdateResult,
  type UpdateCheckResult,
} from "../../../shared/contracts";
import type { UpdaterWindowLike } from "../../updater";
import { assertTrustedIpcSender, isTrustedOrigin, type IpcSenderEventLike } from "../origin-guard";

export interface UpdaterIpcTarget {
  checkForUpdates(currentVersion: string, backendPort: number): Promise<UpdateCheckResult>;
  performHotUpdate(
    targetWindow: UpdaterWindowLike | null,
    currentVersion: string,
    backendPort: number,
  ): Promise<HotUpdateResult>;
  markBootVerified(): void;
  relaunchApp(): void;
}

export interface RegisterUpdateHandlersDeps {
  ipcMain: {
    handle(channel: string, listener: (event: IpcSenderEventLike, ...args: unknown[]) => unknown): void;
    on(channel: string, listener: (event: IpcSenderEventLike, ...args: unknown[]) => void): void;
  };
  getMainWindow: () => UpdaterWindowLike | null;
  getTrustedOrigin: () => string | null;
  getBackendPort: () => number;
  currentVersion: string;
  factoryVersion: string;
  updater: UpdaterIpcTarget;
}

export function registerUpdateIpcHandlers(deps: RegisterUpdateHandlersDeps): void {
  const { ipcMain, getMainWindow, getTrustedOrigin, getBackendPort, currentVersion, factoryVersion, updater } = deps;

  ipcMain.handle(UPDATE_IPC_CHANNELS.GET_VERSION, (event: IpcSenderEventLike): AppVersion => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    return { currentVersion, factoryVersion };
  });

  ipcMain.handle(UPDATE_IPC_CHANNELS.CHECK, async (event: IpcSenderEventLike): Promise<UpdateCheckResult> => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    return updater.checkForUpdates(currentVersion, getBackendPort());
  });

  ipcMain.handle(UPDATE_IPC_CHANNELS.START, async (event: IpcSenderEventLike): Promise<HotUpdateResult> => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    return updater.performHotUpdate(getMainWindow(), currentVersion, getBackendPort());
  });

  ipcMain.on(UPDATE_IPC_CHANNELS.BOOT_VERIFIED, (event: IpcSenderEventLike): void => {
    const senderUrl = event.senderFrame?.url || "";
    if (isTrustedOrigin(senderUrl, getTrustedOrigin())) {
      updater.markBootVerified();
    }
  });

  ipcMain.handle(UPDATE_IPC_CHANNELS.RELAUNCH, (event: IpcSenderEventLike): void => {
    assertTrustedIpcSender(event, getTrustedOrigin());
    updater.relaunchApp();
  });
}
