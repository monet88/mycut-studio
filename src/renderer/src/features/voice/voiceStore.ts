import type {
  ClonedVoice,
  TtsVoice,
  VoiceEngine,
  VoiceHistoryItem,
} from "../../../../shared/contracts/http/schemas";
import { ApiClientError } from "../../api/client";
import { createReducerStore } from "../../state/store";

export const MAX_CLONE_SAMPLE_BYTES = 25 * 1024 * 1024;
export const MIN_CLONE_DURATION_SEC = 3;

export const ALLOWED_AUDIO_EXTENSIONS_RE = /\.(wav|mp3|m4a)$/i;
export const ALLOWED_AUDIO_MIME_TYPES = new Set([
  "",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/aac",
]);

const SAFE_AUDIO_PREFIXES = ["/voice-previews/", "/cloned-voices/", "/public/"] as const;
const GENERATED_AUDIO_PREFIX = "/api/voice-studio/audio/";

export interface TtsParams {
  speed: number;
  pauseMs: number;
  pitch: number;
  speakerDb: number;
  stability: number;
  similarity: number;
  styleExaggeration: number;
  speakerBoost: boolean;
}

export const DEFAULT_TTS_PARAMS: TtsParams = {
  speed: 1,
  pauseMs: -1,
  pitch: 0,
  speakerDb: 0,
  stability: 50,
  similarity: 75,
  styleExaggeration: 0,
  speakerBoost: true,
};

export interface SelectedVoiceRef {
  id: string;
  name: string;
  engineId: string;
  audioPreviewUrl?: string;
  isCloned?: boolean;
  language?: string;
  gender?: string;
}

export interface VoiceState {
  engines: VoiceEngine[];
  enginesLoaded: boolean;
  modelPromptDismissed: boolean;
  voices: TtsVoice[];
  clonedVoices: ClonedVoice[];
  history: VoiceHistoryItem[];
  scriptText: string;
  selectedEngineId: string;
  selectedVoice: SelectedVoiceRef | null;
  selectedModelId: string;
  params: TtsParams;
  draftHydrated: boolean;
  draftDirty: boolean;
  draftRevision: number;
}

export type VoiceAction =
  | { type: "set_engines"; engines: VoiceEngine[]; modelPromptDismissed?: boolean }
  | { type: "set_model_prompt_dismissed"; dismissed: boolean }
  | { type: "set_voices"; voices: TtsVoice[] }
  | { type: "set_cloned_voices"; voices: ClonedVoice[] }
  | { type: "prepend_cloned_voice"; voice: ClonedVoice }
  | { type: "remove_cloned_voice"; id: string }
  | { type: "set_history"; history: VoiceHistoryItem[] }
  | { type: "prepend_history"; item: VoiceHistoryItem }
  | { type: "remove_history"; id: string }
  | { type: "clear_history" }
  | { type: "set_script_text"; text: string; markDirty?: boolean }
  | { type: "set_selected_engine"; engineId: string; markDirty?: boolean }
  | { type: "set_selected_voice"; voice: SelectedVoiceRef | null; markDirty?: boolean }
  | { type: "set_selected_model"; modelId: string; markDirty?: boolean }
  | { type: "update_params"; patch: Partial<TtsParams>; markDirty?: boolean }
  | { type: "reset_params" }
  | {
      type: "hydrate_draft";
      draft: {
        scriptText?: string;
        selectedEngineId?: string;
        selectedVoice?: SelectedVoiceRef | null;
        selectedModelId?: string;
        params?: Partial<TtsParams>;
      } | null;
    }
  | { type: "mark_draft_saved"; revision: number }
  | { type: "apply_history_item"; item: VoiceHistoryItem }
  | { type: "use_cloned_voice_in_tts"; voice: ClonedVoice };

export function createInitialVoiceState(): VoiceState {
  return {
    engines: [],
    enginesLoaded: false,
    modelPromptDismissed: false,
    voices: [],
    clonedVoices: [],
    history: [],
    scriptText: "",
    selectedEngineId: "edge_tts",
    selectedVoice: null,
    selectedModelId: "edge-neural",
    params: { ...DEFAULT_TTS_PARAMS },
    draftHydrated: false,
    draftDirty: false,
    draftRevision: 0,
  };
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(min, Math.min(max, num)) : fallback;
}

