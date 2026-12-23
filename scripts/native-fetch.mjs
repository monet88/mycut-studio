import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function defaultCacheDir() {
  return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), ".cache"), "catcut-native-cache");
}

function parseArgs(argv) {
  const opts = {
    groups: [],
    manifest: path.join(ROOT, "native-assets.manifest.json"),
    cacheDir: process.env.CATCUT_NATIVE_CACHE || defaultCacheDir(),
    destRoot: ROOT,
    offline: false,
    verifyOnly: false,
    apiBase: "https://api.github.com",
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--group" && argv[i + 1]) {
      opts.groups.push(...argv[++i].split(",").map((s) => s.trim()).filter(Boolean));
    } else if (arg === "--manifest" && argv[i + 1]) {
      opts.manifest = path.resolve(argv[++i]);
    } else if (arg === "--cache-dir" && argv[i + 1]) {
      opts.cacheDir = path.resolve(argv[++i]);
    } else if (arg === "--dest-root" && argv[i + 1]) {
      opts.destRoot = path.resolve(argv[++i]);
    } else if (arg === "--api-base" && argv[i + 1]) {
      opts.apiBase = argv[++i].replace(/\/+$/, "");
    } else if (arg === "--offline") {
      opts.offline = true;
    } else if (arg === "--verify-only") {
      opts.verifyOnly = true;
    } else {
      throw new Error(`Unknown or incomplete argument: ${arg}`);
    }
  }
  return opts;
}

async function hashFile(filePath) {
  const hash = createHash("sha256");
  let size = 0;
  for await (const chunk of createReadStream(filePath)) {
    size += chunk.length;
    hash.update(chunk);
  }
  return { size, sha256: hash.digest("hex") };
}

async function verifyFile(filePath, expectedSize, expectedSha256) {
  if (!existsSync(filePath)) return { ok: false, reason: "missing" };
  const st = statSync(filePath);
  if (!st.isFile()) return { ok: false, reason: "not a file" };
  if (st.size !== expectedSize) {
    return { ok: false, reason: `size mismatch (expected ${expectedSize}, got ${st.size})` };
  }
  const { sha256 } = await hashFile(filePath);
  if (sha256 !== expectedSha256) {
    return { ok: false, reason: `sha256 mismatch (expected ${expectedSha256}, got ${sha256})` };
  }
  return { ok: true };
}

function resolveGitHubToken() {
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN.trim();
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  try {
    return execFileSync("gh", ["auth", "token"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return "";
  }
}

async function fetchWithSafeRedirects(url, headers = {}, maxRedirects = 5) {
  let currentUrl = url;
  let currentHeaders = { ...headers };

  for (let i = 0; i <= maxRedirects; i++) {
    const res = await fetch(currentUrl, { headers: currentHeaders, redirect: "manual" });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) throw new Error(`Redirect (${res.status}) missing Location header from ${currentUrl}`);
      const nextUrl = new URL(location, currentUrl).toString();
      if (new URL(nextUrl).origin !== new URL(currentUrl).origin) {
        delete currentHeaders.Authorization;
        delete currentHeaders.authorization;
      }
      currentUrl = nextUrl;
      continue;
    }
    return res;
  }
  throw new Error(`Too many redirects fetching ${url}`);
}

async function resolveAssetDownload(asset, apiBase) {
  if (asset.url) {
    return { url: asset.url, headers: { "User-Agent": "catcut-native-fetch" } };
  }
  if (asset.githubRelease) {
    const { owner, repo, tag, asset: assetName } = asset.githubRelease;
    const token = resolveGitHubToken();
    if (!token) {
      throw new Error(
        `Authentication required for private GitHub Release ${owner}/${repo}@${tag}. Set GH_TOKEN/GITHUB_TOKEN or run 'gh auth login'.`,
      );
    }
    const releaseApiUrl = `${apiBase}/repos/${owner}/${repo}/releases/tags/${encodeURIComponent(tag)}`;
    const releaseRes = await fetch(releaseApiUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "catcut-native-fetch",
      },
    });
    if (releaseRes.status === 401 || releaseRes.status === 403) {
      throw new Error(
        `GitHub Release auth failed (${releaseRes.status}) for ${owner}/${repo}@${tag}. Check GH_TOKEN/GITHUB_TOKEN permissions (contents:read).`,
      );
    }
    if (releaseRes.status === 404) {
      throw new Error(
        `GitHub Release ${owner}/${repo}@${tag} not found (404). Ensure release '${tag}' and asset '${assetName}' are published.`,
      );
    }
    if (!releaseRes.ok) {
      throw new Error(`Failed to query GitHub Release ${owner}/${repo}@${tag}: HTTP ${releaseRes.status}`);
    }
    const releaseJson = await releaseRes.json();
    const found = (releaseJson.assets || []).find((a) => a.name === assetName);
    if (!found) {
      throw new Error(
        `Asset '${assetName}' not found in GitHub Release ${owner}/${repo}@${tag}. Publish '${assetName}' to '${tag}' and retry.`,
      );
    }
    return {
      url: found.url || found.browser_download_url,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/octet-stream",
        "User-Agent": "catcut-native-fetch",
      },
    };
  }
  throw new Error(`Asset '${asset.id}' has neither 'url' nor 'githubRelease' configured.`);
}

