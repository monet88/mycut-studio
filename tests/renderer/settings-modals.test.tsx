// @vitest-environment jsdom
import { act, lazy, StrictMode, Suspense } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Project } from "../../src/shared/contracts/domain/project";
import type { Settings } from "../../src/shared/contracts/domain/settings";
import type { CatCutBridge } from "../../src/shared/contracts/ipc/bridge";
import { ApiClientError, type ApiClient } from "../../src/renderer/src/api/client";
import { AppShell } from "../../src/renderer/src/components/AppShell";
import { ProjectSettingsModal } from "../../src/renderer/src/features/settings/ProjectSettingsModal";
import { SettingsModal } from "../../src/renderer/src/features/settings/SettingsModal";
import { VoiceModelsTab } from "../../src/renderer/src/features/settings/VoiceModelsTab";
import { projectsStore } from "../../src/renderer/src/state/projects";
import { settingsAuthStore } from "../../src/renderer/src/state/settings";
import { uiStore } from "../../src/renderer/src/state/ui";

function makeBaseSettings(overrides?: Partial<Settings>): Settings {
  return {
    draftsDir: "D:/CatCut/Projects",
    downloadDir: "D:/CatCut/Exports",
    audioDraftsDir: "D:/CatCut/Audio",
    footageDraftsDir: "D:/CatCut/Footage Projects",
    footageExportDir: "D:/CatCut/Footage Videos",
    isProxyEnabled: true,
    proxyResolution: "720P",
    cachePolicy: "never",
    cacheDays: 30,
    language: "en",
    defaultFrameRate: 30,
    defaultImageDuration: 5,
    telemetryEnabled: false,
    hasApiKey: true,
    aiKeys: [{ id: "key_1", provider: "gemini", label: "Primary", hasKey: true, enabled: true }],
    ttsSettings: {
      edgeTtsEnabled: true,
      zeroTtsEnabled: true,
      vieneuTtsEnabled: false,
      audio8TtsEnabled: true,
      processingDevice: "auto",
      providers: [{ id: "prov_1", name: "ElevenLabs", enabled: true, hasApiKey: true }],
    },
    audioCount: 7,
    footageProjectCount: 3,
    resolvedAutoDevice: "gpu",
    ...overrides,
  };
}

function createMockBridge(overrides?: Partial<CatCutBridge>): CatCutBridge {
  return {
    isElectron: true,
    getPathForFile: vi.fn(() => ""),
    getAppInfo: vi.fn(async () => ({
      name: "CatCut",
      version: "1.0.3",
      port: 6500,
      userData: "C:/data",
      resourcesDir: "C:/res",
      isPackaged: false,
      platform: "win32",
    })),
    openFileDialog: vi.fn(async () => []),
    openFolderDialog: vi.fn(async () => null),
    showItemInFolder: vi.fn(async () => {}),
    openExternal: vi.fn(async () => true),
    clearAppCache: vi.fn(async () => ({ success: true as const })),
    getAppCacheInfo: vi.fn(async () => ({ bytes: 2048, formattedSize: "2 KB" })),
    getAppVersion: vi.fn(async () => ({ currentVersion: "1.0.3", factoryVersion: "1.0.3" })),
    checkForUpdates: vi.fn(async () => ({
      hasUpdate: false,
      currentVersion: "1.0.3",
      requiresFullInstaller: false,
      manifest: null,
    })),
    startHotUpdate: vi.fn(async () => ({ success: true })),
    relaunchApp: vi.fn(async () => {}),
    markBootVerified: vi.fn(),
    notifyUiReady: vi.fn(),
    onUpdateProgress: vi.fn(() => vi.fn()),
    minimize: vi.fn(async () => {}),
    maximize: vi.fn(async () => true),
    close: vi.fn(async () => {}),
    isMaximized: vi.fn(async () => false),
    onMaximizedChange: vi.fn(() => vi.fn()),
    ...overrides,
  };
}

