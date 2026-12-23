export interface CatCutAppInfo {
  name: string;
  version: string;
  port: number;
  userData: string;
  resourcesDir: string;
  isPackaged: boolean;
  platform: string;
}

export interface OpenFileDialogFilter {
  name: string;
  extensions: string[];
}

export interface OpenFileDialogOptions {
  title?: string;
  multi?: boolean;
  filters?: OpenFileDialogFilter[];
}

export interface OpenFolderDialogOptions {
  title?: string;
  defaultPath?: string;
}

export interface UpdateCheckResult {
  hasUpdate: boolean;
  currentVersion: string;
  requiresFullInstaller: boolean;
  manifest: Record<string, unknown> | null;
}

export interface UpdateProgressEvent {
  status: string;
  percent: number;
  downloadedBytes?: number;
  totalBytes?: number;
  message?: string;
}

export interface CatCutBridge {
  readonly isElectron: true;
  getPathForFile(file: File): string;
  getAppInfo(): Promise<CatCutAppInfo>;
  openFileDialog(options?: OpenFileDialogOptions): Promise<string[]>;
  openFolderDialog(options?: OpenFolderDialogOptions): Promise<string | null>;
  showItemInFolder(targetPath: string): Promise<void>;
  openExternal(url: string): Promise<boolean>;
  clearAppCache(): Promise<{ success: boolean }>;
  getAppCacheInfo(): Promise<{ bytes: number; formattedSize: string }>;
  getAppVersion(): Promise<{ currentVersion: string; factoryVersion: string }>;
  checkForUpdates(): Promise<UpdateCheckResult>;
  startHotUpdate(): Promise<{ success: boolean; error?: string }>;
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
