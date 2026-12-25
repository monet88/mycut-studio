import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Project } from "../../src/shared/contracts/domain/project";
import {
  createInitialProjectsState,
  createProjectsStore,
  generateDefaultProjectName,
  projectsReducer,
  selectVisibleProjects,
  useVisibleProjects,
} from "../../src/renderer/src/state/projects";
import { getLocale, t } from "../../src/renderer/src/i18n";
import {
  createInitialSettingsAuthState,
  settingsAuthReducer,
  settingsAuthStore,
} from "../../src/renderer/src/state/settings";
import { createStore } from "../../src/renderer/src/state/store";
import {
  createInitialUiState,
  modalStackReducer,
  type DashboardTab,
  type ModalDescriptor,
} from "../../src/renderer/src/state/ui";
import { createEditorStore } from "../../src/renderer/src/features/editor/editorStore";

function makeProject(overrides: Partial<Project> & { id: string; name: string }): Project {
  return {
    duration: 0,
    orientation: "horizontal",
    resolution: "1080p",
    exportOptions: {
      resolution: "1080p",
      orientation: "horizontal",
      format: "mp4",
      fps: 30,
      aspectRatio: "Original",
    },
    segments: [],
    overlayClips: [],
    audioName: "",
    audioDuration: 0,
    customApiKey: "",
    ...overrides,
  };
}

describe("Projects pure reducers and selectors", () => {
  const sampleProjects: Project[] = [
    makeProject({
      id: "cc_b",
      name: "Beta Clip",
      duration: 12,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-05T00:00:00.000Z",
    }),
    makeProject({
      id: "cc_a",
      name: "alpha intro",
      duration: 45,
      createdAt: "2026-01-02T00:00:00.000Z",
      lastOpenedAt: "2026-01-10T00:00:00.000Z",
      updatedAt: "not-a-date",
    }),
    makeProject({
      id: "cc_c",
      name: "Gamma Reel",
      duration: 5,
      createdAt: "2026-01-03T00:00:00.000Z",
    }),
  ];

  it("filters case-insensitively and sorts across all 4 modes", () => {
    expect(selectVisibleProjects(sampleProjects, "ALPHA", "modified_desc").map((p) => p.id)).toEqual([
      "cc_a",
    ]);
    expect(selectVisibleProjects(sampleProjects, "", "modified_desc").map((p) => p.id)).toEqual([
      "cc_a",
      "cc_b",
      "cc_c",
    ]);
    expect(selectVisibleProjects(sampleProjects, "", "modified_asc").map((p) => p.id)).toEqual([
      "cc_c",
      "cc_b",
      "cc_a",
    ]);
    expect(selectVisibleProjects(sampleProjects, "", "name_asc").map((p) => p.id)).toEqual([
      "cc_a",
      "cc_b",
      "cc_c",
    ]);
    expect(selectVisibleProjects(sampleProjects, "", "duration_desc").map((p) => p.id)).toEqual([
      "cc_a",
      "cc_b",
      "cc_c",
    ]);
  });

  it("handles toggle, range, selectAll, clear, and prune selection without touching localStorage", () => {
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");
    const visibleIds = ["cc_a", "cc_b", "cc_c"];

    let state = createInitialProjectsState(sampleProjects);
    state = projectsReducer(state, { type: "set_view_mode", viewMode: "list" });
    expect(state.viewMode).toBe("list");
    expect(setItemSpy).not.toHaveBeenCalled();

    state = projectsReducer(state, { type: "select_toggle", id: "cc_a", index: 0 });
    expect(state.selectedIds).toEqual(["cc_a"]);
    expect(state.anchorIndex).toBe(0);

    state = projectsReducer(state, { type: "select_range", index: 2, visibleIds });
    expect(state.selectedIds).toEqual(["cc_a", "cc_b", "cc_c"]);

    // Reverse range selection from anchor 2 back to 1
    state = projectsReducer(state, { type: "select_toggle", id: "cc_c", index: 2 });
    state = projectsReducer(state, { type: "select_range", index: 1, visibleIds });
    expect(state.selectedIds).toEqual(["cc_b", "cc_c"]);

    state = projectsReducer(state, { type: "select_all", visibleIds });
    expect(state.selectedIds).toEqual(["cc_a", "cc_b", "cc_c"]);

    state = projectsReducer(state, { type: "set_projects", projects: [sampleProjects[1]!] });
    expect(state.selectedIds).toEqual(["cc_a"]);

    state = projectsReducer(state, { type: "select_clear" });
    expect(state.selectedIds).toEqual([]);
    expect(state.anchorIndex).toBeNull();
    setItemSpy.mockRestore();
  });

  it("resets anchorIndex when search, sort, upsert, removal, or project reorder invalidates indices", () => {
    const withAnchor = () =>
      projectsReducer(createInitialProjectsState(sampleProjects), {
        type: "select_toggle",
        id: "cc_b",
        index: 1,
      });

    expect(
      projectsReducer(withAnchor(), { type: "set_search_query", query: "beta" }).anchorIndex,
    ).toBeNull();
    expect(
      projectsReducer(withAnchor(), { type: "set_sort_by", sortBy: "name_asc" }).anchorIndex,
    ).toBeNull();
    expect(
      projectsReducer(withAnchor(), {
        type: "upsert_project",
        project: makeProject({ id: "cc_d", name: "Delta" }),
      }).anchorIndex,
    ).toBeNull();
    expect(
      projectsReducer(withAnchor(), { type: "remove_projects", ids: ["cc_c"] }).anchorIndex,
    ).toBeNull();
    expect(
      projectsReducer(withAnchor(), { type: "remove_projects", ids: ["missing"] }).anchorIndex,
    ).toBe(1);
    expect(
      projectsReducer(withAnchor(), {
        type: "set_projects",
        projects: [sampleProjects[1]!, sampleProjects[0]!, sampleProjects[2]!],
      }).anchorIndex,
    ).toBeNull();
    expect(
      projectsReducer(withAnchor(), { type: "set_projects", projects: [...sampleProjects] })
        .anchorIndex,
    ).toBe(1);
  });

  it("generates MMDD default project names and increments (1), (2), ... on collisions", () => {
    const date = new Date(2026, 11, 23); // Dec 23
    expect(generateDefaultProjectName([], date)).toBe("1223");
    expect(generateDefaultProjectName(["1223"], date)).toBe("1223 (1)");
    expect(generateDefaultProjectName(["1223", "1223 (1)"], date)).toBe("1223 (2)");
    expect(generateDefaultProjectName([" 1223 ", "1223 (2)"], date)).toBe("1223 (1)");
  });
});

