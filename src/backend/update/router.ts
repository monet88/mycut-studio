import nodeChildProcess from "node:child_process";
import crypto from "node:crypto";
import nodeFs from "node:fs";
import nodeOs from "node:os";
import path from "node:path";
import express, { type Router } from "express";
import { isSafeToken } from "../../shared/contracts";
import { errorMessage } from "../core/errors";
import { isSymlink, resolveContainedPath, type BackendPaths } from "../core/paths";
import { isAllowedServiceUrl } from "../core/settings";
import { collectAndVerifyExtractedFiles, inspectZipEntries } from "../projects/import-zip";

export interface UpdateRouterDeps {
  paths: BackendPaths;
  env?: NodeJS.ProcessEnv;
  fs?: typeof nodeFs;
  fetch?: typeof globalThis.fetch;
  cwd?: () => string;
  tmpdir?: () => string;
  now?: () => number;
  execFile?: typeof nodeChildProcess.execFile;
  onRelaunch?: () => void;
  timeoutMs?: number;
}

const DISABLED_FLAGS = new Set(["off", "disabled", "false", "0"]);
const SAFE_VERSION_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;
const DEFAULT_UPDATE_TIMEOUT_MS = 5_000;

function computeFileSha256(filePath: string, fsImpl: typeof nodeFs): string {
  return crypto.createHash("sha256").update(fsImpl.readFileSync(filePath)).digest("hex");
}

function normalizeUpdateUrl(raw: unknown): string {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed || DISABLED_FLAGS.has(trimmed.toLowerCase())) return "";
  return trimmed.replace(/\/+$/, "");
}

