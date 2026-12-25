import {
  evaluateClipAtTime,
  KEYFRAME_NUMERIC_PROPERTIES,
  type OverlayClip,
  type Timeline,
} from "../../../../../shared/contracts/domain/project";
import { editorStore, type EditorState } from "../editorStore";
import {
  closeMainTrackGaps,
  computeTimelineDuration,
  getClipDuration,
  getClipStart,
  getClipTrackIndex,
  MIN_CLIP_DURATION,
  type ClipAttributesClipboard,
  type TimelineMarker,
} from "./timelineTypes";

let clipClipboard: OverlayClip[] = [];
let attrsClipboard: ClipAttributesClipboard | null = null;

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function getLockedSet(curr: EditorState): Set<number> {
  const activeTl = curr.timelines.find((t) => t.id === curr.activeTimelineId);
  const raw = Array.isArray(activeTl?.lockedTracks)
    ? (activeTl.lockedTracks as Array<number | string>)
    : (curr.project?.lockedTracks ?? []);
  return new Set(raw.map((v) => Number(v)).filter(Number.isFinite));
}

function getMarkersFromState(curr: EditorState): TimelineMarker[] {
  const activeTl = curr.timelines.find((t) => t.id === curr.activeTimelineId);
  const raw = (activeTl ? (activeTl.markers ?? []) : (curr.project?.markers ?? [])) as Array<
    Record<string, unknown>
  >;
  return raw
    .filter((m) => typeof m.time === "number" && Number.isFinite(m.time))
    .map((m, i) => ({
      id: typeof m.id === "string" ? m.id : `m_${i}`,
      time: Number(m.time),
      label: typeof m.label === "string" ? m.label : undefined,
    }));
}

export function getTimelineMarkers(curr: EditorState): TimelineMarker[] {
  return getMarkersFromState(curr);
}

export function createTimeline(defaultName: string) {
  editorStore.abortTransaction();
  editorStore.applyCommand((curr) => {
    const synced = curr.timelines.map((tl) =>
      tl.id === curr.activeTimelineId
        ? { ...tl, segments: curr.segments, overlayClips: curr.overlayClips, duration: curr.duration, exportOptions: curr.exportOptions }
        : tl,
    );
    const id = uid("tl");
    const newTl: Timeline = {
      id,
      name: defaultName,
      pinned: false,
      segments: [],
      overlayClips: [],
      duration: 0,
      exportOptions: curr.exportOptions,
      markers: [],
    };
    const nextTimelines = [...synced, newTl];
    return {
      timelines: nextTimelines,
      activeTimelineId: id,
      segments: [],
      overlayClips: [],
      duration: 0,
      selectedClipIds: [],
      playheadSec: 0,
      isPlaying: false,
      project: curr.project ? { ...curr.project, activeTimelineId: id, timelines: nextTimelines } : null,
    };
  });
}

export function switchTimeline(timelineId: string) {
  editorStore.abortTransaction();
  const prev = editorStore.getState();
  if (prev.activeTimelineId === timelineId) return;
  const target = prev.timelines.find((tl) => tl.id === timelineId);
  if (!target) return;
  editorStore.applyCommand((curr) => {
    if (curr.activeTimelineId === timelineId) return {};
    const targetTl = curr.timelines.find((tl) => tl.id === timelineId);
    if (!targetTl) return {};
    const synced = curr.timelines.map((tl) =>
      tl.id === curr.activeTimelineId
        ? { ...tl, segments: curr.segments, overlayClips: curr.overlayClips, duration: curr.duration, exportOptions: curr.exportOptions }
        : tl,
    );
    const nextSegments = targetTl.segments ?? [];
    const nextClips = targetTl.overlayClips ?? [];
    const computedDuration = computeTimelineDuration(nextSegments, nextClips);
    const nextDuration =
      typeof targetTl.duration === "number" && targetTl.duration > 0
        ? targetTl.duration
        : computedDuration;
    return {
      timelines: synced,
      activeTimelineId: timelineId,
      segments: nextSegments,
      overlayClips: nextClips,
      duration: nextDuration,
      exportOptions: targetTl.exportOptions ?? curr.exportOptions,
      selectedClipIds: [],
      playheadSec: Math.min(curr.playheadSec, nextDuration),
      isPlaying: false,
      project: curr.project ? { ...curr.project, activeTimelineId: timelineId, timelines: synced } : null,
    };
  });
}

