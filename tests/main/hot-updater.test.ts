import { execFileSync } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  HotUpdater,
  createDownloadUrlValidator,
  downloadAndHashFile,
  fetchManifestJson,
  isLoopbackHost,
  resolveUpdateUrl,
  type ElectronAppLike,
  type HotUpdaterOptions,
  type UpdaterWindowLike,
} from "../../src/main/updater";
import { UPDATE_IPC_CHANNELS } from "../../src/shared/contracts";

const tempDirs: string[] = [];
const activeServers: http.Server[] = [];

function createTempDir(prefix = "catcut-updater-"): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function startServer(
  handler: http.RequestListener,
): Promise<{ server: http.Server; url: string; port: number }> {
  const server = http.createServer(handler);
  activeServers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { server, port, url: `http://127.0.0.1:${port}` };
}

function createUpdaterFixture(
  options?: Partial<HotUpdaterOptions> & { isPackaged?: boolean; env?: NodeJS.ProcessEnv },
) {
  const rootDir = options?.catcutRootDir ?? createTempDir();
  const factoryDistDir = options?.factoryDistDir ?? path.join(rootDir, "factory-dist");
  const updater = new HotUpdater({
    ...options,
    catcutRootDir: rootDir,
    factoryDistDir,
    factoryVersion: options?.factoryVersion ?? "1.0.3",
    isPackaged: options?.isPackaged ?? false,
    env: options?.env ?? {},
  });
  return { rootDir, factoryDistDir, updater };
}

function createMockWindow() {
  const sent: Array<{ channel: string; payload: unknown }> = [];
  const win: UpdaterWindowLike = {
    isDestroyed: () => false,
    hide: vi.fn(),
    webContents: {
      send: (channel, payload) => {
        sent.push({ channel, payload });
      },
    },
  };
  return { win, sent };
}

function createMockApp(isPackaged = false): ElectronAppLike {
  return {
    isPackaged,
    releaseSingleInstanceLock: vi.fn(),
    quit: vi.fn(),
    exit: vi.fn(),
    relaunch: vi.fn(),
  };
}

function createZipArchive(sourceDir: string, zipPath: string): Buffer {
  execFileSync("tar.exe", ["-a", "-c", "-f", zipPath, "-C", sourceDir, "."]);
  return readFileSync(zipPath);
}

