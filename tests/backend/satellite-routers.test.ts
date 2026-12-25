import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import http from "node:http";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTempDirManager } from "../helpers/temp-dir";
import { createApp } from "../../src/backend/app/createApp";
import { createAuthRouter } from "../../src/backend/auth/router";
import { createBrollRouter } from "../../src/backend/broll/router";
import { createDashboardReadsRouter } from "../../src/backend/dashboard-reads/router";
import { createPathResolver } from "../../src/backend/core/paths";
import { createSettingsService } from "../../src/backend/core/settings";
import { createDebugLogRouter } from "../../src/backend/debug-log/router";
import { createFeedbackRouter } from "../../src/backend/feedback/router";
import {
  createSecretStore,
  type SafeStoragePortLike,
  type SecretStore,
} from "../../src/backend/platform/adapters";
import { createSystemRouter, sortGeminiModels } from "../../src/backend/system/router";
import { createFilmstripTelemetryStore } from "../../src/backend/telemetry/router";
import { createUpdateRouter } from "../../src/backend/update/router";
import {
  isSafeStorageRequestMessage,
  SAFE_STORAGE_RESPONSE_MESSAGE_TYPE,
} from "../../src/shared/contracts/ipc/backend-messages";
import express from "express";

const ROOT = path.resolve(__dirname, "../..");
const LEGACY_SERVER_SRC = path.join(ROOT, "src", "backend", "server.cjs");
const { makeTempDir, cleanupTempDirs } = createTempDirManager("catcut-sat-");

function makeDistDir(root: string): string {
  const distDir = path.join(root, "dist");
  mkdirSync(distDir, { recursive: true });
  writeFileSync(
    path.join(distDir, "index.html"),
    "<!doctype html><html><head><title>CatCut</title></head><body><div id='root'></div></body></html>",
    "utf8",
  );
  return distDir;
}

async function listenEphemeral(app: express.Express): Promise<{ baseUrl: string; port: number; close: () => Promise<void> }> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Expected numeric loopback address");
  }
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    port: addr.port,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.closeAllConnections?.();
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

function makeRpcPort() {
  const emitter = new EventEmitter();
  const ops: string[] = [];
  const port: SafeStoragePortLike = {
    on: (event, listener) => emitter.on(event, listener),
    off: (event, listener) => emitter.off(event, listener),
    postMessage(msg: unknown) {
      if (!isSafeStorageRequestMessage(msg)) return;
      ops.push(msg.op);
      if (msg.op === "isEncryptionAvailable") {
        emitter.emit("message", {
          data: { type: SAFE_STORAGE_RESPONSE_MESSAGE_TYPE, id: msg.id, ok: true, result: true },
        });
      } else if (msg.op === "encryptString") {
        emitter.emit("message", {
          data: {
            type: SAFE_STORAGE_RESPONSE_MESSAGE_TYPE,
            id: msg.id,
            ok: true,
            result: Buffer.from(`rpc:${msg.payload}`, "utf8").toString("base64"),
          },
        });
      } else if (msg.op === "decryptString") {
        const plain = Buffer.from(msg.payload ?? "", "base64").toString("utf8").replace(/^rpc:/, "");
        emitter.emit("message", {
          data: { type: SAFE_STORAGE_RESPONSE_MESSAGE_TYPE, id: msg.id, ok: true, result: plain },
        });
      }
    },
  };
  return { port, ops };
}

function requestWithHost(
  port: number,
  method: string,
  reqPath: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; body: string; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: "127.0.0.1", port, method, path: reqPath, headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (chunk: Buffer) => chunks.push(chunk));
      res.on("end", () =>
        resolve({
          status: res.statusCode ?? 0,
          body: Buffer.concat(chunks).toString("utf8"),
          headers: res.headers,
        }),
      );
    });
    req.on("error", reject);
    req.end();
  });
}

afterEach(() => {
  cleanupTempDirs();
});