export function normalizeTtsParams(raw: Record<string, unknown> | undefined, base: TtsParams): TtsParams {
  if (!raw) return base;
  return {
    speed: clampNumber(raw.speed, base.speed, 0.5, 2),
    pauseMs: clampNumber(raw.pauseMs, base.pauseMs, -1, 2000),
    pitch: clampNumber(raw.pitch, base.pitch, -12, 12),
    speakerDb: clampNumber(raw.speakerDb, base.speakerDb, -12, 12),
    stability: clampNumber(raw.stability, base.stability, 0, 100),
    similarity: clampNumber(raw.similarity, base.similarity, 0, 100),
    styleExaggeration: clampNumber(raw.styleExaggeration, base.styleExaggeration, 0, 100),
    speakerBoost: typeof raw.speakerBoost === "boolean" ? raw.speakerBoost : base.speakerBoost,
  };
}

export function voiceReducer(state: VoiceState, action: VoiceAction): VoiceState {
  switch (action.type) {
    case "set_engines":
      return {
        ...state,
        engines: action.engines,
        enginesLoaded: true,
        modelPromptDismissed:
          typeof action.modelPromptDismissed === "boolean"
            ? action.modelPromptDismissed
            : state.modelPromptDismissed,
      };
    case "set_model_prompt_dismissed":
      return state.modelPromptDismissed === action.dismissed
        ? state
        : { ...state, modelPromptDismissed: action.dismissed };
    case "set_voices":
      return { ...state, voices: action.voices };
    case "set_cloned_voices":
      return { ...state, clonedVoices: action.voices };
    case "prepend_cloned_voice": {
      const id = action.voice.id;
      const rest = id ? state.clonedVoices.filter((v) => v.id !== id) : state.clonedVoices;
      return { ...state, clonedVoices: [action.voice, ...rest] };
    }
    case "remove_cloned_voice":
      return {
        ...state,
        clonedVoices: state.clonedVoices.filter((v) => v.id !== action.id),
      };
    case "set_history":
      return { ...state, history: action.history };
    case "prepend_history":
      return {
        ...state,
        history: [action.item, ...state.history.filter((item) => item.id !== action.item.id)],
      };
    case "remove_history":
      return {
        ...state,
        history: state.history.filter((item) => item.id !== action.id),
      };
    case "clear_history":
      return state.history.length === 0 ? state : { ...state, history: [] };
    case "set_script_text":
      return {
        ...state,
        scriptText: action.text,
        draftDirty: action.markDirty ? true : state.draftDirty,
        draftRevision: action.markDirty ? state.draftRevision + 1 : state.draftRevision,
      };
    case "set_selected_engine":
      return {
        ...state,
        selectedEngineId: action.engineId,
        draftDirty: action.markDirty ? true : state.draftDirty,
        draftRevision: action.markDirty ? state.draftRevision + 1 : state.draftRevision,
      };
    case "set_selected_voice":
      return {
        ...state,
        selectedVoice: action.voice,
        draftDirty: action.markDirty ? true : state.draftDirty,
        draftRevision: action.markDirty ? state.draftRevision + 1 : state.draftRevision,
      };
    case "set_selected_model":
      return {
        ...state,
        selectedModelId: action.modelId,
        draftDirty: action.markDirty ? true : state.draftDirty,
        draftRevision: action.markDirty ? state.draftRevision + 1 : state.draftRevision,
      };
    case "update_params":
      return {
        ...state,
        params: { ...state.params, ...action.patch },
        draftDirty: action.markDirty ? true : state.draftDirty,
        draftRevision: action.markDirty ? state.draftRevision + 1 : state.draftRevision,
      };
    case "reset_params":
      return {
        ...state,
        params: { ...DEFAULT_TTS_PARAMS },
        draftDirty: true,
        draftRevision: state.draftRevision + 1,
      };
    case "hydrate_draft": {
      if (state.draftHydrated) return state;
      if (state.draftDirty) return { ...state, draftHydrated: true };
      if (!action.draft) {
        return { ...state, draftHydrated: true, draftDirty: false };
      }
      return {
        ...state,
        scriptText:
          typeof action.draft.scriptText === "string" ? action.draft.scriptText : state.scriptText,
        selectedEngineId:
          typeof action.draft.selectedEngineId === "string" && action.draft.selectedEngineId
            ? action.draft.selectedEngineId
            : state.selectedEngineId,
        selectedVoice:
          action.draft.selectedVoice !== undefined ? action.draft.selectedVoice : state.selectedVoice,
        selectedModelId:
          typeof action.draft.selectedModelId === "string" && action.draft.selectedModelId
            ? action.draft.selectedModelId
            : state.selectedModelId,
        params: action.draft.params
          ? normalizeTtsParams(action.draft.params as Record<string, unknown>, state.params)
          : state.params,
        draftHydrated: true,
        draftDirty: false,
      };
    }
    case "mark_draft_saved":
      return state.draftDirty && state.draftRevision === action.revision
        ? { ...state, draftDirty: false }
        : state;
    case "apply_history_item": {
      const nextText = action.item.fullText ?? action.item.textSnippet ?? state.scriptText;
      const nextEngine = action.item.engineId || state.selectedEngineId;
      const nextModel = action.item.modelId || state.selectedModelId;
      const nextVoice: SelectedVoiceRef | null =
        action.item.voiceId || action.item.voiceName
          ? {
              id: action.item.voiceId || action.item.voiceName || "",
              name: action.item.voiceName || action.item.voiceId || "",
              engineId: nextEngine,
            }
          : state.selectedVoice;
      return {
        ...state,
        scriptText: nextText,
        selectedEngineId: nextEngine,
        selectedModelId: nextModel,
        selectedVoice: nextVoice,
        params: normalizeTtsParams(action.item.settings, state.params),
        draftDirty: true,
        draftRevision: state.draftRevision + 1,
      };
    }
    case "use_cloned_voice_in_tts": {
      const v = action.voice;
      const id = v.id ?? v.name ?? "";
      if (!id) return state;
      const engineId = v.engineId || "vieneu";
      return {
        ...state,
        selectedEngineId: engineId,
        selectedVoice: {
          id,
          name: v.name ?? id,
          engineId,
          audioPreviewUrl: v.previewUrl ?? v.sampleUrl,
          isCloned: true,
          language: v.language,
          gender: v.gender,
        },
        draftDirty: true,
        draftRevision: state.draftRevision + 1,
      };
    }
  }
}

