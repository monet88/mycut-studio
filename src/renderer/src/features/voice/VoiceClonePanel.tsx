import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import type { ClonedVoice } from "../../../../shared/contracts/http/schemas";
import { apiClient, type ApiClient } from "../../api/client";
import { CloseIcon, MicIcon, RefreshIcon, TrashIcon } from "../../components/icons";
import { getLocale, t, type Locale } from "../../i18n";
import { getCatCutBridge } from "../../platform/bridge";
import { uiStore } from "../../state/ui";
import {
  ALLOWED_AUDIO_EXTENSIONS_RE,
  ALLOWED_AUDIO_MIME_TYPES,
  deleteTempVoiceSample,
  encodePcmToWavBlob,
  getMaxCloneDurationSec,
  isSafeVoiceAudioUrl,
  isServiceUnavailableError,
  linkVoiceSample,
  MAX_CLONE_SAMPLE_BYTES,
  MIN_CLONE_DURATION_SEC,
  releaseAudioElement,
  transcribeVoiceSample,
  uploadVoiceSample,
  voiceStore,
  type VoiceStore,
} from "./voiceStore";
import "./voice.css";

const VIENEU_LANGUAGES = ["Vietnamese", "English"] as const;
const CLONE_ENGINE_CARDS = [
  { id: "vieneu", backendEngine: "vieneu", titleKey: "voice.cloneEngineVieNeuTitle", descKey: "voice.cloneEngineVieNeuDesc" },
  { id: "zerotts", backendEngine: "audio8", titleKey: "voice.cloneEngineZeroTtsTitle", descKey: "voice.cloneEngineZeroTtsDesc" },
  { id: "cosyvoice", backendEngine: "audio8", titleKey: "voice.cloneEngineCosyVoiceTitle", descKey: "voice.cloneEngineCosyVoiceDesc" },
  { id: "kokoro", backendEngine: "audio8", titleKey: "voice.cloneEngineKokoroTitle", descKey: "voice.cloneEngineKokoroDesc" },
] as const;

const CLONE_FILTER_CHIPS = [
  { id: "All", labelKey: "voice.cloneFilterAll" },
  { id: "Vietnamese", labelKey: "voice.cloneFilterVi" },
  { id: "English", labelKey: "voice.cloneFilterEn" },
  { id: "Female", labelKey: "voice.cloneFilterFemale" },
  { id: "Male", labelKey: "voice.cloneFilterMale" },
] as const;

type CloneEngineCardId = (typeof CLONE_ENGINE_CARDS)[number]["id"];
type CloneFilterId = (typeof CLONE_FILTER_CHIPS)[number]["id"];
const AUDIO8_LANGUAGES = [
  "English",
  "Japanese",
  "Korean",
  "Chinese",
  "French",
  "German",
  "Spanish",
] as const;

const LANGUAGE_LABEL_KEYS: Record<string, Parameters<typeof t>[0]> = {
  Vietnamese: "voice.cloneLangVietnamese",
  English: "voice.cloneLangEnglish",
  Japanese: "voice.cloneLangJapanese",
  Korean: "voice.cloneLangKorean",
  Chinese: "voice.cloneLangChinese",
  French: "voice.cloneLangFrench",
  German: "voice.cloneLangGerman",
  Spanish: "voice.cloneLangSpanish",
};

const CATEGORY_OPTIONS = [
  { value: "Narration", labelKey: "voice.cloneCategoryNarration" as const },
  { value: "Conversational", labelKey: "voice.cloneCategoryConversational" as const },
  { value: "News", labelKey: "voice.cloneCategoryNews" as const },
  { value: "Storytelling", labelKey: "voice.cloneCategoryStory" as const },
];

const GENDER_OPTIONS = [
  { value: "Female", labelKey: "voice.cloneGenderFemale" as const },
  { value: "Male", labelKey: "voice.cloneGenderMale" as const },
  { value: "Neutral", labelKey: "voice.cloneGenderNeutral" as const },
];

const AGE_OPTIONS = [
  { value: "Young", labelKey: "voice.cloneAgeYoung" as const },
  { value: "Middle Aged", labelKey: "voice.cloneAgeMiddle" as const },
  { value: "Old", labelKey: "voice.cloneAgeOld" as const },
];

