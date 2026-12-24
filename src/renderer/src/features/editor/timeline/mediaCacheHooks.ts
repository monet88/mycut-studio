import { useEffect, useRef, useState } from "react";
import type { ApiClient } from "../../../api/client";

export interface FilmstripFrame {
  key: string;
  url: string;
}

export function useWaveformUrl(
  projectId: string | undefined,
  mediaUrl: string | undefined,
  assetId: string | undefined,
  api: ApiClient,
): string | null {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!projectId || !mediaUrl || typeof api.generateWaveform !== "function") {
      setUrl(null);
      return;
    }
    const controller = new AbortController();
    void api
      .generateWaveform(projectId, { mediaUrl, assetId }, controller.signal)
      .then((res) => {
        if (!controller.signal.aborted && res?.url) {
          setUrl(res.url);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setUrl(null);
      });
    return () => {
      controller.abort();
    };
  }, [api, assetId, mediaUrl, projectId]);

  return url;
}

export function useFilmstripFrames(
  projectId: string | undefined,
  videoUrl: string | undefined,
  assetId: string | undefined,
  duration: number,
  zoom: number,
  api: ApiClient,
): FilmstripFrame[] {
  const [frames, setFrames] = useState<FilmstripFrame[]>([]);
  const blobUrlsRef = useRef<string[]>([]);

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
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
    const items = Array.from({ length: count }, (_, idx) => ({
      timestamp: (safeDuration * idx) / count,
    }));

    void api
      .extractFilmstrip(projectId, { videoUrl, assetId, items }, controller.signal)
      .then((res) => {
        const nextFrames: FilmstripFrame[] = [];
        const nextBlobs: string[] = [];
        const rawItems = Array.isArray(res?.items) ? res.items : [];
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
          if (u) {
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
  }, [api, assetId, count, projectId, safeDuration, videoUrl]);

  return frames;
}
