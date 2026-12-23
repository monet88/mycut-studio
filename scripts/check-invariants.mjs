import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];

function walk(dir, results = []) {
  if (!existsSync(dir)) return results;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, results);
    else results.push(full);
  }
  return results;
}

function rel(filePath) {
  return path.relative(ROOT, filePath).replace(/\\/g, "/");
}

// 1. Root package.json invariants (ADR 0004)
const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
if (pkg.type === "module") {
  errors.push("package.json must not set \"type\": \"module\" (sandboxed preload must remain CJS).");
}
if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
  errors.push("package.json must not have runtime \"dependencies\" (ADR 0004: zero node_modules shipped).");
}
for (const scriptName of ["native:fetch", "dev", "build", "typecheck", "test", "test:e2e", "lint", "verify"]) {
  if (!pkg.scripts?.[scriptName]) {
    errors.push(`package.json is missing required script "${scriptName}".`);
  }
}

// 2. src/shared/contracts/** must remain pure TS + Zod (no Node built-ins or Electron)
const NODE_OR_ELECTRON_IMPORT =
  /(?:from\s+["'](?:electron|node:[^"']+|fs|path|os|net|http|https|crypto|child_process|stream|url|util|zlib)["']|require\(\s*["'](?:electron|node:[^"']+|fs|path|os|net|http|https|crypto|child_process|stream|url|util|zlib)["']\s*\))/;
for (const file of walk(path.join(ROOT, "src", "shared", "contracts"))) {
  if (!/\.(ts|tsx|js|mjs|cjs)$/.test(file)) continue;
  const text = readFileSync(file, "utf8");
  if (NODE_OR_ELECTRON_IMPORT.test(text)) {
    errors.push(`${rel(file)} imports Node built-in or Electron (prohibited in src/shared/contracts).`);
  }
}

// 3. No private local machine paths or personal proxy domains in root *.md, tests/**, or docs/**
const PRIVATE_USER_PATH =
  /[A-Z]:(?:\\+|\/)Users(?:\\+|\/)(?!(?:FakeUser|test)(?![A-Za-z0-9._-]))[A-Za-z0-9._-]+/i;
const rootMarkdownFiles = readdirSync(ROOT, { withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
  .map((entry) => path.join(ROOT, entry.name));
const filesToScan = [
  ...rootMarkdownFiles,
  ...walk(path.join(ROOT, "tests")),
  ...walk(path.join(ROOT, "docs")),
];
for (const file of filesToScan) {
  if (!/\.(ts|tsx|js|mjs|cjs|json|md)$/.test(file)) continue;
  const text = readFileSync(file, "utf8");
  if (PRIVATE_USER_PATH.test(text)) {
    errors.push(`${rel(file)} contains a machine-specific user path (C:\\Users\\...).`);
  }
  if (/local\.adguard\.org/i.test(text)) {
    errors.push(`${rel(file)} contains personal machine domain "local.adguard.org".`);
  }
}

// 4. native-assets.manifest.json must have non-null 64-hex sha256 on every asset & file
const manifest = JSON.parse(readFileSync(path.join(ROOT, "native-assets.manifest.json"), "utf8"));
const HEX64 = /^[a-f0-9]{64}$/i;
for (const [id, asset] of Object.entries(manifest.assets || {})) {
  if (!HEX64.test(String(asset.sha256 || ""))) {
    errors.push(`native-assets.manifest.json asset "${id}" has invalid or null sha256.`);
  }
  for (const f of asset.files || []) {
    if (!HEX64.test(String(f.sha256 || ""))) {
      errors.push(`native-assets.manifest.json file "${id}/${f.name}" has invalid or null sha256.`);
    }
  }
}

// 5. src/preload/** must not pull Zod or the shared/contracts barrel into runtime bundle
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

function isAllowedPreloadSpecifier(specifier) {
  if (specifier === "zod" || specifier.startsWith("zod/")) return false;
  if (specifier.includes("shared/contracts")) {
    return /shared\/contracts\/ipc\/channels(?:\.(?:ts|js|mjs|cjs))?$/.test(specifier);
  }
  return true;
}

function isTypeOnlyNamedClause(clause) {
  const trimmed = clause.trim();
  if (/^type\b/.test(trimmed)) return true;
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return true;
    return inner
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .every((part) => /^type\s+/.test(part));
  }
  return false;
}

const IMPORT_EXPORT_FROM = /\b(?:import|export)\s+([^;]+?)\s+from\s+["']([^"']+)["']/g;
const BARE_IMPORT = /\bimport\s+["']([^"']+)["']/g;
const DYNAMIC_IMPORT_OR_REQUIRE = /\b(?:import|require)\s*\(\s*["']([^"']+)["']\s*\)/g;

for (const file of walk(path.join(ROOT, "src", "preload"))) {
  if (!/\.(ts|tsx|js|mjs|cjs)$/.test(file) || /\.d\.(ts|mts|cts)$/.test(file)) continue;
  const text = stripComments(readFileSync(file, "utf8"));
  for (const match of text.matchAll(IMPORT_EXPORT_FROM)) {
    const clause = match[1];
    const specifier = match[2];
    if (!isAllowedPreloadSpecifier(specifier) && !isTypeOnlyNamedClause(clause)) {
      errors.push(`${rel(file)} has runtime import/export from "${specifier}" (use import type or shared/contracts/ipc/channels).`);
    }
  }
  for (const match of text.matchAll(BARE_IMPORT)) {
    const specifier = match[1];
    if (!isAllowedPreloadSpecifier(specifier)) {
      errors.push(`${rel(file)} has bare side-effect import "${specifier}" (prohibited in src/preload).`);
    }
  }
  for (const match of text.matchAll(DYNAMIC_IMPORT_OR_REQUIRE)) {
    const specifier = match[1];
    if (!isAllowedPreloadSpecifier(specifier)) {
      errors.push(`${rel(file)} loads "${specifier}" at runtime (prohibited in src/preload).`);
    }
  }
}

if (errors.length > 0) {
  console.error("[check-invariants] Failed:");
  for (const err of errors) console.error(`  - ${err}`);
  process.exit(1);
}

console.log("[check-invariants] All repo invariants passed.");
