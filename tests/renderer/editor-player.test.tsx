// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiClient } from "../../src/renderer/src/api/client";
import { EditorWorkspace } from "../../src/renderer/src/features/editor/EditorWorkspace";
import { EditorPlayer } from "../../src/renderer/src/features/editor/player/EditorPlayer";
import { editorStore } from "../../src/renderer/src/features/editor/editorStore";
import {
  ASPECT_RATIO_PRESETS,
  captureCompositeFrame,
  MASK_SHAPES,
  resolveAspectRatioDimensions,
  VideoEffectCompositor,
} from "../../src/renderer/src/features/editor/player/compositor";
import {
  CURATED_TRANSITIONS,
  GLTransitionCompositor,
} from "../../src/renderer/src/features/editor/player/transitions";
import { editorEn, editorVi } from "../../src/renderer/src/i18n/namespaces/editor";
// @ts-expect-error -- check-invariants.mjs is untyped ESM
import { findHardcodedUiStrings } from "../../scripts/check-invariants.mjs";
import type { Project } from "../../src/shared/contracts/domain/project";

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "proj_player_1",
    name: "Player Demo",
    duration: 15,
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
        url: "/projects/proj_player_1/media/clip1.mp4",
        name: "clip1.mp4",
        duration: 15,
      } as Project["mediaAssets"] extends Array<infer T> ? T : never,
    ],
    segments: [],
    overlayClips: [
      {
        id: "v_1",
        assetId: "asset_v1",
        type: "video",
        url: "/projects/proj_player_1/media/clip1.mp4",
        timelineStart: 0,
        startTime: 0,
        mediaOffset: 2,
        duration: 12,
        endTime: 12,
        trackIndex: 0,
        transitionOut: { transitionId: "fade", duration: 1 },
        keyframes: [
          { time: 0, opacity: 100, positionX: 0, positionY: 0 },
          { time: 10, opacity: 50, positionX: 10, positionY: 5 },
        ],
      },
      {
        id: "v_2",
        assetId: "asset_v1",
        type: "video",
        url: "/projects/proj_player_1/media/clip2.mp4",
        timelineStart: 0,
        startTime: 0,
        mediaOffset: 0,
        duration: 10,
        endTime: 10,
        trackIndex: 1,
      },
      {
        id: "t_1",
        type: "text",
        textContent: "Hello CatCut",
        fontFamily: "Montserrat",
        textColor: "#ffffff",
        timelineStart: 0,
        startTime: 0,
        duration: 8,
        endTime: 8,
        positionX: 10,
        positionY: 10,
        scale: 100,
        rotate: 0,
        maskEnabled: true,
        masks: [{ shape: "circle", x: 0.5, y: 0.5, width: 0.5, height: 0.5 }],
      },
    ],
    timelines: [
      {
        id: "tl_1",
        name: "Timeline 1",
        segments: [],
        overlayClips: [
          {
            id: "v_1",
            assetId: "asset_v1",
            type: "video",
            url: "/projects/proj_player_1/media/clip1.mp4",
            timelineStart: 0,
            startTime: 0,
            mediaOffset: 2,
            duration: 12,
            endTime: 12,
            trackIndex: 0,
            transitionOut: { transitionId: "fade", duration: 1 },
            keyframes: [
              { time: 0, opacity: 1, positionX: 0, positionY: 0 },
              { time: 10, opacity: 0.5, positionX: 10, positionY: 5 },
            ],
          },
          {
            id: "v_2",
            assetId: "asset_v1",
            type: "video",
            url: "/projects/proj_player_1/media/clip2.mp4",
            timelineStart: 0,
            startTime: 0,
            mediaOffset: 0,
            duration: 10,
            endTime: 10,
            trackIndex: 1,
          },
          {
            id: "t_1",
            type: "text",
            textContent: "Hello CatCut",
            fontFamily: "Montserrat",
            textColor: "#ffffff",
            timelineStart: 0,
            startTime: 0,
            duration: 8,
            endTime: 8,
            positionX: 10,
            positionY: 10,
            scale: 100,
            rotate: 0,
            maskEnabled: true,
            masks: [{ shape: "circle", x: 0.5, y: 0.5, width: 0.5, height: 0.5 }],
          },
        ],
        mutedTracks: [1],
        duration: 15,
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
    exportStillFrame: vi.fn().mockResolvedValue({
      success: true,
      filePath: "C:\\Exports\\still.png",
      fileName: "still.png",
    }),
    startVideoExport: vi.fn().mockResolvedValue({
      status: "started",
      details: {
        jobId: "exp_job_1",
        warnings: [{ code: "MASK_CPU", message: "Mask fallback used CPU." }],
      },
    }),
    getExportProgress: vi.fn().mockResolvedValue({
      progress: 100,
      stage: "completed",
      savedPath: "C:\\Exports\\final.mp4",
    }),
    cancelExport: vi.fn().mockResolvedValue({ success: true }),
    exportTimelineZip: vi.fn().mockResolvedValue({
      success: true,
      zipName: "demo.zip",
      zipPath: "C:\\Exports\\demo.zip",
    }),
    exportBenchmark10s: vi.fn().mockResolvedValue({
      success: true,
      outputPath: "C:\\Exports\\bench.mp4",
      message: "Benchmark complete",
    }),
    startVideoReverse: vi.fn().mockResolvedValue({
      success: true,
      jobId: "rev_job_1",
      reversedUrl: "/projects/proj_player_1/media/clip1_rev.mp4",
      duration: 6,
    }),
    getReverseProgress: vi.fn().mockResolvedValue({
      progress: 100,
      stage: "completed",
    }),
    cancelVideoReverse: vi.fn().mockResolvedValue({ success: true, killed: 1 }),
    revealInFolder: vi.fn().mockResolvedValue({ success: true }),
    checkUniqueExportName: vi.fn().mockResolvedValue({ exists: false }),
    ...overrides,
  } as unknown as ApiClient;
}

