import { spawn as nodeSpawn } from "node:child_process";
import nodeFs from "node:fs";
import path from "node:path";
import express, { type NextFunction, type Request, type Response, type Router } from "express";
import type { SealedCatalogLoader } from "../catalog/sealed";
import { asyncHandler, errorMessage } from "../core/errors";
import { isSymlink, resolveContainedPath, type BackendPaths } from "../core/paths";
import type { MediaProbeService } from "../media/ffprobe";
import type { RuntimeService } from "../platform/runtime";
import { resolveUnpackedScript, spawnWithAbort, type SttRunner } from "../platform/stt-runner";
import type { ModelDownloadManager } from "./download-manager";
import { isSafeAudioFilename, serveAudioFileWithRange } from "./range-stream";

const MAX_SAMPLE_BYTES = 25 * 1024 * 1024;
const ALLOWED_SAMPLE_EXT_RE = /\.(wav|mp3|m4a)$/i;

export interface VoiceCloneRouterDeps {
  paths: BackendPaths;
  runtime: Pick<RuntimeService, "getPythonBin" | "getFFmpegBin" | "getSpawnEnv">;
  mediaProbe: Pick<MediaProbeService, "probeDuration">;
  sealedCatalog: Pick<SealedCatalogLoader, "getPreviewScript">;
  modelDownloadManager: Pick<ModelDownloadManager, "getModelDef" | "isModelInstalled">;
  sttRunner: Pick<SttRunner, "isAvailable" | "transcribeAudioFile">;
  fs?: typeof nodeFs;
  spawnFn?: typeof nodeSpawn;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function getAudioContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".wav") return "audio/wav";
  if (ext === ".m4a") return "audio/mp4";
  if (ext === ".flac") return "audio/flac";
  return "audio/mpeg";
}

function validateUploadSampleName(rawName: string): { ok: true; baseName: string } | { ok: false; error: string } {
  const baseName = rawName.trim();
  if (!isSafeAudioFilename(baseName)) {
    return { ok: false, error: "Invalid sample filename." };
  }
  if (!ALLOWED_SAMPLE_EXT_RE.test(baseName)) {
    return { ok: false, error: "Unsupported format. Please upload a WAV, MP3, or M4A audio file." };
  }
  return { ok: true, baseName };
}

