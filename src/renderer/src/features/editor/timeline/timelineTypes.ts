import type { OverlayClip, Segment } from "../../../../../shared/contracts/domain/project";

export interface TimelineMarker {
  id: string;
  time: number;
  label?: string;
  [key: string]: unknown;
}

export interface TrackDescriptor {
  trackIndex: number;
  kind: "video" | "overlay" | "audio";
}

export interface ClipAttributesClipboard {
  scale?: number;
  scaleX?: number;
  scaleY?: number;
  positionX?: number;
  positionY?: number;
  rotate?: number;
  opacity?: number;
  mirror?: boolean;
  isMirrored?: boolean;
  volume?: number;
  speed?: number;
  brightness?: number;
  contrast?: number;
  saturation?: number;
}

export interface ContextMenuState {
  clipId: string;
  x: number;
  y: number;
}

export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 6;
export const BASE_PX_PER_SEC = 60;
export const MIN_CLIP_DURATION = 0.1;

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(zoom * 100) / 100));
}

export function zoomToPxPerSec(zoom: number): number {
  return clampZoom(zoom) * BASE_PX_PER_SEC;
}

export function timeToPx(sec: number, zoom: number): number {
  return Math.max(0, sec) * zoomToPxPerSec(zoom);
}

export function pxToTime(px: number, zoom: number): number {
  const pxPerSec = zoomToPxPerSec(zoom);
  return pxPerSec > 0 ? Math.max(0, px / pxPerSec) : 0;
}

export function formatTimecode(sec: number, fps = 30): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const safeFps = Number.isFinite(fps) && fps > 0 ? Math.round(fps) : 30;
  const totalFrames = Math.floor(safe * safeFps + 1e-6);
  const frames = totalFrames % safeFps;
  const totalSec = Math.floor(totalFrames / safeFps);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}:${String(frames).padStart(2, "0")}`;
}

export function getClipStart(clip: Pick<OverlayClip, "timelineStart" | "startTime">): number {
  if (typeof clip.timelineStart === "number" && Number.isFinite(clip.timelineStart)) {
    return Math.max(0, clip.timelineStart);
  }
  if (typeof clip.startTime === "number" && Number.isFinite(clip.startTime)) {
    return Math.max(0, clip.startTime);
  }
  return 0;
}

export function getClipDuration(clip: Pick<OverlayClip, "duration">): number {
  return typeof clip.duration === "number" && Number.isFinite(clip.duration) && clip.duration > 0
    ? clip.duration
    : 1;
}

export function getClipTrackIndex(clip: Pick<OverlayClip, "trackIndex" | "type">): number {
  if (typeof clip.trackIndex === "number" && Number.isFinite(clip.trackIndex)) {
    return clip.trackIndex;
  }
  return clip.type === "audio" ? -1 : 2;
}

export function computeTimelineDuration(segments: readonly Segment[], clips: readonly OverlayClip[]): number {
  let maxEnd = 0;
  for (const seg of segments) {
    const end = (seg.startTime ?? 0) + (seg.duration ?? 0);
    if (end > maxEnd) maxEnd = end;
  }
  for (const clip of clips) {
    const end = getClipStart(clip) + getClipDuration(clip);
    if (end > maxEnd) maxEnd = end;
  }
  return Math.max(0, Math.round(maxEnd * 1000) / 1000);
}

export function buildTrackList(clips: readonly OverlayClip[]): TrackDescriptor[] {
  const indices = new Set<number>([1]);
  for (const clip of clips) {
    indices.add(getClipTrackIndex(clip));
  }
  const upper = Array.from(indices)
    .filter((idx) => idx > 1)
    .sort((a, b) => b - a)
    .map((trackIndex): TrackDescriptor => ({ trackIndex, kind: "overlay" }));
  const main: TrackDescriptor = { trackIndex: 1, kind: "video" };
  const audio = Array.from(indices)
    .filter((idx) => idx < 1)
    .sort((a, b) => b - a)
    .map((trackIndex): TrackDescriptor => ({ trackIndex, kind: "audio" }));
  if (audio.length === 0) {
    audio.push({ trackIndex: -1, kind: "audio" });
  }
  return [...upper, main, ...audio];
}

export function getCutPoints(clips: readonly OverlayClip[]): number[] {
  const points = new Set<number>([0]);
  for (const clip of clips) {
    const start = getClipStart(clip);
    const end = start + getClipDuration(clip);
    points.add(Math.round(start * 1000) / 1000);
    points.add(Math.round(end * 1000) / 1000);
  }
  return Array.from(points).sort((a, b) => a - b);
}

export function snapTime(
  candidate: number,
  clips: readonly OverlayClip[],
  excludeClipId: string | null,
  playheadSec: number,
  markers: readonly TimelineMarker[],
  thresholdSec: number,
  enabled: boolean,
): number {
  if (!enabled) return Math.max(0, candidate);
  let best = candidate;
  let bestDist = thresholdSec;
  const check = (target: number) => {
    const dist = Math.abs(candidate - target);
    if (dist < bestDist) {
      bestDist = dist;
      best = target;
    }
  };
  check(0);
  check(playheadSec);
  for (const marker of markers) check(marker.time);
  for (const clip of clips) {
    if (clip.id && clip.id === excludeClipId) continue;
    const start = getClipStart(clip);
    check(start);
    check(start + getClipDuration(clip));
  }
  return Math.max(0, best);
}

export function closeMainTrackGaps(clips: readonly OverlayClip[]): OverlayClip[] {
  const mainClips = clips
    .filter((c) => getClipTrackIndex(c) === 1)
    .sort((a, b) => getClipStart(a) - getClipStart(b));
  const others = clips.filter((c) => getClipTrackIndex(c) !== 1);
  let cursor = 0;
  const packedMain = mainClips.map((clip) => {
    const dur = getClipDuration(clip);
    const next: OverlayClip = {
      ...clip,
      timelineStart: cursor,
      startTime: cursor,
      endTime: cursor + dur,
    };
    cursor += dur;
    return next;
  });
  return [...others, ...packedMain];
}
