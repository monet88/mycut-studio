import fs from 'node:fs';
import path from 'node:path';
const src = process.argv[2], out = process.argv[3];
const b = fs.readFileSync(src);
const headerSize = b.readUInt32LE(4);
const hb = b.subarray(8, 8 + headerSize);
const header = JSON.parse(hb.toString('utf8', 8, 8 + hb.readUInt32LE(4)));
const base = 8 + headerSize;
let files = 0, bytes = 0, unpacked = 0;
function walk(node, rel) {
  for (const [name, e] of Object.entries(node.files || {})) {
    const p = path.join(rel, name);
    if (e.files) { fs.mkdirSync(path.join(out, p), { recursive: true }); walk(e, p); }
    else if (e.link) { console.log('LINK', p, '->', e.link); }
    else if (e.unpacked) { console.log('UNPACKED', p, e.size); unpacked++; }
    else {
      fs.mkdirSync(path.dirname(path.join(out, p)), { recursive: true });
      const off = base + Number(e.offset);
      fs.writeFileSync(path.join(out, p), b.subarray(off, off + e.size));
      files++; bytes += e.size;
    }
  }
}
walk(header, '');
console.log(JSON.stringify({ files, bytes, unpacked }));
