import express, { type RequestHandler, type Router } from "express";
import { errorMessage, sendError, sendOkError } from "../core/errors";
import type { SettingsService, StoredTtsProvider } from "../core/settings";
import { DEFAULT_MODELS_CATALOG, type R2CatalogService } from "./r2";
import type { SealedCatalogLoader, SealedVoiceEntry } from "./sealed";

export interface CatalogRouterDeps {
  settings: Pick<SettingsService, "read">;
  sealedCatalog: SealedCatalogLoader;
  r2Catalog: R2CatalogService;
  fetch?: typeof globalThis.fetch;
}

const ELEVENLABS_PRESETS = [
  {
    id: "21m00Tcm4TlvDq8ikWAM",
    label: "Rachel - Calm & Narrative",
    gender: "Female",
    lang: "English (US)",
    desc: "Calm, gentle narrative voice for audiobooks & stories",
  },
  {
    id: "AZnzlk1XvdvUeBnXmlld",
    label: "Domi - Strong & Confident",
    gender: "Female",
    lang: "English (US)",
    desc: "Strong, crisp voice with great presence",
  },
  {
    id: "EXAVITQu4vr4xnSDxMaL",
    label: "Bella - Expressive & Warm",
    gender: "Female",
    lang: "English (US)",
    desc: "Warm, engaging storytelling voice",
  },
  {
    id: "ErXwobaYiN019PkySvjV",
    label: "Antoni - Professional & Balanced",
    gender: "Male",
    lang: "English (US)",
    desc: "Smooth, balanced narrator for explainers & news",
  },
  {
    id: "MF3mGyEYCl7XYWbV9V6O",
    label: "Elli - Young & Energetic",
    gender: "Female",
    lang: "English (US)",
    desc: "Youthful, bright voice for creative videos",
  },
  {
    id: "TxGEqnHWrfWFTfGW9XjX",
    label: "Josh - Deep & Resonant",
    gender: "Male",
    lang: "English (US)",
    desc: "Deep baritone with resonant authority",
  },
  {
    id: "pNInz6obpgDQGcFmaJgB",
    label: "Adam - Deep & Narrative",
    gender: "Male",
    lang: "English (US)",
    desc: "Deep, engaging narrator perfect for long videos",
  },
] as const;

const MINIMAX_PRESETS = [
  { id: "male-qn-qingse", label: "Qingse", gender: "Male", lang: "English/Chinese", desc: "Youthful, energetic" },
  { id: "male-qn-jingying", label: "Jingying", gender: "Male", lang: "English/Chinese", desc: "Elite, professional" },
  { id: "female-shaonv", label: "Shaonv", gender: "Female", lang: "English/Chinese", desc: "Sweet, bright" },
  { id: "female-yujie", label: "Yujie", gender: "Female", lang: "English/Chinese", desc: "Mature, elegant" },
  { id: "presenter_male", label: "Presenter M", gender: "Male", lang: "English/Chinese", desc: "News anchor" },
  { id: "presenter_female", label: "Presenter F", gender: "Female", lang: "English/Chinese", desc: "News anchor" },
  { id: "audiobook_male_1", label: "Narrator M", gender: "Male", lang: "English/Chinese", desc: "Deep narrator" },
  { id: "audiobook_female_1", label: "Narrator F", gender: "Female", lang: "English/Chinese", desc: "Warm narrator" },
] as const;

const AUDIO_PREFETCH_RE = /^audio\/(music|sfx)\/[a-zA-Z0-9._-]+\.(mp3|wav|ogg|m4a)$/i;
const STICKER_PREFETCH_RE = /^stickers\/([a-zA-Z0-9._-]+\/)?[a-zA-Z0-9._-]+\.(png|jpg|jpeg|webp|gif|svg)$/i;

interface CategoryItemsCatalog {
  updatedAt?: string | null;
  categories?: unknown[];
  items?: Array<Record<string, unknown>>;
}

