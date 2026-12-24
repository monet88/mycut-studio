import nodeFs from "node:fs";
import path from "node:path";
import { resolveContainedPath, type BackendPaths } from "../core/paths";
import {
  isAllowedServiceUrl,
  resolveExternalEndpoints,
  type ExternalServiceEndpoints,
  type SettingsService,
} from "../core/settings";

export type CatalogSource = "r2" | "disk-cache" | "fallback";

export interface CatalogResult<T> {
  data: T;
  source: CatalogSource;
}

export interface R2Status {
  configured: boolean;
  publicBaseUrl: string | null;
  cachedCatalogs: string[];
  localPublicCacheDir: string;
}

export interface PrefetchResult {
  filePath: string | null;
  fromRemote: boolean;
}

export interface R2CatalogServiceOptions {
  paths: Pick<BackendPaths, "appDataDir" | "cacheDir" | "publicDir" | "resourcesDir" | "activeDistDir" | "serverConfigPath">;
  settings?: Pick<SettingsService, "getExternalEndpoints">;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  fetch?: typeof globalThis.fetch;
  now?: () => number;
  ttlMs?: number;
  timeoutMs?: number;
  fs?: Pick<
    typeof nodeFs,
    "existsSync" | "readFileSync" | "writeFileSync" | "renameSync" | "mkdirSync" | "readdirSync" | "statSync" | "realpathSync"
  > & {
    unlinkSync?: typeof nodeFs.unlinkSync;
  };
}

export interface R2CatalogService {
  getPublicBaseUrl(): string;
  isConfigured(): boolean;
  loadCatalog<T extends object>(name: string, fallback: T, forceRefresh?: boolean): Promise<CatalogResult<T>>;
  prefetchAsset(relPath: string): Promise<PrefetchResult>;
  getStatus(): R2Status;
  listCachedAssets(folder: string): string[];
  readNotificationReadIds(): string[];
  saveNotificationReadIds(ids: string[]): string[];
  getMachineCode(): string;
  clearCache(): void;
  dispose(): void;
}

const DEFAULT_TTL_MS = 300_000;
const DEFAULT_TIMEOUT_MS = 3_500;
const DISABLED_FLAGS = new Set(["off", "disabled", "false", "0"]);

export const DEFAULT_MODELS_CATALOG = {
  models: {
    vieneu: {
      downloadUrl: "",
      sizeLabel: "~525 MB",
    },
    audio8: {
      downloadUrl: "",
      sizeLabel: "~895 MB",
    },
    whisper_small: {
      downloadUrl: "",
      sizeLabel: "~190 MB",
    },
    stt_runtime: {
      downloadUrl: "",
      sizeLabel: "~16.5 MB",
    },
    yt_dlp: {
      downloadUrl: "",
      sizeLabel: "~22 MB",
    },
    python_runtime: {
      downloadUrl: "",
      sizeLabel: "~119 MB",
    },
  },
} as const;

function resolveR2BaseUrl(
  endpoints: Pick<ExternalServiceEndpoints, "r2PublicDomain" | "voicePreviewsCdnUrl">,
  env: NodeJS.ProcessEnv,
): string {
  const rawDomain = String(env.R2_PUBLIC_DOMAIN ?? "").trim();
  if (rawDomain) {
    if (DISABLED_FLAGS.has(rawDomain.toLowerCase())) return "";
    return endpoints.r2PublicDomain && isAllowedServiceUrl(endpoints.r2PublicDomain)
      ? endpoints.r2PublicDomain
      : "";
  }
  const candidate = endpoints.r2PublicDomain || endpoints.voicePreviewsCdnUrl;
  return candidate && isAllowedServiceUrl(candidate) ? candidate : "";
}

function fnv1aMachineCode(seed: string): string {
  let hash = 2_166_136_261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16_777_619);
  }
  return String(1_000 + ((hash >>> 0) % 9_000));
}

