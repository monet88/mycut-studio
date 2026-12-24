import { spawn as nodeSpawn } from "node:child_process";
import nodeFs from "node:fs";
import os from "node:os";
import path from "node:path";
import express, { type Router } from "express";
import { asyncHandler, errorMessage } from "../core/errors";
import { isSymlink, resolveContainedPath, type BackendPaths } from "../core/paths";
import type { SettingsService } from "../core/settings";
import type { DirectLinkRegistry } from "../media/direct-links";
import type { MediaProbeService } from "../media/ffprobe";
import type { RuntimeService } from "../platform/runtime";
import { resolveUnpackedScript, spawnWithAbort } from "../platform/stt-runner";
import type { ProjectStore } from "../projects/store";
import type { ModelDownloadManager } from "./download-manager";
import { synthesizeEdgeTts, synthesizeEdgeTtsBatch } from "./edge-tts";
import { isSafeAudioFilename, serveAudioFileWithRange } from "./range-stream";

export interface VoiceStudioRouterDeps {
  paths: BackendPaths;
  settings: Pick<SettingsService, "read" | "write">;
  runtime: Pick<RuntimeService, "getPythonBin" | "getFFmpegBin" | "getFFprobeBin" | "getSpawnEnv" | "getConfiguredTtsDevice" | "getResolvedAutoTtsDevice">;
  mediaProbe: Pick<MediaProbeService, "probeDuration">;
  directLinks: Pick<DirectLinkRegistry, "add">;
  projectStore: Pick<ProjectStore, "createProject" | "findExistingProjectDir" | "updateConfig">;
  modelDownloadManager: ModelDownloadManager;
  fetch?: typeof globalThis.fetch;
  fs?: typeof nodeFs;
  spawnFn?: typeof nodeSpawn;
}