describe("Modal stack reducer and settings/auth reducer", () => {
  afterEach(() => {
    delete window.__CATCUT_BOOT_PREFS__;
    settingsAuthStore.dispatch({ type: "set_language", language: "en" });
  });

  it("syncs settingsAuthStore language transitions into active i18n locale", () => {
    expect(getLocale()).toBe("en");
    settingsAuthStore.dispatch({ type: "set_language", language: "vi" });
    expect(getLocale()).toBe("vi");
    expect(t("projects.selectedCount", { count: 2 })).toBe("Đã chọn 2");

    settingsAuthStore.dispatch({ type: "hydrate_prefs", prefs: { language: "en" } });
    expect(getLocale()).toBe("en");
    expect(t("projects.selectedCount", { count: 2 })).toBe("2 selected");
  });

  it("supports push, replace, pop, closeByType, and clear lifecycle", () => {
    const createModal: ModalDescriptor = { type: "create_project", mode: "create" };
    const renameModal: ModalDescriptor = { type: "rename_project", projectId: "cc_1", currentName: "Demo" };
    const legalModal: ModalDescriptor = { type: "legal", tab: "privacy" };

    let ui = createInitialUiState();
    ui = modalStackReducer(ui, { type: "push", modal: createModal });
    ui = modalStackReducer(ui, { type: "push", modal: renameModal });
    expect(ui.modals).toEqual([createModal, renameModal]);

    ui = modalStackReducer(ui, { type: "replace", modal: legalModal });
    expect(ui.modals).toEqual([createModal, legalModal]);

    ui = modalStackReducer(ui, { type: "close_by_type", modalType: "create_project" });
    expect(ui.modals).toEqual([legalModal]);

    ui = modalStackReducer(ui, { type: "push", modal: { type: "settings" } });
    ui = modalStackReducer(ui, { type: "pop" });
    expect(ui.modals).toEqual([legalModal]);

    // Pushing an existing modal type deduplicates and promotes the latest descriptor to top
    const termsModal: ModalDescriptor = { type: "legal", tab: "terms" };
    ui = modalStackReducer(ui, { type: "push", modal: createModal });
    ui = modalStackReducer(ui, { type: "push", modal: termsModal });
    expect(ui.modals).toEqual([createModal, termsModal]);

    ui = modalStackReducer(ui, { type: "clear" });
    expect(ui.modals).toEqual([]);
  });

  it("tracks activeTab without localStorage, preserves it across modal transitions, and supports settings section", () => {
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");
    const getItemSpy = vi.spyOn(Storage.prototype, "getItem");

    let ui = createInitialUiState();
    expect(ui.activeTab).toBe("video_home");

    const nextTabs: DashboardTab[] = ["tts", "clone_voices", "footage_finder", "video_home"];
    for (const tab of nextTabs) {
      ui = modalStackReducer(ui, { type: "set_active_tab", tab });
      expect(ui.activeTab).toBe(tab);
    }

    ui = modalStackReducer(ui, { type: "set_active_tab", tab: "tts" });
    const voiceSettings: ModalDescriptor = { type: "settings", section: "voice" };
    ui = modalStackReducer(ui, { type: "push", modal: voiceSettings });
    expect(ui.modals).toEqual([voiceSettings]);
    expect(ui.activeTab).toBe("tts");

    ui = modalStackReducer(ui, { type: "replace", modal: { type: "feedback" } });
    expect(ui.activeTab).toBe("tts");
    ui = modalStackReducer(ui, { type: "close_by_type", modalType: "feedback" });
    expect(ui.activeTab).toBe("tts");
    ui = modalStackReducer(ui, { type: "push", modal: voiceSettings });
    ui = modalStackReducer(ui, { type: "pop" });
    expect(ui.activeTab).toBe("tts");
    ui = modalStackReducer(ui, { type: "clear" });
    expect(ui.activeTab).toBe("tts");

    expect(setItemSpy).not.toHaveBeenCalled();
    expect(getItemSpy).not.toHaveBeenCalled();
    setItemSpy.mockRestore();
    getItemSpy.mockRestore();
  });

  it("hydrates settings from __CATCUT_BOOT_PREFS__ and tracks auth transitions", () => {
    window.__CATCUT_BOOT_PREFS__ = {
      language: "vi",
      defaultFrameRate: 60,
      defaultImageDuration: 99,
      totalRamGb: 16,
      isLowRamDevice: false,
    };

    let state = createInitialSettingsAuthState();
    expect(state.language).toBe("vi");
    expect(state.defaultFrameRate).toBe(60);
    expect(state.defaultImageDuration).toBe(30);
    expect(state.hydrated).toBe(true);
    expect(state.authStatus).toBe("loading");

    state = settingsAuthReducer(state, { type: "set_auth_status", status: "unconfigured" });
    expect(state.authStatus).toBe("unconfigured");
    expect(state.authUser).toBeNull();

    state = settingsAuthReducer(state, {
      type: "set_auth_session",
      configured: true,
      authenticated: true,
      user: {
        id: "u1",
        email: "dev@example.com",
        fullName: "Dev",
        provider: "google",
        lastSignInAt: "2026-12-23T00:00:00.000Z",
      },
    });
    expect(state.authStatus).toBe("signed_in");
    expect(state.authUser?.id).toBe("u1");

    state = settingsAuthReducer(state, {
      type: "set_auth_session",
      configured: true,
      authenticated: false,
      user: null,
    });
    expect(state.authStatus).toBe("signed_out");
    expect(state.authUser).toBeNull();
  });
});

