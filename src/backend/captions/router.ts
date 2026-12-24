import { spawn as nodeSpawn } from "node:child_process";
import crypto from "node:crypto";
import nodeFs from "node:fs";
import path from "node:path";
import express, { type Router } from "express";
import { isValidProjectId } from "../../shared/contracts";
import { HttpError, errorMessage } from "../core/errors";
import { isSymlink, resolveContainedPath, type BackendPaths } from "../core/paths";
import type { SettingsService } from "../core/settings";
import type { ApprovedExportDirStore } from "../export/approved-dirs";
import type { MediaProbeService } from "../media/ffprobe";
import type { DirectLinkRegistry } from "../media/direct-links";
import { resolveMediaFilePath } from "../media/url";
import type { RuntimeService } from "../platform/runtime";
import { spawnWithAbort, type SttRunner } from "../platform/stt-runner";
import { resolveProjectMediaPath, verifyProjectOrDirectLinkPath } from "../projects/media-path";
import type { ProjectStore } from "../projects/store";

export interface CaptionsRouterDeps {
  paths: BackendPaths;
  settings: Pick<SettingsService, "read">;
  runtime: Pick<RuntimeService, "getFFmpegBin" | "getSpawnEnv" | "getSttBin">;
  mediaProbe?: Pick<MediaProbeService, "probeDuration">;
  projectStore?: Pick<ProjectStore, "findExistingProjectDir" | "readProjectConfig">;
  directLinks?: Pick<DirectLinkRegistry, "isAllowed">;
  approvedExportDirs?: Pick<ApprovedExportDirStore, "getAllowedRoots">;
  sttRunner: Pick<SttRunner, "isAvailable" | "getModelPath" | "isModelCached" | "transcribeAudioFile">;
  fetch?: typeof globalThis.fetch;
  fs?: typeof nodeFs;
  spawnFn?: typeof nodeSpawn;
  now?: () => number;
}

export interface CaptionsRouterHandle {
  router: Router;
  dispose: () => void;
}

interface CaptionWord {
  word: string;
  start: number;
  end: number;
}

interface CaptionSegment {
  text: string;
  start: number;
  duration: number;
  end: number;
  sourceType: "video" | "audio";
  sourceTrackIndex: number;
  sourceClipId?: string;
  words?: CaptionWord[];
}

interface AudioClipInput {
  id?: string;
  clipId?: string;
  assetId?: string;
  projectId?: string;
  type?: string;
  url?: string;
  originalUrl?: string;
  base64Data?: string;
  timelineStart?: number;
  timelineDuration?: number;
  duration?: number;
  mediaOffset?: number;
  speed?: number;
  volume?: number;
  trackIndex?: number;
}

interface WhisperModelTier {
  id: string;
  label: string;
  description: string;
  hfModelId: string;
  approxSizeMb: number;
  recommended: boolean;
}

const WHISPER_SMALL_TIER: WhisperModelTier = {
  id: "whisper-small",
  label: "Whisper Small int8",
  description: "Universal (~240 MB) · Accurate Vietnamese & English with word timestamps",
  hfModelId: "onnx-community/whisper-small_timestamped",
  approxSizeMb: 240,
  recommended: true,
};

