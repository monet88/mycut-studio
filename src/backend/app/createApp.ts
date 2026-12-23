import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express, { type ErrorRequestHandler, type Express } from "express";
import { createAuthRouter } from "../auth/router";
import { createBrollRouter } from "../broll/router";
import { createR2CatalogService, type R2CatalogService } from "../catalog/r2";
import { createCatalogRouter } from "../catalog/router";
import { createSealedCatalogLoader, type SealedCatalogLoader } from "../catalog/sealed";
import { createDashboardReadsRouter } from "../dashboard-reads/router";
import { createHttpAuthMiddleware, normalizeRequestPath } from "../core/http-auth";
import { createPathResolver, type BackendPaths } from "../core/paths";
import { createSettingsService, type SettingsService } from "../core/settings";
import { createDebugLogRouter } from "../debug-log/router";
import {
  createApprovedExportDirStore,
  type ApprovedExportDirStore,
  type ParentPortLike,
} from "../export/approved-dirs";
import { createExportCleanupRouter } from "../export/cleanup-router";
import { createExportJobManager, type ExportJobManager } from "../export/jobs";
import { createExportProgressRouter } from "../export/progress-router";
import { createExportReportStore, type ExportReportStore } from "../export/runner";
import { createExportStillFrameRouter } from "../export/still-frame-router";
import { createFeedbackRouter } from "../feedback/router";
import { createDirectLinkRegistry, type DirectLinkRegistry } from "../media/direct-links";
import { createMediaProbeService, type MediaProbeService } from "../media/ffprobe";
import { createProxyJobQueue, type ProxyJobQueue, type ProxyTask } from "../media/proxy";
import { createMediaRouter } from "../media/router";
import { createMediaStaticRouter } from "../media/static-routes";
import {
  createElectronShellAdapter,
  createSecretStore,
  type SecretStore,
  type ShellAdapter,
} from "../platform/adapters";
import { createRuntimeService, type RuntimeService } from "../platform/runtime";
import { createProjectHistoryRouter } from "../projects/history-router";
import { createProjectsRouter } from "../projects/router";
import { createProjectsStaticRouter } from "../projects/static-routes";
import { createProjectStore, type ProjectStore } from "../projects/store";
import { createSystemRouter } from "../system/router";
import {
  createFilmstripTelemetryStore,
  createTelemetryRouter,
  type FilmstripTelemetryStore,
} from "../telemetry/router";
import { createUpdateRouter } from "../update/router";
import {
  createLegacyBridge,
  isLegacyRoutePath,
  type ExpressLayerLike,
  type LegacyBridge,
  type LegacyBridgeOptions,
} from "./legacy-bridge";

export interface RouteEntry {
  method: string;
  path: string;
}

export interface CreateAppDeps extends LegacyBridgeOptions {
  totalMemBytes?: number;
  legacyBridge?: LegacyBridge;
  paths?: BackendPaths;
  settings?: SettingsService;
  approvedExportDirs?: ApprovedExportDirStore;
  exportJobs?: ExportJobManager;
  exportReports?: ExportReportStore;
  parentPort?: ParentPortLike | null;
  runtime?: RuntimeService;
  shellAdapter?: ShellAdapter;
  secretStore?: SecretStore;
  filmstripTelemetry?: FilmstripTelemetryStore;
  mediaProbe?: MediaProbeService;
  directLinks?: DirectLinkRegistry;
  projectStore?: ProjectStore;
  proxyQueue?: ProxyJobQueue;
  sealedCatalog?: SealedCatalogLoader;
  r2Catalog?: R2CatalogService;
  fetch?: typeof globalThis.fetch;
  homedir?: string;
  debugLogger?: (line: string) => void;
  onUpdateRelaunch?: () => void;
}

export interface AppInstance {
  app: Express;
  dispose: () => void;
  isLegacyLoaded: () => boolean;
  approveExportDir: (dir: string) => void;
  directLinks: DirectLinkRegistry;
  projectStore: ProjectStore;
  getRegisteredRoutes: (opts?: { loadLegacy?: boolean }) => RouteEntry[];
}

export function resolveAppDataDir(deps: CreateAppDeps): string {
  return (deps.paths ?? createPathResolver(deps)).appDataDir;
}

export function resolveResourcesDir(deps: CreateAppDeps): string {
  return (deps.paths ?? createPathResolver(deps)).resourcesDir;
}

function resolveExplicitResourcesDir(deps: CreateAppDeps): string | undefined {
  if (deps.resourcesDir) return path.resolve(deps.resourcesDir);
  const env = deps.env ?? process.env;
  return env.RESOURCES_DIR ? path.resolve(env.RESOURCES_DIR) : undefined;
}

