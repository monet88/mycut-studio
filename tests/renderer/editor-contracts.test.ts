import { describe, expect, it, vi } from "vitest";
import { isEditorV2Request } from "../../src/backend/app/ui-serving";
import { createApiClient, type ApiClient } from "../../src/renderer/src/api/client";
import { createEditorStore, normalizeProjectForEditor, serializeProjectFromEditor } from "../../src/renderer/src/features/editor/editorStore";
import { editorEn, editorVi, tEditor } from "../../src/renderer/src/i18n/namespaces/editor";
import {
  evaluateClipAtTime,
  KEYFRAME_NUMERIC_PROPERTIES,
  OverlayClipSchema,
  ProjectSchema,
} from "../../src/shared/contracts/domain/project";

describe("Editor shared contracts & evaluateClipAtTime", () => {
  it("preserves unknown nested z.looseObject fields across ProjectSchema and TimelineSchema", () => {
    const rawProject = {
      id: "proj_1",
      name: "Test Project",
      activeTimelineId: "tl_2",
      isMagnetic: true,
      isSnapping: false,
      isLinkage: true,
      mutedTracks: [0, "audio_1"],
      customTopField: "keep-me",
      timelines: [
        {
          id: "tl_1",
          name: "Main",
          pinned: true,
          duration: 12,
          markers: [{ id: "m1", time: 2.5, label: "Intro" }],
          tracks: [{ id: "t1", customTrackProp: 42 }],
          clips: [{ id: "c_nested", customNestedProp: "ok" }],
          overlayClips: [
            {
              id: "clip_1",
              type: "video",
              startTime: 1.5,
              duration: 5,
              brightness: 10,
              customClipField: "preserved",
            },
          ],
        },
        {
          id: "tl_2",
          name: "Alt",
          overlayClips: [
            {
              id: "clip_2",
              type: "text",
              timelineStart: 3,
              duration: 2,
              textContent: "Hello",
              textCurve: 15,
              words: [{ word: "Hello", start: 3, end: 3.5, confidence: 0.99 }],
            },
          ],
        },
      ],
    };

    const parsed = ProjectSchema.parse(rawProject);
    expect(parsed.activeTimelineId).toBe("tl_2");
    expect((parsed as Record<string, unknown>).customTopField).toBe("keep-me");
    expect((parsed.timelines?.[0] as Record<string, unknown> | undefined)?.tracks).toEqual([
      { id: "t1", customTrackProp: 42 },
    ]);
    expect(
      (parsed.timelines?.[0]?.overlayClips[0] as Record<string, unknown> | undefined)
        ?.customClipField,
    ).toBe("preserved");
    expect(
      (parsed.timelines?.[1]?.overlayClips[0]?.words?.[0] as Record<string, unknown> | undefined)
        ?.confidence,
    ).toBe(0.99);
  });

  it("uses canonical 100-based percentage defaults for scale/scaleX/scaleY/opacity while keeping linear volume=1", () => {
    const defaults = evaluateClipAtTime(OverlayClipSchema.parse({ id: "def_clip" }), 0);
    expect(defaults.scale).toBe(100);
    expect(defaults.scaleX).toBe(100);
    expect(defaults.scaleY).toBe(100);
    expect(defaults.opacity).toBe(100);
    expect(defaults.volume).toBe(1);
  });

  it("evaluates all 42 numeric properties with linear keyframe interpolation", () => {
    expect(KEYFRAME_NUMERIC_PROPERTIES).toHaveLength(42);
    const clip = OverlayClipSchema.parse({
      id: "kf_clip",
      positionX: 10,
      opacity: 100,
      cropRect: { x: 0.1, y: 0.2, width: 0.8, height: 0.6 },
      keyframes: [
        { time: 1, positionX: 0, opacity: 20, brightness: -20 },
        { time: 3, positionX: 100, opacity: 100, brightness: 20 },
      ],
    });

    const before = evaluateClipAtTime(clip, 0);
    expect(before.positionX).toBe(0);
    expect(before.opacity).toBe(20);
    expect(before.cropX).toBe(0.1);

    const mid = evaluateClipAtTime(clip, 2);
    expect(mid.positionX).toBeCloseTo(50, 5);
    expect(mid.opacity).toBeCloseTo(60, 5);
    expect(mid.brightness).toBeCloseTo(0, 5);

    const after = evaluateClipAtTime(clip, 5);
    expect(after.positionX).toBe(100);
    expect(after.opacity).toBe(100);
    expect(after.brightness).toBe(20);
  });
});

