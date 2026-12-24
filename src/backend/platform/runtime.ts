import nodeChildProcess from "node:child_process";
import nodeFs from "node:fs";
import path from "node:path";
import type { BackendPaths } from "../core/paths";

export const PORTABLE_PYTHON_MARKER = ".catcut-py312-ready";
export const STANDARD_BT709_COLOR_FLAGS =
  "-colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv";

export type TtsDevice = "auto" | "gpu" | "cpu";

export interface EncoderSpec {
  name: string;
  isGpu: boolean;
  hwaccel?: string;
  clipFlags: string;
  getClipFlags: (colorFlags?: string) => string;
  finalVideoFlags: (bitrateK: number, maxrateK: number, bufsizeK: number, colorFlags?: string) => string;
}

export const CPU_FAST_ENCODER: EncoderSpec = {
  name: "Multi-Threaded CPU (libx264 Ultrafast)",
  isGpu: false,
  clipFlags: `-c:v libx264 -preset ultrafast -threads 0 -crf 19 ${STANDARD_BT709_COLOR_FLAGS} -pix_fmt yuv420p`,
  getClipFlags: (colorFlags = STANDARD_BT709_COLOR_FLAGS) =>
    `-c:v libx264 -preset ultrafast -threads 0 -crf 19 ${colorFlags ? `${colorFlags} ` : ""}-pix_fmt yuv420p`,
  finalVideoFlags: (bitrateK, maxrateK, bufsizeK, colorFlags = STANDARD_BT709_COLOR_FLAGS) =>
    `-c:v libx264 -preset ultrafast -threads 0 -b:v ${bitrateK}k -maxrate ${maxrateK}k -bufsize ${bufsizeK}k ${colorFlags ? `${colorFlags} ` : ""}-pix_fmt yuv420p`,
};

const GPU_CANDIDATES: Array<{ spec: EncoderSpec; testArgs: string }> = [
  {
    spec: {
      name: "NVIDIA NVENC (GPU Hardware Acceleration)",
      isGpu: true,
      hwaccel: "cuda",
      clipFlags: `-c:v h264_nvenc -preset p1 -rc constqp -qp 18 ${STANDARD_BT709_COLOR_FLAGS} -pix_fmt yuv420p`,
      getClipFlags: (colorFlags = STANDARD_BT709_COLOR_FLAGS) =>
        `-c:v h264_nvenc -preset p1 -rc constqp -qp 18 ${colorFlags ? `${colorFlags} ` : ""}-pix_fmt yuv420p`,
      finalVideoFlags: (bitrateK, maxrateK, bufsizeK, colorFlags = STANDARD_BT709_COLOR_FLAGS) =>
        `-c:v h264_nvenc -preset p1 -rc vbr -b:v ${bitrateK}k -maxrate ${maxrateK}k -bufsize ${bufsizeK}k ${colorFlags ? `${colorFlags} ` : ""}-pix_fmt yuv420p`,
    },
    testArgs: "-y -f lavfi -i testsrc=duration=0.2:size=320x240:rate=30 -c:v h264_nvenc -preset p1 -f null -",
  },
  {
    spec: {
      name: "AMD AMF (GPU Hardware Acceleration)",
      isGpu: true,
      hwaccel: "d3d11va",
      clipFlags: `-c:v h264_amf -quality speed ${STANDARD_BT709_COLOR_FLAGS} -pix_fmt yuv420p`,
      getClipFlags: (colorFlags = STANDARD_BT709_COLOR_FLAGS) =>
        `-c:v h264_amf -quality speed ${colorFlags ? `${colorFlags} ` : ""}-pix_fmt yuv420p`,
      finalVideoFlags: (bitrateK, maxrateK, bufsizeK, colorFlags = STANDARD_BT709_COLOR_FLAGS) =>
        `-c:v h264_amf -quality speed -b:v ${bitrateK}k -maxrate ${maxrateK}k -bufsize ${bufsizeK}k ${colorFlags ? `${colorFlags} ` : ""}-pix_fmt yuv420p`,
    },
    testArgs: "-y -f lavfi -i testsrc=duration=0.2:size=320x240:rate=30 -c:v h264_amf -quality speed -f null -",
  },
  {
    spec: {
      name: "Intel QuickSync (GPU Hardware Acceleration)",
      isGpu: true,
      hwaccel: "qsv",
      clipFlags: `-c:v h264_qsv -preset veryfast -b:v 16000k -maxrate 24000k -bufsize 32000k ${STANDARD_BT709_COLOR_FLAGS} -pix_fmt nv12`,
      getClipFlags: (colorFlags = STANDARD_BT709_COLOR_FLAGS) =>
        `-c:v h264_qsv -preset veryfast -b:v 16000k -maxrate 24000k -bufsize 32000k ${colorFlags ? `${colorFlags} ` : ""}-pix_fmt nv12`,
      finalVideoFlags: (bitrateK, maxrateK, bufsizeK, colorFlags = STANDARD_BT709_COLOR_FLAGS) =>
        `-c:v h264_qsv -preset veryfast -b:v ${bitrateK}k -maxrate ${maxrateK}k -bufsize ${bufsizeK}k ${colorFlags ? `${colorFlags} ` : ""}-pix_fmt nv12`,
    },
    testArgs:
      "-y -f lavfi -i testsrc=duration=0.2:size=320x240:rate=30 -c:v h264_qsv -preset veryfast -pix_fmt nv12 -f null -",
  },
  {
    spec: {
      name: "Windows MediaFoundation (DirectX GPU Acceleration)",
      isGpu: true,
      hwaccel: "d3d11va",
      clipFlags: `-c:v h264_mf -scenario 1 ${STANDARD_BT709_COLOR_FLAGS} -pix_fmt yuv420p`,
      getClipFlags: (colorFlags = STANDARD_BT709_COLOR_FLAGS) =>
        `-c:v h264_mf -scenario 1 ${colorFlags ? `${colorFlags} ` : ""}-pix_fmt yuv420p`,
      finalVideoFlags: (bitrateK, _maxrateK, _bufsizeK, colorFlags = STANDARD_BT709_COLOR_FLAGS) =>
        `-c:v h264_mf -scenario 1 -b:v ${bitrateK}k ${colorFlags ? `${colorFlags} ` : ""}-pix_fmt yuv420p`,
    },
    testArgs: "-y -f lavfi -i testsrc=duration=0.2:size=320x240:rate=30 -c:v h264_mf -f null -",
  },
];

