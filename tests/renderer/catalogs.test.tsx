// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, type ApiClient } from "../../src/renderer/src/api/client";
import {
  AudioCatalogPanel,
  CatalogShell,
  FiltersCatalogPanel,
  StickersCatalogPanel,
  TextPresetsPanel,
  TransitionsCatalogPanel,
  VideoEffectsCatalogPanel,
  attachCatalogDragData,
  createR2AssetCacheStore,
  createR2AssetHandlers,
  getStickerRelPath,
  isSafeSameOriginAudioUrl,
  isSafeStickerThumbnailUrl,
  normalizeAppFavorites,
  normalizeR2RelPath,
  resolveSafeAudioUrl,
  type CatalogItem,
} from "../../src/renderer/src/features/catalogs";

let root: Root | null = null;
let container: HTMLDivElement | null = null;

function mount(node: React.ReactNode): HTMLDivElement {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root?.render(<StrictMode>{node}</StrictMode>);
  });
  return container;
}

afterEach(() => {
  if (root) {
    act(() => {
      root?.unmount();
    });
    root = null;
  }
  if (container) {
    container.remove();
    container = null;
  }
  vi.restoreAllMocks();
});

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("r2AssetCache & safe media path validation", () => {
  it("normalizes valid R2 relative paths and rejects traversal, encoded, api, control-char, and external paths", () => {
    expect(normalizeR2RelPath("audio/music/loop_1.mp3")).toBe("audio/music/loop_1.mp3");
    expect(normalizeR2RelPath("/public/audio/sfx/whoosh-2.wav?v=1")).toBe("audio/sfx/whoosh-2.wav");
    expect(normalizeR2RelPath("/public/stickers/pack1/cat.webp")).toBe("stickers/pack1/cat.webp");
    expect(normalizeR2RelPath("stickers/heart.svg")).toBe("stickers/heart.svg");

    expect(normalizeR2RelPath("../audio/music/evil.mp3")).toBeNull();
    expect(normalizeR2RelPath("audio/music/..%2fsecret.mp3")).toBeNull();
    expect(normalizeR2RelPath("audio/music/%2e%2e/a.mp3")).toBeNull();
    expect(normalizeR2RelPath("audio\\music\\loop.mp3")).toBeNull();
    expect(normalizeR2RelPath("/api/r2/cache-status")).toBeNull();
    expect(normalizeR2RelPath("audio/music/bad\x00.mp3")).toBeNull();
    expect(normalizeR2RelPath("audio/music/bad\n.mp3")).toBeNull();
    expect(normalizeR2RelPath("https://cdn.example.com/audio/music/loop.mp3")).toBeNull();
    expect(normalizeR2RelPath("blob:http://localhost/123")).toBeNull();
    expect(normalizeR2RelPath("data:audio/mp3;base64,AA==")).toBeNull();
  });

  it("gates same-origin audio playback strictly to /public/audio/*, /projects/*, /uploads/*, or blob:", () => {
    expect(isSafeSameOriginAudioUrl("/public/audio/music/demo.mp3")).toBe(true);
    expect(isSafeSameOriginAudioUrl("/projects/p1/audio/clip.wav")).toBe(true);
    expect(isSafeSameOriginAudioUrl("/uploads/u1.m4a")).toBe(true);
    expect(isSafeSameOriginAudioUrl(`blob:${window.location.origin}/abc-def`)).toBe(true);

    expect(isSafeSameOriginAudioUrl("blob:https://evil.example/id")).toBe(false);
    expect(isSafeSameOriginAudioUrl("blob:null/id")).toBe(false);
    expect(isSafeSameOriginAudioUrl("blob:not-a-url")).toBe(false);
    expect(isSafeSameOriginAudioUrl("https://cdn.example.com/audio/music/demo.mp3")).toBe(false);
    expect(isSafeSameOriginAudioUrl("http://cdn.example.com/audio/music/demo.mp3")).toBe(false);
    expect(isSafeSameOriginAudioUrl("//cdn.example.com/audio/music/demo.mp3")).toBe(false);
    expect(isSafeSameOriginAudioUrl("/api/audio/demo.mp3")).toBe(false);
    expect(isSafeSameOriginAudioUrl("/public/audio/../secret.mp3")).toBe(false);
    expect(isSafeSameOriginAudioUrl("/public/audio/%2e%2e/secret.mp3")).toBe(false);
    expect(isSafeSameOriginAudioUrl("/public/stickers/cat.png")).toBe(false);
    expect(isSafeSameOriginAudioUrl("javascript:alert(1)")).toBe(false);
  });

  it("transitions idle -> downloading -> cached, deduplicates concurrent prefetch, handles { ok: false, error }, and supports retry", async () => {
    const firstCall = createDeferred<Awaited<ReturnType<ApiClient["r2Prefetch"]>>>();
    const secondCall = createDeferred<Awaited<ReturnType<ApiClient["r2Prefetch"]>>>();
    let callCount = 0;

    const store = createR2AssetCacheStore({
      getR2CacheStatus: vi.fn(async () => ({
        audio: ["audio/sfx/pre_cached.mp3"],
        stickers: ["stickers/basic/star.png"],
      })),
      r2Prefetch: vi.fn(() => {
        callCount += 1;
        return callCount === 1 ? firstCall.promise : secondCall.promise;
      }),
    });

    const snapshots: number[] = [];
    function Probe() {
      snapshots.push(store.useVersion());
      return <span data-status={store.getStatus("audio/music/beat.mp3")} />;
    }
    const el = mount(<Probe />);

    await act(async () => {
      await store.ensureLoaded();
    });
    expect(store.isCached("audio/sfx/pre_cached.mp3")).toBe(true);
    expect(store.isCached("stickers/basic/star.png")).toBe(true);
    expect(store.getStatus("audio/music/beat.mp3")).toBe("idle");
    expect(el.querySelector("span")?.getAttribute("data-status")).toBe("idle");

    // Direct https URL without cache stays blocked
    expect(
      resolveSafeAudioUrl(
        { url: "https://cdn.example.com/audio/music/beat.mp3", fileName: "beat.mp3", isMusic: true },
        store,
      ),
    ).toBeNull();

    // Local project audio plays immediately
    expect(resolveSafeAudioUrl({ url: "/projects/p1/audio/local.wav" }, store)).toBe(
      "/projects/p1/audio/local.wav",
    );

    // Reject path traversal without calling API
    const badRes = await store.prefetch("../audio/music/evil.mp3");
    expect(badRes.ok).toBe(false);
    expect(callCount).toBe(0);

    // Deduplicate concurrent prefetch requests
    let p1!: ReturnType<typeof store.prefetch>;
    let p2!: ReturnType<typeof store.prefetch>;
    act(() => {
      p1 = store.prefetch("/public/audio/music/beat.mp3");
      p2 = store.prefetch("audio/music/beat.mp3");
    });
    expect(p1).toBe(p2);
    expect(callCount).toBe(1);
    expect(store.getStatus("audio/music/beat.mp3")).toBe("downloading");
    expect(el.querySelector("span")?.getAttribute("data-status")).toBe("downloading");

    // Resolve first attempt with backend { ok: false, error }
    await act(async () => {
      firstCall.resolve({ ok: false, error: "Asset not available on R2 or offline" });
      const res = await p1;
      expect(res).toEqual({ ok: false, error: "Asset not available on R2 or offline" });
    });
    expect(store.getStatus("audio/music/beat.mp3")).toBe("error");
    expect(store.getError("audio/music/beat.mp3")).toBe("Asset not available on R2 or offline");
    expect(el.querySelector("span")?.getAttribute("data-status")).toBe("error");

    // Retry succeeds -> cached
    let p3!: ReturnType<typeof store.prefetch>;
    act(() => {
      p3 = store.prefetch("audio/music/beat.mp3");
    });
    expect(callCount).toBe(2);
    expect(store.getStatus("audio/music/beat.mp3")).toBe("downloading");

    await act(async () => {
      secondCall.resolve({
        ok: true,
        cached: true,
        fromRemote: true,
        relPath: "audio/music/beat.mp3",
        url: "/public/audio/music/beat.mp3",
      });
      const res = await p3;
      expect(res).toEqual({
        ok: true,
        relPath: "audio/music/beat.mp3",
        url: "/public/audio/music/beat.mp3",
      });
    });
    expect(store.getStatus("audio/music/beat.mp3")).toBe("cached");
    expect(store.getError("audio/music/beat.mp3")).toBeNull();
    expect(snapshots.length).toBeGreaterThan(2);
    expect(
      resolveSafeAudioUrl(
        { url: "https://cdn.example.com/audio/music/beat.mp3", fileName: "beat.mp3", isMusic: true },
        store,
      ),
    ).toBe("/public/audio/music/beat.mp3");
  });

  it("normalizes unwrapped GET /api/favorites payloads with voices: null cleanly", () => {
    expect(
      normalizeAppFavorites({
        effects: ["blur", "blur", "glitch_rgb"],
        transitions: ["fade"],
        voices: null,
      }),
    ).toEqual({
      effects: ["blur", "glitch_rgb"],
      transitions: ["fade"],
      stickers: [],
      videoAnimations: [],
      textAnimations: [],
      textEffects: [],
      textTemplates: [],
      voices: [],
    });
    expect(normalizeAppFavorites(undefined).voices).toEqual([]);
  });

  it("handles ensureLoaded(true) eviction, stale statusPromise guard, res.url normalization, and prefetch cache short-circuit", async () => {
    const firstStatus = createDeferred<{ audio: string[]; stickers: string[] }>();
    const secondStatus = createDeferred<{ audio: string[]; stickers: string[] }>();
    let statusCall = 0;
    const prefetchCall = createDeferred<Awaited<ReturnType<ApiClient["r2Prefetch"]>>>();

    const store = createR2AssetCacheStore({
      getR2CacheStatus: vi.fn(() => {
        statusCall += 1;
        return statusCall === 1 ? firstStatus.promise : secondStatus.promise;
      }),
      r2Prefetch: vi.fn(() => prefetchCall.promise),
    });

    // Start initial load, then force reload before initial resolves.
    const pInitial = store.ensureLoaded(false);
    const pForced = store.ensureLoaded(true);

    // Forced resolves first with fresh server list; late initial must NOT re-add evicted entry.
    await act(async () => {
      secondStatus.resolve({ audio: ["audio/music/fresh.mp3"], stickers: [] });
      await pForced;
      firstStatus.resolve({ audio: ["audio/music/evicted.mp3"], stickers: [] });
      await pInitial;
    });
    expect(store.isCached("audio/music/fresh.mp3")).toBe(true);
    expect(store.isCached("audio/music/evicted.mp3")).toBe(false);

    // Force reload again evicts fresh.mp3 and clears stale error for race.mp3.
    statusCall = 0;
    const store2 = createR2AssetCacheStore({
      getR2CacheStatus: vi.fn(async () => {
        statusCall += 1;
        return statusCall === 1
          ? { audio: ["audio/music/old.mp3"], stickers: [] }
          : { audio: ["audio/music/race.mp3"], stickers: [] };
      }),
      r2Prefetch: vi.fn(() => prefetchCall.promise),
    });
    await act(async () => {
      await store2.ensureLoaded();
    });
    expect(store2.isCached("audio/music/old.mp3")).toBe(true);

    // Prefetch fails after concurrent ensureLoaded(true) marks race.mp3 cached -> short-circuits ok.
    let racePrefetch!: ReturnType<typeof store2.prefetch>;
    act(() => {
      racePrefetch = store2.prefetch("audio/music/race.mp3");
    });
    await act(async () => {
      await store2.ensureLoaded(true);
      prefetchCall.reject(new Error("Network drop"));
      const res = await racePrefetch;
      expect(res).toEqual({
        ok: true,
        relPath: "audio/music/race.mp3",
        cached: true,
        url: "/public/audio/music/race.mp3",
      });
    });
    expect(store2.isCached("audio/music/old.mp3")).toBe(false);
    expect(store2.getStatus("audio/music/race.mp3")).toBe("cached");
    expect(store2.getError("audio/music/race.mp3")).toBeNull();

    // Normalize res.url through normalizeR2RelPath (unsafe url falls back to /public/${resolvedRel}).
    const store3 = createR2AssetCacheStore({
      getR2CacheStatus: vi.fn(async () => ({ audio: [], stickers: [] })),
      r2Prefetch: vi.fn(async () => ({
        ok: true as const,
        cached: true,
        fromRemote: true,
        relPath: "audio/music/safe.mp3",
        url: "/public/audio/../secret.mp3",
      })),
    });
    const normalizedRes = await store3.prefetch("audio/music/safe.mp3");
    expect(normalizedRes).toEqual({
      ok: true,
      relPath: "audio/music/safe.mp3",
      url: "/public/audio/music/safe.mp3",
    });
  });

  it("chains getStickerRelPath past empty/https fields, fails closed to idle, validates sticker thumbnails, and omits unsafe drag urls", async () => {
    expect(
      getStickerRelPath({
        id: "s1",
        name: "Cat",
        category: "emoji",
        relPath: "",
        url: "https://cdn.example.com/cat.png",
        fileName: "emoji/cat.png",
      }),
    ).toBe("stickers/emoji/cat.png");

    expect(isSafeStickerThumbnailUrl("/public/stickers/emoji/cat.png")).toBe(true);
    expect(isSafeStickerThumbnailUrl("/v2-assets/red_heart-abc123.webp")).toBe(true);
    expect(isSafeStickerThumbnailUrl("/public/promo/banner.png")).toBe(false);
    expect(isSafeStickerThumbnailUrl("/public/stickers/../promo/banner.png")).toBe(false);
    expect(isSafeStickerThumbnailUrl("/v2-assets/../secret.webp")).toBe(false);
    expect(isSafeStickerThumbnailUrl("/public/stickers/./cat.png")).toBe(false);
    expect(isSafeStickerThumbnailUrl("/public/stickers/%2e%2e/cat.png")).toBe(false);
    expect(isSafeStickerThumbnailUrl("/api/stickers/cat.png")).toBe(false);

    const api = createCatalogMockApi();
    const cacheStore = createR2AssetCacheStore(api);
    await cacheStore.ensureLoaded();
    const handlers = createR2AssetHandlers(cacheStore, getStickerRelPath);
    expect(
      handlers.getAssetStatus({
        id: "s_unresolvable",
        name: "Bad",
        category: "emoji",
        url: "https://cdn.example.com/bad.png",
      }),
    ).toBe("idle");
    expect(
      handlers.getAssetStatus({
        id: "s_local_with_remote",
        name: "BadLocal",
        category: "emoji",
        isLocal: true,
        url: "https://cdn.example.com/bad.png",
      }),
    ).toBe("idle");
    expect(
      handlers.getAssetStatus({
        id: "s_local_inline",
        name: "Inline",
        category: "emoji",
        isLocal: true,
      }),
    ).toBe("cached");

    // Unsafe thumbnailUrl on cached sticker falls back to /public/${rel}.
    const stickerEl = mount(
      <StickersCatalogPanel
        api={api}
        cacheStore={cacheStore}
        locale="en"
        items={[
          {
            id: "stk_star",
            name: "Gold Star",
            category: "emoji",
            relPath: "stickers/emoji/star.png",
            thumbnailUrl: "/public/promo/ad.png",
          },
        ]}
        onApply={vi.fn()}
      />,
    );
    await flush();
    expect(stickerEl.querySelector("img")?.getAttribute("src")).toBe("/public/stickers/emoji/star.png");

    // attachCatalogDragData omits raw https url when safeUrl is null.
    const setData = vi.fn();
    attachCatalogDragData(
      { dataTransfer: { setData } } as unknown as React.DragEvent<HTMLElement>,
      "catcut/sticker",
      { id: "s_bad", name: "Bad", category: "emoji", url: "https://cdn.example.com/raw.png" },
      null,
    );
    expect(setData).toHaveBeenCalledWith(
      "application/json",
      expect.not.stringContaining("https://cdn.example.com/raw.png"),
    );
    const payload = JSON.parse(String(setData.mock.calls[0]?.[1])) as Record<string, unknown>;
    expect(payload.url).toBeUndefined();
  });
});

