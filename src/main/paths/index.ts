import nodeFs from "node:fs";
import path from "node:path";

export const APP_NAME = "CatCut";
export const APP_USER_MODEL_ID = "com.catcut.desktop";
export const DEFAULT_BACKEND_PORT = 6500;
export const BACKEND_PORT_RANGE = 100;
export const BACKEND_READY_TIMEOUT_MS = 45_000;

export interface RuntimePaths {
  appPath: string;
  localAppDataDir: string;
  catcutRootDir: string;
  userDataDir: string;
  appsDir: string;
  videosDir: string;
  audiosDir: string;
  preloadPath: string;
  resourcesDir: string;
  factoryDistDir: string;
  backendEntry: string;
  packageJsonPath: string;
}

export interface ResolveRuntimePathsOptions {
  isPackaged: boolean;
  appPath: string;
  resourcesPath: string;
  mainDir: string;
  homeDir: string;
  appDataDir: string;
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  fs?: Pick<typeof nodeFs, "existsSync">;
}

export function resolveRuntimePaths(options: ResolveRuntimePathsOptions): RuntimePaths {
  const env = options.env ?? process.env;
  const platform = options.platform ?? process.platform;
  const fs = options.fs ?? nodeFs;

  const localAppDataDir =
    env.LOCALAPPDATA ||
    (platform === "win32"
      ? path.join(options.homeDir, "AppData", "Local")
      : options.appDataDir);
  const catcutRootDir = path.join(localAppDataDir, APP_NAME);
  const userDataDir = path.join(catcutRootDir, "User Data");
  const appsDir = path.join(catcutRootDir, "Apps");
  const videosDir = path.join(catcutRootDir, "Videos");
  const audiosDir = path.join(catcutRootDir, "Audios");
  const preloadPath = path.resolve(options.mainDir, "../preload/index.js");

  const stagedRuntimeDir = path.resolve(options.mainDir, "../runtime");
  const resourcesDir = options.isPackaged
    ? options.resourcesPath
    : fs.existsSync(stagedRuntimeDir)
      ? stagedRuntimeDir
      : options.appPath;

  const factoryDistDir = options.isPackaged
    ? path.join(options.appPath, "ui")
    : path.join(resourcesDir, "dist");

  let backendEntry: string;
  if (options.isPackaged) {
    backendEntry = path.join(options.appPath, "backend", "server.cjs");
  } else {
    const distServerEntry = path.join(resourcesDir, "dist-server", "server.cjs");
    backendEntry = fs.existsSync(distServerEntry)
      ? distServerEntry
      : path.join(resourcesDir, "dist", "server.cjs");
  }

  return {
    appPath: options.appPath,
    localAppDataDir,
    catcutRootDir,
    userDataDir,
    appsDir,
    videosDir,
    audiosDir,
    preloadPath,
    resourcesDir,
    factoryDistDir,
    backendEntry,
    packageJsonPath: path.join(options.appPath, "package.json"),
  };
}

export function resolveFactoryVersion(
  packageJsonPath: string,
  isPackaged: boolean,
  env: NodeJS.ProcessEnv = process.env,
  fs: Pick<typeof nodeFs, "existsSync" | "readFileSync"> = nodeFs,
): string {
  const simulated = env.CATCUT_SIMULATE_VERSION?.trim();
  if (!isPackaged && simulated) {
    return simulated;
  }
  try {
    if (fs.existsSync(packageJsonPath)) {
      const parsed = JSON.parse(fs.readFileSync(packageJsonPath, "utf-8")) as { version?: unknown };
      if (typeof parsed.version === "string" && parsed.version.trim()) {
        return parsed.version;
      }
    }
  } catch {
    // Fall back to default version on unreadable or corrupt package.json.
  }
  return "1.0.0";
}

export function resolveAppIconPath(
  paths: Pick<RuntimePaths, "appPath" | "resourcesDir">,
  fs: Pick<typeof nodeFs, "existsSync"> = nodeFs,
): string | undefined {
  return [
    path.join(paths.appPath, "ui", "favicon.ico"),
    path.join(paths.resourcesDir, "dist", "favicon.ico"),
    path.join(paths.resourcesDir, "public", "favicon.ico"),
    path.join(paths.appPath, "build", "icon.ico"),
    path.join(paths.appPath, "public", "favicon.ico"),
  ].find((candidate) => fs.existsSync(candidate));
}

export function ensureCatCutDataDirs(
  paths: Pick<RuntimePaths, "appsDir" | "userDataDir" | "videosDir" | "audiosDir">,
  fs: Pick<typeof nodeFs, "mkdirSync"> = nodeFs,
): void {
  for (const dir of [paths.appsDir, paths.userDataDir, paths.videosDir, paths.audiosDir]) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {
      // Best-effort directory provisioning; startup continues if a folder is inaccessible.
    }
  }
}
