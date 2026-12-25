import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import type { MediaAsset, OverlayClip, Segment } from "../../../../shared/contracts/domain/project";
import type { BrollFile } from "../../../../shared/contracts/http/schemas";
import type { ApiClient } from "../../api/client";
import { ArrowUpDownIcon, FolderOpenIcon, PlusIcon, TrashIcon } from "../../components/icons";
import type { Locale } from "../../i18n";
import { tEditor } from "../../i18n/namespaces/editor";
import { isSafeLocalImageUrl, isSafeProjectThumbnailUrl } from "../../platform/bridge";
import { ReplaceMediaModal } from "../editor-modals/ReplaceMediaModal";
import { editorStore } from "./editorStore";

export type MediaTypeFilter = "all" | "video" | "audio" | "image" | "broll";
export type MediaSortMode = "name" | "date" | "duration" | "type" | "size";

export interface MediaBinPanelProps {
  projectId: string;
  projectName: string;
  mediaAssets: readonly MediaAsset[];
  segments: readonly Segment[];
  overlayClips: readonly OverlayClip[];
  api: ApiClient;
  locale: Locale;
  importTrigger?: number;
  onPreviewAsset: (asset: MediaAsset) => void;
  onAddToTimeline: (asset: {
    id: string;
    name: string;
    type: string;
    url: string;
    duration?: number;
  }) => void;
  onMediaAssetsChanged: (nextAssets: MediaAsset[]) => void;
}

function getAssetName(asset: MediaAsset): string {
  const rawName = (asset as Record<string, unknown>).name;
  if (typeof rawName === "string" && rawName.trim().length > 0) return rawName.trim();
  const src = asset.filePath || asset.url || asset.id;
  const parts = src.split(/[\\/]/);
  return parts[parts.length - 1] || asset.id;
}

function getAssetType(asset: MediaAsset): "video" | "audio" | "image" {
  const t = (asset.type || "").toLowerCase();
  if (t.includes("audio")) return "audio";
  if (t.includes("image")) return "image";
  return "video";
}

function getAssetDuration(asset: MediaAsset): number {
  const d = Number((asset as Record<string, unknown>).duration);
  return Number.isFinite(d) && d > 0 ? d : 0;
}

function getAssetSize(asset: MediaAsset): number {
  const s = Number((asset as Record<string, unknown>).sizeBytes ?? (asset as Record<string, unknown>).size);
  return Number.isFinite(s) && s > 0 ? s : 0;
}

