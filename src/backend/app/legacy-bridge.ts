import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import type { NextFunction, Request, Response } from "express";
import { normalizeRequestPath, isValidSessionToken, PROTECTED_PREFIXES } from "../core/http-auth";

export const LEGACY_PREFIXES = [...PROTECTED_PREFIXES, "/test_dialogues/"] as const;
const WATCHED_PROCESS_EVENTS = ["uncaughtException", "unhandledRejection", "SIGTERM", "SIGINT"] as const;
const DEFAULT_LEGACY_CACHE_KEY = "__default__";

export interface ExpressLayerLike {
  route?: {
    path: string | string[];
    methods?: Record<string, boolean>;
  };
  handle?: {
    stack?: ExpressLayerLike[];
  };
}

export interface ExpressAppLike {
  (req: Request, res: Response, next?: NextFunction): unknown;
  _router?: {
    stack?: ExpressLayerLike[];
  };
  router?: {
    stack?: ExpressLayerLike[];
  };
}

export interface LegacyBridgeOptions {
  appDataDir?: string;
  resourcesDir?: string;
  activeDistDir?: string;
  sessionToken?: string;
  env?: NodeJS.ProcessEnv;
  legacyPath?: string;
  legacyLoader?: () => unknown;
}

export interface LegacyBridge {
  isLegacyLoaded: () => boolean;
  getLegacyApp: () => ExpressAppLike;
  handleRequest: (req: Request, res: Response, next: NextFunction) => void;
  dispose: () => void;
}

interface EnvRecord {
  entries: Map<string, { prev: string | undefined; val: string | undefined }>;
}

interface LoadedLegacyEntry {
  app: ExpressAppLike;
  capturedSessionToken: string;
  intervals: Set<ReturnType<typeof setInterval>>;
  timeouts: Set<ReturnType<typeof setTimeout>>;
  refCount: number;
  targetKey: string | null;
  cacheKey: string | null;
  modulePath: string | null;
  moduleCache: NodeJS.Dict<NodeModule> | null;
  envRecord: EnvRecord | null;
}

const sharedLegacyCache = new Map<string, LoadedLegacyEntry>();
const activeEnvRecords: EnvRecord[] = [];

function applyEnvPatch(patch: Record<string, string | undefined>): EnvRecord {
  const entries = new Map<string, { prev: string | undefined; val: string | undefined }>();
  for (const [key, value] of Object.entries(patch)) {
    const prev = Object.prototype.hasOwnProperty.call(process.env, key) ? process.env[key] : undefined;
    entries.set(key, { prev, val: value });
    if (value !== undefined) {
      process.env[key] = value;
    } else {
      delete process.env[key];
    }
  }
  const record: EnvRecord = { entries };
  activeEnvRecords.push(record);
  return record;
}

function releaseEnvRecord(record: EnvRecord): void {
  const idx = activeEnvRecords.indexOf(record);
  if (idx === -1) return;
  activeEnvRecords.splice(idx, 1);

  for (const [key, { prev }] of record.entries) {
    let handedOff = false;
    for (let i = idx; i < activeEnvRecords.length; i += 1) {
      const later = activeEnvRecords[i]?.entries.get(key);
      if (later) {
        later.prev = prev;
        handedOff = true;
        break;
      }
    }
    if (!handedOff) {
      if (prev === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = prev;
      }
    }
  }
}

export function isLegacyRoutePath(rawPath: string): boolean {
  const normalized = normalizeRequestPath(rawPath);
  return LEGACY_PREFIXES.some((prefix) => {
    const bare = prefix.slice(0, -1);
    return normalized === bare || normalized.startsWith(prefix);
  });
}

function getRouterStack(app: ExpressAppLike | null | undefined): ExpressLayerLike[] | null {
  const stack = app?._router?.stack ?? app?.router?.stack;
  return Array.isArray(stack) ? stack : null;
}

function createForbiddenError(): Error & { status: number } {
  return Object.assign(
    new Error("Legacy backend load is forbidden (CATCUT_FORBID_LEGACY_LOAD=1)."),
    { status: 503 },
  );
}

