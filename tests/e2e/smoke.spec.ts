import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { type ElectronApplication, expect, type Page, test, type TestInfo } from "@playwright/test";
import { PRELOAD_GLOBALS } from "../../src/shared/contracts/ipc/channels";
import {
  PRELOAD_BRIDGE_MEMBERS,
  cleanupTempDir,
  closeElectronBounded,
  isPortFree,
  launchIsolatedElectron,
  waitForLoopbackWindow,
  waitForPortReleased,
} from "../helpers/electron-test-utils";

const require = createRequire(path.resolve("package.json"));
const ROOT = path.resolve(__dirname, "../..");
const REMOTE_DEBUGGING_PORT = 9223;
const EXTERNAL_NET_RE = /^(?:https?|wss?):\/\/(?!(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(?:\/|$))/i;

type BlockedExternalRequest = { url: string; method: string; resourceType: string };

async function installExternalNetworkBlocker(electronApp: ElectronApplication): Promise<BlockedExternalRequest[]> {
  const blocked: BlockedExternalRequest[] = [];
  await electronApp.context().route(EXTERNAL_NET_RE, async (route) => {
    const req = route.request();
    blocked.push({
      url: req.url(),
      method: req.method(),
      resourceType: req.resourceType(),
    });
    await route.abort();
  });
  return blocked;
}

function assertNoUnexpectedExternalRequests(blocked: BlockedExternalRequest[]): void {
  const telemetryOrServiceRequests = blocked.filter((r) =>
    /telemetry|feedback|catalog|update|manifest|r2\.|workers\.dev|supabase/i.test(r.url),
  );
  expect(telemetryOrServiceRequests).toEqual([]);

  const unexpectedExternal = blocked.filter(
    (r) => !/^https?:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\//i.test(r.url),
  );
  expect(unexpectedExternal).toEqual([]);
}

async function waitForDashboardReady(mainWindow: Page): Promise<void> {
  await mainWindow.waitForLoadState("domcontentloaded", { timeout: 30_000 });
  await mainWindow.waitForLoadState("load", { timeout: 45_000 });
  await mainWindow.waitForFunction(
    () => {
      const g = globalThis as unknown as {
        document?: {
          getElementById: (id: string) => { childElementCount: number; innerText?: string } | null;
        };
      };
      const root = g.document?.getElementById("root");
      return Boolean(root && root.childElementCount > 0 && (root.innerText || "").trim().length > 0);
    },
    undefined,
    { timeout: 45_000 },
  );
  await mainWindow.waitForFunction(
    () => {
      const g = globalThis as unknown as {
        document?: { getElementById: (id: string) => unknown };
        getComputedStyle: (el: unknown) => { display: string; opacity: string; visibility: string };
      };
      const splash = g.document?.getElementById("app-splash");
      if (!splash) return true;
      const style = g.getComputedStyle(splash);
      return style.display === "none" || style.opacity === "0" || style.visibility === "hidden";
    },
    undefined,
    { timeout: 45_000 },
  );
  await mainWindow.waitForFunction(
    () => {
      const g = globalThis as unknown as { document?: { readyState?: string } };
      return g.document?.readyState === "complete";
    },
    undefined,
    { timeout: 30_000 },
  );
}

async function attachDiagnostics(
  testInfo: TestInfo,
  userDataDir: string,
  getStdioLogs: () => string,
  pageErrors: string[],
): Promise<void> {
  const stdio = getStdioLogs();
  if (stdio) {
    await testInfo.attach("electron-stdio.log", { body: stdio, contentType: "text/plain" });
    if (process.env.CI === "true") {
      console.error(`[e2e-diag:stdio]\n${stdio.split(/\r?\n/).slice(-40).join("\n")}`);
    }
  }
  if (pageErrors.length > 0) {
    const joinedErrors = pageErrors.join("\n");
    await testInfo.attach("page-errors.log", { body: joinedErrors, contentType: "text/plain" });
    if (process.env.CI === "true") {
      console.error(`[e2e-diag:pageerror]\n${joinedErrors}`);
    }
  }
  const mainLogPath = path.join(userDataDir, "logs", "catcut-main.log");
  if (existsSync(mainLogPath)) {
    const mainLog = readFileSync(mainLogPath, "utf8");
    await testInfo.attach("catcut-main.log", {
      body: mainLog,
      contentType: "text/plain",
    });
    if (process.env.CI === "true") {
      console.error(`[e2e-diag:main-log]\n${mainLog.split(/\r?\n/).slice(-40).join("\n")}`);
    }
  }
}

async function runEarlyProbeFlag(flag: "--catcut-verify-ota" | "--catcut-verify-install"): Promise<{
  code: number | null;
  pid: number | undefined;
  stderr: string;
}> {
  const tempRoot = mkdtempSync(path.join(os.tmpdir(), "catcut-e2e-probe-"));
  const localAppData = path.join(tempRoot, "LocalAppData");
  const appData = path.join(tempRoot, "Roaming");
  mkdirSync(localAppData, { recursive: true });
  mkdirSync(appData, { recursive: true });

  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.TEST_RUNNER;
  delete env.CATCUT_UPDATE_URL;
  env.LOCALAPPDATA = localAppData;
  env.APPDATA = appData;
  env.NODE_ENV = "production";

  const electronExecutable = require("electron") as string;
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(
        electronExecutable,
        [
          ROOT,
          flag,
          "--use-gl=angle",
          "--use-angle=swiftshader",
          "--enable-unsafe-swiftshader",
          "--disable-gpu-sandbox",
        ],
        { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] },
      );
      let stderr = "";
      child.stderr?.on("data", (chunk: Buffer) => {
        stderr += chunk.toString();
      });
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        reject(new Error(`Probe ${flag} timed out after 15s: ${stderr}`));
      }, 15_000);
      child.once("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.once("exit", (code) => {
        clearTimeout(timer);
        resolve({ code, pid: child.pid, stderr });
      });
    });
  } finally {
    cleanupTempDir(tempRoot);
  }
}

