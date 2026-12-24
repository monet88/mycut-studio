import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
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
const SCREENSHOT_SIZES = [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
] as const;

interface SeededProject {
  id: string;
  name: string;
  duration: number;
  updatedAt: string;
  coverRgb?: [number, number, number];
  cacheContent?: string;
}

const SEEDED_PROJECTS: readonly SeededProject[] = [
  {
    id: "cc_1700000000001",
    name: "Alpine Launch Cut",
    duration: 125,
    updatedAt: "2026-06-14T12:00:00.000Z",
    coverRgb: [14, 116, 144],
    cacheContent: JSON.stringify({ samples: [1, 2, 3, 4, 5, 6, 7, 8] }),
  },
  {
    id: "cc_1700000000002",
    name: "Coastal Drone Reel",
    duration: 3723,
    updatedAt: "2026-06-12T12:00:00.000Z",
    coverRgb: [67, 56, 202],
  },
  {
    id: "cc_1700000000003",
    name: "Studio Interview EP04",
    duration: 540,
    updatedAt: "2026-06-10T12:00:00.000Z",
    coverRgb: [180, 83, 9],
  },
  {
    id: "cc_1700000000004",
    name: "Rough Cut Draft",
    duration: 42,
    updatedAt: "2026-06-01T12:00:00.000Z",
  },
];

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC32_TABLE[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function makeSolidPng(r: number, g: number, b: number, width = 16, height = 9): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolor RGB

  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0; // filter none
    const shade = y / Math.max(1, height - 1);
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 3;
      raw[px] = Math.max(0, Math.min(255, Math.round(r * (0.7 + 0.3 * shade))));
      raw[px + 1] = Math.max(0, Math.min(255, Math.round(g * (0.7 + 0.3 * shade))));
      raw[px + 2] = Math.max(0, Math.min(255, Math.round(b * (0.7 + 0.3 * shade))));
    }
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", idat),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function buildStoredZip(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const checksum = crc32(entry.data);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0, 6); // flags
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt16LE(0, 10); // mod time
    local.writeUInt16LE(0x5c21, 12); // mod date
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(entry.data.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuf, entry.data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0, 8); // flags
    central.writeUInt16LE(0, 10); // stored
    central.writeUInt16LE(0, 12); // mod time
    central.writeUInt16LE(0x5c21, 14); // mod date
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(entry.data.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30); // extra length
    central.writeUInt16LE(0, 32); // comment length
    central.writeUInt16LE(0, 34); // disk number
    central.writeUInt16LE(0, 36); // internal attrs
    central.writeUInt32LE(0, 38); // external attrs
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);

    offset += local.length + nameBuf.length + entry.data.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function seedFixtureProjects(userDataDir: string): void {
  const projectsRoot = path.join(userDataDir, "Projects");
  mkdirSync(projectsRoot, { recursive: true });
  for (const proj of SEEDED_PROJECTS) {
    const projectDir = path.join(projectsRoot, proj.name);
    for (const sub of ["videos", "audio", "images", "exports", "cache", "thumbnails", "subtitles"]) {
      mkdirSync(path.join(projectDir, sub), { recursive: true });
    }
    const config: Record<string, unknown> = {
      id: proj.id,
      name: proj.name,
      duration: proj.duration,
      orientation: "horizontal",
      resolution: "1080p",
      exportOptions: {
        resolution: "1080p",
        orientation: "horizontal",
        format: "mp4",
        fps: 30,
        aspectRatio: "Original",
      },
      segments: [],
      overlayClips: [],
      audioName: "",
      audioDuration: 0,
      customApiKey: "",
      createdAt: proj.updatedAt,
      updatedAt: proj.updatedAt,
      lastOpenedAt: proj.updatedAt,
    };
    if (proj.coverRgb) {
      const [r, g, b] = proj.coverRgb;
      writeFileSync(path.join(projectDir, "thumbnails", "cover.png"), makeSolidPng(r, g, b));
      config.thumbnailUrl = `/projects/${proj.id}/thumbnails/cover.png`;
    }
    if (proj.cacheContent) {
      writeFileSync(path.join(projectDir, "cache", "waveform.json"), proj.cacheContent, "utf8");
    }
    writeFileSync(path.join(projectDir, "project_config.json"), JSON.stringify(config, null, 2), "utf8");
  }
}