function snapshotProcessListeners(): Map<(typeof WATCHED_PROCESS_EVENTS)[number], Set<(...args: unknown[]) => void>> {
  const emitter = process as NodeJS.EventEmitter;
  const map = new Map<(typeof WATCHED_PROCESS_EVENTS)[number], Set<(...args: unknown[]) => void>>();
  for (const event of WATCHED_PROCESS_EVENTS) {
    map.set(event, new Set(emitter.listeners(event) as Array<(...args: unknown[]) => void>));
  }
  return map;
}

function removeNewProcessListeners(
  before: Map<(typeof WATCHED_PROCESS_EVENTS)[number], Set<(...args: unknown[]) => void>>,
): void {
  const emitter = process as NodeJS.EventEmitter;
  for (const event of WATCHED_PROCESS_EVENTS) {
    const previous = before.get(event);
    if (!previous) continue;
    for (const listener of emitter.listeners(event) as Array<(...args: unknown[]) => void>) {
      if (!previous.has(listener)) {
        emitter.removeListener(event, listener);
      }
    }
  }
}

function resolveTargetAndCacheKey(options: LegacyBridgeOptions): {
  targetKey: string | null;
  cacheKey: string | null;
} {
  if (options.legacyLoader) {
    return { targetKey: null, cacheKey: null };
  }
  const targetKey = options.legacyPath ? path.resolve(options.legacyPath) : DEFAULT_LEGACY_CACHE_KEY;
  const appDataDir = options.appDataDir ?? options.env?.APP_DATA_DIR;
  const resourcesDir = options.resourcesDir ?? options.env?.RESOURCES_DIR;
  const resolvedAppDataDir = appDataDir ? path.resolve(appDataDir) : "";
  const resolvedResourcesDir = resourcesDir ? path.resolve(resourcesDir) : "";
  return {
    targetKey,
    cacheKey: JSON.stringify([targetKey, resolvedAppDataDir, resolvedResourcesDir]),
  };
}

