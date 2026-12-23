import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { _electron as electron, expect, test } from "@playwright/test";

const ROOT = path.resolve(__dirname, "../..");
const RUNTIME_DIR = path.join(ROOT, "out", "runtime");
const REMOTE_DEBUGGING_PORT = 9223;

const PRELOAD_GLOBALS = ["catcut", "catcutStudio", "foxStudio", "electronAPI"] as const;
const PRELOAD_MEMBERS = [
  "isElectron",
  "getPathForFile",
  "getAppInfo",
  "openFileDialog",
  "openFolderDialog",
  "showItemInFolder",
  "openExternal",
  "clearAppCache",
  "getAppCacheInfo",
  "getAppVersion",
  "checkForUpdates",
  "startHotUpdate",
  "relaunchApp",
  "markBootVerified",
  "notifyUiReady",
  "onUpdateProgress",
  "minimize",
  "maximize",
  "close",
  "isMaximized",
  "onMaximizedChange",
] as const;

function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  return (
    normalized === "127.0.0.1" ||
    normalized === "localhost" ||
    normalized === "::1" ||
    normalized === "::ffff:127.0.0.1"
  );
}

async function assertPortFree(port: number, diagnostic: string): Promise<void> {
  const free = await new Promise<boolean>((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.listen(port, "127.0.0.1", () => {
      srv.close(() => resolve(true));
    });
  });
  if (!free) {
    throw new Error(diagnostic);
  }
}

