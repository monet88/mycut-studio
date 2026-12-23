import type {
  AppCacheInfo,
  AppInfo,
  AppVersion,
  ClearAppCacheResult,
  HotUpdateResult,
  OpenFilesFilter,
  OpenFilesOptions,
  OpenFolderOptions,
  UpdateCheckResult,
  UpdateProgressEvent,
} from "../shared/contracts/ipc/schemas";

export type {
  AppCacheInfo,
  AppInfo,
  AppVersion,
  ClearAppCacheResult,
  HotUpdateResult,
  OpenFilesFilter,
  OpenFilesOptions,
  OpenFolderOptions,
  UpdateCheckResult,
  UpdateProgressEvent,
};

export interface CatCutBridge {
  readonly isElectron: true;
  getPathForFile(file: File): string;
  getAppInfo(): Promise<AppInfo>;
  openFileDialog(options?: OpenFilesOptions): Promise<string[]>;
  openFolderDialog(options?: OpenFolderOptions): Promise<string | null>;
  showItemInFolder(targetPath: string): Promise<void>;
  openExternal(url: string): Promise<boolean>;
  clearAppCache(): Promise<ClearAppCacheResult>;
  getAppCacheInfo(): Promise<AppCacheInfo>;
  getAppVersion(): Promise<AppVersion>;
  checkForUpdates(): Promise<UpdateCheckResult>;
  startHotUpdate(): Promise<HotUpdateResult>;
  relaunchApp(): Promise<void>;
  markBootVerified(): void;
  notifyUiReady(): void;
  onUpdateProgress(callback: (progress: UpdateProgressEvent) => void): () => void;
  minimize(): Promise<void>;
  maximize(): Promise<boolean>;
  close(): Promise<void>;
  isMaximized(): Promise<boolean>;
  onMaximizedChange(callback: (isMaximized: boolean) => void): () => void;
}

declare global {
  interface Window {
    catcut: CatCutBridge;
    catcutStudio: CatCutBridge;
    foxStudio: CatCutBridge;
    electronAPI: CatCutBridge;
  }
}

export {};
