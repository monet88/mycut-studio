// Reconstruit un app.asar compatible Electron (même format que @electron/asar, avec intégrité SHA-256).
// Usage: node tools/pack-asar.mjs <source-dir> <output.asar>
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const [srcDir, outFile] = process.argv.slice(2);
if (!srcDir || !outFile) throw new Error('usage: pack-asar.mjs source-dir output.asar');
const BLOCK = 4 * 1024 * 1024;
const chunks = [];
let offset = 0;

function addFile(abs) {
  const data = fs.readFileSync(abs);
  chunks.push(data);
  const hash = crypto.createHash('sha256').update(data).digest('hex');
  const blocks = [];
  for (let i = 0; i < data.length; i += BLOCK) {
    blocks.push(crypto.createHash('sha256').update(data.subarray(i, i + BLOCK)).digest('hex'));
  }
  const entry = {
    size: data.length,
    offset: String(offset),
    integrity: { algorithm: 'SHA256', hash, blockSize: BLOCK, blocks },
  };
  offset += data.length;
  return entry;
}

function walk(abs) {
  const node = { files: {} };
  for (const name of fs.readdirSync(abs).sort()) {
    const full = path.join(abs, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) node.files[name] = walk(full);
    else if (st.isFile()) node.files[name] = addFile(full);
    else throw new Error('unsupported entry type: ' + full);
  }
  return node;
}

const headerJson = Buffer.from(JSON.stringify(walk(path.resolve(srcDir))), 'utf8');
const payloadSize = Math.ceil((4 + headerJson.length) / 4) * 4;
const headerSize = 4 + payloadSize;
const base = 8 + headerSize;
const prefix = Buffer.alloc(16);
prefix.writeUInt32LE(4, 0);
prefix.writeUInt32LE(headerSize, 4);
prefix.writeUInt32LE(payloadSize, 8);
prefix.writeUInt32LE(headerJson.length, 12);
const padding = Buffer.alloc(payloadSize - 4 - headerJson.length);
fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
const fd = fs.openSync(outFile, 'w');
for (const part of [prefix, headerJson, padding, ...chunks]) fs.writeSync(fd, part);
fs.closeSync(fd);
console.log(JSON.stringify({ outFile, totalBytes: base + offset, base, headerSize, payloadSize, filesBytes: offset, files: chunks.length }));
