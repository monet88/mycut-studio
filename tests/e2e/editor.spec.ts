import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type Page, expect, test } from "@playwright/test";
import {
  assertNoUnexpectedExternalRequests,
  assertStrictCspHeader,
  attachApi503Tracker,
  attachContextCspViolationListener,
  attachDiagnostics,
  ensureBuiltAndPortFree,
  installExternalNetworkBlocker,
  trackInitialRootResponses,
  trackWindowDiagnostics,
  waitForAssetsSettled,
  waitForDashboardReady,
} from "../helpers/e2e-utils";
import {
  cleanupTempDir,
  closeElectronBounded,
  launchIsolatedElectron,
  waitForLoopbackWindow,
  waitForPortReleased,
} from "../helpers/electron-test-utils";

const ROOT = path.resolve(__dirname, "../..");
const REMOTE_DEBUGGING_PORT = 9223;
const FFMPEG_BIN = path.join(ROOT, "native", "bin", "ffmpeg.exe");
const FFPROBE_BIN = path.join(ROOT, "native", "bin", "ffprobe.exe");

const SCREENSHOT_SIZES = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

test.describe.configure({ mode: "serial" });

function generateSyntheticMp4(outPath: string): void {
  expect(existsSync(FFMPEG_BIN), `Missing bundled ffmpeg.exe at ${FFMPEG_BIN}`).toBe(true);
  const res = spawnSync(
    FFMPEG_BIN,
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=#1e40af:s=320x180:r=30:d=2",
      "-f",
      "lavfi",
      "-i",
      "sine=frequency=440:sample_rate=44100:duration=2",
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-shortest",
      outPath,
    ],
    { encoding: "utf8", timeout: 30_000 },
  );
  expect(res.status, `ffmpeg synthetic mp4 failed: ${res.stderr}`).toBe(0);
  expect(existsSync(outPath)).toBe(true);
  expect(statSync(outPath).size).toBeGreaterThan(1024);
}

function probeMedia(filePath: string): {
  streams: Array<{ codec_type?: string; codec_name?: string; bit_rate?: string }>;
  format?: { duration?: string };
} {
  expect(existsSync(FFPROBE_BIN), `Missing bundled ffprobe.exe at ${FFPROBE_BIN}`).toBe(true);
  const res = spawnSync(
    FFPROBE_BIN,
    ["-v", "error", "-print_format", "json", "-show_streams", "-show_format", filePath],
    { encoding: "utf8", timeout: 15_000 },
  );
  expect(res.status, `ffprobe failed on ${filePath}: ${res.stderr}`).toBe(0);
  return JSON.parse(res.stdout) as {
    streams: Array<{ codec_type?: string; codec_name?: string; bit_rate?: string }>;
    format?: { duration?: string };
  };
}

