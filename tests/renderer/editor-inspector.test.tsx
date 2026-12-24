// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ApiClient } from "../../src/renderer/src/api/client";
import { EditorWorkspace } from "../../src/renderer/src/features/editor/EditorWorkspace";
import { editorStore } from "../../src/renderer/src/features/editor/editorStore";
import { BUNDLED_FONT_VARIANTS } from "../../src/renderer/src/features/editor/inspector/keyframeHelpers";
import { MASK_SHAPES } from "../../src/renderer/src/features/editor/player/compositor";
import { editorEn, editorVi } from "../../src/renderer/src/i18n/namespaces/editor";
import {
  evaluateClipAtTime,
  KEYFRAME_NUMERIC_PROPERTIES,
} from "../../src/shared/contracts/domain/keyframe-eval";
import type { Project } from "../../src/shared/contracts/domain/project";
// @ts-expect-error -- check-invariants.mjs is untyped ESM
import { findHardcodedUiStrings } from "../../scripts/check-invariants.mjs";

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: "proj_insp_1",
    name: "Inspector Demo",
    projectDir: "F:/Projects/InspectorDemo",
    duration: 20,
    orientation: "horizontal",
    resolution: "1080p",
    audioName: "",
    audioDuration: 0,
    customApiKey: "",
    exportOptions: {
      resolution: "1080p",
      orientation: "horizontal",
      format: "mp4",
      fps: 30,
      aspectRatio: "16:9",
    },
    mediaAssets: [
      {
        id: "asset_v1",
        type: "video",
        url: "/projects/proj_insp_1/media/clip1.mp4",
        name: "clip1.mp4",
        duration: 15,
      } as Project["mediaAssets"] extends Array<infer T> ? T : never,
      {
        id: "asset_missing",
        type: "video",
        url: "/projects/proj_insp_1/media/missing.mp4",
        isMissing: true,
      } as Project["mediaAssets"] extends Array<infer T> ? T : never,
    ],
    segments: [],
    overlayClips: [
      {
        id: "v_1",
        assetId: "asset_v1",
        type: "video",
        name: "Main Video",
        url: "/projects/proj_insp_1/media/clip1.mp4",
        timelineStart: 0,
        startTime: 0,
        duration: 12,
        endTime: 12,
        trackIndex: 0,
        scale: 100,
        opacity: 100,
        positionX: 0,
        positionY: 0,
      },
      {
        id: "v_missing",
        assetId: "asset_missing",
        type: "video",
        name: "Missing Video",
        timelineStart: 0,
        startTime: 0,
        duration: 4,
      },
      {
        id: "a_1",
        type: "audio",
        name: "BGM",
        timelineStart: 0,
        startTime: 0,
        duration: 10,
        volume: 1,
      },
      {
        id: "t_1",
        type: "text",
        textContent: "Title Text",
        fontFamily: "Montserrat",
        fontWeight: 400,
        fontSize: 48,
        textColor: "#ffffff",
        timelineStart: 0,
        startTime: 0,
        duration: 6,
      },
      {
        id: "c_1",
        type: "text",
        isCaption: true,
        textContent: "Hello world",
        words: [
          { word: "Hello", start: 0, end: 0.5 },
          { word: "world", start: 0.5, end: 1.0 },
        ],
        fontFamily: "Poppins",
        fontWeight: 400,
        textColor: "#ffffff",
        timelineStart: 0,
        startTime: 0,
        duration: 4,
      },
      {
        id: "c_2",
        type: "text",
        isCaption: true,
        textContent: "Second caption",
        words: [{ word: "Second", start: 4, end: 5 }],
        fontFamily: "Poppins",
        fontWeight: 400,
        textColor: "#ffffff",
        timelineStart: 4,
        startTime: 4,
        duration: 4,
      },
      {
        id: "s_1",
        type: "sticker",
        name: "Star Sticker",
        stickerId: "stk_1",
        timelineStart: 0,
        startTime: 0,
        duration: 5,
      },
      {
        id: "f_1",
        type: "filter",
        name: "Warm Filter",
        filterId: "warm",
        timelineStart: 0,
        startTime: 0,
        duration: 5,
      },
      {
        id: "e_1",
        type: "effect",
        name: "Glow Effect",
        effectId: "glow",
        timelineStart: 0,
        startTime: 0,
        duration: 5,
      },
      {
        id: "tr_1",
        type: "transition",
        name: "Fade Transition",
        timelineStart: 0,
        startTime: 0,
        duration: 1,
      },
    ],
    ...overrides,
  };
}

