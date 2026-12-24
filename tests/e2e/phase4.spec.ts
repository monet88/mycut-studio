import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type Page, expect, test } from "@playwright/test";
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
  cleanupTempDir,
  closeElectronBounded,
  isPortFree,
  launchIsolatedElectron,
  waitForLoopbackWindow,
  waitForPortReleased,
} from "../helpers/electron-test-utils";

const ROOT = path.resolve(__dirname, "../..");
const REMOTE_DEBUGGING_PORT = 9223;
const DUMMY_API_KEY = "sk-e2e-dummy-secret-value-not-real";

test.describe.configure({ mode: "serial" });
const SCREENSHOT_SIZES = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

const SETTINGS_TABS = [
  "general",
  "draft",
  "ai",
  "performance",
  "cache",
  "voice_draft",
  "voice",
  "footage_finder",
] as const;

function seedPhase4UserData(userDataDir: string, options: { includeDummySecret?: boolean } = {}): void {
  const serverConfig: Record<string, unknown> = {
    telemetryEnabled: false,
    language: "en",
    defaultFrameRate: 30,
    defaultImageDuration: 5,
  };
  if (options.includeDummySecret) {
    serverConfig.apiKey = DUMMY_API_KEY;
  }
  writeFileSync(path.join(userDataDir, "server_config.json"), JSON.stringify(serverConfig, null, 2), "utf8");

  const projectDir = path.join(userDataDir, "Projects", "Cache Test Project");
  for (const sub of ["videos", "audio", "images", "exports", "cache", "thumbnails", "subtitles"]) {
    mkdirSync(path.join(projectDir, sub), { recursive: true });
  }
  writeFileSync(
    path.join(projectDir, "cache", "waveform.json"),
    JSON.stringify({ samples: [1, 2, 3, 4, 5, 6, 7, 8] }),
    "utf8",
  );
  writeFileSync(
    path.join(projectDir, "project_config.json"),
    JSON.stringify(
      {
        id: "cc_1700000000101",
        name: "Cache Test Project",
        duration: 90,
        orientation: "horizontal",
        resolution: "1080p",
        segments: [],
        overlayClips: [],
        audioName: "",
        audioDuration: 0,
        customApiKey: "",
        createdAt: "2026-06-14T12:00:00.000Z",
        updatedAt: "2026-06-14T12:00:00.000Z",
        lastOpenedAt: "2026-06-14T12:00:00.000Z",
      },
      null,
      2,
    ),
    "utf8",
  );
}

async function waitForAssetsSettled(page: Page): Promise<void> {
  type ImgLike = {
    complete: boolean;
    naturalWidth: number;
    decode?: () => Promise<void>;
    addEventListener: (type: string, cb: () => void, opts?: { once?: boolean }) => void;
    getAttribute: (name: string) => string | null;
  };
  await page.evaluate(async () => {
    const g = globalThis as unknown as {
      document: {
        fonts: { ready: Promise<unknown> };
        querySelectorAll: (sel: string) => ArrayLike<ImgLike>;
      };
    };
    await g.document.fonts.ready;
    const imgs = Array.from(g.document.querySelectorAll("img"));
    await Promise.all(
      imgs.map(async (img) => {
        if (!img.complete) {
          await new Promise<void>((resolve) => {
            img.addEventListener("load", () => resolve(), { once: true });
            img.addEventListener("error", () => resolve(), { once: true });
          });
        }
        if (img.naturalWidth > 0 && typeof img.decode === "function") {
          await img.decode().catch(() => {});
        }
      }),
    );
  });
  const brokenImages = await page.evaluate(() => {
    const g = globalThis as unknown as {
      document: { querySelectorAll: (sel: string) => ArrayLike<ImgLike> };
    };
    return Array.from(g.document.querySelectorAll("img"))
      .filter((img) => !img.complete || img.naturalWidth === 0)
      .map((img) => img.getAttribute("src") ?? "");
  });
  expect(brokenImages).toEqual([]);
}