function createMockApi(overrides?: Partial<ApiClient>): ApiClient {
  const initialSettings = makeBaseSettings();
  return {
    listProjects: vi.fn(async () => ({ projects: [] })),
    getProjectCacheInfo: vi.fn(async () => ({ bytes: 1024 * 1024, formattedSize: "1.00 MB" })),
    clearProjectCache: vi.fn(async () => ({ success: true as const, freedBytes: 1024 * 1024, freedFormatted: "1.00 MB" })),
    getSettings: vi.fn(async () => initialSettings),
    saveSettings: vi.fn(async (patch) => ({
      success: true as const,
      settings: { ...initialSettings, ...patch },
    })),
    resetSettings: vi.fn(async () => ({
      success: true as const,
      config: makeBaseSettings({
        draftsDir: "D:/Default/Projects",
        downloadDir: "D:/Default/Exports",
        audioDraftsDir: "D:/Default/Audio",
        footageDraftsDir: "D:/Default/Footage Projects",
        footageExportDir: "D:/Default/Footage Videos",
        defaultFrameRate: 30,
        defaultImageDuration: 5,
        isProxyEnabled: true,
        proxyResolution: "720P",
        cachePolicy: "never",
        cacheDays: 30,
      }),
    })),
    getDiagnosticInfo: vi.fn(async () => ({
      cpu: { model: "Ryzen 7", cores: 8, speedMhz: 3800 },
      ram: { totalMb: 16384, freeMb: 8192, usedPercent: 50 },
      process: {
        rssMb: 128,
        heapUsedMb: 64,
        heapTotalMb: 96,
        externalMb: 12,
        nodeVersion: "v22.0.0",
        platform: "win32",
        arch: "x64",
      },
      encoder: { name: "h264_nvenc", isGpu: true },
    })),
    getSystemCacheInfo: vi.fn(async () => ({
      totalBytes: 3 * 1024 * 1024,
      formattedSize: "3.00 MB",
      projectCount: 1,
      projects: [
        { id: "cc_1", name: "Launch Cut", folderName: "Launch Cut", bytes: 2 * 1024 * 1024, formattedSize: "2.00 MB" },
      ],
      appCache: { bytes: 1024 * 1024, formattedSize: "1.00 MB" },
    })),
    clearSystemCache: vi.fn(async () => ({ success: true as const, freedBytes: 3 * 1024 * 1024, freedFormatted: "3.00 MB" })),
    clearAppCache: vi.fn(async () => ({ success: true as const, freedBytes: 1024 * 1024, freedFormatted: "1.00 MB" })),
    verifyAndListModels: vi.fn(async () => ({ success: true as const, models: [] })),
    revealInFolder: vi.fn(async () => ({ success: true as const, path: "D:/CatCut/Projects/Launch Cut" })),
    getVoiceModelsStatus: vi.fn(async () => ({
      models: {
        vieneu: {
          id: "vieneu",
          name: "VieNeu",
          state: "idle",
          progress: 0,
          settingsKey: "vieneuTtsEnabled",
          languageSummary: "Natural Vietnamese",
          supportsClone: true,
          voiceCount: 12,
          downloaded: false,
          sizeLabel: "1.2 GB",
        },
        audio8: {
          id: "audio8",
          name: "Audio8",
          state: "idle",
          progress: 0,
          settingsKey: "audio8TtsEnabled",
          languageSummary: "English & 11 langs",
          supportsClone: false,
          voiceCount: 24,
          downloaded: true,
          sizeLabel: "850 MB",
        },
      },
      modelsList: [
        {
          id: "vieneu",
          name: "VieNeu",
          state: "idle",
          progress: 0,
          settingsKey: "vieneuTtsEnabled",
          languageSummary: "Natural Vietnamese",
          supportsClone: true,
          voiceCount: 12,
          downloaded: false,
          sizeLabel: "1.2 GB",
        },
        {
          id: "audio8",
          name: "Audio8",
          state: "idle",
          progress: 0,
          settingsKey: "audio8TtsEnabled",
          languageSummary: "English & 11 langs",
          supportsClone: false,
          voiceCount: 24,
          downloaded: true,
          sizeLabel: "850 MB",
        },
      ],
      edgeVoiceCount: 41,
    })),
    downloadVoiceModel: vi.fn(async () => ({ success: true })),
    cancelVoiceModelDownload: vi.fn(async () => ({ success: true })),
    deleteVoiceModel: vi.fn(async () => ({ success: true })),
    getNotifications: vi.fn(async () => ({ source: "fallback", updatedAt: null, items: [], readIds: [] })),
    getCommunity: vi.fn(async () => ({ source: "fallback", updatedAt: null, links: [] })),
    getSupport: vi.fn(async () => ({
      source: "fallback",
      updatedAt: null,
      enabled: false,
      buttonLabel: "",
      buttonLabelVi: "",
      title: "",
      titleVi: "",
      message: "",
      messageVi: "",
      vietqr: null,
      international: null,
      machineCode: "",
    })),
    getLegal: vi.fn(async () => ({ source: "fallback", updatedAt: null, en: null, vi: null })),
    getPromo: vi.fn(async () => ({
      source: "fallback",
      enabled: false,
      title: "",
      subtitle: "",
      badge: "",
      imageUrl: "",
      linkUrl: "",
      updatedAt: null,
    })),
    getAuthSession: vi.fn(async () => ({ configured: false, authenticated: false, user: null })),
    getUpdateManifest: vi.fn(async () => {
      throw new Error("offline");
    }),
    ...overrides,
  } as unknown as ApiClient;
}