function loadLegacyModuleGuarded(
  options: LegacyBridgeOptions,
  targetKey: string | null,
  cacheKey: string | null,
): LoadedLegacyEntry {
  const runtimeEnvPatch: Record<string, string | undefined> = {};
  const appDataDir = options.appDataDir ?? options.env?.APP_DATA_DIR;
  if (appDataDir) {
    runtimeEnvPatch.APP_DATA_DIR = appDataDir;
    runtimeEnvPatch.ELECTRON_USER_DATA = options.env?.ELECTRON_USER_DATA ?? appDataDir;
  } else if (options.env?.ELECTRON_USER_DATA) {
    runtimeEnvPatch.ELECTRON_USER_DATA = options.env.ELECTRON_USER_DATA;
  }
  const resourcesDir = options.resourcesDir ?? options.env?.RESOURCES_DIR;
  if (resourcesDir) {
    runtimeEnvPatch.RESOURCES_DIR = resourcesDir;
  }
  const activeDistDir = options.activeDistDir ?? options.env?.CATCUT_ACTIVE_DIST;
  if (activeDistDir) {
    runtimeEnvPatch.CATCUT_ACTIVE_DIST = activeDistDir;
  }
  const sessionToken =
    options.sessionToken !== undefined ? options.sessionToken : options.env?.CATCUT_SESSION_TOKEN;
  if (sessionToken !== undefined) {
    runtimeEnvPatch.CATCUT_SESSION_TOKEN = sessionToken;
  }

  const runtimeEnvRecord = applyEnvPatch(runtimeEnvPatch);
  const nodeEnvPrev = Object.prototype.hasOwnProperty.call(process.env, "NODE_ENV")
    ? process.env.NODE_ENV
    : undefined;
  process.env.NODE_ENV = "production";
  const embeddedPrev = Object.prototype.hasOwnProperty.call(process.env, "CATCUT_EMBEDDED")
    ? process.env.CATCUT_EMBEDDED
    : undefined;
  process.env.CATCUT_EMBEDDED = "1";

  const capturedSessionToken = (process.env.CATCUT_SESSION_TOKEN || "").trim();
  const intervals = new Set<ReturnType<typeof setInterval>>();
  const timeouts = new Set<ReturnType<typeof setTimeout>>();

  const origSetInterval = globalThis.setInterval;
  const origClearInterval = globalThis.clearInterval;
  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  const origCreateServer = http.createServer;
  const listenersBefore = snapshotProcessListeners();

  let capturedApp: ExpressAppLike | null = null;
  let preXweStackLen: number | null = null;

  const stubServer = {
    requestTimeout: 0,
    timeout: 0,
    on() {
      return stubServer;
    },
    once() {
      return stubServer;
    },
    off() {
      return stubServer;
    },
    removeListener() {
      return stubServer;
    },
    listen() {
      // Suppress second port binding, ready signal, o8() telemetry (ADR 0009), and boot hooks.
      // Duplicate-project consolidation runs via projectStore.consolidateDuplicateProjects() in startServer.ts.
      return stubServer;
    },
    close(cb?: () => void) {
      cb?.();
      return stubServer;
    },
    address() {
      return null;
    },
  };

  globalThis.setInterval = ((...args: Parameters<typeof setInterval>) => {
    const handle = origSetInterval(...args);
    handle.unref?.();
    intervals.add(handle);
    return handle;
  }) as typeof setInterval;
  globalThis.clearInterval = ((id?: ReturnType<typeof setInterval>) => {
    if (id !== undefined) intervals.delete(id);
    return origClearInterval(id);
  }) as typeof clearInterval;

  globalThis.setTimeout = ((...args: Parameters<typeof setTimeout>) => {
    const handle = origSetTimeout(...args);
    handle.unref?.();
    timeouts.add(handle);
    return handle;
  }) as typeof setTimeout;
  globalThis.clearTimeout = ((id?: ReturnType<typeof setTimeout>) => {
    if (id !== undefined) timeouts.delete(id);
    return origClearTimeout(id);
  }) as typeof clearTimeout;

  http.createServer = ((...args: unknown[]) => {
    const handler = args.find((arg): arg is ExpressAppLike => typeof arg === "function");
    if (handler && !capturedApp) {
      capturedApp = handler;
      const stack = getRouterStack(handler);
      preXweStackLen = stack ? stack.length : null;
    }
    return stubServer as unknown as http.Server;
  }) as typeof http.createServer;

  let succeeded = false;
  let resolvedModulePath: string | null = null;
  let moduleCache: NodeJS.Dict<NodeModule> | null = null;

  try {
    let returned: unknown;
    if (options.legacyLoader) {
      returned = options.legacyLoader();
    } else if (options.legacyPath) {
      const reqFromPath = createRequire(__filename);
      resolvedModulePath = reqFromPath.resolve(options.legacyPath);
      moduleCache = reqFromPath.cache;
      returned = reqFromPath(resolvedModulePath);
    } else {
      // Static relative require keeps esbuild external resolution intact inside app.asar.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      resolvedModulePath = require.resolve("./legacy-server.cjs");
      moduleCache = require.cache;
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      returned = require("./legacy-server.cjs");
    }

    const app = capturedApp ?? (typeof returned === "function" ? (returned as ExpressAppLike) : null);
    if (!app) {
      throw new Error("Legacy backend did not expose an Express application handler.");
    }

    const stack = getRouterStack(app);
    if (stack && preXweStackLen !== null && stack.length > preXweStackLen) {
      stack.splice(preXweStackLen);
    }

    succeeded = true;
    return {
      app,
      capturedSessionToken,
      intervals,
      timeouts,
      refCount: 1,
      targetKey,
      cacheKey,
      modulePath: resolvedModulePath,
      moduleCache,
      envRecord: runtimeEnvRecord,
    };
  } finally {
    http.createServer = origCreateServer;
    globalThis.setInterval = origSetInterval;
    globalThis.clearInterval = origClearInterval;
    globalThis.setTimeout = origSetTimeout;
    globalThis.clearTimeout = origClearTimeout;
    removeNewProcessListeners(listenersBefore);

    if (nodeEnvPrev === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = nodeEnvPrev;
    }
    if (embeddedPrev === undefined) {
      delete process.env.CATCUT_EMBEDDED;
    } else {
      process.env.CATCUT_EMBEDDED = embeddedPrev;
    }

    if (!succeeded) {
      for (const id of intervals) origClearInterval(id);
      intervals.clear();
      for (const id of timeouts) origClearTimeout(id);
      timeouts.clear();
      if (resolvedModulePath && moduleCache) {
        delete moduleCache[resolvedModulePath];
      }
      releaseEnvRecord(runtimeEnvRecord);
    }
  }
}