function formatFileSizeMb(bytes: number): string {
  return `${Math.max(0.01, bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatActionError(err: unknown, locale: Locale): string {
  if (isServiceUnavailableError(err)) {
    return t("voice.errorServiceUnavailable", undefined, locale);
  }
  const message =
    err instanceof Error && err.message ? err.message : t("voice.errorLoadFailed", undefined, locale);
  return t("voice.errorGeneric", { message }, locale);
}

function pickFromPools(
  pools: Record<string, Record<string, string[]>> | null,
  language: string,
  category: string,
  exclude: string,
): string {
  if (!pools) return "";
  const langKey = language.toLowerCase().includes("vietnam") ? "vi" : "en";
  const bucket = pools[langKey] ?? pools.vi ?? pools.en;
  if (!bucket) return "";
  const catKey = category.trim().toUpperCase().replace(/\s+/g, "_");
  const allLines = Object.values(bucket).flat().filter(Boolean);
  const candidates =
    catKey && Array.isArray(bucket[catKey]) && bucket[catKey]!.length > 0
      ? bucket[catKey]!
      : allLines;
  const filtered = exclude && candidates.length > 1 ? candidates.filter((line) => line !== exclude) : candidates;
  const pickList = filtered.length > 0 ? filtered : allLines;
  if (pickList.length === 0) return "";
  return pickList[Math.floor(Math.random() * pickList.length)]!.slice(0, 300);
}

export interface VoiceClonePanelProps {
  api?: ApiClient;
  locale?: Locale;
  store?: VoiceStore;
  onUseVoiceInTts?: (voice: ClonedVoice) => void;
}

export function VoiceClonePanel({
  api = apiClient,
  locale = getLocale(),
  store = voiceStore,
  onUseVoiceInTts,
}: VoiceClonePanelProps) {
  const clonedVoices = store.useStore((s) => s.clonedVoices);

  const [engineId, setEngineId] = useState<"vieneu" | "audio8">("vieneu");
  const [selectedCardId, setSelectedCardId] = useState<CloneEngineCardId>("vieneu");
  const [cloneFilter, setCloneFilter] = useState<CloneFilterId>("All");
  const [voiceName, setVoiceName] = useState("");
  const [language, setLanguage] = useState<string>("Vietnamese");
  const [category, setCategory] = useState("Narration");
  const [gender, setGender] = useState("Female");
  const [age, setAge] = useState("Middle Aged");
  const [removeNoise, setRemoveNoise] = useState(false);
  const [hasConsent, setHasConsent] = useState(false);

  const [localPreviewUrl, setLocalPreviewUrl] = useState("");
  const [serverAudioUrl, setServerAudioUrl] = useState("");
  const [sampleName, setSampleName] = useState("");
  const [sampleBytes, setSampleBytes] = useState(0);
  const [sampleDurationSec, setSampleDurationSec] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [previewPromptText, setPreviewPromptText] = useState("");
  const [detectedTranscript, setDetectedTranscript] = useState("");
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewPoolsRef = useRef<Record<string, Record<string, string[]>> | null>(null);

  const localBlobUrlRef = useRef("");
  const serverAudioUrlRef = useRef("");
  serverAudioUrlRef.current = serverAudioUrl;

  const countdownTimerRef = useRef<number | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorNodeRef = useRef<ScriptProcessorNode | null>(null);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const recordingTokenRef = useRef(0);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const transcribeAbortRef = useRef<AbortController | null>(null);
  const createAbortRef = useRef<AbortController | null>(null);
  const playTokenRef = useRef(0);
  const activePlayTokenRef = useRef(0);
  const creatingRef = useRef(false);
  const deletingRef = useRef(false);
  const transcribingRef = useRef(false);
  const micPendingRef = useRef(false);

  const stopAudio = useCallback(() => {
    playTokenRef.current += 1;
    releaseAudioElement(audioRef.current);
    if (mountedRef.current) setPlayingKey(null);
  }, []);

  const revokeLocalBlobUrl = useCallback(() => {
    const prev = localBlobUrlRef.current;
    if (prev) {
      localBlobUrlRef.current = "";
      try {
        URL.revokeObjectURL(prev);
      } catch {
        // Ignore revoke errors in environments without blob cleanup.
      }
    }
  }, []);

  const cleanupMicResources = useCallback(() => {
    recordingTokenRef.current += 1;
    micPendingRef.current = false;
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (processorNodeRef.current) {
      try {
        processorNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect errors during teardown.
      }
      processorNodeRef.current.onaudioprocess = null;
      processorNodeRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect errors during teardown.
      }
      sourceNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop failures during teardown.
        }
      }
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      const ctx = audioContextRef.current;
      audioContextRef.current = null;
      try {
        void ctx.close().catch(() => {});
      } catch {
        // Ignore AudioContext close failures during teardown.
      }
    }
    pcmChunksRef.current = [];
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const audio = audioRef.current;
    return () => {
      mountedRef.current = false;
      playTokenRef.current += 1;
      uploadAbortRef.current?.abort();
      uploadAbortRef.current = null;
      transcribeAbortRef.current?.abort();
      transcribeAbortRef.current = null;
      transcribingRef.current = false;
      createAbortRef.current?.abort();
      createAbortRef.current = null;
      creatingRef.current = false;
      deletingRef.current = false;
      if (serverAudioUrlRef.current) {
        deleteTempVoiceSample(serverAudioUrlRef.current);
        serverAudioUrlRef.current = "";
      }
      cleanupMicResources();
      releaseAudioElement(audio);
      revokeLocalBlobUrl();
    };
  }, [cleanupMicResources, revokeLocalBlobUrl]);

  // Mount fetches ONLY TS routes: engines, cloned-voices, preview-pools.
  useEffect(() => {
    const controller = new AbortController();

    api
      .getVoiceEngines(controller.signal)
      .then((res) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        store.dispatch({
          type: "set_engines",
          engines: res.engines,
          modelPromptDismissed: res.modelPromptDismissed,
        });
      })
      .catch(() => {
        // Keep clone engine selectors usable offline.
      });

    api
      .getClonedVoices(controller.signal)
      .then((res) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        if (Array.isArray(res.voices)) {
          store.dispatch({ type: "set_cloned_voices", voices: res.voices });
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        setError(formatActionError(err, localeRef.current));
      });

    api
      .getPreviewPools(controller.signal)
      .then((res) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        if (res.pools && typeof res.pools === "object") {
          previewPoolsRef.current = res.pools;
          setPreviewPromptText((prev) =>
            prev || pickFromPools(res.pools, "Vietnamese", "Narration", ""),
          );
        }
      })
      .catch(() => {
        // Preview script pools are optional.
      });

    return () => {
      controller.abort();
    };
  }, [api, store]);

  const clearSample = useCallback(() => {
    if (playingKey === "sample") stopAudio();
    uploadAbortRef.current?.abort();
    uploadAbortRef.current = null;
    if (serverAudioUrlRef.current) {
      deleteTempVoiceSample(serverAudioUrlRef.current);
      serverAudioUrlRef.current = "";
    }
    revokeLocalBlobUrl();
    setLocalPreviewUrl("");
    setServerAudioUrl("");
    setSampleName("");
    setSampleBytes(0);
    setSampleDurationSec(0);
    setDetectedTranscript("");
    setIsUploading(false);
  }, [playingKey, revokeLocalBlobUrl, stopAudio]);

  const handleSampleFile = useCallback(
    async (file: File, fromMic = false): Promise<void> => {
      setError(null);
      setNotice(null);

      if (
        !fromMic &&
        (!ALLOWED_AUDIO_EXTENSIONS_RE.test(file.name) ||
          !ALLOWED_AUDIO_MIME_TYPES.has((file.type || "").toLowerCase()))
      ) {
        setError(t("voice.cloneInvalidFormat", undefined, localeRef.current));
        return;
      }
      if (file.size <= 0) {
        setError(t("voice.cloneEmptyFile", undefined, localeRef.current));
        return;
      }
      if (file.size > MAX_CLONE_SAMPLE_BYTES) {
        const size = (file.size / (1024 * 1024)).toFixed(1);
        setError(t("voice.cloneFileTooLarge", { size }, localeRef.current));
        return;
      }

      if (playingKey === "sample") stopAudio();
      if (serverAudioUrlRef.current) {
        deleteTempVoiceSample(serverAudioUrlRef.current);
        serverAudioUrlRef.current = "";
      }
      revokeLocalBlobUrl();

      const nextBlobUrl = URL.createObjectURL(file);
      localBlobUrlRef.current = nextBlobUrl;
      setLocalPreviewUrl(nextBlobUrl);
      serverAudioUrlRef.current = "";
      setServerAudioUrl("");
      setSampleName(file.name);
      setSampleBytes(file.size);
      if (!fromMic) setSampleDurationSec(0);
      setDetectedTranscript("");

      uploadAbortRef.current?.abort();
      const controller = new AbortController();
      uploadAbortRef.current = controller;
      setIsUploading(true);

      const bridgePath = fromMic ? "" : getCatCutBridge()?.getPathForFile?.(file) ?? "";
      const result = bridgePath
        ? await linkVoiceSample(bridgePath, controller.signal)
        : await uploadVoiceSample(file, controller.signal);

      if (controller.signal.aborted || !mountedRef.current) {
        return;
      }
      setIsUploading(false);
      if (uploadAbortRef.current === controller) uploadAbortRef.current = null;

      if (result.ok && result.data.audioUrl) {
        serverAudioUrlRef.current = result.data.audioUrl;
        setServerAudioUrl(result.data.audioUrl);
        return;
      }
      // Retain local blob: preview cleanly on HTTP 503 or upload failure.
      if (!result.ok && result.unavailable) {
        setError(t("voice.cloneLocalPreviewRetained", undefined, localeRef.current));
      } else if (!result.ok) {
        setError(t("voice.errorGeneric", { message: result.error }, localeRef.current));
      }
    },
    [playingKey, revokeLocalBlobUrl, stopAudio],
  );

  const finalizeRecording = useCallback(
    (maxSec: number) => {
      const ctx = audioContextRef.current;
      const sampleRate = ctx?.sampleRate && ctx.sampleRate > 0 ? ctx.sampleRate : 24000;
      const chunks = pcmChunksRef.current;
      cleanupMicResources();
      setIsRecording(false);
      setCountdownSec(null);
      setElapsedSec(0);

      let total = 0;
      for (const chunk of chunks) total += chunk.length;
      const maxSamples = Math.floor(sampleRate * maxSec);
      const clampedTotal = Math.min(total, maxSamples);

      if (clampedTotal < sampleRate * MIN_CLONE_DURATION_SEC) {
        setError(t("voice.cloneRecordingTooShort", undefined, localeRef.current));
        return;
      }

      const trimmedChunks: Float32Array[] = [];
      let remaining = clampedTotal;
      for (const chunk of chunks) {
        if (remaining <= 0) break;
        if (chunk.length <= remaining) {
          trimmedChunks.push(chunk);
          remaining -= chunk.length;
        } else {
          trimmedChunks.push(chunk.subarray(0, remaining));
          remaining = 0;
        }
      }

      const wavBlob = encodePcmToWavBlob(trimmedChunks, sampleRate);
      setSampleDurationSec(clampedTotal / sampleRate);
      const file = new File([wavBlob], `mic_recording_${Date.now()}.wav`, { type: "audio/wav" });
      void handleSampleFile(file, true);
    },
    [cleanupMicResources, handleSampleFile],
  );

  const startCapture = useCallback(
    async (stream: MediaStream, maxSec: number, token: number) => {
      if (!mountedRef.current || recordingTokenRef.current !== token) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      let ctx: AudioContext | null = null;
      try {
        ctx = new AudioContext();
        audioContextRef.current = ctx;
        mediaStreamRef.current = stream;
        if (ctx.state === "suspended") {
          await ctx.resume();
          if (!mountedRef.current || recordingTokenRef.current !== token) {
            if (audioContextRef.current === ctx) audioContextRef.current = null;
            try {
              void ctx.close().catch(() => {});
            } catch {
              // Ignore AudioContext close failures during teardown.
            }
            for (const track of stream.getTracks()) {
              try {
                track.stop();
              } catch {
                // Ignore track stop failures during teardown.
              }
            }
            return;
          }
        }
        const source = ctx.createMediaStreamSource(stream);
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        pcmChunksRef.current = [];
        processor.onaudioprocess = (event) => {
          const channel = event.inputBuffer.getChannelData(0);
          pcmChunksRef.current.push(new Float32Array(channel));
        };
        source.connect(processor);
        processor.connect(ctx.destination);

        sourceNodeRef.current = source;
        processorNodeRef.current = processor;

        setIsRecording(true);
        setElapsedSec(0);
        const startedAt = performance.now();
        recordTimerRef.current = window.setInterval(() => {
          const elapsed = Math.floor((performance.now() - startedAt) / 1000);
          if (elapsed >= maxSec) {
            finalizeRecording(maxSec);
          } else if (mountedRef.current) {
            setElapsedSec(elapsed);
          }
        }, 250);
      } catch {
        if (recordingTokenRef.current === token) {
          cleanupMicResources();
          if (mountedRef.current) {
            setError(t("voice.cloneMicUnavailable", undefined, localeRef.current));
          }
        } else {
          if (ctx) {
            if (audioContextRef.current === ctx) audioContextRef.current = null;
            try {
              void ctx.close().catch(() => {});
            } catch {
              // Ignore AudioContext close failures during teardown.
            }
          }
          for (const track of stream.getTracks()) {
            try {
              track.stop();
            } catch {
              // Ignore track stop failures during teardown.
            }
          }
        }
      }
    },
    [cleanupMicResources, finalizeRecording],
  );

  const handleToggleRecording = async (): Promise<void> => {
    const maxSec = getMaxCloneDurationSec(engineId);
    if (countdownSec !== null) {
      cleanupMicResources();
      setCountdownSec(null);
      return;
    }
    if (isRecording) {
      finalizeRecording(maxSec);
      return;
    }
    if (micPendingRef.current) return;

    setError(null);
    setNotice(null);

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError(t("voice.cloneMicUnavailable", undefined, locale));
      return;
    }

    const token = recordingTokenRef.current + 1;
    recordingTokenRef.current = token;
    micPendingRef.current = true;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current || recordingTokenRef.current !== token) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      mediaStreamRef.current = stream;
      setCountdownSec(3);
      let remaining = 3;
      countdownTimerRef.current = window.setInterval(() => {
        if (!mountedRef.current || recordingTokenRef.current !== token) {
          cleanupMicResources();
          return;
        }
        remaining -= 1;
        if (remaining > 0) {
          setCountdownSec(remaining);
        } else {
          if (countdownTimerRef.current !== null) {
            window.clearInterval(countdownTimerRef.current);
            countdownTimerRef.current = null;
          }
          setCountdownSec(null);
          void startCapture(stream, maxSec, token);
        }
      }, 1000);
    } catch (err) {
      if (!mountedRef.current || recordingTokenRef.current !== token) return;
      const errName = err instanceof Error ? err.name : "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        setError(t("voice.cloneMicDenied", undefined, localeRef.current));
      } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        setError(t("voice.cloneMicNotFound", undefined, localeRef.current));
      } else {
        setError(t("voice.cloneMicUnavailable", undefined, localeRef.current));
      }
    } finally {
      if (recordingTokenRef.current === token) {
        micPendingRef.current = false;
      }
    }
  };

  const handleFileInputChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) {
      void handleSampleFile(file, false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setIsDragging(false);
    if (isRecording || countdownSec !== null || isUploading) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleSampleFile(file, false);
    }
  };

  const playSafeAudio = (key: string, url: string | undefined): void => {
    if (playingKey === key) {
      stopAudio();
      return;
    }
    stopAudio();
    if (!url || !isSafeVoiceAudioUrl(url)) {
      setError(t("voice.errorUnsafeAudio", undefined, locale));
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;
    const token = ++playTokenRef.current;
    activePlayTokenRef.current = token;
    setError(null);
    setPlayingKey(key);
    audio.src = url.trim();
    try {
      audio.load();
    } catch {
      // Media load() can be unsupported in headless DOM environments.
    }
    try {
      const result = audio.play();
      if (result && typeof result.catch === "function") {
        result.catch((err: unknown) => {
          if (
            playTokenRef.current !== token ||
            (err as { name?: string })?.name === "AbortError"
          ) {
            return;
          }
          stopAudio();
          if (mountedRef.current) {
            setError(t("voice.errorPlaybackFailed", undefined, localeRef.current));
          }
        });
      }
    } catch (err: unknown) {
      if (
        playTokenRef.current !== token ||
        (err as { name?: string })?.name === "AbortError"
      ) {
        return;
      }
      stopAudio();
      setError(t("voice.errorPlaybackFailed", undefined, locale));
    }
  };

  const handleNextScript = async (): Promise<void> => {
    setError(null);
    try {
      const res = await api.getPreviewScript({
        language,
        category,
        exclude: previewPromptText || undefined,
      });
      if (!mountedRef.current) return;
      if (res.text) {
        setPreviewPromptText(res.text);
        return;
      }
    } catch {
      // Fallback to cached preview pools below.
    }
    const fallback = pickFromPools(previewPoolsRef.current, language, category, previewPromptText);
    if (fallback && mountedRef.current) {
      setPreviewPromptText(fallback);
    }
  };

  const handleTranscribe = async (): Promise<void> => {
    if (!serverAudioUrl || isUploading || transcribingRef.current || isTranscribing) return;
    transcribingRef.current = true;
    setError(null);
    setIsTranscribing(true);
    transcribeAbortRef.current?.abort();
    const controller = new AbortController();
    transcribeAbortRef.current = controller;

    try {
      const result = await transcribeVoiceSample(serverAudioUrl, controller.signal);
      if (controller.signal.aborted || !mountedRef.current) return;
      if (!result.ok) {
        setError(
          result.unavailable
            ? t("voice.errorServiceUnavailable", undefined, localeRef.current)
            : t("voice.errorGeneric", { message: result.error }, localeRef.current),
        );
        return;
      }
      if (typeof result.data.transcript === "string") {
        setDetectedTranscript(result.data.transcript);
      }
    } finally {
      if (transcribeAbortRef.current === controller) {
        transcribeAbortRef.current = null;
        transcribingRef.current = false;
      }
      if (mountedRef.current) setIsTranscribing(false);
    }
  };

  const handleCreateClonedVoice = async (): Promise<void> => {
    const trimmedName = voiceName.trim();
    if (!trimmedName || !serverAudioUrl || !hasConsent) {
      setError(t("voice.cloneMissingFields", undefined, locale));
      return;
    }
    if (
      creatingRef.current ||
      isCreating ||
      isUploading ||
      isRecording ||
      countdownSec !== null
    ) {
      return;
    }

    creatingRef.current = true;
    setError(null);
    setNotice(null);
    setIsCreating(true);
    createAbortRef.current?.abort();
    const controller = new AbortController();
    createAbortRef.current = controller;

    try {
      const res = await api.createClonedVoice(
        {
          name: trimmedName,
          engineId,
          language,
          category,
          gender,
          age,
          removeNoise,
          audioUrl: serverAudioUrl,
          refText: (detectedTranscript || previewPromptText).trim() || undefined,
          previewText: previewPromptText.trim() || undefined,
          sampleCount: 1,
          status: "ready",
        },
        controller.signal,
      );
      if (controller.signal.aborted || !mountedRef.current) return;
      if (!res.success) {
        setError(
          t(
            "voice.errorGeneric",
            { message: res.error || t("voice.errorLoadFailed", undefined, localeRef.current) },
            localeRef.current,
          ),
        );
        return;
      }
      if (res.voice) {
        store.dispatch({ type: "prepend_cloned_voice", voice: res.voice });
      } else if (Array.isArray(res.voices)) {
        store.dispatch({ type: "set_cloned_voices", voices: res.voices });
      }
      setNotice(t("voice.cloneCreated", { name: trimmedName }, localeRef.current));
      setVoiceName("");
      // Sample was consumed by the created voice; clear ref before clearSample so it isn't deleted.
      serverAudioUrlRef.current = "";
      clearSample();
    } catch (err) {
      if (controller.signal.aborted || !mountedRef.current) return;
      setError(formatActionError(err, localeRef.current));
    } finally {
      if (createAbortRef.current === controller) {
        createAbortRef.current = null;
        creatingRef.current = false;
      }
      if (mountedRef.current) setIsCreating(false);
    }
  };

  const handleDeleteClonedVoice = async (id: string): Promise<void> => {
    if (deletingRef.current || deletingId) return;
    deletingRef.current = true;
    setDeletingId(id);
    setError(null);
    try {
      const res = await api.deleteClonedVoice(id);
      if (!mountedRef.current) return;
      if (!res.success) {
        setDeleteConfirmId(null);
        setError(
          t(
            "voice.errorGeneric",
            { message: res.error || t("voice.errorLoadFailed", undefined, localeRef.current) },
            localeRef.current,
          ),
        );
        return;
      }
      if (playingKey === `cloned:${id}`) stopAudio();
      store.dispatch({ type: "remove_cloned_voice", id });
      setDeleteConfirmId(null);
    } catch (err) {
      if (!mountedRef.current) return;
      setDeleteConfirmId(null);
      setError(formatActionError(err, localeRef.current));
    } finally {
      deletingRef.current = false;
      if (mountedRef.current) setDeletingId(null);
    }
  };

  const handleUseInTts = (voice: ClonedVoice): void => {
    store.dispatch({ type: "use_cloned_voice_in_tts", voice });
    if (onUseVoiceInTts) {
      onUseVoiceInTts(voice);
    } else {
      uiStore.dispatch({ type: "set_active_tab", tab: "tts" });
    }
  };

  const languages = engineId === "vieneu" ? VIENEU_LANGUAGES : AUDIO8_LANGUAGES;
  const maxSec = getMaxCloneDurationSec(engineId);
  const samplePreviewUrl = isSafeVoiceAudioUrl(localPreviewUrl)
    ? localPreviewUrl
    : isSafeVoiceAudioUrl(serverAudioUrl)
      ? serverAudioUrl
      : "";

  return (
    <div className="voice-workspace" data-testid="clone-panel">
      <audio
        ref={audioRef}
        preload="none"
        onEnded={(event) => {
          if (
            !event.currentTarget.getAttribute("src") ||
            activePlayTokenRef.current !== playTokenRef.current
          ) {
            return;
          }
          stopAudio();
        }}
        onError={(event) => {
          if (
            !event.currentTarget.getAttribute("src") ||
            activePlayTokenRef.current !== playTokenRef.current
          ) {
            return;
          }
          stopAudio();
          setError(t("voice.errorPlaybackFailed", undefined, localeRef.current));
        }}
      />

      {error ? (
        <div className="notice-box notice-error voice-notice-row" role="alert" data-testid="clone-error-banner">
          <span>{error}</span>
          <button
            type="button"
            className="dash-icon-btn"
            aria-label={t("voice.dismissNotice", undefined, locale)}
            onClick={() => setError(null)}
          >
            <CloseIcon />
          </button>
        </div>
      ) : null}

      {notice ? (
        <div className="notice-box notice-success voice-notice-row" role="status" data-testid="clone-success-banner">
          <span>{notice}</span>
          <button
            type="button"
            className="dash-icon-btn"
            aria-label={t("voice.dismissNotice", undefined, locale)}
            onClick={() => setNotice(null)}
          >
            <CloseIcon />
          </button>
        </div>
      ) : null}

      <div className="voice-layout voice-layout-clone">
        <section className="voice-card voice-card-clone-form" aria-label={t("voice.cloneHeading", undefined, locale)}>
          <div className="voice-card-header">
            <div>
              <h3 className="voice-card-title">{t("voice.cloneHeading", undefined, locale)}</h3>
              <p className="muted-text">{t("voice.cloneSubtitle", undefined, locale)}</p>
            </div>
          </div>

          <div className="voice-clone-engine-cards" role="radiogroup" aria-label={t("voice.cloneEngineCardsLabel", undefined, locale)} data-testid="clone-engine-cards">
            {CLONE_ENGINE_CARDS.map((card) => {
              const active = selectedCardId === card.id;
              return (
                <button
                  key={card.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  disabled={isRecording || countdownSec !== null || isUploading}
                  className={`voice-clone-engine-card${active ? " voice-clone-engine-card-active" : ""}`}
                  data-testid={`clone-engine-card-${card.id}`}
                  onClick={() => {
                    setSelectedCardId(card.id);
                    setEngineId(card.backendEngine);
                    if (card.backendEngine === "vieneu" && language !== "Vietnamese" && language !== "English") {
                      setLanguage("Vietnamese");
                    } else if (card.backendEngine === "audio8" && language === "Vietnamese") {
                      setLanguage("English");
                    }
                  }}
                >
                  <span className="voice-clone-engine-card-title">{t(card.titleKey, undefined, locale)}</span>
                  <span className="voice-clone-engine-card-desc">{t(card.descKey, undefined, locale)}</span>
                </button>
              );
            })}
          </div>

          <div className="voice-grid-2">
            <div className="form-field">
              <label htmlFor="clone-engine-select" className="form-label">
                {t("voice.cloneEngineLabel", undefined, locale)}
              </label>
              <select
                id="clone-engine-select"
                className="form-select"
                value={engineId}
                disabled={isRecording || countdownSec !== null || isUploading}
                data-testid="clone-engine-select"
                onChange={(event) => {
                  const next = event.target.value === "audio8" ? "audio8" : "vieneu";
                  setEngineId(next);
                  setSelectedCardId(next === "vieneu" ? "vieneu" : "zerotts");
                  if (next === "vieneu" && language !== "Vietnamese" && language !== "English") {
                    setLanguage("Vietnamese");
                  } else if (next === "audio8" && language === "Vietnamese") {
                    setLanguage("English");
                  }
                }}
              >
                <option value="vieneu">{t("voice.cloneEngineVieNeu", undefined, locale)}</option>
                <option value="audio8">{t("voice.cloneEngineAudio8", undefined, locale)}</option>
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="clone-name-input" className="form-label">
                {t("voice.cloneNameLabel", undefined, locale)}
              </label>
              <input
                id="clone-name-input"
                type="text"
                className="form-input"
                value={voiceName}
                placeholder={t("voice.cloneNamePlaceholder", undefined, locale)}
                data-testid="clone-name-input"
                onChange={(event) => setVoiceName(event.target.value)}
              />
            </div>

            <div className="form-field">
              <label htmlFor="clone-language-select" className="form-label">
                {t("voice.cloneLanguageLabel", undefined, locale)}
              </label>
              <select
                id="clone-language-select"
                className="form-select"
                value={language}
                data-testid="clone-language-select"
                onChange={(event) => setLanguage(event.target.value)}
              >
                {languages.map((lang) => (
                  <option key={lang} value={lang}>
                    {t(LANGUAGE_LABEL_KEYS[lang] ?? "voice.cloneLangEnglish", undefined, locale)}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="clone-category-select" className="form-label">
                {t("voice.cloneCategoryLabel", undefined, locale)}
              </label>
              <select
                id="clone-category-select"
                className="form-select"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
              >
                {CATEGORY_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {t(item.labelKey, undefined, locale)}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="clone-gender-select" className="form-label">
                {t("voice.cloneGenderLabel", undefined, locale)}
              </label>
              <select
                id="clone-gender-select"
                className="form-select"
                value={gender}
                onChange={(event) => setGender(event.target.value)}
              >
                {GENDER_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {t(item.labelKey, undefined, locale)}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="clone-age-select" className="form-label">
                {t("voice.cloneAgeLabel", undefined, locale)}
              </label>
              <select
                id="clone-age-select"
                className="form-select"
                value={age}
                onChange={(event) => setAge(event.target.value)}
              >
                {AGE_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {t(item.labelKey, undefined, locale)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-field">
            <span className="form-label">{t("voice.cloneSampleHeading", undefined, locale)}</span>
            <div
              className={`voice-dropzone${isDragging ? " voice-dropzone-active" : ""}`}
              data-testid="clone-dropzone"
              onDragOver={(event) => {
                event.preventDefault();
                if (isRecording || countdownSec !== null || isUploading) return;
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".wav,.mp3,.m4a,audio/wav,audio/mpeg,audio/mp4,audio/x-m4a"
                className="voice-hidden-input"
                data-testid="clone-file-input"
                onChange={handleFileInputChange}
              />
              <p className="muted-text">{t("voice.cloneDropHint", undefined, locale)}</p>
              <div className="voice-inline-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={isUploading || isRecording || countdownSec !== null}
                  data-testid="clone-choose-file-btn"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {t("voice.cloneChooseFile", undefined, locale)}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={isUploading}
                  data-testid="clone-record-btn"
                  onClick={() => void handleToggleRecording()}
                >
                  <MicIcon width={14} height={14} />
                  <span>
                    {countdownSec !== null
                      ? t("voice.cloneRecordCancel", undefined, locale)
                      : isRecording
                        ? t("voice.cloneRecordStop", undefined, locale)
                        : t("voice.cloneRecordStart", undefined, locale)}
                  </span>
                </button>
              </div>
              {countdownSec !== null ? (
                <span className="voice-status-pill" role="status" data-testid="clone-countdown">
                  {t("voice.cloneCountdownLabel", { sec: countdownSec }, locale)}
                </span>
              ) : null}
              {isRecording ? (
                <span className="voice-status-pill" role="status" data-testid="clone-recording-status">
                  {t("voice.cloneRecordingLabel", { elapsed: elapsedSec, max: maxSec }, locale)}
                </span>
              ) : null}
              {isUploading ? (
                <span className="muted-text">{t("voice.cloneUploading", undefined, locale)}</span>
              ) : null}
            </div>

            {sampleName ? (
              <div className="voice-list-item">
                <div className="voice-list-item-head">
                  <div>
                    <span className="voice-item-title" data-testid="clone-sample-meta">
                      {t(
                        "voice.cloneSampleMeta",
                        { name: sampleName, size: formatFileSizeMb(sampleBytes) },
                        locale,
                      )}
                    </span>
                    {sampleDurationSec > 0 ? (
                      <div className="voice-item-meta">
                        {t(
                          "voice.cloneSampleDuration",
                          { sec: sampleDurationSec.toFixed(1) },
                          locale,
                        )}
                      </div>
                    ) : null}
                  </div>
                  <div className="voice-inline-actions">
                    <button
                      type="button"
                      className="voice-chip-btn"
                      disabled={!samplePreviewUrl}
                      data-testid="clone-sample-play-btn"
                      onClick={() => playSafeAudio("sample", samplePreviewUrl)}
                    >
                      {t(
                        playingKey === "sample" ? "voice.voiceStopBtn" : "voice.voicePreviewBtn",
                        undefined,
                        locale,
                      )}
                    </button>
                    <button
                      type="button"
                      className="voice-chip-btn"
                      disabled={isTranscribing || isUploading || !serverAudioUrl}
                      data-testid="clone-transcribe-btn"
                      onClick={() => void handleTranscribe()}
                    >
                      {t(
                        isTranscribing ? "voice.cloneTranscribing" : "voice.cloneTranscribe",
                        undefined,
                        locale,
                      )}
                    </button>
                    <button
                      type="button"
                      className="dash-icon-btn"
                      aria-label={t("voice.cloneClearSample", undefined, locale)}
                      data-testid="clone-clear-sample-btn"
                      onClick={clearSample}
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
                {detectedTranscript ? (
                  <p className="voice-item-snippet">
                    {t("voice.cloneTranscriptLabel", undefined, locale)}
                    {": "}
                    {detectedTranscript}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="form-field">
            <div className="voice-card-header">
              <label htmlFor="clone-script-input" className="form-label">
                {t("voice.cloneScriptHeading", undefined, locale)}
              </label>
              <button
                type="button"
                className="voice-chip-btn"
                data-testid="clone-next-script-btn"
                onClick={() => void handleNextScript()}
              >
                <RefreshIcon width={12} height={12} />
                <span>{t("voice.cloneNextScript", undefined, locale)}</span>
              </button>
            </div>
            <textarea
              id="clone-script-input"
              className="form-textarea"
              value={previewPromptText}
              placeholder={t("voice.cloneScriptPlaceholder", undefined, locale)}
              data-testid="clone-script-input"
              onChange={(event) => setPreviewPromptText(event.target.value)}
            />
          </div>

          <label className="voice-checkbox-row">
            <input
              type="checkbox"
              checked={removeNoise}
              data-testid="clone-denoise-checkbox"
              onChange={(event) => setRemoveNoise(event.target.checked)}
            />
            <span>{t("voice.cloneDenoiseLabel", undefined, locale)}</span>
          </label>

          <label className="voice-checkbox-row">
            <input
              type="checkbox"
              checked={hasConsent}
              data-testid="clone-consent-checkbox"
              onChange={(event) => setHasConsent(event.target.checked)}
            />
            <span>{t("voice.cloneConsentLabel", undefined, locale)}</span>
          </label>

          <div className="voice-inline-actions voice-clone-footer">
            <button
              type="button"
              className="btn-primary"
              disabled={
                isCreating || isUploading || isRecording || countdownSec !== null || !serverAudioUrl
              }
              data-testid="clone-submit-btn"
              onClick={() => void handleCreateClonedVoice()}
            >
              {t(isCreating ? "voice.cloneCreating" : "voice.cloneSubmit", undefined, locale)}
            </button>
          </div>
        </section>

        <section className="voice-card voice-card-clone-list" aria-label={t("voice.clonedListHeading", undefined, locale)}>
          <div className="voice-card-header">
            <h3 className="voice-card-title">{t("voice.clonedListHeading", undefined, locale)}</h3>
            <span className="voice-tag">{clonedVoices.length}</span>
          </div>

          <div className="voice-clone-filter-chips" role="tablist" data-testid="clone-filter-chips">
            {CLONE_FILTER_CHIPS.map((chip) => {
              const active = cloneFilter === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`voice-chip-btn${active ? " voice-chip-btn-active" : ""}`}
                  data-testid={`clone-filter-chip-${chip.id}`}
                  onClick={() => setCloneFilter(chip.id)}
                >
                  {t(chip.labelKey, undefined, locale)}
                </button>
              );
            })}
          </div>

          {(() => {
            const filteredClones = clonedVoices.filter((v) => {
              if (cloneFilter === "All") return true;
              if (cloneFilter === "Vietnamese" || cloneFilter === "English") {
                return (v.language ?? "").toLowerCase() === cloneFilter.toLowerCase();
              }
              return (v.gender ?? "").toLowerCase() === cloneFilter.toLowerCase();
            });
            return filteredClones.length === 0 ? (
            <div className="voice-empty-center">
              <p className="muted-text">{t("voice.clonedListEmpty", undefined, locale)}</p>
            </div>
          ) : (
            <div className="voice-list">
              {filteredClones.map((voice, index) => {
                const id = voice.id ?? `clone-${index}`;
                const name = voice.name ?? id;
                const playKey = `cloned:${id}`;
                const isPlaying = playingKey === playKey;
                const audioUrl = voice.previewUrl ?? voice.sampleUrl;
                const confirming = deleteConfirmId === id;

                return (
                  <article
                    key={id}
                    className="voice-list-item"
                    data-testid={`cloned-voice-${id}`}
                  >
                    <div className="voice-list-item-head">
                      <div>
                        <h4 className="voice-item-title">{name}</h4>
                        <span className="voice-item-meta">
                          {[voice.engineId, voice.language, voice.gender].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                      <div className="voice-inline-actions">
                        <button
                          type="button"
                          className="voice-chip-btn"
                          disabled={!audioUrl}
                          data-testid={`clone-play-${id}`}
                          onClick={() => playSafeAudio(playKey, audioUrl)}
                        >
                          {t(
                            isPlaying ? "voice.voiceStopBtn" : "voice.voicePreviewBtn",
                            undefined,
                            locale,
                          )}
                        </button>
                        <button
                          type="button"
                          className="voice-chip-btn"
                          data-testid={`clone-use-${id}`}
                          onClick={() => handleUseInTts(voice)}
                        >
                          {t("voice.clonedUseInTts", undefined, locale)}
                        </button>
                        <button
                          type="button"
                          className="dash-icon-btn"
                          aria-label={t("voice.clonedDelete", undefined, locale)}
                          disabled={deletingId === id}
                          data-testid={`clone-delete-${id}`}
                          onClick={() => setDeleteConfirmId(id)}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </div>

                    {confirming ? (
                      <div className="voice-confirm-box" role="alertdialog" aria-label={name}>
                        <span>{t("voice.clonedDeleteConfirm", { name }, locale)}</span>
                        <div className="voice-inline-actions">
                          <button
                            type="button"
                            className="btn-danger"
                            disabled={deletingId === id}
                            data-testid={`clone-delete-confirm-${id}`}
                            onClick={() => void handleDeleteClonedVoice(id)}
                          >
                            {t("voice.confirmDelete", undefined, locale)}
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={deletingId === id}
                            onClick={() => setDeleteConfirmId(null)}
                          >
                            {t("voice.cancel", undefined, locale)}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          );
          })()}
        </section>
      </div>
    </div>
  );
}

export default VoiceClonePanel;
