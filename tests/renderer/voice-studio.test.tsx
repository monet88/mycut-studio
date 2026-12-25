// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, type ApiClient } from "../../src/renderer/src/api/client";
import { TtsPanel } from "../../src/renderer/src/features/voice/TtsPanel";
import { VoiceClonePanel } from "../../src/renderer/src/features/voice/VoiceClonePanel";
import { VoiceStudioWorkspace } from "../../src/renderer/src/features/voice/VoiceStudioWorkspace";
import {
  createVoiceStore,
  encodePcmToWavBlob,
  isSafeVoiceAudioUrl,
  MAX_CLONE_SAMPLE_BYTES,
  type VoiceStore,
} from "../../src/renderer/src/features/voice/voiceStore";
import { uiStore } from "../../src/renderer/src/state/ui";

describe("voiceStore helpers", () => {
  it("strictly gates audio URLs to /voice-previews/*, /cloned-voices/*, /public/*, or same-origin blob:", () => {
    const origin = window.location.origin;

    expect(isSafeVoiceAudioUrl("/voice-previews/demo.mp3")).toBe(true);
    expect(isSafeVoiceAudioUrl("/cloned-voices/sample.wav")).toBe(true);
    expect(isSafeVoiceAudioUrl("/public/audio/music/loop.mp3")).toBe(true);
    expect(isSafeVoiceAudioUrl(`blob:${origin}/550e8400-e29b-41d4-a716-446655440000`)).toBe(true);

    // Reject empty prefixes, double slashes, query/hash, traversal, encodings, control chars, external, data:, api:
    expect(isSafeVoiceAudioUrl("/voice-previews/")).toBe(false);
    expect(isSafeVoiceAudioUrl("/voice-previews//")).toBe(false);
    expect(isSafeVoiceAudioUrl("/cloned-voices/")).toBe(false);
    expect(isSafeVoiceAudioUrl("/cloned-voices/sample.wav?v=1")).toBe(false);
    expect(isSafeVoiceAudioUrl("/public/")).toBe(false);
    expect(isSafeVoiceAudioUrl("/api/voice-studio/audio/clip.wav")).toBe(false);
    expect(isSafeVoiceAudioUrl("/api/voice-studio/audio/clip.wav", { allowGeneratedAudio: true })).toBe(
      true,
    );
    expect(
      isSafeVoiceAudioUrl("/api/voice-studio/audio/sub/clip.wav", { allowGeneratedAudio: true }),
    ).toBe(false);
    expect(isSafeVoiceAudioUrl("/api/voice-studio/audio/../x", { allowGeneratedAudio: true })).toBe(
      false,
    );
    expect(isSafeVoiceAudioUrl("/uploads/temp.wav")).toBe(false);
    expect(isSafeVoiceAudioUrl("https://cdn.example.com/preview.mp3")).toBe(false);
    expect(isSafeVoiceAudioUrl("http://127.0.0.1:6500/voice-previews/demo.mp3")).toBe(false);
    expect(isSafeVoiceAudioUrl("data:audio/wav;base64,UklGR")).toBe(false);
    expect(isSafeVoiceAudioUrl("//evil.com/voice-previews/demo.mp3")).toBe(false);
    expect(isSafeVoiceAudioUrl("blob:https://evil.example/uuid")).toBe(false);
    expect(isSafeVoiceAudioUrl("blob:http://localhost:3000/")).toBe(false);
    expect(isSafeVoiceAudioUrl("blob:http://localhost:3000/id?x=1")).toBe(false);
    expect(isSafeVoiceAudioUrl(`blob:${origin}/`)).toBe(false);
    expect(isSafeVoiceAudioUrl(`blob:${origin}/id?x=1`)).toBe(false);
    expect(isSafeVoiceAudioUrl(`blob:${origin}/a/b`)).toBe(false);
    expect(isSafeVoiceAudioUrl("blob:null/abc")).toBe(false);
    expect(isSafeVoiceAudioUrl("/voice-previews/../api/secret")).toBe(false);
    expect(isSafeVoiceAudioUrl("/voice-previews/%2e%2e/api/secret")).toBe(false);
    expect(isSafeVoiceAudioUrl("/voice-previews/%2E%2Fdemo.mp3")).toBe(false);
    expect(isSafeVoiceAudioUrl("/voice-previews/%5cdemo.mp3")).toBe(false);
    expect(isSafeVoiceAudioUrl("/voice-previews/%0afoo.mp3")).toBe(false);
    expect(isSafeVoiceAudioUrl("/voice-previews/%E0%A4%A")).toBe(false);
    expect(isSafeVoiceAudioUrl("/voice-previews/a.mp3?x=1")).toBe(false);
    expect(isSafeVoiceAudioUrl("/voice-previews/a\\b.mp3")).toBe(false);
    expect(isSafeVoiceAudioUrl("/voice-previews/demo\n.mp3")).toBe(false);
    expect(isSafeVoiceAudioUrl("/voice-previews/%252e%252e/x")).toBe(false);
  });

  it("encodes 16-bit mono PCM Float32 chunks into a valid RIFF/WAVE Blob", async () => {
    const sampleRate = 16000;
    const chunkA = new Float32Array([0, 0.5, -0.5, 1.5]);
    const chunkB = new Float32Array([-1.5, 0.25]);
    const blob = encodePcmToWavBlob([chunkA, chunkB], sampleRate);

    expect(blob.type).toBe("audio/wav");
    expect(blob.size).toBe(44 + 6 * 2);

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const view = new DataView(bytes.buffer);
    const ascii = (offset: number, len: number) =>
      String.fromCharCode(...bytes.slice(offset, offset + len));

    expect(ascii(0, 4)).toBe("RIFF");
    expect(view.getUint32(4, true)).toBe(36 + 6 * 2);
    expect(ascii(8, 4)).toBe("WAVE");
    expect(ascii(12, 4)).toBe("fmt ");
    expect(view.getUint32(16, true)).toBe(16);
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // Mono
    expect(view.getUint32(24, true)).toBe(sampleRate);
    expect(view.getUint32(28, true)).toBe(sampleRate * 2);
    expect(view.getUint16(32, true)).toBe(2);
    expect(view.getUint16(34, true)).toBe(16);
    expect(ascii(36, 4)).toBe("data");
    expect(view.getUint32(40, true)).toBe(6 * 2);

    expect(view.getInt16(44, true)).toBe(0);
    expect(view.getInt16(46, true)).toBe(16383);
    expect(view.getInt16(48, true)).toBe(-16384);
    expect(view.getInt16(50, true)).toBe(32767); // clamped +1
    expect(view.getInt16(52, true)).toBe(-32768); // clamped -1
    expect(view.getInt16(54, true)).toBe(8191);
  });

  it("keeps voice state strictly in-memory via createVoiceStore without touching localStorage", () => {
    const store = createVoiceStore();
    expect(store.getState().engines).toEqual([]);
    expect(store.getState().draftHydrated).toBe(false);
    expect(localStorage.length).toBe(0);

    store.dispatch({ type: "set_script_text", text: "Hello", markDirty: true });
    expect(store.getState().scriptText).toBe("Hello");
    expect(store.getState().draftDirty).toBe(true);
    expect(localStorage.length).toBe(0);
  });
});

function setControlValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string): void {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

function createMockVoiceApi(overrides?: Partial<ApiClient>): ApiClient {
  return {
    getVoiceEngines: vi.fn(async () => ({
      engines: [
        {
          id: "edge_tts",
          name: "Edge Neural TTS",
          mode: "online",
          downloaded: true,
          enabled: true,
        },
        {
          id: "vieneu",
          name: "VieNeu-TTS (Clone)",
          mode: "offline",
          sizeLabel: "1.2 GB",
          downloaded: false,
          enabled: true,
        },
        {
          id: "audio8",
          name: "Audio 8",
          mode: "offline",
          sizeLabel: "1.8 GB",
          downloaded: false,
          enabled: true,
        },
      ],
      modelPromptDismissed: false,
    })),
    getVoiceModelsStatus: vi.fn(async () => ({
      models: {},
      modelsList: [],
      edgeVoiceCount: 41,
    })),
    dismissVoiceModelPrompt: vi.fn(async () => ({ success: true })),
    getVoiceDraftState: vi.fn(async () => ({
      success: true,
      state: {
        draft: {
          scriptText: "Hydrated script",
          selectedEngineId: "edge_tts",
        },
      },
    })),
    saveVoiceDraftState: vi.fn(async (state) => ({ success: true, state })),
    getVoiceHistory: vi.fn(async () => ({
      success: true,
      history: [
        {
          id: "hist-1",
          textSnippet: "Old clip",
          fullText: "Old clip full text",
          voiceId: "v-local",
          voiceName: "Lan",
          engineId: "edge_tts",
          durationSec: 4,
          audioUrl: "/voice-previews/demo.mp3",
        },
      ],
    })),
    deleteVoiceHistoryItem: vi.fn(async () => ({ success: true, history: [] })),
    clearVoiceHistory: vi.fn(async () => ({ success: true, history: [] })),
    generateVoice: vi.fn(async () => {
      throw new ApiClientError(503, "Legacy disabled", { code: "SERVICE_UNAVAILABLE" });
    }),
    addVoiceToEditor: vi.fn(async () => {
      throw new ApiClientError(503, "Legacy disabled", { code: "SERVICE_UNAVAILABLE" });
    }),
    getTtsVoices: vi.fn(async () => ({
      voices: [
        {
          id: "v-local",
          name: "Lan",
          engineId: "edge_tts",
          language: "Vietnamese",
          gender: "Female",
          previewUrl: "/voice-previews/demo.mp3",
        },
        {
          id: "v-cdn",
          name: "Remote Voice",
          engineId: "edge_tts",
          language: "English",
          gender: "Male",
          previewUrl: "https://cdn.example.com/remote.mp3",
        },
      ],
    })),
    getClonedVoices: vi.fn(async () => ({ voices: [] })),
    createClonedVoice: vi.fn(async () => {
      throw new ApiClientError(503, "Legacy disabled", { code: "SERVICE_UNAVAILABLE" });
    }),
    deleteClonedVoice: vi.fn(async () => {
      throw new ApiClientError(503, "Legacy disabled", { code: "SERVICE_UNAVAILABLE" });
    }),
    getPreviewPools: vi.fn(async () => ({
      pools: {
        vi: { NARRATION: ["Xin chào đây là câu mẫu số một.", "Một câu mẫu khác cho giọng đọc."] },
        en: { NARRATION: ["Hello, this is sample prompt one.", "Here is another sample line."] },
      },
    })),
    getPreviewScript: vi.fn(async () => ({
      text: "Server preview prompt line.",
      poolSize: 2,
    })),
    listProjects: vi.fn(async () => ({
      projects: [{ id: "cc_1", name: "Demo Project", createdAt: "2026-01-01T00:00:00.000Z" }],
    })),
    getSettings: vi.fn(async () => ({ language: "en" })),
    ...overrides,
  } as unknown as ApiClient;
}

describe("TtsPanel", () => {
  let root: Root | null = null;
  let container: HTMLDivElement;
  let store: VoiceStore;
  let originalFetch: typeof globalThis.fetch;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    fetchMock = vi.fn(async () => {
      throw new Error("Unexpected raw fetch in TtsPanel test");
    });
    globalThis.fetch = fetchMock as unknown as typeof globalThis.fetch;
    document.body.innerHTML = '<div id="root"></div>';
    container = document.getElementById("root") as HTMLDivElement;
    store = createVoiceStore();
    uiStore.dispatch({ type: "clear" });
    uiStore.dispatch({ type: "set_active_tab", tab: "tts" });
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("obeys mount invariants: no elevenlabs, no dismiss, no models/status, no audio/:filename, and gates draft auto-save until hydration + edit", async () => {
    vi.useFakeTimers();
    const api = createMockVoiceApi();

    root = createRoot(container);
    await act(async () => {
      root!.render(<TtsPanel api={api} locale="en" store={store} />);
    });

    expect(api.getVoiceEngines).toHaveBeenCalledTimes(1);
    expect(api.getVoiceDraftState).toHaveBeenCalledTimes(1);
    expect(api.getVoiceHistory).toHaveBeenCalledTimes(1);
    expect(api.getClonedVoices).toHaveBeenCalledTimes(1);
    expect(api.getTtsVoices).toHaveBeenCalledTimes(1);
    expect((api.getTtsVoices as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toBeUndefined();
    expect(api.getVoiceModelsStatus).not.toHaveBeenCalled();
    expect(api.dismissVoiceModelPrompt).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();

    const audio = container.querySelector<HTMLAudioElement>("audio")!;
    expect(audio.getAttribute("preload")).toBe("none");
    expect(audio.hasAttribute("src")).toBe(false);

    // Waiting past debounce without user edits must NOT persist draft-state.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(api.saveVoiceDraftState).not.toHaveBeenCalled();

    // User edits script -> debounced save fires after 400ms.
    const textarea = container.querySelector<HTMLTextAreaElement>('[data-testid="tts-script-input"]')!;
    expect(textarea.value).toBe("Hydrated script");
    await act(async () => {
      setControlValue(textarea, "Edited script");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(450);
    });
    expect(api.saveVoiceDraftState).toHaveBeenCalledTimes(1);
    expect(api.saveVoiceDraftState).toHaveBeenCalledWith(
      expect.objectContaining({
        draft: expect.objectContaining({ scriptText: "Edited script" }),
      }),
      expect.any(AbortSignal),
    );
  });

  it("opens Settings directly on 'voice' from missing-models prompt and surfaces 503 without losing form state", async () => {
    const api = createMockVoiceApi({
      dismissVoiceModelPrompt: vi.fn(async () => {
        throw new ApiClientError(503, "Unavailable", { code: "SERVICE_UNAVAILABLE" });
      }),
      deleteVoiceHistoryItem: vi.fn(async () => {
        throw new ApiClientError(503, "Unavailable", { code: "SERVICE_UNAVAILABLE" });
      }),
      clearVoiceHistory: vi.fn(async () => {
        throw new ApiClientError(503, "Unavailable", { code: "SERVICE_UNAVAILABLE" });
      }),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<TtsPanel api={api} locale="en" store={store} />);
    });

    expect(container.querySelector('[data-testid="voice-missing-models-prompt"]')).not.toBeNull();

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="voice-download-models-btn"]')!.click();
    });
    expect(uiStore.getState().modals).toEqual([{ type: "settings", section: "voice" }]);

    // Edit script then trigger 503 on dismiss, generate, delete history, clear all, and add-to-editor.
    const textarea = container.querySelector<HTMLTextAreaElement>('[data-testid="tts-script-input"]')!;
    await act(async () => {
      setControlValue(textarea, "Keep my text");
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="voice-dismiss-prompt-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="voice-error-banner"]')?.textContent).toContain(
      "unavailable",
    );
    expect(textarea.value).toBe("Keep my text");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="tts-generate-btn"]')!.click();
    });
    expect(api.generateVoice).toHaveBeenCalledTimes(1);
    expect(textarea.value).toBe("Keep my text");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="tts-history-delete-hist-1"]')!.click();
    });
    expect(api.deleteVoiceHistoryItem).toHaveBeenCalledWith("hist-1");
    expect(container.querySelector('[data-testid="tts-history-item-hist-1"]')).not.toBeNull();

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="tts-history-clear-btn"]')!.click();
    });
    expect(api.clearVoiceHistory).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="tts-history-item-hist-1"]')).not.toBeNull();

    // Add-to-editor modal submits and preserves form state on 503
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="tts-history-add-hist-1"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="voice-add-editor-submit"]')!.click();
    });
    expect(api.addVoiceToEditor).toHaveBeenCalledTimes(1);
    expect(api.addVoiceToEditor).toHaveBeenCalledWith({
      mode: "existing",
      targetProjectId: "cc_1",
      placeOnTimeline: true,
      item: expect.objectContaining({
        id: "hist-1",
        audioUrl: "/voice-previews/demo.mp3",
      }),
    });
    expect(textarea.value).toBe("Keep my text");
    expect(container.querySelector('[data-testid="voice-add-editor-error"]')?.textContent).toContain(
      "unavailable",
    );
  });

  it("blocks unsafe https preview URLs, plays safe local URLs imperatively, and cleans up audio on unmount", async () => {
    const api = createMockVoiceApi();
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const loadSpy = vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});

    root = createRoot(container);
    await act(async () => {
      root!.render(<TtsPanel api={api} locale="en" store={store} />);
    });

    const voiceSelect = container.querySelector<HTMLSelectElement>('[data-testid="tts-voice-select"]')!;
    const audio = container.querySelector<HTMLAudioElement>("audio")!;

    // Select remote CDN voice -> preview must be blocked without touching audio.src
    await act(async () => {
      setControlValue(voiceSelect, "v-cdn");
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="tts-voice-preview-btn"]')!.click();
    });
    expect(playSpy).not.toHaveBeenCalled();
    expect(audio.hasAttribute("src")).toBe(false);
    expect(container.querySelector('[data-testid="voice-error-banner"]')?.textContent).toContain(
      "blocked",
    );

    // Select safe local voice -> sets src imperatively and plays
    await act(async () => {
      setControlValue(voiceSelect, "v-local");
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="tts-voice-preview-btn"]')!.click();
    });
    expect(audio.getAttribute("src")).toBe("/voice-previews/demo.mp3");
    expect(playSpy).toHaveBeenCalledTimes(1);

    // Unmount releases audio element cleanly
    pauseSpy.mockClear();
    loadSpy.mockClear();
    act(() => {
      root!.unmount();
      root = null;
    });
    expect(pauseSpy).toHaveBeenCalled();
    expect(audio.hasAttribute("src")).toBe(false);
    expect(loadSpy).toHaveBeenCalled();
  });

  it("lazily mounts VoiceModelsTab only when Manage models is toggled and inserts pause tags", async () => {
    const api = createMockVoiceApi();
    root = createRoot(container);
    await act(async () => {
      root!.render(<TtsPanel api={api} locale="en" store={store} />);
    });

    expect(api.getVoiceModelsStatus).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="voice-models-tab"]')).toBeNull();

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="tts-pause-1s-btn"]')!.click();
    });
    expect(container.querySelector<HTMLTextAreaElement>('[data-testid="tts-script-input"]')!.value).toContain(
      '<break time="1s" />',
    );

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="tts-manage-models-toggle"]')!.click();
    });
    expect(container.querySelector('[data-testid="voice-models-tab"]')).not.toBeNull();
    expect(api.getVoiceModelsStatus).toHaveBeenCalledTimes(1);
    expect(api.getVoiceEngines).toHaveBeenCalledTimes(1);

    // Closing the models drawer refreshes engines.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="tts-manage-models-toggle"]')!.click();
    });
    expect(container.querySelector('[data-testid="voice-models-tab"]')).toBeNull();
    expect(api.getVoiceEngines).toHaveBeenCalledTimes(2);
  });

  it("prevents stale draft-save revisions from clearing draftDirty and guards audio/engine/lock races", async () => {
    vi.useFakeTimers();
    const saveResolvers: Array<() => void> = [];
    let resolveGenerate!: (val: { success: false; error: string }) => void;
    const api = createMockVoiceApi({
      saveVoiceDraftState: vi.fn<ApiClient["saveVoiceDraftState"]>(
        () =>
          new Promise((resolve) => {
            saveResolvers.push(() => resolve({ success: true, state: {} }));
          }),
      ),
      generateVoice: vi.fn<ApiClient["generateVoice"]>(
        () =>
          new Promise((resolve) => {
            resolveGenerate = resolve;
          }),
      ),
      getVoiceHistory: vi.fn(async () => ({
        success: true,
        history: [
          {
            id: "hist-gen",
            textSnippet: "Generated clip",
            fullText: "Generated clip",
            voiceName: "Lan",
            engineId: "edge_tts",
            durationSec: 2,
            audioUrl: "/api/voice-studio/audio/clip.wav",
          },
        ],
      })),
    });

    const playSpy = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => {
      const err = new Error("Aborted");
      err.name = "AbortError";
      return Promise.reject(err);
    });
    const loadSpy = vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});

    root = createRoot(container);
    await act(async () => {
      root!.render(<TtsPanel api={api} locale="en" store={store} />);
    });

    const textarea = container.querySelector<HTMLTextAreaElement>('[data-testid="tts-script-input"]')!;
    await act(async () => {
      setControlValue(textarea, "Rev 1");
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(450);
    });
    expect(saveResolvers.length).toBe(1);

    // Edit again while Rev 1 save is still in flight -> Rev 1 settling must NOT clear draftDirty.
    await act(async () => {
      setControlValue(textarea, "Rev 2");
    });
    await act(async () => {
      saveResolvers[0]!();
    });
    expect(store.getState().draftDirty).toBe(true);

    // Rev 2 fires and resolves -> clears draftDirty cleanly.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(450);
    });
    expect(saveResolvers.length).toBe(2);
    await act(async () => {
      saveResolvers[1]!();
    });
    expect(store.getState().draftDirty).toBe(false);

    // Double-click generate fires only once via sync ref lock, and missing error falls back cleanly.
    const genBtn = container.querySelector<HTMLButtonElement>('[data-testid="tts-generate-btn"]')!;
    await act(async () => {
      genBtn.click();
      genBtn.click();
    });
    expect(api.generateVoice).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveGenerate({ success: false, error: "" });
    });
    expect(container.querySelector('[data-testid="voice-error-banner"]')?.textContent).toContain(
      "Failed to load voice studio data.",
    );

    // Engine switch to an engine with 0 voices dispatches voice: null.
    const engineSelect = container.querySelector<HTMLSelectElement>('[data-testid="tts-engine-select"]')!;
    await act(async () => {
      setControlValue(engineSelect, "audio8");
    });
    expect(store.getState().selectedVoice).toBeNull();

    // User-clicked history playback allows /api/voice-studio/audio/<file>, calls load(), and ignores AbortError.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="tts-history-play-hist-gen"]')!.click();
    });
    const audio = container.querySelector<HTMLAudioElement>("audio")!;
    expect(audio.getAttribute("src")).toBe("/api/voice-studio/audio/clip.wav");
    expect(loadSpy).toHaveBeenCalled();
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[data-testid="voice-error-banner"]')).toBeNull();

    // Closing the Settings modal refreshes voice engines.
    await act(async () => {
      uiStore.dispatch({ type: "push", modal: { type: "settings", section: "voice" } });
    });
    expect(api.getVoiceEngines).toHaveBeenCalledTimes(1);
    await act(async () => {
      uiStore.dispatch({ type: "close_by_type", modalType: "settings" });
    });
    expect(api.getVoiceEngines).toHaveBeenCalledTimes(2);
  });
});

