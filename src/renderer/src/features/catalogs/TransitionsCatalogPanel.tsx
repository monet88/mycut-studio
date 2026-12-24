import { useMemo } from "react";
import { getLocale, t } from "../../i18n";
import { CatalogShell, useR2CatalogPanel } from "./CatalogShell";
import type { CatalogCategory, CatalogPanelBaseProps } from "./types";

export type TransitionsCatalogPanelProps = CatalogPanelBaseProps;

export function TransitionsCatalogPanel({
  locale = getLocale(),
  api,
  items: itemsProp,
  categories: categoriesProp,
  favorites: favoritesProp,
  onApply,
  onPreview,
  onToggleFavorite,
  onDragStartPayload,
}: TransitionsCatalogPanelProps) {
  const { items, categories, favorites, status, notice, retry, handleToggleFavorite } =
    useR2CatalogPanel({
      catalog: "transitions",
      defaultCategory: "basic",
      favoriteKey: "transitions",
      api,
      itemsProp,
      categoriesProp,
      favoritesProp,
      onToggleFavorite,
      locale,
    });

  const defaultCategories = useMemo<readonly CatalogCategory[]>(
    () => [
      { id: "trending", label: t("catalog.trending", undefined, locale) },
      { id: "basic", label: t("catalog.categoryBasic", undefined, locale) },
      { id: "fade", label: t("catalog.categoryFade", undefined, locale) },
      { id: "smooth", label: t("catalog.categorySmooth", undefined, locale) },
      { id: "slide", label: t("catalog.categorySlide", undefined, locale) },
      { id: "wipe", label: t("catalog.categoryWipe", undefined, locale) },
      { id: "camera", label: t("catalog.categoryCamera", undefined, locale) },
      { id: "blur", label: t("catalog.categoryBlur", undefined, locale) },
      { id: "glitch", label: t("catalog.categoryGlitch", undefined, locale) },
      { id: "creative", label: t("catalog.categoryCreative", undefined, locale) },
    ],
    [locale],
  );

  const mergedCategories = useMemo(
    () => (categoriesProp ? categoriesProp : [...defaultCategories, ...categories]),
    [categories, categoriesProp, defaultCategories],
  );

  return (
    <CatalogShell
      heading={t("catalog.transitionsTitle", undefined, locale)}
      locale={locale}
      items={items}
      categories={mergedCategories}
      favorites={favorites}
      status={status}
      notice={notice}
      noticeIsError={Boolean(notice)}
      searchPlaceholder={t("catalog.searchTransitions", undefined, locale)}
      emptyMessage={t("catalog.noTransitions", undefined, locale)}
      dragType="catcut/transition"
      onRetry={retry}
      onApply={onApply}
      onPreview={onPreview}
      onToggleFavorite={handleToggleFavorite}
      onDragStartPayload={onDragStartPayload}
    />
  );
}
