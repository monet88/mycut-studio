import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
// @ts-expect-error TS7016: untyped .mjs script
import { findDisallowedBundleRequires as findDisallowedBundleRequiresUntyped, findElectronImportViolations as findElectronImportViolationsUntyped } from "../../scripts/check-invariants.mjs";
import { createApp, resolveDistDir } from "../../src/backend/app/createApp";
import { createLegacyBridge } from "../../src/backend/app/legacy-bridge";
import { startServer } from "../../src/backend/app/startServer";
import { PROTECTED_PREFIXES } from "../../src/backend/core/http-auth";

const findDisallowedBundleRequires = findDisallowedBundleRequiresUntyped as (source: string) => string[];
const findElectronImportViolations = findElectronImportViolationsUntyped as (
  source: string,
  relPath: string,
) => string[];

const ROOT = path.resolve(__dirname, "../..");
const LEGACY_SERVER_SRC = path.join(ROOT, "src", "backend", "server.cjs");
const BUILT_BACKEND = path.join(ROOT, "out", "backend", "server.cjs");

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function makeDistDir(root: string, html = "<!doctype html><html><head><title>CatCut</title></head><body><div id='root'></div></body></html>"): string {
  const distDir = path.join(root, "dist");
  mkdirSync(distDir, { recursive: true });
  writeFileSync(path.join(distDir, "index.html"), html, "utf8");
  writeFileSync(path.join(distDir, "app.js"), "console.log('ok');", "utf8");
  writeFileSync(path.join(distDir, "server.cjs"), "secret", "utf8");
  writeFileSync(path.join(distDir, "app.js.map"), "{}", "utf8");
  writeFileSync(path.join(distDir, ".env"), "SECRET=1", "utf8");
  return distDir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    rmSync(dir, { recursive: true, force: true });
  }
});

async function listenEphemeral(app: express.Express): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Expected numeric loopback address");
  }
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections?.();
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