function getAssetDate(asset: MediaAsset, fallbackIndex: number): number {
  const raw = (asset as Record<string, unknown>).addedAt ?? (asset as Record<string, unknown>).createdAt;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const parsed = Date.parse(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallbackIndex;
}

function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function isAssetUsedOnTimeline(
  asset: MediaAsset,
  segments: readonly Segment[],
  overlayClips: readonly OverlayClip[],
): boolean {
  const urls = new Set(
    [asset.url, asset.originalUrl, asset.localUrl].filter(
      (u): u is string => typeof u === "string" && u.length > 0,
    ),
  );
  const matches = (item: { assetId?: string; url?: string; originalUrl?: string; localUrl?: string }) =>
    item.assetId === asset.id ||
    (typeof item.url === "string" && urls.has(item.url)) ||
    (typeof item.originalUrl === "string" && urls.has(item.originalUrl)) ||
    (typeof item.localUrl === "string" && urls.has(item.localUrl));

  return segments.some(matches) || overlayClips.some(matches);
}

function getSafeThumbUrl(asset: MediaAsset): string | null {
  const candidates = [asset.canonicalPoster, asset.thumbnailUrl];
  for (const cand of candidates) {
    if (isSafeProjectThumbnailUrl(cand) || isSafeLocalImageUrl(cand)) {
      return cand;
    }
  }
  if (getAssetType(asset) === "image") {
    const imgUrl = asset.url || asset.localUrl;
    if (isSafeProjectThumbnailUrl(imgUrl) || isSafeLocalImageUrl(imgUrl)) {
      return imgUrl;
    }
  }
  return null;
}

export function MediaBinPanel({
  projectId,
  projectName,
  mediaAssets,
  segments,
  overlayClips,
  api,
  locale,
  importTrigger = 0,
  onPreviewAsset,
  onAddToTimeline,
  onMediaAssetsChanged,
}: MediaBinPanelProps) {
  const [filter, setFilter] = useState<MediaTypeFilter>("all");
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<MediaSortMode>("date");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [showLinkForm, setShowLinkForm] = useState(false);
  const [linkPath, setLinkPath] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingDeleteAsset, setPendingDeleteAsset] = useState<MediaAsset | null>(null);
  const [replaceTarget, setReplaceTarget] = useState<MediaAsset | null>(null);
  const [brollFiles, setBrollFiles] = useState<BrollFile[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const brollInputRef = useRef<HTMLInputElement | null>(null);
  const sortWrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sortMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (sortWrapRef.current && !sortWrapRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [sortMenuOpen]);

  useEffect(() => {
    if (importTrigger > 0) {
      fileInputRef.current?.click();
    }
  }, [importTrigger]);

  useEffect(() => {
    if (typeof api.getBrollFiles !== "function") return;
    const controller = new AbortController();
    void api
      .getBrollFiles(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted) {
          setBrollFiles(Array.isArray(res.files) ? res.files : []);
        }
      })
      .catch(() => {
        // B-roll list is optional when endpoint is unavailable.
      });
    return () => controller.abort();
  }, [api]);

  const filteredAssets = useMemo(() => {
    if (filter === "broll") return [];
    const query = search.trim().toLowerCase();
    const indexed = mediaAssets.map((asset, idx) => ({ asset, idx }));
    const matching = indexed.filter(({ asset }) => {
      if (filter !== "all" && getAssetType(asset) !== filter) return false;
      if (query && !getAssetName(asset).toLowerCase().includes(query)) return false;
      return true;
    });

    matching.sort((a, b) => {
      let cmp = 0;
      if (sortMode === "name") {
        cmp = getAssetName(a.asset).localeCompare(getAssetName(b.asset), locale, {
          numeric: true,
          sensitivity: "base",
        });
      } else if (sortMode === "duration") {
        cmp = getAssetDuration(a.asset) - getAssetDuration(b.asset);
      } else if (sortMode === "type") {
        cmp = getAssetType(a.asset).localeCompare(getAssetType(b.asset));
      } else if (sortMode === "size") {
        cmp = getAssetSize(a.asset) - getAssetSize(b.asset);
      } else {
        cmp = getAssetDate(a.asset, a.idx) - getAssetDate(b.asset, b.idx);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return matching.map((entry) => entry.asset);
  }, [filter, locale, mediaAssets, search, sortDir, sortMode]);

  const uploadFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setNotice(null);
    setBusy(true);
    try {
      let latestAssets = [...(editorStore.getState().project?.mediaAssets ?? mediaAssets)];
      for (const file of files) {
        const mimeType = file.type || "";
        const mediaType = mimeType.startsWith("audio/")
          ? "audio"
          : mimeType.startsWith("image/")
            ? "image"
            : "video";
        const res = await api.uploadProjectStream(projectId, file, {
          fileName: file.name,
          type: mediaType,
          projectName,
        });
        if (Array.isArray(res.mediaAssets) && res.mediaAssets.length > 0) {
          latestAssets = res.mediaAssets as MediaAsset[];
        } else if (res.asset) {
          latestAssets = [...latestAssets, res.asset as MediaAsset];
        }
      }
      onMediaAssetsChanged(latestAssets);
    } catch (err) {
      setNotice(err instanceof Error && err.message ? err.message : tEditor("editor.media.uploadFailed", undefined, locale));
    } finally {
      setBusy(false);
    }
  };

  const handleUploadChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    await uploadFiles(files);
  };

  const handleDropFiles = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const files = Array.from(event.dataTransfer?.files ?? []);
    void uploadFiles(files);
  };

  const handleLinkSubmit = async () => {
    const trimmed = linkPath.trim();
    if (!trimmed) return;
    setNotice(null);
    setBusy(true);
    try {
      const res = await api.linkProjectMedia(projectId, {
        filePath: trimmed,
        projectName,
      });
      const latestAssets = editorStore.getState().project?.mediaAssets ?? mediaAssets;
      onMediaAssetsChanged([...latestAssets, res.asset as MediaAsset]);
      setLinkPath("");
      setShowLinkForm(false);
    } catch (err) {
      setNotice(err instanceof Error && err.message ? err.message : tEditor("editor.media.linkFailed", undefined, locale));
    } finally {
      setBusy(false);
    }
  };

  const executeDelete = async (asset: MediaAsset) => {
    setNotice(null);
    setBusy(true);
    try {
      await api.deleteProjectAsset(projectId, {
        assetId: asset.id,
        url: asset.url,
      });
      const urls = new Set(
        [asset.url, asset.originalUrl, asset.localUrl].filter(
          (u): u is string => typeof u === "string" && u.length > 0,
        ),
      );
      const keepsItem = (item: { assetId?: string; url?: string; originalUrl?: string; localUrl?: string }) =>
        item.assetId !== asset.id &&
        !(typeof item.url === "string" && urls.has(item.url)) &&
        !(typeof item.originalUrl === "string" && urls.has(item.originalUrl)) &&
        !(typeof item.localUrl === "string" && urls.has(item.localUrl));

      editorStore.applyCommand((curr) => ({
        project: curr.project
          ? {
              ...curr.project,
              mediaAssets: (curr.project.mediaAssets ?? []).filter((a) => a.id !== asset.id),
            }
          : null,
        timelines: curr.timelines.map((tl) => ({
          ...tl,
          segments: (tl.segments ?? []).filter(keepsItem),
          overlayClips: (tl.overlayClips ?? []).filter(keepsItem),
        })),
        segments: curr.segments.filter(keepsItem),
        overlayClips: curr.overlayClips.filter(keepsItem),
      }));
      setPendingDeleteAsset(null);
    } catch (err) {
      setNotice(err instanceof Error && err.message ? err.message : tEditor("editor.media.deleteFailed", undefined, locale));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteClick = (asset: MediaAsset) => {
    const timelines = editorStore.getState().timelines;
    const usedInOtherTimeline = timelines.some((tl) =>
      isAssetUsedOnTimeline(asset, tl.segments ?? [], tl.overlayClips ?? []),
    );
    if (isAssetUsedOnTimeline(asset, segments, overlayClips) || usedInOtherTimeline) {
      setPendingDeleteAsset(asset);
      return;
    }
    void executeDelete(asset);
  };

  const handleRevealInFolder = async (asset: MediaAsset) => {
    setNotice(null);
    try {
      await api.revealInFolder({
        filePath: asset.filePath,
        url: asset.url,
        projectId,
      });
    } catch (err) {
      setNotice(err instanceof Error && err.message ? err.message : tEditor("editor.media.revealFailed", undefined, locale));
    }
  };

  const handleBrollUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setNotice(null);
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const CHUNK_SIZE = 0x8000;
      const chunks: string[] = [];
      for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
        chunks.push(String.fromCharCode(...bytes.subarray(i, i + CHUNK_SIZE)));
      }
      const base64 = btoa(chunks.join(""));
      const res = await api.uploadBroll({ name: file.name, base64 });
      setBrollFiles((prev) => [...prev, res.file]);
    } catch (err) {
      setNotice(err instanceof Error && err.message ? err.message : tEditor("editor.media.uploadFailed", undefined, locale));
    }
  };

  const handleBrollDelete = async (file: BrollFile) => {
    try {
      await api.deleteBroll(file.name);
      setBrollFiles((prev) => prev.filter((item) => item.id !== file.id && item.name !== file.name));
    } catch (err) {
      setNotice(err instanceof Error && err.message ? err.message : tEditor("editor.media.deleteFailed", undefined, locale));
    }
  };

  const isEmptyBin = mediaAssets.length === 0 && filter !== "broll";

  return (
    <div
      className="mediabin-root"
      data-testid="media-bin-panel"
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes("Files")) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDropFiles}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        hidden
        data-testid="mediabin-file-input"
        accept="video/*,audio/*,image/*"
        onChange={(e) => void handleUploadChange(e)}
      />

      {isEmptyBin ? (
        <div
          className={`mediabin-empty-dropzone${dragOver ? " mediabin-empty-dropzone-active" : ""}`}
          data-testid="mediabin-empty-dropzone"
        >
          <button
            type="button"
            className="mediabin-empty-import-btn"
            data-testid="mediabin-import-btn"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
          >
            <span className="mediabin-import-plus" aria-hidden="true">
              <PlusIcon width={12} height={12} />
            </span>
            <span>{tEditor("editor.media.importButton", undefined, locale)}</span>
          </button>
          <p className="mediabin-empty-hint" data-testid="mediabin-empty">
            {tEditor("editor.media.dragDropHint", undefined, locale)}
          </p>
        </div>
      ) : (
        <>
          <div className="mediabin-toolbar">
            <button
              type="button"
              className="mediabin-import-pill"
              data-testid="mediabin-import-btn"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <span className="mediabin-import-plus" aria-hidden="true">
                <PlusIcon width={10} height={10} />
              </span>
              <span>{tEditor("editor.media.importButton", undefined, locale)}</span>
            </button>

            <div className="mediabin-filters" role="group" aria-label={tEditor("editor.media.title", undefined, locale)}>
              {(["all", "video", "audio", "image", "broll"] as const).map((tab) => {
                const keyMap = {
                  all: "editor.media.filterAll",
                  video: "editor.media.filterVideo",
                  audio: "editor.media.filterAudio",
                  image: "editor.media.filterImage",
                  broll: "editor.media.filterBroll",
                } as const;
                return (
                  <button
                    key={tab}
                    type="button"
                    data-testid={`mediabin-filter-${tab}`}
                    className={`mediabin-chip${filter === tab ? " mediabin-chip-active" : ""}`}
                    onClick={() => setFilter(tab)}
                  >
                    {tEditor(keyMap[tab], undefined, locale)}
                  </button>
                );
              })}
            </div>

            <div className="mediabin-toolbar-right">
              <input
                type="search"
                className="mediabin-search-input"
                data-testid="mediabin-search"
                aria-label={tEditor("editor.media.searchPlaceholder", undefined, locale)}
                placeholder={tEditor("editor.media.searchPlaceholder", undefined, locale)}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <div className="mediabin-sort-wrap" ref={sortWrapRef}>
                <button
                  type="button"
                  className={`mediabin-sort-btn${sortMenuOpen ? " mediabin-sort-btn-active" : ""}`}
                  data-testid="mediabin-sort-trigger"
                  aria-expanded={sortMenuOpen}
                  aria-label={tEditor("editor.media.sortMenuAria", undefined, locale)}
                  title={tEditor("editor.media.sortMenuAria", undefined, locale)}
                  onClick={() => setSortMenuOpen((o) => !o)}
                >
                  <ArrowUpDownIcon width={12} height={12} />
                </button>
                {sortMenuOpen ? (
                  <div className="mediabin-sort-popover" data-testid="mediabin-sort-popover">
                    <div className="mediabin-controls">
                      <select
                        className="form-input"
                        data-testid="mediabin-sort-mode"
                        aria-label={tEditor("editor.media.sortLabel", undefined, locale)}
                        value={sortMode}
                        onChange={(e) => setSortMode(e.target.value as MediaSortMode)}
                      >
                        <option value="name">{tEditor("editor.media.sortName", undefined, locale)}</option>
                        <option value="date">{tEditor("editor.media.sortDate", undefined, locale)}</option>
                        <option value="duration">{tEditor("editor.media.sortDuration", undefined, locale)}</option>
                        <option value="type">{tEditor("editor.media.sortType", undefined, locale)}</option>
                        <option value="size">{tEditor("editor.media.sortSize", undefined, locale)}</option>
                      </select>
                      <button
                        type="button"
                        className="btn-secondary"
                        data-testid="mediabin-sort-dir"
                        aria-label={
                          sortDir === "asc"
                            ? tEditor("editor.media.sortAsc", undefined, locale)
                            : tEditor("editor.media.sortDesc", undefined, locale)
                        }
                        onClick={() => setSortDir((d) => (d === "asc" ? "desc" : "asc"))}
                      >
                        {sortDir === "asc" ? "↑" : "↓"}
                      </button>
                    </div>
                    <button
                      type="button"
                      className="btn-secondary"
                      data-testid="mediabin-link-toggle"
                      disabled={busy}
                      onClick={() => {
                        setShowLinkForm((v) => !v);
                        setSortMenuOpen(false);
                      }}
                    >
                      {tEditor("editor.media.linkButton", undefined, locale)}
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {showLinkForm ? (
            <div className="mediabin-link-form" data-testid="mediabin-link-form">
              <input
                type="text"
                className="form-input"
                data-testid="mediabin-link-input"
                placeholder={tEditor("editor.media.linkPathPlaceholder", undefined, locale)}
                value={linkPath}
                onChange={(e) => setLinkPath(e.target.value)}
              />
              <button
                type="button"
                className="btn-primary"
                data-testid="mediabin-link-submit"
                disabled={busy || !linkPath.trim()}
                onClick={() => void handleLinkSubmit()}
              >
                {tEditor("editor.media.linkSubmit", undefined, locale)}
              </button>
            </div>
          ) : null}
        </>
      )}

      {notice ? (
        <div className="notice-box notice-error" role="alert" data-testid="mediabin-notice">
          {notice}
        </div>
      ) : null}

      {pendingDeleteAsset ? (
        <div className="notice-box" role="alertdialog" data-testid="mediabin-delete-confirm">
          <p>{tEditor("editor.media.confirmDeleteInUse", undefined, locale)}</p>
          <div className="mediabin-card-actions">
            <button
              type="button"
              className="btn-danger"
              disabled={busy}
              data-testid="mediabin-delete-confirm-yes"
              onClick={() => void executeDelete(pendingDeleteAsset)}
            >
              {tEditor("editor.media.confirmDeleteYes", undefined, locale)}
            </button>
            <button
              type="button"
              className="btn-secondary"
              data-testid="mediabin-delete-confirm-cancel"
              onClick={() => setPendingDeleteAsset(null)}
            >
              {tEditor("editor.media.confirmDeleteCancel", undefined, locale)}
            </button>
          </div>
        </div>
      ) : null}

      {!isEmptyBin && filter !== "broll" ? (
        filteredAssets.length === 0 ? (
          <p className="editor-slot-muted" data-testid="mediabin-empty">
            {tEditor("editor.media.noMatches", undefined, locale)}
          </p>
        ) : (
          <div className="mediabin-grid" data-testid="mediabin-grid">
            {filteredAssets.map((asset) => {
              const name = getAssetName(asset);
              const thumb = getSafeThumbUrl(asset);
              const dur = getAssetDuration(asset);
              const isMissing = Boolean(asset.isMissing || asset.mediaLost);
              const isAdded = isAssetUsedOnTimeline(asset, segments, overlayClips);
              const proxyStatus = asset.proxyStatus;
              const assetUrl = asset.url || asset.localUrl || asset.originalUrl || "";
              return (
                <div
                  key={asset.id}
                  className="mediabin-card"
                  data-testid={`mediabin-card-${asset.id}`}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer?.setData(
                      "application/json",
                      JSON.stringify({
                        id: asset.id,
                        name,
                        type: getAssetType(asset),
                        url: assetUrl,
                        duration: dur || 5,
                      }),
                    );
                  }}
                >
                  <button
                    type="button"
                    className="mediabin-thumb-btn"
                    data-testid={`mediabin-preview-${asset.id}`}
                    aria-label={tEditor("editor.media.previewAction", undefined, locale)}
                    onClick={() => onPreviewAsset(asset)}
                  >
                    {thumb ? <img src={thumb} alt={name} className="mediabin-thumb-img" /> : <span>{getAssetType(asset)}</span>}
                    {isMissing ? (
                      <span className="mediabin-badge-missing" data-testid={`mediabin-missing-${asset.id}`}>
                        {tEditor("editor.media.missingBadge", undefined, locale)}
                      </span>
                    ) : isAdded ? (
                      <span className="mediabin-badge-added" data-testid={`mediabin-added-${asset.id}`}>
                        {tEditor("editor.media.addedBadge", undefined, locale)}
                      </span>
                    ) : null}
                    {proxyStatus === "ready" ? (
                      <span className="mediabin-badge-proxy" data-testid={`mediabin-proxy-${asset.id}`}>
                        {tEditor("editor.media.proxyBadge", undefined, locale)}
                      </span>
                    ) : proxyStatus === "generating" ? (
                      <span className="mediabin-badge-proxy mediabin-badge-proxy-generating">
                        {tEditor("editor.media.proxyGeneratingBadge", undefined, locale)}
                      </span>
                    ) : null}
                    {dur > 0 ? <span className="mediabin-badge-duration">{formatDuration(dur)}</span> : null}
                  </button>
                  <div className="mediabin-card-name" title={name}>
                    {name}
                  </div>
                  <div className="mediabin-card-actions">
                    <button
                      type="button"
                      className="mediabin-icon-btn"
                      data-testid={`mediabin-add-${asset.id}`}
                      title={tEditor("editor.media.addToTimeline", undefined, locale)}
                      aria-label={tEditor("editor.media.addToTimeline", undefined, locale)}
                      onClick={() =>
                        onAddToTimeline({
                          id: asset.id,
                          name,
                          type: getAssetType(asset),
                          url: assetUrl,
                          duration: dur || 5,
                        })
                      }
                    >
                      <PlusIcon width={12} height={12} />
                    </button>
                    <button
                      type="button"
                      className="mediabin-icon-btn"
                      data-testid={`mediabin-reveal-${asset.id}`}
                      title={tEditor("editor.media.revealInFolder", undefined, locale)}
                      aria-label={tEditor("editor.media.revealInFolder", undefined, locale)}
                      onClick={() => void handleRevealInFolder(asset)}
                    >
                      <FolderOpenIcon width={12} height={12} />
                    </button>
                    <button
                      type="button"
                      className="mediabin-icon-btn"
                      data-testid={`mediabin-replace-${asset.id}`}
                      title={tEditor("editor.media.replaceMedia", undefined, locale)}
                      aria-label={tEditor("editor.media.replaceMedia", undefined, locale)}
                      onClick={() => setReplaceTarget(asset)}
                    >
                      {tEditor("editor.media.replaceMedia", undefined, locale)}
                    </button>
                    <button
                      type="button"
                      className="mediabin-icon-btn"
                      disabled={busy}
                      data-testid={`mediabin-delete-${asset.id}`}
                      title={tEditor("editor.media.deleteMedia", undefined, locale)}
                      aria-label={tEditor("editor.media.deleteMedia", undefined, locale)}
                      onClick={() => handleDeleteClick(asset)}
                    >
                      <TrashIcon width={12} height={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : null}

      {filter === "broll" ? (
        <div className="mediabin-broll-section" data-testid="mediabin-broll-section">
          <div className="mediabin-broll-header">
            <span className="editor-slot-heading">{tEditor("editor.media.brollTitle", undefined, locale)}</span>
            <button
              type="button"
              className="btn-secondary"
              data-testid="mediabin-broll-upload-btn"
              onClick={() => brollInputRef.current?.click()}
            >
              {tEditor("editor.media.brollUpload", undefined, locale)}
            </button>
            <input
              ref={brollInputRef}
              type="file"
              hidden
              data-testid="mediabin-broll-input"
              accept="video/*"
              onChange={(e) => void handleBrollUpload(e)}
            />
          </div>
          {brollFiles.length === 0 ? (
            <p className="editor-slot-muted">{tEditor("editor.media.brollEmpty", undefined, locale)}</p>
          ) : (
            <div className="mediabin-broll-list">
              {brollFiles.map((file) => (
                <div key={file.id} className="mediabin-broll-row" data-testid={`broll-item-${file.id}`}>
                  <span>{file.name}</span>
                  <div className="mediabin-card-actions">
                    <button
                      type="button"
                      className="mediabin-icon-btn"
                      data-testid={`broll-add-${file.id}`}
                      aria-label={tEditor("editor.media.addToTimeline", undefined, locale)}
                      onClick={() =>
                        onAddToTimeline({
                          id: file.id,
                          name: file.name,
                          type: "video",
                          url: file.url,
                          duration: file.duration,
                        })
                      }
                    >
                      <PlusIcon width={12} height={12} />
                    </button>
                    <button
                      type="button"
                      className="mediabin-icon-btn"
                      data-testid={`broll-delete-${file.id}`}
                      aria-label={tEditor("editor.media.brollDelete", undefined, locale)}
                      onClick={() => void handleBrollDelete(file)}
                    >
                      <TrashIcon width={12} height={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {replaceTarget ? (
        <ReplaceMediaModal
          isOpen
          locale={locale}
          api={api}
          currentMediaName={getAssetName(replaceTarget)}
          onClose={() => setReplaceTarget(null)}
          onReplaceWithFile={async (filePath) => {
            const res = await api.linkProjectMedia(projectId, {
              filePath,
              relinkAssetId: replaceTarget.id,
              projectName,
            });
            const linked = res.asset as Record<string, unknown>;
            editorStore.replaceMediaAsset(replaceTarget.id, {
              url: res.asset.url,
              filePath: res.asset.filePath ?? filePath,
              proxyUrl: res.asset.proxyUrl,
              proxyStatus: typeof linked.proxyStatus === "string" ? linked.proxyStatus : undefined,
              thumbnailUrl: typeof linked.thumbnailUrl === "string" ? linked.thumbnailUrl : undefined,
              duration: typeof linked.duration === "number" ? linked.duration : undefined,
              width: typeof linked.width === "number" ? linked.width : undefined,
              height: typeof linked.height === "number" ? linked.height : undefined,
            });
            setReplaceTarget(null);
          }}
          onReplaceWithLink={async (url) => {
            editorStore.replaceMediaAsset(replaceTarget.id, { url });
            setReplaceTarget(null);
          }}
        />
      ) : null}
    </div>
  );
}
