// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Project } from "../../src/shared/contracts/domain/project";
import { createApiClient, type ApiClient } from "../../src/renderer/src/api/client";
import { AppShell } from "../../src/renderer/src/components/AppShell";
import { BatchDeleteModal } from "../../src/renderer/src/components/BatchDeleteModal";
import { CreateProjectModal } from "../../src/renderer/src/components/CreateProjectModal";
import { DeleteProjectModal } from "../../src/renderer/src/components/DeleteProjectModal";
import { ProjectsSection } from "../../src/renderer/src/components/ProjectsSection";
import { RenameProjectModal } from "../../src/renderer/src/components/RenameProjectModal";
import { projectsStore } from "../../src/renderer/src/state/projects";
import { settingsAuthStore } from "../../src/renderer/src/state/settings";
import { uiStore } from "../../src/renderer/src/state/ui";

function makeProject(overrides: Partial<Project> & Pick<Project, "id" | "name">): Project {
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
    updatedAt: "2026-12-20T10:00:00.000Z",
    createdAt: "2026-12-19T10:00:00.000Z",
    ...overrides,
  };
}

function createMockApi(overrides?: Partial<ApiClient>): ApiClient {
  return {
    listProjects: vi.fn(async () => ({ projects: [] })),
    getProject: vi.fn(),
    createProject: vi.fn(),
    saveProject: vi.fn(),
    deleteProject: vi.fn(),
    duplicateProject: vi.fn(),
    touchOpenProject: vi.fn(async () => ({ success: true as const, lastOpenedAt: "2026-12-23T00:00:00.000Z" })),
    getProjectCacheInfo: vi.fn(async () => ({ bytes: 0, formattedSize: "0 B" })),
    clearProjectCache: vi.fn(async () => ({ success: true as const, freedBytes: 0, freedFormatted: "0 B" })),
    importProjectZip: vi.fn(),
    getSettings: vi.fn(),
    saveSettings: vi.fn(),
    getAuthSession: vi.fn(async () => ({ configured: false, authenticated: false, user: null })),
    startGoogleAuth: vi.fn(),
    signOut: vi.fn(),
    submitFeedback: vi.fn(),
    getNotifications: vi.fn(async () => ({ source: "fallback", updatedAt: null, items: [], readIds: [] })),
    markNotificationsRead: vi.fn(),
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
      machineCode: "1234",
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
    getUpdateManifest: vi.fn(),
    ...overrides,
  } as unknown as ApiClient;
}

function setInputValue(el: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

function getCardTitles(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll<HTMLElement>('[data-testid^="project-card-title-"]')).map(
    (el) => el.textContent ?? "",
  );
}