function setInputValue(el: HTMLInputElement | HTMLSelectElement, value: string): void {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

function makeProject(overrides?: Partial<Project>): Project {
  return {
    id: "cc_1",
    name: "Launch Cut",
    draftsDir: "D:/CatCut/Projects",
    duration: 120,
    orientation: "horizontal",
    resolution: "1080p",
    exportOptions: {
      resolution: "1080p",
      orientation: "horizontal",
      format: "mp4",
      fps: 30,
      aspectRatio: "16:9",
    },
    segments: [],
    overlayClips: [],
    audioName: "",
    audioDuration: 0,
    customApiKey: "",
    ...overrides,
  };
}

describe("SettingsModal, VoiceModelsTab & ProjectSettingsModal (Phase 4.2)", () => {
  let root: Root | null = null;
  let container: HTMLDivElement;
  let originalCatcutDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    originalCatcutDescriptor = Object.getOwnPropertyDescriptor(window, "catcut");
    document.body.innerHTML = '<div id="app-splash" style="opacity:1"></div><div id="root"></div>';
    container = document.getElementById("root") as HTMLDivElement;
    settingsAuthStore.dispatch({ type: "set_language", language: "en" });
    projectsStore.dispatch({ type: "set_projects", projects: [makeProject()] });
    uiStore.dispatch({ type: "clear" });
    uiStore.dispatch({ type: "set_active_tab", tab: "video_home" });
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    if (originalCatcutDescriptor) {
      Object.defineProperty(window, "catcut", originalCatcutDescriptor);
    } else {
      delete (window as { catcut?: unknown }).catcut;
    }
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("opens lazy SettingsModal in-place from Header settings button without legacy navigation and honors modal.section='voice'", async () => {
    const bridge = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });
    const api = createMockApi();
    const onNavigateLegacy = vi.fn();
    const LazySettings = lazy(async () => ({ default: SettingsModal }));

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <AppShell
          api={api}
          onNavigateLegacy={onNavigateLegacy}
          renderModal={(modal, close, isTopmost) =>
            modal.type === "settings" ? (
              <Suspense fallback={null}>
                <LazySettings
                  api={api}
                  locale={settingsAuthStore.getState().language}
                  initialSection={modal.section}
                  isTopmost={isTopmost}
                  onClose={close}
                />
              </Suspense>
            ) : null
          }
        />,
      );
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-button"]')!.click();
    });
    expect(onNavigateLegacy).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="settings-modal-dialog"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="settings-tab-general"]')?.getAttribute("aria-selected")).toBe("true");

    // Re-pushing with section="voice" switches straight to Voice Models tab.
    await act(async () => {
      uiStore.dispatch({ type: "push", modal: { type: "settings", section: "voice" } });
    });
    expect(container.querySelector('[data-testid="settings-tab-voice"]')?.getAttribute("aria-selected")).toBe("true");
    expect(container.querySelector('[data-testid="voice-models-tab"]')).not.toBeNull();
    expect(api.getVoiceModelsStatus).toHaveBeenCalledTimes(1);
  });

  it("switches through all 8 tabs with zero verify-and-list-models calls, C placeholder on ai, and single models/status fetch (no polling)", async () => {
    vi.useFakeTimers();
    const bridge = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });
    const api = createMockApi();

    root = createRoot(container);
    await act(async () => {
      root!.render(<SettingsModal api={api} locale="en" onClose={vi.fn()} />);
    });

    // General tab shows ADR 0009 default-off telemetry notice.
    expect(container.querySelector('[data-testid="settings-telemetry-notice"]')).not.toBeNull();
    expect(container.querySelector<HTMLInputElement>('[data-testid="settings-telemetry-toggle"]')?.checked).toBe(false);

    const tabs = ["general", "draft", "ai", "performance", "cache", "voice_draft", "voice", "footage_finder"] as const;
    for (const tab of tabs) {
      await act(async () => {
        container.querySelector<HTMLButtonElement>(`[data-testid="settings-tab-${tab}"]`)!.click();
      });
      expect(container.querySelector(`[data-testid="settings-panel-${tab}"]`)).not.toBeNull();
      if (tab === "ai") {
        expect(container.textContent).toContain("In Development");
        expect(container.querySelector('input[type="password"]')).toBeNull();
      }
      if (tab === "performance") {
        expect(container.textContent).toContain("Ryzen 7");
        expect(container.textContent).toContain("h264_nvenc");
      }
    }

    // Return to voice and advance timers: still only 1 fetch (zero idle polling).
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-tab-voice"]')!.click();
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    expect(api.getVoiceModelsStatus).toHaveBeenCalledTimes(1);
    expect(api.verifyAndListModels).not.toHaveBeenCalled();
  });

  it("saves settings cleanly while preserving masked secrets, updates locale/store, and handles Reset Defaults via { config }", async () => {
    const bridge = createMockBridge({
      openFolderDialog: vi
        .fn()
        .mockResolvedValueOnce("E:/NewProjects")
        .mockResolvedValueOnce("E:/NewExports")
        .mockResolvedValueOnce("E:/NewAudio")
        .mockResolvedValueOnce("E:/NewFootage")
        .mockResolvedValueOnce("E:/NewFootageExports"),
    });
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });
    const saveSettings = vi.fn(async (patch) => ({
      success: true as const,
      settings: makeBaseSettings(patch),
    }));
    const api = createMockApi({ saveSettings });

    root = createRoot(container);
    await act(async () => {
      root!.render(<SettingsModal api={api} locale="en" onClose={vi.fn()} />);
    });

    await act(async () => {
      setInputValue(container.querySelector<HTMLSelectElement>('[data-testid="settings-language-select"]')!, "vi");
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-tab-draft"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-pick-drafts-dir"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-pick-download-dir"]')!.click();
    });
    await act(async () => {
      setInputValue(container.querySelector<HTMLSelectElement>('[data-testid="settings-frame-rate"]')!, "60");
      setInputValue(container.querySelector<HTMLInputElement>('[data-testid="settings-image-duration"]')!, "42");
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-tab-voice_draft"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-pick-audio-drafts-dir"]')!.click();
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-tab-footage_finder"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-pick-footage-drafts-dir"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-pick-footage-export-dir"]')!.click();
    });

    expect(bridge.openFolderDialog).toHaveBeenCalledTimes(5);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-save-button"]')!.click();
    });
    expect(saveSettings).toHaveBeenCalledTimes(1);
    const sentPatch = saveSettings.mock.calls[0]![0] as Record<string, unknown>;
    expect(sentPatch.language).toBe("vi");
    expect(sentPatch.draftsDir).toBe("E:/NewProjects");
    expect(sentPatch.downloadDir).toBe("E:/NewExports");
    expect(sentPatch.audioDraftsDir).toBe("E:/NewAudio");
    expect(sentPatch.footageDraftsDir).toBe("E:/NewFootage");
    expect(sentPatch.footageExportDir).toBe("E:/NewFootageExports");
    expect(sentPatch.defaultFrameRate).toBe(60);
    expect(sentPatch.defaultImageDuration).toBe(30);
    expect(sentPatch).not.toHaveProperty("apiKey");
    expect(sentPatch).not.toHaveProperty("aiKeys");
    expect(sentPatch).not.toHaveProperty("voiceAiKeys");
    expect(sentPatch).not.toHaveProperty("ttsSettings");
    expect(settingsAuthStore.getState().language).toBe("vi");
    expect(settingsAuthStore.getState().defaultFrameRate).toBe(60);
    expect(settingsAuthStore.getState().defaultImageDuration).toBe(30);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-reset-button"]')!.click();
    });
    expect(container.querySelector('[data-testid="settings-reset-confirm-dialog"]')).not.toBeNull();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-reset-confirm-submit"]')!.click();
    });
    expect(api.resetSettings).toHaveBeenCalledTimes(1);
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-tab-draft"]')!.click();
    });
    expect(container.querySelector<HTMLInputElement>('[data-testid="settings-drafts-dir-input"]')?.value).toBe(
      "D:/Default/Projects",
    );
    expect(settingsAuthStore.getState().defaultFrameRate).toBe(30);
    expect(settingsAuthStore.getState().defaultImageDuration).toBe(5);
  });

  it("clears per-project cache, app cache (HTTP + IPC), and all cache with confirmation", async () => {
    const bridge = createMockBridge();
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });
    const onCacheCleared = vi.fn();
    const api = createMockApi();

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <SettingsModal
          api={api}
          locale="en"
          initialSection="cache"
          onClose={vi.fn()}
          onCacheCleared={onCacheCleared}
        />,
      );
    });

    expect(api.getSystemCacheInfo).toHaveBeenCalledTimes(1);
    expect(bridge.getAppCacheInfo).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("Launch Cut");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-clear-project-cc_1"]')!.click();
    });
    expect(api.clearProjectCache).toHaveBeenCalledWith("cc_1");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-clear-app-cache"]')!.click();
    });
    expect(bridge.clearAppCache).toHaveBeenCalledTimes(1);
    expect(api.clearAppCache).toHaveBeenCalledTimes(1);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-clear-all-cache"]')!.click();
    });
    expect(container.querySelector('[data-testid="settings-clear-cache-confirm-dialog"]')).not.toBeNull();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-clear-cache-confirm-submit"]')!.click();
    });
    expect(api.clearSystemCache).toHaveBeenCalledWith({ scope: "all" });
    expect(onCacheCleared).toHaveBeenCalledTimes(3);
  });

  it("handles HTTP 503 gracefully on VoiceModelsTab Download/Cancel/Delete and preserves masked TTS providers", async () => {
    const saveSettings = vi.fn(async (patch) => ({
      success: true as const,
      settings: makeBaseSettings(patch),
    }));
    const err503 = () =>
      new ApiClientError(503, "Legacy runtime disabled", { code: "SERVICE_UNAVAILABLE" });
    const api = createMockApi({
      saveSettings,
      downloadVoiceModel: vi.fn(async () => {
        throw err503();
      }),
      cancelVoiceModelDownload: vi.fn(async () => {
        throw err503();
      }),
      deleteVoiceModel: vi.fn(async () => {
        throw err503();
      }),
      getVoiceModelsStatus: vi.fn(async () => ({
        models: {
          vieneu: {
            id: "vieneu",
            name: "VieNeu",
            state: "idle",
            progress: 0,
            downloaded: false,
            sizeLabel: "1.2 GB",
          },
          audio8: {
            id: "audio8",
            name: "Audio8",
            state: "downloading",
            progress: 40,
            downloaded: false,
            sizeLabel: "850 MB",
          },
          zerotts: {
            id: "zerotts",
            name: "ZeroTTS",
            state: "idle",
            progress: 0,
            downloaded: true,
            sizeLabel: "500 MB",
          },
        },
        modelsList: [
          { id: "vieneu", name: "VieNeu", state: "idle", progress: 0, downloaded: false, sizeLabel: "1.2 GB" },
          { id: "audio8", name: "Audio8", state: "downloading", progress: 40, downloaded: false, sizeLabel: "850 MB" },
          { id: "zerotts", name: "ZeroTTS", state: "idle", progress: 0, downloaded: true, sizeLabel: "500 MB" },
        ],
        edgeVoiceCount: 41,
      })),
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <VoiceModelsTab
          api={api}
          locale="en"
          initialTtsSettings={makeBaseSettings().ttsSettings}
          resolvedAutoDevice="gpu"
        />,
      );
    });

    await act(async () => {
      setInputValue(container.querySelector<HTMLSelectElement>('[data-testid="voice-device-select"]')!, "cpu");
    });
    expect(saveSettings).toHaveBeenCalledTimes(1);
    const savedTts = (saveSettings.mock.calls[0]![0] as { ttsSettings?: Record<string, unknown> }).ttsSettings!;
    expect(savedTts.processingDevice).toBe("cpu");
    expect(savedTts).not.toHaveProperty("providers");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="voice-download-vieneu"]')!.click();
    });
    expect(container.querySelector('[data-testid="voice-error-banner"]')?.textContent).toContain("503");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="voice-cancel-audio8"]')!.click();
    });
    expect(container.querySelector('[data-testid="voice-error-banner"]')?.textContent).toContain("503");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="voice-delete-zerotts"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="voice-delete-confirm-zerotts"]')!.click();
    });
    expect(container.querySelector('[data-testid="voice-error-banner"]')?.textContent).toContain("503");
    expect(container.querySelector<HTMLSelectElement>('[data-testid="voice-device-select"]')?.value).toBe("cpu");
  });

  it("renders ProjectSettingsModal and invokes onSave, onClearCache, onRevealFolder, and onClose via adapter props", async () => {
    const api = createMockApi();
    const onSave = vi.fn();
    const onClearCache = vi.fn(async () => ({ freedBytes: 1024, freedFormatted: "1 KB" }));
    const onRevealFolder = vi.fn();
    const onClose = vi.fn();
    const project = makeProject({
      timelines: [
        {
          id: "tl_1",
          name: "Main",
          segments: [],
          overlayClips: [],
          exportOptions: { resolution: "1080p", orientation: "horizontal", format: "mp4", fps: 30, aspectRatio: "16:9" },
        },
        {
          id: "tl_2",
          name: "Vertical Cut",
          segments: [],
          overlayClips: [],
          exportOptions: { resolution: "720p", orientation: "vertical", format: "mp4", fps: 60, aspectRatio: "9:16" },
        },
      ],
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <ProjectSettingsModal
          isOpen
          locale="en"
          project={project}
          timelines={project.timelines}
          activeTimelineId="tl_1"
          api={api}
          onSave={onSave}
          onClearCache={onClearCache}
          onRevealFolder={onRevealFolder}
          onClose={onClose}
        />,
      );
    });

    expect(api.getSettings).toHaveBeenCalledTimes(1);
    expect(api.getProjectCacheInfo).toHaveBeenCalledWith("cc_1", expect.anything());
    expect(container.textContent).toContain("1.00 MB");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-settings-reveal-folder"]')!.click();
    });
    expect(onRevealFolder).toHaveBeenCalledWith("cc_1");

    await act(async () => {
      setInputValue(container.querySelector<HTMLInputElement>('[data-testid="project-settings-name"]')!, "Launch Cut v2");
      setInputValue(container.querySelector<HTMLSelectElement>('[data-testid="project-settings-timeline"]')!, "tl_2");
      container.querySelector<HTMLButtonElement>('[data-testid="project-settings-clear-cache"]')!.click();
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-settings-save"]')!.click();
    });

    expect(onSave).toHaveBeenCalledWith({
      name: "Launch Cut v2",
      timelineId: "tl_2",
      exportOptions: {
        resolution: "720p",
        orientation: "vertical",
        format: "mp4",
        fps: 60,
        aspectRatio: "9:16",
      },
      clearCache: true,
    });
    expect(onClearCache).toHaveBeenCalledWith("cc_1");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-settings-cancel"]')!.click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("preserves ProjectSettingsModal edits across parent re-renders, resets stale cache/dir, uses backslash separator, guards reveal double-click, and reports cacheClearFailed", async () => {
    let resolveCache!: (v: { bytes: number; formattedSize: string }) => void;
    let rejectCache!: (err: Error) => void;
    let resolveReveal!: () => void;
    const getProjectCacheInfo = vi
      .fn()
      .mockResolvedValueOnce({ bytes: 2048, formattedSize: "2.00 KB" })
      .mockImplementationOnce(
        () =>
          new Promise<{ bytes: number; formattedSize: string }>((res, rej) => {
            resolveCache = res;
            rejectCache = rej;
          }),
      );
    const getSettings = vi.fn(async () => makeBaseSettings({ draftsDir: "C:\\CatCut\\Projects" }));
    const onSave = vi.fn(async () => {});
    const onClearCache = vi.fn(async () => {
      throw new Error("disk locked");
    });
    const onRevealFolder = vi.fn(
      () =>
        new Promise<void>((res) => {
          resolveReveal = res;
        }),
    );
    const api = createMockApi({ getProjectCacheInfo, getSettings });

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <ProjectSettingsModal
          isOpen
          locale="en"
          project={makeProject({ id: "p_1", name: "Alpha", draftsDir: "C:\\CatCut\\Projects" })}
          api={api}
          onSave={onSave}
          onClearCache={onClearCache}
          onRevealFolder={onRevealFolder}
          onClose={vi.fn()}
        />,
      );
    });

    expect(container.textContent).toContain("C:\\CatCut\\Projects\\Alpha");
    expect(container.querySelector('[data-testid="project-settings-cache-size"]')?.textContent).toBe(
      "2.00 KB",
    );

    // Type a new name, then re-render with a fresh project object (same id) and omitted timelines.
    await act(async () => {
      setInputValue(container.querySelector<HTMLInputElement>('[data-testid="project-settings-name"]')!, "Alpha Edited");
    });
    await act(async () => {
      root!.render(
        <ProjectSettingsModal
          isOpen
          locale="en"
          project={makeProject({ id: "p_1", name: "Alpha Server", draftsDir: "C:\\CatCut\\Projects" })}
          api={api}
          onSave={onSave}
          onClearCache={onClearCache}
          onRevealFolder={onRevealFolder}
          onClose={vi.fn()}
        />,
      );
    });
    expect(container.querySelector<HTMLInputElement>('[data-testid="project-settings-name"]')?.value).toBe(
      "Alpha Edited",
    );

    // Double-click reveal folder is guarded while pending.
    const revealBtn = container.querySelector<HTMLButtonElement>('[data-testid="project-settings-reveal-folder"]')!;
    await act(async () => {
      revealBtn.click();
      revealBtn.click();
    });
    expect(onRevealFolder).toHaveBeenCalledTimes(1);
    expect(revealBtn.disabled).toBe(true);
    await act(async () => {
      resolveReveal();
    });
    expect(revealBtn.disabled).toBe(false);

    // When onSave succeeds and onClearCache fails, report cacheClearFailed and keep clearCachePending.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-settings-clear-cache"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-settings-save"]')!.click();
    });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onClearCache).toHaveBeenCalledTimes(1);
    const errText = container.querySelector('[data-testid="project-settings-error"]')?.textContent ?? "";
    expect(errText).toContain("Failed to clear cache.");
    expect(errText).not.toContain("Failed to save project settings.");
    expect(container.textContent).toContain("Cache will be cleared when you save.");

    // Switching project.id clears stale cache/dir, disables clear button while loading, and falls back to zeroBytes on failure.
    await act(async () => {
      root!.render(
        <ProjectSettingsModal
          isOpen
          locale="en"
          project={makeProject({ id: "p_2", name: "Beta", draftsDir: "D:/Other" })}
          api={createMockApi({
            getProjectCacheInfo,
            getSettings: vi.fn(async () => {
              throw new Error("settings down");
            }),
          })}
          onSave={onSave}
          onClearCache={onClearCache}
          onRevealFolder={onRevealFolder}
          onClose={vi.fn()}
        />,
      );
    });
    expect(container.textContent).toContain("D:/Other/Beta");
    expect(container.querySelector<HTMLButtonElement>('[data-testid="project-settings-clear-cache"]')?.disabled).toBe(
      true,
    );
    expect(resolveCache).toBeTypeOf("function");
    await act(async () => {
      rejectCache(new Error("cache calc failed"));
    });
    expect(container.querySelector('[data-testid="project-settings-cache-size"]')?.textContent).toBe("0 B");
    expect(container.querySelector<HTMLButtonElement>('[data-testid="project-settings-clear-cache"]')?.disabled).toBe(
      true,
    );
  });

  it("recovers Performance and Cache tabs under StrictMode, skips duplicate getSettings on voice, keeps raw imageDuration, omits proxyResolution, and surfaces clearAppCache IPC error", async () => {
    const bridge = createMockBridge({
      getAppCacheInfo: vi.fn(async () => ({ bytes: 4096, formattedSize: "4 KB" })),
      clearAppCache: vi.fn(async () => {
        throw new Error("IPC busy");
      }),
    });
    Object.defineProperty(window, "catcut", { value: bridge, configurable: true, writable: true });

    const saveSettings = vi.fn(async (patch) => ({
      success: true as const,
      settings: makeBaseSettings(patch),
    }));
    const getSystemCacheInfo = vi.fn(async () => ({
      totalBytes: 0,
      formattedSize: "0 B",
      projectCount: 0,
      projects: [],
      appCache: { bytes: 0, formattedSize: "0 B" },
    }));
    const api = createMockApi({ saveSettings, getSystemCacheInfo });

    // StrictMode + Performance tab never stays stuck loading.
    root = createRoot(container);
    await act(async () => {
      root!.render(
        <StrictMode>
          <SettingsModal api={api} locale="en" initialSection="performance" onClose={vi.fn()} />
        </StrictMode>,
      );
    });
    expect(container.querySelector('[data-testid="settings-tab-performance"]')?.getAttribute("aria-controls")).toBe(
      "settings-panel-performance",
    );
    expect(container.querySelector('[data-testid="settings-panel-performance"]')?.getAttribute("aria-labelledby")).toBe(
      "settings-tab-performance",
    );
    expect(container.textContent).toContain("Ryzen 7");
    expect(container.textContent).not.toContain("Reading hardware diagnostics...");

    // Cache tab recovers under StrictMode, enables Clear all cache when only appCacheInfo.bytes > 0, and surfaces IPC rejection.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-tab-cache"]')!.click();
    });
    expect(container.textContent).not.toContain("Calculating...");
    const clearAllBtn = container.querySelector<HTMLButtonElement>('[data-testid="settings-clear-all-cache"]')!;
    expect(clearAllBtn.disabled).toBe(false);

    const callsBeforeClear = getSystemCacheInfo.mock.calls.length;
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-clear-app-cache"]')!.click();
    });
    expect(getSystemCacheInfo.mock.calls.length).toBeGreaterThan(callsBeforeClear);
    expect(container.querySelector('[data-testid="settings-error"]')?.textContent).toContain("IPC busy");
    expect(container.querySelector('[data-testid="settings-feedback"]')).toBeNull();

    // Raw imageDuration typing does not clamp mid-keystroke; clamps on blur and save; omits proxyResolution.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-tab-draft"]')!.click();
    });
    const durInput = container.querySelector<HTMLInputElement>('[data-testid="settings-image-duration"]')!;
    await act(async () => {
      setInputValue(durInput, "");
    });
    expect(durInput.value).toBe("");
    await act(async () => {
      durInput.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    });
    expect(durInput.value).toBe("5");

    await act(async () => {
      setInputValue(durInput, "0.8");
    });
    expect(durInput.value).toBe("0.8");
    await act(async () => {
      setInputValue(durInput, "12");
    });
    expect(durInput.value).toBe("12");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-save-button"]')!.click();
    });
    const sent = saveSettings.mock.calls[0]![0] as Record<string, unknown>;
    expect(sent.defaultImageDuration).toBe(12);
    expect(sent).not.toHaveProperty("proxyResolution");

    // Direct initialSection="voice" must NOT trigger duplicate getSettings().
    await act(async () => {
      root!.unmount();
    });
    const voiceApi = createMockApi();
    root = createRoot(container);
    await act(async () => {
      root!.render(<SettingsModal api={voiceApi} locale="en" initialSection="voice" onClose={vi.fn()} />);
    });
    expect(voiceApi.getSettings).toHaveBeenCalledTimes(1);
    expect(voiceApi.getVoiceModelsStatus).toHaveBeenCalledTimes(1);
  });

  it("handles initial 503 status, Reset Defaults clearing ttsSettings, Escape dismissing inline delete, sibling disablement, and blocking close during Voice mutation", async () => {
    const onClose = vi.fn();
    let resolveDownload!: (v: { success: boolean }) => void;
    const err503 = () =>
      new ApiClientError(503, "raw legacy message", { code: "SERVICE_UNAVAILABLE" });

    // Initial 503 renders localized voiceServiceUnavailable.
    const api503 = createMockApi({
      getVoiceModelsStatus: vi.fn(async () => {
        throw err503();
      }),
    });
    root = createRoot(container);
    await act(async () => {
      root!.render(<VoiceModelsTab api={api503} locale="en" skipFallbackSettingsFetch />);
    });
    const banner503 = container.querySelector('[data-testid="voice-error-banner"]')?.textContent ?? "";
    expect(banner503).toContain("HTTP 503");
    expect(banner503).not.toContain("raw legacy message");

    // Inside SettingsModal: Reset Defaults clears visited VoiceModelsTab prefs, Escape closes inline delete without closing modal,
    // sibling action buttons disable while mutating, and active mutation blocks closing SettingsModal.
    await act(async () => {
      root!.unmount();
    });
    const api = createMockApi({
      getSettings: vi.fn(async () =>
        makeBaseSettings({
          ttsSettings: {
            edgeTtsEnabled: false,
            zeroTtsEnabled: true,
            vieneuTtsEnabled: false,
            audio8TtsEnabled: true,
            processingDevice: "gpu",
          },
        }),
      ),
      resetSettings: vi.fn(async () => ({
        success: true as const,
        config: makeBaseSettings({ ttsSettings: undefined }),
      })),
      downloadVoiceModel: vi.fn(
        () =>
          new Promise<{ success: boolean }>((res) => {
            resolveDownload = res;
          }),
      ),
      deleteVoiceModel: vi.fn(async () => ({ success: false, error: "locked" })),
    });
    root = createRoot(container);
    await act(async () => {
      root!.render(<SettingsModal api={api} locale="en" initialSection="voice" onClose={onClose} />);
    });

    expect(container.querySelector<HTMLSelectElement>('[data-testid="voice-device-select"]')?.value).toBe("gpu");
    expect(container.querySelector('[data-testid="voice-toggle-edge"]')?.getAttribute("aria-checked")).toBe("false");

    // Reset Defaults with ttsSettings: undefined resets visited VoiceModelsTab back to defaults.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-reset-button"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-reset-confirm-submit"]')!.click();
    });
    expect(container.querySelector<HTMLSelectElement>('[data-testid="voice-device-select"]')?.value).toBe("auto");
    expect(container.querySelector('[data-testid="voice-toggle-edge"]')?.getAttribute("aria-checked")).toBe("true");

    // Escape dismisses inline delete confirm without closing SettingsModal.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="voice-delete-audio8"]')!.click();
    });
    expect(container.querySelector('[role="alertdialog"]')).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    // Failed delete (!res.success) closes inline confirm and displays error.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="voice-delete-audio8"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="voice-delete-confirm-audio8"]')!.click();
    });
    expect(container.querySelector('[role="alertdialog"]')).toBeNull();
    expect(container.querySelector('[data-testid="voice-error-banner"]')?.textContent).toContain("locked");

    // Active download disables sibling delete button and blocks closing SettingsModal via Escape.
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="voice-download-vieneu"]')!.click();
    });
    expect(container.querySelector<HTMLButtonElement>('[data-testid="voice-delete-audio8"]')?.disabled).toBe(true);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    });
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => {
      resolveDownload({ success: true });
    });
    expect(container.querySelector<HTMLButtonElement>('[data-testid="voice-delete-audio8"]')?.disabled).toBe(false);
  });

  it("hydrates and saves optional r2PublicDomain in General settings", async () => {
    const saveSettings = vi.fn(async (patch) => ({
      success: true as const,
      settings: { language: "en" as const, ...patch },
    }));
    const api = createMockApi({
      getSettings: vi.fn(async () => ({
        language: "en" as const,
        r2PublicDomain: "https://cdn.example.com",
      })),
      saveSettings,
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<SettingsModal api={api} locale="en" onClose={vi.fn()} />);
    });

    const r2Input = container.querySelector<HTMLInputElement>('[data-testid="settings-r2-domain-input"]');
    expect(r2Input).not.toBeNull();
    expect(r2Input!.value).toBe("https://cdn.example.com");

    await act(async () => {
      setInputValue(r2Input!, "  https://r2.mycut.local/  ");
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="settings-save-button"]')!.click();
    });
    expect(saveSettings).toHaveBeenCalledTimes(1);
    const sent = saveSettings.mock.calls[0]![0] as Record<string, unknown>;
    expect(sent.r2PublicDomain).toBe("https://r2.mycut.local");
  });
});
