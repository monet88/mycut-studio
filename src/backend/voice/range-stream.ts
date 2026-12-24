import nodeFs from "node:fs";
import path from "node:path";
import type { Request, Response } from "express";

const WINDOWS_DOS_DEVICE_RE = /^(CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|COM[1-9\u00b9\u00b2\u00b3]|LPT[1-9\u00b9\u00b2\u00b3])$/i;

export function isSafeAudioFilename(name: string): boolean {
  if (!name || name !== name.trim()) return false;
  if (/[\0/\\:]/.test(name) || name.includes("..") || /[. ]$/.test(name)) return false;
  const parsedStem = path.parse(name).name;
  const firstDotStem = name.split(".")[0] ?? "";
  return !WINDOWS_DOS_DEVICE_RE.test(parsedStem) && !WINDOWS_DOS_DEVICE_RE.test(firstDotStem);
}

export function serveAudioFileWithRange(
  req: Request,
  res: Response,
  filePath: string,
  contentType: string,
  fsImpl: Pick<typeof nodeFs, "statSync" | "createReadStream"> = nodeFs,
): void {
  const stat = fsImpl.statSync(filePath);
  const size = stat.size;
  const rangeHeader = typeof req.headers.range === "string" ? req.headers.range.trim() : "";
  const isHead = req.method === "HEAD";

  if (!rangeHeader) {
    res.writeHead(200, {
      "Content-Length": size,
      "Content-Type": contentType,
      "Accept-Ranges": "bytes",
    });
    if (size === 0 || isHead) {
      res.end();
      return;
    }
    const stream = fsImpl.createReadStream(filePath);
    res.on("close", () => {
      stream.destroy();
    });
    stream.on("error", () => {
      if (!res.headersSent) {
        res.status(500).end();
      } else {
        res.destroy();
      }
    });
    stream.pipe(res);
    return;
  }

  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader);
  if (!match || size === 0) {
    res.setHeader("Content-Range", `bytes */${size}`);
    res.status(416).end();
    return;
  }

  const startRaw = match[1] ?? "";
  const endRaw = match[2] ?? "";
  if (startRaw === "" && endRaw === "") {
    res.setHeader("Content-Range", `bytes */${size}`);
    res.status(416).end();
    return;
  }

  let start: number;
  let end: number;

  if (startRaw === "") {
    const suffixLength = Number.parseInt(endRaw, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      res.setHeader("Content-Range", `bytes */${size}`);
      res.status(416).end();
      return;
    }
    start = Math.max(0, size - suffixLength);
    end = size - 1;
  } else {
    start = Number.parseInt(startRaw, 10);
    end = endRaw !== "" ? Number.parseInt(endRaw, 10) : size - 1;
    end = Math.min(end, size - 1);
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= size || start > end) {
    res.setHeader("Content-Range", `bytes */${size}`);
    res.status(416).end();
    return;
  }

  const chunkSize = end - start + 1;
  res.writeHead(206, {
    "Content-Range": `bytes ${start}-${end}/${size}`,
    "Accept-Ranges": "bytes",
    "Content-Length": chunkSize,
    "Content-Type": contentType,
  });
  if (isHead) {
    res.end();
    return;
  }
  const stream = fsImpl.createReadStream(filePath, { start, end });
  res.on("close", () => {
    stream.destroy();
  });
  stream.on("error", () => {
    if (!res.headersSent) {
      res.status(500).end();
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}