const MIN_GPU_VRAM_MB = 5632;
const RTX_RE = /\bRTX\b/i;
const RADEON_RE = /\bRX\s*[79]\d{3}|Radeon\s+PRO\s+W7\d{3}/i;
const ARC_RE = /\bArc\W*(?:TM\W*)?[AB]\d{3}/i;
const HWDECODE_CODECS = new Set(["h264", "hevc"]);
const HWDECODE_PIXFMTS = new Set(["yuv420p", "yuvj420p", "nv12"]);
const HWDECODE_ERR_RE =
  /lacking required capabilities|doesn't support hardware accelerated|Function not implemented|Failed setup for format|No device available|Hardware accelerated decoding|Error submitting packet to decoder|Impossible to convert between the formats|hwaccel initialisation returned error/i;

export interface VideoProbeSummary {
  codec?: string;
  profile?: string;
  pixFmt?: string;
  fieldOrder?: string;
  codedW?: number;
  codedH?: number;
}

export interface RuntimeDiscoveryOptions {
  paths: BackendPaths;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  platform?: NodeJS.Platform;
  fs?: Pick<typeof nodeFs, "existsSync">;
  execFileSync?: (
    file: string,
    args: readonly string[],
    options: nodeChildProcess.ExecFileSyncOptionsWithStringEncoding,
  ) => string;
  execFile?: typeof nodeChildProcess.execFile;
  runEncoderProbe?: (command: string, env: NodeJS.ProcessEnv) => Promise<boolean>;
  getConfiguredDeviceFromSettings?: () => string | undefined;
}