export function renameTimeline(timelineId: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) return;
  editorStore.applyCommand((curr) => ({
    timelines: curr.timelines.map((tl) => (tl.id === timelineId ? { ...tl, name: trimmed } : tl)),
  }));
}

export function togglePinTimeline(timelineId: string) {
  editorStore.applyCommand((curr) => ({
    timelines: curr.timelines.map((tl) => (tl.id === timelineId ? { ...tl, pinned: !tl.pinned } : tl)),
  }));
}

export function reorderTimeline(timelineId: string, direction: -1 | 1) {
  editorStore.applyCommand((curr) => {
    const idx = curr.timelines.findIndex((tl) => tl.id === timelineId);
    const nextIdx = idx + direction;
    if (idx < 0 || nextIdx < 0 || nextIdx >= curr.timelines.length) return {};
    const copy = [...curr.timelines];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved!);
    return { timelines: copy };
  });
}

export function reorderTimelineToIndex(timelineId: string, targetIndex: number) {
  editorStore.applyCommand((curr) => {
    const idx = curr.timelines.findIndex((tl) => tl.id === timelineId);
    const clampedTarget = Math.max(0, Math.min(curr.timelines.length - 1, targetIndex));
    if (idx < 0 || idx === clampedTarget) return {};
    const copy = [...curr.timelines];
    const [moved] = copy.splice(idx, 1);
    copy.splice(clampedTarget, 0, moved!);
    return { timelines: copy };
  });
}

export function deleteTimeline(timelineId: string) {
  editorStore.applyCommand((curr) => {
    if (curr.timelines.length <= 1) return {};
    const remaining = curr.timelines.filter((tl) => tl.id !== timelineId);
    if (curr.activeTimelineId !== timelineId) {
      return { timelines: remaining };
    }
    const nextActive = remaining[0]!;
    const nextSegs = nextActive.segments ?? [];
    const nextClips = nextActive.overlayClips ?? [];
    return {
      timelines: remaining,
      activeTimelineId: nextActive.id!,
      segments: nextSegs,
      overlayClips: nextClips,
      duration: nextActive.duration ?? computeTimelineDuration(nextSegs, nextClips),
      exportOptions: nextActive.exportOptions ?? curr.exportOptions,
      selectedClipIds: [],
      playheadSec: 0,
      project: curr.project ? { ...curr.project, activeTimelineId: nextActive.id! } : null,
    };
  });
}

export function deleteUnpinnedTimelines() {
  editorStore.applyCommand((curr) => {
    const pinned = curr.timelines.filter((tl) => tl.pinned);
    const kept = pinned.length > 0 ? pinned : curr.timelines.slice(0, 1);
    if (kept.length === curr.timelines.length) return {};
    const activeStillExists = kept.some((tl) => tl.id === curr.activeTimelineId);
    if (activeStillExists) {
      return { timelines: kept };
    }
    const nextActive = kept[0]!;
    const nextSegs = nextActive.segments ?? [];
    const nextClips = nextActive.overlayClips ?? [];
    return {
      timelines: kept,
      activeTimelineId: nextActive.id!,
      segments: nextSegs,
      overlayClips: nextClips,
      duration: nextActive.duration ?? computeTimelineDuration(nextSegs, nextClips),
      exportOptions: nextActive.exportOptions ?? curr.exportOptions,
      selectedClipIds: [],
      playheadSec: 0,
      project: curr.project ? { ...curr.project, activeTimelineId: nextActive.id! } : null,
    };
  });
}

