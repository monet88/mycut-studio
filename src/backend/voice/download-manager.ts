import { spawn as nodeSpawn } from "node:child_process";
import crypto from "node:crypto";
import nodeFs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { R2CatalogService } from "../catalog/r2";
import type { SealedCatalogLoader } from "../catalog/sealed";
import { errorMessage } from "../core/errors";
import { isSymlink, resolveContainedPath, type BackendPaths } from "../core/paths";
import { isAllowedServiceUrl } from "../core/settings";
import { getPinnedManifestAsset, isValidSha256Hex } from "../platform/native-manifest";
import { createCancelledError, spawnWithAbort } from "../platform/stt-runner";

export type VoiceModelId = "vieneu" | "audio8";

export interface VoiceStudioModelDef {
  id: VoiceModelId;
  name: string;
  settingsKey: "vieneuTtsEnabled" | "audio8TtsEnabled";
  languageSummary: string;
  supportsClone: boolean;
  dirs: readonly string[];
  sizeLabel: string;
  fallbackVoiceCount: number;
  downloadUrl: string;
}

const DEFAULT_VIENEU = getPinnedManifestAsset("vieneu");
const DEFAULT_AUDIO8 = getPinnedManifestAsset("audio8");

export const VOICE_STUDIO_MODELS: readonly VoiceStudioModelDef[] = [
  {
    id: "vieneu",
    name: "VieNeu TTS",
    settingsKey: "vieneuTtsEnabled",
    languageSummary: "Natural Vietnamese",
    supportsClone: true,
    dirs: ["vieneu-tts-v3-turbo", "moss-audio-tokenizer-nano-onnx"],
    sizeLabel: "~525 MB",
    fallbackVoiceCount: 730,
    downloadUrl:
      DEFAULT_VIENEU?.url ?? "https://github.com/datnvpnp/catcut-models/releases/download/v1.0.0/vieneu-tts-v3-turbo.zip",
  },
  {
    id: "audio8",
    name: "Audio8 TTS",
    settingsKey: "audio8TtsEnabled",
    languageSummary: "English & 11 langs",
    supportsClone: true,
    dirs: ["audio8-tts-0.6b-int4"],
    sizeLabel: "~895 MB",
    fallbackVoiceCount: 2867,
    downloadUrl:
      DEFAULT_AUDIO8?.url ?? "https://github.com/datnvpnp/catcut-models/releases/download/v1.0.0/audio8-tts-0.6b-int4.zip",
  },
];

export interface ModelDownloadState {
  state: "idle" | "downloading" | "extracting" | "error";
  progress: number;
  error?: string;
}

export interface ModelStatusPayload {
  models: Record<string, Record<string, unknown>>;
  modelsList: Array<Record<string, unknown>>;
  edgeVoiceCount: number;
}

export interface PinnedModelChecksum {
  url?: string;
  size?: number;
  sha256?: string;
}

export interface ModelDownloadManagerDeps {
  paths: Pick<BackendPaths, "appDataDir" | "modelsDir" | "resourcesDir">;
  sealedCatalog: Pick<SealedCatalogLoader, "getVoices">;
  r2Catalog: Pick<R2CatalogService, "isConfigured" | "loadCatalog">;
  pinnedAssets?: Partial<Record<VoiceModelId, PinnedModelChecksum>>;
  fetch?: typeof globalThis.fetch;
  fs?: typeof nodeFs;
  spawnFn?: typeof nodeSpawn;
  platform?: NodeJS.Platform;
}

export interface StartDownloadResult {
  ok: boolean;
  statusCode: number;
  body: Record<string, unknown>;
}

export interface ModelDownloadManager {
  getModelDef(engineId: string): VoiceStudioModelDef | undefined;
  isModelInstalled(dirs: readonly string[]): boolean;
  getStatus(): ModelStatusPayload;
  startDownload(engineId: string): Promise<StartDownloadResult>;
  cancelDownload(engineId: string): void;
  deleteModel(engineId: string): { ok: boolean; error?: string };
  dispose(): void;
}

