import childProcess from "node:child_process";
import nodeFs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  UPDATE_IPC_CHANNELS,
  type HotUpdateResult,
  type UpdateCheckResult,
  type UpdateManifest,
  type UpdateProgressEvent,
} from "../../shared/contracts";
import {
  createDownloadUrlValidator,
  downloadAndHashFile,
  fetchManifestJson,
  resolveUpdateUrl,
} from "./network";
import { getOriginalFs } from "./original-fs";
import { compareSemver, isValidSemver } from "./semver";
import {
  readUpdaterState,
  writeUpdaterState,
  type HotUpdaterState,
  type UpdaterLogger,
} from "./state";

const execFileAsync = promisify(childProcess.execFile);
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;
const MIN_PACKAGED_EXE_BYTES = 1024 * 1024;
const MIN_PACKAGED_ASAR_BYTES = 100 * 1024;
const DEFAULT_DOWNLOAD_TIMEOUT_MS = 30_000;
const MAX_ARCHIVE_ENTRIES = 10_000;
const MAX_ARCHIVE_UNCOMPRESSED_BYTES = 2 * 1024 * 1024 * 1024;
const GNU_TAR_LINE_RE = /^\S+\s+\S+\s+(\d+)\s+\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(?::\d{2})?\s+(.+)$/;
const BSD_TAR_LINE_RE =
  /^\S+\s+\d+\s+\S+\s+\S+\s+(\d+)\s+[A-Z][a-z]{2}\s+\d{1,2}\s+(?:\d{2}:\d{2}|\d{4})\s+(.+)$/;

function validateArchiveEntries(listing: string, maxUncompressedBytes = MAX_ARCHIVE_UNCOMPRESSED_BYTES): void {
  let entryCount = 0;
  let totalBytes = 0;
  for (const rawLine of listing.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    const mode = parts[0]?.[0];
    if (mode !== "-" && mode !== "d") {
      throw new Error(`Unsafe archive entry type: ${line}`);
    }
    entryCount += 1;
    if (entryCount > MAX_ARCHIVE_ENTRIES) {
      throw new Error(`Archive exceeds maximum entry count (${MAX_ARCHIVE_ENTRIES})`);
    }
    const parsed = GNU_TAR_LINE_RE.exec(line) ?? BSD_TAR_LINE_RE.exec(line);
    if (!parsed) {
      throw new Error(`Unrecognized archive entry listing: ${line}`);
    }
    const size = Number.parseInt(parsed[1]!, 10);
    if (!Number.isFinite(size) || size < 0) {
      throw new Error(`Invalid archive entry size: ${line}`);
    }
    totalBytes += size;
    if (totalBytes > maxUncompressedBytes) {
      throw new Error(`Archive exceeds maximum uncompressed size (${maxUncompressedBytes} bytes)`);
    }
    const entry = parsed[2]!.trim();
    if (
      !entry ||
      entry.includes("\0") ||
      entry.startsWith("/") ||
      entry.startsWith("\\") ||
      /^[a-zA-Z]:/.test(entry)
    ) {
      throw new Error(`Unsafe archive entry path: ${entry}`);
    }
    if (entry.split(/[\\/]+/).some((segment) => segment === "..")) {
      throw new Error(`Unsafe archive traversal entry: ${entry}`);
    }
  }
}

export interface UpdaterWindowLike {
  isDestroyed(): boolean;
  hide?(): void;
  webContents: {
    send(channel: string, payload: unknown): void;
  };
}

export interface ElectronAppLike {
  isPackaged: boolean;
  releaseSingleInstanceLock(): void;
  quit(): void;
  exit(code: number): void;
  relaunch(): void;
}

interface ElectronRuntime {
  app: ElectronAppLike;
  BrowserWindow: { getAllWindows(): UpdaterWindowLike[] };
  shell: { openPath(targetPath: string): Promise<string> };
}

function loadElectronRuntime(): ElectronRuntime {
  // Keep lazy so updater modules execute in plain Node/Vitest without Electron.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require("electron") as ElectronRuntime;
}

