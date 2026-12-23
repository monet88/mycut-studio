import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express, { type ErrorRequestHandler, type Express } from "express";
import { createHttpAuthMiddleware, normalizeRequestPath } from "../core/http-auth";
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
}

export interface AppInstance {
  app: Express;
  dispose: () => void;
  isLegacyLoaded: () => boolean;
  getRegisteredRoutes: (opts?: { loadLegacy?: boolean }) => RouteEntry[];
}

export function resolveAppDataDir(deps: CreateAppDeps): string {
  if (deps.appDataDir) return path.resolve(deps.appDataDir);
  const env = deps.env ?? process.env;
  if (env.APP_DATA_DIR) return path.resolve(env.APP_DATA_DIR);
  if (env.ELECTRON_USER_DATA) return path.resolve(env.ELECTRON_USER_DATA);
  const localAppData =
    env.LOCALAPPDATA ||
    (process.platform === "win32" ? path.join(env.USERPROFILE || "", "AppData", "Local") : "");
  if (localAppData) {
    return path.join(localAppData, "CatCut", "User Data");
  }
  return process.cwd();
}

function resolveExplicitResourcesDir(deps: CreateAppDeps): string | undefined {
  if (deps.resourcesDir) return path.resolve(deps.resourcesDir);
  const env = deps.env ?? process.env;
  return env.RESOURCES_DIR ? path.resolve(env.RESOURCES_DIR) : undefined;
}

export function resolveResourcesDir(deps: CreateAppDeps): string {
  const explicit = resolveExplicitResourcesDir(deps);
  if (explicit) return explicit;
  const procResources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (procResources) return path.resolve(procResources);
  const parentDir = path.resolve(__dirname, "..");
  if (fs.existsSync(parentDir)) return parentDir;
  return process.cwd();
}

export function resolveDistDir(
  deps: CreateAppDeps,
  resourcesDir: string,
  baseDir = path.resolve(__dirname, ".."),
): string | null {
  const env = deps.env ?? process.env;
  const candidates = [
    deps.activeDistDir,
    env.CATCUT_ACTIVE_DIST,
    path.join(resourcesDir, "dist"),
    path.join(baseDir, "ui"),
    path.join(baseDir, "dist"),
    path.join(process.cwd(), "dist"),
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return path.resolve(candidate);
    }
  }
  return null;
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

function readInstallerLanguage(appDataDir: string): "en" | "vi" {
  try {
    const langPath = path.join(appDataDir, "installer_language.txt");
    if (fs.existsSync(langPath)) {
      const value = fs.readFileSync(langPath, "utf-8").replace(/^\uFEFF/, "").trim().toLowerCase();
      if (value === "vi" || value.startsWith("vi")) return "vi";
      if (value === "en" || value.startsWith("en")) return "en";
    }
  } catch {
    // Fall back to English on unreadable language hint.
  }
  return "en";
}

function readBootPrefs(appDataDir: string, totalMemBytes: number): Record<string, unknown> {
  let raw: Record<string, unknown> = {};
  try {
    const configPath = path.join(appDataDir, "server_config.json");
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, "utf-8").replace(/^\uFEFF/, "")) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        raw = parsed as Record<string, unknown>;
      }
    }
  } catch {
    // Fall back to default boot prefs on corrupt or missing config.
  }

  const language =
    raw.language === "vi" ? "vi" : raw.language === "en" ? "en" : readInstallerLanguage(appDataDir);
  const defaultFrameRate = Number(raw.defaultFrameRate) === 60 ? 60 : 30;
  const defaultImageDuration =
    raw.defaultImageDuration !== undefined && Number.isFinite(Number(raw.defaultImageDuration))
      ? Math.max(0.5, Math.min(30, Number(raw.defaultImageDuration)))
      : 5;
  const totalRamGb = Math.round((totalMemBytes / (1024 * 1024 * 1024)) * 10) / 10;

  return {
    language,
    defaultFrameRate,
    defaultImageDuration,
    totalRamGb,
    isLowRamDevice: totalRamGb <= 6.5,
  };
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
  const appDataDir = resolveAppDataDir(deps);
  const explicitResourcesDir = resolveExplicitResourcesDir(deps);
  const resourcesDir = explicitResourcesDir ?? resolveResourcesDir(deps);
  const initialDistDir = resolveDistDir(deps, resourcesDir);
  const sessionToken = (deps.sessionToken ?? env.CATCUT_SESSION_TOKEN ?? "").trim();
  const totalMemBytes = deps.totalMemBytes ?? os.totalmem();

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

  // 3. Lazy legacy fallback for unextracted Phase 5 API & asset routes.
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
    const activeDistDir = resolveDistDir(deps, resourcesDir);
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
    const activeDistDir = resolveDistDir(deps, resourcesDir);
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
        const prefs = readBootPrefs(appDataDir, totalMemBytes);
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
    dispose: () => legacyBridge.dispose(),
    isLegacyLoaded: () => legacyBridge.isLegacyLoaded(),
    getRegisteredRoutes(opts?: { loadLegacy?: boolean }): RouteEntry[] {
      const tsStack = (app as unknown as { _router?: { stack?: ExpressLayerLike[] } })._router?.stack ?? [];
      const routes = collectExpressRoutes(tsStack);
      if (opts?.loadLegacy || legacyBridge.isLegacyLoaded()) {
        const legacyApp = legacyBridge.getLegacyApp();
        const legacyStack = legacyApp._router?.stack ?? legacyApp.router?.stack ?? [];
        collectExpressRoutes(legacyStack, routes);
      }
      return routes;
    },
  };
}
