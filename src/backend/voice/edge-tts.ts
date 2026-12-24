import crypto from "node:crypto";
import nodeFs from "node:fs";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import type { SpawnOptions } from "node:child_process";
import type { RuntimeService } from "../platform/runtime";
import { createCancelledError, spawnWithAbort } from "../platform/stt-runner";

const TRUSTED_CLIENT_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const EDGE_WS_URL = `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}`;
const SEC_MS_GEC_VERSION = "2-143.0.3650.75";
const WIN_EPOCH_OFFSET_SEC = 11_644_473_600;

const EDGE_HEADERS: Record<string, string> = {
  Pragma: "no-cache",
  "Cache-Control": "no-cache",
  Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0",
  "Accept-Encoding": "gzip, deflate, br, zstd",
  "Accept-Language": "en-US,en;q=0.9",
};

const VOICE_REMAP: Record<string, string> = {
  "en-GB-SoniaNeural": "en-GB-HollieNeural",
  "en-GB-RyanNeural": "en-GB-OliverNeural",
  "en-GB-LibbyNeural": "en-GB-HollieNeural",
  "fr-FR-DeniseNeural": "fr-FR-YvetteNeural",
  "fr-FR-HenriNeural": "fr-FR-YvesNeural",
  "it-IT-ElsaNeural": "it-IT-IsabellaNeural",
};

let clockSkewSeconds = 0;

export function escapeSsmlText(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if ((code >= 0 && code <= 8) || code === 11 || code === 12 || (code >= 14 && code <= 31)) {
      out += " ";
    } else {
      out += raw[i];
    }
  }
  return out
    .trim()
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function chunkEdgeText(text: string, maxBytes = 2400): string[] {
  const chunks: string[] = [];
  let remaining = text.trim();
  while (remaining.length > 0) {
    if (Buffer.byteLength(remaining, "utf8") <= maxBytes) {
      chunks.push(remaining);
      break;
    }
    let idx = remaining.length;
    while (idx > 1 && Buffer.byteLength(remaining.slice(0, idx), "utf8") > maxBytes) {
      idx = Math.floor(idx * 0.85);
    }
    while (idx < remaining.length && Buffer.byteLength(remaining.slice(0, idx + 1), "utf8") <= maxBytes) {
      idx += 1;
    }
    const slice = remaining.slice(0, idx);
    const punct = Math.max(
      slice.lastIndexOf("\n"),
      slice.lastIndexOf(". "),
      slice.lastIndexOf("! "),
      slice.lastIndexOf("? "),
      slice.lastIndexOf("; "),
      slice.lastIndexOf(", "),
      slice.lastIndexOf("\u3002"),
      slice.lastIndexOf("\uFF01"),
      slice.lastIndexOf("\uFF1F"),
      slice.lastIndexOf("\uFF1B"),
      slice.lastIndexOf("\uFF0C"),
    );
    let splitAt: number;
    if (punct > Math.floor(idx * 0.35)) {
      splitAt = punct + 1;
    } else {
      const space = slice.lastIndexOf(" ");
      splitAt = space > Math.floor(idx * 0.25) ? space : idx;
    }
    const amp = remaining.lastIndexOf("&", splitAt);
    if (amp !== -1) {
      const semi = remaining.indexOf(";", amp);
      if (semi !== -1 && semi >= splitAt && semi - amp <= 8) {
        splitAt = amp > 0 ? amp : semi + 1;
      }
    }
    const piece = remaining.slice(0, splitAt).trim();
    if (piece) chunks.push(piece);
    remaining = remaining.slice(splitAt).trim();
  }
  return chunks;
}

export function formatEdgeVoiceName(rawVoice?: string): string {
  const trimmed = String(rawVoice || "vi-VN-HoaiMyNeural").trim();
  const mapped = VOICE_REMAP[trimmed] || trimmed;
  if (/^Microsoft Server Speech Text to Speech Voice \(.+,.+\)$/.test(mapped)) {
    return mapped;
  }
  const match = /^([a-z]{2,})-([A-Z]{2,})-(.+Neural)$/.exec(mapped);
  if (match) {
    const lang = match[1]!;
    let region = match[2]!;
    let name = match[3]!;
    const dashIdx = name.indexOf("-");
    if (dashIdx !== -1) {
      region = `${region}-${name.slice(0, dashIdx)}`;
      name = name.slice(dashIdx + 1);
    }
    return `Microsoft Server Speech Text to Speech Voice (${lang}-${region}, ${name})`;
  }
  return mapped;
}