export interface HotUpdaterOptions {
  catcutRootDir: string;
  factoryDistDir: string;
  factoryVersion: string;
  isPackaged: boolean;
  env?: NodeJS.ProcessEnv;
  execPath?: string;
  argv?: string[];
  fs?: typeof nodeFs;
  originalFs?: typeof nodeFs;
  spawn?: typeof childProcess.spawn;
  execFile?: (file: string, args: readonly string[]) => Promise<unknown>;
  fetchManifest?: typeof fetchManifestJson;
  downloadFile?: typeof downloadAndHashFile;
  electronApp?: ElectronAppLike;
  getAllWindows?: () => UpdaterWindowLike[];
  shellOpenPath?: (targetPath: string) => Promise<string>;
  cleanupDelayMs?: number;
  verifyOtaTimeoutMs?: number;
  fetchTimeoutMs?: number;
  downloadTimeoutMs?: number;
  sessionToken?: string;
  logger?: UpdaterLogger;
}

export class HotUpdater {
  private readonly catcutRootDir: string;
  private readonly appsDir: string;
  private readonly userDataDir: string;
  private readonly stateFilePath: string;
  private readonly factoryDistDir: string;
  private readonly factoryVersion: string;
  private readonly isPackaged: boolean;
  private readonly env: NodeJS.ProcessEnv;
  private readonly execPath: string;
  private readonly argv: string[];
  private readonly fs: typeof nodeFs;
  private readonly originalFs: typeof nodeFs;
  private readonly spawnImpl: typeof childProcess.spawn;
  private readonly execFileImpl: (file: string, args: readonly string[]) => Promise<unknown>;
  private readonly fetchManifestImpl: typeof fetchManifestJson;
  private readonly downloadFileImpl: typeof downloadAndHashFile;
  private readonly electronApp?: ElectronAppLike;
  private readonly getAllWindowsImpl?: () => UpdaterWindowLike[];
  private readonly shellOpenPathImpl?: (targetPath: string) => Promise<string>;
  private readonly cleanupDelayMs: number;
  private readonly verifyOtaTimeoutMs: number;
  private readonly fetchTimeoutMs: number;
  private readonly downloadTimeoutMs: number;
  private readonly sessionToken: string | null;
  private readonly logger: UpdaterLogger;
  private readonly updateUrl: string | null;

  private latestManifest: UpdateManifest | null = null;
  private isUpdating = false;
  private pendingInstallerPath: string | null = null;
  private pendingOtaExePath: string | null = null;

  constructor(options: HotUpdaterOptions) {
    this.catcutRootDir = options.catcutRootDir;
    this.appsDir = path.join(this.catcutRootDir, "Apps");
    this.userDataDir = path.join(this.catcutRootDir, "User Data");
    this.stateFilePath = path.join(this.userDataDir, "state.json");
    this.factoryDistDir = options.factoryDistDir;
    this.factoryVersion = options.factoryVersion;
    this.isPackaged = options.isPackaged;
    this.env = options.env ?? process.env;
    this.execPath = options.execPath ?? process.execPath;
    this.argv = options.argv ?? process.argv;
    this.fs = options.fs ?? nodeFs;
    this.originalFs = options.originalFs ?? getOriginalFs(this.fs);
    this.spawnImpl = options.spawn ?? childProcess.spawn;
    this.execFileImpl = options.execFile ?? ((file, args) => execFileAsync(file, [...args]));
    this.fetchManifestImpl = options.fetchManifest ?? fetchManifestJson;
    this.downloadFileImpl = options.downloadFile ?? downloadAndHashFile;
    this.electronApp = options.electronApp;
    this.getAllWindowsImpl = options.getAllWindows;
    this.shellOpenPathImpl = options.shellOpenPath;
    this.cleanupDelayMs = options.cleanupDelayMs ?? 3500;
    this.verifyOtaTimeoutMs = options.verifyOtaTimeoutMs ?? 25_000;
    this.fetchTimeoutMs = options.fetchTimeoutMs ?? 8000;
    this.downloadTimeoutMs = options.downloadTimeoutMs ?? DEFAULT_DOWNLOAD_TIMEOUT_MS;
    this.sessionToken = options.sessionToken?.trim() || null;
    this.logger = options.logger ?? console;

    try {
      this.fs.mkdirSync(this.appsDir, { recursive: true });
      this.fs.mkdirSync(this.userDataDir, { recursive: true });
      this.fs.mkdirSync(path.join(this.catcutRootDir, "Videos"), { recursive: true });
    } catch {
      // Best-effort directory initialization matching legacy HotUpdater.
    }

    this.updateUrl = resolveUpdateUrl({
      userDataDir: this.userDataDir,
      isPackaged: this.isPackaged,
      env: this.env,
      fs: this.fs,
    });
  }

  getAppsDir(): string {
    return this.appsDir;
  }

  getUserDataDir(): string {
    return this.userDataDir;
  }

