// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiClient } from "../../src/renderer/src/api/client";
import { FiltersCatalogPanel } from "../../src/renderer/src/features/catalogs/FiltersCatalogPanel";
import { BUILTIN_TRANSITIONS } from "../../src/renderer/src/features/catalogs/builtinTransitions";
import {
  editorStore,
  serializeProjectFromEditor,
} from "../../src/renderer/src/features/editor/editorStore";
import { EditorWorkspace } from "../../src/renderer/src/features/editor/EditorWorkspace";
import { TransitionInspectorPanel } from "../../src/renderer/src/features/editor/inspector/ContextSubPanels";
import { VideoInspectorPanel } from "../../src/renderer/src/features/editor/inspector/VideoInspectorPanel";
import { EditorPlayer } from "../../src/renderer/src/features/editor/player/EditorPlayer";
import { StageOverlay } from "../../src/renderer/src/features/editor/player/StageOverlay";
import { CURATED_TRANSITIONS } from "../../src/renderer/src/features/editor/player/transitions";
import { clearWaveformCache, useFilmstripFrames, useWaveformData } from "../../src/renderer/src/features/editor/timeline/mediaCacheHooks";
import { TimelinePanel } from "../../src/renderer/src/features/editor/timeline/TimelinePanel";
import { toggleProjectTimelineBool, toggleTrackFlag } from "../../src/renderer/src/features/editor/timeline/timelineOps";
import { evaluateClipAtTime } from "../../src/shared/contracts/domain/keyframe-eval";
import type { Project } from "../../src/shared/contracts/domain/project";

function makeProject(overrides: Partial<Project> = {}): Project {
  const clips = overrides.overlayClips ?? [
    {
      id: "v_1",
      assetId: "asset_v1",
      type: "video",
      name: "Clip 1",
      url: "/projects/proj_b_audit/media/clip1.mp4",
      timelineStart: 0,
      startTime: 0,
      duration: 6,
      endTime: 6,
      trackIndex: 1,
    },
    {
      id: "v_2",
      assetId: "asset_v1",
      type: "video",
      name: "Clip 2",
      url: "/projects/proj_b_audit/media/clip1.mp4",
      timelineStart: 6,
      startTime: 6,
      duration: 6,
      endTime: 12,
      trackIndex: 1,
    },
  ];
  return {
    id: "proj_b_audit",
    name: "Audit B",
    duration: 12,
    orientation: "horizontal",
    resolution: "1080p",
    exportOptions: {
      resolution: "1080p",
      orientation: "horizontal",
      format: "mp4",
      fps: 30,
      aspectRatio: "Original",
      exportAudio: true,
      exportVideo: false,
    },
    mediaAssets: [
      {
        id: "asset_v1",
        type: "video",
        url: "/projects/proj_b_audit/media/clip1.mp4",
        name: "clip1.mp4",
        duration: 12,
      },
    ],
    segments: [],
    audioName: "",
    audioDuration: 0,
    customApiKey: "",
    overlayClips: clips,
    timelines: [
      {
        id: "tl_1",
        name: "Timeline 1",
        segments: [],
        overlayClips: clips,
        duration: 12,
      },
    ],
    activeTimelineId: "tl_1",
    ...overrides,
  };
}

function makeMockApi(overrides: Record<string, unknown> = {}): ApiClient {
  return {
    getSettings: vi.fn().mockResolvedValue({}),
    saveSettings: vi.fn().mockResolvedValue({ success: true }),
    saveProject: vi.fn().mockResolvedValue({ success: true }),
    saveTimelineZoom: vi.fn().mockResolvedValue({ success: true }),
    getR2Catalog: vi.fn().mockResolvedValue({ items: [], categories: [], source: "fallback" }),
    getFavorites: vi.fn().mockResolvedValue({ favorites: { stickers: [], audio: [], fonts: [], effects: [] } }),
    listFonts: vi.fn().mockResolvedValue({ fonts: [] }),
    listBroll: vi.fn().mockResolvedValue({ files: [] }),
    getCustomFolders: vi.fn().mockResolvedValue({ folders: [] }),
    checkUniqueExportName: vi.fn().mockResolvedValue({ exists: false, suggestedName: "Audit B" }),
    startVideoExport: vi.fn().mockResolvedValue({ status: "success", savedPath: "C:\\out\\test.mp4" }),
    getExportProgress: vi.fn().mockResolvedValue({ progress: 50, stage: "encoding" }),
    cancelExport: vi.fn().mockResolvedValue({ success: true }),
    exportStillFrame: vi.fn().mockResolvedValue({ success: true, savedPath: "C:\\out\\still.png" }),
    exportBenchmark10s: vi.fn().mockResolvedValue({ success: true }),
    extractFilmstrip: vi.fn().mockResolvedValue({ results: [] }),
    generateWaveform: vi.fn().mockResolvedValue({ url: "/projects/proj_b_audit/cache/wf.json" }),
    revealInFolder: vi.fn().mockResolvedValue({ success: true }),
    ...overrides,
  } as unknown as ApiClient;
}