export function resolveDistDir(
  deps: CreateAppDeps,
  resourcesDir: string,
  baseDir = path.resolve(__dirname, ".."),
): string | null {
  return createPathResolver({ ...deps, resourcesDir, baseDir }).activeDistDir();
}

function sanitizeSensitiveCheckPath(rawPath: string): { ok: true; segments: string[] } | { ok: false } {
  let decoded: string;
  try {
    decoded = decodeURIComponent(String(rawPath || ""));
  } catch {
    return { ok: false };
  }
  if (decoded.includes("\0")) return { ok: false };

  for (let pass = 0; pass < 5 && /%[0-9a-f]{2}/i.test(decoded); pass += 1) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
      if (decoded.includes("\0")) return { ok: false };
    } catch {
      break;
    }
  }

  const normalized = decoded.replace(/\\/g, "/").replace(/\/+/g, "/");
  const segments = normalized.split("/").map((seg) => seg.replace(/[. ]+$/, ""));
  return { ok: true, segments };
}

function isApiPath(rawPath: string): boolean {
  const normalized = normalizeRequestPath(rawPath);
  return normalized === "/api" || normalized.startsWith("/api/");
}

function collectExpressRoutes(stack: ExpressLayerLike[], out: RouteEntry[] = []): RouteEntry[] {
  for (const layer of stack) {
    if (layer.route) {
      const routePaths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
      const methods = Object.entries(layer.route.methods ?? {})
        .filter(([, enabled]) => Boolean(enabled))
        .map(([method]) => method.toUpperCase());
      for (const routePath of routePaths) {
        for (const method of methods) {
          out.push({ method, path: routePath });
        }
      }
    } else if (layer.handle && Array.isArray(layer.handle.stack)) {
      collectExpressRoutes(layer.handle.stack, out);
    }
  }
  return out;
}

