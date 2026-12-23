import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { type ElectronApplication, expect, type Page, test, type TestInfo } from "@playwright/test";
import { PRELOAD_GLOBALS } from "../../src/shared/contracts/ipc/channels";
import {
  PRELOAD_BRIDGE_MEMBERS,
  cleanupTempDir,
  closeElectronBounded,
  launchPackagedElectron,
  waitForLoopbackWindow,
  waitForPortReleased,
} from "../helpers/electron-test-utils";

const ROOT = path.resolve(__dirname, "../..");
const PACKAGED_EXE = path.join(ROOT, "release", "win-unpacked", "CatCut.exe");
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
    await testInfo.attach("packaged-electron-stdio.log", { body: stdio, contentType: "text/plain" });
    if (process.env.CI === "true") {
      console.error(`[packaged-e2e-diag:stdio]\n${stdio.split(/\r?\n/).slice(-40).join("\n")}`);
    }
  }
  if (pageErrors.length > 0) {
    const joinedErrors = pageErrors.join("\n");
    await testInfo.attach("packaged-page-errors.log", { body: joinedErrors, contentType: "text/plain" });
    if (process.env.CI === "true") {
      console.error(`[packaged-e2e-diag:pageerror]\n${joinedErrors}`);
    }
  }
  const mainLogPath = path.join(userDataDir, "logs", "catcut-main.log");
  if (existsSync(mainLogPath)) {
    const mainLog = readFileSync(mainLogPath, "utf8");
    await testInfo.attach("packaged-catcut-main.log", {
      body: mainLog,
      contentType: "text/plain",
    });
    if (process.env.CI === "true") {
      console.error(`[packaged-e2e-diag:main-log]\n${mainLog.split(/\r?\n/).slice(-40).join("\n")}`);
    }
  }
}

test("Packaged CatCut.exe smoke: ASAR boot, preload, catalogs, auth, project creation, offline updater, clean teardown", async ({ browserName: _browserName }, testInfo) => {
  if (!existsSync(PACKAGED_EXE)) {
    throw new Error(`Missing packaged executable at ${PACKAGED_EXE}. Run "pnpm run package" first.`);
  }

  const { electronApp, tempRoot, userDataDir, getStdioLogs } = await launchPackagedElectron(PACKAGED_EXE, {
    prefix: "catcut-packaged-e2e-",
  });

  const pageErrors: string[] = [];
  let backendPort: number | null = null;
  let closed = false;

  try {
    const blockedExternalRequests = await installExternalNetworkBlocker(electronApp);

    const mainWindow = await waitForLoopbackWindow(electronApp, 30_000);
    mainWindow.on("pageerror", (err) => pageErrors.push(err.stack || err.message));

    await waitForDashboardReady(mainWindow);

    const result = await mainWindow.evaluate(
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

        const voicesRes = await fetch("/api/tts/voices");
        const voicesStatus = voicesRes.status;
        const voicesJson = (await voicesRes.json()) as { voices?: unknown[] };

        const poolsRes = await fetch("/api/cloned-voices/preview-pools");
        const poolsStatus = poolsRes.status;
        const poolsJson = (await poolsRes.json()) as { pools?: Record<string, unknown> };

        const sysPathsRes = await fetch("/api/system/paths");
        const sysPathsStatus = sysPathsRes.status;

        const createRes = await fetch("/api/projects/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: "Packaged E2E Smoke" }),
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
          voicesStatus,
          voiceCount: voicesJson.voices?.length ?? 0,
          poolsStatus,
          poolCount: Object.keys(poolsJson.pools ?? {}).length,
          sysPathsStatus,
          createStatus,
          createBody,
        };
      },
      { globals: [...PRELOAD_GLOBALS], members: [...PRELOAD_BRIDGE_MEMBERS] },
    );

    expect(result.readyState).toBe("complete");
    expect(result.rootText.length).toBeGreaterThan(0);
    expect(result.bootPrefs).not.toBeNull();
    expect(typeof result.bootPrefs).toBe("object");
    expect(result.hasRequire).toBe(false);
    expect(result.missingGlobals).toEqual([]);
    for (const missing of Object.values(result.missingMembers)) {
      expect(missing).toEqual([]);
    }

    expect(result.appInfo.isPackaged).toBe(true);
    expect(result.appInfo.version).toBe("1.0.3");
    expect(result.appInfo.port).toBeGreaterThanOrEqual(6500);
    expect(result.appInfo.port).toBeLessThanOrEqual(6599);
    expect(path.resolve(result.appInfo.userData).toLowerCase()).toBe(path.resolve(userDataDir).toLowerCase());
    backendPort = result.appInfo.port;

    expect(result.appVersion).toEqual({
      currentVersion: "1.0.3",
      factoryVersion: "1.0.3",
    });

    expect(result.updateCheck).toEqual({
      hasUpdate: false,
      currentVersion: "1.0.3",
      requiresFullInstaller: false,
      manifest: null,
    });

    expect(result.voicesStatus).toBe(200);
    expect(result.voiceCount).toBe(3647);
    expect(result.poolsStatus).toBe(200);
    expect(result.poolCount).toBe(12);
    expect(result.sysPathsStatus).toBe(200);

    const unauthRes = await fetch(`http://127.0.0.1:${backendPort}/api/system/paths`);
    expect(unauthRes.status).toBe(403);
    expect(await unauthRes.json()).toEqual({ error: "Forbidden" });

    expect(result.createStatus).toBe(200);
    expect(result.createBody.success).toBe(true);
    const createdProject = result.createBody.project;
    expect(createdProject?.id).toMatch(/^cc_/);
    expect(createdProject?.projectDir).toBeTruthy();

    const projectDir = path.resolve(createdProject!.projectDir!);
    const projectsRoot = path.resolve(userDataDir, "Projects");
    expect(projectDir.toLowerCase().startsWith(projectsRoot.toLowerCase())).toBe(true);

    const projectConfigPath = path.join(projectDir, "project_config.json");
    expect(existsSync(projectConfigPath)).toBe(true);
    const projectConfig = JSON.parse(readFileSync(projectConfigPath, "utf8")) as Record<string, unknown>;
    expect(projectConfig.id).toBe(createdProject!.id);
    expect(projectConfig.name).toBe("Packaged E2E Smoke");

    assertNoUnexpectedExternalRequests(blockedExternalRequests);
    expect(pageErrors).toEqual([]);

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