export interface RuntimeService {
  normalizeTtsDevice(value: unknown): TtsDevice;
  getConfiguredTtsDevice(): TtsDevice;
  setConfiguredTtsDevice(device: unknown): TtsDevice;
  getResolvedAutoTtsDevice(): "gpu" | "cpu";
  getFFmpegBin(): string;
  getFFmpegPath(): string;
  getFFprobeBin(): string;
  getFFprobePath(): string;
  getUserPythonDir(): string;
  isPortablePythonInstalled(): boolean;
  getPythonBin(): string;
  getPythonPath(): string;
  getUserSttDir(): string;
  getSttBin(): string | null;
  getSpawnEnv(): NodeJS.ProcessEnv;
  checkFFmpeg(): Promise<boolean>;
  checkFFprobe(): Promise<boolean>;
  probeAllFastEncoders(): Promise<EncoderSpec[]>;
  getBestFastEncoder(): Promise<EncoderSpec>;
  getProxyEncoderChain(): Promise<EncoderSpec[]>;
  markEncoderFailed(name: string): void;
  resetEncoderCache(): void;
  getSafeHwDecodeFlag(encoder: EncoderSpec, probe: VideoProbeSummary, filePath: string): Promise<string>;
}

function normalizeEnvBinaryPath(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/^["']|["']$/g, "").trim();
  return cleaned ? path.resolve(cleaned) : null;
}

function quoteBinary(bin: string, bareName: string): string {
  return bin === bareName ? bareName : `"${bin}"`;
}

export function normalizeTtsDevice(value: unknown): TtsDevice {
  const lower = String(value ?? "").trim().toLowerCase();
  return lower === "gpu" || lower === "cpu" ? lower : "auto";
}

export function createRuntimeService(options: RuntimeDiscoveryOptions): RuntimeService {
  const { paths } = options;
  const fsImpl = options.fs ?? nodeFs;
  const getEnv = () => options.env ?? process.env;
  const getPlatform = () => options.platform ?? process.platform;
  const getCwd = () => options.cwd ?? process.cwd();
  const execFileSyncFn =
    options.execFileSync ??
    ((file, args, opts) => nodeChildProcess.execFileSync(file, args, opts));
  const execFileFn = options.execFile ?? nodeChildProcess.execFile;

  let configuredDevice: TtsDevice | null = null;
  let autoDeviceCache: "gpu" | "cpu" | null = null;
  let encoderProbePromise: Promise<EncoderSpec[]> | null = null;
  let encoderProbeFfmpegBin: string | null = null;
  let availableGpuEncoders: EncoderSpec[] = [];
  const failedEncoders = new Set<string>();
  const hwDecodeCache = new Map<string, boolean>();

  const getProcResources = (): string | undefined =>
    (process as NodeJS.Process & { resourcesPath?: string }).resourcesPath;

  const resolveTool = (envVar: string, bareName: string): string => {
    const exe = getPlatform() === "win32" ? `${bareName}.exe` : bareName;
    const override = normalizeEnvBinaryPath(getEnv()[envVar]);
    if (override && fsImpl.existsSync(override)) return override;

    const candidates = [
      path.join(paths.resourcesDir, "bin", exe),
      getProcResources() ? path.join(getProcResources()!, "bin", exe) : "",
      path.join(getCwd(), "bin", exe),
      path.join(getCwd(), exe),
    ];
    for (const candidate of candidates) {
      if (candidate && fsImpl.existsSync(candidate)) return candidate;
    }
    return bareName;
  };

  const getUserPythonDir = (): string => path.join(paths.appDataDir, "runtime", "python");

  const isPortablePythonInstalled = (): boolean => {
    try {
      const pyDir = getUserPythonDir();
      const exe = path.join(pyDir, getPlatform() === "win32" ? "python.exe" : path.join("bin", "python"));
      return (
        fsImpl.existsSync(exe) &&
        fsImpl.existsSync(path.join(pyDir, PORTABLE_PYTHON_MARKER)) &&
        !fsImpl.existsSync(path.join(pyDir, "Lib", "site-packages", "tokenizers-1.0.0.dist-info"))
      );
    } catch {
      return false;
    }
  };

  const getPythonBin = (): string => {
    const override = normalizeEnvBinaryPath(getEnv().PYTHON_PATH);
    if (override && fsImpl.existsSync(override)) return override;

    const isWin = getPlatform() === "win32";
    if (isPortablePythonInstalled()) {
      return path.join(getUserPythonDir(), isWin ? "python.exe" : path.join("bin", "python"));
    }

    const candidates = [
      path.join(paths.resourcesDir, "python", isWin ? "python.exe" : path.join("bin", "python")),
      path.join(paths.resourcesDir, ".venv", isWin ? path.join("Scripts", "python.exe") : path.join("bin", "python")),
      path.join(paths.resourcesDir, "venv", isWin ? path.join("Scripts", "python.exe") : path.join("bin", "python")),
      getProcResources()
        ? path.join(getProcResources()!, "python", isWin ? "python.exe" : path.join("bin", "python"))
        : "",
      path.join(getCwd(), ".venv", "Scripts", "python.exe"),
      path.join(getCwd(), "venv", "Scripts", "python.exe"),
    ];
    for (const candidate of candidates) {
      if (candidate && fsImpl.existsSync(candidate)) return candidate;
    }
    return "python";
  };

  const getUserSttDir = (): string => path.join(paths.appDataDir, "bin", "stt");

  const getSttBin = (): string | null => {
    const exe = getPlatform() === "win32" ? "catcut-stt.exe" : "catcut-stt";
    const override = normalizeEnvBinaryPath(getEnv().CATCUT_STT_PATH);
    if (override && fsImpl.existsSync(override)) return override;

    const userDir = getUserSttDir();
    const userBin = path.join(userDir, exe);
    if (fsImpl.existsSync(userBin)) {
      if (
        fsImpl.existsSync(path.join(userDir, "stt-runtime.verified.json")) ||
        fsImpl.existsSync(path.join(userDir, "whisper.dll"))
      ) {
        return userBin;
      }
    }

    const candidates = [
      path.join(paths.resourcesDir, "bin", "stt", exe),
      getProcResources() ? path.join(getProcResources()!, "bin", "stt", exe) : "",
      path.join(getCwd(), "bin", "stt", exe),
    ];
    for (const candidate of candidates) {
      if (candidate && fsImpl.existsSync(candidate)) return candidate;
    }
    return null;
  };

  const getConfiguredTtsDevice = (): TtsDevice => {
    if (configuredDevice) return configuredDevice;
    try {
      const fromSettings = options.getConfiguredDeviceFromSettings?.();
      if (fromSettings) {
        return normalizeTtsDevice(fromSettings);
      }
    } catch {
      // Fall back to env override.
    }
    return normalizeTtsDevice(getEnv().TTS_DEVICE);
  };

  const getResolvedAutoTtsDevice = (): "gpu" | "cpu" => {
    if (autoDeviceCache) return autoDeviceCache;
    try {
      try {
        const out = execFileSyncFn(
          "nvidia-smi",
          ["--query-gpu=name,memory.total", "--format=csv,noheader,nounits"],
          { timeout: 3_000, windowsHide: true, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
        );
        for (const line of String(out || "").split(/\r?\n/)) {
          const comma = line.lastIndexOf(",");
          if (comma < 0) continue;
          const name = line.slice(0, comma).trim();
          const vramMb = Number.parseFloat(line.slice(comma + 1).trim());
          if (Number.isFinite(vramMb) && vramMb >= MIN_GPU_VRAM_MB && RTX_RE.test(name)) {
            autoDeviceCache = "gpu";
            return autoDeviceCache;
          }
        }
      } catch {
        // Fall through to Windows registry check or CPU.
      }
      if (getPlatform() === "win32") {
        try {
          const out = execFileSyncFn(
            "powershell",
            [
              "-NoProfile",
              "-Command",
              "Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*' -ErrorAction SilentlyContinue | ForEach-Object { $m = $_.'HardwareInformation.qwMemorySize'; if ($m -is [byte[]]) { $m = [BitConverter]::ToUInt64($m,0) }; if ($_.DriverDesc -and $m) { \"$($_.DriverDesc)|$m\" } }",
            ],
            { timeout: 3_000, windowsHide: true, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
          );
          for (const line of String(out || "").split(/\r?\n/)) {
            const [name, mem] = line.split("|");
            if (!name || !mem) continue;
            const vramMb = Number(mem.trim()) / (1024 * 1024);
            if (
              Number.isFinite(vramMb) &&
              vramMb >= MIN_GPU_VRAM_MB &&
              (RTX_RE.test(name) || RADEON_RE.test(name) || ARC_RE.test(name))
            ) {
              autoDeviceCache = "gpu";
              return autoDeviceCache;
            }
          }
        } catch {
          // Default to CPU.
        }
      }
    } catch {
      // Default to CPU.
    }
    autoDeviceCache = "cpu";
    return autoDeviceCache;
  };

  const getSpawnEnv = (): NodeJS.ProcessEnv => {
    const envCopy: NodeJS.ProcessEnv = { ...getEnv() };
    const ffmpeg = resolveTool("FFMPEG_PATH", "ffmpeg");
    const ffprobe = resolveTool("FFPROBE_PATH", "ffprobe");
    const python = getPythonBin();
    envCopy.FFMPEG_PATH = ffmpeg;
    envCopy.FFPROBE_PATH = ffprobe;
    envCopy.PYTHON_PATH = python;
    envCopy.TTS_DEVICE = getConfiguredTtsDevice();
    envCopy.CATCUT_MODELS_DIR = paths.modelsDir;

    const extraDirs: string[] = [];
    for (const bin of [ffmpeg, ffprobe, python]) {
      if (path.isAbsolute(bin)) extraDirs.push(path.dirname(bin));
    }
    if (extraDirs.length > 0) {
      const pathKey = Object.keys(envCopy).find((k) => k.toUpperCase() === "PATH") || "PATH";
      const existing = envCopy[pathKey] || "";
      const normalizeSeg = (dir: string) => {
        const cleaned = path.resolve(dir).replace(/[\\/]+$/, "");
        return getPlatform() === "win32" ? cleaned.toLowerCase() : cleaned;
      };
      const existingSegs = new Set(
        existing
          .split(path.delimiter)
          .map((seg) => seg.trim())
          .filter(Boolean)
          .map(normalizeSeg),
      );
      const toPrepend = Array.from(new Set(extraDirs)).filter((dir) => !existingSegs.has(normalizeSeg(dir)));
      if (toPrepend.length > 0) {
        envCopy[pathKey] = `${toPrepend.join(path.delimiter)}${path.delimiter}${existing}`;
      }
    }
    return envCopy;
  };

  const checkBinary = (bin: string): Promise<boolean> =>
    new Promise((resolve) => {
      execFileFn(bin, ["-version"], { windowsHide: true, timeout: 5_000, env: getSpawnEnv() }, (err) => {
        resolve(!err);
      });
    });

  const runProbeForCandidate = (ffmpegBin: string, testArgs: string, env: NodeJS.ProcessEnv): Promise<boolean> => {
    if (options.runEncoderProbe) {
      return options.runEncoderProbe(`${quoteBinary(ffmpegBin, "ffmpeg")} ${testArgs}`, env);
    }
    return new Promise<boolean>((resolve) => {
      execFileFn(ffmpegBin, testArgs.trim().split(/\s+/), { timeout: 8_000, windowsHide: true, env }, (err) => {
        resolve(!err);
      });
    });
  };

  const probeAllFastEncoders = (): Promise<EncoderSpec[]> => {
    const ffmpegBin = resolveTool("FFMPEG_PATH", "ffmpeg");
    if (encoderProbePromise && encoderProbeFfmpegBin === ffmpegBin) {
      return encoderProbePromise;
    }
    if (encoderProbeFfmpegBin !== null && encoderProbeFfmpegBin !== ffmpegBin) {
      failedEncoders.clear();
    }
    encoderProbeFfmpegBin = ffmpegBin;
    let currentPromise: Promise<EncoderSpec[]> | null = null;
    currentPromise = (async () => {
      try {
        const spawnEnv = getSpawnEnv();
        const settled = await Promise.all(
          GPU_CANDIDATES.map(async (candidate) => ({
            spec: candidate.spec,
            ok: await runProbeForCandidate(ffmpegBin, candidate.testArgs, spawnEnv),
          })),
        );
        availableGpuEncoders = settled.filter((r) => r.ok).map((r) => r.spec);
        return availableGpuEncoders;
      } catch (err) {
        if (currentPromise && encoderProbePromise === currentPromise) {
          encoderProbePromise = null;
          encoderProbeFfmpegBin = null;
        }
        throw err;
      }
    })();
    encoderProbePromise = currentPromise;
    return currentPromise;
  };

  return {
    normalizeTtsDevice,
    getConfiguredTtsDevice,
    setConfiguredTtsDevice(device: unknown): TtsDevice {
      const normalized = normalizeTtsDevice(device);
      configuredDevice = normalized;
      return normalized;
    },
    getResolvedAutoTtsDevice,
    getFFmpegBin: () => resolveTool("FFMPEG_PATH", "ffmpeg"),
    getFFmpegPath: () => quoteBinary(resolveTool("FFMPEG_PATH", "ffmpeg"), "ffmpeg"),
    getFFprobeBin: () => resolveTool("FFPROBE_PATH", "ffprobe"),
    getFFprobePath: () => quoteBinary(resolveTool("FFPROBE_PATH", "ffprobe"), "ffprobe"),
    getUserPythonDir,
    isPortablePythonInstalled,
    getPythonBin,
    getPythonPath: () => quoteBinary(getPythonBin(), "python"),
    getUserSttDir,
    getSttBin,
    getSpawnEnv,
    checkFFmpeg: () => checkBinary(resolveTool("FFMPEG_PATH", "ffmpeg")),
    checkFFprobe: () => checkBinary(resolveTool("FFPROBE_PATH", "ffprobe")),
    probeAllFastEncoders,
    async getBestFastEncoder(): Promise<EncoderSpec> {
      await probeAllFastEncoders();
      return availableGpuEncoders.find((spec) => !failedEncoders.has(spec.name)) ?? CPU_FAST_ENCODER;
    },
    async getProxyEncoderChain(): Promise<EncoderSpec[]> {
      if (getEnv().CATCUT_PROXY_CPU_ONLY === "1") return [CPU_FAST_ENCODER];
      await probeAllFastEncoders();
      return [...availableGpuEncoders.filter((spec) => !failedEncoders.has(spec.name)), CPU_FAST_ENCODER];
    },
    markEncoderFailed(name: string): void {
      if (!name) return;
      const lower = name.toLowerCase();
      if (lower.includes("cpu") || lower.includes("libx264")) return;
      failedEncoders.add(name);
    },
    resetEncoderCache(): void {
      encoderProbePromise = null;
      encoderProbeFfmpegBin = null;
      availableGpuEncoders = [];
      failedEncoders.clear();
      hwDecodeCache.clear();
    },
    async getSafeHwDecodeFlag(
      encoder: EncoderSpec,
      probe: VideoProbeSummary,
      filePath: string,
    ): Promise<string> {
      if (
        getEnv().CATCUT_DISABLE_HWDECODE === "1" ||
        !encoder.isGpu ||
        !encoder.hwaccel ||
        !filePath ||
        !fsImpl.existsSync(filePath)
      ) {
        return "";
      }
      const codec = (probe.codec || "").toLowerCase();
      const pixFmt = (probe.pixFmt || "").toLowerCase();
      if (
        !HWDECODE_CODECS.has(codec) ||
        !HWDECODE_PIXFMTS.has(pixFmt) ||
        (probe.fieldOrder && probe.fieldOrder !== "progressive" && probe.fieldOrder !== "unknown")
      ) {
        return "";
      }
      const maxDim = Math.max(probe.codedW || 0, probe.codedH || 0);
      if (maxDim > 4096) return "";

      const hwaccel = encoder.hwaccel === "qsv" ? "d3d11va" : encoder.hwaccel;
      const key = `${hwaccel}|${codec}|${probe.profile || ""}|${pixFmt}|${maxDim > 2560 ? "big" : "std"}`;
      let supported = hwDecodeCache.get(key);
      if (supported === undefined) {
        const ffmpegBin = resolveTool("FFMPEG_PATH", "ffmpeg");
        const spawnEnv = getSpawnEnv();
        supported = await new Promise<boolean>((resolve) => {
          execFileFn(
            ffmpegBin,
            ["-v", "error", "-hwaccel", hwaccel, "-t", "0.4", "-i", filePath, "-frames:v", "8", "-an", "-f", "null", "-"],
            { timeout: 8_000, windowsHide: true, env: spawnEnv },
            (err, _stdout, stderr) => {
              if (err) {
                resolve(false);
                return;
              }
              resolve(!HWDECODE_ERR_RE.test(String(stderr || "")));
            },
          );
        });
        hwDecodeCache.set(key, supported);
      }
      return supported ? `-hwaccel ${hwaccel} ` : "";
    },
  };
}
