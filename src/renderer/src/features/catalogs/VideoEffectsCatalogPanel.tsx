import { useMemo } from "react";
import { getLocale, t } from "../../i18n";
import { BUILTIN_EFFECTS } from "./builtinEffects";
import { CatalogShell, useR2CatalogPanel } from "./CatalogShell";
import type { CatalogCategory, CatalogPanelBaseProps } from "./types";

export type VideoEffectsCatalogPanelProps = CatalogPanelBaseProps;

export function VideoEffectsCatalogPanel({
  locale = getLocale(),
  api,
  items: itemsProp,
  categories: categoriesProp,
  favorites: favoritesProp,
  onApply,
  onPreview,
  onToggleFavorite,
  onDragStartPayload,
}: VideoEffectsCatalogPanelProps) {
  const { items, categories, favorites, status, notice, retry, handleToggleFavorite } =
    useR2CatalogPanel({
      catalog: "effects",
      defaultCategory: "camera",
      favoriteKey: "effects",
      api,
      builtinItems: BUILTIN_EFFECTS,
      itemsProp,
      categoriesProp,
      favoritesProp,
      onToggleFavorite,
      locale,
    });

  const defaultCategories = useMemo<readonly CatalogCategory[]>(
    () => [
      { id: "trending", label: t("catalog.trending", undefined, locale) },
      { id: "earth-3d", label: t("catalog.categoryEarth3d", undefined, locale) },
      { id: "camera", label: t("catalog.categoryCamera", undefined, locale) },
      { id: "camera-hud", label: t("catalog.categoryCameraHud", undefined, locale) },
      { id: "lens-light", label: t("catalog.categoryLensLight", undefined, locale) },
      { id: "glitch-vhs", label: t("catalog.categoryGlitchVhs", undefined, locale) },
      { id: "distortion", label: t("catalog.categoryDistortion", undefined, locale) },
      { id: "weather", label: t("catalog.categoryWeather", undefined, locale) },
      { id: "particles", label: t("catalog.categoryParticles", undefined, locale) },
      { id: "nightclub", label: t("catalog.categoryNightclub", undefined, locale) },
      { id: "frames", label: t("catalog.categoryFrames", undefined, locale) },
    ],
    [locale],
  );

  const mergedCategories = useMemo(
    () => (categoriesProp ? categoriesProp : [...defaultCategories, ...categories]),
    [categories, categoriesProp, defaultCategories],
  );

  return (
    <CatalogShell
      heading={t("catalog.effectsTitle", undefined, locale)}
      locale={locale}
      items={items}
      categories={mergedCategories}
      favorites={favorites}
      status={status}
      notice={notice}
      noticeIsError={Boolean(notice)}
      searchPlaceholder={t("catalog.searchEffects", undefined, locale)}
      emptyMessage={t("catalog.noEffects", undefined, locale)}
      dragType="catcut/effect"
      onRetry={retry}
      onApply={onApply}
      onPreview={onPreview}
      onToggleFavorite={handleToggleFavorite}
      onDragStartPayload={onDragStartPayload}
    />
  );
}