function hasModelDirs(
  dirs: readonly string[],
  modelRoots: Array<{ dir: string; allowedRoot: string }>,
  fsImpl: typeof nodeFs,
): boolean {
  for (const root of modelRoots) {
    if (!fsImpl.existsSync(root.dir) || isSymlink(root.dir, fsImpl)) continue;
    const allPresent = dirs.every((subDir) => {
      const target = resolveContainedPath(path.join(root.dir, subDir), [root.allowedRoot], fsImpl);
      if (!target || !fsImpl.existsSync(target) || isSymlink(target, fsImpl)) return false;
      try {
        return fsImpl.statSync(target).isDirectory() && fsImpl.readdirSync(target).length > 0;
      } catch {
        return false;
      }
    });
    if (allPresent) return true;
  }
  return false;
}

function verifyExtractedTreeContainment(stagingDir: string, fsImpl: typeof nodeFs): void {
  const walk = (dir: string): void => {
    for (const entry of fsImpl.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (isSymlink(fullPath, fsImpl) || !resolveContainedPath(fullPath, [stagingDir], fsImpl)) {
        throw new Error(`Unsafe archive entry detected: ${entry.name}`);
      }
      if (entry.isDirectory()) {
        walk(fullPath);
      }
    }
  };
  walk(stagingDir);
}