function clampRate(raw?: string): string {
  const num = Number.parseFloat(String(raw || "+0%").replace(/[^\d.+-]/g, ""));
  if (!Number.isFinite(num)) return "+0%";
  const clamped = Math.max(-90, Math.min(200, Math.round(num)));
  return `${clamped >= 0 ? "+" : ""}${clamped}%`;
}

function clampPitch(raw?: string): string {
  const num = Number.parseFloat(String(raw || "+0Hz").replace(/[^\d.+-]/g, ""));
  if (!Number.isFinite(num)) return "+0Hz";
  const clamped = Math.max(-100, Math.min(100, Math.round(num)));
  return `${clamped >= 0 ? "+" : ""}${clamped}Hz`;
}

function clampVolume(raw?: string): string {
  const num = Number.parseFloat(String(raw || "+0%").replace(/[^\d.+-]/g, ""));
  if (!Number.isFinite(num)) return "+0%";
  const clamped = Math.max(-100, Math.min(100, Math.round(num)));
  return `${clamped >= 0 ? "+" : ""}${clamped}%`;
}

function computeSecMsGec(unixSeconds?: number): string {
  let ticks = (unixSeconds !== undefined ? unixSeconds : Date.now() / 1_000 + clockSkewSeconds) + WIN_EPOCH_OFFSET_SEC;
  ticks -= ticks % 300;
  const fileTime = Math.round(ticks * 1e7);
  const hash = crypto
    .createHash("sha256")
    .update(`${fileTime}${TRUSTED_CLIENT_TOKEN}`, "ascii")
    .digest("hex")
    .toUpperCase();
  return hash;
}

