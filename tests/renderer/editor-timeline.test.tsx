// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiClient } from "../../src/renderer/src/api/client";
import { editorStore } from "../../src/renderer/src/features/editor/editorStore";
import { EditorWorkspace } from "../../src/renderer/src/features/editor/EditorWorkspace";
import { TimelinePanel } from "../../src/renderer/src/features/editor/timeline/TimelinePanel";
import { editorEn, editorVi } from "../../src/renderer/src/i18n/namespaces/editor";
// @ts-expect-error -- check-invariants.mjs is untyped ESM
import { findHardcodedUiStrings } from "../../scripts/check-invariants.mjs";
import type { Project } from "../../src/shared/contracts/domain/project";

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "proj_tl_1",
    name: "Timeline Demo",
    duration: 20,
    orientation: "horizontal",
    resolution: "1080p",
    timelineZoom: 1,
    isMagnetic: true,
    isSnapping: true,
    isLinkage: true,
    mutedTracks: [],
    hiddenTracks: [],
    lockedTracks: [],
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
        url: "/projects/proj_tl_1/media/clip1.mp4",
        filePath: "C:\\Media\\clip1.mp4",
        name: "clip1.mp4",
        duration: 15,
      } as Project["mediaAssets"] extends Array<infer T> ? T : never,
      {
        id: "asset_a1",
        type: "audio",
        url: "/projects/proj_tl_1/media/bgm.mp3",
        filePath: "C:\\Media\\bgm.mp3",
        name: "bgm.mp3",
        duration: 20,
      } as Project["mediaAssets"] extends Array<infer T> ? T : never,
    ],
    segments: [],
    overlayClips: [
      {
        id: "clip_main_1",
        assetId: "asset_v1",
        type: "video",
        name: "clip1.mp4",
        url: "/projects/proj_tl_1/media/clip1.mp4",
        trackIndex: 1,
        timelineStart: 0,
        startTime: 0,
        mediaOffset: 0,
        duration: 10,
        endTime: 10,
        keyframes: [{ time: 2, opacity: 1 }, { time: 8, opacity: 0.5 }],
      },
      {
        id: "clip_main_2",
        assetId: "asset_v1",
        type: "video",
        name: "clip1-part2.mp4",
        url: "/projects/proj_tl_1/media/clip1.mp4",
        trackIndex: 1,
        timelineStart: 10,
        startTime: 10,
        mediaOffset: 10,
        duration: 5,
        endTime: 15,
      },
      {
        id: "clip_audio_1",
        assetId: "asset_a1",
        type: "audio",
        name: "bgm.mp3",
        url: "/projects/proj_tl_1/media/bgm.mp3",
        trackIndex: -1,
        timelineStart: 0,
        startTime: 0,
        mediaOffset: 0,
        duration: 12,
        endTime: 12,
      },
    ],
    timelines: [
      {
        id: "tl_1",
        name: "Timeline 1",
        pinned: true,
        segments: [],
        overlayClips: [
          {
            id: "clip_main_1",
            assetId: "asset_v1",
            type: "video",
            name: "clip1.mp4",
            url: "/projects/proj_tl_1/media/clip1.mp4",
            trackIndex: 1,
            timelineStart: 0,
            startTime: 0,
            mediaOffset: 0,
            duration: 10,
            endTime: 10,
            keyframes: [{ time: 2, opacity: 1 }, { time: 8, opacity: 0.5 }],
          },
          {
            id: "clip_main_2",
            assetId: "asset_v1",
            type: "video",
            name: "clip1-part2.mp4",
            url: "/projects/proj_tl_1/media/clip1.mp4",
            trackIndex: 1,
            timelineStart: 10,
            startTime: 10,
            mediaOffset: 10,
            duration: 5,
            endTime: 15,
          },
          {
            id: "clip_audio_1",
            assetId: "asset_a1",
            type: "audio",
            name: "bgm.mp3",
            url: "/projects/proj_tl_1/media/bgm.mp3",
            trackIndex: -1,
            timelineStart: 0,
            startTime: 0,
            mediaOffset: 0,
            duration: 12,
            endTime: 12,
          },
        ],
        duration: 15,
      },
      {
        id: "tl_2",
        name: "Timeline 2",
        pinned: false,
        segments: [],
        overlayClips: [
          {
            id: "clip_tl2_1",
            type: "text",
            name: "Intro Title",
            textContent: "Hello",
            trackIndex: 2,
            timelineStart: 1,
            startTime: 1,
            duration: 4,
            endTime: 5,
          },
        ],
        duration: 5,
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
    createProject: vi.fn().mockResolvedValue({ project: makeProject({ id: "proj_new" }) }),
    saveProject: vi.fn().mockResolvedValue({ success: true }),
    saveTimelineZoom: vi.fn().mockResolvedValue({ success: true, timelineZoom: 1.5 }),
    generateWaveform: vi.fn().mockResolvedValue({
      success: true,
      key: "wf_1",
      url: "/projects/proj_tl_1/cache/waveforms/wf_1.json",
    }),
    extractFilmstrip: vi.fn().mockResolvedValue({
      success: true,
      items: [{ safeKey: "fs_1", publicUrl: "/projects/proj_tl_1/cache/filmstrips/fs_1.jpg" }],
      urls: ["/projects/proj_tl_1/cache/filmstrips/fs_1.jpg"],
    }),
    getMediaTiming: vi.fn().mockResolvedValue({ success: true, timing: null }),
    getCacheManifest: vi.fn().mockResolvedValue({ filmstrips: [], waveforms: [], bootstraps: [], timings: {} }),
    revealInFolder: vi.fn().mockResolvedValue({ success: true, path: "C:\\Media\\clip1.mp4" }),
    getBrollFiles: vi.fn().mockResolvedValue({ files: [] }),
    getFavorites: vi.fn().mockResolvedValue({}),
    getFontFavorites: vi.fn().mockResolvedValue({ favorites: [] }),
    getSettings: vi.fn().mockResolvedValue({ language: "en", favoriteFilters: [], favoriteVoices: [], importedAudio: [] }),
    getR2Catalog: vi.fn().mockResolvedValue({ items: [], categories: [] }),
    getR2CacheStatus: vi.fn().mockResolvedValue({ files: {} }),
    getProjectCacheInfo: vi.fn().mockResolvedValue({ sizeBytes: 0, sizeFormatted: "0 B" }),
    ...overrides,
  } as unknown as ApiClient;
}