export function createLegacyBridge(options: LegacyBridgeOptions = {}): LegacyBridge {
  let loaded: LoadedLegacyEntry | null = null;
  const { targetKey, cacheKey } = resolveTargetAndCacheKey(options);
  const ownToken = (options.sessionToken ?? options.env?.CATCUT_SESSION_TOKEN ?? "").trim();
  const expectedOwnToken = ownToken ? Buffer.from(ownToken, "utf8") : null;

  const isForbidden = () =>
    (options.env?.CATCUT_FORBID_LEGACY_LOAD ?? process.env.CATCUT_FORBID_LEGACY_LOAD) === "1";

  const ensureLoaded = (): LoadedLegacyEntry => {
    if (loaded) return loaded;
    if (isForbidden()) {
      throw createForbiddenError();
    }
    if (cacheKey) {
      const cached = sharedLegacyCache.get(cacheKey);
      if (cached) {
        cached.refCount += 1;
        loaded = cached;
        return cached;
      }
      if (targetKey) {
        for (const existing of sharedLegacyCache.values()) {
          if (existing.targetKey === targetKey) {
            throw Object.assign(
              new Error(
                `Legacy backend "${targetKey}" is already active for a different appDataDir or resourcesDir; dispose the active bridge first.`,
              ),
              { status: 500 },
            );
          }
        }
      }
    }
    const entry = loadLegacyModuleGuarded(options, targetKey, cacheKey);
    if (cacheKey) {
      sharedLegacyCache.set(cacheKey, entry);
    }
    loaded = entry;
    return entry;
  };

  return {
    isLegacyLoaded: () => loaded !== null,
    getLegacyApp: () => ensureLoaded().app,
    handleRequest(req: Request, res: Response, next: NextFunction): void {
      let entry: LoadedLegacyEntry;
      try {
        entry = ensureLoaded();
      } catch (err) {
        next(err);
        return;
      }

      const legacyToken = entry.capturedSessionToken;
      const hadHeader = Object.prototype.hasOwnProperty.call(req.headers, "x-catcut-session");
      const prevHeader = req.headers["x-catcut-session"];
      const isAuthenticatedCaller =
        expectedOwnToken !== null && isValidSessionToken(prevHeader, expectedOwnToken);
      const shouldSwap = Boolean(legacyToken) && isAuthenticatedCaller && prevHeader !== legacyToken;

      let restored = false;
      const restoreHeader = () => {
        if (!shouldSwap || restored) return;
        restored = true;
        res.removeListener("close", restoreHeader);
        res.removeListener("finish", restoreHeader);
        if (hadHeader) {
          req.headers["x-catcut-session"] = prevHeader;
        } else {
          delete req.headers["x-catcut-session"];
        }
      };

      if (shouldSwap) {
        req.headers["x-catcut-session"] = legacyToken;
        res.once("close", restoreHeader);
        res.once("finish", restoreHeader);
      }

      const wrappedNext: NextFunction = (err?: unknown) => {
        restoreHeader();
        if (err === undefined) {
          next();
        } else {
          next(err);
        }
      };

      try {
        entry.app(req, res, wrappedNext);
      } catch (err) {
        restoreHeader();
        next(err);
      }
    },
    dispose(): void {
      const entry = loaded;
      if (!entry) return;
      loaded = null;

      entry.refCount -= 1;
      if (entry.refCount > 0) return;

      for (const id of entry.intervals) {
        clearInterval(id);
      }
      entry.intervals.clear();
      for (const id of entry.timeouts) {
        clearTimeout(id);
      }
      entry.timeouts.clear();
      if (entry.cacheKey && sharedLegacyCache.get(entry.cacheKey) === entry) {
        sharedLegacyCache.delete(entry.cacheKey);
      }
      if (entry.modulePath && entry.moduleCache) {
        delete entry.moduleCache[entry.modulePath];
      }
      if (entry.envRecord) {
        releaseEnvRecord(entry.envRecord);
        entry.envRecord = null;
      }
    },
  };
}
