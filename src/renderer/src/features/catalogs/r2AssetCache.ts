import { useSyncExternalStore } from "react";
import { apiClient, type ApiClient } from "../../api/client";

export type R2AssetStatus = "idle" | "downloading" | "cached" | "error";

export type R2PrefetchResult =
  | { ok: true; relPath: string; url: string; cached?: boolean }
  | { ok: false; error: string };

export type R2AssetCacheApi = Pick<ApiClient, "getR2CacheStatus" | "r2Prefetch">;

export interface AudioUrlCandidate {
  url?: string;
  relPath?: string;
  fileName?: string;
  isMusic?: boolean;
}

const AUDIO_PREFETCH_RE = /^audio\/(music|sfx)\/[a-zA-Z0-9._-]+\.(mp3|wav|ogg|m4a)$/i;
const STICKER_PREFETCH_RE = /^stickers\/([a-zA-Z0-9._-]+\/)?[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp|gif|svg)$/i;
const ENCODED_TRAVERSAL_RE = /%(?:2e|2f|5c)/i;

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

export function normalizeR2RelPath(raw: string | null | undefined): string | null {
  if (typeof raw !== "string" || hasControlChars(raw)) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(?:data:|blob:|https?:\/\/|\/\/)/i.test(trimmed)) return null;
  const withoutQuery = trimmed.split(/[?#]/, 1)[0] ?? "";
  if (!withoutQuery || withoutQuery.includes("\\") || ENCODED_TRAVERSAL_RE.test(withoutQuery)) {
    return null;
  }
  if (withoutQuery === "/api" || withoutQuery.startsWith("/api/") || withoutQuery.startsWith("api/")) {
    return null;
  }
  const rel = withoutQuery.replace(/^\/public\//, "").replace(/^\/+/, "");
  if (
    !rel ||
    rel.split("/").some((seg) => !seg || seg === "." || seg === ".." || seg.includes(".."))
  ) {
    return null;
  }
  return AUDIO_PREFETCH_RE.test(rel) || STICKER_PREFETCH_RE.test(rel) ? rel : null;
}

export function isSafeSameOriginAudioUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || hasControlChars(raw)) return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("blob:")) {
    if (
      typeof window === "undefined" ||
      !window.location?.origin ||
      window.location.origin === "null"
    ) {
      return false;
    }
    const inner = trimmed.slice(5);
    if (!inner) return false;
    try {
      const parsed = new URL(inner);
      return parsed.origin !== "null" && parsed.origin === window.location.origin;
    } catch {
      return false;
    }
  }
  if (!/^\/(?!\/|\\)/.test(trimmed)) return false;
  if (trimmed.includes("\\") || ENCODED_TRAVERSAL_RE.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") return false;
    const pathname = parsed.pathname;
    if (pathname === "/api" || pathname.startsWith("/api/")) return false;
    return (
      pathname.startsWith("/public/audio/") ||
      pathname.startsWith("/projects/") ||
      pathname.startsWith("/uploads/")
    );
  } catch {
    return false;
  }
}

export function isSafeStickerThumbnailUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || hasControlChars(raw)) return false;
  const trimmed = raw.trim();
  if (!/^\/(?!\/|\\)/.test(trimmed)) return false;
  if (trimmed.includes("\\") || ENCODED_TRAVERSAL_RE.test(trimmed)) return false;
  const rawPathname = trimmed.split(/[?#]/, 1)[0] ?? "";
  if (
    rawPathname.split("/").some((seg) => seg === "." || seg === "..") ||
    /\/(?:api|promo)(?:\/|$)/i.test(rawPathname)
  ) {
    return false;
  }
  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") return false;
    const pathname = parsed.pathname;
    if (/\/(?:api|promo)(?:\/|$)/i.test(pathname)) return false;
    return (
      (pathname.startsWith("/public/stickers/") && pathname.length > "/public/stickers/".length) ||
      (pathname.startsWith("/v2-assets/") && pathname.length > "/v2-assets/".length) ||
      (pathname.startsWith("/src/assets/stickers/") && pathname.length > "/src/assets/stickers/".length)
    );
  } catch {
    return false;
  }
}

export function deriveAudioRelPath(item: AudioUrlCandidate): string | null {
  const fromRel = normalizeR2RelPath(item.relPath);
  if (fromRel && AUDIO_PREFETCH_RE.test(fromRel)) return fromRel;

  const fromUrl = normalizeR2RelPath(item.url);
  if (fromUrl && AUDIO_PREFETCH_RE.test(fromUrl)) return fromUrl;

  if (typeof item.fileName === "string" && item.fileName.trim()) {
    const folder = item.isMusic ? "music" : "sfx";
    const fromName = normalizeR2RelPath(`audio/${folder}/${item.fileName.trim()}`);
    if (fromName && AUDIO_PREFETCH_RE.test(fromName)) return fromName;
  }
  return null;
}

export function resolveSafeAudioUrl(
  item: AudioUrlCandidate,
  store: Pick<R2AssetCacheStore, "isCached">,
): string | null {
  const rawUrl = typeof item.url === "string" ? item.url.trim() : "";
  if (
    rawUrl &&
    (rawUrl.startsWith("blob:") || rawUrl.startsWith("/projects/") || rawUrl.startsWith("/uploads/")) &&
    isSafeSameOriginAudioUrl(rawUrl)
  ) {
    return rawUrl;
  }
  const relPath = deriveAudioRelPath(item);
  if (relPath && store.isCached(relPath)) {
    const localUrl = `/public/${relPath}`;
    return isSafeSameOriginAudioUrl(localUrl) ? localUrl : null;
  }
  return null;
}