function seedEscapeHatchProject(userDataDir: string): void {
  writeFileSync(
    path.join(userDataDir, "server_config.json"),
    JSON.stringify({ telemetryEnabled: false, language: "en" }),
    "utf8",
  );
  const projectDir = path.join(userDataDir, "Projects", "Escape Hatch Project");
  for (const sub of ["videos", "audio", "images", "exports", "cache", "thumbnails", "subtitles"]) {
    mkdirSync(path.join(projectDir, sub), { recursive: true });
  }
  writeFileSync(
    path.join(projectDir, "project_config.json"),
    JSON.stringify(
      {
        id: "cc_1700000000901",
        name: "Escape Hatch Project",
        duration: 10,
        orientation: "horizontal",
        resolution: "1080p",
        segments: [],
        overlayClips: [],
        timelines: [{ id: "tl_main", name: "Main", duration: 10, segments: [], overlayClips: [] }],
        activeTimelineId: "tl_main",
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

async function waitForEditorReady(page: Page): Promise<void> {
  await expect(page.getByTestId("editor-v2-shell")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("editor-header")).toBeVisible();
  await expect(page.getByTestId("editor-player")).toBeVisible();
  await expect(page.getByTestId("timeline-toolbar")).toBeVisible();
  await waitForAssetsSettled(page);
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

test("Editor V2 full workflow: media, text, split, inspector, undo/redo, round-trip, real FFmpeg exports, ADR 0008 mask warning, and 1280/1440/1920 screenshots", async ({
  browserName: _browserName,
}, testInfo) => {
  test.setTimeout(180_000);
  await ensureBuiltAndPortFree(ROOT, REMOTE_DEBUGGING_PORT);

  const { electronApp, tempRoot, userDataDir, getStdioLogs } = await launchIsolatedElectron(ROOT, {
    prefix: "catcut-e2e-editor-v2-",
    env: {
      CATCUT_FORBID_LEGACY_LOAD: "1",
      TZ: "UTC",
    },
    extraArgs: ["--high-dpi-support=1", "--force-device-scale-factor=1"],
    beforeLaunch: (dir) => {
      writeFileSync(
        path.join(dir, "server_config.json"),
        JSON.stringify({ telemetryEnabled: false, language: "en" }),
        "utf8",
      );
    },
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

    if (initialRootResponses.length > 0) {
      expect(initialRootResponses[0]!.status).toBe(200);
      assertStrictCspHeader(initialRootResponses[0]!.csp);
    }

    backendPort = Number(new URL(mainWindow.url()).port);

    // 1. Dashboard -> Create Project -> Editor V2 on /project/:projectId with strict nonce CSP.
    await mainWindow.getByTestId("hero-create-project").click();
    await mainWindow.getByTestId("create-project-name").fill("Editor E2E Project");

    const createNavPromise = mainWindow.waitForResponse(
      (res) => res.request().isNavigationRequest() && new URL(res.url()).pathname.startsWith("/project/cc_"),
    );
    await mainWindow.getByTestId("create-project-submit").click();
    const createNavRes = await createNavPromise;
    expect(createNavRes.status()).toBe(200);
    assertStrictCspHeader(createNavRes.headers()["content-security-policy"]);

    const projectId = decodeURIComponent(new URL(createNavRes.url()).pathname.replace(/^\/project\//, ""));
    expect(projectId).toMatch(/^cc_/);
    await mainWindow.waitForURL(new RegExp(`/project/${projectId}$`), { waitUntil: "load" });
    await waitForEditorReady(mainWindow);

    // Phase 7.2 & 7.3: Empty timeline & empty Media Bin dropzone, disabled Export, MyCut mark + Menu pill, no header undo/redo.
    await expect(mainWindow.getByTestId("timeline-tabbar")).toHaveCount(0);
    await expect(mainWindow.getByTestId("timeline-empty-dropzone")).toBeVisible();
    await expect(mainWindow.getByTestId("mediabin-empty-dropzone")).toBeVisible();
    await expect(mainWindow.getByTestId("editor-brand-mark")).toBeVisible();
    await expect(mainWindow.getByTestId("editor-menu-trigger")).toBeVisible();
    await expect(mainWindow.getByTestId("editor-export-btn")).toBeDisabled();
    await expect(mainWindow.getByTestId("editor-undo-btn")).toHaveCount(0);

    // 2. Generate synthetic MP4 in tempRoot, import into MediaBin, and add to timeline.
    const mediaPath = path.join(tempRoot, "synthetic_clip.mp4");
    const exportDir = path.join(userDataDir, "Projects", "Editor E2E Project", "exports");
    mkdirSync(exportDir, { recursive: true });
    generateSyntheticMp4(mediaPath);

    const uploadPromise = mainWindow.waitForResponse(
      (res) =>
        res.request().method() === "POST" && new URL(res.url()).pathname === `/api/projects/${projectId}/upload-stream`,
    );
    await mainWindow.getByTestId("mediabin-file-input").setInputFiles(mediaPath);
    const uploadRes = await uploadPromise;
    expect(uploadRes.status()).toBe(200);

    const firstCard = mainWindow.locator(".mediabin-card").first();
    await expect(firstCard).toBeVisible({ timeout: 15_000 });
    await firstCard.hover();
    const addMediaBtn = mainWindow.locator('[data-testid^="mediabin-add-"]').first();
    await addMediaBtn.click();
    await expect(mainWindow.locator('[data-testid^="mediabin-added-"]').first()).toBeVisible();
    await expect(mainWindow.getByTestId("editor-export-btn")).toBeEnabled();

    const timelineClips = mainWindow.locator("[data-clip-id]");
    await expect(timelineClips).toHaveCount(1);
    await expect(mainWindow.getByTestId("timeline-empty-dropzone")).toHaveCount(0);

    // Phase 7.2: Verify real loaded filmstrip frames (> 0) and drawn waveform canvas on the clip.
    await expect
      .poll(
        () =>
          mainWindow!.locator(".tl-clip-frame").evaluateAll((els) =>
            els.filter((el) => {
              const img = el as unknown as { complete?: boolean; naturalWidth?: number };
              return Boolean(img.complete) && Number(img.naturalWidth ?? 0) > 0;
            }).length,
          ),
        { timeout: 15_000, intervals: [250] },
      )
      .toBeGreaterThan(0);
    await expect(mainWindow.locator('[data-testid^="timeline-clip-waveform-"]').first()).toBeVisible({ timeout: 15_000 });

    // 3. Step forward 15 frames (0.5s, well past MIN_CLIP_DURATION=0.1s) and split the video clip, then verify Undo / Redo.
    const stepForwardBtn = mainWindow.getByTestId("player-step-forward-btn");
    for (let i = 0; i < 15; i += 1) {
      await stepForwardBtn.click();
    }
    await timelineClips.first().click();
    await mainWindow.getByTestId("timeline-tool-split").click();
    await expect(timelineClips).toHaveCount(2);

    await mainWindow.getByTestId("timeline-tool-undo").click();
    await expect(timelineClips).toHaveCount(1);
    await mainWindow.getByTestId("timeline-tool-redo").click();
    await expect(timelineClips).toHaveCount(2);

    // 4. Add text clip, edit via TextInspectorPanel, and verify Stage corner scale handle persists 100-based % in project_config.json.
    await mainWindow.getByTestId("editor-rail-tab-text").click();
    await mainWindow.getByTestId("editor-quick-add-text").click();
    await expect(timelineClips).toHaveCount(3);
    const textInput = mainWindow.getByTestId("inspector-text-content");
    await expect(textInput).toBeVisible();
    await textInput.fill("CatCut E2E Title");

    const scaleHandle = mainWindow.getByTestId("stage-scale-handle");
    await expect(scaleHandle).toBeVisible();
    const handleBox = await scaleHandle.boundingBox();
    if (handleBox) {
      await mainWindow.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
      await mainWindow.mouse.down();
      await mainWindow.mouse.move(handleBox.x + handleBox.width / 2 + 24, handleBox.y + handleBox.height / 2 + 24);
      await mainWindow.mouse.up();
    }

    // 5. Verify project_config.json round-trip (timelineStart/startTime mirrored, timelines[] synced, % scale persisted).
    const configPath = path.join(userDataDir, "Projects", "Editor E2E Project", "project_config.json");
    await expect
      .poll(
        () => {
          const raw = JSON.parse(readFileSync(configPath, "utf8")) as {
            overlayClips?: Array<{ timelineStart?: number; startTime?: number; textContent?: string; scale?: number }>;
            timelines?: Array<{ overlayClips?: Array<{ timelineStart?: number; startTime?: number }> }>;
          };
          const clips = raw.overlayClips ?? [];
          const textClip = clips.find((c) => c.textContent === "CatCut E2E Title");
          const hasScaledPct = typeof textClip?.scale === "number" && textClip.scale > 100;
          const mirrored = clips.every(
            (c) => typeof c.timelineStart === "number" && c.timelineStart === c.startTime,
          );
          const timelinesSynced =
            Array.isArray(raw.timelines) &&
            raw.timelines.length >= 1 &&
            (raw.timelines[0]?.overlayClips?.length ?? 0) === clips.length;
          return clips.length === 3 && Boolean(textClip) && hasScaledPct && mirrored && timelinesSynced;
        },
        { timeout: 15_000, intervals: [250] },
      )
      .toBe(true);

    // 5b. Verify all 6 lazy offline catalog tabs (Stickers, Effects, Transitions, Filters, Audio) and place a built-in .webp sticker.
    await mainWindow.getByTestId("editor-rail-tab-stickers").click();
    const heartSticker = mainWindow.locator('[data-catalog-card="red_heart"]');
    await expect(heartSticker).toBeVisible({ timeout: 10_000 });
    await heartSticker.locator('[data-catalog-action="red_heart"]').click();
    await expect(timelineClips).toHaveCount(4);

    await mainWindow.getByTestId("editor-rail-tab-effects").click();
    await expect(mainWindow.locator('[data-catalog-category="earth-3d"]')).toBeVisible({ timeout: 10_000 });
    await expect(mainWindow.locator("[data-catalog-card]").first()).toBeVisible();

    await mainWindow.getByTestId("editor-rail-tab-transitions").click();
    await expect(mainWindow.locator('[data-catalog-category="slide-wipe"]')).toBeVisible({ timeout: 10_000 });
    await expect(mainWindow.locator("[data-catalog-card]").first()).toBeVisible();

    await mainWindow.getByTestId("editor-rail-tab-filters").click();
    await expect(mainWindow.locator("[data-filter-preview]").first()).toBeVisible({ timeout: 10_000 });

    await mainWindow.getByTestId("editor-rail-tab-audio").click();
    await expect(mainWindow.locator('[data-catalog-category="imported"]')).toBeVisible({ timeout: 10_000 });

    await expect
      .poll(
        () => {
          const raw = JSON.parse(readFileSync(configPath, "utf8")) as {
            overlayClips?: Array<{ type?: string; stickerId?: string }>;
          };
          return (raw.overlayClips ?? []).some((c) => c.type === "sticker" && c.stickerId === "red_heart");
        },
        { timeout: 15_000, intervals: [250] },
      )
      .toBe(true);

    // 6. Real FFmpeg Still Frame export via ExportStillFrameModal (opened from Player overflow menu).
    await mainWindow.getByTestId("player-overflow-menu-btn").click();
    await mainWindow.getByTestId("player-capture-still-btn").click();
    await expect(mainWindow.getByTestId("still-name-input")).toBeVisible();
    await mainWindow.getByTestId("still-folder-input").fill(exportDir);
    await mainWindow.getByTestId("still-name-input").fill("e2e_still");
    await mainWindow.getByTestId("still-export-btn").click();
    await expect(mainWindow.getByTestId("still-success")).toBeVisible({ timeout: 20_000 });
    const stillOut = path.join(exportDir, "e2e_still.png");
    expect(existsSync(stillOut)).toBe(true);
    expect(statSync(stillOut).size).toBeGreaterThan(0);
    await mainWindow.getByTestId("still-cancel-btn").click();

    // 7. Real FFmpeg MP4 export via 2-column ExportModalShell.
    await mainWindow.getByTestId("editor-export-btn").click();
    await expect(mainWindow.getByTestId("export-left-pane")).toBeVisible();
    await expect(mainWindow.getByTestId("export-right-pane")).toBeVisible();
    await expect(mainWindow.getByTestId("export-cover-preview")).toBeVisible();
    await expect(mainWindow.getByTestId("export-summary-resolution")).toBeVisible();
    await expect(mainWindow.getByTestId("export-summary-duration")).toBeVisible();
    await expect(mainWindow.getByTestId("export-summary-size")).toBeVisible();
    await expect(mainWindow.getByTestId("export-tab-video")).toHaveAttribute("aria-expanded", "true");
    await expect(mainWindow.getByTestId("export-tab-audio")).toHaveAttribute("aria-expanded", "false");
    await expect(mainWindow.getByTestId("export-tab-captions")).toHaveAttribute("aria-expanded", "false");
    await expect(mainWindow.getByTestId("export-tab-zip")).toHaveAttribute("aria-expanded", "false");
    await expect(mainWindow.getByTestId("export-name-input")).toBeVisible();
    await mainWindow.getByTestId("export-folder-input").fill(exportDir);
    await mainWindow.getByTestId("export-name-input").fill("e2e_video");
    await mainWindow.getByTestId("export-start-btn").click();
    await expect(mainWindow.getByTestId("export-success")).toBeVisible({ timeout: 60_000 });
    await expect(mainWindow.getByTestId("export-show-in-folder-btn")).toBeVisible();
    const mp4Out = path.join(exportDir, "e2e_video.mp4");
    expect(existsSync(mp4Out)).toBe(true);
    expect(statSync(mp4Out).size).toBeGreaterThan(0);
    const mp4Probe = probeMedia(mp4Out);
    expect(mp4Probe.streams.some((s) => s.codec_type === "video")).toBe(true);
    expect(mp4Probe.streams.some((s) => s.codec_type === "audio")).toBe(true);
    expect(Number(mp4Probe.format?.duration ?? 0)).toBeGreaterThan(0);
    await expect(mainWindow.getByTestId("export-warning-MASK_MATTE_UNAVAILABLE")).toHaveCount(0);

    // 8. Real FFmpeg MP3 (320 kbps) export via ExportModalShell.
    await mainWindow.getByTestId("export-tab-audio").click();
    await expect(mainWindow.getByTestId("export-audio-format")).toHaveValue("mp3");
    await mainWindow.getByTestId("export-name-input").fill("e2e_audio");
    await mainWindow.getByTestId("export-start-btn").click();
    await expect(mainWindow.getByTestId("export-success")).toBeVisible({ timeout: 60_000 });
    const mp3Out = path.join(exportDir, "e2e_audio.mp3");
    expect(existsSync(mp3Out)).toBe(true);
    expect(statSync(mp3Out).size).toBeGreaterThan(0);
    const mp3Probe = probeMedia(mp3Out);
    const mp3Stream = mp3Probe.streams.find((s) => s.codec_type === "audio");
    expect(mp3Stream?.codec_name).toBe("mp3");
    expect(Number(mp3Stream?.bit_rate ?? 0)).toBeGreaterThanOrEqual(300_000);

    // Close ExportModalShell via Escape.
    await mainWindow.keyboard.press("Escape");
    await expect(mainWindow.getByTestId("export-name-input")).toHaveCount(0);

    // 9. Add a mask to the video clip and verify ADR 0008 MASK_MATTE_UNAVAILABLE warning on export.
    await timelineClips.first().click();
    await mainWindow.getByTestId("inspector-subtab-mask").click();
    await mainWindow.getByTestId("inspector-mask-add").click();
    await expect(mainWindow.getByTestId("inspector-mask-list")).toBeVisible();

    await mainWindow.getByTestId("editor-export-btn").click();
    await expect(mainWindow.getByTestId("export-mask-warning")).toBeVisible();
    await mainWindow.getByTestId("export-folder-input").fill(exportDir);
    await mainWindow.getByTestId("export-name-input").fill("e2e_masked");
    await mainWindow.getByTestId("export-start-btn").click();
    await expect(mainWindow.getByTestId("export-success")).toBeVisible({ timeout: 60_000 });
    await expect(mainWindow.getByTestId("export-warning-MASK_MATTE_UNAVAILABLE")).toBeVisible();
    const maskedOut = path.join(exportDir, "e2e_masked.mp4");
    expect(existsSync(maskedOut)).toBe(true);
    expect(statSync(maskedOut).size).toBeGreaterThan(0);

    await mainWindow.keyboard.press("Escape");
    await expect(mainWindow.getByTestId("export-name-input")).toHaveCount(0);

    // 10. Deterministic screenshots at 1280x720, 1440x900, 1920x1080 (paused, fonts ready, idle requests).
    await mainWindow.getByTestId("editor-rail-tab-media").click();
    await mainWindow.waitForLoadState("networkidle");
    await waitForAssetsSettled(mainWindow);
    for (const { width, height } of SCREENSHOT_SIZES) {
      await mainWindow.setViewportSize({ width, height });
      await waitForAssetsSettled(mainWindow);
      await mainWindow.evaluate(async () => {
        const doc = (globalThis as unknown as {
          document: { querySelectorAll: (s: string) => Iterable<{ currentSrc?: string; paused: boolean; readyState: number }> };
        }).document;
        for (const v of doc.querySelectorAll("video")) {
          if (v.currentSrc && !v.paused) {
            throw new Error("Expected video to be paused before screenshot");
          }
        }
      });
      await expect(mainWindow).toHaveScreenshot(`editor-v2-${width}x${height}.png`, {
        maxDiffPixelRatio: 0.02,
        animations: "disabled",
      });
    }

    // Guard narrow CI/laptop viewport (1024x768): player, timeline, and header controls must stay clickable without overlap.
    await mainWindow.setViewportSize({ width: 1024, height: 768 });
    await mainWindow.getByTestId("player-step-forward-btn").click({ timeout: 5_000 });
    await mainWindow.getByTestId("timeline-tool-split").click({ trial: true, timeout: 5_000 });
    await mainWindow.getByTestId("editor-export-btn").click({ trial: true, timeout: 5_000 });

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
  } catch (err) {
    await attachDiagnostics(testInfo, userDataDir, getStdioLogs, diagnostics.pageErrors, "editor-v2", {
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

test("Escape hatches under CATCUT_FORBID_LEGACY_LOAD=1: /project/:id?legacy=1 and /trdemo load cleanly", async ({
  browserName: _browserName,
}, testInfo) => {
  await ensureBuiltAndPortFree(ROOT, REMOTE_DEBUGGING_PORT);

  const { electronApp, tempRoot, userDataDir, getStdioLogs } = await launchIsolatedElectron(ROOT, {
    prefix: "catcut-e2e-editor-escape-",
    env: {
      CATCUT_FORBID_LEGACY_LOAD: "1",
      TZ: "UTC",
    },
    extraArgs: ["--high-dpi-support=1", "--force-device-scale-factor=1"],
    beforeLaunch: seedEscapeHatchProject,
  });

  const diagnostics = trackWindowDiagnostics(electronApp);
  const api503Responses = attachApi503Tracker(electronApp);
  let mainWindow: Page | null = null;
  let backendPort: number | null = null;
  let closed = false;

  try {
    const blockedExternalRequests = await installExternalNetworkBlocker(electronApp);
    const cspViolations = await attachContextCspViolationListener(electronApp);

    mainWindow = await waitForLoopbackWindow(electronApp, 30_000);
    await waitForDashboardReady(mainWindow);

    const origin = new URL(mainWindow.url()).origin;
    backendPort = Number(new URL(mainWindow.url()).port);

    // /project/:id?legacy=1 serves legacy HTML directly against TS /api/* with zero 503.
    const legacyEditorRes = await mainWindow.goto(`${origin}/project/cc_1700000000901?legacy=1`, {
      waitUntil: "load",
    });
    expect(legacyEditorRes?.status()).toBe(200);
    expect(legacyEditorRes?.headers()["content-security-policy"]).toBeUndefined();
    await mainWindow.waitForFunction(
      () => {
        const g = globalThis as unknown as {
          document?: { getElementById: (id: string) => { childElementCount: number } | null };
        };
        const root = g.document?.getElementById("root");
        return Boolean(root && root.childElementCount > 0);
      },
      undefined,
      { timeout: 30_000, polling: 200 },
    );

    // /trdemo serves legacy HTML directly against TS /api/* with zero 503.
    const trdemoRes = await mainWindow.goto(`${origin}/trdemo`, { waitUntil: "load" });
    expect(trdemoRes?.status()).toBe(200);
    expect(trdemoRes?.headers()["content-security-policy"]).toBeUndefined();
    await mainWindow.waitForFunction(
      () => {
        const g = globalThis as unknown as {
          document?: { getElementById: (id: string) => { childElementCount: number } | null };
        };
        const root = g.document?.getElementById("root");
        return Boolean(root && root.childElementCount > 0);
      },
      undefined,
      { timeout: 30_000, polling: 200 },
    );

    // Legacy SPA index.html embeds a Google Fonts <link>; verify zero unexpected external requests (telemetry/R2/etc.).
    assertNoUnexpectedExternalRequests(blockedExternalRequests);
    expect(api503Responses).toEqual([]);
    expect(cspViolations).toEqual([]);
    expect(diagnostics.consoleErrors.filter((m) => !m.includes("net::ERR_FAILED"))).toEqual([]);
    expect(diagnostics.pageErrors).toEqual([]);

    closed = true;
    await closeElectronBounded(electronApp, 10_000);
    expect(await waitForPortReleased(backendPort, 5_000, 100)).toBe(true);
  } catch (err) {
    await attachDiagnostics(testInfo, userDataDir, getStdioLogs, diagnostics.pageErrors, "editor-escape", {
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
