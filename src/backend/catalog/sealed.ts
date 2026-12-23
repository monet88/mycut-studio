import crypto from "node:crypto";
import nodeFs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import type { BackendPaths } from "../core/paths";

const SEALED_MAGIC = Buffer.from("CCDT1\0\0\0", "ascii");
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const SEALED_KEY_PARTS = ["catcut", "studio-catalog", "v1-aes256gcm", "9f4c2a8e71b3d065"];
const SAFE_CATALOG_NAME_RE = /^[a-zA-Z0-9_-]+$/;

export interface SealedVoiceEntry {
  id: string;
  name: string;
  engineId?: string;
  language?: string;
  gender?: string;
  description?: string;
  audioPreviewUrl?: string;
  previewFileName?: string;
  [key: string]: unknown;
}

export type PreviewScriptPools = Record<string, Record<string, string[]>>;

export interface SealedCatalogLoaderOptions {
  paths?: Pick<BackendPaths, "resourcesDir">;
  baseDir?: string;
  cwd?: string;
  dataDirs?: string[];
  fs?: Pick<typeof nodeFs, "existsSync" | "statSync" | "readFileSync">;
}

export interface PreviewScriptRequest {
  language?: string;
  description?: string;
  category?: string;
  exclude?: string;
  seed?: string;
  voiceName?: string;
}

export interface SealedCatalogLoader {
  load<T>(name: string, fallback: T): T;
  getVoices(): SealedVoiceEntry[];
  getPreviewPools(): PreviewScriptPools;
  getPreviewScript(req: PreviewScriptRequest): { text: string; poolSize: number };
  clearCache(): void;
}

function deriveSealedKey(): Buffer {
  return crypto.createHash("sha256").update(SEALED_KEY_PARTS.join("::")).digest();
}

export function decryptSealedCatalog<T = unknown>(payload: Buffer): T {
  const headerLen = SEALED_MAGIC.length + IV_BYTES + AUTH_TAG_BYTES;
  if (payload.length <= headerLen || !payload.subarray(0, SEALED_MAGIC.length).equals(SEALED_MAGIC)) {
    throw new Error("Invalid sealed catalog header");
  }
  const ivStart = SEALED_MAGIC.length;
  const tagStart = ivStart + IV_BYTES;
  const bodyStart = tagStart + AUTH_TAG_BYTES;
  const decipher = crypto.createDecipheriv("aes-256-gcm", deriveSealedKey(), payload.subarray(ivStart, tagStart));
  decipher.setAuthTag(payload.subarray(tagStart, bodyStart));
  const compressed = Buffer.concat([decipher.update(payload.subarray(bodyStart)), decipher.final()]);
  return JSON.parse(zlib.gunzipSync(compressed).toString("utf8")) as T;
}