export function createApp(deps: CreateAppDeps = {}): AppInstance {
  const env = deps.env ?? process.env;
  const paths = deps.paths ?? createPathResolver(deps);
  const appDataDir = paths.appDataDir;
  const explicitResourcesDir = resolveExplicitResourcesDir(deps);
  const initialDistDir = paths.activeDistDir();
  const sessionToken = (deps.sessionToken ?? env.CATCUT_SESSION_TOKEN ?? "").trim();
  const totalMemBytes = deps.totalMemBytes ?? os.totalmem();
  const settings = deps.settings ?? createSettingsService({ paths, env: deps.env, totalMemBytes });
  const approvedExportDirs = deps.approvedExportDirs ?? createApprovedExportDirStore({ paths });
  if (deps.parentPort) {
    approvedExportDirs.attachParentPort(deps.parentPort);
  }
  const exportJobs = deps.exportJobs ?? createExportJobManager({ paths });
  const exportReports = deps.exportReports ?? createExportReportStore();
  const runtime =
    deps.runtime ??
    createRuntimeService({
      paths,
      env: deps.env,
      getConfiguredDeviceFromSettings: () =>
        (settings.read().ttsSettings as { processingDevice?: string } | undefined)?.processingDevice,
    });
  const shellAdapter = deps.shellAdapter ?? createElectronShellAdapter();
  const ownsSecretStore = !deps.secretStore;
  const secretStore =
    deps.secretStore ??
    createSecretStore({
      parentPort: deps.parentPort ?? null,
      env: deps.env,
    });
  const filmstripTelemetry = deps.filmstripTelemetry ?? createFilmstripTelemetryStore();
  const mediaProbe = deps.mediaProbe ?? createMediaProbeService({ runtime });
  const directLinks = deps.directLinks ?? createDirectLinkRegistry({ paths });
  if (!deps.directLinks) {
    directLinks.rebuildFromDisk();
  }
  let projectStoreRef: ProjectStore | null = null;
  const persistProxyStatus = async (task: ProxyTask, status: "ready" | "none"): Promise<void> => {
    const store = projectStoreRef;
    if (!store || !task.projectId || !task.assetId) return;
    const sameFile = (a: string, b: string) => {
      const ra = path.resolve(a);
      const rb = path.resolve(b);
      return process.platform === "win32" ? ra.toLowerCase() === rb.toLowerCase() : ra === rb;
    };
    try {
      if (!store.findExistingProjectDir(task.projectId)) return;
      await store.updateConfig(
        task.projectId,
        (cfg) => {
          if (!Array.isArray(cfg.mediaAssets)) return;
          const idx = cfg.mediaAssets.findIndex((item) => item?.id === task.assetId);
          if (idx === -1) return;
          const current = cfg.mediaAssets[idx]!;
          if (current.filePath && task.inputPath && !sameFile(current.filePath, task.inputPath)) return;
          if (current.proxyUrl && current.proxyUrl !== task.proxyPublicUrl && current.proxyStatus === "ready") return;
          if (status === "none" && current.proxyStatus === "ready" && current.proxyUrl) return;
          cfg.mediaAssets[idx] = {
            ...current,
            ...(status === "ready"
              ? { proxyUrl: task.proxyPublicUrl, proxyStatus: "ready" }
              : { proxyStatus: "none" }),
          };
        },
        { preserveUpdatedAt: true },
      );
    } catch {
      // Ignore deleted or unwritable project while background proxy finishes.
    }
  };
  const proxyQueue =
    deps.proxyQueue ??
    createProxyJobQueue({
      settings,
      runtime,
      probe: mediaProbe,
      env: deps.env,
      onComplete: (task, result) => persistProxyStatus(task, result.success ? "ready" : "none"),
      onSkip: (task, status) => persistProxyStatus(task, status),
    });
  const projectStore = deps.projectStore ?? createProjectStore({ paths, settings, directLinks });
  projectStoreRef = projectStore;
  const sealedCatalog = deps.sealedCatalog ?? createSealedCatalogLoader({ paths });
  const r2Catalog =
    deps.r2Catalog ?? createR2CatalogService({ paths, settings, env: deps.env, fetch: deps.fetch });
  const projectsRouterHandle = createProjectsRouter({
    paths,
    settings,
    projectStore,
    directLinks,
    approvedExportDirs,
    proxyQueue,
    mediaProbe,
    runtime,
    filmstripTelemetry,
    totalMemBytes,
  });

  const legacyBridge =
    deps.legacyBridge ??
    createLegacyBridge({
      appDataDir,
      resourcesDir: explicitResourcesDir,
      activeDistDir: initialDistDir ?? undefined,
      sessionToken,
      env: deps.env,
      legacyPath: deps.legacyPath,
      legacyLoader: deps.legacyLoader,
    });

  const app = express();

  // 1. Auth strictly before any body parser so unextracted routes receive intact raw streams.
  app.use(createHttpAuthMiddleware(sessionToken));

  // 2. Block sensitive bundle/source-map/env files (including percent-encoded & NTFS variants) before legacy or static serving.
  app.use((req, res, next) => {
    const sanitized = sanitizeSensitiveCheckPath(req.path);
    if (!sanitized.ok) {
      res.status(400).json({ error: "Bad Request" });
      return;
    }
    if (sanitized.segments.some((seg) => /\.(cjs|map)$/i.test(seg) || /^\.env($|\.)/i.test(seg))) {
      res.status(404).end();
      return;
    }
    next();
  });

  // 3. TS-owned routers with route-scoped JSON parsing (unextracted upload routes stay raw).
  app.use(createDebugLogRouter({ env: deps.env, logger: deps.debugLogger }));
  app.use(
    createSystemRouter({
      paths,
      settings,
      runtime,
      env: deps.env,
      fetch: deps.fetch,
      homedir: deps.homedir ? () => deps.homedir! : undefined,
    }),
  );
  app.use(createBrollRouter({ paths }));
  app.use(
    createExportProgressRouter({
      paths,
      approvedExportDirs,
      exportJobs,
      exportReports,
      legacyBridge,
    }),
  );
  app.use(createExportCleanupRouter({ paths }));
  app.use(
    createExportStillFrameRouter({
      paths,
      approvedExportDirs,
      projectStore,
      homedir: deps.homedir ? () => deps.homedir! : undefined,
    }),
  );
  // Mount history before projects & static routes so /:type/:historyId resolves cleanly.
  app.use(createProjectHistoryRouter({ projectStore }));
  app.use(projectsRouterHandle.router);
  app.use(
    createProjectsStaticRouter({
      paths,
      projectStore,
      getCachedFilmstrip: projectsRouterHandle.getCachedFilmstrip,
    }),
  );
  app.use(createMediaStaticRouter({ paths, r2Catalog }));
  app.use(
    createMediaRouter({
      paths,
      settings,
      directLinks,
      approvedExportDirs,
      proxyQueue,
      shellAdapter,
      resolveProjectDir: (id) => projectStore.findExistingProjectDir(id),
    }),
  );
  app.use(createTelemetryRouter({ filmstripTelemetry }));
  app.use(createUpdateRouter({ paths, env: deps.env, fetch: deps.fetch, onRelaunch: deps.onUpdateRelaunch }));
  app.use(createAuthRouter({ paths, settings, secretStore, fetch: deps.fetch }));
  app.use(createCatalogRouter({ settings, sealedCatalog, r2Catalog, fetch: deps.fetch }));
  app.use(createDashboardReadsRouter({ paths, settings, sealedCatalog, legacyBridge }));
  app.use(createFeedbackRouter({ paths, settings, fetch: deps.fetch }));

  // 4. Lazy legacy fallback for unextracted Phase 5 API & asset routes.
  app.use((req, res, next) => {
    if (!isLegacyRoutePath(req.path)) {
      next();
      return;
    }
    legacyBridge.handleRequest(req, res, next);
  });

  // 4. Never let unmatched /api/* requests fall through into the SPA HTML catch-all.
  app.use((req, res, next) => {
    if (isApiPath(req.path)) {
      res.status(404).json({ error: "Not Found" });
      return;
    }
    next();
  });

  // 5. Dynamic static UI + SPA fallback injecting fresh window.__CATCUT_BOOT_PREFS__.
  const staticHandlers = new Map<string, express.RequestHandler>();
  let cachedHtml: { path: string; mtimeMs: number; size: number; content: string } | null = null;

  app.use((req, res, next) => {
    const activeDistDir = paths.activeDistDir();
    if (!activeDistDir) {
      next();
      return;
    }
    let handler = staticHandlers.get(activeDistDir);
    if (!handler) {
      handler = express.static(activeDistDir, { index: false });
      staticHandlers.set(activeDistDir, handler);
    }
    handler(req, res, next);
  });
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      next();
      return;
    }
    const activeDistDir = paths.activeDistDir();
    if (!activeDistDir) {
      next();
      return;
    }
    const indexHtmlPath = path.join(activeDistDir, "index.html");
    try {
      if (fs.existsSync(indexHtmlPath)) {
        const stat = fs.statSync(indexHtmlPath);
        if (
          !cachedHtml ||
          cachedHtml.path !== indexHtmlPath ||
          cachedHtml.mtimeMs !== stat.mtimeMs ||
          cachedHtml.size !== stat.size
        ) {
          cachedHtml = {
            path: indexHtmlPath,
            mtimeMs: stat.mtimeMs,
            size: stat.size,
            content: fs.readFileSync(indexHtmlPath, "utf-8"),
          };
        }
        const prefs = settings.readBootPrefs();
        const script = `<script>window.__CATCUT_BOOT_PREFS__=${JSON.stringify(prefs)};</script>`;
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache");
        res.send(cachedHtml.content.replace("</head>", `${script}</head>`));
        return;
      }
      cachedHtml = null;
    } catch {
      cachedHtml = null;
      // Fall through to sendFile fallback matching legacy behavior.
    }
    if (fs.existsSync(indexHtmlPath)) {
      res.sendFile(indexHtmlPath);
      return;
    }
    next();
  });

  // 6. Preserve 416 range header and JSON { error: string } contract.
  const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const typed =
      err && typeof err === "object"
        ? (err as { status?: unknown; statusCode?: unknown; name?: unknown; length?: unknown; message?: unknown })
        : undefined;
    const rawStatus = typed?.status ?? typed?.statusCode;
    const status =
      typeof rawStatus === "number" && Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus <= 599
        ? rawStatus
        : 500;
    if (typed && (status === 416 || typed.name === "RangeNotSatisfiableError")) {
      const length =
        typeof typed.length === "number" && Number.isFinite(typed.length) && typed.length >= 0
          ? typed.length
          : 0;
      res.setHeader("Content-Range", `bytes */${length}`);
      res.status(416).end();
      return;
    }
    const message = typeof typed?.message === "string" && typed.message ? typed.message : "Internal Server Error";
    res.status(status).json({ error: message });
  };
  app.use(errorHandler);

  return {
    app,
    dispose: () => {
      projectStoreRef = null;
      projectsRouterHandle.dispose();
      projectStore.dispose();
      proxyQueue.dispose();
      r2Catalog.dispose();
      if (ownsSecretStore) secretStore.dispose();
      directLinks.clear();
      approvedExportDirs.dispose();
      exportJobs.dispose();
      legacyBridge.dispose();
    },
    isLegacyLoaded: () => legacyBridge.isLegacyLoaded(),
    approveExportDir: (dir: string) => approvedExportDirs.approve(dir),
    directLinks,
    projectStore,
    getRegisteredRoutes(opts?: { loadLegacy?: boolean }): RouteEntry[] {
      const tsStack = (app as unknown as { _router?: { stack?: ExpressLayerLike[] } })._router?.stack ?? [];
      const tsRoutes = collectExpressRoutes(tsStack);
      if (opts?.loadLegacy || legacyBridge.isLegacyLoaded()) {
        const legacyApp = legacyBridge.getLegacyApp();
        const legacyStack = legacyApp._router?.stack ?? legacyApp.router?.stack ?? [];
        const legacyRoutes = collectExpressRoutes(legacyStack);
        const merged: RouteEntry[] = [];
        const seen = new Set<string>();
        for (const entry of [...legacyRoutes, ...tsRoutes]) {
          const key = `${entry.method} ${entry.path}`;
          if (seen.has(key)) continue;
          seen.add(key);
          merged.push(entry);
        }
        return merged;
      }
      return tsRoutes;
    },
  };
}