export function splitClipsAtPlayhead(splitAll: boolean) {
  editorStore.applyCommand((curr) => {
    const t = curr.playheadSec;
    const locked = getLockedSet(curr);
    const selected = new Set(curr.selectedClipIds);
    let changed = false;
    const nextClips: OverlayClip[] = [];

    for (const clip of curr.overlayClips) {
      const start = getClipStart(clip);
      const dur = getClipDuration(clip);
      const end = start + dur;
      const trackIdx = getClipTrackIndex(clip);
      const canSplit =
        !locked.has(trackIdx) &&
        t > start + MIN_CLIP_DURATION &&
        t < end - MIN_CLIP_DURATION &&
        (splitAll || selected.size === 0 || (clip.id ? selected.has(clip.id) : false));

      if (!canSplit) {
        nextClips.push(clip);
        continue;
      }
      changed = true;
      const leftDur = t - start;
      const rightDur = end - t;
      const speed =
        typeof clip.speed === "number" && Number.isFinite(clip.speed) && clip.speed > 0
          ? clip.speed
          : 1;
      const hasMediaOffset =
        typeof clip.mediaOffset === "number" && Number.isFinite(clip.mediaOffset);
      const baseOffset = hasMediaOffset ? clip.mediaOffset! : 0;
      const kfs = Array.isArray(clip.keyframes) ? clip.keyframes : [];

      let leftKfs = kfs.filter((k) => (k.time ?? 0) <= leftDur);
      let rightKfs = kfs
        .filter((k) => (k.time ?? 0) >= leftDur)
        .map((k) => ({ ...k, time: (k.time ?? 0) - leftDur }));

      if (kfs.length > 0) {
        const evalAtSplit = evaluateClipAtTime(clip, leftDur);
        const boundaryPatch: Record<string, number> = {};
        for (const prop of KEYFRAME_NUMERIC_PROPERTIES) {
          if (kfs.some((k) => typeof (k as Record<string, unknown>)[prop] === "number")) {
            boundaryPatch[prop] = evalAtSplit[prop];
          }
        }
        if (Object.keys(boundaryPatch).length > 0) {
          if (!leftKfs.some((k) => Math.abs((k.time ?? 0) - leftDur) < 1e-6)) {
            leftKfs = [...leftKfs, { time: leftDur, ...boundaryPatch }];
          }
          if (!rightKfs.some((k) => Math.abs((k.time ?? 0)) < 1e-6)) {
            rightKfs = [{ time: 0, ...boundaryPatch }, ...rightKfs];
          }
        }
      }

      const leftClip: OverlayClip = {
        ...clip,
        duration: leftDur,
        endTime: t,
        ...(kfs.length > 0 ? { keyframes: leftKfs } : {}),
      };
      const rightClip: OverlayClip = {
        ...clip,
        id: uid("clip"),
        timelineStart: t,
        startTime: t,
        duration: rightDur,
        endTime: end,
        ...(hasMediaOffset || clip.type === "video" || clip.type === "audio"
          ? { mediaOffset: baseOffset + leftDur * speed }
          : {}),
        ...(kfs.length > 0 ? { keyframes: rightKfs } : {}),
      };
      nextClips.push(leftClip, rightClip);
    }

    if (!changed) return {};
    return {
      overlayClips: nextClips,
      duration: computeTimelineDuration(curr.segments, nextClips),
    };
  });
}

export function deleteSelectedClips(forceRipple = false) {
  editorStore.applyCommand((curr) => {
    if (curr.selectedClipIds.length === 0) return {};
    const locked = getLockedSet(curr);
    const selected = new Set(curr.selectedClipIds);
    let nextClips = curr.overlayClips.filter(
      (c) => !(c.id && selected.has(c.id) && !locked.has(getClipTrackIndex(c))),
    );
    if (nextClips.length === curr.overlayClips.length) return {};
    if (forceRipple || curr.project?.isMagnetic) {
      nextClips = closeMainTrackGaps(nextClips);
    }
    return {
      overlayClips: nextClips,
      selectedClipIds: [],
      duration: computeTimelineDuration(curr.segments, nextClips),
    };
  });
}

