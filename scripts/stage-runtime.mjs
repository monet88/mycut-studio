import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RUNTIME = path.join(ROOT, "out", "runtime");
const STALE_PREFIX = ".runtime-stale-";
const TRANSIENT_LOCK_CODES = new Set(["EPERM", "EBUSY", "ENOTEMPTY"]);

function defaultSleepMs(ms) {
  if (ms <= 0) return;
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function isTransientLockError(err) {
  return Boolean(err && typeof err === "object" && TRANSIENT_LOCK_CODES.has(err.code));
}

export function cleanDirResilient(
  dirPath,
  {
    fsDeps = { existsSync, readdirSync, renameSync, rmSync },
    sleepMs = defaultSleepMs,
    maxRenameAttempts = 5,
    baseDelayMs = 100,
    pid = process.pid,
    now = () => Date.now(),
  } = {},
) {
  const parent = path.dirname(dirPath);
  if (fsDeps.existsSync(parent)) {
    try {
      for (const entry of fsDeps.readdirSync(parent)) {
        if (!entry.startsWith(STALE_PREFIX)) continue;
        try {
          fsDeps.rmSync(path.join(parent, entry), { recursive: true, force: true, maxRetries: 2, retryDelay: 50 });
        } catch {
          // Leave locked stale siblings for a subsequent staging pass.
        }
      }
    } catch {
      // Ignore parent sweep errors so staging can proceed normally.
    }
  }

  if (!fsDeps.existsSync(dirPath)) {
    return { renamedTo: null };
  }

  try {
    fsDeps.rmSync(dirPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    return { renamedTo: null };
  } catch (err) {
    if (!isTransientLockError(err)) throw err;
  }

  let lastError;
  for (let attempt = 1; attempt <= maxRenameAttempts; attempt++) {
    const stalePath = path.join(parent, `${STALE_PREFIX}${pid}-${now()}-${attempt}`);
    try {
      fsDeps.renameSync(dirPath, stalePath);
      try {
        fsDeps.rmSync(stalePath, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
      } catch {
        // Target path is already free; ignore transient lock while deleting the moved sibling.
      }
      return { renamedTo: stalePath };
    } catch (err) {
      lastError = err;
      if (!isTransientLockError(err) || attempt === maxRenameAttempts) {
        throw err;
      }
      sleepMs(baseDelayMs * attempt);
    }
  }
  throw lastError;
}

const REQUIRED_PATHS = [
  path.join(ROOT, "catcut-clone", "dist", "index.html"),
  path.join(ROOT, "catcut-clone", "server"),
  path.join(ROOT, "catcut-clone", "scripts"),
  path.join(ROOT, "out", "renderer", "index.html"),
  path.join(ROOT, "out", "backend", "server.cjs"),
  path.join(ROOT, "src", "backend", "server.cjs"),
  path.join(ROOT, "extracted", "backend", "data", "voices.dat"),
  path.join(ROOT, "extracted", "backend", "data", "preview_scripts.dat"),
];

const REQUIRED_FFMPEG_FILES = [
  "ffmpeg.exe",
  "ffprobe.exe",
  "avcodec-62.dll",
  "avdevice-62.dll",
  "avfilter-11.dll",
  "avformat-62.dll",
  "avutil-60.dll",
  "swresample-6.dll",
  "swscale-9.dll",
  "FFMPEG-LICENSE.txt",
];

export function stageRuntime({ allowMissingNative = process.argv.includes("--allow-missing-native") } = {}) {
  for (const required of REQUIRED_PATHS) {
    if (!existsSync(required)) {
      throw new Error(`Missing required legacy input for staged runtime: ${required}`);
    }
  }

  const nativeBin = path.join(ROOT, "native", "bin");
  const missingNative = REQUIRED_FFMPEG_FILES.filter((file) => !existsSync(path.join(nativeBin, file)));
  if (missingNative.length > 0 && !allowMissingNative) {
    throw new Error(
      `Missing native/bin FFmpeg files (${missingNative.join(", ")}). Run pnpm native:fetch before building.`,
    );
  }

  cleanDirResilient(RUNTIME);
  mkdirSync(path.join(RUNTIME, "dist-server", "data"), { recursive: true });
  mkdirSync(path.join(RUNTIME, "server", "data"), { recursive: true });
  mkdirSync(path.join(RUNTIME, "bin"), { recursive: true });

  writeFileSync(
    path.join(RUNTIME, "package.json"),
    `${JSON.stringify(
      {
        name: "catcut",
        version: "1.0.3",
        private: true,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  cpSync(path.join(ROOT, "catcut-clone", "dist"), path.join(RUNTIME, "dist"), { recursive: true });
  cpSync(path.join(ROOT, "out", "renderer"), path.join(RUNTIME, "ui-next"), { recursive: true });
  cpSync(path.join(ROOT, "catcut-clone", "server"), path.join(RUNTIME, "server"), { recursive: true });
  cpSync(path.join(ROOT, "catcut-clone", "scripts"), path.join(RUNTIME, "scripts"), { recursive: true });

  copyFileSync(path.join(ROOT, "out", "backend", "server.cjs"), path.join(RUNTIME, "dist-server", "server.cjs"));
  copyFileSync(path.join(ROOT, "src", "backend", "server.cjs"), path.join(RUNTIME, "dist-server", "legacy-server.cjs"));

  for (const dat of ["voices.dat", "preview_scripts.dat"]) {
    const src = path.join(ROOT, "extracted", "backend", "data", dat);
    copyFileSync(src, path.join(RUNTIME, "dist-server", "data", dat));
    copyFileSync(src, path.join(RUNTIME, "server", "data", dat));
  }

  if (existsSync(nativeBin)) {
    cpSync(nativeBin, path.join(RUNTIME, "bin"), { recursive: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  stageRuntime();
  console.log(`Staged runtime resources at ${RUNTIME}`);
}
