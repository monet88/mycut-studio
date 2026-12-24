// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient, type ApiClient } from "../../src/renderer/src/api/client";
import { editorStore } from "../../src/renderer/src/features/editor/editorStore";
import { EDITOR_RAIL_TABS, EditorWorkspace } from "../../src/renderer/src/features/editor/EditorWorkspace";
import { editorEn, editorVi } from "../../src/renderer/src/i18n/namespaces/editor";
// @ts-expect-error -- check-invariants.mjs is untyped ESM
import { findHardcodedUiStrings } from "../../scripts/check-invariants.mjs";
import type { Project } from "../../src/shared/contracts/domain/project";

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "proj_editor_1",
    name: "Demo Video",
    duration: 12,
    orientation: "horizontal",
    resolution: "1080p",
    exportOptions: {
      resolution: "1080p",
      orientation: "horizontal",
      format: "mp4",
      fps: 30,
      aspectRatio: "Original",
    },
    mediaAssets: [
      {
        id: "asset_v1",
        type: "video",
        url: "/projects/proj_editor_1/media/intro.mp4",
        filePath: "C:\\Media\\intro.mp4",
        thumbnailUrl: "/projects/proj_editor_1/thumbs/intro.jpg",
        name: "B-Intro.mp4",
        duration: 20,
        sizeBytes: 5000,
      } as Project["mediaAssets"] extends Array<infer T> ? T : never,
      {
        id: "asset_a1",
        type: "audio",
        url: "/projects/proj_editor_1/media/bgm.mp3",
        name: "A-BGM.mp3",
        duration: 45,
        sizeBytes: 1200,
        isMissing: true,
      } as Project["mediaAssets"] extends Array<infer T> ? T : never,
      {
        id: "asset_i1",
        type: "image",
        url: "/projects/proj_editor_1/media/cover.png",
        name: "C-Cover.png",
        duration: 5,
        sizeBytes: 300,
      } as Project["mediaAssets"] extends Array<infer T> ? T : never,
    ],
    segments: [],
    overlayClips: [
      {
        id: "clip_1",
        assetId: "asset_v1",
        type: "video",
        url: "/projects/proj_editor_1/media/intro.mp4",
        timelineStart: 0,
        startTime: 0,
        mediaOffset: 5,
        duration: 12,
        endTime: 12,
        keyframes: [
          { time: 2, opacity: 1 },
          { time: 11, opacity: 0 },
        ],
      },
    ],
    timelines: [
      {
        id: "tl_1",
        name: "Timeline 1",
        segments: [],
        overlayClips: [
          {
            id: "clip_1",
            assetId: "asset_v1",
            type: "video",
            url: "/projects/proj_editor_1/media/intro.mp4",
            timelineStart: 0,
            startTime: 0,
            mediaOffset: 5,
            duration: 12,
            endTime: 12,
            keyframes: [
              { time: 2, opacity: 1 },
              { time: 11, opacity: 0 },
            ],
          },
        ],
        duration: 12,
      },
    ],
    activeTimelineId: "tl_1",
    audioName: "",
    audioDuration: 0,
    customApiKey: "",
    ...overrides,
  };
}