describe("Phase 5.9: EditorPlayer, WebGL2 Compositor, Interactive Stage & Functional Modals", () => {
  let container: HTMLDivElement;
  let root: Root;
  let cspViolations: string[];
  let onCspViolation: (e: Event) => void;

  beforeEach(() => {
    cspViolations = [];
    onCspViolation = (e: Event) => {
      const ev = e as SecurityPolicyViolationEvent;
      cspViolations.push(`${ev.violatedDirective}:${ev.blockedURI}`);
    };
    document.addEventListener("securitypolicyviolation", onCspViolation);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    editorStore.loadProject(makeProject());
    vi.useFakeTimers();
  });

  afterEach(async () => {
    document.removeEventListener("securitypolicyviolation", onCspViolation);
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("syncs dual video slots to playheadSec, mediaOffset, and mutedTracks", async () => {
    const api = makeMockApi();
    await act(async () => {
      editorStore.applyCommand(() => ({ playheadSec: 3 }));
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    const slotA = container.querySelector<HTMLVideoElement>('[data-testid="player-video-slot-a"]')!;
    const slotB = container.querySelector<HTMLVideoElement>('[data-testid="player-video-slot-b"]')!;
    expect(slotA).not.toBeNull();
    expect(slotB).not.toBeNull();
    expect(slotA.src).toContain("/projects/proj_player_1/media/clip1.mp4");
    expect(slotB.src).toContain("/projects/proj_player_1/media/clip2.mp4");
    expect(slotA.currentTime).toBeCloseTo(5, 1); // mediaOffset(2) + playhead(3)
    expect(slotA.muted).toBe(false);
    expect(slotB.muted).toBe(true); // track 1 is in mutedTracks
    expect(cspViolations).toEqual([]);
  });

  it("provides 24 curated transitions, 9 mask shapes, 10 aspect ratios, and WebGL2 fallback on context loss", () => {
    expect(CURATED_TRANSITIONS).toHaveLength(24);
    expect(MASK_SHAPES).toHaveLength(9);
    expect(ASPECT_RATIO_PRESETS).toHaveLength(10);
    expect(resolveAspectRatioDimensions("9:16", 1920, 1080).ratio).toBeLessThan(1);

    const canvas = document.createElement("canvas");
    const tr = new GLTransitionCompositor(canvas);
    const fx = new VideoEffectCompositor(canvas);
    // Headless jsdom has no WebGL2 -> automatic 2D/CSS fallback
    expect(tr.isUsingFallback()).toBe(true);
    expect(fx.isUsingFallback()).toBe(true);

    canvas.dispatchEvent(new Event("webglcontextlost"));
    expect(tr.isUsingFallback()).toBe(true);
    const res = tr.renderTransition(null, null, "fade", 0.5, 320, 180);
    expect(["2d", "css"]).toContain(res.backend);

    tr.dispose();
    fx.dispose();
  });

  it("captures composite still frame synchronously without relying on preserveDrawingBuffer", () => {
    const dataUrl = captureCompositeFrame({
      width: 640,
      height: 360,
      overlayClips: makeProject().overlayClips,
      playheadSec: 1,
      includeOverlays: true,
    });
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("coalesces interactive stage drag transforms into a single undoable transaction with snap guides & inline text edit", async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    const textClipEl = container.querySelector<HTMLElement>('[data-testid="stage-clip-t_1"]')!;
    expect(textClipEl).not.toBeNull();
    expect(container.querySelector('[data-testid="stage-mask-t_1"]')?.getAttribute("data-mask-shape")).toBe("circle");

    const undoBefore = editorStore.getState().undoStack.length;
    await act(async () => {
      textClipEl.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 100, clientY: 100 }));
      window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: 150, clientY: 120 }));
      window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: 180, clientY: 140 }));
      window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    });

    expect(editorStore.getState().undoStack.length).toBe(undoBefore + 1);
    await act(async () => {
      editorStore.undo();
    });
    const reverted = editorStore.getState().overlayClips.find((c) => c.id === "t_1");
    expect(reverted?.positionX).toBe(10);

    // Inline text double-click edit
    await act(async () => {
      textClipEl.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
    });
    const textarea = container.querySelector<HTMLTextAreaElement>('[data-testid="stage-inline-text-input"]')!;
    expect(textarea).not.toBeNull();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
      setter?.call(textarea, "Updated Title");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
      textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(editorStore.getState().overlayClips.find((c) => c.id === "t_1")?.textContent).toBe("Updated Title");
  });

  it("wires ExportStillFrameModal, ExportModalShell (warnings, showItemInFolder, zip, benchmark), CropModal, and ReverseModal", async () => {
    vi.stubGlobal(
      "Image",
      class MockImage {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        naturalWidth = 1920;
        naturalHeight = 1080;
        width = 1920;
        height = 1080;
        set src(_value: string) {
          queueMicrotask(() => this.onload?.());
        }
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((kind: string) =>
      kind === "2d"
        ? ({
            fillStyle: "",
            fillRect: vi.fn(),
            drawImage: vi.fn(),
            clearRect: vi.fn(),
            save: vi.fn(),
            restore: vi.fn(),
            translate: vi.fn(),
            rotate: vi.fn(),
            scale: vi.fn(),
            fillText: vi.fn(),
          } as unknown as CanvasRenderingContext2D)
        : null) as typeof HTMLCanvasElement.prototype.getContext);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
    );

    const api = makeMockApi();
    await act(async () => {
      editorStore.applyCommand(() => ({ selectedClipIds: ["v_1"] }));
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    // ExportModalShell is conditionally mounted (not in DOM initially)
    expect(document.body.querySelector('[data-testid="export-start-btn"]')).toBeNull();

    // 1. ExportStillFrameModal (opened via Player overflow menu)
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="player-overflow-menu-btn"]')!.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="player-capture-still-btn"]')!.click();
    });
    expect(document.body.querySelector('[data-testid="still-frame-modal-dialog"]')).not.toBeNull();
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('[data-testid="still-export-btn"]')!.click();
    });
    expect(api.exportStillFrame).toHaveBeenCalledTimes(1);
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('[data-testid="still-frame-modal-close"]')?.click();
    });

    // 2. ExportModalShell: start video export -> poll progress -> warnings + showItemInFolder + benchmark
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-export-btn"]')!.click();
      await vi.dynamicImportSettled();
    });
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('[data-testid="export-start-btn"]')!.click();
    });
    expect(api.startVideoExport).toHaveBeenCalledTimes(1);
    await act(async () => {
      vi.advanceTimersByTime(300);
      await Promise.resolve();
    });
    expect(api.getExportProgress).toHaveBeenCalledWith("exp_job_1");
    expect(document.body.querySelector('[data-testid="export-warning-MASK_CPU"]')).not.toBeNull();
    expect(document.body.querySelector('[data-testid="export-show-in-folder-btn"]')).not.toBeNull();

    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('[data-testid="export-benchmark-btn"]')!.click();
    });
    expect(api.exportBenchmark10s).toHaveBeenCalledTimes(1);
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('[data-testid="export-close-btn"]')?.click();
    });

    // 3. CropModal
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-tool-crop"]')!.click();
    });
    expect(document.body.querySelector('[data-testid="crop-modal-dialog"]')).not.toBeNull();
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('[data-testid="crop-apply"]')!.click();
    });
    expect(editorStore.getState().overlayClips.find((c) => c.id === "v_1")?.cropEnabled).toBe(true);

    // 4. ReverseModal -> swaps reversedUrl & clamps duration/keyframes
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="timeline-tool-reverse"]')!.click();
    });
    expect(api.startVideoReverse).toHaveBeenCalledTimes(1);
    await act(async () => {
      vi.advanceTimersByTime(600);
      await Promise.resolve();
    });
    expect(api.getReverseProgress).toHaveBeenCalledWith("rev_job_1", expect.any(AbortSignal));
    const reversedClip = editorStore.getState().overlayClips.find((c) => c.id === "v_1");
    expect(reversedClip?.url).toBe("/projects/proj_player_1/media/clip1_rev.mp4");
    expect(reversedClip?.duration).toBe(6);
    expect(reversedClip?.keyframes?.[1]?.time).toBe(6);
    expect(cspViolations).toEqual([]);
  });

  it("enforces static @font-face rules, i18n parity, zero localStorage, and zero hardcoded UI strings", () => {
    expect(Object.keys(editorEn).sort()).toEqual(Object.keys(editorVi).sort());

    const playerDir = path.resolve(__dirname, "../../src/renderer/src/features/editor/player");
    const css = readFileSync(path.join(playerDir, "player.css"), "utf8");
    const fontFaceMatches = css.match(/@font-face\s*\{/g) ?? [];
    expect(fontFaceMatches).toHaveLength(18);
    expect(css).not.toContain("!important");

    for (const file of readdirSync(playerDir)) {
      if (!file.endsWith(".ts") && !file.endsWith(".tsx")) continue;
      const source = readFileSync(path.join(playerDir, file), "utf8");
      expect(source).not.toContain("localStorage");
      expect(source).not.toContain("<style");
      expect(findHardcodedUiStrings(`src/renderer/src/features/editor/player/${file}`, source)).toEqual([]);
    }
  });

  it("prefers ready proxyUrl for video playback when proxy playback is enabled", () => {
    editorStore.loadProject(
      makeProject({
        id: "proj_proxy_play",
        name: "Proxy Play",
        timelines: [],
        mediaAssets: [
          {
            id: "asset_v1",
            type: "video",
            url: "/projects/proj_proxy_play/videos/orig.mp4",
            proxyUrl: "/projects/proj_proxy_play/cache/proxies/asset_v1_proxy720p.mp4",
            proxyStatus: "ready",
          },
        ],
        overlayClips: [
          {
            id: "clip_v1",
            type: "video",
            assetId: "asset_v1",
            url: "/projects/proj_proxy_play/videos/orig.mp4",
            duration: 5,
            timelineStart: 0,
          },
        ],
      }),
    );
    editorStore.setProxyEnabled(true);

    const container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root!.render(<EditorPlayer locale="en" previewAsset={null} />);
    });

    const video = container.querySelector<HTMLVideoElement>('[data-testid="player-video-slot-a"]');
    expect(video?.getAttribute("src")).toBe(
      "/projects/proj_proxy_play/cache/proxies/asset_v1_proxy720p.mp4",
    );

    act(() => {
      editorStore.setProxyEnabled(false);
    });
    expect(video?.getAttribute("src")).toBe("/projects/proj_proxy_play/videos/orig.mp4");
    editorStore.setProxyEnabled(true);
  });

  it("auto-exits asset preview mode when adding media to timeline, selecting a clip, or scrubbing playhead", async () => {
    const api = makeMockApi();
    await act(async () => {
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    const previewBtn = container.querySelector<HTMLButtonElement>('[data-testid="mediabin-preview-asset_v1"]')!;
    expect(previewBtn).not.toBeNull();

    // 1. Add MediaAsset to timeline clears previewAsset
    await act(async () => {
      previewBtn.click();
    });
    expect(container.querySelector('[data-testid="editor-player-status"]')?.textContent).toContain("clip1.mp4");

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="mediabin-add-asset_v1"]')!.click();
    });
    expect(container.querySelector('[data-testid="editor-player-status"]')?.textContent).toBe("Player");

    // 2. Selecting a timeline clip clears previewAsset
    await act(async () => {
      previewBtn.click();
    });
    expect(container.querySelector('[data-testid="editor-player-status"]')?.textContent).toContain("clip1.mp4");

    await act(async () => {
      editorStore.applyCommand(() => ({ selectedClipIds: ["v_1"] }));
    });
    expect(container.querySelector('[data-testid="editor-player-status"]')?.textContent).toBe("Player");

    // 3. Scrubbing playhead clears previewAsset
    await act(async () => {
      previewBtn.click();
    });
    expect(container.querySelector('[data-testid="editor-player-status"]')?.textContent).toContain("clip1.mp4");

    await act(async () => {
      editorStore.applyCommand(() => ({ playheadSec: 4 }));
    });
    expect(container.querySelector('[data-testid="editor-player-status"]')?.textContent).toBe("Player");
  });

  it("renders SMPTE HH:MM:SS:FF timecode, 4 corner scale handles, and canonical uniformScale percentage transform", async () => {
    const api = makeMockApi();
    await act(async () => {
      editorStore.applyCommand(() => ({ playheadSec: 3.5, selectedClipIds: ["t_1"] }));
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    expect(container.querySelector('[data-testid="player-timecode"]')?.textContent).toBe(
      "00:00:03:15 / 00:00:15:00",
    );
    expect(container.querySelector('[data-testid="player-aspect-select"]')?.textContent).toContain("Ratio");

    expect(container.querySelector('[data-testid="stage-scale-handle-nw"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="stage-scale-handle-ne"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="stage-scale-handle-sw"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="stage-scale-handle"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="stage-rotate-handle"]')).not.toBeNull();

    // Uniform scale: uses evaluated.scale (150 -> 1.5) instead of multiplying scale * scaleX
    await act(async () => {
      editorStore.applyCommand((curr) => ({
        overlayClips: curr.overlayClips.map((c) =>
          c.id === "t_1" ? { ...c, scale: 150, scaleX: 200, scaleY: 50, uniformScale: true, opacity: 80 } : c,
        ),
      }));
    });
    const stageBox = container.querySelector<HTMLElement>('[data-testid="stage-clip-t_1"]')!;
    expect(stageBox.style.transform).toMatch(/scale\(1\.5(?:,\s*1\.5)?\)/);
    expect(Number(stageBox.style.opacity)).toBeCloseTo(0.8, 2);

    // Drag SE scale handle commits a single undoable percentage transform
    const undoBefore = editorStore.getState().undoStack.length;
    const seHandle = container.querySelector<HTMLElement>('[data-testid="stage-scale-handle"]')!;
    await act(async () => {
      seHandle.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: 100, clientY: 100 }));
      window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, clientX: 140, clientY: 120 }));
      window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    });
    expect(editorStore.getState().undoStack.length).toBe(undoBefore + 1);
    const scaled = editorStore.getState().overlayClips.find((c) => c.id === "t_1");
    expect(scaled?.scale).toBeGreaterThan(150);
  });

  it("skips unsafe external sticker URLs before assigning Image.src during video export", async () => {
    const assignedSrcs: string[] = [];
    vi.stubGlobal(
      "Image",
      class MockImage {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(value: string) {
          assignedSrcs.push(value);
          queueMicrotask(() => this.onload?.());
        }
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      clearRect: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => {
      cb(new Blob(["png"], { type: "image/png" }));
    });

    const stickerCacheCheck = vi.fn().mockResolvedValue({
      hit: false,
      cacheKey: "abcdef012345",
      isVideo: false,
    });
    const stickerUpload = vi.fn().mockResolvedValue({
      path: "C:\\cache\\stickers\\abcdef012345.png",
      isVideo: false,
    });
    const api = makeMockApi({ stickerCacheCheck, stickerUpload });

    editorStore.loadProject(
      makeProject({
        overlayClips: [
          {
            id: "stk_evil_https",
            stickerId: "evil1",
            type: "sticker",
            url: "https://evil.example/x.png",
            timelineStart: 0,
            startTime: 0,
            duration: 4,
            endTime: 4,
            trackIndex: 2,
          },
          {
            id: "stk_evil_proto",
            stickerId: "evil2",
            type: "sticker",
            url: "//evil.example/x.png",
            timelineStart: 0,
            startTime: 0,
            duration: 4,
            endTime: 4,
            trackIndex: 2,
          },
          {
            id: "stk_safe",
            stickerId: "safe1",
            type: "sticker",
            url: "/public/stickers/emoji/cat.png",
            timelineStart: 0,
            startTime: 0,
            duration: 4,
            endTime: 4,
            trackIndex: 2,
          },
        ],
        timelines: [],
      }),
    );

    await act(async () => {
      root.render(<EditorWorkspace api={api} locale="en" />);
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="editor-export-btn"]')!.click();
      await vi.dynamicImportSettled();
    });
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('[data-testid="export-start-btn"]')!.click();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(assignedSrcs).toEqual(["/public/stickers/emoji/cat.png"]);
    expect(stickerUpload).toHaveBeenCalledTimes(1);
    expect(api.startVideoExport).toHaveBeenCalledTimes(1);
  });

  it("applies canonical 100-based transform and opacity to the active timeline video element, not previewAsset", () => {
    editorStore.loadProject(
      makeProject({
        id: "proj_vid_xf",
        name: "Video Transform",
        timelines: [],
        mediaAssets: [
          {
            id: "asset_v1",
            type: "video",
            url: "/projects/proj_vid_xf/videos/clip1.mp4",
            name: "clip1.mp4",
            duration: 10,
          },
        ],
        overlayClips: [
          {
            id: "clip_v1",
            type: "video",
            assetId: "asset_v1",
            url: "/projects/proj_vid_xf/videos/clip1.mp4",
            timelineStart: 0,
            duration: 10,
            positionX: 12,
            positionY: -8,
            scale: 150,
            scaleX: 200,
            scaleY: 50,
            uniformScale: true,
            rotate: 15,
            opacity: 80,
          },
        ],
      }),
    );

    act(() => {
      root.render(<EditorPlayer locale="en" previewAsset={null} />);
    });
    const slotA = container.querySelector<HTMLVideoElement>('[data-testid="player-video-slot-a"]')!;
    expect(slotA.style.transform).toMatch(/^translate\(12%, -8%\) scale\(1\.5(?:,\s*1\.5)?\) rotate\(15deg\)$/);
    expect(Number(slotA.style.opacity)).toBeCloseTo(0.8, 2);

    act(() => {
      editorStore.applyCommand((curr) => ({
        overlayClips: curr.overlayClips.map((c) =>
          c.id === "clip_v1" ? { ...c, uniformScale: false } : c,
        ),
      }));
    });
    expect(slotA.style.transform).toBe("translate(12%, -8%) scale(2, 0.5) rotate(15deg)");

    act(() => {
      root.render(
        <EditorPlayer
          locale="en"
          previewAsset={{
            id: "asset_v1",
            type: "video",
            url: "/projects/proj_vid_xf/videos/clip1.mp4",
            name: "clip1.mp4",
          }}
        />,
      );
    });
    expect(slotA.style.transform).toBe("");
    expect(slotA.style.opacity).toBe("");
  });
});