interface ParsedSentence {
  id: string;
  text: string;
  isSilence?: boolean;
  duration?: number;
  gapAfterMs: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function readJsonArrayFile(filePath: string, fsImpl: typeof nodeFs): unknown[] {
  if (!fsImpl.existsSync(filePath) || isSymlink(filePath, fsImpl)) return [];
  try {
    const parsed = JSON.parse(fsImpl.readFileSync(filePath, "utf-8").replace(/^\uFEFF/, "")) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function resolveHistoryPaths(paths: BackendPaths, fsImpl: typeof nodeFs): { readPath: string; writePath: string } {
  const primaryPath = path.join(paths.voiceStudioDir, "tts_history.json");
  const legacyPath = path.join(paths.appDataDir, "tts_history.json");
  const readPath = fsImpl.existsSync(primaryPath) ? primaryPath : fsImpl.existsSync(legacyPath) ? legacyPath : primaryPath;
  return { readPath, writePath: primaryPath };
}

function parseNumOr(value: unknown, fallback: number): number {
  if (value === "" || value === null || value === undefined) return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function computeModelSampling(engine: string, stability: unknown, similarity: unknown) {
  const rawStab = stability === "" || stability === null || stability === undefined ? NaN : Number(stability);
  const rawSim = similarity === "" || similarity === null || similarity === undefined ? NaN : Number(similarity);
  const stab = Number.isFinite(rawStab) ? Math.min(100, Math.max(0, rawStab)) : 50;
  const sim = Number.isFinite(rawSim) ? Math.min(100, Math.max(0, rawSim)) : 75;
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

  if (engine === "audio8") {
    const temperature = stab <= 50 ? lerp(0.95, 0.7, stab / 50) : lerp(0.7, 0.35, (stab - 50) / 50);
    const topP = sim <= 75 ? lerp(0.96, 0.9, sim / 75) : lerp(0.9, 0.8, (sim - 75) / 25);
    const topK = Math.round(sim <= 75 ? lerp(80, 50, sim / 75) : lerp(50, 25, (sim - 75) / 25));
    return { temperature: Number(temperature.toFixed(3)), topP: Number(topP.toFixed(3)), topK };
  }

  const temperature = stab <= 50 ? lerp(1, 0.8, stab / 50) : lerp(0.8, 0.45, (stab - 50) / 50);
  const topP = sim <= 75 ? lerp(0.98, 0.95, sim / 75) : lerp(0.95, 0.86, (sim - 75) / 25);
  const topK = Math.round(sim <= 75 ? lerp(45, 25, sim / 75) : lerp(25, 12, (sim - 75) / 25));
  return { temperature: Number(temperature.toFixed(3)), topP: Number(topP.toFixed(3)), topK };
}

function parseInlinePauseSentences(
  text: string,
  defaultGapMs: number,
  engine: string,
): { sentenceList: ParsedSentence[]; hasInlinePauses: boolean; plainTextForSingle: string } {
  const pauseRe =
    /<break\s+time\s*=\s*(?:"((?:\d+(?:\.\d+)?|\.\d+))\s*(ms|s)"|'((?:\d+(?:\.\d+)?|\.\d+))\s*(ms|s)'|((?:\d+(?:\.\d+)?|\.\d+))\s*(ms|s))\s*\/?>|\[pause_((?:\d+(?:\.\d+)?|\.\d+))\s*(ms|s)?\]/gi;
  const sentenceList: ParsedSentence[] = [];
  let hasInlinePauses = false;
  let trailingPauseAssigned = false;
  let lastIdx = 0;
  let leadingSilenceMs = 0;
  const plainParts: string[] = [];

  const pushTextSegment = (segment: string) => {
    const trimmed = segment.trim();
    if (!trimmed) return;
    plainParts.push(trimmed);
    const sentinel = "\uE000";
    const protectedText = trimmed
      .replace(/\b(?:[A-Z]\.){2,}(?=\s)/g, (m) => m.replace(/\./g, sentinel))
      .replace(
        /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|No|Inc|Ltd|Co|Gen|Gov|Sen|Rep|Rev|Capt|Col|Lt|Sgt)\.(?=\s)/gi,
        (m) => m.replace(/\./g, sentinel),
      );
    const splitRe =
      engine === "audio8"
        ? /(?<=[.!?…\n]["'”’)\]]*)\s+|(?<=[。！？][”’」』）]*)(?![”’」』）])\s*/
        : /(?<=[.!?…\n;:]["'”’)\]]*)\s+|(?<=[。！？；：][”’」』）]*)(?![”’」』）])\s*/;
    const parts = protectedText
      .split(splitRe)
      .map((s) => s.replace(/\uE000/g, ".").trim())
      .filter(Boolean);
    for (const part of parts) {
      sentenceList.push({ id: `sent_${sentenceList.length + 1}`, text: part, gapAfterMs: defaultGapMs });
      trailingPauseAssigned = false;
    }
  };

  let match: RegExpExecArray | null;
  while ((match = pauseRe.exec(text)) !== null) {
    hasInlinePauses = true;
    const before = text.slice(lastIdx, match.index);
    if (before.trim()) {
      if (sentenceList.length === 0 && leadingSilenceMs > 0) {
        sentenceList.push({
          id: `sent_${sentenceList.length + 1}`,
          text: "",
          isSilence: true,
          duration: leadingSilenceMs / 1_000,
          gapAfterMs: 0,
        });
        trailingPauseAssigned = false;
        leadingSilenceMs = 0;
      }
      pushTextSegment(before);
    }
    const rawNum = match[1] || match[3] || match[5] || match[7] || "0";
    const unit = (match[2] || match[4] || match[6] || match[8] || "ms").toLowerCase();
    const pauseMs = Math.max(0, Math.round(Number.parseFloat(rawNum) * (unit === "s" ? 1_000 : 1)));
    if (sentenceList.length > 0) {
      const prev = sentenceList[sentenceList.length - 1]!;
      if (before.trim() === "" && trailingPauseAssigned && !prev.isSilence) {
        prev.gapAfterMs += pauseMs;
      } else if (prev.isSilence) {
        prev.duration = (prev.duration || 0) + pauseMs / 1_000;
      } else {
        prev.gapAfterMs = pauseMs;
        trailingPauseAssigned = true;
      }
    } else {
      leadingSilenceMs += pauseMs;
    }
    lastIdx = pauseRe.lastIndex;
  }

  const tail = text.slice(lastIdx);
  if (tail.trim()) {
    if (sentenceList.length === 0 && leadingSilenceMs > 0) {
      sentenceList.push({
        id: `sent_${sentenceList.length + 1}`,
        text: "",
        isSilence: true,
        duration: leadingSilenceMs / 1_000,
        gapAfterMs: 0,
      });
      leadingSilenceMs = 0;
    }
    pushTextSegment(tail);
  } else if (sentenceList.length === 0 && leadingSilenceMs > 0) {
    sentenceList.push({
      id: "sent_1",
      text: "",
      isSilence: true,
      duration: Math.max(0.05, leadingSilenceMs / 1_000),
      gapAfterMs: 0,
    });
  }

  if (sentenceList.length === 0) {
    sentenceList.push({ id: "sent_1", text, gapAfterMs: defaultGapMs });
  }

  return {
    sentenceList,
    hasInlinePauses,
    plainTextForSingle: plainParts.join(" ").trim() || text,
  };
}

function splitEdgeChunk(text: string, maxBytes = 460): string[] {
  const trimmed = text.trim();
  if (!trimmed || Buffer.byteLength(trimmed, "utf8") <= maxBytes) return trimmed ? [trimmed] : [];
  const out: string[] = [];
  let rem = trimmed;
  while (rem.length > 0) {
    if (Buffer.byteLength(rem, "utf8") <= maxBytes) {
      out.push(rem);
      break;
    }
    let idx = rem.length;
    while (idx > 1 && Buffer.byteLength(rem.slice(0, idx), "utf8") > maxBytes) idx = Math.floor(idx * 0.85);
    while (idx < rem.length && Buffer.byteLength(rem.slice(0, idx + 1), "utf8") <= maxBytes) idx += 1;
    const slice = rem.slice(0, idx);
    const punct = Math.max(
      slice.lastIndexOf(", "),
      slice.lastIndexOf("; "),
      slice.lastIndexOf(": "),
      slice.lastIndexOf("\uFF0C"),
      slice.lastIndexOf("\u3001"),
    );
    let splitAt = punct > Math.floor(idx * 0.35) ? punct + 1 : slice.lastIndexOf(" ");
    if (splitAt <= Math.floor(idx * 0.25)) splitAt = idx;
    const piece = rem.slice(0, splitAt).trim();
    if (piece) out.push(piece);
    rem = rem.slice(splitAt).trim();
  }
  return out;
}

export function createVoiceStudioRouter(deps: VoiceStudioRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const fetchFn = deps.fetch ?? globalThis.fetch;
  const spawnFn = deps.spawnFn ?? nodeSpawn;
  const jsonParser = express.json({ limit: "2mb" });

  const resolveClonedVoicesReadPath = (): string => {
    const primary = path.join(deps.paths.voiceStudioDir, "cloned_voices.json");
    if (fsImpl.existsSync(primary)) return primary;
    return path.join(deps.paths.appDataDir, "cloned_voices.json");
  };

  const attachClonedVoiceRefAudio = (voiceIdOrName: string, cfg: Record<string, unknown>, isAudio8: boolean): void => {
    const clonedPath = resolveClonedVoicesReadPath();
    if (!fsImpl.existsSync(clonedPath) || isSymlink(clonedPath, fsImpl)) return;
    try {
      const list = JSON.parse(fsImpl.readFileSync(clonedPath, "utf-8").replace(/^\uFEFF/, "")) as unknown;
      if (!Array.isArray(list)) return;
      const match = list.find(
        (v) => isPlainObject(v) && (v.id === voiceIdOrName || v.name === voiceIdOrName),
      ) as Record<string, unknown> | undefined;
      if (!match) return;
      if (isAudio8) {
        if (typeof match.name === "string" && match.name) cfg.voice = match.name;
        if (typeof match.refText === "string" && match.refText) cfg.refText = match.refText;
      }
      const sampleName =
        typeof match.sampleUrl === "string" && match.sampleUrl
          ? path.basename(match.sampleUrl)
          : `${String(match.id || "")}_sample.wav`;
      const cloneFile = resolveContainedPath(path.join(deps.paths.clonedVoicesDir, sampleName), [deps.paths.clonedVoicesDir], fsImpl);
      if (cloneFile && fsImpl.existsSync(cloneFile) && !isSymlink(cloneFile, fsImpl)) {
        cfg.refAudioPath = cloneFile;
      } else if (typeof match.sampleUrl === "string" && match.sampleUrl) {
        const rel = match.sampleUrl.replace(/^\/+/, "");
        const pubFile = resolveContainedPath(path.join(deps.paths.resourcesDir, "public", rel), [deps.paths.resourcesDir], fsImpl);
        if (pubFile && fsImpl.existsSync(pubFile) && !isSymlink(pubFile, fsImpl)) {
          cfg.refAudioPath = pubFile;
        }
      }
    } catch {
      // Ignore malformed cloned_voices.json.
    }
  };

  // 1. Dismiss model prompt
  router.post(
    "/api/voice-studio/dismiss-model-prompt",
    jsonParser,
    asyncHandler((_req, res) => {
      try {
        const current = deps.settings.read();
        const ttsSettings = isPlainObject(current.ttsSettings) ? current.ttsSettings : {};
        deps.settings.write({ ttsSettings: { ...ttsSettings, modelPromptDismissed: true } });
        res.json({ success: true });
      } catch (err) {
        res.status(500).json({ error: errorMessage(err, "Failed to persist preference") });
      }
    }),
  );

  // 2. Download voice model
  router.post(
    "/api/voice-studio/models/download",
    jsonParser,
    asyncHandler(async (req, res) => {
      const result = await deps.modelDownloadManager.startDownload(String(req.body?.engineId ?? ""));
      res.status(result.statusCode).json(result.body);
    }),
  );

  // 3. Cancel voice model download
  router.post(
    "/api/voice-studio/models/cancel",
    jsonParser,
    asyncHandler((req, res) => {
      deps.modelDownloadManager.cancelDownload(String(req.body?.engineId ?? ""));
      res.json({ success: true });
    }),
  );

  // 4. Delete voice model (only under <appDataDir>/models)
  router.delete(
    "/api/voice-studio/models/:engineId",
    asyncHandler((req, res) => {
      try {
        const result = deps.modelDownloadManager.deleteModel(String(req.params.engineId ?? ""));
        if (!result.ok) {
          res.status(400).json({ success: false, error: result.error });
          return;
        }
        res.json({ success: true });
      } catch (err) {
        res.status(500).json({ success: false, error: errorMessage(err, "Failed to delete model.") });
      }
    }),
  );

  // 5. Generate speech
  router.post(
    "/api/voice-studio/generate",
    jsonParser,
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const rawText = String(body.text ?? "").trim();
      if (!rawText) {
        res.status(400).json({ success: false, error: "Text cannot be empty." });
        return;
      }

      const engine = String(body.engine ?? "edge_tts");
      const engineNameRaw = String(body.engineName ?? "");
      const voice = String(body.voice ?? "vi-VN-HoaiMyNeural");
      const voiceNameRaw = String(body.voiceName ?? "");
      const speed = Math.min(2, Math.max(0.5, Number(body.speed) || 1));
      const pauseMs =
        body.pauseMs === -1 ||
        body.pauseMs === null ||
        body.pauseMs === undefined ||
        String(body.pauseMs).toLowerCase() === "auto"
          ? -1
          : Math.max(0, Number.parseInt(String(body.pauseMs), 10) || 0);
      const pitchVal = Math.min(50, Math.max(-50, Math.round(Number(body.pitch) || 0)));
      const pitchStr = pitchVal >= 0 ? `+${pitchVal}Hz` : `${pitchVal}Hz`;
      const speakerDb = Math.min(12, Math.max(-12, Math.round(Number(body.speakerDb) || 0)));
      const ratePct = Math.round((speed - 1) * 100);
      const rateStr = ratePct >= 0 ? `+${ratePct}%` : `${ratePct}%`;

      fsImpl.mkdirSync(deps.paths.audioDraftsDir, { recursive: true });
      const now = new Date();
      const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      const cleanVoice =
        voiceNameRaw
          .split(" - ")[0]!
          .replace(/^(vi-VN-|en-US-|zh-CN-)/i, "")
          .replace(/Neural$/i, "")
          .replace(/[\\/:*?"<>|#%&{}$!'@+`|=]/g, "")
          .trim() || "Voice";

      let modelTag = engineNameRaw
        .replace(/\s*\(.*?\)/g, "")
        .replace(/[\\/:*?"<>|#%&{}$!'@+`|=]/g, "")
        .trim();
      if (!modelTag || modelTag === "Edge Neural TTS" || modelTag === "VieNeu-TTS" || modelTag === "Audio 8") {
        modelTag =
          engine === "edge_tts"
            ? "Edge TTS"
            : engine === "zerotts"
              ? "ZeroTTS"
              : engine === "vieneu"
                ? "VieNeu TTS"
                : engine === "audio8"
                  ? "Audio8 TTS"
                  : engine === "elevenlabs"
                    ? "ElevenLabs"
                    : engine === "minimax"
                      ? "Minimax"
                      : engine || "TTS";
      }

      const words = rawText
        .replace(/[^\p{L}\p{N}\s]/gu, " ")
        .trim()
        .split(/\s+/)
        .slice(0, 4)
        .filter(Boolean);
      const snippetSlug = words.length > 0 ? words.join("-") : "speech";
      const baseName = `Catcut_${dateStr}_${cleanVoice}_${modelTag}_${snippetSlug}`.replace(/[\\/:*?"<>|]/g, "_");
      let fileName = `${baseName}.mp3`;
      let outputPath = path.join(deps.paths.audioDraftsDir, fileName);
      if (fsImpl.existsSync(outputPath)) {
        fileName = `${baseName}_${String(Date.now()).slice(-4)}.mp3`;
        outputPath = path.join(deps.paths.audioDraftsDir, fileName);
      }

      const tmpId = `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const { sentenceList, hasInlinePauses, plainTextForSingle } = parseInlinePauseSentences(rawText, pauseMs, engine);
      const controller = new AbortController();
      const onClose = () => {
        if (!res.writableEnded) controller.abort();
      };
      res.on("close", onClose);

      const cleanupOutput = () => {
        if (fsImpl.existsSync(outputPath)) {
          try {
            fsImpl.unlinkSync(outputPath);
          } catch {
            // Ignore cleanup failure.
          }
        }
      };

      try {
        const currentSettings = deps.settings.read();
        const ttsSettings = isPlainObject(currentSettings.ttsSettings) ? currentSettings.ttsSettings : {};
        const providers = Array.isArray(ttsSettings.providers) ? ttsSettings.providers : [];
        const voiceAiKeys = isPlainObject(currentSettings.voiceAiKeys) ? currentSettings.voiceAiKeys : {};

        if (engine === "elevenlabs" || engine.toLowerCase().includes("eleven")) {
          const matchedProvider = providers.find(
            (p) =>
              isPlainObject(p) &&
              String(p.name ?? "").toLowerCase().includes("eleven") &&
              Boolean(p.enabled) &&
              Boolean(p.savedApiKey || p.apiKey),
          ) as Record<string, unknown> | undefined;
          const apiKey = String(
            matchedProvider?.savedApiKey || matchedProvider?.apiKey || voiceAiKeys.elevenlabs || "",
          ).trim();
          if (!apiKey) {
            res.status(400).json({
              success: false,
              error: "Chưa cấu hình API Key ElevenLabs trong Settings -> Voice Studio -> AI Voice.",
            });
            return;
          }
          const voiceId = voice.length > 10 && !voice.startsWith("voice_") ? voice : "pNInz6obpgDQGcFmaJgB";
          const apiRes = await fetchFn(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
            method: "POST",
            signal: controller.signal,
            headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
            body: JSON.stringify({
              text: rawText,
              model_id: String(body.modelId || "eleven_multilingual_v2"),
              voice_settings: {
                stability: Math.min(1, Math.max(0, parseNumOr(body.stability, 50) / 100)),
                similarity_boost: Math.min(1, Math.max(0, parseNumOr(body.similarity, 75) / 100)),
                style: Math.min(1, Math.max(0, parseNumOr(body.styleExaggeration, 0) / 100)),
                use_speaker_boost: body.speakerBoost !== false,
              },
            }),
          });
          if (!apiRes.ok) {
            const errText = await apiRes.text();
            res.status(apiRes.status).json({ success: false, error: `ElevenLabs Error: ${errText}` });
            return;
          }
          const buf = Buffer.from(await apiRes.arrayBuffer());
          if (controller.signal.aborted) {
            cleanupOutput();
            return;
          }
          fsImpl.writeFileSync(outputPath, buf);
        } else if (engine === "edge_tts") {
          const edgeVoice = voice.includes("Neural") ? voice : "vi-VN-HoaiMyNeural";
          const effectiveGapMs = pauseMs >= 0 ? pauseMs : 220;
          if (!hasInlinePauses && pauseMs < 0) {
            const rawMp3 = path.join(os.tmpdir(), `${tmpId}_edge_raw.mp3`);
            try {
              await synthesizeEdgeTts({
                text: plainTextForSingle,
                voice: edgeVoice,
                rate: rateStr,
                pitch: pitchStr,
                outputPath: rawMp3,
                timeoutMs: 18_000,
                maxRetries: 6,
                signal: controller.signal,
                fs: fsImpl,
                fetch: fetchFn,
              });
              try {
                await spawnWithAbort(
                  deps.runtime.getFFmpegBin(),
                  [
                    "-v",
                    "error",
                    "-y",
                    "-i",
                    rawMp3,
                    "-af",
                    "silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.015,silenceremove=stop_periods=-1:stop_duration=0.25:stop_threshold=-45dB",
                    "-c:a",
                    "libmp3lame",
                    "-b:a",
                    "192k",
                    outputPath,
                  ],
                  { env: deps.runtime.getSpawnEnv(), timeoutMs: 60_000, signal: controller.signal, spawnFn },
                );
              } catch (err) {
                if ((err as { isCancelled?: boolean })?.isCancelled || controller.signal.aborted) {
                  throw err;
                }
                if (fsImpl.existsSync(rawMp3)) fsImpl.copyFileSync(rawMp3, outputPath);
              }
            } finally {
              if (fsImpl.existsSync(rawMp3)) {
                try {
                  fsImpl.unlinkSync(rawMp3);
                } catch {
                  // Ignore temp cleanup error.
                }
              }
            }
          } else {
            const expanded: Array<{ id: string; text: string; isSilence?: boolean; duration?: number; gapAfterMs: number }> = [];
            for (const s of sentenceList) {
              if (s.isSilence) {
                expanded.push({ id: s.id, text: "", isSilence: true, duration: s.duration, gapAfterMs: 0 });
                continue;
              }
              const sGap = s.gapAfterMs >= 0 ? s.gapAfterMs : effectiveGapMs;
              const chunks = splitEdgeChunk(s.text, 460);
              if (chunks.length <= 1) {
                expanded.push({ id: s.id, text: chunks[0] || s.text, gapAfterMs: sGap });
              } else {
                const subGap = pauseMs >= 0 ? Math.min(pauseMs, 110) : 110;
                chunks.forEach((c, idx) => {
                  expanded.push({
                    id: `${s.id}_c${idx + 1}`,
                    text: c,
                    gapAfterMs: idx < chunks.length - 1 ? subGap : sGap,
                  });
                });
              }
            }
            if (expanded.length > 0 && !hasInlinePauses) {
              const last = expanded[expanded.length - 1]!;
              if (!last.isSilence) last.gapAfterMs = 0;
            }
            const silenceFile = path.join(os.tmpdir(), `${tmpId}_silence.wav`);
            const concatListPath = path.join(os.tmpdir(), `${tmpId}_concat.txt`);
            try {
              await synthesizeEdgeTtsBatch(
                {
                  voice: edgeVoice,
                  rate: rateStr,
                  pitch: pitchStr,
                  gapMs: effectiveGapMs,
                  silenceFile,
                  concatListPath,
                  outputAudioPath: outputPath,
                  runtime: deps.runtime,
                  fs: fsImpl,
                  fetch: fetchFn,
                  spawnFn,
                  sentences: expanded.map((item, idx) => ({
                    ...item,
                    rawPath: path.join(os.tmpdir(), `${tmpId}_raw_${idx}.mp3`),
                    partPath: path.join(os.tmpdir(), `${tmpId}_part_${idx}.wav`),
                  })),
                },
                controller.signal,
              );
            } finally {
              for (const tmp of [silenceFile, concatListPath]) {
                if (fsImpl.existsSync(tmp)) {
                  try {
                    fsImpl.unlinkSync(tmp);
                  } catch {
                    // Ignore temp cleanup error.
                  }
                }
              }
              expanded.forEach((_, idx) => {
                for (const p of [
                  path.join(os.tmpdir(), `${tmpId}_raw_${idx}.mp3`),
                  path.join(os.tmpdir(), `${tmpId}_part_${idx}.wav`),
                ]) {
                  if (fsImpl.existsSync(p)) {
                    try {
                      fsImpl.unlinkSync(p);
                    } catch {
                      // Ignore temp cleanup error.
                    }
                  }
                }
              });
            }
          }
        } else if (engine === "vieneu") {
          const def = deps.modelDownloadManager.getModelDef("vieneu")!;
          if (!deps.modelDownloadManager.isModelInstalled(def.dirs)) {
            res.status(400).json({
              success: false,
              error: "VieNeu TTS model is not installed. Please download it in Settings > Voice Models.",
            });
            return;
          }
          const scriptPath = resolveUnpackedScript(deps.paths, ["server", "utils", "batch_vieneu_tts.py"], fsImpl);
          if (!scriptPath) {
            res.status(500).json({ success: false, error: "VieNeu TTS runner script not found." });
            return;
          }
          const cfgPath = path.join(os.tmpdir(), `${tmpId}_vieneu_cfg.json`);
          const cfg: Record<string, unknown> = {
            voice: voice || "Minh Quân",
            speed,
            ...computeModelSampling("vieneu", body.stability, body.similarity),
            ...(pauseMs >= 0 ? { gapMs: pauseMs } : {}),
            outputAudioPath: outputPath,
            sentences: sentenceList,
          };
          attachClonedVoiceRefAudio(voice, cfg, false);
          fsImpl.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2), "utf-8");
          try {
            await spawnWithAbort(deps.runtime.getPythonBin(), ["-X", "utf8", scriptPath, "--config", cfgPath], {
              env: {
                ...deps.runtime.getSpawnEnv(),
                HF_HUB_OFFLINE: "1",
                HF_HUB_DISABLE_SYMLINKS_WARNING: "1",
                PYTHONWARNINGS: "ignore",
              },
              timeoutMs: 600_000,
              signal: controller.signal,
              spawnFn,
            });
          } finally {
            if (fsImpl.existsSync(cfgPath)) {
              try {
                fsImpl.unlinkSync(cfgPath);
              } catch {
                // Ignore temp cleanup error.
              }
            }
          }
        } else if (engine === "zerotts") {
          const scriptPath = resolveUnpackedScript(deps.paths, ["server", "utils", "batch_zero_tts.py"], fsImpl);
          if (!scriptPath) {
            res.status(500).json({ success: false, error: "ZeroTTS runner script not found." });
            return;
          }
          const cfgPath = path.join(os.tmpdir(), `${tmpId}_zero_cfg.json`);
          const cfg = {
            voice: voice || "maichi",
            speed,
            ...(pauseMs >= 0 ? { gapMs: pauseMs } : {}),
            outputAudioPath: outputPath,
            sentences: sentenceList,
          };
          fsImpl.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2), "utf-8");
          try {
            await spawnWithAbort(deps.runtime.getPythonBin(), ["-X", "utf8", scriptPath, "--config", cfgPath], {
              env: { ...deps.runtime.getSpawnEnv(), HF_HUB_OFFLINE: "1" },
              timeoutMs: 600_000,
              signal: controller.signal,
              spawnFn,
            });
          } finally {
            if (fsImpl.existsSync(cfgPath)) {
              try {
                fsImpl.unlinkSync(cfgPath);
              } catch {
                // Ignore temp cleanup error.
              }
            }
          }
        } else if (engine === "audio8") {
          const def = deps.modelDownloadManager.getModelDef("audio8")!;
          if (!deps.modelDownloadManager.isModelInstalled(def.dirs)) {
            res.status(400).json({
              success: false,
              error: "Audio8 TTS model is not installed. Please download it in Settings > Voice Models.",
            });
            return;
          }
          const scriptPath = resolveUnpackedScript(deps.paths, ["server", "utils", "batch_audio8_tts.py"], fsImpl);
          if (!scriptPath) {
            res.status(500).json({ success: false, error: "Audio8 TTS runner script not found." });
            return;
          }
          const cfgPath = path.join(os.tmpdir(), `${tmpId}_audio8_cfg.json`);
          const cfg: Record<string, unknown> = {
            voice: voice || "Adam_Dark",
            speed,
            ...computeModelSampling("audio8", body.stability, body.similarity),
            ...(pauseMs >= 0 ? { gapMs: pauseMs } : {}),
            outputAudioPath: outputPath,
            sentences: sentenceList,
          };
          attachClonedVoiceRefAudio(voice, cfg, true);
          if (pauseMs < 0) {
            const autoGap = Math.round(Math.max(260, Math.min(520, 380 / speed)));
            cfg.sentences = sentenceList.map((s) => (s.isSilence || s.gapAfterMs >= 0 ? s : { ...s, gapAfterMs: autoGap }));
          }
          fsImpl.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2), "utf-8");
          try {
            await spawnWithAbort(deps.runtime.getPythonBin(), ["-X", "utf8", scriptPath, "--config", cfgPath], {
              env: { ...deps.runtime.getSpawnEnv(), HF_HUB_OFFLINE: "1" },
              timeoutMs: 600_000,
              signal: controller.signal,
              spawnFn,
            });
          } finally {
            if (fsImpl.existsSync(cfgPath)) {
              try {
                fsImpl.unlinkSync(cfgPath);
              } catch {
                // Ignore temp cleanup error.
              }
            }
          }
        } else {
          await synthesizeEdgeTts({
            text: plainTextForSingle,
            voice: "vi-VN-HoaiMyNeural",
            rate: rateStr,
            pitch: pitchStr,
            outputPath,
            timeoutMs: 30_000,
            maxRetries: 3,
            signal: controller.signal,
            fs: fsImpl,
            fetch: fetchFn,
          });
        }

        if (controller.signal.aborted) {
          cleanupOutput();
          return;
        }
        if (!fsImpl.existsSync(outputPath)) {
          res.status(500).json({ success: false, error: "Synthesis completed but audio output file was not found." });
          return;
        }

        if (speakerDb !== 0) {
          const volTmp = path.join(os.tmpdir(), `${tmpId}_vol.mp3`);
          try {
            await spawnWithAbort(
              deps.runtime.getFFmpegBin(),
              ["-v", "error", "-y", "-i", outputPath, "-filter:a", `volume=${speakerDb}dB`, "-c:a", "libmp3lame", "-b:a", "192k", volTmp],
              { env: deps.runtime.getSpawnEnv(), timeoutMs: 60_000, signal: controller.signal, spawnFn },
            );
            if (fsImpl.existsSync(volTmp)) {
              fsImpl.copyFileSync(volTmp, outputPath);
              fsImpl.unlinkSync(volTmp);
            }
          } catch (err) {
            if (fsImpl.existsSync(volTmp)) {
              try {
                fsImpl.unlinkSync(volTmp);
              } catch {
                // Ignore cleanup failure.
              }
            }
            if ((err as { isCancelled?: boolean })?.isCancelled || controller.signal.aborted) {
              cleanupOutput();
              return;
            }
          }
        }

        let durationSec = Math.max(1, Math.round(rawText.split(/\s+/).length * 0.35));
        try {
          const probed = await deps.mediaProbe.probeDuration(outputPath);
          if (probed && probed > 0) {
            durationSec = Math.max(1, Math.floor(probed));
          }
        } catch {
          // Keep heuristic duration fallback.
        }

        const audioUrl = `/api/voice-studio/audio/${encodeURIComponent(fileName)}`;
        const processingDevice = engine === "edge_tts" ? undefined : deps.runtime.getConfiguredTtsDevice();
        const resolvedDevice =
          processingDevice === "auto" ? deps.runtime.getResolvedAutoTtsDevice() : processingDevice;
        const pad = (n: number) => String(n).padStart(2, "0");
        const timestamp = `${pad(now.getHours())}:${pad(now.getMinutes())} ${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${now.getFullYear()}`;
        const historyItem = {
          id: `hist_${Date.now()}`,
          textSnippet: rawText.length > 75 ? `${rawText.slice(0, 75)}...` : rawText,
          fullText: rawText,
          voiceId: voice,
          voiceName: cleanVoice || voiceNameRaw || voice || "Voice",
          engineId: engine,
          modelId: String(body.modelId ?? ""),
          modelTag,
          langGender: "",
          timestamp,
          durationSec,
          audioUrl,
          filePath: outputPath,
          ...(processingDevice ? { processingDevice } : {}),
          ...(resolvedDevice ? { resolvedDevice } : {}),
          settings: {
            speed: Number.isFinite(Number(body.speed)) ? Number(body.speed) : 1,
            pauseMs: Number.isFinite(Number(body.pauseMs)) ? Number(body.pauseMs) : -1,
            pitch: Number.isFinite(Number(body.pitch)) ? Number(body.pitch) : 0,
            speakerDb: Number.isFinite(Number(body.speakerDb)) ? Number(body.speakerDb) : 0,
            stability: Number.isFinite(Number(body.stability)) ? Number(body.stability) : 50,
            similarity: Number.isFinite(Number(body.similarity)) ? Number(body.similarity) : 75,
          },
        };

        try {
          const { readPath, writePath } = resolveHistoryPaths(deps.paths, fsImpl);
          fsImpl.mkdirSync(path.dirname(writePath), { recursive: true });
          const history = readJsonArrayFile(readPath, fsImpl);
          history.unshift(historyItem);
          fsImpl.writeFileSync(writePath, JSON.stringify(history, null, 2), "utf-8");
        } catch {
          // Non-fatal if history write fails.
        }

        if (controller.signal.aborted || res.writableEnded || res.destroyed) {
          cleanupOutput();
          return;
        }
        res.json({
          success: true,
          audioUrl,
          duration: durationSec,
          voiceName: voice,
          engine,
          textSnippet: rawText.slice(0, 80),
          historyItem,
        });
      } catch (err) {
        if (
          (err as { isCancelled?: boolean; name?: string })?.isCancelled ||
          (err as { name?: string })?.name === "AbortError" ||
          controller.signal.aborted ||
          res.writableEnded ||
          res.destroyed
        ) {
          cleanupOutput();
          return;
        }
        if (!res.headersSent) {
          res.status(500).json({ success: false, error: errorMessage(err, "Speech generation failed.") });
        }
      } finally {
        res.off("close", onClose);
      }
    }),
  );

  // 6. Stream generated Voice Studio audio with Range 200/206/416
  router.get(
    "/api/voice-studio/audio/:filename",
    asyncHandler((req, res) => {
      try {
        const rawFilename = String(req.params.filename ?? "");
        if (!isSafeAudioFilename(rawFilename)) {
          res.status(400).json({ error: "Invalid audio filename." });
          return;
        }
        const target = resolveContainedPath(
          path.join(deps.paths.audioDraftsDir, rawFilename),
          [deps.paths.audioDraftsDir],
          fsImpl,
        );
        if (!target || isSymlink(target, fsImpl) || !fsImpl.existsSync(target)) {
          res.status(404).json({ error: "Audio file not found." });
          return;
        }
        serveAudioFileWithRange(req, res, target, "audio/mpeg", fsImpl);
      } catch (err) {
        if (!res.headersSent) {
          res.status(500).json({ error: errorMessage(err, "Failed to stream audio file.") });
        }
      }
    }),
  );

  // 7. Clear all Voice Studio history (MUST register BEFORE /api/voice-studio/history/:id!)
  router.delete(
    "/api/voice-studio/history",
    asyncHandler((_req, res) => {
      try {
        const { writePath } = resolveHistoryPaths(deps.paths, fsImpl);
        fsImpl.mkdirSync(path.dirname(writePath), { recursive: true });
        fsImpl.writeFileSync(writePath, "[]", "utf-8");
        const legacyPath = path.join(deps.paths.appDataDir, "tts_history.json");
        if (fsImpl.existsSync(legacyPath) && !isSymlink(legacyPath, fsImpl)) {
          fsImpl.writeFileSync(legacyPath, "[]", "utf-8");
        }
        res.json({ success: true, history: [] });
      } catch (err) {
        res.status(500).json({ success: false, error: errorMessage(err, "Failed to clear history") });
      }
    }),
  );

  // 8. Delete single Voice Studio history item (strictly unlink inside audioDraftsDir, reject symlinks)
  router.delete(
    "/api/voice-studio/history/:id",
    asyncHandler((req, res) => {
      try {
        const id = String(req.params.id ?? "");
        const { readPath, writePath } = resolveHistoryPaths(deps.paths, fsImpl);
        const history = readJsonArrayFile(readPath, fsImpl);
        const targetItem = history.find((item) => isPlainObject(item) && item.id === id) as
          | Record<string, unknown>
          | undefined;

        if (targetItem && typeof targetItem.filePath === "string" && targetItem.filePath) {
          const contained = resolveContainedPath(targetItem.filePath, [deps.paths.audioDraftsDir], fsImpl);
          if (contained && !isSymlink(contained, fsImpl) && fsImpl.existsSync(contained)) {
            try {
              fsImpl.unlinkSync(contained);
            } catch {
              // Ignore unlink failure on locked/missing file.
            }
          }
        }

        const nextHistory = history.filter((item) => !isPlainObject(item) || item.id !== id);
        fsImpl.mkdirSync(path.dirname(writePath), { recursive: true });
        fsImpl.writeFileSync(writePath, JSON.stringify(nextHistory, null, 2), "utf-8");
        res.json({ success: true, history: nextHistory });
      } catch (err) {
        res.status(500).json({ success: false, error: errorMessage(err, "Failed to delete history item") });
      }
    }),
  );

  // 9. Add generated Voice Studio audio to editor project
  router.post(
    "/api/voice-studio/add-to-editor",
    jsonParser,
    asyncHandler(async (req, res) => {
      try {
        const body = isPlainObject(req.body) ? req.body : {};
        const mode = body.mode;
        if (mode !== "new" && mode !== "existing") {
          res.status(400).json({ error: "Invalid mode. Must be 'new' or 'existing'" });
          return;
        }
        const item = isPlainObject(body.item) ? body.item : null;
        if (!item) {
          res.status(400).json({ error: "No audio item provided" });
          return;
        }

        const allowedAudioRoots = [
          deps.paths.audioDraftsDir,
          deps.paths.uploadsDir,
          deps.paths.clonedVoicesDir,
          deps.paths.publicDir,
          deps.paths.audiosDir,
        ];

        let candidatePath = "";
        if (typeof item.filePath === "string" && item.filePath.trim()) {
          candidatePath = item.filePath.trim();
        } else if (typeof item.audioUrl === "string" && item.audioUrl.trim()) {
          const urlPath = item.audioUrl.split("?")[0] ?? "";
          let base = "";
          try {
            base = decodeURIComponent(urlPath.split("/").pop() || "");
          } catch {
            res.status(400).json({ error: "Invalid audioUrl encoding" });
            return;
          }
          if (base) {
            if (!isSafeAudioFilename(base)) {
              res.status(400).json({ error: "Invalid audio filename." });
              return;
            }
            candidatePath = path.join(deps.paths.audioDraftsDir, base);
          }
        }

        if (!candidatePath) {
          res.status(404).json({ error: "Audio file not found on disk" });
          return;
        }

        const normalizedLower = candidatePath.replace(/\\/g, "/").toLowerCase();
        if (normalizedLower.includes(".asar/") && !normalizedLower.includes(".asar.unpacked/")) {
          res.status(403).json({ error: "Access denied" });
          return;
        }

        const audioPath = resolveContainedPath(candidatePath, allowedAudioRoots, fsImpl);
        if (!audioPath || isSymlink(audioPath, fsImpl)) {
          res.status(403).json({ error: "Access denied" });
          return;
        }
        if (!fsImpl.existsSync(audioPath)) {
          res.status(404).json({ error: "Audio file not found on disk" });
          return;
        }

        let projectId = typeof body.targetProjectId === "string" ? body.targetProjectId.trim() : "";
        if (mode === "new") {
          let projectName = typeof body.newProjectName === "string" ? body.newProjectName.trim() : "";
          if (!projectName) {
            const now = new Date();
            projectName = `${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
          }
          const created = deps.projectStore.createProject(projectName);
          projectId = created.id;
        } else {
          if (!projectId) {
            res.status(400).json({ error: "targetProjectId is required for existing project" });
            return;
          }
          if (/[\0/\\]/.test(projectId) || projectId.includes("..")) {
            res.status(400).json({ error: "Invalid targetProjectId" });
            return;
          }
          const existingDir = deps.projectStore.findExistingProjectDir(projectId);
          if (!existingDir || !fsImpl.existsSync(existingDir)) {
            res.status(404).json({ error: "Target project directory not found" });
            return;
          }
        }

        let duration = Number(item.durationSec) || 5;
        try {
          const probed = await deps.mediaProbe.probeDuration(audioPath);
          if (probed && probed > 0) duration = probed;
        } catch {
          // Keep item.durationSec fallback.
        }

        const assetId = `proj_audio_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        const streamUrl = `/api/media/stream?path=${encodeURIComponent(audioPath)}`;
        const fileName = path.basename(audioPath);
        deps.directLinks.add(audioPath, projectId);

        const placeOnTimeline = mode === "new" || Boolean(body.placeOnTimeline);

        await deps.projectStore.updateConfig(projectId, (cfg) => {
          const mediaAssets = Array.isArray(cfg.mediaAssets) ? [...cfg.mediaAssets] : [];
          mediaAssets.push({
            id: assetId,
            name: fileName,
            type: "audio",
            url: streamUrl,
            filePath: audioPath,
            originalUrl: streamUrl,
            duration,
            isDirectLink: true,
            proxyStatus: "ready",
          });
          cfg.mediaAssets = mediaAssets;

          if (placeOnTimeline) {
            const existingClips = Array.isArray(cfg.overlayClips) ? cfg.overlayClips : [];
            const hasLowerTrack =
              mode === "existing" &&
              existingClips.some(
                (clip) =>
                  isPlainObject(clip) &&
                  (clip.type === "audio" || (typeof clip.trackIndex === "number" && clip.trackIndex <= 0)),
              );
            const shiftedClips = hasLowerTrack
              ? existingClips.map((clip) => {
                  if (
                    isPlainObject(clip) &&
                    (clip.type === "audio" || (typeof clip.trackIndex === "number" && clip.trackIndex <= 0))
                  ) {
                    const prevTrack = typeof clip.trackIndex === "number" ? clip.trackIndex : 0;
                    return { ...clip, trackIndex: prevTrack - 1 };
                  }
                  return clip;
                })
              : [...existingClips];

            shiftedClips.push({
              id: `clip_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
              name: fileName,
              type: "audio",
              url: streamUrl,
              originalUrl: streamUrl,
              timelineStart: 0,
              duration,
              trackIndex: 0,
              assetId,
              mediaOffset: 0,
              volume: 1,
            });
            cfg.overlayClips = shiftedClips;
            if (duration > (typeof cfg.duration === "number" ? cfg.duration : 0)) {
              cfg.duration = duration;
            }
          }
        });

        res.json({ success: true, projectId, placedOnTimeline: placeOnTimeline });
      } catch (err) {
        res.status(500).json({ error: errorMessage(err, "Failed to add audio to editor") });
      }
    }),
  );

  return router;
}