async function downloadToCache(asset, cacheFile, apiBase) {
  const { url, headers } = await resolveAssetDownload(asset, apiBase);
  const partialFile = `${cacheFile}.partial.${process.pid}`;
  mkdirSync(path.dirname(cacheFile), { recursive: true });

  const res = await fetchWithSafeRedirects(url, headers);
  if (res.status === 401 || res.status === 403) {
    throw new Error(`Download unauthorized (${res.status}) for '${asset.id}'. Check GH_TOKEN/GITHUB_TOKEN.`);
  }
  if (res.status === 404) {
    throw new Error(`Asset '${asset.id}' not found (404) at ${url}.`);
  }
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download '${asset.id}' from ${url}: HTTP ${res.status}`);
  }

  const hash = createHash("sha256");
  let bytes = 0;
  const out = createWriteStream(partialFile);
  let writeErr = null;
  out.once("error", (err) => {
    writeErr = err;
  });

  try {
    for await (const chunk of Readable.fromWeb(res.body)) {
      if (writeErr) throw writeErr;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buf.length;
      hash.update(buf);
      if (!out.write(buf)) {
        await new Promise((resolve, reject) => {
          out.once("drain", resolve);
          if (writeErr) reject(writeErr);
        });
      }
    }
    await new Promise((resolve, reject) => {
      out.end((err) => (err ? reject(err) : resolve()));
    });

    const digest = hash.digest("hex");
    if (bytes !== asset.size) {
      throw new Error(`Size mismatch for '${asset.id}': expected ${asset.size} bytes, got ${bytes} bytes.`);
    }
    if (digest !== asset.sha256) {
      throw new Error(`SHA-256 mismatch for '${asset.id}': expected ${asset.sha256}, got ${digest}.`);
    }
    renameSync(partialFile, cacheFile);
  } catch (err) {
    out.destroy();
    rmSync(partialFile, { force: true });
    throw err;
  }
}

function assertSafeArchiveEntries(zipPath) {
  const listing = execFileSync("tar", ["-tf", zipPath], { encoding: "utf8" });
  const entries = listing
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const entry of entries) {
    if (entry.includes("\0") || path.isAbsolute(entry) || /^[a-zA-Z]:/.test(entry)) {
      throw new Error(`Unsafe archive entry (absolute path) in ${path.basename(zipPath)}: ${entry}`);
    }
    const parts = entry.replace(/\\/g, "/").split("/");
    if (parts.includes("..")) {
      throw new Error(`Unsafe archive entry (Zip Slip) in ${path.basename(zipPath)}: ${entry}`);
    }
  }
}

async function placeZipAsset(asset, cacheFile, destRoot) {
  assertSafeArchiveEntries(cacheFile);
  const targetDir = path.join(destRoot, asset.extractTo);
  mkdirSync(targetDir, { recursive: true });
  const stagingDir = path.join(path.dirname(targetDir), `.staging-${asset.id}-${process.pid}`);
  rmSync(stagingDir, { recursive: true, force: true });
  mkdirSync(stagingDir, { recursive: true });

  try {
    execFileSync("tar", ["-xf", cacheFile, "-C", stagingDir], { stdio: "pipe" });

    if (Array.isArray(asset.files)) {
      for (const fileSpec of asset.files) {
        const candidate = path.join(stagingDir, fileSpec.name);
        const check = await verifyFile(candidate, fileSpec.size, fileSpec.sha256);
        if (!check.ok) {
          throw new Error(`Extracted file '${fileSpec.name}' for '${asset.id}' failed verification: ${check.reason}`);
        }
      }
    }

    if (Array.isArray(asset.requiredPaths)) {
      for (const rel of asset.requiredPaths) {
        if (!existsSync(path.join(stagingDir, rel))) {
          throw new Error(`Extracted archive '${asset.id}' missing required path: ${rel}`);
        }
      }
    }

    if (asset.marker?.file) {
      writeFileSync(path.join(stagingDir, asset.marker.file), asset.marker.content ?? "", "utf8");
    }

    for (const entry of readdirSync(stagingDir)) {
      const src = path.join(stagingDir, entry);
      const dst = path.join(targetDir, entry);
      rmSync(dst, { recursive: true, force: true });
      renameSync(src, dst);
    }
  } finally {
    rmSync(stagingDir, { recursive: true, force: true });
  }
}

async function placeFileAsset(asset, cacheFile, destRoot) {
  const targetFile = path.join(destRoot, asset.installTo);
  const targetDir = path.dirname(targetFile);
  mkdirSync(targetDir, { recursive: true });
  const stagingFile = path.join(targetDir, `.staging-${asset.id}-${process.pid}`);
  rmSync(stagingFile, { force: true });

  try {
    const data = readFileSync(cacheFile);
    writeFileSync(stagingFile, data);
    const check = await verifyFile(stagingFile, asset.size, asset.sha256);
    if (!check.ok) {
      throw new Error(`Staged file '${asset.id}' failed verification: ${check.reason}`);
    }
    rmSync(targetFile, { force: true });
    renameSync(stagingFile, targetFile);
  } finally {
    rmSync(stagingFile, { force: true });
  }
}

async function verifyInstalledAsset(asset, destRoot) {
  if (asset.kind === "file") {
    const targetFile = path.join(destRoot, asset.installTo);
    const check = await verifyFile(targetFile, asset.size, asset.sha256);
    if (!check.ok) throw new Error(`Asset '${asset.id}' not valid at ${targetFile}: ${check.reason}`);
    return;
  }
  const targetDir = path.join(destRoot, asset.extractTo);
  if (!existsSync(targetDir) || !statSync(targetDir).isDirectory()) {
    throw new Error(
      `Asset '${asset.id}' directory missing at ${targetDir}. Run 'pnpm native:fetch --group ${asset.group}' first.`,
    );
  }
  if (!Array.isArray(asset.files) && !Array.isArray(asset.requiredPaths) && readdirSync(targetDir).length === 0) {
    throw new Error(
      `Asset '${asset.id}' directory is empty at ${targetDir}. Run 'pnpm native:fetch --group ${asset.group}' first.`,
    );
  }
  if (Array.isArray(asset.files)) {
    for (const fileSpec of asset.files) {
      const check = await verifyFile(path.join(targetDir, fileSpec.name), fileSpec.size, fileSpec.sha256);
      if (!check.ok) throw new Error(`File '${fileSpec.name}' of '${asset.id}' invalid: ${check.reason}`);
    }
  }
  if (Array.isArray(asset.requiredPaths)) {
    for (const rel of asset.requiredPaths) {
      if (!existsSync(path.join(targetDir, rel))) {
        throw new Error(`Asset '${asset.id}' missing required path: ${path.join(targetDir, rel)}`);
      }
    }
  }
}

export async function main(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  const manifest = JSON.parse(readFileSync(opts.manifest, "utf8"));
  if (!manifest || !Array.isArray(manifest.assets)) {
    throw new Error(`Invalid manifest at ${opts.manifest}`);
  }

  const selected =
    opts.groups.length > 0
      ? manifest.assets.filter((a) => opts.groups.includes(a.group) || opts.groups.includes(a.id))
      : manifest.assets.filter((a) => a.required === true);

  if (selected.length === 0) {
    throw new Error(`No matching assets found in ${opts.manifest} for groups: ${opts.groups.join(", ") || "(required)"}`);
  }

  for (const asset of selected) {
    if (!asset.sha256 || !/^[a-f0-9]{64}$/.test(asset.sha256)) {
      throw new Error(`Manifest asset '${asset.id}' has missing or invalid sha256.`);
    }

    if (opts.verifyOnly) {
      await verifyInstalledAsset(asset, opts.destRoot);
      console.log(`[native:fetch] verified ${asset.id}`);
      continue;
    }

    const cacheFile = path.join(opts.cacheDir, asset.id, asset.sha256, asset.filename);
    const cacheCheck = await verifyFile(cacheFile, asset.size, asset.sha256);

    if (cacheCheck.ok) {
      console.log(`[native:fetch] cache hit: ${asset.id} (${asset.filename})`);
    } else {
      if (opts.offline) {
        throw new Error(
          `Offline mode enabled and cached asset '${asset.id}' is ${cacheCheck.reason} at ${cacheFile}. Run 'pnpm native:fetch' online first.`,
        );
      }
      if (existsSync(cacheFile)) rmSync(cacheFile, { force: true });
      console.log(`[native:fetch] downloading ${asset.id} (${asset.filename})...`);
      await downloadToCache(asset, cacheFile, opts.apiBase);
    }

    if (asset.kind === "zip") {
      await placeZipAsset(asset, cacheFile, opts.destRoot);
    } else if (asset.kind === "file") {
      await placeFileAsset(asset, cacheFile, opts.destRoot);
    } else {
      throw new Error(`Unsupported asset kind '${asset.kind}' for '${asset.id}'`);
    }
    console.log(`[native:fetch] ready: ${asset.id}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(`[native:fetch] ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