export function trimDeleteSide(side: "left" | "right") {
  editorStore.applyCommand((curr) => {
    const t = curr.playheadSec;
    const locked = getLockedSet(curr);
    const selected = new Set(curr.selectedClipIds);
    let changed = false;
    let nextClips = curr.overlayClips
      .map((clip) => {
        if (locked.has(getClipTrackIndex(clip))) return clip;
        if (selected.size > 0 && (!clip.id || !selected.has(clip.id))) return clip;
        const start = getClipStart(clip);
        const dur = getClipDuration(clip);
        const end = start + dur;
        if (t <= start + MIN_CLIP_DURATION || t >= end - MIN_CLIP_DURATION) return clip;
        changed = true;
        if (side === "left") {
          const cut = t - start;
          const speed =
            typeof clip.speed === "number" && Number.isFinite(clip.speed) && clip.speed > 0
              ? clip.speed
              : 1;
          const baseOffset =
            typeof clip.mediaOffset === "number" && Number.isFinite(clip.mediaOffset)
              ? clip.mediaOffset
              : 0;
          const nextKfs = Array.isArray(clip.keyframes)
            ? clip.keyframes
                .filter((k) => (k.time ?? 0) >= cut)
                .map((k) => ({ ...k, time: (k.time ?? 0) - cut }))
            : clip.keyframes;
          return {
            ...clip,
            timelineStart: t,
            startTime: t,
            duration: end - t,
            endTime: end,
            mediaOffset: baseOffset + cut * speed,
            ...(nextKfs !== undefined ? { keyframes: nextKfs } : {}),
          };
        }
        const nextDur = t - start;
        const nextKfs = Array.isArray(clip.keyframes)
          ? clip.keyframes.filter((k) => (k.time ?? 0) <= nextDur)
          : clip.keyframes;
        return {
          ...clip,
          duration: nextDur,
          endTime: t,
          ...(nextKfs !== undefined ? { keyframes: nextKfs } : {}),
        };
      });

    if (!changed) return {};
    if (curr.project?.isMagnetic) {
      nextClips = closeMainTrackGaps(nextClips);
    }
    const nextDuration = computeTimelineDuration(curr.segments, nextClips);
    return {
      overlayClips: nextClips,
      duration: nextDuration,
      playheadSec: Math.min(curr.playheadSec, nextDuration),
    };
  });
}

export function copySelectedClips() {
  const curr = editorStore.getState();
  const selected = new Set(curr.selectedClipIds);
  if (selected.size === 0) return;
  clipClipboard = curr.overlayClips
    .filter((c) => c.id && selected.has(c.id))
    .map((c) => JSON.parse(JSON.stringify(c)) as OverlayClip);
}

export function cutSelectedClips() {
  copySelectedClips();
  deleteSelectedClips(false);
}

export function pasteClipboardClips() {
  if (clipClipboard.length === 0) return;
  editorStore.applyCommand((curr) => {
    const minStart = Math.min(...clipClipboard.map(getClipStart));
    const offset = curr.playheadSec - minStart;
    const pasted = clipClipboard.map((c) => {
      const start = Math.max(0, getClipStart(c) + offset);
      const dur = getClipDuration(c);
      return {
        ...c,
        id: uid("clip"),
        timelineStart: start,
        startTime: start,
        endTime: start + dur,
      };
    });
    const nextClips = [...curr.overlayClips, ...pasted];
    return {
      overlayClips: nextClips,
      selectedClipIds: pasted.map((c) => c.id!).filter(Boolean),
      duration: computeTimelineDuration(curr.segments, nextClips),
    };
  });
}

export function copySelectedAttributes() {
  const curr = editorStore.getState();
  const first = curr.overlayClips.find((c) => c.id && curr.selectedClipIds.includes(c.id));
  if (!first) return;
  attrsClipboard = {
    scale: first.scale,
    scaleX: first.scaleX,
    scaleY: first.scaleY,
    positionX: first.positionX,
    positionY: first.positionY,
    rotate: first.rotate,
    opacity: first.opacity,
    mirror: first.mirror,
    isMirrored: first.isMirrored,
    volume: first.volume,
    speed: first.speed,
    brightness: first.brightness,
    contrast: first.contrast,
    saturation: first.saturation,
  };
}