function fnv1aHash(input: string): number {
  let hash = 2_166_136_261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

export function normalizePreviewLanguage(raw: unknown): string {
  const lower = String(raw ?? "").toLowerCase();
  if (lower.includes("viet")) return "vi";
  if (lower.includes("canton") || lower.includes("quảng đông") || lower.includes("hong kong")) return "yue";
  if (lower.includes("chin") || lower.includes("mandarin") || lower.includes("trung")) return "zh";
  if (lower.includes("japan") || lower.includes("nhật")) return "ja";
  if (lower.includes("korea") || lower.includes("hàn")) return "ko";
  if (lower.includes("french") || lower.includes("france") || lower.includes("pháp")) return "fr";
  if (lower.includes("german") || lower.includes("đức")) return "de";
  if (lower.includes("span") || lower.includes("tây ban nha") || lower.includes("mexico")) return "es";
  if (lower.includes("ital") || lower.includes("\u00fd")) return "it";
  if (lower.includes("dutch") || lower.includes("hà lan")) return "nl";
  if (lower.includes("pol") || lower.includes("ba lan")) return "pl";
  if (lower.includes("english") || lower.includes("anh")) return "en";
  return "vi";
}

export function normalizePreviewCategory(description?: string, category?: string): string {
  if (category && category.trim()) {
    return category.trim().toUpperCase().replace(/\s+/g, "_");
  }
  const lower = String(description ?? "").toLowerCase();
  if (/(tiktok|social|vui|hài|tấu|review|trending|meme)/.test(lower)) return "SOCIAL_MEDIA";
  if (/(quảng cáo|ad|promo|commercial|sales)/.test(lower)) return "ADVERTISEMENT";
  if (/(giáo dục|it|code|phân tích|tin tức|news|documentary|chuyên nghiệp)/.test(lower)) return "EDUCATIONAL";
  if (/(nhập vai|character|roleplay|lồng tiếng|horror|kinh dị|drama)/.test(lower)) return "CHARACTERS";
  if (/(giải trí|entertainment|điện ảnh|cinema|comedy)/.test(lower)) return "ENTERTAINMENT";
  if (/(kể chuyện|story|narration|audiobook|truyện|thuyết minh)/.test(lower)) return "NARRATION";
  if (/(tự nhiên|hội thoại|conversational|podcast|tâm sự|nhẹ nhàng)/.test(lower)) return "CONVERSATIONAL";
  return "NARRATION";
}

function fallbackPreviewText(req: PreviewScriptRequest): string {
  const lang = normalizePreviewLanguage(req.language);
  const name = req.voiceName || "CatCut";
  return lang === "en"
    ? `Hello, this is a sample voice preview for ${name}.`
    : `Xin chào, đây là bản đọc thử mẫu của giọng ${name}.`;
}

export function selectPreviewScript(
  pools: PreviewScriptPools,
  req: PreviewScriptRequest,
): { text: string; poolSize: number } {
  const lang = normalizePreviewLanguage(req.language);
  const langPool = pools[lang] ?? pools.vi ?? pools.en;
  if (langPool && typeof langPool === "object") {
    const desc = String(req.description ?? "").trim();
    const explicitCategory = String(req.category ?? "")
      .trim()
      .toUpperCase()
      .replace(/\s+/g, "_");
    const targetCategory = explicitCategory || (desc ? normalizePreviewCategory(desc) : "");
    const allLines = Object.values(langPool).flat().filter((line): line is string => Boolean(line));
    const categoryLines =
      targetCategory && Array.isArray(langPool[targetCategory]) && langPool[targetCategory]!.length > 0
        ? langPool[targetCategory]!
        : allLines;
    const filtered =
      req.exclude && categoryLines.length > 1
        ? categoryLines.filter((line) => line !== req.exclude)
        : categoryLines;
    const chosenPool = filtered.length > 0 ? filtered : allLines;
    if (chosenPool.length > 0) {
      const idx = req.seed
        ? fnv1aHash(req.seed) % chosenPool.length
        : Math.floor(Math.random() * chosenPool.length);
      return { text: chosenPool[idx]!, poolSize: allLines.length };
    }
  }
  return { text: fallbackPreviewText(req), poolSize: 1 };
}

export function createSealedCatalogLoader(options: SealedCatalogLoaderOptions = {}): SealedCatalogLoader {
  const fsImpl = options.fs ?? nodeFs;
  const cache = new Map<string, { filePath: string; mtimeMs: number; data: unknown }>();

  const buildCandidates = (name: string): Array<{ filePath: string; sealed: boolean }> => {
    if (options.dataDirs) {
      const list: Array<{ filePath: string; sealed: boolean }> = [];
      for (const dir of options.dataDirs) {
        list.push({ filePath: path.join(dir, `${name}.dat`), sealed: true });
        list.push({ filePath: path.join(dir, `${name}.json`), sealed: false });
      }
      return list;
    }

    const cwd = options.cwd ?? process.cwd();
    const baseDir = options.baseDir ?? path.resolve(__dirname, "..");
    const resourcesDir = options.paths?.resourcesDir ?? cwd;
    return [
      { filePath: path.join(__dirname, "data", `${name}.dat`), sealed: true },
      { filePath: path.join(baseDir, "data", `${name}.dat`), sealed: true },
      { filePath: path.join(resourcesDir, "dist-server", "data", `${name}.dat`), sealed: true },
      { filePath: path.join(cwd, "server", "data", `${name}.json`), sealed: false },
      { filePath: path.join(resourcesDir, "server", "data", `${name}.dat`), sealed: true },
      { filePath: path.join(resourcesDir, "server", "data", `${name}.json`), sealed: false },
      { filePath: path.join(resourcesDir, "backend", "data", `${name}.dat`), sealed: true },
      { filePath: path.join(cwd, "backend", "data", `${name}.dat`), sealed: true },
      { filePath: path.join(cwd, "extracted", "backend", "data", `${name}.dat`), sealed: true },
      { filePath: path.join(resourcesDir, "extracted", "backend", "data", `${name}.dat`), sealed: true },
    ];
  };

  const load = <T>(name: string, fallback: T): T => {
    if (!SAFE_CATALOG_NAME_RE.test(name)) return fallback;
    for (const candidate of buildCandidates(name)) {
      try {
        if (!fsImpl.existsSync(candidate.filePath)) continue;
        const mtimeMs = fsImpl.statSync(candidate.filePath).mtimeMs;
        const cached = cache.get(name);
        if (cached && cached.filePath === candidate.filePath && cached.mtimeMs === mtimeMs) {
          return cached.data as T;
        }
        const data = candidate.sealed
          ? decryptSealedCatalog<T>(fsImpl.readFileSync(candidate.filePath))
          : (JSON.parse(fsImpl.readFileSync(candidate.filePath, "utf8")) as T);
        cache.set(name, { filePath: candidate.filePath, mtimeMs, data });
        return data;
      } catch (err) {
        console.warn(`[SealedData] Failed loading ${candidate.filePath}:`, err instanceof Error ? err.message : err);
      }
    }
    return fallback;
  };

  return {
    load,
    getVoices(): SealedVoiceEntry[] {
      const voices = load<unknown>("voices", []);
      return Array.isArray(voices) ? (voices as SealedVoiceEntry[]) : [];
    },
    getPreviewPools(): PreviewScriptPools {
      const pools = load<unknown>("preview_scripts", {});
      return pools && typeof pools === "object" && !Array.isArray(pools) ? (pools as PreviewScriptPools) : {};
    },
    getPreviewScript(req: PreviewScriptRequest): { text: string; poolSize: number } {
      return selectPreviewScript(this.getPreviewPools(), req);
    },
    clearCache(): void {
      cache.clear();
    },
  };
}
