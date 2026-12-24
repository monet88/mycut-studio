import { ApiClientError } from "../../api/client";
import { getCatCutBridge, isSafeExternalUrl, isSafeLocalImageUrl } from "../../platform/bridge";

export const VIDEO_BITRATE_MIN_KBPS = 500;
export const VIDEO_BITRATE_MAX_KBPS = 150000;
export const VIDEO_BITRATE_DEFAULT_KBPS = 8000;

const FORBIDDEN_FILENAME_CHARS_RE = /[<>:"/\\|?*]/;
const WINDOWS_RESERVED_NAME_RE =
  /^(?:con|prn|aux|nul|(?:com|lpt)[1-9\u00b9\u00b2\u00b3])[ .]*(?:\.|$)/i;
const WINDOWS_DRIVE_PREFIX_RE = /^[a-zA-Z]:(?:[\\/]|$)/;
export const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpe?g|webp);base64,[a-z0-9+/=]+$/i;

export function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export type FilenameValidationError = "empty" | "invalidChars" | "reserved";

export function clampProgress(value: unknown): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(100, Math.round(num)));
}

export function clampVideoBitrateKbps(raw: string | number): number {
  const num = typeof raw === "number" ? raw : Number.parseFloat(String(raw).trim());
  if (!Number.isFinite(num)) return VIDEO_BITRATE_DEFAULT_KBPS;
  return Math.max(VIDEO_BITRATE_MIN_KBPS, Math.min(VIDEO_BITRATE_MAX_KBPS, Math.round(num)));
}

export function clampJpegQuality(raw: string | number): number {
  const num = typeof raw === "number" ? raw : Number.parseFloat(String(raw).trim());
  if (!Number.isFinite(num)) return 92;
  return Math.max(1, Math.min(100, Math.round(num)));
}

export function validateExportFilename(raw: string): FilenameValidationError | null {
  const trimmed = raw.trim();
  if (!trimmed) return "empty";
  if (
    raw === "." ||
    raw.includes("..") ||
    /[ .]$/.test(raw) ||
    hasControlChars(raw) ||
    FORBIDDEN_FILENAME_CHARS_RE.test(raw)
  ) {
    return "invalidChars";
  }
  if (WINDOWS_RESERVED_NAME_RE.test(trimmed)) return "reserved";
  return null;
}

export function isServiceUnavailableError(err: unknown): boolean {
  if (err instanceof ApiClientError) {
    return err.status === 503 || err.code === "SERVICE_UNAVAILABLE";
  }
  if (err && typeof err === "object") {
    const candidate = err as { status?: unknown; code?: unknown };
    return candidate.status === 503 || candidate.code === "SERVICE_UNAVAILABLE";
  }
  return false;
}

export function isSafeLocalFilePath(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || hasControlChars(trimmed)) return false;
  const rest = WINDOWS_DRIVE_PREFIX_RE.test(trimmed) ? trimmed.slice(2) : trimmed;
  return !rest.includes(":");
}

export function isSafeBlobUrl(trimmed: string): boolean {
  if (!/^blob:/i.test(trimmed)) return false;
  if (typeof window === "undefined" || !window.location?.origin) return false;
  try {
    const inner = new URL(trimmed.slice(5));
    return inner.origin !== "null" && inner.origin === window.location.origin;
  } catch {
    return false;
  }
}

export function isSafePreviewSrc(raw: string | null | undefined): raw is string {
  if (!raw || typeof raw !== "string" || hasControlChars(raw)) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  return (
    (isSafeLocalImageUrl(trimmed) && !trimmed.includes("..")) ||
    isSafeExternalUrl(trimmed) ||
    SAFE_DATA_IMAGE_RE.test(trimmed) ||
    isSafeBlobUrl(trimmed)
  );
}

export type PickFolderResult =
  | { status: "selected"; path: string }
  | { status: "canceled" }
  | { status: "unavailable" };

export async function pickExportFolder(
  title: string,
  defaultPath?: string,
): Promise<PickFolderResult> {
  const bridge = getCatCutBridge();
  if (typeof bridge?.openFolderDialog !== "function") return { status: "unavailable" };
  const selected = await bridge.openFolderDialog({
    title,
    ...(defaultPath ? { defaultPath } : {}),
  });
  const trimmed = typeof selected === "string" ? selected.trim() : "";
  return trimmed ? { status: "selected", path: trimmed } : { status: "canceled" };
}

export function formatErrorText(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message.trim();
  return fallback;
}
