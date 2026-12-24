import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { apiClient } from "../../api/client";
import {
  DownloadIcon,
  HeartIcon,
  PlusIcon,
  TrashIcon,
  WaveformIcon,
} from "../../components/icons";
import { getLocale, t } from "../../i18n";
import { CatalogShell } from "./CatalogShell";
import {
  deriveAudioRelPath,
  isSafeSameOriginAudioUrl,
  r2AssetCacheStore,
  resolveSafeAudioUrl,
  type R2AssetStatus,
} from "./r2AssetCache";
import {
  classifyCatalogError,
  formatAudioDuration,
  normalizeRawCatalogItems,
  type CatalogCategory,
  type CatalogItem,
  type CatalogLoadStatus,
  type CatalogPanelBaseProps,
} from "./types";

function normalizeImportedAudioList(raw: unknown): CatalogItem[] {
  if (!Array.isArray(raw)) return [];
  const out: CatalogItem[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < raw.length; i += 1) {
    const entry = raw[i];
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const id = String(rec.id ?? `imported_${i}`).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const url =
      typeof rec.url === "string"
        ? rec.url
        : typeof rec.originalUrl === "string"
          ? rec.originalUrl
          : undefined;
    const durationNum = Number(rec.duration);
    out.push({
      id,
      name: String(rec.name ?? id).trim() || id,
      category: "imported",
      url,
      duration: Number.isFinite(durationNum) && durationNum > 0 ? durationNum : undefined,
      isLocal: true,
      metadata: rec,
    });
  }
  return out;
}