describe("editorStore normalization, transactions, autosave & mergeAddToEditor", () => {
  it("normalizes startTime-only, timelineStart-only, and diverged clips and mirrors on serialize", () => {
    const project = ProjectSchema.parse({
      id: "p1",
      name: "Demo",
      activeTimelineId: "tl_1",
      timelines: [
        {
          id: "tl_1",
          overlayClips: [
            { id: "c_start", startTime: 2, duration: 3 },
            { id: "c_tl", timelineStart: 4, duration: 3 },
            { id: "c_div", timelineStart: 7, startTime: 1, duration: 2 },
          ],
        },
      ],
    });

    const norm = normalizeProjectForEditor(project);
    expect(norm.overlayClips.map((c) => c.timelineStart)).toEqual([2, 4, 7]);
    expect(norm.overlayClips.map((c) => c.startTime)).toEqual([2, 4, 7]);

    const store = createEditorStore({ autosaveDebounceMs: 1000 });
    store.loadProject(project);
    const patch = serializeProjectFromEditor(store.getState());
    expect(patch.overlayClips?.map((c) => [c.timelineStart, c.startTime])).toEqual([
      [2, 2],
      [4, 4],
      [7, 7],
    ]);
    expect(patch.timelines?.[0]?.overlayClips?.length).toBe(3);
    store.dispose();
  });

  it("coalesces begin/commit/abort transactions and tracks allowEmptyTimeline", () => {
    const store = createEditorStore({ autosaveDebounceMs: 1000 });
    store.loadProject(
      ProjectSchema.parse({
        id: "p2",
        name: "Tx",
        overlayClips: [{ id: "c1", timelineStart: 0, duration: 5 }],
      }),
    );

    store.beginTransaction("drag");
    store.applyCommand((s) => ({
      overlayClips: s.overlayClips.map((c) => ({ ...c, timelineStart: 2 })),
    }));
    store.applyCommand((s) => ({
      overlayClips: s.overlayClips.map((c) => ({ ...c, timelineStart: 4 })),
    }));
    expect(store.getState().undoStack).toHaveLength(0);
    store.commitTransaction();
    expect(store.getState().undoStack).toHaveLength(1);
    expect(store.getState().overlayClips[0]?.timelineStart).toBe(4);

    expect(store.undo()).toBe(true);
    expect(store.getState().overlayClips[0]?.timelineStart).toBe(0);
    expect(store.redo()).toBe(true);
    expect(store.getState().overlayClips[0]?.timelineStart).toBe(4);

    // Abort restores pre-transaction snapshot
    store.beginTransaction("abort-me");
    store.applyCommand(() => ({ overlayClips: [] }));
    store.abortTransaction();
    expect(store.getState().overlayClips).toHaveLength(1);

    // Clearing non-empty timeline sets allowEmptyTimeline
    store.applyCommand(() => ({ overlayClips: [] }));
    const serialized = serializeProjectFromEditor(store.getState());
    expect(serialized.allowEmptyTimeline).toBe(true);
    store.dispose();
  });

  it("runs single-flight autosave and flushes before mergeAddToEditor", async () => {
    let resolveFirstSave!: () => void;
    const saveCalls: number[] = [];
    const mockApi = {
      ...createApiClient(),
      saveProject: vi.fn(async (_id: string, patch: { duration?: number }) => {
        saveCalls.push(patch.duration ?? 0);
        if (saveCalls.length === 1) {
          await new Promise<void>((resolve) => {
            resolveFirstSave = resolve;
          });
        }
        return {
          success: true as const,
          project: ProjectSchema.parse({ id: "p3", name: "Saved", duration: patch.duration ?? 0 }),
        };
      }),
      getProject: vi.fn(async () => ({
        project: ProjectSchema.parse({
          id: "p3",
          name: "Saved",
          overlayClips: [{ id: "merged_clip", timelineStart: 5, duration: 2 }],
        }),
      })),
    } as unknown as ApiClient;

    const store = createEditorStore({ api: mockApi, autosaveDebounceMs: 0 });
    store.loadProject(ProjectSchema.parse({ id: "p3", name: "Saved", duration: 1 }));

    store.applyCommand(() => ({ duration: 10 }));
    store.applyCommand(() => ({ duration: 20 }));
    expect(saveCalls).toEqual([10]);

    resolveFirstSave();
    await store.flushAutosave();
    expect(saveCalls).toEqual([10, 20]);

    const addResult = await store.mergeAddToEditor("p3", async () => ({ ok: true }));
    expect(addResult).toEqual({ ok: true });
    expect(store.getState().overlayClips[0]?.id).toBe("merged_clip");
    store.dispose();
  });

  it("ignores AbortError in fetchProject, resets allowEmptyByTimeline on loadProject, suppresses mid-tx autosave, and handles nullable legacy fields", async () => {
    const legacyNullable = ProjectSchema.parse({
      id: "p_null",
      name: "LegacyNull",
      activeTimelineId: null,
      videoFilter: null,
      segments: [{ id: "s1", startTime: 0, duration: 5 }],
      overlayClips: [{ id: "c1", timelineStart: 0, duration: 2, blendMode: null, cropRect: null }],
    });
    expect(legacyNullable.id).toBe("p_null");

    const saveCalls: unknown[] = [];
    const controller = new AbortController();
    const mockApi = {
      ...createApiClient(),
      getProject: vi.fn(async () => {
        controller.abort();
        throw new DOMException("Aborted", "AbortError");
      }),
      saveProject: vi.fn(async (_id: string, patch: unknown) => {
        saveCalls.push(patch);
        return { success: true as const, project: legacyNullable };
      }),
    } as unknown as ApiClient;

    const store = createEditorStore({ api: mockApi, autosaveDebounceMs: 0 });
    store.loadProject(legacyNullable);
    store.applyCommand(() => ({ segments: [], overlayClips: [] }));
    expect(serializeProjectFromEditor(store.getState()).allowEmptyTimeline).toBe(true);

    // Loading a new project resets allowEmptyByTimeline
    store.loadProject(
      ProjectSchema.parse({ id: "p_next", name: "Next", segments: [], overlayClips: [] }),
    );
    expect(serializeProjectFromEditor(store.getState()).allowEmptyTimeline).toBeUndefined();
    saveCalls.length = 0;

    // Suppresses autosave while transaction is active and skips no-op commit
    store.beginTransaction("noop");
    store.commitTransaction();
    expect(store.getState().undoStack).toHaveLength(0);
    expect(saveCalls).toHaveLength(0);

    store.beginTransaction("drag");
    store.applyCommand(() => ({ duration: 99 }));
    expect(saveCalls).toHaveLength(0);
    store.abortTransaction();
    expect(saveCalls).toHaveLength(0);
    expect(store.getState().duration).toBe(0);

    // Aborted fetchProject does not overwrite loadError
    await expect(store.fetchProject("p_next", controller.signal)).rejects.toThrow();
    expect(store.getState().loadError).toBeNull();
    store.dispose();
  });
});

describe("ui-serving & editor i18n parity", () => {
  it("matches /project/:projectId and /project/:projectId/ and excludes ?legacy=1", () => {
    expect(isEditorV2Request({ path: "/project/abc123", query: {} })).toBe(true);
    expect(isEditorV2Request({ path: "/project/abc123/", query: {} })).toBe(true);
    expect(isEditorV2Request({ path: "/project/abc123", query: { legacy: "1" } })).toBe(false);
    expect(isEditorV2Request({ path: "/", query: {} })).toBe(false);
    expect(isEditorV2Request({ path: "/project/abc/extra", query: {} })).toBe(false);
  });

  it("has full en/vi parity for editor i18n", () => {
    expect(Object.keys(editorVi).sort()).toEqual(Object.keys(editorEn).sort());
    expect(tEditor("editor.title", undefined, "vi")).toBe("Trình chỉnh sửa");
    expect(tEditor("editor.shellPlaceholder", { projectId: "p9" }, "en")).toContain("p9");
  });
});
