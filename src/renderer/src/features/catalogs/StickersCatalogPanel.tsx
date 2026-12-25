import { useCallback, useEffect, useMemo } from "react";
import { getLocale, t } from "../../i18n";
import { BUILTIN_STICKERS } from "./builtinStickers";
import {
  CatalogShell,
  createR2AssetHandlers,
  getStickerRelPath,
  useR2CatalogPanel,
} from "./CatalogShell";
import { isSafeStickerThumbnailUrl, r2AssetCacheStore } from "./r2AssetCache";
import type { CatalogCategory, CatalogItem, CatalogPanelBaseProps } from "./types";

export type StickersCatalogPanelProps = CatalogPanelBaseProps;

export function StickersCatalogPanel({
  locale = getLocale(),
  api,
  cacheStore = r2AssetCacheStore,
  items: itemsProp,
  categories: categoriesProp,
  favorites: favoritesProp,
  onApply,
  onPreview,
  onToggleFavorite,
  onDragStartPayload,
}: StickersCatalogPanelProps) {
  cacheStore.useVersion();

  useEffect(() => {
    void cacheStore.ensureLoaded();
  }, [cacheStore]);

  const { items, categories, favorites, status, notice, retry, handleToggleFavorite } =
    useR2CatalogPanel({
      catalog: "stickers",
      defaultCategory: "emoji",
      favoriteKey: "stickers",
      api,
      builtinItems: BUILTIN_STICKERS,
      itemsProp,
      categoriesProp,
      favoritesProp,
      onToggleFavorite,
      locale,
    });

  const defaultCategories = useMemo<readonly CatalogCategory[]>(
    () => [
      { id: "trending", label: t("catalog.trending", undefined, locale) },
      { id: "music", label: t("catalog.categoryMusic", undefined, locale) },
      { id: "arrows", label: t("catalog.categoryArrows", undefined, locale) },
      { id: "social", label: t("catalog.categorySocial", undefined, locale) },
      { id: "emoji", label: t("catalog.categoryEmoji", undefined, locale) },
      { id: "flags", label: t("catalog.categoryFlags", undefined, locale) },
      { id: "sparkles", label: t("catalog.categorySparkles", undefined, locale) },
      { id: "badges", label: t("catalog.categoryBadges", undefined, locale) },
      { id: "vlog", label: t("catalog.categoryVlog", undefined, locale) },
    ],
    [locale],
  );

  const mergedCategories = useMemo(
    () => (categoriesProp ? categoriesProp : [...defaultCategories, ...categories]),
    [categories, categoriesProp, defaultCategories],
  );

  const assetHandlers = useMemo(
    () => createR2AssetHandlers(cacheStore, getStickerRelPath),
    [cacheStore],
  );

  const getStickerUrl = useCallback(
    (item: CatalogItem): string | null => {
      const rel = getStickerRelPath(item);
      if (rel && cacheStore.isCached(rel)) {
        const localUrl = `/public/${rel}`;
        return isSafeStickerThumbnailUrl(localUrl) ? localUrl : null;
      }
      return isSafeStickerThumbnailUrl(item.url) ? item.url : null;
    },
    [cacheStore],
  );

  const getStickerThumbnailUrl = useCallback(
    (item: CatalogItem, canApply: boolean): string | null => {
      if (!canApply) return null;
      if (isSafeStickerThumbnailUrl(item.thumbnailUrl)) return item.thumbnailUrl;
      const rel = getStickerRelPath(item);
      if (rel && cacheStore.isCached(rel)) {
        const localUrl = `/public/${rel}`;
        return isSafeStickerThumbnailUrl(localUrl) ? localUrl : null;
      }
      return null;
    },
    [cacheStore],
  );

  return (
    <CatalogShell
      heading={t("catalog.stickersTitle", undefined, locale)}
      locale={locale}
      items={items}
      categories={mergedCategories}
      favorites={favorites}
      status={status}
      notice={notice}
      noticeIsError={Boolean(notice)}
      searchPlaceholder={t("catalog.searchStickers", undefined, locale)}
      emptyMessage={t("catalog.noStickers", undefined, locale)}
      dragType="catcut/sticker"
      onRetry={retry}
      onApply={onApply}
      onPreview={onPreview}
      onToggleFavorite={handleToggleFavorite}
      onDragStartPayload={onDragStartPayload}
      getAssetStatus={assetHandlers.getAssetStatus}
      getAssetError={assetHandlers.getAssetError}
      getAssetUrl={getStickerUrl}
      getThumbnailUrl={getStickerThumbnailUrl}
      onDownloadAsset={assetHandlers.onDownloadAsset}
    />
  );
}
