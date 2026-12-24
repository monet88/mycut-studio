import crypto from "node:crypto";
import nodeFs from "node:fs";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { UpdateManifestSchema, type UpdateManifest } from "../../shared/contracts";

const MAX_REDIRECTS = 5;
const MAX_MANIFEST_BYTES = 1024 * 1024;
const DEFAULT_DOWNLOAD_TIMEOUT_MS = 30_000;
const REDIRECT_STATUS_CODES = new Set([301, 302, 307, 308]);
const SENSITIVE_HEADERS = new Set([
  "authorization",
  "cookie",
  "proxy-authorization",
  "x-catcut-session",
]);

function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
}

export function isLoopbackHost(hostname: string): boolean {
  const host = normalizeHostname(hostname);
  return host === "127.0.0.1" || host === "localhost" || host === "::1" || host === "::ffff:127.0.0.1";
}

export function readOtaChannel(userDataDir: string, fs: typeof nodeFs = nodeFs): "beta" | "stable" {
  try {
    const channelPath = path.join(userDataDir, "ota-channel.txt");
    if (fs.existsSync(channelPath)) {
      return fs.readFileSync(channelPath, "utf-8").trim().toLowerCase() === "beta" ? "beta" : "stable";
    }
  } catch {
    return "stable";
  }
  return "stable";
}

export interface ResolveUpdateUrlOptions {
  userDataDir: string;
  isPackaged: boolean;
  env?: NodeJS.ProcessEnv;
  fs?: typeof nodeFs;
}

export function resolveUpdateUrl(options: ResolveUpdateUrlOptions): string | null {
  const env = options.env ?? process.env;
  const fsImpl = options.fs ?? nodeFs;
  let raw = env.CATCUT_UPDATE_URL?.trim() || "";
  if (!raw) {
    try {
      const cfgPath = path.join(options.userDataDir, "server_config.json");
      if (fsImpl.existsSync(cfgPath)) {
        const parsedCfg = JSON.parse(fsImpl.readFileSync(cfgPath, "utf-8").replace(/^\uFEFF/, "")) as {
          updateUrl?: unknown;
        };
        if (typeof parsedCfg?.updateUrl === "string") {
          raw = parsedCfg.updateUrl.trim();
        }
      }
    } catch {
      // Ignore missing or malformed server_config.json; default stays offline.
    }
  }
  if (!raw) return null;

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.username || parsed.password) return null;

  const allowedProtocol =
    parsed.protocol === "https:" ||
    (!options.isPackaged && parsed.protocol === "http:" && isLoopbackHost(parsed.hostname));
  if (!allowedProtocol) return null;

  const channel = readOtaChannel(options.userDataDir, fsImpl);
  const manifestFile = channel === "beta" ? "version-beta.json" : "version.json";
  if (/\/version\.json$/i.test(parsed.pathname)) {
    if (channel === "beta") {
      parsed.pathname = parsed.pathname.replace(/\/version\.json$/i, "/version-beta.json");
    }
  } else if (!/\.json$/i.test(parsed.pathname)) {
    parsed.pathname = `${parsed.pathname.replace(/\/+$/, "")}/${manifestFile}`;
  }

  return parsed.toString();
}

export interface DownloadUrlValidatorOptions {
  updateUrl: string | null;
  isPackaged: boolean;
  env?: NodeJS.ProcessEnv;
}