async function waitForScreenshotReady(page: Page): Promise<void> {
  await expect(page.getByTestId("app-version")).toBeVisible();
  await expect(page.getByTestId("app-version")).toContainText(/\S/);
  await expect(page.getByTestId("sidebar-auth-card")).not.toContainText("Checking account");
  await expect(page.getByTestId("win-maximize")).toHaveAttribute("aria-label", /\S+/);
  await page.waitForFunction(
    () => {
      const g = globalThis as unknown as {
        document?: { getElementById: (id: string) => unknown };
      };
      return !g.document?.getElementById("app-splash");
    },
    undefined,
    { timeout: 10_000, polling: 50 },
  );
  await waitForAssetsSettled(page);
}

async function ensureBuiltAndPortFree(): Promise<void> {
  const mainEntry = path.join(ROOT, "out", "main", "index.js");
  if (!existsSync(mainEntry)) {
    throw new Error(`Missing built entry at ${mainEntry}. Run "pnpm build" before "pnpm test:e2e".`);
  }
  const uiNextEntry = path.join(ROOT, "out", "runtime", "ui-next", "index.html");
  if (!existsSync(uiNextEntry)) {
    throw new Error(`Missing staged Dashboard v2 at ${uiNextEntry}. Run "pnpm build" before "pnpm test:e2e".`);
  }
  if (!(await isPortFree(REMOTE_DEBUGGING_PORT))) {
    throw new Error(
      `Remote debugging port ${REMOTE_DEBUGGING_PORT} is already in use on 127.0.0.1. Close any running CatCut/Electron dev instance before running E2E tests.`,
    );
  }
}

async function assertCleanRuntime(
  blockedExternalRequests: Array<{ url: string; method: string; resourceType: string }>,
  api503Responses: string[],
  cspViolations: string[],
  consoleErrors: string[],
  pageErrors: string[],
): Promise<void> {
  assertNoUnexpectedExternalRequests(blockedExternalRequests, { allowGoogleFonts: false });
  expect(api503Responses).toEqual([]);
  expect(cspViolations).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
}