describe("Backend hybrid host characterization (Phase 2.1)", () => {
  it("enforces timing-safe x-catcut-session across all 11 protected prefixes + /api and exempts GET /api/auth/callback", async () => {
    const temp = makeTempDir("catcut-be-auth-");
    const distDir = makeDistDir(temp);
    const token = "secret-session-token-123";
    const instance = createApp({
      appDataDir: temp,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: token,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1", CATCUT_ALLOW_LEGACY_FALLBACK: "1" },
    });
    const srv = await listenEphemeral(instance.app);

    try {
      expect(PROTECTED_PREFIXES).toEqual([
        "/api/",
        "/projects/",
        "/uploads/",
        "/cloned-voices/",
        "/public/",
        "/voice-previews/",
        "/audio/",
        "/promo/",
        "/notifications/",
        "/support/",
        "/stickers/",
      ]);

      for (const prefix of [...PROTECTED_PREFIXES, ...PROTECTED_PREFIXES.map((p) => p.slice(0, -1))]) {
        const missing = await fetch(`${srv.baseUrl}${prefix}`);
        expect(missing.status, `GET ${prefix} missing token`).toBe(403);
        expect(await missing.json()).toEqual({ error: "Forbidden" });

        const wrong = await fetch(`${srv.baseUrl}${prefix}`, {
          headers: { "x-catcut-session": "wrong-token" },
        });
        expect(wrong.status, `GET ${prefix} wrong token`).toBe(403);
        expect(await wrong.json()).toEqual({ error: "Forbidden" });
      }

      const unrelated = await fetch(`${srv.baseUrl}/publicity`);
      expect(unrelated.status).toBe(200);
      expect(await unrelated.text()).toContain("window.__CATCUT_BOOT_PREFS__");

      const callback = await fetch(`${srv.baseUrl}/api/auth/callback`);
      expect(callback.status).not.toBe(403);

      const tsAllowed = await fetch(`${srv.baseUrl}/api/system/paths`, {
        headers: { "x-catcut-session": token },
      });
      expect(tsAllowed.status).toBe(200);
      expect(instance.isLegacyLoaded()).toBe(false);

      const exportAllowed = await fetch(`${srv.baseUrl}/api/export-video`, {
        method: "POST",
        headers: { "x-catcut-session": token, "content-type": "application/json" },
        body: "{}",
      });
      expect(exportAllowed.status).toBe(400);
      expect(instance.isLegacyLoaded()).toBe(false);

      const allowed = await fetch(`${srv.baseUrl}/api/__nonexistent_legacy_probe__`, {
        method: "POST",
        headers: { "x-catcut-session": token, "content-type": "application/json" },
        body: "{}",
      });
      expect(allowed.status).toBe(503);
      expect(await allowed.json()).toEqual({
        error: "Legacy backend load is forbidden (CATCUT_FORBID_LEGACY_LOAD=1).",
      });
      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("serves GET / with fresh __CATCUT_BOOT_PREFS__ and blocks .cjs/.map/.env without loading legacy", async () => {
    const temp = makeTempDir("catcut-be-static-");
    const distDir = makeDistDir(temp);
    writeFileSync(
      path.join(temp, "server_config.json"),
      JSON.stringify({ language: "vi", defaultFrameRate: 60, defaultImageDuration: 7 }),
      "utf8",
    );

    const instance = createApp({
      appDataDir: temp,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: "tok",
      totalMemBytes: 4 * 1024 * 1024 * 1024,
    });
    const srv = await listenEphemeral(instance.app);

    try {
      const rootRes = await fetch(`${srv.baseUrl}/`);
      expect(rootRes.status).toBe(200);
      expect(rootRes.headers.get("content-type")).toContain("text/html");
      expect(rootRes.headers.get("cache-control")).toBe("no-cache");
      const html = await rootRes.text();
      expect(html).toContain(
        'window.__CATCUT_BOOT_PREFS__={"language":"vi","defaultFrameRate":60,"defaultImageDuration":7,"totalRamGb":4,"isLowRamDevice":true};',
      );

      // Updating server_config.json must reflect on the next HTML response.
      writeFileSync(
        path.join(temp, "server_config.json"),
        JSON.stringify({ language: "en", defaultFrameRate: 30, defaultImageDuration: 5 }),
        "utf8",
      );
      const html2 = await (await fetch(`${srv.baseUrl}/editor`)).text();
      expect(html2).toContain('"language":"en","defaultFrameRate":30,"defaultImageDuration":5');

      const jsRes = await fetch(`${srv.baseUrl}/app.js`);
      expect(jsRes.status).toBe(200);
      expect(await jsRes.text()).toContain("console.log('ok')");

      for (const blocked of [
        "/server.cjs",
        "/app.js.map",
        "/.env",
        "/nested/.env.local",
        "/server%2ecjs",
        "/server.%63js",
        "/app.js.%6dap",
        "/server.cjs.",
        "/server.cjs.%20.",
        "/nested%5c.env.local",
        "/server%252ecjs",
      ]) {
        const res = await fetch(`${srv.baseUrl}${blocked}`);
        expect(res.status, `GET ${blocked}`).toBe(404);
      }

      for (const badReq of ["/%E0%A4%A", "/foo%00.js"]) {
        const res = await fetch(`${srv.baseUrl}${badReq}`);
        expect(res.status, `GET ${badReq}`).toBe(400);
        expect(await res.json()).toEqual({ error: "Bad Request" });
      }

      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("defers legacy load, preserves raw streams, suppresses second port/ready/listeners, strips Xwe GET *, unrefs timers, and swaps cached token", async () => {
    const temp = makeTempDir("catcut-be-bridge-");
    const distDir = makeDistDir(temp);
    const intervalCleared = vi.fn();
    let capturedRawBody: Buffer | null = null;
    let seenLegacyHeader: string | undefined;
    let legacyListenCalled = false;
    let legacyReadyCalled = false;
    let timerUnrefCalled = false;
    let capturedIntervalId: ReturnType<typeof setInterval> | null = null;

    const origReady = (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady;
    (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady = () => {
      legacyReadyCalled = true;
    };

    const uncaughtBefore = process.listenerCount("uncaughtException");
    const unhandledBefore = process.listenerCount("unhandledRejection");
    const sigtermBefore = process.listenerCount("SIGTERM");
    const sigintBefore = process.listenerCount("SIGINT");

    const loader = () => {
      const legacyToken = process.env.CATCUT_SESSION_TOKEN || "";
      const fakeLegacy = express();
      fakeLegacy.use((req, res, next) => {
        if (req.headers["x-catcut-session"] !== legacyToken) {
          res.status(403).json({ error: "Forbidden" });
          return;
        }
        next();
      });
      fakeLegacy.post("/api/raw-upload", (req, res) => {
        seenLegacyHeader = req.headers["x-catcut-session"] as string | undefined;
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          capturedRawBody = Buffer.concat(chunks);
          res.json({ bytes: capturedRawBody.length, hex: capturedRawBody.toString("hex") });
        });
      });

      const timer = setInterval(() => {}, 60_000);
      capturedIntervalId = timer;
      timerUnrefCalled = !timer.hasRef();

      process.on("uncaughtException", () => {});
      process.on("unhandledRejection", () => {});
      process.once("SIGTERM", () => {});
      process.once("SIGINT", () => {});

      const stub = http.createServer(fakeLegacy);
      // Simulate Xwe() appending static/SPA GET * after createServer(du)
      fakeLegacy.get("*", (_req, res) => {
        res.status(200).send("LEGACY_SPA_HIJACK");
      });
      stub.listen(6599, "127.0.0.1", () => {
        legacyListenCalled = true;
        (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady?.();
      });
      return fakeLegacy;
    };

    const instance = createApp({
      appDataDir: temp,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: "legacy-frozen-token",
      env: { CATCUT_ALLOW_LEGACY_FALLBACK: "1" },
      legacyLoader: loader,
    });
    const srv = await listenEphemeral(instance.app);

    try {
      expect(instance.isLegacyLoaded()).toBe(false);

      const payload = Buffer.from([0x00, 0x01, 0x02, 0xff, 0xfe]);
      const uploadRes = await fetch(`${srv.baseUrl}/api/raw-upload`, {
        method: "POST",
        headers: {
          "x-catcut-session": "legacy-frozen-token",
          "content-type": "application/octet-stream",
        },
        body: payload,
      });
      expect(uploadRes.status).toBe(200);
      expect(await uploadRes.json()).toEqual({ bytes: 5, hex: payload.toString("hex") });
      expect(seenLegacyHeader).toBe("legacy-frozen-token");
      expect(instance.isLegacyLoaded()).toBe(true);
      expect(legacyListenCalled).toBe(false);
      expect(legacyReadyCalled).toBe(false);
      expect(timerUnrefCalled).toBe(true);

      // Duplicate process listeners added during require must be stripped.
      expect(process.listenerCount("uncaughtException")).toBe(uncaughtBefore);
      expect(process.listenerCount("unhandledRejection")).toBe(unhandledBefore);
      expect(process.listenerCount("SIGTERM")).toBe(sigtermBefore);
      expect(process.listenerCount("SIGINT")).toBe(sigintBefore);

      // Unmatched /api/* must return JSON 404, NOT SPA HTML or legacy hijack.
      const missingApi = await fetch(`${srv.baseUrl}/api/does-not-exist-xyz`, {
        headers: { "x-catcut-session": "legacy-frozen-token" },
      });
      expect(missingApi.status).toBe(404);
      expect(await missingApi.json()).toEqual({ error: "Not Found" });

      // Non-API route must serve TS index.html, NOT legacy GET * hijack.
      const spaRes = await fetch(`${srv.baseUrl}/some/client/route`);
      expect(spaRes.status).toBe(200);
      const spaText = await spaRes.text();
      expect(spaText).toContain("window.__CATCUT_BOOT_PREFS__");
      expect(spaText).not.toContain("LEGACY_SPA_HIJACK");

      // Cleanup on dispose must clear tracked interval.
      const origClear = globalThis.clearInterval;
      globalThis.clearInterval = ((id?: ReturnType<typeof setInterval>) => {
        if (id === capturedIntervalId) intervalCleared();
        return origClear(id);
      }) as typeof globalThis.clearInterval;
      try {
        instance.dispose();
      } finally {
        globalThis.clearInterval = origClear;
      }
      expect(intervalCleared).toHaveBeenCalledTimes(1);
    } finally {
      if (origReady) {
        (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady = origReady;
      } else {
        delete (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady;
      }
      await srv.close();
      instance.dispose();
    }
  });

  it("matches exact 177 legacy routes with zero duplicates and zero /api/* swallowed by SPA fallback", async () => {
    const temp = makeTempDir("catcut-be-routes-");
    const distDir = makeDistDir(temp);
    const snapshot = JSON.parse(
      readFileSync(path.join(ROOT, "tests", "snapshots", "legacy-routes.snapshot.json"), "utf8"),
    ) as {
      summary: {
        totalRegistrations: number;
        apiRegistrations: number;
        staticGetRegistrations: number;
        uniqueApiPaths: number;
      };
      routes: Array<{ method: string; path: string }>;
    };

    const app1 = createApp({
      appDataDir: temp,
      resourcesDir: path.join(ROOT, "out", "runtime"),
      activeDistDir: distDir,
      sessionToken: "token-first-app",
      legacyPath: LEGACY_SERVER_SRC,
    });
    const app2 = createApp({
      appDataDir: temp,
      resourcesDir: path.join(ROOT, "out", "runtime"),
      activeDistDir: distDir,
      sessionToken: "token-second-app",
      legacyPath: LEGACY_SERVER_SRC,
    });

    try {
      expect(app1.isLegacyLoaded()).toBe(false);
      const tsRoutes = app1.getRegisteredRoutes({ loadLegacy: false });
      expect(tsRoutes).toHaveLength(177);
      const routes = app1.getRegisteredRoutes({ loadLegacy: true });
      expect(app1.isLegacyLoaded()).toBe(true);
      expect(routes).toHaveLength(177);
      expect(routes.length - tsRoutes.length).toBe(0);
      expect(routes).toEqual(snapshot.routes);

      const apiRoutes = routes.filter((r) => r.path.startsWith("/api"));
      const staticGetRoutes = routes.filter((r) => !r.path.startsWith("/api") && r.method === "GET");
      const uniqueApiPaths = new Set(apiRoutes.map((r) => r.path));
      const uniqueMethodPath = new Set(routes.map((r) => `${r.method} ${r.path}`));
      expect(apiRoutes).toHaveLength(165);
      expect(staticGetRoutes).toHaveLength(12);
      expect(uniqueApiPaths.size).toBe(155);
      expect(uniqueMethodPath.size).toBe(177);

      // Verify second app with different token still delegates cleanly to cached legacy app.
      const srv2 = await listenEphemeral(app2.app);
      try {
        const res = await fetch(`${srv2.baseUrl}/api/auto-captions/whisper-models`, {
          headers: { "x-catcut-session": "token-second-app" },
        });
        expect(res.status).toBe(200);

        const missingApi = await fetch(`${srv2.baseUrl}/api/nonexistent-phase2-check`, {
          headers: { "x-catcut-session": "token-second-app" },
        });
        expect(missingApi.status).toBe(404);
        expect(await missingApi.json()).toEqual({ error: "Not Found" });
      } finally {
        await srv2.close();
      }
    } finally {
      app1.dispose();
      app2.dispose();
    }
  });

  it("startServer binds 127.0.0.1 in 6500..6599, triggers ready hook, runs cleanup on demand, and closes cleanly", async () => {
    const temp = makeTempDir("catcut-be-start-");
    const distDir = makeDistDir(temp);
    const jobsDir = path.join(temp, "jobs");
    const staleJobDir = path.join(jobsDir, "job_123");
    const seamsDir = path.join(jobsDir, "gl_seams", "seam_1");
    const publicDir = path.join(temp, "public");
    mkdirSync(staleJobDir, { recursive: true });
    mkdirSync(seamsDir, { recursive: true });
    mkdirSync(publicDir, { recursive: true });
    const oldMp4 = path.join(publicDir, "old.mp4");
    const freshMp4 = path.join(publicDir, "fresh.mp4");
    writeFileSync(oldMp4, "old");
    writeFileSync(freshMp4, "fresh");
    const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000);
    utimesSync(oldMp4, twoHoursAgo, twoHoursAgo);

    let readyHookFired = false;
    const origReady = (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady;
    (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady = () => {
      readyHookFired = true;
    };

    const started = await startServer({
      appDataDir: temp,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: "start-tok",
      startupCleanupDelayMs: 10,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1", CATCUT_ALLOW_LEGACY_FALLBACK: "1" },
    });

    try {
      expect(started.port).toBeGreaterThanOrEqual(6500);
      expect(started.port).toBeLessThanOrEqual(6599);
      expect(started.baseUrl).toBe(`http://127.0.0.1:${started.port}`);
      expect(readyHookFired).toBe(true);

      const res = await fetch(`${started.baseUrl}/`);
      expect(res.status).toBe(200);

      await new Promise((resolve) => setTimeout(resolve, 60));
      expect(existsSync(staleJobDir)).toBe(false);
      expect(existsSync(seamsDir)).toBe(false);
      expect(existsSync(oldMp4)).toBe(false);
      expect(existsSync(freshMp4)).toBe(true);
    } finally {
      if (origReady) {
        (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady = origReady;
      } else {
        delete (globalThis as { __catcutServerReady?: () => void }).__catcutServerReady;
      }
      await started.close();
    }
  });

  it("compiles out/backend/server.cjs with zero disallowed require/import/createRequire leaks", () => {
    expect(existsSync(BUILT_BACKEND), `Missing compiled backend bundle: ${BUILT_BACKEND}`).toBe(true);
    expect(findDisallowedBundleRequires(readFileSync(BUILT_BACKEND, "utf8"))).toEqual([]);
  });

  it("blocks x-catcut-session swap on unauthenticated/tokenless requests and restores swapped headers across async handlers", async () => {
    const temp = makeTempDir("catcut-be-swap-");
    const distDir = makeDistDir(temp);
    const stubAuthPath = path.join(temp, "stub-auth.cjs");
    writeFileSync(
      stubAuthPath,
      [
        'const http = require("node:http");',
        'const fake = (req, res, next) => {',
        '  setTimeout(() => {',
        '    const seen = req.headers["x-catcut-session"] ?? null;',
        '    if (req.path === "/api/auth/callback" || req.path === "/test_dialogues/sample.txt" || req.path === "/api/echo-token") {',
        '      res.status(200).json({ seen });',
        '      return;',
        '    }',
        '    next();',
        '  }, 10);',
        '};',
        'http.createServer(fake).listen(0, "127.0.0.1");',
      ].join("\n"),
      "utf8",
    );

    const appLegacy = createApp({
      appDataDir: temp,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: "legacy-secret",
      legacyPath: stubAuthPath,
    });
    const appOtherCaller = createApp({
      appDataDir: temp,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: "caller-own-token",
      env: { CATCUT_ALLOW_LEGACY_FALLBACK: "1" },
      legacyPath: stubAuthPath,
    });
    const appTokenless = createApp({
      appDataDir: temp,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: "",
      env: { CATCUT_ALLOW_LEGACY_FALLBACK: "1" },
      legacyPath: stubAuthPath,
    });

    // Warm shared cache with appLegacy so capturedSessionToken === "legacy-secret".
    appLegacy.getRegisteredRoutes({ loadLegacy: true });
    const srvOther = await listenEphemeral(appOtherCaller.app);
    const srvTokenless = await listenEphemeral(appTokenless.app);
    try {
      const callbackRes = await fetch(`${srvOther.baseUrl}/api/auth/callback`);
      expect(callbackRes.status).toBe(400);
      expect(await callbackRes.text()).not.toContain("legacy-secret");
      expect((await fetch(`${srvOther.baseUrl}/test_dialogues/sample.txt`)).status).toBe(404);
      expect(
        await (
          await fetch(`${srvOther.baseUrl}/api/echo-token`, {
            headers: { "x-catcut-session": "caller-own-token" },
          })
        ).json(),
      ).toEqual({ seen: "legacy-secret" });

      // Tokenless instance sharing cached legacy module must NOT inject "legacy-secret".
      expect(await (await fetch(`${srvTokenless.baseUrl}/api/echo-token`)).json()).toEqual({ seen: null });

      // Async handler calling next() must restore original caller header before downstream middleware,
      // and legacyBridge itself must not swap token on unprotected /test_dialogues/ paths.
      const asyncCallerBridge = createLegacyBridge({
        sessionToken: "caller-own-token",
        legacyPath: stubAuthPath,
        appDataDir: temp,
        resourcesDir: temp,
      });
      const asyncTestApp = express();
      asyncTestApp.use((req, res, next) => asyncCallerBridge.handleRequest(req, res, next));
      asyncTestApp.use((req, res) => {
        res.json({ restored: req.headers["x-catcut-session"] ?? null });
      });
      const srvAsync = await listenEphemeral(asyncTestApp);
      try {
        expect(await (await fetch(`${srvAsync.baseUrl}/api/auth/callback`)).json()).toEqual({ seen: null });
        expect(await (await fetch(`${srvAsync.baseUrl}/test_dialogues/sample.txt`)).json()).toEqual({ seen: null });
        const res = await fetch(`${srvAsync.baseUrl}/api/unmatched-after-async`, {
          headers: { "x-catcut-session": "caller-own-token" },
        });
        expect(await res.json()).toEqual({ restored: "caller-own-token" });
      } finally {
        await srvAsync.close();
        asyncCallerBridge.dispose();
      }
    } finally {
      await srvTokenless.close();
      await srvOther.close();
      appTokenless.dispose();
      appOtherCaller.dispose();
      appLegacy.dispose();
    }
  });

  it("refcounts shared legacy entries, clears timers on failing loaders, preserves env overrides, and leaves RESOURCES_DIR untouched", () => {
    const temp = makeTempDir("catcut-be-refcount-");
    const otherTemp = makeTempDir("catcut-be-refcount-other-");
    const stubModulePath = path.join(temp, "stub-legacy.cjs");
    writeFileSync(
      stubModulePath,
      [
        'const http = require("node:http");',
        'globalThis.__stubLoadCount = (globalThis.__stubLoadCount || 0) + 1;',
        'globalThis.__stubIntervalId = setInterval(() => {}, 60000);',
        'const app = (req, res, next) => next();',
        'const server = http.createServer(app);',
        'server.listen(0, "127.0.0.1");',
      ].join("\n"),
      "utf8",
    );
    (globalThis as Record<string, unknown>).__stubLoadCount = 0;

    const origResources = process.env.RESOURCES_DIR;
    const origAppData = process.env.APP_DATA_DIR;
    const origUserData = process.env.ELECTRON_USER_DATA;
    const origToken = process.env.CATCUT_SESSION_TOKEN;
    const origNodeEnv = process.env.NODE_ENV;
    delete process.env.RESOURCES_DIR;
    process.env.NODE_ENV = "test";

    const b1 = createLegacyBridge({
      legacyPath: stubModulePath,
      env: { APP_DATA_DIR: temp, CATCUT_SESSION_TOKEN: "env-tok-1" },
    });
    const b2 = createLegacyBridge({
      legacyPath: stubModulePath,
      env: { APP_DATA_DIR: temp, CATCUT_SESSION_TOKEN: "env-tok-2" },
    });

    try {
      b1.getLegacyApp();
      b2.getLegacyApp();
      expect((globalThis as Record<string, unknown>).__stubLoadCount).toBe(1);
      expect(process.env.RESOURCES_DIR).toBeUndefined();
      expect(process.env.APP_DATA_DIR).toBe(temp);
      expect(process.env.CATCUT_SESSION_TOKEN).toBe("env-tok-1");
      expect(process.env.NODE_ENV).toBe("test");

      // Conflicting active appDataDir for same legacyPath must fail explicitly.
      const conflicting = createLegacyBridge({
        legacyPath: stubModulePath,
        appDataDir: otherTemp,
      });
      expect(() => conflicting.getLegacyApp()).toThrow(/already active/);

      const capturedId = (globalThis as Record<string, unknown>).__stubIntervalId as ReturnType<typeof setInterval>;
      const cleared: unknown[] = [];
      const origClear = globalThis.clearInterval;
      globalThis.clearInterval = ((id?: ReturnType<typeof setInterval>) => {
        if (id === capturedId) cleared.push(id);
        return origClear(id);
      }) as typeof globalThis.clearInterval;
      try {
        // Disposing b1 twice must not kill b2's timers or decrement refCount twice.
        b1.dispose();
        b1.dispose();
        expect(cleared).toHaveLength(0);
        expect(process.env.APP_DATA_DIR).toBe(temp);

        // Disposing final consumer clears timers, evicts cache, and restores process.env.
        b2.dispose();
        expect(cleared).toHaveLength(1);
      } finally {
        globalThis.clearInterval = origClear;
      }

      if (origAppData === undefined) expect(process.env.APP_DATA_DIR).toBeUndefined();
      else expect(process.env.APP_DATA_DIR).toBe(origAppData);

      // Once refCount hit 0, another appDataDir can load stubModulePath cleanly.
      const b3 = createLegacyBridge({
        legacyPath: stubModulePath,
        appDataDir: otherTemp,
        resourcesDir: temp,
      });
      try {
        b3.getLegacyApp();
        expect((globalThis as Record<string, unknown>).__stubLoadCount).toBe(2);
        expect(process.env.RESOURCES_DIR).toBe(temp);
      } finally {
        b3.dispose();
      }

      // Throwing loader must immediately clear timers created before throwing.
      let failingTimer: ReturnType<typeof setInterval> | null = null;
      const failCleared = vi.fn();
      const origClear2 = globalThis.clearInterval;
      globalThis.clearInterval = ((id?: ReturnType<typeof setInterval>) => {
        if (id === failingTimer) failCleared();
        return origClear2(id);
      }) as typeof globalThis.clearInterval;
      try {
        const badBridge = createLegacyBridge({
          legacyLoader: () => {
            failingTimer = setInterval(() => {}, 60_000);
            throw new Error("boom");
          },
        });
        expect(() => badBridge.getLegacyApp()).toThrow("boom");
        expect(failCleared).toHaveBeenCalledTimes(1);
      } finally {
        globalThis.clearInterval = origClear2;
      }
    } finally {
      b1.dispose();
      b2.dispose();
      delete (globalThis as Record<string, unknown>).__stubLoadCount;
      delete (globalThis as Record<string, unknown>).__stubIntervalId;
      if (origResources === undefined) delete process.env.RESOURCES_DIR;
      else process.env.RESOURCES_DIR = origResources;
      if (origAppData === undefined) delete process.env.APP_DATA_DIR;
      else process.env.APP_DATA_DIR = origAppData;
      if (origUserData === undefined) delete process.env.ELECTRON_USER_DATA;
      else process.env.ELECTRON_USER_DATA = origUserData;
      if (origToken === undefined) delete process.env.CATCUT_SESSION_TOKEN;
      else process.env.CATCUT_SESSION_TOKEN = origToken;
      if (origNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = origNodeEnv;
    }
  });

  it("resolves ../ui and ../dist fallbacks and reloads index.html when active dist or mtime changes", async () => {
    const temp = makeTempDir("catcut-be-dist-");
    const uiBase = path.join(temp, "asar-root");
    const uiDir = path.join(uiBase, "ui");
    const distDirA = path.join(temp, "dist-a");
    const distDirB = path.join(temp, "dist-b");
    mkdirSync(uiDir, { recursive: true });
    mkdirSync(distDirA, { recursive: true });
    mkdirSync(distDirB, { recursive: true });
    writeFileSync(path.join(distDirA, "index.html"), "<html><head></head><body>DIST_A</body></html>", "utf8");
    writeFileSync(path.join(distDirB, "index.html"), "<html><head></head><body>DIST_B</body></html>", "utf8");

    expect(resolveDistDir({ env: {} }, path.join(temp, "empty-res"), uiBase)).toBe(path.resolve(uiDir));
    rmSync(uiDir, { recursive: true, force: true });
    const siblingDist = path.join(uiBase, "dist");
    mkdirSync(siblingDist, { recursive: true });
    expect(resolveDistDir({ env: {} }, path.join(temp, "empty-res"), uiBase)).toBe(path.resolve(siblingDist));

    const env: NodeJS.ProcessEnv = { CATCUT_ACTIVE_DIST: distDirA };
    const instance = createApp({ appDataDir: temp, resourcesDir: temp, env, sessionToken: "tok" });
    const srv = await listenEphemeral(instance.app);
    try {
      expect(await (await fetch(`${srv.baseUrl}/`)).text()).toContain("DIST_A");

      const updatedTime = new Date(Date.now() + 5_000);
      writeFileSync(path.join(distDirA, "index.html"), "<html><head></head><body>DIST_A_V2</body></html>", "utf8");
      utimesSync(path.join(distDirA, "index.html"), updatedTime, updatedTime);
      expect(await (await fetch(`${srv.baseUrl}/`)).text()).toContain("DIST_A_V2");

      env.CATCUT_ACTIVE_DIST = distDirB;
      expect(await (await fetch(`${srv.baseUrl}/`)).text()).toContain("DIST_B");
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("handles invalid error statuses, 416 range errors, and headersSent delegation", async () => {
    const temp = makeTempDir("catcut-be-err-");
    const distDir = makeDistDir(temp);
    const instance = createApp({
      appDataDir: temp,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: "",
      env: { CATCUT_ALLOW_LEGACY_FALLBACK: "1" },
      legacyLoader: () => {
        const fake = express();
        fake.get("/api/err-bad-status", (_req, _res, next) => {
          next(Object.assign(new Error("bad status"), { status: 200 }));
        });
        fake.get("/api/err-416", (_req, _res, next) => {
          next(Object.assign(new Error("range"), { name: "RangeNotSatisfiableError", length: -5 }));
        });
        fake.get("/api/err-status-code", (_req, _res, next) => {
          next(Object.assign(new Error("teapot"), { statusCode: 418 }));
        });
        fake.get("/api/err-headers-sent", (_req, res, next) => {
          res.status(200).write("partial");
          next(new Error("after headers"));
        });
        return fake;
      },
    });
    const srv = await listenEphemeral(instance.app);
    try {
      const bad = await fetch(`${srv.baseUrl}/api/err-bad-status`);
      expect(bad.status).toBe(500);
      expect(await bad.json()).toEqual({ error: "bad status" });

      const r416 = await fetch(`${srv.baseUrl}/api/err-416`);
      expect(r416.status).toBe(416);
      expect(r416.headers.get("content-range")).toBe("bytes */0");

      const sc = await fetch(`${srv.baseUrl}/api/err-status-code`);
      expect(sc.status).toBe(418);
      expect(await sc.json()).toEqual({ error: "teapot" });

      const sentResult = await new Promise<{ statusCode?: number; body: string; closed: boolean }>((resolve) => {
        const req = http.get(`${srv.baseUrl}/api/err-headers-sent`, (res) => {
          let body = "";
          res.on("data", (chunk: Buffer) => {
            body += chunk.toString("utf8");
          });
          res.on("error", () => resolve({ statusCode: res.statusCode, body, closed: true }));
          res.on("close", () => resolve({ statusCode: res.statusCode, body, closed: true }));
          res.on("end", () => resolve({ statusCode: res.statusCode, body, closed: true }));
        });
        req.on("error", () => resolve({ body: "", closed: true }));
      });
      expect(sentResult.statusCode).toBe(200);
      expect(sentResult.body).toBe("partial");
      expect(sentResult.closed).toBe(true);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("checks electron imports and bundle require/import/createRequire invariants via AST", () => {
    expect(findElectronImportViolations('import type { App } from "electron";', "src/backend/a.ts")).toEqual([]);
    expect(findElectronImportViolations('import { type BrowserWindow } from "electron";', "src/backend/a.ts")).toEqual([]);
    expect(findElectronImportViolations('export type { App } from "electron";', "src/backend/a.ts")).toEqual([]);
    expect(
      findElectronImportViolations('function get() { return require("electron"); }', "src/backend/platform/adapters.ts"),
    ).toEqual([]);
    expect(findElectronImportViolations('const e = require("electron");', "src/backend/platform/adapters.ts")).toHaveLength(1);
    expect(findElectronImportViolations('import\nfoo from "electron/main"', "src/backend/a.ts")).toHaveLength(1);
    expect(findElectronImportViolations("const e = import(`electron/${sub}`);", "src/backend/a.ts")).toHaveLength(1);

    expect(findDisallowedBundleRequires('const p = import("pkg");')).toEqual(['import("pkg")']);
    expect(findDisallowedBundleRequires('const r = createRequire("/tmp/x");')).toEqual(['createRequire("/tmp/x")']);
    expect(findDisallowedBundleRequires('const m = module.require("pkg");')).toEqual(['module.require("pkg")']);
    expect(findDisallowedBundleRequires("const x = require(name);")).toEqual(["require(name)"]);
    expect(
      findDisallowedBundleRequires(
        'function View() { var fn = require(mod).__express; return fn; }',
      ),
    ).toEqual([]);
    expect(
      findDisallowedBundleRequires(
        'function loadLegacyModuleGuarded() { const reqFromPath = (0, import_node_module.createRequire)(__filename); return reqFromPath; }',
      ),
    ).toEqual([]);
  });
});