export function pasteSelectedAttributes() {
  if (!attrsClipboard) return;
  const attrs = attrsClipboard;
  editorStore.applyCommand((curr) => {
    const selected = new Set(curr.selectedClipIds);
    if (selected.size === 0) return {};
    return {
      overlayClips: curr.overlayClips.map((c) =>
        c.id && selected.has(c.id) ? { ...c, ...attrs } : c,
      ),
    };
  });
}

export function toggleSelectedClipsActive() {
  editorStore.applyCommand((curr) => {
    const selected = new Set(curr.selectedClipIds);
    if (selected.size === 0) return {};
    return {
      overlayClips: curr.overlayClips.map((c) =>
        c.id && selected.has(c.id) ? { ...c, disabled: !c.disabled } : c,
      ),
    };
  });
}

export function compoundSelectedClips() {
  editorStore.applyCommand((curr) => {
    const selected = new Set(curr.selectedClipIds);
    const targets = curr.overlayClips.filter((c) => c.id && selected.has(c.id));
    if (targets.length < 2) return {};
    const start = Math.min(...targets.map(getClipStart));
    const end = Math.max(...targets.map((c) => getClipStart(c) + getClipDuration(c)));
    const compound: OverlayClip = {
      id: uid("compound"),
      type: "video",
      name: "Compound",
      isCompound: true,
      trackIndex: getClipTrackIndex(targets[0]!),
      timelineStart: start,
      startTime: start,
      duration: Math.max(MIN_CLIP_DURATION, end - start),
      endTime: end,
      childrenClips: targets,
    };
    const nextClips = [
      ...curr.overlayClips.filter((c) => !(c.id && selected.has(c.id))),
      compound,
    ];
    return {
      overlayClips: nextClips,
      selectedClipIds: [compound.id!],
    };
  });
}

export function uncompoundSelectedClips() {
  editorStore.applyCommand((curr) => {
    const selected = new Set(curr.selectedClipIds);
    let changed = false;
    const nextClips: OverlayClip[] = [];
    const nextSelected: string[] = [];

    for (const clip of curr.overlayClips) {
      if (clip.id && selected.has(clip.id) && clip.isCompound && Array.isArray(clip.childrenClips)) {
        changed = true;
        for (const child of clip.childrenClips as OverlayClip[]) {
          const childId = child.id || uid("clip");
          nextClips.push({ ...child, id: childId });
          nextSelected.push(childId);
        }
      } else {
        nextClips.push(clip);
      }
    }
    if (!changed) return {};
    return { overlayClips: nextClips, selectedClipIds: nextSelected };
  });
}

export function extractAudioFromSelected() {
  editorStore.applyCommand((curr) => {
    const selected = new Set(curr.selectedClipIds);
    const targets = curr.overlayClips.filter(
      (c) => c.id && selected.has(c.id) && (c.type === "video" || !c.type) && !c.audioExtracted,
    );
    if (targets.length === 0) return {};
    const extracted: OverlayClip[] = targets.map((c) => ({
      id: uid("audio"),
      assetId: c.assetId,
      type: "audio",
      name: c.name || "Audio",
      url: c.url,
      originalUrl: c.originalUrl,
      localUrl: c.localUrl,
      trackIndex: -1,
      timelineStart: getClipStart(c),
      startTime: getClipStart(c),
      duration: getClipDuration(c),
      endTime: getClipStart(c) + getClipDuration(c),
      mediaOffset: c.mediaOffset ?? 0,
    }));
    return {
      overlayClips: [
        ...curr.overlayClips.map((c) =>
          c.id && selected.has(c.id) ? { ...c, audioExtracted: true } : c,
        ),
        ...extracted,
      ],
    };
  });
}

