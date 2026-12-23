import type { CatCutBridge } from "../shared/contracts";

export type {
  AppCacheInfo,
  AppInfo,
  AppVersion,
  CatCutBridge,
  ClearAppCacheResult,
  HotUpdateResult,
  OpenFilesFilter,
  OpenFilesOptions,
  OpenFolderOptions,
  UpdateCheckResult,
  UpdateManifest,
  UpdateProgressEvent,
} from "../shared/contracts";

declare global {
  interface Window {
    catcut: CatCutBridge;
    catcutStudio: CatCutBridge;
    foxStudio: CatCutBridge;
    electronAPI: CatCutBridge;
  }
}

export {};
