import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  APP_NAME,
  APP_USER_MODEL_ID,
  BACKEND_PORT_RANGE,
  BACKEND_READY_TIMEOUT_MS,
  DEFAULT_BACKEND_PORT,
  ensureCatCutDataDirs,
  resolveAppIconPath,
  resolveFactoryVersion,
  resolveRuntimePaths,
} from "../../src/main/paths";
import {
  LOW_RAM_THRESHOLD_GB,
  REMOTE_DEBUGGING_PORT,
  applyStartupSwitches,
  computeStartupSwitches,
} from "../../src/main/bootstrap/switches";
import {
  detectEarlyProbeFlag,
  runEarlyProbe,
  type EarlyProbeWindowLike,
} from "../../src/main/bootstrap/probes";

const tempDirs: string[] = [];

function createTempDir(prefix = "catcut-main-paths-"): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  vi.useRealTimers();
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("paths resolution", () => {
  it("exports stable runtime constants", () => {
    expect(APP_NAME).toBe("CatCut");
    expect(APP_USER_MODEL_ID).toBe("com.catcut.desktop");
    expect(DEFAULT_BACKEND_PORT).toBe(6500);
    expect(BACKEND_PORT_RANGE).toBe(100);
    expect(BACKEND_READY_TIMEOUT_MS).toBe(45_000);
  });

  it("resolves packaged ASAR and resources paths without changing cwd", () => {
    const cwdBefore = process.cwd();
    const base = createTempDir();
    const appPath = path.join(base, "resources", "app.asar");
    const resourcesPath = path.join(base, "resources");
    const mainDir = path.join(appPath, "out", "main");
    const localAppData = path.join(base, "LocalAppData");

    const paths = resolveRuntimePaths({
      isPackaged: true,
      appPath,
      resourcesPath,
      mainDir,
      homeDir: path.join(base, "home"),
      appDataDir: path.join(base, "appData"),
      env: { LOCALAPPDATA: localAppData },
      platform: "win32",
    });

    expect(paths.localAppDataDir).toBe(localAppData);
    expect(paths.catcutRootDir).toBe(path.join(localAppData, "CatCut"));
    expect(paths.userDataDir).toBe(path.join(localAppData, "CatCut", "User Data"));
    expect(paths.appsDir).toBe(path.join(localAppData, "CatCut", "Apps"));
    expect(paths.videosDir).toBe(path.join(localAppData, "CatCut", "Videos"));
    expect(paths.audiosDir).toBe(path.join(localAppData, "CatCut", "Audios"));
    expect(paths.preloadPath).toBe(path.resolve(mainDir, "../preload/index.js"));
    expect(paths.resourcesDir).toBe(resourcesPath);
    expect(paths.factoryDistDir).toBe(path.join(appPath, "ui"));
    expect(paths.backendEntry).toBe(path.join(appPath, "backend", "server.cjs"));
    expect(paths.packageJsonPath).toBe(path.join(appPath, "package.json"));
    expect(process.cwd()).toBe(cwdBefore);
  });

  it("prefers staged unpackaged runtime layout and falls back to appPath/dist when absent", () => {
    const base = createTempDir();
    const appPath = path.join(base, "repo");
    const mainDir = path.join(appPath, "out", "main");
    const runtimeDir = path.join(appPath, "out", "runtime");
    const homeDir = path.join(base, "FakeUser");
    const appDataDir = path.join(base, "roaming");

    // Without staged out/runtime -> falls back to appPath and dist/server.cjs.
    const fallbackPaths = resolveRuntimePaths({
      isPackaged: false,
      appPath,
      resourcesPath: path.join(base, "unused-resources"),
      mainDir,
      homeDir,
      appDataDir,
      env: {},
      platform: "win32",
    });
    expect(fallbackPaths.localAppDataDir).toBe(path.join(homeDir, "AppData", "Local"));
    expect(fallbackPaths.resourcesDir).toBe(appPath);
    expect(fallbackPaths.factoryDistDir).toBe(path.join(appPath, "dist"));
    expect(fallbackPaths.backendEntry).toBe(path.join(appPath, "dist", "server.cjs"));

    // Non-win32 without LOCALAPPDATA uses appDataDir.
    const posixPaths = resolveRuntimePaths({
      isPackaged: false,
      appPath,
      resourcesPath: path.join(base, "unused-resources"),
      mainDir,
      homeDir,
      appDataDir,
      env: {},
      platform: "linux",
    });
    expect(posixPaths.localAppDataDir).toBe(appDataDir);

    // With staged out/runtime and dist-server/server.cjs -> selects staged layout.
    const stagedBackend = path.join(runtimeDir, "dist-server", "server.cjs");
    mkdirSync(path.dirname(stagedBackend), { recursive: true });
    writeFileSync(stagedBackend, "// backend", "utf-8");

    const stagedPaths = resolveRuntimePaths({
      isPackaged: false,
      appPath,
      resourcesPath: path.join(base, "unused-resources"),
      mainDir,
      homeDir,
      appDataDir,
      env: {},
      platform: "win32",
    });
    expect(stagedPaths.resourcesDir).toBe(runtimeDir);
    expect(stagedPaths.factoryDistDir).toBe(path.join(runtimeDir, "dist"));
    expect(stagedPaths.backendEntry).toBe(stagedBackend);
  });

  it("resolves factory version honoring CATCUT_SIMULATE_VERSION only when unpackaged", () => {
    const base = createTempDir();
    const pkgPath = path.join(base, "package.json");
    writeFileSync(pkgPath, JSON.stringify({ version: "2.3.4" }), "utf-8");

    expect(
      resolveFactoryVersion(pkgPath, false, { CATCUT_SIMULATE_VERSION: "  9.9.9-beta.1  " }),
    ).toBe("9.9.9-beta.1");
    expect(resolveFactoryVersion(pkgPath, false, { CATCUT_SIMULATE_VERSION: "   " })).toBe("2.3.4");
    expect(resolveFactoryVersion(pkgPath, true, { CATCUT_SIMULATE_VERSION: "9.9.9" })).toBe("2.3.4");

    const missingPkg = path.join(base, "missing.json");
    expect(resolveFactoryVersion(missingPkg, true, {})).toBe("1.0.0");

    const brokenPkg = path.join(base, "broken.json");
    writeFileSync(brokenPkg, "{not-json", "utf-8");
    expect(resolveFactoryVersion(brokenPkg, false, {})).toBe("1.0.0");
  });

  it("resolves app icon in exact precedence order and ensures CatCut data dirs", () => {
    const base = createTempDir();
    const appPath = path.join(base, "app");
    const resourcesDir = path.join(base, "resources");
    const candidates = [
      path.join(appPath, "ui", "favicon.ico"),
      path.join(resourcesDir, "dist", "favicon.ico"),
      path.join(resourcesDir, "public", "favicon.ico"),
      path.join(appPath, "build", "icon.ico"),
      path.join(appPath, "public", "favicon.ico"),
    ];

    expect(resolveAppIconPath({ appPath, resourcesDir })).toBeUndefined();

    for (let i = candidates.length - 1; i >= 0; i -= 1) {
      const iconPath = candidates[i];
      mkdirSync(path.dirname(iconPath), { recursive: true });
      writeFileSync(iconPath, "ico", "utf-8");
      expect(resolveAppIconPath({ appPath, resourcesDir })).toBe(iconPath);
    }

    const rootDir = path.join(base, "CatCut");
    const dirPaths = {
      appsDir: path.join(rootDir, "Apps"),
      userDataDir: path.join(rootDir, "User Data"),
      videosDir: path.join(rootDir, "Videos"),
      audiosDir: path.join(rootDir, "Audios"),
    };
    ensureCatCutDataDirs(dirPaths);
    for (const dir of Object.values(dirPaths)) {
      expect(existsSync(dir)).toBe(true);
    }
  });
});

