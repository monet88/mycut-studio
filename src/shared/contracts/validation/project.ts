import { z } from "zod";

export const WINDOWS_RESERVED_NAME_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9]) *(?:\..*)?$/i;
const SAFE_TOKEN_RE = /^[a-zA-Z0-9._-]+$/;
const INVALID_WIN_CHARS_RE = /[<>:"/\\|?*]/;
const INVALID_ZIP_CHARS_RE = /[<>:"|?*]/;

function hasInvalidZipChars(value: string): boolean {
  for (const ch of value) {
    if (ch.charCodeAt(0) < 0x20 || INVALID_ZIP_CHARS_RE.test(ch)) return true;
  }
  return false;
}

export function replaceInvalidFileChars(value: string, replacement = "_"): string {
  return Array.from(value)
    .map((ch) => (ch.charCodeAt(0) < 0x20 || INVALID_WIN_CHARS_RE.test(ch) ? replacement : ch))
    .join("");
}

export function isValidProjectId(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed !== value) return false;
  if (trimmed === "." || trimmed === "..") return false;
  if (trimmed.includes("\0") || /[\\/]/.test(trimmed) || trimmed.includes("..")) return false;
  if (WINDOWS_RESERVED_NAME_RE.test(trimmed.replace(/[. ]+$/, ""))) return false;
  return true;
}

export const ProjectIdSchema = z
  .string()
  .refine(isValidProjectId, { message: "Invalid project ID" });

export function isSafeToken(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (!value || value === "." || value === ".." || value.includes("..")) return false;
  if (WINDOWS_RESERVED_NAME_RE.test(value.replace(/[. ]+$/, ""))) return false;
  return SAFE_TOKEN_RE.test(value);
}

export const SafeTokenSchema = z
  .string()
  .refine(isSafeToken, { message: "Invalid path segment" });

/**
 * Extracts a safe basename for project files (subtitles, uploads, exports).
 * Returns null if the resulting name is empty, traversal, or Windows-reserved.
 */
export function sanitizeSafeFileName(rawName: unknown): string | null {
  if (typeof rawName !== "string") return null;
  if (rawName.includes("\0")) return null;
  const base = rawName.split(/[\\/]/).pop() ?? "";
  const cleaned = replaceInvalidFileChars(base, "_").trim().replace(/[. ]+$/, "");
  if (!cleaned || cleaned === "." || cleaned === ".." || cleaned.includes("..")) return null;
  if (WINDOWS_RESERVED_NAME_RE.test(cleaned)) return null;
  return cleaned;
}

export function isSafeFileName(value: unknown): value is string {
  if (typeof value !== "string" || !value) return false;
  if (hasInvalidZipChars(value) || value.includes("/") || value.includes("\\") || value.includes("..")) {
    return false;
  }
  const stripped = value.replace(/[. ]+$/, "");
  if (!stripped || stripped === "." || stripped === "..") return false;
  if (WINDOWS_RESERVED_NAME_RE.test(stripped)) return false;
  return true;
}

/**
 * Rejects any archive entry containing traversal segments, absolute paths,
 * drive-letter prefixes, UNC prefixes, NTFS ADS colons, control chars, or
 * Windows reserved names before extraction.
 */
export function isSafeZipEntryPath(rawEntry: unknown): boolean {
  if (typeof rawEntry !== "string" || !rawEntry) return false;
  if (rawEntry.startsWith("/") || rawEntry.startsWith("\\")) return false;
  if (hasInvalidZipChars(rawEntry)) return false;
  const withoutTrailingSlash =
    rawEntry.endsWith("/") || rawEntry.endsWith("\\") ? rawEntry.slice(0, -1) : rawEntry;
  if (!withoutTrailingSlash) return false;
  const segments = withoutTrailingSlash.split(/[\\/]/);
  for (const segment of segments) {
    const stripped = segment.replace(/[. ]+$/, "");
    if (!stripped || stripped === "." || stripped === "..") return false;
    if (WINDOWS_RESERVED_NAME_RE.test(stripped)) return false;
  }
  return true;
}