  getUpdateUrl(): string | null {
    return this.updateUrl;
  }

  readState(): HotUpdaterState {
    return readUpdaterState(this.stateFilePath, this.fs, this.logger);
  }

  writeState(state: HotUpdaterState): void {
    writeUpdaterState(this.stateFilePath, state, this.fs, this.logger);
  }

  compareSemver(a: string, b: string): number {
    return compareSemver(a, b);
  }

  isValidReleaseDir(version: string | null): boolean {
    if (!version) return false;
    const releaseDir = path.join(this.appsDir, version);
    if (!this.fs.existsSync(releaseDir)) return false;

    const candidates = [
      path.join(releaseDir, "index.html"),
      path.join(releaseDir, "dist", "index.html"),
      path.join(releaseDir, "resources", "dist", "index.html"),
    ];
    return candidates.some((candidate) => this.fs.existsSync(candidate) && this.fs.statSync(candidate).size > 0);
  }

  getDistDirForRelease(version: string): string {
    const releaseDir = path.join(this.appsDir, version);
    const distDir = path.join(releaseDir, "dist");
    if (this.fs.existsSync(path.join(distDir, "index.html"))) return distDir;
    const resourcesDistDir = path.join(releaseDir, "resources", "dist");
    if (this.fs.existsSync(path.join(resourcesDistDir, "index.html"))) return resourcesDistDir;
    return releaseDir;
  }

  resolveActiveDistDir(): { distDir: string; currentVersion: string } {
    const state = this.readState();
    if (
      state.activeVersion &&
      isValidSemver(state.activeVersion) &&
      this.compareSemver(state.activeVersion, this.factoryVersion) > 0 &&
      this.isValidReleaseDir(state.activeVersion)
    ) {
      if (!state.verified && state.bootAttempts >= 2) {
        this.logger.warn(
          `[HotUpdater] Release Apps\\${state.activeVersion} failed boot verification. Triggering auto-rollback!`,
        );
        const badVersion = state.activeVersion;
        const fallbackVersion = this.isValidReleaseDir(state.previousStableVersion)
          ? state.previousStableVersion
          : null;
        this.writeState({
          ...state,
          activeVersion: fallbackVersion,
          previousStableVersion: null,
          verified: true,
          bootAttempts: 0,
        });
        try {
          this.originalFs.rmSync(path.join(this.appsDir, badVersion), { recursive: true, force: true });
        } catch {
          // Best-effort cleanup; locked binaries may be removed on next verified boot.
        }
        return fallbackVersion
          ? { distDir: this.getDistDirForRelease(fallbackVersion), currentVersion: fallbackVersion }
          : { distDir: this.factoryDistDir, currentVersion: this.factoryVersion };
      }

      if (!state.verified) {
        state.bootAttempts += 1;
        this.writeState(state);
      }
      return {
        distDir: this.getDistDirForRelease(state.activeVersion),
        currentVersion: state.activeVersion,
      };
    }

    return { distDir: this.factoryDistDir, currentVersion: this.factoryVersion };
  }

  verifyPackagedBootState(): boolean {
    if (!this.isPackaged) return true;
    const state = this.readState();
    const isRunningInsideAppsOta =
      this.execPath.toLowerCase().startsWith(`${this.appsDir.toLowerCase()}${path.sep}`);
    const hasStaleLowerActive =
      Boolean(state.activeVersion) &&
      isValidSemver(state.activeVersion!) &&
      this.compareSemver(state.activeVersion!, this.factoryVersion) < 0;
    const hasUpgradedFactory =
      !isRunningInsideAppsOta &&
      Boolean(state.baseFactoryVersion) &&
      isValidSemver(state.baseFactoryVersion!) &&
      this.compareSemver(this.factoryVersion, state.baseFactoryVersion!) > 0;

    if (hasStaleLowerActive || hasUpgradedFactory) {
      this.writeState({
        ...state,
        activeVersion: this.factoryVersion,
        previousStableVersion: null,
        baseFactoryVersion: this.factoryVersion,
        verified: true,
        bootAttempts: 0,
      });
      return true;
    }

    if (state.activeVersion === this.factoryVersion && !state.verified) {
      if (state.bootAttempts >= 2) {
        const previousVersion = state.previousStableVersion;
        const previousExe = previousVersion
          ? path.join(this.appsDir, previousVersion, "MyCut.exe")
          : null;
        if (previousVersion && previousExe && this.fs.existsSync(previousExe)) {
          this.logger.warn(
            `[HotUpdater] Packaged release Apps\\${this.factoryVersion} failed boot verification twice. Rolling back to ${previousVersion}!`,
          );
          this.writeState({
            ...state,
            activeVersion: previousVersion,
            previousStableVersion: null,
            verified: true,
            bootAttempts: 0,
            lastCheckedAt: state.lastCheckedAt,
          });
          const stubExe = path.join(this.appsDir, "MyCut.exe");
          const launchTarget = this.fs.existsSync(stubExe) ? stubExe : previousExe;
          try {
            this.spawnImpl(launchTarget, this.argv.slice(1), {
              detached: true,
              stdio: "ignore",
              cwd: path.dirname(launchTarget),
            }).unref();
          } catch {
            // Rollback state is already committed even if spawning fails.
          }
          this.getElectronApp().exit(0);
          return false;
        }
      }
      state.bootAttempts = (state.bootAttempts || 0) + 1;
      this.writeState(state);
    }
    return true;
  }