export function createVoiceStore() {
  return createReducerStore(createInitialVoiceState(), voiceReducer);
}

export type VoiceStore = ReturnType<typeof createVoiceStore>;

// In-memory only: main clears localStorage shortly after boot.
export const voiceStore = createVoiceStore();

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function hasUnsafePathToken(value: string): boolean {
  return (
    value.includes("..") ||
    value.includes("\\") ||
    /%(?:25)*(?:2e|2f|5c|00)/i.test(value)
  );
}

/**
 * Strictly allows same-origin `/voice-previews/*`, `/cloned-voices/*`, `/public/*`,
 * or same-origin non-`null` `blob:` URLs to satisfy `media-src 'self' blob:`.
 * When `allowGeneratedAudio` is true, also allows single-segment `/api/voice-studio/audio/<file>`.
 */
export function isSafeVoiceAudioUrl(
  raw: unknown,
  options?: { allowGeneratedAudio?: boolean },
): raw is string {
  if (typeof raw !== "string" || hasControlChars(raw)) return false;
  const trimmed = raw.trim();
  if (!trimmed || hasUnsafePathToken(trimmed)) return false;

  if (trimmed.toLowerCase().startsWith("blob:")) {
    if (typeof window === "undefined") return false;
    const currentOrigin = window.location.origin;
    if (!currentOrigin || currentOrigin === "null") return false;
    if (trimmed.includes("?") || trimmed.includes("#")) return false;
    try {
      const parsed = new URL(trimmed);
      if (
        parsed.protocol !== "blob:" ||
        parsed.origin !== currentOrigin ||
        parsed.search ||
        parsed.hash ||
        parsed.username ||
        parsed.password
      ) {
        return false;
      }
      if (!parsed.pathname.startsWith(`${currentOrigin}/`)) return false;
      const segment = parsed.pathname.slice(currentOrigin.length + 1);
      return (
        segment.length > 0 &&
        !segment.includes("/") &&
        !segment.includes("\\") &&
        !/\s/.test(segment) &&
        !hasControlChars(segment)
      );
    } catch {
      return false;
    }
  }

  if (!/^\/(?!\/|\\)/.test(trimmed) || trimmed.includes("?") || trimmed.includes("#")) {
    return false;
  }
  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost" || parsed.search || parsed.hash) return false;
    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(parsed.pathname);
    } catch {
      return false;
    }
    if (hasControlChars(decodedPath) || hasUnsafePathToken(decodedPath)) return false;

    const matchesStaticPrefix = SAFE_AUDIO_PREFIXES.some((prefix) => {
      if (!parsed.pathname.startsWith(prefix) || !decodedPath.startsWith(prefix)) return false;
      const remainder = decodedPath.slice(prefix.length);
      return remainder.length > 0 && !remainder.startsWith("/") && !remainder.includes("//");
    });
    if (matchesStaticPrefix) return true;

    if (
      options?.allowGeneratedAudio &&
      parsed.pathname.startsWith(GENERATED_AUDIO_PREFIX) &&
      decodedPath.startsWith(GENERATED_AUDIO_PREFIX)
    ) {
      const filename = decodedPath.slice(GENERATED_AUDIO_PREFIX.length);
      return filename.length > 0 && !filename.includes("/");
    }
    return false;
  } catch {
    return false;
  }
}

