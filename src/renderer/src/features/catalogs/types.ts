import type { DragEvent } from "react";
import type { AppFavorites } from "../../../../shared/contracts/http/schemas";
import { ApiClientError, type ApiClient } from "../../api/client";
import type { Locale } from "../../i18n";
import type { R2AssetCacheStore } from "./r2AssetCache";

export interface CatalogCategory {
  id: string;
  label: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  category: string;
  thumbnailUrl?: string;
  previewUrl?: string;
  url?: string;
  relPath?: string;
  fileName?: string;
  duration?: number;
  isMusic?: boolean;
  isLocal?: boolean;
  kind?: string;
  trending?: boolean;
  fontFamily?: string;
  sampleText?: string;
  metadata?: Record<string, unknown>;
}

export interface NormalizedAppFavorites {
  effects: string[];
  transitions: string[];
  stickers: string[];
  videoAnimations: string[];
  textAnimations: string[];
  textEffects: string[];
  textTemplates: string[];
  voices: string[];
}

export interface CatalogPanelBaseProps {
  locale?: Locale;
  api?: ApiClient;
  cacheStore?: R2AssetCacheStore;
  items?: readonly CatalogItem[];
  categories?: readonly CatalogCategory[];
  favorites?: readonly string[];
  onApply: (item: CatalogItem) => void;
  onPreview?: (item: CatalogItem | null) => void;
  onToggleFavorite?: (itemId: string, nextFavorites: string[]) => void;
  onDragStartPayload?: (item: CatalogItem, event: DragEvent<HTMLElement>) => void;
  projectId?: string;
}

export type CatalogLoadStatus = "idle" | "loading" | "ready" | "offline" | "error";

function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

/** Normalizes unwrapped GET /api/favorites responses (including voices: null). */
export function normalizeAppFavorites(raw: AppFavorites | null | undefined): NormalizedAppFavorites {
  return {
    effects: normalizeStringList(raw?.effects),
    transitions: normalizeStringList(raw?.transitions),
    stickers: normalizeStringList(raw?.stickers),
    videoAnimations: normalizeStringList(raw?.videoAnimations),
    textAnimations: normalizeStringList(raw?.textAnimations),
    textEffects: normalizeStringList(raw?.textEffects),
    textTemplates: normalizeStringList(raw?.textTemplates),
    voices: normalizeStringList(raw?.voices),
  };
}

export function toggleFavoriteId(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((entry) => entry !== id) : [...list, id];
}

export function classifyCatalogError(err: unknown): "offline" | "error" {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline";
  if (err instanceof ApiClientError && err.code === "NETWORK_ERROR") return "offline";
  return "error";
}

export function normalizeRawCatalogItems(
  rawItems: readonly unknown[] | undefined,
  defaultCategory: string,
): CatalogItem[] {
  if (!Array.isArray(rawItems)) return [];
  const items: CatalogItem[] = [];
  for (let i = 0; i < rawItems.length; i += 1) {
    const entry = rawItems[i];
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const fileName = typeof rec.fileName === "string" ? rec.fileName.trim() : undefined;
    const id = String(rec.id ?? rec.slug ?? fileName ?? `item_${i}`).trim();
    if (!id) continue;
    const rawName = rec.name ?? rec.label ?? rec.title ?? fileName?.replace(/\.[^.]+$/, "") ?? id;
    const name = String(rawName).trim() || id;
    const category = String(rec.category ?? defaultCategory).trim() || defaultCategory;
    const thumbnailUrl =
      typeof rec.thumbnailUrl === "string"
        ? rec.thumbnailUrl
        : typeof rec.thumbUrl === "string"
          ? rec.thumbUrl
          : typeof rec.imageUrl === "string"
            ? rec.imageUrl
            : undefined;
    const url =
      typeof rec.url === "string"
        ? rec.url
        : typeof rec.imageUrl === "string"
          ? rec.imageUrl
          : typeof rec.originalUrl === "string"
            ? rec.originalUrl
            : undefined;
    const relPath = typeof rec.relPath === "string" ? rec.relPath : undefined;
    const durationNum = Number(rec.duration);
    items.push({
      id,
      name,
      category,
      thumbnailUrl,
      previewUrl: typeof rec.previewUrl === "string" ? rec.previewUrl : undefined,
      url,
      relPath,
      fileName,
      duration: Number.isFinite(durationNum) && durationNum > 0 ? durationNum : undefined,
      isMusic: typeof rec.isMusic === "boolean" ? rec.isMusic : undefined,
      isLocal: typeof rec.isLocal === "boolean" ? rec.isLocal : undefined,
      kind: typeof rec.kind === "string" ? rec.kind : undefined,
      trending: Boolean(rec.trending),
      fontFamily: typeof rec.fontFamily === "string" ? rec.fontFamily : undefined,
      sampleText: typeof rec.sampleText === "string" ? rec.sampleText : undefined,
      metadata: rec,
    });
  }
  return items;
}

export function normalizeCategorySlug(raw: string): string {
  const id = raw.trim().toLowerCase();
  return id === "b&w" ? "bw" : id;
}

export function normalizeRawCategories(rawCategories: readonly unknown[] | undefined): CatalogCategory[] {
  if (!Array.isArray(rawCategories)) return [];
  const out: CatalogCategory[] = [];
  const seen = new Set<string>();
  for (const entry of rawCategories) {
    let id = "";
    let label = "";
    if (typeof entry === "string") {
      id = normalizeCategorySlug(entry);
      label = entry.trim();
    } else if (entry && typeof entry === "object") {
      const rec = entry as Record<string, unknown>;
      id = normalizeCategorySlug(String(rec.id ?? rec.key ?? rec.name ?? rec.label ?? ""));
      label = String(rec.label ?? rec.name ?? rec.id ?? "").trim();
    }
    if (!id || !label || seen.has(id) || id === "all" || id === "favorites") continue;
    seen.add(id);
    out.push({ id, label });
  }
  return out;
}

export function attachCatalogDragData(
  event: DragEvent<HTMLElement>,
  dragType: string,
  item: CatalogItem,
  safeUrl?: string | null,
): void {
  try {
    event.dataTransfer?.setData(
      "application/json",
      JSON.stringify({
        type: dragType,
        id: item.id,
        name: item.name,
        category: item.category,
        url: safeUrl ?? undefined,
        duration: item.duration,
      }),
    );
  } catch {
    // Some synthetic drag events omit writable dataTransfer.
  }
}

export function formatAudioDuration(seconds: number | undefined): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds <= 0) return "";
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}
