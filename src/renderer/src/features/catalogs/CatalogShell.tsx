import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { apiClient, type ApiClient, type R2AssetCatalogName } from "../../api/client";
import { DownloadIcon, FilmIcon, HeartIcon, PlusIcon, RotateCcwIcon } from "../../components/icons";
import { getLocale, t, type Locale } from "../../i18n";
import { isSafeLocalImageUrl } from "../../platform/bridge";
import { normalizeR2RelPath, type R2AssetCacheStore, type R2AssetStatus } from "./r2AssetCache";
import {
  attachCatalogDragData,
  classifyCatalogError,
  normalizeAppFavorites,
  normalizeCategorySlug,
  normalizeRawCatalogItems,
  normalizeRawCategories,
  toggleFavoriteId,
  type CatalogCategory,
  type CatalogItem,
  type CatalogLoadStatus,
  type CatalogPanelBaseProps,
  type NormalizedAppFavorites,
} from "./types";
import "./catalogs.css";

const DEFAULT_PAGE_SIZE = 24;

export interface CatalogShellProps {
  heading: string;
  locale?: Locale;
  items: readonly CatalogItem[];
  categories: readonly CatalogCategory[];
  favorites: readonly string[];
  status?: CatalogLoadStatus;
  notice?: string | null;
  noticeIsError?: boolean;
  searchPlaceholder: string;
  emptyMessage: string;
  pageSize?: number;
  layout?: "grid" | "list";
  dragType?: string;
  toolbarExtra?: ReactNode;
  activeCategory?: string;
  onCategoryChange?: (category: string) => void;
  onRetry?: () => void;
  onApply: (item: CatalogItem) => void;
  onPreview?: (item: CatalogItem | null) => void;
  onToggleFavorite?: (itemId: string, nextFavorites: string[]) => void;
  onDragStartPayload?: (item: CatalogItem, event: React.DragEvent<HTMLElement>) => void;
  getAssetStatus?: (item: CatalogItem) => R2AssetStatus;
  getAssetError?: (item: CatalogItem) => string | null;
  getAssetUrl?: (item: CatalogItem) => string | null;
  getThumbnailUrl?: (item: CatalogItem, canApply: boolean) => string | null;
  onDownloadAsset?: (item: CatalogItem) => void;
  renderItem?: (ctx: CatalogItemRenderContext) => ReactNode;
}

export interface CatalogItemRenderContext {
  item: CatalogItem;
  isFavorite: boolean;
  assetStatus: R2AssetStatus;
  assetError: string | null;
  canApply: boolean;
  toggleFavorite: () => void;
  triggerPrimaryAction: () => void;
  triggerPreview: () => void;
  handleDragStart: (event: React.DragEvent<HTMLElement>) => void;
}

