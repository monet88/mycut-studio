import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "../../api/client";
import { getLocale, t } from "../../i18n";
import { CatalogShell, useR2CatalogPanel } from "./CatalogShell";
import type { CatalogCategory, CatalogPanelBaseProps } from "./types";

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
    />
  );
}
