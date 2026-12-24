import nativeManifest from "../../../native-assets.manifest.json";

export interface PinnedManifestAsset {
  id: string;
  group: string;
  version: string;
  filename: string;
  url?: string;
  size: number;
  sha256: string;
  installTo?: string;
  extractTo?: string;
  requiredPaths?: readonly string[];
}

const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

export function isValidSha256Hex(value: unknown): value is string {
  return typeof value === "string" && SHA256_HEX_RE.test(value.trim());
}

export function getPinnedManifestAsset(id: string): PinnedManifestAsset | undefined {
  const assets = (nativeManifest as { assets?: unknown }).assets;
  if (!Array.isArray(assets)) return undefined;
  return assets.find((entry): entry is PinnedManifestAsset => Boolean(entry && typeof entry === "object" && entry.id === id));
}
