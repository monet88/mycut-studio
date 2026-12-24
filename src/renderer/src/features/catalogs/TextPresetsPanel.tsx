import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "../../api/client";
import { HeartIcon, PlusIcon } from "../../components/icons";
import { getLocale, t, type Locale, type TranslationKey } from "../../i18n";
import { CatalogShell } from "./CatalogShell";
import {
  normalizeAppFavorites,
  toggleFavoriteId,
  type CatalogCategory,
  type CatalogItem,
  type CatalogPanelBaseProps,
} from "./types";

interface PresetSeed {
  id: string;
  nameKey: TranslationKey;
  sampleKey: TranslationKey;
  category: "titles" | "subtitles" | "social" | "minimal";
  fontFamily: string;
  fontWeight: number;
  fontSize: number;
  color: string;
  trending?: boolean;
}

const DEFAULT_TEXT_PRESET_SEEDS: readonly PresetSeed[] = [
  {
    id: "preset_bold_headline",
    nameKey: "catalog.presetBoldHeadline",
    sampleKey: "catalog.presetSampleTitle",
    category: "titles",
    fontFamily: "Montserrat",
    fontWeight: 800,
    fontSize: 20,
    color: "#ffffff",
    trending: true,
  },
  {
    id: "preset_clean_subtitle",
    nameKey: "catalog.presetCleanSubtitle",
    sampleKey: "catalog.presetSampleSubtitle",
    category: "subtitles",
    fontFamily: "Inter",
    fontWeight: 500,
    fontSize: 13,
    color: "#e2e8f0",
    trending: true,
  },
  {
    id: "preset_neon_promo",
    nameKey: "catalog.presetNeonPromo",
    sampleKey: "catalog.presetSamplePromo",
    category: "social",
    fontFamily: "Bebas Neue",
    fontWeight: 700,
    fontSize: 19,
    color: "#00c8ff",
    trending: true,
  },
  {
    id: "preset_editorial_quote",
    nameKey: "catalog.presetEditorialQuote",
    sampleKey: "catalog.presetSampleQuote",
    category: "minimal",
    fontFamily: "Leelawadee UI",
    fontWeight: 400,
    fontSize: 14,
    color: "#d4d4d4",
  },
  {
    id: "preset_compact_caption",
    nameKey: "catalog.presetCompactCaption",
    sampleKey: "catalog.presetSampleSubtitle",
    category: "subtitles",
    fontFamily: "Poppins",
    fontWeight: 600,
    fontSize: 13,
    color: "#f8fafc",
  },
  {
    id: "preset_impact_stamp",
    nameKey: "catalog.presetImpactStamp",
    sampleKey: "catalog.presetSamplePromo",
    category: "social",
    fontFamily: "Anton",
    fontWeight: 700,
    fontSize: 18,
    color: "#fde047",
  },
  {
    id: "preset_lower_third",
    nameKey: "catalog.presetLowerThird",
    sampleKey: "catalog.presetSampleTitle",
    category: "titles",
    fontFamily: "Bahnschrift",
    fontWeight: 600,
    fontSize: 15,
    color: "#e2e8f0",
  },
  {
    id: "preset_soft_title",
    nameKey: "catalog.presetSoftTitle",
    sampleKey: "catalog.presetSampleQuote",
    category: "minimal",
    fontFamily: "Leelawadee UI Bold",
    fontWeight: 700,
    fontSize: 16,
    color: "#ffffff",
  },
];

function buildDefaultPresets(locale: Locale): CatalogItem[] {
  return DEFAULT_TEXT_PRESET_SEEDS.map((seed) => ({
    id: seed.id,
    name: t(seed.nameKey, undefined, locale),
    sampleText: t(seed.sampleKey, undefined, locale),
    category: seed.category,
    fontFamily: seed.fontFamily,
    trending: seed.trending,
    isLocal: true,
    metadata: {
      fontFamily: seed.fontFamily,
      fontWeight: seed.fontWeight,
      fontSize: seed.fontSize,
      color: seed.color,
    },
  }));
}

export type TextPresetsPanelProps = CatalogPanelBaseProps;