describe("Batch B audit regression tests", () => {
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
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("EditorPlayer RAF loop, scrubber, step buttons, and play toggle do not push undo history or bump revision", async () => {
    vi.useFakeTimers();
    let rafCb: FrameRequestCallback | null = null;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      rafCb = cb;
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());

    await act(async () => {
      editorStore.applyCommand((prev) => ({
        overlayClips: prev.overlayClips.map((c) => (c.id === "v_1" ? { ...c, name: "Edited" } : c)),
      }));
      root.render(<EditorPlayer locale="en" previewAsset={null} />);
    });

    const baselineUndoLen = editorStore.getState().undoStack.length;
    const baselineRev = editorStore.getState().revision;

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="player-play-btn"]')!.click();
    });
    expect(editorStore.getState().isPlaying).toBe(true);

    // Simulate 3 RAF frames
    for (let i = 1; i <= 3; i += 1) {
      await act(async () => {
        rafCb?.(performance.now() + i * 16);
      });
    }

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="player-step-forward-btn"]')!.click();
      container.querySelector<HTMLButtonElement>('[data-testid="player-step-back-btn"]')!.click();
      const scrub = container.querySelector<HTMLInputElement>('.ep-scrubber')!;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(scrub, "2.5");
      scrub.dispatchEvent(new Event("input", { bubbles: true }));
      scrub.dispatchEvent(new Event("change", { bubbles: true }));
    });

    expect(editorStore.getState().undoStack.length).toBe(baselineUndoLen);
    expect(editorStore.getState().revision).toBe(baselineRev);
  });

  it("EditorPlayer uses getClipTrackIndex for untagged clips when checking hiddenTracks and mutedTracks", async () => {
    editorStore.loadProject(
      makeProject({
        overlayClips: [
          {
            id: "vid_untagged",
            type: "video",
            url: "/projects/proj_b_audit/media/clip1.mp4",
            timelineStart: 0,
            duration: 5,
          },
        ],
        mutedTracks: [2],
        hiddenTracks: [0],
      }),
    );

    await act(async () => {
      root.render(<EditorPlayer locale="en" previewAsset={null} />);
    });

    const slotA = container.querySelector<HTMLVideoElement>('[data-testid="player-video-slot-a"]')!;
    expect(slotA.src).toContain("/projects/proj_b_audit/media/clip1.mp4");
    expect(slotA.muted).toBe(true);
  });

  it("EditorWorkspace export sends Custom bitrate, polls progress during active export, puts sticker on track 2, and attaches transition to outTransition", async () => {
    vi.useFakeTimers();
    let resolveExport!: (val: { status: string; savedPath: string }) => void;
    const startVideoExport = vi.fn(
      (_payload: Record<string, unknown>) =>
        new Promise<{ status: string; savedPath: string }>((resolve) => {
          resolveExport = resolve;
        }),
    );
    const getExportProgress = vi.fn().mockResolvedValue({ progress: 42, stage: "encoding" });
    const api = makeMockApi({ startVideoExport, getExportProgress });

    editorStore.loadProject(
      makeProject({
        mutedTracks: [2],
        hiddenTracks: [3],
      }),
    );

    await act(async () => {
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    // Apply sticker catalog item -> trackIndex: 2
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-rail-tab-stickers"]')!.click();
      await vi.dynamicImportSettled();
    });
    await act(async () => {
      const addBtn = container.querySelector<HTMLButtonElement>("[data-catalog-action]");
      expect(addBtn).not.toBeNull();
      addBtn!.click();
    });
    const addedSticker = editorStore.getState().overlayClips.find((c) => c.type === "sticker");
    expect(addedSticker?.trackIndex).toBe(2);

    // Select main video clip and apply transition -> attaches outTransition instead of creating transition overlay clip
    await act(async () => {
      editorStore.setState((prev) => ({ ...prev, selectedClipIds: ["v_1"], playheadSec: 1 }));
      container.querySelector<HTMLButtonElement>('[data-testid="editor-rail-tab-transitions"]')!.click();
      await vi.dynamicImportSettled();
    });
    await act(async () => {
      const cubeBtn = container.querySelector<HTMLButtonElement>('[data-catalog-action="cube_rotate"]');
      expect(cubeBtn).not.toBeNull();
      cubeBtn!.click();
    });
    const stateAfterTr = editorStore.getState();
    expect(stateAfterTr.overlayClips.some((c) => c.type === "transition")).toBe(false);
    expect(stateAfterTr.overlayClips.find((c) => c.id === "v_1")?.outTransition?.transitionId).toBe("cube_rotate");

    // Open export modal and start export -> polls BEFORE startVideoExport resolves, sends Custom bitrate + exportVideo/exportAudio + mutedTracks/hiddenTracks
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-export-btn"]')!.click();
      await vi.dynamicImportSettled();
    });
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('[data-testid="export-start-btn"]')!.click();
    });

    expect(startVideoExport).toHaveBeenCalledTimes(1);
    const payload = startVideoExport.mock.calls[0]![0];
    const opts = payload.options as Record<string, unknown>;
    expect(opts.exportVideo).toBe(true);
    expect(opts.exportAudio).toBe(false);
    expect(opts.bitrate).toBe("Custom");
    expect(typeof opts.customBitrateKbps).toBe("number");
    expect(payload.mutedTracks).toEqual([2]);
    expect(payload.hiddenTracks).toEqual([3]);

    // Advance timers while startVideoExport is still pending -> getExportProgress must run!
    await act(async () => {
      vi.advanceTimersByTime(300);
      await Promise.resolve();
    });
    expect(getExportProgress).toHaveBeenCalled();

    // Finish export
    await act(async () => {
      resolveExport({ status: "success", savedPath: "C:\\out\\done.mp4" });
      await Promise.resolve();
    });
    const callsAfterDone = getExportProgress.mock.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(600);
      await Promise.resolve();
    });
    expect(getExportProgress.mock.calls.length).toBe(callsAfterDone);
  });

  it("TimelinePanel normalizes catcut/sticker drop, blocks unsafe URLs, sets fade pill, and persists track flags", async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<TimelinePanel api={api} locale="en" />);
    });

    // Transition pill writes "fade" instead of "crossfade" (while v_1 and v_2 are adjacent)
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-transition-v_1"]')!.click();
    });
    expect(editorStore.getState().overlayClips.find((c) => c.id === "v_1")?.outTransition?.transitionId).toBe("fade");

    // Drop catcut/sticker with unsafe URL
    const lane = container.querySelector<HTMLElement>('[data-testid="timeline-lane-1"]')!;
    const makeDropEvent = (payload: Record<string, unknown>) => {
      const ev = new Event("drop", { bubbles: true, cancelable: true }) as Event & {
        dataTransfer: { getData: (type: string) => string };
        clientX: number;
      };
      ev.clientX = 60;
      ev.dataTransfer = { getData: (type: string) => (type === "application/json" ? JSON.stringify(payload) : "") };
      return ev;
    };

    await act(async () => {
      lane.dispatchEvent(
        makeDropEvent({
          type: "catcut/sticker",
          id: "stk_cat",
          name: "Cat",
          url: "https://evil.example/cat.png",
          duration: 3,
        }),
      );
    });
    const unsafeDropped = editorStore.getState().overlayClips.find((c) => c.name === "Cat");
    expect(unsafeDropped?.type).toBe("sticker");
    expect(unsafeDropped?.stickerId).toBe("stk_cat");
    expect(unsafeDropped?.url).toBeUndefined();

    // Drop catcut/sticker with safe URL
    await act(async () => {
      lane.dispatchEvent(
        makeDropEvent({
          type: "catcut/sticker",
          id: "stk_ok",
          name: "OkSticker",
          url: "/v2-assets/cat.webp",
          duration: 3,
        }),
      );
    });
    const safeDropped = editorStore.getState().overlayClips.find((c) => c.name === "OkSticker");
    expect(safeDropped?.type).toBe("sticker");
    expect(safeDropped?.stickerId).toBe("stk_ok");
    expect(safeDropped?.url).toBe("/v2-assets/cat.webp");

    // toggleTrackFlag & toggleProjectTimelineBool sync activeTimeline + project + serializeProjectFromEditor + undo
    await act(async () => {
      toggleTrackFlag("mutedTracks", 2);
      toggleProjectTimelineBool("isMagnetic");
    });
    const st = editorStore.getState();
    const activeTl = st.timelines.find((t) => t.id === st.activeTimelineId);
    expect(st.project?.mutedTracks).toEqual([2]);
    expect(activeTl?.mutedTracks).toEqual([2]);
    expect(st.project?.isMagnetic).toBe(false);
    expect(activeTl?.isMagnetic).toBe(false);

    const serialized = serializeProjectFromEditor(st);
    expect(serialized.mutedTracks).toEqual([2]);
    expect(serialized.isMagnetic).toBe(false);

    await act(async () => {
      editorStore.undo();
    });
    expect(editorStore.getState().project?.isMagnetic ?? true).toBe(true);
    await act(async () => {
      editorStore.undo();
    });
    expect(editorStore.getState().project?.mutedTracks ?? []).toEqual([]);
  });

  it("StageOverlay updates keyframed clip on drag, renders safe <img> for image/sticker clips, and VideoInspectorPanel aligns/resets keyframed clips", async () => {
    const imageClip = {
      id: "img_1",
      type: "image",
      name: "Photo",
      url: "/projects/proj_b_audit/media/photo.png",
      timelineStart: 0,
      startTime: 0,
      duration: 5,
      endTime: 5,
      positionX: 0,
      positionY: 0,
      scale: 100,
      rotate: 0,
      keyframes: [{ time: 0, positionX: 10, positionY: 10, scale: 120 }],
    };
    const stickerClip = {
      id: "stk_1",
      type: "sticker",
      name: "Sticker",
      url: "/v2-assets/star.webp",
      timelineStart: 0,
      startTime: 0,
      duration: 5,
      endTime: 5,
    };
    const badStickerClip = {
      id: "stk_bad",
      type: "sticker",
      name: "BadSticker",
      url: "https://evil.example/x.webp",
      timelineStart: 0,
      startTime: 0,
      duration: 5,
      endTime: 5,
    };

    editorStore.loadProject(makeProject({ overlayClips: [imageClip, stickerClip, badStickerClip] }));

    await act(async () => {
      root.render(
        <StageOverlay
          locale="en"
          activeClips={editorStore.getState().overlayClips}
          selectedClipIds={["img_1"]}
          playheadSec={2}
          stageWidth={200}
          stageHeight={200}
        />,
      );
    });

    expect(container.querySelector('img[data-testid="stage-image-img_1"]')).not.toBeNull();
    expect(container.querySelector('img[data-testid="stage-image-stk_1"]')).not.toBeNull();
    expect(container.querySelector('img[data-testid="stage-image-stk_bad"]')).toBeNull();

    // Drag keyframed image clip at playhead=2
    const box = container.querySelector<HTMLElement>('[data-testid="stage-clip-img_1"]')!;
    await act(async () => {
      box.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 50, clientY: 50 }));
      window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: 100, clientY: 50 }));
      window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    });
    const afterDrag = editorStore.getState().overlayClips.find((c) => c.id === "img_1")!;
    expect(evaluateClipAtTime(afterDrag, 2).positionX).toBeGreaterThan(10);

    // VideoInspectorPanel AlignmentBar & Reset with keyframes
    const onUpdateClip = vi.fn((_id: string, updater: (prev: typeof imageClip) => typeof imageClip) => {
      editorStore.applyCommand((curr) => ({
        overlayClips: curr.overlayClips.map((c) => (c.id === "img_1" ? updater(c as typeof imageClip) : c)),
      }));
    });
    await act(async () => {
      root.render(
        <VideoInspectorPanel
          clip={afterDrag}
          evaluated={evaluateClipAtTime(afterDrag, 2)}
          localTimeSec={2}
          locale="en"
          onUpdateClip={onUpdateClip as never}
        />,
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="inspector-align-left"]')!.click();
    });
    const afterAlign = editorStore.getState().overlayClips.find((c) => c.id === "img_1")!;
    expect(evaluateClipAtTime(afterAlign, 2).positionX).toBe(-25);

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="inspector-transform-reset"]')!.click();
    });
    const afterReset = editorStore.getState().overlayClips.find((c) => c.id === "img_1")!;
    expect(evaluateClipAtTime(afterReset, 2).positionX).toBe(0);
    expect(evaluateClipAtTime(afterReset, 2).scale).toBe(100);
  });

  it("TransitionInspectorPanel options include union of CURATED_TRANSITIONS and BUILTIN_TRANSITIONS", async () => {
    const clip = makeProject().overlayClips[0]!;
    await act(async () => {
      root.render(
        <TransitionInspectorPanel
          clip={{ ...clip, outTransition: { transitionId: "cube_rotate", duration: 0.9 } }}
          evaluated={evaluateClipAtTime(clip, 0)}
          localTimeSec={0}
          locale="en"
          onUpdateClip={vi.fn()}
        />,
      );
    });
    const values = Array.from(
      container.querySelectorAll<HTMLOptionElement>('[data-testid="inspector-transition-select"] option'),
    ).map((o) => o.value);
    for (const id of CURATED_TRANSITIONS) expect(values).toContain(id);
    for (const item of BUILTIN_TRANSITIONS) expect(values).toContain(item.id);
  });

  it("FiltersCatalogPanel rejects https thumbnailUrl and unsafe CSS url()/image-set() in swatch and cssFilter", async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(
        <FiltersCatalogPanel
          api={api}
          locale="en"
          onApply={vi.fn()}
          items={[
            {
              id: "evil_img",
              name: "Evil Img",
              category: "film",
              thumbnailUrl: "https://cdn.example/tracker.png",
              metadata: {
                swatch: "/*x*/u\\72 l(https://cdn.example/bg.png)",
                cssFilter: "image-set(url(https://cdn.example/f.png) 1x)",
              },
            },
          ]}
        />,
      );
    });
    expect(container.querySelector("img")).toBeNull();
    const swatchEl = container.querySelector<HTMLElement>('[data-filter-preview="evil_img"]')!;
    expect(swatchEl.getAttribute("style") || "").not.toMatch(/url\(|image-set\(|cdn\.example/i);
  });

  it("mediaCacheHooks does not cache failed waveform fetches and rejects unsafe waveform/filmstrip URLs", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ peaks: [0.2, 0.8], duration: 4 }) });
    vi.stubGlobal("fetch", fetchMock);

    const generateWaveform = vi
      .fn()
      .mockResolvedValue({ url: "/projects/proj_b_audit/cache/wf1.json" });
    const extractFilmstrip = vi.fn().mockResolvedValue({
      results: [
        { safeKey: "bad_ext", url: "https://evil.example/frame.jpg" },
        { safeKey: "bad_api", url: "/api/secret" },
        { safeKey: "ok_local", url: "/projects/proj_b_audit/cache/frame1.jpg" },
      ],
    });
    const api = makeMockApi({ generateWaveform, extractFilmstrip });

    function Harness({ url, trigger }: { url: string; trigger: number }) {
      const wf = useWaveformData("proj_b_audit", url, "a1", 0, 4, 1, api);
      const frames = useFilmstripFrames("proj_b_audit", url, "a1", 4, 1, api);
      return (
        <div
          data-trigger={trigger}
          data-peaks={wf.peaks.join(",")}
          data-wf-url={wf.url ?? ""}
          data-frames={frames.map((f) => f.url).join(",")}
        />
      );
    }

    // First mount: waveform fetch fails -> must NOT be cached
    await act(async () => {
      root.render(<Harness url="/projects/proj_b_audit/media/a1.mp4" trigger={1} />);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(container.firstElementChild?.getAttribute("data-peaks")).toBe("");
    expect(container.firstElementChild?.getAttribute("data-frames")).toBe("/projects/proj_b_audit/cache/frame1.jpg");

    // Remount same api/key -> should retry fetch and succeed with peaks!
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await act(async () => {
      root.render(<Harness url="/projects/proj_b_audit/media/a1.mp4" trigger={2} />);
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(container.firstElementChild?.getAttribute("data-peaks")).toBe("0.2,0.8");

    // clearWaveformCache invalidates cached entry and triggers fresh fetch
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ peaks: [0.5, 0.9], duration: 4 }) });
    await act(async () => {
      clearWaveformCache("proj_b_audit");
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(container.firstElementChild?.getAttribute("data-peaks")).toBe("0.5,0.9");

    // Unsafe waveform URL must not be fetched
    generateWaveform.mockResolvedValueOnce({ url: "https://evil.example/wf.json" });
    await act(async () => {
      root.render(<Harness url="/projects/proj_b_audit/media/unsafe.mp4" trigger={3} />);
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(container.firstElementChild?.getAttribute("data-wf-url")).toBe("");
  });
});