function createCatalogMockApi(overrides?: Partial<ApiClient>): ApiClient {
  return {
    getR2Catalog: vi.fn(async (catalog) => {
      if (catalog === "filters") {
        return {
          source: "local",
          updatedAt: null,
          categories: [{ id: "film", label: "Film" }],
          items: [
            { id: "flt_warm", name: "Warm Film", category: "film", trending: true },
            { id: "flt_mono", name: "Noir Mono", category: "bw" },
          ],
        };
      }
      if (catalog === "effects") {
        return {
          source: "local",
          updatedAt: null,
          categories: [{ id: "glitch", label: "Glitch" }],
          items: [
            { id: "fx_rgb", name: "RGB Split", category: "glitch", trending: true },
            { id: "fx_blur", name: "Lens Blur", category: "lens" },
          ],
        };
      }
      if (catalog === "stickers") {
        return {
          source: "local",
          updatedAt: null,
          categories: [{ id: "emoji", label: "Emoji" }],
          items: [
            {
              id: "stk_cat",
              name: "Cat Smile",
              category: "emoji",
              relPath: "stickers/emoji/cat.png",
              thumbnailUrl: "/public/stickers/emoji/cat.png",
            },
            {
              id: "stk_star",
              name: "Gold Star",
              category: "emoji",
              relPath: "stickers/emoji/star.png",
              thumbnailUrl: "/public/stickers/emoji/star.png",
            },
          ],
        };
      }
      if (catalog === "transitions") {
        return {
          source: "local",
          updatedAt: null,
          categories: [{ id: "fade", label: "Fade" }],
          items: [
            { id: "tr_fade", name: "Cross Fade", category: "fade", trending: true },
            { id: "tr_slide", name: "Quick Slide", category: "slide" },
          ],
        };
      }
      return { source: "local", updatedAt: null, items: [], music: [], sfx: [] };
    }),
    getR2CacheStatus: vi.fn(async () => ({ audio: [], stickers: ["stickers/emoji/star.png"] })),
    r2Prefetch: vi.fn(async (payload) => ({
      ok: true as const,
      cached: true,
      fromRemote: true,
      relPath: payload.relPath ?? "",
      url: `/public/${payload.relPath ?? ""}`,
    })),
    getFavorites: vi.fn(async () => ({
      effects: ["fx_rgb"],
      transitions: ["tr_fade"],
      stickers: ["stk_star"],
      voices: null,
    })),
    saveFavorites: vi.fn(async (patch) => ({
      success: true as const,
      favorites: { ...patch },
    })),
    ...overrides,
  } as unknown as ApiClient;
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("CatalogShell & visual catalog panels", () => {
  it("bounds grid rendering with Load more pagination and resets on filter changes", () => {
    const manyItems: CatalogItem[] = Array.from({ length: 60 }, (_, idx) => ({
      id: `item_${idx}`,
      name: idx % 2 === 0 ? `Alpha ${idx}` : `Beta ${idx}`,
      category: idx % 2 === 0 ? "alpha" : "beta",
    }));
    const onApply = vi.fn();

    const el = mount(
      <CatalogShell
        heading="Test Catalog"
        locale="en"
        items={manyItems}
        categories={[
          { id: "alpha", label: "Alpha" },
          { id: "beta", label: "Beta" },
        ]}
        favorites={["item_0"]}
        searchPlaceholder="Search test"
        emptyMessage="Nothing found"
        pageSize={24}
        onApply={onApply}
      />,
    );

    expect(el.querySelectorAll("[data-catalog-card]").length).toBe(24);
    const loadMoreBtn = el.querySelector<HTMLButtonElement>("[data-catalog-load-more]");
    expect(loadMoreBtn?.textContent).toContain("36");

    act(() => {
      loadMoreBtn?.click();
    });
    expect(el.querySelectorAll("[data-catalog-card]").length).toBe(48);

    const searchInput = el.querySelector<HTMLInputElement>("input[type='search']");
    expect(searchInput).not.toBeNull();
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(searchInput, "Alpha 0");
      searchInput?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(el.querySelectorAll("[data-catalog-card]").length).toBe(1);

    act(() => {
      el.querySelector<HTMLButtonElement>("[data-catalog-favorites-toggle]")?.click();
    });
    expect(el.querySelectorAll("[data-catalog-card]").length).toBe(1);
    act(() => {
      el.querySelector<HTMLButtonElement>("[data-catalog-action]")?.click();
    });
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ id: "item_0" }));
  });

  it("renders offline and error states with working retry in CatalogShell", () => {
    const onRetry = vi.fn();
    const el = mount(
      <CatalogShell
        heading="Test"
        locale="en"
        items={[]}
        categories={[]}
        favorites={[]}
        status="offline"
        searchPlaceholder="Search"
        emptyMessage="Empty"
        onRetry={onRetry}
        onApply={vi.fn()}
      />,
    );
    expect(el.querySelector("[data-catalog-state='offline']")).not.toBeNull();
    act(() => {
      el.querySelector<HTMLButtonElement>("[data-catalog-retry]")?.click();
    });
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("loads Filters, VideoEffects, Transitions panels with search, favorites, preview, apply, and drag callbacks", async () => {
    const api = createCatalogMockApi();
    const onApply = vi.fn();
    const onPreview = vi.fn();
    const onDragStartPayload = vi.fn();

    const filtersEl = mount(
      <FiltersCatalogPanel
        api={api}
        locale="en"
        onApply={onApply}
        onPreview={onPreview}
        onDragStartPayload={onDragStartPayload}
      />,
    );
    await flush();
    expect(filtersEl.textContent).toContain("Warm Film");
    act(() => {
      filtersEl.querySelector<HTMLButtonElement>("[data-catalog-preview]")?.click();
      filtersEl.querySelector<HTMLButtonElement>("[data-catalog-action]")?.click();
      filtersEl
        .querySelector<HTMLElement>("[data-catalog-card]")
        ?.dispatchEvent(new Event("dragstart", { bubbles: true }));
    });
    expect(onPreview).toHaveBeenCalledWith(expect.objectContaining({ id: "flt_warm" }));
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ id: "flt_warm" }));
    expect(onDragStartPayload).toHaveBeenCalledTimes(1);

    act(() => {
      root?.unmount();
    });
    root = null;
    filtersEl.remove();

    const fxEl = mount(<VideoEffectsCatalogPanel api={api} locale="en" onApply={onApply} />);
    await flush();
    expect(fxEl.textContent).toContain("RGB Split");
    act(() => {
      fxEl.querySelector<HTMLButtonElement>("[data-catalog-fav]")?.click();
    });
    await flush();
    expect(api.saveFavorites).toHaveBeenCalledWith({ effects: [] });

    act(() => {
      root?.unmount();
    });
    root = null;
    fxEl.remove();

    const trEl = mount(<TransitionsCatalogPanel api={api} locale="en" onApply={onApply} />);
    await flush();
    expect(trEl.textContent).toContain("Cross Fade");
    act(() => {
      trEl.querySelector<HTMLButtonElement>("[data-catalog-fav]")?.click();
    });
    await flush();
    expect(api.saveFavorites).toHaveBeenCalledWith({ transitions: [] });
  });

  it("gates uncached Stickers behind r2AssetCache download -> cached -> add flow", async () => {
    const api = createCatalogMockApi();
    const cacheStore = createR2AssetCacheStore(api);
    const onApply = vi.fn();

    const el = mount(
      <StickersCatalogPanel api={api} cacheStore={cacheStore} locale="en" onApply={onApply} />,
    );
    await flush();

    // Uncached sticker shows download button and does NOT render img src before prefetch
    const catCard = el.querySelector<HTMLElement>("[data-catalog-card='stk_cat']");
    expect(catCard?.querySelector("img")).toBeNull();
    expect(catCard?.querySelector("[data-catalog-action]")?.getAttribute("data-asset-status")).toBe("idle");

    // Pre-cached sticker renders img and add button immediately
    const starCard = el.querySelector<HTMLElement>("[data-catalog-card='stk_star']");
    expect(starCard?.querySelector("img")?.getAttribute("src")).toBe("/public/stickers/emoji/star.png");
    expect(starCard?.querySelector("[data-catalog-action]")?.getAttribute("data-asset-status")).toBe("cached");

    // Clicking download prefetches and unlocks add
    await act(async () => {
      catCard?.querySelector<HTMLButtonElement>("[data-catalog-action]")?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(api.r2Prefetch).toHaveBeenCalledWith({ relPath: "stickers/emoji/cat.png" });
    expect(catCard?.querySelector("[data-catalog-action]")?.getAttribute("data-asset-status")).toBe("cached");

    act(() => {
      catCard?.querySelector<HTMLButtonElement>("[data-catalog-action]")?.click();
    });
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ id: "stk_cat" }));
  });

  it("renders built-in offline .webp stickers even when R2 returns empty or NETWORK_ERROR", async () => {
    const api = createCatalogMockApi({
      getR2Catalog: vi.fn(async () => {
        throw new ApiClientError(0, "Network request failed", { code: "NETWORK_ERROR" });
      }),
    });
    const onApply = vi.fn();
    const el = mount(<StickersCatalogPanel api={api} locale="en" onApply={onApply} />);
    await flush();
    expect(el.querySelectorAll("[data-catalog-card]").length).toBeGreaterThanOrEqual(20);
    const heartCard = el.querySelector<HTMLElement>("[data-catalog-card='red_heart']");
    expect(heartCard).not.toBeNull();
    expect(heartCard?.querySelector("[data-catalog-action]")?.getAttribute("data-asset-status")).toBe("cached");
    act(() => {
      heartCard?.querySelector<HTMLButtonElement>("[data-catalog-action]")?.click();
    });
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ id: "red_heart", isLocal: true }));
  });

  it("renders built-in offline VideoEffects (12 categories), Transitions (9 categories), and Filters (color presets) when R2 is empty", async () => {
    const emptyApi = createCatalogMockApi({
      getR2Catalog: vi.fn(async () => ({ source: "fallback", updatedAt: null, items: [], categories: [] })),
    });
    const onApplyFx = vi.fn();
    const fxEl = mount(<VideoEffectsCatalogPanel api={emptyApi} locale="en" onApply={onApplyFx} />);
    await flush();
    for (const cat of [
      "all",
      "trending",
      "earth-3d",
      "camera",
      "camera-hud",
      "lens-light",
      "glitch-vhs",
      "distortion",
      "weather",
      "particles",
      "nightclub",
      "frames",
    ]) {
      expect(fxEl.querySelector(`[data-catalog-category='${cat}']`)).not.toBeNull();
    }
    expect(fxEl.querySelectorAll("[data-catalog-card]").length).toBeGreaterThanOrEqual(15);
    act(() => {
      fxEl.querySelector<HTMLButtonElement>("[data-catalog-category='earth-3d']")?.click();
    });
    const earthCard = fxEl.querySelector<HTMLElement>("[data-catalog-card]");
    expect(earthCard).not.toBeNull();
    act(() => {
      earthCard?.querySelector<HTMLButtonElement>("[data-catalog-action]")?.click();
    });
    expect(onApplyFx).toHaveBeenCalledTimes(1);

    act(() => {
      root?.unmount();
    });
    root = null;
    fxEl.remove();

    const onApplyTr = vi.fn();
    const trEl = mount(<TransitionsCatalogPanel api={emptyApi} locale="en" onApply={onApplyTr} />);
    await flush();
    for (const cat of [
      "all",
      "trending",
      "basic",
      "slide-wipe",
      "camera-blur",
      "3d",
      "glitch",
      "open-close",
      "creative",
    ]) {
      expect(trEl.querySelector(`[data-catalog-category='${cat}']`)).not.toBeNull();
    }
    expect(trEl.querySelectorAll("[data-catalog-card]").length).toBeGreaterThanOrEqual(15);

    act(() => {
      root?.unmount();
    });
    root = null;
    trEl.remove();

    const onApplyFlt = vi.fn();
    const fltEl = mount(<FiltersCatalogPanel api={emptyApi} locale="en" onApply={onApplyFlt} />);
    await flush();
    expect(fltEl.querySelectorAll("[data-catalog-card]").length).toBeGreaterThanOrEqual(20);
    expect(fltEl.querySelector("[data-filter-preview]")).not.toBeNull();
    const firstFilterAction = fltEl.querySelector<HTMLButtonElement>("[data-catalog-action]");
    act(() => {
      firstFilterAction?.click();
    });
    expect(onApplyFlt).toHaveBeenCalledTimes(1);
  });
});