describe("useSyncExternalStore store factory", () => {
  let root: Root | null = null;

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
  });

  it("re-renders subscribed components when store state updates", () => {
    const store = createStore({ count: 0 });
    function Counter() {
      const count = store.useStore((s) => s.count);
      return <span data-testid="count">{count}</span>;
    }

    const container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root!.render(<Counter />);
    });
    expect(container.textContent).toBe("0");

    act(() => {
      store.setState((prev) => ({ count: prev.count + 1 }));
    });
    expect(container.textContent).toBe("1");

    const projStore = createProjectsStore();
    expect(projStore.getState().sortBy).toBe("modified_desc");
    projStore.dispatch({ type: "set_search_query", query: "reel" });
    expect(projStore.getState().searchQuery).toBe("reel");
    container.remove();
  });

  it("renders useVisibleProjects with stable memoized output without looping", () => {
    const projStore = createProjectsStore([
      makeProject({ id: "cc_1", name: "Alpha", duration: 10 }),
      makeProject({ id: "cc_2", name: "Beta", duration: 30 }),
    ]);
    let renderCount = 0;

    function ProjectNames() {
      renderCount += 1;
      const visible = useVisibleProjects(projStore);
      return <span>{visible.map((p) => p.id).join(",")}</span>;
    }

    const container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root!.render(<ProjectNames />);
    });
    expect(container.textContent).toBe("cc_1,cc_2");
    expect(renderCount).toBeLessThanOrEqual(2);

    act(() => {
      projStore.dispatch({ type: "set_sort_by", sortBy: "duration_desc" });
    });
    expect(container.textContent).toBe("cc_2,cc_1");

    act(() => {
      projStore.dispatch({ type: "set_search_query", query: "alpha" });
    });
    expect(container.textContent).toBe("cc_1");
    container.remove();
  });

  it("patchMediaAssetProxyStatuses updates mediaAssets and overlayClips without dirtying undoStack or triggering autosave", () => {
    vi.useFakeTimers();
    try {
      const saveProject = vi.fn().mockResolvedValue({ success: true });
      const edStore = createEditorStore({
        api: { saveProject } as unknown as NonNullable<
          Parameters<typeof createEditorStore>[0]
        >["api"],
        autosaveDebounceMs: 200,
      });
      edStore.loadProject(
        makeProject({
          id: "cc_proxy",
          name: "Proxy Test",
          mediaAssets: [
            {
              id: "asset_1",
              type: "video",
              url: "/projects/cc_proxy/videos/clip.mp4",
              proxyStatus: "generating",
            },
          ],
          overlayClips: [
            {
              id: "clip_1",
              type: "video",
              assetId: "asset_1",
              url: "/projects/cc_proxy/videos/clip.mp4",
              duration: 4,
              timelineStart: 0,
            },
          ],
        }),
      );
      expect(edStore.getState().revision).toBe(0);
      expect(edStore.getState().undoStack).toHaveLength(0);

      edStore.patchMediaAssetProxyStatuses([
        {
          id: "asset_1",
          proxyStatus: "ready",
          proxyUrl: "/projects/cc_proxy/cache/proxies/asset_1_proxy720p.mp4",
        },
      ]);

      const state = edStore.getState();
      expect(state.project?.mediaAssets?.[0]?.proxyStatus).toBe("ready");
      expect(state.project?.mediaAssets?.[0]?.proxyUrl).toBe(
        "/projects/cc_proxy/cache/proxies/asset_1_proxy720p.mp4",
      );
      expect(state.overlayClips[0]?.proxyStatus).toBe("ready");
      expect(state.overlayClips[0]?.proxyUrl).toBe(
        "/projects/cc_proxy/cache/proxies/asset_1_proxy720p.mp4",
      );
      expect(state.revision).toBe(0);
      expect(state.undoStack).toHaveLength(0);

      vi.advanceTimersByTime(500);
      expect(saveProject).not.toHaveBeenCalled();

      edStore.setProxyEnabled(false);
      expect(edStore.getState().isProxyEnabled).toBe(false);
      expect(edStore.getState().revision).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
