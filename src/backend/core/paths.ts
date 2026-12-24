import nodeFs from "node:fs";
import nodeOs from "node:os";
import path from "node:path";

export type PathsFsLike = Pick<
  typeof nodeFs,
  "existsSync" | "readFileSync" | "mkdirSync" | "realpathSync"
>;

export interface BackendPathsOptions {
  env?: NodeJS.ProcessEnv;
  appDataDir?: string;
  resourcesDir?: string;
  activeDistDir?: string;
  cwd?: string;
  baseDir?: string;
  platform?: NodeJS.Platform;
  homedir?: string;
  fs?: PathsFsLike;
}

export interface BackendPaths {
  readonly appDataDir: string;
  readonly userDataDir: string;
  readonly resourcesDir: string;
  readonly serverConfigPath: string;
  readonly installerLanguagePath: string;
  readonly defaultDraftsDir: string;
  readonly defaultVideosDir: string;
  readonly defaultAudiosDir: string;
  readonly defaultMaterialsDir: string;
  readonly defaultVideoRecordDir: string;
  readonly draftsDir: string;
  readonly downloadDir: string;
  readonly audioDraftsDir: string;
  readonly videosDir: string;
  readonly audiosDir: string;
  readonly uploadsDir: string;
  readonly cacheDir: string;
  readonly jobsDir: string;
  readonly publicDir: string;
  readonly brollDir: string;
  readonly modelsDir: string;
  readonly voiceStudioDir: string;
  readonly clonedVoicesDir: string;
  readonly exportReportsDir: string;
  activeDistDir(): string | null;
  knownDraftsDirs(): string[];
  allowedExportRoots(approvedDirs?: Iterable<string>): string[];
  ensureCoreDirs(): void;
}

export function isPathInsideRoot(root: string, target: string): boolean {
  try {
    const resolvedRoot = path.resolve(root);
    const resolvedTarget = path.resolve(target);
    const rel = path.relative(resolvedRoot, resolvedTarget);
    if (!rel) return true;
    return (
      rel !== ".." &&
      !rel.startsWith(`..${path.sep}`) &&
      !rel.startsWith("../") &&
      !rel.startsWith("..\\") &&
      !path.isAbsolute(rel)
    );
  } catch {
    return false;
  }
}

export function isSymlink(
  targetPath: string,
  fsImpl: { lstatSync?: typeof nodeFs.lstatSync } = nodeFs,
): boolean {
  if (typeof fsImpl.lstatSync !== "function") return false;
  try {
    return fsImpl.lstatSync(targetPath).isSymbolicLink();
  } catch {
    return false;
  }
}

export type ContainFsLike = Pick<typeof nodeFs, "existsSync" | "realpathSync"> & {
  lstatSync?: typeof nodeFs.lstatSync;
};

export function resolveCanonicalPath(
  targetPath: string,
  fsImpl: ContainFsLike = nodeFs,
): string | null {
  let current = path.resolve(targetPath);
  const suffixParts: string[] = [];

  while (true) {
    let exists = false;
    if (typeof fsImpl.lstatSync === "function") {
      try {
        fsImpl.lstatSync(current);
        exists = true;
      } catch (err) {
        const code = (err as NodeJS.ErrnoException)?.code;
        if (code !== "ENOENT" && code !== "ENOTDIR") {
          return null;
        }
      }
    } else {
      exists = fsImpl.existsSync(current);
    }

    if (exists) {
      try {
        // Prefer realpathSync.native so Windows 8.3 short paths (e.g. RUNNER~1) canonicalize consistently.
        const realpathFn = fsImpl.realpathSync?.native ?? fsImpl.realpathSync;
        const realExisting = realpathFn(current);
        return suffixParts.length > 0 ? path.join(realExisting, ...suffixParts.reverse()) : realExisting;
      } catch {
        return null;
      }
    }

    const parent = path.dirname(current);
    if (parent === current) return null;
    suffixParts.push(path.basename(current));
    current = parent;
  }
}