describe("AudioCatalogPanel & TextPresetsPanel", () => {
  it("keeps <audio preload='none'>, blocks direct https: URLs until prefetched to /public/audio/*, plays local/imported audio immediately, and cleans up on unmount", async () => {
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockImplementation(() => Promise.resolve());
    const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    const loadSpy = vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});

    const api = createCatalogMockApi({
      getR2Catalog: vi.fn(async () => ({
        source: "local",
        updatedAt: null,
        music: [
          {
            id: "mus_remote",
            name: "Synth Pulse",
            fileName: "synth_pulse.mp3",
            category: "Music",
            duration: 95,
            url: "https://cdn.example.com/audio/music/synth_pulse.mp3",
            isMusic: true,
          },
        ],
        sfx: [
          {
            id: "sfx_cached",
            name: "Whoosh Hit",
            fileName: "whoosh.wav",
            category: "SFX",
            duration: 2,
            url: "/public/audio/sfx/whoosh.wav",
            isMusic: false,
          },
        ],
      })),
      getR2CacheStatus: vi.fn(async () => ({
        audio: ["audio/sfx/whoosh.wav"],
        stickers: [],
      })),
      getSettings: vi.fn(async () => ({
        importedAudio: [
          {
            id: "aud_local",
            name: "Voice Memo.wav",
            url: "/projects/cc_1/audio/voice_memo.wav",
            duration: 12,
            category: "Imported",
          },
        ],
      })),
      getProject: vi.fn(async () => ({
        project: {
          id: "cc_1",
          importedAudio: [
            {
              id: "aud_local",
              name: "Voice Memo.wav",
              url: "/projects/cc_1/audio/voice_memo.wav",
              duration: 12,
              category: "Imported",
            },
            {
              id: "aud_blob",
              name: "Temp Clip.ogg",
              url: `blob:${window.location.origin}/temp-clip`,
              duration: 4,
              category: "Imported",
            },
          ],
        },
      })) as unknown as ApiClient["getProject"],
    });
    const cacheStore = createR2AssetCacheStore(api);
    const onPreview = vi.fn();

    const el = mount(
      <AudioCatalogPanel
        api={api}
        cacheStore={cacheStore}
        projectId="cc_1"
        locale="en"
        onApply={vi.fn()}
        onPreview={onPreview}
      />,
    );
    await flush();

    const audioEl = el.querySelector("audio");
    expect(audioEl).not.toBeNull();
    expect(audioEl?.getAttribute("preload")).toBe("none");
    expect(audioEl?.getAttribute("src")).toBeNull();

    // Local project audio plays immediately without calling prefetch
    act(() => {
      el.querySelector<HTMLButtonElement>("[data-audio-preview='aud_local']")?.click();
    });
    expect(audioEl?.getAttribute("src")).toBe("/projects/cc_1/audio/voice_memo.wav");
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(api.r2Prefetch).not.toHaveBeenCalled();

    // Uncached remote https track must NOT assign https: src; it prefetches first then plays /public/audio/*
    await act(async () => {
      el.querySelector<HTMLButtonElement>("[data-audio-preview='mus_remote']")?.click();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(api.r2Prefetch).toHaveBeenCalledWith({ relPath: "audio/music/synth_pulse.mp3" });
    expect(audioEl?.getAttribute("src")).toBe("/public/audio/music/synth_pulse.mp3");
    expect(audioEl?.getAttribute("src")).not.toContain("https://");

    // Unmount pauses audio, removes src, calls load(), and clears preview callback
    act(() => {
      root?.unmount();
    });
    root = null;
    expect(pauseSpy).toHaveBeenCalled();
    expect(loadSpy).toHaveBeenCalled();
    expect(audioEl?.getAttribute("src")).toBeNull();
    expect(onPreview).toHaveBeenLastCalledWith(null);
  });

  it("uploads audio via uploadProjectStream (source: audio_tab) and deletes imported assets via deleteProjectAsset", async () => {
    const uploadProjectStream = vi.fn(async () => ({
      success: true as const,
      asset: {
        id: "aud_new",
        name: "drop.mp3",
        url: "/projects/cc_42/audio/123_drop.mp3",
        duration: 6,
        category: "Imported",
      },
      mediaAssets: [],
    }));
    const deleteProjectAsset = vi.fn(async () => ({ success: true as const }));
    const saveSettings = vi.fn(async (patch) => ({ success: true as const, settings: patch }));
    const api = createCatalogMockApi({
      getR2Catalog: vi.fn(async () => ({ source: "local", updatedAt: null, music: [], sfx: [] })),
      getR2CacheStatus: vi.fn(async () => ({ audio: [], stickers: [] })),
      getSettings: vi.fn(async () => ({ importedAudio: [] })),
      getProject: vi.fn(async () => ({ project: { id: "cc_42", importedAudio: [] } })) as unknown as ApiClient["getProject"],
      uploadProjectStream,
      deleteProjectAsset,
      saveSettings,
    });

    const el = mount(
      <AudioCatalogPanel
        api={api}
        cacheStore={createR2AssetCacheStore(api)}
        projectId="cc_42"
        locale="en"
        onApply={vi.fn()}
      />,
    );
    await flush();

    const fileInput = el.querySelector<HTMLInputElement>("input[type='file']");
    expect(fileInput).not.toBeNull();
    const fakeFile = new File(["abc"], "drop.mp3", { type: "audio/mpeg" });
    Object.defineProperty(fileInput!, "files", { value: [fakeFile], configurable: true });

    await act(async () => {
      fileInput?.dispatchEvent(new Event("change", { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(uploadProjectStream).toHaveBeenCalledWith(
      "cc_42",
      fakeFile,
      expect.objectContaining({ fileName: "drop.mp3", type: "audio", source: "audio_tab" }),
    );
    expect(saveSettings).toHaveBeenCalledWith({
      importedAudio: [expect.objectContaining({ id: "aud_new", name: "drop.mp3" })],
    });
    expect(el.textContent).toContain("drop.mp3");

    await act(async () => {
      el.querySelector<HTMLButtonElement>("[data-audio-delete='aud_new']")?.click();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(deleteProjectAsset).toHaveBeenCalledWith("cc_42", {
      assetId: "aud_new",
      url: "/projects/cc_42/audio/123_drop.mp3",
    });
    expect(saveSettings).toHaveBeenLastCalledWith({ importedAudio: [] });
    expect(el.textContent).not.toContain("drop.mp3");
  });

  it("blocks direct https: playback when prefetch returns { ok: false, error }", async () => {
    const api = createCatalogMockApi({
      getR2Catalog: vi.fn(async () => ({
        source: "local",
        updatedAt: null,
        music: [
          {
            id: "mus_fail",
            name: "Remote Only",
            fileName: "remote_only.mp3",
            category: "Music",
            url: "https://cdn.example.com/audio/music/remote_only.mp3",
            isMusic: true,
          },
        ],
        sfx: [],
      })),
      getR2CacheStatus: vi.fn(async () => ({ audio: [], stickers: [] })),
      getSettings: vi.fn(async () => ({})),
      r2Prefetch: vi.fn(async () => ({ ok: false as const, error: "Offline" })),
    });

    const el = mount(
      <AudioCatalogPanel
        api={api}
        cacheStore={createR2AssetCacheStore(api)}
        locale="en"
        onApply={vi.fn()}
      />,
    );
    await flush();

    await act(async () => {
      el.querySelector<HTMLButtonElement>("[data-audio-preview='mus_fail']")?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(el.querySelector("audio")?.getAttribute("src")).toBeNull();
    expect(el.textContent).toContain("Offline");
  });

  it("searches TextPresetsPanel, normalizes unwrapped GET /api/favorites with voices: null, and persists font-favorites", async () => {
    const saveFontFavorites = vi.fn(async (favorites: string[]) => ({
      success: true as const,
      favorites,
    }));
    const api = createCatalogMockApi({
      getFontFavorites: vi.fn(async () => ({ favorites: ["Montserrat"] })),
      saveFontFavorites,
      getFavorites: vi.fn(async () => ({
        textTemplates: ["preset_bold_headline"],
        voices: null,
      })),
    });
    const onApply = vi.fn();

    const el = mount(<TextPresetsPanel api={api} locale="en" onApply={onApply} />);
    await flush();

    // Font favorite loaded & badge shown
    const montFavBtn = el.querySelector<HTMLButtonElement>("[data-font-fav='Montserrat']");
    expect(montFavBtn?.getAttribute("aria-pressed")).toBe("true");

    // Toggle font favorite persists via /api/font-favorites
    await act(async () => {
      montFavBtn?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(saveFontFavorites).toHaveBeenCalledWith([]);

    // Toggle template favorite persists via /api/favorites
    act(() => {
      el.querySelector<HTMLButtonElement>("[data-catalog-fav='preset_bold_headline']")?.click();
    });
    await flush();
    expect(api.saveFavorites).toHaveBeenCalledWith({ textTemplates: [] });

    // Search filters by font family
    const searchInput = el.querySelector<HTMLInputElement>("input[type='search']");
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(searchInput, "Poppins");
      searchInput?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const cards = el.querySelectorAll("[data-catalog-card]");
    expect(cards.length).toBeGreaterThan(0);
    expect(el.textContent).toContain("Poppins");
    act(() => {
      el.querySelector<HTMLButtonElement>("[data-catalog-action]")?.click();
    });
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ fontFamily: "Poppins" }));
  });

  it("resets audio preview on play() rejection, cancels pending uncached prefetch on rapid toggle, locks import/delete, excludes blob: from saveSettings, skips saveSettings when getSettings fails, and keeps local tracks when R2 is offline", async () => {
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockImplementation(() => Promise.reject(new Error("Decode error")));
    const loadSpy = vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
    const pendingPrefetch = createDeferred<Awaited<ReturnType<ApiClient["r2Prefetch"]>>>();
    const saveSettings = vi.fn(async (patch) => ({ success: true as const, settings: patch }));
    const uploadDeferred = createDeferred<Awaited<ReturnType<ApiClient["uploadProjectStream"]>>>();
    const uploadProjectStream = vi.fn(() => uploadDeferred.promise);
    const deleteProjectAsset = vi.fn(async () => ({ success: true as const }));

    const api = createCatalogMockApi({
      getR2Catalog: vi.fn(async () => {
        throw new ApiClientError(0, "Network request failed", { code: "NETWORK_ERROR" });
      }),
      getR2CacheStatus: vi.fn(async () => ({ audio: [], stickers: [] })),
      r2Prefetch: vi.fn(() => pendingPrefetch.promise),
      getSettings: vi.fn(async () => {
        throw new Error("settings unavailable");
      }),
      getProject: vi.fn(async () => ({
        project: {
          id: "cc_1",
          importedAudio: [
            {
              id: "aud_mine",
              name: "Mine.wav",
              url: "/projects/cc_1/audio/mine.wav",
              duration: 5,
            },
            {
              id: "aud_other",
              name: "Other.wav",
              url: "/projects/cc_other/audio/other.wav",
              duration: 5,
            },
            {
              id: "aud_blob",
              name: "Blob.ogg",
              url: `blob:${window.location.origin}/blob-1`,
              duration: 2,
            },
          ],
        },
      })) as unknown as ApiClient["getProject"],
      uploadProjectStream,
      deleteProjectAsset,
      saveSettings,
    });
    const cacheStore = createR2AssetCacheStore(api);

    const el = mount(
      <AudioCatalogPanel
        api={api}
        cacheStore={cacheStore}
        projectId="cc_1"
        locale="en"
        items={undefined}
        onApply={vi.fn()}
      />,
    );
    await flush();

    // Offline R2 catalog still displays local/imported tracks with offline notice.
    expect(el.textContent).toContain("Mine.wav");
    expect(el.querySelector("[role='alert']")?.textContent).toContain("offline");
    // Foreign project delete button is hidden.
    expect(el.querySelector("[data-audio-delete='aud_mine']")).not.toBeNull();
    expect(el.querySelector("[data-audio-delete='aud_other']")).toBeNull();

    // play() rejection resets active state and calls load().
    const mineBtn = el.querySelector<HTMLButtonElement>("[data-audio-preview='aud_mine']");
    await act(async () => {
      mineBtn?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(mineBtn?.getAttribute("aria-pressed")).toBe("false");
    expect(loadSpy).toHaveBeenCalled();

    // Concurrent import lock disables file input & delete buttons; invalid file is rejected.
    const fileInput = el.querySelector<HTMLInputElement>("input[type='file']")!;
    const badFile = new File(["nope"], "bad.exe", { type: "application/x-msdownload" });
    Object.defineProperty(fileInput, "files", { value: [badFile], configurable: true });
    act(() => {
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(uploadProjectStream).not.toHaveBeenCalled();

    const goodFile = new File(["abc"], "valid.mp3", { type: "audio/mpeg" });
    Object.defineProperty(fileInput, "files", { value: [goodFile], configurable: true });
    act(() => {
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(fileInput.disabled).toBe(true);
    expect(el.querySelector<HTMLButtonElement>("[data-audio-delete='aud_mine']")?.disabled).toBe(
      true,
    );
    await act(async () => {
      uploadDeferred.resolve({
        success: true as const,
        asset: {
          id: "aud_new",
          name: "valid.mp3",
          url: "/projects/cc_1/audio/valid.mp3",
          duration: 3,
        },
        mediaAssets: [],
      });
      await Promise.resolve();
      await Promise.resolve();
    });
    // getSettings failed -> saveSettings MUST be skipped.
    expect(saveSettings).not.toHaveBeenCalled();

    // Unmount and remount with healthy settings to verify blob: exclusion and rapid prefetch toggle cancel.
    act(() => {
      root?.unmount();
    });
    root = null;
    el.remove();

    const api2 = createCatalogMockApi({
      getR2Catalog: vi.fn(async () => ({
        source: "local",
        updatedAt: null,
        music: [
          {
            id: "mus_uncached",
            name: "Uncached",
            fileName: "uncached.mp3",
            category: "Music",
            isMusic: true,
          },
        ],
        sfx: [],
      })),
      getR2CacheStatus: vi.fn(async () => ({ audio: [], stickers: [] })),
      r2Prefetch: vi.fn(() => pendingPrefetch.promise),
      getSettings: vi.fn(async () => ({ importedAudio: [] })),
      getProject: vi.fn(async () => ({
        project: {
          id: "cc_1",
          importedAudio: [
            {
              id: "aud_blob",
              name: "Blob.ogg",
              url: `blob:${window.location.origin}/blob-2`,
              duration: 2,
            },
          ],
        },
      })) as unknown as ApiClient["getProject"],
      uploadProjectStream: vi.fn(async () => ({
        success: true as const,
        asset: {
          id: "aud_ok",
          name: "ok.mp3",
          url: "/projects/cc_1/audio/ok.mp3",
          duration: 4,
        },
        mediaAssets: [],
      })),
      saveSettings,
    });
    const el2 = mount(
      <AudioCatalogPanel
        api={api2}
        cacheStore={createR2AssetCacheStore(api2)}
        projectId="cc_1"
        locale="en"
        onApply={vi.fn()}
      />,
    );
    await flush();

    // Rapid click on uncached preview then click again cancels before prefetch resolves.
    playSpy.mockClear();
    act(() => {
      el2.querySelector<HTMLButtonElement>("[data-audio-preview='mus_uncached']")?.click();
      el2.querySelector<HTMLButtonElement>("[data-audio-preview='mus_uncached']")?.click();
    });
    await act(async () => {
      pendingPrefetch.resolve({
        ok: true,
        cached: true,
        fromRemote: true,
        relPath: "audio/music/uncached.mp3",
        url: "/public/audio/music/uncached.mp3",
      });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(playSpy).not.toHaveBeenCalled();

    // Importing excludes blob: entries from saveSettings payload.
    const fileInput2 = el2.querySelector<HTMLInputElement>("input[type='file']")!;
    Object.defineProperty(fileInput2, "files", { value: [goodFile], configurable: true });
    await act(async () => {
      fileInput2.dispatchEvent(new Event("change", { bubbles: true }));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(saveSettings).toHaveBeenCalledWith({
      importedAudio: [expect.objectContaining({ id: "aud_ok" })],
    });
  });

  it("rolls back favorites on save failure, handles rapid double toggles, ignores stale hydration, resets controlled favorites mode, and localizes vi default categories without duplicate B&W", async () => {
    const delayedFavs = createDeferred<Awaited<ReturnType<ApiClient["getFavorites"]>>>();
    const saveCalls: Array<Record<string, unknown>> = [];
    const saveFavorites = vi.fn(async (patch) => {
      saveCalls.push(patch);
      if (saveCalls.length === 1) throw new Error("save failed");
      return { success: true as const, favorites: patch };
    });

    const api = createCatalogMockApi({
      getFavorites: vi.fn(() => delayedFavs.promise),
      saveFavorites,
    });
    const el = mount(<VideoEffectsCatalogPanel api={api} locale="en" onApply={vi.fn()} />);
    await flush();

    // Toggle two items rapidly before initial getFavorites resolves.
    await act(async () => {
      el.querySelector<HTMLButtonElement>("[data-catalog-fav='fx_rgb']")?.click();
      el.querySelector<HTMLButtonElement>("[data-catalog-fav='fx_blur']")?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    // Both toggles preserved (never dropped by stale closure), and seq=1 failure did NOT roll back seq=2.
    expect(saveCalls[0]).toEqual({ effects: ["fx_rgb"] });
    expect(saveCalls[1]).toEqual({ effects: ["fx_rgb", "fx_blur"] });
    expect(el.querySelector("[data-catalog-fav='fx_rgb']")?.getAttribute("aria-pressed")).toBe("true");
    expect(el.querySelector("[data-catalog-fav='fx_blur']")?.getAttribute("aria-pressed")).toBe("true");

    // Late initial getFavorites MUST be ignored once dirty.
    await act(async () => {
      delayedFavs.resolve({ effects: [], voices: null });
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(el.querySelector("[data-catalog-fav='fx_blur']")?.getAttribute("aria-pressed")).toBe("true");

    act(() => {
      root?.unmount();
    });
    root = null;
    el.remove();

    // Single font favorite failure rolls back in TextPresetsPanel.
    const fontApi = createCatalogMockApi({
      getFontFavorites: vi.fn(async () => ({ favorites: ["Montserrat"] })),
      saveFontFavorites: vi.fn(async () => {
        throw new Error("boom");
      }),
    });
    const tpEl = mount(<TextPresetsPanel api={fontApi} locale="en" onApply={vi.fn()} />);
    await flush();
    await act(async () => {
      tpEl.querySelector<HTMLButtonElement>("[data-font-fav='Montserrat']")?.click();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(tpEl.querySelector("[data-font-fav='Montserrat']")?.getAttribute("aria-pressed")).toBe("true");

    act(() => {
      root?.unmount();
    });
    root = null;
    tpEl.remove();

    // Controlled activeCategory leaving "favorites" resets showOnlyFavs.
    const items: CatalogItem[] = [
      { id: "a", name: "Alpha", category: "cat1" },
      { id: "b", name: "Beta", category: "cat1" },
    ];
    const shellEl = mount(
      <CatalogShell
        heading="Shell"
        locale="en"
        items={items}
        categories={[{ id: "cat1", label: "Cat 1" }]}
        favorites={["a"]}
        activeCategory="favorites"
        onCategoryChange={vi.fn()}
        searchPlaceholder="Search"
        emptyMessage="Empty"
        onApply={vi.fn()}
      />,
    );
    expect(shellEl.querySelectorAll("[data-catalog-card]").length).toBe(1);
    act(() => {
      root?.render(
        <StrictMode>
          <CatalogShell
            heading="Shell"
            locale="en"
            items={items}
            categories={[{ id: "cat1", label: "Cat 1" }]}
            favorites={["a"]}
            activeCategory="all"
            onCategoryChange={vi.fn()}
            searchPlaceholder="Search"
            emptyMessage="Empty"
            onApply={vi.fn()}
          />
        </StrictMode>,
      );
    });
    expect(shellEl.querySelectorAll("[data-catalog-card]").length).toBe(2);
    expect(
      shellEl.querySelector("[data-catalog-favorites-toggle]")?.getAttribute("aria-pressed"),
    ).toBe("false");

    act(() => {
      root?.unmount();
    });
    root = null;
    shellEl.remove();

    // vi default category labels localized & backend "B&W" category deduplicated with "bw".
    const viApi = createCatalogMockApi({
      getR2Catalog: vi.fn(async () => ({
        source: "local",
        updatedAt: null,
        categories: ["B&W"],
        items: [
          { id: "flt_1", name: "Noir", category: "B&W" },
          { id: "flt_2", name: "Mono", category: "bw" },
        ],
      })),
    });
    const fltEl = mount(<FiltersCatalogPanel api={viApi} locale="vi" onApply={vi.fn()} />);
    await flush();
    expect(fltEl.textContent).toContain("Điện ảnh");
    expect(fltEl.textContent).toContain("Trắng đen");
    const bwButtons = fltEl.querySelectorAll("[data-catalog-category='bw'], [data-catalog-category='b&w']");
    expect(bwButtons.length).toBe(1);
    act(() => {
      (bwButtons[0] as HTMLButtonElement).click();
    });
    expect(fltEl.querySelectorAll("[data-catalog-card]").length).toBeGreaterThanOrEqual(2);
    expect(fltEl.querySelector("[data-catalog-card='flt_1']")).not.toBeNull();
    expect(fltEl.querySelector("[data-catalog-card='flt_2']")).not.toBeNull();
  });
});
