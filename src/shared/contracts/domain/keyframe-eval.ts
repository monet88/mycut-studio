import type { OverlayClip } from "./project";

export const KEYFRAME_NUMERIC_PROPERTIES = [
  "positionX",
  "positionY",
  "scale",
  "scaleX",
  "scaleY",
  "rotate",
  "opacity",
  "volume",
  "fadeIn",
  "fadeOut",
  "speed",
  "canvasBlurLevel",
  "cropX",
  "cropY",
  "cropWidth",
  "cropHeight",
  "cropRotation",
  "brightness",
  "contrast",
  "saturation",
  "exposure",
  "highlights",
  "shadows",
  "temp",
  "tint",
  "sharpness",
  "vignette",
  "fade",
  "grain",
  "fontSize",
  "textBgOpacity",
  "textStrokeWidth",
  "lineHeight",
  "letterSpacing",
  "textCurve",
  "maskX",
  "maskY",
  "maskWidth",
  "maskHeight",
  "maskRotation",
  "maskFeather",
  "maskRoundness",
] as const;

export type KeyframeNumericProperty = (typeof KEYFRAME_NUMERIC_PROPERTIES)[number];

export type EvaluatedClipProperties = Record<KeyframeNumericProperty, number>;

const DEFAULT_PROPERTY_VALUES: EvaluatedClipProperties = {
  positionX: 0,
  positionY: 0,
  scale: 100,
  scaleX: 100,
  scaleY: 100,
  rotate: 0,
  opacity: 100,
  volume: 1,
  fadeIn: 0,
  fadeOut: 0,
  speed: 1,
  canvasBlurLevel: 0,
  cropX: 0,
  cropY: 0,
  cropWidth: 1,
  cropHeight: 1,
  cropRotation: 0,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  exposure: 0,
  highlights: 0,
  shadows: 0,
  temp: 0,
  tint: 0,
  sharpness: 0,
  vignette: 0,
  fade: 0,
  grain: 0,
  fontSize: 48,
  textBgOpacity: 0,
  textStrokeWidth: 0,
  lineHeight: 1.2,
  letterSpacing: 0,
  textCurve: 0,
  maskX: 0.5,
  maskY: 0.5,
  maskWidth: 0.5,
  maskHeight: 0.5,
  maskRotation: 0,
  maskFeather: 0,
  maskRoundness: 0,
};

function readBaseProperty(clip: Record<string, unknown>, prop: KeyframeNumericProperty): number {
  const direct = clip[prop];
  if (typeof direct === "number" && Number.isFinite(direct)) return direct;

  if (prop.startsWith("crop") && prop !== "cropRotation") {
    const cropRect = clip.cropRect as Record<string, unknown> | undefined;
    const rectKey =
      prop === "cropX" ? "x" : prop === "cropY" ? "y" : prop === "cropWidth" ? "width" : "height";
    const val = cropRect?.[rectKey];
    if (typeof val === "number" && Number.isFinite(val)) return val;
  }

  return DEFAULT_PROPERTY_VALUES[prop];
}

function readKeyframeNumber(kf: Record<string, unknown>, prop: KeyframeNumericProperty): number | null {
  const val = kf[prop];
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

/**
 * Evaluates all 42 animatable numeric clip properties at `localTimeSec` using linear interpolation.
 */
export function evaluateClipAtTime(
  clip: OverlayClip | Record<string, unknown>,
  localTimeSec: number,
): EvaluatedClipProperties {
  const record = clip as Record<string, unknown>;
  const result = {} as EvaluatedClipProperties;
  for (const prop of KEYFRAME_NUMERIC_PROPERTIES) {
    result[prop] = readBaseProperty(record, prop);
  }

  const rawKeyframes = record.keyframes;
  if (!Array.isArray(rawKeyframes) || rawKeyframes.length === 0) {
    return result;
  }

  const time = Number.isFinite(localTimeSec) ? localTimeSec : 0;
  const sorted = rawKeyframes
    .filter((kf): kf is Record<string, unknown> & { time: number } => {
      if (!kf || typeof kf !== "object") return false;
      const tVal = (kf as { time?: unknown }).time;
      return typeof tVal === "number" && Number.isFinite(tVal);
    })
    .sort((a, b) => a.time - b.time);

  if (sorted.length === 0) return result;

  for (const prop of KEYFRAME_NUMERIC_PROPERTIES) {
    let prev: { time: number; value: number } | null = null;
    let next: { time: number; value: number } | null = null;

    for (const kf of sorted) {
      const val = readKeyframeNumber(kf, prop);
      if (val === null) continue;
      if (kf.time <= time) {
        prev = { time: kf.time, value: val };
      } else {
        next = { time: kf.time, value: val };
        break;
      }
    }

    if (prev && next) {
      const span = next.time - prev.time;
      const alpha = span > 0 ? (time - prev.time) / span : 0;
      result[prop] = prev.value + (next.value - prev.value) * alpha;
    } else if (prev) {
      result[prop] = prev.value;
    } else if (next) {
      result[prop] = next.value;
    }
  }

  return result;
}
