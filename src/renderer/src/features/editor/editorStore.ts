import type {
  ExportOptions,
  OverlayClip,
  Project,
  ProjectPatch,
  Segment,
  Timeline,
} from "../../../../shared/contracts/domain/project";
import { apiClient, type ApiClient } from "../../api/client";
import { createStore, type Store } from "../../state/store";

export interface EditorHistorySnapshot {
  segments: Segment[];
  overlayClips: OverlayClip[];
  timelines: Timeline[];
  activeTimelineId: string;
  duration: number;
  exportOptions: ExportOptions;
  projectName: string;
  allowEmptyByTimeline: Record<string, boolean>;
}

export interface EditorState {
  project: Project | null;
  activeTimelineId: string;
  timelines: Timeline[];
  segments: Segment[];
  overlayClips: OverlayClip[];
  duration: number;
  exportOptions: ExportOptions;
  allowEmptyByTimeline: Record<string, boolean>;
  selectedClipIds: string[];
  playheadSec: number;
  isPlaying: boolean;
  timelineZoom: number;
  revision: number;
  savedRevision: number;
  saving: boolean;
  saveError: string | null;
  loading: boolean;
  loadError: string | null;
  undoStack: EditorHistorySnapshot[];
  redoStack: EditorHistorySnapshot[];
  activeTransaction: {
    label?: string;
    before: EditorHistorySnapshot;
    dirty: boolean;
  } | null;
}

const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  resolution: "1080p",
  orientation: "horizontal",
  format: "mp4",
  fps: 30,
  aspectRatio: "Original",
};

const MAX_UNDO_HISTORY = 100;