export function resolveContainedPath(
  targetPath: string,
  allowedRoots: Iterable<string>,
  fsImpl: ContainFsLike = nodeFs,
): string | null {
  const resolvedTarget = path.resolve(targetPath);
  const realTarget = resolveCanonicalPath(resolvedTarget, fsImpl);
  if (!realTarget) return null;

  const resolvedRoots = Array.from(
    new Set(
      Array.from(allowedRoots)
        .filter((root) => typeof root === "string" && root.trim().length > 0)
        .map((root) => path.resolve(root)),
    ),
  );

  for (const root of resolvedRoots) {
    const realRoot = resolveCanonicalPath(root, fsImpl);
    if (realRoot && isPathInsideRoot(realRoot, realTarget)) {
      return resolvedTarget;
    }
  }
  return null;
}

export function normalizeDraftsDir(rawDir: unknown, fallbackDir: string): string {
  if (typeof rawDir !== "string" || !rawDir.trim()) return fallbackDir;
  const trimmed = rawDir.trim();
  if (/^[a-zA-Z]:[/\\]*$/.test(trimmed)) {
    return path.join(`${trimmed.slice(0, 2)}\\`, "MyCut", "MyCut Projects");
  }
  const resolved = path.resolve(trimmed);
  const normalized = resolved.toLowerCase().replace(/\\/g, "/");
  if (
    normalized.endsWith("/user data/projects") ||
    normalized.endsWith("/mycut/mycut projects") ||
    normalized.endsWith("/mycut projects") ||
    normalized.endsWith("/catcut/catcut projects") ||
    normalized.endsWith("/catcut projects")
  ) {
    return resolved;
  }
  if (normalized.endsWith("/mycut")) {
    return path.join(resolved, "MyCut Projects");
  }
  if (normalized.endsWith("/catcut")) {
    return path.join(resolved, "Catcut Projects");
  }
  return path.join(resolved, "MyCut", "MyCut Projects");
}

export function normalizeAudioDraftsDir(rawDir: unknown, fallbackDir: string): string {
  if (typeof rawDir !== "string" || !rawDir.trim()) return fallbackDir;
  const trimmed = rawDir.trim();
  if (/^[a-zA-Z]:[/\\]*$/.test(trimmed)) {
    return path.join(`${trimmed.slice(0, 2)}\\`, "MyCut", "Audios");
  }
  const resolved = path.resolve(trimmed);
  const normalized = resolved.toLowerCase().replace(/\\/g, "/");
  if (normalized.endsWith("/mycut/audios") || normalized.endsWith("/catcut/audios")) return resolved;
  if (normalized.endsWith("/mycut/audio") || normalized.endsWith("/catcut/audio")) {
    return path.join(path.dirname(resolved), "Audios");
  }
  if (normalized.endsWith("/mycut") || normalized.endsWith("/catcut")) {
    return path.join(resolved, "Audios");
  }
  return path.join(resolved, "MyCut", "Audios");
}