export function createR2CatalogService(options: R2CatalogServiceOptions): R2CatalogService {
  const { paths } = options;
  const fsImpl = options.fs ?? nodeFs;
  const getEnv = () => options.env ?? process.env;
  const getCwd = () => options.cwd ?? process.cwd();
  const fetchFn = options.fetch ?? globalThis.fetch;
  const now = options.now ?? Date.now;
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  const catalogCacheDir = () => path.join(paths.cacheDir, "r2-catalog");
  const notificationsReadPath = () => path.join(catalogCacheDir(), "notifications_read.json");
  const memoryCache = new Map<string, { data: unknown; fetchedAt: number; source: CatalogSource; baseUrl: string }>();
  const inflightCatalog = new Map<string, Promise<{ data: unknown; source: CatalogSource }>>();
  const inflightAssets = new Map<string, Promise<string | null>>();
  const activeControllers = new Set<AbortController>();
  const activeTimers = new Set<ReturnType<typeof setTimeout>>();
  let tempSeq = 0;
  let disposed = false;

  const makeTempPath = (filePath: string): string =>
    `${filePath}.tmp.${process.pid}.${now()}.${++tempSeq}`;

  const safeUnlink = (filePath: string): void => {
    try {
      fsImpl.unlinkSync?.(filePath);
    } catch {
      // Ignore cleanup errors for missing or already-removed temp files.
    }
  };

  const staticRoots = (): string[] => {
    const roots = new Set<string>();
    const add = (dir: string | null | undefined) => {
      if (dir) roots.add(path.resolve(dir));
    };
    add(paths.publicDir);
    add(paths.activeDistDir());
    add(path.join(paths.resourcesDir, "dist"));
    add(path.join(paths.resourcesDir, "public"));
    add(path.join(getCwd(), "public"));
    add(path.join(getCwd(), "dist"));
    add(path.join(getCwd(), "r2-assets"));
    return Array.from(roots);
  };

  const readJsonFile = <T>(filePath: string): T | null => {
    try {
      if (!fsImpl.existsSync(filePath)) return null;
      return JSON.parse(fsImpl.readFileSync(filePath, "utf-8")) as T;
    } catch {
      return null;
    }
  };

  const writeAtomicJson = (filePath: string, data: unknown): void => {
    const tmpPath = makeTempPath(filePath);
    try {
      fsImpl.mkdirSync(path.dirname(filePath), { recursive: true });
      fsImpl.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf-8");
      fsImpl.renameSync(tmpPath, filePath);
    } catch (err) {
      safeUnlink(tmpPath);
      throw err;
    }
  };

  const readDiskCatalog = <T>(name: string): T | null =>
    readJsonFile<T>(path.join(catalogCacheDir(), `${name}.json`)) ??
    readJsonFile<T>(path.join(getCwd(), "r2-assets", "catalog", `${name}.json`));

  const getPublicBaseUrl = (): string => {
    const env = getEnv();
    const endpoints = options.settings?.getExternalEndpoints() ?? resolveExternalEndpoints(env);
    return resolveR2BaseUrl(endpoints, env);
  };

  const loadCatalog = async <T extends object>(
    name: string,
    fallback: T,
    forceRefresh = false,
  ): Promise<CatalogResult<T>> => {
    if (disposed) {
      return { data: fallback, source: "fallback" };
    }
    const currentMs = now();
    const baseUrl = getPublicBaseUrl();
    const cached = memoryCache.get(name);
    if (!forceRefresh && cached && cached.baseUrl === baseUrl && currentMs - cached.fetchedAt < ttlMs) {
      return { data: cached.data as T, source: cached.source };
    }

    // ADR 0009: never perform outbound requests when R2 domain is unset or disabled.
    if (!baseUrl) {
      const disk = readDiskCatalog<T>(name);
      const entry = {
        data: disk ?? fallback,
        fetchedAt: currentMs,
        source: (disk ? "disk-cache" : "fallback") as CatalogSource,
        baseUrl,
      };
      memoryCache.set(name, entry);
      return { data: entry.data as T, source: entry.source };
    }

    const existing = inflightCatalog.get(name);
    if (existing) {
      const resolved = await existing;
      return { data: resolved.data as T, source: resolved.source };
    }

    const pending = (async (): Promise<{ data: unknown; source: CatalogSource }> => {
      const controller = new AbortController();
      activeControllers.add(controller);
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      timer.unref?.();
      activeTimers.add(timer);
      try {
        const res = await fetchFn(`${baseUrl}/catalog/${encodeURIComponent(name)}.json`, {
          signal: controller.signal,
          headers: { "Cache-Control": "no-cache" },
        });
        if (res.ok) {
          const json = (await res.json()) as unknown;
          if (json && typeof json === "object") {
            if (disposed || controller.signal.aborted) {
              return { data: fallback, source: "fallback" };
            }
            try {
              writeAtomicJson(path.join(catalogCacheDir(), `${name}.json`), json);
            } catch {
              // Keep in-memory result even if disk cache is unwritable.
            }
            const entry = { data: json, fetchedAt: now(), source: "r2" as const, baseUrl };
            memoryCache.set(name, entry);
            return entry;
          }
        }
      } catch {
        // Fall back to disk cache or bundled defaults on network error or timeout.
      } finally {
        clearTimeout(timer);
        activeTimers.delete(timer);
        activeControllers.delete(controller);
        inflightCatalog.delete(name);
      }

      if (disposed || controller.signal.aborted) {
        return { data: fallback, source: "fallback" };
      }
      const disk = readDiskCatalog<T>(name);
      const entry = {
        data: disk ?? fallback,
        fetchedAt: now(),
        source: (disk ? "disk-cache" : "fallback") as CatalogSource,
        baseUrl,
      };
      memoryCache.set(name, entry);
      return entry;
    })();

    inflightCatalog.set(name, pending);
    const settled = await pending;
    return { data: settled.data as T, source: settled.source };
  };

  const prefetchAsset = async (rawRelPath: string): Promise<PrefetchResult> => {
    const cleanRel = rawRelPath.replace(/^\/+/, "").replace(/\\/g, "/");
    if (!cleanRel || cleanRel.includes("\0") || cleanRel.split("/").some((seg) => !seg || seg === "." || seg === "..")) {
      return { filePath: null, fromRemote: false };
    }

    const publicTarget = resolveContainedPath(path.join(paths.publicDir, cleanRel), [paths.publicDir], fsImpl);
    if (!publicTarget) return { filePath: null, fromRemote: false };
    try {
      if (fsImpl.existsSync(publicTarget) && fsImpl.statSync(publicTarget).isFile() && fsImpl.statSync(publicTarget).size > 0) {
        return { filePath: publicTarget, fromRemote: false };
      }
    } catch {
      // Continue checking alternate local roots.
    }

    for (const root of staticRoots()) {
      const candidate = resolveContainedPath(path.join(root, cleanRel), [root], fsImpl);
      if (!candidate) continue;
      try {
        if (fsImpl.existsSync(candidate) && fsImpl.statSync(candidate).isFile() && fsImpl.statSync(candidate).size > 0) {
          return { filePath: candidate, fromRemote: false };
        }
      } catch {
        // Ignore unreadable local asset candidate.
      }
    }

    const baseUrl = getPublicBaseUrl();
    if (!baseUrl || disposed) return { filePath: null, fromRemote: false };

    let pending = inflightAssets.get(publicTarget);
    if (!pending) {
      const encodedRel = cleanRel
        .split("/")
        .map((segment) => encodeURIComponent(segment))
        .join("/");
      pending = (async (): Promise<string | null> => {
        const controller = new AbortController();
        activeControllers.add(controller);
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        timer.unref?.();
        activeTimers.add(timer);
        let tmpPath: string | null = null;
        try {
          const res = await fetchFn(`${baseUrl}/${encodedRel}`, { signal: controller.signal });
          if (!res.ok) return null;
          const bytes = Buffer.from(await res.arrayBuffer());
          if (bytes.length === 0 || disposed || controller.signal.aborted) return null;
          fsImpl.mkdirSync(path.dirname(publicTarget), { recursive: true });
          tmpPath = makeTempPath(publicTarget);
          fsImpl.writeFileSync(tmpPath, bytes);
          fsImpl.renameSync(tmpPath, publicTarget);
          return publicTarget;
        } catch {
          if (tmpPath) safeUnlink(tmpPath);
          return null;
        } finally {
          clearTimeout(timer);
          activeTimers.delete(timer);
          activeControllers.delete(controller);
          inflightAssets.delete(publicTarget);
        }
      })();
      inflightAssets.set(publicTarget, pending);
    }

    const filePath = await pending;
    return { filePath, fromRemote: Boolean(filePath) };
  };

  const readNotificationReadIds = (): string[] => {
    const parsed = readJsonFile<{ readIds?: unknown }>(notificationsReadPath());
    return Array.isArray(parsed?.readIds) ? parsed.readIds.map((id) => String(id)) : [];
  };

  return {
    getPublicBaseUrl,
    isConfigured: () => Boolean(getPublicBaseUrl()),
    loadCatalog,
    prefetchAsset,
    getStatus(): R2Status {
      const baseUrl = getPublicBaseUrl();
      const cachedCatalogs: string[] = [];
      const dir = catalogCacheDir();
      try {
        if (fsImpl.existsSync(dir)) {
          for (const entry of fsImpl.readdirSync(dir)) {
            if (entry.endsWith(".json") && entry !== "notifications_read.json") {
              cachedCatalogs.push(entry.replace(/\.json$/, ""));
            }
          }
        }
      } catch {
        // Ignore unreadable cache directory.
      }
      return {
        configured: Boolean(baseUrl),
        publicBaseUrl: baseUrl || null,
        cachedCatalogs,
        localPublicCacheDir: paths.publicDir,
      };
    },
    listCachedAssets(folder: string): string[] {
      const found = new Set<string>();
      const scan = (dir: string, prefix: string) => {
        if (!fsImpl.existsSync(dir)) return;
        try {
          for (const entry of fsImpl.readdirSync(dir, { withFileTypes: true })) {
            if (entry.name.includes(".tmp.")) continue;
            const fullPath = path.join(dir, entry.name);
            const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
            if (entry.isDirectory()) {
              scan(fullPath, rel);
            } else {
              try {
                if (fsImpl.statSync(fullPath).size > 0) found.add(`${folder}/${rel}`);
              } catch {
                // Skip disappearing asset files.
              }
            }
          }
        } catch {
          // Skip unreadable asset directories.
        }
      };
      for (const root of staticRoots()) {
        scan(path.join(root, folder), "");
      }
      return Array.from(found);
    },
    readNotificationReadIds,
    saveNotificationReadIds(ids: string[]): string[] {
      const merged = Array.from(
        new Set([...readNotificationReadIds(), ...ids.map((id) => String(id).trim()).filter(Boolean)]),
      ).slice(-200);
      try {
        writeAtomicJson(notificationsReadPath(), {
          readIds: merged,
          updatedAt: new Date(now()).toISOString(),
        });
      } catch {
        // Keep API response non-fatal if cache dir is unwritable.
      }
      return merged;
    },
    getMachineCode(): string {
      const config = readJsonFile<{ installId?: unknown }>(paths.serverConfigPath);
      if (typeof config?.installId === "string" && config.installId.trim().length >= 8) {
        return fnv1aMachineCode(config.installId.trim());
      }
      const installFile = path.join(paths.appDataDir, "install_id.txt");
      try {
        if (fsImpl.existsSync(installFile)) {
          const raw = fsImpl.readFileSync(installFile, "utf-8").trim();
          if (raw) return fnv1aMachineCode(raw);
        }
      } catch {
        // Fall through to non-mutating offline default.
      }
      return fnv1aMachineCode("local");
    },
    clearCache(): void {
      memoryCache.clear();
    },
    dispose(): void {
      disposed = true;
      for (const timer of activeTimers) clearTimeout(timer);
      activeTimers.clear();
      for (const controller of activeControllers) controller.abort();
      activeControllers.clear();
      inflightCatalog.clear();
      inflightAssets.clear();
      memoryCache.clear();
    },
  };
}
