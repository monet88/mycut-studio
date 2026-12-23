import { useMemo } from "react";
import type { Project } from "../../../shared/contracts/domain/project";
import { createReducerStore } from "./store";

export type ProjectSortBy = "modified_desc" | "modified_asc" | "name_asc" | "duration_desc";
export type ProjectViewMode = "grid" | "list";

export interface ProjectsState {
  projects: Project[];
  loading: boolean;
  error: string | null;
  searchQuery: string;
  sortBy: ProjectSortBy;
  viewMode: ProjectViewMode;
  selectedIds: string[];
  anchorIndex: number | null;
}

export type ProjectsAction =
  | { type: "set_loading"; loading: boolean }
  | { type: "set_error"; error: string | null }
  | { type: "set_projects"; projects: Project[] }
  | { type: "upsert_project"; project: Project }
  | { type: "remove_projects"; ids: string[] }
  | { type: "set_search_query"; query: string }
  | { type: "set_sort_by"; sortBy: ProjectSortBy }
  | { type: "set_view_mode"; viewMode: ProjectViewMode }
  | { type: "select_toggle"; id: string; index: number }
  | { type: "select_range"; index: number; visibleIds: string[] }
  | { type: "select_all"; visibleIds: string[] }
  | { type: "select_clear" };

export function createInitialProjectsState(projects: Project[] = []): ProjectsState {
  return {
    projects,
    loading: false,
    error: null,
    searchQuery: "",
    sortBy: "modified_desc",
    // Keep viewMode in-memory only; main clears localStorage shortly after boot.
    viewMode: "grid",
    selectedIds: [],
    anchorIndex: null,
  };
}

export function getProjectModifiedMs(project: Pick<Project, "lastOpenedAt" | "updatedAt" | "createdAt">): number {
  const opened = project.lastOpenedAt ? new Date(project.lastOpenedAt).getTime() : 0;
  const updated = project.updatedAt ? new Date(project.updatedAt).getTime() : 0;
  const created = project.createdAt ? new Date(project.createdAt).getTime() : 0;
  return Math.max(
    Number.isFinite(opened) ? opened : 0,
    Number.isFinite(updated) ? updated : 0,
    Number.isFinite(created) ? created : 0,
  );
}

export function selectVisibleProjects(
  projects: readonly Project[],
  searchQuery: string,
  sortBy: ProjectSortBy,
): Project[] {
  const needle = searchQuery.toLowerCase();
  const filtered = needle
    ? projects.filter((project) => project.name.toLowerCase().includes(needle))
    : [...projects];

  return filtered.sort((a, b) => {
    switch (sortBy) {
      case "modified_desc":
        return getProjectModifiedMs(b) - getProjectModifiedMs(a);
      case "modified_asc":
        return getProjectModifiedMs(a) - getProjectModifiedMs(b);
      case "name_asc":
        return a.name.localeCompare(b.name);
      case "duration_desc":
        return (b.duration || 0) - (a.duration || 0);
    }
  });
}

export function generateDefaultProjectName(
  existingNames: Iterable<string>,
  nowDate: Date = new Date(),
): string {
  const base = `${String(nowDate.getMonth() + 1).padStart(2, "0")}${String(nowDate.getDate()).padStart(2, "0")}`;
  const used = new Set<string>();
  for (const name of existingNames) {
    const trimmed = name.trim();
    if (trimmed) used.add(trimmed);
  }
  if (!used.has(base)) return base;
  let index = 1;
  while (used.has(`${base} (${index})`)) {
    index += 1;
  }
  return `${base} (${index})`;
}

function pruneSelection(selectedIds: string[], projects: readonly Project[]): string[] {
  if (selectedIds.length === 0) return selectedIds;
  const liveIds = new Set(projects.map((p) => p.id));
  const next = selectedIds.filter((id) => liveIds.has(id));
  return next.length === selectedIds.length ? selectedIds : next;
}

function sameProjectOrder(prev: readonly Project[], next: readonly Project[]): boolean {
  return prev.length === next.length && prev.every((project, index) => project.id === next[index]?.id);
}