function readRawServerConfig(configPath: string, fsImpl: PathsFsLike): Record<string, unknown> {
  try {
    if (!fsImpl.existsSync(configPath)) return {};
    const parsed = JSON.parse(fsImpl.readFileSync(configPath, "utf-8").replace(/^\uFEFF/, "")) as unknown;
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function createPathResolver(options: BackendPathsOptions = {}): BackendPaths {
  const fsImpl = options.fs ?? nodeFs;
  const getEnv = () => options.env ?? process.env;
  const getPlatform = () => options.platform ?? process.platform;
  const getCwd = () => options.cwd ?? process.cwd();
  const getHomedir = () => options.homedir ?? nodeOs.homedir();
  const getBaseDir = () => options.baseDir ?? path.resolve(__dirname, "..");

  const getLocalAppData = (fallback: string): string => {
    const env = getEnv();
    return (
      env.LOCALAPPDATA ||
      (getPlatform() === "win32" && env.USERPROFILE
        ? path.join(env.USERPROFILE, "AppData", "Local")
        : fallback)
    );
  };

  const getAppDataDir = (): string => {
    if (options.appDataDir) return path.resolve(options.appDataDir);
    const env = getEnv();
    if (env.APP_DATA_DIR) return path.resolve(env.APP_DATA_DIR);
    if (env.ELECTRON_USER_DATA) return path.resolve(env.ELECTRON_USER_DATA);
    const localAppData =
      env.LOCALAPPDATA ||
      (getPlatform() === "win32" && env.USERPROFILE ? path.join(env.USERPROFILE, "AppData", "Local") : "");
    return localAppData ? path.join(localAppData, "MyCut", "User Data") : getCwd();
  };

  const getUserDataDir = (): string => {
    const env = getEnv();
    if (env.ELECTRON_USER_DATA) return path.resolve(env.ELECTRON_USER_DATA);
    return getAppDataDir();
  };

  const getResourcesDir = (): string => {
    if (options.resourcesDir) return path.resolve(options.resourcesDir);
    const env = getEnv();
    if (env.RESOURCES_DIR) return path.resolve(env.RESOURCES_DIR);
    const procResources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
    if (procResources) return path.resolve(procResources);
    const parentDir = getBaseDir();
    if (fsImpl.existsSync(parentDir)) return parentDir;
    return getCwd();
  };

  const getServerConfigPath = (): string => path.join(getAppDataDir(), "server_config.json");
  const getDefaultDraftsDir = (): string =>
    path.join(getLocalAppData(getAppDataDir()), "MyCut", "User Data", "Projects");
  const getDefaultVideosDir = (): string =>
    path.join(getLocalAppData(getAppDataDir()), "MyCut", "Videos");
  const getDefaultAudiosDir = (): string =>
    path.join(getLocalAppData(getAppDataDir()), "MyCut", "Audios");
  const getDefaultMaterialsDir = (): string => {
    if (getPlatform() === "win32") {
      try {
        if (fsImpl.existsSync("D:\\")) return path.resolve("D:\\MyCut\\MyCut Materials");
      } catch {
        // Fall through to appDataDir/uploads.
      }
    }
    return path.join(getAppDataDir(), "uploads");
  };
  const getDefaultVideoRecordDir = (): string => path.join(getAppDataDir(), "User Data", "VideoRecord");

  const getDraftsDir = (): string => {
    const raw = readRawServerConfig(getServerConfigPath(), fsImpl);
    return normalizeDraftsDir(raw.draftsDir, getDefaultDraftsDir());
  };

  const getDownloadDir = (): string => {
    const raw = readRawServerConfig(getServerConfigPath(), fsImpl);
    if (typeof raw.downloadDir === "string" && raw.downloadDir.trim()) {
      return path.resolve(raw.downloadDir.trim());
    }
    return getDefaultVideosDir();
  };

  const getAudioDraftsDir = (): string => {
    const raw = readRawServerConfig(getServerConfigPath(), fsImpl);
    return normalizeAudioDraftsDir(raw.audioDraftsDir, getDefaultAudiosDir());
  };

  const getVoiceStudioDir = (): string => path.join(getAppDataDir(), "voice_studio");

  const paths: BackendPaths = {
    get appDataDir() {
      return getAppDataDir();
    },
    get userDataDir() {
      return getUserDataDir();
    },
    get resourcesDir() {
      return getResourcesDir();
    },
    get serverConfigPath() {
      return getServerConfigPath();
    },
    get installerLanguagePath() {
      return path.join(getAppDataDir(), "installer_language.txt");
    },
    get defaultDraftsDir() {
      return getDefaultDraftsDir();
    },
    get defaultVideosDir() {
      return getDefaultVideosDir();
    },
    get defaultAudiosDir() {
      return getDefaultAudiosDir();
    },
    get defaultMaterialsDir() {
      return getDefaultMaterialsDir();
    },
    get defaultVideoRecordDir() {
      return getDefaultVideoRecordDir();
    },
    get draftsDir() {
      return getDraftsDir();
    },
    get downloadDir() {
      return getDownloadDir();
    },
    get audioDraftsDir() {
      return getAudioDraftsDir();
    },
    get videosDir() {
      return getDefaultVideosDir();
    },
    get audiosDir() {
      return getDefaultAudiosDir();
    },
    get uploadsDir() {
      return path.join(getAppDataDir(), "uploads");
    },
    get cacheDir() {
      return path.join(getAppDataDir(), "Cache");
    },
    get jobsDir() {
      return path.join(getAppDataDir(), "jobs");
    },
    get publicDir() {
      return path.join(getAppDataDir(), "public");
    },
    get brollDir() {
      return path.join(getAppDataDir(), "public", "broll");
    },
    get modelsDir() {
      const rawEnv = getEnv().CATCUT_MODELS_DIR?.trim();
      if (rawEnv) return path.resolve(rawEnv);
      const rawConfig = readRawServerConfig(getServerConfigPath(), fsImpl).modelsDir;
      if (typeof rawConfig === "string" && rawConfig.trim() && path.isAbsolute(rawConfig.trim())) {
        return path.resolve(rawConfig.trim());
      }
      return path.join(getAppDataDir(), "models");
    },
    get voiceStudioDir() {
      return getVoiceStudioDir();
    },
    get clonedVoicesDir() {
      return path.join(getVoiceStudioDir(), "clones");
    },
    get exportReportsDir() {
      return path.join(getAppDataDir(), "export_reports");
    },
    activeDistDir(): string | null {
      const env = getEnv();
      const baseDir = getBaseDir();
      const resourcesDir = getResourcesDir();
      const candidates = [
        options.activeDistDir,
        env.CATCUT_ACTIVE_DIST,
        path.join(resourcesDir, "dist"),
        path.join(baseDir, "ui"),
        path.join(baseDir, "dist"),
        path.join(getCwd(), "dist"),
      ];
      for (const candidate of candidates) {
        if (candidate && fsImpl.existsSync(candidate)) {
          return path.resolve(candidate);
        }
      }
      return null;
    },
    knownDraftsDirs(): string[] {
      const dirs = new Set<string>();
      const addIfExists = (dir: unknown) => {
        if (typeof dir !== "string" || !dir.trim()) return;
        const resolved = path.resolve(dir.trim());
        if (fsImpl.existsSync(resolved)) dirs.add(resolved);
      };
      addIfExists(getDraftsDir());
      addIfExists(getDefaultDraftsDir());
      if (getPlatform() === "win32") {
        for (const drive of ["C", "D", "E", "F", "G"]) {
          addIfExists(`${drive}:\\Catcut\\Catcut Projects`);
        }
      }
      const raw = readRawServerConfig(getServerConfigPath(), fsImpl);
      if (Array.isArray(raw.knownDraftsDirs)) {
        for (const dir of raw.knownDraftsDirs) addIfExists(dir);
      }
      return Array.from(dirs);
    },
    allowedExportRoots(approvedDirs: Iterable<string> = []): string[] {
      const home = getHomedir();
      const raw = readRawServerConfig(getServerConfigPath(), fsImpl);
      const candidates = [
        path.join(home, "Downloads"),
        path.join(home, "Pictures"),
        path.join(home, "Videos"),
        paths.downloadDir,
        paths.defaultVideosDir,
        paths.audioDraftsDir,
        typeof raw.downloadDir === "string" ? raw.downloadDir : undefined,
        ...paths.knownDraftsDirs(),
        ...approvedDirs,
      ];
      return Array.from(
        new Set(
          candidates
            .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
            .map((item) => path.resolve(item.trim())),
        ),
      );
    },
    ensureCoreDirs(): void {
      const coreDirs = [
        getDraftsDir(),
        paths.uploadsDir,
        paths.cacheDir,
        paths.jobsDir,
        paths.publicDir,
        paths.voiceStudioDir,
        paths.clonedVoicesDir,
      ];
      for (const dir of coreDirs) {
        if (!fsImpl.existsSync(dir)) {
          try {
            fsImpl.mkdirSync(dir, { recursive: true });
          } catch {
            // Ignore unwritable directories during startup; routes handle errors on demand.
          }
        }
      }
    },
  };

  return paths;
}
