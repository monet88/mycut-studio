import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ApiClient } from "../../../api/client";
import { isSafeLocalImageUrl } from "../../../platform/bridge";
import { isSafeBlobUrl } from "../../editor-modals/helpers";

export interface FilmstripFrame {
  key: string;
  url: string;
}

export interface WaveformData {
  url: string | null;
  peaks: number[];
  duration: number;
}

export interface SlicedWaveformResult {
  url: string | null;
  peaks: number[];
}

function hashString(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function sliceWaveformPeaks(
  peaks: readonly number[],
  totalDuration: number,
  mediaOffset: number,
  clipDuration: number,
  speed: number,
): number[] {
  if (peaks.length === 0) return [];
  const safeTotal = Number.isFinite(totalDuration) && totalDuration > 0 ? totalDuration : 0;
  if (safeTotal <= 0) return [...peaks];
  const safeOffset = Math.max(0, Number.isFinite(mediaOffset) ? mediaOffset : 0);
  const safeSpeed = Number.isFinite(speed) && speed > 0 ? speed : 1;
  const safeDur = Math.max(0, Number.isFinite(clipDuration) ? clipDuration : 0);
  const startRatio = Math.min(1, safeOffset / safeTotal);
  const endRatio = Math.min(1, (safeOffset + safeDur * safeSpeed) / safeTotal);
  const startIdx = Math.max(0, Math.floor(startRatio * peaks.length));
  const endIdx = Math.min(peaks.length, Math.max(startIdx + 1, Math.ceil(endRatio * peaks.length)));
  return peaks.slice(startIdx, endIdx);
}

interface WaveformCacheEntry {
  epoch: string;
  data: WaveformData;
}

const apiWaveformCache = new WeakMap<ApiClient, Map<string, WaveformCacheEntry>>();
const apiWaveformPending = new WeakMap<ApiClient, Map<string, Promise<WaveformData | null>>>();
let globalWaveformVersion = 0;
const projectWaveformVersions = new Map<string, number>();
const waveformListeners = new Set<() => void>();

function getWaveformEpoch(projectId: string | undefined): string {
  if (!projectId) return "0:0";
  return `${globalWaveformVersion}:${projectWaveformVersions.get(projectId) ?? 0}`;
}

export function clearWaveformCache(projectId?: string): void {
  if (projectId) {
    projectWaveformVersions.set(projectId, (projectWaveformVersions.get(projectId) ?? 0) + 1);
  } else {
    globalWaveformVersion += 1;
    projectWaveformVersions.clear();
  }
  for (const listener of waveformListeners) listener();
}

function subscribeWaveformCache(listener: () => void): () => void {
  waveformListeners.add(listener);
  return () => {
    waveformListeners.delete(listener);
  };
}

function getCacheMap<V>(weak: WeakMap<ApiClient, Map<string, V>>, api: ApiClient): Map<string, V> {
  let map = weak.get(api);
  if (!map) {
    map = new Map<string, V>();
    weak.set(api, map);
  }
  return map;
}

export function useWaveformData(
  projectId: string | undefined,
  mediaUrl: string | undefined,
  assetId: string | undefined,
  mediaOffset: number,
  duration: number,
  speed: number,
  api: ApiClient,
): SlicedWaveformResult {
  const epoch = useSyncExternalStore(
    subscribeWaveformCache,
    () => getWaveformEpoch(projectId),
    () => getWaveformEpoch(projectId),
  );
  const [raw, setRaw] = useState<WaveformData | null>(() => {
    if (!projectId || !mediaUrl) return null;
    const entry = getCacheMap(apiWaveformCache, api).get(`${projectId}::${mediaUrl}`);
    return entry && entry.epoch === epoch ? entry.data : null;
  });

  useEffect(() => {
    if (!projectId || !mediaUrl || typeof api.generateWaveform !== "function") {
      setRaw(null);
      return;
    }

    const cacheKey = `${projectId}::${mediaUrl}`;
    const resolvedMap = getCacheMap(apiWaveformCache, api);
    const cached = resolvedMap.get(cacheKey);
    if (cached && cached.epoch === epoch) {
      setRaw(cached.data);
      return;
    }
    if (cached) resolvedMap.delete(cacheKey);

    let active = true;
    const pendingKey = `${epoch}::${cacheKey}`;
    const pendingMap = getCacheMap(apiWaveformPending, api);
    let promise = pendingMap.get(pendingKey);

    if (!promise) {
      promise = (async (): Promise<WaveformData | null> => {
        try {
          const res = await api.generateWaveform(projectId, { mediaUrl, assetId });
          if (!res?.url || !isSafeLocalImageUrl(res.url)) return null;

          if (Array.isArray(res.peaks)) {
            const data: WaveformData = {
              url: res.url,
              peaks: res.peaks,
              duration: typeof res.duration === "number" ? res.duration : 0,
            };
            if (getWaveformEpoch(projectId) === epoch) {
              resolvedMap.set(cacheKey, { epoch, data });
            }
            return data;
          }

          if (typeof fetch === "function") {
            const jsonRes = await fetch(res.url);
            if (!jsonRes.ok) return null;
            const json = (await jsonRes.json()) as { peaks?: unknown; duration?: unknown };
            const peaks = Array.isArray(json?.peaks)
              ? json.peaks.map((n) => (typeof n === "number" && Number.isFinite(n) ? n : 0))
              : [];
            const dur = typeof json?.duration === "number" && Number.isFinite(json.duration) ? json.duration : 0;
            const data: WaveformData = { url: res.url, peaks, duration: dur };
            if (getWaveformEpoch(projectId) === epoch) {
              resolvedMap.set(cacheKey, { epoch, data });
            }
            return data;
          }

          return null;
        } catch {
          return null;
        } finally {
          pendingMap.delete(pendingKey);
        }
      })();
      pendingMap.set(pendingKey, promise);
    }

    void promise.then((data) => {
      if (active && getWaveformEpoch(projectId) === epoch) setRaw(data);
    });

    return () => {
      active = false;
    };
  }, [api, assetId, epoch, mediaUrl, projectId]);

  const peaks = useMemo(
    () => (raw ? sliceWaveformPeaks(raw.peaks, raw.duration, mediaOffset, duration, speed) : []),
    [duration, mediaOffset, raw, speed],
  );

  return { url: raw?.url ?? null, peaks };
}

export function useWaveformUrl(
  projectId: string | undefined,
  mediaUrl: string | undefined,
  assetId: string | undefined,
  api: ApiClient,
): string | null {
  return useWaveformData(projectId, mediaUrl, assetId, 0, 0, 1, api).url;
}

export function useFilmstripFrames(
  projectId: string | undefined,
  videoUrl: string | undefined,
  assetId: string | undefined,
  duration: number,
  zoom: number,
  api: ApiClient,
  mediaOffset = 0,
  speed = 1,
): FilmstripFrame[] {
  const [frames, setFrames] = useState<FilmstripFrame[]>([]);
  const blobUrlsRef = useRef<string[]>([]);

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safeOffset = Number.isFinite(mediaOffset) && mediaOffset >= 0 ? mediaOffset : 0;
  const safeSpeed = Number.isFinite(speed) && speed > 0 ? speed : 1;
  const safeZoom = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const count =
    safeDuration > 0
      ? Math.min(20, Math.max(2, Math.round(safeDuration * Math.min(safeZoom, 3) * 0.5)))
      : 0;

  useEffect(() => {
    return () => {
      for (const u of blobUrlsRef.current) {
        if (u.startsWith("blob:")) {
          try {
            URL.revokeObjectURL(u);
          } catch {
            // Ignore already-revoked URLs.
          }
        }
      }
      blobUrlsRef.current = [];
    };
  }, []);

  useEffect(() => {
    const revokePrevious = () => {
      for (const u of blobUrlsRef.current) {
        if (u.startsWith("blob:")) {
          try {
            URL.revokeObjectURL(u);
          } catch {
            // Ignore already-revoked URLs.
          }
        }
      }
      blobUrlsRef.current = [];
    };

    if (!projectId || !videoUrl || safeDuration <= 0 || count <= 0 || typeof api.extractFilmstrip !== "function") {
      revokePrevious();
      setFrames([]);
      return;
    }

    const controller = new AbortController();
    const sourceHash = hashString(`${assetId ?? ""}|${videoUrl}`);
    const items = Array.from({ length: count }, (_, idx) => {
      const sourceTime = Math.max(0, safeOffset + ((safeDuration * idx) / count) * safeSpeed);
      const quantizedMs = Math.round(sourceTime * 1000);
      return {
        timestamp: quantizedMs / 1000,
        safeKey: `fs_${sourceHash}_${quantizedMs}`,
      };
    });

    void api
      .extractFilmstrip(projectId, { videoUrl, assetId, items }, controller.signal)
      .then((res) => {
        const nextFrames: FilmstripFrame[] = [];
        const nextBlobs: string[] = [];
        const rawItems = Array.isArray(res?.results)
          ? res.results
          : Array.isArray(res?.items)
            ? res.items
            : [];
        for (let i = 0; i < rawItems.length; i++) {
          const rawItem = rawItems[i];
          if (!rawItem || typeof rawItem !== "object") continue;
          const item = rawItem as Record<string, unknown>;
          const u =
            typeof item.publicUrl === "string"
              ? item.publicUrl
              : typeof item.url === "string"
                ? item.url
                : "";
          if (u && (isSafeLocalImageUrl(u) || isSafeBlobUrl(u))) {
            if (u.startsWith("blob:")) {
              if (controller.signal.aborted) {
                try {
                  URL.revokeObjectURL(u);
                } catch {
                  // Ignore.
                }
                continue;
              }
              nextBlobs.push(u);
            }
            nextFrames.push({
              key: typeof item.safeKey === "string" ? item.safeKey : `f_${i}`,
              url: u,
            });
          }
        }
        if (!controller.signal.aborted) {
          revokePrevious();
          blobUrlsRef.current = nextBlobs;
          setFrames(nextFrames);
        } else {
          for (const u of nextBlobs) {
            try {
              URL.revokeObjectURL(u);
            } catch {
              // Ignore.
            }
          }
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFrames([]);
      });

    return () => {
      controller.abort();
    };
  }, [api, assetId, count, projectId, safeDuration, safeOffset, safeSpeed, videoUrl]);

  return frames;
}
