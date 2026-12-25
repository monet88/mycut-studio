import nodeFs from "node:fs";
import nodeOs from "node:os";
import path from "node:path";
import type { BootPrefs } from "../../shared/contracts";
import { normalizeAudioDraftsDir, normalizeDraftsDir, type BackendPaths } from "./paths";

export const DEFAULT_GEMINI_MODELS = [
  { id: "gemini-flash-latest", name: "Gemini Flash Latest" },
  { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash" },
  { id: "gemini-3.7-flash", name: "Gemini 3.7 Flash" },
  { id: "gemini-3.6-flash", name: "Gemini 3.6 Flash" },
  { id: "gemini-3.5-flash", name: "Gemini 3.5 Flash" },
  { id: "gemini-flash-lite-latest", name: "Gemini Flash-Lite Latest" },
  { id: "gemini-3.5-flash-lite", name: "Gemini 3.5 Flash Lite" },
] as const;

export const DEFAULT_FONT_FAVORITES = [
  "Leelawadee UI Bold",
  "Leelawadee UI",
  "Montserrat",
  "Bebas Neue",
  "Anton",
  "Poppins",
  "Bahnschrift",
] as const;

export const DEFAULT_APP_FAVORITES = {
  effects: ["blur", "glitch_rgb"],
  transitions: ["fade", "dissolve"],
} as const;

export interface ExternalServiceEndpoints {
  telemetryEnabledEnv: boolean;
  telemetryUrl: string;
  feedbackUrl: string;
  r2PublicDomain: string;
  voicePreviewsCdnUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export interface StoredAiKey {
  id?: string;
  provider?: string;
  customProviderName?: string;
  customModel?: string;
  label?: string;
  baseUrl?: string;
  enabled?: boolean;
  isPrimary?: boolean;
  status?: string;
  createdAt?: string;
  key?: string;
  [key: string]: unknown;
}

export interface StoredTtsProvider {
  id?: string;
  name?: string;
  enabled?: boolean;
  apiKey?: string;
  savedApiKey?: string;
  clearApiKey?: boolean;
  hasApiKey?: boolean;
  [key: string]: unknown;
}

export interface StoredSettings extends Record<string, unknown> {
  draftsDir: string;
  downloadDir: string;
  audioDraftsDir: string;
  materialsDir: string;
  videoRecordDir: string;
  apiKey: string;
  selectedModel: string;
  selectedCaptionModel: string;
  models: unknown[];
  isProxyEnabled: boolean;
  proxyResolution: string;
  cachePolicy: string;
  cacheDays: number;
  isAutoRotationEnabled: boolean;
  rotationStrategy: string;
  aiKeys: StoredAiKey[];
  language: "en" | "vi";
  defaultFrameRate: 30 | 60;
  defaultImageDuration: number;
  telemetryEnabled: boolean;
  r2PublicDomain?: string;
  favoriteFilters?: string[];
  ttsSettings?: Record<string, unknown>;
  voiceAiKeys?: Record<string, unknown>;
  knownDraftsDirs?: string[];
  knownFootageDirs?: string[];
}

export interface AppFavorites {
  effects: string[];
  transitions: string[];
  stickers: string[];
  videoAnimations: string[];
  textAnimations: string[];
  textEffects: string[];
  textTemplates: string[];
  voices: string[] | null;
  updatedAt?: string;
}

export type SettingsFsLike = Pick<
  typeof nodeFs,
  "existsSync" | "readFileSync" | "writeFileSync" | "mkdirSync" | "renameSync"
> & {
  unlinkSync?: typeof nodeFs.unlinkSync;
};

export interface SettingsServiceOptions {
  paths: BackendPaths;
  env?: NodeJS.ProcessEnv;
  fs?: SettingsFsLike;
  totalMemBytes?: number;
}

export interface SettingsService {
  readInstallerLanguage(): "en" | "vi";
  read(): StoredSettings;
  readMasked(extras?: Record<string, unknown>): Record<string, unknown>;
  readBootPrefs(): BootPrefs;
  write(patch: Record<string, unknown>): StoredSettings;
  reset(): StoredSettings;
  isTelemetryEnabled(): boolean;
  getExternalEndpoints(): ExternalServiceEndpoints;
  readFontFavorites(): string[];
  writeFontFavorites(favorites: string[]): string[];
  readAppFavorites(): AppFavorites;
  writeAppFavorites(patch: Partial<AppFavorites>): AppFavorites;
}

function isDisabledEndpointFlag(raw: unknown): boolean {
  const lower = String(raw ?? "").trim().toLowerCase();
  return lower === "off" || lower === "disabled" || lower === "false" || lower === "0";
}

export function normalizeEndpoint(raw: unknown): string {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed || isDisabledEndpointFlag(trimmed)) return "";
  return trimmed.replace(/\/+$/, "");
}

function isTruthyFlag(raw: unknown): boolean {
  const lower = String(raw ?? "").trim().toLowerCase();
  return lower === "1" || lower === "true" || lower === "on" || lower === "yes";
}

function isFalsyFlag(raw: unknown): boolean {
  const lower = String(raw ?? "").trim().toLowerCase();
  return lower === "0" || lower === "false" || lower === "off" || lower === "no";
}

export function isAllowedServiceUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.username || parsed.password) return false;
    if (parsed.protocol === "https:") return true;
    if (parsed.protocol === "http:") {
      const host = parsed.hostname.toLowerCase();
      return host === "127.0.0.1" || host === "localhost" || host === "[::1]";
    }
    return false;
  } catch {
    return false;
  }
}

