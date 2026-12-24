import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Project } from "../../../../shared/contracts/domain/project";
import type {
  VoiceEngine,
  VoiceHistoryItem,
} from "../../../../shared/contracts/http/schemas";
import { apiClient, type ApiClient } from "../../api/client";
import {
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  PlusIcon,
  TrashIcon,
} from "../../components/icons";
import { ModalDialog } from "../../components/ModalDialog";
import { getLocale, t, type Locale } from "../../i18n";
import { uiStore } from "../../state/ui";
import { VoiceModelsTab } from "../settings/VoiceModelsTab";
import {
  isRecord,
  isSafeVoiceAudioUrl,
  isServiceUnavailableError,
  releaseAudioElement,
  voiceStore,
  type SelectedVoiceRef,
  type VoiceStore,
} from "./voiceStore";
import "./voice.css";

interface ModelOption {
  id: string;
  labelKey: "voice.modelDefault" | "voice.modelHd" | "voice.modelFast";
}

const ENGINE_MODEL_OPTIONS: Record<string, readonly ModelOption[]> = {
  edge_tts: [{ id: "edge-neural", labelKey: "voice.modelDefault" }],
  vieneu: [
    { id: "vieneu-standard", labelKey: "voice.modelDefault" },
    { id: "vieneu-fast", labelKey: "voice.modelFast" },
  ],
  audio8: [
    { id: "audio8-hd", labelKey: "voice.modelHd" },
    { id: "audio8-standard", labelKey: "voice.modelDefault" },
  ],
  zerotts: [{ id: "zerotts-standard", labelKey: "voice.modelDefault" }],
  elevenlabs: [
    { id: "eleven_multilingual_v2", labelKey: "voice.modelHd" },
    { id: "eleven_flash_v2_5", labelKey: "voice.modelFast" },
  ],
  minimax: [{ id: "speech-02-hd", labelKey: "voice.modelHd" }],
};

const PAUSE_TAGS = [
  { tag: '<break time="0.5s" />', labelKey: "voice.pauseTag05" as const, testId: "tts-pause-05s-btn" },
  { tag: '<break time="1s" />', labelKey: "voice.pauseTag10" as const, testId: "tts-pause-1s-btn" },
  { tag: '<break time="2s" />', labelKey: "voice.pauseTag20" as const, testId: "tts-pause-2s-btn" },
];

const FALLBACK_ENGINES: readonly VoiceEngine[] = [
  { id: "edge_tts", name: "Edge Neural TTS", mode: "online", downloaded: true, enabled: true },
  { id: "audio8", name: "Audio 8", mode: "offline", sizeLabel: "1.8 GB", downloaded: false, enabled: true },
  { id: "vieneu", name: "VieNeu-TTS (Clone)", mode: "offline", sizeLabel: "1.2 GB", downloaded: false, enabled: true },
];

function formatActionError(err: unknown, locale: Locale): string {
  if (isServiceUnavailableError(err)) {
    return t("voice.errorServiceUnavailable", undefined, locale);
  }
  const message =
    err instanceof Error && err.message ? err.message : t("voice.errorLoadFailed", undefined, locale);
  return t("voice.errorGeneric", { message }, locale);
}

function normalizeSelectedVoice(raw: unknown, fallbackEngineId: string): SelectedVoiceRef | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === "string" && raw.id ? raw.id : typeof raw.name === "string" ? raw.name : "";
  if (!id) return null;
  const name = typeof raw.name === "string" && raw.name ? raw.name : id;
  const engineId = typeof raw.engineId === "string" && raw.engineId ? raw.engineId : fallbackEngineId;
  const audioPreviewUrl =
    typeof raw.audioPreviewUrl === "string"
      ? raw.audioPreviewUrl
      : typeof raw.previewUrl === "string"
        ? raw.previewUrl
        : undefined;
  return {
    id,
    name,
    engineId,
    audioPreviewUrl,
    isCloned: raw.isCloned === true,
    language: typeof raw.language === "string" ? raw.language : undefined,
    gender: typeof raw.gender === "string" ? raw.gender : undefined,
  };
}

function getEngineDisplayName(engine: VoiceEngine): string {
  return engine.displayName || engine.name || engine.id;
}

export interface TtsPanelProps {
  api?: ApiClient;
  locale?: Locale;
  store?: VoiceStore;
  onBeforeAddToEditor?: (projectId: string) => Promise<void>;
}

