import type { KeyframeNumericProperty } from "../../../../../shared/contracts/domain/keyframe-eval";
import type { OverlayClip } from "../../../../../shared/contracts/domain/project";

export const BLEND_MODES = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "darken",
  "lighten",
  "color-dodge",
  "color-burn",
  "hard-light",
  "soft-light",
  "difference",
] as const;

export const CANVAS_TYPES = ["none", "blur", "color", "pattern", "brand"] as const;

export const ANIMATION_IN_PRESETS = ["none", "fade-in", "slide-up", "zoom-in", "bounce-in"] as const;
export const ANIMATION_OUT_PRESETS = ["none", "fade-out", "slide-down", "zoom-out"] as const;
export const ANIMATION_COMBO_PRESETS = ["none", "pendulum", "zoom-bounce", "whirl"] as const;

export const TEXT_BACKGROUND_SHAPES = ["rect", "pill", "rounded", "underline"] as const;

export const CAPTION_TEMPLATES = [
  { id: "classic-white", label: "Classic White", textColor: "#ffffff", textBgColor: "#000000", textBgOpacity: 0.55 },
  { id: "yellow-pop", label: "Yellow Pop", textColor: "#fde047", textStrokeColor: "#000000", textStrokeWidth: 3 },
  { id: "neon-cyan", label: "Neon Cyan", textColor: "#22d3ee", textBgColor: "#0f172a", textBgOpacity: 0.7 },
  { id: "minimal-dark", label: "Minimal Dark", textColor: "#0f172a", textBgColor: "#f8fafc", textBgOpacity: 0.9 },
] as const;

export interface BundledFontVariant {
  id: string;
  label: string;
  family: string;
  weight: number;
}

export const BUNDLED_FONT_VARIANTS: readonly BundledFontVariant[] = [
  { id: "Anton:400", label: "Anton", family: "Anton", weight: 400 },
  { id: "Bebas Neue:400", label: "Bebas Neue", family: "Bebas Neue", weight: 400 },
  { id: "Caveat:400", label: "Caveat", family: "Caveat", weight: 400 },
  { id: "Caveat:700", label: "Caveat Bold", family: "Caveat", weight: 700 },
  { id: "Montserrat:400", label: "Montserrat", family: "Montserrat", weight: 400 },
  { id: "Montserrat:700", label: "Montserrat Bold", family: "Montserrat", weight: 700 },
  { id: "Montserrat:900", label: "Montserrat Black", family: "Montserrat", weight: 900 },
  { id: "Playfair Display:400", label: "Playfair Display", family: "Playfair Display", weight: 400 },
  { id: "Playfair Display:700", label: "Playfair Display Bold", family: "Playfair Display", weight: 700 },
  { id: "Poppins:400", label: "Poppins", family: "Poppins", weight: 400 },
  { id: "Poppins:700", label: "Poppins Bold", family: "Poppins", weight: 700 },
  { id: "ZY Elegant:400", label: "ZY Elegant", family: "ZY Elegant", weight: 400 },
  { id: "ZY Elegant:700", label: "ZY Elegant Bold", family: "ZY Elegant", weight: 700 },
  { id: "ZY Fearless:400", label: "ZY Fearless", family: "ZY Fearless", weight: 400 },
  { id: "ZY Modern:400", label: "ZY Modern", family: "ZY Modern", weight: 400 },
  { id: "ZY Modern:700", label: "ZY Modern Bold", family: "ZY Modern", weight: 700 },
  { id: "ZY Starry:400", label: "ZY Starry", family: "ZY Starry", weight: 400 },
  { id: "ZY Starry:700", label: "ZY Starry Bold", family: "ZY Starry", weight: 700 },
];

const KEYFRAME_TIME_TOLERANCE = 0.01;

function findNearestKeyframeIndex(
  kfs: Array<{ time?: number } & Record<string, unknown>>,
  roundedTime: number,
): number {
  let bestIdx = -1;
  let bestDist = KEYFRAME_TIME_TOLERANCE;
  for (let i = 0; i < kfs.length; i += 1) {
    const t = kfs[i]?.time;
    if (typeof t !== "number" || !Number.isFinite(t)) continue;
    const dist = Math.abs(t - roundedTime);
    if (dist <= bestDist) {
      bestDist = dist;
      bestIdx = i;
    }
  }
  return bestIdx;
}

export function getClipLocalTimeSec(clip: OverlayClip, playheadSec: number): number {
  if (!Number.isFinite(playheadSec)) return 0;
  const start =
    typeof clip.timelineStart === "number" && Number.isFinite(clip.timelineStart)
      ? clip.timelineStart
      : typeof clip.startTime === "number" && Number.isFinite(clip.startTime)
        ? clip.startTime
        : 0;
  const dur =
    typeof clip.duration === "number" && Number.isFinite(clip.duration) && clip.duration > 0
      ? clip.duration
      : 0;
  if (dur <= 0) return 0;
  return Math.max(0, Math.min(dur, playheadSec - start));
}

export function hasKeyframeAt(
  clip: OverlayClip,
  prop: KeyframeNumericProperty,
  localTimeSec: number,
  tolerance = KEYFRAME_TIME_TOLERANCE,
): boolean {
  const kfs = Array.isArray(clip.keyframes) ? clip.keyframes : [];
  return kfs.some((kf) => {
    const t = (kf as Record<string, unknown>).time;
    const val = (kf as Record<string, unknown>)[prop];
    return typeof t === "number" && typeof val === "number" && Math.abs(t - localTimeSec) <= tolerance;
  });
}