describe("Phase 2.5 satellite routers (CATCUT_FORBID_LEGACY_LOAD=1)", () => {
  it("serves system paths, favorites, masked settings/reset, verify-and-list-models, cache, diagnostic, and benchmark routes without legacy load", async () => {
    const temp = makeTempDir("catcut-sys-");
    const appDataDir = path.join(temp, "MyCut", "User Data");
    const outsideDir = path.join(temp, "outside");
    const distDir = makeDistDir(temp);
    mkdirSync(appDataDir, { recursive: true });
    mkdirSync(outsideDir, { recursive: true });
    writeFileSync(path.join(outsideDir, "keep.txt"), "do-not-delete", "utf8");

    const env: NodeJS.ProcessEnv = {
      CATCUT_FORBID_LEGACY_LOAD: "1",
      LOCALAPPDATA: temp,
      GEMINI_API_KEY: "env-only-gemini-key",
    };
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      expect(init?.redirect).toBe("error");
      const headers = new Headers(init?.headers);
      expect(headers.get("x-goog-api-key")).toBe("super-secret-verify-key");
      return new Response(
        JSON.stringify({
          models: [
            { name: "models/gemini-2.5-flash", displayName: "Gemini 2.5 Flash" },
            { name: "models/text-embedding-004", displayName: "Embedding" },
            { name: "models/gemini-flash-latest", displayName: "Gemini Flash Latest" },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const token = "sat-tok";
    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: token,
      env,
      homedir: temp,
      fetch: fetchMock as unknown as typeof globalThis.fetch,
    });
    const srv = await listenEphemeral(instance.app);
    const authHeaders = { "x-catcut-session": token, "content-type": "application/json" };

    try {
      // Paths
      const pathsRes = await fetch(`${srv.baseUrl}/api/system/paths`, { headers: authHeaders });
      expect(pathsRes.status).toBe(200);
      expect(await pathsRes.json()).toEqual({
        home: temp.replace(/\\/g, "/"),
        downloads: path.join(temp, "Downloads").replace(/\\/g, "/"),
      });

      // Font favorites validation & persistence
      const badFontFav = await fetch(`${srv.baseUrl}/api/font-favorites`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ favorites: "Inter" }),
      });
      expect(badFontFav.status).toBe(400);
      const saveFontFav = await fetch(`${srv.baseUrl}/api/font-favorites`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ favorites: ["Inter", "Be Vietnam Pro"] }),
      });
      expect(saveFontFav.status).toBe(200);
      expect(await (await fetch(`${srv.baseUrl}/api/font-favorites`, { headers: authHeaders })).json()).toEqual({
        favorites: ["Inter", "Be Vietnam Pro"],
      });

      // App favorites validation & persistence
      const badFav = await fetch(`${srv.baseUrl}/api/favorites`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ stickers: "not-an-array" }),
      });
      expect(badFav.status).toBe(400);
      const saveFav = await fetch(`${srv.baseUrl}/api/favorites`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ stickers: ["star"] }),
      });
      expect(saveFav.status).toBe(200);
      const getFav = (await (await fetch(`${srv.baseUrl}/api/favorites`, { headers: authHeaders })).json()) as {
        stickers: string[];
        effects: string[];
      };
      expect(getFav.stickers).toEqual(["star"]);
      expect(getFav.effects).toContain("blur");

      // Preserve unknown keys on disk & mask secrets + keep GEMINI_API_KEY env-only
      writeFileSync(
        path.join(appDataDir, "server_config.json"),
        JSON.stringify({ futureFlag: "preserve-me", language: "en", telemetryEnabled: false }),
        "utf8",
      );
      const postSettings = await fetch(`${srv.baseUrl}/api/settings`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          language: "vi",
          defaultFrameRate: 60,
          r2PublicDomain: "off",
          favoriteFilters: ["vintage", "mono"],
          unknownPostField: "ignore-me",
          aiKeys: [{ id: "k1", provider: "gemini", key: "stored-secret-key", enabled: true }],
          ttsSettings: {
            processingDevice: "cpu",
            providers: [{ id: "elevenlabs", name: "ElevenLabs", enabled: true, apiKey: "el-secret-key" }],
          },
        }),
      });
      expect(postSettings.status).toBe(200);
      const postBody = (await postSettings.json()) as { settings: Record<string, unknown> };
      expect(postBody.settings.r2PublicDomain).toBe("");
      expect(postBody.settings.favoriteFilters).toEqual(["vintage", "mono"]);
      expect(postBody.settings.apiKey).toBeUndefined();
      expect(JSON.stringify(postBody)).not.toContain("stored-secret-key");
      expect(JSON.stringify(postBody)).not.toContain("el-secret-key");
      expect(JSON.stringify(postBody)).not.toContain("env-only-gemini-key");

      const diskCfg = JSON.parse(readFileSync(path.join(appDataDir, "server_config.json"), "utf8")) as Record<string, unknown>;
      expect(diskCfg.futureFlag).toBe("preserve-me");
      expect(diskCfg.unknownPostField).toBeUndefined();
      expect(diskCfg.apiKey).toBe("stored-secret-key");

      const getSettings = (await (await fetch(`${srv.baseUrl}/api/settings`, { headers: authHeaders })).json()) as Record<
        string,
        unknown
      >;
      expect(getSettings.hasApiKey).toBe(true);
      expect(getSettings.favoriteFilters).toEqual(["vintage", "mono"]);
      expect(getSettings.apiKey).toBeUndefined();
      expect(getSettings.telemetryEnabled).toBe(false);
      expect(typeof getSettings.resolvedAutoDevice).toBe("string");

      // Reset masks secrets in response and preserves existing disk secrets
      const resetRes = (await (
        await fetch(`${srv.baseUrl}/api/settings/reset`, { method: "POST", headers: authHeaders })
      ).json()) as { success: boolean; config: Record<string, unknown> };
      expect(resetRes.success).toBe(true);
      expect(resetRes.config.apiKey).toBeUndefined();
      expect(resetRes.config.hasApiKey).toBe(true);
      expect(JSON.stringify(resetRes)).not.toContain("stored-secret-key");
      expect(JSON.stringify(resetRes)).not.toContain("el-secret-key");
      expect(JSON.stringify(resetRes)).not.toContain("env-only-gemini-key");

      // verify-and-list-models success + sorting
      expect(
        sortGeminiModels([
          { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash" },
          { id: "gemini-flash-latest", name: "Gemini Flash Latest" },
        ])[0]?.id,
      ).toBe("gemini-flash-latest");

      const verifyRes = await fetch(`${srv.baseUrl}/api/verify-and-list-models`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ apiKey: "super-secret-verify-key" }),
      });
      expect(verifyRes.status).toBe(200);
      const verifyBody = (await verifyRes.json()) as { success: boolean; models: Array<{ id: string }> };
      expect(verifyBody.success).toBe(true);
      expect(verifyBody.models.map((m) => m.id)).toEqual(["gemini-flash-latest", "gemini-2.5-flash"]);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // verify-and-list-models rejects unsupported provider and insecure URL without outbound call
      expect(
        (
          await fetch(`${srv.baseUrl}/api/verify-and-list-models`, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ apiKey: "k", provider: "openai" }),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await fetch(`${srv.baseUrl}/api/verify-and-list-models`, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ apiKey: "k", baseUrl: "http://evil.example.com" }),
          })
        ).status,
      ).toBe(400);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // verify-and-list-models scrubs secret from thrown errors
      const leakyKey = "AIzaTestLeakSecretKey123456";
      const failApp = express();
      const paths = createPathResolver({ appDataDir, resourcesDir: temp, env, homedir: temp });
      const settings = createSettingsService({ paths, env });
      failApp.use(
        createSystemRouter({
          paths,
          settings,
          runtime: {
            getResolvedAutoTtsDevice: () => "cpu",
            setConfiguredTtsDevice: () => "auto",
            getBestFastEncoder: async () => ({
              name: "CPU",
              isGpu: false,
              clipFlags: "",
              getClipFlags: () => "",
              finalVideoFlags: () => "",
            }),
          },
          env,
          verifyTimeoutMs: 30,
          fetch: (async () => {
            throw new Error(`Upstream failed for key ${leakyKey} (${encodeURIComponent(leakyKey)})`);
          }) as unknown as typeof globalThis.fetch,
        }),
      );
      const failSrv = await listenEphemeral(failApp);
      try {
        const errRes = await fetch(`${failSrv.baseUrl}/api/verify-and-list-models`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ apiKey: leakyKey }),
        });
        expect(errRes.status).toBe(400);
        const errBody = await errRes.json();
        expect(JSON.stringify(errBody)).not.toContain(leakyKey);
        expect(JSON.stringify(errBody)).toContain("[REDACTED]");
      } finally {
        await failSrv.close();
      }

      // Cache info + clear-cache (skips proxies & symlinks, honors olderThanDays)
      const projectDir = path.join(appDataDir, "Projects", "Demo");
      const cacheDir = path.join(projectDir, "cache");
      const proxiesDir = path.join(cacheDir, "proxies");
      const appCacheDir = path.join(appDataDir, "Cache");
      mkdirSync(proxiesDir, { recursive: true });
      mkdirSync(appCacheDir, { recursive: true });
      writeFileSync(path.join(projectDir, "project_config.json"), JSON.stringify({ id: "cc_1", name: "Demo" }), "utf8");
      const oldThumb = path.join(cacheDir, "old.jpg");
      const newThumb = path.join(cacheDir, "new.jpg");
      const proxyFile = path.join(proxiesDir, "keep_proxy720p.mp4");
      const appCacheFile = path.join(appCacheDir, "entry.bin");
      writeFileSync(oldThumb, "1234567890", "utf8");
      writeFileSync(newThumb, "12345", "utf8");
      writeFileSync(proxyFile, "proxy-keep", "utf8");
      writeFileSync(appCacheFile, "cache-bytes", "utf8");
      const oldDate = new Date(Date.now() - 10 * 24 * 60 * 60 * 1_000);
      utimesSync(oldThumb, oldDate, oldDate);

      try {
        symlinkSync(outsideDir, path.join(cacheDir, "escape-link"), process.platform === "win32" ? "junction" : "dir");
      } catch {
        // Host may disallow junctions/symlinks.
      }

      const info = (await (await fetch(`${srv.baseUrl}/api/system/cache-info`, { headers: authHeaders })).json()) as {
        projectCount: number;
        totalBytes: number;
        appCache: { bytes: number };
      };
      expect(info.projectCount).toBe(1);
      expect(info.appCache.bytes).toBe(11);
      expect(info.totalBytes).toBe(26);

      const clearOld = (await (
        await fetch(`${srv.baseUrl}/api/system/clear-cache`, {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({ olderThanDays: 5 }),
        })
      ).json()) as { success: boolean; freedBytes: number };
      expect(clearOld.success).toBe(true);
      expect(existsSync(oldThumb)).toBe(false);
      expect(existsSync(newThumb)).toBe(true);
      expect(existsSync(proxyFile)).toBe(true);
      expect(existsSync(path.join(outsideDir, "keep.txt"))).toBe(true);

      const clearApp = (await (
        await fetch(`${srv.baseUrl}/api/system/clear-app-cache`, { method: "POST", headers: authHeaders })
      ).json()) as { success: boolean; freedBytes: number };
      expect(clearApp.success).toBe(true);
      expect(clearApp.freedBytes).toBe(11);
      expect(existsSync(appCacheFile)).toBe(false);

      // Diagnostic info
      const diag = (await (
        await fetch(`${srv.baseUrl}/api/system/diagnostic-info`, { headers: authHeaders })
      ).json()) as { cpu: { cores: number }; ram: { totalMb: number }; process: { nodeVersion: string }; encoder: { name: string } };
      expect(diag.cpu.cores).toBeGreaterThanOrEqual(1);
      expect(diag.ram.totalMb).toBeGreaterThan(0);
      expect(diag.process.nodeVersion).toBe(process.version);
      expect(typeof diag.encoder.name).toBe("string");

      // Benchmark report stays contained inside appDataDir/benchmarks (never repo cwd)
      const benchRes = (await (
        await fetch(`${srv.baseUrl}/api/benchmark/save-report`, {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify({ score: 99 }),
        })
      ).json()) as { success: boolean; file: string; path: string };
      expect(benchRes.success).toBe(true);
      expect(path.resolve(benchRes.path).startsWith(path.resolve(appDataDir, "benchmarks"))).toBe(true);
      expect(existsSync(benchRes.path)).toBe(true);

      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("handles debug-log redaction/204-in-production, broll containment, offline update defaults, and filmstrip telemetry", async () => {
    const temp = makeTempDir("catcut-sat-misc-");
    const appDataDir = path.join(temp, "User Data");
    const distDir = makeDistDir(temp);
    const uploadsDir = path.join(appDataDir, "uploads");
    const outsideDir = path.join(temp, "outside");
    mkdirSync(uploadsDir, { recursive: true });
    mkdirSync(outsideDir, { recursive: true });
    writeFileSync(path.join(outsideDir, "secret.mp4"), "outside", "utf8");

    const fetchMock = vi.fn(async () => {
      throw new Error("Outbound fetch must not be called when unconfigured");
    });
    const logs: string[] = [];
    const telemetry = createFilmstripTelemetryStore();
    telemetry.recordRequest();
    telemetry.recordSpawn();
    telemetry.recordCompleted();
    const token = "misc-tok";

    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: token,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1", NODE_ENV: "development" },
      fetch: fetchMock as unknown as typeof globalThis.fetch,
      debugLogger: (line) => logs.push(line),
      filmstripTelemetry: telemetry,
    });
    const srv = await listenEphemeral(instance.app);
    const authHeaders = { "x-catcut-session": token, "content-type": "application/json" };

    try {
      // Debug log redacts secrets and strips CRLF
      const dbg = await fetch(`${srv.baseUrl}/api/debug-log`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ type: "CUSTOM", apiKey: "secret-abc", note: "line1\r\nline2" }),
      });
      expect(dbg.status).toBe(200);
      expect(await dbg.json()).toEqual({ ok: true });
      expect(logs[0]).not.toContain("secret-abc");
      expect(logs[0]).toContain("[REDACTED]");
      expect(logs[0]).not.toMatch(/[\r\n]/);

      // Debug log returns 204 in production
      const prodApp = express();
      prodApp.use(createDebugLogRouter({ env: { NODE_ENV: "production" }, logger: (l) => logs.push(l) }));
      const prodSrv = await listenEphemeral(prodApp);
      try {
        const prodRes = await fetch(`${prodSrv.baseUrl}/api/debug-log`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ msg: "silent" }),
        });
        expect(prodRes.status).toBe(204);
        expect(logs).toHaveLength(1);
      } finally {
        await prodSrv.close();
      }

      // B-roll upload/list/delete/placeholder + containment
      expect(
        (
          await fetch(`${srv.baseUrl}/api/upload-broll`, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ name: "../escape.mp4", base64: Buffer.from("x").toString("base64") }),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await fetch(`${srv.baseUrl}/api/upload-broll`, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ name: "CON.mp4", base64: Buffer.from("x").toString("base64") }),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await fetch(`${srv.baseUrl}/api/upload-broll`, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ name: "bad.svg", base64: Buffer.from("<svg/>").toString("base64") }),
          })
        ).status,
      ).toBe(400);

      const uploadRes = await fetch(`${srv.baseUrl}/api/upload-broll`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ name: "clip.mp4", base64: Buffer.from("video-bytes").toString("base64") }),
      });
      expect(uploadRes.status).toBe(200);
      const uploaded = (await uploadRes.json()) as { success: boolean; file: { name: string } };
      expect(uploaded.success).toBe(true);

      const listRes = (await (await fetch(`${srv.baseUrl}/api/broll-files`, { headers: authHeaders })).json()) as {
        files: Array<{ name: string }>;
      };
      expect(listRes.files.map((f) => f.name)).toContain(uploaded.file.name);

      expect(
        (
          await fetch(`${srv.baseUrl}/api/delete-broll/${encodeURIComponent("missing.mp4")}`, {
            method: "DELETE",
            headers: authHeaders,
          })
        ).status,
      ).toBe(404);
      expect(
        (
          await fetch(`${srv.baseUrl}/api/delete-broll/${encodeURIComponent(uploaded.file.name)}`, {
            method: "DELETE",
            headers: authHeaders,
          })
        ).status,
      ).toBe(200);

      // Symlinked file in uploads must be rejected on delete
      try {
        const linkPath = path.join(uploadsDir, "linked.mp4");
        symlinkSync(path.join(outsideDir, "secret.mp4"), linkPath, "file");
        const delLink = await fetch(`${srv.baseUrl}/api/delete-broll/linked.mp4`, {
          method: "DELETE",
          headers: authHeaders,
        });
        expect(delLink.status).toBe(403);
        expect(existsSync(path.join(outsideDir, "secret.mp4"))).toBe(true);
      } catch {
        // Host may disallow file symlinks.
      }

      // Download placeholder sends redirect header without backend outbound fetch
      const phRes = await fetch(`${srv.baseUrl}/api/download-placeholder`, {
        headers: authHeaders,
        redirect: "manual",
      });
      expect(phRes.status).toBe(302);
      expect(phRes.headers.get("location")).toContain("mixkit");

      // Offline-safe update routes
      expect((await fetch(`${srv.baseUrl}/api/update/manifest`, { headers: authHeaders })).status).toBe(404);
      expect((await fetch(`${srv.baseUrl}/api/update/download-demo`, { headers: authHeaders })).status).toBe(404);
      expect(
        (
          await fetch(`${srv.baseUrl}/api/update/install`, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ version: "1.1.0" }),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await fetch(`${srv.baseUrl}/api/update/relaunch`, {
            method: "POST",
            headers: authHeaders,
          })
        ).status,
      ).toBe(400);

      // Filmstrip telemetry stats & reset
      const statsBefore = (await (
        await fetch(`${srv.baseUrl}/api/telemetry/filmstrip-stats`, { headers: authHeaders })
      ).json()) as { success: boolean; stats: { totalRequests: number; completedRequests: number; ffmpegSpawns: number }; activeServerFFmpegCount: number };
      expect(statsBefore).toEqual({
        success: true,
        stats: { totalRequests: 1, completedRequests: 1, ffmpegSpawns: 1, ffmpegAborts: 0, queuedDropped: 0 },
        activeServerFFmpegCount: 1,
      });
      const statsAfter = (await (
        await fetch(`${srv.baseUrl}/api/telemetry/filmstrip-stats/reset`, {
          method: "POST",
          headers: authHeaders,
        })
      ).json()) as { success: boolean; stats: { totalRequests: number } };
      expect(statsAfter.stats.totalRequests).toBe(0);

      expect(fetchMock).not.toHaveBeenCalled();
      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });

  it("enforces auth offline defaults, callback exemption, state/origin validation, and SecretStore RPC", async () => {
    const temp = makeTempDir("catcut-auth-");
    const appDataDir = path.join(temp, "User Data");
    const distDir = makeDistDir(temp);
    mkdirSync(appDataDir, { recursive: true });

    const offlineFetch = vi.fn(async () => {
      throw new Error("Auth must not call outbound network when unconfigured");
    });
    const token = "auth-tok";

    // Unconfigured default
    const offlineApp = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: token,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
      fetch: offlineFetch as unknown as typeof globalThis.fetch,
    });
    const offlineSrv = await listenEphemeral(offlineApp.app);
    try {
      const sess = await fetch(`${offlineSrv.baseUrl}/api/auth/session`, {
        headers: { "x-catcut-session": token },
      });
      expect(sess.status).toBe(200);
      expect(await sess.json()).toEqual({ configured: false, authenticated: false, user: null });

      const start = await fetch(`${offlineSrv.baseUrl}/api/auth/google/start`, {
        method: "POST",
        headers: { "x-catcut-session": token },
      });
      expect(await start.json()).toMatchObject({ ok: false, configured: false });

      // Callback must remain auth-exempt (not 403) without x-catcut-session
      const callback = await fetch(`${offlineSrv.baseUrl}/api/auth/callback`);
      expect(callback.status).toBe(400);
      expect(callback.status).not.toBe(403);
      expect(offlineFetch).not.toHaveBeenCalled();
      expect(offlineApp.isLegacyLoaded()).toBe(false);
    } finally {
      await offlineSrv.close();
      offlineApp.dispose();
    }

    // Configured flow with parentPort SecretStore RPC
    const { port, ops } = makeRpcPort();
    const secretStore = createSecretStore({ safeStorage: null, parentPort: port, isProduction: true });
    const configuredFetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      expect(init?.redirect).toBe("error");
      const target = String(url);
      if (target.endsWith("/auth/v1/token?grant_type=pkce")) {
        return new Response(
          JSON.stringify({
            access_token: "super-access-token",
            refresh_token: "super-refresh-token",
            expires_in: 3600,
            user: { id: "u1", email: "user@example.com", user_metadata: { full_name: "CatCut Tester" } },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (target.endsWith("/auth/v1/logout")) {
        return new Response("{}", { status: 200 });
      }
      throw new Error(`Unexpected fetch: ${target}`);
    });

    const authApp = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: token,
      env: {
        CATCUT_FORBID_LEGACY_LOAD: "1",
        SUPABASE_URL: "https://auth.example.com",
        SUPABASE_ANON_KEY: "anon-secret-key",
      },
      secretStore,
      fetch: configuredFetch as unknown as typeof globalThis.fetch,
    });
    const authSrv = await listenEphemeral(authApp.app);
    try {
      // Spoofed Host rejected
      const badHost = await requestWithHost(authSrv.port, "POST", "/api/auth/google/start", {
        host: "evil.example.com",
        "x-catcut-session": token,
      });
      expect(badHost.status).toBe(400);

      const startRes = await fetch(`${authSrv.baseUrl}/api/auth/google/start`, {
        method: "POST",
        headers: { "x-catcut-session": token },
      });
      const startBody = (await startRes.json()) as { ok: boolean; state: string; authUrl: string };
      expect(startBody.ok).toBe(true);
      expect(startBody.authUrl).toContain("https://auth.example.com/auth/v1/authorize?");

      // Missing state rejected (no global lastFlowState fallback)
      const missingState = await fetch(`${authSrv.baseUrl}/api/auth/callback?code=abc`);
      expect(missingState.status).toBe(400);

      // Spoofed Host on callback rejected
      const badCbHost = await requestWithHost(
        authSrv.port,
        "GET",
        `/api/auth/callback?code=abc&flow_state=${encodeURIComponent(startBody.state)}`,
        { host: "evil.example.com" },
      );
      expect(badCbHost.status).toBe(403);

      // Valid callback completes PKCE exchange and encrypts session via parentPort RPC
      const cbOk = await fetch(
        `${authSrv.baseUrl}/api/auth/callback?code=pkce-code&flow_state=${encodeURIComponent(startBody.state)}`,
      );
      expect(cbOk.status).toBe(200);
      const cbHtml = await cbOk.text();
      expect(cbHtml).toContain("CatCut Tester");
      expect(cbHtml).not.toContain("super-access-token");

      const sessionRaw = readFileSync(path.join(appDataDir, "auth_session.json"), "utf8");
      expect(sessionRaw).not.toContain("super-access-token");
      expect(sessionRaw).not.toContain("super-refresh-token");
      expect(ops).toContain("encryptString");

      // GET session returns user without leaking tokens
      const activeSess = await fetch(`${authSrv.baseUrl}/api/auth/session`, {
        headers: { "x-catcut-session": token },
      });
      const activeJson = await activeSess.json();
      expect(activeJson).toMatchObject({ configured: true, authenticated: true, user: { id: "u1", fullName: "CatCut Tester" } });
      expect(JSON.stringify(activeJson)).not.toContain("super-access-token");
      expect(JSON.stringify(activeJson)).not.toContain("anon-secret-key");
      expect(ops).toContain("decryptString");

      // Signout deletes local session and calls remote logout
      const outRes = await fetch(`${authSrv.baseUrl}/api/auth/signout`, {
        method: "POST",
        headers: { "x-catcut-session": token },
      });
      expect(outRes.status).toBe(200);
      expect(existsSync(path.join(appDataDir, "auth_session.json"))).toBe(false);
      expect(authApp.isLegacyLoaded()).toBe(false);
    } finally {
      await authSrv.close();
      authApp.dispose();
      secretStore.dispose();
    }
  });

  it("keeps feedback local by default (ADR 0009) and strips paths/secrets when webhook is configured", async () => {
    const temp = makeTempDir("catcut-fb-");
    const appDataDir = path.join(temp, "User Data");
    const distDir = makeDistDir(temp);
    const token = "fb-tok";

    const offlineFetch = vi.fn(async () => {
      throw new Error("Feedback must not call outbound workers when unconfigured");
    });

    const localApp = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: token,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
      fetch: offlineFetch as unknown as typeof globalThis.fetch,
    });
    const localSrv = await listenEphemeral(localApp.app);
    try {
      const empty = await fetch(`${localSrv.baseUrl}/api/feedback`, {
        method: "POST",
        headers: { "x-catcut-session": token, "content-type": "application/json" },
        body: JSON.stringify({ description: "" }),
      });
      expect(empty.status).toBe(400);

      const savedRes = await fetch(`${localSrv.baseUrl}/api/feedback`, {
        method: "POST",
        headers: { "x-catcut-session": token, "content-type": "application/json" },
        body: JSON.stringify({ type: "issue", description: "Button clipped" }),
      });
      expect(savedRes.status).toBe(200);
      expect(await savedRes.json()).toEqual({ ok: true, delivery: "local" });
      expect(offlineFetch).not.toHaveBeenCalled();
      expect(existsSync(path.join(appDataDir, "feedback"))).toBe(true);
      expect(localApp.isLegacyLoaded()).toBe(false);
    } finally {
      await localSrv.close();
      localApp.dispose();
    }

    let capturedPayload = "";
    const webhookFetch = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      expect(init?.redirect).toBe("error");
      capturedPayload = String(init?.body ?? "");
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    });

    const hookApp = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: token,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1", CATCUT_FEEDBACK_URL: "https://feedback.example.com/submit" },
      fetch: webhookFetch as unknown as typeof globalThis.fetch,
    });
    const hookSrv = await listenEphemeral(hookApp.app);
    try {
      const res = await fetch(`${hookSrv.baseUrl}/api/feedback`, {
        method: "POST",
        headers: { "x-catcut-session": token, "content-type": "application/json" },
        body: JSON.stringify({
          type: "issue",
          description: "Crash at C:\\Users\\FakeUser\\Videos\\clip.mp4 with AIzaTestFakeKey1234567890",
          apiKey: "should-be-dropped",
          logs: "raw-local-logs",
          projectConfig: {
            name: "project_config.json",
            content: JSON.stringify({
              id: "cc_1",
              projectDir: "C:\\Users\\FakeUser\\Projects\\p1",
              customApiKey: "secret-cfg-key",
              note: "loaded /home/test/media.mp4",
            }),
          },
        }),
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true, delivery: "webhook" });
      expect(webhookFetch).toHaveBeenCalledTimes(1);
      expect(capturedPayload).not.toContain("C:\\\\Users\\\\FakeUser");
      expect(capturedPayload).not.toContain("/home/test/media.mp4");
      expect(capturedPayload).not.toContain("AIzaTestFakeKey1234567890");
      expect(capturedPayload).not.toContain("should-be-dropped");
      expect(capturedPayload).not.toContain("secret-cfg-key");
      expect(capturedPayload).not.toContain("raw-local-logs");
      expect(hookApp.isLegacyLoaded()).toBe(false);
    } finally {
      await hookSrv.close();
      hookApp.dispose();
    }
  });
});