function formatEdgeTimestamp(): string {
  const date = new Date(Date.now() + clockSkewSeconds * 1_000);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${days[date.getUTCDay()]} ${months[date.getUTCMonth()]} ${pad(date.getUTCDate())} ${date.getUTCFullYear()} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())} GMT+0000 (Coordinated Universal Time)`;
}

async function syncClockSkew(fetchFn: typeof globalThis.fetch): Promise<void> {
  for (const url of ["https://speech.platform.bing.com/", "https://www.bing.com/"]) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4_000);
      timer.unref?.();
      const res = await fetchFn(url, { method: "HEAD", signal: controller.signal });
      clearTimeout(timer);
      const dateHeader = res.headers.get("date");
      if (dateHeader) {
        const parsedMs = Date.parse(dateHeader);
        if (Number.isFinite(parsedMs)) {
          const localMs = Date.now() + clockSkewSeconds * 1_000;
          clockSkewSeconds += (parsedMs - localMs) / 1_000;
          return;
        }
      }
    } catch {
      // Try next endpoint.
    }
  }
}

function buildWsFrame(opcode: number, payload: Buffer): Buffer {
  const mask = crypto.randomBytes(4);
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.alloc(6);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | len;
    mask.copy(header, 2);
  } else if (len < 65536) {
    header = Buffer.alloc(8);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 126;
    header.writeUInt16BE(len, 2);
    mask.copy(header, 4);
  } else {
    header = Buffer.alloc(14);
    header[0] = 0x80 | opcode;
    header[1] = 0x80 | 127;
    header.writeBigUInt64BE(BigInt(len), 2);
    mask.copy(header, 10);
  }
  const masked = Buffer.allocUnsafe(len);
  for (let i = 0; i < len; i += 1) {
    masked[i] = payload[i]! ^ mask[i % 4]!;
  }
  return Buffer.concat([header, masked]);
}

function runEdgeWsRequest(
  ssmlText: string,
  voice: string,
  rate: string,
  pitch: string,
  volume: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createCancelledError("TTS cancelled"));
      return;
    }

    const connId = crypto.randomBytes(16).toString("hex");
    const reqId = crypto.randomBytes(16).toString("hex");
    const muid = crypto.randomBytes(16).toString("hex").toUpperCase();
    const url = new URL(
      `${EDGE_WS_URL}&ConnectionId=${connId}&Sec-MS-GEC=${computeSecMsGec()}&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}`,
    );

    const wsKey = crypto.randomBytes(16).toString("base64");
    const audioChunks: Buffer[] = [];
    let settled = false;
    let socketRef: import("node:net").Socket | null = null;
    let rxBuffer = Buffer.alloc(0);

    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    };

    const finishSuccess = () => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        socketRef?.end(buildWsFrame(0x8, Buffer.alloc(0)));
      } catch {
        socketRef?.destroy();
      }
      resolve(Buffer.concat(audioChunks));
    };

    const finishError = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      socketRef?.destroy();
      reject(err);
    };

    const onAbort = () => {
      finishError(createCancelledError("TTS cancelled"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    const timer = setTimeout(() => {
      finishError(new Error(`EdgeTTS WebSocket timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    timer.unref?.();

    const req = https.request({
      hostname: url.hostname,
      port: 443,
      path: `${url.pathname}${url.search}`,
      method: "GET",
      headers: {
        ...EDGE_HEADERS,
        Cookie: `muid=${muid};`,
        Connection: "Upgrade",
        Upgrade: "websocket",
        "Sec-WebSocket-Key": wsKey,
        "Sec-WebSocket-Version": "13",
      },
      timeout: Math.min(timeoutMs, 15_000),
    });

    req.on("response", (res) => {
      const dateHeader = res.headers.date;
      if (res.statusCode === 403 && typeof dateHeader === "string") {
        const parsedMs = Date.parse(dateHeader);
        if (Number.isFinite(parsedMs)) {
          const localMs = Date.now() + clockSkewSeconds * 1_000;
          clockSkewSeconds += (parsedMs - localMs) / 1_000;
        }
      }
      res.resume();
      finishError(new Error(`EdgeTTS HTTP ${res.statusCode || "error"} during WebSocket handshake`));
    });

    req.on("upgrade", (_res, socket, head) => {
      socketRef = socket;
      if (head.length > 0) rxBuffer = Buffer.concat([rxBuffer, head]);

      const ts = formatEdgeTimestamp();
      const configMsg =
        `X-Timestamp:${ts}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
        `{"context":{"synthesis":{"audio":{"metadataoptions":{"sentenceBoundaryEnabled":"true","wordBoundaryEnabled":"false"},"outputFormat":"audio-24khz-48kbitrate-mono-mp3"}}}}\r\n`;
      const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-US'><voice name='${formatEdgeVoiceName(voice)}'><prosody pitch='${clampPitch(pitch)}' rate='${clampRate(rate)}' volume='${clampVolume(volume)}'>${ssmlText}</prosody></voice></speak>`;
      const ssmlMsg = `X-RequestId:${reqId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${ts}Z\r\nPath:ssml\r\n\r\n${ssml}`;

      socket.write(buildWsFrame(0x1, Buffer.from(configMsg, "utf8")));
      socket.write(buildWsFrame(0x1, Buffer.from(ssmlMsg, "utf8")));

      const processFrames = () => {
        while (rxBuffer.length >= 2) {
          const byte1 = rxBuffer[0]!;
          const byte2 = rxBuffer[1]!;
          const opcode = byte1 & 0x0f;
          const masked = (byte2 & 0x80) !== 0;
          let payloadLen = byte2 & 0x7f;
          let offset = 2;

          if (payloadLen === 126) {
            if (rxBuffer.length < 4) return;
            payloadLen = rxBuffer.readUInt16BE(2);
            offset = 4;
          } else if (payloadLen === 127) {
            if (rxBuffer.length < 10) return;
            payloadLen = Number(rxBuffer.readBigUInt64BE(2));
            offset = 10;
          }
          if (masked) offset += 4;
          if (rxBuffer.length < offset + payloadLen) return;

          let payload = rxBuffer.subarray(offset, offset + payloadLen);
          if (masked) {
            const maskKey = rxBuffer.subarray(offset - 4, offset);
            const unmasked = Buffer.allocUnsafe(payloadLen);
            for (let i = 0; i < payloadLen; i += 1) {
              unmasked[i] = payload[i]! ^ maskKey[i % 4]!;
            }
            payload = unmasked;
          }
          rxBuffer = rxBuffer.subarray(offset + payloadLen);

          if (opcode === 0x8) {
            if (audioChunks.length > 0) {
              finishSuccess();
            } else {
              const closeCode = payload.length >= 2 ? payload.readUInt16BE(0) : 1006;
              finishError(new Error(`EdgeTTS WebSocket closed before audio completed [code=${closeCode}]`));
            }
            return;
          }
          if (opcode === 0x9) {
            socket.write(buildWsFrame(0xa, payload));
            continue;
          }
          if (opcode === 0x2) {
            if (payload.length >= 2) {
              const hdrLen = payload.readUInt16BE(0);
              const hdr = payload.subarray(2, 2 + hdrLen).toString("utf8");
              if (hdr.includes("Path:audio")) {
                const chunk = payload.subarray(2 + hdrLen);
                if (chunk.length > 0) audioChunks.push(chunk);
              }
            }
          } else if (opcode === 0x1) {
            const textMsg = payload.toString("utf8");
            if (textMsg.includes("Path:turn.end")) {
              finishSuccess();
              return;
            }
          }
        }
      };

      socket.on("data", (chunk: Buffer) => {
        rxBuffer = Buffer.concat([rxBuffer, chunk]);
        processFrames();
      });
      socket.on("error", (err: Error) => finishError(err));
      socket.on("close", () => {
        if (!settled) {
          if (audioChunks.length > 0) finishSuccess();
          else finishError(new Error("EdgeTTS WebSocket closed before audio completed [code=1006]"));
        }
      });
    });

    req.on("error", (err) => finishError(err));
    req.on("timeout", () => finishError(new Error(`EdgeTTS WebSocket handshake timed out`)));
    req.end();
  });
}