export function CatalogShell({
  heading,
  locale = getLocale(),
  items,
  categories,
  favorites,
  status = "ready",
  notice,
  noticeIsError = false,
  searchPlaceholder,
  emptyMessage,
  pageSize = DEFAULT_PAGE_SIZE,
  layout = "grid",
  dragType = "catalog-item",
  toolbarExtra,
  activeCategory: controlledCategory,
  onCategoryChange,
  onRetry,
  onApply,
  onPreview,
  onToggleFavorite,
  onDragStartPayload,
  getAssetStatus,
  getAssetError,
  getAssetUrl,
  getThumbnailUrl,
  onDownloadAsset,
  renderItem,
}: CatalogShellProps) {
  const [internalCategory, setInternalCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(pageSize);

  const selectedCategory = controlledCategory ?? internalCategory;
  const showOnlyFavs = selectedCategory === "favorites";

  useEffect(() => {
    setVisibleCount(pageSize);
  }, [items, pageSize, query, selectedCategory]);

  const setCategory = useCallback(
    (next: string) => {
      if (onCategoryChange) {
        onCategoryChange(next);
      } else {
        setInternalCategory(next);
      }
      setVisibleCount(pageSize);
    },
    [onCategoryChange, pageSize],
  );

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const normalizedCategory = normalizeCategorySlug(selectedCategory);
    return items.filter((item) => {
      if (showOnlyFavs && !favoriteSet.has(item.id)) return false;
      if (
        !showOnlyFavs &&
        normalizedCategory !== "all" &&
        normalizedCategory !== "favorites"
      ) {
        if (normalizedCategory === "trending") {
          if (!item.trending) return false;
        } else if (normalizeCategorySlug(item.category) !== normalizedCategory) {
          return false;
        }
      }
      if (!normalizedQuery) return true;
      const haystack = `${item.name} ${item.category} ${item.fontFamily ?? ""}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [favoriteSet, items, query, selectedCategory, showOnlyFavs]);

  const visibleItems = filteredItems.slice(0, visibleCount);
  const remaining = Math.max(0, filteredItems.length - visibleItems.length);

  const railCategories = useMemo<CatalogCategory[]>(() => {
    const list: CatalogCategory[] = [
      { id: "all", label: t("catalog.all", undefined, locale) },
      { id: "favorites", label: t("catalog.favorites", undefined, locale) },
    ];
    const seen = new Set(["all", "favorites"]);
    for (const cat of categories) {
      const id = normalizeCategorySlug(cat.id);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      list.push({ id, label: cat.label });
    }
    return list;
  }, [categories, locale]);

  const handleToggleFavFilter = () => {
    setCategory(showOnlyFavs ? "all" : "favorites");
  };

  return (
    <section className="catalog-shell" aria-label={heading}>
      <nav className="catalog-rail" aria-label={t("catalog.categoryRailLabel", undefined, locale)}>
        <h3 className="catalog-rail-heading">{heading}</h3>
        {railCategories.map((cat) => {
          const isActive =
            cat.id === "favorites"
              ? showOnlyFavs
              : !showOnlyFavs && normalizeCategorySlug(selectedCategory) === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              className={`catalog-rail-btn${isActive ? " catalog-rail-btn-active" : ""}`}
              aria-pressed={isActive}
              data-catalog-category={cat.id}
              onClick={() => setCategory(cat.id)}
            >
              <span>{cat.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="catalog-main">
        <div className="catalog-toolbar">
          <input
            type="search"
            className="catalog-search"
            value={query}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            onChange={(event) => {
              setQuery(event.target.value);
              setVisibleCount(pageSize);
            }}
          />
          <button
            type="button"
            className={`catalog-fav-filter${showOnlyFavs ? " catalog-fav-filter-active" : ""}`}
            aria-pressed={showOnlyFavs}
            data-catalog-favorites-toggle="true"
            onClick={handleToggleFavFilter}
          >
            <HeartIcon width={13} height={13} />
            <span>{t("catalog.favorites", undefined, locale)}</span>
          </button>
          {toolbarExtra}
        </div>

        {notice && (
          <div
            className={`catalog-notice${noticeIsError ? " catalog-notice-error" : ""}`}
            role={noticeIsError ? "alert" : "status"}
          >
            <span>{notice}</span>
          </div>
        )}

        {status === "loading" ? (
          <div className="catalog-state" role="status" data-catalog-state="loading">
            <span className="catalog-spinner" aria-hidden="true" />
            <span>{t("catalog.loading", undefined, locale)}</span>
          </div>
        ) : status === "offline" ? (
          <div className="catalog-state" role="alert" data-catalog-state="offline">
            <span>{t("catalog.offline", undefined, locale)}</span>
            {onRetry && (
              <button
                type="button"
                className="btn-secondary"
                data-catalog-retry="true"
                onClick={onRetry}
              >
                <RotateCcwIcon />
                <span>{t("catalog.retry", undefined, locale)}</span>
              </button>
            )}
          </div>
        ) : status === "error" ? (
          <div className="catalog-state" role="alert" data-catalog-state="error">
            <span>{t("catalog.error", undefined, locale)}</span>
            {onRetry && (
              <button
                type="button"
                className="btn-secondary"
                data-catalog-retry="true"
                onClick={onRetry}
              >
                <RotateCcwIcon />
                <span>{t("catalog.retry", undefined, locale)}</span>
              </button>
            )}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="catalog-state" data-catalog-state="empty">
            <span>{emptyMessage}</span>
          </div>
        ) : (
          <div className={layout === "list" ? "catalog-list" : "catalog-grid"} role="list">
            {visibleItems.map((item) => {
              const isFavorite = favoriteSet.has(item.id);
              const assetStatus: R2AssetStatus = getAssetStatus ? getAssetStatus(item) : "cached";
              const assetError = getAssetError ? getAssetError(item) : null;
              const canApply = assetStatus === "cached";
              const safeUrl = canApply
                ? getAssetUrl
                  ? getAssetUrl(item)
                  : item.url && isSafeLocalImageUrl(item.url)
                    ? item.url
                    : null
                : null;
              const resolvedItem =
                safeUrl !== null
                  ? item.url === safeUrl
                    ? item
                    : { ...item, url: safeUrl }
                  : item.url === undefined
                    ? item
                    : { ...item, url: undefined };

              const toggleFavorite = () => {
                onToggleFavorite?.(item.id, toggleFavoriteId(favorites, item.id));
              };
              const triggerPrimaryAction = () => {
                if (assetStatus === "downloading") return;
                if (assetStatus === "cached") {
                  onApply(resolvedItem);
                } else {
                  onDownloadAsset?.(item);
                }
              };
              const triggerPreview = () => {
                onPreview?.(resolvedItem);
              };
              const handleDragStart = (event: React.DragEvent<HTMLElement>) => {
                attachCatalogDragData(event, dragType, item, safeUrl);
                onDragStartPayload?.(resolvedItem, event);
              };

              if (renderItem) {
                return renderItem({
                  item,
                  isFavorite,
                  assetStatus,
                  assetError,
                  canApply,
                  toggleFavorite,
                  triggerPrimaryAction,
                  triggerPreview,
                  handleDragStart,
                });
              }

              const safeThumb = getThumbnailUrl
                ? getThumbnailUrl(item, canApply)
                : canApply && item.thumbnailUrl && isSafeLocalImageUrl(item.thumbnailUrl)
                  ? item.thumbnailUrl
                  : null;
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
                  className="catalog-card"
                  draggable={canApply}
                  data-catalog-card={item.id}
                  onDragStart={handleDragStart}
                >
                  <button
                    type="button"
                    className="catalog-preview-btn"
                    data-catalog-preview={item.id}
                    aria-label={t("catalog.previewItem", { name: item.name }, locale)}
                    onClick={triggerPreview}
                  >
                    {safeThumb ? (
                      <img className="catalog-preview-img" src={safeThumb} alt={item.name} loading="lazy" />
                    ) : (
                      <span className="catalog-preview-placeholder">
                        <FilmIcon width={20} height={20} />
                      </span>
                    )}
                  </button>

                  <div className="catalog-card-meta">
                    <p className="catalog-card-title" title={item.name}>
                      {item.name}
                    </p>
                  </div>

                  {assetStatus === "error" && assetError && (
                    <p
                      className="catalog-error-text"
                      title={t("catalog.downloadFailed", { error: assetError }, locale)}
                    >
                      {t("catalog.downloadFailed", { error: assetError }, locale)}
                    </p>
                  )}

                  <div className="catalog-card-actions">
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
            })}
          </div>
        )}

        {status === "ready" && filteredItems.length > 0 && (
          <div className="catalog-footer">
            <span>
              {t(
                "catalog.showingCount",
                { shown: visibleItems.length, total: filteredItems.length },
                locale,
              )}
            </span>
            {remaining > 0 && (
              <button
                type="button"
                className="btn-secondary"
                data-catalog-load-more="true"
                onClick={() => setVisibleCount((prev) => prev + pageSize)}
              >
                {t("catalog.loadMore", { remaining }, locale)}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

export interface UseR2CatalogOptions {
  catalog: R2AssetCatalogName;
  defaultCategory: string;
  favoriteKey?: Exclude<keyof NormalizedAppFavorites, "voices">;
  api?: ApiClient;
  builtinItems?: readonly CatalogItem[];
  itemsProp?: readonly CatalogItem[];
  categoriesProp?: readonly CatalogCategory[];
  favoritesProp?: readonly string[];
  onToggleFavorite?: (itemId: string, nextFavorites: string[]) => void;
  locale: Locale;
}

function mergeCatalogItems(
  builtin: readonly CatalogItem[],
  remote: readonly CatalogItem[],
): CatalogItem[] {
  if (builtin.length === 0) return [...remote];
  if (remote.length === 0) return [...builtin];
  const seen = new Set<string>();
  const out: CatalogItem[] = [];
  for (const item of remote) {
    seen.add(item.id);
    out.push(item);
  }
  for (const item of builtin) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

export function useR2CatalogPanel({
  catalog,
  defaultCategory,
  favoriteKey,
  api = apiClient,
  builtinItems,
  itemsProp,
  categoriesProp,
  favoritesProp,
  onToggleFavorite,
  locale,
}: UseR2CatalogOptions) {
  const [loadedItems, setLoadedItems] = useState<CatalogItem[]>(() =>
    builtinItems ? [...builtinItems] : [],
  );
  const [loadedCategories, setLoadedCategories] = useState<CatalogCategory[]>([]);
  const [loadedFavorites, setLoadedFavorites] = useState<string[]>([]);
  const [status, setStatus] = useState<CatalogLoadStatus>(
    itemsProp || (builtinItems && builtinItems.length > 0) ? "ready" : "loading",
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  const mountedRef = useRef(true);
  const favoritesRef = useRef<string[]>([]);
  const dirtyRef = useRef(false);
  const mutationSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (itemsProp) {
      setStatus("ready");
      return;
    }
    const controller = new AbortController();
    const hasBuiltin = Boolean(builtinItems && builtinItems.length > 0);
    if (!hasBuiltin) {
      setStatus("loading");
    }
    setNotice(null);

    api
      .getR2Catalog(catalog, false, controller.signal)
      .then((res) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        const normalized = normalizeRawCatalogItems(res.items, defaultCategory);
        setLoadedItems(mergeCatalogItems(builtinItems ?? [], normalized));
        setLoadedCategories(normalizeRawCategories(res.categories));
        setStatus("ready");
      })
      .catch((err) => {
        if (controller.signal.aborted || !mountedRef.current) return;
        const errKind = classifyCatalogError(err);
        if (hasBuiltin) {
          setLoadedItems([...(builtinItems ?? [])]);
          setStatus("ready");
          setNotice(t(errKind === "offline" ? "catalog.offline" : "catalog.error", undefined, locale));
        } else {
          setStatus(errKind);
        }
      });

    return () => {
      controller.abort();
    };
  }, [api, builtinItems, catalog, defaultCategory, itemsProp, locale, reloadTick]);

  useEffect(() => {
    if (favoritesProp || !favoriteKey) return;
    const controller = new AbortController();
    api
      .getFavorites(controller.signal)
      .then((raw) => {
        if (controller.signal.aborted || !mountedRef.current || dirtyRef.current) return;
        const hydrated = normalizeAppFavorites(raw)[favoriteKey];
        favoritesRef.current = hydrated;
        setLoadedFavorites(hydrated);
      })
      .catch(() => {
        // Keep empty favorites when backend favorites endpoint is unavailable.
      });
    return () => {
      controller.abort();
    };
  }, [api, favoriteKey, favoritesProp]);

  const items = itemsProp ?? loadedItems;
  const categories = categoriesProp ?? loadedCategories;
  const favorites = favoritesProp ?? loadedFavorites;

  const handleToggleFavorite = useCallback(
    (itemId: string, nextFavorites: string[]) => {
      if (onToggleFavorite) {
        onToggleFavorite(itemId, nextFavorites);
        return;
      }
      const prevFavorites = favoritesRef.current;
      const computedNext = toggleFavoriteId(prevFavorites, itemId);
      dirtyRef.current = true;
      const seq = (mutationSeqRef.current += 1);
      favoritesRef.current = computedNext;
      setLoadedFavorites(computedNext);
      setNotice(null);
      if (!favoriteKey) return;
      api
        .saveFavorites({ [favoriteKey]: computedNext })
        .catch(() => {
          if (mountedRef.current && seq === mutationSeqRef.current) {
            favoritesRef.current = prevFavorites;
            setLoadedFavorites(prevFavorites);
            setNotice(t("catalog.saveFailed", undefined, locale));
          }
        });
    },
    [api, favoriteKey, locale, onToggleFavorite],
  );

  const retry = useCallback(() => {
    setReloadTick((prev) => prev + 1);
  }, []);

  return { items, categories, favorites, status, notice, retry, handleToggleFavorite };
}

function hasRemoteUrl(raw: string | undefined): boolean {
  return typeof raw === "string" && /^(?:https?:\/\/|\/\/|data:)/i.test(raw.trim());
}

export function getStickerRelPath(item: CatalogItem): string | null {
  const fromRel = normalizeR2RelPath(item.relPath);
  if (fromRel && fromRel.startsWith("stickers/")) return fromRel;
  const fromUrl = normalizeR2RelPath(item.url);
  if (fromUrl && fromUrl.startsWith("stickers/")) return fromUrl;
  const fileName = typeof item.fileName === "string" ? item.fileName.trim() : "";
  if (fileName) {
    const fromName = normalizeR2RelPath(`stickers/${fileName}`);
    if (fromName && fromName.startsWith("stickers/")) return fromName;
  }
  return null;
}

export function createR2AssetHandlers(
  cacheStore: R2AssetCacheStore,
  resolveRelPath: (item: CatalogItem) => string | null,
) {
  return {
    getAssetStatus(item: CatalogItem): R2AssetStatus {
      const rel = resolveRelPath(item);
      if (!rel) {
        return item.isLocal === true &&
          !hasRemoteUrl(item.url) &&
          !hasRemoteUrl(item.thumbnailUrl) &&
          !hasRemoteUrl(item.previewUrl)
          ? "cached"
          : "idle";
      }
      return cacheStore.getStatus(rel);
    },
    getAssetError(item: CatalogItem): string | null {
      const rel = resolveRelPath(item);
      return rel ? cacheStore.getError(rel) : null;
    },
    onDownloadAsset(item: CatalogItem): void {
      const rel = resolveRelPath(item);
      if (rel) void cacheStore.prefetch(rel);
    },
  };
}

export type { CatalogPanelBaseProps };
