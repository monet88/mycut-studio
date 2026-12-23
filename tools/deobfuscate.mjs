// Désobfuscateur pour les bundles CatCut (table de chaînes javascript-obfuscator).
// Usage: node tools/deobfuscate.mjs <input.cjs> <output.cjs>
import fs from 'node:fs';
import vm from 'node:vm';

const [srcPath, outPath] = process.argv.slice(2);
if (!srcPath || !outPath) throw new Error('usage: deobfuscate.mjs input output');
let src = fs.readFileSync(srcPath, 'utf8');

// Trouve la fin de l'accolade d'une fonction à partir de son index de départ.
function matchBrace(s, start) {
  let depth = 0, mode = 'code';
  for (let i = start; i < s.length; i++) {
    const c = s[i], n = s[i + 1];
    if (mode === 'code') {
      if (c === '"' || c === "'" || c === '`') { mode = c; }
      else if (c === '/' && n === '/') { mode = 'line'; i++; }
      else if (c === '/' && n === '*') { mode = 'block'; i++; }
      else if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) return i + 1; }
    } else if (mode === 'line') {
      if (c === '\n') mode = 'code';
    } else if (mode === 'block') {
      if (c === '*' && n === '/') { mode = 'code'; i++; }
    } else {
      if (c === '\\') { i++; }
      else if (c === mode) mode = 'code';
    }
  }
  throw new Error('unbalanced braces from ' + start);
}

const ctx = vm.createContext({ console });
const decStart = src.indexOf('function b(c,d){');
if (decStart < 0) throw new Error('decoder not found');
const decEnd = matchBrace(src, src.indexOf('{', decStart));
const decText = src.slice(decStart, decEnd);
const aStart = src.indexOf('function a(){');
const aEnd = matchBrace(src, src.indexOf('{', aStart));
const aText = src.slice(aStart, aEnd);
vm.runInContext(decText + '\n' + aText, ctx, { filename: 'decoder.js' });

// Certains bundles ont un IIFE de rotation juste après le décodeur.
let rotStart = decEnd, rotEnd = decEnd;
const afterDec = src.slice(decEnd, decEnd + 200);
if (/^\s*\(function\(/.test(afterDec) && /while\(!!\[\]\)/.test(src.slice(decEnd, decEnd + 5000))) {
  const parenStart = src.indexOf('(', decEnd);
  const endMarker = src.indexOf(';', src.indexOf(')(a,', decEnd));
  rotEnd = endMarker + 1;
  vm.runInContext(src.slice(rotStart, rotEnd), ctx, { filename: 'rotate.js' });
}

// Remplace b(n) et b(n,"clé") par la chaîne décodée.
let hits = 0, misses = 0;
const re = /\bb\(((?:0x[0-9a-fA-F]+)|(?:\d+(?:\.\d+)?(?:[eE][+-]?\d+)?))(?:,\s*("(?:[^"\\]|\\.)*"))?\)/g;
function decodeRange(text) {
  return text.replace(re, (m, num, key) => {
    try {
      const v = ctx.b(Number(num), key ? JSON.parse(key) : undefined);
      if (typeof v !== 'string') { misses++; return m; }
      hits++;
      return JSON.stringify(v);
    } catch (e) { misses++; return m; }
  });
}

const arrayRegion = src.slice(aStart, aEnd);
const parts = [];
let cursor = 0;
// On décode morceau par morceau en excluant la table a() et les blocs décodeur/rotation.
const excluded = [[decStart, decEnd], [aStart, aEnd], ...(rotEnd > rotStart ? [[rotStart, rotEnd]] : [])].sort((x, y) => x[0] - y[0]);
for (const [s, e] of excluded) {
  if (s > cursor) parts.push(decodeRange(src.slice(cursor, s)));
  cursor = e;
}
if (cursor < src.length) parts.push(decodeRange(src.slice(cursor)));
const out = parts.join('');
fs.writeFileSync(outPath, out);
console.log(JSON.stringify({ srcPath, outPath, bytesIn: src.length, bytesOut: out.length, decoded: hits, misses, removedDecoder: decText.length, removedArray: arrayRegion.length, rotation: rotEnd - rotStart }));
