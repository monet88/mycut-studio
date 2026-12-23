import nodeFs from "node:fs";
import path from "node:path";
import express, { type RequestHandler, type Router } from "express";
import type { LegacyBridge } from "../app/legacy-bridge";
import type { SealedCatalogLoader } from "../catalog/sealed";
import { errorMessage } from "../core/errors";
import { resolveContainedPath, type BackendPaths } from "../core/paths";
import type { SettingsService, StoredTtsProvider } from "../core/settings";
import { normalizeFootageDir } from "../projects/static-routes";

export interface DashboardReadsRouterDeps {
  paths: BackendPaths;
  settings: Pick<SettingsService, "read">;
  sealedCatalog: Pick<SealedCatalogLoader, "getVoices">;
  legacyBridge?: Pick<LegacyBridge, "isLegacyLoaded" | "handleRequest">;
  fs?: typeof nodeFs;
}

interface VoiceStudioModelDef {
  id: "vieneu" | "audio8";
  name: string;
  settingsKey: "vieneuTtsEnabled" | "audio8TtsEnabled";
  languageSummary: string;
  supportsClone: boolean;
  dirs: readonly string[];
  sizeLabel: string;
  fallbackVoiceCount: number;
}

const VOICE_STUDIO_MODELS: readonly VoiceStudioModelDef[] = [
  {
    id: "vieneu",
    name: "VieNeu TTS",
    settingsKey: "vieneuTtsEnabled",
    languageSummary: "Natural Vietnamese",
    supportsClone: true,
    dirs: ["vieneu-tts-v3-turbo", "moss-audio-tokenizer-nano-onnx"],
    sizeLabel: "~525 MB",
    fallbackVoiceCount: 730,
  },
  {
    id: "audio8",
    name: "Audio8 TTS",
    settingsKey: "audio8TtsEnabled",
    languageSummary: "English & 11 langs",
    supportsClone: true,
    dirs: ["audio8-tts-0.6b-int4"],
    sizeLabel: "~895 MB",
    fallbackVoiceCount: 2867,
  },
];

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isSymlink(targetPath: string, fsImpl: typeof nodeFs): boolean {
  try {
    return fsImpl.lstatSync(targetPath).isSymbolicLink();
  } catch {
    return false;
  }
}

function asyncHandler(fn: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function readContainedJson(
  filePath: string,
  allowedRoot: string,
  fsImpl: typeof nodeFs,
): { exists: boolean; value: unknown } {
  const contained = resolveContainedPath(filePath, [allowedRoot], fsImpl);
  if (!contained || !fsImpl.existsSync(contained) || isSymlink(contained, fsImpl)) {
    return { exists: false, value: null };
  }
  const raw = fsImpl.readFileSync(contained, "utf-8").replace(/^\uFEFF/, "");
  return { exists: true, value: JSON.parse(raw) };
}

function readWithLegacyFallback(
  primaryDir: string,
  primaryFileName: string,
  allowedRoot: string,
  legacyPath: string,
  fsImpl: typeof nodeFs,
): { exists: boolean; value: unknown } {
  if (!isSymlink(primaryDir, fsImpl) && resolveContainedPath(primaryDir, [allowedRoot], fsImpl)) {
    const primary = readContainedJson(path.join(primaryDir, primaryFileName), allowedRoot, fsImpl);
    if (primary.exists) return primary;
  }
  return readContainedJson(legacyPath, allowedRoot, fsImpl);
}

function countVoicesByEngine(sealedCatalog: Pick<SealedCatalogLoader, "getVoices">): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const voice of sealedCatalog.getVoices()) {
    const engineId = String(voice?.engineId ?? "").trim();
    if (engineId) counts[engineId] = (counts[engineId] ?? 0) + 1;
  }
  return counts;
}

function hasModelDirs(
  dirs: readonly string[],
  modelRoots: Array<{ dir: string; allowedRoot: string }>,
  fsImpl: typeof nodeFs,
): boolean {
  for (const root of modelRoots) {
    if (!fsImpl.existsSync(root.dir) || isSymlink(root.dir, fsImpl)) continue;
    const allPresent = dirs.every((subDir) => {
      const target = resolveContainedPath(path.join(root.dir, subDir), [root.allowedRoot], fsImpl);
      if (!target || !fsImpl.existsSync(target) || isSymlink(target, fsImpl)) return false;
      try {
        return fsImpl.statSync(target).isDirectory() && fsImpl.readdirSync(target).length > 0;
      } catch {
        return false;
      }
    });
    if (allPresent) return true;
  }
  return false;
}