describe("Legacy fallback opt-in & zero-legacy default (Phase 5.5)", () => {
  it("keeps legacy unloaded by default (CATCUT_ALLOW_LEGACY_FALLBACK unset) and blocks legacy when CATCUT_FORBID_LEGACY_LOAD=1 overrides", async () => {
    const temp = makeTempDir("catcut-lazy-");
    const appDataDir = path.join(temp, "User Data");
    const distDir = makeDistDir(temp);
    mkdirSync(path.join(appDataDir, "uploads"), { recursive: true });
    const token = "lazy-tok";

    // 1. Default (CATCUT_ALLOW_LEGACY_FALLBACK unset): 177/177 TS routes served directly, unknown /api/* returns 404, zero legacy load.
    const defaultApp = createApp({
      appDataDir,
      resourcesDir: path.join(ROOT, "out", "runtime"),
      activeDistDir: distDir,
      sessionToken: token,
      legacyPath: LEGACY_SERVER_SRC,
    });
    const defaultSrv = await listenEphemeral(defaultApp.app);
    try {
      expect(defaultApp.isLegacyLoaded()).toBe(false);
      expect((await fetch(`${defaultSrv.baseUrl}/`)).status).toBe(200);
      expect((await fetch(`${defaultSrv.baseUrl}/api/system/paths`, { headers: { "x-catcut-session": token } })).status).toBe(200);
      expect((await fetch(`${defaultSrv.baseUrl}/api/settings`, { headers: { "x-catcut-session": token } })).status).toBe(200);
      expect((await fetch(`${defaultSrv.baseUrl}/api/tts/voices`, { headers: { "x-catcut-session": token } })).status).toBe(200);
      expect(
        (await fetch(`${defaultSrv.baseUrl}/api/cloned-voices/preview-pools`, { headers: { "x-catcut-session": token } })).status,
      ).toBe(200);
      expect((await fetch(`${defaultSrv.baseUrl}/api/export-video`, {
        method: "POST",
        headers: { "x-catcut-session": token, "content-type": "application/json" },
        body: "{}",
      })).status).toBe(400);
      const missingRes = await fetch(`${defaultSrv.baseUrl}/api/__nonexistent_legacy_probe__`, {
        headers: { "x-catcut-session": token },
      });
      expect(missingRes.status).toBe(404);
      expect(await missingRes.json()).toEqual({ error: "Not Found" });
      expect(defaultApp.isLegacyLoaded()).toBe(false);
    } finally {
      await defaultSrv.close();
      defaultApp.dispose();
    }

    // 2. CATCUT_ALLOW_LEGACY_FALLBACK=1 + CATCUT_FORBID_LEGACY_LOAD=1: forbid overrides and returns 503 without loading legacy.
    const forbidApp = createApp({
      appDataDir,
      resourcesDir: path.join(ROOT, "out", "runtime"),
      activeDistDir: distDir,
      sessionToken: token,
      env: { CATCUT_ALLOW_LEGACY_FALLBACK: "1", CATCUT_FORBID_LEGACY_LOAD: "1" },
      legacyPath: LEGACY_SERVER_SRC,
    });
    const forbidSrv = await listenEphemeral(forbidApp.app);
    try {
      const blockedRes = await fetch(`${forbidSrv.baseUrl}/api/__nonexistent_legacy_probe__`, {
        headers: { "x-catcut-session": token },
      });
      expect(blockedRes.status).toBe(503);
      expect(forbidApp.isLegacyLoaded()).toBe(false);
    } finally {
      await forbidSrv.close();
      forbidApp.dispose();
    }

    // 3. Opt-in CATCUT_ALLOW_LEGACY_FALLBACK=1 (without forbid): TS routes still stay TS, unknown route triggers legacy load.
    const instance = createApp({
      appDataDir,
      resourcesDir: path.join(ROOT, "out", "runtime"),
      activeDistDir: distDir,
      sessionToken: token,
      env: { CATCUT_ALLOW_LEGACY_FALLBACK: "1" },
      legacyPath: LEGACY_SERVER_SRC,
    });
    const srv = await listenEphemeral(instance.app);

    try {
      expect(instance.isLegacyLoaded()).toBe(false);

      // Auth blocks unauthenticated request before legacy loads
      const unauth = await fetch(`${srv.baseUrl}/api/__nonexistent_legacy_probe__`, { method: "POST" });
      expect(unauth.status).toBe(403);
      expect(instance.isLegacyLoaded()).toBe(false);

      // Authenticated unknown route triggers lazy load when opt-in fallback is enabled
      const legacyRes = await fetch(`${srv.baseUrl}/api/__nonexistent_legacy_probe__`, {
        method: "POST",
        headers: { "x-catcut-session": token, "content-type": "application/json" },
        body: "{}",
      });
      expect(legacyRes.status).not.toBe(403);
      expect(instance.isLegacyLoaded()).toBe(true);

      // TS raw binary upload stream passes through intact without JSON body parser interception
      const rawPayload = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x00, 0x01, 0xfe, 0xff, 0x42, 0x43]);
      const uploadUnauth = await fetch(`${srv.baseUrl}/api/cloned-voices/upload-sample?name=raw.wav`, {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: rawPayload,
      });
      expect(uploadUnauth.status).toBe(403);

      const uploadRes = await fetch(`${srv.baseUrl}/api/cloned-voices/upload-sample?name=raw.wav`, {
        method: "POST",
        headers: { "x-catcut-session": token, "content-type": "application/octet-stream" },
        body: rawPayload,
      });
      expect(uploadRes.status).toBe(200);
      const uploadJson = (await uploadRes.json()) as { audioUrl: string };
      expect(uploadJson.audioUrl).toMatch(/^\/uploads\/sample_.*_raw\.wav$/);

      const savedFileName = path.basename(uploadJson.audioUrl);
      const uploadsEntries = readdirSync(path.join(appDataDir, "uploads"));
      expect(uploadsEntries).toContain(savedFileName);
      const savedBytes = readFileSync(path.join(appDataDir, "uploads", savedFileName));
      expect(Buffer.compare(savedBytes, rawPayload)).toBe(0);
    } finally {
      await srv.close();
      instance.dispose();
    }
  });
});