export function TtsPanel({
  api = apiClient,
  locale = getLocale(),
  store = voiceStore,
  onBeforeAddToEditor,
}: TtsPanelProps) {
  const state = store.useStore();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [showModels, setShowModels] = useState(false);
  const [promptDismissedLocally, setPromptDismissedLocally] = useState(false);
  const [historyBusyId, setHistoryBusyId] = useState<string | null>(null);
  const [clearingHistory, setClearingHistory] = useState(false);
  const [rightTab, setRightTab] = useState<"settings" | "history">("settings");

  // Add-to-Editor modal state
  const [addModalItem, setAddModalItem] = useState<VoiceHistoryItem | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [placeOnTimeline, setPlaceOnTimeline] = useState(true);
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const generateAbortRef = useRef<AbortController | null>(null);
  const draftSaveAbortRef = useRef<AbortController | null>(null);
  const playTokenRef = useRef(0);
  const activePlayTokenRef = useRef(0);
  const generatingRef = useRef(false);
  const deletingHistoryRef = useRef(false);
  const addingToEditorRef = useRef(false);

  const settingsModalOpen = uiStore.useStore((s) =>
    s.modals.some((modal) => modal.type === "settings"),
  );
  const prevShowModelsRef = useRef(showModels);
  const prevSettingsOpenRef = useRef(settingsModalOpen);

  const stopAudio = useCallback(() => {
    playTokenRef.current += 1;
    releaseAudioElement(audioRef.current);
    if (mountedRef.current) setPlayingKey(null);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const audio = audioRef.current;
    return () => {
      mountedRef.current = false;
      playTokenRef.current += 1;
      generateAbortRef.current?.abort();
      generateAbortRef.current = null;
      generatingRef.current = false;
      draftSaveAbortRef.current?.abort();
      draftSaveAbortRef.current = null;
      releaseAudioElement(audio);
    };
  }, []);

  // Mount fetches ONLY TS-owned routes without ?engine=elevenlabs, dismiss-model-prompt,
  // audio/:filename, or idle models/status polling.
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
      .catch((err) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        setError(formatActionError(err, localeRef.current));
        store.dispatch({ type: "set_engines", engines: [] });
      });

    api
      .getVoiceHistory(controller.signal)
      .then((res) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        if (Array.isArray(res.history)) {
          store.dispatch({ type: "set_history", history: res.history });
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        setError(formatActionError(err, localeRef.current));
      });

    api
      .getClonedVoices(controller.signal)
      .then((res) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        if (Array.isArray(res.voices)) {
          store.dispatch({ type: "set_cloned_voices", voices: res.voices });
        }
      })
      .catch(() => {
        // Non-fatal: built-in voices remain selectable.
      });

    api
      .getTtsVoices(undefined, controller.signal)
      .then((res) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        if (Array.isArray(res.voices)) {
          store.dispatch({ type: "set_voices", voices: res.voices });
        }
      })
      .catch(() => {
        // Non-fatal: default voice fallback remains available.
      });

    if (!store.getState().draftHydrated) {
      api
        .getVoiceDraftState(controller.signal)
        .then((res) => {
          if (controller.signal.aborted || !mountedRef.current) return;
          const rawRoot = isRecord(res.state) ? res.state : null;
          const rawDraft = rawRoot && isRecord(rawRoot.draft) ? rawRoot.draft : rawRoot;
          if (!rawDraft) {
            store.dispatch({ type: "hydrate_draft", draft: null });
            return;
          }
          const selectedEngineId =
            typeof rawDraft.selectedEngineId === "string" && rawDraft.selectedEngineId
              ? rawDraft.selectedEngineId
              : isRecord(rawDraft.selectedEngine) && typeof rawDraft.selectedEngine.id === "string"
                ? rawDraft.selectedEngine.id
                : undefined;
          const selectedModelId =
            typeof rawDraft.selectedModelId === "string" && rawDraft.selectedModelId
              ? rawDraft.selectedModelId
              : isRecord(rawDraft.selectedModel) && typeof rawDraft.selectedModel.id === "string"
                ? rawDraft.selectedModel.id
                : undefined;
          store.dispatch({
            type: "hydrate_draft",
            draft: {
              scriptText: typeof rawDraft.scriptText === "string" ? rawDraft.scriptText : undefined,
              selectedEngineId,
              selectedModelId,
              selectedVoice:
                normalizeSelectedVoice(
                  rawDraft.selectedVoice,
                  selectedEngineId || store.getState().selectedEngineId,
                ) ?? undefined,
              params: isRecord(rawDraft.settings) ? rawDraft.settings : undefined,
            },
          });
        })
        .catch(() => {
          if (controller.signal.aborted || !mountedRef.current) return;
          if (!store.getState().draftHydrated) {
            store.dispatch({ type: "hydrate_draft", draft: null });
          }
        });
    }

    return () => {
      controller.abort();
    };
  }, [api, store]);

  // Refresh engines only after the models drawer or Settings modal closes.
  useEffect(() => {
    const modelsClosed = prevShowModelsRef.current && !showModels;
    const settingsClosed = prevSettingsOpenRef.current && !settingsModalOpen;
    prevShowModelsRef.current = showModels;
    prevSettingsOpenRef.current = settingsModalOpen;
    if (!modelsClosed && !settingsClosed) return;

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
        // Non-fatal: keep existing engine list.
      });

    return () => {
      controller.abort();
    };
  }, [api, settingsModalOpen, showModels, store]);

  // Debounced draft auto-save runs strictly after initial hydration AND a user edit.
  useEffect(() => {
    if (!state.draftHydrated || !state.draftDirty) return;
    const revision = state.draftRevision;

    const timer = window.setTimeout(() => {
      draftSaveAbortRef.current?.abort();
      const controller = new AbortController();
      draftSaveAbortRef.current = controller;

      const selectedEngine = state.engines.find((e) => e.id === state.selectedEngineId) ?? null;
      api
        .saveVoiceDraftState(
          {
            draft: {
              scriptText: state.scriptText,
              selectedEngineId: state.selectedEngineId,
              selectedEngine,
              selectedVoice: state.selectedVoice,
              selectedModelId: state.selectedModelId,
              selectedModel: { id: state.selectedModelId, engineId: state.selectedEngineId },
              settings: state.params,
            },
          },
          controller.signal,
        )
        .then(() => {
          if (!controller.signal.aborted && mountedRef.current) {
            store.dispatch({ type: "mark_draft_saved", revision });
          }
        })
        .catch(() => {
          // Preserve dirty draft text locally if persistence fails.
        });
    }, 400);

    return () => {
      window.clearTimeout(timer);
      draftSaveAbortRef.current?.abort();
    };
  }, [
    api,
    state.draftDirty,
    state.draftHydrated,
    state.draftRevision,
    state.engines,
    state.params,
    state.scriptText,
    state.selectedEngineId,
    state.selectedModelId,
    state.selectedVoice,
    store,
  ]);

  // Fetch projects when Add-to-Editor modal opens.
  useEffect(() => {
    if (!addModalItem) return;
    const controller = new AbortController();
    setLoadingProjects(true);
    setAddError(null);
    api
      .listProjects(controller.signal)
      .then((res) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        setProjects(res.projects);
        setSelectedProjectId((prev) => {
          if (prev && res.projects.some((p) => p.id === prev)) return prev;
          return res.projects[0]?.id ?? "";
        });
      })
      .catch((err) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        setAddError(formatActionError(err, localeRef.current));
      })
      .finally(() => {
        if (!controller.signal.aborted && mountedRef.current) {
          setLoadingProjects(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [addModalItem, api]);

  const availableEngines = state.engines.length > 0 ? state.engines : FALLBACK_ENGINES;
  const currentEngine =
    availableEngines.find((e) => e.id === state.selectedEngineId) ?? availableEngines[0]!;

  const offlineEngines = state.engines.filter((e) => e.mode === "offline" && Boolean(e.sizeLabel));
  const hasAnyOfflineModel = offlineEngines.some((e) => e.downloaded === true);
  const showMissingModelsPrompt =
    state.enginesLoaded &&
    offlineEngines.length > 0 &&
    !hasAnyOfflineModel &&
    !state.modelPromptDismissed &&
    !promptDismissedLocally;

  const voiceOptions = useMemo<SelectedVoiceRef[]>(() => {
    const builtIn: SelectedVoiceRef[] = [];
    for (const v of state.voices) {
      const id = v.id ?? v.name ?? "";
      if (!id) continue;
      builtIn.push({
        id,
        name: v.name ?? v.label ?? id,
        engineId: v.engineId || "edge_tts",
        audioPreviewUrl: v.previewUrl ?? v.audioPreviewUrl,
        language: v.language ?? v.lang,
        gender: v.gender,
      });
    }
    const cloned: SelectedVoiceRef[] = [];
    for (const cv of state.clonedVoices) {
      const id = cv.id ?? cv.name ?? "";
      if (!id) continue;
      cloned.push({
        id,
        name: cv.name ?? id,
        engineId: cv.engineId || "vieneu",
        audioPreviewUrl: cv.previewUrl ?? cv.sampleUrl,
        isCloned: true,
        language: cv.language,
        gender: cv.gender,
      });
    }
    const combined = [...cloned, ...builtIn];
    const matchingEngine = combined.filter((v) => v.engineId === currentEngine.id);
    const base = matchingEngine.length > 0 ? matchingEngine : combined;
    if (state.selectedVoice && !base.some((v) => v.id === state.selectedVoice!.id)) {
      return [state.selectedVoice, ...base];
    }
    return base;
  }, [currentEngine.id, state.clonedVoices, state.selectedVoice, state.voices]);

  const activeVoice = useMemo<SelectedVoiceRef | null>(() => {
    if (state.selectedVoice) {
      return voiceOptions.find((v) => v.id === state.selectedVoice!.id) ?? state.selectedVoice;
    }
    return voiceOptions[0] ?? null;
  }, [state.selectedVoice, voiceOptions]);

  const modelOptions =
    ENGINE_MODEL_OPTIONS[currentEngine.id] ?? ENGINE_MODEL_OPTIONS.edge_tts!;
  const activeModelId = modelOptions.some((m) => m.id === state.selectedModelId)
    ? state.selectedModelId
    : modelOptions[0]!.id;

  const playSafeAudio = (
    key: string,
    url: string | undefined,
    allowGeneratedAudio = false,
  ): void => {
    if (playingKey === key) {
      stopAudio();
      return;
    }
    stopAudio();
    if (!url || !isSafeVoiceAudioUrl(url, { allowGeneratedAudio })) {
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

  const handleInsertPauseTag = (tag: string): void => {
    const el = textareaRef.current;
    const current = state.scriptText;
    const start = el && typeof el.selectionStart === "number" ? el.selectionStart : current.length;
    const end = el && typeof el.selectionEnd === "number" ? el.selectionEnd : start;
    const before = current.slice(0, start);
    const after = current.slice(end);
    const lead = before.length > 0 && !/\s$/.test(before) ? " " : "";
    const trail = after.length > 0 && !/^\s/.test(after) ? " " : "";
    const inserted = `${lead}${tag}${trail}`;
    const nextText = `${before}${inserted}${after}`;
    store.dispatch({ type: "set_script_text", text: nextText, markDirty: true });
    if (el) {
      const caret = before.length + inserted.length;
      window.requestAnimationFrame(() => {
        el.focus();
        try {
          el.setSelectionRange(caret, caret);
        } catch {
          // Ignore selection errors in detached elements.
        }
      });
    }
  };

  const handleEngineChange = (engineId: string): void => {
    store.dispatch({ type: "set_selected_engine", engineId, markDirty: true });
    const nextModels = ENGINE_MODEL_OPTIONS[engineId] ?? ENGINE_MODEL_OPTIONS.edge_tts!;
    store.dispatch({ type: "set_selected_model", modelId: nextModels[0]!.id, markDirty: true });
    const firstBuiltIn = state.voices.find((v) => (v.engineId || "edge_tts") === engineId);
    const firstCloned = state.clonedVoices.find((cv) => (cv.engineId || "vieneu") === engineId);
    const firstMatching = firstCloned ?? firstBuiltIn;
    if (firstMatching) {
      const id = firstMatching.id ?? firstMatching.name ?? "";
      if (id) {
        store.dispatch({
          type: "set_selected_voice",
          voice: {
            id,
            name: firstMatching.name ?? id,
            engineId,
            isCloned: Boolean(firstCloned),
            audioPreviewUrl: firstCloned
              ? firstCloned.previewUrl ?? firstCloned.sampleUrl
              : firstBuiltIn?.previewUrl ?? firstBuiltIn?.audioPreviewUrl,
          },
          markDirty: true,
        });
        return;
      }
    }
    store.dispatch({ type: "set_selected_voice", voice: null, markDirty: true });
  };

  const handleVoiceChange = (voiceId: string): void => {
    const picked = voiceOptions.find((v) => v.id === voiceId) ?? null;
    store.dispatch({ type: "set_selected_voice", voice: picked, markDirty: true });
  };

  const handleGenerate = async (): Promise<void> => {
    const trimmed = state.scriptText.trim();
    if (!trimmed) {
      setError(t("voice.scriptRequired", undefined, locale));
      return;
    }
    if (generatingRef.current || isGenerating) return;
    generatingRef.current = true;
    setError(null);
    setNotice(null);
    setIsGenerating(true);

    generateAbortRef.current?.abort();
    const controller = new AbortController();
    generateAbortRef.current = controller;

    try {
      const res = await api.generateVoice(
        {
          text: state.scriptText,
          engine: currentEngine.id,
          engineName: getEngineDisplayName(currentEngine),
          voice: activeVoice?.id,
          voiceName: activeVoice?.name,
          speed: state.params.speed,
          pauseMs: state.params.pauseMs,
          pitch: state.params.pitch,
          speakerDb: state.params.speakerDb,
          stability: state.params.stability,
          similarity: state.params.similarity,
          styleExaggeration: state.params.styleExaggeration,
          speakerBoost: state.params.speakerBoost,
          modelId: activeModelId,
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
      const historyItem: VoiceHistoryItem = res.historyItem ?? {
        id: `hist_${Date.now()}`,
        textSnippet: trimmed.length > 75 ? `${trimmed.slice(0, 75)}...` : trimmed,
        fullText: state.scriptText,
        voiceId: activeVoice?.id,
        voiceName: res.voiceName ?? activeVoice?.name,
        engineId: res.engine ?? currentEngine.id,
        modelId: activeModelId,
        durationSec: res.duration,
        audioUrl: res.audioUrl,
        settings: { ...state.params },
      };
      store.dispatch({ type: "prepend_history", item: historyItem });
    } catch (err) {
      if (controller.signal.aborted || !mountedRef.current) return;
      setError(formatActionError(err, localeRef.current));
    } finally {
      if (generateAbortRef.current === controller) {
        generateAbortRef.current = null;
        generatingRef.current = false;
      }
      if (mountedRef.current) setIsGenerating(false);
    }
  };

  const handleCancelGenerate = (): void => {
    generateAbortRef.current?.abort();
    generateAbortRef.current = null;
    generatingRef.current = false;
    setIsGenerating(false);
  };

  const handleDismissPrompt = async (): Promise<void> => {
    setError(null);
    try {
      const res = await api.dismissVoiceModelPrompt();
      if (!mountedRef.current) return;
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
      setPromptDismissedLocally(true);
      store.dispatch({ type: "set_model_prompt_dismissed", dismissed: true });
    } catch (err) {
      if (!mountedRef.current) return;
      setError(formatActionError(err, localeRef.current));
    }
  };

  const handleDeleteHistory = async (id: string): Promise<void> => {
    if (deletingHistoryRef.current || historyBusyId || clearingHistory) return;
    deletingHistoryRef.current = true;
    setHistoryBusyId(id);
    setError(null);
    try {
      const res = await api.deleteVoiceHistoryItem(id);
      if (!mountedRef.current) return;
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
      if (playingKey === `hist:${id}`) stopAudio();
      store.dispatch({ type: "remove_history", id });
    } catch (err) {
      if (!mountedRef.current) return;
      setError(formatActionError(err, localeRef.current));
    } finally {
      deletingHistoryRef.current = false;
      if (mountedRef.current) setHistoryBusyId(null);
    }
  };

  const handleClearHistory = async (): Promise<void> => {
    if (deletingHistoryRef.current || clearingHistory || historyBusyId || state.history.length === 0) {
      return;
    }
    deletingHistoryRef.current = true;
    setClearingHistory(true);
    setError(null);
    try {
      const res = await api.clearVoiceHistory();
      if (!mountedRef.current) return;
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
      if (playingKey?.startsWith("hist:")) stopAudio();
      store.dispatch({ type: "clear_history" });
    } catch (err) {
      if (!mountedRef.current) return;
      setError(formatActionError(err, localeRef.current));
    } finally {
      deletingHistoryRef.current = false;
      if (mountedRef.current) setClearingHistory(false);
    }
  };

  const handleSubmitAddToEditor = async (): Promise<void> => {
    if (!addModalItem || addingToEditorRef.current || addBusy) return;
    if (!addModalItem.audioUrl) {
      setAddError(t("voice.addToEditorMissingAudio", undefined, locale));
      return;
    }
    if (!selectedProjectId) return;
    addingToEditorRef.current = true;
    setAddBusy(true);
    setAddError(null);
    try {
      if (onBeforeAddToEditor) {
        await onBeforeAddToEditor(selectedProjectId);
      }
      const res = await api.addVoiceToEditor({
        mode: "existing",
        targetProjectId: selectedProjectId,
        placeOnTimeline,
        item: addModalItem,
      });
      if (!mountedRef.current) return;
      const projectName = projects.find((p) => p.id === selectedProjectId)?.name ?? res.projectId;
      setAddModalItem(null);
      setNotice(t("voice.addToEditorSuccess", { name: projectName }, localeRef.current));
    } catch (err) {
      if (!mountedRef.current) return;
      setAddError(formatActionError(err, localeRef.current));
    } finally {
      addingToEditorRef.current = false;
      if (mountedRef.current) setAddBusy(false);
    }
  };

  return (
    <div className="voice-workspace" data-testid="tts-panel">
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
        <div className="notice-box notice-error voice-notice-row" role="alert" data-testid="voice-error-banner">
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
        <div className="notice-box notice-success voice-notice-row" role="status" data-testid="voice-success-banner">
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

      {showMissingModelsPrompt ? (
        <div className="voice-missing-banner" role="status" data-testid="voice-missing-models-prompt">
          <div className="voice-missing-copy">
            <h3 className="voice-missing-title">{t("voice.missingModelsTitle", undefined, locale)}</h3>
            <p className="muted-text">{t("voice.missingModelsDesc", undefined, locale)}</p>
          </div>
          <div className="voice-inline-actions">
            <button
              type="button"
              className="btn-primary"
              data-testid="voice-download-models-btn"
              onClick={() => {
                setShowModels(false);
                uiStore.dispatch({ type: "push", modal: { type: "settings", section: "voice" } });
              }}
            >
              <DownloadIcon />
              <span>{t("voice.downloadModels", undefined, locale)}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              data-testid="voice-dismiss-prompt-btn"
              onClick={() => void handleDismissPrompt()}
            >
              {t("voice.dismissPrompt", undefined, locale)}
            </button>
          </div>
        </div>
      ) : null}

      <div className="voice-layout voice-layout-tts">
        <section
          className="voice-card voice-card-script"
          aria-label={t("voice.scriptLabel", undefined, locale)}
        >
          <textarea
            id="tts-script-input"
            ref={textareaRef}
            className="voice-script-textarea"
            aria-label={t("voice.scriptLabel", undefined, locale)}
            value={state.scriptText}
            placeholder={t("voice.scriptPlaceholder", undefined, locale)}
            data-testid="tts-script-input"
            onChange={(event) =>
              store.dispatch({ type: "set_script_text", text: event.target.value, markDirty: true })
            }
          />

          {showModels ? (
            <div className="voice-models-drawer" data-testid="tts-models-drawer">
              <VoiceModelsTab api={api} locale={locale} />
            </div>
          ) : null}

          <div className="voice-script-footer">
            <div className="voice-pause-bar">
              {PAUSE_TAGS.map((item) => (
                <button
                  key={item.tag}
                  type="button"
                  className="voice-chip-btn"
                  data-testid={item.testId}
                  onClick={() => handleInsertPauseTag(item.tag)}
                >
                  <PlusIcon width={12} height={12} />
                  <span>{t(item.labelKey, undefined, locale)}</span>
                </button>
              ))}
              <button
                type="button"
                className="voice-chip-btn"
                aria-expanded={showModels}
                data-testid="tts-manage-models-toggle"
                onClick={() => setShowModels((prev) => !prev)}
              >
                {t(showModels ? "voice.hideModels" : "voice.manageModels", undefined, locale)}
              </button>
            </div>

            <div className="voice-inline-actions">
              <span className="voice-item-meta">
                {t("voice.scriptChars", { count: state.scriptText.length }, locale)}
              </span>
              {isGenerating ? (
                <button
                  type="button"
                  className="btn-secondary"
                  data-testid="tts-cancel-generate-btn"
                  onClick={handleCancelGenerate}
                >
                  {t("voice.cancel", undefined, locale)}
                </button>
              ) : null}
              <button
                type="button"
                className="btn-primary voice-generate-btn"
                disabled={isGenerating}
                data-testid="tts-generate-btn"
                onClick={() => void handleGenerate()}
              >
                {t(isGenerating ? "voice.generating" : "voice.generate", undefined, locale)}
              </button>
            </div>
          </div>
        </section>

        <div className="voice-card voice-card-sidebar">
          <div className="voice-sidebar-tabs-bar">
            <div className="voice-sidebar-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "settings"}
                className={`voice-sidebar-tab${rightTab === "settings" ? " voice-sidebar-tab-active" : ""}`}
                data-testid="tts-sidebar-tab-settings"
                onClick={() => setRightTab("settings")}
              >
                {t("voice.settingsHeading", undefined, locale)}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === "history"}
                className={`voice-sidebar-tab${rightTab === "history" ? " voice-sidebar-tab-active" : ""}`}
                data-testid="tts-sidebar-tab-history"
                onClick={() => setRightTab("history")}
              >
                {`${t("voice.historyHeading", undefined, locale)} (${state.history.length})`}
              </button>
            </div>
          </div>

          <div className="voice-sidebar-body" hidden={rightTab !== "settings"}>
            <div className="voice-card-header">
              <span className="form-label">{t("voice.engineLabel", undefined, locale)}</span>
              <button
                type="button"
                className="btn-link"
                data-testid="tts-reset-params-btn"
                onClick={() => store.dispatch({ type: "reset_params" })}
              >
                {t("voice.resetParams", undefined, locale)}
              </button>
            </div>

          <div className="form-field">
            <select
              id="tts-engine-select"
              className="form-select"
              value={currentEngine.id}
              data-testid="tts-engine-select"
              onChange={(event) => handleEngineChange(event.target.value)}
            >
              {availableEngines.map((engine) => {
                const statusParts: string[] = [getEngineDisplayName(engine)];
                if (engine.mode === "offline") {
                  statusParts.push(t("voice.engineModeOffline", undefined, locale));
                } else if (engine.mode === "online") {
                  statusParts.push(t("voice.engineModeOnline", undefined, locale));
                }
                if (engine.downloaded === false) {
                  statusParts.push(t("voice.engineNotInstalled", undefined, locale));
                } else if (engine.enabled === false) {
                  statusParts.push(t("voice.engineDisabled", undefined, locale));
                }
                return (
                  <option key={engine.id} value={engine.id}>
                    {statusParts.join(" · ")}
                  </option>
                );
              })}
            </select>
            {currentEngine.id === "elevenlabs" ? (
              <p className="muted-text">{t("voice.elevenLabsKeyNote", undefined, locale)}</p>
            ) : null}
          </div>

          <div className="form-field">
            <label htmlFor="tts-voice-select" className="form-label">
              {t("voice.voiceLabel", undefined, locale)}
            </label>
            <div className="voice-inline-actions">
              <select
                id="tts-voice-select"
                className="form-select"
                value={activeVoice?.id ?? ""}
                data-testid="tts-voice-select"
                onChange={(event) => handleVoiceChange(event.target.value)}
              >
                {voiceOptions.length === 0 ? (
                  <option value="">{t("voice.voiceDefault", undefined, locale)}</option>
                ) : (
                  voiceOptions.map((voice) => (
                    <option key={voice.id} value={voice.id}>
                      {voice.isCloned
                        ? `${voice.name} · ${t("voice.voiceClonedTag", undefined, locale)}`
                        : voice.name}
                    </option>
                  ))
                )}
              </select>
              <button
                type="button"
                className="btn-secondary"
                disabled={!activeVoice?.audioPreviewUrl}
                data-testid="tts-voice-preview-btn"
                onClick={() => playSafeAudio("selected-voice", activeVoice?.audioPreviewUrl)}
              >
                {t(
                  playingKey === "selected-voice" ? "voice.voiceStopBtn" : "voice.voicePreviewBtn",
                  undefined,
                  locale,
                )}
              </button>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="tts-model-select" className="form-label">
              {t("voice.modelLabel", undefined, locale)}
            </label>
            <select
              id="tts-model-select"
              className="form-select"
              value={activeModelId}
              data-testid="tts-model-select"
              onChange={(event) =>
                store.dispatch({ type: "set_selected_model", modelId: event.target.value, markDirty: true })
              }
            >
              {modelOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {t(option.labelKey, undefined, locale)}
                </option>
              ))}
            </select>
          </div>

          <div className="voice-slider-field">
            <div className="voice-slider-header">
              <label htmlFor="tts-speed-slider">{t("voice.speedLabel", undefined, locale)}</label>
              <span className="voice-slider-value">
                {t("voice.speedValue", { value: state.params.speed.toFixed(2) }, locale)}
              </span>
            </div>
            <input
              id="tts-speed-slider"
              type="range"
              className="voice-range"
              min={0.5}
              max={2}
              step={0.05}
              value={state.params.speed}
              data-testid="tts-speed-slider"
              onChange={(event) =>
                store.dispatch({
                  type: "update_params",
                  patch: { speed: Number(event.target.value) },
                  markDirty: true,
                })
              }
            />
          </div>

          <div className="voice-slider-field">
            <div className="voice-slider-header">
              <label htmlFor="tts-pause-slider">{t("voice.pauseLabel", undefined, locale)}</label>
              <span className="voice-slider-value">
                {state.params.pauseMs < 0
                  ? t("voice.pauseAuto", undefined, locale)
                  : t("voice.pauseValue", { value: state.params.pauseMs }, locale)}
              </span>
            </div>
            <input
              id="tts-pause-slider"
              type="range"
              className="voice-range"
              min={-1}
              max={2000}
              step={50}
              value={state.params.pauseMs}
              data-testid="tts-pause-slider"
              onChange={(event) =>
                store.dispatch({
                  type: "update_params",
                  patch: { pauseMs: Number(event.target.value) },
                  markDirty: true,
                })
              }
            />
          </div>

          <div className="voice-slider-field">
            <div className="voice-slider-header">
              <label htmlFor="tts-pitch-slider">{t("voice.pitchLabel", undefined, locale)}</label>
              <span className="voice-slider-value">
                {t("voice.pitchValue", { value: state.params.pitch }, locale)}
              </span>
            </div>
            <input
              id="tts-pitch-slider"
              type="range"
              className="voice-range"
              min={-12}
              max={12}
              step={1}
              value={state.params.pitch}
              data-testid="tts-pitch-slider"
              onChange={(event) =>
                store.dispatch({
                  type: "update_params",
                  patch: { pitch: Number(event.target.value) },
                  markDirty: true,
                })
              }
            />
          </div>

          <div className="voice-slider-field">
            <div className="voice-slider-header">
              <label htmlFor="tts-volume-slider">{t("voice.volumeLabel", undefined, locale)}</label>
              <span className="voice-slider-value">
                {t("voice.volumeValue", { value: state.params.speakerDb }, locale)}
              </span>
            </div>
            <input
              id="tts-volume-slider"
              type="range"
              className="voice-range"
              min={-12}
              max={12}
              step={1}
              value={state.params.speakerDb}
              data-testid="tts-volume-slider"
              onChange={(event) =>
                store.dispatch({
                  type: "update_params",
                  patch: { speakerDb: Number(event.target.value) },
                  markDirty: true,
                })
              }
            />
          </div>
          </div>

          <section
            className="voice-sidebar-body"
            hidden={rightTab !== "history"}
            aria-label={t("voice.historyHeading", undefined, locale)}
          >
            <div className="voice-card-header">
              <span className="voice-tag">
                {t("voice.historyCount", { count: state.history.length }, locale)}
              </span>
              {state.history.length > 0 ? (
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={clearingHistory || historyBusyId !== null}
                  data-testid="tts-history-clear-btn"
                  onClick={() => void handleClearHistory()}
                >
                  <TrashIcon />
                  <span>{t("voice.historyClearAll", undefined, locale)}</span>
                </button>
              ) : null}
            </div>

        {state.history.length === 0 ? (
          <p className="muted-text">{t("voice.historyEmpty", undefined, locale)}</p>
        ) : (
          <div className="voice-list">
            {state.history.map((item) => {
              const playKey = `hist:${item.id}`;
              const isPlaying = playingKey === playKey;
              const label = item.voiceName || item.id;
              return (
                <article
                  key={item.id}
                  className="voice-list-item"
                  data-testid={`tts-history-item-${item.id}`}
                >
                  <div className="voice-list-item-head">
                    <div>
                      <h4 className="voice-item-title">{label}</h4>
                      <span className="voice-item-meta">
                        {[
                          item.engineId,
                          typeof item.durationSec === "number"
                            ? t("voice.historyDuration", { sec: item.durationSec }, locale)
                            : null,
                          item.timestamp,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                    <div className="voice-inline-actions">
                      <button
                        type="button"
                        className="voice-chip-btn"
                        aria-label={t(
                          isPlaying ? "voice.historyStopAria" : "voice.historyPlayAria",
                          { name: label },
                          locale,
                        )}
                        disabled={!item.audioUrl}
                        data-testid={`tts-history-play-${item.id}`}
                        onClick={() => playSafeAudio(playKey, item.audioUrl, true)}
                      >
                        {t(isPlaying ? "voice.voiceStopBtn" : "voice.voicePreviewBtn", undefined, locale)}
                      </button>
                      <button
                        type="button"
                        className="voice-chip-btn"
                        data-testid={`tts-history-apply-${item.id}`}
                        onClick={() => store.dispatch({ type: "apply_history_item", item })}
                      >
                        {t("voice.historyApply", undefined, locale)}
                      </button>
                      <button
                        type="button"
                        className="voice-chip-btn"
                        data-testid={`tts-history-add-${item.id}`}
                        onClick={() => setAddModalItem(item)}
                      >
                        {t("voice.historyAddToEditor", undefined, locale)}
                      </button>
                      <button
                        type="button"
                        className="dash-icon-btn"
                        aria-label={t("voice.historyDelete", undefined, locale)}
                        disabled={historyBusyId === item.id || clearingHistory}
                        data-testid={`tts-history-delete-${item.id}`}
                        onClick={() => void handleDeleteHistory(item.id)}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>
                  {item.textSnippet || item.fullText ? (
                    <p className="voice-item-snippet">{item.textSnippet || item.fullText}</p>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
          </section>
        </div>
      </div>

      {addModalItem ? (
        <ModalDialog
          id="voice-add-editor-modal"
          title={t("voice.addToEditorTitle", undefined, locale)}
          locale={locale}
          onClose={() => {
            if (!addBusy) setAddModalItem(null);
          }}
        >
          <p className="muted-text">{t("voice.addToEditorDesc", undefined, locale)}</p>
          {addError ? (
            <div className="notice-box notice-error" role="alert" data-testid="voice-add-editor-error">
              {addError}
            </div>
          ) : null}
          {loadingProjects ? (
            <p className="muted-text">{t("voice.addToEditorLoadingProjects", undefined, locale)}</p>
          ) : projects.length === 0 ? (
            <p className="muted-text">{t("voice.addToEditorNoProjects", undefined, locale)}</p>
          ) : (
            <div className="form-field">
              <span className="form-label">{t("voice.addToEditorProjectLabel", undefined, locale)}</span>
              <div className="voice-project-picker" role="listbox" aria-label={t("voice.addToEditorProjectLabel", undefined, locale)}>
                {projects.map((project) => {
                  const selected = project.id === selectedProjectId;
                  return (
                    <button
                      key={project.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`voice-project-option${selected ? " voice-project-option-active" : ""}`}
                      data-testid={`voice-add-project-${project.id}`}
                      onClick={() => setSelectedProjectId(project.id)}
                    >
                      <span>{project.name}</span>
                      {selected ? <CheckIcon /> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <label className="voice-checkbox-row">
            <input
              type="checkbox"
              checked={placeOnTimeline}
              onChange={(event) => setPlaceOnTimeline(event.target.checked)}
            />
            <span>{t("voice.addToEditorPlaceTop", undefined, locale)}</span>
          </label>
          <div className="voice-inline-actions">
            <button
              type="button"
              className="btn-primary"
              disabled={addBusy || loadingProjects || !selectedProjectId}
              data-testid="voice-add-editor-submit"
              onClick={() => void handleSubmitAddToEditor()}
            >
              {t("voice.addToEditorSubmit", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={addBusy}
              onClick={() => setAddModalItem(null)}
            >
              {t("voice.cancel", undefined, locale)}
            </button>
          </div>
        </ModalDialog>
      ) : null}
    </div>
  );
}

export default TtsPanel;