test("Phase 4 SettingsModal: strict CSP, 8 tabs, screenshots (1280/1440/1920), masked secret preservation, language toggle, and reset", async ({
  browserName: _browserName,
}, testInfo) => {
  await ensureBuiltAndPortFree();

  const { electronApp, tempRoot, userDataDir, getStdioLogs } = await launchIsolatedElectron(ROOT, {
    prefix: "catcut-e2e-phase4-settings-",
    env: {
      CATCUT_FORBID_LEGACY_LOAD: "1",
      TZ: "UTC",
    },
    extraArgs: ["--high-dpi-support=1", "--force-device-scale-factor=1"],
    beforeLaunch: (dir) => seedPhase4UserData(dir, { includeDummySecret: true }),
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
    // Stabilize sidebar greeting text ("Good morning") across wall-clock run times for deterministic screenshots.
    await electronApp.context().addInitScript(() => {
      Date.prototype.getHours = () => 10;
    });

    mainWindow = await waitForLoopbackWindow(electronApp, 30_000);
    await waitForDashboardReady(mainWindow);
    await expect(mainWindow.getByTestId("workspace-slot")).toBeVisible();

    if (initialRootResponses.length > 0) {
      expect(initialRootResponses[0]!.status).toBe(200);
      assertStrictCspHeader(initialRootResponses[0]!.csp);
    }

    const origin = new URL(mainWindow.url()).origin;
    backendPort = Number(new URL(mainWindow.url()).port);

    const bootResponse = await mainWindow.goto(`${origin}/`, { waitUntil: "load" });
    expect(bootResponse?.status()).toBe(200);
    assertStrictCspHeader(bootResponse?.headers()["content-security-policy"]);
    await waitForDashboardReady(mainWindow);

    // Open SettingsModal and verify masked secret response from GET /api/settings.
    const settingsGetPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "GET" && new URL(res.url()).pathname === "/api/settings",
    );
    await mainWindow.getByTestId("settings-button").click();
    const settingsGetRes = await settingsGetPromise;
    expect(settingsGetRes.status()).toBe(200);
    const settingsGetBody = (await settingsGetRes.json()) as { hasApiKey?: boolean };
    expect(settingsGetBody.hasApiKey).toBe(true);
    expect(JSON.stringify(settingsGetBody)).not.toContain(DUMMY_API_KEY);

    await expect(mainWindow.getByTestId("settings-modal-dialog")).toBeVisible();
    await expect(mainWindow.getByTestId("settings-panel-general")).toBeVisible();
    await expect(mainWindow.getByTestId("settings-save-button")).toBeEnabled();

    // Deterministic screenshots of SettingsModal on General tab (default en locale).
    await expect(mainWindow.locator("html")).toHaveAttribute("lang", "en");
    for (const { width, height } of SCREENSHOT_SIZES) {
      await mainWindow.setViewportSize({ width, height });
      await waitForScreenshotReady(mainWindow);
      await expect(mainWindow).toHaveScreenshot(`settings-modal-${width}x${height}.png`, {
        maxDiffPixelRatio: 0.02,
        animations: "disabled",
      });
    }
    await mainWindow.setViewportSize({ width: 1280, height: 720 });

    // Traverse all 8 tabs and verify panel mounts, AI placeholder, diagnostic info, cache info, and voice models status.
    for (const tabId of SETTINGS_TABS) {
      if (tabId === "performance") {
        const diagPromise = mainWindow.waitForResponse(
          (res) =>
            res.request().method() === "GET" && new URL(res.url()).pathname === "/api/system/diagnostic-info",
        );
        await mainWindow.getByTestId(`settings-tab-${tabId}`).click();
        const diagRes = await diagPromise;
        expect(diagRes.status()).toBe(200);
        await expect(mainWindow.getByTestId("settings-panel-performance")).toBeVisible();
        await expect(mainWindow.getByTestId("settings-diagnostics")).toBeVisible();
        await expect(mainWindow.locator(".settings-diag-grid")).toBeVisible();
        continue;
      }

      if (tabId === "cache") {
        const cacheInfoPromise = mainWindow.waitForResponse(
          (res) => res.request().method() === "GET" && new URL(res.url()).pathname === "/api/system/cache-info",
        );
        await mainWindow.getByTestId(`settings-tab-${tabId}`).click();
        const cacheRes = await cacheInfoPromise;
        expect(cacheRes.status()).toBe(200);
        await expect(mainWindow.getByTestId("settings-panel-cache")).toBeVisible();
        await expect(mainWindow.getByTestId("settings-cache-total")).not.toContainText("Calculating");
        await expect(mainWindow.getByTestId("settings-panel-cache")).toContainText("Cache Test Project");
        continue;
      }

      if (tabId === "voice") {
        const modelsStatusPromise = mainWindow.waitForResponse(
          (res) =>
            res.request().method() === "GET" &&
            new URL(res.url()).pathname === "/api/voice-studio/models/status",
        );
        await mainWindow.getByTestId(`settings-tab-${tabId}`).click();
        const modelsRes = await modelsStatusPromise;
        expect(modelsRes.status()).toBe(200);
        await expect(mainWindow.getByTestId("settings-panel-voice")).toBeVisible();
        await expect(mainWindow.getByTestId("voice-models-tab")).toBeVisible();
        await expect(mainWindow.getByTestId("voice-error-banner")).toHaveCount(0);
        continue;
      }

      await mainWindow.getByTestId(`settings-tab-${tabId}`).click();
      await expect(mainWindow.getByTestId(`settings-panel-${tabId}`)).toBeVisible();

      if (tabId === "ai") {
        const aiPanel = mainWindow.getByTestId("settings-panel-ai");
        await expect(aiPanel).toContainText("In Development");
        await expect(aiPanel.locator("button, input, select, textarea")).toHaveCount(0);
      }

      if (tabId === "footage_finder") {
        await expect(mainWindow.getByTestId("settings-footage-drafts-dir-input")).toBeVisible();
        await expect(mainWindow.getByTestId("settings-footage-export-dir-input")).toBeVisible();
      }
    }

    // Save an unrelated setting and verify masked apiKey remains intact on server and disk.
    const configPath = path.join(userDataDir, "server_config.json");
    await mainWindow.getByTestId("settings-tab-draft").click();
    await mainWindow.getByTestId("settings-frame-rate").selectOption("60");
    const saveFrameRatePromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "POST" && new URL(res.url()).pathname === "/api/settings",
    );
    await mainWindow.getByTestId("settings-save-button").click();
    const saveFrameRateRes = await saveFrameRatePromise;
    expect(saveFrameRateRes.status()).toBe(200);
    const saveFrameRateBody = (await saveFrameRateRes.json()) as {
      success?: boolean;
      settings?: { defaultFrameRate?: number; hasApiKey?: boolean };
    };
    expect(saveFrameRateBody.success).toBe(true);
    expect(saveFrameRateBody.settings?.defaultFrameRate).toBe(60);
    expect(saveFrameRateBody.settings?.hasApiKey).toBe(true);
    expect(JSON.stringify(saveFrameRateBody)).not.toContain(DUMMY_API_KEY);
    const diskAfterSave = JSON.parse(readFileSync(configPath, "utf8")) as {
      apiKey?: string;
      defaultFrameRate?: number;
    };
    expect(diskAfterSave.apiKey).toBe(DUMMY_API_KEY);
    expect(diskAfterSave.defaultFrameRate).toBe(60);

    // Reopen SettingsModal and verify GET /api/settings hydrates saved frame rate into DOM.
    await mainWindow.getByTestId("settings-modal-close").click();
    await expect(mainWindow.getByTestId("settings-modal-dialog")).toBeHidden();
    const reopenGetPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "GET" && new URL(res.url()).pathname === "/api/settings",
    );
    await mainWindow.getByTestId("settings-button").click();
    expect((await reopenGetPromise).status()).toBe(200);
    await mainWindow.getByTestId("settings-tab-draft").click();
    await expect(mainWindow.getByTestId("settings-frame-rate")).toHaveValue("60");

    // Toggle language en -> vi -> en via SettingsModal save flow and confirm disk persistence.
    await mainWindow.getByTestId("settings-tab-general").click();
    await mainWindow.getByTestId("settings-language-select").selectOption("vi");
    const saveViPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "POST" && new URL(res.url()).pathname === "/api/settings",
    );
    await mainWindow.getByTestId("settings-save-button").click();
    expect((await saveViPromise).status()).toBe(200);
    await expect(mainWindow.locator("html")).toHaveAttribute("lang", "vi");
    await expect(mainWindow.getByTestId("settings-modal-dialog")).toContainText("Cài đặt");
    await expect(mainWindow.getByTestId("settings-feedback")).toContainText("Đã lưu cài đặt.");
    expect((JSON.parse(readFileSync(configPath, "utf8")) as { language?: string }).language).toBe("vi");

    await mainWindow.getByTestId("settings-language-select").selectOption("en");
    const saveEnPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "POST" && new URL(res.url()).pathname === "/api/settings",
    );
    await mainWindow.getByTestId("settings-save-button").click();
    expect((await saveEnPromise).status()).toBe(200);
    await expect(mainWindow.locator("html")).toHaveAttribute("lang", "en");
    await expect(mainWindow.getByTestId("settings-modal-dialog")).toContainText("Settings");
    expect((JSON.parse(readFileSync(configPath, "utf8")) as { language?: string }).language).toBe("en");

    // Reset defaults: POST /api/settings/reset returns { success, config } and keeps masked secret intact.
    await mainWindow.getByTestId("settings-reset-button").click();
    await expect(mainWindow.getByTestId("settings-reset-confirm-dialog")).toBeVisible();
    const resetPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "POST" && new URL(res.url()).pathname === "/api/settings/reset",
    );
    await mainWindow.getByTestId("settings-reset-confirm-submit").click();
    const resetRes = await resetPromise;
    expect(resetRes.status()).toBe(200);
    const resetBody = (await resetRes.json()) as Record<string, unknown> & {
      success?: boolean;
      config?: { defaultFrameRate?: number; defaultImageDuration?: number; hasApiKey?: boolean };
    };
    expect(resetBody.success).toBe(true);
    expect("settings" in resetBody).toBe(false);
    expect(resetBody.config?.defaultFrameRate).toBe(30);
    expect(resetBody.config?.defaultImageDuration).toBe(5);
    expect(resetBody.config?.hasApiKey).toBe(true);
    expect(JSON.stringify(resetBody)).not.toContain(DUMMY_API_KEY);
    await expect(mainWindow.getByTestId("settings-feedback")).toContainText("Default settings restored.");

    const diskAfterReset = JSON.parse(readFileSync(configPath, "utf8")) as {
      apiKey?: string;
      defaultFrameRate?: number;
      defaultImageDuration?: number;
    };
    expect(diskAfterReset.apiKey).toBe(DUMMY_API_KEY);
    expect(diskAfterReset.defaultFrameRate).toBe(30);
    expect(diskAfterReset.defaultImageDuration).toBe(5);
    await mainWindow.getByTestId("settings-tab-draft").click();
    await expect(mainWindow.getByTestId("settings-frame-rate")).toHaveValue("30");

    await mainWindow.getByTestId("settings-modal-close").click();
    await expect(mainWindow.getByTestId("settings-modal-dialog")).toBeHidden();

    await assertCleanRuntime(
      blockedExternalRequests,
      api503Responses,
      cspViolations,
      diagnostics.consoleErrors,
      diagnostics.pageErrors,
    );

    closed = true;
    await closeElectronBounded(electronApp, 10_000);
    expect(await waitForPortReleased(backendPort, 5_000, 100)).toBe(true);
    expect(await waitForPortReleased(REMOTE_DEBUGGING_PORT, 5_000, 100)).toBe(true);
  } catch (err) {
    await attachDiagnostics(testInfo, userDataDir, getStdioLogs, diagnostics.pageErrors, "phase4-settings", {
      mainWindow,
      consoleErrors: diagnostics.consoleErrors,
      failedRequests: diagnostics.failedRequests,
    });
    throw err;
  } finally {
    if (!closed) {
      await closeElectronBounded(electronApp, 10_000, { strict: false });
    }
    cleanupTempDir(tempRoot);
  }
});