export function createVoiceCloneRouter(deps: VoiceCloneRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const spawnFn = deps.spawnFn ?? nodeSpawn;
  const jsonParser = express.json({ limit: "2mb" });
  const rawSampleParser = express.raw({ type: () => true, limit: MAX_SAMPLE_BYTES });
  const localSampleAllowlist = new Set<string>();

  const toCanonicalNative = (targetPath: string): string | null => {
    try {
      return typeof fsImpl.realpathSync.native === "function"
        ? fsImpl.realpathSync.native(targetPath)
        : fsImpl.realpathSync(targetPath);
    } catch {
      return null;
    }
  };

  const resolveClonedVoicesPaths = (): { readPath: string; writePath: string } => {
    const primary = path.join(deps.paths.voiceStudioDir, "cloned_voices.json");
    const legacy = path.join(deps.paths.appDataDir, "cloned_voices.json");
    return {
      readPath: fsImpl.existsSync(primary) ? primary : fsImpl.existsSync(legacy) ? legacy : primary,
      writePath: primary,
    };
  };

  const resolveSamplePath = (rawUrl: string): string | null => {
    if (!rawUrl || typeof rawUrl !== "string") return null;
    if (rawUrl.startsWith("/api/cloned-voices/local-sample")) {
      try {
        const rawPath = new URL(rawUrl, "http://localhost").searchParams.get("path") || "";
        if (!rawPath) return null;
        const canonical = toCanonicalNative(path.resolve(rawPath));
        if (!canonical || !localSampleAllowlist.has(canonical) || isSymlink(canonical, fsImpl)) return null;
        return fsImpl.existsSync(canonical) ? canonical : null;
      } catch {
        return null;
      }
    }
    if (rawUrl.startsWith("/uploads/")) {
      let decodedRel = "";
      try {
        const pathname = new URL(rawUrl, "http://localhost").pathname;
        decodedRel = decodeURIComponent(pathname.slice("/uploads/".length));
      } catch {
        return null;
      }
      if (!isSafeAudioFilename(decodedRel)) return null;
      const primary = resolveContainedPath(path.join(deps.paths.uploadsDir, decodedRel), [deps.paths.uploadsDir], fsImpl);
      if (primary && !isSymlink(primary, fsImpl) && fsImpl.existsSync(primary)) return primary;
      const pubUpload = resolveContainedPath(
        path.join(deps.paths.publicDir, "uploads", decodedRel),
        [deps.paths.publicDir],
        fsImpl,
      );
      return pubUpload && !isSymlink(pubUpload, fsImpl) && fsImpl.existsSync(pubUpload) ? pubUpload : null;
    }
    if (rawUrl.startsWith("/projects/")) {
      try {
        const pathname = new URL(rawUrl, "http://localhost").pathname;
        const decodedRel = decodeURIComponent(pathname.slice("/projects/".length));
        if (!decodedRel || decodedRel.includes("\0") || decodedRel.includes("\\") || decodedRel.includes("..")) return null;
        for (const root of deps.paths.knownDraftsDirs()) {
          const candidate = resolveContainedPath(path.join(root, decodedRel), [root], fsImpl);
          if (candidate && !isSymlink(candidate, fsImpl) && fsImpl.existsSync(candidate)) return candidate;
        }
      } catch {
        return null;
      }
      return null;
    }
    if (rawUrl.startsWith("/")) {
      let rel = "";
      try {
        rel = decodeURIComponent(new URL(rawUrl, "http://localhost").pathname.replace(/^\/+/, ""));
      } catch {
        return null;
      }
      const pub = resolveContainedPath(path.join(deps.paths.publicDir, rel), [deps.paths.publicDir], fsImpl);
      if (pub && !isSymlink(pub, fsImpl) && fsImpl.existsSync(pub)) return pub;
      const resPub = resolveContainedPath(
        path.join(deps.paths.resourcesDir, "public", rel),
        [deps.paths.resourcesDir],
        fsImpl,
      );
      return resPub && !isSymlink(resPub, fsImpl) && fsImpl.existsSync(resPub) ? resPub : null;
    }
    return null;
  };

  // 1. Upload temporary audio sample (25MB max, route-scoped raw body parser)
  router.post(
    "/api/cloned-voices/upload-sample",
    (req: Request, res: Response, next: NextFunction) => {
      rawSampleParser(req, res, (err: unknown) => {
        if (err) {
          const typed = err as { status?: number; statusCode?: number; type?: string; message?: string };
          if (typed.status === 413 || typed.statusCode === 413 || typed.type === "entity.too.large") {
            res.status(413).json({ error: "Audio sample exceeds the 25MB maximum size limit." });
            return;
          }
          res.status(400).json({ error: typed.message || "Invalid sample upload payload." });
          return;
        }
        next();
      });
    },
    asyncHandler((req, res) => {
      if (req.query.name !== undefined && typeof req.query.name !== "string") {
        res.status(400).json({ error: "Invalid sample filename parameter." });
        return;
      }
      if (Array.isArray(req.headers["x-file-name"])) {
        res.status(400).json({ error: "Invalid x-file-name header." });
        return;
      }

      let decodedName: string;
      if (typeof req.query.name === "string" && req.query.name.length > 0) {
        decodedName = req.query.name;
      } else if (typeof req.headers["x-file-name"] === "string" && req.headers["x-file-name"].length > 0) {
        try {
          decodedName = decodeURIComponent(req.headers["x-file-name"]);
        } catch {
          res.status(400).json({ error: "Invalid x-file-name encoding." });
          return;
        }
      } else {
        decodedName = "sample.wav";
      }

      const validated = validateUploadSampleName(decodedName);
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const payload = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (payload.length > MAX_SAMPLE_BYTES) {
        res.status(413).json({ error: "Audio sample exceeds the 25MB maximum size limit." });
        return;
      }

      const safeDiskName = `sample_${Date.now()}_${validated.baseName.replace(/[^a-zA-Z0-9_.-]/g, "_")}`;
      fsImpl.mkdirSync(deps.paths.uploadsDir, { recursive: true });
      const target = resolveContainedPath(path.join(deps.paths.uploadsDir, safeDiskName), [deps.paths.uploadsDir], fsImpl);
      if (!target || isSymlink(target, fsImpl)) {
        res.status(403).json({ error: "Invalid upload path." });
        return;
      }

      fsImpl.writeFileSync(target, payload);
      res.json({ audioUrl: `/uploads/${safeDiskName}`, name: validated.baseName });
    }),
  );

  // 2. Delete temporary uploaded sample
  router.delete(
    "/api/cloned-voices/temp-sample",
    jsonParser,
    asyncHandler((req, res) => {
      try {
        if (req.query.audioUrl !== undefined && typeof req.query.audioUrl !== "string") {
          res.status(400).json({ success: false, deleted: false, error: "Invalid audioUrl" });
          return;
        }
        const audioUrl = String(req.query.audioUrl ?? req.body?.audioUrl ?? "").trim();
        if (!audioUrl || !audioUrl.startsWith("/uploads/")) {
          res.json({ success: true, deleted: false });
          return;
        }
        let rel = "";
        try {
          const pathname = new URL(audioUrl, "http://localhost").pathname;
          if (!pathname.startsWith("/uploads/")) {
            res.status(403).json({ success: false, deleted: false, error: "Forbidden" });
            return;
          }
          rel = decodeURIComponent(pathname.slice("/uploads/".length));
        } catch {
          res.status(400).json({ success: false, deleted: false, error: "Invalid audioUrl" });
          return;
        }
        if (!isSafeAudioFilename(rel)) {
          res.status(403).json({ success: false, deleted: false, error: "Forbidden" });
          return;
        }
        const target = resolveContainedPath(path.join(deps.paths.uploadsDir, rel), [deps.paths.uploadsDir], fsImpl);
        if (!target || isSymlink(target, fsImpl)) {
          res.status(403).json({ success: false, deleted: false, error: "Forbidden" });
          return;
        }
        if (fsImpl.existsSync(target)) {
          fsImpl.unlinkSync(target);
          res.json({ success: true, deleted: true });
          return;
        }
        res.json({ success: true, deleted: false });
      } catch {
        res.json({ success: false, deleted: false });
      }
    }),
  );

  // 3. Link local sample into RAM allowlist
  router.post(
    "/api/cloned-voices/link-sample",
    jsonParser,
    asyncHandler((req, res) => {
      try {
        const rawPath = req.body?.filePath;
        if (!rawPath || typeof rawPath !== "string") {
          res.status(400).json({ error: "filePath is required" });
          return;
        }
        const resolved = path.resolve(rawPath);
        if (!fsImpl.existsSync(resolved)) {
          res.status(404).json({ error: "Audio sample file not found on disk." });
          return;
        }
        if (isSymlink(resolved, fsImpl)) {
          res.status(403).json({ error: "Symlink sample paths are not allowed." });
          return;
        }
        if (!ALLOWED_SAMPLE_EXT_RE.test(resolved)) {
          res.status(400).json({ error: "Unsupported format. Please upload a WAV, MP3, or M4A audio file." });
          return;
        }
        if (fsImpl.statSync(resolved).size > MAX_SAMPLE_BYTES) {
          res.status(413).json({ error: "Audio sample exceeds the 25MB maximum size limit." });
          return;
        }
        const canonical = toCanonicalNative(resolved);
        if (!canonical) {
          res.status(404).json({ error: "Audio sample file not found on disk." });
          return;
        }
        localSampleAllowlist.add(canonical);
        res.json({
          audioUrl: `/api/cloned-voices/local-sample?path=${encodeURIComponent(canonical)}`,
          name: path.basename(canonical),
        });
      } catch (err) {
        res.status(500).json({ error: errorMessage(err, "Failed to link sample.") });
      }
    }),
  );

  // 4. Stream allowlisted local sample with Range 200/206/416
  router.get(
    "/api/cloned-voices/local-sample",
    asyncHandler((req, res) => {
      try {
        const rawPath = String(req.query.path ?? "");
        if (!rawPath) {
          res.status(400).end();
          return;
        }
        const resolved = path.resolve(rawPath);
        if (isSymlink(resolved, fsImpl)) {
          res.status(403).json({ error: "Access denied or file missing" });
          return;
        }
        const canonical = toCanonicalNative(resolved);
        if (!canonical || !localSampleAllowlist.has(canonical) || !fsImpl.existsSync(canonical)) {
          res.status(403).json({ error: "Access denied or file missing" });
          return;
        }
        serveAudioFileWithRange(req, res, canonical, getAudioContentType(canonical), fsImpl);
      } catch (err) {
        if (!res.headersSent) {
          res.status(500).json({ error: errorMessage(err, "Failed to stream local sample.") });
        }
      }
    }),
  );

  // 5. Transcribe sample using native Whisper STT
  router.post(
    "/api/cloned-voices/transcribe-sample",
    jsonParser,
    asyncHandler(async (req, res) => {
      const controller = new AbortController();
      const onClose = () => {
        if (!res.writableEnded) controller.abort();
      };
      res.on("close", onClose);
      try {
        const audioUrl = req.body?.audioUrl;
        const language = req.body?.language;
        if (!audioUrl || typeof audioUrl !== "string") {
          res.status(400).json({ error: "audioUrl is required" });
          return;
        }
        const samplePath = resolveSamplePath(audioUrl);
        if (!samplePath || !fsImpl.existsSync(samplePath)) {
          res.status(404).json({ error: "Audio sample file not found." });
          return;
        }
        if (!deps.sttRunner.isAvailable()) {
          res.status(503).json({ error: "Speech recognition is not available." });
          return;
        }
        const result = await deps.sttRunner.transcribeAudioFile({
          filePath: samplePath,
          language: typeof language === "string" ? language : undefined,
          signal: controller.signal,
        });
        if (controller.signal.aborted || res.writableEnded || res.destroyed) return;
        res.json({
          transcript: result.fullText.trim(),
          durationSec: result.durationSec || 0,
          detectedLanguage: result.detectedLanguage || "",
        });
      } catch (err) {
        if (controller.signal.aborted || res.writableEnded || res.destroyed) return;
        res.status(500).json({ error: errorMessage(err, "Transcription failed.") });
      } finally {
        res.off("close", onClose);
      }
    }),
  );

  // 6. Create cloned voice
  router.post(
    "/api/cloned-voices",
    jsonParser,
    asyncHandler(async (req, res) => {
      try {
        const body = isPlainObject(req.body) ? req.body : {};
        const name = typeof body.name === "string" ? body.name.trim() : "";
        const audioUrl = typeof body.audioUrl === "string" ? body.audioUrl : "";
        if (!name) {
          res.status(400).json({ error: "Vui lòng nhập tên cho giọng clone" });
          return;
        }
        if (!audioUrl) {
          res.status(400).json({ error: "Vui lòng tải lên file âm thanh mẫu (WAV/MP3)" });
          return;
        }

        const engineId: "vieneu" | "audio8" = String(body.engineId || "vieneu").toLowerCase().includes("audio8")
          ? "audio8"
          : "vieneu";
        const modelDef = deps.modelDownloadManager.getModelDef(engineId)!;
        if (!deps.modelDownloadManager.isModelInstalled(modelDef.dirs)) {
          res.status(400).json({
            error: `${modelDef.name} model is not installed. Please download it in Settings > Voice Models.`,
          });
          return;
        }

        const samplePath = resolveSamplePath(audioUrl);
        if (!samplePath || !fsImpl.existsSync(samplePath)) {
          res.status(400).json({ error: "Không tìm thấy file audio mẫu trên hệ thống." });
          return;
        }

        try {
          const duration = await deps.mediaProbe.probeDuration(samplePath);
          if (typeof duration === "number" && duration > 0 && duration < 2.8) {
            res.status(400).json({
              error: `Audio is too short (${duration.toFixed(1)}s). Minimum duration is 3s for voice cloning.`,
            });
            return;
          }
        } catch {
          // Ignore non-fatal probe failure.
        }

        const cloneId = `clone_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const language = String(body.language || "Vietnamese").trim();
        const gender = String(body.gender || "Male").trim();
        const age = String(body.age || "Middle-Aged").trim();
        const category = typeof body.category === "string" ? body.category.trim() : "";
        const description = typeof body.description === "string" ? body.description.trim() : "";
        const removeNoise = Boolean(body.removeNoise);

        fsImpl.mkdirSync(deps.paths.clonedVoicesDir, { recursive: true });
        const sampleFileName = `${cloneId}_sample.wav`;
        const sampleDest = path.join(deps.paths.clonedVoicesDir, sampleFileName);
        const normTmp = path.join(deps.paths.clonedVoicesDir, `${cloneId}_norm_tmp.wav`);
        const previewFileName = `${cloneId}_preview.mp3`;
        const previewDest = path.join(deps.paths.clonedVoicesDir, previewFileName);
        const previewCfgPath = path.join(deps.paths.clonedVoicesDir, `${cloneId}_preview_cfg.json`);

        const controller = new AbortController();
        const onClose = () => {
          if (!res.writableEnded) controller.abort();
        };
        res.on("close", onClose);

        const cleanupTemp = () => {
          for (const p of [sampleDest, normTmp, previewDest, previewCfgPath]) {
            if (fsImpl.existsSync(p)) {
              try {
                fsImpl.unlinkSync(p);
              } catch {
                // Ignore cleanup failure.
              }
            }
          }
        };

        try {
          const normDest = removeNoise ? normTmp : sampleDest;
          const ffmpegArgs = ["-v", "error", "-y", "-i", samplePath];
          if (engineId === "audio8") ffmpegArgs.push("-t", "29.5");
          ffmpegArgs.push("-ac", "1", "-ar", "44100", "-c:a", "pcm_s16le", normDest);

          try {
            await spawnWithAbort(deps.runtime.getFFmpegBin(), ffmpegArgs, {
              env: deps.runtime.getSpawnEnv(),
              timeoutMs: 30_000,
              signal: controller.signal,
              spawnFn,
            });
            if (removeNoise) {
              let denoised = false;
              const denoiseScript = resolveUnpackedScript(deps.paths, ["server", "utils", "denoise_audio.py"], fsImpl);
              if (denoiseScript) {
                try {
                  await spawnWithAbort(
                    deps.runtime.getPythonBin(),
                    ["-X", "utf8", denoiseScript, "--input", normTmp, "--output", sampleDest, "--models-dir", deps.paths.modelsDir],
                    { env: { ...deps.runtime.getSpawnEnv(), HF_HUB_OFFLINE: "1" }, timeoutMs: 45_000, signal: controller.signal, spawnFn },
                  );
                  denoised = fsImpl.existsSync(sampleDest);
                } catch (err) {
                  if ((err as { isCancelled?: boolean })?.isCancelled || controller.signal.aborted) throw err;
                }
              }
              if (!denoised) {
                await spawnWithAbort(
                  deps.runtime.getFFmpegBin(),
                  [
                    "-v",
                    "error",
                    "-y",
                    "-i",
                    normTmp,
                    "-af",
                    "highpass=f=80,afftdn=nf=-25",
                    "-ac",
                    "1",
                    "-ar",
                    "44100",
                    "-c:a",
                    "pcm_s16le",
                    sampleDest,
                  ],
                  { env: deps.runtime.getSpawnEnv(), timeoutMs: 30_000, signal: controller.signal, spawnFn },
                );
              }
              if (fsImpl.existsSync(normTmp)) {
                try {
                  fsImpl.unlinkSync(normTmp);
                } catch {
                  // Ignore temp cleanup failure.
                }
              }
            }
          } catch (err) {
            if ((err as { isCancelled?: boolean })?.isCancelled || controller.signal.aborted) {
              cleanupTemp();
              return;
            }
            if (fsImpl.existsSync(normTmp)) {
              try {
                fsImpl.unlinkSync(normTmp);
              } catch {
                // Ignore temp cleanup failure.
              }
            }
            if (path.extname(samplePath).toLowerCase() === ".wav") {
              fsImpl.copyFileSync(samplePath, sampleDest);
            } else {
              cleanupTemp();
              if (!res.headersSent) {
                res.status(422).json({ error: errorMessage(err, "Failed to convert audio sample to WAV.") });
              }
              return;
            }
          }

          if (controller.signal.aborted) {
            cleanupTemp();
            return;
          }

          const previewTextInput = String(body.previewText || "").trim();
          let refText = String(body.refText || previewTextInput || "").trim();
          if (engineId === "audio8" && !refText && fsImpl.existsSync(sampleDest) && deps.sttRunner.isAvailable()) {
            try {
              const sttRes = await deps.sttRunner.transcribeAudioFile({
                filePath: sampleDest,
                signal: controller.signal,
              });
              refText = sttRes.fullText.trim();
            } catch {
              // Non-fatal fallback.
            }
          }

          const scriptText =
            (engineId === "audio8" ? previewTextInput || refText : previewTextInput) ||
            deps.sealedCatalog.getPreviewScript({
              language,
              description,
              category: category || undefined,
              seed: cloneId,
              voiceName: name,
            }).text;

          const ttsScript = resolveUnpackedScript(
            deps.paths,
            ["server", "utils", engineId === "audio8" ? "batch_audio8_tts.py" : "batch_vieneu_tts.py"],
            fsImpl,
          );
          if (ttsScript) {
            const cfg = {
              voice: engineId === "audio8" ? name : "Minh Quân",
              refAudioPath: sampleDest,
              refText: refText || scriptText,
              speed: 1,
              gapMs: 65,
              outputAudioPath: previewDest,
              sentences: [{ id: "preview_sent_1", text: scriptText }],
            };
            fsImpl.writeFileSync(previewCfgPath, JSON.stringify(cfg, null, 2), "utf-8");
            try {
              await spawnWithAbort(deps.runtime.getPythonBin(), ["-X", "utf8", ttsScript, "--config", previewCfgPath], {
                env: { ...deps.runtime.getSpawnEnv(), HF_HUB_OFFLINE: "1" },
                timeoutMs: 120_000,
                signal: controller.signal,
                spawnFn,
              });
            } catch (err) {
              if ((err as { isCancelled?: boolean })?.isCancelled || controller.signal.aborted) {
                cleanupTemp();
                return;
              }
            } finally {
              if (fsImpl.existsSync(previewCfgPath)) {
                try {
                  fsImpl.unlinkSync(previewCfgPath);
                } catch {
                  // Ignore cleanup failure.
                }
              }
            }
          }

          if (controller.signal.aborted) {
            cleanupTemp();
            return;
          }

          const containedUpload = resolveContainedPath(samplePath, [deps.paths.uploadsDir], fsImpl);
          if (containedUpload && containedUpload !== sampleDest && !isSymlink(containedUpload, fsImpl) && fsImpl.existsSync(containedUpload)) {
            try {
              fsImpl.unlinkSync(containedUpload);
            } catch {
              // Ignore temp sample cleanup failure.
            }
          }

          const sampleUrl = `/cloned-voices/${sampleFileName}`;
          const previewUrl = fsImpl.existsSync(previewDest) ? `/cloned-voices/${previewFileName}` : sampleUrl;
          const voiceRecord = {
            id: cloneId,
            name,
            language,
            gender,
            age,
            category,
            description,
            engineId,
            refText,
            sampleUrl,
            previewUrl,
            createdAt: Date.now(),
          };

          const { readPath, writePath } = resolveClonedVoicesPaths();
          let voices: unknown[] = [];
          if (fsImpl.existsSync(readPath) && !isSymlink(readPath, fsImpl)) {
            try {
              const parsed = JSON.parse(fsImpl.readFileSync(readPath, "utf-8").replace(/^\uFEFF/, "")) as unknown;
              if (Array.isArray(parsed)) voices = parsed;
            } catch {
              voices = [];
            }
          }
          voices.unshift(voiceRecord);
          fsImpl.mkdirSync(path.dirname(writePath), { recursive: true });
          fsImpl.writeFileSync(writePath, JSON.stringify(voices, null, 2), "utf-8");

          if (controller.signal.aborted || res.writableEnded || res.destroyed) {
            cleanupTemp();
            return;
          }

          res.json({ success: true, voice: voiceRecord, voices });
        } finally {
          res.off("close", onClose);
        }
      } catch (err) {
        if (res.writableEnded || res.destroyed) return;
        if (!res.headersSent) {
          res.status(500).json({ error: errorMessage(err, "Tạo giọng clone thất bại") });
        }
      }
    }),
  );

  // 7. Delete cloned voice
  router.delete(
    "/api/cloned-voices/:id",
    asyncHandler((req, res) => {
      try {
        const id = String(req.params.id ?? "");
        const { readPath, writePath } = resolveClonedVoicesPaths();
        if (!fsImpl.existsSync(readPath) || isSymlink(readPath, fsImpl)) {
          res.json({ success: true, voices: [] });
          return;
        }
        const parsed = JSON.parse(fsImpl.readFileSync(readPath, "utf-8").replace(/^\uFEFF/, "")) as unknown;
        const voices = Array.isArray(parsed) ? parsed : [];
        const targetVoice = voices.find((v) => isPlainObject(v) && v.id === id) as Record<string, unknown> | undefined;
        if (targetVoice) {
          for (const urlField of [targetVoice.sampleUrl, targetVoice.previewUrl]) {
            if (typeof urlField === "string" && urlField) {
              const base = path.basename(urlField);
              if (!isSafeAudioFilename(base)) continue;
              const file = resolveContainedPath(
                path.join(deps.paths.clonedVoicesDir, base),
                [deps.paths.clonedVoicesDir],
                fsImpl,
              );
              if (file && !isSymlink(file, fsImpl) && fsImpl.existsSync(file)) {
                try {
                  fsImpl.unlinkSync(file);
                } catch {
                  // Ignore unlink failure.
                }
              }
            }
          }
        }
        const nextVoices = voices.filter((v) => !isPlainObject(v) || v.id !== id);
        fsImpl.mkdirSync(path.dirname(writePath), { recursive: true });
        fsImpl.writeFileSync(writePath, JSON.stringify(nextVoices, null, 2), "utf-8");
        res.json({ success: true, voices: nextVoices });
      } catch (err) {
        res.status(500).json({ error: errorMessage(err, "Failed to delete cloned voice") });
      }
    }),
  );

  return router;
}
