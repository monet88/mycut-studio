import { spawn as nodeSpawn, type ChildProcess, type SpawnOptions } from "node:child_process";
import crypto from "node:crypto";
import { once } from "node:events";
import nodeFs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { R2CatalogService } from "../catalog/r2";
import { isSymlink, resolveContainedPath, type BackendPaths } from "../core/paths";
import { getPinnedManifestAsset } from "./native-manifest";
import type { RuntimeService } from "./runtime";

const STDERR_RING_MAX_CHARS = 8_192;
const PINNED_WHISPER_ASSET = getPinnedManifestAsset("whisper");
const PINNED_WHISPER_FILENAME = PINNED_WHISPER_ASSET?.filename ?? "ggml-small-q5_1.bin";
const LEGACY_WHISPER_FILENAME = "ggml-small.bin";
const WHISPER_MODEL_FILENAMES = [PINNED_WHISPER_FILENAME, LEGACY_WHISPER_FILENAME] as const;
const MIN_WHISPER_MODEL_BYTES = 100 * 1024 * 1024;

const WHISPER_LANG_MAP: Record<string, string> = {
  auto: "auto",
  vi: "vi",
  vietnamese: "vi",
  en: "en",
  english: "en",
  zh: "zh",
  chinese: "zh",
  ja: "ja",
  japanese: "ja",
  ko: "ko",
  korean: "ko",
  fr: "fr",
  french: "fr",
  de: "de",
  german: "de",
  es: "es",
  spanish: "es",
  it: "it",
  italian: "it",
  pt: "pt",
  portuguese: "pt",
  ru: "ru",
  russian: "ru",
  th: "th",
  thai: "th",
  id: "id",
  indonesian: "id",
};

export interface SpawnWithAbortOptions {
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  signal?: AbortSignal;
  spawnFn?: typeof nodeSpawn;
  stdinData?: Buffer | readonly Buffer[];
}

export interface SpawnResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

export function createCancelledError(message = "Aborted"): Error & { isCancelled: boolean } {
  const err = new Error(message) as Error & { isCancelled: boolean };
  err.name = "AbortError";
  err.isCancelled = true;
  return err;
}

export async function killProcessTreeAndWait(
  proc: ChildProcess,
  opts: { timeoutMs?: number; platform?: NodeJS.Platform; spawnFn?: typeof nodeSpawn } = {},
): Promise<void> {
  const platform = opts.platform ?? process.platform;
  const spawnFn = opts.spawnFn ?? nodeSpawn;
  const timeoutMs = opts.timeoutMs ?? 5_000;

  if (proc.exitCode !== null || proc.signalCode !== null) {
    return;
  }

  if (!proc.pid || !Number.isInteger(proc.pid) || proc.pid <= 0) {
    try {
      proc.kill("SIGKILL");
    } catch {
      // Process failed to spawn (e.g., ENOENT) and never obtained a PID.
    }
    proc.stdin?.destroy();
    proc.stdout?.destroy();
    proc.stderr?.destroy();
    return;
  }

  const closePromise = once(proc, "close").catch(() => undefined);

  if (platform === "win32") {
    try {
      const killer = spawnFn("taskkill", ["/T", "/F", "/PID", String(proc.pid)], {
        windowsHide: true,
        stdio: "ignore",
      });
      await Promise.race([
        once(killer, "close").catch(() => undefined),
        new Promise<void>((resolve) => {
          const t = setTimeout(resolve, 2_000);
          t.unref?.();
        }),
      ]);
    } catch {
      try {
        proc.kill("SIGKILL");
      } catch {
        // Process may have already exited.
      }
    }
  } else {
    try {
      process.kill(-proc.pid, "SIGKILL");
    } catch {
      try {
        proc.kill("SIGKILL");
      } catch {
        // Process may have already exited.
      }
    }
  }

  proc.stdin?.destroy();
  proc.stdout?.destroy();
  proc.stderr?.destroy();

  await Promise.race([
    closePromise,
    new Promise<void>((resolve) => {
      const t = setTimeout(resolve, timeoutMs);
      t.unref?.();
    }),
  ]);
}