export function projectsReducer(state: ProjectsState, action: ProjectsAction): ProjectsState {
  switch (action.type) {
    case "set_loading":
      return state.loading === action.loading ? state : { ...state, loading: action.loading };
    case "set_error":
      return state.error === action.error ? state : { ...state, error: action.error };
    case "set_projects": {
      const selectedIds = pruneSelection(state.selectedIds, action.projects);
      const anchorIndex =
        selectedIds.length === 0 || !sameProjectOrder(state.projects, action.projects)
          ? null
          : state.anchorIndex;
      return {
        ...state,
        projects: action.projects,
        selectedIds,
        anchorIndex,
      };
    }
    case "upsert_project": {
      const nextProjects = [
        action.project,
        ...state.projects.filter((project) => project.id !== action.project.id),
      ];
      return { ...state, projects: nextProjects, anchorIndex: null };
    }
    case "remove_projects": {
      const removed = new Set(action.ids);
      const nextProjects = state.projects.filter((project) => !removed.has(project.id));
      const selectedIds = state.selectedIds.filter((id) => !removed.has(id));
      const anchorIndex =
        selectedIds.length === 0 || nextProjects.length !== state.projects.length
          ? null
          : state.anchorIndex;
      return {
        ...state,
        projects: nextProjects,
        selectedIds,
        anchorIndex,
      };
    }
    case "set_search_query": {
      if (state.searchQuery === action.query) return state;
      const needle = action.query.toLowerCase();
      const selectedIds =
        needle && state.selectedIds.length > 0
          ? state.selectedIds.filter((id) => {
              const project = state.projects.find((p) => p.id === id);
              return Boolean(project && project.name.toLowerCase().includes(needle));
            })
          : state.selectedIds;
      return { ...state, searchQuery: action.query, selectedIds, anchorIndex: null };
    }
    case "set_sort_by":
      return state.sortBy === action.sortBy
        ? state
        : { ...state, sortBy: action.sortBy, anchorIndex: null };
    case "set_view_mode":
      return state.viewMode === action.viewMode ? state : { ...state, viewMode: action.viewMode };
    case "select_toggle": {
      const exists = state.selectedIds.includes(action.id);
      const selectedIds = exists
        ? state.selectedIds.filter((id) => id !== action.id)
        : [...state.selectedIds, action.id];
      return {
        ...state,
        selectedIds,
        anchorIndex: action.index,
      };
    }
    case "select_range": {
      if (action.visibleIds.length === 0) return state;
      const clampedTarget = Math.max(0, Math.min(action.visibleIds.length - 1, action.index));
      const anchor =
        state.anchorIndex === null
          ? clampedTarget
          : Math.max(0, Math.min(action.visibleIds.length - 1, state.anchorIndex));
      const start = Math.min(anchor, clampedTarget);
      const end = Math.max(anchor, clampedTarget);
      return {
        ...state,
        selectedIds: action.visibleIds.slice(start, end + 1),
        anchorIndex: anchor,
      };
    }
    case "select_all":
      return {
        ...state,
        selectedIds: [...action.visibleIds],
        anchorIndex: action.visibleIds.length > 0 ? 0 : null,
      };
    case "select_clear":
      return state.selectedIds.length === 0 && state.anchorIndex === null
        ? state
        : { ...state, selectedIds: [], anchorIndex: null };
  }
}

export function createProjectsStore(initialProjects: Project[] = []) {
  return createReducerStore(createInitialProjectsState(initialProjects), projectsReducer);
}

export const projectsStore = createProjectsStore();

export function useVisibleProjects(store = projectsStore): Project[] {
  const projects = store.useStore((state) => state.projects);
  const searchQuery = store.useStore((state) => state.searchQuery);
  const sortBy = store.useStore((state) => state.sortBy);
  return useMemo(
    () => selectVisibleProjects(projects, searchQuery, sortBy),
    [projects, searchQuery, sortBy],
  );
}