function mergeImportedAudio(primary: readonly CatalogItem[], secondary: readonly CatalogItem[]): CatalogItem[] {
  const seen = new Set<string>();
  const out: CatalogItem[] = [];
  for (const item of [...primary, ...secondary]) {
    const key = item.id || item.url || "";
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

const MAX_AUDIO_IMPORT_BYTES = 250 * 1024 * 1024;
const ALLOWED_AUDIO_EXT_RE = /\.(mp3|wav|m4a|aac|ogg|flac|webm)$/i;
const ALLOWED_AUDIO_MIME_SET = new Set([
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/aac",
  "audio/ogg",
  "audio/flac",
  "audio/x-flac",
  "audio/webm",
]);

function isValidAudioImportFile(file: File): boolean {
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_AUDIO_IMPORT_BYTES) {
    return false;
  }
  const mime = file.type.trim().toLowerCase();
  const hasAllowedExt = ALLOWED_AUDIO_EXT_RE.test(file.name.trim());
  const hasAllowedMime = ALLOWED_AUDIO_MIME_SET.has(mime);
  if (mime && !hasAllowedMime) return false;
  return hasAllowedExt || hasAllowedMime;
}

function extractProjectIdFromUrl(rawUrl: string | undefined): string | null {
  if (typeof rawUrl !== "string") return null;
  const match = /^\/projects\/([^/?#]+)\//.exec(rawUrl.trim());
  if (!match?.[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function isAudioOwnedByProject(
  item: CatalogItem,
  projectId: string | undefined,
  projectOwnedIds: ReadonlySet<string>,
): boolean {
  if (!projectId) return false;
  const urlProjectId = extractProjectIdFromUrl(item.url);
  if (urlProjectId !== null && urlProjectId !== projectId) return false;
  const metaProjectId =
    typeof item.metadata?.projectId === "string" ? item.metadata.projectId : null;
  if (metaProjectId !== null && metaProjectId !== projectId) return false;
  return urlProjectId === projectId || metaProjectId === projectId || projectOwnedIds.has(item.id);
}

function releaseAudioElement(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  try {
    audio.pause();
  } catch {
    // Ignore pause errors on detached media elements.
  }
  audio.removeAttribute("src");
  try {
    audio.load();
  } catch {
    // Media load() can be unsupported in headless DOM environments.
  }
}

function serializeImportedAudio(items: readonly CatalogItem[]): Array<Record<string, unknown>> {
  return items
    .filter((item) => {
      const rawUrl = typeof item.url === "string" ? item.url.trim() : "";
      return !rawUrl.startsWith("blob:");
    })
    .map((item) => ({
      ...item.metadata,
      id: item.id,
      name: item.name,
      url: item.url,
      duration: item.duration,
      category: "Imported",
    }));
}

function isLocalAudioItem(item: CatalogItem): boolean {
  if (item.isLocal || item.category.trim().toLowerCase() === "imported") return true;
  const rawUrl = item.url?.trim() ?? "";
  return (
    rawUrl.startsWith("blob:") ||
    rawUrl.startsWith("/projects/") ||
    rawUrl.startsWith("/uploads/")
  );
}

function PlayIcon() {
  return (
    <svg width={12} height={12} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M6 4l15 8-15 8V4z" />
    </svg>
  );
}

function StopIcon() {
  return (
    <svg width={12} height={12} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
    </svg>
  );
}

export type AudioCatalogPanelProps = CatalogPanelBaseProps;

export function AudioCatalogPanel({
  locale = getLocale(),
  api = apiClient,
  cacheStore = r2AssetCacheStore,
  items: itemsProp,
  categories: categoriesProp,
  favorites: favoritesProp,
  onApply,
  onPreview,
  onToggleFavorite,
  onDragStartPayload,
  projectId,
}: AudioCatalogPanelProps) {
  cacheStore.useVersion();

  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [importedItems, setImportedItems] = useState<CatalogItem[]>([]);
  const [localFavorites, setLocalFavorites] = useState<string[]>([]);
  const [status, setStatus] = useState<CatalogLoadStatus>(itemsProp ? "ready" : "loading");
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeIsError, setNoticeIsError] = useState(false);
  const [importing, setImporting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const pendingPreviewIdRef = useRef<string | null>(null);
  const playingIdRef = useRef<string | null>(null);
  const playingSrcRef = useRef<string | null>(null);
  const previewSeqRef = useRef(0);
  const importingRef = useRef(false);
  const deletingRef = useRef(false);
  const importedItemsRef = useRef<CatalogItem[]>([]);
  const settingsHydratedRef = useRef(false);
  const projectOwnedIdsRef = useRef<Set<string>>(new Set());
  const onPreviewRef = useRef(onPreview);
  onPreviewRef.current = onPreview;

  const stopPreview = useCallback((notify = true) => {
    const hadActive =
      pendingPreviewIdRef.current !== null || playingIdRef.current !== null;
    previewSeqRef.current += 1;
    pendingPreviewIdRef.current = null;
    playingIdRef.current = null;
    playingSrcRef.current = null;
    releaseAudioElement(audioRef.current);
    if (mountedRef.current) {
      setPlayingId(null);
    }
    if (notify && hadActive) {
      onPreviewRef.current?.(null);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const audio = audioRef.current;
    return () => {
      mountedRef.current = false;
      const wasActive =
        pendingPreviewIdRef.current !== null || playingIdRef.current !== null;
      previewSeqRef.current += 1;
      pendingPreviewIdRef.current = null;
      playingIdRef.current = null;
      playingSrcRef.current = null;
      releaseAudioElement(audio);
      if (wasActive) {
        onPreviewRef.current?.(null);
      }
    };
  }, []);

  useEffect(() => {
    void cacheStore.ensureLoaded();
  }, [cacheStore]);

  useEffect(() => {
    settingsHydratedRef.current = false;
    projectOwnedIdsRef.current = new Set();
    if (itemsProp) {
      setStatus("ready");
      return;
    }
    const controller = new AbortController();
    setStatus("loading");
    setNotice(null);
    setNoticeIsError(false);

    const loadAll = async () => {
      const [catalogRes, settingsRes, projectRes] = await Promise.allSettled([
        api.getR2Catalog("audio", false, controller.signal),
        api.getSettings(controller.signal),
        projectId ? api.getProject(projectId, controller.signal) : Promise.resolve(null),
      ]);
      if (controller.signal.aborted || !mountedRef.current) return;

      let nextCatalog: CatalogItem[] = [];
      let catalogError: "offline" | "error" | null = null;
      if (catalogRes.status === "fulfilled") {
        const res = catalogRes.value;
        const music = normalizeRawCatalogItems(res.music, "music").map((entry) => ({
          ...entry,
          category: "music",
          isMusic: true,
        }));
        const sfx = normalizeRawCatalogItems(res.sfx, "sfx").map((entry) => ({
          ...entry,
          category: "sfx",
          isMusic: false,
        }));
        nextCatalog = [...music, ...sfx];
        setCatalogItems(nextCatalog);
      } else {
        catalogError = classifyCatalogError(catalogRes.reason);
      }

      const fromProject =
        projectRes.status === "fulfilled" && projectRes.value
          ? normalizeImportedAudioList(
              (projectRes.value.project as Record<string, unknown> | undefined)?.importedAudio,
            )
          : [];
      if (projectId) {
        for (const entry of fromProject) {
          const urlProjectId = extractProjectIdFromUrl(entry.url);
          const metaProjectId =
            typeof entry.metadata?.projectId === "string" ? entry.metadata.projectId : null;
          if (
            (urlProjectId === null || urlProjectId === projectId) &&
            (metaProjectId === null || metaProjectId === projectId)
          ) {
            projectOwnedIdsRef.current.add(entry.id);
          }
        }
      }
      const fromSettings =
        settingsRes.status === "fulfilled"
          ? normalizeImportedAudioList(settingsRes.value.importedAudio)
          : [];
      if (settingsRes.status === "fulfilled") {
        settingsHydratedRef.current = true;
      }

      const hydratedImported = mergeImportedAudio(fromProject, fromSettings);
      setImportedItems((prev) => {
        const merged = mergeImportedAudio(prev, hydratedImported);
        importedItemsRef.current = merged;
        return merged;
      });

      const hasVisibleTracks =
        nextCatalog.length > 0 ||
        hydratedImported.length > 0 ||
        importedItemsRef.current.length > 0;
      if (catalogError) {
        if (hasVisibleTracks) {
          setStatus("ready");
          setNotice(
            t(
              catalogError === "offline" ? "catalog.offline" : "catalog.error",
              undefined,
              localeRef.current,
            ),
          );
          setNoticeIsError(true);
        } else {
          setStatus(catalogError);
        }
      } else {
        setStatus("ready");
      }
    };

    void loadAll();
    return () => {
      controller.abort();
    };
  }, [api, itemsProp, projectId, reloadTick]);

  const mergedItems = useMemo(() => {
    const base = itemsProp ? [...itemsProp] : catalogItems;
    return mergeImportedAudio(importedItems, base);
  }, [catalogItems, importedItems, itemsProp]);

  const favorites = favoritesProp ?? localFavorites;

  const categories = useMemo<readonly CatalogCategory[]>(
    () =>
      categoriesProp ?? [
        { id: "music", label: t("catalog.music", undefined, locale) },
        { id: "sfx", label: t("catalog.sfx", undefined, locale) },
        { id: "imported", label: t("catalog.imported", undefined, locale) },
      ],
    [categoriesProp, locale],
  );

  const getAssetStatus = useCallback(
    (item: CatalogItem): R2AssetStatus => {
      if (isLocalAudioItem(item)) return "cached";
      const rel = deriveAudioRelPath(item);
      if (!rel) return "idle";
      return cacheStore.getStatus(rel);
    },
    [cacheStore],
  );

  const getAssetError = useCallback(
    (item: CatalogItem): string | null => {
      if (isLocalAudioItem(item)) return null;
      const rel = deriveAudioRelPath(item);
      return rel ? cacheStore.getError(rel) : null;
    },
    [cacheStore],
  );

  const handleDownloadAsset = useCallback(
    (item: CatalogItem) => {
      const rel = deriveAudioRelPath(item);
      if (!rel) {
        setNotice(t("catalog.previewBlockedOffline", undefined, locale));
        setNoticeIsError(true);
        return;
      }
      void cacheStore.prefetch(rel).then((res) => {
        if (!res.ok && mountedRef.current) {
          setNotice(t("catalog.downloadFailed", { error: res.error }, locale));
          setNoticeIsError(true);
        }
      });
    },
    [cacheStore, locale],
  );

  const playSafeUrl = useCallback(
    (item: CatalogItem, safeUrl: string) => {
      if (!isSafeSameOriginAudioUrl(safeUrl)) {
        stopPreview();
        setNotice(t("catalog.previewBlockedOffline", undefined, locale));
        setNoticeIsError(true);
        return;
      }
      const seq = (previewSeqRef.current += 1);
      pendingPreviewIdRef.current = item.id;
      playingIdRef.current = item.id;
      playingSrcRef.current = safeUrl;
      setNotice(null);
      setNoticeIsError(false);
      setPlayingId(item.id);
      onPreviewRef.current?.(item);
      const audio = audioRef.current;
      if (audio) {
        audio.setAttribute("src", safeUrl);
        const playResult = audio.play();
        if (playResult && typeof playResult.catch === "function") {
          playResult.catch((err: unknown) => {
            if (
              !mountedRef.current ||
              previewSeqRef.current !== seq ||
              pendingPreviewIdRef.current !== item.id
            ) {
              return;
            }
            const isAbort = err instanceof Error && err.name === "AbortError";
            stopPreview();
            if (!isAbort) {
              setNotice(t("catalog.previewFailed", undefined, locale));
              setNoticeIsError(true);
            }
          });
        }
      }
    },
    [locale, stopPreview],
  );

  const handleAudioError = useCallback(() => {
    const audio = audioRef.current;
    const activeId = playingIdRef.current;
    if (!mountedRef.current || !activeId) return;
    if (!audio || audio.getAttribute("src") !== playingSrcRef.current) return;
    if (pendingPreviewIdRef.current !== activeId) return;
    setNotice(t("catalog.previewFailed", undefined, locale));
    setNoticeIsError(true);
    stopPreview();
  }, [locale, stopPreview]);

  const handleTogglePreview = useCallback(
    (item: CatalogItem) => {
      if (pendingPreviewIdRef.current === item.id || playingIdRef.current === item.id) {
        stopPreview();
        return;
      }
      const localOrCached = resolveSafeAudioUrl(item, cacheStore);
      if (localOrCached) {
        stopPreview(false);
        playSafeUrl(item, localOrCached);
        return;
      }
      stopPreview();
      const rel = deriveAudioRelPath(item);
      if (!rel) {
        setNotice(t("catalog.previewBlockedOffline", undefined, locale));
        setNoticeIsError(true);
        return;
      }
      pendingPreviewIdRef.current = item.id;
      void cacheStore.prefetch(rel).then((res) => {
        if (!mountedRef.current || pendingPreviewIdRef.current !== item.id) return;
        if (!res.ok) {
          stopPreview();
          setNotice(t("catalog.downloadFailed", { error: res.error }, locale));
          setNoticeIsError(true);
          return;
        }
        const safeUrl = isSafeSameOriginAudioUrl(res.url) ? res.url : `/public/${res.relPath}`;
        playSafeUrl(item, safeUrl);
      });
    },
    [cacheStore, locale, playSafeUrl, stopPreview],
  );

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || importingRef.current || deletingRef.current) return;
    if (!projectId) {
      setNotice(t("catalog.importRequiresProject", undefined, locale));
      setNoticeIsError(true);
      return;
    }
    if (!isValidAudioImportFile(file)) {
      setNotice(t("catalog.importFailed", undefined, locale));
      setNoticeIsError(true);
      return;
    }

    importingRef.current = true;
    setImporting(true);
    setNotice(null);
    setNoticeIsError(false);
    try {
      const res = await api.uploadProjectStream(projectId, file, {
        fileName: file.name,
        type: "audio",
        source: "audio_tab",
      });
      if (!mountedRef.current) return;
      const rawAsset = res.asset as Record<string, unknown>;
      const uploadedItem: CatalogItem = {
        id: String(rawAsset.id ?? `audio_${Date.now()}`),
        name: String(rawAsset.name ?? file.name),
        category: "imported",
        url: typeof rawAsset.url === "string" ? rawAsset.url : undefined,
        duration: Number.isFinite(Number(rawAsset.duration)) ? Number(rawAsset.duration) : undefined,
        isLocal: true,
        metadata: rawAsset,
      };
      const urlProjectId = extractProjectIdFromUrl(uploadedItem.url);
      if (urlProjectId === null || urlProjectId === projectId) {
        projectOwnedIdsRef.current.add(uploadedItem.id);
      }
      const nextImported = mergeImportedAudio([uploadedItem], importedItemsRef.current);
      importedItemsRef.current = nextImported;
      setImportedItems((prev) => mergeImportedAudio([uploadedItem], prev));
      if (!itemsProp && settingsHydratedRef.current) {
        try {
          await api.saveSettings({ importedAudio: serializeImportedAudio(nextImported) });
        } catch {
          if (mountedRef.current) {
            setNotice(t("catalog.saveFailed", undefined, locale));
            setNoticeIsError(true);
          }
        }
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setNotice(
        err instanceof Error && err.message
          ? err.message
          : t("catalog.importFailed", undefined, locale),
      );
      setNoticeIsError(true);
    } finally {
      importingRef.current = false;
      if (mountedRef.current) setImporting(false);
    }
  };

  const handleDeleteImported = async (item: CatalogItem) => {
    if (!projectId || importingRef.current || deletingRef.current) return;
    if (!isAudioOwnedByProject(item, projectId, projectOwnedIdsRef.current)) return;

    deletingRef.current = true;
    setDeletingId(item.id);
    setNotice(null);
    setNoticeIsError(false);
    if (playingIdRef.current === item.id || pendingPreviewIdRef.current === item.id) {
      stopPreview();
    }
    try {
      await api.deleteProjectAsset(projectId, { assetId: item.id, url: item.url });
      if (!mountedRef.current) return;
      projectOwnedIdsRef.current.delete(item.id);
      const nextImported = importedItemsRef.current.filter((entry) => entry.id !== item.id);
      importedItemsRef.current = nextImported;
      setImportedItems((prev) => prev.filter((entry) => entry.id !== item.id));
      if (!itemsProp && settingsHydratedRef.current) {
        try {
          await api.saveSettings({ importedAudio: serializeImportedAudio(nextImported) });
        } catch {
          if (mountedRef.current) {
            setNotice(t("catalog.saveFailed", undefined, locale));
            setNoticeIsError(true);
          }
        }
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setNotice(
        err instanceof Error && err.message
          ? err.message
          : t("catalog.deleteFailed", undefined, locale),
      );
      setNoticeIsError(true);
    } finally {
      deletingRef.current = false;
      if (mountedRef.current) setDeletingId(null);
    }
  };

  const handleToggleFavorite = useCallback(
    (itemId: string, nextFavorites: string[]) => {
      if (onToggleFavorite) {
        onToggleFavorite(itemId, nextFavorites);
      } else {
        setLocalFavorites(nextFavorites);
      }
    },
    [onToggleFavorite],
  );

  const getAudioAssetUrl = useCallback(
    (item: CatalogItem) => resolveSafeAudioUrl(item, cacheStore),
    [cacheStore],
  );

  const isBusy = importing || deletingId !== null;

  const importButton = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,.webm,audio/*"
        disabled={!projectId || isBusy}
        className="catalog-visually-hidden"
        aria-label={t("catalog.importAudio", undefined, locale)}
        onChange={handleImportFile}
      />
      <button
        type="button"
        className="btn-secondary"
        data-audio-import="true"
        disabled={!projectId || isBusy}
        title={!projectId ? t("catalog.importRequiresProject", undefined, locale) : undefined}
        onClick={() => fileInputRef.current?.click()}
      >
        {importing ? <span className="catalog-spinner" aria-hidden="true" /> : <WaveformIcon width={14} height={14} />}
        <span>
          {importing
            ? t("catalog.importingAudio", undefined, locale)
            : t("catalog.importAudio", undefined, locale)}
        </span>
      </button>
    </>
  );

  return (
    <>
      <audio
        ref={audioRef}
        preload="none"
        onEnded={() => stopPreview()}
        onError={handleAudioError}
      />
      <CatalogShell
        heading={t("catalog.audioTitle", undefined, locale)}
        locale={locale}
        items={mergedItems}
        categories={categories}
        favorites={favorites}
        status={status}
        notice={notice}
        noticeIsError={noticeIsError}
        searchPlaceholder={t("catalog.searchAudio", undefined, locale)}
        emptyMessage={t("catalog.noAudio", undefined, locale)}
        layout="list"
        dragType="catcut/audio"
        toolbarExtra={importButton}
        onRetry={() => setReloadTick((prev) => prev + 1)}
        onApply={onApply}
        onPreview={onPreview}
        onToggleFavorite={handleToggleFavorite}
        onDragStartPayload={onDragStartPayload}
        getAssetStatus={getAssetStatus}
        getAssetError={getAssetError}
        getAssetUrl={getAudioAssetUrl}
        onDownloadAsset={handleDownloadAsset}
        renderItem={({
          item,
          isFavorite,
          assetStatus,
          canApply,
          toggleFavorite,
          triggerPrimaryAction,
          handleDragStart,
        }) => {
          const isPlaying = playingId === item.id;
          const isImported = isLocalAudioItem(item);
          const durationText = formatAudioDuration(item.duration);
          const actionLabel =
            assetStatus === "downloading"
              ? t("catalog.downloading", undefined, locale)
              : assetStatus === "error"
                ? t("catalog.retryDownload", undefined, locale)
                : assetStatus === "idle"
                  ? t("catalog.download", undefined, locale)
                  : t("catalog.addToTrack", undefined, locale);

          return (
            <article
              key={item.id}
              role="listitem"
              className="catalog-audio-row"
              draggable={canApply}
              data-catalog-card={item.id}
              onDragStart={handleDragStart}
            >
              <button
                type="button"
                className={`catalog-icon-btn${isPlaying ? " catalog-icon-btn-active" : ""}`}
                aria-pressed={isPlaying}
                aria-label={
                  isPlaying
                    ? t("catalog.stopPreview", undefined, locale)
                    : t("catalog.playPreview", { name: item.name }, locale)
                }
                data-audio-preview={item.id}
                onClick={() => handleTogglePreview(item)}
              >
                {isPlaying ? <StopIcon /> : <PlayIcon />}
              </button>

              <div className="catalog-audio-info">
                <p className="catalog-card-title" title={item.name}>
                  {item.name}
                </p>
                {durationText && <p className="catalog-card-sub">{durationText}</p>}
              </div>

              <div className="catalog-audio-actions">
                <button
                  type="button"
                  className={`catalog-icon-btn${isFavorite ? " catalog-icon-btn-active" : ""}`}
                  aria-pressed={isFavorite}
                  aria-label={
                    isFavorite
                      ? t("catalog.removeFromFavorites", undefined, locale)
                      : t("catalog.addToFavorites", undefined, locale)
                  }
                  data-catalog-fav={item.id}
                  onClick={toggleFavorite}
                >
                  <HeartIcon width={12} height={12} fill={isFavorite ? "currentColor" : "none"} />
                </button>

                {isImported && isAudioOwnedByProject(item, projectId, projectOwnedIdsRef.current) && (
                  <button
                    type="button"
                    className="catalog-icon-btn catalog-icon-btn-danger"
                    disabled={isBusy}
                    aria-label={t("catalog.deleteAudio", { name: item.name }, locale)}
                    data-audio-delete={item.id}
                    onClick={() => void handleDeleteImported(item)}
                  >
                    <TrashIcon width={12} height={12} />
                  </button>
                )}

                <button
                  type="button"
                  className={`catalog-action-btn${canApply ? " catalog-action-btn-primary" : ""}${assetStatus === "error" ? " catalog-action-btn-error" : ""}`}
                  disabled={assetStatus === "downloading"}
                  aria-busy={assetStatus === "downloading"}
                  aria-label={canApply ? t("catalog.applyItem", { name: item.name }, locale) : actionLabel}
                  data-catalog-action={item.id}
                  data-asset-status={assetStatus}
                  onClick={triggerPrimaryAction}
                >
                  {assetStatus === "downloading" ? (
                    <span className="catalog-spinner" aria-hidden="true" />
                  ) : assetStatus === "idle" || assetStatus === "error" ? (
                    <DownloadIcon width={12} height={12} />
                  ) : (
                    <PlusIcon width={12} height={12} />
                  )}
                  <span>{actionLabel}</span>
                </button>
              </div>
            </article>
          );
        }}
      />
    </>
  );
}
