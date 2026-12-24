import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { PRELOAD_GLOBALS } from "../../src/shared/contracts/ipc/channels";
import {
  assertNoUnexpectedExternalRequests,
  assertStrictCspHeader,
  attachApi503Tracker,
  attachContextCspViolationListener,
  attachDiagnostics,
  installExternalNetworkBlocker,
  trackInitialRootResponses,
  trackWindowDiagnostics,
  waitForDashboardReady,
} from "../helpers/e2e-utils";
import {
  PRELOAD_BRIDGE_MEMBERS,
  cleanupTempDir,
  closeElectronBounded,
  launchPackagedElectron,
  waitForLoopbackWindow,
  waitForPortReleased,
} from "../helpers/electron-test-utils";

const ROOT = path.resolve(__dirname, "../..");
const PACKAGED_EXE = path.join(ROOT, "release", "win-unpacked", "MyCut.exe");

test("Packaged MyCut.exe smoke: ASAR boot, preload, catalogs, auth, project creation, offline updater, clean teardown", async ({ browserName: _browserName }, testInfo) => {
  if (!existsSync(PACKAGED_EXE)) {
    throw new Error(`Missing packaged executable at ${PACKAGED_EXE}. Run "pnpm run package" first.`);
  }

  const { electronApp, tempRoot, userDataDir, getStdioLogs } = await launchPackagedElectron(PACKAGED_EXE, {
    prefix: "catcut-packaged-e2e-",
    env: { CATCUT_FORBID_LEGACY_LOAD: "1" },
  });

  const diagnostics = trackWindowDiagnostics(electronApp);
  const api503Responses = attachApi503Tracker(electronApp);
  const initialRootResponses = trackInitialRootResponses(electronApp);
  let mainWindow: Page | null = null;
  let backendPort: number | null = null;
  let closed = false;

  try {
    const blockedExternalRequests = await installExternalNetworkBlocker(electronApp);
    const cspViolations = await attachContextCspViolationListener(electronApp);

    mainWindow = await waitForLoopbackWindow(electronApp, 30_000);

    await waitForDashboardReady(mainWindow);
    await expect(mainWindow.getByTestId("workspace-slot")).toBeVisible();

    if (initialRootResponses.length > 0) {
      expect(initialRootResponses[0]!.status).toBe(200);
      assertStrictCspHeader(initialRootResponses[0]!.csp);
    }

    const origin = new URL(mainWindow.url()).origin;
    const defaultRootRes = await mainWindow.goto(`${origin}/`, { waitUntil: "load" });
    expect(defaultRootRes?.status()).toBe(200);
    assertStrictCspHeader(defaultRootRes?.headers()["content-security-policy"]);
    expect(defaultRootRes?.headers()["x-content-type-options"]).toBe("nosniff");
    expect(defaultRootRes?.headers()["referrer-policy"]).toBe("no-referrer");
    expect(defaultRootRes?.headers()["x-frame-options"]).toBe("DENY");
    await waitForDashboardReady(mainWindow);
    await expect(mainWindow.getByTestId("workspace-slot")).toBeVisible();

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

        const settingsRes = await fetch("/api/settings");
        const settingsStatus = settingsRes.status;

        const projectsRes = await fetch("/api/projects");
        const projectsStatus = projectsRes.status;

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
          settingsStatus,
          projectsStatus,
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
    expect(result.settingsStatus).toBe(200);
    expect(result.projectsStatus).toBe(200);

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

    assertNoUnexpectedExternalRequests(blockedExternalRequests, { allowGoogleFonts: false });
    expect(api503Responses).toEqual([]);
    expect(cspViolations).toEqual([]);
    expect(diagnostics.consoleErrors).toEqual([]);
    expect(diagnostics.pageErrors).toEqual([]);

    // Confirm unknown /api/* returns 404 (177/177 TS routes active, legacy fallback off by default).
    const unknownApiStatus = await mainWindow.evaluate(async () => {
      const res = await fetch("/api/__nonexistent_legacy_probe__");
      return res.status;
    });
    expect(unknownApiStatus).toBe(404);

    // Pre-seed sanitized CatCut 1.0.3 legacy fixture, open in packaged Editor V2, edit, save, export PNG, and verify unknown fields preserved.
    const legacyFixturePath = path.join(ROOT, "tests", "fixtures", "projects", "legacy-unknown-fields.json");
    const legacyProjectDir = path.join(userDataDir, "Projects", "Legacy Unknown Fields");
    const legacyConfigPath = path.join(legacyProjectDir, "project_config.json");
    mkdirSync(legacyProjectDir, { recursive: true });
    writeFileSync(legacyConfigPath, readFileSync(legacyFixturePath, "utf8"), "utf8");

    const editorNavRes = await mainWindow.goto(`${origin}/project/cc_fixture_legacy_unknown`, { waitUntil: "load" });
    expect(editorNavRes?.status()).toBe(200);
    assertStrictCspHeader(editorNavRes?.headers()["content-security-policy"]);
    expect(editorNavRes?.headers()["x-content-type-options"]).toBe("nosniff");
    expect(editorNavRes?.headers()["referrer-policy"]).toBe("no-referrer");
    expect(editorNavRes?.headers()["x-frame-options"]).toBe("DENY");
    await expect(mainWindow.getByTestId("editor-rail-tab-text")).toBeVisible({ timeout: 20_000 });

    await mainWindow.getByTestId("editor-rail-tab-text").click();
    await mainWindow.getByTestId("editor-quick-add-text").click();

    await expect
      .poll(
        () => {
          const saved = JSON.parse(readFileSync(legacyConfigPath, "utf8")) as {
            legacyCustomFlag?: unknown;
            recapMasterData?: { notes?: unknown[] };
            exportOptions?: { legacyEncoderPreset?: unknown };
            segments?: Array<{ legacySceneScore?: unknown }>;
            overlayClips?: Array<{ nestedPluginMeta?: { plugin?: unknown } }>;
          };
          return (
            saved.legacyCustomFlag === true &&
            Array.isArray(saved.recapMasterData?.notes) &&
            saved.recapMasterData.notes.includes("preserve-me") &&
            saved.exportOptions?.legacyEncoderPreset === "medium" &&
            saved.segments?.[0]?.legacySceneScore === 0.91 &&
            saved.overlayClips?.[0]?.nestedPluginMeta?.plugin === "recap-v0" &&
            (saved.overlayClips?.length ?? 0) >= 2
          );
        },
        { timeout: 15_000, intervals: [250] },
      )
      .toBe(true);

    const legacyExportsDir = path.join(legacyProjectDir, "exports");
    mkdirSync(legacyExportsDir, { recursive: true });
    await mainWindow.getByTestId("player-overflow-menu-btn").click();
    await mainWindow.getByTestId("player-capture-still-btn").click();
    await expect(mainWindow.getByTestId("still-name-input")).toBeVisible();
    await mainWindow.getByTestId("still-folder-input").fill(legacyExportsDir);
    await mainWindow.getByTestId("still-name-input").fill("pkg_legacy_still");
    await mainWindow.getByTestId("still-export-btn").click();
    await expect(mainWindow.getByTestId("still-success")).toBeVisible({ timeout: 20_000 });
    const stillOut = path.join(legacyExportsDir, "pkg_legacy_still.png");
    expect(existsSync(stillOut)).toBe(true);
    expect(statSync(stillOut).size).toBeGreaterThan(0);

    const closeStart = Date.now();
    closed = true;
    await closeElectronBounded(electronApp, 10_000);
    expect(Date.now() - closeStart).toBeLessThanOrEqual(10_500);

    const portReleased = await waitForPortReleased(backendPort, 5_000, 100);
    expect(portReleased).toBe(true);
  } catch (err) {
    await attachDiagnostics(
      testInfo,
      userDataDir,
      getStdioLogs,
      diagnostics.pageErrors,
      "packaged",
      {
        mainWindow,
        consoleErrors: diagnostics.consoleErrors,
        failedRequests: diagnostics.failedRequests,
      },
    );
    throw err;
  } finally {
    if (!closed) {
      await closeElectronBounded(electronApp, 10_000, { strict: false });
    }
    cleanupTempDir(tempRoot);
  }
});