function collectUniqueExistingDirs(candidates: Array<unknown>, fsImpl: typeof nodeFs): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of candidates) {
    if (typeof raw !== "string" || !raw.trim()) continue;
    const resolved = path.resolve(raw.trim());
    const key = process.platform === "win32" ? resolved.toLowerCase() : resolved;
    if (seen.has(key) || !fsImpl.existsSync(resolved) || isSymlink(resolved, fsImpl)) continue;
    seen.add(key);
    out.push(resolved);
  }
  return out;
}

function parseTimestamp(raw: unknown): number {
  if (typeof raw !== "string" && typeof raw !== "number") return 0;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function resolveFootageThumbnail(projectDir: string, fsImpl: typeof nodeFs): string {
  const coverPath = resolveContainedPath(path.join(projectDir, "cache", "thumbnails", "cover.jpg"), [projectDir], fsImpl);
  if (!coverPath || !fsImpl.existsSync(coverPath) || isSymlink(coverPath, fsImpl)) return "";
  const folderName = path.basename(projectDir);
  const url = `/projects/footage_hub/${encodeURIComponent(folderName)}/cache/thumbnails/cover.jpg`;
  try {
    const stat = fsImpl.statSync(coverPath);
    return `${url}?t=${Math.round(stat.mtimeMs)}`;
  } catch {
    return url;
  }
}

export function createDashboardReadsRouter(deps: DashboardReadsRouterDeps): Router {
  const router = express.Router();
  const fsImpl = deps.fs ?? nodeFs;
  const jsonParser = express.json({ limit: "1mb" });

  const getModelRoots = (): Array<{ dir: string; allowedRoot: string }> => [
    { dir: deps.paths.modelsDir, allowedRoot: deps.paths.appDataDir },
    { dir: path.join(deps.paths.resourcesDir, "models"), allowedRoot: deps.paths.resourcesDir },
  ];

  // 1. Cloned voices list (read-only fallback from <appDataDir>/cloned_voices.json).
  router.get(
    "/api/cloned-voices",
    asyncHandler((_req, res) => {
      try {
        const result = readWithLegacyFallback(
          deps.paths.voiceStudioDir,
          "cloned_voices.json",
          deps.paths.appDataDir,
          path.join(deps.paths.appDataDir, "cloned_voices.json"),
          fsImpl,
        );
        if (result.exists && Array.isArray(result.value)) {
          const voices = result.value.map((entry) => {
            const voice = isPlainObject(entry) ? entry : {};
            const name = typeof voice.name === "string" ? voice.name : "";
            const inferredEngine =
              String(voice.language ?? "").toLowerCase().includes("english") ||
              name.includes("Alex") ||
              name.includes("Markus")
                ? "audio8"
                : "vieneu";
            return {
              ...voice,
              engineId: voice.engineId || inferredEngine,
            };
          });
          res.json({ voices });
          return;
        }
        res.json({ voices: [] });
      } catch (err) {
        res.status(500).json({ error: errorMessage(err, "Failed to read cloned voices"), voices: [] });
      }
    }),
  );

  // 2. Voice Studio draft state (read-only fallback from <appDataDir>/tts_settings.json).
  router.get(
    "/api/voice-studio/draft-state",
    asyncHandler((_req, res) => {
      try {
        const result = readWithLegacyFallback(
          deps.paths.voiceStudioDir,
          "tts_settings.json",
          deps.paths.appDataDir,
          path.join(deps.paths.appDataDir, "tts_settings.json"),
          fsImpl,
        );
        res.json({ success: true, state: result.exists ? result.value : null });
      } catch {
        res.json({ success: false, state: null });
      }
    }),
  );

  // Dashboard auto-persists draft state ~400ms after GET /api/voice-studio/draft-state resolves.
  router.post(
    "/api/voice-studio/draft-state",
    jsonParser,
    asyncHandler((req, res) => {
      try {
        const incoming = isPlainObject(req.body) ? req.body : {};
        const voiceStudioDir = deps.paths.voiceStudioDir;
        if (
          isSymlink(voiceStudioDir, fsImpl) ||
          !resolveContainedPath(voiceStudioDir, [deps.paths.appDataDir], fsImpl)
        ) {
          res.status(403).json({ success: false, error: "Invalid voice studio directory" });
          return;
        }
        const primaryPath = path.join(voiceStudioDir, "tts_settings.json");
        let existing: Record<string, unknown> = {};
        try {
          const prev = readWithLegacyFallback(
            voiceStudioDir,
            "tts_settings.json",
            deps.paths.appDataDir,
            path.join(deps.paths.appDataDir, "tts_settings.json"),
            fsImpl,
          );
          if (prev.exists && isPlainObject(prev.value)) existing = prev.value;
        } catch {
          // Ignore malformed prior draft state.
        }
        const next: Record<string, unknown> = { ...existing };
        for (const [key, value] of Object.entries(incoming)) {
          if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
          next[key] = value;
        }
        next.updatedAt = Date.now();
        fsImpl.mkdirSync(voiceStudioDir, { recursive: true });
        const targetPath = resolveContainedPath(primaryPath, [voiceStudioDir], fsImpl);
        if (!targetPath || isSymlink(targetPath, fsImpl)) {
          res.status(403).json({ success: false, error: "Invalid draft state path" });
          return;
        }
        fsImpl.writeFileSync(targetPath, JSON.stringify(next, null, 2), "utf-8");
        res.json({ success: true, state: next });
      } catch (err) {
        res.status(500).json({ success: false, error: errorMessage(err, "Failed to save draft state") });
      }
    }),
  );

  // 3. Voice Studio history (read-only fallback from <appDataDir>/tts_history.json).
  router.get(
    "/api/voice-studio/history",
    asyncHandler((_req, res) => {
      try {
        let history: unknown[] = [];
        try {
          const result = readWithLegacyFallback(
            deps.paths.voiceStudioDir,
            "tts_history.json",
            deps.paths.appDataDir,
            path.join(deps.paths.appDataDir, "tts_history.json"),
            fsImpl,
          );
          if (result.exists && Array.isArray(result.value)) {
            history = result.value;
          }
        } catch {
          // Malformed history JSON returns empty list matching legacy behavior.
        }
        res.json({ success: true, history });
      } catch (err) {
        res.status(500).json({ success: false, error: errorMessage(err, "Failed to read voice studio history") });
      }
    }),
  );

  // 4. Voice Studio engines summary (never exposes raw API keys).
  router.get(
    "/api/voice-studio/engines",
    asyncHandler((_req, res) => {
      try {
        const current = deps.settings.read();
        const ttsSettings = isPlainObject(current.ttsSettings) ? current.ttsSettings : {};
        const providers = (Array.isArray(ttsSettings.providers) ? ttsSettings.providers : []).filter(
          (p): p is StoredTtsProvider => isPlainObject(p),
        );
        const voiceAiKeys = isPlainObject(current.voiceAiKeys) ? current.voiceAiKeys : {};
        const modelRoots = getModelRoots();
        const counts = countVoicesByEngine(deps.sealedCatalog);

        const audio8Def = VOICE_STUDIO_MODELS.find((m) => m.id === "audio8")!;
        const vieneuDef = VOICE_STUDIO_MODELS.find((m) => m.id === "vieneu")!;
        const audio8Downloaded = hasModelDirs(audio8Def.dirs, modelRoots, fsImpl);
        const vieneuDownloaded = hasModelDirs(vieneuDef.dirs, modelRoots, fsImpl);
        const zeroTtsDownloaded = hasModelDirs(["ZeroTTS"], modelRoots, fsImpl);

        const findActiveProviderKey = (needle: string): boolean => {
          const match = providers.find(
            (p) =>
              String(p.name ?? "").toLowerCase().includes(needle) &&
              Boolean(p.enabled) &&
              Boolean((p.savedApiKey && String(p.savedApiKey).trim()) || (p.apiKey && String(p.apiKey).trim())),
          );
          return Boolean(match);
        };
        const hasElevenLabs =
          findActiveProviderKey("eleven") || Boolean(voiceAiKeys.elevenlabs && String(voiceAiKeys.elevenlabs).trim());
        const hasMinimax =
          findActiveProviderKey("minimax") || Boolean(voiceAiKeys.minimax && String(voiceAiKeys.minimax).trim());

        const engines: Array<Record<string, unknown>> = [
          {
            id: "elevenlabs",
            name: "ElevenLabs",
            description: "More diverse and more users. Fast generation.",
            canUseCloned: true,
            isOnline: hasElevenLabs,
            enabled: hasElevenLabs,
            ...(hasElevenLabs ? {} : { badge: "NEEDS KEY" }),
          },
          {
            id: "minimax",
            name: "Minimax",
            description: "Can use cloned voices with high fidelity.",
            badge: "NEW",
            canUseCloned: true,
            isOnline: hasMinimax,
            enabled: hasMinimax,
          },
          {
            id: "edge_tts",
            name: "Edge Neural TTS",
            displayName: "Edge TTS",
            description: "Ultra fast, free neural synthesis with natural tones.",
            canUseCloned: false,
            isOnline: true,
            mode: "online",
            voiceCount: counts.edge_tts || 41,
            downloaded: true,
            enabled: ttsSettings.edgeTtsEnabled !== false,
          },
          {
            id: "audio8",
            name: "Audio 8",
            displayName: audio8Def.name,
            description: "Deep authoritative documentary and cinematic voices.",
            badge: "CINEMATIC",
            canUseCloned: false,
            isOnline: true,
            mode: "offline",
            sizeLabel: audio8Def.sizeLabel,
            voiceCount: counts.audio8 || audio8Def.fallbackVoiceCount,
            languageSummary: audio8Def.languageSummary,
            supportsClone: audio8Def.supportsClone,
            downloaded: audio8Downloaded,
            enabled: ttsSettings.audio8TtsEnabled !== false,
          },
          {
            id: "vieneu",
            name: "VieNeu-TTS (Clone)",
            displayName: vieneuDef.name,
            description: "Natural studio-grade voice clone model.",
            badge: "CLONE",
            canUseCloned: true,
            isOnline: true,
            mode: "offline",
            sizeLabel: vieneuDef.sizeLabel,
            voiceCount: counts.vieneu || vieneuDef.fallbackVoiceCount,
            languageSummary: vieneuDef.languageSummary,
            supportsClone: vieneuDef.supportsClone,
            downloaded: vieneuDownloaded,
            enabled: ttsSettings.vieneuTtsEnabled !== false,
          },
        ];

        if (zeroTtsDownloaded) {
          engines.push({
            id: "zerotts",
            name: "ZeroTTS (Offline)",
            description: "Smooth documentary and narration offline model.",
            badge: "OFFLINE",
            canUseCloned: false,
            isOnline: true,
            mode: "offline",
            downloaded: true,
            enabled: ttsSettings.zeroTtsEnabled !== false,
          });
        }

        for (const provider of providers) {
          const name = typeof provider.name === "string" ? provider.name : "";
          if (!name) continue;
          const lower = name.toLowerCase();
          if (lower.includes("elevenlabs") || lower.includes("minimax")) continue;
          const hasKey = Boolean(
            (provider.savedApiKey && String(provider.savedApiKey).trim()) ||
              (provider.apiKey && String(provider.apiKey).trim()),
          );
          engines.push({
            id: provider.id || lower.replace(/\s+/g, "_"),
            name,
            description: `Custom TTS Provider (${name})`,
            badge: "CUSTOM",
            canUseCloned: false,
            isOnline: hasKey,
            enabled: Boolean(provider.enabled),
          });
        }

        res.json({ engines, modelPromptDismissed: Boolean(ttsSettings.modelPromptDismissed) });
      } catch (err) {
        res.status(500).json({ error: errorMessage(err, "Failed to read voice studio engines") });
      }
    }),
  );

  // 5. Voice Studio model download status (dual-lookup delegates to legacy when loaded to observe live Qs progress).
  router.get("/api/voice-studio/models/status", (req, res, next) => {
    if (deps.legacyBridge?.isLegacyLoaded()) {
      deps.legacyBridge.handleRequest(req, res, next);
      return;
    }
    try {
      const counts = countVoicesByEngine(deps.sealedCatalog);
      const modelRoots = getModelRoots();
      const models: Record<string, Record<string, unknown>> = {};
      const modelsList: Array<Record<string, unknown>> = [];
      for (const def of VOICE_STUDIO_MODELS) {
        const entry: Record<string, unknown> = {
          state: "idle",
          progress: 0,
          id: def.id,
          name: def.name,
          settingsKey: def.settingsKey,
          languageSummary: def.languageSummary,
          supportsClone: def.supportsClone,
          voiceCount: counts[def.id] || def.fallbackVoiceCount,
          downloaded: hasModelDirs(def.dirs, modelRoots, fsImpl),
          sizeLabel: def.sizeLabel,
        };
        models[def.id] = entry;
        modelsList.push(entry);
      }
      res.json({ models, modelsList, edgeVoiceCount: counts.edge_tts || 41 });
    } catch (err) {
      res.status(500).json({ error: errorMessage(err, "Failed to read model status") });
    }
  });

  // 6. Footage Finder projects listing (read-only, symlink-safe, containment-checked).
  router.get(
    "/api/footage/projects",
    asyncHandler((_req, res) => {
      try {
        const current = deps.settings.read();
        const defaultFootageDir = path.join(deps.paths.appDataDir, "Footage Projects");
        const knownFootage = Array.isArray(current.knownFootageDirs) ? current.knownFootageDirs : [];
        const footageCandidates: unknown[] = [defaultFootageDir];
        if (typeof current.footageDraftsDir === "string" && current.footageDraftsDir.trim()) {
          footageCandidates.push(normalizeFootageDir(current.footageDraftsDir, defaultFootageDir));
        }
        if (typeof current.footageDir === "string" && current.footageDir.trim()) {
          footageCandidates.push(normalizeFootageDir(current.footageDir, defaultFootageDir));
        }
        footageCandidates.push(...knownFootage);
        const roots = collectUniqueExistingDirs(footageCandidates, fsImpl);

        const seenIds = new Set<string>();
        const collected: Array<{ sortMs: number; item: Record<string, unknown> }> = [];
        for (const root of roots) {
          let entries: nodeFs.Dirent[];
          try {
            entries = fsImpl.readdirSync(root, { withFileTypes: true });
          } catch {
            continue;
          }
          for (const entry of entries) {
            if (!entry.isDirectory()) continue;
            const projectDir = resolveContainedPath(path.join(root, entry.name), [root], fsImpl);
            if (!projectDir || isSymlink(projectDir, fsImpl)) continue;
            const cfgPath = resolveContainedPath(path.join(projectDir, "project_config.json"), [projectDir], fsImpl);
            if (!cfgPath || !fsImpl.existsSync(cfgPath) || isSymlink(cfgPath, fsImpl)) continue;
            try {
              const parsed = JSON.parse(fsImpl.readFileSync(cfgPath, "utf-8").replace(/^\uFEFF/, "")) as unknown;
              if (!isPlainObject(parsed) || typeof parsed.id !== "string" || !parsed.id.trim()) continue;
              if (seenIds.has(parsed.id)) continue;
              seenIds.add(parsed.id);

              let cutsCountFromDisk = 0;
              let sizeBytes = 0;
              const cutsDir = resolveContainedPath(path.join(projectDir, "cuts"), [projectDir], fsImpl);
              if (cutsDir && fsImpl.existsSync(cutsDir) && !isSymlink(cutsDir, fsImpl)) {
                try {
                  const cutEntries = fsImpl.readdirSync(cutsDir);
                  cutsCountFromDisk = cutEntries.length;
                  for (const cutName of cutEntries) {
                    const cutPath = resolveContainedPath(path.join(cutsDir, cutName), [cutsDir], fsImpl);
                    if (!cutPath || isSymlink(cutPath, fsImpl)) continue;
                    try {
                      const stat = fsImpl.lstatSync(cutPath);
                      if (stat.isFile()) sizeBytes += stat.size;
                    } catch {
                      // Ignore transient cut stat error.
                    }
                  }
                } catch {
                  // Ignore unreadable cuts dir.
                }
              }

              const cfgCutsCount = Array.isArray(parsed.cuts) ? parsed.cuts.length : 0;
              const clipCount = Math.max(cutsCountFromDisk, cfgCutsCount);
              const createdAt = typeof parsed.createdAt === "string" ? parsed.createdAt : new Date().toISOString();
              const updatedAt = typeof parsed.updatedAt === "string" ? parsed.updatedAt : createdAt;
              const sortMs =
                Math.max(parseTimestamp(parsed.lastOpenedAt), parseTimestamp(updatedAt)) ||
                parseTimestamp(createdAt);

              collected.push({
                sortMs,
                item: {
                  id: parsed.id,
                  name: typeof parsed.name === "string" && parsed.name ? parsed.name : entry.name,
                  projectDir,
                  createdAt,
                  updatedAt,
                  clipCount,
                  cutsCount: clipCount,
                  duration: typeof parsed.duration === "number" && Number.isFinite(parsed.duration) ? parsed.duration : 0,
                  thumbnail: resolveFootageThumbnail(projectDir, fsImpl),
                  sizeBytes,
                },
              });
            } catch {
              // Skip malformed footage project config.
            }
          }
        }

        collected.sort((a, b) => b.sortMs - a.sortMs);
        res.json({ success: true, projects: collected.map((entry) => entry.item) });
      } catch (err) {
        res.status(500).json({ error: errorMessage(err, "Failed to list footage projects") });
      }
    }),
  );

  return router;
}