export function TextPresetsPanel({
  locale = getLocale(),
  api = apiClient,
  items: itemsProp,
  categories: categoriesProp,
  favorites: favoritesProp,
  onApply,
  onPreview,
  onToggleFavorite,
  onDragStartPayload,
}: TextPresetsPanelProps) {
  const [templateFavorites, setTemplateFavorites] = useState<string[]>([]);
  const [fontFavorites, setFontFavorites] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const templateFavoritesRef = useRef<string[]>([]);
  const templateDirtyRef = useRef(false);
  const templateMutationSeqRef = useRef(0);
  const fontFavoritesRef = useRef<string[]>([]);
  const fontDirtyRef = useRef(false);
  const fontMutationSeqRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api
      .getFontFavorites(controller.signal)
      .then((res) => {
        if (!controller.signal.aborted && mountedRef.current && !fontDirtyRef.current) {
          fontFavoritesRef.current = res.favorites;
          setFontFavorites(res.favorites);
        }
      })
      .catch(() => {
        // Keep empty font favorites if endpoint is unavailable.
      });

    if (!favoritesProp) {
      api
        .getFavorites(controller.signal)
        .then((raw) => {
          if (!controller.signal.aborted && mountedRef.current && !templateDirtyRef.current) {
            const hydrated = normalizeAppFavorites(raw).textTemplates;
            templateFavoritesRef.current = hydrated;
            setTemplateFavorites(hydrated);
          }
        })
        .catch(() => {
          // Keep empty template favorites if endpoint is unavailable.
        });
    }

    return () => {
      controller.abort();
    };
  }, [api, favoritesProp]);

  const items = useMemo(
    () => (itemsProp ? [...itemsProp] : buildDefaultPresets(locale)),
    [itemsProp, locale],
  );

  const categories = useMemo<readonly CatalogCategory[]>(
    () =>
      categoriesProp ?? [
        { id: "trending", label: t("catalog.trending", undefined, locale) },
        { id: "titles", label: t("catalog.presetCategoryTitles", undefined, locale) },
        { id: "subtitles", label: t("catalog.presetCategorySubtitles", undefined, locale) },
        { id: "social", label: t("catalog.presetCategorySocial", undefined, locale) },
        { id: "minimal", label: t("catalog.presetCategoryMinimal", undefined, locale) },
      ],
    [categoriesProp, locale],
  );

  const favorites = favoritesProp ?? templateFavorites;
  const fontFavoriteSet = useMemo(() => new Set(fontFavorites), [fontFavorites]);

  const handleToggleTemplateFavorite = useCallback(
    (itemId: string, nextFavorites: string[]) => {
      if (onToggleFavorite) {
        onToggleFavorite(itemId, nextFavorites);
        return;
      }
      const prev = templateFavoritesRef.current;
      const computedNext = toggleFavoriteId(prev, itemId);
      templateDirtyRef.current = true;
      const seq = (templateMutationSeqRef.current += 1);
      templateFavoritesRef.current = computedNext;
      setTemplateFavorites(computedNext);
      setNotice(null);
      api
        .saveFavorites({ textTemplates: computedNext })
        .catch(() => {
          if (mountedRef.current && seq === templateMutationSeqRef.current) {
            templateFavoritesRef.current = prev;
            setTemplateFavorites(prev);
            setNotice(t("catalog.saveFailed", undefined, locale));
          }
        });
    },
    [api, locale, onToggleFavorite],
  );

  const handleToggleFontFavorite = useCallback(
    (fontFamily: string) => {
      const prev = fontFavoritesRef.current;
      const next = toggleFavoriteId(prev, fontFamily);
      fontDirtyRef.current = true;
      const seq = (fontMutationSeqRef.current += 1);
      fontFavoritesRef.current = next;
      setFontFavorites(next);
      setNotice(null);
      api
        .saveFontFavorites(next)
        .catch(() => {
          if (mountedRef.current && seq === fontMutationSeqRef.current) {
            fontFavoritesRef.current = prev;
            setFontFavorites(prev);
            setNotice(t("catalog.saveFailed", undefined, locale));
          }
        });
    },
    [api, locale],
  );

  return (
    <CatalogShell
      heading={t("catalog.textPresetsTitle", undefined, locale)}
      locale={locale}
      items={items}
      categories={categories}
      favorites={favorites}
      status="ready"
      notice={notice}
      noticeIsError={Boolean(notice)}
      searchPlaceholder={t("catalog.searchTextPresets", undefined, locale)}
      emptyMessage={t("catalog.noTextPresets", undefined, locale)}
      dragType="catcut/text-preset"
      onApply={onApply}
      onPreview={onPreview}
      onToggleFavorite={handleToggleTemplateFavorite}
      onDragStartPayload={onDragStartPayload}
      renderItem={({ item, isFavorite, toggleFavorite, triggerPrimaryAction, triggerPreview, handleDragStart }) => {
        const fontFamily = item.fontFamily ?? "Inter";
        const isFontFav = fontFavoriteSet.has(fontFamily);
        const sampleWeight =
          typeof item.metadata?.fontWeight === "number" ? item.metadata.fontWeight : 600;
        const sampleColor =
          typeof item.metadata?.color === "string" ? item.metadata.color : undefined;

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
              className="catalog-preset-sample"
              data-catalog-preview={item.id}
              aria-label={t("catalog.previewItem", { name: item.name }, locale)}
              style={{
                fontFamily,
                fontWeight: sampleWeight,
                color: sampleColor,
              }}
              onClick={triggerPreview}
            >
              <span>{item.sampleText ?? item.name}</span>
            </button>

            <div className="catalog-card-meta">
              <p className="catalog-card-title" title={item.name}>
                {item.name}
              </p>
              {isFontFav && (
                <span className="catalog-preset-badge">
                  {t("catalog.fontFavoriteBadge", undefined, locale)}
                </span>
              )}
            </div>

            <div className="catalog-card-meta">
              <p className="catalog-card-sub" title={fontFamily}>
                {fontFamily}
              </p>
              <button
                type="button"
                className={`catalog-icon-btn${isFontFav ? " catalog-icon-btn-active" : ""}`}
                aria-pressed={isFontFav}
                aria-label={
                  isFontFav
                    ? t("catalog.fontFavoriteRemove", { font: fontFamily }, locale)
                    : t("catalog.fontFavoriteAdd", { font: fontFamily }, locale)
                }
                data-font-fav={fontFamily}
                onClick={() => handleToggleFontFavorite(fontFamily)}
              >
                <HeartIcon width={11} height={11} fill={isFontFav ? "currentColor" : "none"} />
              </button>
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