export interface R2AssetCacheStore {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => number;
  useVersion: () => number;
  isLoaded: () => boolean;
  ensureLoaded: (force?: boolean) => Promise<void>;
  isCached: (rawPath: string | null | undefined) => boolean;
  isDownloading: (rawPath: string | null | undefined) => boolean;
  getStatus: (rawPath: string | null | undefined) => R2AssetStatus;
  getError: (rawPath: string | null | undefined) => string | null;
  markCached: (rawPath: string | null | undefined) => void;
  prefetch: (rawPath: string | null | undefined) => Promise<R2PrefetchResult>;
}

export function createR2AssetCacheStore(api: R2AssetCacheApi = apiClient): R2AssetCacheStore {
  let loaded = false;
  let version = 0;
  let statusPromise: Promise<void> | null = null;
  const cached = new Set<string>();
  const inFlight = new Map<string, Promise<R2PrefetchResult>>();
  const errors = new Map<string, string>();
  const listeners = new Set<() => void>();

  const emit = () => {
    version += 1;
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        // Keep other subscribers notified.
      }
    }
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const getSnapshot = () => version;

  const useVersion = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const ensureLoaded = (force = false): Promise<void> => {
    if (loaded && !force) return Promise.resolve();
    if (statusPromise && !force) return statusPromise;
    let task: Promise<void> | null = null;
    task = (async () => {
      try {
        const res = await api.getR2CacheStatus();
        if (statusPromise !== task) return;
        const nextCached = new Set<string>();
        for (const entry of res.audio) {
          const rel = normalizeR2RelPath(entry);
          if (rel) nextCached.add(rel);
        }
        for (const entry of res.stickers) {
          const rel = normalizeR2RelPath(entry);
          if (rel) nextCached.add(rel);
        }
        if (force) {
          cached.clear();
        }
        for (const rel of nextCached) {
          cached.add(rel);
          errors.delete(rel);
        }
        loaded = true;
        emit();
      } catch {
        // Leave loaded=false so subsequent panels can retry status hydration.
      } finally {
        if (statusPromise === task) statusPromise = null;
      }
    })();
    statusPromise = task;
    return task;
  };

  const isCached = (rawPath: string | null | undefined): boolean => {
    const rel = normalizeR2RelPath(rawPath);
    return rel !== null && cached.has(rel);
  };

  const isDownloading = (rawPath: string | null | undefined): boolean => {
    const rel = normalizeR2RelPath(rawPath);
    return rel !== null && inFlight.has(rel);
  };

  const getStatus = (rawPath: string | null | undefined): R2AssetStatus => {
    const rel = normalizeR2RelPath(rawPath);
    if (!rel) return "idle";
    if (inFlight.has(rel)) return "downloading";
    if (cached.has(rel)) return "cached";
    if (errors.has(rel)) return "error";
    return "idle";
  };

  const getError = (rawPath: string | null | undefined): string | null => {
    const rel = normalizeR2RelPath(rawPath);
    return rel ? (errors.get(rel) ?? null) : null;
  };

  const markCached = (rawPath: string | null | undefined): void => {
    const rel = normalizeR2RelPath(rawPath);
    if (!rel) return;
    if (!cached.has(rel) || errors.has(rel)) {
      cached.add(rel);
      errors.delete(rel);
      emit();
    }
  };

  const prefetch = (rawPath: string | null | undefined): Promise<R2PrefetchResult> => {
    const rel = normalizeR2RelPath(rawPath);
    if (!rel) {
      return Promise.resolve({ ok: false, error: "Invalid R2 asset path" });
    }
    if (cached.has(rel)) {
      return Promise.resolve({ ok: true, relPath: rel, url: `/public/${rel}` });
    }
    const existing = inFlight.get(rel);
    if (existing) return existing;

    errors.delete(rel);
    const task = (async (): Promise<R2PrefetchResult> => {
      try {
        const res = await api.r2Prefetch({ relPath: rel });
        if (res.ok) {
          const expectedPrefix = rel.startsWith("audio/") ? "audio/" : "stickers/";
          const rawResolvedRel = normalizeR2RelPath(res.relPath);
          const resolvedRel =
            rawResolvedRel && rawResolvedRel.startsWith(expectedPrefix) ? rawResolvedRel : rel;
          const rawSafeRelFromUrl = normalizeR2RelPath(res.url);
          const safeRelFromUrl =
            rawSafeRelFromUrl && rawSafeRelFromUrl.startsWith(expectedPrefix)
              ? rawSafeRelFromUrl
              : null;
          const resolvedUrl = `/public/${safeRelFromUrl ?? resolvedRel}`;
          cached.add(rel);
          cached.add(resolvedRel);
          if (safeRelFromUrl) cached.add(safeRelFromUrl);
          errors.delete(rel);
          errors.delete(resolvedRel);
          return { ok: true, relPath: resolvedRel, url: resolvedUrl };
        }
        const message = res.error || "Download failed";
        errors.set(rel, message);
        return { ok: false, error: message };
      } catch (err) {
        if (cached.has(rel)) {
          errors.delete(rel);
          return { ok: true, relPath: rel, cached: true, url: `/public/${rel}` };
        }
        const message = err instanceof Error && err.message ? err.message : "Download failed";
        errors.set(rel, message);
        return { ok: false, error: message };
      } finally {
        inFlight.delete(rel);
        emit();
      }
    })();

    inFlight.set(rel, task);
    emit();
    return task;
  };

  return {
    subscribe,
    getSnapshot,
    useVersion,
    isLoaded: () => loaded,
    ensureLoaded,
    isCached,
    isDownloading,
    getStatus,
    getError,
    markCached,
    prefetch,
  };
}

export const r2AssetCacheStore = createR2AssetCacheStore(apiClient);