export function createUpdateRouter(deps: UpdateRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const fetchFn = deps.fetch ?? globalThis.fetch;
  const getEnv = () => deps.env ?? process.env;
  const getCwd = deps.cwd ?? process.cwd;
  const getTmpdir = deps.tmpdir ?? nodeOs.tmpdir;
  const now = deps.now ?? Date.now;
  const execFileFn = deps.execFile ?? nodeChildProcess.execFile;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_UPDATE_TIMEOUT_MS;
  const jsonParser = express.json({ limit: "1mb" });

  const getConfiguredUpdateUrl = (): string => normalizeUpdateUrl(getEnv().CATCUT_UPDATE_URL);
  const isLocalTestUpdate = (): boolean => getEnv().CATCUT_LOCAL_TEST_UPDATE === "1";

  const buildDemoManifest = () => ({
    version: "1.1.0-demo",
    type: "patch",
    minAppVersion: "1.0.0",
    releaseDate: new Date(now()).toISOString(),
    mandatory: false,
    sha256: "demo",
    bundleSize: 1_048_576,
    bundleUrl: "/api/update/download-demo",
    releaseNotes: [
      "CapCut PC 1:1 Auto-Update mechanism verified",
      "Instant bundle patch & relaunch without rebuilding installer",
      "Clean 3-tier folder structure: Apps, User Data, Videos",
      "Preserved 100% of local projects, cache & settings",
    ],
  });

  const findLocalDemoZip = (): string | null => {
    const otaDir = path.resolve(getCwd(), "release-ota");
    const releaseZip = path.join(otaDir, "catcut-ota-1.1.0.zip");
    const containedRelease = resolveContainedPath(releaseZip, [otaDir], fsImpl);
    if (containedRelease && fsImpl.existsSync(containedRelease) && !isSymlink(containedRelease, fsImpl)) {
      if (fsImpl.statSync(containedRelease).size > 1_000) return containedRelease;
    }
    const tmpDir = path.resolve(getTmpdir());
    const tmpZip = path.join(tmpDir, "catcut-demo-ota.zip");
    const containedTmp = resolveContainedPath(tmpZip, [tmpDir], fsImpl);
    if (containedTmp && fsImpl.existsSync(containedTmp) && !isSymlink(containedTmp, fsImpl)) {
      if (fsImpl.statSync(containedTmp).size > 0) return containedTmp;
    }
    return null;
  };

  router.get("/api/update/manifest", async (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
    if (isLocalTestUpdate()) {
      res.json(buildDemoManifest());
      return;
    }
    const updateUrl = getConfiguredUpdateUrl();
    // ADR 0009: offline default when CATCUT_UPDATE_URL is unset/disabled.
    if (!updateUrl) {
      res.status(404).json({ ok: false, message: "Update checks are disabled (CATCUT_UPDATE_URL is not configured)." });
      return;
    }
    if (!isAllowedServiceUrl(updateUrl)) {
      res.status(400).json({ ok: false, message: "Invalid CATCUT_UPDATE_URL configuration." });
      return;
    }
    const manifestUrl = updateUrl.endsWith(".json") ? updateUrl : `${updateUrl}/version.json`;
    try {
      const response = await fetchFn(manifestUrl, {
        signal: AbortSignal.timeout(timeoutMs),
        redirect: "error",
        headers: { "Cache-Control": "no-cache" },
      });
      if (!response.ok) {
        res.status(404).json({ ok: false, message: "No version manifest found." });
        return;
      }
      const data = (await response.json()) as Record<string, unknown>;
      if (!data || typeof data.version !== "string" || !data.version.trim()) {
        res.status(404).json({ ok: false, message: "No version manifest found." });
        return;
      }
      res.json({ ...data, _source: "configured" });
    } catch {
      res.status(404).json({ ok: false, message: "No version manifest found." });
    }
  });

  router.get("/api/update/download-demo", (_req, res) => {
    if (!isLocalTestUpdate()) {
      res.status(404).json({ error: "Demo update package not available" });
      return;
    }
    const zipPath = findLocalDemoZip();
    if (!zipPath) {
      res.status(404).json({ error: "Demo update package not available" });
      return;
    }
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="catcut-ota-demo.zip"');
    const stream = fsImpl.createReadStream(zipPath);
    stream.once("error", () => {
      if (!res.headersSent) {
        res.status(500).json({ error: "Failed to read demo update package" });
      } else {
        res.destroy();
      }
    });
    res.once("close", () => {
      if (!stream.destroyed) stream.destroy();
    });
    stream.pipe(res);
  });

  router.post("/api/update/install", jsonParser, async (req, res) => {
    const version = String((req.body as { version?: unknown } | undefined)?.version ?? "1.1.0").trim();
    if (!SAFE_VERSION_RE.test(version) || !isSafeToken(version)) {
      res.status(400).json({ success: false, error: "Invalid version" });
      return;
    }
    if (!isLocalTestUpdate() && !getConfiguredUpdateUrl()) {
      res.status(400).json({ success: false, error: "Updates are disabled (CATCUT_UPDATE_URL is not configured)." });
      return;
    }
    if (!isLocalTestUpdate()) {
      res.status(403).json({
        success: false,
        error: "Local update package installation is restricted to local test mode; use the verified hot updater.",
      });
      return;
    }
    const rawSha256 = (req.body as { sha256?: unknown } | undefined)?.sha256;
    const expectedSha256 = typeof rawSha256 === "string" ? rawSha256.trim().toLowerCase() : "";
    if (!SHA256_HEX_RE.test(expectedSha256)) {
      res.status(400).json({ success: false, error: "Valid sha256 digest is required to install an update package." });
      return;
    }

    let stagingDir: string | null = null;
    let promoted = false;
    try {
      const appParentDir = path.dirname(deps.paths.appDataDir);
      const appsDir = path.join(appParentDir, "Apps");
      if (isSymlink(appsDir, fsImpl) || !resolveContainedPath(appsDir, [appParentDir], fsImpl)) {
        res.status(403).json({ success: false, error: "Invalid update destination" });
        return;
      }
      stagingDir = resolveContainedPath(path.join(appsDir, `${version}_staging`), [appsDir], fsImpl);
      const targetDir = resolveContainedPath(path.join(appsDir, version), [appsDir], fsImpl);
      if (!stagingDir || !targetDir || isSymlink(stagingDir, fsImpl) || isSymlink(targetDir, fsImpl)) {
        stagingDir = null;
        res.status(403).json({ success: false, error: "Invalid update destination" });
        return;
      }
      const otaDir = path.resolve(getCwd(), "release-ota");
      const versionedZip = resolveContainedPath(path.join(otaDir, `catcut-ota-${version}.zip`), [otaDir], fsImpl);
      const zipCandidate =
        versionedZip && fsImpl.existsSync(versionedZip) && !isSymlink(versionedZip, fsImpl)
          ? versionedZip
          : findLocalDemoZip();
      if (!zipCandidate || !fsImpl.existsSync(zipCandidate) || isSymlink(zipCandidate, fsImpl)) {
        stagingDir = null;
        res.status(404).json({ success: false, error: "Update package not found" });
        return;
      }

      const actualSha256 = computeFileSha256(zipCandidate, fsImpl);
      const expectedBuf = Buffer.from(expectedSha256, "hex");
      const actualBuf = Buffer.from(actualSha256, "hex");
      if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
        stagingDir = null;
        res.status(400).json({ success: false, error: "Update package SHA-256 verification failed" });
        return;
      }

      await inspectZipEntries(zipCandidate, { execFile: execFileFn, platform: process.platform });

      fsImpl.mkdirSync(appsDir, { recursive: true });
      fsImpl.rmSync(stagingDir, { recursive: true, force: true });
      fsImpl.mkdirSync(stagingDir, { recursive: true });
      const tarBin = process.platform === "win32" ? "tar.exe" : "tar";
      await new Promise<void>((resolve, reject) => {
        execFileFn(
          tarBin,
          ["-xf", zipCandidate, "-C", stagingDir!],
          { windowsHide: true, timeout: 60_000, maxBuffer: 32 * 1024 * 1024 },
          (err) => {
            if (err) reject(err);
            else resolve();
          },
        );
      });
      collectAndVerifyExtractedFiles(stagingDir, fsImpl);
      const indexPath = path.join(stagingDir, "index.html");
      if (!fsImpl.existsSync(indexPath) || isSymlink(indexPath, fsImpl)) {
        throw new Error("Extracted bundle is missing index.html");
      }
      fsImpl.rmSync(targetDir, { recursive: true, force: true });
      fsImpl.renameSync(stagingDir, targetDir);
      promoted = true;

      const statePath = path.join(deps.paths.appDataDir, "state.json");
      let previousStableVersion: string | null = null;
      try {
        if (fsImpl.existsSync(statePath) && !isSymlink(statePath, fsImpl)) {
          const parsed = JSON.parse(fsImpl.readFileSync(statePath, "utf-8")) as {
            verified?: boolean;
            activeVersion?: string;
          };
          if (parsed.verified && parsed.activeVersion) previousStableVersion = parsed.activeVersion;
        }
      } catch {
        // Ignore unreadable state file.
      }
      if (isSymlink(statePath, fsImpl)) {
        throw new Error("Invalid update state destination");
      }
      fsImpl.mkdirSync(deps.paths.appDataDir, { recursive: true });
      fsImpl.writeFileSync(
        statePath,
        JSON.stringify(
          {
            activeVersion: version,
            previousStableVersion,
            verified: false,
            bootAttempts: 0,
            lastCheckedAt: new Date(now()).toISOString(),
          },
          null,
          2,
        ),
        "utf-8",
      );
      res.json({ success: true, version });
    } catch (err) {
      if (stagingDir && !promoted) {
        try {
          fsImpl.rmSync(stagingDir, { recursive: true, force: true });
        } catch {
          // Best-effort cleanup of unpromoted staging directory.
        }
      }
      res.status(500).json({ success: false, error: errorMessage(err, "Failed to install update") });
    }
  });

  router.post("/api/update/relaunch", jsonParser, (_req, res) => {
    if (!isLocalTestUpdate() && !getConfiguredUpdateUrl()) {
      res.status(400).json({ success: false, error: "Relaunch via backend update route is disabled." });
      return;
    }
    if (!deps.onRelaunch) {
      res.status(501).json({ error: "Update relaunch handler not configured" });
      return;
    }
    res.json({ success: true, message: "Relaunching into new version..." });
    deps.onRelaunch();
  });

  return router;
}