describe("Phase 5.8 Multi-Track Timeline", () => {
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
  });

  it("supports multi-timeline tab creation, switching, pinning, renaming, reordering, and deleting unpinned", async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<TimelinePanel api={api} locale="en" />);
    });

    expect(container.querySelectorAll('[data-testid^="timeline-tab-item-"]').length).toBe(2);

    // Switch to tl_2
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-tab-select-tl_2"]')!.click();
    });
    expect(editorStore.getState().activeTimelineId).toBe("tl_2");
    expect(editorStore.getState().overlayClips.map((c) => c.id)).toEqual(["clip_tl2_1"]);

    // Create a new timeline
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-tab-create"]')!.click();
    });
    expect(editorStore.getState().timelines.length).toBe(3);
    const createdId = editorStore.getState().activeTimelineId;
    expect(createdId).not.toBe("tl_1");
    expect(createdId).not.toBe("tl_2");

    // Rename active timeline
    await act(async () => {
      container.querySelector<HTMLButtonElement>(`[data-testid="timeline-tab-rename-${createdId}"]`)!.click();
    });
    const renameInput = container.querySelector<HTMLInputElement>(`[data-testid="timeline-tab-rename-input-${createdId}"]`)!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(renameInput, "B-Roll Cut");
      renameInput.dispatchEvent(new Event("input", { bubbles: true }));
      renameInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(editorStore.getState().timelines.find((t) => t.id === createdId)?.name).toBe("B-Roll Cut");

    // Delete unpinned timelines (tl_1 is pinned, tl_2 & createdId are unpinned)
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-tab-close-unpinned"]')!.click();
    });
    expect(editorStore.getState().timelines.map((t) => t.id)).toEqual(["tl_1"]);
    expect(editorStore.getState().activeTimelineId).toBe("tl_1");
    expect(container.querySelector('[data-testid="timeline-tabbar"]')).toBeNull();
  });

  it("coalesces split, trim, and drag into single Undo steps and supports abortTransaction on Escape/pointercancel", async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<TimelinePanel api={api} locale="en" />);
    });

    const initialUndoLen = editorStore.getState().undoStack.length;

    // Select clip_main_1 and split at 4s
    await act(async () => {
      editorStore.applyCommand(() => ({ selectedClipIds: ["clip_main_1"], playheadSec: 4 }));
    });
    const afterSelectUndoLen = editorStore.getState().undoStack.length;
    expect(afterSelectUndoLen).toBe(initialUndoLen + 1);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-tool-split"]')!.click();
    });
    expect(editorStore.getState().overlayClips.length).toBe(4);
    expect(editorStore.getState().undoStack.length).toBe(afterSelectUndoLen + 1);

    // Undo restores original 3 clips in one step
    await act(async () => {
      editorStore.undo();
    });
    expect(editorStore.getState().overlayClips.length).toBe(3);

    // Trim right handle via pointerdown -> pointermove -> pointerup coalesces into 1 Undo step
    const beforeTrimUndoLen = editorStore.getState().undoStack.length;
    const rightHandle = container.querySelector<HTMLElement>('[data-testid="timeline-clip-trim-right-clip_main_1"]')!;
    await act(async () => {
      rightHandle.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 600, pointerId: 1 }));
      window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: 540, pointerId: 1 }));
      window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: 540, pointerId: 1 }));
    });
    expect(editorStore.getState().undoStack.length).toBe(beforeTrimUndoLen + 1);
    const trimmedClip = editorStore.getState().overlayClips.find((c) => c.id === "clip_main_1")!;
    expect(trimmedClip.duration).toBeLessThan(10);

    // Drag move aborted by Escape restores pre-drag state and does not push Undo
    const beforeDragUndoLen = editorStore.getState().undoStack.length;
    const beforeStart = trimmedClip.timelineStart;
    const clipEl = container.querySelector<HTMLElement>('[data-testid="timeline-clip-clip_main_1"]')!;
    await act(async () => {
      clipEl.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 100, clientY: 100, pointerId: 2 }));
      window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: 220, clientY: 100, pointerId: 2 }));
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(editorStore.getState().activeTransaction).toBeNull();
    expect(editorStore.getState().undoStack.length).toBe(beforeDragUndoLen);
    expect(editorStore.getState().overlayClips.find((c) => c.id === "clip_main_1")?.timelineStart).toBe(beforeStart);
  });

  it("cancels in-flight waveform/filmstrip fetches with AbortController and revokes object URLs on zoom storm", async () => {
    const signals: AbortSignal[] = [];
    const revokeSpy = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const extractFilmstrip = vi.fn().mockImplementation((_pid, _payload, signal?: AbortSignal) => {
      if (signal) signals.push(signal);
      return new Promise((resolve) => {
        setTimeout(() => {
          resolve({
            success: true,
            items: [{ safeKey: "fs_blob", publicUrl: `blob:${window.location.origin}/fake-frame` }],
          });
        }, 20);
      });
    });
    const api = makeMockApi({ extractFilmstrip });

    await act(async () => {
      root.render(<TimelinePanel api={api} locale="en" />);
    });

    expect(signals.length).toBeGreaterThan(0);
    const firstSignal = signals[0]!;

    // Trigger rapid zoom change -> aborts previous filmstrip request
    const zoomSlider = container.querySelector<HTMLInputElement>('[data-testid="timeline-zoom-slider"]')!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(zoomSlider, "2");
      zoomSlider.dispatchEvent(new Event("input", { bubbles: true }));
      zoomSlider.dispatchEvent(new Event("change", { bubbles: true }));
    });

    expect(firstSignal.aborted).toBe(true);
    expect(api.saveTimelineZoom).toHaveBeenCalled();

    // Wait for pending promise if any, then unmount and verify revokeObjectURL cleanup
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    await act(async () => {
      root.unmount();
    });
    expect(revokeSpy).toHaveBeenCalled();
  });

  it("guards keyboard shortcuts when focus is inside editable inputs or open modal dialogs", async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    // Focus inside an input -> Space or Delete must not toggle play or delete clip
    const input = document.createElement("input");
    container.appendChild(input);
    input.focus();
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Delete", bubbles: true }));
    });
    expect(editorStore.getState().isPlaying).toBe(false);
    expect(editorStore.getState().overlayClips.length).toBe(3);
    input.remove();

    // Open shortcuts modal -> Space must not toggle play
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-shortcuts-btn"]')!.click();
    });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    });
    expect(editorStore.getState().isPlaying).toBe(false);
  });

  it("emits zero securitypolicyviolation events during 60fps DOM-ref playhead scrubbing", async () => {
    const violations: Event[] = [];
    const onViolation = (e: Event) => violations.push(e);
    window.addEventListener("securitypolicyviolation", onViolation);

    const api = makeMockApi();
    await act(async () => {
      root.render(<TimelinePanel api={api} locale="en" />);
    });

    const ruler = container.querySelector<HTMLElement>('[data-testid="timeline-ruler"]')!;
    await act(async () => {
      ruler.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 50, pointerId: 3 }));
      for (let i = 0; i < 10; i++) {
        window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: 50 + i * 15, pointerId: 3 }));
      }
      window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: 200, pointerId: 3 }));
    });

    window.removeEventListener("securitypolicyviolation", onViolation);
    expect(violations.length).toBe(0);
  });

  it("enforces en/vi i18n parity, zero localStorage, zero !important, and zero hard-coded UI strings in timeline TSX", () => {
    const enKeys = Object.keys(editorEn).sort();
    const viKeys = Object.keys(editorVi).sort();
    expect(viKeys).toEqual(enKeys);

    const timelineDir = path.resolve(__dirname, "../../src/renderer/src/features/editor/timeline");
    const files = readdirSync(timelineDir).filter((f) => f.endsWith(".ts") || f.endsWith(".tsx"));
    for (const file of files) {
      const source = readFileSync(path.join(timelineDir, file), "utf8");
      expect(source).not.toMatch(/\blocalStorage\b/);
      if (file.endsWith(".tsx")) {
        expect(findHardcodedUiStrings(`src/renderer/src/features/editor/timeline/${file}`, source)).toEqual([]);
      }
    }

    const css = readFileSync(
      path.resolve(__dirname, "../../src/renderer/src/features/editor/editor.css"),
      "utf8",
    );
    expect(css).not.toMatch(/!important/);
  });

  it("does not mark new empty timelines as allowEmptyTimeline when creating or switching from a non-empty timeline", async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<TimelinePanel api={api} locale="en" />);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-tab-create"]')!.click();
    });
    const newId = editorStore.getState().activeTimelineId;
    expect(editorStore.getState().allowEmptyByTimeline[newId]).not.toBe(true);
  });

  it("sends deterministic safeKey for filmstrip, parses results, deduplicates waveform across split clips, and draws teal canvas", async () => {
    const fillRectCalls: Array<{ x: number; y: number; w: number; h: number }> = [];
    const origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = vi.fn().mockReturnValue({
      clearRect: vi.fn(),
      fillRect: (x: number, y: number, w: number, h: number) => {
        fillRectCalls.push({ x, y, w, h });
      },
      fillStyle: "",
    }) as never;

    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ peaks: [0.2, 0.4, 0.6, 0.8, 1.0, 0.5, 0.3, 0.1], duration: 10 }),
    }) as never;

    try {
      const extractFilmstrip = vi.fn().mockImplementation(async (_pid, payload: { items: Array<{ safeKey?: string; timestamp: number }> }) => ({
        success: true,
        results: payload.items.map((it) => ({
          safeKey: it.safeKey ?? "",
          publicUrl: `/projects/proj_tl_1/cache/filmstrips/${it.safeKey}.jpg`,
        })),
      }));
      const generateWaveform = vi.fn().mockResolvedValue({
        success: true,
        key: "wf_shared",
        url: "/projects/proj_tl_1/cache/waveforms/wf_shared.json",
      });

      const splitClips = [
        {
          id: "split_1",
          assetId: "asset_1",
          type: "video",
          name: "clip.mp4",
          url: "/projects/proj_tl_1/videos/clip.mp4",
          trackIndex: 1,
          timelineStart: 0,
          startTime: 0,
          duration: 5,
          endTime: 5,
          mediaOffset: 0,
          speed: 1,
        },
        {
          id: "split_2",
          assetId: "asset_1",
          type: "video",
          name: "clip.mp4",
          url: "/projects/proj_tl_1/videos/clip.mp4",
          trackIndex: 1,
          timelineStart: 5,
          startTime: 5,
          duration: 5,
          endTime: 10,
          mediaOffset: 5,
          speed: 1,
        },
      ];
      editorStore.loadProject(
        makeProject({
          overlayClips: splitClips,
          timelines: [
            {
              id: "tl_1",
              name: "Main",
              pinned: true,
              overlayClips: splitClips,
              segments: [],
              duration: 10,
            },
          ],
        }),
      );

      const api = makeMockApi({ extractFilmstrip, generateWaveform });
      await act(async () => {
        root.render(<TimelinePanel api={api} locale="en" />);
        await new Promise((r) => setTimeout(r, 30));
      });

      // Deterministic safeKey sent and results parsed into <img> frames
      expect(extractFilmstrip).toHaveBeenCalled();
      const firstPayload = extractFilmstrip.mock.calls[0]![1] as { items: Array<{ safeKey?: string; timestamp: number }> };
      expect(firstPayload.items.length).toBeGreaterThan(0);
      expect(firstPayload.items[0]!.safeKey).toMatch(/^[a-zA-Z0-9_-]+$/);
      expect(container.querySelectorAll(".tl-clip-frame").length).toBeGreaterThan(0);

      // Second split clip has mediaOffset=5, so its first timestamp >= 5 and safeKey differs from split_1
      const secondPayload = extractFilmstrip.mock.calls[1]![1] as { items: Array<{ safeKey?: string; timestamp: number }> };
      expect(secondPayload.items[0]!.timestamp).toBe(5);
      expect(secondPayload.items[0]!.safeKey).not.toBe(firstPayload.items[0]!.safeKey);

      // Waveform deduplicated across split clips sharing mediaUrl
      expect(generateWaveform).toHaveBeenCalledTimes(1);
      expect(container.querySelector('[data-testid="timeline-clip-waveform-split_1"]')).not.toBeNull();
      expect(container.querySelector('[data-testid="timeline-clip-waveform-split_2"]')).not.toBeNull();
      expect(fillRectCalls.length).toBeGreaterThan(0);

      // Clip header shows filename + SMPTE HH:MM:SS:FF duration
      expect(container.querySelector('[data-testid="timeline-clip-duration-split_1"]')?.textContent).toBe("00:00:05:00");

      // Track headers use crisp SVG icons instead of M/H/L text
      const muteBtn = container.querySelector('[data-testid="timeline-track-mute-1"]')!;
      expect(muteBtn.querySelector("svg")).not.toBeNull();
      expect(muteBtn.textContent?.trim()).toBe("");
    } finally {
      HTMLCanvasElement.prototype.getContext = origGetContext;
      globalThis.fetch = origFetch;
    }
  });

  it("renders empty dropzone in en and vi when timeline has no clips", async () => {
    editorStore.loadProject(
      makeProject({
        overlayClips: [],
        timelines: [{ id: "tl_1", name: "Main", pinned: false, overlayClips: [], segments: [], duration: 0 }],
      }),
    );
    const api = makeMockApi();
    await act(async () => {
      root.render(<TimelinePanel api={api} locale="en" />);
    });
    expect(container.querySelector('[data-testid="timeline-tabbar"]')).toBeNull();
    expect(container.querySelector('[data-testid="timeline-empty-dropzone"]')?.textContent).toContain(
      "Drag material here and start to create",
    );

    await act(async () => {
      root.render(<TimelinePanel api={api} locale="vi" />);
    });
    expect(container.querySelector('[data-testid="timeline-empty-dropzone"]')?.textContent).toContain(
      "Kéo tài nguyên vào đây để bắt đầu sáng tạo",
    );
  });

  it("changes filmstrip safeKey when videoUrl changes while assetId stays the same", async () => {
    const extractFilmstrip = vi.fn().mockImplementation(async (_pid, payload: { items: Array<{ safeKey?: string; timestamp: number }> }) => ({
      success: true,
      results: payload.items.map((it) => ({
        safeKey: it.safeKey ?? "",
        publicUrl: `/projects/proj_tl_1/cache/filmstrips/${it.safeKey}.jpg`,
      })),
    }));
    const clip = {
      id: "clip_replace",
      assetId: "asset_same",
      type: "video",
      name: "clip.mp4",
      url: "/projects/proj_tl_1/videos/original.mp4",
      trackIndex: 1,
      timelineStart: 0,
      startTime: 0,
      duration: 5,
      endTime: 5,
      mediaOffset: 0,
      speed: 1,
    };
    editorStore.loadProject(
      makeProject({
        overlayClips: [clip],
        timelines: [
          { id: "tl_1", name: "Main", pinned: true, overlayClips: [clip], segments: [], duration: 5 },
        ],
      }),
    );

    const api = makeMockApi({ extractFilmstrip });
    await act(async () => {
      root.render(<TimelinePanel api={api} locale="en" />);
      await new Promise((r) => setTimeout(r, 20));
    });
    const firstKey = (
      extractFilmstrip.mock.calls[0]![1] as { items: Array<{ safeKey?: string }> }
    ).items[0]!.safeKey;

    await act(async () => {
      editorStore.applyCommand((curr) => ({
        overlayClips: curr.overlayClips.map((c) =>
          c.id === "clip_replace"
            ? { ...c, url: "/projects/proj_tl_1/videos/replacement.mp4" }
            : c,
        ),
      }));
      await new Promise((r) => setTimeout(r, 20));
    });

    expect(extractFilmstrip.mock.calls.length).toBeGreaterThanOrEqual(2);
    const secondKey = (
      extractFilmstrip.mock.calls[extractFilmstrip.mock.calls.length - 1]![1] as {
        items: Array<{ safeKey?: string }>;
      }
    ).items[0]!.safeKey;
    expect(secondKey).not.toBe(firstKey);
  });

  it("creates a second timeline and reveals timeline-tabbar from timeline-tool-add-track", async () => {
    editorStore.loadProject(
      makeProject({
        timelines: [
          {
            id: "tl_only",
            name: "Main",
            pinned: false,
            segments: [],
            overlayClips: [],
            duration: 0,
          },
        ],
        activeTimelineId: "tl_only",
        overlayClips: [],
      }),
    );
    const api = makeMockApi();
    await act(async () => {
      root.render(<TimelinePanel api={api} locale="en" />);
    });

    expect(container.querySelector('[data-testid="timeline-tabbar"]')).toBeNull();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-tool-add-track"]')!.click();
    });

    expect(editorStore.getState().timelines).toHaveLength(2);
    expect(container.querySelector('[data-testid="timeline-tabbar"]')).not.toBeNull();
  });

  it("toggles timeline-tool-mode between select and split and splits the clicked clip in split mode", async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<TimelinePanel api={api} locale="en" />);
    });

    const modeBtn = container.querySelector<HTMLButtonElement>('[data-testid="timeline-tool-mode"]')!;
    expect(modeBtn.getAttribute("aria-pressed")).toBe("false");

    const clipEl = container.querySelector<HTMLElement>('[data-testid="timeline-clip-clip_main_1"]')!;
    vi.spyOn(clipEl, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 600,
      bottom: 40,
      width: 600,
      height: 40,
      toJSON: () => ({}),
    });

    // Normal select mode click does not split
    await act(async () => {
      clipEl.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 240, pointerId: 10 }));
      window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, clientX: 240, pointerId: 10 }));
    });
    expect(editorStore.getState().overlayClips).toHaveLength(3);

    // Toggle into split mode
    await act(async () => {
      modeBtn.click();
    });
    expect(modeBtn.getAttribute("aria-pressed")).toBe("true");

    // Clicking inside clip_main_1 at 240px (4s at zoom=1) splits it into two clips
    await act(async () => {
      clipEl.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 240, pointerId: 11 }));
    });
    expect(editorStore.getState().playheadSec).toBe(4);
    expect(editorStore.getState().overlayClips).toHaveLength(4);
    expect(editorStore.getState().overlayClips.find((c) => c.id === "clip_main_1")?.duration).toBe(4);

    // Toggle back to select mode
    await act(async () => {
      modeBtn.click();
    });
    expect(modeBtn.getAttribute("aria-pressed")).toBe("false");
  });

  it("calls onAddOverlay and onOpenAutoCaptions from toolbar buttons", async () => {
    const api = makeMockApi();
    const onAddOverlay = vi.fn();
    const onOpenAutoCaptions = vi.fn();
    await act(async () => {
      root.render(
        <TimelinePanel
          api={api}
          locale="en"
          onAddOverlay={onAddOverlay}
          onOpenAutoCaptions={onOpenAutoCaptions}
        />,
      );
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-tool-add-overlay"]')!.click();
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-tool-auto-captions"]')!.click();
    });

    expect(onAddOverlay).toHaveBeenCalledTimes(1);
    expect(onOpenAutoCaptions).toHaveBeenCalledTimes(1);
  });
});