function cleanCaptionText(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/\[_[^\]]*\]/g, " ")
    .replace(/_TT_\d+/g, " ")
    .replace(/[,.?!;:…—–~"“”«»()[\]{}，。！？；：、（）।॥،؛؟¿¡]/g, "")
    .replace(/(^|\s)'|'(\s|$)/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

function isBuiltInSfxOrMusic(clip: AudioClipInput): boolean {
  const url = String(clip.url || clip.originalUrl || "").toLowerCase();
  return (
    url.includes("/audio/sfx/") ||
    url.includes("/sound-effects/") ||
    url.includes("/audio/music/") ||
    /_sfx\.(mp3|wav|ogg|m4a)$/i.test(url)
  );
}

function extractProjectIdFromUrl(rawUrl: string): string | undefined {
  const match = /\/projects\/([^/]+)\//i.exec(rawUrl);
  return match?.[1] && isValidProjectId(match[1]) ? match[1] : undefined;
}

function isCancelledError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const typed = err as { isCancelled?: unknown; name?: unknown; message?: unknown };
  if (typed.isCancelled === true || typed.name === "AbortError") return true;
  return typeof typed.message === "string" && /cancel|abort/i.test(typed.message);
}

function splitTranscriptToSegments(
  fullText: string,
  durationSec: number,
): Array<{ text: string; start: number; end: number; duration: number; words?: CaptionWord[] }> {
  const cleaned = cleanCaptionText(fullText);
  if (!cleaned) return [];
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const totalDur = Math.max(0.4, durationSec > 0 ? durationSec : Math.max(1.2, words.length * 0.45));
  const chunkSize = 8;
  const chunks: string[][] = [];
  for (let i = 0; i < words.length; i += chunkSize) {
    chunks.push(words.slice(i, i + chunkSize));
  }
  const segments: Array<{ text: string; start: number; end: number; duration: number; words?: CaptionWord[] }> = [];
  let cursor = 0;
  for (const chunk of chunks) {
    const frac = chunk.length / words.length;
    const segDur = Math.max(0.15, totalDur * frac);
    const start = parseFloat(cursor.toFixed(3));
    const end = parseFloat(Math.min(totalDur, cursor + segDur).toFixed(3));
    const wordDur = segDur / chunk.length;
    const wordItems: CaptionWord[] = chunk.map((w, idx) => ({
      word: w,
      start: parseFloat((start + idx * wordDur).toFixed(3)),
      end: parseFloat(Math.max(start + idx * wordDur + 0.02, start + (idx + 1) * wordDur).toFixed(3)),
    }));
    segments.push({
      text: chunk.join(" "),
      start,
      end,
      duration: parseFloat(Math.max(0.15, end - start).toFixed(3)),
      words: wordItems,
    });
    cursor += segDur;
  }
  return segments;
}

function normalizeCaptionTimings(items: CaptionSegment[]): CaptionSegment[] {
  items.sort((a, b) => a.start - b.start);
  for (let i = 0; i < items.length; i += 1) {
    const cur = items[i]!;
    const next = items[i + 1];
    if (next) {
      if (cur.end > next.start) {
        const minEnd = parseFloat((cur.start + 0.08).toFixed(2));
        if (next.start >= minEnd) {
          cur.end = parseFloat(Math.max(minEnd, next.start - 0.01).toFixed(2));
        } else if (next.end - minEnd >= 0.15) {
          cur.end = minEnd;
          next.start = minEnd;
        } else {
          cur.end = parseFloat(Math.max(cur.start + 0.04, next.start).toFixed(2));
          if (next.start < cur.end) {
            next.start = cur.end;
            if (next.end < next.start + 0.04) {
              next.end = parseFloat((next.start + 0.04).toFixed(2));
            }
          }
        }
      } else {
        const gap = next.start - cur.end;
        if (gap > 0 && gap <= 0.12) {
          cur.end = parseFloat(next.start.toFixed(2));
        }
      }
    }
    cur.duration = parseFloat(Math.max(0.04, cur.end - cur.start).toFixed(2));
  }
  return items;
}

export function createCaptionsRouter(deps: CaptionsRouterDeps): CaptionsRouterHandle {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const spawnFn = deps.spawnFn ?? nodeSpawn;
  const now = deps.now ?? Date.now;
  const fetchFn = deps.fetch ?? globalThis.fetch;
  const jsonParser = express.json({ limit: "20mb" });

  let progressState = {
    active: false,
    phase: "idle",
    progress: 0,
    message: "",
    modelTier: WHISPER_SMALL_TIER.id,
    device: process.platform === "win32" ? "dml" : "cpu",
    updatedAt: now(),
  };

  let activeController: AbortController | null = null;

  const updateProgress = (patch: Partial<typeof progressState>) => {
    progressState = { ...progressState, ...patch, updatedAt: now() };
  };

  const cancelActive = (): boolean => {
    const hadActive = Boolean(activeController && !activeController.signal.aborted);
    if (activeController) {
      activeController.abort();
    }
    updateProgress({ active: false, phase: "cancelled", progress: 0, message: "Cancelled" });
    return hadActive;
  };

  const isOnnxModelCachedLocal = (onnxBaseDir: string): boolean => {
    const modelRoot = path.join(onnxBaseDir, ...WHISPER_SMALL_TIER.hfModelId.split("/"));
    const verifiedPath = path.join(modelRoot, ".verified.json");
    if (!fsImpl.existsSync(verifiedPath) || isSymlink(verifiedPath, fsImpl)) return false;
    try {
      const parsed = JSON.parse(fsImpl.readFileSync(verifiedPath, "utf8")) as {
        files?: Array<{ name?: string; size?: number }>;
      };
      const onnxDir = path.join(modelRoot, "onnx");
      if (!Array.isArray(parsed.files) || parsed.files.length === 0) return false;
      for (const file of parsed.files) {
        if (!file?.name) return false;
        const target = path.join(onnxDir, file.name);
        if (!fsImpl.existsSync(target) || isSymlink(target, fsImpl)) return false;
        const stat = fsImpl.statSync(target);
        if (stat.size !== file.size || stat.size <= 0) return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  router.get("/api/auto-captions/whisper-models", (_req, res) => {
    try {
      const onnxCacheDir = path.join(deps.paths.modelsDir, "whisper-onnx");
      const cached = isOnnxModelCachedLocal(onnxCacheDir) || deps.sttRunner.isModelCached();
      res.json({
        success: true,
        cacheDir: onnxCacheDir,
        defaultTier: WHISPER_SMALL_TIER.id,
        activeDevice: process.platform === "win32" ? "dml" : "cpu",
        tiers: [
          {
            id: WHISPER_SMALL_TIER.id,
            label: WHISPER_SMALL_TIER.label,
            description: WHISPER_SMALL_TIER.description,
            approxSizeMb: WHISPER_SMALL_TIER.approxSizeMb,
            recommended: WHISPER_SMALL_TIER.recommended,
            cached,
          },
        ],
      });
    } catch (err) {
      res.status(500).json({ success: false, error: errorMessage(err, "Failed to read Whisper status") });
    }
  });

  router.get("/api/auto-captions/progress", (_req, res) => {
    res.json({ success: true, ...progressState });
  });

  router.post("/api/auto-captions/cancel", (_req, res) => {
    const killed = cancelActive();
    res.json({ success: true, killed });
  });

  router.post("/api/auto-captions", jsonParser, async (req, res) => {
    const body = (req.body && typeof req.body === "object" ? req.body : {}) as {
      audioClips?: AudioClipInput[];
      language?: string;
      apiKey?: string;
      captionModel?: string;
      whisperModel?: string;
      projectId?: string;
    };

    const rawClips = Array.isArray(body.audioClips) ? body.audioClips : [];
    const audioClips = rawClips.filter(
      (item): item is AudioClipInput => Boolean(item) && typeof item === "object" && !Array.isArray(item),
    );
    if (audioClips.length === 0) {
      res.status(400).json({ error: "No audio tracks found on Timeline to extract captions." });
      return;
    }

    if (activeController && !activeController.signal.aborted) {
      activeController.abort();
    }
    const controller = new AbortController();
    activeController = controller;

    const onClientClose = () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    };
    res.on("close", onClientClose);

    const tempFiles: string[] = [];
    const ensureCacheDir = (): string => {
      if (isSymlink(deps.paths.cacheDir, fsImpl)) {
        throw new HttpError(403, "Access denied: symlinked cache directory");
      }
      if (!fsImpl.existsSync(deps.paths.cacheDir)) {
        fsImpl.mkdirSync(deps.paths.cacheDir, { recursive: true });
      }
      return deps.paths.cacheDir;
    };

    const resolveClipAudioFile = async (
      clip: AudioClipInput,
      mediaOffset: number,
      sliceDuration: number,
    ): Promise<string | null> => {
      const cacheDir = ensureCacheDir();
      if (typeof clip.base64Data === "string" && clip.base64Data.length > 50) {
        const cleaned = clip.base64Data.replace(/^data:[^;]+;base64,/, "");
        const tmpBin = path.join(cacheDir, `stt_b64_${crypto.randomUUID()}.bin`);
        const tmpWav = path.join(cacheDir, `stt_b64_${crypto.randomUUID()}.wav`);
        fsImpl.writeFileSync(tmpBin, Buffer.from(cleaned, "base64"));
        tempFiles.push(tmpBin);
        const args = ["-y", "-v", "error"];
        if (mediaOffset > 0.01) args.push("-ss", mediaOffset.toFixed(3));
        args.push("-i", tmpBin);
        if (sliceDuration > 0.05) args.push("-t", sliceDuration.toFixed(3));
        args.push("-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", tmpWav);
        await spawnWithAbort(deps.runtime.getFFmpegBin(), args, {
          env: deps.runtime.getSpawnEnv(),
          timeoutMs: 60_000,
          signal: controller.signal,
          spawnFn,
        });
        tempFiles.push(tmpWav);
        return tmpWav;
      }

      const rawUrl = String(clip.url || clip.originalUrl || "").trim();
      if (!rawUrl) return null;

      const explicitProjectId =
        (typeof clip.projectId === "string" && clip.projectId.trim()) ||
        (typeof body.projectId === "string" && body.projectId.trim()) ||
        "";
      if (explicitProjectId && !isValidProjectId(explicitProjectId)) {
        throw new HttpError(400, "Invalid projectId");
      }
      const projectId = (explicitProjectId || extractProjectIdFromUrl(rawUrl)) ?? undefined;

      let resolvedSource: string | null = null;
      if (projectId && deps.projectStore) {
        const projectDir = deps.projectStore.findExistingProjectDir(projectId);
        if (projectDir) {
          let mediaAssets: Array<{ id?: string; url?: string; filePath?: string }> = [];
          try {
            const cfg = deps.projectStore.readProjectConfig(projectId);
            if (cfg && Array.isArray(cfg.mediaAssets)) {
              mediaAssets = cfg.mediaAssets as Array<{ id?: string; url?: string; filePath?: string }>;
            }
          } catch {
            // Fall back to direct path resolution within projectDir.
          }
          resolvedSource = resolveProjectMediaPath({
            paths: deps.paths,
            directLinks: deps.directLinks,
            approvedExportDirs: deps.approvedExportDirs,
            projectId,
            projectDir,
            rawUrl,
            assetId: clip.assetId,
            mediaAssets,
            resolveProjectDir: (id) => deps.projectStore?.findExistingProjectDir(id) ?? null,
            fs: fsImpl,
          });
        }
      }

      if (!resolvedSource) {
        const candidatePath = resolveMediaFilePath({ url: rawUrl, assetId: clip.assetId }, [], {
          projectId,
          resolveProjectDir: (id) => deps.projectStore?.findExistingProjectDir(id) ?? null,
          fs: fsImpl,
        });
        if (candidatePath) {
          resolvedSource = verifyProjectOrDirectLinkPath(
            candidatePath,
            null,
            {
              paths: deps.paths,
              directLinks: deps.directLinks,
              approvedExportDirs: deps.approvedExportDirs,
            },
            fsImpl,
          );
        }
      }

      if (!resolvedSource) {
        throw new HttpError(403, "Access denied: unauthorized media path");
      }

      if (mediaOffset > 0.01 || sliceDuration > 0.05 || clip.type === "video") {
        const slicedWav = path.join(cacheDir, `stt_slice_${crypto.randomUUID()}.wav`);
        const args = ["-y", "-v", "error"];
        if (mediaOffset > 0.01) {
          args.push("-ss", mediaOffset.toFixed(3));
        }
        args.push("-i", resolvedSource);
        if (sliceDuration > 0.05) {
          args.push("-t", sliceDuration.toFixed(3));
        }
        args.push("-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", slicedWav);
        await spawnWithAbort(deps.runtime.getFFmpegBin(), args, {
          env: deps.runtime.getSpawnEnv(),
          timeoutMs: 60_000,
          signal: controller.signal,
          spawnFn,
        });
        tempFiles.push(slicedWav);
        return slicedWav;
      }

      return resolvedSource;
    };

    const transcribeSingleSource = async (
      filePath: string,
      language: string,
      captionModel: string,
      whisperModel: string,
      apiKey: string | undefined,
      fallbackDurationSec: number,
    ): Promise<{
      segments: Array<{ text: string; start: number; end: number; duration: number; words?: CaptionWord[] }>;
      usedModel: string;
      usedRoute: string;
      usedDevice: string;
    }> => {
      if (captionModel.startsWith("gemini-") && apiKey && fetchFn) {
        if (!/^gemini-[a-z0-9._-]{1,63}$/i.test(captionModel)) {
          throw new HttpError(400, "Invalid Gemini captionModel");
        }
        const stat = fsImpl.statSync(filePath);
        if (stat.size > 15 * 1024 * 1024) {
          throw new HttpError(413, "Audio payload exceeds Gemini 15 MiB limit");
        }
        const audioBytes = fsImpl.readFileSync(filePath);
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(captionModel)}:generateContent`;
        const response = await fetchFn(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(120_000)]),
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    inlineData: {
                      mimeType: "audio/wav",
                      data: audioBytes.toString("base64"),
                    },
                  },
                  {
                    text: `Transcribe verbatim spoken words as JSON array [{"text":string,"start":number,"end":number}]. Language: ${language}. Return [] if no speech.`,
                  },
                ],
              },
            ],
            generationConfig: { responseMimeType: "application/json" },
          }),
        });
        if (!response.ok) {
          throw new Error(`Gemini STT failed (HTTP ${response.status})`);
        }
        const json = (await response.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = (json.candidates?.[0]?.content?.parts?.[0]?.text ?? "[]")
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/i, "")
          .trim();
        const parsed = JSON.parse(rawText || "[]") as Array<{ text?: string; start?: number; end?: number }>;
        const segs = Array.isArray(parsed)
          ? parsed
              .map((item) => {
                const start = Math.max(0, Number(item.start ?? 0));
                const end = Math.max(start + 0.1, Number(item.end ?? start + 1.2));
                return {
                  text: cleanCaptionText(String(item.text ?? "")),
                  start,
                  end,
                  duration: parseFloat((end - start).toFixed(3)),
                };
              })
              .filter((item) => item.text.length > 0)
          : [];
        return {
          segments: segs,
          usedModel: captionModel,
          usedRoute: "GEMINI_CLOUD",
          usedDevice: "cloud",
        };
      }

      const result = await deps.sttRunner.transcribeAudioFile({
        filePath,
        language,
        signal: controller.signal,
      });
      const segments = splitTranscriptToSegments(result.fullText, result.durationSec || fallbackDurationSec);
      return {
        segments,
        usedModel: whisperModel,
        usedRoute: "LOCAL_NATIVE_STT",
        usedDevice: process.platform === "win32" ? "dml" : "cpu",
      };
    };

    try {
      const settings = deps.settings.read();
      const settingsRec = settings as Record<string, unknown>;
      const language = String(body.language || "auto");
      const captionModel = String(body.captionModel || settingsRec.selectedCaptionModel || "auto");
      const whisperModel = String(
        body.whisperModel || settingsRec.selectedWhisperModel || WHISPER_SMALL_TIER.id,
      );
      const apiKey =
        (typeof body.apiKey === "string" && body.apiKey.trim()) ||
        (typeof process.env.GEMINI_API_KEY === "string" && process.env.GEMINI_API_KEY.trim()) ||
        (typeof settingsRec.apiKey === "string" && settingsRec.apiKey.trim()) ||
        undefined;

      const longSpeechClips = audioClips.filter(
        (clip) =>
          clip.type === "audio" &&
          !isBuiltInSfxOrMusic(clip) &&
          (clip.volume === undefined || clip.volume >= 0.4) &&
          (clip.timelineDuration || clip.duration || 0) >= 4,
      );

      updateProgress({
        active: true,
        phase: "preparing",
        progress: 3,
        message: "Generating captions...",
        modelTier: whisperModel,
      });

      const preparedClips: Array<{
        clip: AudioClipInput;
        timelineStart: number;
        timelineDuration: number;
        mediaOffset: number;
        speed: number;
        sliceDuration: number;
      }> = [];

      for (const clip of audioClips) {
        const rawStart = Number(clip.timelineStart);
        const rawDur = Number(clip.timelineDuration ?? clip.duration);
        const rawOffset = Number(clip.mediaOffset);
        const rawSpeed = Number(clip.speed);
        const timelineStart = Number.isFinite(rawStart) && rawStart >= 0 ? rawStart : 0;
        const timelineDuration = Number.isFinite(rawDur) && rawDur > 0 ? rawDur : 0;
        const mediaOffset = Number.isFinite(rawOffset) && rawOffset >= 0 ? rawOffset : 0;
        const speed = Number.isFinite(rawSpeed) && rawSpeed > 0 ? Math.max(0.1, Math.min(16, rawSpeed)) : 1;
        const sliceDuration = timelineDuration * speed;
        const timelineEnd = timelineStart + timelineDuration;

        if (clip.type === "audio" && isBuiltInSfxOrMusic(clip)) continue;
        if (
          clip.type === "audio" &&
          timelineDuration <= 2.5 &&
          longSpeechClips.some((other) => {
            if (other === clip || (other.clipId && other.clipId === clip.clipId)) return false;
            const otherStart = Number(other.timelineStart || 0);
            const otherEnd = otherStart + Number(other.timelineDuration || other.duration || 0);
            return timelineStart < otherEnd - 0.05 && timelineEnd > otherStart + 0.05;
          })
        ) {
          continue;
        }
        preparedClips.push({ clip, timelineStart, timelineDuration, mediaOffset, speed, sliceDuration });
      }

      const videoGroup = preparedClips.filter((item) => item.clip.type === "video");
      const audioGroup = preparedClips.filter((item) => item.clip.type !== "video");
      const groups: Array<{
        groupType: "video" | "audio";
        items: typeof preparedClips;
        weight: number;
      }> = [];
      if (videoGroup.length > 0) {
        groups.push({
          groupType: "video",
          items: videoGroup,
          weight: videoGroup.reduce((sum, item) => sum + Math.max(1, item.timelineDuration || 5), 0),
        });
      }
      if (audioGroup.length > 0) {
        groups.push({
          groupType: "audio",
          items: audioGroup,
          weight: audioGroup.reduce((sum, item) => sum + Math.max(1, item.timelineDuration || 5), 0),
        });
      }

      const collected: CaptionSegment[] = [];
      let usedModel = whisperModel;
      let usedRoute = "LOCAL_NATIVE_STT";
      let usedDevice: string | undefined = process.platform === "win32" ? "dml" : "cpu";
      const cache = new Map<string, Awaited<ReturnType<typeof transcribeSingleSource>>>();
      const totalWeight = groups.reduce((sum, g) => sum + g.weight, 0);
      let completedWeight = 0;

      for (const group of groups) {
        if (controller.signal.aborted) {
          res.status(499).json({ success: false, error: "Cancelled by user." });
          return;
        }

        const rangeStart = Math.round(5 + (completedWeight / Math.max(1, totalWeight)) * 91);
        const rangeEnd = Math.round(5 + ((completedWeight + group.weight) / Math.max(1, totalWeight)) * 91);
        completedWeight += group.weight;

        const isAutoLang = language.trim().toLowerCase() === "auto";
        const uniqueSources = new Set(
          group.items.map((item) => item.clip.assetId || item.clip.originalUrl || item.clip.url),
        ).size;

        let mixedWav: { wavPath: string; maxTimelineEnd: number } | null = null;
        if (group.items.length >= 2 && !(isAutoLang && uniqueSources >= 2)) {
          try {
            const resolvedItems: Array<{
              filePath: string;
              timelineStart: number;
              timelineDuration: number;
              speed: number;
            }> = [];
            for (const item of group.items) {
              const filePath = await resolveClipAudioFile(item.clip, item.mediaOffset, item.sliceDuration);
              if (filePath) {
                resolvedItems.push({
                  filePath,
                  timelineStart: Math.max(0, item.timelineStart),
                  timelineDuration: Math.max(0.1, item.timelineDuration),
                  speed: item.speed,
                });
              }
            }
            if (resolvedItems.length >= 2) {
              const mixWavPath = path.join(ensureCacheDir(), `stt_grp_${crypto.randomUUID()}.wav`);
              tempFiles.push(mixWavPath);
              const ffArgs = ["-y", "-v", "error"];
              const filterChains: string[] = [];
              const mixInputs: string[] = [];
              let maxEnd = 0;
              resolvedItems.forEach((entry, idx) => {
                ffArgs.push("-i", entry.filePath);
                const chain = ["aformat=sample_rates=16000:channel_layouts=mono"];
                if (Math.abs(entry.speed - 1) > 0.01) {
                  chain.push(`atempo=${Math.max(0.5, Math.min(2, entry.speed)).toFixed(3)}`);
                }
                const delayMs = Math.round(entry.timelineStart * 1000);
                if (delayMs > 0) chain.push(`adelay=${delayMs}:all=1`);
                filterChains.push(`[${idx}:a]${chain.join(",")}[a${idx}]`);
                mixInputs.push(`[a${idx}]`);
                maxEnd = Math.max(maxEnd, entry.timelineStart + entry.timelineDuration);
              });
              const filterComplex = `${filterChains.join(";")};${mixInputs.join("")}amix=inputs=${resolvedItems.length}:duration=longest:dropout_transition=0:normalize=0[aout]`;
              ffArgs.push("-filter_complex", filterComplex, "-map", "[aout]", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", mixWavPath);
              await spawnWithAbort(deps.runtime.getFFmpegBin(), ffArgs, {
                env: deps.runtime.getSpawnEnv(),
                timeoutMs: 90_000,
                signal: controller.signal,
                spawnFn,
              });
              mixedWav = { wavPath: mixWavPath, maxTimelineEnd: maxEnd };
            }
          } catch (err) {
            if (err instanceof HttpError || controller.signal.aborted || isCancelledError(err)) {
              throw err;
            }
            mixedWav = null;
          }
        }

        if (mixedWav) {
          updateProgress({
            active: true,
            phase: "transcribing",
            progress: Math.min(96, rangeEnd),
            message: "Generating captions...",
          });
          const sttResult = await transcribeSingleSource(
            mixedWav.wavPath,
            language,
            captionModel,
            whisperModel,
            apiKey,
            mixedWav.maxTimelineEnd,
          );
          usedModel = sttResult.usedModel;
          usedRoute = sttResult.usedRoute;
          usedDevice = sttResult.usedDevice;
          for (const seg of sttResult.segments) {
            if (mixedWav.maxTimelineEnd > 0 && seg.start >= mixedWav.maxTimelineEnd - 0.05) continue;
            const end = mixedWav.maxTimelineEnd > 0 ? Math.min(mixedWav.maxTimelineEnd, seg.end) : seg.end;
            const dur = Math.max(0.15, end - seg.start);
            const text = cleanCaptionText(seg.text);
            if (!text) continue;
            collected.push({
              text,
              start: parseFloat(seg.start.toFixed(2)),
              duration: parseFloat(dur.toFixed(2)),
              end: parseFloat((seg.start + dur).toFixed(2)),
              sourceType: group.groupType,
              sourceTrackIndex: group.items[0]?.clip.trackIndex ?? 0,
              sourceClipId: group.items[0]?.clip.clipId || group.items[0]?.clip.id,
              words: seg.words?.length ? seg.words : undefined,
            });
          }
          continue;
        }

        let itemWeightDone = 0;
        for (const item of group.items) {
          if (controller.signal.aborted) {
            res.status(499).json({ success: false, error: "Cancelled by user." });
            return;
          }
          const itemWeight = Math.max(1, item.timelineDuration || 5);
          const itemEndPct = Math.round(
            rangeStart + ((itemWeightDone + itemWeight) / Math.max(1, group.weight)) * Math.max(1, rangeEnd - rangeStart),
          );
          itemWeightDone += itemWeight;

          const cacheKey = `${item.clip.assetId || item.clip.originalUrl || item.clip.url}_${item.mediaOffset.toFixed(2)}_${item.sliceDuration.toFixed(2)}_${whisperModel}_${language.toLowerCase()}`;
          let sttResult = cache.get(cacheKey);
          if (!sttResult) {
            updateProgress({
              active: true,
              phase: "transcribing",
              progress: Math.min(96, itemEndPct),
              message: "Generating captions...",
            });
            const audioFile = await resolveClipAudioFile(item.clip, item.mediaOffset, item.sliceDuration);
            if (!audioFile) continue;
            sttResult = await transcribeSingleSource(
              audioFile,
              language,
              captionModel,
              whisperModel,
              apiKey,
              item.sliceDuration,
            );
            cache.set(cacheKey, sttResult);
          }

          usedModel = sttResult.usedModel;
          usedRoute = sttResult.usedRoute;
          usedDevice = sttResult.usedDevice;

          for (const seg of sttResult.segments) {
            if (item.sliceDuration > 0 && seg.start >= item.sliceDuration - 0.05) continue;
            const rawEnd = item.sliceDuration > 0 ? Math.min(item.sliceDuration, seg.end) : seg.end;
            const rawDur = Math.max(0.15, rawEnd - seg.start);
            const timelineStart = item.timelineStart + seg.start / item.speed;
            const timelineDur = Math.max(0.15, rawDur / item.speed);
            const text = cleanCaptionText(seg.text);
            if (!text) continue;
            const mappedWords = seg.words
              ?.map((w) => ({
                word: cleanCaptionText(w.word),
                start: parseFloat(Math.max(0, (w.start - seg.start) / item.speed).toFixed(3)),
                end: parseFloat(Math.max(0.02, (w.end - seg.start) / item.speed).toFixed(3)),
              }))
              .filter((w) => w.word.length > 0);
            collected.push({
              text,
              start: parseFloat(timelineStart.toFixed(2)),
              duration: parseFloat(timelineDur.toFixed(2)),
              end: parseFloat((timelineStart + timelineDur).toFixed(2)),
              sourceType: group.groupType,
              sourceTrackIndex: item.clip.trackIndex ?? 0,
              sourceClipId: item.clip.clipId || item.clip.id,
              words: mappedWords?.length ? mappedWords : undefined,
            });
          }
        }
      }

      if (collected.length === 0) {
        if (activeController === controller) {
          updateProgress({ active: false, phase: "done", progress: 100, message: "No speech detected." });
        }
        res.status(400).json({ error: "Could not recognize any speech in the audio tracks." });
        return;
      }

      const videoCaptions = normalizeCaptionTimings(collected.filter((c) => c.sourceType === "video"));
      const audioCaptions = normalizeCaptionTimings(collected.filter((c) => c.sourceType !== "video"));
      const captions = [...audioCaptions, ...videoCaptions];

      if (activeController === controller) {
        updateProgress({ active: false, phase: "done", progress: 100, message: "Generating captions..." });
      }
      res.json({
        success: true,
        captions,
        segments: captions,
        usedModel,
        usedRoute,
        usedDevice,
        message: `Successfully recognized ${captions.length} captions!`,
      });
    } catch (err) {
      if (controller.signal.aborted || isCancelledError(err)) {
        if (activeController === controller) {
          updateProgress({ active: false, phase: "cancelled", progress: 0, message: "Cancelled by user." });
        }
        if (!res.writableEnded) {
          res.status(499).json({ success: false, error: "Cancelled by user." });
        }
        return;
      }
      if (err instanceof HttpError) {
        if (activeController === controller) {
          updateProgress({ active: false, phase: "error", progress: 0, message: err.message });
        }
        if (!res.writableEnded) {
          res.status(err.status).json({ error: err.message });
        }
        return;
      }
      const message = errorMessage(err, "Failed to generate auto captions");
      if (activeController === controller) {
        updateProgress({ active: false, phase: "error", progress: 0, message });
      }
      if (!res.writableEnded) {
        res.status(500).json({ error: message });
      }
    } finally {
      res.off("close", onClientClose);
      if (activeController === controller) {
        activeController = null;
      }
      for (const file of tempFiles) {
        if (fsImpl.existsSync(file)) {
          try {
            const safe = resolveContainedPath(file, [deps.paths.cacheDir], fsImpl);
            if (safe) fsImpl.unlinkSync(safe);
          } catch {
            // Ignore temp cleanup failure.
          }
        }
      }
    }
  });

  return {
    router,
    dispose: () => {
      cancelActive();
    },
  };
}
