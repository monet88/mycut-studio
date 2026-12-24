import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");
const NATIVE_FETCH = path.join(ROOT, "scripts", "native-fetch.mjs");
const MANIFEST_PATH = path.join(ROOT, "native-assets.manifest.json");

const EXPECTED_FFMPEG_FILES = [
  { name: "ffmpeg.exe", size: 553984, sha256: "1f4dbbd57c4e836d6034e1a60e56f8e1bc0959f528a5e4c521e412c0e395e64a" },
  { name: "ffprobe.exe", size: 267264, sha256: "46a91c59a9d0c865aabe3bf719b5f687edaf677fb596f6cd9f3564aee45a47ef" },
  { name: "avcodec-62.dll", size: 62801920, sha256: "a15045a4ab4bdf4a7ef1a3a4f1d043a552529dd1df183ac9c02693efff58905e" },
  { name: "avdevice-62.dll", size: 153088, sha256: "b56e87ca386431fa6af9dc3c2cb8875fbd1586dc90f41ceecfc008b61914e16e" },
  { name: "avfilter-11.dll", size: 19492864, sha256: "0c639ba5bb8c01f107aec20e17582494ff5f5a87922e139f60a8bd0d7860cf3e" },
  { name: "avformat-62.dll", size: 5187584, sha256: "6884135233145f3b82c92cb2f65b5cdcb2a5cfe84b4d3d4940691eca36b02f71" },
  { name: "avutil-60.dll", size: 2550784, sha256: "fcb5aced8079dbd4c39fb1e99f28dff119a405659c49814886d48e07301ca8a8" },
  { name: "swresample-6.dll", size: 748544, sha256: "0ced764af896ca71a68f52d65b1a850d715eb1c115e6353b8bbd2b003b9cf77f" },
  { name: "swscale-9.dll", size: 2082304, sha256: "6f936d472444378223d9d6af95e16a4dc612dcb32101fa35c77b679089ae3bcd" },
  { name: "FFMPEG-LICENSE.txt", size: 35147, sha256: "8ceb4b9ee5adedde47b31e975c1d90c73ad27b6b165a1dcd80c7c545eb65b903" },
];

