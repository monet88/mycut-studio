import nodeFs from "node:fs";
import path from "node:path";

export const WEB_STORAGE_DIRS = [
  "IndexedDB",
  "Local Storage",
  "Session Storage",
  "WebStorage",
] as const;

export const PROTECTED_ROOT_DIRS = new Set(["Apps", "User Data", "Videos", "Audio", "Audios"]);

const SESSION_STORAGE_TYPES = [
  "indexdb",
  "localstorage",
  "serviceworkers",
  "cachestorage",
] as const;

export interface PostLoadCleanupOptions {
  catcutRootDir: string;
  userDataDir: string;
  env?: NodeJS.ProcessEnv;
  fs?: Pick<typeof nodeFs, "existsSync" | "readdirSync" | "rmSync">;
}

export interface PostLoadCleanupResult {
  removedStorageDirs: string[];
  removedSiblingDirs: string[];
  siblingPurgeEnabled: boolean;
}

export type SessionStorageType =
  | "cookies"
  | "filesystem"
  | "indexdb"
  | "localstorage"
  | "shadercache"
  | "serviceworkers"
  | "cachestorage";

export interface SessionStorageTarget {
  clearStorageData(options: { storages: SessionStorageType[] }): Promise<void>;
}

export function runPostLoadCleanup(options: PostLoadCleanupOptions): PostLoadCleanupResult {
  const env = options.env ?? process.env;
  const fs = options.fs ?? nodeFs;
  const siblingPurgeEnabled = env.CATCUT_LEGACY_PURGE_SIBLINGS === "1";
  const removedStorageDirs: string[] = [];
  const removedSiblingDirs: string[] = [];

  for (const dirName of WEB_STORAGE_DIRS) {
    const target = path.join(options.userDataDir, dirName);
    try {
      if (fs.existsSync(target)) {
        fs.rmSync(target, { recursive: true, force: true });
        removedStorageDirs.push(dirName);
      }
    } catch {
      // Ignore locked or inaccessible Chromium storage directories.
    }
  }

  // Sibling deletion under <LOCALAPPDATA>/CatCut/ is destructive, so keep it opt-in only.
  if (siblingPurgeEnabled) {
    try {
      for (const entry of fs.readdirSync(options.catcutRootDir)) {
        if (PROTECTED_ROOT_DIRS.has(entry)) continue;
        try {
          fs.rmSync(path.join(options.catcutRootDir, entry), { recursive: true, force: true });
          removedSiblingDirs.push(entry);
        } catch {
          // Ignore locked sibling directories during best-effort purge.
        }
      }
    } catch {
      // Ignore missing or unreadable root directory.
    }
  }

  return { removedStorageDirs, removedSiblingDirs, siblingPurgeEnabled };
}

export function schedulePostLoadCleanup(
  options: PostLoadCleanupOptions,
  delayMs = 3500,
): ReturnType<typeof setTimeout> {
  const timer = setTimeout(() => {
    runPostLoadCleanup(options);
  }, delayMs);
  timer.unref?.();
  return timer;
}

export function scheduleSessionStorageCleanup(
  session: SessionStorageTarget,
  delayMs = 4000,
): ReturnType<typeof setTimeout> {
  const timer = setTimeout(() => {
    try {
      Promise.resolve(
        session.clearStorageData({ storages: [...SESSION_STORAGE_TYPES] }),
      ).catch(() => {});
    } catch {
      // Ignore cleanup errors during or after session teardown.
    }
  }, delayMs);
  timer.unref?.();
  return timer;
}