export function createDownloadUrlValidator(
  options: DownloadUrlValidatorOptions,
): (candidateUrl: string) => boolean {
  const env = options.env ?? process.env;
  const localTestMode = !options.isPackaged && env.CATCUT_LOCAL_TEST_UPDATE === "1";
  const trustedOrigins = new Set<string>();
  const trustedHosts = new Set<string>();

  if (options.updateUrl) {
    try {
      const parsed = new URL(options.updateUrl);
      if (
        parsed.protocol === "https:" ||
        (!options.isPackaged && parsed.protocol === "http:" && isLoopbackHost(parsed.hostname))
      ) {
        trustedOrigins.add(parsed.origin.toLowerCase());
      }
    } catch {
      // Ignore malformed updateUrl; trustedOrigins remains empty unless explicitly configured.
    }
  }

  const extraHosts = (env.CATCUT_UPDATE_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  for (const host of extraHosts) {
    trustedHosts.add(normalizeHostname(host));
  }

  if (trustedOrigins.size === 0 && trustedHosts.size === 0 && !localTestMode) {
    return () => false;
  }

  return (candidateUrl: string): boolean => {
    if (!candidateUrl || typeof candidateUrl !== "string") return false;
    let parsed: URL;
    try {
      parsed = new URL(candidateUrl);
    } catch {
      return false;
    }
    if (parsed.username || parsed.password) return false;

    const origin = parsed.origin.toLowerCase();
    const host = normalizeHostname(parsed.hostname);
    const matchesTrusted = trustedOrigins.has(origin) || trustedHosts.has(host);
    if (options.isPackaged) {
      return parsed.protocol === "https:" && matchesTrusted;
    }
    if (parsed.protocol === "https:") {
      return matchesTrusted || (localTestMode && isLoopbackHost(host));
    }
    if (parsed.protocol === "http:") {
      return isLoopbackHost(host) && (matchesTrusted || localTestMode);
    }
    return false;
  };
}

function stripSensitiveHeaders(headers: Record<string, string>): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (!SENSITIVE_HEADERS.has(key.toLowerCase())) {
      next[key] = value;
    }
  }
  return next;
}

function resolveRedirect(
  currentUrl: string,
  location: string,
  headers: Record<string, string>,
  redirectCount: number,
  maxRedirects: number,
  validateUrl?: (url: string) => boolean,
): { nextUrl: string; nextHeaders: Record<string, string> } {
  if (redirectCount >= maxRedirects) {
    throw new Error("Too many redirects");
  }

  const current = new URL(currentUrl);
  const next = new URL(location, currentUrl);
  if (next.protocol !== "http:" && next.protocol !== "https:") {
    throw new Error(`Unsupported redirect protocol: ${next.protocol}`);
  }
  if (current.protocol === "https:" && next.protocol === "http:") {
    throw new Error("Refusing insecure redirect downgrade.");
  }

  const nextUrl = next.toString();
  if (validateUrl && !validateUrl(nextUrl)) {
    throw new Error("Blocked untrusted redirect URL.");
  }

  const nextHeaders = next.origin !== current.origin ? stripSensitiveHeaders(headers) : headers;
  return { nextUrl, nextHeaders };
}

export interface FetchManifestOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxRedirects?: number;
  maxBytes?: number;
  userAgent?: string;
  validateUrl?: (url: string) => boolean;
}

export function fetchManifestJson(
  url: string,
  options: FetchManifestOptions = {},
): Promise<UpdateManifest> {
  const timeoutMs = options.timeoutMs ?? 8000;
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECTS;
  const maxBytes = options.maxBytes ?? MAX_MANIFEST_BYTES;
  const initialHeaders: Record<string, string> = {
    "User-Agent": options.userAgent ?? "CatCut-PC",
    "Cache-Control": "no-cache",
    Pragma: "no-cache",
    ...options.headers,
  };

  return new Promise<UpdateManifest>((resolve, reject) => {
    let settled = false;
    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const request = (currentUrl: string, headers: Record<string, string>, redirectCount: number) => {
      let client: typeof http | typeof https;
      try {
        client = new URL(currentUrl).protocol === "https:" ? https : http;
      } catch (err) {
        fail(err);
        return;
      }

      const req = client.get(currentUrl, { headers, timeout: timeoutMs }, (res) => {
        if (res.statusCode && REDIRECT_STATUS_CODES.has(res.statusCode) && res.headers.location) {
          res.resume();
          try {
            const { nextUrl, nextHeaders } = resolveRedirect(
              currentUrl,
              res.headers.location,
              headers,
              redirectCount,
              maxRedirects,
              options.validateUrl,
            );
            request(nextUrl, nextHeaders, redirectCount + 1);
          } catch (err) {
            fail(err);
          }
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          fail(new Error(`HTTP ${res.statusCode} reading manifest`));
          return;
        }
        const chunks: Buffer[] = [];
        let receivedBytes = 0;
        res.on("data", (chunk: Buffer | string) => {
          const buf = typeof chunk === "string" ? Buffer.from(chunk, "utf8") : chunk;
          receivedBytes += buf.length;
          if (receivedBytes > maxBytes) {
            res.destroy();
            req.destroy();
            fail(new Error(`Manifest response exceeds size limit (${maxBytes} bytes)`));
            return;
          }
          chunks.push(buf);
        });
        res.on("error", fail);
        res.on("end", () => {
          if (settled) return;
          try {
            const body = Buffer.concat(chunks).toString("utf8");
            const parsed = UpdateManifestSchema.parse(JSON.parse(body));
            settled = true;
            resolve(parsed);
          } catch (err) {
            fail(err);
          }
        });
      });

      req.on("error", fail);
      req.on("timeout", () => {
        req.destroy();
        fail(new Error("Request timeout"));
      });
    };

    request(url, initialHeaders, 0);
  });
}

