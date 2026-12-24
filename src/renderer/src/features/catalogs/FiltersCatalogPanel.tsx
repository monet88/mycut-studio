import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "../../api/client";
import { HeartIcon, PlusIcon } from "../../components/icons";
import { getLocale, t } from "../../i18n";
import { isSafeLocalImageUrl } from "../../platform/bridge";
import { BUILTIN_FILTERS } from "./builtinFilters";
import { CatalogShell, useR2CatalogPanel } from "./CatalogShell";
import type { CatalogCategory, CatalogPanelBaseProps } from "./types";

const DEFAULT_FILTER_SWATCH = "linear-gradient(135deg, #3b82f6, #f59e0b)";
const UNSAFE_CSS_FUNC_RE = /(?:url|-webkit-image-set|image-set|expression)\s*\(/i;

function sanitizeCssValue(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes("\\")) return undefined;
  const normalized = trimmed.replace(/\/\*[\s\S]*?\*\//g, "");
  if (UNSAFE_CSS_FUNC_RE.test(normalized) || /[;{}]/.test(normalized)) return undefined;
  return trimmed;
}

export type FiltersCatalogPanelProps = CatalogPanelBaseProps;

export function FiltersCatalogPanel({
  locale = getLocale(),
  api,
  items: itemsProp,
  categories: categoriesProp,
  favorites: favoritesProp,
  onApply,
  onPreview,
  onToggleFavorite,
  onDragStartPayload,
}: FiltersCatalogPanelProps) {
  const resolvedApi = api ?? apiClient;
  const [settingsFavorites, setSettingsFavorites] = useState<string[]>([]);
  const settingsFavoritesRef = useRef<string[]>([]);

  useEffect(() => {
    if (favoritesProp || typeof resolvedApi.getSettings !== "function") return;
    let cancelled = false;
    void resolvedApi
      .getSettings()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.favoriteFilters)
          ? res.favoriteFilters.filter((id): id is string => typeof id === "string")
          : [];
        settingsFavoritesRef.current = list;
        setSettingsFavorites(list);
      })
      .catch(() => {
        // Keep empty favorites when settings endpoint is unavailable.
      });
    return () => {
      cancelled = true;
    };
  }, [favoritesProp, resolvedApi]);

  const handleFilterFavoriteToggle = useCallback(
    (itemId: string, nextFavorites: string[]) => {
      onToggleFavorite?.(itemId, nextFavorites);
      if (favoritesProp || typeof resolvedApi.saveSettings !== "function") return;
      const prevFavorites = settingsFavoritesRef.current;
      settingsFavoritesRef.current = nextFavorites;
      setSettingsFavorites(nextFavorites);
      void resolvedApi.saveSettings({ favoriteFilters: nextFavorites }).catch(() => {
        settingsFavoritesRef.current = prevFavorites;
        setSettingsFavorites(prevFavorites);
      });
    },
    [favoritesProp, onToggleFavorite, resolvedApi],
  );

  const { items, categories, favorites, status, notice, retry, handleToggleFavorite } =
    useR2CatalogPanel({
      catalog: "filters",
      defaultCategory: "film",
      api,
      builtinItems: BUILTIN_FILTERS,
      itemsProp,
      categoriesProp,
      favoritesProp: favoritesProp ?? settingsFavorites,
      onToggleFavorite: handleFilterFavoriteToggle,
      locale,
    });

  const defaultCategories = useMemo<readonly CatalogCategory[]>(
    () => [
      { id: "trending", label: t("catalog.trending", undefined, locale) },
      { id: "cinematic", label: t("catalog.categoryCinematic", undefined, locale) },
      { id: "portrait", label: t("catalog.categoryPortrait", undefined, locale) },
      { id: "film", label: t("catalog.categoryFilm", undefined, locale) },
      { id: "vintage", label: t("catalog.categoryVintage", undefined, locale) },
      { id: "bw", label: t("catalog.categoryBw", undefined, locale) },
      { id: "mood", label: t("catalog.categoryMood", undefined, locale) },
    ],
    [locale],
  );

  const mergedCategories = useMemo(
    () => (categoriesProp ? categoriesProp : [...defaultCategories, ...categories]),
    [categories, categoriesProp, defaultCategories],
  );

  return (
    <CatalogShell
      heading={t("catalog.filtersTitle", undefined, locale)}
      locale={locale}
      items={items}
      categories={mergedCategories}
      favorites={favorites}
      status={status}
      notice={notice}
      noticeIsError={Boolean(notice)}
      searchPlaceholder={t("catalog.searchFilters", undefined, locale)}
      emptyMessage={t("catalog.noFilters", undefined, locale)}
      dragType="catcut/filter"
      onRetry={retry}
      onApply={onApply}
      onPreview={onPreview}
      onToggleFavorite={handleToggleFavorite}
      onDragStartPayload={onDragStartPayload}
      renderItem={({ item, isFavorite, toggleFavorite, triggerPrimaryAction, triggerPreview, handleDragStart }) => {
        const cssFilter = sanitizeCssValue(item.metadata?.cssFilter);
        const swatch = sanitizeCssValue(item.metadata?.swatch) ?? DEFAULT_FILTER_SWATCH;
        const safeThumbUrl = item.thumbnailUrl && isSafeLocalImageUrl(item.thumbnailUrl) ? item.thumbnailUrl : null;
        return (
          <article
            key={item.id}
            role="listitem"
            className="catalog-card"
            draggable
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
              {safeThumbUrl ? (
                <img className="catalog-preview-img" src={safeThumbUrl} alt={item.name} loading="lazy" />
              ) : (
                <span
                  className="catalog-preview-placeholder"
                  data-filter-preview={item.id}
                  style={{ background: swatch, filter: cssFilter, width: "100%", height: "100%", borderRadius: "6px" }}
                />
              )}
            </button>

            <div className="catalog-card-meta">
              <p className="catalog-card-title" title={item.name}>
                {item.name}
              </p>
            </div>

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
                className="catalog-action-btn catalog-action-btn-primary"
                aria-label={t("catalog.applyItem", { name: item.name }, locale)}
                data-catalog-action={item.id}
                onClick={triggerPrimaryAction}
              >
                <PlusIcon width={12} height={12} />
                <span>{t("catalog.addToTrack", undefined, locale)}</span>
              </button>
            </div>
          </article>
        );
      }}
    />
  );
}