export function createModelDownloadManager(deps: ModelDownloadManagerDeps): ModelDownloadManager {
  const fsImpl = deps.fs ?? nodeFs;
  const fetchFn = deps.fetch ?? globalThis.fetch;
  const spawnFn = deps.spawnFn ?? nodeSpawn;
  const platform = deps.platform ?? process.platform;

  const progressMap = new Map<string, ModelDownloadState>();
  const activeControllers = new Map<string, AbortController>();
  const activeTasks = new Set<Promise<void>>();
  let disposed = false;

  const getModelRoots = (): Array<{ dir: string; allowedRoot: string }> => [
    { dir: deps.paths.modelsDir, allowedRoot: deps.paths.appDataDir },
    { dir: path.join(deps.paths.resourcesDir, "models"), allowedRoot: deps.paths.resourcesDir },
  ];

  const countVoicesByEngine = (): Record<string, number> => {
    const counts: Record<string, number> = {};
    for (const voice of deps.sealedCatalog.getVoices()) {
      const engineId = String(voice?.engineId ?? "").trim();
      if (engineId) counts[engineId] = (counts[engineId] ?? 0) + 1;
    }
    return counts;
  };

  const getModelDef = (engineId: string): VoiceStudioModelDef | undefined =>
    VOICE_STUDIO_MODELS.find((m) => m.id === engineId);

  const isModelInstalled = (dirs: readonly string[]): boolean => hasModelDirs(dirs, getModelRoots(), fsImpl);

  const getStatus = (): ModelStatusPayload => {
    const counts = countVoicesByEngine();
    const modelRoots = getModelRoots();
    const models: Record<string, Record<string, unknown>> = {};
    const modelsList: Array<Record<string, unknown>> = [];

    for (const def of VOICE_STUDIO_MODELS) {
      const state = progressMap.get(def.id) ?? { state: "idle", progress: 0 };
      const entry: Record<string, unknown> = {
        ...state,
        id: def.id,
        name: def.name,
        settingsKey: def.settingsKey,
        languageSummary: def.languageSummary,
        supportsClone: def.supportsClone,
        voiceCount: counts[def.id] || def.fallbackVoiceCount,
        downloaded: hasModelDirs(def.dirs, modelRoots, fsImpl),
        sizeLabel: def.sizeLabel,
      };
      models[def.id] = entry;
      modelsList.push(entry);
    }

    return { models, modelsList, edgeVoiceCount: counts.edge_tts || 41 };
  };

  const assertArchiveEntriesSafe = async (zipPath: string, signal: AbortSignal): Promise<void> => {
    let listing = "";
    if (platform === "win32") {
      try {
        const res = await spawnWithAbort("tar.exe", ["-tf", zipPath], { signal, spawnFn, timeoutMs: 60_000 });
        listing = res.stdout;
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") throw err;
        const res = await spawnWithAbort(
          "powershell.exe",
          [
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "Add-Type -AssemblyName System.IO.Compression.FileSystem; $z = [System.IO.Compression.ZipFile]::OpenRead($env:CATCUT_ZIP); try { $z.Entries | ForEach-Object { $_.FullName } } finally { $z.Dispose() }",
          ],
          { env: { ...process.env, CATCUT_ZIP: zipPath }, signal, spawnFn, timeoutMs: 60_000 },
        );
        listing = res.stdout;
      }
    } else {
      const res = await spawnWithAbort("unzip", ["-Z1", zipPath], { signal, spawnFn, timeoutMs: 60_000 });
      listing = res.stdout;
    }

    for (const rawLine of listing.split(/\r?\n/)) {
      const entry = rawLine.trim();
      if (!entry) continue;
      if (
        entry.includes("\0") ||
        entry.startsWith("/") ||
        entry.startsWith("\\") ||
        /^[A-Za-z]:/.test(entry) ||
        entry.split(/[\\/]+/).includes("..")
      ) {
        throw new Error(`Unsafe archive entry detected: ${entry}`);
      }
    }
  };

  const extractArchive = async (zipPath: string, stagingDir: string, signal: AbortSignal): Promise<void> => {
    await assertArchiveEntriesSafe(zipPath, signal);
    if (platform === "win32") {
      try {
        await spawnWithAbort("tar.exe", ["-xf", zipPath, "-C", stagingDir], { signal, spawnFn, timeoutMs: 300_000 });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === "AbortError") throw err;
        fsImpl.rmSync(stagingDir, { recursive: true, force: true });
        fsImpl.mkdirSync(stagingDir, { recursive: true });
        await spawnWithAbort(
          "powershell.exe",
          [
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "$ProgressPreference = 'SilentlyContinue'; Expand-Archive -LiteralPath $env:CATCUT_ZIP -DestinationPath $env:CATCUT_DEST -Force",
          ],
          {
            env: { ...process.env, CATCUT_ZIP: zipPath, CATCUT_DEST: stagingDir },
            signal,
            spawnFn,
            timeoutMs: 300_000,
          },
        );
        return;
      }
    }
    await spawnWithAbort("unzip", ["-o", zipPath, "-d", stagingDir], { signal, spawnFn, timeoutMs: 300_000 });
  };

  const startDownload = async (rawEngineId: string): Promise<StartDownloadResult> => {
    const engineId = String(rawEngineId || "").trim();
    const def = getModelDef(engineId);
    if (!def) {
      return { ok: false, statusCode: 400, body: { success: false, error: "Unsupported model ID." } };
    }
    if (disposed) {
      return { ok: false, statusCode: 503, body: { success: false, error: "Download manager is disposed." } };
    }

    const current = progressMap.get(engineId);
    if (activeControllers.has(engineId) || current?.state === "downloading" || current?.state === "extracting") {
      return { ok: true, statusCode: 200, body: { success: true, alreadyInProgress: true } };
    }

    const controller = new AbortController();
    activeControllers.set(engineId, controller);
    progressMap.set(engineId, { state: "downloading", progress: 0 });
    const isOwner = (): boolean =>
      !disposed && activeControllers.get(engineId) === controller && !controller.signal.aborted;

    const pinnedOverride = deps.pinnedAssets?.[def.id];
    const manifestEntry = getPinnedManifestAsset(def.id);
    const expectedSize = pinnedOverride?.size ?? manifestEntry?.size ?? 0;
    const expectedSha256 = (pinnedOverride?.sha256 ?? manifestEntry?.sha256 ?? "").trim().toLowerCase();

    let downloadUrl = pinnedOverride?.url ?? manifestEntry?.url ?? def.downloadUrl;
    let source = "fallback";
    try {
      if (!pinnedOverride?.url && deps.r2Catalog.isConfigured()) {
        const catalog = await deps.r2Catalog.loadCatalog<{
          models?: Record<string, { downloadUrl?: unknown; sha256?: unknown }>;
        }>("models", { models: {} });
        const r2Entry = catalog.data?.models?.[engineId];
        const r2Url = String(r2Entry?.downloadUrl ?? "").trim();
        const r2Sha = typeof r2Entry?.sha256 === "string" ? r2Entry.sha256.trim().toLowerCase() : "";
        const shaCompatible = !r2Sha || r2Sha === expectedSha256;
        if (r2Url && isAllowedServiceUrl(r2Url) && shaCompatible) {
          downloadUrl = r2Url;
          source = catalog.source;
        }
      }
    } catch (err) {
      if (activeControllers.get(engineId) === controller) {
        activeControllers.delete(engineId);
        if (!disposed) {
          progressMap.set(engineId, {
            state: "error",
            progress: 0,
            error: errorMessage(err, `Failed to load catalog for ${def.name}`),
          });
        }
      }
      throw err;
    }

    if (!isOwner()) {
      if (activeControllers.get(engineId) === controller) {
        activeControllers.delete(engineId);
      }
      return { ok: true, statusCode: 200, body: { success: true, cancelled: true } };
    }

    if (!downloadUrl) {
      if (activeControllers.get(engineId) === controller) {
        activeControllers.delete(engineId);
        if (!disposed) progressMap.set(engineId, { state: "idle", progress: 0 });
      }
      return {
        ok: false,
        statusCode: 400,
        body: { success: false, error: `Download link for ${def.name} is not configured yet.` },
      };
    }

    if (!isValidSha256Hex(expectedSha256) || expectedSize <= 0) {
      if (activeControllers.get(engineId) === controller) {
        activeControllers.delete(engineId);
        if (!disposed) {
          progressMap.set(engineId, {
            state: "error",
            progress: 0,
            error: `Missing pinned SHA-256 checksum for ${def.name}.`,
          });
        }
      }
      return {
        ok: false,
        statusCode: 500,
        body: { success: false, error: `Missing pinned SHA-256 checksum for ${def.name}.` },
      };
    }

    const runId = crypto.randomUUID();
    const zipPath = path.join(os.tmpdir(), `catcut_${engineId}_${runId}.zip`);
    const modelsDir = deps.paths.modelsDir;
    const stagingDir = path.join(modelsDir, `.staging_${engineId}_${runId}`);

    const task = (async () => {
      try {
        const res = await fetchFn(downloadUrl, { signal: controller.signal });
        if (!res.ok || !res.body) {
          throw new Error(`HTTP ${res.status} while downloading ${def.name}`);
        }
        const totalBytes = Number(res.headers.get("content-length") || 0) || expectedSize;
        let receivedBytes = 0;
        const hash = crypto.createHash("sha256");
        const writer = fsImpl.createWriteStream(zipPath);
        let writerError: Error | null = null;
        writer.on("error", (err) => {
          writerError = err;
        });
        const reader = res.body.getReader();

        try {
          for (;;) {
            if (!isOwner()) throw createCancelledError();
            const { done, value } = await reader.read();
            if (done) break;
            if (writerError) throw writerError;
            if (value) {
              receivedBytes += value.byteLength;
              if (receivedBytes > expectedSize) {
                throw new Error(
                  `Downloaded size exceeded expected limit (${expectedSize} bytes) for ${def.name}.`,
                );
              }
              const chunkBuf = Buffer.from(value);
              hash.update(chunkBuf);
              if (!writer.write(chunkBuf)) {
                await new Promise<void>((resolve, reject) => {
                  const onDrain = () => {
                    writer.off("error", onErr);
                    resolve();
                  };
                  const onErr = (err: Error) => {
                    writer.off("drain", onDrain);
                    reject(err);
                  };
                  writer.once("drain", onDrain);
                  writer.once("error", onErr);
                });
              }
              const pct = totalBytes > 0 ? Math.min(90, Math.round((receivedBytes / totalBytes) * 90)) : 0;
              if (isOwner()) {
                progressMap.set(engineId, { state: "downloading", progress: pct });
              }
            }
          }
          await new Promise<void>((resolve, reject) => {
            if (writerError) {
              reject(writerError);
              return;
            }
            writer.end(() => resolve());
            writer.once("error", reject);
          });
        } catch (err) {
          writer.destroy();
          throw err;
        }

        if (receivedBytes !== expectedSize) {
          throw new Error(
            `Downloaded size mismatch for ${def.name}: expected ${expectedSize} bytes, got ${receivedBytes} bytes.`,
          );
        }
        const actualSha256 = hash.digest("hex").toLowerCase();
        if (actualSha256 !== expectedSha256) {
          throw new Error(
            `SHA-256 mismatch for ${def.name}: expected ${expectedSha256.slice(0, 8)}, got ${actualSha256.slice(0, 8)}.`,
          );
        }

        if (!isOwner()) throw createCancelledError();
        progressMap.set(engineId, { state: "extracting", progress: 92 });
        fsImpl.mkdirSync(modelsDir, { recursive: true });
        for (const entry of fsImpl.readdirSync(modelsDir)) {
          if (entry.startsWith(`.staging_${engineId}_`)) {
            const oldStaging = resolveContainedPath(path.join(modelsDir, entry), [modelsDir], fsImpl);
            if (oldStaging && !isSymlink(oldStaging, fsImpl)) {
              fsImpl.rmSync(oldStaging, { recursive: true, force: true });
            }
          }
        }

        fsImpl.mkdirSync(stagingDir, { recursive: true });
        await extractArchive(zipPath, stagingDir, controller.signal);
        verifyExtractedTreeContainment(stagingDir, fsImpl);
        if (!isOwner()) throw createCancelledError();

        for (const entry of fsImpl.readdirSync(stagingDir)) {
          const srcPath = resolveContainedPath(path.join(stagingDir, entry), [stagingDir], fsImpl);
          const destPath = resolveContainedPath(path.join(modelsDir, entry), [modelsDir], fsImpl);
          if (!srcPath || !destPath || isSymlink(srcPath, fsImpl)) {
            throw new Error(`Unsafe extracted model path: ${entry}`);
          }
          if (fsImpl.existsSync(destPath)) {
            fsImpl.rmSync(destPath, { recursive: true, force: true });
          }
          fsImpl.renameSync(srcPath, destPath);
        }

        if (!disposed && activeControllers.get(engineId) === controller) {
          progressMap.set(engineId, { state: "idle", progress: 100 });
        }
      } catch (err) {
        if (!disposed && activeControllers.get(engineId) === controller) {
          if ((err as { name?: string })?.name === "AbortError" || controller.signal.aborted) {
            progressMap.set(engineId, { state: "idle", progress: 0 });
          } else {
            progressMap.set(engineId, {
              state: "error",
              progress: 0,
              error: errorMessage(err, `Failed to download ${def.name}`),
            });
          }
        }
      } finally {
        if (activeControllers.get(engineId) === controller) {
          activeControllers.delete(engineId);
        }
        if (fsImpl.existsSync(zipPath)) {
          try {
            fsImpl.unlinkSync(zipPath);
          } catch {
            // Ignore temp zip cleanup failure.
          }
        }
        if (fsImpl.existsSync(stagingDir)) {
          try {
            fsImpl.rmSync(stagingDir, { recursive: true, force: true });
          } catch {
            // Ignore temp staging dir cleanup failure.
          }
        }
      }
    })();

    activeTasks.add(task);
    void task.finally(() => activeTasks.delete(task));

    return { ok: true, statusCode: 200, body: { success: true, started: true, source } };
  };

  const cancelDownload = (rawEngineId: string): void => {
    const engineId = String(rawEngineId || "").trim();
    const controller = activeControllers.get(engineId);
    if (controller) {
      controller.abort();
      activeControllers.delete(engineId);
    }
    if (!disposed) {
      progressMap.set(engineId, { state: "idle", progress: 0 });
    }
  };

  const deleteModel = (rawEngineId: string): { ok: boolean; error?: string } => {
    const engineId = String(rawEngineId || "").trim();
    const def = getModelDef(engineId);
    if (!def) {
      return { ok: false, error: "Unsupported model ID." };
    }

    const modelsDir = deps.paths.modelsDir;
    if (fsImpl.existsSync(modelsDir) && !isSymlink(modelsDir, fsImpl)) {
      for (const subDir of def.dirs) {
        const target = resolveContainedPath(path.join(modelsDir, subDir), [deps.paths.appDataDir], fsImpl);
        if (target && !isSymlink(target, fsImpl) && fsImpl.existsSync(target)) {
          fsImpl.rmSync(target, { recursive: true, force: true });
        }
      }
    }

    progressMap.set(engineId, { state: "idle", progress: 0 });
    return { ok: true };
  };

  return {
    getModelDef,
    isModelInstalled,
    getStatus,
    startDownload,
    cancelDownload,
    deleteModel,
    dispose(): void {
      disposed = true;
      for (const controller of activeControllers.values()) {
        controller.abort();
      }
      activeControllers.clear();
      progressMap.clear();
    },
  };
}
