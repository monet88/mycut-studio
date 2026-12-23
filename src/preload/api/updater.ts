import type { CatCutBridge, UpdateProgressEvent } from "../../shared/contracts";
import { UPDATE_IPC_CHANNELS } from "../../shared/contracts/ipc/channels";
import type { PreloadIpcListener, PreloadIpcRenderer } from "./window";

export type UpdaterBridgeApi = Pick<
  CatCutBridge,
  | "getAppVersion"
  | "checkForUpdates"
  | "startHotUpdate"
  | "relaunchApp"
  | "markBootVerified"
  | "onUpdateProgress"
>;

export function createUpdaterApi(ipcRenderer: PreloadIpcRenderer): UpdaterBridgeApi {
  return {
    getAppVersion: () => ipcRenderer.invoke(UPDATE_IPC_CHANNELS.GET_VERSION),
    checkForUpdates: () => ipcRenderer.invoke(UPDATE_IPC_CHANNELS.CHECK),
    startHotUpdate: () => ipcRenderer.invoke(UPDATE_IPC_CHANNELS.START),
    relaunchApp: () => ipcRenderer.invoke(UPDATE_IPC_CHANNELS.RELAUNCH),
    markBootVerified: () => ipcRenderer.send(UPDATE_IPC_CHANNELS.BOOT_VERIFIED),
    onUpdateProgress: (callback) => {
      const listener: PreloadIpcListener = (_event, progress) => {
        callback(progress as UpdateProgressEvent);
      };
      ipcRenderer.on(UPDATE_IPC_CHANNELS.PROGRESS, listener);
      return () => {
        ipcRenderer.removeListener(UPDATE_IPC_CHANNELS.PROGRESS, listener);
      };
    },
  };
}