export interface DownloadFileOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxRedirects?: number;
  userAgent?: string;
  validateUrl?: (url: string) => boolean;
  fs?: typeof nodeFs;
}

export function downloadAndHashFile(
  url: string,
  destPath: string,
  expectedSize: number | undefined,
  onProgress: (percent: number, downloadedBytes: number, totalBytes: number) => void,
  options: DownloadFileOptions = {},
): Promise<string> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_DOWNLOAD_TIMEOUT_MS;
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECTS;
  const fsImpl = options.fs ?? nodeFs;
  const initialHeaders: Record<string, string> = {
    "User-Agent": options.userAgent ?? "CatCut-PC",
    ...options.headers,
  };

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    const fail = (err: unknown, writeStream?: nodeFs.WriteStream) => {
      if (settled) return;
      settled = true;
      const unlinkAndReject = () => {
        fsImpl.unlink(destPath, () => {
          reject(err);
        });
      };
      if (writeStream && !writeStream.closed) {
        let unlinked = false;
        const onClosed = () => {
          if (unlinked) return;
          unlinked = true;
          unlinkAndReject();
        };
        writeStream.once("close", onClosed);
        writeStream.destroy();
        if (writeStream.closed) onClosed();
        return;
      }
      unlinkAndReject();
    };

    const request = (currentUrl: string, headers: Record<string, string>, redirectCount: number) => {
      let client: typeof http | typeof https;
      try {
        client = new URL(currentUrl).protocol === "https:" ? https : http;
      } catch (err) {
        fail(err);
        return;
      }

      const req = client.get(currentUrl, { headers, timeout: timeoutMs }, (res) => {
        if (res.statusCode && REDIRECT_STATUS_CODES.has(res.statusCode) && res.headers.location) {
          res.resume();
          try {
            const { nextUrl, nextHeaders } = resolveRedirect(
              currentUrl,
              res.headers.location,
              headers,
              redirectCount,
              maxRedirects,
              options.validateUrl,
            );
            request(nextUrl, nextHeaders, redirectCount + 1);
          } catch (err) {
            fail(err);
          }
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          fail(new Error(`Download failed with HTTP ${res.statusCode}`));
          return;
        }

        const totalBytes = parseInt(String(res.headers["content-length"] || "0"), 10) || expectedSize || 0;
        let downloadedBytes = 0;
        let lastEmit = 0;
        const hash = crypto.createHash("sha256");
        const writeStream = fsImpl.createWriteStream(destPath);

        res.on("data", (chunk: Buffer) => {
          downloadedBytes += chunk.length;
          hash.update(chunk);
          const now = Date.now();
          if (totalBytes > 0 && (now - lastEmit >= 60 || downloadedBytes === totalBytes)) {
            lastEmit = now;
            const percent = Math.min(95, Math.round((downloadedBytes / totalBytes) * 95));
            onProgress(percent, downloadedBytes, totalBytes);
          }
        });
        res.on("error", (err) => fail(err, writeStream));
        res.pipe(writeStream);
        writeStream.on("finish", () => {
          writeStream.close(() => {
            if (settled) return;
            if (expectedSize && expectedSize > 0 && downloadedBytes !== expectedSize) {
              fail(
                new Error(
                  `Downloaded size mismatch. Expected ${expectedSize} bytes, got ${downloadedBytes}.`,
                ),
              );
              return;
            }
            settled = true;
            resolve(hash.digest("hex"));
          });
        });
        writeStream.on("error", (err) => fail(err, writeStream));
      });

      req.on("error", (err) => fail(err));
      req.on("timeout", () => {
        req.destroy();
        fail(new Error("Request timeout"));
      });
    };

    request(url, initialHeaders, 0);
  });
}