function cloneValue<T>(value: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

export function normalizeOverlayClip(clip: OverlayClip): OverlayClip {
  const start =
    typeof clip.timelineStart === "number" && Number.isFinite(clip.timelineStart)
      ? clip.timelineStart
      : typeof clip.startTime === "number" && Number.isFinite(clip.startTime)
        ? clip.startTime
        : 0;
  return {
    ...clip,
    timelineStart: start,
    startTime: start,
  };
}

export function serializeOverlayClip(clip: OverlayClip): OverlayClip {
  const start =
    typeof clip.timelineStart === "number" && Number.isFinite(clip.timelineStart)
      ? clip.timelineStart
      : typeof clip.startTime === "number" && Number.isFinite(clip.startTime)
        ? clip.startTime
        : 0;
  return {
    ...clip,
    timelineStart: start,
    startTime: start,
  };
}

export function normalizeProjectForEditor(project: Project): {
  project: Project;
  timelines: Timeline[];
  activeTimelineId: string;
  segments: Segment[];
  overlayClips: OverlayClip[];
  duration: number;
  exportOptions: ExportOptions;
} {
  const rawTimelines = Array.isArray(project.timelines) ? project.timelines : [];
  const normalizedTimelines: Timeline[] =
    rawTimelines.length > 0
      ? rawTimelines.map((tl, idx) => ({
          ...tl,
          id: tl.id || `tl_${idx + 1}`,
          segments: cloneValue(tl.segments ?? []),
          overlayClips: (tl.overlayClips ?? []).map(normalizeOverlayClip),
        }))
      : [
          {
            id: project.activeTimelineId || "tl_1",
            name: "Timeline 1",
            segments: cloneValue(project.segments ?? []),
            overlayClips: (project.overlayClips ?? []).map(normalizeOverlayClip),
            exportOptions: project.exportOptions ?? DEFAULT_EXPORT_OPTIONS,
            duration: project.duration ?? 0,
          },
        ];

  const activeTimeline =
    normalizedTimelines.find((tl) => tl.id === project.activeTimelineId) ??
    normalizedTimelines[0]!;
  const activeTimelineId = activeTimeline.id || "tl_1";

  const segments =
    rawTimelines.length > 0
      ? cloneValue(activeTimeline.segments ?? [])
      : cloneValue(project.segments ?? []);
  const overlayClips =
    rawTimelines.length > 0
      ? (activeTimeline.overlayClips ?? []).map(normalizeOverlayClip)
      : (project.overlayClips ?? []).map(normalizeOverlayClip);

  return {
    project: {
      ...project,
      activeTimelineId,
      segments,
      overlayClips,
      timelines: normalizedTimelines,
    },
    timelines: normalizedTimelines,
    activeTimelineId,
    segments,
    overlayClips,
    duration: activeTimeline.duration ?? project.duration ?? 0,
    exportOptions: activeTimeline.exportOptions ?? project.exportOptions ?? DEFAULT_EXPORT_OPTIONS,
  };
}

export function serializeProjectFromEditor(state: EditorState): ProjectPatch {
  const serializedClips = state.overlayClips.map(serializeOverlayClip);
  const serializedSegments = cloneValue(state.segments);
  const activeIdx = state.timelines.findIndex((tl) => tl.id === state.activeTimelineId);

  const syncedTimelines: Timeline[] = state.timelines.map((tl, idx) => {
    if (idx !== activeIdx) {
      return {
        ...tl,
        overlayClips: (tl.overlayClips ?? []).map(serializeOverlayClip),
      };
    }
    return {
      ...tl,
      segments: serializedSegments,
      overlayClips: serializedClips,
      duration: state.duration,
      exportOptions: state.exportOptions,
    };
  });

  const allowEmptyTimeline =
    serializedSegments.length === 0 &&
    serializedClips.length === 0 &&
    Boolean(state.allowEmptyByTimeline[state.activeTimelineId]);

  return {
    ...(state.project?.name ? { name: state.project.name } : {}),
    activeTimelineId: state.activeTimelineId,
    segments: serializedSegments,
    overlayClips: serializedClips,
    duration: state.duration,
    exportOptions: state.exportOptions,
    timelines: syncedTimelines,
    ...(allowEmptyTimeline ? { allowEmptyTimeline: true } : {}),
  };
}

function captureSnapshot(state: EditorState): EditorHistorySnapshot {
  return {
    segments: cloneValue(state.segments),
    overlayClips: cloneValue(state.overlayClips),
    timelines: cloneValue(state.timelines),
    activeTimelineId: state.activeTimelineId,
    duration: state.duration,
    exportOptions: cloneValue(state.exportOptions),
    projectName: state.project?.name ?? "",
    allowEmptyByTimeline: { ...state.allowEmptyByTimeline },
  };
}

function applySnapshot(state: EditorState, snap: EditorHistorySnapshot): Partial<EditorState> {
  return {
    segments: cloneValue(snap.segments),
    overlayClips: cloneValue(snap.overlayClips),
    timelines: cloneValue(snap.timelines),
    activeTimelineId: snap.activeTimelineId,
    duration: snap.duration,
    exportOptions: cloneValue(snap.exportOptions),
    allowEmptyByTimeline: { ...snap.allowEmptyByTimeline },
    project: state.project
      ? {
          ...state.project,
          name: snap.projectName || state.project.name,
          activeTimelineId: snap.activeTimelineId,
        }
      : null,
  };
}

export function createInitialEditorState(): EditorState {
  return {
    project: null,
    activeTimelineId: "tl_1",
    timelines: [],
    segments: [],
    overlayClips: [],
    duration: 0,
    exportOptions: DEFAULT_EXPORT_OPTIONS,
    allowEmptyByTimeline: {},
    selectedClipIds: [],
    playheadSec: 0,
    isPlaying: false,
    timelineZoom: 1,
    revision: 0,
    savedRevision: 0,
    saving: false,
    saveError: null,
    loading: false,
    loadError: null,
    undoStack: [],
    redoStack: [],
    activeTransaction: null,
  };
}

export interface CreateEditorStoreOptions {
  api?: ApiClient;
  autosaveDebounceMs?: number;
}

export function createEditorStore(options: CreateEditorStoreOptions = {}) {
  const api = options.api ?? apiClient;
  const debounceMs = options.autosaveDebounceMs ?? 600;
  const store: Store<EditorState> = createStore(createInitialEditorState());

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let inFlightSave: Promise<void> | null = null;
  let mergeInProgress = false;
  let disposed = false;

  const clearDebounce = () => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
  };

  const runSaveLoop = async (): Promise<void> => {
    if (inFlightSave) return inFlightSave;
    inFlightSave = (async () => {
      while (!disposed) {
        const current = store.getState();
        if (
          !current.project ||
          current.activeTransaction !== null ||
          mergeInProgress ||
          current.revision <= current.savedRevision
        ) {
          break;
        }
        const saveProjectId = current.project.id;
        const targetRevision = current.revision;
        const patch = serializeProjectFromEditor(current);
        store.setState((prev) => ({ ...prev, saving: true, saveError: null }));
        try {
          await api.saveProject(saveProjectId, patch);
          store.setState((prev) => {
            if (prev.project?.id !== saveProjectId) return prev;
            const nextSaved = Math.max(prev.savedRevision, targetRevision);
            return {
              ...prev,
              savedRevision: nextSaved,
              saving: prev.revision > nextSaved,
            };
          });
        } catch (err) {
          const message = err instanceof Error && err.message ? err.message : "Autosave failed";
          store.setState((prev) => ({
            ...prev,
            saving: false,
            saveError: message,
          }));
          break;
        }
      }
      store.setState((prev) => (prev.saving ? { ...prev, saving: false } : prev));
    })().finally(() => {
      inFlightSave = null;
    });
    return inFlightSave;
  };

  const scheduleAutosave = () => {
    if (disposed || mergeInProgress) return;
    if (store.getState().activeTransaction !== null) return;
    clearDebounce();
    if (debounceMs <= 0) {
      void runSaveLoop();
      return;
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      void runSaveLoop();
    }, debounceMs);
  };

  const applyMutation = (
    mutator: (prev: EditorState) => Partial<EditorState>,
    options?: { skipHistory?: boolean; skipAutosave?: boolean },
  ) => {
    const prev = store.getState();
    const before =
      !options?.skipHistory && !prev.activeTransaction ? captureSnapshot(prev) : null;

    store.setState((curr) => {
      const patch = mutator(curr);
      const nextSegments = patch.segments ?? curr.segments;
      const nextClips = patch.overlayClips ?? curr.overlayClips;
      const nextTimelineId = patch.activeTimelineId ?? curr.activeTimelineId;
      const hadClips = curr.overlayClips.length > 0 || curr.segments.length > 0;
      const nowEmpty = nextClips.length === 0 && nextSegments.length === 0;
      const allowEmptyByTimeline =
        hadClips && nowEmpty
          ? { ...curr.allowEmptyByTimeline, [nextTimelineId]: true }
          : nextClips.length > 0 || nextSegments.length > 0
            ? { ...curr.allowEmptyByTimeline, [nextTimelineId]: false }
            : curr.allowEmptyByTimeline;

      const inTransaction = curr.activeTransaction !== null;
      const nextUndo = before
        ? [...curr.undoStack, before].slice(-MAX_UNDO_HISTORY)
        : curr.undoStack;

      return {
        ...curr,
        ...patch,
        allowEmptyByTimeline,
        activeTransaction: curr.activeTransaction
          ? { ...curr.activeTransaction, dirty: true }
          : null,
        revision: options?.skipAutosave || inTransaction ? curr.revision : curr.revision + 1,
        undoStack: nextUndo,
        redoStack: before ? [] : curr.redoStack,
      };
    });

    if (!options?.skipAutosave && !store.getState().activeTransaction) {
      scheduleAutosave();
    }
  };

  return {
    ...store,

    loadProject(project: Project) {
      clearDebounce();
      const norm = normalizeProjectForEditor(project);
      store.setState((prev) => ({
        ...prev,
        project: norm.project,
        timelines: norm.timelines,
        activeTimelineId: norm.activeTimelineId,
        segments: norm.segments,
        overlayClips: norm.overlayClips,
        duration: norm.duration,
        exportOptions: norm.exportOptions,
        allowEmptyByTimeline: {},
        selectedClipIds: [],
        playheadSec: 0,
        isPlaying: false,
        timelineZoom: project.timelineZoom ?? 1,
        revision: 0,
        savedRevision: 0,
        saving: false,
        saveError: null,
        loading: false,
        loadError: null,
        undoStack: [],
        redoStack: [],
        activeTransaction: null,
      }));
    },

    async fetchProject(projectId: string, signal?: AbortSignal): Promise<Project> {
      store.setState((prev) => ({ ...prev, loading: true, loadError: null }));
      try {
        const res = await api.getProject(projectId, signal);
        if (signal?.aborted) return res.project;
        this.loadProject(res.project);
        return res.project;
      } catch (err) {
        if (signal?.aborted) throw err;
        const message = err instanceof Error && err.message ? err.message : "Failed to load project";
        store.setState((prev) => ({ ...prev, loading: false, loadError: message }));
        throw err;
      }
    },

    applyCommand(mutator: (prev: EditorState) => Partial<EditorState>) {
      applyMutation(mutator);
    },

    beginTransaction(label?: string) {
      store.setState((prev) => {
        if (prev.activeTransaction) return prev;
        return {
          ...prev,
          activeTransaction: {
            label,
            before: captureSnapshot(prev),
            dirty: false,
          },
        };
      });
    },

    commitTransaction() {
      const curr = store.getState();
      if (!curr.activeTransaction) return;
      if (!curr.activeTransaction.dirty) {
        store.setState((prev) => ({ ...prev, activeTransaction: null }));
        return;
      }
      const before = curr.activeTransaction.before;
      store.setState((prev) => {
        const nextUndo = [...prev.undoStack, before];
        if (nextUndo.length > MAX_UNDO_HISTORY) {
          nextUndo.splice(0, nextUndo.length - MAX_UNDO_HISTORY);
        }
        return {
          ...prev,
          activeTransaction: null,
          undoStack: nextUndo,
          redoStack: [],
          revision: prev.revision + 1,
        };
      });
      scheduleAutosave();
    },

    abortTransaction() {
      const curr = store.getState();
      if (!curr.activeTransaction) return;
      const before = curr.activeTransaction.before;
      store.setState((prev) => ({
        ...prev,
        ...applySnapshot(prev, before),
        activeTransaction: null,
      }));
      if (store.getState().revision > store.getState().savedRevision) {
        scheduleAutosave();
      }
    },

    undo(): boolean {
      const curr = store.getState();
      if (curr.undoStack.length === 0) return false;
      const target = curr.undoStack[curr.undoStack.length - 1]!;
      const currentSnap = captureSnapshot(curr);
      store.setState((prev) => ({
        ...prev,
        ...applySnapshot(prev, target),
        undoStack: prev.undoStack.slice(0, -1),
        redoStack: [...prev.redoStack, currentSnap],
        activeTransaction: null,
        revision: prev.revision + 1,
      }));
      scheduleAutosave();
      return true;
    },

    redo(): boolean {
      const curr = store.getState();
      if (curr.redoStack.length === 0) return false;
      const target = curr.redoStack[curr.redoStack.length - 1]!;
      const currentSnap = captureSnapshot(curr);
      store.setState((prev) => ({
        ...prev,
        ...applySnapshot(prev, target),
        undoStack: [...prev.undoStack, currentSnap].slice(-MAX_UNDO_HISTORY),
        redoStack: prev.redoStack.slice(0, -1),
        activeTransaction: null,
        revision: prev.revision + 1,
      }));
      scheduleAutosave();
      return true;
    },

    async flushAutosave(): Promise<void> {
      clearDebounce();
      await runSaveLoop();
    },

    async mergeAddToEditor<T>(
      projectId: string,
      performAdd: () => Promise<T>,
    ): Promise<T> {
      await this.flushAutosave();
      clearDebounce();
      const prevSnapshotState = store.getState();
      const beforeSnap = captureSnapshot(prevSnapshotState);
      const prevTopIds = new Set(
        (prevSnapshotState.project?.overlayClips ?? [])
          .map((clip) => clip.id)
          .filter((id): id is string => typeof id === "string" && id.length > 0),
      );
      mergeInProgress = true;
      let shouldScheduleSave = false;
      try {
        const result = await performAdd();
        const refreshed = await api.getProject(projectId);
        const currentAfterFetch = store.getState();
        if (currentAfterFetch.project?.id && currentAfterFetch.project.id !== projectId) {
          return result;
        }
        const norm = normalizeProjectForEditor(refreshed.project);
        const desiredTimelineId =
          norm.timelines.some((tl) => tl.id === currentAfterFetch.activeTimelineId)
            ? currentAfterFetch.activeTimelineId
            : norm.activeTimelineId;
        const primaryTimelineId = norm.timelines[0]?.id ?? desiredTimelineId;
        const refreshedTopClips = (refreshed.project.overlayClips ?? []).map(normalizeOverlayClip);
        const activeTl = norm.timelines.find((tl) => tl.id === desiredTimelineId);

        let mergedClips = activeTl ? activeTl.overlayClips : norm.overlayClips;
        if (desiredTimelineId === primaryTimelineId && refreshedTopClips.length > 0) {
          mergedClips = refreshedTopClips;
        } else if (refreshedTopClips.length > 0) {
          const addedClips = refreshedTopClips.filter(
            (clip) => !clip.id || !prevTopIds.has(clip.id),
          );
          if (addedClips.length > 0) {
            mergedClips = [...mergedClips, ...addedClips];
          }
        }

        const syncedTimelines = norm.timelines.map((tl) =>
          tl.id === desiredTimelineId
            ? { ...tl, overlayClips: mergedClips, duration: refreshed.project.duration ?? tl.duration }
            : tl,
        );
        const hasAnyContent = mergedClips.length > 0 || (activeTl?.segments ?? norm.segments).length > 0;

        store.setState((prev) => ({
          ...prev,
          project: {
            ...norm.project,
            activeTimelineId: desiredTimelineId,
            overlayClips: mergedClips,
            timelines: syncedTimelines,
          },
          timelines: syncedTimelines,
          activeTimelineId: desiredTimelineId,
          segments: activeTl ? cloneValue(activeTl.segments ?? []) : norm.segments,
          overlayClips: mergedClips,
          duration: refreshed.project.duration ?? norm.duration,
          exportOptions: activeTl?.exportOptions ?? norm.exportOptions,
          allowEmptyByTimeline: hasAnyContent
            ? { ...prev.allowEmptyByTimeline, [desiredTimelineId]: false }
            : prev.allowEmptyByTimeline,
          undoStack: [...prev.undoStack, beforeSnap].slice(-MAX_UNDO_HISTORY),
          redoStack: [],
          activeTransaction: null,
          revision: prev.revision + 1,
        }));
        shouldScheduleSave = true;
        return result;
      } finally {
        mergeInProgress = false;
        if (shouldScheduleSave) {
          scheduleAutosave();
        }
      }
    },

    dispose() {
      disposed = true;
      clearDebounce();
    },
  };
}

export type EditorStore = ReturnType<typeof createEditorStore>;
export const editorStore = createEditorStore();