  markBootVerified(): void {
    const state = this.readState();
    const keepVersion = this.isPackaged
      ? this.factoryVersion
      : state.activeVersion || this.factoryVersion;

    if (this.isPackaged) {
      const preservedBaseFactory = state.baseFactoryVersion ?? this.factoryVersion;
      if (
        state.activeVersion !== this.factoryVersion ||
        state.baseFactoryVersion !== preservedBaseFactory ||
        !state.verified ||
        state.bootAttempts !== 0
      ) {
        this.writeState({
          ...state,
          activeVersion: this.factoryVersion,
          previousStableVersion: state.previousStableVersion ?? null,
          baseFactoryVersion: preservedBaseFactory,
          verified: true,
          bootAttempts: 0,
          lastCheckedAt: state.lastCheckedAt,
        });
        this.logger.log(`[HotUpdater] Packaged release Apps\\${this.factoryVersion} verified stable.`);
      }
    } else if (state.activeVersion && !state.verified) {
      state.verified = true;
      state.bootAttempts = 0;
      this.writeState(state);
      this.logger.log(`[HotUpdater] Release Apps\\${state.activeVersion} verified stable.`);
    }

    const timer = setTimeout(() => {
      this.cleanupOldReleases(keepVersion);
      this.cleanupOldInstallerDownloads();
    }, this.cleanupDelayMs);
    timer.unref?.();
  }

  cleanupOldInstallerDownloads(): void {
    const updatesDir = path.join(this.userDataDir, "updates");
    if (!this.fs.existsSync(updatesDir)) return;
    try {
      for (const entry of this.fs.readdirSync(updatesDir)) {
        const fullPath = path.join(updatesDir, entry);
        if (
          this.pendingInstallerPath &&
          path.resolve(fullPath).toLowerCase() === path.resolve(this.pendingInstallerPath).toLowerCase()
        ) {
          continue;
        }
        try {
          this.fs.rmSync(fullPath, { recursive: true, force: true });
        } catch {
          // Ignore locked installer files.
        }
      }
    } catch {
      // Best-effort cleanup.
    }
  }

  cleanupOldReleases(keepVersion: string): void {
    if (!keepVersion) return;
    try {
      for (const entry of this.fs.readdirSync(this.appsDir)) {
        if (entry === keepVersion || entry.toLowerCase() === "mycut.exe") continue;
        const fullPath = path.join(this.appsDir, entry);
        try {
          this.originalFs.rmSync(fullPath, { recursive: true, force: true });
          this.logger.log(`[HotUpdater] Purged legacy folder: Apps\\${entry}`);
        } catch (err) {
          this.logger.warn(`[HotUpdater] Delaying purge of Apps\\${entry} (locked by OS):`, err);
        }
      }
    } catch (err) {
      this.logger.warn("[HotUpdater] Cleanup warning:", err);
    }
  }

  cloneWithHardlinks(srcDir: string, destDir: string, excludeNames: ReadonlySet<string>): void {
    if (!this.originalFs.existsSync(srcDir)) return;
    this.originalFs.mkdirSync(destDir, { recursive: true });
    for (const entry of this.originalFs.readdirSync(srcDir, { withFileTypes: true })) {
      if (excludeNames.has(entry.name)) continue;
      const srcPath = path.join(srcDir, entry.name);
      const destPath = path.join(destDir, entry.name);
      if (entry.isDirectory()) {
        this.cloneWithHardlinks(srcPath, destPath, excludeNames);
      } else if (entry.isFile()) {
        if (this.originalFs.existsSync(destPath)) continue;
        try {
          this.originalFs.linkSync(srcPath, destPath);
        } catch {
          try {
            this.originalFs.copyFileSync(srcPath, destPath);
          } catch {
            // Skip unreadable/locked runtime file.
          }
        }
      }
    }
  }

