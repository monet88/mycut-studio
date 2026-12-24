import crypto from "node:crypto";
import nodeFs from "node:fs";
import path from "node:path";
import { sanitizeSafeFileName } from "../../shared/contracts";
import { isSymlink, resolveContainedPath } from "../core/paths";

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32Update(crc: number, chunk: Uint8Array): number {
  let c = (crc ^ 0xffffffff) >>> 0;
  for (let i = 0; i < chunk.length; i += 1) {
    c = (CRC32_TABLE[(c ^ chunk[i]!) & 0xff]! ^ (c >>> 8)) >>> 0;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function toDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);
  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

async function computeFileCrc32(
  filePath: string,
  fsImpl: Pick<typeof nodeFs, "createReadStream">,
): Promise<number> {
  return new Promise<number>((resolve, reject) => {
    let crc = 0;
    const stream = fsImpl.createReadStream(filePath);
    stream.on("data", (chunk: Buffer | string) => {
      const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      crc = crc32Update(crc, buf);
    });
    stream.on("error", reject);
    stream.on("end", () => resolve(crc >>> 0));
  });
}

async function writeBuffer(stream: nodeFs.WriteStream, buf: Buffer): Promise<void> {
  if (!stream.write(buf)) {
    await new Promise<void>((resolve, reject) => {
      const onDrain = () => {
        stream.off("error", onError);
        resolve();
      };
      const onError = (err: Error) => {
        stream.off("drain", onDrain);
        reject(err);
      };
      stream.once("drain", onDrain);
      stream.once("error", onError);
    });
  }
}

async function pipeFileToStream(
  sourcePath: string,
  destStream: nodeFs.WriteStream,
  fsImpl: Pick<typeof nodeFs, "createReadStream">,
): Promise<{ bytesWritten: number; crc32: number }> {
  return new Promise<{ bytesWritten: number; crc32: number }>((resolve, reject) => {
    let bytesWritten = 0;
    let crc = 0;
    const readStream = fsImpl.createReadStream(sourcePath);
    const onError = (err: Error) => {
      readStream.destroy();
      destStream.off("error", onError);
      reject(err);
    };
    destStream.once("error", onError);
    readStream.on("error", onError);
    readStream.on("data", (chunk: Buffer | string) => {
      const buf = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
      bytesWritten += buf.length;
      crc = crc32Update(crc, buf);
      if (!destStream.write(buf)) {
        readStream.pause();
        destStream.once("drain", () => {
          readStream.resume();
        });
      }
    });
    readStream.on("end", () => {
      destStream.off("error", onError);
      resolve({ bytesWritten, crc32: crc >>> 0 });
    });
  });
}

export interface ZipStoreEntryInput {
  sourcePath: string;
  entryName: string;
  size: number;
  mtime: Date;
}

interface CentralDirRecord {
  nameBuf: Buffer;
  crc32: number;
  size: number;
  dosTime: number;
  dosDate: number;
  localHeaderOffset: number;
}

const MAX_UINT32 = 0xffffffff;

export function collectSafeCutZipEntries(
  cutsDir: string,
  fsImpl: typeof nodeFs = nodeFs,
  minSizeBytes = 1001,
): ZipStoreEntryInput[] {
  if (!fsImpl.existsSync(cutsDir) || isSymlink(cutsDir, fsImpl)) {
    return [];
  }
  const realCutsDir = fsImpl.realpathSync.native?.(cutsDir) ?? fsImpl.realpathSync(cutsDir);
  const usedNames = new Set<string>();
  const entries: ZipStoreEntryInput[] = [];

  for (const rawName of fsImpl.readdirSync(realCutsDir)) {
    if (!rawName.toLowerCase().endsWith(".mp4")) continue;
    const candidate = path.join(realCutsDir, rawName);
    const contained = resolveContainedPath(candidate, [realCutsDir], fsImpl);
    if (!contained || isSymlink(contained, fsImpl)) continue;
    let stat: nodeFs.Stats;
    try {
      stat = fsImpl.statSync(contained);
    } catch {
      continue;
    }
    if (!stat.isFile() || stat.size < minSizeBytes) continue;

    const baseSanitized = sanitizeSafeFileName(path.basename(rawName)) ?? `cut_${entries.length + 1}.mp4`;
    let entryName = baseSanitized;
    let suffix = 1;
    while (usedNames.has(entryName.toLowerCase())) {
      const ext = path.extname(baseSanitized);
      const stem = baseSanitized.slice(0, baseSanitized.length - ext.length);
      entryName = `${stem}_${suffix}${ext}`;
      suffix += 1;
    }
    usedNames.add(entryName.toLowerCase());
    entries.push({
      sourcePath: contained,
      entryName,
      size: stat.size,
      mtime: stat.mtime,
    });
  }

  return entries;
}

/**
 * Pure-Node streaming ZIP writer using STORE (method = 0) and IEEE 802.3 CRC32.
 */
export async function writeStreamingStoreZip(
  entries: readonly ZipStoreEntryInput[],
  destPath: string,
  fsImpl: Pick<
    typeof nodeFs,
    "existsSync" | "mkdirSync" | "createReadStream" | "createWriteStream" | "renameSync" | "unlinkSync"
  > = nodeFs,
): Promise<void> {
  if (entries.length > 0xffff) {
    throw new Error("ZIP archive exceeds 65535 entry limit");
  }
  const destDir = path.dirname(destPath);
  if (!fsImpl.existsSync(destDir)) {
    fsImpl.mkdirSync(destDir, { recursive: true });
  }
  const tmpPath = path.join(destDir, `.tmp_${path.basename(destPath)}_${crypto.randomUUID()}`);
  const out = fsImpl.createWriteStream(tmpPath);
  const centralRecords: CentralDirRecord[] = [];
  let offset = 0;

  try {
    for (const entry of entries) {
      if (entry.size > MAX_UINT32) {
        throw new Error(`File too large for standard ZIP format: ${entry.entryName}`);
      }
      const crc = await computeFileCrc32(entry.sourcePath, fsImpl);
      const nameBuf = Buffer.from(entry.entryName, "utf8");
      const { dosTime, dosDate } = toDosDateTime(entry.mtime);

      if (offset + 30 + nameBuf.length + entry.size > MAX_UINT32) {
        throw new Error("ZIP archive exceeds 4 GiB limit");
      }

      const localHeader = Buffer.alloc(30);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(20, 4); // version needed: 2.0
      localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
      localHeader.writeUInt16LE(0, 8); // compression method: STORE (0)
      localHeader.writeUInt16LE(dosTime, 10);
      localHeader.writeUInt16LE(dosDate, 12);
      localHeader.writeUInt32LE(crc, 14);
      localHeader.writeUInt32LE(entry.size, 18);
      localHeader.writeUInt32LE(entry.size, 22);
      localHeader.writeUInt16LE(nameBuf.length, 26);
      localHeader.writeUInt16LE(0, 28); // extra field length

      const localHeaderOffset = offset;
      await writeBuffer(out, localHeader);
      await writeBuffer(out, nameBuf);
      const streamed = await pipeFileToStream(entry.sourcePath, out, fsImpl);
      if (streamed.bytesWritten !== entry.size || streamed.crc32 !== crc) {
        throw new Error(`File changed while archiving: ${entry.entryName}`);
      }

      offset += 30 + nameBuf.length + entry.size;
      centralRecords.push({
        nameBuf,
        crc32: crc,
        size: entry.size,
        dosTime,
        dosDate,
        localHeaderOffset,
      });
    }

    const cdOffset = offset;
    let cdSize = 0;
    for (const rec of centralRecords) {
      const cdHeader = Buffer.alloc(46);
      cdHeader.writeUInt32LE(0x02014b50, 0);
      cdHeader.writeUInt16LE(20, 4); // version made by
      cdHeader.writeUInt16LE(20, 6); // version needed
      cdHeader.writeUInt16LE(0x0800, 8); // UTF-8 filename flag
      cdHeader.writeUInt16LE(0, 10); // compression method: STORE (0)
      cdHeader.writeUInt16LE(rec.dosTime, 12);
      cdHeader.writeUInt16LE(rec.dosDate, 14);
      cdHeader.writeUInt32LE(rec.crc32, 16);
      cdHeader.writeUInt32LE(rec.size, 20);
      cdHeader.writeUInt32LE(rec.size, 24);
      cdHeader.writeUInt16LE(rec.nameBuf.length, 28);
      cdHeader.writeUInt16LE(0, 30); // extra length
      cdHeader.writeUInt16LE(0, 32); // comment length
      cdHeader.writeUInt16LE(0, 34); // disk number start
      cdHeader.writeUInt16LE(0, 36); // internal attrs
      cdHeader.writeUInt32LE(0, 38); // external attrs
      cdHeader.writeUInt32LE(rec.localHeaderOffset, 42);

      await writeBuffer(out, cdHeader);
      await writeBuffer(out, rec.nameBuf);
      cdSize += 46 + rec.nameBuf.length;
    }

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4); // disk number
    eocd.writeUInt16LE(0, 6); // cd start disk
    eocd.writeUInt16LE(centralRecords.length, 8);
    eocd.writeUInt16LE(centralRecords.length, 10);
    eocd.writeUInt32LE(cdSize, 12);
    eocd.writeUInt32LE(cdOffset, 16);
    eocd.writeUInt16LE(0, 20); // comment length

    await writeBuffer(out, eocd);
    await new Promise<void>((resolve, reject) => {
      out.once("error", reject);
      out.once("close", () => resolve());
      out.end();
    });

    fsImpl.renameSync(tmpPath, destPath);
  } catch (err) {
    out.destroy();
    try {
      if (fsImpl.existsSync(tmpPath)) fsImpl.unlinkSync(tmpPath);
    } catch {
      // Best-effort cleanup.
    }
    throw err;
  }
}