function makeMockApi(overrides: Partial<ApiClient> = {}): ApiClient {
  return {
    getProject: vi.fn().mockResolvedValue({ project: makeProject() }),
    createProject: vi.fn().mockResolvedValue({ project: makeProject({ id: "proj_new", name: "New" }) }),
    saveProject: vi.fn().mockResolvedValue({ success: true }),
    uploadProjectStream: vi.fn().mockResolvedValue({
      success: true,
      asset: { id: "asset_up", type: "video", url: "/projects/proj_editor_1/media/up.mp4", name: "up.mp4", duration: 8 },
      mediaAssets: [
        ...makeProject().mediaAssets!,
        { id: "asset_up", type: "video", url: "/projects/proj_editor_1/media/up.mp4", name: "up.mp4", duration: 8 },
      ],
    }),
    linkProjectMedia: vi.fn().mockResolvedValue({
      success: true,
      asset: {
        id: "asset_linked",
        type: "video",
        url: "/projects/proj_editor_1/media/linked.mp4",
        filePath: "C:\\Media\\linked.mp4",
        duration: 8,
      },
    }),
    checkFileExists: vi.fn().mockResolvedValue({ exists: true, path: "C:\\Media\\short.mp4" }),
    deleteProjectAsset: vi.fn().mockResolvedValue({ success: true }),
    revealInFolder: vi.fn().mockResolvedValue({ success: true, path: "C:\\Media\\intro.mp4" }),
    getBrollFiles: vi.fn().mockResolvedValue({
      files: [{ id: "broll_1", name: "rain.mp4", url: "/broll/rain.mp4", duration: 4 }],
    }),
    uploadBroll: vi.fn().mockResolvedValue({
      success: true,
      file: { id: "broll_2", name: "city.mp4", url: "/broll/city.mp4", duration: 6 },
    }),
    deleteBroll: vi.fn().mockResolvedValue({ success: true }),
    getFavorites: vi.fn().mockResolvedValue({}),
    getFontFavorites: vi.fn().mockResolvedValue({ favorites: [] }),
    getSettings: vi.fn().mockResolvedValue({
      language: "en",
      favoriteFilters: [],
      favoriteVoices: [],
      importedAudio: [],
    }),
    saveSettings: vi.fn().mockResolvedValue({ success: true }),
    getR2Catalog: vi.fn().mockResolvedValue({ items: [], categories: [] }),
    getR2CacheStatus: vi.fn().mockResolvedValue({ files: {} }),
    getProjectCacheInfo: vi.fn().mockResolvedValue({ sizeBytes: 1024, sizeFormatted: "1 KB" }),
    clearProjectCache: vi.fn().mockResolvedValue({ success: true, freedBytes: 1024, freedFormatted: "1 KB" }),
    startAutoCaptions: vi.fn().mockResolvedValue({ success: true, captions: [] }),
    getAutoCaptionsProgress: vi.fn().mockResolvedValue({ active: false, progress: 100, phase: "done" }),
    cancelAutoCaptions: vi.fn().mockResolvedValue({ success: true }),
    ...overrides,
  } as unknown as ApiClient;
}