function makeMockApi(): ApiClient {
  return {
    getProject: vi.fn(),
    saveProject: vi.fn().mockResolvedValue({ ok: true }),
    getSettings: vi.fn().mockResolvedValue({ settings: { isProxyEnabled: true } }),
    saveSettings: vi.fn().mockResolvedValue({ ok: true }),
    getProjectCacheInfo: vi.fn().mockResolvedValue({ totalBytes: 0, files: [] }),
    getFontFavorites: vi.fn().mockResolvedValue({ favorites: ["Anton"] }),
    saveFontFavorites: vi.fn().mockResolvedValue({ ok: true, favorites: ["Anton", "Montserrat"] }),
    getCatalogStickers: vi.fn().mockResolvedValue({ items: [] }),
    getCatalogAudio: vi.fn().mockResolvedValue({ items: [] }),
    getCatalogVideoEffects: vi.fn().mockResolvedValue({ items: [] }),
    getCatalogTransitions: vi.fn().mockResolvedValue({ items: [] }),
    getCatalogFilters: vi.fn().mockResolvedValue({ items: [] }),
    getCatalogTextPresets: vi.fn().mockResolvedValue({ items: [] }),
  } as unknown as ApiClient;
}

describe("EditorInspector (Phase 5.10)", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it("shows Project Details on no selection and missing media, toggles proxy, and opens ProjectSettingsModal", async () => {
    const api = makeMockApi();
    editorStore.loadProject(makeProject());

    await act(async () => {
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    expect(container.querySelector('[data-testid="inspector-project-details"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="inspector-project-name"]')?.textContent).toBe("Inspector Demo");
    expect(container.querySelector('[data-testid="inspector-project-path"]')?.textContent).toBe("F:/Projects/InspectorDemo");
    expect(container.querySelector('[data-testid="inspector-project-colorspace"]')?.textContent).toBe("Rec. 709 SDR");

    const proxyToggle = container.querySelector('[data-testid="inspector-proxy-toggle"]') as HTMLInputElement;
    await act(async () => {
      proxyToggle.click();
    });
    expect(api.saveSettings).toHaveBeenCalledWith({ isProxyEnabled: false });

    const openSettingsBtn = container.querySelector('[data-testid="inspector-open-project-settings"]') as HTMLButtonElement;
    await act(async () => {
      openSettingsBtn.click();
    });
    expect(container.querySelector('[data-testid="project-settings-name"]')).not.toBeNull();

    // Missing media clip falls back to Project Details with missing-media warning
    await act(async () => {
      editorStore.applyCommand(() => ({ selectedClipIds: ["v_missing"] }));
    });
    expect(container.querySelector('[data-testid="inspector-missing-media"]')).not.toBeNull();
  });

  it("switches context across Video, Audio, Text, Caption, Sticker, Filter, Effect, Transition with zero Chroma Key or Noise Reduction", async () => {
    const api = makeMockApi();
    editorStore.loadProject(makeProject());

    await act(async () => {
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    const selectAndCheck = async (clipId: string, testId: string) => {
      await act(async () => {
        editorStore.applyCommand(() => ({ selectedClipIds: [clipId] }));
      });
      expect(container.querySelector(`[data-testid="${testId}"]`)).not.toBeNull();
      const inspectorText = container.querySelector('[data-testid="editor-inspector-slot"]')?.textContent ?? "";
      expect(inspectorText).not.toMatch(/chroma\s*key/i);
      expect(inspectorText).not.toMatch(/noise\s*reduction|ducking/i);
    };

    await selectAndCheck("v_1", "inspector-video");
    await act(async () => {
      (container.querySelector('[data-testid="inspector-tab-adjust"]') as HTMLButtonElement).click();
    });
    expect(container.querySelector('[data-testid="inspector-adjust-temp"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="inspector-adjust-clarity"]')).not.toBeNull();

    await selectAndCheck("a_1", "inspector-audio");
    await selectAndCheck("t_1", "inspector-text");
    await selectAndCheck("c_1", "inspector-caption");
    await selectAndCheck("s_1", "inspector-sticker");
    await selectAndCheck("f_1", "inspector-filter");
    await selectAndCheck("e_1", "inspector-effect");
    await selectAndCheck("tr_1", "inspector-transition");
  });

  it("supports 9-shape multi-mask CRUD", async () => {
    const api = makeMockApi();
    editorStore.loadProject(makeProject());

    await act(async () => {
      editorStore.applyCommand(() => ({ selectedClipIds: ["v_1"] }));
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    await act(async () => {
      (container.querySelector('[data-testid="inspector-subtab-mask"]') as HTMLButtonElement).click();
    });

    for (const shape of MASK_SHAPES) {
      expect(container.querySelector(`[data-testid="inspector-mask-shape-${shape}"]`)).not.toBeNull();
    }

    await act(async () => {
      (container.querySelector('[data-testid="inspector-mask-add"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (container.querySelector('[data-testid="inspector-mask-shape-heart"]') as HTMLButtonElement).click();
    });
    await act(async () => {
      (container.querySelector('[data-testid="inspector-mask-add"]') as HTMLButtonElement).click();
    });

    let clip = editorStore.getState().overlayClips.find((c) => c.id === "v_1");
    expect(clip?.masks?.length).toBe(2);
    expect((clip?.masks?.[0] as { shape?: string } | undefined)?.shape).toBe("heart");

    await act(async () => {
      (container.querySelector('[data-testid="inspector-mask-delete-0"]') as HTMLButtonElement).click();
    });
    clip = editorStore.getState().overlayClips.find((c) => c.id === "v_1");
    expect(clip?.masks?.length).toBe(1);
  });

  it("evaluates 42-property keyframes in Inspector and StageOverlay with Undo coalescing", async () => {
    expect(KEYFRAME_NUMERIC_PROPERTIES).toHaveLength(42);
    const api = makeMockApi();
    editorStore.loadProject(makeProject());

    await act(async () => {
      editorStore.applyCommand(() => ({ selectedClipIds: ["v_1"], playheadSec: 0 }));
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    // Add opacity keyframe at t=0 (value 100)
    await act(async () => {
      (container.querySelector('[data-testid="kf-toggle-opacity"]') as HTMLButtonElement).click();
    });

    // Move playhead to t=4 and set opacity to 20 inside a scrub transaction
    await act(async () => {
      editorStore.setState((prev) => ({ ...prev, playheadSec: 4 }));
    });

    const opacitySlider = container.querySelector('[data-testid="inspector-opacity"]') as HTMLInputElement;
    await act(async () => {
      opacitySlider.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });

    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      setter.call(opacitySlider, "60");
      opacitySlider.dispatchEvent(new Event("input", { bubbles: true }));
      opacitySlider.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      setter.call(opacitySlider, "20");
      opacitySlider.dispatchEvent(new Event("input", { bubbles: true }));
      opacitySlider.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      opacitySlider.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
    });

    // Verify interpolation at t=2 in both evaluateClipAtTime and StageOverlay
    await act(async () => {
      editorStore.setState((prev) => ({ ...prev, playheadSec: 2 }));
    });
    const clip = editorStore.getState().overlayClips.find((c) => c.id === "v_1")!;
    expect(evaluateClipAtTime(clip, 2).opacity).toBeCloseTo(60, 2);
    const stageBox = container.querySelector('[data-testid="stage-clip-v_1"]') as HTMLElement;
    expect(Number(stageBox.style.opacity)).toBeCloseTo(0.6, 2);

    // Single undo reverts the coalesced scrub back to before transaction
    await act(async () => {
      editorStore.undo();
    });
    const revertedClip = editorStore.getState().overlayClips.find((c) => c.id === "v_1")!;
    expect(revertedClip.keyframes?.length).toBe(1);
  });

  it("supports 18 bundled font variants, font favorites, and Apply to all main captions", async () => {
    expect(BUNDLED_FONT_VARIANTS).toHaveLength(18);
    const api = makeMockApi();
    editorStore.loadProject(makeProject());

    await act(async () => {
      editorStore.applyCommand(() => ({ selectedClipIds: ["c_1"] }));
      root.render(<EditorWorkspace api={api} locale="en" />);
    });

    // Toggle Apply to all main captions
    await act(async () => {
      (container.querySelector('[data-testid="inspector-captions-apply-all"]') as HTMLInputElement).click();
      (container.querySelector('[data-testid="inspector-tab-text"]') as HTMLButtonElement).click();
    });

    await act(async () => {
      (container.querySelector('[data-testid="inspector-font-favorite-btn"]') as HTMLButtonElement).click();
    });
    expect(api.saveFontFavorites).toHaveBeenCalled();

    await act(async () => {
      (container.querySelector('[data-testid="inspector-text-bold"]') as HTMLButtonElement).click();
    });
    const c1 = editorStore.getState().overlayClips.find((c) => c.id === "c_1");
    const c2 = editorStore.getState().overlayClips.find((c) => c.id === "c_2");
    expect(c1?.fontWeight).toBe(700);
    expect(c2?.fontWeight).toBe(700);
  });

  it("emits zero securitypolicyviolation, maintains en/vi parity, and has zero hardcoded UI strings", async () => {
    const violations: SecurityPolicyViolationEvent[] = [];
    const onViolation = (e: SecurityPolicyViolationEvent) => violations.push(e);
    window.addEventListener("securitypolicyviolation", onViolation);

    const api = makeMockApi();
    editorStore.loadProject(makeProject());
    await act(async () => {
      editorStore.applyCommand(() => ({ selectedClipIds: ["t_1"] }));
      root.render(<EditorWorkspace api={api} locale="vi" />);
    });

    window.removeEventListener("securitypolicyviolation", onViolation);
    expect(violations).toHaveLength(0);

    // Check 18 static @font-face rules in player.css
    const playerCss = readFileSync(
      path.resolve(process.cwd(), "src/renderer/src/features/editor/player/player.css"),
      "utf8",
    );
    expect(playerCss.match(/@font-face/g)?.length).toBe(18);

    // Check en/vi parity
    expect(Object.keys(editorEn).sort()).toEqual(Object.keys(editorVi).sort());

    // Check zero hardcoded UI strings in inspector TSX files
    const inspectorDir = path.resolve(process.cwd(), "src/renderer/src/features/editor/inspector");
    for (const file of readdirSync(inspectorDir)) {
      if (!file.endsWith(".tsx")) continue;
      const src = readFileSync(path.join(inspectorDir, file), "utf8");
      expect(findHardcodedUiStrings(`src/renderer/src/features/editor/inspector/${file}`, src)).toEqual([]);
    }
  });
});
