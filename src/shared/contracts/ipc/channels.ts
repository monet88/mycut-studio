export const PRELOAD_GLOBALS = ["catcut", "catcutStudio", "foxStudio", "electronAPI"] as const;
export type PreloadGlobalName = (typeof PRELOAD_GLOBALS)[number];

export const CATCUT_IPC_CHANNELS = {
  CLEAR_APP_CACHE: "catcut:clear-app-cache",
  GET_APP_CACHE_INFO: "catcut:get-app-cache-info",
  GET_APP_INFO: "catcut:get-app-info",
  OPEN_EXTERNAL: "catcut:open-external",
  OPEN_FILES: "catcut:open-files",
  OPEN_FOLDER: "catcut:open-folder",
  SHOW_IN_FOLDER: "catcut:show-in-folder",
  UI_READY: "catcut:ui-ready",
  WINDOW_CLOSE: "catcut:window-close",
  WINDOW_IS_MAXIMIZED: "catcut:window-is-maximized",
  WINDOW_MAXIMIZE: "catcut:window-maximize",
  WINDOW_MAXIMIZED_CHANGED: "catcut:window-maximized-changed",
  WINDOW_MINIMIZE: "catcut:window-minimize",
} as const;

export const FOX_IPC_CHANNELS = {
  CLEAR_APP_CACHE: "fox:clear-app-cache",
  GET_APP_CACHE_INFO: "fox:get-app-cache-info",
  GET_APP_INFO: "fox:get-app-info",
  OPEN_EXTERNAL: "fox:open-external",
  OPEN_FILES: "fox:open-files",
  OPEN_FOLDER: "fox:open-folder",
  SHOW_IN_FOLDER: "fox:show-in-folder",
  WINDOW_CLOSE: "fox:window-close",
  WINDOW_IS_MAXIMIZED: "fox:window-is-maximized",
  WINDOW_MAXIMIZE: "fox:window-maximize",
  WINDOW_MINIMIZE: "fox:window-minimize",
} as const;

export const UPDATE_IPC_CHANNELS = {
  BOOT_VERIFIED: "update:boot-verified",
  CHECK: "update:check",
  GET_VERSION: "update:get-version",
  PROGRESS: "update:progress",
  RELAUNCH: "update:relaunch",
  START: "update:start",
} as const;

export const PRELOAD_BRIDGE_MEMBERS = [
  "isElectron",
  "getPathForFile",
  "getAppInfo",
  "openFileDialog",
  "openFolderDialog",
  "showItemInFolder",
  "openExternal",
  "clearAppCache",
  "getAppCacheInfo",
  "getAppVersion",
  "checkForUpdates",
  "startHotUpdate",
  "relaunchApp",
  "markBootVerified",
  "notifyUiReady",
  "onUpdateProgress",
  "minimize",
  "maximize",
  "close",
  "isMaximized",
  "onMaximizedChange",
] as const;
export type PreloadBridgeMember = (typeof PRELOAD_BRIDGE_MEMBERS)[number];

export const MAIN_IPC_HANDLE_CHANNELS = [
  CATCUT_IPC_CHANNELS.CLEAR_APP_CACHE,
  CATCUT_IPC_CHANNELS.GET_APP_CACHE_INFO,
  CATCUT_IPC_CHANNELS.GET_APP_INFO,
  CATCUT_IPC_CHANNELS.OPEN_EXTERNAL,
  CATCUT_IPC_CHANNELS.OPEN_FILES,
  CATCUT_IPC_CHANNELS.OPEN_FOLDER,
  CATCUT_IPC_CHANNELS.SHOW_IN_FOLDER,
  CATCUT_IPC_CHANNELS.WINDOW_CLOSE,
  CATCUT_IPC_CHANNELS.WINDOW_IS_MAXIMIZED,
  CATCUT_IPC_CHANNELS.WINDOW_MAXIMIZE,
  CATCUT_IPC_CHANNELS.WINDOW_MINIMIZE,
  FOX_IPC_CHANNELS.CLEAR_APP_CACHE,
  FOX_IPC_CHANNELS.GET_APP_CACHE_INFO,
  FOX_IPC_CHANNELS.GET_APP_INFO,
  FOX_IPC_CHANNELS.OPEN_EXTERNAL,
  FOX_IPC_CHANNELS.OPEN_FILES,
  FOX_IPC_CHANNELS.OPEN_FOLDER,
  FOX_IPC_CHANNELS.SHOW_IN_FOLDER,
  FOX_IPC_CHANNELS.WINDOW_CLOSE,
  FOX_IPC_CHANNELS.WINDOW_IS_MAXIMIZED,
  FOX_IPC_CHANNELS.WINDOW_MAXIMIZE,
  FOX_IPC_CHANNELS.WINDOW_MINIMIZE,
  UPDATE_IPC_CHANNELS.CHECK,
  UPDATE_IPC_CHANNELS.GET_VERSION,
  UPDATE_IPC_CHANNELS.RELAUNCH,
  UPDATE_IPC_CHANNELS.START,
] as const;

export const MAIN_IPC_ON_CHANNELS = [UPDATE_IPC_CHANNELS.BOOT_VERIFIED] as const;

export const MAIN_WEBCONTENTS_SEND_CHANNELS = [
  CATCUT_IPC_CHANNELS.WINDOW_MAXIMIZED_CHANGED,
  UPDATE_IPC_CHANNELS.PROGRESS,
] as const;

export const PRELOAD_ONLY_IPC_CHANNELS = [CATCUT_IPC_CHANNELS.UI_READY] as const;

export const ALL_IPC_CHANNELS = [
  ...Object.values(CATCUT_IPC_CHANNELS),
  ...Object.values(FOX_IPC_CHANNELS),
  ...Object.values(UPDATE_IPC_CHANNELS),
] as const;

export type CatCutIpcChannel = (typeof ALL_IPC_CHANNELS)[number];
