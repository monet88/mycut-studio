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

export const ALL_IPC_CHANNELS = [
  ...Object.values(CATCUT_IPC_CHANNELS),
  ...Object.values(FOX_IPC_CHANNELS),
  ...Object.values(UPDATE_IPC_CHANNELS),
] as const;

export type CatCutIpcChannel = (typeof ALL_IPC_CHANNELS)[number];