export interface EdgeTtsSynthesizeOptions {
  text: string;
  voice?: string;
  rate?: string;
  pitch?: string;
  volume?: string;
  outputPath: string;
  timeoutMs?: number;
  maxRetries?: number;
  signal?: AbortSignal;
  fs?: typeof nodeFs;
  fetch?: typeof globalThis.fetch;
}

export async function synthesizeEdgeTts(opts: EdgeTtsSynthesizeOptions): Promise<void> {
  const fsImpl = opts.fs ?? nodeFs;
  const fetchFn = opts.fetch ?? globalThis.fetch;
  const voice = opts.voice || "vi-VN-HoaiMyNeural";
  const rate = opts.rate || "+0%";
  const pitch = opts.pitch || "+0Hz";
  const volume = opts.volume || "+0%";
  const timeoutMs = opts.timeoutMs ?? 18_000;
  const maxRetries = opts.maxRetries ?? 5;
  const escaped = escapeSsmlText(opts.text || "");
  if (!escaped) {
    throw new Error("Empty text provided for EdgeTTS synthesis.");
  }

  const chunks = chunkEdgeText(escaped, 260);
  const buffers: Buffer[] = [];

  for (const chunk of chunks) {
    let lastErr: Error | null = null;
    let audio: Buffer | null = null;
    let activePitch = pitch;

    for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
      try {
        const res = await runEdgeWsRequest(chunk, voice, rate, activePitch, volume, timeoutMs, opts.signal);
        if (res.length > 0) {
          audio = res;
          break;
        }
        lastErr = new Error("EdgeTTS returned empty audio buffer.");
      } catch (err) {
        if ((err as { isCancelled?: boolean })?.isCancelled || opts.signal?.aborted) {
          throw err;
        }
        lastErr = err instanceof Error ? err : new Error(String(err));
        if (attempt < maxRetries) {
          if (activePitch !== "+0Hz" && lastErr.message.includes("code=1006")) {
            activePitch = "+0Hz";
          }
          if (attempt === 1) {
            await syncClockSkew(fetchFn);
          }
          const jitter = Math.floor(Math.random() * 250);
          await new Promise((r) => setTimeout(r, Math.min(2500, 350 * attempt + jitter)));
        }
      }
    }

    if (!audio || audio.length === 0) {
      throw lastErr || new Error("EdgeTTS synthesis failed.");
    }
    buffers.push(audio);
  }

  fsImpl.mkdirSync(path.dirname(opts.outputPath), { recursive: true });
  fsImpl.writeFileSync(opts.outputPath, Buffer.concat(buffers));
}

export interface EdgeBatchSentence {
  id: string;
  text: string;
  isSilence?: boolean;
  duration?: number;
  gapAfterMs?: number;
  rawPath: string;
  partPath: string;
}

export interface EdgeBatchSynthesizeOptions {
  voice: string;
  rate: string;
  pitch: string;
  gapMs: number;
  silenceFile?: string;
  concatListPath?: string;
  outputAudioPath: string;
  sentences: EdgeBatchSentence[];
  runtime: Pick<RuntimeService, "getFFmpegBin" | "getFFprobeBin" | "getSpawnEnv">;
  fs?: typeof nodeFs;
  fetch?: typeof globalThis.fetch;
  spawnFn?: (bin: string, args: readonly string[], opts: SpawnOptions) => import("node:child_process").ChildProcess;
}