describe("startup switches", () => {
  it("computes low-RAM vs normal GPU/cache switches and unpackaged remote debugging", () => {
    const gib = 1024 * 1024 * 1024;
    expect(LOW_RAM_THRESHOLD_GB).toBe(6.5);
    expect(REMOTE_DEBUGGING_PORT).toBe(9223);

    const lowRamPackaged = computeStartupSwitches({ isPackaged: true, totalMemBytes: 6.5 * gib });
    expect(lowRamPackaged.isLowRam).toBe(true);
    expect(lowRamPackaged.totalRamGb).toBe(6.5);
    expect(lowRamPackaged.switches).not.toContainEqual(["remote-debugging-port", "9223"]);
    expect(lowRamPackaged.switches).not.toContainEqual(["enable-gpu-rasterization"]);
    expect(lowRamPackaged.switches).not.toContainEqual(["enable-zero-copy"]);
    expect(lowRamPackaged.switches).not.toContainEqual(["ignore-gpu-blocklist"]);
    expect(lowRamPackaged.switches).toContainEqual(["disk-cache-size", "67108864"]);
    expect(lowRamPackaged.switches).toContainEqual(["media-cache-size", "16777216"]);
    expect(lowRamPackaged.switches).toContainEqual([
      "disable-features",
      "CalculateNativeWinOcclusion,IntensiveWakeUpThrottling",
    ]);

    const normalUnpackaged = computeStartupSwitches({ isPackaged: false, totalMemBytes: 16 * gib });
    expect(normalUnpackaged.isLowRam).toBe(false);
    expect(normalUnpackaged.switches).toContainEqual(["remote-debugging-port", "9223"]);
    expect(normalUnpackaged.switches).toContainEqual(["enable-gpu-rasterization"]);
    expect(normalUnpackaged.switches).toContainEqual(["enable-zero-copy"]);
    expect(normalUnpackaged.switches).toContainEqual(["ignore-gpu-blocklist"]);
    expect(normalUnpackaged.switches).toContainEqual(["disk-cache-size", "104857600"]);
    expect(normalUnpackaged.switches).toContainEqual(["media-cache-size", "33554432"]);

    const appendSwitch = vi.fn();
    const setName = vi.fn();
    const setAppUserModelId = vi.fn();
    const applied = applyStartupSwitches(
      { commandLine: { appendSwitch }, setName, setAppUserModelId },
      { isPackaged: false, totalMemBytes: 16 * gib },
    );
    expect(applied.switches).toEqual(normalUnpackaged.switches);
    expect(setName).toHaveBeenCalledWith("CatCut");
    expect(setAppUserModelId).toHaveBeenCalledWith("com.catcut.desktop");
    expect(appendSwitch).toHaveBeenCalledWith("remote-debugging-port", "9223");
    expect(appendSwitch).toHaveBeenCalledWith("enable-gpu-rasterization");
  });
});