function sha256Hex(buf: Buffer | string): string {
  return createHash("sha256").update(buf).digest("hex");
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Build a valid uncompressed (STORE) ZIP buffer in-memory for fast test fixtures. */
function makeZip(entries: Array<{ name: string; data: Buffer }>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const crc = crc32(entry.data);
    const size = entry.data.length;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(size, 18);
    localHeader.writeUInt32LE(size, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    locals.push(localHeader, nameBuf, entry.data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(size, 20);
    centralHeader.writeUInt32LE(size, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centrals.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + size;
  }

  const centralBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...locals, centralBuf, eocd]);
}

function runNativeFetch(
  args: string[],
  envOverrides: Record<string, string> = {},
): Promise<{ status: number | null; stdout: string; stderr: string }> {
  const env = { ...process.env, ...envOverrides };
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [NATIVE_FETCH, ...args], {
      cwd: ROOT,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => {
      stdout += d.toString();
    });
    child.stderr.on("data", (d) => {
      stderr += d.toString();
    });
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

const tempDirs: string[] = [];
const servers: http.Server[] = [];

function makeTempDir(prefix = "catcut-native-test-"): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function startServer(
  handler: (req: http.IncomingMessage, res: http.ServerResponse) => void,
): Promise<{ baseUrl: string; server: http.Server }> {
  const server = http.createServer(handler);
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === "string") throw new Error("Unexpected server address");
  return { baseUrl: `http://127.0.0.1:${addr.port}`, server };
}

afterEach(async () => {
  while (servers.length > 0) {
    const srv = servers.pop();
    if (srv) await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  }
});

describe("native-assets.manifest.json & scripts/native-fetch.mjs", () => {
  it("pins all required/optional groups with non-null sha256 and exact 10 FFmpeg files", () => {
    const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8")) as {
      schema: number;
      assets: Array<{
        id: string;
        group: string;
        required: boolean;
        sha256: string | null;
        size: number;
        files?: Array<{ name: string; size: number; sha256: string; license: string }>;
      }>;
    };

    expect(manifest.schema).toBe(1);
    const groups = new Set(manifest.assets.map((a) => a.group));
    expect(groups).toEqual(
      new Set(["ffmpeg", "python-runtime", "vieneu", "audio8", "whisper", "stt-runtime", "yt-dlp"]),
    );

    for (const asset of manifest.assets) {
      expect(asset.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(asset.size).toBeGreaterThan(0);
    }

    const ffmpeg = manifest.assets.find((a) => a.id === "ffmpeg");
    expect(ffmpeg?.required).toBe(true);
    expect(ffmpeg?.files).toHaveLength(10);
    for (const exp of EXPECTED_FFMPEG_FILES) {
      const found = ffmpeg?.files?.find((f) => f.name === exp.name);
      expect(found).toEqual({ ...exp, license: "GPL-3.0-only" });
    }
  });

  it("downloads, verifies, extracts, and places a zip asset on happy path", async () => {
    const tmp = makeTempDir();
    const cacheDir = path.join(tmp, "cache");
    const destRoot = path.join(tmp, "dest");
    const manifestFile = path.join(tmp, "manifest.json");

    const fileA = Buffer.from("hello-ffmpeg-binary");
    const fileB = Buffer.from("GPL-3.0-only-license");
    const zipBuf = makeZip([
      { name: "tool.exe", data: fileA },
      { name: "LICENSE.txt", data: fileB },
    ]);

    const { baseUrl } = await startServer((req, res) => {
      if (req.url === "/assets/pkg.zip") {
        res.writeHead(200, { "Content-Type": "application/zip", "Content-Length": String(zipBuf.length) });
        res.end(zipBuf);
        return;
      }
      res.writeHead(404).end();
    });

    writeFileSync(
      manifestFile,
      JSON.stringify({
        schema: 1,
        assets: [
          {
            id: "tiny-bin",
            group: "tiny",
            required: true,
            kind: "zip",
            filename: "pkg.zip",
            url: `${baseUrl}/assets/pkg.zip`,
            size: zipBuf.length,
            sha256: sha256Hex(zipBuf),
            extractTo: "native/bin",
            files: [
              { name: "tool.exe", size: fileA.length, sha256: sha256Hex(fileA), license: "GPL-3.0-only" },
              { name: "LICENSE.txt", size: fileB.length, sha256: sha256Hex(fileB), license: "GPL-3.0-only" },
            ],
          },
        ],
      }),
    );

    const res = await runNativeFetch(["--manifest", manifestFile, "--cache-dir", cacheDir, "--dest-root", destRoot]);
    expect(res.status).toBe(0);
    expect(readFileSync(path.join(destRoot, "native", "bin", "tool.exe"))).toEqual(fileA);
    expect(readFileSync(path.join(destRoot, "native", "bin", "LICENSE.txt"))).toEqual(fileB);
  });

  it("reuses valid cache with 0 HTTP hits on repeat run and under --offline", async () => {
    const tmp = makeTempDir();
    const cacheDir = path.join(tmp, "cache");
    const destRoot = path.join(tmp, "dest");
    const manifestFile = path.join(tmp, "manifest.json");

    const fileA = Buffer.from("cached-payload");
    const zipBuf = makeZip([{ name: "tool.exe", data: fileA }]);
    let hits = 0;

    const { baseUrl } = await startServer((req, res) => {
      hits++;
      if (req.url === "/assets/pkg.zip") {
        res.writeHead(200, { "Content-Length": String(zipBuf.length) });
        res.end(zipBuf);
        return;
      }
      res.writeHead(404).end();
    });

    writeFileSync(
      manifestFile,
      JSON.stringify({
        schema: 1,
        assets: [
          {
            id: "tiny-bin",
            group: "tiny",
            required: true,
            kind: "zip",
            filename: "pkg.zip",
            url: `${baseUrl}/assets/pkg.zip`,
            size: zipBuf.length,
            sha256: sha256Hex(zipBuf),
            extractTo: "native/bin",
            files: [{ name: "tool.exe", size: fileA.length, sha256: sha256Hex(fileA), license: "MIT" }],
          },
        ],
      }),
    );

    const first = await runNativeFetch(["--manifest", manifestFile, "--cache-dir", cacheDir, "--dest-root", destRoot]);
    expect(first.status).toBe(0);
    expect(hits).toBe(1);

    rmSync(path.join(destRoot, "native"), { recursive: true, force: true });
    const second = await runNativeFetch(["--manifest", manifestFile, "--cache-dir", cacheDir, "--dest-root", destRoot]);
    expect(second.status).toBe(0);
    expect(hits).toBe(1);

    rmSync(path.join(destRoot, "native"), { recursive: true, force: true });
    const offline = await runNativeFetch([
      "--manifest",
      manifestFile,
      "--cache-dir",
      cacheDir,
      "--dest-root",
      destRoot,
      "--offline",
    ]);
    expect(offline.status).toBe(0);
    expect(hits).toBe(1);
    expect(readFileSync(path.join(destRoot, "native", "bin", "tool.exe"))).toEqual(fileA);
  });

  it("fails on wrong size and leaves destination untouched", async () => {
    const tmp = makeTempDir();
    const cacheDir = path.join(tmp, "cache");
    const destRoot = path.join(tmp, "dest");
    const manifestFile = path.join(tmp, "manifest.json");

    const payload = Buffer.from("short");
    const { baseUrl } = await startServer((_req, res) => {
      res.writeHead(200, { "Content-Length": String(payload.length) });
      res.end(payload);
    });

    writeFileSync(
      manifestFile,
      JSON.stringify({
        schema: 1,
        assets: [
          {
            id: "bad-size",
            group: "bad",
            required: true,
            kind: "file",
            filename: "tool.bin",
            url: `${baseUrl}/tool.bin`,
            size: payload.length + 10,
            sha256: sha256Hex(payload),
            installTo: "native/bin/tool.bin",
          },
        ],
      }),
    );

    const res = await runNativeFetch(["--manifest", manifestFile, "--cache-dir", cacheDir, "--dest-root", destRoot]);
    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain("Size mismatch");
    expect(existsSync(path.join(destRoot, "native", "bin", "tool.bin"))).toBe(false);
  });

  it("fails on wrong SHA-256 and leaves destination untouched", async () => {
    const tmp = makeTempDir();
    const cacheDir = path.join(tmp, "cache");
    const destRoot = path.join(tmp, "dest");
    const manifestFile = path.join(tmp, "manifest.json");

    const payload = Buffer.from("corrupted-bytes");
    const { baseUrl } = await startServer((_req, res) => {
      res.writeHead(200, { "Content-Length": String(payload.length) });
      res.end(payload);
    });

    writeFileSync(
      manifestFile,
      JSON.stringify({
        schema: 1,
        assets: [
          {
            id: "bad-hash",
            group: "bad",
            required: true,
            kind: "file",
            filename: "tool.bin",
            url: `${baseUrl}/tool.bin`,
            size: payload.length,
            sha256: "0".repeat(64),
            installTo: "native/bin/tool.bin",
          },
        ],
      }),
    );

    const res = await runNativeFetch(["--manifest", manifestFile, "--cache-dir", cacheDir, "--dest-root", destRoot]);
    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain("SHA-256 mismatch");
    expect(existsSync(path.join(destRoot, "native", "bin", "tool.bin"))).toBe(false);
  });

  it("fails with actionable error on missing asset / 404", async () => {
    const tmp = makeTempDir();
    const cacheDir = path.join(tmp, "cache");
    const destRoot = path.join(tmp, "dest");
    const manifestFile = path.join(tmp, "manifest.json");

    const { baseUrl } = await startServer((_req, res) => {
      res.writeHead(404).end("Not Found");
    });

    writeFileSync(
      manifestFile,
      JSON.stringify({
        schema: 1,
        assets: [
          {
            id: "missing-asset",
            group: "missing",
            required: true,
            kind: "file",
            filename: "missing.bin",
            url: `${baseUrl}/missing.bin`,
            size: 10,
            sha256: "a".repeat(64),
            installTo: "native/bin/missing.bin",
          },
        ],
      }),
    );

    const res = await runNativeFetch(["--manifest", manifestFile, "--cache-dir", cacheDir, "--dest-root", destRoot]);
    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain("404");
    expect(res.stderr).toContain("missing-asset");
  });

  it("enforces private-release token auth (401 without valid token, 200 with GH_TOKEN, strips auth on cross-origin redirect)", async () => {
    const tmp = makeTempDir();
    const cacheDir = path.join(tmp, "cache");
    const destRoot = path.join(tmp, "dest");
    const manifestFile = path.join(tmp, "manifest.json");

    const fileA = Buffer.from("private-ffmpeg");
    const zipBuf = makeZip([{ name: "ffmpeg.exe", data: fileA }]);
    let cdnSawAuth = false;

    const cdn = await startServer((req, res) => {
      if (req.headers.authorization) cdnSawAuth = true;
      res.writeHead(200, { "Content-Length": String(zipBuf.length) });
      res.end(zipBuf);
    });

    const ghApi = await startServer((req, res) => {
      const auth = req.headers.authorization;
      if (auth !== "Bearer test-secret-token") {
        res.writeHead(401, { "Content-Type": "application/json" }).end(JSON.stringify({ message: "Bad credentials" }));
        return;
      }
      if (req.url === "/repos/monet88/mycut-studio/releases/tags/native-assets-v1") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            assets: [{ name: "native-win64-v1.zip", url: `${ghApi.baseUrl}/repos/monet88/mycut-studio/releases/assets/1` }],
          }),
        );
        return;
      }
      if (req.url === "/repos/monet88/mycut-studio/releases/assets/1") {
        res.writeHead(302, { Location: `${cdn.baseUrl}/blob/native-win64-v1.zip` }).end();
        return;
      }
      res.writeHead(404).end();
    });

    writeFileSync(
      manifestFile,
      JSON.stringify({
        schema: 1,
        assets: [
          {
            id: "ffmpeg",
            group: "ffmpeg",
            required: true,
            kind: "zip",
            filename: "native-win64-v1.zip",
            githubRelease: {
              owner: "monet88",
              repo: "mycut-studio",
              tag: "native-assets-v1",
              asset: "native-win64-v1.zip",
            },
            size: zipBuf.length,
            sha256: sha256Hex(zipBuf),
            extractTo: "native/bin",
            files: [{ name: "ffmpeg.exe", size: fileA.length, sha256: sha256Hex(fileA), license: "GPL-3.0-only" }],
          },
        ],
      }),
    );

    const unauth = await runNativeFetch(
      ["--manifest", manifestFile, "--cache-dir", cacheDir, "--dest-root", destRoot, "--api-base", ghApi.baseUrl],
      { GH_TOKEN: "wrong-token", GITHUB_TOKEN: "" },
    );
    expect(unauth.status).not.toBe(0);
    expect(unauth.stderr).toContain("401");

    const authed = await runNativeFetch(
      ["--manifest", manifestFile, "--cache-dir", cacheDir, "--dest-root", destRoot, "--api-base", ghApi.baseUrl],
      { GH_TOKEN: "test-secret-token", GITHUB_TOKEN: "" },
    );
    expect(authed.status).toBe(0);
    expect(cdnSawAuth).toBe(false);
    expect(readFileSync(path.join(destRoot, "native", "bin", "ffmpeg.exe"))).toEqual(fileA);
  });

  it("downloads public GitHub Release assets without GH_TOKEN/GITHUB_TOKEN", async () => {
    const tmp = makeTempDir();
    const cacheDir = path.join(tmp, "cache");
    const destRoot = path.join(tmp, "dest");
    const manifestFile = path.join(tmp, "manifest.json");
    const payload = Buffer.from("public-release-ffmpeg");
    const zipBuf = makeZip([{ name: "ffmpeg.exe", data: payload }]);
    let sawAuthHeader = false;

    const publicApi = await startServer((req, res) => {
      if (req.headers.authorization) sawAuthHeader = true;
      if (req.url === "/repos/monet88/mycut-studio/releases/tags/native-assets-v1") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            assets: [{ name: "native-win64-v1.zip", browser_download_url: `${publicApi.baseUrl}/download/native-win64-v1.zip` }],
          }),
        );
        return;
      }
      if (req.url === "/download/native-win64-v1.zip") {
        res.writeHead(200, { "Content-Length": String(zipBuf.length) }).end(zipBuf);
        return;
      }
      res.writeHead(404).end();
    });

    writeFileSync(
      manifestFile,
      JSON.stringify({
        schema: 1,
        assets: [
          {
            id: "ffmpeg",
            group: "ffmpeg",
            required: true,
            kind: "zip",
            filename: "native-win64-v1.zip",
            githubRelease: {
              owner: "monet88",
              repo: "mycut-studio",
              tag: "native-assets-v1",
              asset: "native-win64-v1.zip",
            },
            size: zipBuf.length,
            sha256: sha256Hex(zipBuf),
            extractTo: "native/bin",
            files: [{ name: "ffmpeg.exe", size: payload.length, sha256: sha256Hex(payload), license: "GPL-3.0-only" }],
          },
        ],
      }),
    );

    const anon = await runNativeFetch(
      ["--manifest", manifestFile, "--cache-dir", cacheDir, "--dest-root", destRoot, "--api-base", publicApi.baseUrl],
      { GH_TOKEN: "", GITHUB_TOKEN: "" },
    );
    expect(anon.status).toBe(0);
    expect(sawAuthHeader).toBe(false);
    expect(readFileSync(path.join(destRoot, "native", "bin", "ffmpeg.exe"))).toEqual(payload);
  });

  it("fails --verify-only when a zip asset without files[] (like audio8) is missing or empty, and passes when populated", async () => {
    const tmp = makeTempDir();
    const cacheDir = path.join(tmp, "cache");
    const destRoot = path.join(tmp, "dest");

    const missingRes = await runNativeFetch([
      "--group",
      "audio8",
      "--verify-only",
      "--cache-dir",
      cacheDir,
      "--dest-root",
      destRoot,
    ]);
    expect(missingRes.status).not.toBe(0);
    expect(missingRes.stderr).toContain("audio8");
    expect(missingRes.stderr).toContain("missing");

    const audio8Dir = path.join(destRoot, "native", "models", "audio8-tts-0.6b-int4");
    mkdirSync(audio8Dir, { recursive: true });
    const emptyRes = await runNativeFetch([
      "--group",
      "audio8",
      "--verify-only",
      "--cache-dir",
      cacheDir,
      "--dest-root",
      destRoot,
    ]);
    expect(emptyRes.status).not.toBe(0);
    expect(emptyRes.stderr).toContain("empty");

    writeFileSync(path.join(audio8Dir, "model.bin"), "ok");
    const okRes = await runNativeFetch([
      "--group",
      "audio8",
      "--verify-only",
      "--cache-dir",
      cacheDir,
      "--dest-root",
      destRoot,
    ]);
    expect(okRes.status).toBe(0);
    expect(okRes.stdout).toContain("verified audio8");
  });
});