describe("Ticket #37 review regression guards", () => {
  it("isolates system cache scope, guards parsed.id traversal, enforces Gemini baseUrl allowlist, and returns extras on POST /api/settings", async () => {
    const temp = makeTempDir("catcut-sys-reg-");
    const isolatedAppData = path.join(temp, "isolated", "User Data");
    const hostLocalAppData = path.join(temp, "host-local");
    const hostCacheDir = path.join(hostLocalAppData, "CatCut", "User Data", "Cache");
    const isolatedCacheDir = path.join(isolatedAppData, "Cache");
    const draftsDir = path.join(isolatedAppData, "Projects");
    const evilProjectDir = path.join(draftsDir, "evil");
    const siblingRootCache = path.join(draftsDir, "cache");
    mkdirSync(hostCacheDir, { recursive: true });
    mkdirSync(isolatedCacheDir, { recursive: true });
    mkdirSync(evilProjectDir, { recursive: true });
    mkdirSync(siblingRootCache, { recursive: true });
    writeFileSync(path.join(hostCacheDir, "host.bin"), "HOST-DO-NOT-TOUCH", "utf8");
    writeFileSync(path.join(isolatedCacheDir, "iso.bin"), "1234", "utf8");
    writeFileSync(path.join(siblingRootCache, "keep.txt"), "KEEP-ME", "utf8");
    writeFileSync(path.join(evilProjectDir, "project_config.json"), JSON.stringify({ id: ".", name: "Evil" }), "utf8");
    writeFileSync(
      path.join(isolatedAppData, "server_config.json"),
      JSON.stringify({ draftsDir, voiceAiKeys: { customVendor: "custom-secret" } }),
      "utf8",
    );

    const env: NodeJS.ProcessEnv = { LOCALAPPDATA: hostLocalAppData };
    const paths = createPathResolver({ appDataDir: isolatedAppData, resourcesDir: temp, env, homedir: temp });
    const settings = createSettingsService({ paths, env });
    const fetchMock = vi.fn(async () => new Response("<html>raw upstream leak</html>", { status: 403 }));
    const app = express();
    app.use(
      createSystemRouter({
        paths,
        settings,
        runtime: {
          getResolvedAutoTtsDevice: () => "cpu",
          setConfiguredTtsDevice: () => "auto",
          getBestFastEncoder: async () => ({
            name: "CPU",
            isGpu: false,
            clipFlags: "",
            getClipFlags: () => "",
            finalVideoFlags: () => "",
          }),
        },
        env,
        fetch: fetchMock as unknown as typeof globalThis.fetch,
      }),
    );
    const srv = await listenEphemeral(app);
    try {
      const info = (await (await fetch(`${srv.baseUrl}/api/system/cache-info`)).json()) as {
        appCache: { bytes: number };
        projects: Array<{ id: string }>;
      };
      expect(info.appCache.bytes).toBe(4);
      expect(info.projects.map((p) => p.id)).toEqual(["evil"]);

      const cleared = await fetch(`${srv.baseUrl}/api/system/clear-cache`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      expect(cleared.status).toBe(200);
      expect(existsSync(path.join(hostCacheDir, "host.bin"))).toBe(true);
      expect(existsSync(path.join(siblingRootCache, "keep.txt"))).toBe(true);

      for (const badUrl of [
        "http://127.0.0.1:8080",
        "https://evil.example",
        "https://generativelanguage.googleapis.com?foo=bar",
      ]) {
        const res = await fetch(`${srv.baseUrl}/api/verify-and-list-models`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ apiKey: "real-key-123", baseUrl: badUrl }),
        });
        expect(res.status).toBe(400);
      }
      expect(fetchMock).not.toHaveBeenCalled();

      // Non-JSON upstream error bodies are not echoed raw.
      const errRes = await fetch(`${srv.baseUrl}/api/verify-and-list-models`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ apiKey: "real-key-123" }),
      });
      expect(errRes.status).toBe(400);
      const errBody = (await errRes.json()) as { error: string };
      expect(errBody.error).toBe("HTTP 403");
      expect(errBody.error).not.toContain("raw upstream leak");

      // POST /api/settings ignores non-plain-object voiceAiKeys, preserves custom vendor masks, and includes extras.
      const postRes = (await (
        await fetch(`${srv.baseUrl}/api/settings`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ voiceAiKeys: ["bad"], language: "vi" }),
        })
      ).json()) as { success: boolean; settings: Record<string, unknown> };
      expect(postRes.success).toBe(true);
      expect(postRes.settings.resolvedAutoDevice).toBe("cpu");
      expect(postRes.settings.audioCount).toBe(0);
      expect(typeof postRes.settings.footageDraftsDir).toBe("string");
      expect((postRes.settings.footageDraftsDir as string).startsWith(realpathSync.native(isolatedAppData))).toBe(true);
      expect((settings.read().voiceAiKeys as Record<string, string>).customVendor).toBe("custom-secret");
    } finally {
      await srv.close();
    }
  });

  it("hardens update fallback, reserved versions, symlinked Apps, zip inspection, download-demo gating/errors, and relaunch 501", async () => {
    const temp = makeTempDir("catcut-upd-reg-");
    const appDataDir = path.join(temp, "CatCut", "User Data");
    const tmpDir = path.join(temp, "tmp");
    const outsideDir = path.join(temp, "outside");
    mkdirSync(appDataDir, { recursive: true });
    mkdirSync(tmpDir, { recursive: true });
    mkdirSync(outsideDir, { recursive: true });
    const demoZip = path.join(tmpDir, "catcut-demo-ota.zip");
    writeFileSync(demoZip, "PK-demo", "utf8");

    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: {}, homedir: temp });
    const seenArgs: string[][] = [];
    let simulateUnsafeZip = false;
    const fakeExecFile = ((
      _bin: string,
      args: string[],
      _opts: unknown,
      cb: (err: Error | null, stdout: string, stderr: string) => void,
    ) => {
      seenArgs.push(args);
      if (args[0] === "-tvf") {
        cb(
          null,
          simulateUnsafeZip
            ? "lrwxr-xr-x 0 0 0 0 Jan 1 00:00 bad -> /etc/passwd\n"
            : "-rw-r--r-- 0 0 0 12 Jan 1 00:00 index.html\n",
          "",
        );
        return;
      }
      if (args[0] === "-tf") {
        cb(null, "index.html\n", "");
        return;
      }
      if (args[0] === "-xf") {
        const destIdx = args.indexOf("-C");
        const destDir = args[destIdx + 1]!;
        mkdirSync(destDir, { recursive: true });
        writeFileSync(path.join(destDir, "index.html"), "<html>ok</html>", "utf8");
        cb(null, "", "");
        return;
      }
      cb(new Error(`Unexpected args: ${args.join(" ")}`), "", "");
    }) as never;

    // download-demo gated off and install rejects local ZIP when CATCUT_LOCAL_TEST_UPDATE is unset
    const demoSha256 = crypto.createHash("sha256").update(readFileSync(demoZip)).digest("hex");
    const gatedApp = express();
    gatedApp.use(createUpdateRouter({ paths, env: { CATCUT_UPDATE_URL: "https://updates.example.com" }, cwd: () => temp, tmpdir: () => tmpDir }));
    const gatedSrv = await listenEphemeral(gatedApp);
    try {
      expect((await fetch(`${gatedSrv.baseUrl}/api/update/download-demo`)).status).toBe(404);
      const remoteInstallRes = await fetch(`${gatedSrv.baseUrl}/api/update/install`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          version: "1.1.0",
          sha256: crypto.createHash("sha256").update(readFileSync(demoZip)).digest("hex"),
        }),
      });
      expect(remoteInstallRes.status).toBe(403);
    } finally {
      await gatedSrv.close();
    }

    // Local test mode exercises fallback zip, reserved version rejection, unsafe zip rejection, and 501 relaunch.
    const app = express();
    app.use(
      createUpdateRouter({
        paths,
        env: { CATCUT_LOCAL_TEST_UPDATE: "1" },
        cwd: () => temp,
        tmpdir: () => tmpDir,
        execFile: fakeExecFile,
      }),
    );
    const srv = await listenEphemeral(app);
    try {
      expect(
        (
          await fetch(`${srv.baseUrl}/api/update/install`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ version: "CON" }),
          })
        ).status,
      ).toBe(400);

      expect(
        (
          await fetch(`${srv.baseUrl}/api/update/install`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ version: "1.1.0" }),
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await fetch(`${srv.baseUrl}/api/update/install`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ version: "1.1.0", sha256: "0".repeat(64) }),
          })
        ).status,
      ).toBe(400);

      simulateUnsafeZip = true;
      const unsafeRes = await fetch(`${srv.baseUrl}/api/update/install`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ version: "1.1.0", sha256: demoSha256 }),
      });
      expect(unsafeRes.status).toBe(500);
      expect(seenArgs.some((args) => args[0] === "-xf")).toBe(false);

      simulateUnsafeZip = false;
      const okRes = await fetch(`${srv.baseUrl}/api/update/install`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ version: "1.1.0", sha256: demoSha256 }),
      });
      expect(okRes.status).toBe(200);
      expect(existsSync(path.join(temp, "CatCut", "Apps", "1.1.0", "index.html"))).toBe(true);
      expect(seenArgs.some((args) => args[0] === "-tvf")).toBe(true);
      expect(seenArgs.some((args) => args[0] === "-tf")).toBe(true);
      expect(seenArgs.some((args) => args[0] === "-xf")).toBe(true);

      const relaunchRes = await fetch(`${srv.baseUrl}/api/update/relaunch`, { method: "POST" });
      expect(relaunchRes.status).toBe(501);
      expect(await relaunchRes.json()).toEqual({ error: "Update relaunch handler not configured" });
    } finally {
      await srv.close();
    }

    // Stream error on download-demo returns 500 without crashing process.
    const errStreamFs = {
      ...((await import("node:fs")).default),
      createReadStream: () => {
        const s = new EventEmitter() as EventEmitter & { pipe: () => void; destroy: () => void; destroyed: boolean };
        s.destroyed = false;
        s.pipe = () => {
          setImmediate(() => s.emit("error", new Error("disk read failed")));
        };
        s.destroy = () => {
          s.destroyed = true;
        };
        return s as never;
      },
    };
    const errApp = express();
    errApp.use(
      createUpdateRouter({
        paths,
        env: { CATCUT_LOCAL_TEST_UPDATE: "1" },
        cwd: () => temp,
        tmpdir: () => tmpDir,
        fs: errStreamFs,
      }),
    );
    const errSrv = await listenEphemeral(errApp);
    try {
      expect((await fetch(`${errSrv.baseUrl}/api/update/download-demo`)).status).toBe(500);
    } finally {
      await errSrv.close();
    }

    // Symlinked Apps dir rejected with 403.
    const appsLinkRoot = path.join(temp, "LinkRoot", "User Data");
    mkdirSync(appsLinkRoot, { recursive: true });
    let symlinkCreated = false;
    try {
      symlinkSync(outsideDir, path.join(temp, "LinkRoot", "Apps"), process.platform === "win32" ? "junction" : "dir");
      symlinkCreated = true;
    } catch {
      // Host may disallow junctions/symlinks.
    }
    if (symlinkCreated) {
      const linkApp = express();
      linkApp.use(
        createUpdateRouter({
          paths: createPathResolver({ appDataDir: appsLinkRoot, resourcesDir: temp, env: {}, homedir: temp }),
          env: { CATCUT_LOCAL_TEST_UPDATE: "1" },
          cwd: () => temp,
          tmpdir: () => tmpDir,
          execFile: fakeExecFile,
        }),
      );
      const linkSrv = await listenEphemeral(linkApp);
      try {
        expect(
          (
            await fetch(`${linkSrv.baseUrl}/api/update/install`, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ version: "1.2.0", sha256: demoSha256 }),
            })
          ).status,
        ).toBe(403);
      } finally {
        await linkSrv.close();
      }
    }
  });

  it("hardens feedback redaction, attachment names, collision avoidance, local config scrubbing, and webhook media", async () => {
    const temp = makeTempDir("catcut-fb-reg-");
    const appDataDir = path.join(temp, "User Data");
    mkdirSync(appDataDir, { recursive: true });
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: {}, homedir: temp });
    const fixedNow = () => Date.parse("2026-12-23T12:00:00.000Z");

    const localApp = express();
    localApp.use(
      createFeedbackRouter({
        paths,
        settings: { getExternalEndpoints: () => ({ telemetryEnabledEnv: false, telemetryUrl: "", feedbackUrl: "", r2PublicDomain: "", voicePreviewsCdnUrl: "", supabaseUrl: "", supabaseAnonKey: "" }) },
        now: fixedNow,
      }),
    );
    const localSrv = await listenEphemeral(localApp);
    try {
      // feedback.json rejected
      expect(
        (
          await fetch(`${localSrv.baseUrl}/api/feedback`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              description: "bad name",
              media: { name: "feedback.json", mimeType: "application/json", base64: Buffer.from("{}").toString("base64") },
            }),
          })
        ).status,
      ).toBe(400);

      // CON.png prefixed, same-ms calls produce distinct dirs, local projectConfig redacted
      const fakeSpaceWinDir = ["C:", "Users", "Fake User", "User Data", "Projects"].join("\\");
      const submit = () =>
        fetch(`${localSrv.baseUrl}/api/feedback`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            description: "Bug report",
            media: { name: "CON.png", mimeType: "image/png", base64: Buffer.from("png").toString("base64") },
            projectConfig: {
              name: "cfg.json",
              content: JSON.stringify({
                secret: "drop-me",
                elevenlabsApiKey: "drop-el",
                supabaseAnonKey: "drop-supa",
                cookie: "drop-cookie",
                knownDraftsDirs: [fakeSpaceWinDir],
                note: "sk_live_1234567890123456",
              }),
            },
          }),
        });
      expect((await submit()).status).toBe(200);
      expect((await submit()).status).toBe(200);

      const entries = readdirSync(path.join(appDataDir, "feedback"));
      expect(entries).toHaveLength(2);
      const entryDir = path.join(appDataDir, "feedback", entries[0]!);
      expect(existsSync(path.join(entryDir, "file_CON.png"))).toBe(true);
      const savedCfg = readFileSync(path.join(entryDir, "cfg.json"), "utf8");
      expect(savedCfg).not.toContain("drop-me");
      expect(savedCfg).not.toContain("drop-el");
      expect(savedCfg).not.toContain("drop-supa");
      expect(savedCfg).not.toContain("drop-cookie");
      expect(savedCfg).not.toContain("Fake User");
      expect(savedCfg).not.toContain("sk_live_1234567890123456");
    } finally {
      await localSrv.close();
    }

    let sentBody = "";
    const hookApp = express();
    hookApp.use(
      createFeedbackRouter({
        paths,
        settings: { getExternalEndpoints: () => ({ telemetryEnabledEnv: false, telemetryUrl: "", feedbackUrl: "https://fb.example.com", r2PublicDomain: "", voicePreviewsCdnUrl: "", supabaseUrl: "", supabaseAnonKey: "" }) },
        fetch: (async (_url: string | URL | Request, init?: RequestInit) => {
          sentBody = String(init?.body ?? "");
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }) as unknown as typeof globalThis.fetch,
      }),
    );
    const hookSrv = await listenEphemeral(hookApp);
    try {
      const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature123";
      const fakeSpaceClip = ["C:", "Users", "Fake User", "User Data", "Projects", "my clip.mp4"].join("\\");
      const res = await fetch(`${hookSrv.baseUrl}/api/feedback`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          description: `Space path ${fakeSpaceClip} and /home/test user/My Files/video clip.mp4 and \\\\srv\\My Share\\dir name\\a.mp4 with sk_live_1234567890123456 ${jwt} Bearer abc==`,
          media: { name: "screen.png", mimeType: "image/png", base64: Buffer.from("img-data").toString("base64") },
          projectConfig: {
            name: "project_config.json",
            content: JSON.stringify({
              knownDraftsDirs: ["D:\\My Projects"],
              footageDir: "D:\\Footage",
              targetPath: "C:\\Target",
              savedPath: "C:\\Saved",
              exportTo: "C:\\Export",
              mediaAssets: [{ url: "/api/media/stream?path=C%3A%5CUsers%5CFake%20User%5Cclip.mp4&v=1" }],
              encodedOnly: "C%3A%5CUsers%5CFake%20User%5Cclip.mp4",
            }),
          },
        }),
      });
      expect(res.status).toBe(200);
      expect(sentBody).not.toContain("Fake User");
      expect(sentBody).not.toContain("test user");
      expect(sentBody).not.toContain("My Share");
      expect(sentBody).not.toContain("C%3A%5CUsers");
      expect(sentBody).not.toContain("sk_live_1234567890123456");
      expect(sentBody).not.toContain(jwt);
      expect(sentBody).not.toContain("Bearer abc==");
      expect(sentBody).not.toContain("knownDraftsDirs");
      expect(sentBody).not.toContain("footageDir");
      expect(sentBody).not.toContain("targetPath");
      expect(sentBody).not.toContain("savedPath");
      expect(sentBody).not.toContain("exportTo");
      const parsed = JSON.parse(sentBody) as { media?: { name: string; base64: string } };
      expect(parsed.media?.name).toBe("screen.png");
      expect(Buffer.from(parsed.media?.base64 ?? "", "base64").toString("utf8")).toBe("img-data");
    } finally {
      await hookSrv.close();
    }
  });

  it("forwards auth async errors, rejects expired unrefreshable/unpersisted sessions, and scrubs tokens", async () => {
    const temp = makeTempDir("catcut-auth-reg-");
    const appDataDir = path.join(temp, "User Data");
    mkdirSync(appDataDir, { recursive: true });
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: {}, homedir: temp });
    const nowSec = Math.floor(Date.now() / 1_000);
    const settings = {
      getExternalEndpoints: () => ({
        telemetryEnabledEnv: false,
        telemetryUrl: "",
        feedbackUrl: "",
        r2PublicDomain: "",
        voicePreviewsCdnUrl: "",
        supabaseUrl: "https://auth.example.com",
        supabaseAnonKey: "anon-key",
      }),
    };

    // 1. Async readJsonAsync error reaches Express error handler
    const throwingStore: SecretStore = {
      isEncryptionAvailable: () => true,
      isEncryptionAvailableAsync: async () => true,
      readJson: () => null,
      readJsonAsync: async () => {
        throw new Error("storage boom");
      },
      writeJson: () => false,
      writeJsonAsync: async () => false,
      remove: () => {},
      dispose: () => {},
    };
    const errApp = express();
    errApp.use(createAuthRouter({ paths, settings, secretStore: throwingStore }));
    errApp.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
      res.status(500).json({ error: err.message });
    });
    const errSrv = await listenEphemeral(errApp);
    try {
      const res = await fetch(`${errSrv.baseUrl}/api/auth/session`);
      expect(res.status).toBe(500);
      expect(await res.json()).toEqual({ error: "storage boom" });
    } finally {
      await errSrv.close();
    }

    // 2. Expired session with empty refreshToken / 403 refresh / writeJsonAsync false => unauthenticated
    let currentSession = {
      accessToken: "expired-at",
      refreshToken: "",
      expiresAt: nowSec - 60,
      user: { id: "u1", email: "a@b.com", fullName: "A", provider: "google" as const, lastSignInAt: "" },
    };
    let persistResult = false;
    const memStore: SecretStore = {
      isEncryptionAvailable: () => true,
      isEncryptionAvailableAsync: async () => true,
      readJson: () => currentSession as never,
      readJsonAsync: async () => currentSession as never,
      writeJson: () => persistResult,
      writeJsonAsync: async () => persistResult,
      remove: () => {},
      dispose: () => {},
    };
    let refreshMode: "403" | "ok" = "403";
    const app = express();
    app.use(
      createAuthRouter({
        paths,
        settings,
        secretStore: memStore,
        fetch: (async (url: string | URL | Request) => {
          const target = String(url);
          if (target.includes("grant_type=refresh_token")) {
            if (refreshMode === "403") return new Response("{}", { status: 403 });
            return new Response(
              JSON.stringify({
                access_token: "new-at",
                refresh_token: "new-rt",
                expires_in: 3600,
                user: { id: "u1", email: "a@b.com" },
              }),
              { status: 200 },
            );
          }
          if (target.includes("grant_type=pkce")) {
            return new Response(
              JSON.stringify({
                access_token: "leak-access-tok",
                refresh_token: "leak-refresh-tok",
                error_description: "Failed with leak-access-tok and leak-refresh-tok",
              }),
              { status: 400 },
            );
          }
          return new Response("{}", { status: 404 });
        }) as unknown as typeof globalThis.fetch,
      }),
    );
    const srv = await listenEphemeral(app);
    try {
      expect(await (await fetch(`${srv.baseUrl}/api/auth/session`)).json()).toMatchObject({ authenticated: false });

      currentSession = { ...currentSession, refreshToken: "rt-1" };
      refreshMode = "403";
      expect(await (await fetch(`${srv.baseUrl}/api/auth/session`)).json()).toMatchObject({ authenticated: false });

      refreshMode = "ok";
      persistResult = false;
      expect(await (await fetch(`${srv.baseUrl}/api/auth/session`)).json()).toMatchObject({ authenticated: false });

      const start = (await (await fetch(`${srv.baseUrl}/api/auth/google/start`, { method: "POST" })).json()) as { state: string };
      const cb = await fetch(`${srv.baseUrl}/api/auth/callback?code=c1&flow_state=${encodeURIComponent(start.state)}`);
      const html = await cb.text();
      expect(html).not.toContain("leak-access-tok");
      expect(html).not.toContain("leak-refresh-tok");
      expect(html).toContain("[REDACTED]");
    } finally {
      await srv.close();
    }
  });

  it("scrubs expanded debug-log keys/secrets/ANSI/controls and strictly uses deps.env.NODE_ENV", async () => {
    const logs: string[] = [];
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    const app = express();
    app.use(createDebugLogRouter({ env: {}, logger: (line) => logs.push(line) }));
    const srv = await listenEphemeral(app);
    try {
      const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig123";
      const res = await fetch(`${srv.baseUrl}/api/debug-log`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: "CUSTOM",
          voiceAiKeys: { a: "v1" },
          aiKeys: [{ key: "v2" }],
          elevenlabs: "el-val",
          minimax: "mm-val",
          cookie: "sid=1",
          myCustomApiKey: "cak",
          authToken: "at",
          webhookSecret: "ws",
          supabaseAnonKey: "sak",
          note: `\x1b[31mRED\x1b[0m \x1b]0;title\x07ok\x00\u2028\u2029 sk_live_1234567890123456 AIzaTestFakeKey1234567890 ${jwt} Bearer tok==`,
        }),
      });
      expect(res.status).toBe(200);
      expect(logs).toHaveLength(1);
      const line = logs[0]!;
      for (const secret of ["v1", "v2", "el-val", "mm-val", "sid=1", "cak", "at", "ws", "sak", "sk_live_1234567890123456", "AIzaTestFakeKey1234567890", jwt, "Bearer tok=="]) {
        expect(line).not.toContain(secret);
      }
      expect(line).not.toContain("\x1b");
      expect(line).not.toContain("\x00");
      expect(line).not.toContain("\u2028");
      expect(line).not.toContain("\u2029");
      expect(line).toContain("RED");
      expect(line).toContain("ok");
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
      await srv.close();
    }
  });

  it("URL-encodes broll filenames and blocks deleting non-B-roll files like sample_1.wav", async () => {
    const temp = makeTempDir("catcut-broll-reg-");
    const appDataDir = path.join(temp, "User Data");
    const uploadsDir = path.join(appDataDir, "uploads");
    mkdirSync(uploadsDir, { recursive: true });
    writeFileSync(path.join(uploadsDir, "my clip.mp4"), "video", "utf8");
    writeFileSync(path.join(uploadsDir, "sample_1.wav"), "voice-sample", "utf8");

    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: {}, homedir: temp });
    const app = express();
    app.use(createBrollRouter({ paths }));
    const srv = await listenEphemeral(app);
    try {
      const list = (await (await fetch(`${srv.baseUrl}/api/broll-files`)).json()) as { files: Array<{ name: string; url: string }> };
      expect(list.files).toEqual([
        expect.objectContaining({ name: "my clip.mp4", url: "/public/uploads/my%20clip.mp4" }),
      ]);
      const delSample = await fetch(`${srv.baseUrl}/api/delete-broll/sample_1.wav`, { method: "DELETE" });
      expect(delSample.status).toBe(400);
      expect(existsSync(path.join(uploadsDir, "sample_1.wav"))).toBe(true);
    } finally {
      await srv.close();
    }
  });

  it("serves all 6 read-only Dashboard boot routes from TS under CATCUT_FORBID_LEGACY_LOAD=1 with dual-lookup models/status", async () => {
    const temp = makeTempDir("catcut-dash-reads-");
    const appDataDir = path.join(temp, "CatCut", "User Data");
    const distDir = makeDistDir(temp);
    const footageRoot = path.join(appDataDir, "Footage Projects");
    const outsideDir = path.join(temp, "outside-footage");
    const projOlder = path.join(footageRoot, "older");
    const projNewer = path.join(footageRoot, "newer");
    const projNewerCuts = path.join(projNewer, "cuts");
    const projNewerThumbDir = path.join(projNewer, "cache", "thumbnails");
    const vieneuModelDir = path.join(appDataDir, "models", "vieneu-tts-v3-turbo");
    const mossDir = path.join(appDataDir, "models", "moss-audio-tokenizer-nano-onnx");
    mkdirSync(projOlder, { recursive: true });
    mkdirSync(projNewerCuts, { recursive: true });
    mkdirSync(projNewerThumbDir, { recursive: true });
    mkdirSync(outsideDir, { recursive: true });
    mkdirSync(vieneuModelDir, { recursive: true });
    mkdirSync(mossDir, { recursive: true });
    writeFileSync(path.join(vieneuModelDir, "model.bin"), "ok", "utf8");
    writeFileSync(path.join(mossDir, "tok.bin"), "ok", "utf8");

    // Legacy read-only fallback files in <appDataDir>/ (must NOT require copying to voice_studio/)
    writeFileSync(
      path.join(appDataDir, "cloned_voices.json"),
      JSON.stringify([
        { id: "c1", name: "Alex Narrator", language: "English (US)" },
        { id: "c2", name: "Lan Anh", language: "Vietnamese" },
      ]),
      "utf8",
    );
    writeFileSync(path.join(appDataDir, "tts_settings.json"), JSON.stringify({ engine: "vieneu", speed: 1.1 }), "utf8");
    writeFileSync(path.join(appDataDir, "tts_history.json"), JSON.stringify([{ id: "h1", text: "Hello" }]), "utf8");
    writeFileSync(
      path.join(appDataDir, "server_config.json"),
      JSON.stringify({
        ttsSettings: {
          edgeTtsEnabled: true,
          vieneuTtsEnabled: true,
          audio8TtsEnabled: false,
          modelPromptDismissed: true,
          providers: [
            { id: "elevenlabs", name: "ElevenLabs", enabled: true, savedApiKey: "secret-el-key" },
            { id: "custom_p", name: "My Custom TTS", enabled: true, apiKey: "secret-custom-key" },
          ],
        },
        voiceAiKeys: { minimax: "secret-mm-key" },
      }),
      "utf8",
    );

    writeFileSync(
      path.join(projOlder, "project_config.json"),
      JSON.stringify({ id: "fp_old", name: "Older", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z" }),
      "utf8",
    );
    writeFileSync(
      path.join(projNewer, "project_config.json"),
      JSON.stringify({
        id: "fp_new",
        name: "Newer",
        createdAt: "2026-02-01T00:00:00.000Z",
        updatedAt: "2026-02-02T00:00:00.000Z",
        lastOpenedAt: "2026-03-01T00:00:00.000Z",
        duration: 42,
        cuts: [{ id: "cut_1" }],
      }),
      "utf8",
    );
    writeFileSync(path.join(projNewerCuts, "c1.mp4"), "123456", "utf8");
    writeFileSync(path.join(projNewerThumbDir, "cover.jpg"), "jpg", "utf8");
    writeFileSync(
      path.join(outsideDir, "project_config.json"),
      JSON.stringify({ id: "fp_evil", name: "Symlinked", updatedAt: "2026-12-01T00:00:00.000Z" }),
      "utf8",
    );
    try {
      symlinkSync(outsideDir, path.join(footageRoot, "linked"), process.platform === "win32" ? "junction" : "dir");
    } catch {
      // Host may disallow junctions/symlinks.
    }

    const token = "dash-tok";
    const instance = createApp({
      appDataDir,
      resourcesDir: path.join(ROOT, "out", "runtime"),
      activeDistDir: distDir,
      sessionToken: token,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const srv = await listenEphemeral(instance.app);
    const authHeaders = { "x-catcut-session": token };
    try {
      const cloned = (await (await fetch(`${srv.baseUrl}/api/cloned-voices`, { headers: authHeaders })).json()) as {
        voices: Array<{ id: string; engineId: string }>;
      };
      expect(cloned.voices.map((v) => [v.id, v.engineId])).toEqual([
        ["c1", "audio8"],
        ["c2", "vieneu"],
      ]);

      const draft = await (await fetch(`${srv.baseUrl}/api/voice-studio/draft-state`, { headers: authHeaders })).json();
      expect(draft).toEqual({ success: true, state: { engine: "vieneu", speed: 1.1 } });

      const hist = await (await fetch(`${srv.baseUrl}/api/voice-studio/history`, { headers: authHeaders })).json();
      expect(hist).toEqual({ success: true, history: [{ id: "h1", text: "Hello" }] });

      // Read-only fallback must not copy files into voice_studio/.
      expect(existsSync(path.join(appDataDir, "voice_studio", "tts_settings.json"))).toBe(false);
      expect(existsSync(path.join(appDataDir, "voice_studio", "tts_history.json"))).toBe(false);

      // POST /api/voice-studio/draft-state merges onto fallback draft without loading legacy (Dashboard auto-saves ~400ms after boot GET).
      const saveDraft = (await (
        await fetch(`${srv.baseUrl}/api/voice-studio/draft-state`, {
          method: "POST",
          headers: { ...authHeaders, "content-type": "application/json" },
          body: JSON.stringify({ draft: { scriptText: "hi" } }),
        })
      ).json()) as { success: boolean; state: { engine: string; speed: number; draft: { scriptText: string }; updatedAt: number } };
      expect(saveDraft.success).toBe(true);
      expect(saveDraft.state).toMatchObject({ engine: "vieneu", speed: 1.1, draft: { scriptText: "hi" } });
      expect(typeof saveDraft.state.updatedAt).toBe("number");
      expect(existsSync(path.join(appDataDir, "voice_studio", "tts_settings.json"))).toBe(true);

      const enginesRaw = await (await fetch(`${srv.baseUrl}/api/voice-studio/engines`, { headers: authHeaders })).text();
      expect(enginesRaw).not.toContain("secret-el-key");
      expect(enginesRaw).not.toContain("secret-mm-key");
      expect(enginesRaw).not.toContain("secret-custom-key");
      const enginesJson = JSON.parse(enginesRaw) as {
        modelPromptDismissed: boolean;
        engines: Array<{ id: string; downloaded?: boolean; isOnline: boolean; enabled: boolean }>;
      };
      expect(enginesJson.modelPromptDismissed).toBe(true);
      expect(enginesJson.engines.find((e) => e.id === "vieneu")?.downloaded).toBe(true);
      expect(enginesJson.engines.find((e) => e.id === "audio8")?.downloaded).toBe(false);
      expect(enginesJson.engines.find((e) => e.id === "elevenlabs")).toMatchObject({ isOnline: true, enabled: true });
      expect(enginesJson.engines.find((e) => e.id === "minimax")).toMatchObject({ isOnline: true, enabled: true });
      expect(enginesJson.engines.find((e) => e.id === "custom_p")).toMatchObject({ isOnline: true, enabled: true });

      const statusJson = (await (
        await fetch(`${srv.baseUrl}/api/voice-studio/models/status`, { headers: authHeaders })
      ).json()) as {
        models: { vieneu: { state: string; progress: number; downloaded: boolean }; audio8: { downloaded: boolean } };
        modelsList: unknown[];
        edgeVoiceCount: number;
      };
      expect(statusJson.models.vieneu).toMatchObject({ state: "idle", progress: 0, downloaded: true });
      expect(statusJson.models.audio8.downloaded).toBe(false);
      expect(statusJson.modelsList).toHaveLength(2);
      expect(statusJson.edgeVoiceCount).toBeGreaterThan(0);

      const footage = (await (await fetch(`${srv.baseUrl}/api/footage/projects`, { headers: authHeaders })).json()) as {
        success: boolean;
        projects: Array<{ id: string; clipCount: number; sizeBytes: number; thumbnail: string }>;
      };
      expect(footage.success).toBe(true);
      expect(footage.projects.map((p) => p.id)).toEqual(["fp_new", "fp_old"]);
      expect(footage.projects[0]?.clipCount).toBe(1);
      expect(footage.projects[0]?.sizeBytes).toBe(6);
      expect(footage.projects[0]?.thumbnail).toMatch(/^\/projects\/footage_hub\/newer\/cache\/thumbnails\/cover\.jpg\?t=\d+$/);
      expect(instance.isLegacyLoaded()).toBe(false);
    } finally {
      await srv.close();
      instance.dispose();
    }

    // Status endpoint uses ModelDownloadManager (zero legacyBridge).
    const paths = createPathResolver({ appDataDir, resourcesDir: temp, env: {}, homedir: temp });
    const settings = createSettingsService({ paths, env: {} });
    const dualApp = express();
    dualApp.use(
      createDashboardReadsRouter({
        paths,
        settings,
        sealedCatalog: { getVoices: () => [] },
        modelDownloadManager: {
          getStatus: () => ({
            models: { vieneu: { id: "vieneu", name: "VieNeu TTS", state: "downloading", progress: 42 } },
            modelsList: [{ id: "vieneu", name: "VieNeu TTS", state: "downloading", progress: 42 }],
            edgeVoiceCount: 41,
          }),
        },
      }),
    );
    const dualSrv = await listenEphemeral(dualApp);
    try {
      const delegated = (await (await fetch(`${dualSrv.baseUrl}/api/voice-studio/models/status`)).json()) as {
        models: { vieneu: unknown };
      };
      expect(delegated.models.vieneu).toEqual({
        id: "vieneu",
        name: "VieNeu TTS",
        state: "downloading",
        progress: 42,
      });
    } finally {
      await dualSrv.close();
    }
  });

  it("reads primary voice_studio cloned_voices.json, skips symlinked voice_studio on all 3 GET routes, normalizes footage dirs, and prevents stale lastOpenedAt demotion", async () => {
    const temp = makeTempDir("catcut-dash-reg-");
    const appDataDir = path.join(temp, "CatCut", "User Data");
    const voiceStudioDir = path.join(appDataDir, "voice_studio");
    const clonedVoicesDir = path.join(voiceStudioDir, "clones");
    const outsideDir = path.join(temp, "outside-vs");
    const distDir = makeDistDir(temp);
    const draftsBase = path.join(temp, "drafts-base");
    const footageBase = path.join(temp, "footage-base");
    const draftsProjDir = path.join(draftsBase, "CatCut", "Footage Projects", "updated-newer");
    const footageProjDir = path.join(footageBase, "CatCut", "Footage Projects", "from-footage-dir");
    mkdirSync(clonedVoicesDir, { recursive: true });
    mkdirSync(outsideDir, { recursive: true });
    mkdirSync(path.join(draftsProjDir, "cache", "thumbnails"), { recursive: true });
    mkdirSync(footageProjDir, { recursive: true });

    // Primary cloned_voices.json lives under voice_studio/ (NOT voice_studio/clones/).
    writeFileSync(
      path.join(clonedVoicesDir, "cloned_voices.json"),
      JSON.stringify([{ id: "wrong_clones_dir", name: "Wrong" }]),
      "utf8",
    );
    writeFileSync(
      path.join(voiceStudioDir, "cloned_voices.json"),
      JSON.stringify([{ id: "primary_voice", name: "Minh", language: "Vietnamese" }]),
      "utf8",
    );
    writeFileSync(
      path.join(appDataDir, "cloned_voices.json"),
      JSON.stringify([{ id: "legacy_voice", name: "Legacy", language: "Vietnamese" }]),
      "utf8",
    );

    writeFileSync(
      path.join(appDataDir, "server_config.json"),
      JSON.stringify({ footageDraftsDir: draftsBase, footageDir: footageBase }),
      "utf8",
    );
    writeFileSync(
      path.join(draftsProjDir, "project_config.json"),
      JSON.stringify({
        id: "fp_updated_newer",
        name: "Updated Newer",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-05-01T00:00:00.000Z",
        lastOpenedAt: "2026-01-02T00:00:00.000Z",
      }),
      "utf8",
    );
    writeFileSync(path.join(draftsProjDir, "cache", "thumbnails", "cover.jpg"), "cover-bytes", "utf8");
    writeFileSync(
      path.join(footageProjDir, "project_config.json"),
      JSON.stringify({
        id: "fp_from_footage_dir",
        name: "From Footage Dir",
        createdAt: "2026-03-01T00:00:00.000Z",
        updatedAt: "2026-04-01T00:00:00.000Z",
        lastOpenedAt: "2026-04-01T00:00:00.000Z",
      }),
      "utf8",
    );

    const token = "dash-reg-tok";
    const instance = createApp({
      appDataDir,
      resourcesDir: temp,
      activeDistDir: distDir,
      sessionToken: token,
      env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
    });
    const srv = await listenEphemeral(instance.app);
    const authHeaders = { "x-catcut-session": token };
    try {
      const cloned = (await (await fetch(`${srv.baseUrl}/api/cloned-voices`, { headers: authHeaders })).json()) as {
        voices: Array<{ id: string; engineId: string }>;
      };
      expect(cloned.voices).toEqual([expect.objectContaining({ id: "primary_voice", engineId: "vieneu" })]);

      const footage = (await (await fetch(`${srv.baseUrl}/api/footage/projects`, { headers: authHeaders })).json()) as {
        success: boolean;
        projects: Array<{ id: string; thumbnail: string }>;
      };
      expect(footage.success).toBe(true);
      expect(footage.projects.map((p) => p.id)).toEqual(["fp_updated_newer", "fp_from_footage_dir"]);
      const coverUrl = footage.projects[0]?.thumbnail ?? "";
      expect(coverUrl).toMatch(/^\/projects\/footage_hub\/updated-newer\/cache\/thumbnails\/cover\.jpg\?t=\d+$/);
      const coverRes = await fetch(`${srv.baseUrl}${coverUrl}`, { headers: authHeaders });
      expect(coverRes.status).toBe(200);
    } finally {
      await srv.close();
      instance.dispose();
    }

    // Symlinked <appDataDir>/voice_studio must be skipped on all 3 GET routes.
    writeFileSync(path.join(outsideDir, "cloned_voices.json"), JSON.stringify([{ id: "evil_voice" }]), "utf8");
    writeFileSync(path.join(outsideDir, "tts_settings.json"), JSON.stringify({ evil: true }), "utf8");
    writeFileSync(path.join(outsideDir, "tts_history.json"), JSON.stringify([{ id: "evil_hist" }]), "utf8");
    const linkAppData = path.join(temp, "link-app-data");
    mkdirSync(linkAppData, { recursive: true });
    writeFileSync(
      path.join(linkAppData, "cloned_voices.json"),
      JSON.stringify([{ id: "safe_fallback_voice", name: "Safe", language: "Vietnamese" }]),
      "utf8",
    );
    let linked = false;
    try {
      symlinkSync(outsideDir, path.join(linkAppData, "voice_studio"), process.platform === "win32" ? "junction" : "dir");
      linked = true;
    } catch {
      // Host may disallow junctions/symlinks.
    }
    if (linked) {
      const linkApp = createApp({
        appDataDir: linkAppData,
        resourcesDir: temp,
        activeDistDir: distDir,
        sessionToken: token,
        env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
      });
      const linkSrv = await listenEphemeral(linkApp.app);
      try {
        const voices = (await (await fetch(`${linkSrv.baseUrl}/api/cloned-voices`, { headers: authHeaders })).json()) as {
          voices: Array<{ id: string }>;
        };
        expect(voices.voices.map((v) => v.id)).toEqual(["safe_fallback_voice"]);

        const draft = await (await fetch(`${linkSrv.baseUrl}/api/voice-studio/draft-state`, { headers: authHeaders })).json();
        expect(draft).toEqual({ success: true, state: null });

        const hist = await (await fetch(`${linkSrv.baseUrl}/api/voice-studio/history`, { headers: authHeaders })).json();
        expect(hist).toEqual({ success: true, history: [] });
      } finally {
        await linkSrv.close();
        linkApp.dispose();
      }
    }
  });
});