function asyncHandler(fn: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function scrubSecret(message: string, secret: string): string {
  if (!secret) return message;
  const jsonEscaped = JSON.stringify(secret).slice(1, -1);
  const uriEncoded = encodeURIComponent(secret);
  let out = message;
  for (const form of new Set([secret, jsonEscaped, uriEncoded])) {
    if (form) out = out.replaceAll(form, "[REDACTED]");
  }
  return out;
}

function isSafePrefetchRelPath(relPath: string): boolean {
  if (!relPath || relPath.includes("\0") || relPath.includes("\\")) return false;
  if (relPath.split("/").some((seg) => !seg || seg === "." || seg === ".." || seg.includes(".."))) return false;
  return AUDIO_PREFETCH_RE.test(relPath) || STICKER_PREFETCH_RE.test(relPath);
}

export function createCatalogRouter(deps: CatalogRouterDeps): Router {
  const router = express.Router();
  const fetchFn = deps.fetch ?? globalThis.fetch;
  const jsonParser = express.json({ limit: "1mb" });

  router.get("/api/tts/voices", async (req, res) => {
    try {
      const engine = String(req.query.engine ?? "all").toLowerCase();
      const settings = deps.settings.read();

      if (engine === "elevenlabs" || engine.includes("eleven")) {
        const providers = Array.isArray(settings.ttsSettings?.providers)
          ? (settings.ttsSettings.providers as StoredTtsProvider[])
          : [];
        const matchedProvider = providers.find(
          (provider) =>
            String(provider?.name ?? "").toLowerCase().includes("eleven") &&
            provider?.enabled &&
            (provider?.savedApiKey || provider?.apiKey),
        );
        const voiceAiKeys =
          settings.voiceAiKeys && typeof settings.voiceAiKeys === "object"
            ? (settings.voiceAiKeys as Record<string, unknown>)
            : {};
        const queryApiKey = typeof req.query.apiKey === "string" ? req.query.apiKey.trim() : "";
        const apiKey =
          queryApiKey ||
          String(matchedProvider?.savedApiKey ?? "").trim() ||
          String(matchedProvider?.apiKey ?? "").trim() ||
          String(voiceAiKeys.elevenlabs ?? "").trim();

        if (!apiKey) {
          res.json({ voices: [...ELEVENLABS_PRESETS], isPreset: true });
          return;
        }

        try {
          const response = await fetchFn("https://api.elevenlabs.io/v1/voices", {
            headers: { "xi-api-key": apiKey },
            signal: AbortSignal.timeout(5_000),
            redirect: "error",
          });
          if (!response.ok) {
            const text = await response.text();
            res.status(response.status).json({ voices: [], error: scrubSecret(text, apiKey) });
            return;
          }
          const payload = (await response.json()) as {
            voices?: Array<{
              voice_id?: string;
              name?: string;
              category?: string;
              preview_url?: string;
              labels?: { gender?: string; accent?: string; language?: string; description?: string };
            }>;
          };
          const voices = (payload.voices ?? []).map((voice) => ({
            id: voice.voice_id,
            label: voice.name,
            gender: voice.labels?.gender
              ? `${voice.labels.gender.charAt(0).toUpperCase()}${voice.labels.gender.slice(1)}`
              : "Voice",
            lang: voice.labels?.accent || voice.labels?.language || "English",
            desc: voice.labels?.description || voice.category || "ElevenLabs Voice",
            previewUrl: voice.preview_url || "",
          }));
          res.json({ voices });
          return;
        } catch (err) {
          res
            .status(500)
            .json({ voices: [], error: scrubSecret(errorMessage(err, "Failed to connect to ElevenLabs API"), apiKey) });
          return;
        }
      }

      if (engine === "minimax") {
        res.json({ voices: [...MINIMAX_PRESETS] });
        return;
      }

      const byId = new Map<string, SealedVoiceEntry>();
      for (const voice of deps.sealedCatalog.getVoices()) {
        if (voice?.id) byId.set(voice.id, voice);
      }

      try {
        const { data } = await deps.r2Catalog.loadCatalog<{ voices?: SealedVoiceEntry[] }>("voices", { voices: [] });
        if (Array.isArray(data?.voices)) {
          for (const voice of data.voices) {
            if (!voice?.id || !voice?.name) continue;
            const previewFile = String(voice.previewFileName ?? "").trim();
            const previewUrl =
              String(voice.audioPreviewUrl ?? "").trim() ||
              (previewFile ? `/voice-previews/${previewFile.replace(/^\/+/, "")}` : "");
            const existing = byId.get(voice.id);
            byId.set(voice.id, {
              ...existing,
              ...voice,
              engineId: voice.engineId || existing?.engineId || "edge",
              language: voice.language || existing?.language || "Vietnamese",
              gender: voice.gender || existing?.gender || "Female",
              description: voice.description || existing?.description || "",
              audioPreviewUrl: previewUrl || existing?.audioPreviewUrl || "",
            });
          }
        }
      } catch {
        // Local sealed voices remain available when R2 overlay fails.
      }

      const allVoices = Array.from(byId.values());
      const filtered = engine && engine !== "all" ? allVoices.filter((voice) => voice.engineId === engine) : allVoices;
      const mapped = filtered.map((voice) => ({
        ...voice,
        label: voice.name,
        lang: voice.language,
        desc: voice.description,
        previewUrl: voice.audioPreviewUrl,
      }));
      res.json({ voices: mapped });
    } catch (err) {
      sendError(res, 500, errorMessage(err, "Failed to load TTS voices"));
    }
  });

  router.get("/api/cloned-voices/preview-script", (req, res) => {
    const result = deps.sealedCatalog.getPreviewScript({
      language: String(req.query.language ?? "English (US)"),
      description: String(req.query.description ?? ""),
      category: String(req.query.category ?? ""),
      exclude: String(req.query.exclude ?? ""),
    });
    res.json({ text: result.text, poolSize: result.poolSize });
  });

  router.get("/api/cloned-voices/preview-pools", (_req, res) => {
    res.json({ pools: deps.sealedCatalog.getPreviewPools() });
  });

  router.get("/api/r2/catalog/status", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(deps.r2Catalog.getStatus());
  });

  router.get(
    "/api/r2/catalog/audio",
    asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const refresh = req.query.refresh === "1";
    const { data, source } = await deps.r2Catalog.loadCatalog<{
      updatedAt?: string | null;
      music?: Array<Record<string, unknown>>;
      sfx?: Array<Record<string, unknown>>;
    }>("audio", { music: [], sfx: [] }, refresh);
    const normalize = (entry: Record<string, unknown>, folder: "music" | "sfx") => {
      const fileName = String(entry?.fileName ?? "").trim();
      const rawUrl = String(entry?.url ?? "").trim();
      const url =
        rawUrl && (rawUrl.startsWith("/public/audio/") || rawUrl.startsWith("http://") || rawUrl.startsWith("https://"))
          ? rawUrl
          : fileName
            ? `/public/audio/${folder}/${fileName}`
            : rawUrl;
      return {
        id: String(entry?.id || fileName),
        name: String(entry?.name || fileName.replace(/\.[^.]+$/, "")),
        fileName,
        category: String(entry?.category || (folder === "music" ? "Music" : "Sound effects")),
        duration: Number(entry?.duration) || 0,
        url,
        isMusic: folder === "music",
      };
    };
    res.json({
      source,
      updatedAt: data?.updatedAt ?? null,
      music: Array.isArray(data?.music) ? data.music.map((entry) => normalize(entry, "music")) : [],
      sfx: Array.isArray(data?.sfx) ? data.sfx.map((entry) => normalize(entry, "sfx")) : [],
    });
  }),
  );

  router.get(
    "/api/r2/catalog/models",
    asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const refresh = req.query.refresh === "1";
    const { data, source } = await deps.r2Catalog.loadCatalog<{
      updatedAt?: string | null;
      models?: Record<string, unknown>;
    }>("models", { models: { ...DEFAULT_MODELS_CATALOG.models } }, refresh);
    res.json({
      source,
      updatedAt: data?.updatedAt ?? null,
      models: { ...DEFAULT_MODELS_CATALOG.models, ...data?.models },
    });
  }),
  );

  router.get(
    "/api/r2/catalog/promo",
    asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const refresh = req.query.refresh === "1";
    const { data, source } = await deps.r2Catalog.loadCatalog<Record<string, unknown>>(
      "promo",
      { enabled: false },
      refresh,
    );
    res.json({
      source,
      enabled: Boolean(data?.enabled),
      title: data?.title || "",
      subtitle: data?.subtitle || "",
      badge: data?.badge || "",
      imageUrl: data?.imageUrl || "",
      linkUrl: data?.linkUrl || "",
      ...(typeof data?.intervalMs === "number" ? { intervalMs: data.intervalMs } : {}),
      ...(Array.isArray(data?.items) ? { items: data.items } : {}),
      updatedAt: data?.updatedAt ?? null,
    });
  }),
  );

  router.get(
    "/api/r2/catalog/stickers",
    asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const refresh = req.query.refresh === "1";
    const { data, source } = await deps.r2Catalog.loadCatalog<CategoryItemsCatalog>(
      "stickers",
      { categories: [], items: [] },
      refresh,
    );
    const items = Array.isArray(data?.items)
      ? data.items.map((item) => {
          const fileName = String(item?.fileName ?? "").trim();
          let imageUrl = String(item?.imageUrl ?? "").trim();
          if (!imageUrl && fileName) {
            imageUrl = `/public/stickers/${fileName.replace(/^\/+/, "")}`;
          } else if (
            imageUrl &&
            !imageUrl.startsWith("/") &&
            !/^https?:\/\//i.test(imageUrl) &&
            !imageUrl.startsWith("data:")
          ) {
            imageUrl = `/public/stickers/${imageUrl.replace(/^stickers\//, "")}`;
          }
          return {
            ...item,
            kind: item?.kind || (item?.svg || item?.svgTemplate ? "svg" : "image"),
            imageUrl,
          };
        })
      : [];
    res.json({
      source,
      updatedAt: data?.updatedAt ?? null,
      categories: Array.isArray(data?.categories) ? data.categories : [],
      items,
    });
  }),
  );

  const registerCategoryRoute = (routePath: string, catalogName: string) => {
    router.get(
      routePath,
      asyncHandler(async (req, res) => {
        res.setHeader("Cache-Control", "no-store");
        const refresh = req.query.refresh === "1";
        const { data, source } = await deps.r2Catalog.loadCatalog<CategoryItemsCatalog>(
          catalogName,
          { categories: [], items: [] },
          refresh,
        );
        res.json({
          source,
          updatedAt: data?.updatedAt ?? null,
          categories: Array.isArray(data?.categories) ? data.categories : [],
          items: Array.isArray(data?.items) ? data.items : [],
        });
      }),
    );
  };

  registerCategoryRoute("/api/r2/catalog/filters", "filters");
  registerCategoryRoute("/api/r2/catalog/transitions", "transitions");
  registerCategoryRoute("/api/r2/catalog/effects", "effects");
  registerCategoryRoute("/api/r2/catalog/text-effects", "text-effects");
  registerCategoryRoute("/api/r2/catalog/text-animations", "text-animations");
  registerCategoryRoute("/api/r2/catalog/animations", "animations");

  router.get(
    "/api/r2/catalog/voices",
    asyncHandler(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const refresh = req.query.refresh === "1";
    const { data, source } = await deps.r2Catalog.loadCatalog<{
      updatedAt?: string | null;
      voices?: Array<Record<string, unknown>>;
    }>("voices", { voices: [] }, refresh);
    const voices = Array.isArray(data?.voices)
      ? data.voices.map((voice) => {
          const previewFileName = String(voice?.previewFileName ?? "").trim();
          const audioPreviewUrl =
            String(voice?.audioPreviewUrl ?? "").trim() ||
            (previewFileName ? `/voice-previews/${previewFileName.replace(/^\/+/, "")}` : "");
          return { ...voice, audioPreviewUrl };
        })
      : [];
    res.json({ source, updatedAt: data?.updatedAt ?? null, voices });
  }),
  );

  router.get("/api/r2/cache-status", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      audio: deps.r2Catalog.listCachedAssets("audio"),
      stickers: deps.r2Catalog.listCachedAssets("stickers"),
    });
  });

  router.post(
    "/api/r2/prefetch",
    jsonParser,
    asyncHandler(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const body = (req.body ?? {}) as { url?: unknown; relPath?: unknown };
      if (
        (body.url !== undefined && typeof body.url !== "string") ||
        (body.relPath !== undefined && typeof body.relPath !== "string")
      ) {
        sendOkError(res, 400, "Invalid R2 asset path");
        return;
      }
      const rawCandidate = body.url?.trim() || body.relPath?.trim() || "";
      const relPath = rawCandidate.replace(/^\/public\//, "").replace(/^\/+/, "");
      if (!isSafePrefetchRelPath(relPath)) {
        sendOkError(res, 400, "Invalid R2 asset path");
        return;
      }
      const { filePath, fromRemote } = await deps.r2Catalog.prefetchAsset(relPath);
      if (!filePath) {
        sendOkError(res, 404, "Asset not available on R2 or offline");
        return;
      }
      res.json({ ok: true, cached: true, fromRemote, relPath, url: `/public/${relPath}` });
    }),
  );

  router.get(
    "/api/r2/catalog/notifications",
    asyncHandler(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const refresh = req.query.refresh === "1";
      const { data, source } = await deps.r2Catalog.loadCatalog<{
        updatedAt?: string | null;
        items?: unknown[];
      }>("notifications", { items: [] }, refresh);
      res.json({
        source,
        updatedAt: data?.updatedAt ?? null,
        items: Array.isArray(data?.items) ? data.items : [],
        readIds: deps.r2Catalog.readNotificationReadIds(),
      });
    }),
  );

  router.post("/api/r2/notifications/read", jsonParser, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const body = (req.body ?? {}) as { ids?: unknown; id?: unknown };
    const incoming = Array.isArray(body.ids)
      ? body.ids.map((id) => String(id))
      : body.id
        ? [String(body.id)]
        : [];
    const readIds = deps.r2Catalog.saveNotificationReadIds(incoming);
    res.json({ ok: true, readIds });
  });

  router.get(
    "/api/r2/catalog/community",
    asyncHandler(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const refresh = req.query.refresh === "1";
      const { data, source } = await deps.r2Catalog.loadCatalog<{
        updatedAt?: string | null;
        links?: unknown[];
      }>("community", { links: [] }, refresh);
      res.json({
        source,
        updatedAt: data?.updatedAt ?? null,
        links: Array.isArray(data?.links) ? data.links : [],
      });
    }),
  );

  router.get(
    "/api/r2/catalog/legal",
    asyncHandler(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const refresh = req.query.refresh === "1";
      const { data, source } = await deps.r2Catalog.loadCatalog<{
        updatedAt?: string | null;
        en?: unknown;
        vi?: unknown;
      }>("legal", {}, refresh);
      res.json({
        source,
        updatedAt: data?.updatedAt ?? null,
        en: data?.en ?? null,
        vi: data?.vi ?? null,
      });
    }),
  );

  router.get(
    "/api/r2/catalog/support",
    asyncHandler(async (req, res) => {
      res.setHeader("Cache-Control", "no-store");
      const refresh = req.query.refresh === "1";
      const { data, source } = await deps.r2Catalog.loadCatalog<Record<string, unknown>>(
        "support",
        { enabled: true },
        refresh,
      );
      res.json({
        source,
        updatedAt: data?.updatedAt ?? null,
        enabled: data?.enabled !== false,
        buttonLabel: data?.buttonLabel || "",
        buttonLabelVi: data?.buttonLabelVi || "",
        title: data?.title || "",
        titleVi: data?.titleVi || "",
        message: data?.message || "",
        messageVi: data?.messageVi || "",
        vietqr: data?.vietqr ?? null,
        international: data?.international ?? null,
        machineCode: deps.r2Catalog.getMachineCode(),
      });
    }),
  );

  return router;
}