function codecArgsForFile(filePath: string): string[] {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".wav") return ["-c:a", "pcm_s16le"];
  if (ext === ".mp3") return ["-c:a", "libmp3lame", "-b:a", "192k"];
  return [];
}

async function probeDurationFallback(
  filePath: string,
  runtime: Pick<RuntimeService, "getFFprobeBin" | "getSpawnEnv">,
  signal?: AbortSignal,
): Promise<number> {
  try {
    const res = await spawnWithAbort(
      runtime.getFFprobeBin(),
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", filePath],
      { env: runtime.getSpawnEnv(), timeoutMs: 15_000, signal },
    );
    const parsed = Number.parseFloat(res.stdout.trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 2;
  } catch {
    return 2;
  }
}

async function generateSilenceFile(
  outPath: string,
  durationSec: number,
  runtime: Pick<RuntimeService, "getFFmpegBin" | "getSpawnEnv">,
  signal?: AbortSignal,
): Promise<void> {
  await spawnWithAbort(
    runtime.getFFmpegBin(),
    [
      "-v",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "anullsrc=r=24000:cl=mono",
      "-t",
      String(Math.max(0.04, durationSec)),
      ...codecArgsForFile(outPath),
      outPath,
    ],
    { env: runtime.getSpawnEnv(), timeoutMs: 30_000, signal },
  );
}

export async function synthesizeEdgeTtsBatch(
  opts: EdgeBatchSynthesizeOptions,
  signal?: AbortSignal,
): Promise<void> {
  const fsImpl = opts.fs ?? nodeFs;
  const sentences = opts.sentences;
  if (sentences.length === 0) {
    throw new Error("No sentences provided for EdgeTTS batch synthesis.");
  }

  const synthResults: Array<{ id: string; isSilence: boolean; duration: number; rawPath: string; success: boolean }> = [];
  for (let i = 0; i < sentences.length; i += 1) {
    const sent = sentences[i]!;
    if (i > 0 && !sent.isSilence) {
      await new Promise((r) => setTimeout(r, 140));
    }
    if (sent.isSilence) {
      synthResults.push({
        id: sent.id,
        isSilence: true,
        duration: Math.max(0.04, Number(sent.duration ?? 0.3)),
        rawPath: sent.rawPath,
        success: true,
      });
      continue;
    }
    const text = sent.text.trim();
    if (!text) {
      synthResults.push({ id: sent.id, isSilence: false, duration: 0, rawPath: sent.rawPath, success: false });
      continue;
    }
    try {
      await synthesizeEdgeTts({
        text,
        voice: opts.voice,
        rate: opts.rate,
        pitch: opts.pitch,
        outputPath: sent.rawPath,
        timeoutMs: 16_000,
        maxRetries: 5,
        signal,
        fs: fsImpl,
        fetch: opts.fetch,
      });
      const ok = fsImpl.existsSync(sent.rawPath) && fsImpl.statSync(sent.rawPath).size > 200;
      synthResults.push({ id: sent.id, isSilence: false, duration: 0, rawPath: sent.rawPath, success: ok });
    } catch (err) {
      if ((err as { isCancelled?: boolean })?.isCancelled || signal?.aborted) throw err;
      synthResults.push({ id: sent.id, isSilence: false, duration: 0, rawPath: sent.rawPath, success: false });
    }
  }

  const gaps = sentences.map((s) =>
    s.gapAfterMs !== undefined && Number.isFinite(Number(s.gapAfterMs)) ? Number(s.gapAfterMs) : opts.gapMs,
  );
  let failedCount = 0;
  const partFiles: string[] = [];

  for (let i = 0; i < sentences.length; i += 1) {
    const sent = sentences[i]!;
    const res = synthResults[i]!;
    partFiles.push(sent.partPath);
    if (res.isSilence) {
      await generateSilenceFile(sent.partPath, res.duration, opts.runtime, signal);
    } else if (res.success && fsImpl.existsSync(res.rawPath)) {
      const trimStart = (i > 0 ? gaps[i - 1]! : opts.gapMs) >= 0;
      const trimEnd = gaps[i]! >= 0;
      const filters: string[] = [];
      if (trimStart) {
        filters.push("silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.015", "afade=t=in:ss=0:d=0.008");
      }
      if (trimEnd) {
        filters.push(
          "areverse",
          "silenceremove=start_periods=1:start_threshold=-48dB:start_silence=0.030",
          "afade=t=in:ss=0:d=0.020",
          "areverse",
        );
      }
      const args = ["-v", "error", "-y", "-i", res.rawPath];
      if (filters.length > 0) args.push("-af", filters.join(","));
      args.push(...codecArgsForFile(sent.partPath), sent.partPath);
      try {
        await spawnWithAbort(opts.runtime.getFFmpegBin(), args, {
          env: opts.runtime.getSpawnEnv(),
          timeoutMs: 60_000,
          signal,
        });
      } catch (err) {
        if ((err as { isCancelled?: boolean })?.isCancelled || signal?.aborted) throw err;
        if (fsImpl.existsSync(res.rawPath) && !fsImpl.existsSync(sent.partPath)) {
          fsImpl.copyFileSync(res.rawPath, sent.partPath);
        }
      } finally {
        if (fsImpl.existsSync(res.rawPath)) {
          try {
            fsImpl.unlinkSync(res.rawPath);
          } catch {
            // Ignore raw cleanup failure.
          }
        }
      }
    } else {
      failedCount += 1;
      await generateSilenceFile(sent.partPath, 2, opts.runtime, signal);
    }
  }

  if (failedCount / sentences.length > 0.1) {
    throw new Error(
      `Máy chủ giọng đọc miễn phí Microsoft Edge đang quá tải tạm thời (${failedCount}/${sentences.length} câu bị ngắt kết nối). Vui lòng thử lại sau vài giây hoặc chuyển sang giọng Offline (VieNeu / Audio8).`,
    );
  }

  const singleGap = partFiles.length === 1 ? gaps[0]! : -1;
  if (partFiles.length === 1 && singleGap <= 20) {
    const partExt = path.extname(partFiles[0]!).toLowerCase();
    const outExt = path.extname(opts.outputAudioPath).toLowerCase();
    if (partExt === outExt) {
      fsImpl.copyFileSync(partFiles[0]!, opts.outputAudioPath);
    } else {
      await spawnWithAbort(
        opts.runtime.getFFmpegBin(),
        ["-v", "error", "-y", "-i", partFiles[0]!, ...codecArgsForFile(opts.outputAudioPath), opts.outputAudioPath],
        { env: opts.runtime.getSpawnEnv(), timeoutMs: 60_000, signal },
      );
    }
    return;
  }

  const outDir = path.dirname(opts.outputAudioPath) || os.tmpdir();
  const outExt = path.extname(opts.outputAudioPath).toLowerCase();
  const outBase = path.basename(opts.outputAudioPath, outExt);
  const concatListPath = opts.concatListPath || path.join(outDir, `${outBase}_concat.txt`);
  const silenceMap = new Map<number, string>();
  const createdSilences: string[] = [];

  try {
    const lines: string[] = [];
    for (let i = 0; i < partFiles.length; i += 1) {
      const escapedPart = path.resolve(partFiles[i]!).replace(/\\/g, "/").replace(/'/g, "'\\''");
      lines.push(`file '${escapedPart}'`);
      const gap = gaps[i]!;
      if (gap > 20) {
        let silFile = silenceMap.get(gap);
        if (!silFile) {
          silFile = path.join(outDir, `${outBase}_silence_${gap}ms.wav`);
          await generateSilenceFile(silFile, gap / 1_000, opts.runtime, signal);
          silenceMap.set(gap, silFile);
          createdSilences.push(silFile);
        }
        if (fsImpl.existsSync(silFile)) {
          const escapedSil = path.resolve(silFile).replace(/\\/g, "/").replace(/'/g, "'\\''");
          lines.push(`file '${escapedSil}'`);
        }
      }
    }
    fsImpl.writeFileSync(concatListPath, `${lines.join("\n")}\n`, "utf8");
    await spawnWithAbort(
      opts.runtime.getFFmpegBin(),
      [
        "-v",
        "error",
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        concatListPath,
        ...codecArgsForFile(opts.outputAudioPath),
        opts.outputAudioPath,
      ],
      { env: opts.runtime.getSpawnEnv(), timeoutMs: 120_000, signal },
    );
  } finally {
    for (const sil of createdSilences) {
      if (sil !== opts.silenceFile && fsImpl.existsSync(sil)) {
        try {
          fsImpl.unlinkSync(sil);
        } catch {
          // Ignore silence cleanup failure.
        }
      }
    }
  }
}

export { probeDurationFallback };