export function hasAnyKeyframe(clip: OverlayClip, prop: KeyframeNumericProperty): boolean {
  const kfs = Array.isArray(clip.keyframes) ? clip.keyframes : [];
  return kfs.some((kf) => typeof (kf as Record<string, unknown>)[prop] === "number");
}

export function findAdjacentKeyframe(
  clip: OverlayClip,
  prop: KeyframeNumericProperty,
  localTimeSec: number,
  direction: "prev" | "next",
): number | null {
  const start = clip.timelineStart ?? clip.startTime ?? 0;
  const kfs = (Array.isArray(clip.keyframes) ? clip.keyframes : [])
    .filter((kf) => {
      const rec = kf as Record<string, unknown>;
      return typeof rec.time === "number" && typeof rec[prop] === "number";
    })
    .map((kf) => (kf as { time: number }).time)
    .sort((a, b) => a - b);

  if (direction === "prev") {
    for (let i = kfs.length - 1; i >= 0; i -= 1) {
      if (kfs[i]! < localTimeSec - KEYFRAME_TIME_TOLERANCE) {
        return start + kfs[i]!;
      }
    }
    return null;
  }

  for (const t of kfs) {
    if (t > localTimeSec + KEYFRAME_TIME_TOLERANCE) {
      return start + t;
    }
  }
  return null;
}

export function toggleKeyframeAt(
  clip: OverlayClip,
  prop: KeyframeNumericProperty,
  localTimeSec: number,
  currentValue: number,
): OverlayClip["keyframes"] {
  const safeTime = Number.isFinite(localTimeSec) ? Math.max(0, localTimeSec) : 0;
  const safeVal = Number.isFinite(currentValue) ? currentValue : 0;
  const roundedTime = Math.round(safeTime * 1000) / 1000;
  const kfs = Array.isArray(clip.keyframes) ? clip.keyframes.map((k) => ({ ...k })) : [];
  const idx = findNearestKeyframeIndex(kfs, roundedTime);

  if (idx >= 0) {
    const existing = { ...(kfs[idx] as Record<string, unknown>) };
    if (typeof existing[prop] === "number") {
      delete existing[prop];
      const remainingKeys = Object.keys(existing).filter(
        (k) => k !== "time" && typeof existing[k] === "number",
      );
      if (remainingKeys.length === 0) {
        kfs.splice(idx, 1);
      } else {
        kfs[idx] = existing;
      }
      return kfs;
    }
    existing[prop] = safeVal;
    kfs[idx] = existing;
    return kfs;
  }

  kfs.push({ time: roundedTime, [prop]: safeVal });
  kfs.sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
  return kfs;
}

export function applyNumericPropertyChange(
  clip: OverlayClip,
  prop: KeyframeNumericProperty,
  value: number,
  localTimeSec: number,
): OverlayClip {
  if (!Number.isFinite(value)) return clip;
  const safeTime = Number.isFinite(localTimeSec) ? Math.max(0, localTimeSec) : 0;
  const nextClip: Record<string, unknown> = { ...clip };
  const keyframed = hasAnyKeyframe(clip, prop);

  if (keyframed) {
    const roundedTime = Math.round(safeTime * 1000) / 1000;
    const kfs = Array.isArray(clip.keyframes) ? clip.keyframes.map((k) => ({ ...k })) : [];
    const idx = findNearestKeyframeIndex(kfs, roundedTime);
    if (idx >= 0) {
      kfs[idx] = { ...kfs[idx], [prop]: value };
    } else {
      kfs.push({ time: roundedTime, [prop]: value });
      kfs.sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
    }
    nextClip.keyframes = kfs;
  } else {
    nextClip[prop] = value;

    if (prop === "cropX" || prop === "cropY" || prop === "cropWidth" || prop === "cropHeight") {
      const prevRect = (clip.cropRect ?? { x: 0, y: 0, width: 1, height: 1 }) as {
        x: number;
        y: number;
        width: number;
        height: number;
      };
      const rectKey =
        prop === "cropX" ? "x" : prop === "cropY" ? "y" : prop === "cropWidth" ? "width" : "height";
      nextClip.cropRect = { ...prevRect, [rectKey]: value };
    }

    if (
      prop === "maskX" ||
      prop === "maskY" ||
      prop === "maskWidth" ||
      prop === "maskHeight" ||
      prop === "maskRotation" ||
      prop === "maskFeather" ||
      prop === "maskRoundness"
    ) {
      const masks = Array.isArray(clip.masks) ? clip.masks.map((m) => ({ ...m })) : [];
      if (masks.length > 0) {
        const activeIdx = Math.max(
          0,
          masks.findIndex((m) => (m as Record<string, unknown>).id === clip.activeMaskId),
        );
        const maskKey =
          prop === "maskX"
            ? "x"
            : prop === "maskY"
              ? "y"
              : prop === "maskWidth"
                ? "width"
                : prop === "maskHeight"
                  ? "height"
                  : prop === "maskRotation"
                    ? "rotation"
                    : prop === "maskFeather"
                      ? "feather"
                      : "roundCorners";
        masks[activeIdx] = { ...masks[activeIdx], [maskKey]: value };
        nextClip.masks = masks;
      }
    }
  }

  return nextClip as OverlayClip;
}