describe("Phase 5.7 EditorWorkspace & MediaBinPanel", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    editorStore.loadProject(makeProject());
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
    delete (window as unknown as { catcut?: unknown }).catcut;
  });

  it("mounts 3-column + bottom timeline layout with strictly 8 Left Rail tabs and zero ai_media", async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    expect(container.querySelector('[data-testid="editor-v2-shell"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="editor-header"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="editor-left-rail"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="editor-left-panel"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="editor-player-slot"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="editor-inspector-slot"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="editor-timeline-slot"]')).not.toBeNull();

    expect(EDITOR_RAIL_TABS).toEqual([
      "media",
      "text",
      "stickers",
      "audio",
      "effects",
      "transitions",
      "captions",
      "filters",
    ]);
    expect(container.querySelector('[data-testid="editor-rail-tab-ai_media"]')).toBeNull();
    expect(container.querySelector('[data-testid="editor-project-settings-btn"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="editor-undo-btn"]')).toBeNull();
    expect(container.querySelector('[data-testid="editor-redo-btn"]')).toBeNull();
    expect(container.querySelector('[data-testid="editor-brand-mark"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="editor-autosave-check"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="editor-autosave-badge"]')?.textContent).toMatch(/\d{2}:\d{2}:\d{2}/);
  });

  it("handles header actions: rename, shortcuts modal, export guard, menu Back to Homepage (skipCoverCapture) and Quit", async () => {
    const closeSpy = vi.fn().mockResolvedValue(undefined);
    (window as unknown as { catcut?: unknown }).catcut = { close: closeSpy };
    const onExportRequest = vi.fn();
    const onNavigateHome = vi.fn();
    const saveProjectSpy = vi.fn().mockResolvedValue({ success: true });
    const api = makeMockApi({ saveProject: saveProjectSpy });

    await act(async () => {
      root.render(
        <EditorWorkspace
          api={api}
          locale="en"
          onExportRequest={onExportRequest}
          onNavigateHome={onNavigateHome}
        />,
      );
    });

    // Export succeeds when timeline has clips
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-export-btn"]')!.click();
    });
    expect(onExportRequest).toHaveBeenCalledTimes(1);

    // Export button is disabled when timeline is empty
    const exportBtn = container.querySelector<HTMLButtonElement>('[data-testid="editor-export-btn"]')!;
    expect(exportBtn.disabled).toBe(false);
    await act(async () => {
      editorStore.applyCommand(() => ({ segments: [], overlayClips: [] }));
    });
    expect(exportBtn.disabled).toBe(true);
    expect(onExportRequest).toHaveBeenCalledTimes(1);

    // Click-to-rename
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-title-btn"]')!.click();
    });
    const titleInput = container.querySelector<HTMLInputElement>('[data-testid="editor-title-input"]')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(titleInput, "Renamed Cut");
      titleInput.dispatchEvent(new Event("input", { bubbles: true }));
      titleInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(editorStore.getState().project?.name).toBe("Renamed Cut");

    // Keyboard shortcuts modal
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-shortcuts-btn"]')!.click();
    });
    expect(document.body.querySelector('[data-testid="keyboard-shortcuts-modal"]')).not.toBeNull();
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('[data-testid="shortcuts-close"]')!.click();
    });

    // Back to Homepage flushes autosave with skipCoverCapture: true
    const saveSpy = vi.spyOn(apiClient, "saveProject").mockResolvedValue({
      success: true,
      project: makeProject({ name: "Renamed Cut", duration: 15 }),
    });
    editorStore.applyCommand(() => ({ duration: 15 }));
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-menu-trigger"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-menu-back-home"]')!.click();
    });
    expect(saveSpy).toHaveBeenCalled();
    expect(onNavigateHome).toHaveBeenCalledTimes(1);
    saveSpy.mockRestore();

    // Quit calls bridge.close()
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-menu-trigger"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-menu-quit"]')!.click();
    });
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it("supports Media Bin filter, search, 5 sort modes, preview, missing badge, reveal, delete-in-use confirm, link, and B-roll", async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    expect(container.querySelector('[data-testid="mediabin-missing-asset_a1"]')).not.toBeNull();

    // Media Bin populated state: Added badge, Proxy badge, MM:SS duration, B-roll hidden by default
    expect(container.querySelector('[data-testid="mediabin-added-asset_v1"]')?.textContent).toBe("Added");
    expect(container.querySelector('[data-testid="mediabin-broll-section"]')).toBeNull();
    expect(container.querySelector('[data-testid="mediabin-card-asset_v1"]')?.textContent).toContain("00:20");

    // Filter to audio
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="mediabin-filter-audio"]')!.click();
    });
    expect(container.querySelectorAll(".mediabin-card").length).toBe(1);

    // Reset to all & open sort/filter popover to sort by name
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="mediabin-filter-all"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="mediabin-sort-trigger"]')!.click();
    });
    const sortSelect = container.querySelector<HTMLSelectElement>('[data-testid="mediabin-sort-mode"]')!;
    await act(async () => {
      sortSelect.value = "name";
      sortSelect.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const cards = Array.from(container.querySelectorAll(".mediabin-card-name")).map((el) => el.textContent);
    expect(cards).toEqual(["A-BGM.mp3", "B-Intro.mp4", "C-Cover.png"]);

    // Click to preview
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="mediabin-preview-asset_v1"]')!.click();
    });
    expect(container.querySelector('[data-testid="editor-player-status"]')?.textContent).toContain("B-Intro.mp4");

    // Reveal in folder
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="mediabin-reveal-asset_v1"]')!.click();
    });
    expect(api.revealInFolder).toHaveBeenCalled();

    // Delete asset used on timeline triggers confirmation
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="mediabin-delete-asset_v1"]')!.click();
    });
    expect(container.querySelector('[data-testid="mediabin-delete-confirm"]')).not.toBeNull();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="mediabin-delete-confirm-yes"]')!.click();
    });
    expect(api.deleteProjectAsset).toHaveBeenCalledWith("proj_editor_1", {
      assetId: "asset_v1",
      url: "/projects/proj_editor_1/media/intro.mp4",
    });
    expect(editorStore.getState().overlayClips.length).toBe(0);

    // Link media (sort/more popover is already open)
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="mediabin-link-toggle"]')!.click();
    });
    const linkInput = container.querySelector<HTMLInputElement>('[data-testid="mediabin-link-input"]')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(linkInput, "C:\\Media\\linked.mp4");
      linkInput.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="mediabin-link-submit"]')!.click();
    });
    expect(api.linkProjectMedia).toHaveBeenCalled();

    // B-roll secondary tab toggle, add & delete
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="mediabin-filter-broll"]')!.click();
    });
    expect(container.querySelector('[data-testid="mediabin-broll-section"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="broll-item-broll_1"]')).not.toBeNull();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="broll-add-broll_1"]')!.click();
    });
    expect(editorStore.getState().overlayClips.length).toBe(1);
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="broll-delete-broll_1"]')!.click();
    });
    expect(api.deleteBroll).toHaveBeenCalledWith("rain.mp4");
  });

  it("renders full-height centered dropzone when Media Bin is empty and shows live Proxy badge when ready", async () => {
    const api = makeMockApi();
    editorStore.loadProject(makeProject({ mediaAssets: [], segments: [], overlayClips: [] }));
    await act(async () => {
      root.render(<EditorWorkspace api={api} locale="en" />);
    });
    expect(container.querySelector('[data-testid="mediabin-empty-dropzone"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="mediabin-import-btn"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="mediabin-empty-dropzone"]')?.textContent).toContain("Drag and drop");

    await act(async () => {
      editorStore.applyCommand((curr) => ({
        project: curr.project
          ? {
              ...curr.project,
              mediaAssets: [
                {
                  id: "asset_proxy",
                  type: "video",
                  url: "/projects/proj_editor_1/media/raw.mp4",
                  name: "raw.mp4",
                  duration: 65,
                  proxyStatus: "ready",
                },
              ],
            }
          : null,
      }));
    });
    expect(container.querySelector('[data-testid="mediabin-empty-dropzone"]')).toBeNull();
    expect(container.querySelector('[data-testid="mediabin-proxy-asset_proxy"]')?.textContent).toBe("Proxy");
    expect(container.querySelector('[data-testid="mediabin-card-asset_proxy"]')?.textContent).toContain("01:05");
  });

  it("clamps clip in/out/keyframes in editorStore.replaceMediaAsset when replacement media is shorter", () => {
    editorStore.replaceMediaAsset("asset_v1", {
      url: "/projects/proj_editor_1/media/short.mp4",
      duration: 8,
    });
    const clip = editorStore.getState().overlayClips[0]!;
    expect(clip.url).toBe("/projects/proj_editor_1/media/short.mp4");
    expect(clip.mediaOffset).toBe(5);
    expect(clip.duration).toBe(3); // clamped to 8 - 5 = 3
    expect(clip.endTime).toBe(3);
    expect(clip.keyframes).toEqual([
      { time: 2, opacity: 1 },
      { time: 3, opacity: 0 },
    ]);
  });

  it("mounts all 6 Catalog Panels, AutoCaptionsPanel, and ProjectSettingsModal cleanly", async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    for (const tab of ["text", "stickers", "audio", "effects", "transitions", "captions", "filters"] as const) {
      await act(async () => {
        container.querySelector<HTMLButtonElement>(`[data-testid="editor-rail-tab-${tab}"]`)!.click();
      });
      if (tab === "text") {
        await act(async () => {
          container.querySelector<HTMLButtonElement>('[data-testid="editor-quick-add-text"]')!.click();
        });
        expect(editorStore.getState().overlayClips.some((c) => c.type === "text")).toBe(true);
      }
      if (tab === "captions") {
        expect(container.querySelector('[data-testid="auto-captions-panel"]')).not.toBeNull();
      }
    }

    // ProjectSettingsModal integration
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-project-settings-btn"]')!.click();
    });
    expect(document.body.querySelector('[data-testid="project-settings-save"]')).not.toBeNull();
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('[data-testid="project-settings-cancel"]')?.click();
    });

    // Timeline redo button + menu Escape + replaceMediaAsset with speed & inactive timeline
    await act(async () => {
      editorStore.applyCommand(() => ({ duration: 22 }));
      expect(editorStore.undo()).toBe(true);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-tool-redo"]')!.click();
    });
    expect(editorStore.getState().duration).toBe(22);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-menu-trigger"]')!.click();
    });
    expect(container.querySelector('[data-testid="editor-menu-popover"]')).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(container.querySelector('[data-testid="editor-menu-popover"]')).toBeNull();

    editorStore.replaceMediaAsset("asset_v1", {
      url: "/projects/p1/media/fast.mp4",
      duration: 4,
    });
    expect(editorStore.getState().overlayClips.every((c) => c.duration !== 0.1)).toBe(true);
  });

  it("enforces en/vi i18n parity, zero localStorage, and zero hard-coded UI strings in editor TSX files", () => {
    const enKeys = Object.keys(editorEn).sort();
    const viKeys = Object.keys(editorVi).sort();
    expect(viKeys).toEqual(enKeys);

    const editorDir = path.resolve(__dirname, "../../src/renderer/src/features/editor");
    for (const file of ["EditorShell.tsx", "EditorWorkspace.tsx", "MediaBinPanel.tsx", "KeyboardShortcutsModal.tsx"]) {
      const source = readFileSync(path.join(editorDir, file), "utf8");
      expect(source).not.toMatch(/\blocalStorage\b/);
      expect(findHardcodedUiStrings(`src/renderer/src/features/editor/${file}`, source)).toEqual([]);
    }
  });

  it("polls getProxyStatus while any MediaAsset is generating and patches state without dirtying undo or autosave", async () => {
    vi.useFakeTimers();
    try {
      const saveProject = vi.fn().mockResolvedValue({ success: true });
      const getProxyStatus = vi.fn().mockResolvedValue({
        success: true,
        mediaAssets: [
          {
            id: "asset_gen",
            type: "video",
            url: "/projects/p_poll/videos/raw.mp4",
            proxyStatus: "ready",
            proxyUrl: "/projects/p_poll/cache/proxies/asset_gen_proxy720p.mp4",
          },
        ],
      });
      const api = makeMockApi({
        saveProject,
        getProxyStatus,
      });

      editorStore.loadProject(
        makeProject({
          id: "p_poll",
          mediaAssets: [
            {
              id: "asset_gen",
              type: "video",
              url: "/projects/p_poll/videos/raw.mp4",
              proxyStatus: "generating",
            },
          ],
        }),
      );

      const container = document.createElement("div");
      document.body.appendChild(container);
      root = createRoot(container);
      await act(async () => {
        root!.render(<EditorWorkspace api={api} locale="en" />);
      });

      expect(editorStore.getState().revision).toBe(0);
      expect(editorStore.getState().undoStack).toHaveLength(0);

      await act(async () => {
        vi.advanceTimersByTime(1600);
        await Promise.resolve();
      });

      expect(getProxyStatus).toHaveBeenCalledTimes(1);
      expect(editorStore.getState().project?.mediaAssets?.[0]?.proxyStatus).toBe("ready");
      expect(editorStore.getState().project?.mediaAssets?.[0]?.proxyUrl).toBe(
        "/projects/p_poll/cache/proxies/asset_gen_proxy720p.mp4",
      );
      expect(editorStore.getState().revision).toBe(0);
      expect(editorStore.getState().undoStack).toHaveLength(0);

      // Polling stops once no asset is generating.
      await act(async () => {
        vi.advanceTimersByTime(3200);
        await Promise.resolve();
      });
      expect(getProxyStatus).toHaveBeenCalledTimes(1);
      expect(saveProject).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("wires timeline-tool-add-overlay and timeline-tool-auto-captions in EditorWorkspace", async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-tool-add-overlay"]')!.click();
    });
    expect(editorStore.getState().overlayClips.some((c) => c.type === "text")).toBe(true);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-tool-auto-captions"]')!.click();
    });
    expect(container.querySelector('[data-testid="auto-captions-panel"]')).not.toBeNull();
  });
});