  private getElectronApp(): ElectronAppLike {
    return this.electronApp ?? loadElectronRuntime().app;
  }

  private getAllWindows(): UpdaterWindowLike[] {
    return (this.getAllWindowsImpl ?? loadElectronRuntime().BrowserWindow.getAllWindows)();
  }

  private openPathWithShell(targetPath: string): Promise<string> {
    return (this.shellOpenPathImpl ?? loadElectronRuntime().shell.openPath)(targetPath);
  }

  private isLocalTestMode(): boolean {
    return !this.isPackaged && this.env.CATCUT_LOCAL_TEST_UPDATE === "1";
  }

  private getEffectiveUpdateUrl(backendPort: number): string | null {
    if (this.isLocalTestMode()) {
      return `http://127.0.0.1:${backendPort}/api/update/manifest`;
    }
    return this.updateUrl;
  }

  private buildRequestHeaders(
    targetUrl: string,
    backendPort: number,
  ): Record<string, string> | undefined {
    if (!this.isLocalTestMode() || !this.sessionToken) return undefined;
    try {
      const parsed = new URL(targetUrl);
      if (parsed.origin === `http://127.0.0.1:${backendPort}`) {
        return { "x-catcut-session": this.sessionToken };
      }
    } catch {
      return undefined;
    }
    return undefined;
  }

  private assertNoSymlinks(dir: string): void {
    for (const name of this.originalFs.readdirSync(dir)) {
      const entryPath = path.join(dir, name);
      const stat = this.originalFs.lstatSync(entryPath);
      if (stat.isSymbolicLink()) {
        throw new Error(`Unsafe symlink entry in update archive: ${name}`);
      }
      if (stat.isDirectory()) {
        this.assertNoSymlinks(entryPath);
      }
    }
  }

  private createUrlValidator(): (candidateUrl: string) => boolean {
    return createDownloadUrlValidator({
      updateUrl: this.updateUrl,
      isPackaged: this.isPackaged,
      env: this.env,
    });
  }

  private verifySha256(actualHex: string, expectedRaw: string): void {
    const expected = expectedRaw.trim();
    if (this.isLocalTestMode() && expected === "demo") return;
    if (!SHA256_HEX_RE.test(expected) || actualHex.toLowerCase() !== expected.toLowerCase()) {
      throw new Error(
        `SHA256 integrity mismatch. Expected: ${expected.slice(0, 8)}, got: ${actualHex.slice(0, 8)}`,
      );
    }
  }

  private emitProgress(targetWindow: UpdaterWindowLike | null, event: UpdateProgressEvent): void {
    if (targetWindow && !targetWindow.isDestroyed()) {
      targetWindow.webContents.send(UPDATE_IPC_CHANNELS.PROGRESS, event);
    }
  }