function seedFixtureUserData(userDataDir: string): void {
  writeFileSync(
    path.join(userDataDir, "server_config.json"),
    JSON.stringify({ telemetryEnabled: false, language: "en" }),
    "utf8",
  );
  seedFixtureProjects(userDataDir);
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

async function getVisibleCardTitles(page: Page): Promise<string[]> {
  return page.locator('[data-testid^="project-card-title-"]').allTextContents();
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

test("Dashboard v2 parity: strict CSP, zero external requests, screenshots, search/sort/view, selection, CRUD, i18n, auth, window controls", async ({ browserName: _browserName }, testInfo) => {
  await ensureBuiltAndPortFree();

  const { electronApp, tempRoot, userDataDir, getStdioLogs } = await launchIsolatedElectron(ROOT, {
    prefix: "catcut-e2e-dashboard-",
    env: {
      CATCUT_FORBID_LEGACY_LOAD: "1",
      TZ: "UTC",
    },
    extraArgs: ["--high-dpi-support=1", "--force-device-scale-factor=1"],
    beforeLaunch: seedFixtureUserData,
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
    // Stabilize greeting text ("Good morning") across wall-clock run times for deterministic screenshots.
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

    const hasBootPrefs = await mainWindow.evaluate(
      () => typeof (globalThis as unknown as { __CATCUT_BOOT_PREFS__?: unknown }).__CATCUT_BOOT_PREFS__ === "object",
    );
    expect(hasBootPrefs).toBe(true);
    await expect(mainWindow.locator('[data-testid^="project-card-title-"]')).toHaveCount(4);

    // Deterministic screenshot baselines at 1280x720, 1440x900, and 1920x1080.
    for (const { width, height } of SCREENSHOT_SIZES) {
      await mainWindow.setViewportSize({ width, height });
      await waitForScreenshotReady(mainWindow);
      await expect(mainWindow).toHaveScreenshot(`dashboard-${width}x${height}.png`, {
        maxDiffPixelRatio: 0.02,
        animations: "disabled",
      });
    }
    await mainWindow.setViewportSize({ width: 1280, height: 720 });

    // Search & empty filter recovery.
    const searchInput = mainWindow.getByTestId("projects-search");
    await searchInput.fill("Coastal");
    expect(await getVisibleCardTitles(mainWindow)).toEqual(["Coastal Drone Reel"]);
    await searchInput.fill("no-such-project-xyz");
    await expect(mainWindow.getByTestId("projects-no-results")).toBeVisible();
    await mainWindow.getByTestId("projects-clear-search").click();
    await expect(mainWindow.locator('[data-testid^="project-card-title-"]')).toHaveCount(4);

    // All 4 sort modes.
    const sortSelect = mainWindow.getByTestId("projects-sort");
    await sortSelect.selectOption("modified_desc");
    expect(await getVisibleCardTitles(mainWindow)).toEqual([
      "Alpine Launch Cut",
      "Coastal Drone Reel",
      "Studio Interview EP04",
      "Rough Cut Draft",
    ]);
    await sortSelect.selectOption("modified_asc");
    expect(await getVisibleCardTitles(mainWindow)).toEqual([
      "Rough Cut Draft",
      "Studio Interview EP04",
      "Coastal Drone Reel",
      "Alpine Launch Cut",
    ]);
    await sortSelect.selectOption("name_asc");
    expect(await getVisibleCardTitles(mainWindow)).toEqual([
      "Alpine Launch Cut",
      "Coastal Drone Reel",
      "Rough Cut Draft",
      "Studio Interview EP04",
    ]);
    await sortSelect.selectOption("duration_desc");
    expect(await getVisibleCardTitles(mainWindow)).toEqual([
      "Coastal Drone Reel",
      "Studio Interview EP04",
      "Alpine Launch Cut",
      "Rough Cut Draft",
    ]);
    await sortSelect.selectOption("modified_desc");

    // Grid / List toggle.
    const collection = mainWindow.getByTestId("projects-collection");
    await expect(collection).toHaveAttribute("data-view-mode", "grid");
    await mainWindow.getByTestId("projects-view-list").click();
    await expect(collection).toHaveAttribute("data-view-mode", "list");
    await mainWindow.getByTestId("projects-view-grid").click();
    await expect(collection).toHaveAttribute("data-view-mode", "grid");

    // Multi-select: Ctrl+Click, Escape, Shift+Click range, Ctrl+A, Escape.
    const cardOpen = (id: string) => mainWindow!.getByTestId(`project-card-open-${id}`);
    await cardOpen("cc_1700000000001").click({ modifiers: ["Control"] });
    await cardOpen("cc_1700000000002").click({ modifiers: ["Control"] });
    await expect(mainWindow.getByTestId("projects-selection-toolbar")).toContainText("2 selected");
    await mainWindow.keyboard.press("Escape");
    await expect(mainWindow.getByTestId("projects-selection-toolbar")).toBeHidden();

    await cardOpen("cc_1700000000001").click({ modifiers: ["Control"] });
    await cardOpen("cc_1700000000003").click({ modifiers: ["Shift"] });
    await expect(mainWindow.getByTestId("projects-selection-toolbar")).toContainText("3 selected");
    await mainWindow.keyboard.press("Escape");
    await expect(mainWindow.getByTestId("projects-selection-toolbar")).toBeHidden();

    await mainWindow.getByTestId("projects-section").click({ position: { x: 8, y: 8 } });
    await mainWindow.keyboard.press("Control+a");
    await expect(mainWindow.getByTestId("projects-selection-toolbar")).toContainText("4 selected");
    await mainWindow.keyboard.press("Escape");
    await expect(mainWindow.getByTestId("projects-selection-toolbar")).toBeHidden();

    // Unclipped "..." menu + Rename (verify persistence across reload).
    await mainWindow.getByTestId("project-card-menu-trigger-cc_1700000000004").click();
    const roughMenu = mainWindow.getByTestId("project-card-menu-cc_1700000000004");
    await expect(roughMenu).toBeVisible();
    const menuClip = await mainWindow.evaluate(() => {
      type ElLike = {
        getBoundingClientRect: () => { width: number; height: number; right: number; bottom: number };
        contains: (other: unknown) => boolean;
      };
      const g = globalThis as unknown as {
        innerWidth: number;
        innerHeight: number;
        document: { querySelector: (sel: string) => ElLike | null };
      };
      const menu = g.document.querySelector('[data-testid="project-card-menu-cc_1700000000004"]');
      const thumb = g.document.querySelector('[data-testid="project-card-thumb-cc_1700000000004"]');
      if (!menu || !thumb) return { ok: false, reason: "missing elements" };
      const mr = menu.getBoundingClientRect();
      return {
        ok: mr.width > 100 && mr.height > 100 && mr.right <= g.innerWidth && mr.bottom <= g.innerHeight,
        insideThumb: thumb.contains(menu),
      };
    });
    expect(menuClip.ok).toBe(true);
    expect(menuClip.insideThumb).toBe(false);

    await mainWindow.getByTestId("project-menu-rename-cc_1700000000004").click();
    await expect(mainWindow.getByTestId("rename-project-submit")).toBeEnabled();
    await mainWindow.getByTestId("rename-project-name").fill("Renamed Cut Draft");
    await mainWindow.getByTestId("rename-project-submit").click();
    await expect(mainWindow.getByTestId("project-card-title-cc_1700000000004")).toHaveText("Renamed Cut Draft");

    const reloadRes = await mainWindow.reload({ waitUntil: "load" });
    assertStrictCspHeader(reloadRes?.headers()["content-security-policy"]);
    await waitForDashboardReady(mainWindow);
    await expect(mainWindow.getByTestId("project-card-title-cc_1700000000004")).toHaveText("Renamed Cut Draft");

    // Duplicate.
    await mainWindow.getByTestId("project-card-menu-trigger-cc_1700000000004").click();
    await mainWindow.getByTestId("project-menu-duplicate-cc_1700000000004").click();
    await expect(mainWindow.locator('[data-testid^="project-card-title-"]')).toHaveCount(5);

    // Clear cache.
    await mainWindow.getByTestId("project-card-menu-trigger-cc_1700000000001").click();
    await expect(mainWindow.getByTestId("project-menu-clear-cache-cc_1700000000001")).toContainText("Cache:");
    await mainWindow.getByTestId("project-menu-clear-cache-cc_1700000000001").click();
    await expect(mainWindow.getByTestId("projects-feedback")).toContainText("Cleared");

    // Single delete (delete the duplicated copy so seeded IDs remain predictable).
    const cardIds = await mainWindow.evaluate(() => {
      const g = globalThis as unknown as {
        document: {
          querySelectorAll: (sel: string) => ArrayLike<{ getAttribute: (name: string) => string | null }>;
        };
      };
      return Array.from(g.document.querySelectorAll('[data-testid^="project-card-title-"]')).map((el) =>
        el.getAttribute("data-testid")!.replace("project-card-title-", ""),
      );
    });
    const seededSet = new Set(SEEDED_PROJECTS.map((p) => p.id));
    const dupId = cardIds.find((id) => !seededSet.has(id));
    expect(dupId).toBeTruthy();
    await mainWindow.getByTestId(`project-card-menu-trigger-${dupId}`).click();
    await mainWindow.getByTestId(`project-menu-delete-${dupId}`).click();
    await mainWindow.getByTestId("delete-project-confirm").click();
    await expect(mainWindow.locator('[data-testid^="project-card-title-"]')).toHaveCount(4);

    // Batch delete.
    await cardOpen("cc_1700000000004").click({ modifiers: ["Control"] });
    await cardOpen("cc_1700000000003").click({ modifiers: ["Control"] });
    await expect(mainWindow.getByTestId("projects-selection-toolbar")).toContainText("2 selected");
    await mainWindow.getByTestId("projects-batch-delete").click();
    await mainWindow.getByTestId("batch-delete-confirm").click();
    await expect(mainWindow.locator('[data-testid^="project-card-title-"]')).toHaveCount(2);

    // Language toggle vi <-> en with persistence across reload.
    await mainWindow.getByTestId("language-toggle").click();
    await expect(mainWindow.locator("html")).toHaveAttribute("lang", "vi");
    await expect(mainWindow.getByTestId("projects-section")).toContainText("Dự án");
    const viReload = await mainWindow.reload({ waitUntil: "load" });
    assertStrictCspHeader(viReload?.headers()["content-security-policy"]);
    await waitForDashboardReady(mainWindow);
    await expect(mainWindow.locator("html")).toHaveAttribute("lang", "vi");
    await expect(mainWindow.getByTestId("projects-section")).toContainText("Dự án");
    await mainWindow.getByTestId("language-toggle").click();
    await expect(mainWindow.locator("html")).toHaveAttribute("lang", "en");

    // Auth modal unconfigured state + legal modal stack.
    await mainWindow.getByTestId("sidebar-signin-button").click();
    await expect(mainWindow.getByTestId("auth-unconfigured")).toBeVisible();
    await mainWindow.getByTestId("auth-open-terms").click();
    await expect(mainWindow.getByTestId("legal-modal-dialog")).toBeVisible();
    await mainWindow.keyboard.press("Escape");
    await expect(mainWindow.getByTestId("auth-modal-dialog")).toBeVisible();
    await mainWindow.keyboard.press("Escape");
    await expect(mainWindow.getByTestId("auth-modal-dialog")).toBeHidden();

    // Window controls (maximize toggle & minimize + restore).
    const beforeMax = await mainWindow.evaluate(() =>
      (globalThis as unknown as { catcut: { isMaximized: () => Promise<boolean> } }).catcut.isMaximized(),
    );
    await mainWindow.getByTestId("win-maximize").click();
    await expect
      .poll(async () =>
        mainWindow!.evaluate(() =>
          (globalThis as unknown as { catcut: { isMaximized: () => Promise<boolean> } }).catcut.isMaximized(),
        ),
      )
      .toBe(!beforeMax);
    await mainWindow.getByTestId("win-maximize").click();
    await expect
      .poll(async () =>
        mainWindow!.evaluate(() =>
          (globalThis as unknown as { catcut: { isMaximized: () => Promise<boolean> } }).catcut.isMaximized(),
        ),
      )
      .toBe(beforeMax);

    await mainWindow.getByTestId("win-minimize").click();
    await expect
      .poll(async () =>
        electronApp.evaluate(({ BrowserWindow }) => {
          const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
          return win?.isMinimized() ?? false;
        }),
      )
      .toBe(true);
    await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
      win?.restore();
    });
    await expect
      .poll(async () =>
        electronApp.evaluate(({ BrowserWindow }) => {
          const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed());
          return win?.isMinimized() ?? false;
        }),
      )
      .toBe(false);

    assertNoUnexpectedExternalRequests(blockedExternalRequests, { allowGoogleFonts: false });
    expect(api503Responses).toEqual([]);
    expect(cspViolations).toEqual([]);
    expect(diagnostics.consoleErrors).toEqual([]);
    expect(diagnostics.pageErrors).toEqual([]);

    closed = true;
    await closeElectronBounded(electronApp, 10_000);
    expect(await waitForPortReleased(backendPort, 5_000, 100)).toBe(true);
  } catch (err) {
    await attachDiagnostics(testInfo, userDataDir, getStdioLogs, diagnostics.pageErrors, "dashboard", {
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

test("Dashboard v2 handoffs & recovery: create project, import ZIP, legacy tab handoff, and ErrorBoundary fallback", async ({ browserName: _browserName }, testInfo) => {
  await ensureBuiltAndPortFree();

  const { electronApp, tempRoot, userDataDir, getStdioLogs } = await launchIsolatedElectron(ROOT, {
    prefix: "catcut-e2e-dashboard-handoff-",
    env: {
      CATCUT_FORBID_LEGACY_LOAD: "1",
      TZ: "UTC",
    },
    beforeLaunch: seedFixtureUserData,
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
    await electronApp.context().addInitScript(() => {
      const g = globalThis as unknown as { location?: { search?: string } };
      if ((g.location?.search ?? "").includes("__e2e_boundary=1")) {
        const gWithHook = g as { __catcutE2eOrigGetHours?: () => number };
        gWithHook.__catcutE2eOrigGetHours = Date.prototype.getHours;
        // Throw across React 19's synchronous render retry so ErrorBoundary catches it; restored after alert mounts.
        Date.prototype.getHours = () => {
          throw new Error("e2e-boundary-probe");
        };
      }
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

    const initialRes = await mainWindow.goto(`${origin}/`, { waitUntil: "load" });
    assertStrictCspHeader(initialRes?.headers()["content-security-policy"]);
    await waitForDashboardReady(mainWindow);

    // 1. Create Project (auto default name populated, custom name persisted & handed off to /project/:id).
    await mainWindow.getByTestId("hero-create-project").click();
    const defaultName = await mainWindow.getByTestId("create-project-name").inputValue();
    expect(defaultName).toMatch(/^\d{4}$/);
    await mainWindow.getByTestId("create-project-name").fill("Created E2E Project");

    assertNoUnexpectedExternalRequests(blockedExternalRequests, { allowGoogleFonts: false });
    const createNavPromise = mainWindow.waitForResponse(
      (res) => res.request().isNavigationRequest() && new URL(res.url()).pathname.startsWith("/project/cc_"),
    );
    const createApiPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "POST" && new URL(res.url()).pathname === "/api/projects/create",
    );
    await mainWindow.getByTestId("create-project-submit").click();
    const createApiRes = await createApiPromise;
    expect(createApiRes.status()).toBe(200);
    const createNavRes = await createNavPromise;
    expect(createNavRes.status()).toBe(200);
    expect(createNavRes.headers()["content-security-policy"]).toBeUndefined();
    const createdProjectId = decodeURIComponent(
      new URL(createNavRes.url()).pathname.replace(/^\/project\//, ""),
    );
    expect(createdProjectId).toMatch(/^cc_/);
    expect(
      existsSync(path.join(userDataDir, "Projects", "Created E2E Project", "project_config.json")),
    ).toBe(true);
    await mainWindow.waitForURL(new RegExp(`/project/${createdProjectId}$`), {
      waitUntil: "domcontentloaded",
    });

    assertNoUnexpectedExternalRequests(blockedExternalRequests);
    blockedExternalRequests.length = 0;
    const backAfterCreate = await mainWindow.goto(`${origin}/`, { waitUntil: "load" });
    assertStrictCspHeader(backAfterCreate?.headers()["content-security-policy"]);
    await waitForDashboardReady(mainWindow);
    await expect(mainWindow.getByTestId(`project-card-title-${createdProjectId}`)).toHaveText(
      "Created E2E Project",
    );

    // 2. Import ZIP via UI tab.
    const zipBuffer = buildStoredZip([
      {
        name: "project_config.json",
        data: Buffer.from(
          JSON.stringify({
            id: "cc_zip_source",
            name: "Imported ZIP Project",
            duration: 18,
            orientation: "horizontal",
            resolution: "1080p",
            segments: [],
            overlayClips: [],
          }),
          "utf8",
        ),
      },
    ]);

    await mainWindow.getByTestId("hero-create-project").click();
    await mainWindow.getByTestId("create-tab-import").click();
    await mainWindow.getByTestId("import-zip-file").setInputFiles({
      name: "sample_project.zip",
      mimeType: "application/zip",
      buffer: zipBuffer,
    });
    await mainWindow.getByTestId("import-zip-name").fill("Imported ZIP Project");

    assertNoUnexpectedExternalRequests(blockedExternalRequests, { allowGoogleFonts: false });
    const importNavPromise = mainWindow.waitForResponse(
      (res) => res.request().isNavigationRequest() && new URL(res.url()).pathname.startsWith("/project/cc_"),
    );
    const importApiPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "POST" && new URL(res.url()).pathname === "/api/projects/import-zip",
    );
    await mainWindow.getByTestId("import-zip-submit").click();
    const importApiRes = await importApiPromise;
    expect(importApiRes.status()).toBe(200);
    const importNavRes = await importNavPromise;
    expect(importNavRes.status()).toBe(200);
    expect(importNavRes.headers()["content-security-policy"]).toBeUndefined();
    const importedProjectId = decodeURIComponent(
      new URL(importNavRes.url()).pathname.replace(/^\/project\//, ""),
    );
    expect(importedProjectId).toMatch(/^cc_/);
    await mainWindow.waitForURL(new RegExp(`/project/${importedProjectId}$`), {
      waitUntil: "domcontentloaded",
    });

    assertNoUnexpectedExternalRequests(blockedExternalRequests);
    blockedExternalRequests.length = 0;
    const backAfterImport = await mainWindow.goto(`${origin}/`, { waitUntil: "load" });
    assertStrictCspHeader(backAfterImport?.headers()["content-security-policy"]);
    await waitForDashboardReady(mainWindow);
    await expect(mainWindow.getByTestId(`project-card-title-${importedProjectId}`)).toHaveText(
      "Imported ZIP Project",
    );
    assertNoUnexpectedExternalRequests(blockedExternalRequests, { allowGoogleFonts: false });
    expect(diagnostics.consoleErrors).toEqual([]);
    expect(diagnostics.pageErrors).toEqual([]);
    expect(cspViolations).toEqual([]);

    // 3. In-place Dashboard v2 Voice Studio, Clone & Footage Finder tabs (zero 503, zero CSP/external requests).
    await expect(mainWindow.getByTestId("nav-tts").locator(".dash-legacy-pill")).toHaveCount(0);
    await expect(mainWindow.getByTestId("nav-clone-voices").locator(".dash-legacy-pill")).toHaveCount(0);
    await expect(mainWindow.getByTestId("nav-footage-finder").locator(".dash-legacy-pill")).toHaveCount(0);

    blockedExternalRequests.length = 0;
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
      (res) => res.request().method() === "GET" && new URL(res.url()).pathname === "/api/voice-studio/draft-state",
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
    expect(new URL(mainWindow.url()).searchParams.get("legacy")).toBeNull();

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
    expect(new URL(mainWindow.url()).searchParams.get("legacy")).toBeNull();

    expect(blockedExternalRequests).toEqual([]);
    assertNoUnexpectedExternalRequests(blockedExternalRequests, { allowGoogleFonts: false });
    expect(api503Responses).toEqual([]);
    expect(cspViolations).toEqual([]);
    expect(diagnostics.consoleErrors).toEqual([]);
    expect(diagnostics.pageErrors).toEqual([]);

    // In-place Footage Finder tab (#53): GET /api/footage/projects returns 200, zero /?legacy=1 redirect, zero 503.
    const footageProjectsPromise = mainWindow.waitForResponse(
      (res) => res.request().method() === "GET" && new URL(res.url()).pathname === "/api/footage/projects",
    );
    await mainWindow.getByTestId("nav-footage-finder").click();
    await expect(mainWindow.getByTestId("footage-finder-workspace")).toBeVisible();
    const footageProjectsRes = await footageProjectsPromise;
    expect(footageProjectsRes.status()).toBe(200);
    await expect(mainWindow.getByTestId("footage-project-list")).toBeVisible();
    await expect(mainWindow.getByTestId("footage-loading")).toHaveCount(0);
    expect(new URL(mainWindow.url()).searchParams.get("legacy")).toBeNull();
    expect(blockedExternalRequests).toEqual([]);
    assertNoUnexpectedExternalRequests(blockedExternalRequests, { allowGoogleFonts: false });
    expect(api503Responses).toEqual([]);
    expect(cspViolations).toEqual([]);
    expect(diagnostics.consoleErrors).toEqual([]);
    expect(diagnostics.pageErrors).toEqual([]);

    // 4. ErrorBoundary recovery: splash dismissed + /?legacy=1 escape link serves legacy HTML.
    assertNoUnexpectedExternalRequests(blockedExternalRequests);
    blockedExternalRequests.length = 0;
    const boundaryRes = await mainWindow.goto(`${origin}/?__e2e_boundary=1`, { waitUntil: "load" });
    assertStrictCspHeader(boundaryRes?.headers()["content-security-policy"]);
    const alert = mainWindow.locator('[role="alert"]');
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("e2e-boundary-probe");
    await mainWindow.evaluate(() => {
      const g = globalThis as unknown as { __catcutE2eOrigGetHours?: () => number };
      if (g.__catcutE2eOrigGetHours) {
        Date.prototype.getHours = g.__catcutE2eOrigGetHours;
        delete g.__catcutE2eOrigGetHours;
      }
    });
    await expect
      .poll(async () =>
        mainWindow!.evaluate(() => {
          const g = globalThis as unknown as {
            document: { getElementById: (id: string) => unknown };
            getComputedStyle: (el: unknown) => { display: string; opacity: string; visibility: string };
          };
          const splash = g.document.getElementById("app-splash");
          if (!splash) return true;
          const style = g.getComputedStyle(splash);
          return style.display === "none" || style.opacity === "0" || style.visibility === "hidden";
        }),
      )
      .toBe(true);

    assertNoUnexpectedExternalRequests(blockedExternalRequests, { allowGoogleFonts: false });
    const escapeNavPromise = mainWindow.waitForResponse(
      (res) => res.request().isNavigationRequest() && new URL(res.url()).searchParams.get("legacy") === "1",
    );
    await alert.locator('a[href="/?legacy=1"]').click();
    const escapeNavRes = await escapeNavPromise;
    expect(escapeNavRes.status()).toBe(200);
    expect(escapeNavRes.headers()["content-security-policy"]).toBeUndefined();
    await mainWindow.waitForURL((url) => url.searchParams.get("legacy") === "1", {
      waitUntil: "domcontentloaded",
    });

    assertNoUnexpectedExternalRequests(blockedExternalRequests);
    expect(api503Responses).toEqual([]);
    expect(cspViolations).toEqual([]);
    expect(diagnostics.pageErrors).toEqual([]);
    expect(diagnostics.consoleErrors.filter((m) => !m.includes("e2e-boundary-probe"))).toEqual([]);

    closed = true;
    await closeElectronBounded(electronApp, 10_000);
    expect(await waitForPortReleased(backendPort, 5_000, 100)).toBe(true);
  } catch (err) {
    await attachDiagnostics(testInfo, userDataDir, getStdioLogs, diagnostics.pageErrors, "dashboard-handoff", {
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