function sha256Hex(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

function createFakeChild(exitCode = 0): ChildProcess {
  const child = Object.assign(new EventEmitter(), {
    unref: vi.fn<() => void>(),
    kill: vi.fn<() => boolean>(() => true),
  }) as unknown as ChildProcess;
  queueMicrotask(() => {
    child.emit("exit", exitCode, null);
  });
  return child;
}

afterEach(async () => {
  await Promise.all(
    activeServers.splice(0).map(
      (server) =>
        new Promise<void>((resolve) => {
          server.close(() => resolve());
        }),
    ),
  );
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("HotUpdater", () => {
  it("returns offline no-op with zero HTTP requests when CATCUT_UPDATE_URL is unset", async () => {
    let requestCount = 0;
    const { port } = await startServer((_req, res) => {
      requestCount += 1;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ version: "9.9.9" }));
    });

    for (const isPackaged of [false, true]) {
      const { updater } = createUpdaterFixture({ isPackaged, env: {} });
      expect(updater.getUpdateUrl()).toBeNull();

      const checkResult = await updater.checkForUpdates("1.0.3", port);
      expect(checkResult).toEqual({
        hasUpdate: false,
        currentVersion: "1.0.3",
        requiresFullInstaller: false,
        manifest: null,
      });

      const updateResult = await updater.performHotUpdate(null, "1.0.3", port);
      expect(updateResult).toEqual({
        success: false,
        error: "Update URL is not configured.",
      });
    }

    expect(requestCount).toBe(0);
  });

  it("selects version-beta.json from ota-channel.txt, compares semver/minAppVersion, and persists lastCheckedAt atomically", async () => {
    const requestedPaths: string[] = [];
    const { url } = await startServer((req, res) => {
      const reqPath = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
      requestedPaths.push(reqPath);
      res.writeHead(200, { "Content-Type": "application/json" });
      if (reqPath === "/version-beta.json") {
        res.end(
          JSON.stringify({
            version: "v1.2.0-rc.1",
            minAppVersion: "1.1.0",
            extraField: "preserved",
          }),
        );
        return;
      }
      res.end(JSON.stringify({ version: "1.0.3", minAppVersion: "1.0.0" }));
    });

    // Packaged rejects http:// update URLs; HTTPS URLs honor beta channel rewriting.
    const packagedDir = createTempDir();
    mkdirSync(path.join(packagedDir, "User Data"), { recursive: true });
    writeFileSync(path.join(packagedDir, "User Data", "ota-channel.txt"), "  BeTa \n", "utf-8");
    expect(
      resolveUpdateUrl({
        userDataDir: path.join(packagedDir, "User Data"),
        isPackaged: true,
        env: { CATCUT_UPDATE_URL: url },
      }),
    ).toBeNull();
    expect(
      resolveUpdateUrl({
        userDataDir: path.join(packagedDir, "User Data"),
        isPackaged: true,
        env: { CATCUT_UPDATE_URL: "https://updates.example.com/channel/version.json" },
      }),
    ).toBe("https://updates.example.com/channel/version-beta.json");
    expect(
      resolveUpdateUrl({
        userDataDir: path.join(packagedDir, "User Data"),
        isPackaged: true,
        env: { CATCUT_UPDATE_URL: "https://updates.example.com/channel/" },
      }),
    ).toBe("https://updates.example.com/channel/version-beta.json");

    // Stable channel via real HTTP server.
    const stableFixture = createUpdaterFixture({
      isPackaged: false,
      factoryVersion: "1.0.3",
      env: { CATCUT_UPDATE_URL: `${url}/version.json` },
    });
    const stableCheck = await stableFixture.updater.checkForUpdates("1.0.3");
    expect(stableCheck.hasUpdate).toBe(false);
    expect(stableCheck.requiresFullInstaller).toBe(false);
    expect(stableCheck.manifest?.version).toBe("1.0.3");

    // Beta channel via ota-channel.txt.
    const betaFixture = createUpdaterFixture({
      isPackaged: false,
      factoryVersion: "1.0.3",
      env: { CATCUT_UPDATE_URL: url },
    });
    writeFileSync(path.join(betaFixture.updater.getUserDataDir(), "ota-channel.txt"), "beta", "utf-8");
    const betaUpdater = new HotUpdater({
      catcutRootDir: betaFixture.rootDir,
      factoryDistDir: betaFixture.factoryDistDir,
      factoryVersion: "1.0.3",
      isPackaged: false,
      env: { CATCUT_UPDATE_URL: url },
    });
    expect(betaUpdater.getUpdateUrl()).toBe(`${url}/version-beta.json`);

    const betaCheck = await betaUpdater.checkForUpdates("1.0.3");
    expect(betaCheck.hasUpdate).toBe(true);
    expect(betaCheck.requiresFullInstaller).toBe(true);
    expect((betaCheck.manifest as Record<string, unknown>)?.extraField).toBe("preserved");
    expect(requestedPaths).toEqual(["/version.json", "/version-beta.json"]);

    const statePath = path.join(betaUpdater.getUserDataDir(), "state.json");
    expect(existsSync(statePath)).toBe(true);
    expect(existsSync(`${statePath}.tmp`)).toBe(false);
    const savedState = JSON.parse(readFileSync(statePath, "utf-8")) as { lastCheckedAt?: string };
    expect(savedState.lastCheckedAt).toBeTruthy();
    expect(Number.isNaN(Date.parse(savedState.lastCheckedAt!))).toBe(false);
  });

  it("enforces a 5-redirect cap and relative Location resolution on manifest and download requests", async () => {
    const payload = Buffer.from("catcut-download-payload");
    const expectedHash = createHash("sha256").update(payload).digest("hex");

    const { url } = await startServer((req, res) => {
      const reqPath = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
      const match = /^\/(manifest|file)\/(\d+)$/.exec(reqPath);
      if (!match) {
        res.writeHead(404);
        res.end();
        return;
      }
      const kind = match[1];
      const remaining = Number(match[2]);
      if (remaining > 0) {
        res.writeHead(302, { Location: `/${kind}/${remaining - 1}` });
        res.end();
        return;
      }
      if (kind === "manifest") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ version: "1.0.5" }));
      } else {
        res.writeHead(200, { "Content-Length": String(payload.length) });
        res.end(payload);
      }
    });

    const manifestOk = await fetchManifestJson(`${url}/manifest/5`);
    expect(manifestOk.version).toBe("1.0.5");
    await expect(fetchManifestJson(`${url}/manifest/6`)).rejects.toThrow("Too many redirects");

    const destDir = createTempDir();
    const okDest = path.join(destDir, "ok.bin");
    const progress: number[] = [];
    const actualHash = await downloadAndHashFile(
      `${url}/file/5`,
      okDest,
      payload.length,
      (percent) => progress.push(percent),
    );
    expect(actualHash).toBe(expectedHash);
    expect(readFileSync(okDest)).toEqual(payload);
    expect(progress.length).toBeGreaterThan(0);

    const failDest = path.join(destDir, "fail.bin");
    await expect(
      downloadAndHashFile(`${url}/file/6`, failDest, payload.length, () => {}),
    ).rejects.toThrow("Too many redirects");
    expect(existsSync(failDest)).toBe(false);
  });

  it("strips sensitive headers on cross-origin redirects for manifest and download requests", async () => {
    const receivedManifestHeaders: http.IncomingHttpHeaders[] = [];
    const receivedFileHeaders: http.IncomingHttpHeaders[] = [];
    const targetPayload = Buffer.from("cross-origin-body");

    const targetServer = await startServer((req, res) => {
      if (req.url === "/manifest") {
        receivedManifestHeaders.push(req.headers);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ version: "2.0.0" }));
        return;
      }
      if (req.url === "/file") {
        receivedFileHeaders.push(req.headers);
        res.writeHead(200, { "Content-Length": String(targetPayload.length) });
        res.end(targetPayload);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const originServer = await startServer((req, res) => {
      if (req.url === "/manifest-start") {
        receivedManifestHeaders.push(req.headers);
        res.writeHead(307, { Location: `${targetServer.url}/manifest` });
        res.end();
        return;
      }
      if (req.url === "/file-start") {
        receivedFileHeaders.push(req.headers);
        res.writeHead(302, { Location: `${targetServer.url}/file` });
        res.end();
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const sensitiveHeaders = {
      Authorization: "Bearer secret-token",
      Cookie: "sid=abc",
      "Proxy-Authorization": "Basic xyz",
      "X-CatCut-Session": "deadbeef",
      "X-Trace": "keep-me",
    };

    const manifest = await fetchManifestJson(`${originServer.url}/manifest-start`, {
      headers: sensitiveHeaders,
    });
    expect(manifest.version).toBe("2.0.0");
    expect(receivedManifestHeaders[0]?.authorization).toBe("Bearer secret-token");
    expect(receivedManifestHeaders[1]?.authorization).toBeUndefined();
    expect(receivedManifestHeaders[1]?.cookie).toBeUndefined();
    expect(receivedManifestHeaders[1]?.["proxy-authorization"]).toBeUndefined();
    expect(receivedManifestHeaders[1]?.["x-catcut-session"]).toBeUndefined();
    expect(receivedManifestHeaders[1]?.["x-trace"]).toBe("keep-me");

    const dest = path.join(createTempDir(), "cross-origin.bin");
    await downloadAndHashFile(`${originServer.url}/file-start`, dest, targetPayload.length, () => {}, {
      headers: sensitiveHeaders,
    });
    expect(receivedFileHeaders[0]?.authorization).toBe("Bearer secret-token");
    expect(receivedFileHeaders[1]?.authorization).toBeUndefined();
    expect(receivedFileHeaders[1]?.cookie).toBeUndefined();
    expect(receivedFileHeaders[1]?.["proxy-authorization"]).toBeUndefined();
    expect(receivedFileHeaders[1]?.["x-catcut-session"]).toBeUndefined();
    expect(receivedFileHeaders[1]?.["x-trace"]).toBe("keep-me");

    // Redirect target rejected by validateUrl callback cannot escape trusted hosts.
    await expect(
      fetchManifestJson(`${originServer.url}/manifest-start`, {
        validateUrl: (candidate) => new URL(candidate).origin === originServer.url,
      }),
    ).rejects.toThrow("Blocked untrusted redirect URL.");
    const blockedDest = path.join(createTempDir(), "blocked-redirect.bin");
    await expect(
      downloadAndHashFile(`${originServer.url}/file-start`, blockedDest, targetPayload.length, () => {}, {
        validateUrl: (candidate) => new URL(candidate).origin === originServer.url,
      }),
    ).rejects.toThrow("Blocked untrusted redirect URL.");
    expect(existsSync(blockedDest)).toBe(false);
  });

  it("enforces download URL allowlist in both modes and honors CATCUT_UPDATE_ALLOWED_HOSTS", () => {
    expect(isLoopbackHost("127.0.0.1")).toBe(true);
    expect(isLoopbackHost("localhost")).toBe(true);
    expect(isLoopbackHost("::1")).toBe(true);
    expect(isLoopbackHost("[::1]")).toBe(true);
    expect(isLoopbackHost("::ffff:127.0.0.1")).toBe(true);
    expect(isLoopbackHost("evil.example.com")).toBe(false);

    const noTrust = createDownloadUrlValidator({ updateUrl: null, isPackaged: false, env: {} });
    expect(noTrust("https://updates.example.com/app.zip")).toBe(false);
    expect(noTrust("http://127.0.0.1:9000/app.zip")).toBe(false);

    const packagedValidator = createDownloadUrlValidator({
      updateUrl: "https://updates.example.com/version.json",
      isPackaged: true,
      env: { CATCUT_UPDATE_ALLOWED_HOSTS: "cdn.example.com, 127.0.0.1" },
    });
    expect(packagedValidator("https://updates.example.com/CatCut.zip")).toBe(true);
    expect(packagedValidator("https://cdn.example.com/CatCut.exe")).toBe(true);
    expect(packagedValidator("https://evil.example.com/CatCut.exe")).toBe(false);
    expect(packagedValidator("http://127.0.0.1:8080/CatCut.zip")).toBe(false);
    expect(packagedValidator("http://updates.example.com/CatCut.zip")).toBe(false);

    const unpackagedValidator = createDownloadUrlValidator({
      updateUrl: "http://127.0.0.1:4123/version.json",
      isPackaged: false,
      env: { CATCUT_UPDATE_ALLOWED_HOSTS: "cdn.example.com" },
    });
    expect(unpackagedValidator("http://127.0.0.1:4123/ota.zip")).toBe(true);
    expect(unpackagedValidator("http://127.0.0.1:9999/ota.zip")).toBe(false);
    expect(unpackagedValidator("https://cdn.example.com/ota.zip")).toBe(true);
    expect(unpackagedValidator("http://cdn.example.com/ota.zip")).toBe(false);
    expect(unpackagedValidator("https://evil.example.com/ota.zip")).toBe(false);
  });

  it("rejects SHA-256 mismatch and untrusted download URLs without mutating state.json", async () => {
    const installerBytes = Buffer.from("fake-installer-binary");
    let manifestBody: Record<string, unknown> = {};
    const { url } = await startServer((req, res) => {
      if (req.url?.startsWith("/version.json")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(manifestBody));
        return;
      }
      if (req.url === "/setup.exe") {
        res.writeHead(200, { "Content-Length": String(installerBytes.length) });
        res.end(installerBytes);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const { updater } = createUpdaterFixture({
      env: { CATCUT_UPDATE_URL: `${url}/version.json` },
    });
    const { win, sent } = createMockWindow();

    manifestBody = {
      version: "1.1.0",
      type: "full",
      fullInstallerUrl: `${url}/setup.exe`,
      bundleSize: installerBytes.length,
      installerSha256: "0".repeat(64),
    };
    await updater.checkForUpdates("1.0.3");
    const stateBefore = readFileSync(path.join(updater.getUserDataDir(), "state.json"), "utf-8");

    const mismatch = await updater.performHotUpdate(win, "1.0.3");
    expect(mismatch.success).toBe(false);
    expect(mismatch.error).toMatch(/SHA256 integrity mismatch/);
    expect(
      existsSync(path.join(updater.getUserDataDir(), "updates", "CatCut-Setup-1.1.0.exe.tmp")),
    ).toBe(false);
    expect(
      existsSync(path.join(updater.getUserDataDir(), "updates", "CatCut-Setup-1.1.0.exe")),
    ).toBe(false);
    expect(readFileSync(path.join(updater.getUserDataDir(), "state.json"), "utf-8")).toBe(stateBefore);
    expect(sent.some((event) => event.channel === UPDATE_IPC_CHANNELS.PROGRESS)).toBe(true);

    // Untrusted external host blocked even in unpackaged mode.
    manifestBody = {
      version: "1.1.0",
      type: "full",
      fullInstallerUrl: "https://evil.example.com/setup.exe",
      installerSha256: sha256Hex(installerBytes),
    };
    await updater.checkForUpdates("1.0.3");
    const blocked = await updater.performHotUpdate(win, "1.0.3");
    expect(blocked).toEqual({
      success: false,
      error: "Blocked untrusted update installer URL.",
    });

    // Strict semver guard rejects traversal version strings even when major > currentVersion.
    manifestBody = {
      version: "2.0.0/../escape",
      bundleUrl: `${url}/setup.exe`,
      sha256: sha256Hex(installerBytes),
    };
    await updater.checkForUpdates("1.0.3");
    const badSemver = await updater.performHotUpdate(win, "1.0.3");
    expect(badSemver).toEqual({
      success: false,
      error: "Invalid update version format.",
    });
  });

  it("stages real unpackaged and packaged OTA zip bundles and verifies hardlink cloning and compat probe", async () => {
    const workDir = createTempDir("catcut-ota-build-");

    // Build real unpackaged OTA zip.
    const unpackagedSrc = path.join(workDir, "unpackaged");
    mkdirSync(path.join(unpackagedSrc, "dist"), { recursive: true });
    writeFileSync(path.join(unpackagedSrc, "dist", "index.html"), "<html>v1.2.0</html>", "utf-8");
    const unpackagedZip = createZipArchive(unpackagedSrc, path.join(workDir, "unpackaged.zip"));

    // Build real packaged OTA zip (CatCut.exe >= 1MB, resources/app.asar >= 100KB).
    const packagedSrc = path.join(workDir, "packaged");
    mkdirSync(path.join(packagedSrc, "resources"), { recursive: true });
    writeFileSync(path.join(packagedSrc, "CatCut.exe"), Buffer.alloc(1024 * 1024 + 16, 0x4d));
    writeFileSync(
      path.join(packagedSrc, "resources", "app.asar"),
      Buffer.alloc(100 * 1024 + 16, 0x41),
    );
    const packagedZip = createZipArchive(packagedSrc, path.join(workDir, "packaged.zip"));

    let manifestBody: Record<string, unknown> = {};
    const { url } = await startServer((req, res) => {
      if (req.url?.startsWith("/version.json")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(manifestBody));
        return;
      }
      if (req.url === "/unpackaged.zip") {
        res.writeHead(200, { "Content-Length": String(unpackagedZip.length) });
        res.end(unpackagedZip);
        return;
      }
      if (req.url === "/packaged.zip") {
        res.writeHead(200, { "Content-Length": String(packagedZip.length) });
        res.end(packagedZip);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    // Unpackaged OTA flow.
    const unpackaged = createUpdaterFixture({
      env: { CATCUT_UPDATE_URL: `${url}/version.json` },
      factoryVersion: "1.0.3",
    });
    unpackaged.updater.writeState({
      activeVersion: "1.1.0",
      previousStableVersion: null,
      verified: true,
      bootAttempts: 0,
    });
    manifestBody = {
      version: "1.2.0",
      bundleUrl: `${url}/unpackaged.zip`,
      bundleSize: unpackagedZip.length,
      sha256: sha256Hex(unpackagedZip),
    };
    await unpackaged.updater.checkForUpdates("1.1.0");
    const { win: uWin, sent: uSent } = createMockWindow();
    const uResult = await unpackaged.updater.performHotUpdate(uWin, "1.1.0");
    expect(uResult).toEqual({ success: true });
    expect(existsSync(path.join(unpackaged.updater.getAppsDir(), "1.2.0", "dist", "index.html"))).toBe(true);
    expect(existsSync(path.join(unpackaged.updater.getAppsDir(), "ota-1.2.0.zip.tmp"))).toBe(false);
    expect(unpackaged.updater.readState()).toMatchObject({
      activeVersion: "1.2.0",
      previousStableVersion: "1.1.0",
      verified: false,
      bootAttempts: 0,
    });
    expect(uSent.at(-1)?.payload).toMatchObject({ status: "ready", percent: 100 });

    // Packaged OTA flow: validates HTTPS trusted host, hardlink-clones exec dir, validates artifact sizes,
    // invokes --catcut-verify-ota probe, and uses pendingOtaExePath in relaunchApp when no stub exists.
    const fakeExecDir = path.join(workDir, "exec-dir");
    mkdirSync(path.join(fakeExecDir, "resources", "bin"), { recursive: true });
    mkdirSync(path.join(fakeExecDir, "logs"), { recursive: true });
    writeFileSync(path.join(fakeExecDir, "CatCut.exe"), "old-exe");
    writeFileSync(path.join(fakeExecDir, "shared.dll"), "dll-data");
    writeFileSync(path.join(fakeExecDir, "resources", "bin", "ffmpeg.exe"), "ffmpeg-data");
    writeFileSync(path.join(fakeExecDir, "logs", "app.log"), "skip-me");

    const probeSpawn = vi.fn(() => createFakeChild());
    const packagedApp = createMockApp(true);
    const packaged = createUpdaterFixture({
      isPackaged: true,
      factoryVersion: "1.0.3",
      execPath: path.join(fakeExecDir, "CatCut.exe"),
      env: { CATCUT_UPDATE_URL: "https://updates.example.com/version.json" },
      spawn: probeSpawn as unknown as HotUpdaterOptions["spawn"],
      electronApp: packagedApp,
      getAllWindows: () => [],
      fetchManifest: async (requestUrl, opts) => {
        expect(requestUrl.startsWith("https://updates.example.com/version.json")).toBe(true);
        expect(opts?.validateUrl?.("https://evil.example.com/packaged.zip")).toBe(false);
        expect(opts?.validateUrl?.("http://updates.example.com/packaged.zip")).toBe(false);
        return {
          version: "1.2.1",
          bundleUrl: "https://updates.example.com/packaged.zip",
          bundleSize: packagedZip.length,
          sha256: sha256Hex(packagedZip),
        };
      },
      downloadFile: async (downloadUrl, destPath, expectedSize, onProgress, opts) => {
        expect(downloadUrl).toBe("https://updates.example.com/packaged.zip");
        expect(opts?.validateUrl?.("https://updates.example.com/packaged.zip")).toBe(true);
        expect(opts?.validateUrl?.("http://127.0.0.1:9999/packaged.zip")).toBe(false);
        return downloadAndHashFile(`${url}/packaged.zip`, destPath, expectedSize, onProgress);
      },
    });

    await packaged.updater.checkForUpdates("1.0.3");
    const { win: pWin, sent: pSent } = createMockWindow();
    const pResult = await packaged.updater.performHotUpdate(pWin, "1.0.3");
    expect(pResult).toEqual({ success: true });

    const stagedDir = path.join(packaged.updater.getAppsDir(), "1.2.1");
    const preSwapStagingDir = path.join(packaged.updater.getAppsDir(), "1.2.1_staging");
    expect(existsSync(path.join(stagedDir, "logs"))).toBe(false);
    expect(existsSync(path.join(stagedDir, "shared.dll"))).toBe(true);
    expect(existsSync(path.join(stagedDir, "resources", "bin", "ffmpeg.exe"))).toBe(true);
    expect(statSync(path.join(stagedDir, "shared.dll")).ino).toBe(
      statSync(path.join(fakeExecDir, "shared.dll")).ino,
    );
    expect(statSync(path.join(stagedDir, "CatCut.exe")).size).toBeGreaterThanOrEqual(1024 * 1024);
    expect(statSync(path.join(stagedDir, "resources", "app.asar")).size).toBeGreaterThanOrEqual(
      100 * 1024,
    );
    expect(probeSpawn).toHaveBeenCalledWith(
      path.join(preSwapStagingDir, "CatCut.exe"),
      ["--catcut-verify-ota"],
      expect.objectContaining({ cwd: preSwapStagingDir, windowsHide: true, stdio: "ignore" }),
    );
    expect(packaged.updater.readState()).toMatchObject({
      activeVersion: "1.2.1",
      previousStableVersion: "1.0.3",
      verified: false,
      bootAttempts: 0,
    });
    expect(pSent.some((event) => (event.payload as { status?: string }).status === "checking_compat")).toBe(
      true,
    );

    vi.useFakeTimers();
    try {
      packaged.updater.relaunchApp();
      expect(probeSpawn).toHaveBeenLastCalledWith(
        "explorer.exe",
        [path.join(stagedDir, "CatCut.exe")],
        expect.objectContaining({ detached: true, windowsHide: true }),
      );
      vi.advanceTimersByTime(180);
      expect(packagedApp.quit).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("follows relaunchApp fallback order: installer -> stub CatCut.exe -> pendingOtaExePath -> app.relaunch", async () => {
    const installerBytes = Buffer.from("setup-exe-contents");
    const { url } = await startServer((req, res) => {
      if (req.url?.startsWith("/version.json")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            version: "1.3.0",
            type: "full",
            fullInstallerUrl: `${url}/setup.exe`,
            bundleSize: installerBytes.length,
            installerSha256: sha256Hex(installerBytes),
          }),
        );
        return;
      }
      res.writeHead(200, { "Content-Length": String(installerBytes.length) });
      res.end(installerBytes);
    });

    vi.useFakeTimers();
    try {
      // 1. Installer priority over stub CatCut.exe.
      const spawn1 = vi.fn(() => createFakeChild());
      const app1 = createMockApp(false);
      const { win: win1 } = createMockWindow();
      const f1 = createUpdaterFixture({
        env: { CATCUT_UPDATE_URL: `${url}/version.json` },
        spawn: spawn1 as unknown as HotUpdaterOptions["spawn"],
        electronApp: app1,
        getAllWindows: () => [win1],
      });
      writeFileSync(path.join(f1.updater.getAppsDir(), "CatCut.exe"), "stub");
      await f1.updater.checkForUpdates("1.0.3");
      expect((await f1.updater.performHotUpdate(win1, "1.0.3")).success).toBe(true);
      const expectedInstaller = path.join(f1.updater.getUserDataDir(), "updates", "CatCut-Setup-1.3.0.exe");
      const staleInstaller = path.join(f1.updater.getUserDataDir(), "updates", "CatCut-Setup-0.9.0.exe");
      writeFileSync(staleInstaller, "stale");
      f1.updater.cleanupOldInstallerDownloads();
      expect(existsSync(expectedInstaller)).toBe(true);
      expect(existsSync(staleInstaller)).toBe(false);

      f1.updater.relaunchApp();
      expect(app1.releaseSingleInstanceLock).toHaveBeenCalledTimes(1);
      expect(spawn1).toHaveBeenCalledWith(
        "explorer.exe",
        [expectedInstaller],
        expect.objectContaining({ detached: true, windowsHide: true }),
      );
      expect(win1.hide).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(180);
      expect(app1.quit).toHaveBeenCalledTimes(1);

      // 2. Stub Apps/CatCut.exe fallback when no pending installer exists.
      const spawn2 = vi.fn(() => createFakeChild());
      const app2 = createMockApp(false);
      const f2 = createUpdaterFixture({
        spawn: spawn2 as unknown as HotUpdaterOptions["spawn"],
        electronApp: app2,
        getAllWindows: () => [],
      });
      const stubPath = path.join(f2.updater.getAppsDir(), "CatCut.exe");
      writeFileSync(stubPath, "stub");
      f2.updater.relaunchApp();
      expect(spawn2).toHaveBeenCalledWith(
        "explorer.exe",
        [stubPath],
        expect.objectContaining({ detached: true, windowsHide: true }),
      );

      // 3. Final fallback: electronApp.relaunch() + exit(0).
      const app3 = createMockApp(false);
      const f3 = createUpdaterFixture({
        electronApp: app3,
        getAllWindows: () => [],
      });
      f3.updater.relaunchApp();
      expect(app3.relaunch).toHaveBeenCalledTimes(1);
      expect(app3.exit).toHaveBeenCalledWith(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("rolls back after 2 failed boots in unpackaged and packaged modes and cleans up after markBootVerified", () => {
    // Unpackaged rollback to valid previousStableVersion.
    const u = createUpdaterFixture({ factoryVersion: "1.0.3", isPackaged: false });
    const prevDir = path.join(u.updater.getAppsDir(), "1.1.0", "dist");
    const badDir = path.join(u.updater.getAppsDir(), "1.2.0", "dist");
    mkdirSync(prevDir, { recursive: true });
    mkdirSync(badDir, { recursive: true });
    writeFileSync(path.join(prevDir, "index.html"), "<html>1.1.0</html>", "utf-8");
    writeFileSync(path.join(badDir, "index.html"), "<html>1.2.0</html>", "utf-8");
    u.updater.writeState({
      activeVersion: "1.2.0",
      previousStableVersion: "1.1.0",
      verified: false,
      bootAttempts: 0,
    });

    expect(u.updater.resolveActiveDistDir()).toEqual({ distDir: badDir, currentVersion: "1.2.0" });
    expect(u.updater.readState().bootAttempts).toBe(1);
    expect(u.updater.resolveActiveDistDir()).toEqual({ distDir: badDir, currentVersion: "1.2.0" });
    expect(u.updater.readState().bootAttempts).toBe(2);
    expect(u.updater.resolveActiveDistDir()).toEqual({ distDir: prevDir, currentVersion: "1.1.0" });
    expect(existsSync(path.join(u.updater.getAppsDir(), "1.2.0"))).toBe(false);
    expect(u.updater.readState()).toMatchObject({
      activeVersion: "1.1.0",
      previousStableVersion: null,
      verified: true,
      bootAttempts: 0,
    });

    // Packaged rollback spawns stub launcher (if present) or previous exe and exits(0).
    const spawnMock = vi.fn(() => createFakeChild());
    const appMock = createMockApp(true);
    const p = createUpdaterFixture({
      factoryVersion: "1.2.0",
      isPackaged: true,
      spawn: spawnMock as unknown as HotUpdaterOptions["spawn"],
      electronApp: appMock,
      argv: ["CatCut.exe", "--restarted"],
    });
    const prevExe = path.join(p.updater.getAppsDir(), "1.1.0", "CatCut.exe");
    const stubExe = path.join(p.updater.getAppsDir(), "CatCut.exe");
    mkdirSync(path.dirname(prevExe), { recursive: true });
    writeFileSync(prevExe, "prev-exe");
    writeFileSync(stubExe, "stub-exe");
    p.updater.writeState({
      activeVersion: "1.2.0",
      previousStableVersion: "1.1.0",
      verified: false,
      bootAttempts: 0,
    });

    expect(p.updater.verifyPackagedBootState()).toBe(true);
    expect(p.updater.readState().bootAttempts).toBe(1);
    expect(p.updater.verifyPackagedBootState()).toBe(true);
    expect(p.updater.readState().bootAttempts).toBe(2);
    expect(p.updater.verifyPackagedBootState()).toBe(false);
    expect(spawnMock).toHaveBeenCalledWith(
      stubExe,
      ["--restarted"],
      expect.objectContaining({ detached: true, cwd: path.dirname(stubExe) }),
    );
    expect(appMock.exit).toHaveBeenCalledWith(0);
    expect(p.updater.readState()).toMatchObject({
      activeVersion: "1.1.0",
      previousStableVersion: null,
      verified: true,
      bootAttempts: 0,
    });

    // markBootVerified marks stable and cleans old releases + old installer downloads after delay.
    vi.useFakeTimers();
    try {
      const c = createUpdaterFixture({
        factoryVersion: "1.0.3",
        isPackaged: false,
        cleanupDelayMs: 50,
      });
      const keepDir = path.join(c.updater.getAppsDir(), "1.2.0");
      const oldDir = path.join(c.updater.getAppsDir(), "1.0.0");
      const keepStub = path.join(c.updater.getAppsDir(), "CatCut.exe");
      const updatesDir = path.join(c.updater.getUserDataDir(), "updates");
      mkdirSync(keepDir, { recursive: true });
      mkdirSync(oldDir, { recursive: true });
      mkdirSync(updatesDir, { recursive: true });
      writeFileSync(keepStub, "stub");
      writeFileSync(path.join(updatesDir, "old-setup.exe"), "old");
      c.updater.writeState({
        activeVersion: "1.2.0",
        previousStableVersion: "1.0.0",
        verified: false,
        bootAttempts: 1,
      });

      c.updater.markBootVerified();
      expect(c.updater.readState()).toMatchObject({
        activeVersion: "1.2.0",
        verified: true,
        bootAttempts: 0,
      });
      vi.advanceTimersByTime(50);
      expect(existsSync(keepDir)).toBe(true);
      expect(existsSync(keepStub)).toBe(true);
      expect(existsSync(oldDir)).toBe(false);
      expect(existsSync(path.join(updatesDir, "old-setup.exe"))).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("preserves unknown state.json keys and lastCheckedAt on rollback and ignores non-semver activeVersion", () => {
    const u = createUpdaterFixture({ factoryVersion: "1.0.3", isPackaged: false });
    const badRelease = path.join(u.updater.getAppsDir(), "1.2.0");
    mkdirSync(badRelease, { recursive: true });
    writeFileSync(path.join(badRelease, "index.html"), "<html>bad</html>");
    const lastCheckedAt = "2026-12-23T12:00:00.000Z";
    writeFileSync(
      path.join(u.updater.getUserDataDir(), "state.json"),
      JSON.stringify({
        activeVersion: "1.2.0",
        previousStableVersion: null,
        verified: false,
        bootAttempts: 2,
        lastCheckedAt,
        futureField: "keep-me",
      }),
      "utf-8",
    );

    const resolved = u.updater.resolveActiveDistDir();
    expect(resolved.currentVersion).toBe("1.0.3");
    expect(existsSync(badRelease)).toBe(false);
    expect(u.updater.readState()).toMatchObject({
      activeVersion: null,
      verified: true,
      bootAttempts: 0,
      lastCheckedAt,
      futureField: "keep-me",
    });

    // Tampered non-semver activeVersion must be ignored (no path traversal or deletion).
    const outsideDir = path.join(u.updater.getAppsDir(), "..", "keep-safe");
    mkdirSync(outsideDir, { recursive: true });
    writeFileSync(path.join(outsideDir, "index.html"), "<html>outside</html>");
    u.updater.writeState({
      activeVersion: "2.0.0/../../keep-safe",
      previousStableVersion: null,
      verified: false,
      bootAttempts: 2,
    });
    expect(u.updater.resolveActiveDistDir().currentVersion).toBe("1.0.3");
    expect(existsSync(outsideDir)).toBe(true);
  });

  it("sends x-catcut-session only for local test backend origin and separates manifest/download timeouts", async () => {
    const payload = Buffer.from("demo-ota-zip");
    const seenHeaders: Array<{ path: string; session: string | undefined }> = [];
    const { port, url } = await startServer((req, res) => {
      const reqPath = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
      seenHeaders.push({
        path: reqPath,
        session: req.headers["x-catcut-session"] as string | undefined,
      });
      if (req.headers["x-catcut-session"] !== "local-secret") {
        res.writeHead(403, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Forbidden" }));
        return;
      }
      if (reqPath === "/api/update/manifest") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            version: "1.4.0",
            bundleUrl: "/api/update/download-demo",
            bundleSize: payload.length,
            sha256: "demo",
          }),
        );
        return;
      }
      if (reqPath === "/api/update/download-demo") {
        res.writeHead(200, { "Content-Length": String(payload.length) });
        res.end(payload);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const recordedTimeouts: { manifest?: number; download?: number } = {};
    const { updater } = createUpdaterFixture({
      isPackaged: false,
      sessionToken: "local-secret",
      fetchTimeoutMs: 4500,
      downloadTimeoutMs: 45_000,
      env: { CATCUT_LOCAL_TEST_UPDATE: "1" },
      fetchManifest: (requestUrl, opts) => {
        recordedTimeouts.manifest = opts?.timeoutMs;
        return fetchManifestJson(requestUrl, opts);
      },
      downloadFile: async (downloadUrl, destPath, expectedSize, onProgress, opts) => {
        recordedTimeouts.download = opts?.timeoutMs;
        return downloadAndHashFile(downloadUrl, destPath, expectedSize, onProgress, opts);
      },
      execFile: async (_file, args) => {
        if (args[0] === "-tf") return { stdout: "dist/index.html\n" };
        const staging = args[args.indexOf("-C") + 1];
        mkdirSync(path.join(staging, "dist"), { recursive: true });
        writeFileSync(path.join(staging, "dist", "index.html"), "<html>demo</html>");
        return { stdout: "" };
      },
    });

    const check = await updater.checkForUpdates("1.0.3", port);
    expect(check.hasUpdate).toBe(true);
    const update = await updater.performHotUpdate(null, "1.0.3", port);
    expect(update).toEqual({ success: true });
    expect(seenHeaders).toEqual([
      { path: "/api/update/manifest", session: "local-secret" },
      { path: "/api/update/download-demo", session: "local-secret" },
    ]);
    expect(recordedTimeouts).toEqual({ manifest: 4500, download: 45_000 });

    // Non-local origin never receives x-catcut-session.
    const otherOrigin = await startServer((req, res) => {
      seenHeaders.push({
        path: req.url ?? "",
        session: req.headers["x-catcut-session"] as string | undefined,
      });
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ version: "1.0.3" }));
    });
    const otherUpdater = createUpdaterFixture({
      isPackaged: false,
      sessionToken: "local-secret",
      env: { CATCUT_UPDATE_URL: `${otherOrigin.url}/version.json` },
    });
    await otherUpdater.updater.checkForUpdates("1.0.3", port);
    expect(seenHeaders.at(-1)?.session).toBeUndefined();
    expect(url).toBe(`http://127.0.0.1:${port}`);
  });

  it("aborts packaged OTA update before committing state.json when compat probe fails", async () => {
    const workDir = createTempDir("catcut-probe-fail-");
    const packagedSrc = path.join(workDir, "packaged");
    mkdirSync(path.join(packagedSrc, "resources"), { recursive: true });
    writeFileSync(path.join(packagedSrc, "CatCut.exe"), Buffer.alloc(1024 * 1024 + 16, 0x4d));
    writeFileSync(path.join(packagedSrc, "resources", "app.asar"), Buffer.alloc(100 * 1024 + 16, 0x41));
    const packagedZip = createZipArchive(packagedSrc, path.join(workDir, "packaged.zip"));

    const { url } = await startServer((_req, res) => {
      res.writeHead(200, { "Content-Length": String(packagedZip.length) });
      res.end(packagedZip);
    });

    const fixture = createUpdaterFixture({
      isPackaged: true,
      factoryVersion: "1.0.3",
      env: { CATCUT_UPDATE_URL: "https://updates.example.com/version.json" },
      spawn: vi.fn(() => createFakeChild(-2147483645)) as unknown as HotUpdaterOptions["spawn"],
      fetchManifest: async () => ({
        version: "1.2.2",
        bundleUrl: "https://updates.example.com/packaged.zip",
        bundleSize: packagedZip.length,
        sha256: sha256Hex(packagedZip),
      }),
      downloadFile: (_u, destPath, expectedSize, onProgress) =>
        downloadAndHashFile(`${url}/packaged.zip`, destPath, expectedSize, onProgress),
    });

    await fixture.updater.checkForUpdates("1.0.3");
    const stateBefore = fixture.updater.readState();
    const result = await fixture.updater.performHotUpdate(null, "1.0.3");

    expect(result.success).toBe(false);
    expect(result.error).toMatch(/Compatibility probe failed \(code=-2147483645/);
    expect(fixture.updater.readState()).toEqual(stateBefore);
    expect(existsSync(path.join(fixture.updater.getAppsDir(), "1.2.2"))).toBe(false);
    expect(existsSync(path.join(fixture.updater.getAppsDir(), "1.2.2_staging"))).toBe(false);
    expect(existsSync(path.join(fixture.updater.getAppsDir(), "ota-1.2.2.zip.tmp"))).toBe(false);
  });

  it("rejects traversal archive listings, oversized manifests, and download size mismatches", async () => {
    const bigManifest = JSON.stringify({ version: "1.0.3", pad: "x".repeat(2048) });
    const shortPayload = Buffer.from("short");
    const { url } = await startServer((req, res) => {
      if (req.url === "/big.json") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(bigManifest);
        return;
      }
      if (req.url === "/short.bin") {
        res.writeHead(200, { "Content-Length": String(shortPayload.length) });
        res.end(shortPayload);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await expect(fetchManifestJson(`${url}/big.json`, { maxBytes: 512 })).rejects.toThrow(
      /exceeds size limit/,
    );

    const mismatchDest = path.join(createTempDir(), "size-mismatch.bin");
    await expect(
      downloadAndHashFile(`${url}/short.bin`, mismatchDest, shortPayload.length + 10, () => {}),
    ).rejects.toThrow(/Downloaded size mismatch/);
    expect(existsSync(mismatchDest)).toBe(false);

    const execFile = vi.fn(async (_file: string, args: readonly string[]) => {
      if (args[0] === "-tf") return { stdout: "dist/index.html\n../../escape.txt\n" };
      throw new Error("tar extract must not run for traversal listing");
    });
    const traversalFixture = createUpdaterFixture({
      isPackaged: false,
      env: { CATCUT_UPDATE_URL: "https://updates.example.com/version.json" },
      fetchManifest: async () => ({
        version: "1.5.0",
        bundleUrl: "https://updates.example.com/ota.zip",
        bundleSize: shortPayload.length,
        sha256: sha256Hex(shortPayload),
      }),
      downloadFile: (_u, destPath, expectedSize, onProgress) =>
        downloadAndHashFile(`${url}/short.bin`, destPath, expectedSize, onProgress),
      execFile,
    });
    await traversalFixture.updater.checkForUpdates("1.0.3");
    const result = await traversalFixture.updater.performHotUpdate(null, "1.0.3");
    expect(result.success).toBe(false);
    expect(result.error).toMatch(/Unsafe archive traversal entry/);
    expect(execFile).toHaveBeenCalledTimes(1);
    expect(execFile).toHaveBeenCalledWith("tar.exe", ["-tf", expect.stringContaining("ota-1.5.0.zip.tmp")]);

    // Symlink/junction entry detected after extract aborts before promoting stagingDir.
    const symlinkExecFile = vi.fn(async (_file: string, args: readonly string[]) => {
      if (args[0] === "-tf") return { stdout: "dist/index.html\nevil-link\n" };
      const staging = args[args.indexOf("-C") + 1];
      mkdirSync(path.join(staging, "dist"), { recursive: true });
      writeFileSync(path.join(staging, "dist", "index.html"), "<html>ok</html>");
      writeFileSync(path.join(staging, "evil-link"), "placeholder");
      return { stdout: "" };
    });
    const nodeFs = await import("node:fs");
    const wrappedOriginalFs = {
      ...nodeFs,
      lstatSync: ((target: Parameters<typeof nodeFs.lstatSync>[0]) => {
        if (String(target).endsWith("evil-link")) {
          return { isSymbolicLink: () => true, isDirectory: () => false };
        }
        return nodeFs.lstatSync(target);
      }) as typeof nodeFs.lstatSync,
    } as typeof nodeFs;
    const symlinkFixture = createUpdaterFixture({
      isPackaged: false,
      originalFs: wrappedOriginalFs,
      env: { CATCUT_UPDATE_URL: "https://updates.example.com/version.json" },
      fetchManifest: async () => ({
        version: "1.6.0",
        bundleUrl: "https://updates.example.com/ota.zip",
        bundleSize: shortPayload.length,
        sha256: sha256Hex(shortPayload),
      }),
      downloadFile: (_u, destPath, expectedSize, onProgress) =>
        downloadAndHashFile(`${url}/short.bin`, destPath, expectedSize, onProgress),
      execFile: symlinkExecFile,
    });
    await symlinkFixture.updater.checkForUpdates("1.0.3");
    const symlinkResult = await symlinkFixture.updater.performHotUpdate(null, "1.0.3");
    expect(symlinkResult.success).toBe(false);
    expect(symlinkResult.error).toMatch(/Unsafe symlink entry/);
    expect(existsSync(path.join(symlinkFixture.updater.getAppsDir(), "1.6.0"))).toBe(false);
  });

  it("hardens server_config.json updateUrl, blocks URL credentials, prevents cross-artifact hash fallback, preserves execDir on OTA extract, and clears stale state after NSIS upgrade", async () => {
    const workDir = createTempDir("catcut-updater-p6-");
    const userDataDir = path.join(workDir, "UserData");
    mkdirSync(userDataDir, { recursive: true });

    // Offline default when neither env nor server_config.json is set.
    expect(resolveUpdateUrl({ userDataDir, isPackaged: true, env: {} })).toBeNull();

    // Reads updateUrl from server_config.json, enforces HTTPS in packaged mode, and rejects URL credentials.
    writeFileSync(
      path.join(userDataDir, "server_config.json"),
      JSON.stringify({ updateUrl: "https://user:pass@updates.example.com/catcut" }),
      "utf-8",
    );
    expect(resolveUpdateUrl({ userDataDir, isPackaged: true, env: {} })).toBeNull();

    writeFileSync(
      path.join(userDataDir, "server_config.json"),
      JSON.stringify({ updateUrl: "http://127.0.0.1:6500/version.json" }),
      "utf-8",
    );
    expect(resolveUpdateUrl({ userDataDir, isPackaged: true, env: {} })).toBeNull();
    expect(resolveUpdateUrl({ userDataDir, isPackaged: false, env: {} })).toBe("http://127.0.0.1:6500/version.json");

    writeFileSync(
      path.join(userDataDir, "server_config.json"),
      JSON.stringify({ updateUrl: "https://updates.example.com/catcut" }),
      "utf-8",
    );
    expect(resolveUpdateUrl({ userDataDir, isPackaged: true, env: {} })).toBe(
      "https://updates.example.com/catcut/version.json",
    );

    // Dual manifest full installer rejects .zip sha256 fallback even when bundleUrl+sha256 exist.
    const exePayload = Buffer.from("setup-binary-payload-data");
    const zipPayload = Buffer.from("ota-zip-payload-data");
    const dualManifest = {
      version: "1.1.0",
      type: "full",
      bundleUrl: "https://updates.example.com/ota.zip",
      bundleSize: zipPayload.length,
      sha256: sha256Hex(zipPayload),
      fullInstallerUrl: "https://updates.example.com/setup.exe",
      installerSize: exePayload.length,
      installerSha256: "",
    };
    const dualFixture = createUpdaterFixture({
      isPackaged: true,
      factoryVersion: "1.0.3",
      env: { CATCUT_UPDATE_URL: "https://updates.example.com/version.json" },
      fetchManifest: async () => dualManifest,
      downloadFile: async (_u, destPath) => {
        writeFileSync(destPath, exePayload);
        return sha256Hex(exePayload);
      },
    });
    await dualFixture.updater.checkForUpdates("1.0.3");
    const dualMismatch = await dualFixture.updater.performHotUpdate(null, "1.0.3");
    expect(dualMismatch.success).toBe(false);
    expect(dualMismatch.error).toMatch(/SHA256 integrity mismatch/);

    // Packaged OTA ZIP extraction never overwrites existing sibling files in execDir via NTFS hardlink.
    const execDir = path.join(workDir, "exec-dir");
    mkdirSync(path.join(execDir, "resources"), { recursive: true });
    writeFileSync(path.join(execDir, "CatCut.exe"), Buffer.alloc(1024 * 1024 + 8, 0x11));
    writeFileSync(path.join(execDir, "shared.dll"), "ORIGINAL_EXEC_DLL");

    const zipSrc = path.join(workDir, "zip-src");
    mkdirSync(path.join(zipSrc, "resources"), { recursive: true });
    writeFileSync(path.join(zipSrc, "CatCut.exe"), Buffer.alloc(1024 * 1024 + 8, 0x22));
    writeFileSync(path.join(zipSrc, "resources", "app.asar"), Buffer.alloc(100 * 1024 + 8, 0x33));
    writeFileSync(path.join(zipSrc, "shared.dll"), "UPDATED_OTA_DLL");
    const otaZipBuf = createZipArchive(zipSrc, path.join(workDir, "ota-safe.zip"));

    const otaFixture = createUpdaterFixture({
      isPackaged: true,
      factoryVersion: "1.0.3",
      execPath: path.join(execDir, "CatCut.exe"),
      env: { CATCUT_UPDATE_URL: "https://updates.example.com/version.json" },
      spawn: (() => createFakeChild()) as unknown as HotUpdaterOptions["spawn"],
      electronApp: createMockApp(true),
      getAllWindows: () => [],
      fetchManifest: async () => ({
        version: "1.2.2",
        bundleUrl: "https://updates.example.com/ota-safe.zip",
        bundleSize: otaZipBuf.length,
        sha256: sha256Hex(otaZipBuf),
      }),
      downloadFile: async (_u, destPath) => {
        writeFileSync(destPath, otaZipBuf);
        return sha256Hex(otaZipBuf);
      },
    });
    await otaFixture.updater.checkForUpdates("1.0.3");
    const otaRes = await otaFixture.updater.performHotUpdate(null, "1.0.3");
    expect(otaRes).toEqual({ success: true });
    expect(readFileSync(path.join(execDir, "shared.dll"), "utf-8")).toBe("ORIGINAL_EXEC_DLL");
    expect(readFileSync(path.join(otaFixture.updater.getAppsDir(), "1.2.2", "shared.dll"), "utf-8")).toBe(
      "UPDATED_OTA_DLL",
    );

    // Stale state.json from an older baseFactoryVersion clears cleanly on NSIS upgrade without rollback.
    const upgradedFixture = createUpdaterFixture({
      isPackaged: true,
      factoryVersion: "1.0.4",
    });
    upgradedFixture.updater.writeState({
      activeVersion: "1.0.3-hotfix1",
      previousStableVersion: "1.0.3",
      baseFactoryVersion: "1.0.3",
      verified: false,
      bootAttempts: 5,
    });
    expect(upgradedFixture.updater.verifyPackagedBootState()).toBe(true);
    expect(upgradedFixture.updater.readState()).toMatchObject({
      activeVersion: "1.0.4",
      previousStableVersion: null,
      baseFactoryVersion: "1.0.4",
      verified: true,
      bootAttempts: 0,
    });

    // Same-version NSIS install (1.0.4) over an existing 1.0.4 OTA (baseFactoryVersion 1.0.3) also resets stale state.
    upgradedFixture.updater.writeState({
      activeVersion: "1.0.4",
      previousStableVersion: "1.0.3",
      baseFactoryVersion: "1.0.3",
      verified: false,
      bootAttempts: 2,
    });
    expect(upgradedFixture.updater.verifyPackagedBootState()).toBe(true);
    expect(upgradedFixture.updater.readState()).toMatchObject({
      activeVersion: "1.0.4",
      previousStableVersion: null,
      baseFactoryVersion: "1.0.4",
      verified: true,
      bootAttempts: 0,
    });
  });
});