describe("Projects workspace (Phase 3.4)", () => {
  let root: Root | null = null;
  let container: HTMLDivElement;

  beforeEach(() => {
    document.body.innerHTML = '<div id="root"></div>';
    container = document.getElementById("root") as HTMLDivElement;
    delete window.__catcutBootProjectsPromise;
    delete window.__CATCUT_BOOT_PREFS__;
    settingsAuthStore.dispatch({
      type: "hydrate_prefs",
      prefs: {
        language: "en",
        defaultFrameRate: 30,
        defaultImageDuration: 5,
        totalRamGb: 16,
        isLowRamDevice: false,
      },
    });
    uiStore.dispatch({ type: "clear" });
    projectsStore.dispatch({ type: "set_projects", projects: [] });
    projectsStore.dispatch({ type: "set_loading", loading: false });
    projectsStore.dispatch({ type: "set_error", error: null });
    projectsStore.dispatch({ type: "set_search_query", query: "" });
    projectsStore.dispatch({ type: "set_sort_by", sortBy: "modified_desc" });
    projectsStore.dispatch({ type: "set_view_mode", viewMode: "grid" });
    projectsStore.dispatch({ type: "select_clear" });
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    delete window.__catcutBootProjectsPromise;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("consumes valid window.__catcutBootProjectsPromise once (even in StrictMode) and clears it", async () => {
    const prefetched = makeProject({ id: "cc_1", name: "Prefetched Alpha" });
    window.__catcutBootProjectsPromise = Promise.resolve({ projects: [prefetched] });
    const listProjects = vi.fn(async () => ({ projects: [] }));
    const api = createMockApi({ listProjects });

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <StrictMode>
          <ProjectsSection api={api} locale="en" onNavigateProject={vi.fn()} />
        </StrictMode>,
      );
    });

    expect(window.__catcutBootProjectsPromise).toBeUndefined();
    expect(listProjects).not.toHaveBeenCalled();
    expect(getCardTitles(container)).toEqual(["Prefetched Alpha"]);
  });

  it("falls back to api.listProjects() when boot prefetch is invalid or rejected", async () => {
    const fallbackProject = makeProject({ id: "cc_2", name: "Fallback Beta" });
    const listProjects = vi.fn(async () => ({ projects: [fallbackProject] }));
    const api = createMockApi({ listProjects });

    // Case 1: invalid schema
    window.__catcutBootProjectsPromise = Promise.resolve({ bad: true });
    root = createRoot(container);
    await act(async () => {
      root!.render(<ProjectsSection api={api} locale="en" onNavigateProject={vi.fn()} />);
    });
    expect(window.__catcutBootProjectsPromise).toBeUndefined();
    expect(listProjects).toHaveBeenCalledTimes(1);
    expect(getCardTitles(container)).toEqual(["Fallback Beta"]);

    act(() => {
      root!.unmount();
    });

    // Case 2: rejected promise
    listProjects.mockClear();
    window.__catcutBootProjectsPromise = Promise.reject(new Error("boom"));
    root = createRoot(container);
    await act(async () => {
      root!.render(<ProjectsSection api={api} locale="en" onNavigateProject={vi.fn()} />);
    });
    expect(window.__catcutBootProjectsPromise).toBeUndefined();
    expect(listProjects).toHaveBeenCalledTimes(1);
    expect(getCardTitles(container)).toEqual(["Fallback Beta"]);
  });

  it("pre-decodes only safe local cover thumbnails capped by isLowRamDevice (12 low-RAM / 40 normal)", async () => {
    const decodedUrls: string[] = [];
    const OriginalImage = globalThis.Image;
    class MockImage {
      decoding = "";
      private _src = "";
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      get src() {
        return this._src;
      }
      set src(val: string) {
        this._src = val;
        decodedUrls.push(val);
      }
      decode() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal("Image", MockImage as unknown as typeof Image);

    try {
      const manyProjects = Array.from({ length: 50 }, (_, idx) =>
        makeProject({
          id: `cc_${idx}`,
          name: `Proj ${idx}`,
          updatedAt: new Date(Date.UTC(2026, 11, 20, 12, 0, 50 - idx)).toISOString(),
          thumbnailUrl:
            idx === 0
              ? "https://evil.example/cover.jpg"
              : idx === 1
                ? "//evil.example/cover2.jpg"
                : `/projects/cc_${idx}/thumbnails/project_cover.jpg`,
        }),
      );
      const api = createMockApi({ listProjects: vi.fn(async () => ({ projects: manyProjects })) });

      // Low RAM device -> cap 12, skipping external URLs
      settingsAuthStore.dispatch({ type: "hydrate_prefs", prefs: { isLowRamDevice: true } });
      root = createRoot(container);
      await act(async () => {
        root!.render(<ProjectsSection api={api} locale="en" onNavigateProject={vi.fn()} />);
      });
      expect(decodedUrls).toHaveLength(12);
      expect(decodedUrls.every((url) => url.startsWith("/projects/"))).toBe(true);
      expect(container.querySelector('img[src*="evil.example"]')).toBeNull();

      act(() => {
        root!.unmount();
      });

      // Normal RAM device -> cap 40, skipping external URLs
      decodedUrls.length = 0;
      settingsAuthStore.dispatch({ type: "hydrate_prefs", prefs: { isLowRamDevice: false } });
      root = createRoot(container);
      await act(async () => {
        root!.render(<ProjectsSection api={api} locale="en" onNavigateProject={vi.fn()} />);
      });
      expect(decodedUrls).toHaveLength(40);
      expect(decodedUrls.every((url) => url.startsWith("/projects/"))).toBe(true);
    } finally {
      vi.stubGlobal("Image", OriginalImage);
    }
  });

  it("renders loading, empty (with Create CTA), API error + Retry, and search no-results states", async () => {
    let resolveInitial!: (value: { projects: Project[] }) => void;
    const listProjects = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<{ projects: Project[] }>((resolve) => {
            resolveInitial = resolve;
          }),
      )
      .mockRejectedValueOnce(new Error("Backend down"))
      .mockResolvedValueOnce({
        projects: [makeProject({ id: "cc_ok", name: "Recovered Project" })],
      });
    const api = createMockApi({ listProjects });

    root = createRoot(container);
    await act(async () => {
      root!.render(<ProjectsSection api={api} locale="en" onNavigateProject={vi.fn()} />);
    });
    expect(container.querySelector('[data-testid="projects-loading"]')).not.toBeNull();

    // Empty state + Create CTA pushes create_project modal
    await act(async () => {
      resolveInitial({ projects: [] });
    });
    expect(container.querySelector('[data-testid="projects-empty"]')).not.toBeNull();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="projects-empty-create"]')!.click();
    });
    expect(uiStore.getState().modals).toEqual([{ type: "create_project" }]);
    uiStore.dispatch({ type: "clear" });

    // API error -> Retry
    act(() => {
      root!.unmount();
    });
    root = createRoot(container);
    await act(async () => {
      root!.render(<ProjectsSection api={api} locale="en" onNavigateProject={vi.fn()} />);
    });
    expect(container.querySelector('[data-testid="projects-error"]')?.textContent).toContain("Backend down");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="projects-retry"]')!.click();
    });
    expect(getCardTitles(container)).toEqual(["Recovered Project"]);

    // Search no-results -> Clear search
    const searchInput = container.querySelector<HTMLInputElement>('[data-testid="projects-search"]')!;
    await act(async () => {
      setInputValue(searchInput, "zzzzz");
    });
    expect(container.querySelector('[data-testid="projects-no-results"]')).not.toBeNull();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="projects-clear-search"]')!.click();
    });
    expect(getCardTitles(container)).toEqual(["Recovered Project"]);
  });

  it("supports search, all 4 sort modes, and Grid/List toggle without touching localStorage", async () => {
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem");
    const projects = [
      makeProject({
        id: "cc_a",
        name: "Charlie",
        duration: 200,
        updatedAt: "2026-12-20T10:00:00.000Z",
      }),
      makeProject({
        id: "cc_b",
        name: "Alpha",
        duration: 120,
        updatedAt: "2026-12-18T10:00:00.000Z",
      }),
      makeProject({
        id: "cc_c",
        name: "Bravo",
        duration: 45,
        updatedAt: "2026-12-22T10:00:00.000Z",
        lastOpenedAt: "2026-12-23T08:00:00.000Z",
      }),
    ];
    const api = createMockApi({ listProjects: vi.fn(async () => ({ projects })) });

    root = createRoot(container);
    await act(async () => {
      root!.render(<ProjectsSection api={api} locale="en" onNavigateProject={vi.fn()} />);
    });

    // modified_desc default
    expect(getCardTitles(container)).toEqual(["Bravo", "Charlie", "Alpha"]);

    const sortSelect = container.querySelector<HTMLSelectElement>('[data-testid="projects-sort"]')!;
    const setSort = async (value: string) => {
      await act(async () => {
        sortSelect.value = value;
        sortSelect.dispatchEvent(new Event("change", { bubbles: true }));
      });
    };

    await setSort("modified_asc");
    expect(getCardTitles(container)).toEqual(["Alpha", "Charlie", "Bravo"]);

    await setSort("name_asc");
    expect(getCardTitles(container)).toEqual(["Alpha", "Bravo", "Charlie"]);

    await setSort("duration_desc");
    expect(getCardTitles(container)).toEqual(["Charlie", "Alpha", "Bravo"]);

    // Search filters case-insensitively
    const searchInput = container.querySelector<HTMLInputElement>('[data-testid="projects-search"]')!;
    await act(async () => {
      setInputValue(searchInput, "bra");
    });
    expect(getCardTitles(container)).toEqual(["Bravo"]);
    await act(async () => {
      setInputValue(searchInput, "");
    });

    // Grid / List toggle stays in memory only
    const listContainer = () => container.querySelector('[data-testid="projects-collection"]')!;
    expect(listContainer().getAttribute("data-view-mode")).toBe("grid");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="projects-view-list"]')!.click();
    });
    expect(listContainer().getAttribute("data-view-mode")).toBe("list");
    expect(projectsStore.getState().viewMode).toBe("list");
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="projects-view-grid"]')!.click();
    });
    expect(listContainer().getAttribute("data-view-mode")).toBe("grid");
    expect(setItemSpy).not.toHaveBeenCalled();
  });

  it("supports multi-select (Ctrl/Cmd+Click, Shift+Click, Ctrl/Cmd+A, Escape) and guards editable/modal focus", async () => {
    const projects = [
      makeProject({ id: "cc_1", name: "One", updatedAt: "2026-12-23T10:00:00.000Z" }),
      makeProject({ id: "cc_2", name: "Two", updatedAt: "2026-12-22T10:00:00.000Z" }),
      makeProject({ id: "cc_3", name: "Three", updatedAt: "2026-12-21T10:00:00.000Z" }),
    ];
    const onNavigateProject = vi.fn();
    const api = createMockApi({ listProjects: vi.fn(async () => ({ projects })) });

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <ProjectsSection api={api} locale="en" onNavigateProject={onNavigateProject} />,
      );
    });

    // Ctrl+Click toggles without opening
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="project-card-open-cc_1"]')!
        .dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
    });
    expect(onNavigateProject).not.toHaveBeenCalled();
    expect(projectsStore.getState().selectedIds).toEqual(["cc_1"]);
    expect(container.querySelector('[data-testid="projects-selection-toolbar"]')?.textContent).toContain(
      "1 selected",
    );

    // Shift+Click selects range cc_1..cc_3 without opening
    await act(async () => {
      container
        .querySelector<HTMLButtonElement>('[data-testid="project-card-open-cc_3"]')!
        .dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true }));
    });
    expect(onNavigateProject).not.toHaveBeenCalled();
    expect(projectsStore.getState().selectedIds).toEqual(["cc_1", "cc_2", "cc_3"]);

    // Escape clears selection when no modal is open
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(projectsStore.getState().selectedIds).toEqual([]);

    // Ctrl+A selects all visible projects
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "a", ctrlKey: true, bubbles: true }));
    });
    expect(projectsStore.getState().selectedIds).toEqual(["cc_1", "cc_2", "cc_3"]);

    // Clear button clears selection
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="projects-selection-clear"]')!.click();
    });
    expect(projectsStore.getState().selectedIds).toEqual([]);

    // Guard: Ctrl+A and Escape do NOT fire inside <input>
    const searchInput = container.querySelector<HTMLInputElement>('[data-testid="projects-search"]')!;
    searchInput.focus();
    await act(async () => {
      searchInput.dispatchEvent(
        new KeyboardEvent("keydown", { key: "a", ctrlKey: true, bubbles: true }),
      );
    });
    expect(projectsStore.getState().selectedIds).toEqual([]);

    // Select one, then verify Escape inside <input> does NOT clear selection
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-card-select-cc_2"]')!.click();
    });
    expect(projectsStore.getState().selectedIds).toEqual(["cc_2"]);
    searchInput.focus();
    await act(async () => {
      searchInput.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(projectsStore.getState().selectedIds).toEqual(["cc_2"]);

    // Guard: Ctrl+A and Escape do NOT fire when a modal is open
    searchInput.blur();
    await act(async () => {
      uiStore.dispatch({ type: "push", modal: { type: "create_project" } });
    });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "a", metaKey: true, bubbles: true }));
    });
    expect(projectsStore.getState().selectedIds).toEqual(["cc_2"]);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(projectsStore.getState().selectedIds).toEqual(["cc_2"]);
    uiStore.dispatch({ type: "clear" });

    // Batch Delete button pushes batch_delete_projects modal with selectedIds
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="projects-batch-delete"]')!.click();
    });
    expect(uiStore.getState().modals).toEqual([
      { type: "batch_delete_projects", projectIds: ["cc_2"] },
    ]);
  });

  it("opens unclipped card context menu outside thumbnail container, runs cache/duplicate/rename/delete/open actions, and closes on Escape or outside click", async () => {
    const original = makeProject({
      id: "cc_1",
      name: "Demo Video",
      updatedAt: "2026-12-23T10:00:00.000Z",
    });
    const duplicated = makeProject({
      id: "cc_1_copy",
      name: "Demo Video (Copy)",
      updatedAt: "2026-12-23T11:00:00.000Z",
    });
    const touchOpenProject = vi.fn(async () => ({
      success: true as const,
      lastOpenedAt: "2026-12-23T12:00:00.000Z",
    }));
    const getProjectCacheInfo = vi.fn(async () => ({ bytes: 2048, formattedSize: "2 KB" }));
    const clearProjectCache = vi.fn(async () => ({
      success: true as const,
      freedBytes: 2048,
      freedFormatted: "2 KB",
    }));
    const duplicateProject = vi.fn(async () => ({ success: true as const, project: duplicated }));
    const onNavigateProject = vi.fn();
    const api = createMockApi({
      listProjects: vi.fn(async () => ({ projects: [original] })),
      touchOpenProject,
      getProjectCacheInfo,
      clearProjectCache,
      duplicateProject,
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <ProjectsSection api={api} locale="en" onNavigateProject={onNavigateProject} />,
      );
    });

    const thumbWrap = container.querySelector('[data-testid="project-card-thumb-cc_1"]')!;
    const menuTrigger = container.querySelector<HTMLButtonElement>(
      '[data-testid="project-card-menu-trigger-cc_1"]',
    )!;
    await act(async () => {
      menuTrigger.click();
    });

    const menu = container.querySelector('[data-testid="project-card-menu-cc_1"]')!;
    expect(menu).not.toBeNull();
    expect(thumbWrap.contains(menu)).toBe(false);
    expect(getProjectCacheInfo).toHaveBeenCalledWith("cc_1", expect.any(AbortSignal));
    expect(menu.textContent).toContain("2 KB");

    // Clear cache displays freed size feedback
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-menu-clear-cache-cc_1"]')!.click();
    });
    expect(clearProjectCache).toHaveBeenCalledWith("cc_1");
    expect(container.querySelector('[data-testid="projects-feedback"]')?.textContent).toContain("2 KB");

    // Re-open menu and verify Escape closes menu WITHOUT clearing selection
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-card-select-cc_1"]')!.click();
      menuTrigger.click();
    });
    expect(container.querySelector('[data-testid="project-card-menu-cc_1"]')).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(container.querySelector('[data-testid="project-card-menu-cc_1"]')).toBeNull();
    expect(projectsStore.getState().selectedIds).toEqual(["cc_1"]);

    // Outside click closes menu
    await act(async () => {
      menuTrigger.click();
    });
    expect(container.querySelector('[data-testid="project-card-menu-cc_1"]')).not.toBeNull();
    await act(async () => {
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(container.querySelector('[data-testid="project-card-menu-cc_1"]')).toBeNull();

    // Duplicate action upserts new project
    await act(async () => {
      menuTrigger.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-menu-duplicate-cc_1"]')!.click();
    });
    expect(duplicateProject).toHaveBeenCalledWith("cc_1");
    expect(getCardTitles(container)).toContain("Demo Video (Copy)");

    // Rename action opens rename_project modal
    await act(async () => {
      menuTrigger.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-menu-rename-cc_1"]')!.click();
    });
    expect(uiStore.getState().modals).toEqual([
      { type: "rename_project", projectId: "cc_1", currentName: "Demo Video" },
    ]);
    uiStore.dispatch({ type: "clear" });

    // Delete action opens delete_project modal
    await act(async () => {
      menuTrigger.click();
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-menu-delete-cc_1"]')!.click();
    });
    expect(uiStore.getState().modals).toEqual([
      { type: "delete_project", projectId: "cc_1", projectName: "Demo Video" },
    ]);
    uiStore.dispatch({ type: "clear" });

    // Plain click on card open button calls touch-open and navigates
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-card-open-cc_1"]')!.click();
    });
    expect(touchOpenProject).toHaveBeenCalledWith("cc_1");
    expect(onNavigateProject).toHaveBeenCalledWith("cc_1");
  });

  it("CreateProjectModal auto-generates MMDD / (1) names, keeps modal open on error, upserts and navigates on success", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 12, 0, 0));

    const existing = makeProject({ id: "cc_old", name: "1223" });
    const created = makeProject({ id: "cc_new", name: "1223 (1)" });
    projectsStore.dispatch({ type: "set_projects", projects: [existing] });

    const createProject = vi
      .fn()
      .mockRejectedValueOnce(new Error("Disk full"))
      .mockResolvedValueOnce({ success: true as const, project: created });
    const listProjects = vi.fn(async () => ({ projects: [existing] }));
    const onClose = vi.fn();
    const onNavigateProject = vi.fn();
    const api = createMockApi({ createProject, listProjects });

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <CreateProjectModal
          api={api}
          locale="en"
          onClose={onClose}
          onNavigateProject={onNavigateProject}
        />,
      );
    });

    const input = container.querySelector<HTMLInputElement>('[data-testid="create-project-name"]')!;
    expect(input.value).toBe("1223 (1)");

    // First submit fails -> modal stays open and displays error
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="create-project-submit"]')!.click();
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="create-project-error"]')?.textContent).toContain(
      "Disk full",
    );

    // Clearing the input falls back to auto-generated MMDD / (1) name and succeeds -> upserts and navigates
    await act(async () => {
      setInputValue(input, "   ");
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="create-project-submit"]')!.click();
    });
    expect(createProject).toHaveBeenLastCalledWith({ name: "1223 (1)" });
    expect(projectsStore.getState().projects.map((p) => p.id)).toContain("cc_new");
    expect(onClose).not.toHaveBeenCalled();
    expect(onNavigateProject).toHaveBeenCalledWith("cc_new");
    expect(
      container.querySelector<HTMLButtonElement>('[data-testid="create-project-submit"]')!.disabled,
    ).toBe(true);
  });

  it("CreateProjectModal Import ZIP tab sends raw binary body with URI-encoded headers, guards double-submit, and surfaces errors", async () => {
    const imported = makeProject({ id: "cc_zip", name: "Dự án ZIP" });
    let resolveFirst!: (res: Response) => void;
    const fetchMock = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<Response>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            projectId: imported.id,
            projectName: imported.name,
            project: imported,
            totalClips: 2,
            importedMediaCount: 1,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    const realApi = createApiClient(fetchMock as unknown as typeof globalThis.fetch);
    const api = {
      ...realApi,
      listProjects: vi.fn(async () => ({ projects: [] })),
    } as ApiClient;

    const onClose = vi.fn();
    const onNavigateProject = vi.fn();

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <CreateProjectModal
          api={api}
          locale="en"
          initialMode="import"
          onClose={onClose}
          onNavigateProject={onNavigateProject}
        />,
      );
    });

    const importTab = container.querySelector<HTMLButtonElement>('[data-testid="create-tab-import"]')!;
    expect(importTab.getAttribute("aria-selected")).toBe("true");

    const fileInput = container.querySelector<HTMLInputElement>('[data-testid="import-zip-file"]')!;
    const zipFile = new File([new Uint8Array([80, 75, 3, 4, 1, 2, 3, 4, 5, 6])], "bản nháp.zip", {
      type: "application/zip",
    });
    Object.defineProperty(fileInput, "files", { value: [zipFile], configurable: true });
    await act(async () => {
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const nameInput = container.querySelector<HTMLInputElement>('[data-testid="import-zip-name"]')!;
    await act(async () => {
      setInputValue(nameInput, "Dự án ZIP");
    });

    // Double-submit while first request is pending -> only 1 fetch call
    const submitBtn = container.querySelector<HTMLButtonElement>('[data-testid="import-zip-submit"]')!;
    await act(async () => {
      submitBtn.click();
      submitBtn.click();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/projects/import-zip");
    expect(init.method).toBe("POST");
    expect(init.body).toBe(zipFile);
    const headers = init.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/zip");
    expect(headers["x-project-name"]).toBe(encodeURIComponent("Dự án ZIP"));
    expect(headers["x-file-name"]).toBe(encodeURIComponent("bản nháp.zip"));

    // Resolve first call as error -> modal stays open and shows error
    await act(async () => {
      resolveFirst(
        new Response(JSON.stringify({ error: "Corrupt ZIP archive" }), {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }),
      );
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="import-zip-error"]')?.textContent).toContain(
      "Corrupt ZIP archive",
    );

    // Retry succeeds -> upserts, closes, navigates
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="import-zip-submit"]')!.click();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(projectsStore.getState().projects.map((p) => p.id)).toContain("cc_zip");
    expect(onClose).not.toHaveBeenCalled();
    expect(onNavigateProject).toHaveBeenCalledWith("cc_zip");
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("RenameProjectModal verifies existence via GET and saves only { name: trimmed }", async () => {
    const fullProject = makeProject({
      id: "cc_ren",
      name: "Old Name",
      duration: 42,
      segments: [{ id: "seg_1", type: "video", duration: 42, startTime: 0, endTime: 42 }],
      overlayClips: [{ id: "ov_1", type: "text", duration: 5, startTime: 1, endTime: 6 }],
      mediaAssets: [{ id: "asset_1", type: "video", url: "/projects/cc_ren/videos/a.mp4" }],
      timelines: [{ id: "tl_1", name: "Main", segments: [{ id: "seg_1" }], overlayClips: [] }],
    });
    const renamedProject = { ...fullProject, name: "New Name" };
    projectsStore.dispatch({ type: "set_projects", projects: [fullProject] });

    const getProject = vi.fn(async () => ({ project: fullProject }));
    const saveProject = vi.fn(async () => ({ success: true as const, project: renamedProject }));
    const onClose = vi.fn();
    const api = createMockApi({ getProject, saveProject });

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <RenameProjectModal
          api={api}
          locale="en"
          projectId="cc_ren"
          currentName="Old Name"
          onClose={onClose}
        />,
      );
    });

    expect(getProject).toHaveBeenCalledWith("cc_ren", expect.any(AbortSignal));
    const input = container.querySelector<HTMLInputElement>('[data-testid="rename-project-name"]')!;
    expect(input.value).toBe("Old Name");

    // Empty trimmed name rejected
    await act(async () => {
      setInputValue(input, "   ");
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="rename-project-submit"]')!.click();
    });
    expect(saveProject).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="rename-project-error"]')).not.toBeNull();

    // Valid name patches name ONLY so concurrent edits are never overwritten
    await act(async () => {
      setInputValue(input, "  New Name  ");
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="rename-project-submit"]')!.click();
    });
    expect(saveProject).toHaveBeenCalledWith("cc_ren", { name: "New Name" });
    expect(projectsStore.getState().projects[0]?.name).toBe("New Name");
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("DeleteProjectModal removes project on confirm and stays open on error", async () => {
    const p1 = makeProject({ id: "cc_del", name: "Delete Me" });
    projectsStore.dispatch({ type: "set_projects", projects: [p1] });
    const deleteProject = vi
      .fn()
      .mockRejectedValueOnce(new Error("Locked file"))
      .mockResolvedValueOnce({ success: true as const });
    const onClose = vi.fn();
    const api = createMockApi({ deleteProject });

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <DeleteProjectModal
          api={api}
          locale="en"
          projectId="cc_del"
          projectName="Delete Me"
          onClose={onClose}
        />,
      );
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="delete-project-confirm"]')!.click();
    });
    expect(onClose).not.toHaveBeenCalled();
    expect(projectsStore.getState().projects.map((p) => p.id)).toEqual(["cc_del"]);
    expect(container.querySelector('[data-testid="delete-project-error"]')?.textContent).toContain(
      "Locked file",
    );

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="delete-project-confirm"]')!.click();
    });
    expect(projectsStore.getState().projects).toEqual([]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("BatchDeleteModal handles partial failure by removing only succeeded IDs and keeping failed IDs in store", async () => {
    const p1 = makeProject({ id: "cc_1", name: "Keep Or Delete 1" });
    const p2 = makeProject({ id: "cc_2", name: "Fails Delete 2" });
    const p3 = makeProject({ id: "cc_3", name: "Deletes 3" });
    projectsStore.dispatch({ type: "set_projects", projects: [p1, p2, p3] });
    projectsStore.dispatch({ type: "select_all", visibleIds: ["cc_1", "cc_2", "cc_3"] });

    const deleteProject = vi.fn(async (id: string) => {
      if (id === "cc_2") throw new Error("Permission denied");
      return { success: true as const };
    });
    const onClose = vi.fn();
    const api = createMockApi({ deleteProject });

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <BatchDeleteModal
          api={api}
          locale="en"
          projectIds={["cc_1", "cc_2", "cc_3"]}
          onClose={onClose}
        />,
      );
    });

    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="batch-delete-confirm"]')!.click();
    });
    expect(deleteProject).toHaveBeenCalledTimes(3);
    expect(projectsStore.getState().projects.map((p) => p.id)).toEqual(["cc_2"]);
    expect(projectsStore.getState().selectedIds).toEqual(["cc_2"]);
    expect(onClose).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="batch-delete-error"]')?.textContent).toContain(
      "Permission denied",
    );

    // Retrying succeeds ONLY for remaining failed ID cc_2
    deleteProject.mockClear();
    deleteProject.mockResolvedValueOnce({ success: true as const });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="batch-delete-confirm"]')!.click();
    });
    expect(deleteProject).toHaveBeenCalledTimes(1);
    expect(deleteProject).toHaveBeenCalledWith("cc_2");
    expect(projectsStore.getState().projects).toEqual([]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("blocks modal Escape/backdrop close during mutations, validates ZIP bounds, preserves tab file input, and aborts import on unmount", async () => {
    let rejectCreate!: (err: Error) => void;
    const createProject = vi.fn(
      () =>
        new Promise<{ success: true; project: Project }>((_, reject) => {
          rejectCreate = reject;
        }),
    );
    let capturedSignal: AbortSignal | undefined;
    const importProjectZip = vi.fn(
      (_body: BodyInit, opts?: { signal?: AbortSignal }) => {
        capturedSignal = opts?.signal;
        return new Promise<never>(() => {});
      },
    );
    const onClose = vi.fn();
    const api = createMockApi({ createProject, importProjectZip });

    root = createRoot(container);
    await act(async () => {
      root!.render(<CreateProjectModal api={api} locale="en" onClose={onClose} />);
    });

    const createPanel = container.querySelector('#create-panel-new')!;
    const importPanel = container.querySelector('#create-panel-import')!;
    expect(createPanel.getAttribute("role")).toBe("tabpanel");
    expect(createPanel.getAttribute("aria-labelledby")).toBe("create-tab-new");
    expect(importPanel.getAttribute("role")).toBe("tabpanel");
    expect(importPanel.getAttribute("aria-labelledby")).toBe("create-tab-import");

    // Block Escape & backdrop while creating
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="create-project-submit"]')!.click();
    });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      container
        .querySelector('[data-testid="create-project-modal-backdrop"]')!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => {
      rejectCreate(new Error("fail"));
    });

    // Switch to Import tab, pick 0-byte file -> rejected, then switch tabs and ensure input DOM persists
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="create-tab-import"]')!.click();
    });
    const fileInput = container.querySelector<HTMLInputElement>('[data-testid="import-zip-file"]')!;
    const emptyZip = new File([], "empty.zip", { type: "application/zip" });
    Object.defineProperty(fileInput, "files", { value: [emptyZip], configurable: true });
    await act(async () => {
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="import-zip-submit"]')!.click();
    });
    expect(importProjectZip).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="import-zip-error"]')?.textContent).toContain("empty");

    // Oversized ZIP (> 2 GiB) rejected
    const hugeZip = { name: "huge.zip", size: 2 * 1024 ** 3 + 1 } as File;
    Object.defineProperty(fileInput, "files", { value: [hugeZip], configurable: true });
    await act(async () => {
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="import-zip-submit"]')!.click();
    });
    expect(importProjectZip).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="import-zip-error"]')?.textContent).toContain("2 GB");

    // Switching tabs keeps the exact file input element mounted
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="create-tab-new"]')!.click();
      container.querySelector<HTMLButtonElement>('[data-testid="create-tab-import"]')!.click();
    });
    expect(container.querySelector('[data-testid="import-zip-file"]')).toBe(fileInput);

    // Valid ZIP passes signal and aborts on unmount
    const validZip = new File([new Uint8Array([1, 2, 3])], "ok.zip", { type: "application/zip" });
    Object.defineProperty(fileInput, "files", { value: [validZip], configurable: true });
    await act(async () => {
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="import-zip-submit"]')!.click();
    });
    expect(capturedSignal?.aborted).toBe(false);
    act(() => {
      root!.unmount();
    });
    expect(capturedSignal?.aborted).toBe(true);
    root = null;

    // DeleteProjectModal & BatchDeleteModal & RenameProjectModal block Escape/backdrop while in flight
    const p1 = makeProject({ id: "cc_g1", name: "Guard 1" });
    projectsStore.dispatch({ type: "set_projects", projects: [p1] });
    const guardClose = vi.fn();
    const pendingDelete = vi.fn(() => new Promise<never>(() => {}));
    const pendingSave = vi.fn(() => new Promise<never>(() => {}));
    const guardApi = createMockApi({
      getProject: vi.fn(async () => ({ project: p1 })),
      saveProject: pendingSave,
      deleteProject: pendingDelete,
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <RenameProjectModal api={guardApi} locale="en" projectId="cc_g1" currentName="Guard 1" onClose={guardClose} />,
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="rename-project-submit"]')!.click();
    });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      container
        .querySelector('[data-testid="rename-project-modal-backdrop"]')!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(guardClose).not.toHaveBeenCalled();

    await act(async () => {
      root!.render(
        <DeleteProjectModal api={guardApi} locale="en" projectId="cc_g1" projectName="Guard 1" onClose={guardClose} />,
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="delete-project-confirm"]')!.click();
    });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(guardClose).not.toHaveBeenCalled();

    await act(async () => {
      root!.render(
        <BatchDeleteModal api={guardApi} locale="en" projectIds={["cc_g1"]} onClose={guardClose} />,
      );
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="batch-delete-confirm"]')!.click();
    });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(guardClose).not.toHaveBeenCalled();
  });

  it("handles open timeout, fast-click A->B race, per-card busy isolation, and same-tick duplicate guard", async () => {
    vi.useFakeTimers();
    const pA = makeProject({ id: "cc_a", name: "Card A", updatedAt: "2026-12-23T10:00:00.000Z" });
    const pB = makeProject({ id: "cc_b", name: "Card B", updatedAt: "2026-12-22T10:00:00.000Z" });
    let resolveOpenA!: () => void;
    let resolveDupA!: (v: { success: true; project: Project }) => void;
    const touchOpenProject = vi.fn((id: string) =>
      id === "cc_a"
        ? new Promise<{ success: true; lastOpenedAt: string }>((resolve) => {
            resolveOpenA = () => resolve({ success: true, lastOpenedAt: "2026-12-23T12:00:00.000Z" });
          })
        : Promise.resolve({ success: true as const, lastOpenedAt: "2026-12-23T12:00:00.000Z" }),
    );
    const duplicateProject = vi.fn(
      () =>
        new Promise<{ success: true; project: Project }>((resolve) => {
          resolveDupA = resolve;
        }),
    );
    const onNavigateProject = vi.fn();
    const api = createMockApi({
      listProjects: vi.fn(async () => ({ projects: [pA, pB] })),
      touchOpenProject,
      duplicateProject,
    });

    root = createRoot(container);
    await act(async () => {
      root!.render(<ProjectsSection api={api} locale="en" onNavigateProject={onNavigateProject} />);
    });

    // Fast click A then B -> only B navigates
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-card-open-cc_a"]')!.click();
      container.querySelector<HTMLButtonElement>('[data-testid="project-card-open-cc_b"]')!.click();
    });
    await act(async () => {
      resolveOpenA();
    });
    expect(onNavigateProject).toHaveBeenCalledTimes(1);
    expect(onNavigateProject).toHaveBeenCalledWith("cc_b");

    // Slow touchOpen times out at 1500ms and still navigates
    onNavigateProject.mockClear();
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-card-open-cc_a"]')!.click();
    });
    expect(onNavigateProject).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(1500);
    });
    expect(onNavigateProject).toHaveBeenCalledWith("cc_a");

    // Same-tick double-click on Duplicate fires once, card B stays enabled
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-card-menu-trigger-cc_a"]')!.click();
    });
    const dupBtn = container.querySelector<HTMLButtonElement>('[data-testid="project-menu-duplicate-cc_a"]')!;
    await act(async () => {
      dupBtn.click();
      dupBtn.click();
    });
    expect(duplicateProject).toHaveBeenCalledTimes(1);
    expect(
      container.querySelector<HTMLButtonElement>('[data-testid="project-card-menu-trigger-cc_a"]')!.disabled,
    ).toBe(true);
    expect(
      container.querySelector<HTMLButtonElement>('[data-testid="project-card-menu-trigger-cc_b"]')!.disabled,
    ).toBe(false);

    await act(async () => {
      resolveDupA({ success: true, project: makeProject({ id: "cc_a_copy", name: "Card A Copy" }) });
    });
    expect(
      container.querySelector<HTMLButtonElement>('[data-testid="project-card-menu-trigger-cc_a"]')!.disabled,
    ).toBe(false);
  });

  it("prunes hidden selection on search, navigates menu with keyboard, flips up, prevents cacheInfo flash, guards shortcuts, and avoids stale boot/list overwrite", async () => {
    const p1 = makeProject({ id: "cc_1", name: "Alpha", updatedAt: "2026-12-23T10:00:00.000Z" });
    const p2 = makeProject({ id: "cc_2", name: "Beta", updatedAt: "2026-12-22T10:00:00.000Z" });
    const getProjectCacheInfo = vi.fn((id: string) =>
      id === "cc_1"
        ? Promise.resolve({ bytes: 1024, formattedSize: "1 KB" })
        : new Promise<{ bytes: number; formattedSize: string }>(() => {}),
    );
    const listProjects = vi.fn(async () => ({ projects: [p1, p2] }));
    const api1 = createMockApi({ listProjects, getProjectCacheInfo });

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <AppShell api={api1}>
          <ProjectsSection api={api1} locale="en" onNavigateProject={vi.fn()} />
        </AppShell>,
      );
    });

    // Search prunes hidden selection so batch delete only includes visible matches
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="project-card-select-cc_1"]')!.click();
      container.querySelector<HTMLButtonElement>('[data-testid="project-card-select-cc_2"]')!.click();
    });
    expect(projectsStore.getState().selectedIds).toEqual(["cc_1", "cc_2"]);
    const searchInput = container.querySelector<HTMLInputElement>('[data-testid="projects-search"]')!;
    await act(async () => {
      setInputValue(searchInput, "beta");
    });
    expect(projectsStore.getState().selectedIds).toEqual(["cc_2"]);
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="projects-batch-delete"]')!.click();
    });
    expect(uiStore.getState().modals).toEqual([{ type: "batch_delete_projects", projectIds: ["cc_2"] }]);
    await act(async () => {
      uiStore.dispatch({ type: "clear" });
      setInputValue(searchInput, "");
    });

    // Header popover Escape closes popover without clearing selection
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="notifications-toggle"]')!.click();
    });
    expect(container.querySelector('[data-testid="notifications-popover"]')).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(container.querySelector('[data-testid="notifications-popover"]')).toBeNull();
    expect(projectsStore.getState().selectedIds).toEqual(["cc_2"]);

    // AltGr+A and Ctrl+Shift+A ignored; bare contenteditable ignored
    await act(async () => {
      projectsStore.dispatch({ type: "select_clear" });
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "a", ctrlKey: true, altKey: true, bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "a", ctrlKey: true, shiftKey: true, bubbles: true }));
    });
    expect(projectsStore.getState().selectedIds).toEqual([]);

    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "");
    editable.tabIndex = 0;
    document.body.appendChild(editable);
    editable.focus();
    await act(async () => {
      editable.dispatchEvent(new KeyboardEvent("keydown", { key: "a", ctrlKey: true, bubbles: true }));
    });
    expect(projectsStore.getState().selectedIds).toEqual([]);
    editable.remove();

    // Menu keyboard nav, flip upward near bottom, and cacheInfo tagged by projectId
    const trigger1 = container.querySelector<HTMLButtonElement>('[data-testid="project-card-menu-trigger-cc_1"]')!;
    const trigger2 = container.querySelector<HTMLButtonElement>('[data-testid="project-card-menu-trigger-cc_2"]')!;
    vi.spyOn(trigger2, "getBoundingClientRect").mockReturnValue({
      bottom: window.innerHeight - 10,
    } as DOMRect);

    await act(async () => {
      trigger1.click();
    });
    const menu1 = container.querySelector('[data-testid="project-card-menu-cc_1"]')!;
    expect(menu1.textContent).toContain("1 KB");
    expect(document.activeElement?.getAttribute("data-testid")).toBe("project-menu-open-cc_1");
    await act(async () => {
      menu1.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    expect(document.activeElement?.getAttribute("data-testid")).toBe("project-menu-rename-cc_1");
    await act(async () => {
      menu1.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    });
    expect(document.activeElement?.getAttribute("data-testid")).toBe("project-menu-delete-cc_1");
    await act(async () => {
      menu1.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    });
    expect(document.activeElement?.getAttribute("data-testid")).toBe("project-menu-open-cc_1");
    await act(async () => {
      menu1.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowUp", bubbles: true }));
    });
    expect(document.activeElement?.getAttribute("data-testid")).toBe("project-menu-delete-cc_1");
    await act(async () => {
      menu1.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
    });
    expect(document.activeElement?.getAttribute("data-testid")).toBe("project-menu-open-cc_1");

    // Switching from card 1 to card 2 flips up and never shows card 1's "1 KB"
    await act(async () => {
      trigger2.click();
    });
    const menu2 = container.querySelector('[data-testid="project-card-menu-cc_2"]')!;
    expect(menu2.classList.contains("project-card-menu-up")).toBe(true);
    expect(menu2.textContent).not.toContain("1 KB");

    // Tab closes menu
    await act(async () => {
      menu2.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    });
    expect(container.querySelector('[data-testid="project-card-menu-cc_2"]')).toBeNull();

    // Boot promise cleared after settle & concurrent upsert_project not overwritten
    act(() => {
      root!.unmount();
    });
    let resolveLateList!: (v: { projects: Project[] }) => void;
    const lateApi = createMockApi({
      listProjects: vi.fn(
        () =>
          new Promise<{ projects: Project[] }>((resolve) => {
            resolveLateList = resolve;
          }),
      ),
    });
    window.__catcutBootProjectsPromise = Promise.resolve({ projects: [p1] });
    root = createRoot(container);
    await act(async () => {
      root!.render(<ProjectsSection api={api1} locale="en" onNavigateProject={vi.fn()} />);
    });
    await act(async () => {
      root!.render(<ProjectsSection api={lateApi} locale="en" onNavigateProject={vi.fn()} />);
    });
    expect(lateApi.listProjects).toHaveBeenCalledTimes(1);
    const createdMidFlight = makeProject({ id: "cc_new", name: "Freshly Created" });
    await act(async () => {
      projectsStore.dispatch({ type: "upsert_project", project: createdMidFlight });
      resolveLateList({ projects: [p2] });
    });
    expect(projectsStore.getState().projects.map((p) => p.id)).toContain("cc_new");

    // AppShell modal entity key remounts modal when uiStore.replace switches projectId
    const renderModal = vi.fn((modal) => (
      <div data-testid="modal-probe">{modal.type === "rename_project" ? modal.projectId : ""}</div>
    ));
    await act(async () => {
      uiStore.dispatch({
        type: "push",
        modal: { type: "rename_project", projectId: "cc_1", currentName: "Alpha" },
      });
      root!.render(<AppShell api={api1} renderModal={renderModal} />);
    });
    const firstProbe = container.querySelector('[data-testid="modal-probe"]');
    await act(async () => {
      uiStore.dispatch({
        type: "replace",
        modal: { type: "rename_project", projectId: "cc_2", currentName: "Beta" },
      });
    });
    const secondProbe = container.querySelector('[data-testid="modal-probe"]');
    expect(secondProbe).not.toBe(firstProbe);
    expect(secondProbe?.textContent).toBe("cc_2");
  });

  it("restores modal close focus to projects-search or projects-empty-create when the trigger is removed", async () => {
    const p1 = makeProject({ id: "cc_1", name: "First", updatedAt: "2026-12-23T10:00:00.000Z" });
    const p2 = makeProject({ id: "cc_2", name: "Second", updatedAt: "2026-12-22T10:00:00.000Z" });
    const api = createMockApi({
      listProjects: vi.fn(async () => ({ projects: [p1, p2] })),
      deleteProject: vi.fn(async () => ({ success: true as const })),
    });
    const renderModal = (modal: ReturnType<typeof uiStore.getState>["modals"][number], close: () => void, isTopmost: boolean) =>
      modal.type === "delete_project" ? (
        <DeleteProjectModal
          api={api}
          locale="en"
          projectId={modal.projectId}
          projectName={modal.projectName}
          isTopmost={isTopmost}
          onClose={close}
        />
      ) : null;

    root = createRoot(container);
    await act(async () => {
      root!.render(
        <AppShell api={api} renderModal={renderModal}>
          <ProjectsSection api={api} locale="en" onNavigateProject={vi.fn()} />
        </AppShell>,
      );
    });

    const trigger1 = container.querySelector<HTMLButtonElement>('[data-testid="project-card-menu-trigger-cc_1"]')!;
    trigger1.focus();
    await act(async () => {
      uiStore.dispatch({ type: "push", modal: { type: "delete_project", projectId: "cc_1", projectName: "First" } });
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="delete-project-confirm"]')!.click();
    });
    expect(document.activeElement).toBe(container.querySelector('[data-testid="projects-search"]'));

    const trigger2 = container.querySelector<HTMLButtonElement>('[data-testid="project-card-menu-trigger-cc_2"]')!;
    trigger2.focus();
    await act(async () => {
      uiStore.dispatch({ type: "push", modal: { type: "delete_project", projectId: "cc_2", projectName: "Second" } });
    });
    await act(async () => {
      container.querySelector<HTMLButtonElement>('[data-testid="delete-project-confirm"]')!.click();
    });
    expect(document.activeElement).toBe(container.querySelector('[data-testid="projects-empty-create"]'));
  });
});
