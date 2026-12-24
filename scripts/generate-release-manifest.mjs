import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_BASE_URL = "https://updates.example.invalid/catcut";

async function hashAndSize(filePath) {
  if (!existsSync(filePath)) {
    throw new Error(`Missing release artifact: ${filePath}`);
  }
  const st = statSync(filePath);
  if (!st.isFile() || st.size <= 0) {
    throw new Error(`Invalid release artifact (empty or not a file): ${filePath}`);
  }
  const hash = createHash("sha256");
  let bytes = 0;
  for await (const chunk of createReadStream(filePath)) {
    bytes += chunk.length;
    hash.update(chunk);
  }
  return { size: bytes, sha256: hash.digest("hex") };
}

function readPackageVersion(rootDir = ROOT) {
  const pkg = JSON.parse(readFileSync(path.join(rootDir, "package.json"), "utf8"));
  return String(pkg.version || "1.0.3").trim();
}

export async function generateReleaseManifest({
  releaseDir = path.join(ROOT, "release"),
  version = readPackageVersion(),
  baseUrl = process.env.CATCUT_RELEASE_BASE_URL || DEFAULT_BASE_URL,
  channel = "stable",
  minAppVersion = version,
  releaseDate = new Date().toISOString(),
} = {}) {
  const normalizedBase = String(baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, "");
  const installerName = `CatCut-Setup-${version}.exe`;
  const zipName = `CatCut-${version}-win.zip`;
  const installerPath = path.join(releaseDir, installerName);
  const zipPath = path.join(releaseDir, zipName);

  const [installerInfo, zipInfo] = await Promise.all([hashAndSize(installerPath), hashAndSize(zipPath)]);

  const checksumLines = [
    `${zipInfo.sha256}  ${zipName}`,
    `${installerInfo.sha256}  ${installerName}`,
  ];
  const sumsPath = path.join(releaseDir, "SHA256SUMS.txt");
  writeFileSync(sumsPath, `${checksumLines.join("\n")}\n`, "utf8");

  const manifest = {
    version,
    minAppVersion,
    type: "full",
    channel,
    releaseDate,
    bundleUrl: `${normalizedBase}/${zipName}`,
    bundleSize: zipInfo.size,
    sha256: zipInfo.sha256,
    fullInstallerUrl: `${normalizedBase}/${installerName}`,
    installerSize: installerInfo.size,
    installerSha256: installerInfo.sha256,
  };

  const manifestFileName = channel === "beta" ? "version-beta.json" : "version.json";
  const versionJsonPath = path.join(releaseDir, manifestFileName);
  writeFileSync(versionJsonPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");

  return { sumsPath, versionJsonPath, manifest };
}

function parseCliArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--release-dir" && argv[i + 1]) opts.releaseDir = path.resolve(argv[++i]);
    else if (arg === "--version" && argv[i + 1]) opts.version = argv[++i];
    else if (arg === "--base-url" && argv[i + 1]) opts.baseUrl = argv[++i];
    else if (arg === "--channel" && argv[i + 1]) opts.channel = argv[++i];
    else if (arg === "--min-app-version" && argv[i + 1]) opts.minAppVersion = argv[++i];
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { sumsPath, versionJsonPath } = await generateReleaseManifest(parseCliArgs(process.argv.slice(2)));
  console.log(`[release-manifest] Generated ${sumsPath} and ${versionJsonPath}`);
}