export function resolveExternalEndpoints(env: NodeJS.ProcessEnv = process.env): ExternalServiceEndpoints {
  return {
    telemetryEnabledEnv: isTruthyFlag(env.CATCUT_TELEMETRY),
    telemetryUrl: normalizeEndpoint(env.CATCUT_TELEMETRY_URL),
    feedbackUrl: normalizeEndpoint(env.CATCUT_FEEDBACK_URL || env.CATCUT_FEEDBACK_WEBHOOK_URL),
    r2PublicDomain: normalizeEndpoint(env.R2_PUBLIC_DOMAIN),
    voicePreviewsCdnUrl: normalizeEndpoint(env.VOICE_PREVIEWS_CDN_URL),
    supabaseUrl: normalizeEndpoint(env.SUPABASE_URL || env.VITE_SUPABASE_URL),
    supabaseAnonKey: String(env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || "").trim(),
  };
}

export function isMaskedSecret(value: unknown): boolean {
  const trimmed = String(value ?? "").trim();
  return !trimmed || /^[•*]+$/.test(trimmed) || trimmed.includes("\u2022\u2022") || trimmed.includes("**");
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function clampImageDuration(raw: unknown): number {
  if (raw === undefined) return 5;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.max(0.5, Math.min(30, parsed)) : 5;
}

function parseCacheDays(raw: unknown): number {
  if (raw === undefined || raw === null || raw === "") return 30;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 30;
}

function normalizeAppFavorites(raw: Record<string, unknown> = {}): AppFavorites {
  return {
    effects: Array.isArray(raw.effects) ? (raw.effects as string[]) : [...DEFAULT_APP_FAVORITES.effects],
    transitions: Array.isArray(raw.transitions)
      ? (raw.transitions as string[])
      : [...DEFAULT_APP_FAVORITES.transitions],
    stickers: Array.isArray(raw.stickers) ? (raw.stickers as string[]) : [],
    videoAnimations: Array.isArray(raw.videoAnimations) ? (raw.videoAnimations as string[]) : [],
    textAnimations: Array.isArray(raw.textAnimations) ? (raw.textAnimations as string[]) : [],
    textEffects: Array.isArray(raw.textEffects) ? (raw.textEffects as string[]) : [],
    textTemplates: Array.isArray(raw.textTemplates) ? (raw.textTemplates as string[]) : [],
    voices: Array.isArray(raw.voices) ? (raw.voices as string[]) : null,
  };
}

export function maskSettings(
  settings: Partial<StoredSettings>,
  extras: Record<string, unknown> = {},
): Record<string, unknown> {
  const aiKeys = Array.isArray(settings.aiKeys)
    ? settings.aiKeys.map((entry) => ({
        id: entry?.id,
        provider: entry?.provider,
        customProviderName: entry?.customProviderName,
        customModel: entry?.customModel,
        label: entry?.label,
        baseUrl: entry?.baseUrl,
        enabled: Boolean(entry?.enabled),
        isPrimary: Boolean(entry?.isPrimary),
        status: entry?.status,
        createdAt: entry?.createdAt,
        hasKey: Boolean(entry?.key && String(entry.key).trim()),
      }))
    : [];

  const rawTts =
    settings.ttsSettings && typeof settings.ttsSettings === "object" ? settings.ttsSettings : {};
  const providers = (Array.isArray(rawTts.providers) ? rawTts.providers : []).map((provider) => {
    const p = (provider ?? {}) as StoredTtsProvider;
    return {
      id: p.id,
      name: p.name || "",
      enabled: Boolean(p.enabled),
      hasApiKey: Boolean(
        (p.savedApiKey && String(p.savedApiKey).trim()) || (p.apiKey && String(p.apiKey).trim()),
      ),
    };
  });

  const ttsSettings = {
    edgeTtsEnabled: rawTts.edgeTtsEnabled !== false,
    zeroTtsEnabled: rawTts.zeroTtsEnabled !== false,
    vieneuTtsEnabled: rawTts.vieneuTtsEnabled !== false,
    audio8TtsEnabled: rawTts.audio8TtsEnabled !== false,
    processingDevice: rawTts.processingDevice || "auto",
    providerMasterEnabled: Boolean(rawTts.providerMasterEnabled),
    ...(rawTts.modelPromptDismissed !== undefined
      ? { modelPromptDismissed: Boolean(rawTts.modelPromptDismissed) }
      : {}),
    ...(rawTts.draft !== undefined ? { draft: rawTts.draft } : {}),
    providers,
  };

  return {
    ...extras,
    draftsDir: settings.draftsDir,
    downloadDir: settings.downloadDir,
    audioDraftsDir: settings.audioDraftsDir,
    footageDraftsDir: extras.footageDraftsDir ?? settings.footageDraftsDir,
    footageExportDir: extras.footageExportDir ?? settings.footageExportDir,
    materialsDir: settings.materialsDir,
    videoRecordDir: settings.videoRecordDir,
    selectedModel: settings.selectedModel,
    selectedCaptionModel: settings.selectedCaptionModel,
    models: Array.isArray(settings.models) ? settings.models : [],
    isProxyEnabled: Boolean(settings.isProxyEnabled),
    proxyResolution: settings.proxyResolution,
    cachePolicy: settings.cachePolicy,
    cacheDays: settings.cacheDays,
    isAutoRotationEnabled: Boolean(settings.isAutoRotationEnabled),
    rotationStrategy: settings.rotationStrategy,
    language: settings.language,
    defaultFrameRate: settings.defaultFrameRate,
    defaultImageDuration: settings.defaultImageDuration,
    telemetryEnabled: settings.telemetryEnabled === true,
    r2PublicDomain: normalizeEndpoint(settings.r2PublicDomain),
    ...(Array.isArray(settings.favoriteFilters) ? { favoriteFilters: settings.favoriteFilters } : {}),
    importedAudio: settings.importedAudio,
    shortcutsConfig:
      settings.shortcutsConfig && typeof settings.shortcutsConfig === "object"
        ? settings.shortcutsConfig
        : undefined,
    updatedAt: settings.updatedAt,
    hasApiKey: Boolean(settings.apiKey && String(settings.apiKey).trim()),
    aiKeys,
    ttsSettings,
  };
}

export function createSettingsService(options: SettingsServiceOptions): SettingsService {
  const { paths } = options;
  const fsImpl = options.fs ?? nodeFs;
  const getEnv = () => options.env ?? process.env;
  const getTotalMem = () => options.totalMemBytes ?? nodeOs.totalmem();

  const fontFavoritesPath = () => path.join(paths.publicDir, "font_favorites.json");
  const appFavoritesPath = () => path.join(paths.publicDir, "app_favorites.json");

  const ensureParentDir = (filePath: string) => {
    const dir = path.dirname(filePath);
    if (!fsImpl.existsSync(dir)) {
      fsImpl.mkdirSync(dir, { recursive: true });
    }
  };

  const readInstallerLanguage = (): "en" | "vi" => {
    try {
      const langPath = paths.installerLanguagePath;
      if (fsImpl.existsSync(langPath)) {
        const value = fsImpl.readFileSync(langPath, "utf-8").replace(/^\uFEFF/, "").trim().toLowerCase();
        if (value === "vi" || value.startsWith("vi")) return "vi";
        if (value === "en" || value.startsWith("en")) return "en";
      }
    } catch {
      // Fall back to English on unreadable language hint.
    }
    return "en";
  };

  let tempSeq = 0;
  const writeFileAtomic = (filePath: string, data: unknown): void => {
    ensureParentDir(filePath);
    const tmpPath = `${filePath}.tmp_${process.pid}_${Date.now()}_${++tempSeq}`;
    try {
      fsImpl.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf-8");
      fsImpl.renameSync(tmpPath, filePath);
    } catch (err) {
      try {
        if (fsImpl.existsSync(tmpPath)) fsImpl.unlinkSync?.(tmpPath);
      } catch {
        // Ignore temp file cleanup failures.
      }
      throw err;
    }
  };

  const readStored = (throwOnCorrupt = false): StoredSettings => {
    const defaultDrafts = paths.defaultDraftsDir;
    const defaultMaterials = paths.defaultMaterialsDir;
    const defaultVideoRecord = paths.defaultVideoRecordDir;
    const defaultVideos = paths.defaultVideosDir;
    const defaultAudios = paths.defaultAudiosDir;

    const defaults: StoredSettings = {
      draftsDir: normalizeDraftsDir(defaultDrafts, defaultDrafts),
      downloadDir: defaultVideos,
      audioDraftsDir: defaultAudios,
      materialsDir: defaultMaterials,
      videoRecordDir: defaultVideoRecord,
      apiKey: "",
      selectedModel: "gemini-flash-latest",
      selectedCaptionModel: "auto",
      models: [...DEFAULT_GEMINI_MODELS],
      isProxyEnabled: true,
      proxyResolution: "720P",
      cachePolicy: "never",
      cacheDays: 30,
      isAutoRotationEnabled: false,
      rotationStrategy: "failover",
      aiKeys: [],
      language: readInstallerLanguage(),
      defaultFrameRate: 30,
      defaultImageDuration: 5,
      telemetryEnabled: false,
      r2PublicDomain: "",
    };

    if (!fsImpl.existsSync(paths.serverConfigPath)) {
      return defaults;
    }
    try {
      const parsed = JSON.parse(
        fsImpl.readFileSync(paths.serverConfigPath, "utf-8").replace(/^\uFEFF/, ""),
      ) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return defaults;
      }
      const raw = parsed as Record<string, unknown>;
      return {
        ...raw,
        draftsDir: normalizeDraftsDir(raw.draftsDir || defaultDrafts, defaultDrafts),
        downloadDir: typeof raw.downloadDir === "string" && raw.downloadDir ? raw.downloadDir : defaultVideos,
        audioDraftsDir:
          typeof raw.audioDraftsDir === "string" && raw.audioDraftsDir ? raw.audioDraftsDir : defaultAudios,
        materialsDir:
          typeof raw.materialsDir === "string" && raw.materialsDir ? raw.materialsDir : defaultMaterials,
        videoRecordDir:
          typeof raw.videoRecordDir === "string" && raw.videoRecordDir
            ? raw.videoRecordDir
            : defaultVideoRecord,
        apiKey: typeof raw.apiKey === "string" ? raw.apiKey : "",
        selectedModel:
          typeof raw.selectedModel === "string" && raw.selectedModel
            ? raw.selectedModel
            : "gemini-flash-latest",
        selectedCaptionModel:
          typeof raw.selectedCaptionModel === "string" && raw.selectedCaptionModel
            ? raw.selectedCaptionModel
            : "auto",
        models: Array.isArray(raw.models) ? raw.models : [...DEFAULT_GEMINI_MODELS],
        isProxyEnabled: raw.isProxyEnabled !== undefined ? Boolean(raw.isProxyEnabled) : true,
        proxyResolution:
          typeof raw.proxyResolution === "string" && raw.proxyResolution ? raw.proxyResolution : "720P",
        cachePolicy: typeof raw.cachePolicy === "string" && raw.cachePolicy ? raw.cachePolicy : "never",
        cacheDays: parseCacheDays(raw.cacheDays),
        isAutoRotationEnabled:
          raw.isAutoRotationEnabled !== undefined ? Boolean(raw.isAutoRotationEnabled) : false,
        rotationStrategy:
          typeof raw.rotationStrategy === "string" && raw.rotationStrategy
            ? raw.rotationStrategy
            : "failover",
        aiKeys: Array.isArray(raw.aiKeys) ? (raw.aiKeys as StoredAiKey[]) : [],
        language: raw.language === "vi" ? "vi" : raw.language === "en" ? "en" : readInstallerLanguage(),
        defaultFrameRate: Number(raw.defaultFrameRate) === 60 ? 60 : 30,
        defaultImageDuration: clampImageDuration(raw.defaultImageDuration),
        // ADR 0009: telemetry stays off unless explicitly opted in.
        telemetryEnabled: raw.telemetryEnabled === true,
        r2PublicDomain: normalizeEndpoint(raw.r2PublicDomain),
      };
    } catch (err) {
      if (throwOnCorrupt) {
        throw new Error(
          `Existing server_config.json could not be parsed; refusing to overwrite: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      return defaults;
    }
  };

  // Keep env.GEMINI_API_KEY as a read-only fallback so write()/reset() never persist it to disk.
  const read = (): StoredSettings => {
    const stored = readStored();
    return {
      ...stored,
      apiKey: stored.apiKey || getEnv().GEMINI_API_KEY || "",
    };
  };

  const write = (patch: Record<string, unknown>): StoredSettings => {
    const current = readStored(true);
    const existingKeysById = new Map<string, StoredAiKey>();
    for (const item of current.aiKeys) {
      if (item?.id) existingKeysById.set(item.id, item);
    }

    const restoreMaskedKey = (entry: StoredAiKey): StoredAiKey | null => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
      const existing = entry.id ? existingKeysById.get(entry.id) : undefined;
      if (isMaskedSecret(entry.key)) {
        return existing?.key ? { ...entry, key: existing.key } : null;
      }
      return entry;
    };

    let nextAiKeys: StoredAiKey[];
    if (patch.aiKeys !== undefined) {
      const incoming = (Array.isArray(patch.aiKeys) ? patch.aiKeys : [])
        .map((entry) => restoreMaskedKey(entry as StoredAiKey))
        .filter((entry): entry is StoredAiKey => entry !== null);
      if (patch.isDeleteAction === true) {
        nextAiKeys = incoming;
      } else {
        const seen = new Set<string>();
        for (const item of incoming) {
          if (item?.id) seen.add(item.id);
          if (item?.key) seen.add(item.key);
        }
        nextAiKeys = [...incoming];
        for (const existing of current.aiKeys) {
          if (
            (existing?.id && seen.has(existing.id)) ||
            (existing?.key && seen.has(existing.key))
          ) {
            continue;
          }
          nextAiKeys.push(existing);
        }
      }
    } else {
      nextAiKeys = [...current.aiKeys];
    }

    const incomingApiKey = isMaskedSecret(patch.apiKey) ? "" : String(patch.apiKey).trim();
    if (incomingApiKey && nextAiKeys.some((item) => item.key === incomingApiKey)) {
      nextAiKeys = nextAiKeys.map((item) => ({ ...item, isPrimary: item.key === incomingApiKey }));
    }
    if (nextAiKeys.length > 0 && !nextAiKeys.some((item) => item.isPrimary)) {
      const primary = nextAiKeys.find((item) => item.enabled) || nextAiKeys[0];
      if (primary) primary.isPrimary = true;
    }

    const primaryGemini =
      nextAiKeys.find((item) => item.isPrimary && item.provider === "gemini") ||
      nextAiKeys.find((item) => item.enabled && item.provider === "gemini");

    const { isDeleteAction: _isDeleteAction, ...restPatch } = patch;
    delete current.isDeleteAction;

    if (restPatch.draftsDir !== undefined) {
      restPatch.draftsDir = normalizeDraftsDir(restPatch.draftsDir, paths.defaultDraftsDir);
    }
    if (restPatch.audioDraftsDir !== undefined) {
      restPatch.audioDraftsDir = normalizeAudioDraftsDir(restPatch.audioDraftsDir, paths.defaultAudiosDir);
    }
    if (restPatch.defaultImageDuration !== undefined) {
      restPatch.defaultImageDuration = clampImageDuration(restPatch.defaultImageDuration);
    }
    if (restPatch.defaultFrameRate !== undefined) {
      restPatch.defaultFrameRate = Number(restPatch.defaultFrameRate) === 60 ? 60 : 30;
    }
    if (restPatch.cacheDays !== undefined) {
      restPatch.cacheDays = parseCacheDays(restPatch.cacheDays);
    }

    const knownDrafts = Array.isArray(current.knownDraftsDirs) ? [...current.knownDraftsDirs] : [];
    if (typeof restPatch.draftsDir === "string") knownDrafts.push(restPatch.draftsDir);
    if (current.draftsDir) knownDrafts.push(current.draftsDir);
    const nextKnownDrafts = Array.from(new Set(knownDrafts.map((dir) => path.resolve(dir))));

    const knownFootage = Array.isArray(current.knownFootageDirs) ? [...current.knownFootageDirs] : [];
    if (typeof restPatch.footageDraftsDir === "string") knownFootage.push(restPatch.footageDraftsDir);
    if (typeof current.footageDraftsDir === "string") knownFootage.push(current.footageDraftsDir);
    const nextKnownFootage = Array.from(new Set(knownFootage.map((dir) => path.resolve(dir))));

    let nextTtsSettings: Record<string, unknown> = { ...current.ttsSettings };
    if (restPatch.ttsSettings !== undefined && restPatch.ttsSettings && typeof restPatch.ttsSettings === "object") {
      const { history: _history, ...incomingTts } = restPatch.ttsSettings as Record<string, unknown>;
      if (Array.isArray(incomingTts.providers)) {
        const existingProviders = new Map<string, StoredTtsProvider>();
        const prevProviders = Array.isArray(nextTtsSettings.providers)
          ? (nextTtsSettings.providers as StoredTtsProvider[])
          : [];
        for (const p of prevProviders) {
          if (p?.id) existingProviders.set(p.id, p);
        }
        incomingTts.providers = incomingTts.providers.map((item) => {
          if (!item || typeof item !== "object") return item;
          const incoming = item as StoredTtsProvider;
          const prev = incoming.id ? existingProviders.get(incoming.id) : undefined;
          const provided = isMaskedSecret(incoming.apiKey)
            ? isMaskedSecret(incoming.savedApiKey)
              ? ""
              : String(incoming.savedApiKey).trim()
            : String(incoming.apiKey).trim();
          const prevKey = String(prev?.savedApiKey || prev?.apiKey || "").trim();
          const resolvedKey =
            provided || (incoming.clearApiKey ? "" : incoming.hasApiKey !== false ? prevKey : "");
          return {
            id: incoming.id,
            name: incoming.name || "",
            enabled: Boolean(incoming.enabled),
            apiKey: resolvedKey,
            savedApiKey: resolvedKey,
          };
        });
      }
      nextTtsSettings = {
        ...nextTtsSettings,
        ...incomingTts,
        draft: incomingTts.draft !== undefined ? incomingTts.draft : nextTtsSettings.draft,
      };
    }
    delete nextTtsSettings.history;

    if (isPlainObject(restPatch.voiceAiKeys)) {
      const prevVoiceKeys = isPlainObject(current.voiceAiKeys) ? current.voiceAiKeys : {};
      const incomingVoiceKeys = restPatch.voiceAiKeys;
      const providers = Array.isArray(nextTtsSettings.providers)
        ? (nextTtsSettings.providers as StoredTtsProvider[])
        : [];
      const findProviderKey = (id: string): string => {
        const needle = id === "elevenlabs" ? "eleven" : id.toLowerCase();
        const match = providers.find(
          (p) =>
            p?.id?.toLowerCase() === id.toLowerCase() ||
            String(p?.name || "").toLowerCase().includes(needle),
        );
        return String(match?.savedApiKey || match?.apiKey || prevVoiceKeys[id] || "");
      };
      const mergedVoiceKeys: Record<string, unknown> = { ...prevVoiceKeys };
      for (const [k, rawVal] of Object.entries(incomingVoiceKeys)) {
        if (isMaskedSecret(rawVal)) {
          const existing = findProviderKey(k);
          if (existing) mergedVoiceKeys[k] = existing;
          else delete mergedVoiceKeys[k];
        } else {
          mergedVoiceKeys[k] = String(rawVal).trim();
        }
      }
      for (const k of ["elevenlabs", "minimax"]) {
        if (!(k in incomingVoiceKeys) && !(k in mergedVoiceKeys)) {
          const fallback = findProviderKey(k);
          if (fallback) mergedVoiceKeys[k] = fallback;
        }
      }
      restPatch.voiceAiKeys = mergedVoiceKeys;
    } else if (restPatch.voiceAiKeys !== undefined) {
      delete restPatch.voiceAiKeys;
    }

    const nextSettings: StoredSettings = {
      ...current,
      ...restPatch,
      ttsSettings: nextTtsSettings,
      knownDraftsDirs: nextKnownDrafts,
      ...(nextKnownFootage.length > 0 ? { knownFootageDirs: nextKnownFootage } : {}),
      apiKey: primaryGemini?.key || incomingApiKey || (patch.isDeleteAction ? "" : current.apiKey || ""),
      aiKeys: nextAiKeys,
      updatedAt: new Date().toISOString(),
    };

    writeFileAtomic(paths.serverConfigPath, nextSettings);
    return nextSettings;
  };

  const reset = (): StoredSettings => {
    const current = readStored(true);
    const defaultDrafts = normalizeDraftsDir(paths.defaultDraftsDir, paths.defaultDraftsDir);
    const knownDrafts = Array.from(
      new Set(
        [...(current.knownDraftsDirs ?? []), current.draftsDir, defaultDrafts]
          .filter(Boolean)
          .map((dir) => path.resolve(dir)),
      ),
    );
    const knownFootage = Array.from(
      new Set(
        [
          ...(current.knownFootageDirs ?? []),
          typeof current.footageDraftsDir === "string"
            ? current.footageDraftsDir
            : typeof current.footageDir === "string"
              ? current.footageDir
              : "",
        ]
          .filter(Boolean)
          .map((dir) => path.resolve(dir)),
      ),
    );
    const nextTts = { ...current.ttsSettings };
    delete nextTts.history;
    nextTts.processingDevice = "auto";

    const nextSettings: StoredSettings = {
      ...current,
      draftsDir: defaultDrafts,
      downloadDir: paths.defaultVideosDir,
      audioDraftsDir: paths.defaultAudiosDir,
      materialsDir: paths.defaultMaterialsDir,
      videoRecordDir: paths.defaultVideoRecordDir,
      apiKey: current.apiKey || "",
      selectedModel: "gemini-flash-latest",
      selectedCaptionModel: "auto",
      models: [...DEFAULT_GEMINI_MODELS],
      isProxyEnabled: true,
      proxyResolution: "720P",
      cachePolicy: "never",
      cacheDays: 30,
      isAutoRotationEnabled: false,
      rotationStrategy: "failover",
      aiKeys: current.aiKeys,
      language: current.language === "vi" ? "vi" : "en",
      defaultFrameRate: 30,
      defaultImageDuration: 5,
      telemetryEnabled: current.telemetryEnabled === true,
      r2PublicDomain: normalizeEndpoint(current.r2PublicDomain),
      ...(current.installId ? { installId: current.installId } : {}),
      ...(current.voiceAiKeys ? { voiceAiKeys: current.voiceAiKeys } : {}),
      ttsSettings: nextTts,
      knownDraftsDirs: knownDrafts,
      ...(knownFootage.length > 0 ? { knownFootageDirs: knownFootage } : {}),
      updatedAt: new Date().toISOString(),
    };

    writeFileAtomic(paths.serverConfigPath, nextSettings);
    return nextSettings;
  };

  return {
    readInstallerLanguage,
    read,
    readMasked: (extras) => maskSettings(read(), extras),
    readBootPrefs(): BootPrefs {
      const current = read();
      const totalRamGb = Math.round((getTotalMem() / (1024 * 1024 * 1024)) * 10) / 10;
      return {
        language: current.language,
        defaultFrameRate: current.defaultFrameRate,
        defaultImageDuration: current.defaultImageDuration,
        totalRamGb,
        isLowRamDevice: totalRamGb <= 6.5,
      };
    },
    write,
    reset,
    isTelemetryEnabled(): boolean {
      const env = getEnv();
      if (isFalsyFlag(env.CATCUT_TELEMETRY)) return false;
      const endpoints = resolveExternalEndpoints(env);
      if (!endpoints.telemetryUrl) return false;
      return endpoints.telemetryEnabledEnv || read().telemetryEnabled === true;
    },
    getExternalEndpoints(): ExternalServiceEndpoints {
      const env = getEnv();
      const endpoints = resolveExternalEndpoints(env);
      const rawEnvR2 = String(env.R2_PUBLIC_DOMAIN ?? "").trim();
      if (rawEnvR2 && isDisabledEndpointFlag(rawEnvR2)) {
        return { ...endpoints, r2PublicDomain: "" };
      }
      if (endpoints.r2PublicDomain) {
        return {
          ...endpoints,
          r2PublicDomain: isAllowedServiceUrl(endpoints.r2PublicDomain) ? endpoints.r2PublicDomain : "",
        };
      }
      const storedR2 = normalizeEndpoint(readStored().r2PublicDomain);
      return {
        ...endpoints,
        r2PublicDomain: storedR2 && isAllowedServiceUrl(storedR2) ? storedR2 : "",
      };
    },
    readFontFavorites(): string[] {
      const filePath = fontFavoritesPath();
      try {
        if (fsImpl.existsSync(filePath)) {
          const parsed = JSON.parse(fsImpl.readFileSync(filePath, "utf-8")) as { favorites?: unknown };
          if (Array.isArray(parsed.favorites)) return parsed.favorites as string[];
        }
      } catch {
        // Fall back to default font favorites.
      }
      return [...DEFAULT_FONT_FAVORITES];
    },
    writeFontFavorites(favorites: string[]): string[] {
      const filePath = fontFavoritesPath();
      writeFileAtomic(filePath, { favorites });
      return favorites;
    },
    readAppFavorites(): AppFavorites {
      const filePath = appFavoritesPath();
      try {
        if (fsImpl.existsSync(filePath)) {
          const parsed = JSON.parse(fsImpl.readFileSync(filePath, "utf-8")) as Record<string, unknown>;
          return normalizeAppFavorites(parsed);
        }
      } catch {
        // Fall back to default app favorites.
      }
      return normalizeAppFavorites();
    },
    writeAppFavorites(patch: Partial<AppFavorites>): AppFavorites {
      const current = this.readAppFavorites();
      const next: AppFavorites = {
        effects: Array.isArray(patch.effects) ? patch.effects : current.effects,
        transitions: Array.isArray(patch.transitions) ? patch.transitions : current.transitions,
        stickers: Array.isArray(patch.stickers) ? patch.stickers : current.stickers,
        videoAnimations: Array.isArray(patch.videoAnimations)
          ? patch.videoAnimations
          : current.videoAnimations,
        textAnimations: Array.isArray(patch.textAnimations) ? patch.textAnimations : current.textAnimations,
        textEffects: Array.isArray(patch.textEffects) ? patch.textEffects : current.textEffects,
        textTemplates: Array.isArray(patch.textTemplates) ? patch.textTemplates : current.textTemplates,
        voices: Array.isArray(patch.voices) ? patch.voices : current.voices,
        updatedAt: new Date().toISOString(),
      };
      const filePath = appFavoritesPath();
      writeFileAtomic(filePath, next);
      return next;
    },
  };
}