  private async runCompatProbe(exePath: string, cwd: string): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      let settled = false;
      let child: childProcess.ChildProcess | undefined;
      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeout);
        if (child?.pid) {
          try {
            // Windows GPU subprocess locks Chromium cache dirs until the probe exits.
            this.fs.rmSync(path.join(os.tmpdir(), `catcut-ota-probe-${child.pid}`), {
              recursive: true,
              force: true,
              maxRetries: 5,
              retryDelay: 100,
            });
          } catch {
            // Best-effort cleanup for probe temp directory.
          }
        }
        if (err) reject(err);
        else resolve();
      };
      const timeout = setTimeout(() => {
        try {
          child?.kill();
        } catch {
          // Process may have already exited.
        }
        finish(new Error("Compatibility probe timed out."));
      }, this.verifyOtaTimeoutMs);
      try {
        child = this.spawnImpl(exePath, ["--catcut-verify-ota"], {
          cwd,
          windowsHide: true,
          stdio: "ignore",
        });
      } catch (err) {
        finish(err instanceof Error ? err : new Error(String(err)));
        return;
      }
      child.once("exit", (code, signal) => {
        if (code === 0 && !signal) {
          finish();
        } else {
          finish(
            new Error(
              `Compatibility probe failed (code=${code ?? "null"}, signal=${signal ?? "null"}).`,
            ),
          );
        }
      });
      child.once("error", (err) => {
        finish(err instanceof Error ? err : new Error(String(err)));
      });
    });
  }

  async checkForUpdates(currentVersion: string, backendPort = 6500): Promise<UpdateCheckResult> {
    const baseUrl = this.getEffectiveUpdateUrl(backendPort);
    if (!baseUrl) {
      return { hasUpdate: false, currentVersion, requiresFullInstaller: false, manifest: null };
    }

    try {
      const urlWithBust = new URL(baseUrl);
      urlWithBust.searchParams.set("t", String(Date.now()));
      const manifestUrl = urlWithBust.toString();
      const manifest = await this.fetchManifestImpl(manifestUrl, {
        headers: this.buildRequestHeaders(manifestUrl, backendPort),
        timeoutMs: this.fetchTimeoutMs,
        userAgent: `MyCut-PC/${this.factoryVersion}`,
        validateUrl: this.createUrlValidator(),
      });

      const hasUpdate = this.compareSemver(manifest.version, currentVersion) > 0;
      this.latestManifest = hasUpdate ? manifest : null;
      const requiresFullInstaller =
        this.compareSemver(manifest.minAppVersion || "0.0.0", this.factoryVersion) > 0;

      const state = this.readState();
      state.lastCheckedAt = new Date().toISOString();
      this.writeState(state);

      return { hasUpdate, currentVersion, requiresFullInstaller, manifest };
    } catch (err) {
      this.logger.warn("[HotUpdater] Update check failed:", err);
      return { hasUpdate: false, currentVersion, requiresFullInstaller: false, manifest: null };
    }
  }

  async performHotUpdate(
    targetWindow: UpdaterWindowLike | null,
    currentVersion: string,
    backendPort = 6500,
  ): Promise<HotUpdateResult> {
    if (this.isUpdating) {
      return { success: false, error: "Update already in progress." };
    }

    if (!this.latestManifest) {
      if (!this.getEffectiveUpdateUrl(backendPort)) {
        return { success: false, error: "Update URL is not configured." };
      }
      const check = await this.checkForUpdates(currentVersion, backendPort);
      if (!check.hasUpdate || !check.manifest) {
        return { success: false, error: "No new update found." };
      }
    }

    const manifest = this.latestManifest;
    if (!manifest) {
      return { success: false, error: "No new update found." };
    }

    const version = String(manifest.version || "").trim();
    if (!isValidSemver(version)) {
      return { success: false, error: "Invalid update version format." };
    }

    const validateUrl = this.createUrlValidator();
    const emit = (event: UpdateProgressEvent) => this.emitProgress(targetWindow, event);

    if (
      manifest.type === "full" ||
      this.compareSemver(manifest.minAppVersion || "0.0.0", this.factoryVersion) > 0
    ) {
      const installerUrl = manifest.fullInstallerUrl || manifest.bundleUrl || "";
      if (!validateUrl(installerUrl)) {
        return { success: false, error: "Blocked untrusted update installer URL." };
      }

      const isDualManifest = Boolean(manifest.fullInstallerUrl && manifest.bundleUrl);
      const expectedSize = manifest.fullInstallerUrl
        ? isDualManifest
          ? manifest.installerSize
          : (manifest.installerSize ?? manifest.bundleSize)
        : manifest.bundleSize;
      const expectedSha256 = manifest.fullInstallerUrl
        ? isDualManifest
          ? String(manifest.installerSha256 || "")
          : String(manifest.installerSha256 || manifest.sha256 || "")
        : String(manifest.sha256 || "");

      this.isUpdating = true;
      const updatesDir = path.join(this.userDataDir, "updates");
      this.fs.mkdirSync(updatesDir, { recursive: true });
      const tmpPath = path.join(updatesDir, `MyCut-Setup-${version}.exe.tmp`);
      const finalPath = path.join(updatesDir, `MyCut-Setup-${version}.exe`);

      try {
        emit({ status: "downloading", percent: 5 });
        const actualHash = await this.downloadFileImpl(
          installerUrl,
          tmpPath,
          expectedSize,
          (percent, downloadedBytes, totalBytes) => {
            emit({ status: "downloading", percent, downloadedBytes, totalBytes });
          },
          {
            headers: this.buildRequestHeaders(installerUrl, backendPort),
            timeoutMs: this.downloadTimeoutMs,
            userAgent: `MyCut-PC/${this.factoryVersion}`,
            validateUrl,
            fs: this.fs,
          },
        );
        emit({ status: "verifying", percent: 96 });
        this.verifySha256(actualHash, expectedSha256);
        try {
          if (this.fs.existsSync(finalPath)) this.fs.unlinkSync(finalPath);
        } catch {
          // Overwrite handled by renameSync when possible.
        }
        this.fs.renameSync(tmpPath, finalPath);
        this.pendingInstallerPath = finalPath;
        this.pendingOtaExePath = null;
        this.isUpdating = false;
        emit({ status: "ready", percent: 100, message: "Update ready to install." });
        return { success: true };
      } catch (err) {
        this.isUpdating = false;
        try {
          if (this.fs.existsSync(tmpPath)) this.fs.unlinkSync(tmpPath);
        } catch {
          // Ignore cleanup failure for partial temp file.
        }
        const message = err instanceof Error ? err.message : "Failed to download installer update.";
        emit({ status: "error", percent: 0, message });
        return { success: false, error: message };
      }
    }

    let bundleUrl = manifest.bundleUrl || "";
    if (this.isLocalTestMode() && bundleUrl.startsWith("/")) {
      bundleUrl = `http://127.0.0.1:${backendPort}${bundleUrl}`;
    }
    if (!validateUrl(bundleUrl)) {
      return { success: false, error: "Blocked untrusted OTA bundle URL." };
    }

    this.isUpdating = true;
    const resolvedAppsDir = path.resolve(this.appsDir);
    const zipTmpPath = path.resolve(resolvedAppsDir, `ota-${version}.zip.tmp`);
    const stagingDir = path.resolve(resolvedAppsDir, `${version}_staging`);
    const targetDir = path.resolve(resolvedAppsDir, version);
    const appsPrefix = (
      resolvedAppsDir.endsWith(path.sep) ? resolvedAppsDir : resolvedAppsDir + path.sep
    ).toLowerCase();
    const isContained = (candidate: string) => candidate.toLowerCase().startsWith(appsPrefix);
    if (!isContained(zipTmpPath) || !isContained(stagingDir) || !isContained(targetDir)) {
      this.isUpdating = false;
      return { success: false, error: "Invalid update target path." };
    }

    try {
      emit({ status: "downloading", percent: 5 });
      const actualHash = await this.downloadFileImpl(
        bundleUrl,
        zipTmpPath,
        manifest.bundleSize,
        (percent, downloadedBytes, totalBytes) => {
          emit({ status: "downloading", percent, downloadedBytes, totalBytes });
        },
        {
          headers: this.buildRequestHeaders(bundleUrl, backendPort),
          timeoutMs: this.downloadTimeoutMs,
          userAgent: `MyCut-PC/${this.factoryVersion}`,
          validateUrl,
          fs: this.fs,
        },
      );
      emit({ status: "verifying", percent: 96 });
      this.verifySha256(actualHash, String(manifest.sha256 || ""));

      emit({ status: "extracting", percent: 97 });
      this.originalFs.rmSync(stagingDir, { recursive: true, force: true });
      this.originalFs.mkdirSync(stagingDir, { recursive: true });

      const listResult = (await this.execFileImpl("tar.exe", ["-tvf", zipTmpPath])) as
        | string
        | { stdout?: string }
        | undefined;
      const listing = typeof listResult === "string" ? listResult : listResult?.stdout ?? "";
      validateArchiveEntries(listing);

      await this.execFileImpl("tar.exe", ["-xf", zipTmpPath, "-C", stagingDir]);
      this.assertNoSymlinks(stagingDir);

      // Clone only missing sibling runtime files AFTER extracting so tar.exe never writes through an NTFS hardlink into execDir.
      const execDir = path.dirname(this.execPath);
      if (this.isPackaged && this.originalFs.existsSync(execDir)) {
        try {
          this.cloneWithHardlinks(
            execDir,
            stagingDir,
            new Set([
              "MyCut.exe",
              "app.asar",
              "logs",
              `${version}_staging`,
              `ota-${version}.zip.tmp`,
            ]),
          );
        } catch (err) {
          this.logger.warn("[HotUpdater] Hardlink cloning notice:", err);
        }
      }

      if (this.isPackaged) {
        const exePath = path.join(stagingDir, "MyCut.exe");
        const asarPath = path.join(stagingDir, "resources", "app.asar");
        if (
          !this.originalFs.existsSync(exePath) ||
          this.originalFs.statSync(exePath).size < MIN_PACKAGED_EXE_BYTES ||
          !this.originalFs.existsSync(asarPath) ||
          this.originalFs.statSync(asarPath).size < MIN_PACKAGED_ASAR_BYTES
        ) {
          throw new Error("Invalid packaged OTA bundle: MyCut.exe or resources/app.asar is missing.");
        }
        // Probe inside stagingDir before swapping targetDir or committing state.json.
        emit({
          status: "checking_compat",
          percent: 98,
          message: "Checking system compatibility...",
        });
        await this.runCompatProbe(exePath, stagingDir);
        emit({
          status: "checking_compat",
          percent: 99,
          message: "Checking system compatibility...",
        });
      } else {
        const hasIndex = [
          path.join(stagingDir, "index.html"),
          path.join(stagingDir, "dist", "index.html"),
          path.join(stagingDir, "resources", "dist", "index.html"),
        ].some((candidate) => this.originalFs.existsSync(candidate));
        if (!hasIndex) {
          throw new Error("Invalid update bundle: index.html is missing.");
        }
      }

      this.originalFs.rmSync(targetDir, { recursive: true, force: true });
      this.originalFs.renameSync(stagingDir, targetDir);
      try {
        this.originalFs.unlinkSync(zipTmpPath);
      } catch {
        // Best-effort removal of extracted archive.
      }

      const state = this.readState();
      const previousStableVersion = this.isPackaged
        ? this.factoryVersion
        : state.verified && state.activeVersion
          ? state.activeVersion
          : null;
      this.writeState({
        ...state,
        activeVersion: version,
        previousStableVersion,
        baseFactoryVersion: state.baseFactoryVersion ?? this.factoryVersion,
        verified: false,
        bootAttempts: 0,
        lastCheckedAt: new Date().toISOString(),
      });

      this.pendingInstallerPath = null;
      this.pendingOtaExePath = this.isPackaged ? path.join(targetDir, "MyCut.exe") : null;

      this.isUpdating = false;
      emit({ status: "ready", percent: 100, message: "Update ready to install." });
      return { success: true };
    } catch (err) {
      this.isUpdating = false;
      try {
        this.originalFs.rmSync(stagingDir, { recursive: true, force: true });
        if (this.originalFs.existsSync(zipTmpPath)) this.originalFs.unlinkSync(zipTmpPath);
      } catch {
        // Best-effort rollback cleanup.
      }
      const message = err instanceof Error ? err.message : "Unknown error during hot-update.";
      emit({ status: "error", percent: 0, message });
      return { success: false, error: message };
    }
  }

  relaunchApp(): void {
    const app = this.getElectronApp();
    try {
      app.releaseSingleInstanceLock();
    } catch {
      // Ignore if lock was not held.
    }

    const scheduleGracefulExit = (delayMs: number) => {
      try {
        for (const win of this.getAllWindows()) {
          if (!win.isDestroyed()) win.hide?.();
        }
      } catch {
        // Ignore window hide errors during shutdown.
      }
      setTimeout(() => {
        try {
          app.quit();
        } catch {
          app.exit(0);
        }
        setTimeout(() => app.exit(0), 600).unref?.();
      }, delayMs);
    };

    if (this.pendingInstallerPath && this.originalFs.existsSync(this.pendingInstallerPath)) {
      const installerPath = this.pendingInstallerPath;
      try {
        this.spawnImpl("explorer.exe", [installerPath], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        }).unref();
      } catch (err) {
        this.logger.warn("[HotUpdater] explorer launch failed, falling back to shell.openPath:", err);
        this.openPathWithShell(installerPath).catch(() => {});
      }
      scheduleGracefulExit(180);
      return;
    }

    const stubLauncher = path.join(this.appsDir, "MyCut.exe");
    if (this.originalFs.existsSync(stubLauncher)) {
      try {
        this.spawnImpl("explorer.exe", [stubLauncher], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        }).unref();
        scheduleGracefulExit(180);
        return;
      } catch (err) {
        this.logger.warn("[HotUpdater] Failed to spawn stub launcher, falling back to direct exe:", err);
      }
    }

    if (this.pendingOtaExePath && this.originalFs.existsSync(this.pendingOtaExePath)) {
      try {
        this.spawnImpl("explorer.exe", [this.pendingOtaExePath], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        }).unref();
        scheduleGracefulExit(180);
        return;
      } catch (err) {
        this.logger.warn("[HotUpdater] Failed to spawn direct OTA exe:", err);
      }
    }

    app.relaunch();
    app.exit(0);
  }
}