export function encodePcmToWavBlob(samples: readonly Float32Array[], sampleRate: number): Blob {
  const safeRate = Number.isFinite(sampleRate) && sampleRate > 0 ? Math.round(sampleRate) : 24000;
  let totalSamples = 0;
  for (const chunk of samples) {
    totalSamples += chunk.length;
  }

  const dataByteLength = totalSamples * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, value: string): void => {
    for (let i = 0; i < value.length; i += 1) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, safeRate, true);
  view.setUint32(28, safeRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(36, "data");
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (const chunk of samples) {
    for (let i = 0; i < chunk.length; i += 1) {
      const s = Math.max(-1, Math.min(1, chunk[i] ?? 0));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export function releaseAudioElement(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  try {
    audio.pause();
  } catch {
    // Ignore pause errors on detached media elements.
  }
  audio.removeAttribute("src");
  try {
    audio.load();
  } catch {
    // Media load() can be unsupported in headless DOM environments.
  }
}

export function isServiceUnavailableError(err: unknown): boolean {
  return err instanceof ApiClientError && (err.status === 503 || err.code === "SERVICE_UNAVAILABLE");
}

export function getMaxCloneDurationSec(engineId: string): number {
  return engineId === "vieneu" ? 15 : 30;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export type SampleRequestResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string; unavailable: boolean };

function extractResponseError(rawText: string, status: number): string {
  const trimmed = rawText.trim();
  if (trimmed) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown; message?: unknown };
      if (typeof parsed.error === "string" && parsed.error.trim()) return parsed.error;
      if (typeof parsed.message === "string" && parsed.message.trim()) return parsed.message;
    } catch {
      return trimmed;
    }
  }
  return `HTTP ${status}`;
}

async function sampleRequest<T>(url: string, init: RequestInit): Promise<SampleRequestResult<T>> {
  try {
    const response = await globalThis.fetch(url, init);
    const rawText = await response.text();
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        error: extractResponseError(rawText, response.status),
        unavailable: response.status === 503,
      };
    }
    const parsed = rawText ? (JSON.parse(rawText) as T) : ({} as T);
    return { ok: true, data: parsed };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error && err.message ? err.message : "Network error",
      unavailable: false,
    };
  }
}

export function uploadVoiceSample(
  file: File,
  signal?: AbortSignal,
): Promise<SampleRequestResult<{ audioUrl?: string; error?: string }>> {
  return sampleRequest("/api/cloned-voices/upload-sample", {
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "x-file-name": encodeURIComponent(file.name),
    },
    body: file,
    signal,
  });
}

export function linkVoiceSample(
  filePath: string,
  signal?: AbortSignal,
): Promise<SampleRequestResult<{ audioUrl?: string; error?: string }>> {
  return sampleRequest("/api/cloned-voices/link-sample", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ filePath }),
    signal,
  });
}

export function transcribeVoiceSample(
  audioUrl: string,
  signal?: AbortSignal,
): Promise<SampleRequestResult<{ transcript?: string; detectedLanguage?: string; error?: string }>> {
  return sampleRequest("/api/cloned-voices/transcribe-sample", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audioUrl }),
    signal,
  });
}

export function deleteTempVoiceSample(audioUrl: string): void {
  if (!audioUrl.startsWith("/uploads/")) return;
  void globalThis
    .fetch(`/api/cloned-voices/temp-sample?audioUrl=${encodeURIComponent(audioUrl)}`, {
      method: "DELETE",
    })
    .catch(() => {
      // Ignore cleanup failures for temporary sample files.
    });
}
