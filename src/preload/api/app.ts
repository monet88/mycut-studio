import type { WebUtils } from "electron";
import type { CatCutBridge } from "../../shared/contracts";
import { CATCUT_IPC_CHANNELS } from "../../shared/contracts/ipc/channels";
import type { PreloadIpcRenderer } from "./window";

export type PreloadWebUtils = Pick<WebUtils, "getPathForFile">;

export type AppBridgeApi = Pick<
  CatCutBridge,
  | "isElectron"
  | "getPathForFile"
  | "getAppInfo"
  | "openFileDialog"
  | "openFolderDialog"
  | "showItemInFolder"
  | "openExternal"
  | "clearAppCache"
  | "getAppCacheInfo"
  | "notifyUiReady"
>;

export function createAppApi(ipcRenderer: PreloadIpcRenderer, webUtils: PreloadWebUtils): AppBridgeApi {
  return {
    isElectron: true,
    getPathForFile: (file) => {
      try {
        return webUtils.getPathForFile(file) || "";
      } catch {
        return "";
      }
    },
    getAppInfo: () => ipcRenderer.invoke(CATCUT_IPC_CHANNELS.GET_APP_INFO),
    openFileDialog: (options) => ipcRenderer.invoke(CATCUT_IPC_CHANNELS.OPEN_FILES, options),
    openFolderDialog: (options) => ipcRenderer.invoke(CATCUT_IPC_CHANNELS.OPEN_FOLDER, options),
    showItemInFolder: (targetPath) => ipcRenderer.invoke(CATCUT_IPC_CHANNELS.SHOW_IN_FOLDER, targetPath),
    openExternal: (url) => ipcRenderer.invoke(CATCUT_IPC_CHANNELS.OPEN_EXTERNAL, url),
    clearAppCache: () => ipcRenderer.invoke(CATCUT_IPC_CHANNELS.CLEAR_APP_CACHE),
    getAppCacheInfo: () => ipcRenderer.invoke(CATCUT_IPC_CHANNELS.GET_APP_CACHE_INFO),
    notifyUiReady: () => ipcRenderer.send(CATCUT_IPC_CHANNELS.UI_READY),
  };
}
