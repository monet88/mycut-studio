import type { CatCutBridge } from "../../../shared/contracts/ipc/bridge";

let bootVerifiedSent = false;

export function getCatCutBridge(): Partial<CatCutBridge> | null {
  if (typeof window === "undefined") return null;
  const candidate = (window as unknown as { catcut?: unknown }).catcut;
  return candidate && typeof candidate === "object" ? (candidate as Partial<CatCutBridge>) : null;
}

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function parseSafeHttpUrl(raw: unknown): URL | null {
  if (typeof raw !== "string") return null;
  if (hasControlChars(raw)) return null;
  const trimmed = raw.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname || parsed.username || parsed.password) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isSafeExternalUrl(raw: unknown): raw is string {
  return parseSafeHttpUrl(raw) !== null;
}

export function isSafeHttpsUrl(raw: unknown): raw is string {
  const parsed = parseSafeHttpUrl(raw);
  return parsed !== null && parsed.protocol === "https:";
}

export function isSafeAuthUrl(raw: unknown): raw is string {
  const parsed = parseSafeHttpUrl(raw);
  if (!parsed) return false;
  if (parsed.protocol === "https:") return true;
  const host = parsed.hostname.toLowerCase();
  return host === "127.0.0.1" || host === "localhost" || host === "[::1]";
}

function parseSafeLocalImageUrl(raw: unknown): URL | null {
  if (typeof raw !== "string" || hasControlChars(raw)) return null;
  const trimmed = raw.trim();
  if (!/^\/(?!\/|\\)/.test(trimmed)) return null;
  if (trimmed.includes("\\") || /%(?:2e|2f|5c)/i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") return null;
    if (parsed.pathname === "/api" || parsed.pathname.startsWith("/api/")) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isSafeLocalImageUrl(raw: unknown): raw is string {
  return parseSafeLocalImageUrl(raw) !== null;
}

export function isSafeProjectThumbnailUrl(raw: unknown): raw is string {
  const parsed = parseSafeLocalImageUrl(raw);
  if (!parsed) return false;
  return parsed.pathname.startsWith("/projects/") || parsed.pathname.startsWith("/uploads/");
}

export async function openSafeExternal(raw: unknown): Promise<boolean> {
  const parsed = parseSafeHttpUrl(raw);
  if (!parsed) return false;
  const bridge = getCatCutBridge();
  if (typeof bridge?.openExternal !== "function") return false;
  try {
    return Boolean(await bridge.openExternal(parsed.toString()));
  } catch {
    return false;
  }
}

export function navigateToLegacyDashboard(): void {
  if (typeof window === "undefined") return;
  window.location.assign("/?legacy=1");
}

export function navigateToLegacyEditor(projectId: string): void {
  if (typeof window === "undefined") return;
  window.location.assign(`/project/${encodeURIComponent(projectId)}?legacy=1`);
}

export function navigateToEditor(projectId: string): void {
  if (typeof window === "undefined") return;
  window.location.assign(`/project/${encodeURIComponent(projectId)}`);
}

export function markBootVerifiedOnce(): void {
  if (bootVerifiedSent) return;
  const bridge = getCatCutBridge();
  if (typeof bridge?.markBootVerified !== "function") return;
  bootVerifiedSent = true;
  try {
    bridge.markBootVerified();
  } catch {
    // Ignore bridge errors so boot rendering continues uninterrupted.
  }
}
