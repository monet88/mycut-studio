import type { ContextBridge } from "electron";
import type { CatCutBridge } from "../shared/contracts";
import { PRELOAD_GLOBALS } from "../shared/contracts/ipc/channels";
import { createAppApi, type PreloadWebUtils } from "./api/app";
import { createUpdaterApi } from "./api/updater";
import { createWindowApi, type PreloadIpcRenderer, type WindowBridgeApi } from "./api/window";

export interface PreloadBridgeDeps {
  ipcRenderer: PreloadIpcRenderer;
  webUtils: PreloadWebUtils;
}

export interface ExposePreloadBridgeDeps extends PreloadBridgeDeps {
  contextBridge: Pick<ContextBridge, "exposeInMainWorld">;
}

export function createCatCutBridge(deps: PreloadBridgeDeps): {
  windowApi: WindowBridgeApi;
  bridge: CatCutBridge;
  electronAPI: CatCutBridge;
} {
  const windowApi = createWindowApi(deps.ipcRenderer);
  const appApi = createAppApi(deps.ipcRenderer, deps.webUtils);
  const updaterApi = createUpdaterApi(deps.ipcRenderer);
  const bridge: CatCutBridge = {
    ...appApi,
    ...updaterApi,
    ...windowApi,
  };
  const electronAPI: CatCutBridge = {
    ...windowApi,
    ...bridge,
  };
  return { windowApi, bridge, electronAPI };
}

export function exposeCatCutBridge(deps: ExposePreloadBridgeDeps): void {
  const { bridge, electronAPI } = createCatCutBridge(deps);
  for (const name of PRELOAD_GLOBALS) {
    deps.contextBridge.exposeInMainWorld(name, name === "electronAPI" ? electronAPI : bridge);
  }
}