async function waitForPortReleased(port: number, timeoutMs = 5_000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const free = await new Promise<boolean>((resolve) => {
      const srv = net.createServer();
      srv.once("error", () => resolve(false));
      srv.listen(port, "127.0.0.1", () => {
        srv.close(() => resolve(true));
      });
    });
    if (free) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

test("CatCut Electron smoke: isolated boot, network isolation, preload, API, project creation, clean teardown", async () => {
  if (!existsSync(path.join(RUNTIME_DIR, "dist-electron", "main.cjs"))) {
    throw new Error(`Missing staged runtime at ${RUNTIME_DIR}. Run "pnpm build" before "pnpm test:e2e".`);
  }

  await assertPortFree(
    REMOTE_DEBUGGING_PORT,
    `Remote debugging port ${REMOTE_DEBUGGING_PORT} is already in use on 127.0.0.1. Close any running CatCut/Electron dev instance before running E2E smoke tests.`,
  );

  const tempRoot = mkdtempSync(path.join(os.tmpdir(), "catcut-e2e-smoke-"));
  const localAppData = path.join(tempRoot, "LocalAppData");
  const appData = path.join(tempRoot, "Roaming");
  const userDataDir = path.join(localAppData, "CatCut", "User Data");
  mkdirSync(userDataDir, { recursive: true });
  mkdirSync(appData, { recursive: true });
  writeFileSync(path.join(userDataDir, "server_config.json"), JSON.stringify({ telemetryEnabled: false }), "utf8");

  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v !== undefined) env[k] = v;
  }
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.TEST_RUNNER;
  env.LOCALAPPDATA = localAppData;
  env.APPDATA = appData;
  env.R2_PUBLIC_DOMAIN = "off";
  env.VOICE_PREVIEWS_CDN_URL = "off";
  env.CATCUT_UPDATE_URL = "http://127.0.0.1:0/disabled";
  env.NODE_ENV = "production";

  const electronExecutable = require("electron") as string;
  const electronApp = await electron.launch({
    executablePath: electronExecutable,
    args: [
      RUNTIME_DIR,
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--disable-gpu-sandbox",
    ],
    cwd: RUNTIME_DIR,
    env,
  });

  const blockedExternalRequests: Array<{ url: string; method: string; resourceType: string }> = [];
  let backendPort: number | null = null;
  let closed = false;

  try {
    await electronApp.context().route("**/*", async (route) => {
      const req = route.request();
      const urlStr = req.url();
      let isAllowed = true;
      try {
        const parsed = new URL(urlStr);
        if (
          parsed.protocol === "http:" ||
          parsed.protocol === "https:" ||
          parsed.protocol === "ws:" ||
          parsed.protocol === "wss:"
        ) {
          isAllowed = isLoopbackHost(parsed.hostname);
        }
      } catch {
        isAllowed = false;
      }

      if (!isAllowed) {
        blockedExternalRequests.push({
          url: urlStr,
          method: req.method(),
          resourceType: req.resourceType(),
        });
        await route.abort();
        return;
      }
      await route.continue();
    });

    const deadline = Date.now() + 30_000;
    let mainWindow = electronApp.windows().find((w) => /^http:\/\/127\.0\.0\.1:\d+\//.test(w.url()));
    while (!mainWindow && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 200));
      mainWindow = electronApp.windows().find((w) => /^http:\/\/127\.0\.0\.1:\d+\//.test(w.url()));
    }
    if (!mainWindow) {
      throw new Error(
        `Timed out waiting for loopback app window. Open windows: ${electronApp
          .windows()
          .map((w) => w.url())
          .join(", ")}`,
      );
    }

    await mainWindow.waitForLoadState("domcontentloaded");
    await mainWindow.waitForFunction(() => {
      const g = globalThis as unknown as { document?: { readyState?: string } };
      return g.document?.readyState === "complete";
    });
    await mainWindow.waitForFunction(() => {
      const g = globalThis as unknown as {
        document?: {
          getElementById: (id: string) => { childElementCount: number; innerText?: string } | null;
        };
      };
      const root = g.document?.getElementById("root");
      return Boolean(root && root.childElementCount > 0 && (root.innerText || "").trim().length > 0);
    });
    await mainWindow.waitForFunction(() => {
      const g = globalThis as unknown as {
        document?: { getElementById: (id: string) => unknown };
        getComputedStyle: (el: unknown) => { display: string; opacity: string; visibility: string };
      };
      const splash = g.document?.getElementById("app-splash");
      if (!splash) return true;
      const style = g.getComputedStyle(splash);
      return style.display === "none" || style.opacity === "0" || style.visibility === "hidden";
    });

    const domAndBridge = await mainWindow.evaluate(
      async ({ globals, members }) => {
        const win = globalThis as unknown as Record<string, unknown> & {
          document: {
            readyState: string;
            getElementById: (id: string) => { innerText?: string } | null;
          };
        };
        const missingGlobals = globals.filter((g) => !win[g]);
        const missingMembers: Record<string, string[]> = {};
        for (const g of globals) {
          const obj = (win[g] as Record<string, unknown> | undefined) || {};
          missingMembers[g] = members.filter((m) => !(m in obj));
        }

        const catcutBridge = win.catcut as {
          getAppInfo: () => Promise<{ version: string; port: number; userData: string }>;
          getAppVersion: () => Promise<{ currentVersion: string; factoryVersion: string }>;
        };
        const appInfo = await catcutBridge.getAppInfo();
        const appVersion = await catcutBridge.getAppVersion();

        const sysPathsRes = await fetch("/api/system/paths");
        const sysPathsStatus = sysPathsRes.status;

        const createRes = await fetch("/api/projects/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Playwright E2E Smoke" }),
        });
        const createStatus = createRes.status;
        const createBody = (await createRes.json()) as {
          success?: boolean;
          project?: { id?: string; name?: string; projectDir?: string; draftsDir?: string };
        };

        return {
          readyState: win.document.readyState,
          rootText: (win.document.getElementById("root")?.innerText || "").slice(0, 300),
          bootPrefs: win.__CATCUT_BOOT_PREFS__ ?? null,
          hasRequire: typeof win.require !== "undefined",
          missingGlobals,
          missingMembers,
          appInfo,
          appVersion,
          sysPathsStatus,
          createStatus,
          createBody,
        };
      },
      { globals: [...PRELOAD_GLOBALS], members: [...PRELOAD_MEMBERS] },
    );

    expect(domAndBridge.readyState).toBe("complete");
    expect(domAndBridge.rootText.length).toBeGreaterThan(0);
    expect(domAndBridge.bootPrefs).not.toBeNull();
    expect(typeof domAndBridge.bootPrefs).toBe("object");
    expect(domAndBridge.hasRequire).toBe(false);
    expect(domAndBridge.missingGlobals).toEqual([]);
    for (const missing of Object.values(domAndBridge.missingMembers)) {
      expect(missing).toEqual([]);
    }

    expect(domAndBridge.appInfo.version).toBe("1.0.3");
    expect(domAndBridge.appInfo.port).toBeGreaterThanOrEqual(6500);
    expect(domAndBridge.appInfo.port).toBeLessThanOrEqual(6599);
    expect(path.resolve(domAndBridge.appInfo.userData).toLowerCase()).toBe(path.resolve(userDataDir).toLowerCase());
    backendPort = domAndBridge.appInfo.port;

    expect(domAndBridge.appVersion).toEqual({
      currentVersion: "1.0.3",
      factoryVersion: "1.0.3",
    });

    expect(domAndBridge.sysPathsStatus).toBe(200);

    // Unauthenticated direct loopback request must be rejected with 403 { error: "Forbidden" }
    const unauthRes = await fetch(`http://127.0.0.1:${backendPort}/api/system/paths`);
    expect(unauthRes.status).toBe(403);
    expect(await unauthRes.json()).toEqual({ error: "Forbidden" });

    // Project creation wrote valid project_config.json inside isolated temp Projects/
    expect(domAndBridge.createStatus).toBe(200);
    expect(domAndBridge.createBody.success).toBe(true);
    const createdProject = domAndBridge.createBody.project;
    expect(createdProject?.id).toMatch(/^cc_/);
    expect(createdProject?.projectDir).toBeTruthy();

    const projectDir = path.resolve(createdProject!.projectDir!);
    const projectsRoot = path.resolve(userDataDir, "Projects");
    expect(projectDir.toLowerCase().startsWith(projectsRoot.toLowerCase())).toBe(true);

    const projectConfigPath = path.join(projectDir, "project_config.json");
    expect(existsSync(projectConfigPath)).toBe(true);
    const projectConfig = JSON.parse(readFileSync(projectConfigPath, "utf8")) as Record<string, unknown>;
    expect(projectConfig.id).toBe(createdProject!.id);
    expect(projectConfig.name).toBe("Playwright E2E Smoke");

    const telemetryOrServiceRequests = blockedExternalRequests.filter((r) =>
      /telemetry|feedback|catalog|update|manifest|r2\.|workers\.dev|supabase/i.test(r.url),
    );
    expect(telemetryOrServiceRequests).toEqual([]);

    const unexpectedExternal = blockedExternalRequests.filter(
      (r) => !/^https?:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|local\.adguard\.org)\//i.test(r.url),
    );
    expect(unexpectedExternal).toEqual([]);

    const mainLogPath = path.join(userDataDir, "logs", "catcut-main.log");
    if (existsSync(mainLogPath)) {
      const mainLog = readFileSync(mainLogPath, "utf8");
      expect(mainLog).not.toMatch(/telemetry.*(sent|ok|200)/i);
    }

    const closeStart = Date.now();
    await electronApp.close();
    closed = true;
    expect(Date.now() - closeStart).toBeLessThanOrEqual(10_000);

    const portReleased = await waitForPortReleased(backendPort, 5_000);
    expect(portReleased).toBe(true);
  } finally {
    if (!closed) {
      await electronApp.close().catch(() => {});
    }
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