export async function spawnWithAbort(
  bin: string,
  args: readonly string[],
  options: SpawnWithAbortOptions = {},
): Promise<SpawnResult> {
  const { signal, timeoutMs, cwd, env } = options;
  if (signal?.aborted) {
    throw createCancelledError();
  }

  const spawnFn = options.spawnFn ?? nodeSpawn;
  const hasStdin = options.stdinData !== undefined;
  const spawnOpts: SpawnOptions = {
    cwd,
    env,
    shell: false,
    windowsHide: true,
    stdio: [hasStdin ? "pipe" : "ignore", "pipe", "pipe"],
  };

  const proc = spawnFn(bin, [...args], spawnOpts);
  let stdout = "";
  let stderr = "";
  let timedOut = false;
  let aborted = false;
  let closed = false;
  proc.once("close", () => {
    closed = true;
  });

  const appendRing = (prev: string, chunk: Buffer | string): string => {
    const next = prev + (typeof chunk === "string" ? chunk : chunk.toString("utf8"));
    return next.length > STDERR_RING_MAX_CHARS ? next.slice(-STDERR_RING_MAX_CHARS) : next;
  };

  proc.stdout?.on("data", (chunk: Buffer | string) => {
    stdout = appendRing(stdout, chunk);
  });
  proc.stderr?.on("data", (chunk: Buffer | string) => {
    stderr = appendRing(stderr, chunk);
  });

  let timer: ReturnType<typeof setTimeout> | null = null;
  if (timeoutMs && timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      void killProcessTreeAndWait(proc, { spawnFn });
    }, timeoutMs);
    timer.unref?.();
  }

  const onAbort = () => {
    aborted = true;
    void killProcessTreeAndWait(proc, { spawnFn });
  };
  signal?.addEventListener("abort", onAbort, { once: true });

  if (hasStdin && proc.stdin) {
    const stdin = proc.stdin;
    stdin.on("error", () => {
      // Ignore EPIPE when child exits early.
    });
    const chunks: Buffer[] = Array.isArray(options.stdinData)
      ? [...options.stdinData]
      : [options.stdinData as Buffer];
    const CHUNK_SIZE = 4 * 1024 * 1024;
    let chunkIdx = 0;
    let byteOffset = 0;
    const pumpStdin = () => {
      while (chunkIdx < chunks.length) {
        if (aborted || closed || stdin.destroyed) return;
        const buf = chunks[chunkIdx]!;
        if (buf.length === 0) {
          chunkIdx += 1;
          byteOffset = 0;
          continue;
        }
        const end = Math.min(buf.length, byteOffset + CHUNK_SIZE);
        const slice = byteOffset === 0 && end === buf.length ? buf : buf.subarray(byteOffset, end);
        const ok = stdin.write(slice);
        if (end >= buf.length) {
          chunkIdx += 1;
          byteOffset = 0;
        } else {
          byteOffset = end;
        }
        if (!ok) {
          stdin.once("drain", pumpStdin);
          return;
        }
      }
      stdin.end();
    };
    pumpStdin();
  }

  try {
    const [code] = (await once(proc, "close")) as [number | null];
    if (aborted || signal?.aborted) {
      throw createCancelledError();
    }
    if (timedOut) {
      throw new Error(`${path.basename(bin)} timed out after ${timeoutMs}ms`);
    }
    if (code !== 0) {
      throw new Error(stderr.trim() || `${path.basename(bin)} exited with code ${code}`);
    }
    return { code, stdout, stderr };
  } catch (err) {
    if (!closed) {
      await killProcessTreeAndWait(proc, { spawnFn });
    }
    if (aborted || signal?.aborted) {
      throw createCancelledError();
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

function isInsideAsarArchive(targetPath: string): boolean {
  const normalized = targetPath.replace(/\\/g, "/").toLowerCase();
  return normalized.includes(".asar/") && !normalized.includes(".asar.unpacked/");
}

export function resolveUnpackedScript(
  paths: Pick<BackendPaths, "resourcesDir">,
  relSegments: readonly string[],
  fsImpl: Pick<typeof nodeFs, "existsSync"> = nodeFs,
  cwd = process.cwd(),
): string | null {
  const candidates = [
    path.join(paths.resourcesDir, ...relSegments),
    path.join(cwd, ...relSegments),
    path.join(cwd, "catcut-clone", ...relSegments),
  ];

  const procResources = (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;
  if (procResources) {
    candidates.unshift(path.join(procResources, ...relSegments));
  }

  for (const rawCandidate of candidates) {
    const resolved = path.resolve(rawCandidate);
    const unpacked = resolved.replace(/([\\/])app\.asar([\\/])/i, "$1app.asar.unpacked$2");
    for (const candidate of unpacked !== resolved ? [unpacked, resolved] : [resolved]) {
      if (isInsideAsarArchive(candidate)) continue;
      if (fsImpl.existsSync(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}

export interface SttRunnerDeps {
  paths: Pick<BackendPaths, "appDataDir" | "modelsDir" | "resourcesDir">;
  runtime: Pick<RuntimeService, "getSttBin" | "getUserSttDir" | "getFFmpegBin" | "getSpawnEnv">;
  r2Catalog?: Pick<R2CatalogService, "isConfigured" | "loadCatalog">;
  env?: NodeJS.ProcessEnv;
  fs?: typeof nodeFs;
  fetch?: typeof globalThis.fetch;
  spawnFn?: typeof nodeSpawn;
  platform?: NodeJS.Platform;
}

export interface TranscribeAudioRequest {
  filePath: string;
  language?: string;
  signal?: AbortSignal;
}

export interface TranscribeAudioResult {
  fullText: string;
  durationSec: number;
  detectedLanguage: string;
}

export interface SttRunner {
  isAvailable(): boolean;
  getModelPath(): string;
  isModelCached(): boolean;
  transcribeAudioFile(req: TranscribeAudioRequest): Promise<TranscribeAudioResult>;
}

export function createSttRunner(deps: SttRunnerDeps): SttRunner {
  const fsImpl = deps.fs ?? nodeFs;
  const getEnv = () => deps.env ?? process.env;
  const spawnFn = deps.spawnFn ?? nodeSpawn;

  const getModelRoots = (): Array<{ dir: string; allowedRoot: string }> => [
    { dir: path.join(deps.paths.modelsDir, "whisper-ggml"), allowedRoot: deps.paths.appDataDir },
    { dir: path.join(deps.paths.resourcesDir, "models", "whisper-ggml"), allowedRoot: deps.paths.resourcesDir },
  ];

  const isVerifiedModelFile = (filePath: string, filename: string, allowedRoot: string): boolean => {
    const contained = resolveContainedPath(filePath, [allowedRoot], fsImpl);
    if (!contained || isSymlink(contained, fsImpl) || !fsImpl.existsSync(contained)) return false;
    try {
      const stat = fsImpl.statSync(contained);
      if (!stat.isFile() || stat.size < MIN_WHISPER_MODEL_BYTES) return false;
      if (
        filename === PINNED_WHISPER_FILENAME &&
        PINNED_WHISPER_ASSET?.size &&
        stat.size === PINNED_WHISPER_ASSET.size
      ) {
        return true;
      }
      const verifiedPath = `${contained}.verified.json`;
      if (fsImpl.existsSync(verifiedPath) && !isSymlink(verifiedPath, fsImpl)) {
        const meta = JSON.parse(fsImpl.readFileSync(verifiedPath, "utf-8")) as { size?: unknown };
        return stat.size === Number(meta?.size || 0);
      }
      return contained.startsWith(path.join(deps.paths.resourcesDir, "models"));
    } catch {
      return false;
    }
  };

  const findVerifiedModelPath = (): string | null => {
    for (const filename of WHISPER_MODEL_FILENAMES) {
      for (const root of getModelRoots()) {
        const candidate = path.join(root.dir, filename);
        if (isVerifiedModelFile(candidate, filename, root.allowedRoot)) {
          return candidate;
        }
      }
    }
    return null;
  };

  const getModelPath = (): string =>
    findVerifiedModelPath() ?? path.join(deps.paths.modelsDir, "whisper-ggml", PINNED_WHISPER_FILENAME);

  const isModelCached = (): boolean => findVerifiedModelPath() !== null;

  const isAvailable = (): boolean => {
    if (getEnv().CATCUT_STT_UNAVAILABLE === "1") return false;
    const bin = deps.runtime.getSttBin();
    return Boolean(bin && fsImpl.existsSync(bin) && !isSymlink(bin, fsImpl));
  };

  const transcribeAudioFile = async (req: TranscribeAudioRequest): Promise<TranscribeAudioResult> => {
    const sttBin = deps.runtime.getSttBin();
    if (!sttBin || !fsImpl.existsSync(sttBin)) {
      throw new Error("Speech recognition runtime is not available.");
    }
    const modelPath = getModelPath();
    if (!fsImpl.existsSync(modelPath)) {
      throw new Error("Speech recognition model is not installed.");
    }

    const tmpPrefix = path.join(os.tmpdir(), `catcut_stt_${crypto.randomUUID()}`);
    const wavPath = `${tmpPrefix}.wav`;
    const outPrefix = `${tmpPrefix}_out`;
    const outJsonPath = `${outPrefix}.json`;

    const spawnEnv: NodeJS.ProcessEnv = {
      ...deps.runtime.getSpawnEnv(),
      HF_HUB_OFFLINE: "1",
    };

    try {
      const ffmpegBin = deps.runtime.getFFmpegBin();
      await spawnWithAbort(
        ffmpegBin,
        ["-y", "-v", "error", "-i", req.filePath, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", wavPath],
        { env: spawnEnv, timeoutMs: 60_000, signal: req.signal, spawnFn },
      );

      const rawLang = String(req.language ?? "auto").trim().toLowerCase();
      const lang = WHISPER_LANG_MAP[rawLang] ?? "auto";
      const args = ["-m", modelPath, "-f", wavPath, "-l", lang, "-ojf", "-of", outPrefix];
      if (lang === "vi") {
        args.push("--prompt", "Xin chào, đây là phụ đề tiếng Việt có dấu chuẩn xác.");
      }

      await spawnWithAbort(sttBin, args, {
        cwd: path.dirname(sttBin),
        env: spawnEnv,
        timeoutMs: 120_000,
        signal: req.signal,
        spawnFn,
      });

      const containedOut = resolveContainedPath(outJsonPath, [os.tmpdir()], fsImpl);
      if (!containedOut || !fsImpl.existsSync(containedOut)) {
        throw new Error("Native STT completed but produced no JSON output.");
      }
      const parsed = JSON.parse(fsImpl.readFileSync(containedOut, "utf-8")) as {
        result?: { language?: unknown };
        transcription?: Array<{ text?: unknown; offsets?: { to?: unknown } }>;
      };
      const segments = Array.isArray(parsed.transcription) ? parsed.transcription : [];
      const fullText = segments
        .map((seg) => String(seg?.text ?? "").trim())
        .filter(Boolean)
        .join(" ")
        .trim();
      let durationSec = 0;
      const lastSeg = segments[segments.length - 1];
      if (typeof lastSeg?.offsets?.to === "number") {
        durationSec = Math.max(0, lastSeg.offsets.to / 1_000);
      }
      const detectedLanguage = String(parsed.result?.language ?? "").trim().toLowerCase();
      return { fullText, durationSec, detectedLanguage };
    } finally {
      for (const tempFile of [wavPath, outJsonPath]) {
        if (fsImpl.existsSync(tempFile)) {
          try {
            fsImpl.unlinkSync(tempFile);
          } catch {
            // Ignore temp cleanup failure.
          }
        }
      }
    }
  };

  return {
    isAvailable,
    getModelPath,
    isModelCached,
    transcribeAudioFile,
  };
}
