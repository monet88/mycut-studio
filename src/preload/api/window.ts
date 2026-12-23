import type { IpcRenderer } from "electron";
import type { CatCutBridge } from "../../shared/contracts";
import { CATCUT_IPC_CHANNELS } from "../../shared/contracts/ipc/channels";

export type PreloadIpcListener = (event: unknown, payload: unknown) => void;

export interface PreloadIpcRenderer {
  invoke: Pick<IpcRenderer, "invoke">["invoke"];
  send: Pick<IpcRenderer, "send">["send"];
  on(channel: string, listener: PreloadIpcListener): unknown;
  removeListener(channel: string, listener: PreloadIpcListener): unknown;
}

export type WindowBridgeApi = Pick<
  CatCutBridge,
  "minimize" | "maximize" | "close" | "isMaximized" | "onMaximizedChange"
>;

export function createWindowApi(ipcRenderer: PreloadIpcRenderer): WindowBridgeApi {
  return {
    minimize: () => ipcRenderer.invoke(CATCUT_IPC_CHANNELS.WINDOW_MINIMIZE),
    maximize: () => ipcRenderer.invoke(CATCUT_IPC_CHANNELS.WINDOW_MAXIMIZE),
    close: () => ipcRenderer.invoke(CATCUT_IPC_CHANNELS.WINDOW_CLOSE),
    isMaximized: () => ipcRenderer.invoke(CATCUT_IPC_CHANNELS.WINDOW_IS_MAXIMIZED),
    onMaximizedChange: (callback) => {
      const listener: PreloadIpcListener = (_event, isMaximized) => {
        try {
          callback(Boolean(isMaximized));
        } catch {
          // Swallow renderer callback errors to keep IPC event dispatch healthy.
        }
      };
      ipcRenderer.on(CATCUT_IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, listener);
      return () => {
        ipcRenderer.removeListener(CATCUT_IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED, listener);
      };
    },
  };
}