interface FakeMicHandle {
  trackStop: ReturnType<typeof vi.fn>;
  disconnectSource: ReturnType<typeof vi.fn>;
  disconnectProcessor: ReturnType<typeof vi.fn>;
  closeContext: ReturnType<typeof vi.fn>;
  emitAudio: (chunk: Float32Array) => void;
  getUserMedia: ReturnType<typeof vi.fn>;
  sampleRate: number;
}

function installFakeMic(sampleRate = 16000): FakeMicHandle {
  const trackStop = vi.fn();
  const disconnectSource = vi.fn();
  const disconnectProcessor = vi.fn();
  const closeContext = vi.fn(async () => {});
  let processHandler: ((event: { inputBuffer: { getChannelData: (ch: number) => Float32Array } }) => void) | null =
    null;

  const stream = {
    getTracks: () => [{ stop: trackStop }, { stop: trackStop }],
  } as unknown as MediaStream;

  const getUserMedia = vi.fn(async () => stream);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });

  class FakeAudioContext {
    sampleRate = sampleRate;
    state: "suspended" | "running" = "suspended";
    destination = {};
    resume = vi.fn(async () => {
      this.state = "running";
    });
    createMediaStreamSource() {
      return {
        connect: vi.fn(),
        disconnect: disconnectSource,
      };
    }
    createScriptProcessor() {
      return {
        set onaudioprocess(
          fn: ((event: { inputBuffer: { getChannelData: (ch: number) => Float32Array } }) => void) | null,
        ) {
          processHandler = fn;
        },
        get onaudioprocess() {
          return processHandler;
        },
        connect: vi.fn(),
        disconnect: disconnectProcessor,
      };
    }
    close = closeContext;
  }

  Object.defineProperty(globalThis, "AudioContext", {
    configurable: true,
    writable: true,
    value: FakeAudioContext,
  });

  return {
    trackStop,
    disconnectSource,
    disconnectProcessor,
    closeContext,
    getUserMedia,
    sampleRate,
    emitAudio(chunk: Float32Array) {
      processHandler?.({
        inputBuffer: {
          getChannelData: () => chunk,
        },
      });
    },
  };
}