export function applyClipTransform(action: "crop" | "reverse" | "freeze" | "mirror" | "rotate90") {
  editorStore.applyCommand((curr) => {
    const selected = new Set(curr.selectedClipIds);
    if (selected.size === 0) return {};
    if (action === "freeze") {
      const target = curr.overlayClips.find((c) => c.id && selected.has(c.id));
      if (!target) return {};
      const start = curr.playheadSec;
      const freezeClip: OverlayClip = {
        ...target,
        id: uid("freeze"),
        isFreeze: true,
        timelineStart: start,
        startTime: start,
        duration: 3,
        endTime: start + 3,
      };
      const nextClips = [...curr.overlayClips, freezeClip];
      return {
        overlayClips: nextClips,
        duration: computeTimelineDuration(curr.segments, nextClips),
      };
    }
    return {
      overlayClips: curr.overlayClips.map((c) => {
        if (!c.id || !selected.has(c.id)) return c;
        if (action === "crop") return { ...c, cropEnabled: !c.cropEnabled };
        if (action === "reverse") return { ...c, isReversed: !c.isReversed };
        if (action === "mirror") return { ...c, mirror: !c.mirror, isMirrored: !c.isMirrored };
        const nextRot = ((c.rotate ?? 0) + 90) % 360;
        return { ...c, rotate: nextRot };
      }),
    };
  });
}

export function addMarkerAtPlayhead() {
  editorStore.applyCommand((curr) => {
    const t = Math.round(curr.playheadSec * 1000) / 1000;
    const markers = getMarkersFromState(curr);
    if (markers.some((m) => Math.abs(m.time - t) < 0.05)) return {};
    const nextMarkers = [...markers, { id: uid("m"), time: t }];
    return {
      timelines: curr.timelines.map((tl) =>
        tl.id === curr.activeTimelineId ? { ...tl, markers: nextMarkers } : tl,
      ),
      project: curr.project ? { ...curr.project, markers: nextMarkers } : null,
    };
  });
}

export function removeMarkerAtPlayhead() {
  editorStore.applyCommand((curr) => {
    const t = curr.playheadSec;
    const markers = getMarkersFromState(curr);
    const nextMarkers = markers.filter((m) => Math.abs(m.time - t) > 0.25);
    if (nextMarkers.length === markers.length) return {};
    return {
      timelines: curr.timelines.map((tl) =>
        tl.id === curr.activeTimelineId ? { ...tl, markers: nextMarkers } : tl,
      ),
      project: curr.project ? { ...curr.project, markers: nextMarkers } : null,
    };
  });
}

export function toggleTrackFlag(kind: "mutedTracks" | "hiddenTracks" | "lockedTracks", trackIndex: number) {
  editorStore.applyCommand((curr) => {
    if (!curr.project) return {};
    const activeTl = curr.timelines.find((t) => t.id === curr.activeTimelineId);
    const source = Array.isArray(activeTl?.[kind])
      ? (activeTl[kind] as Array<number | string>)
      : (curr.project[kind] ?? []);
    const list = source.map((v) => Number(v)).filter(Number.isFinite);
    const exists = list.includes(trackIndex);
    const nextList = exists ? list.filter((v) => v !== trackIndex) : [...list, trackIndex];
    const nextTimelines = curr.timelines.map((tl) =>
      tl.id === curr.activeTimelineId ? { ...tl, [kind]: nextList } : tl,
    );
    return {
      timelines: nextTimelines,
      project: { ...curr.project, [kind]: nextList, timelines: nextTimelines },
    };
  });
}

export function toggleProjectTimelineBool(flag: "isMagnetic" | "isSnapping" | "isLinkage") {
  editorStore.applyCommand((curr) => {
    if (!curr.project) return {};
    const activeTl = curr.timelines.find((t) => t.id === curr.activeTimelineId);
    const currentVal = typeof activeTl?.[flag] === "boolean" ? activeTl[flag] : (curr.project[flag] ?? true);
    const nextVal = !currentVal;
    const nextTimelines = curr.timelines.map((tl) =>
      tl.id === curr.activeTimelineId ? { ...tl, [flag]: nextVal } : tl,
    );
    return {
      timelines: nextTimelines,
      project: { ...curr.project, [flag]: nextVal, timelines: nextTimelines },
    };
  });
}