describe("early probes", () => {
  it("detects verify-ota ahead of verify-install and ignores normal argv", () => {
    expect(detectEarlyProbeFlag(["CatCut.exe"])).toBeNull();
    expect(detectEarlyProbeFlag(["CatCut.exe", "--catcut-verify-install"])).toBe("verify-install");
    expect(detectEarlyProbeFlag(["CatCut.exe", "--catcut-verify-ota"])).toBe("verify-ota");
    expect(
      detectEarlyProbeFlag(["CatCut.exe", "--catcut-verify-install", "--catcut-verify-ota"]),
    ).toBe("verify-ota");
  });

  it("runs verify-ota probe with isolated temp userData, cleans it up, and exits 0", async () => {
    const tmpBase = createTempDir("catcut-ota-probe-parent-");
    const expectedProbeDir = path.join(tmpBase, "catcut-ota-probe-4321");
    mkdirSync(expectedProbeDir, { recursive: true });
    writeFileSync(path.join(expectedProbeDir, "marker"), "tmp", "utf-8");

    const setPath = vi.fn();
    const exit = vi.fn();

    await runEarlyProbe("verify-ota", {
      app: {
        setPath,
        whenReady: () => Promise.resolve(),
        exit,
      },
      tmpdir: tmpBase,
      pid: 4321,
    });

    expect(setPath).toHaveBeenCalledWith("userData", expectedProbeDir);
    expect(existsSync(expectedProbeDir)).toBe(false);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);

    // Rejection still exits cleanly without throwing.
    const exitOnError = vi.fn();
    await runEarlyProbe("verify-ota", {
      app: {
        setPath: () => {
          throw new Error("setPath denied");
        },
        whenReady: () => Promise.reject(new Error("ready failed")),
        exit: exitOnError,
      },
      tmpdir: tmpBase,
      pid: 9999,
    });
    expect(exitOnError).toHaveBeenCalledTimes(1);
    expect(exitOnError).toHaveBeenCalledWith(0);
  });

  it("runs verify-install probe in a hidden sandboxed window and exits 0 on load, failure, or timeout", async () => {
    vi.useFakeTimers();

    const listeners = new Map<string, () => void>();
    let destroyed = false;
    const win: EarlyProbeWindowLike = {
      isDestroyed: () => destroyed,
      destroy: vi.fn(() => {
        destroyed = true;
      }),
      loadURL: vi.fn(() => {
        queueMicrotask(() => listeners.get("did-finish-load")?.());
        return Promise.resolve();
      }),
      webContents: {
        once: (event, cb) => {
          listeners.set(event, cb);
        },
      },
    };
    const createBrowserWindow = vi.fn(() => win);
    const exit = vi.fn();

    const probePromise = runEarlyProbe("verify-install", {
      app: {
        setPath: vi.fn(),
        whenReady: () => Promise.resolve(),
        exit,
      },
      createBrowserWindow,
      installTimeoutMs: 9000,
      installPostLoadDelayMs: 150,
    });

    await vi.advanceTimersByTimeAsync(150);
    await probePromise;

    expect(createBrowserWindow).toHaveBeenCalledWith(
      expect.objectContaining({
        width: 160,
        height: 120,
        show: false,
        skipTaskbar: true,
        backgroundColor: "#0e0f14",
        webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
      }),
    );
    expect(win.loadURL).toHaveBeenCalledWith(expect.stringContaining("data:text/html;charset=utf-8,"));
    expect(win.loadURL).toHaveBeenCalledWith(expect.stringContaining("webgl2"));
    expect(win.destroy).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);

    // Timeout path when whenReady never settles.
    const timeoutExit = vi.fn();
    const hangingProbe = runEarlyProbe("verify-install", {
      app: {
        setPath: vi.fn(),
        whenReady: () => new Promise<void>(() => {}),
        exit: timeoutExit,
      },
      createBrowserWindow,
      installTimeoutMs: 200,
    });
    await vi.advanceTimersByTimeAsync(200);
    await hangingProbe;
    expect(timeoutExit).toHaveBeenCalledTimes(1);
    expect(timeoutExit).toHaveBeenCalledWith(0);

    // Window creation error exits cleanly without throwing.
    const errorExit = vi.fn();
    await runEarlyProbe("verify-install", {
      app: {
        setPath: vi.fn(),
        whenReady: () => Promise.resolve(),
        exit: errorExit,
      },
      createBrowserWindow: () => {
        throw new Error("gpu init failed");
      },
    });
    expect(errorExit).toHaveBeenCalledTimes(1);
    expect(errorExit).toHaveBeenCalledWith(0);
  });
});