describe("VoiceClonePanel & VoiceStudioWorkspace", () => {
  let root: Root | null = null;
  let container: HTMLDivElement;
  let store: VoiceStore;
  let originalFetch: typeof globalThis.fetch;
  let originalCreateObjectURL: typeof URL.createObjectURL | undefined;
  let originalRevokeObjectURL: typeof URL.revokeObjectURL | undefined;
  let originalMediaDevices: PropertyDescriptor | undefined;
  let originalAudioContext: PropertyDescriptor | undefined;
  let createdUrls: string[];
  let revokedUrls: string[];
  let urlCounter: number;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    originalCreateObjectURL = URL.createObjectURL;
    originalRevokeObjectURL = URL.revokeObjectURL;
    originalMediaDevices = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
    originalAudioContext = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
    createdUrls = [];
    revokedUrls = [];
    urlCounter = 0;

    URL.createObjectURL = vi.fn(() => {
      urlCounter += 1;
      const url = `blob:${window.location.origin}/sample-${urlCounter}`;
      createdUrls.push(url);
      return url;
    });
    URL.revokeObjectURL = vi.fn((url: string) => {
      revokedUrls.push(url);
    });

    document.body.innerHTML = '<div id="root"></div>';
    container = document.getElementById("root") as HTMLDivElement;
    store = createVoiceStore();
    uiStore.dispatch({ type: "clear" });
    uiStore.dispatch({ type: "set_active_tab", tab: "clone_voices" });
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    globalThis.fetch = originalFetch;
    if (originalCreateObjectURL) URL.createObjectURL = originalCreateObjectURL;
    if (originalRevokeObjectURL) URL.revokeObjectURL = originalRevokeObjectURL;
    if (originalMediaDevices) {
      Object.defineProperty(navigator, "mediaDevices", originalMediaDevices);
    } else {
      delete (navigator as { mediaDevices?: unknown }).mediaDevices;
    }
    if (originalAudioContext) {
      Object.defineProperty(globalThis, "AudioContext", originalAudioContext);
    } else {
      delete (globalThis as { AudioContext?: unknown }).AudioContext;
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("validates sample type/size and retains local blob: preview when upload-sample returns 503", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: "Legacy disabled" }), { status: 503 }));
    globalThis.fetch = fetchMock as unknown as typeof globalThis.fetch;

    const api = createMockVoiceApi();
    root = createRoot(container);
    await act(async () => {
      root!.render(<VoiceClonePanel api={api} locale="en" store={store} />);
    });

    expect(api.getVoiceEngines).toHaveBeenCalledTimes(1);
    expect(api.getClonedVoices).toHaveBeenCalledTimes(1);
    expect(api.getPreviewPools).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();

    const fileInput = container.querySelector<HTMLInputElement>('[data-testid="clone-file-input"]')!;

    // Reject oversized file (> 25 MB)
    const bigFile = new File([new Uint8Array(16)], "huge.wav", { type: "audio/wav" });
    Object.defineProperty(bigFile, "size", { value: MAX_CLONE_SAMPLE_BYTES + 1 });
    await act(async () => {
      Object.defineProperty(fileInput, "files", { configurable: true, value: [bigFile] });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(container.querySelector('[data-testid="clone-error-banner"]')?.textContent).toContain("25 MB");
    expect(fetchMock).not.toHaveBeenCalled();

    // Reject unsupported extension
    const badFile = new File(["hello"], "notes.txt", { type: "text/plain" });
    await act(async () => {
      Object.defineProperty(fileInput, "files", { configurable: true, value: [badFile] });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(container.querySelector('[data-testid="clone-error-banner"]')?.textContent).toContain("WAV");

    // Accept valid WAV with % in filename -> upload-sample omits ?name= query and uses x-file-name header.
    const validFile = new File([new Uint8Array(128)], "clip 100%.wav", { type: "audio/wav" });
    await act(async () => {
      Object.defineProperty(fileInput, "files", { configurable: true, value: [validFile] });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/cloned-voices/upload-sample",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "x-file-name": encodeURIComponent("clip 100%.wav"),
        }),
      }),
    );
    expect(createdUrls.length).toBe(1);
    expect(container.querySelector('[data-testid="clone-sample-meta"]')?.textContent).toContain("clip 100%.wav");
    expect(container.querySelector('[data-testid="clone-sample-play-btn"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="clone-transcribe-btn"]')?.hasAttribute("disabled")).toBe(
      true,
    );
    expect(container.querySelector('[data-testid="clone-submit-btn"]')?.hasAttribute("disabled")).toBe(true);
    expect(container.querySelector('[data-testid="clone-error-banner"]')?.textContent).toContain("503");
    expect(revokedUrls).toEqual([]);

    // Unmount revokes blob: URL
    act(() => {
      root!.unmount();
      root = null;
    });
    expect(revokedUrls).toContain(createdUrls[0]);
  });

  it("handles denied mic permission gracefully", async () => {
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => {
          const err = new Error("Denied");
          err.name = "NotAllowedError";
          throw err;
        }),
      },
    });

    const api = createMockVoiceApi();
    root = createRoot(container);
    await act(async () => {
      root!.render(<VoiceClonePanel api={api} locale="en" store={store} />);
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-record-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="clone-error-banner"]')?.textContent).toContain(
      "permission was denied",
    );
  });

  it("runs 3s countdown + WAV recording, retains local blob on 503, and tears down tracks, AudioContext, timers, and blob URLs on stop/unmount", async () => {
    vi.useFakeTimers();
    const mic = installFakeMic(16000);
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ error: "Unavailable" }), { status: 503 }));
    globalThis.fetch = fetchMock as unknown as typeof globalThis.fetch;

    const api = createMockVoiceApi();
    root = createRoot(container);
    await act(async () => {
      root!.render(<VoiceClonePanel api={api} locale="en" store={store} />);
    });

    // Start 3s countdown
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-record-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="clone-countdown"]')?.textContent).toContain("3");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(container.querySelector('[data-testid="clone-countdown"]')?.textContent).toContain("2");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(container.querySelector('[data-testid="clone-recording-status"]')).not.toBeNull();

    // Emit 3.2 seconds of audio samples (16000 * 3.2 = 51200)
    mic.emitAudio(new Float32Array(51200));

    // Stop recording -> tears down mic/AudioContext, creates local blob:, retains on 503
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-record-btn"]')!.click();
    });
    expect(mic.trackStop).toHaveBeenCalled();
    expect(mic.disconnectSource).toHaveBeenCalled();
    expect(mic.disconnectProcessor).toHaveBeenCalled();
    expect(mic.closeContext).toHaveBeenCalledTimes(1);
    expect(createdUrls.length).toBe(1);
    expect(container.querySelector('[data-testid="clone-sample-play-btn"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="clone-sample-meta"]')?.parentElement?.textContent).toContain(
      "3.2s",
    );

    // Non-mic upload after mic recording resets stale sample duration.
    const fileInput = container.querySelector<HTMLInputElement>('[data-testid="clone-file-input"]')!;
    const uploadedWav = new File([new Uint8Array(128)], "replace.wav", { type: "audio/wav" });
    await act(async () => {
      Object.defineProperty(fileInput, "files", { configurable: true, value: [uploadedWav] });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(container.querySelector('[data-testid="clone-sample-meta"]')?.parentElement?.textContent).not.toContain(
      "3.2s",
    );

    // Start again -> countdown disables submit/engine select, and unmount cancels timers and stops tracks.
    mic.trackStop.mockClear();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-record-btn"]')!.click();
    });
    expect(container.querySelector('[data-testid="clone-countdown"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="clone-submit-btn"]')?.hasAttribute("disabled")).toBe(true);
    expect(container.querySelector('[data-testid="clone-engine-select"]')?.hasAttribute("disabled")).toBe(
      true,
    );

    act(() => {
      root!.unmount();
      root = null;
    });
    expect(mic.trackStop).toHaveBeenCalled();
    expect(revokedUrls).toContain(createdUrls[0]);
  });

  it("handles 503 on create/delete/transcribe, skips temp delete on consumed sample, and cleans up temp sample on unmount", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/cloned-voices/upload-sample" && init?.method === "POST") {
        return new Response(JSON.stringify({ audioUrl: "/uploads/sample_1.wav" }), { status: 200 });
      }
      return new Response(JSON.stringify({ error: "Unavailable" }), { status: 503 });
    });
    globalThis.fetch = fetchMock as unknown as typeof globalThis.fetch;

    const api = createMockVoiceApi({
      getClonedVoices: vi.fn(async () => ({
        voices: [
          {
            id: "cv-1",
            name: "My Clone",
            engineId: "vieneu",
            language: "Vietnamese",
            previewUrl: "/cloned-voices/cv-1.wav",
          },
        ],
      })),
    });

    uiStore.dispatch({ type: "set_active_tab", tab: "tts" });
    root = createRoot(container);
    await act(async () => {
      root!.render(<VoiceStudioWorkspace api={api} locale="en" store={store} />);
    });

    expect(container.querySelector('[data-testid="tts-panel"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="clone-panel"]')).toBeNull();

    // Switch to clone sub-tab
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="voice-subtab-clone"]')!.click();
    });
    expect(uiStore.getState().activeTab).toBe("clone_voices");
    expect(container.querySelector('[data-testid="clone-panel"]')).not.toBeNull();

    // Fill name + fetch preview script + upload sample (200) -> trigger transcribe & create 503
    const nameInput = container.querySelector<HTMLInputElement>('[data-testid="clone-name-input"]')!;
    await act(async () => {
      setControlValue(nameInput, "Studio Narrator");
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-next-script-btn"]')!.click();
    });
    expect(api.getPreviewScript).toHaveBeenCalledTimes(1);
    expect(nameInput.value).toBe("Studio Narrator");

    const fileInput = container.querySelector<HTMLInputElement>('[data-testid="clone-file-input"]')!;
    const wavFile = new File([new Uint8Array(64)], "voice.wav", { type: "audio/wav" });
    await act(async () => {
      Object.defineProperty(fileInput, "files", { configurable: true, value: [wavFile] });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-transcribe-btn"]')!.click();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/cloned-voices/transcribe-sample",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ audioUrl: "/uploads/sample_1.wav" }),
      }),
    );
    expect(container.querySelector('[data-testid="clone-error-banner"]')?.textContent).toContain(
      "unavailable",
    );
    expect(nameInput.value).toBe("Studio Narrator");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-consent-checkbox"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-submit-btn"]')!.click();
    });
    expect(api.createClonedVoice).toHaveBeenCalledTimes(1);
    expect(nameInput.value).toBe("Studio Narrator");
    expect(container.querySelector('[data-testid="clone-sample-play-btn"]')).not.toBeNull();

    // Succeeding createClonedVoice clears serverAudioUrlRef before clearSample -> NO DELETE temp-sample.
    (api.createClonedVoice as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      success: true,
      voice: { id: "cv-2", name: "Studio Narrator", engineId: "vieneu" },
    });
    fetchMock.mockClear();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-submit-btn"]')!.click();
    });
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes("/api/cloned-voices/temp-sample")),
    ).toBe(false);

    // Delete cloned voice returns 503 -> item kept
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-delete-cv-1"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-delete-confirm-cv-1"]')!.click();
    });
    expect(api.deleteClonedVoice).toHaveBeenCalledWith("cv-1");
    expect(container.querySelector('[data-testid="cloned-voice-cv-1"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="clone-error-banner"]')?.textContent).toContain(
      "unavailable",
    );

    // Upload a fresh sample and unmount without submitting -> DELETE temp-sample IS called.
    fetchMock.mockClear();
    await act(async () => {
      Object.defineProperty(fileInput, "files", { configurable: true, value: [wavFile] });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    act(() => {
      root!.unmount();
      root = null;
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/cloned-voices/temp-sample?audioUrl=%2Fuploads%2Fsample_1.wav",
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("uses cloned voice in TTS to switch activeTab back to 'tts' and update store", async () => {
    const api = createMockVoiceApi({
      getClonedVoices: vi.fn(async () => ({
        voices: [
          {
            id: "cv-1",
            name: "My Clone",
            engineId: "vieneu",
            language: "Vietnamese",
            previewUrl: "/cloned-voices/cv-1.wav",
          },
        ],
      })),
    });

    uiStore.dispatch({ type: "set_active_tab", tab: "clone_voices" });
    root = createRoot(container);
    await act(async () => {
      root!.render(<VoiceStudioWorkspace api={api} locale="en" store={store} />);
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-use-cv-1"]')!.click();
    });
    expect(uiStore.getState().activeTab).toBe("tts");
    expect(store.getState().selectedVoice?.id).toBe("cv-1");
    expect(store.getState().selectedEngineId).toBe("vieneu");
  });

  it("renders 4 clone engine cards (VieNeu TTS, ZeroTTS, CosyVoice, Kokoro) and 5 filter chips for cloned voices", async () => {
    const api = createMockVoiceApi({
      getClonedVoices: vi.fn(async () => ({
        voices: [
          {
            id: "cv-vi",
            name: "Vi Female",
            engineId: "vieneu",
            language: "Vietnamese",
            gender: "Female",
            previewUrl: "/cloned-voices/cv-vi.wav",
          },
          {
            id: "cv-en",
            name: "En Male",
            engineId: "audio8",
            language: "English",
            gender: "Male",
            previewUrl: "/cloned-voices/cv-en.wav",
          },
        ],
      })),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<VoiceClonePanel api={api} locale="en" store={store} />);
    });

    const engineCards = container.querySelectorAll('[data-testid^="clone-engine-card-"]');
    expect(engineCards.length).toBe(4);
    const engineText = container.querySelector('[data-testid="clone-engine-cards"]')?.textContent ?? "";
    expect(engineText).toContain("VieNeu TTS");
    expect(engineText).toContain("ZeroTTS");
    expect(engineText).toContain("CosyVoice");
    expect(engineText).toContain("Kokoro");

    const filterChips = container.querySelectorAll('[data-testid^="clone-filter-chip-"]');
    expect(filterChips.length).toBe(5);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-filter-chip-Vietnamese"]')!.click();
    });
    expect(container.querySelector('[data-testid="cloned-voice-cv-vi"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="cloned-voice-cv-en"]')).toBeNull();

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="clone-filter-chip-Male"]')!.click();
    });
    expect(container.querySelector('[data-testid="cloned-voice-cv-vi"]')).toBeNull();
    expect(container.querySelector('[data-testid="cloned-voice-cv-en"]')).not.toBeNull();
  });
});
