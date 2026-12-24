export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const CROP_ASPECT_PRESETS = ["free", "16:9", "9:16", "1:1", "4:3", "4:5"] as const;
export type CropAspectPreset = (typeof CROP_ASPECT_PRESETS)[number];

export const MIN_CROP_SIZE = 0.05;

export const DEFAULT_CROP_RECT: CropRect = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
};

const ASPECT_RATIO_VALUES: Record<Exclude<CropAspectPreset, "free">, number> = {
  "16:9": 16 / 9,
  "9:16": 9 / 16,
  "1:1": 1,
  "4:3": 4 / 3,
  "4:5": 4 / 5,
};

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function clampCropRect(rect: CropRect, minSize = MIN_CROP_SIZE): CropRect {
  const safeMin = Math.max(0.01, Math.min(1, Number.isFinite(minSize) ? minSize : MIN_CROP_SIZE));
  const rawWidth = Number.isFinite(rect.width) ? rect.width : 1;
  const rawHeight = Number.isFinite(rect.height) ? rect.height : 1;
  const width = round4(Math.max(safeMin, Math.min(1, rawWidth)));
  const height = round4(Math.max(safeMin, Math.min(1, rawHeight)));
  const maxX = Math.max(0, round4(1 - width));
  const maxY = Math.max(0, round4(1 - height));
  const x = Math.min(maxX, round4(Math.max(0, clamp01(rect.x))));
  const y = Math.min(maxY, round4(Math.max(0, clamp01(rect.y))));
  return { x, y, width, height };
}

export function applyCropAspectRatio(
  rect: CropRect,
  preset: CropAspectPreset,
  mediaAspect = 1,
  minSize = MIN_CROP_SIZE,
): CropRect {
  const current = clampCropRect(rect, minSize);
  if (preset === "free") return current;

  const safeMediaAspect = Number.isFinite(mediaAspect) && mediaAspect > 0 ? mediaAspect : 1;
  const normalizedRatio = ASPECT_RATIO_VALUES[preset] / safeMediaAspect;
  if (!Number.isFinite(normalizedRatio) || normalizedRatio <= 0) return current;

  const cx = current.x + current.width / 2;
  const cy = current.y + current.height / 2;

  // Fit desired ratio inside current rect's area envelope, then shrink if it exceeds [0, 1].
  let width = current.width;
  let height = width / normalizedRatio;
  if (height > current.height) {
    height = current.height;
    width = height * normalizedRatio;
  }

  if (width > 1) {
    width = 1;
    height = width / normalizedRatio;
  }
  if (height > 1) {
    height = 1;
    width = height * normalizedRatio;
  }

  const safeMin = Math.max(0.01, Math.min(1, Number.isFinite(minSize) ? minSize : MIN_CROP_SIZE));
  if (width < safeMin) {
    width = safeMin;
    height = Math.min(1, width / normalizedRatio);
  }
  if (height < safeMin) {
    height = safeMin;
    width = Math.min(1, height * normalizedRatio);
  }

  return clampCropRect(
    {
      x: cx - width / 2,
      y: cy - height / 2,
      width,
      height,
    },
    safeMin,
  );
}

export function normalizeCropRotation(degrees: number): number {
  if (!Number.isFinite(degrees)) return 0;
  let wrapped = ((degrees + 180) % 360 + 360) % 360 - 180;
  if (wrapped === -180 && degrees > 0) wrapped = 180;
  const rounded = round2(wrapped);
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function resetCropState(): {
  rect: CropRect;
  rotation: number;
  aspect: CropAspectPreset;
} {
  return {
    rect: { ...DEFAULT_CROP_RECT },
    rotation: 0,
    aspect: "free",
  };
}