test("Phase 4 workspaces: Voice Studio, Voice Clone, and Footage Finder E2E + screenshots (1280/1440/1920)", async ({
  browserName: _browserName,
}, testInfo) => {
  await ensureBuiltAndPortFree();

  const { electronApp, tempRoot, userDataDir, getStdioLogs } = await launchIsolatedElectron(ROOT, {
    prefix: "catcut-e2e-phase4-workspaces-",
    env: {
      CATCUT_FORBID_LEGACY_LOAD: "1",
      TZ: "UTC",
    },
    extraArgs: ["--high-dpi-support=1", "--force-device-scale-factor=1"],
    beforeLaunch: (dir) => seedPhase4UserData(dir),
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
    // Stabilize sidebar greeting text ("Good morning") across wall-clock run times for deterministic screenshots.
    await electronApp.context().addInitScript(() => {
      Date.prototype.getHours = () => 10;
    });

    mainWindow = await waitForLoopbackWindow(electronApp, 30_000);
    await waitForDashboardReady(mainWindow);
    await expect(mainWindow.getByTestId("workspace-slot")).toBeVisible();

    if (initialRootResponses.length > 0) {
      expect(initialRootResponses[0]!.status).toBe(200);
      assertStrictCspHeader(initialRootResponses[0]!.csp);
    }

    const origin = new URL(mainWindow.url()).origin;
    backendPort = Number(new URL(mainWindow.url()).port);

    const bootResponse = await mainWindow.goto(`${origin}/`, { waitUntil: "load" });
    expect(bootResponse?.status()).toBe(200);
    assertStrictCspHeader(bootResponse?.headers()["content-security-policy"]);
    await waitForDashboardReady(mainWindow);

    await expect(mainWindow.locator(".dash-legacy-pill")).toHaveCount(0);

    // Voice Studio (tts) mount + screenshots at 1280x720, 1440x900, 1920x1080.
    const ttsEnginesPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "GET" && new URL(res.url()).pathname === "/api/voice-studio/engines",
    );
    const ttsHistoryPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "GET" && new URL(res.url()).pathname === "/api/voice-studio/history",
    );
    const ttsClonedPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "GET" && new URL(res.url()).pathname === "/api/cloned-voices",
    );
    const ttsVoicesPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "GET" && new URL(res.url()).pathname === "/api/tts/voices",
    );
    const ttsDraftPromise = mainWindow.waitForResponse(
      (res) =>
        res.request().method() === "GET" && new URL(res.url()).pathname === "/api/voice-studio/draft-state",
    );
    await mainWindow.getByTestId("nav-tts").click();
    await expect(mainWindow.getByTestId("voice-studio-workspace")).toBeVisible();
    await expect(mainWindow.getByTestId("tts-panel")).toBeVisible();
    const ttsResponses = await Promise.all([
      ttsEnginesPromise,
      ttsHistoryPromise,
      ttsClonedPromise,
      ttsVoicesPromise,
      ttsDraftPromise,
    ]);
    for (const res of ttsResponses) {
      expect(res.status()).toBe(200);
    }
    await expect(mainWindow.getByTestId("tts-engine-select")).toBeVisible();
    await expect(mainWindow.getByTestId("voice-error-banner")).toHaveCount(0);
    await expect(mainWindow.locator("iframe")).toHaveCount(0);
    expect(new URL(mainWindow.url()).searchParams.get("legacy")).toBeNull();
    await expect(mainWindow.locator("html")).toHaveAttribute("lang", "en");

    for (const { width, height } of SCREENSHOT_SIZES) {
      await mainWindow.setViewportSize({ width, height });
      await waitForScreenshotReady(mainWindow);
      await expect(mainWindow).toHaveScreenshot(`voice-studio-${width}x${height}.png`, {
        maxDiffPixelRatio: 0.02,
        animations: "disabled",
      });
    }
    await mainWindow.setViewportSize({ width: 1280, height: 720 });

    // Voice Clone (clone_voices) mount verification.
    const cloneEnginesPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "GET" && new URL(res.url()).pathname === "/api/voice-studio/engines",
    );
    const cloneVoicesPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "GET" && new URL(res.url()).pathname === "/api/cloned-voices",
    );
    const clonePoolsPromise = mainWindow.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/cloned-voices/preview-pools",
    );
    await mainWindow.getByTestId("nav-clone-voices").click();
    await expect(mainWindow.getByTestId("clone-panel")).toBeVisible();
    const cloneResponses = await Promise.all([
      cloneEnginesPromise,
      cloneVoicesPromise,
      clonePoolsPromise,
    ]);
    for (const res of cloneResponses) {
      expect(res.status()).toBe(200);
    }
    await expect(mainWindow.getByTestId("clone-error-banner")).toHaveCount(0);
    await expect(mainWindow.locator("iframe")).toHaveCount(0);
    expect(new URL(mainWindow.url()).searchParams.get("legacy")).toBeNull();

    // Footage Finder (footage_finder) mount + screenshots at 1280x720, 1440x900, 1920x1080.
    const footageProjectsPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "GET" && new URL(res.url()).pathname === "/api/footage/projects",
    );
    await mainWindow.getByTestId("nav-footage-finder").click();
    await expect(mainWindow.getByTestId("footage-finder-workspace")).toBeVisible();
    const footageProjectsRes = await footageProjectsPromise;
    expect(footageProjectsRes.status()).toBe(200);
    await expect(mainWindow.getByTestId("footage-project-list")).toBeVisible();
    await expect(mainWindow.getByTestId("footage-loading")).toHaveCount(0);
    await expect(mainWindow.getByTestId("footage-error-banner")).toHaveCount(0);
    await expect(mainWindow.locator("iframe")).toHaveCount(0);
    expect(new URL(mainWindow.url()).searchParams.get("legacy")).toBeNull();
    await expect(mainWindow.locator("html")).toHaveAttribute("lang", "en");

    for (const { width, height } of SCREENSHOT_SIZES) {
      await mainWindow.setViewportSize({ width, height });
      await waitForScreenshotReady(mainWindow);
      await expect(mainWindow).toHaveScreenshot(`footage-finder-${width}x${height}.png`, {
        maxDiffPixelRatio: 0.02,
        animations: "disabled",
      });
    }
    await mainWindow.setViewportSize({ width: 1280, height: 720 });

    await assertCleanRuntime(
      blockedExternalRequests,
      api503Responses,
      cspViolations,
      diagnostics.consoleErrors,
      diagnostics.pageErrors,
    );

    closed = true;
    await closeElectronBounded(electronApp, 10_000);
    expect(await waitForPortReleased(backendPort, 5_000, 100)).toBe(true);
    expect(await waitForPortReleased(REMOTE_DEBUGGING_PORT, 5_000, 100)).toBe(true);
  } catch (err) {
    await attachDiagnostics(testInfo, userDataDir, getStdioLogs, diagnostics.pageErrors, "phase4-workspaces", {
      mainWindow,
      consoleErrors: diagnostics.consoleErrors,
      failedRequests: diagnostics.failedRequests,
    });
    throw err;
  } finally {
    if (!closed) {
      await closeElectronBounded(electronApp, 10_000, { strict: false });
    }
    cleanupTempDir(tempRoot);
  }
});