test("CatCut TS main/preload E2E smoke: boot, preload, auth, project creation, offline update check, navigation guard, clean teardown", async ({ browserName: _browserName }, testInfo) => {
  const mainEntry = path.join(ROOT, "out", "main", "index.js");
  if (!existsSync(mainEntry)) {
    throw new Error(`Missing built entry at ${mainEntry}. Run "pnpm build" before "pnpm test:e2e".`);
  }

  if (!(await isPortFree(REMOTE_DEBUGGING_PORT))) {
    throw new Error(
      `Remote debugging port ${REMOTE_DEBUGGING_PORT} is already in use on 127.0.0.1. Close any running CatCut/Electron dev instance before running E2E smoke tests.`,
    );
  }

  const { electronApp, tempRoot, userDataDir, getStdioLogs } = await launchIsolatedElectron(ROOT, {
    prefix: "catcut-e2e-smoke-",
  });

  const pageErrors: string[] = [];
  let backendPort: number | null = null;
  let closed = false;

  try {
    const blockedExternalRequests = await installExternalNetworkBlocker(electronApp);

    const mainWindow = await waitForLoopbackWindow(electronApp, 30_000);
    mainWindow.on("pageerror", (err) => pageErrors.push(err.stack || err.message));

    await waitForDashboardReady(mainWindow);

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
          getAppInfo: () => Promise<{ version: string; port: number; userData: string; isPackaged: boolean }>;
          getAppVersion: () => Promise<{ currentVersion: string; factoryVersion: string }>;
          checkForUpdates: () => Promise<{
            hasUpdate: boolean;
            currentVersion: string;
            requiresFullInstaller: boolean;
            manifest: unknown;
          }>;
        };
        const appInfo = await catcutBridge.getAppInfo();
        const appVersion = await catcutBridge.getAppVersion();
        const updateCheck = await catcutBridge.checkForUpdates();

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
          updateCheck,
          sysPathsStatus,
          createStatus,
          createBody,
        };
      },
      { globals: [...PRELOAD_GLOBALS], members: [...PRELOAD_BRIDGE_MEMBERS] },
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

    expect(domAndBridge.appInfo.isPackaged).toBe(false);
    expect(domAndBridge.appInfo.version).toBe("1.0.3");
    expect(domAndBridge.appInfo.port).toBeGreaterThanOrEqual(6500);
    expect(domAndBridge.appInfo.port).toBeLessThanOrEqual(6599);
    expect(path.resolve(domAndBridge.appInfo.userData).toLowerCase()).toBe(path.resolve(userDataDir).toLowerCase());
    backendPort = domAndBridge.appInfo.port;

    expect(domAndBridge.appVersion).toEqual({
      currentVersion: "1.0.3",
      factoryVersion: "1.0.3",
    });

    // Offline default (ADR 0009): CATCUT_UPDATE_URL is unset, so checkForUpdates emits zero outbound requests.
    expect(domAndBridge.updateCheck).toEqual({
      hasUpdate: false,
      currentVersion: "1.0.3",
      requiresFullInstaller: false,
      manifest: null,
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

    // External window.open must be denied without spawning a new Electron window or OS browser tab.
    await electronApp.evaluate(({ shell }) => {
      const g = globalThis as unknown as {
        __catcutTestOrigOpenExternal?: typeof shell.openExternal;
        __catcutTestOpenedExternals?: string[];
      };
      g.__catcutTestOrigOpenExternal = shell.openExternal.bind(shell);
      g.__catcutTestOpenedExternals = [];
      shell.openExternal = async (url: string) => {
        g.__catcutTestOpenedExternals!.push(url);
      };
    });
    try {
      const windowCountBefore = electronApp.windows().length;
      const popupReturnedNull = await mainWindow.evaluate(() => {
        const w = globalThis as unknown as { open: (url: string) => unknown };
        return w.open("https://example.com") === null;
      });
      expect(popupReturnedNull).toBe(true);
      expect(electronApp.windows().length).toBe(windowCountBefore);
      await expect
        .poll(async () =>
          electronApp.evaluate(() => {
            const g = globalThis as unknown as { __catcutTestOpenedExternals?: string[] };
            return g.__catcutTestOpenedExternals ?? [];
          }),
        )
        .toEqual(["https://example.com/"]);
    } finally {
      await electronApp.evaluate(({ shell }) => {
        const g = globalThis as unknown as {
          __catcutTestOrigOpenExternal?: typeof shell.openExternal;
          __catcutTestOpenedExternals?: string[];
        };
        if (g.__catcutTestOrigOpenExternal) {
          shell.openExternal = g.__catcutTestOrigOpenExternal;
        }
        delete g.__catcutTestOrigOpenExternal;
        delete g.__catcutTestOpenedExternals;
      });
    }

    assertNoUnexpectedExternalRequests(blockedExternalRequests);
    expect(pageErrors).toEqual([]);

    const mainLogPath = path.join(userDataDir, "logs", "catcut-main.log");
    if (existsSync(mainLogPath)) {
      const mainLog = readFileSync(mainLogPath, "utf8");
      expect(mainLog).not.toMatch(/telemetry.*(sent|ok|200)/i);
    }

    const closeStart = Date.now();
    closed = true;
    await closeElectronBounded(electronApp, 10_000);
    expect(Date.now() - closeStart).toBeLessThanOrEqual(10_500);

    const portReleased = await waitForPortReleased(backendPort, 5_000, 100);
    expect(portReleased).toBe(true);
  } catch (err) {
    await attachDiagnostics(testInfo, userDataDir, getStdioLogs, pageErrors);
    throw err;
  } finally {
    if (!closed) {
      await closeElectronBounded(electronApp, 10_000, { strict: false });
    }
    cleanupTempDir(tempRoot);
  }
});

test("CatCut early probe --catcut-verify-ota exits 0 cleanly without leaking app data", async () => {
  const result = await runEarlyProbeFlag("--catcut-verify-ota");
  expect(result.code).toBe(0);
  if (result.pid) {
    const probeDir = path.join(os.tmpdir(), `catcut-ota-probe-${result.pid}`);
    try {
      if (existsSync(probeDir)) {
        // Electron 45 on Windows holds GPU cache locks until exit; only Chromium cache dirs may linger.
        const lingeringEntries = readdirSync(probeDir).filter(
          (entry) => !["GPUPersistentCache", "ShaderCache", "GrShaderCache", "GraphiteDawnCache"].includes(entry),
        );
        expect(lingeringEntries).toEqual([]);
      }
    } finally {
      cleanupTempDir(probeDir);
    }
    expect(existsSync(probeDir)).toBe(false);
  }
});

test("CatCut early probe --catcut-verify-install exits 0 cleanly", async () => {
  const result = await runEarlyProbeFlag("--catcut-verify-install");
  expect(result.code).toBe(0);
});
