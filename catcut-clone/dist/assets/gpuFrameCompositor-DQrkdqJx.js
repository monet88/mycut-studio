import {
  aY as Wo,
  aC as Xo,
  at as ba,
  aD as jo,
  ar as Ko,
  C as Go,
  aq as Ji,
  as as $o,
  ax as en,
  aZ as Yo,
  aE as Qo,
  ao as Zo,
  ap as Gn,
  au as Fr,
  az as $n,
  aA as Jo,
  ay as Yn,
  aP as Qn,
  a_ as Zn,
  aB as Jn,
  a$ as ec,
  av as tc,
  x as ic,
} from "./index-JcJKhAqs.js";
import "./vendor-react-CSjxeSRk.js";
import "./vendor-gl-DKnUHBoi.js";
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ function v(r) {
  if (!r) throw new Error("Assertion failed.");
}
const Sa = Math.PI / 180,
  rc = 180 / Math.PI,
  ar = (r) => {
    const e = ((r % 360) + 360) % 360;
    if (e === 0 || e === 90 || e === 180 || e === 270) return e;
    throw new Error(`Invalid rotation ${r}.`);
  },
  tn = [1, 0, 0, 0, 1, 0, 0, 0, 1],
  nc = (r, e, t) => {
    const [i, n, , s, a] = r,
      o = Math.abs(i) * e + Math.abs(s) * t,
      c = Math.abs(n) * e + Math.abs(a) * t;
    return or(or(es(-e / 2, -t / 2), r), es(o / 2, c / 2));
  },
  Ki = (r) => {
    const [e, t] = r,
      i = Math.atan2(t, wa(r) ? -e : e);
    return ar(nn(i * rc, 90));
  },
  wa = (r) => {
    const [e, t, , i, n] = r;
    return e * n - t * i < 0;
  },
  sc = (r) => {
    const e = r * Sa,
      t = Math.round(Math.cos(e)),
      i = Math.round(Math.sin(e));
    return [t, i, 0, -i, t, 0, 0, 0, 1];
  },
  es = (r, e) => [1, 0, 0, 0, 1, 0, r, e, 1],
  ac = (r, e) => [r, 0, 0, 0, e, 0, 0, 0, 1],
  or = (r, e) => {
    const t = new Array(9);
    for (let i = 0; i < 3; i++)
      for (let n = 0; n < 3; n++) t[3 * i + n] = r[3 * i] * e[n] + r[3 * i + 1] * e[3 + n] + r[3 * i + 2] * e[6 + n];
    return t;
  },
  oc = (r, e, t, i) => ({ rotation: ar(r + (e ? -t : t)), flip: e !== i }),
  ve = (r) => r && r[r.length - 1],
  L = (r) => {
    let e = 0;
    for (; r.readBits(1) === 0 && e < 32; ) e++;
    if (e >= 32) throw new Error("Invalid exponential-Golomb code.");
    return 2 ** e - 1 + r.readBits(e);
  },
  jt = (r, e) => {
    const t = e + 1,
      i = Math.floor(Math.log2(t));
    (r.writeBits(i, 0), r.writeBits(1, 1), r.writeBits(i, t - 2 ** i));
  },
  pt = (r) => {
    const e = L(r);
    return e % 2 === 0 ? -(e / 2) : (e + 1) / 2;
  },
  $e = (r) =>
    r.constructor === Uint8Array
      ? r
      : ArrayBuffer.isView(r)
        ? new Uint8Array(r.buffer, r.byteOffset, r.byteLength)
        : new Uint8Array(r),
  ce = (r) =>
    r.constructor === DataView
      ? r
      : ArrayBuffer.isView(r)
        ? new DataView(r.buffer, r.byteOffset, r.byteLength)
        : new DataView(r),
  oi =
    typeof globalThis.TextDecoder < "u"
      ? globalThis.TextDecoder
      : class {
          constructor(e = "utf-8") {
            const t = e.trim().toLowerCase();
            if (t === "utf-8" || t === "utf8" || t === "unicode-1-1-utf-8") this.encoding = "utf-8";
            else if (t === "utf-16le" || t === "utf-16") this.encoding = "utf-16le";
            else if (t === "utf-16be") this.encoding = "utf-16be";
            else throw new RangeError(`The encoding label provided ('${e}') is invalid.`);
          }
          decode(e) {
            const t = e ? $e(e) : new Uint8Array(0),
              i = [];
            if (this.encoding === "utf-8") {
              let s = t.length >= 3 && t[0] === 239 && t[1] === 187 && t[2] === 191 ? 3 : 0;
              for (; s < t.length; ) {
                const a = t[s];
                if (a < 128) {
                  (i.push(a), s++);
                  continue;
                }
                let o, c;
                if (a >= 194 && a < 224) ((o = 1), (c = a & 31));
                else if (a >= 224 && a < 240) ((o = 2), (c = a & 15));
                else if (a >= 240 && a < 245) ((o = 3), (c = a & 7));
                else {
                  (i.push(65533), s++);
                  continue;
                }
                let u = a === 224 ? 160 : a === 240 ? 144 : 128,
                  l = a === 237 ? 159 : a === 244 ? 143 : 191,
                  f = 1;
                for (; f <= o; f++) {
                  const d = s + f < t.length ? t[s + f] : 0;
                  if (d < u || d > l) break;
                  ((c = (c << 6) | (d & 63)), (u = 128), (l = 191));
                }
                ((s += f),
                  f <= o
                    ? i.push(65533)
                    : c >= 65536
                      ? ((c -= 65536), i.push(55296 | (c >> 10), 56320 | (c & 1023)))
                      : i.push(c));
              }
            } else {
              const s = this.encoding === "utf-16le",
                a = s ? 255 : 254,
                o = s ? 254 : 255;
              let c = t.length >= 2 && t[0] === a && t[1] === o ? 2 : 0;
              for (; c + 1 < t.length; ) {
                const u = s ? t[c] | (t[c + 1] << 8) : (t[c] << 8) | t[c + 1];
                if (((c += 2), u >= 55296 && u <= 56319)) {
                  const l = c + 1 < t.length ? (s ? t[c] | (t[c + 1] << 8) : (t[c] << 8) | t[c + 1]) : -1;
                  l >= 56320 && l <= 57343 ? (i.push(u, l), (c += 2)) : (i.push(65533), c + 1 === t.length && c++);
                } else u >= 56320 && u <= 57343 ? i.push(65533) : i.push(u);
              }
              c < t.length && i.push(65533);
            }
            let n = "";
            for (let s = 0; s < i.length; s += 8192) n += String.fromCharCode(...i.slice(s, s + 8192));
            return n;
          }
        },
  Be = new oi(),
  cc = new oi("utf-8", { fatal: !0 }),
  Tn = (r) => Object.fromEntries(Object.entries(r).map(([e, t]) => [t, e])),
  gr = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9, smpte432: 12 },
  ft = Tn(gr),
  kr = { bt709: 1, smpte170m: 6, linear: 8, "iec61966-2-1": 13, pq: 16, hlg: 18 },
  ht = Tn(kr),
  yr = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, "bt2020-ncl": 9 },
  mt = Tn(yr),
  xn = (r) => !!r && !!r.primaries && !!r.transfer && !!r.matrix && r.fullRange != null,
  Ta = { primaries: void 0, transfer: void 0, matrix: void 0, fullRange: void 0 },
  lc = (r) =>
    r instanceof ArrayBuffer ||
    (typeof SharedArrayBuffer < "u" && r instanceof SharedArrayBuffer) ||
    ArrayBuffer.isView(r);
class br {
  constructor() {
    ((this.currentPromise = Promise.resolve()), (this.pending = 0));
  }
  async acquire() {
    let e;
    const t = new Promise((n) => {
        let s = !1;
        e = () => {
          s || (n(), this.pending--, (s = !0));
        };
      }),
      i = this.currentPromise;
    return ((this.currentPromise = t), this.pending++, await i, e);
  }
}
const uc = /^[0-9a-fA-F]+$/,
  Ri = (r) => [...r].map((e) => e.toString(16).padStart(2, "0")).join(""),
  dc = (r) => {
    v(r.length % 2 === 0);
    const e = new Uint8Array(r.length / 2);
    for (let t = 0; t < r.length; t += 2) e[t / 2] = parseInt(r.slice(t, t + 2), 16);
    return e;
  },
  ts = (r) => (
    (r = ((r >> 1) & 1431655765) | ((r & 1431655765) << 1)),
    (r = ((r >> 2) & 858993459) | ((r & 858993459) << 2)),
    (r = ((r >> 4) & 252645135) | ((r & 252645135) << 4)),
    (r = ((r >> 8) & 16711935) | ((r & 16711935) << 8)),
    (r = ((r >> 16) & 65535) | ((r & 65535) << 16)),
    r >>> 0
  ),
  Ui = (r, e, t) => {
    let i = 0,
      n = r.length - 1,
      s = -1;
    for (; i <= n; ) {
      const a = (i + n) >> 1,
        o = t(r[a]);
      o === e ? ((s = a), (n = a - 1)) : o < e ? (i = a + 1) : (n = a - 1);
    }
    return s;
  },
  ne = (r, e, t) => {
    let i = 0,
      n = r.length - 1,
      s = -1;
    for (; i <= n; ) {
      const a = (i + (n - i + 1) / 2) | 0;
      t(r[a]) <= e ? ((s = a), (i = a + 1)) : (n = a - 1);
    }
    return s;
  },
  is = (r, e, t) => {
    const i = ne(r, t(e), t);
    r.splice(i + 1, 0, e);
  },
  Ae = () => {
    let r, e;
    return {
      promise: new Promise((i, n) => {
        ((r = i), (e = n));
      }),
      resolve: r,
      reject: e,
    };
  },
  rn = (r, e) => {
    const t = r.indexOf(e);
    t !== -1 && r.splice(t, 1);
  },
  xa = (r, e) => {
    for (let t = r.length - 1; t >= 0; t--) if (e(r[t])) return r[t];
  },
  Ai = (r, e) => {
    for (let t = r.length - 1; t >= 0; t--) if (e(r[t])) return t;
    return -1;
  },
  fc = async function* (r) {
    Symbol.iterator in r ? yield* r[Symbol.iterator]() : yield* r[Symbol.asyncIterator]();
  },
  hc = (r) => {
    if (!(Symbol.iterator in r) && !(Symbol.asyncIterator in r))
      throw new TypeError("Argument must be an iterable or async iterable.");
  },
  _t = (r) => {
    throw new Error(`Unexpected value: ${r}`);
  },
  Pa = (r, e, t) => {
    const i = r.getUint8(e),
      n = r.getUint8(e + 1),
      s = r.getUint8(e + 2);
    return (i << 16) | (n << 8) | s;
  },
  mc = (r, e, t, i) => {
    ((t = t >>> 0),
      (t = t & 16777215),
      r.setUint8(e, (t >>> 16) & 255),
      r.setUint8(e + 1, (t >>> 8) & 255),
      r.setUint8(e + 2, t & 255));
  },
  Fi = (r, e, t) => Math.max(e, Math.min(t, r)),
  pc = (r, e) => r - Math.floor(r / e) * e,
  Oe = "und",
  nt = (r) => {
    const e = Math.round(r);
    return Math.abs(r / e - 1) < 10 * Number.EPSILON ? e : r;
  },
  nn = (r, e) => Math.round(r / e) * e,
  Ia = (r, e) => Math.round(r * e) / e,
  er = (r, e) => Math.floor(r / e) * e,
  gc = (r) => {
    let e = 0;
    for (; r; ) (e++, (r >>= 1));
    return e;
  },
  sn = (r) => {
    let e = 0;
    for (; r !== 0; ) ((r &= r - 1), e++);
    return e;
  },
  kc = /^[a-z]{3}$/,
  Ca = (r) => kc.test(r),
  si = 1e6 * (1 + Number.EPSILON),
  Mr = (r, e) => {
    const t = { ...r, ...e };
    if (r.headers || e.headers) {
      const i = r.headers ? an(r.headers) : {},
        n = e.headers ? an(e.headers) : {},
        s = { ...i };
      (Object.entries(n).forEach(([a, o]) => {
        const c = Object.keys(s).find((u) => u.toLowerCase() === a.toLowerCase());
        (c && delete s[c], (s[a] = o));
      }),
        (t.headers = s));
    }
    return t;
  },
  an = (r) => {
    if (r instanceof Headers) {
      const e = {};
      return (
        r.forEach((t, i) => {
          e[i] = t;
        }),
        e
      );
    }
    if (Array.isArray(r)) {
      const e = {};
      return (
        r.forEach(([t, i]) => {
          e[t] = i;
        }),
        e
      );
    }
    return r;
  },
  rs = async (r, e, t, i, n) => {
    let s = 0;
    for (;;)
      try {
        return await r(e, t);
      } catch (a) {
        if (n()) throw a;
        s++;
        const o = i(s, a, e);
        if (o === null) throw a;
        if (($._error("Retrying failed fetch. Error:", a), !Number.isFinite(o) || o < 0))
          throw new TypeError("Retry delay must be a non-negative finite number.");
        if ((o > 0 && (await vi(1e3 * o)), n())) throw a;
      }
  };
class yc {
  constructor() {
    this.currentPromise = Promise.resolve();
  }
  call(e) {
    const t = this.currentPromise.then(e);
    return ((this.currentPromise = t.catch(() => {})), t);
  }
}
let Dr = null;
const Or = () => {
  var r;
  return Dr !== null
    ? Dr
    : (Dr = !!(
        typeof navigator < "u" &&
        (((r = navigator.vendor) != null && r.match(/apple/i)) ||
          (/AppleWebKit/.test(navigator.userAgent) && !/Chrome/.test(navigator.userAgent)) ||
          /\b(iPad|iPhone|iPod)\b/.test(navigator.userAgent))
      ));
};
let Nr = null;
const bc = () => {
  var r;
  return Nr !== null
    ? Nr
    : (Nr = typeof navigator < "u" && ((r = navigator.userAgent) == null ? void 0 : r.includes("Firefox")));
};
let zr = null;
const Ti = () => {
  var r;
  return zr !== null
    ? zr
    : (zr = !!(
        typeof navigator < "u" &&
        (((r = navigator.vendor) != null && r.includes("Google Inc")) || /Chrome/.test(navigator.userAgent))
      ));
};
let Ur = null;
const Sc = () => (Ur !== null ? Ur : (Ur = typeof navigator < "u" && /Android/.test(navigator.userAgent))),
  wc = (r) =>
    typeof globalThis.isSecureContext < "u" && !globalThis.isSecureContext
      ? `${r} is not available in this environment; this may be because this page is running in an insecure context. Try serving your page over HTTPS or use localhost.`
      : `${r} is not available in this environment.`,
  Tc = (async () => {})().constructor,
  D = (r) => (r instanceof Tc || r instanceof Promise ? !0 : typeof (r == null ? void 0 : r.then) == "function"),
  Zt = (r, e) => (r !== -1 ? r : e),
  on = (r, e, t, i) => r <= i && t <= e,
  va = (r) => {
    let e;
    try {
      e = atob(r);
    } catch {
      throw new Error("Invalid base64 string.");
    }
    const t = new Uint8Array(e.length);
    for (let i = 0; i < e.length; i++) t[i] = e.charCodeAt(i);
    return t;
  },
  xc = (r, e) => {
    if (r.length !== e.length) return !1;
    for (let t = 0; t < r.length; t++) if (r[t] !== e[t]) return !1;
    return !0;
  },
  Pn = () => {
    Symbol.dispose ?? (Symbol.dispose = Symbol("Symbol.dispose"));
  },
  Sr = (r) => typeof r == "number" && !Number.isNaN(r),
  Pt = (r, e) => {
    if (/^(?:[a-z][a-z0-9+.-]*:\/\/|(?:data|blob):)/i.test(e)) return e;
    if (r.includes("://")) {
      const u = r.search(/[?#]/);
      u !== -1 && (r = r.slice(0, u));
    }
    const t = e.search(/[?#]/),
      i = t === -1 ? "" : e.slice(t);
    t !== -1 && (e = e.slice(0, t));
    let n;
    if (e === "") n = r;
    else if (e.startsWith("/")) {
      const u = r.indexOf("://");
      if (u === -1) n = e;
      else if (e.startsWith("//")) n = r.slice(0, u + 1) + e;
      else {
        const l = r.indexOf("/", u + 3);
        l === -1 ? (n = r + e) : (n = r.slice(0, l) + e);
      }
    } else {
      const u = r.indexOf("://"),
        l = r.lastIndexOf("/");
      u !== -1 && l === u + 2 ? (n = r + "/" + e) : l === -1 ? (n = e) : (n = r.slice(0, l + 1) + e);
    }
    let s = "";
    const a = n.indexOf("://");
    if (a !== -1) {
      const u = n.indexOf("/", a + 3);
      u !== -1 && ((s = n.slice(0, u)), (n = n.slice(u)));
    }
    const o = n.split("/"),
      c = [];
    for (const u of o)
      u === ".."
        ? c.length === 0 || c[c.length - 1] === ".."
          ? c.push("..")
          : (c.length !== 1 || c[0] !== "") && c.pop()
        : u !== "." && c.push(u);
    return s + c.join("/") + i;
  },
  Pc = (r, e) => {
    const t = r.indexOf("#"),
      i = t === -1 ? r : r.slice(0, t),
      n = i.indexOf("?");
    return n === -1 ? null : new URLSearchParams(i.slice(n + 1)).get(e);
  },
  xi = (r, e) => {
    let t = 0;
    for (let i = 0; i < r.length; i++) e(r[i]) && t++;
    return t;
  },
  wr = (r, e) => {
    let t = -1,
      i = 1 / 0;
    for (let n = 0; n < r.length; n++) {
      const s = e(r[n]);
      (t === -1 || s < i) && ((i = s), (t = n));
    }
    return t;
  },
  In = (r) => {
    (v(Number.isInteger(r.num)), v(Number.isInteger(r.den)), v(r.den !== 0));
    let e = Math.abs(r.num),
      t = Math.abs(r.den);
    for (; t !== 0; ) {
      const n = e % t;
      ((e = t), (t = n));
    }
    const i = e || 1;
    return { num: r.num / i, den: r.den / i };
  },
  Ic = (r, e) => {
    if (typeof r != "object" || !r) throw new TypeError(`${e} must be an object.`);
    if (!Number.isInteger(r.left) || r.left < 0) throw new TypeError(`${e}.left must be a non-negative integer.`);
    if (!Number.isInteger(r.top) || r.top < 0) throw new TypeError(`${e}.top must be a non-negative integer.`);
    if (!Number.isInteger(r.width) || r.width < 0) throw new TypeError(`${e}.width must be a non-negative integer.`);
    if (!Number.isInteger(r.height) || r.height < 0) throw new TypeError(`${e}.height must be a non-negative integer.`);
  },
  ns = new Map(),
  Cc = (r, e) => {
    const t = globalThis[Symbol.for("mediabunny:workerUrl")];
    if (t !== void 0 && typeof t != "string" && !(t instanceof URL))
      throw new TypeError("globalThis[Symbol.for('mediabunny:workerUrl')], when provided, must be a string or URL.");
    if (t !== void 0) return new Worker(t, { name: r });
    let i = ns.get(e);
    return (
      i || ((i = URL.createObjectURL(new Blob([`(${e.toString()})();`], { type: "text/javascript" }))), ns.set(e, i)),
      new Worker(i, { name: r })
    );
  },
  vi = (r) => new Promise((e) => setTimeout(e, r)),
  vc = (r) => (Array.isArray(r) ? r : [r]);
class Cn {
  constructor() {
    this._listeners = new Map();
  }
  on(e, t, i) {
    this._listeners.has(e) || this._listeners.set(e, new Set());
    const n = { fn: t, once: (i == null ? void 0 : i.once) ?? !1 };
    return (
      this._listeners.get(e).add(n),
      () => {
        var s;
        (s = this._listeners.get(e)) == null || s.delete(n);
      }
    );
  }
  _emit(...e) {
    const [t, i] = e,
      n = this._listeners.get(t);
    if (n) {
      for (const s of [...n])
        if (n.has(s)) {
          s.once && n.delete(s);
          try {
            s.fn(i);
          } catch (a) {
            console.error(a);
          }
        }
    }
  }
}
const cr = (r, e = 0, t = 1) => {
    const i = new Date(0);
    return (i.setUTCFullYear(r, e, t), i);
  },
  _c =
    /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:[T ](\d{2})(?::(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?)?)?)?(?:Z|([+-])(\d{2})(?::?(\d{2}))?)?$/,
  fi = (r) => {
    const e = _c.exec(r);
    if (!e) return null;
    const [, t, i = "01", n = "01", s = "00", a = "00", o = "00", c = "", u = "+", l = "00", f = "00"] = e,
      d = `${t}-${i}-${n}T${s}:${a}:${o}`,
      h = new Date(`${d}.${c.padEnd(3, "0").slice(0, 3)}Z`);
    if (Number.isNaN(h.getTime()) || !h.toISOString().startsWith(d) || Number(l) > 23 || Number(f) > 59) return null;
    const p = (u === "-" ? -1 : 1) * (60 * Number(l) + Number(f));
    return (h.setTime(h.getTime() - 6e4 * p), h);
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ var et;
(function (r) {
  ((r[(r.Silent = 0)] = "Silent"),
    (r[(r.Errors = 1)] = "Errors"),
    (r[(r.Warnings = 2)] = "Warnings"),
    (r[(r.Info = 3)] = "Info"));
})(et || (et = {}));
class $ {
  constructor() {}
  static get level() {
    return $._level;
  }
  static set level(e) {
    if (e !== et.Silent && e !== et.Errors && e !== et.Warnings && e !== et.Info)
      throw new TypeError("Invalid log level. Use one of the values of the LogLevel enum.");
    $._level = e;
  }
  static get _emitter() {
    return $._emitterInstance ?? ($._emitterInstance = new Cn());
  }
  static on(e, t, i) {
    return $._emitter.on(e, t, i);
  }
  static _error(...e) {
    ($._emitter._emit("error", e), $._level >= et.Errors && console.error(...e));
  }
  static _warn(...e) {
    ($._emitter._emit("warn", e), $._level >= et.Warnings && console.warn(...e));
  }
  static _info(...e) {
    ($._emitter._emit("info", e), $._level >= et.Info && console.info(...e));
  }
}
$._level = et.Info;
$._emitterInstance = null;
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ class tr {
  constructor(e, t) {
    if (((this.data = e), (this.mimeType = t), !(e instanceof Uint8Array)))
      throw new TypeError("data must be a Uint8Array.");
    if (typeof t != "string") throw new TypeError("mimeType must be a string.");
  }
}
class Ec {
  constructor(e, t, i, n) {
    if (((this.data = e), (this.mimeType = t), (this.name = i), (this.description = n), !(e instanceof Uint8Array)))
      throw new TypeError("data must be a Uint8Array.");
    if (t !== void 0 && typeof t != "string") throw new TypeError("mimeType, when provided, must be a string.");
    if (i !== void 0 && typeof i != "string") throw new TypeError("name, when provided, must be a string.");
    if (n !== void 0 && typeof n != "string") throw new TypeError("description, when provided, must be a string.");
  }
}
const bt = {
  default: !0,
  primary: !0,
  forced: !1,
  original: !1,
  commentary: !1,
  hearingImpaired: !1,
  visuallyImpaired: !1,
};
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ class ie {
  constructor(e) {
    ((this.bytes = e), (this.pos = 0));
  }
  seekToByte(e) {
    this.pos = 8 * e;
  }
  readBit() {
    const e = Math.floor(this.pos / 8),
      t = this.bytes[e] ?? 0,
      i = 7 - (this.pos & 7),
      n = (t & (1 << i)) >> i;
    return (this.pos++, n);
  }
  readBits(e) {
    if (e === 1) return this.readBit();
    let t = 0;
    for (let i = 0; i < e; i++) t = 2 * t + this.readBit();
    return t;
  }
  writeBits(e, t) {
    const i = this.pos + e;
    for (let n = this.pos; n < i; n++) {
      const s = Math.floor(n / 8);
      let a = this.bytes[s];
      const o = 7 - (n & 7),
        c = Math.floor(t / 2 ** (i - n - 1)) & 1;
      ((a &= ~(1 << o)), (a |= c << o), (this.bytes[s] = a));
    }
    this.pos = i;
  }
  copyBits(e, t) {
    let i = 0;
    for (i; i < e - 7; i += 8) this.writeBits(8, t.readBits(8));
    const n = e - i;
    n > 0 && this.writeBits(n, t.readBits(n));
  }
  readAlignedByte() {
    if (this.pos % 8 !== 0) throw new Error("Bitstream is not byte-aligned.");
    const e = this.pos / 8,
      t = this.bytes[e] ?? 0;
    return ((this.pos += 8), t);
  }
  skipBits(e) {
    this.pos += e;
  }
  getBitsLeft() {
    return this.bytes.length * 8 - this.pos;
  }
  clone() {
    const e = new ie(this.bytes);
    return ((e.pos = this.pos), e);
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const Rt = [96e3, 88200, 64e3, 48e3, 44100, 32e3, 24e3, 22050, 16e3, 12e3, 11025, 8e3, 7350],
  Tr = [-1, 1, 2, 3, 4, 5, 6, 8],
  Bc = [1, 2, 3, 4, 6, 7, 17, 19, 20, 21, 22],
  vn = (r) => {
    if (!r || r.byteLength < 2) throw new TypeError("AAC description must be at least 2 bytes long.");
    const e = new ie(r),
      t = Hr(e),
      { frequencyIndex: i, sampleRate: n } = Lr(e),
      s = e.readBits(4);
    let a = null;
    s >= 1 && s <= 7 && (a = Tr[s]);
    let o = t,
      c = !1,
      u = n;
    (t === 5 || t === 29) && ((c = t === 29), (u = Lr(e).sampleRate), (o = Hr(e)), o === 22 && e.skipBits(4));
    let l = 1024,
      f = null;
    if (
      (Bc.includes(o) &&
        ((l = e.readBits(1) ? 960 : 1024),
        s === 0 && (e.readBits(1) && e.skipBits(14), e.skipBits(1), (f = Ea(e)), (a = _n(f)))),
      t !== 5 && t !== 29)
    )
      for (; e.getBitsLeft() > 15; ) {
        const d = e.pos;
        if (e.readBits(11) !== 695) {
          e.pos = d + 1;
          continue;
        }
        Hr(e) === 5 &&
          e.readBits(1) &&
          ((u = Lr(e).sampleRate), e.getBitsLeft() > 11 && e.readBits(11) === 1352 && (c = !!e.readBits(1)));
        break;
      }
    return (
      a !== null && a > 1 && (c = !1),
      {
        objectType: t,
        coreObjectType: o,
        frequencyIndex: i,
        channelConfiguration: s,
        coreSampleRate: n,
        outputSampleRate: u,
        outputNumberOfChannels: c && a === 1 ? 2 : a,
        frameLength: l,
        programConfigElement: f,
      }
    );
  },
  Hr = (r) => {
    const e = r.readBits(5);
    return e === 31 ? 32 + r.readBits(6) : e;
  },
  Lr = (r) => {
    const e = r.readBits(4);
    return e === 15
      ? { frequencyIndex: e, sampleRate: r.readBits(24) }
      : { frequencyIndex: e, sampleRate: e < Rt.length ? Rt[e] : null };
  },
  Rc = (r) => {
    const e = r.objectType === 5 || r.objectType === 29,
      t = r.objectType === 29,
      i = e ? r.outputSampleRate / 2 : r.outputSampleRate,
      n = t ? 1 : r.outputNumberOfChannels,
      s = Tr.indexOf(n);
    if (s === -1) throw new TypeError(`Unsupported number of channels: ${r.outputNumberOfChannels}`);
    let a = 16;
    (r.objectType >= 32 && (a += 6),
      cn(i) === 15 && (a += 24),
      e && ((a += 9), cn(r.outputSampleRate) === 15 && (a += 24)));
    const o = Math.ceil(a / 8) + 0,
      c = new Uint8Array(o),
      u = new ie(c);
    return (
      ss(u, r.objectType),
      as(u, i),
      u.writeBits(4, s),
      e && (as(u, r.outputSampleRate), ss(u, 2)),
      u.writeBits(3, 0),
      c.subarray(0, Math.ceil(u.pos / 8))
    );
  },
  ss = (r, e) => {
    e < 32 ? r.writeBits(5, e) : (r.writeBits(5, 31), r.writeBits(6, e - 32));
  },
  as = (r, e) => {
    const t = cn(e);
    (r.writeBits(4, t), t === 15 && r.writeBits(24, e));
  },
  cn = (r) => {
    const e = Rt.indexOf(r);
    return e === -1 ? 15 : e;
  },
  _a = (r) => {
    const e = new ie(r);
    if (e.readBits(3) !== 5) return null;
    const t = Ea(e),
      i = e.pos / 8;
    if (i > r.byteLength)
      throw new Error("Invalid ADTS frame: its program config element extends past the end of the frame.");
    return { programConfigElement: t, size: i };
  },
  Ea = (r) => {
    const e = r.readBits(4),
      t = r.readBits(2),
      i = r.readBits(4),
      n = r.readBits(4),
      s = r.readBits(4),
      a = r.readBits(4),
      o = r.readBits(2),
      c = r.readBits(3),
      u = r.readBits(4),
      l = r.readBits(1) ? r.readBits(4) : null,
      f = r.readBits(1) ? r.readBits(4) : null,
      d = r.readBits(1) ? { index: r.readBits(2), pseudoSurroundEnabled: !!r.readBits(1) } : null,
      h = (x) => Array.from({ length: x }, () => ({ isCpe: !!r.readBits(1), tagSelect: r.readBits(4) })),
      p = h(n),
      g = h(s),
      m = h(a),
      k = Array.from({ length: o }, () => r.readBits(4)),
      S = Array.from({ length: c }, () => r.readBits(4)),
      w = Array.from({ length: u }, () => ({ isIndependentlySwitched: !!r.readBits(1), tagSelect: r.readBits(4) }));
    r.pos = 8 * Math.ceil(r.pos / 8);
    const P = r.readBits(8),
      b = r.bytes.slice(r.pos / 8, r.pos / 8 + P);
    return (
      (r.pos += 8 * P),
      {
        elementInstanceTag: e,
        objectType: t,
        samplingFrequencyIndex: i,
        frontElements: p,
        sideElements: g,
        backElements: m,
        lfeElementTags: k,
        assocDataElementTags: S,
        ccElements: w,
        monoMixdownElementNumber: l,
        stereoMixdownElementNumber: f,
        matrixMixdown: d,
        comment: b,
      }
    );
  },
  _n = (r) =>
    [...r.frontElements, ...r.sideElements, ...r.backElements].reduce(
      (t, i) => t + (i.isCpe ? 2 : 1),
      r.lfeElementTags.length,
    );
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const rt = 4,
  Ac = 529,
  Fc = [44100, 48e3, 32e3],
  Mc = [
    -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192,
    224, 256, 320, -1, -1, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, -1, -1, 32, 64, 96, 128, 160,
    192, 224, 256, 288, 320, 352, 384, 416, 448, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1,
    8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, -1, -1, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128,
    144, 160, -1, -1, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256, -1,
  ],
  ln = 1483304551,
  Ba = 1231971951,
  Dc = 1447187017,
  Oc = (r, e, t, i, n) =>
    e === 0
      ? 0
      : e === 1
        ? Math.floor((144 * t) / (i << r)) + n
        : e === 2
          ? Math.floor((144 * t) / i) + n
          : (Math.floor((12 * t) / i) + n) * 4,
  Nc = (r, e, t, i) => (e === 0 ? 0 : e === 1 ? (144 * t) / (i << r) : e === 2 ? (144 * t) / i : ((12 * t) / i) * 4),
  Ra = (r, e) => (r === 3 ? (e === 3 ? 21 : 36) : e === 3 ? 13 : 21),
  xr = (r, e) => {
    const t = r >>> 24,
      i = (r >>> 16) & 255,
      n = (r >>> 8) & 255,
      s = r & 255;
    if (t !== 255 && i !== 255 && n !== 255 && s !== 255) return { header: null, bytesAdvanced: 4 };
    if (t !== 255) return { header: null, bytesAdvanced: 1 };
    if ((i & 224) !== 224) return { header: null, bytesAdvanced: 1 };
    let a = 0,
      o = 0;
    i & 16 ? (a = i & 8 ? 0 : 1) : ((a = 1), (o = 1));
    const c = (i >> 3) & 3,
      u = (i >> 1) & 3,
      l = (n >> 4) & 15,
      f = (n >> 2) & 3;
    if (c === 1 || f === 3) return { header: null, bytesAdvanced: 1 };
    const d = (n >> 1) & 1,
      h = (s >> 6) & 3,
      p = (s >> 4) & 3,
      g = (s >> 3) & 1,
      m = (s >> 2) & 1,
      k = s & 3,
      S = Mc[a * 16 * 4 + u * 16 + l];
    if (S === -1) return { header: null, bytesAdvanced: 1 };
    const w = S * 1e3,
      P = Fc[f] >> (a + o),
      b = Oc(a, u, w, P, d);
    if (e !== null && e < b) return { header: null, bytesAdvanced: 1 };
    let x;
    return (
      c === 3 ? (x = u === 3 ? 384 : 1152) : u === 3 ? (x = 384) : u === 2 ? (x = 1152) : (x = 576),
      {
        header: {
          totalSize: b,
          mpegVersionId: c,
          lowSamplingFrequency: a,
          layer: u,
          bitrate: w,
          frequencyIndex: f,
          sampleRate: P,
          channel: h,
          modeExtension: p,
          copyright: g,
          original: m,
          emphasis: k,
          audioSamplesInFrame: x,
        },
        bytesAdvanced: 1,
      }
    );
  },
  lr = (r) => {
    let e = 2130706432,
      t = 0;
    for (; e !== 0; ) ((t >>= 1), (t |= r & e), (e >>= 8));
    return t;
  };
var Nt;
(function (r) {
  ((r[(r.FrameCount = 1)] = "FrameCount"),
    (r[(r.FileSize = 2)] = "FileSize"),
    (r[(r.Toc = 4)] = "Toc"),
    (r[(r.Quality = 8)] = "Quality"));
})(Nt || (Nt = {}));
const Mi = (r) => (r === 3 ? 1 : 2);
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const Pr = [48e3, 44100, 32e3],
  Aa = [24e3, 22050, 16e3];
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const zc = 4168249274;
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ var Ce;
(function (r) {
  ((r[(r.NON_IDR_SLICE = 1)] = "NON_IDR_SLICE"),
    (r[(r.SLICE_DPA = 2)] = "SLICE_DPA"),
    (r[(r.SLICE_DPB = 3)] = "SLICE_DPB"),
    (r[(r.SLICE_DPC = 4)] = "SLICE_DPC"),
    (r[(r.IDR = 5)] = "IDR"),
    (r[(r.SEI = 6)] = "SEI"),
    (r[(r.SPS = 7)] = "SPS"),
    (r[(r.PPS = 8)] = "PPS"),
    (r[(r.AUD = 9)] = "AUD"),
    (r[(r.SPS_EXT = 13)] = "SPS_EXT"));
})(Ce || (Ce = {}));
var pe;
(function (r) {
  ((r[(r.RASL_N = 8)] = "RASL_N"),
    (r[(r.RASL_R = 9)] = "RASL_R"),
    (r[(r.BLA_W_LP = 16)] = "BLA_W_LP"),
    (r[(r.RSV_IRAP_VCL23 = 23)] = "RSV_IRAP_VCL23"),
    (r[(r.VPS_NUT = 32)] = "VPS_NUT"),
    (r[(r.SPS_NUT = 33)] = "SPS_NUT"),
    (r[(r.PPS_NUT = 34)] = "PPS_NUT"),
    (r[(r.AUD_NUT = 35)] = "AUD_NUT"),
    (r[(r.PREFIX_SEI_NUT = 39)] = "PREFIX_SEI_NUT"),
    (r[(r.SUFFIX_SEI_NUT = 40)] = "SUFFIX_SEI_NUT"));
})(pe || (pe = {}));
const Ir = function* (r) {
    let e = 0,
      t = -1;
    for (; e < r.length - 2; ) {
      const i = r.indexOf(0, e);
      if (i === -1 || i >= r.length - 2) break;
      e = i;
      let n = 0;
      if (
        (e + 3 < r.length && r[e + 1] === 0 && r[e + 2] === 0 && r[e + 3] === 1
          ? (n = 4)
          : r[e + 1] === 0 && r[e + 2] === 1 && (n = 3),
        n === 0)
      ) {
        e++;
        continue;
      }
      (t !== -1 && e > t && (yield { offset: t, length: e - t }), (t = e + n), (e = t));
    }
    t !== -1 && t < r.length && (yield { offset: t, length: r.length - t });
  },
  Fa = function* (r, e) {
    let t = 0;
    const i = new DataView(r.buffer, r.byteOffset, r.byteLength);
    for (; t + e <= r.length; ) {
      let n;
      (e === 1
        ? (n = i.getUint8(t))
        : e === 2
          ? (n = i.getUint16(t, !1))
          : e === 3
            ? (n = Pa(i, t))
            : (v(e === 4), (n = i.getUint32(t, !1))),
        (t += e),
        yield { offset: t, length: n },
        (t += n));
    }
  },
  Ma = (r, e) => {
    if (e.description) {
      const n = ($e(e.description)[4] & 3) + 1;
      return Fa(r, n);
    } else return Ir(r);
  },
  Di = (r) => r & 31,
  Cr = (r) => {
    const e = new Uint8Array(r.length),
      t = r.length;
    let i = 0;
    for (let n = 0; n < t; n++)
      n + 2 < t && r[n] === 0 && r[n + 1] === 0 && r[n + 2] === 3
        ? ((e[i++] = 0), (e[i++] = 0), (n += 2))
        : (e[i++] = r[n]);
    return e.subarray(0, i);
  },
  Uc = (r) => {
    const e = [];
    let t = 0;
    for (const i of r) (t === 2 && i <= 3 && (e.push(3), (t = 0)), e.push(i), (t = i === 0 ? t + 1 : 0));
    return new Uint8Array(e);
  },
  Vr = new Uint8Array([0, 0, 0, 1]),
  Da = (r) => {
    const e = r.reduce((n, s) => n + Vr.byteLength + s.byteLength, 0),
      t = new Uint8Array(e);
    let i = 0;
    for (const n of r) (t.set(Vr, i), (i += Vr.byteLength), t.set(n, i), (i += n.byteLength));
    return t;
  },
  Oa = (r, e) => {
    const t = r.reduce((s, a) => s + e + a.byteLength, 0),
      i = new Uint8Array(t);
    let n = 0;
    for (const s of r) {
      const a = new DataView(i.buffer, i.byteOffset, i.byteLength);
      switch (e) {
        case 1:
          a.setUint8(n, s.byteLength);
          break;
        case 2:
          a.setUint16(n, s.byteLength, !1);
          break;
        case 3:
          mc(a, n, s.byteLength);
          break;
        case 4:
          a.setUint32(n, s.byteLength, !1);
          break;
      }
      ((n += e), i.set(s, n), (n += s.byteLength));
    }
    return i;
  },
  Hc = (r, e) => {
    if (e.description) {
      const n = ($e(e.description)[4] & 3) + 1;
      return Oa(r, n);
    } else return Da(r);
  },
  En = (r) => {
    try {
      const e = [],
        t = [],
        i = [];
      for (const o of Ir(r)) {
        const c = r.subarray(o.offset, o.offset + o.length),
          u = Di(c[0]);
        u === Ce.SPS && e.length < 31
          ? e.push(c)
          : u === Ce.PPS && t.length < 255
            ? t.push(c)
            : u === Ce.SPS_EXT && i.length < 255 && i.push(c);
      }
      if (e.length === 0 || t.length === 0) return null;
      const n = e[0],
        s = Lt(n);
      if (!s) return null;
      const a = Rn(s.profileIdc);
      return {
        configurationVersion: 1,
        avcProfileIndication: s.profileIdc,
        profileCompatibility: s.constraintFlags,
        avcLevelIndication: s.levelIdc,
        lengthSizeMinusOne: 3,
        sequenceParameterSets: e,
        pictureParameterSets: t,
        chromaFormat: a ? s.chromaFormatIdc : null,
        bitDepthLumaMinus8: a ? s.bitDepthLumaMinus8 : null,
        bitDepthChromaMinus8: a ? s.bitDepthChromaMinus8 : null,
        sequenceParameterSetExt: a ? i : null,
      };
    } catch (e) {
      return ($._error("Error building AVC Decoder Configuration Record:", e), null);
    }
  },
  Lc = (r) => {
    const e = [];
    (e.push(r.configurationVersion),
      e.push(r.avcProfileIndication),
      e.push(r.profileCompatibility),
      e.push(r.avcLevelIndication),
      e.push(252 | (r.lengthSizeMinusOne & 3)),
      e.push(224 | (r.sequenceParameterSets.length & 31)));
    for (const t of r.sequenceParameterSets) {
      const i = t.byteLength;
      (e.push(i >> 8), e.push(i & 255));
      for (let n = 0; n < i; n++) e.push(t[n]);
    }
    e.push(r.pictureParameterSets.length);
    for (const t of r.pictureParameterSets) {
      const i = t.byteLength;
      (e.push(i >> 8), e.push(i & 255));
      for (let n = 0; n < i; n++) e.push(t[n]);
    }
    if (Rn(r.avcProfileIndication) && r.chromaFormat !== null) {
      (v(r.bitDepthLumaMinus8 !== null),
        v(r.bitDepthChromaMinus8 !== null),
        v(r.sequenceParameterSetExt !== null),
        e.push(252 | (r.chromaFormat & 3)),
        e.push(248 | (r.bitDepthLumaMinus8 & 7)),
        e.push(248 | (r.bitDepthChromaMinus8 & 7)),
        e.push(r.sequenceParameterSetExt.length));
      for (const t of r.sequenceParameterSetExt) {
        const i = t.byteLength;
        (e.push(i >> 8), e.push(i & 255));
        for (let n = 0; n < i; n++) e.push(t[n]);
      }
    }
    return new Uint8Array(e);
  },
  Bn = (r) => {
    try {
      const e = ce(r);
      let t = 0;
      const i = e.getUint8(t++),
        n = e.getUint8(t++),
        s = e.getUint8(t++),
        a = e.getUint8(t++),
        o = e.getUint8(t++) & 3,
        c = e.getUint8(t++) & 31,
        u = [];
      for (let h = 0; h < c; h++) {
        const p = e.getUint16(t, !1);
        ((t += 2), u.push(r.subarray(t, t + p)), (t += p));
      }
      const l = e.getUint8(t++),
        f = [];
      for (let h = 0; h < l; h++) {
        const p = e.getUint16(t, !1);
        ((t += 2), f.push(r.subarray(t, t + p)), (t += p));
      }
      const d = {
        configurationVersion: i,
        avcProfileIndication: n,
        profileCompatibility: s,
        avcLevelIndication: a,
        lengthSizeMinusOne: o,
        sequenceParameterSets: u,
        pictureParameterSets: f,
        chromaFormat: null,
        bitDepthLumaMinus8: null,
        bitDepthChromaMinus8: null,
        sequenceParameterSetExt: null,
      };
      if (Rn(n) && t + 4 <= r.length) {
        const h = e.getUint8(t++) & 3,
          p = e.getUint8(t++) & 7,
          g = e.getUint8(t++) & 7,
          m = e.getUint8(t++);
        ((d.chromaFormat = h), (d.bitDepthLumaMinus8 = p), (d.bitDepthChromaMinus8 = g));
        const k = [];
        for (let S = 0; S < m; S++) {
          const w = e.getUint16(t, !1);
          ((t += 2), k.push(r.subarray(t, t + w)), (t += w));
        }
        d.sequenceParameterSetExt = k;
      }
      return d;
    } catch (e) {
      return ($._error("Error deserializing AVC Decoder Configuration Record:", e), null);
    }
  },
  Rn = (r) => r !== 66 && r !== 77 && r !== 88,
  Na = {
    1: { num: 1, den: 1 },
    2: { num: 12, den: 11 },
    3: { num: 10, den: 11 },
    4: { num: 16, den: 11 },
    5: { num: 40, den: 33 },
    6: { num: 24, den: 11 },
    7: { num: 20, den: 11 },
    8: { num: 32, den: 11 },
    9: { num: 80, den: 33 },
    10: { num: 18, den: 11 },
    11: { num: 15, den: 11 },
    12: { num: 64, den: 33 },
    13: { num: 160, den: 99 },
    14: { num: 4, den: 3 },
    15: { num: 3, den: 2 },
    16: { num: 2, den: 1 },
  },
  Lt = (r) => {
    try {
      const e = Cr(r),
        t = new ie(e);
      if ((t.skipBits(1), t.skipBits(2), t.readBits(5) !== 7)) return null;
      const n = t.readAlignedByte(),
        s = t.readAlignedByte(),
        a = t.readAlignedByte();
      L(t);
      let o = 1,
        c = 0,
        u = 0,
        l = 0;
      if (
        (n === 100 ||
          n === 110 ||
          n === 122 ||
          n === 244 ||
          n === 44 ||
          n === 83 ||
          n === 86 ||
          n === 118 ||
          n === 128 ||
          n === 138 ||
          n === 139 ||
          n === 134 ||
          n === 135 ||
          n === 144) &&
        ((o = L(t)), o === 3 && (l = t.readBits(1)), (c = L(t)), (u = L(t)), t.skipBits(1), t.readBits(1))
      ) {
        for (let Y = 0; Y < (o !== 3 ? 8 : 12); Y++)
          if (t.readBits(1)) {
            const ue = Y < 6 ? 16 : 64;
            let se = 8,
              re = 8;
            for (let ge = 0; ge < ue; ge++) {
              if (re !== 0) {
                const ke = pt(t);
                re = (se + ke + 256) % 256;
              }
              se = re === 0 ? se : re;
            }
          }
      }
      L(t);
      const f = L(t);
      if (f === 0) L(t);
      else if (f === 1) {
        (t.skipBits(1), pt(t), pt(t));
        const K = L(t);
        for (let Y = 0; Y < K; Y++) pt(t);
      }
      const d = L(t);
      t.skipBits(1);
      const h = L(t),
        p = L(t),
        g = t.readBits(1);
      g || t.skipBits(1);
      const m = 16 * (h + 1),
        k = 16 * (2 - g) * (p + 1);
      let S = m,
        w = k;
      if ((t.skipBits(1), t.readBits(1))) {
        const K = L(t),
          Y = L(t),
          te = L(t),
          ue = L(t);
        let se, re;
        if ((l === 0 ? o : 0) === 0) ((se = 1), (re = 2 - g));
        else {
          const ke = o === 3 ? 1 : 2,
            Te = o === 1 ? 2 : 1;
          ((se = ke), (re = Te * (2 - g)));
        }
        ((S -= se * (K + Y)), (w -= re * (te + ue)));
      }
      if (S <= 0 || w <= 0) return null;
      let b = 2,
        x = 2,
        I = 2,
        T = 0,
        C = { num: 1, den: 1 },
        _ = null,
        B = null,
        R = null,
        M = null;
      const H = t.pos;
      if (t.readBits(1)) {
        if (t.readBits(1)) {
          const ke = t.readBits(8);
          if (ke === 255) C = { num: t.readBits(16), den: t.readBits(16) };
          else {
            const Te = Na[ke];
            Te && (C = Te);
          }
        }
        (t.readBits(1) && t.skipBits(1),
          t.readBits(1) &&
            (t.skipBits(3),
            (T = t.readBits(1)),
            t.readBits(1) && ((b = t.readBits(8)), (x = t.readBits(8)), (I = t.readBits(8)))),
          t.readBits(1) && (L(t), L(t)),
          t.readBits(1) && (t.skipBits(32), t.skipBits(32), t.skipBits(1)));
        const re = t.readBits(1);
        re && os(t);
        const ge = t.readBits(1);
        (ge && os(t),
          (re || ge) && t.skipBits(1),
          t.skipBits(1),
          (R = t.pos),
          (M = t.readBits(1)),
          M && (t.skipBits(1), L(t), L(t), L(t), L(t), (_ = Math.min(L(t), 16)), (B = Math.min(L(t), 16))));
      }
      if (_ === null) {
        v(B === null);
        const K = s & 16;
        if ((n === 44 || n === 86 || n === 100 || n === 110 || n === 122 || n === 244) && K) ((_ = 0), (B = 0));
        else {
          const Y = h + 1,
            te = p + 1,
            ue = (2 - g) * te,
            se = a === 11 && K && (n === 66 || n === 77 || n === 88),
            re = ha.find((ke) => ke.level >= (se ? 10 : a)) ?? ve(ha),
            ge = Math.min(Math.floor(re.maxDpbMbs / (Y * ue)), 16);
          ((_ = ge), (B = Math.min(Math.max(ge, d), 16)));
        }
      }
      return (
        v(B !== null),
        {
          emulationUnpreventedBytes: e,
          profileIdc: n,
          constraintFlags: s,
          levelIdc: a,
          frameMbsOnlyFlag: g,
          chromaFormatIdc: o,
          bitDepthLumaMinus8: c,
          bitDepthChromaMinus8: u,
          codedWidth: m,
          codedHeight: k,
          displayWidth: S,
          displayHeight: w,
          pixelAspectRatio: C,
          colourPrimaries: b,
          matrixCoefficients: I,
          transferCharacteristics: x,
          fullRangeFlag: T,
          numReorderFrames: _,
          maxDecFrameBuffering: B,
          vuiParametersFlagBitOffset: H,
          bitstreamRestrictionFlagBitOffset: R,
          bitstreamRestrictionFlag: M,
        }
      );
    } catch (e) {
      return ($._error("Error parsing AVC SPS:", e), null);
    }
  },
  os = (r) => {
    const e = L(r);
    (r.skipBits(4), r.skipBits(4));
    for (let t = 0; t <= e; t++) (L(r), L(r), r.skipBits(1));
    (r.skipBits(5), r.skipBits(5), r.skipBits(5), r.skipBits(5));
  },
  cs = (r) => {
    v(r.bitstreamRestrictionFlag !== 1);
    const e = new Uint8Array(r.emulationUnpreventedBytes.byteLength + 64),
      t = new ie(r.emulationUnpreventedBytes),
      i = new ie(e);
    (r.bitstreamRestrictionFlag === null
      ? (i.copyBits(r.vuiParametersFlagBitOffset, t),
        i.writeBits(1, 1),
        i.writeBits(1, 0),
        i.writeBits(1, 0),
        i.writeBits(1, 0),
        i.writeBits(1, 0),
        i.writeBits(1, 0),
        i.writeBits(1, 0),
        i.writeBits(1, 0),
        i.writeBits(1, 0))
      : (v(r.bitstreamRestrictionFlagBitOffset !== null), i.copyBits(r.bitstreamRestrictionFlagBitOffset, t)),
      i.writeBits(1, 1),
      i.writeBits(1, 1),
      jt(i, 2),
      jt(i, 1),
      jt(i, 16),
      jt(i, 16),
      jt(i, r.numReorderFrames),
      jt(i, r.maxDecFrameBuffering),
      i.writeBits(1, 1),
      i.writeBits((8 - (i.pos % 8)) % 8, 0));
    const n = i.pos / 8;
    return (v(Number.isInteger(n)), Uc(e.subarray(0, n)));
  },
  Vc = (r, e) => {
    if (e.description) {
      const n = ($e(e.description)[21] & 3) + 1;
      return Oa(r, n);
    } else return Da(r);
  },
  ur = (r, e) => {
    if (e.description) {
      const n = ($e(e.description)[21] & 3) + 1;
      return Fa(r, n);
    } else return Ir(r);
  },
  Hi = (r) => (r >> 1) & 63,
  vr = (r) => {
    try {
      const e = new ie(Cr(r));
      (e.skipBits(16), e.readBits(4));
      const t = e.readBits(3),
        i = e.readBits(1),
        {
          general_profile_space: n,
          general_tier_flag: s,
          general_profile_idc: a,
          general_profile_compatibility_flags: o,
          general_constraint_indicator_flags: c,
          general_level_idc: u,
        } = qc(e, t);
      L(e);
      const l = L(e);
      let f = 0;
      l === 3 && (f = e.readBits(1));
      const d = L(e),
        h = L(e);
      let p = d,
        g = h;
      if (e.readBits(1)) {
        const M = L(e),
          H = L(e),
          W = L(e),
          K = L(e);
        let Y = 1,
          te = 1;
        const ue = f === 0 ? l : 0;
        (ue === 1 ? ((Y = 2), (te = 2)) : ue === 2 && ((Y = 2), (te = 1)), (p -= (M + H) * Y), (g -= (W + K) * te));
      }
      if (p <= 0 || g <= 0) return null;
      const m = L(e),
        k = L(e),
        S = L(e),
        P = e.readBits(1) ? 0 : t;
      let b = 0;
      for (let M = P; M <= t; M++) (L(e), (b = L(e)), L(e));
      (L(e),
        L(e),
        L(e),
        L(e),
        L(e),
        L(e),
        e.readBits(1) && e.readBits(1) && Wc(e),
        e.skipBits(1),
        e.skipBits(1),
        e.readBits(1) && (e.skipBits(4), e.skipBits(4), L(e), L(e), e.skipBits(1)));
      const x = L(e);
      if ((Xc(e, x), e.readBits(1))) {
        const M = L(e);
        for (let H = 0; H < M; H++) (e.skipBits(S + 4), e.skipBits(1));
      }
      (e.skipBits(1), e.skipBits(1));
      let I = 2,
        T = 2,
        C = 2,
        _ = 0,
        B = 0,
        R = { num: 1, den: 1 };
      if (e.readBits(1)) {
        const M = Kc(e, t);
        ((R = M.pixelAspectRatio),
          (I = M.colourPrimaries),
          (T = M.transferCharacteristics),
          (C = M.matrixCoefficients),
          (_ = M.fullRangeFlag),
          (B = M.minSpatialSegmentationIdc));
      }
      return {
        displayWidth: p,
        displayHeight: g,
        pixelAspectRatio: R,
        colourPrimaries: I,
        transferCharacteristics: T,
        matrixCoefficients: C,
        fullRangeFlag: _,
        maxDecFrameBuffering: Math.min(b + 1, 16),
        spsMaxSubLayersMinus1: t,
        spsTemporalIdNestingFlag: i,
        generalProfileSpace: n,
        generalTierFlag: s,
        generalProfileIdc: a,
        generalProfileCompatibilityFlags: o,
        generalConstraintIndicatorFlags: c,
        generalLevelIdc: u,
        chromaFormatIdc: l,
        bitDepthLumaMinus8: m,
        bitDepthChromaMinus8: k,
        minSpatialSegmentationIdc: B,
      };
    } catch (e) {
      return ($._error("Error parsing HEVC SPS:", e), null);
    }
  },
  An = (r) => {
    try {
      const e = [],
        t = [],
        i = [],
        n = [],
        s = [];
      for (const f of Ir(r)) {
        const d = r.subarray(f.offset, f.offset + f.length),
          h = Hi(d[0]);
        h === pe.VPS_NUT && e.length < 65535
          ? e.push(d)
          : h === pe.SPS_NUT && t.length < 65535
            ? t.push(d)
            : h === pe.PPS_NUT && i.length < 65535
              ? i.push(d)
              : h === pe.PREFIX_SEI_NUT && n.length < 65535
                ? n.push(d)
                : h === pe.SUFFIX_SEI_NUT && s.length < 65535 && s.push(d);
      }
      if (t.length === 0 || i.length === 0) return null;
      const o = vr(t[0]);
      if (!o) return null;
      let c = 0;
      if (i.length > 0) {
        const f = i[0],
          d = new ie(Cr(f));
        (d.skipBits(16),
          L(d),
          L(d),
          d.skipBits(1),
          d.skipBits(1),
          d.skipBits(3),
          d.skipBits(1),
          d.skipBits(1),
          L(d),
          L(d),
          pt(d),
          d.skipBits(1),
          d.skipBits(1),
          d.readBits(1) && L(d),
          pt(d),
          pt(d),
          d.skipBits(1),
          d.skipBits(1),
          d.skipBits(1),
          d.skipBits(1));
        const h = d.readBits(1),
          p = d.readBits(1);
        !h && !p ? (c = 0) : h && !p ? (c = 2) : !h && p ? (c = 3) : (c = 0);
      }
      const u = [
        ...(e.length ? [{ arrayCompleteness: 1, nalUnitType: pe.VPS_NUT, nalUnits: e }] : []),
        ...(t.length ? [{ arrayCompleteness: 1, nalUnitType: pe.SPS_NUT, nalUnits: t }] : []),
        ...(i.length ? [{ arrayCompleteness: 1, nalUnitType: pe.PPS_NUT, nalUnits: i }] : []),
        ...(n.length ? [{ arrayCompleteness: 0, nalUnitType: pe.PREFIX_SEI_NUT, nalUnits: n }] : []),
        ...(s.length ? [{ arrayCompleteness: 0, nalUnitType: pe.SUFFIX_SEI_NUT, nalUnits: s }] : []),
      ];
      return {
        configurationVersion: 1,
        generalProfileSpace: o.generalProfileSpace,
        generalTierFlag: o.generalTierFlag,
        generalProfileIdc: o.generalProfileIdc,
        generalProfileCompatibilityFlags: o.generalProfileCompatibilityFlags,
        generalConstraintIndicatorFlags: o.generalConstraintIndicatorFlags,
        generalLevelIdc: o.generalLevelIdc,
        minSpatialSegmentationIdc: o.minSpatialSegmentationIdc,
        parallelismType: c,
        chromaFormatIdc: o.chromaFormatIdc,
        bitDepthLumaMinus8: o.bitDepthLumaMinus8,
        bitDepthChromaMinus8: o.bitDepthChromaMinus8,
        avgFrameRate: 0,
        constantFrameRate: 0,
        numTemporalLayers: o.spsMaxSubLayersMinus1 + 1,
        temporalIdNested: o.spsTemporalIdNestingFlag,
        lengthSizeMinusOne: 3,
        arrays: u,
      };
    } catch (e) {
      return ($._error("Error building HEVC Decoder Configuration Record:", e), null);
    }
  },
  qc = (r, e) => {
    const t = r.readBits(2),
      i = r.readBits(1),
      n = r.readBits(5);
    let s = 0;
    for (let l = 0; l < 32; l++) s = (s << 1) | r.readBits(1);
    const a = new Uint8Array(6);
    for (let l = 0; l < 6; l++) a[l] = r.readBits(8);
    const o = r.readBits(8),
      c = [],
      u = [];
    for (let l = 0; l < e; l++) (c.push(r.readBits(1)), u.push(r.readBits(1)));
    if (e > 0) for (let l = e; l < 8; l++) r.skipBits(2);
    for (let l = 0; l < e; l++) (c[l] && r.skipBits(88), u[l] && r.skipBits(8));
    return {
      general_profile_space: t,
      general_tier_flag: i,
      general_profile_idc: n,
      general_profile_compatibility_flags: s,
      general_constraint_indicator_flags: a,
      general_level_idc: o,
    };
  },
  Wc = (r) => {
    for (let e = 0; e < 4; e++)
      for (let t = 0; t < (e === 3 ? 2 : 6); t++)
        if (!r.readBits(1)) L(r);
        else {
          const n = Math.min(64, 1 << (4 + (e << 1)));
          e > 1 && pt(r);
          for (let s = 0; s < n; s++) pt(r);
        }
  },
  Xc = (r, e) => {
    const t = [];
    for (let i = 0; i < e; i++) t[i] = jc(r, i, e, t);
  },
  jc = (r, e, t, i) => {
    let n = 0,
      s = 0,
      a = 0;
    if ((e !== 0 && (s = r.readBits(1)), s)) {
      if (e === t) {
        const c = L(r);
        a = e - (c + 1);
      } else a = e - 1;
      (r.readBits(1), L(r));
      const o = i[a] ?? 0;
      for (let c = 0; c <= o; c++) (r.readBits(1) || r.readBits(1)) && n++;
    } else {
      const o = L(r),
        c = L(r);
      for (let u = 0; u < o; u++) (L(r), r.readBits(1));
      for (let u = 0; u < c; u++) (L(r), r.readBits(1));
      n = o + c;
    }
    return n;
  },
  Kc = (r, e) => {
    let t = 2,
      i = 2,
      n = 2,
      s = 0,
      a = 0,
      o = { num: 1, den: 1 };
    if (r.readBits(1)) {
      const c = r.readBits(8);
      if (c === 255) o = { num: r.readBits(16), den: r.readBits(16) };
      else {
        const u = Na[c];
        u && (o = u);
      }
    }
    return (
      r.readBits(1) && r.readBits(1),
      r.readBits(1) &&
        (r.readBits(3),
        (s = r.readBits(1)),
        r.readBits(1) && ((t = r.readBits(8)), (i = r.readBits(8)), (n = r.readBits(8)))),
      r.readBits(1) && (L(r), L(r)),
      r.readBits(1),
      r.readBits(1),
      r.readBits(1),
      r.readBits(1) && (L(r), L(r), L(r), L(r)),
      r.readBits(1) && (r.readBits(32), r.readBits(32), r.readBits(1) && L(r), r.readBits(1) && Gc(r, !0, e)),
      r.readBits(1) && (r.readBits(1), r.readBits(1), r.readBits(1), (a = L(r)), L(r), L(r), L(r), L(r)),
      {
        pixelAspectRatio: o,
        colourPrimaries: t,
        transferCharacteristics: i,
        matrixCoefficients: n,
        fullRangeFlag: s,
        minSpatialSegmentationIdc: a,
      }
    );
  },
  Gc = (r, e, t) => {
    let i = !1,
      n = !1,
      s = !1;
    ((i = r.readBits(1) === 1),
      (n = r.readBits(1) === 1),
      (i || n) &&
        ((s = r.readBits(1) === 1),
        s && (r.readBits(8), r.readBits(5), r.readBits(1), r.readBits(5)),
        r.readBits(4),
        r.readBits(4),
        s && r.readBits(4),
        r.readBits(5),
        r.readBits(5),
        r.readBits(5)));
    for (let a = 0; a <= t; a++) {
      const o = r.readBits(1) === 1;
      let c = !0;
      o || (c = r.readBits(1) === 1);
      let u = !1;
      c ? L(r) : (u = r.readBits(1) === 1);
      let l = 1;
      (u || (l = L(r) + 1), i && ls(r, l, s), n && ls(r, l, s));
    }
  },
  ls = (r, e, t) => {
    for (let i = 0; i < e; i++) (L(r), L(r), t && (L(r), L(r)), r.readBits(1));
  },
  za = (r) => {
    try {
      const e = ce(r);
      let t = 0;
      const i = e.getUint8(t++),
        n = e.getUint8(t++),
        s = (n >> 6) & 3,
        a = (n >> 5) & 1,
        o = n & 31,
        c = e.getUint32(t, !1);
      t += 4;
      const u = r.subarray(t, t + 6);
      t += 6;
      const l = e.getUint8(t++),
        f = ((e.getUint8(t++) & 15) << 8) | e.getUint8(t++),
        d = e.getUint8(t++) & 3,
        h = e.getUint8(t++) & 3,
        p = e.getUint8(t++) & 7,
        g = e.getUint8(t++) & 7,
        m = e.getUint16(t, !1);
      t += 2;
      const k = e.getUint8(t++),
        S = (k >> 6) & 3,
        w = (k >> 3) & 7,
        P = (k >> 2) & 1,
        b = k & 3,
        x = e.getUint8(t++),
        I = [];
      for (let T = 0; T < x; T++) {
        const C = e.getUint8(t++),
          _ = (C >> 7) & 1,
          B = C & 63,
          R = e.getUint16(t, !1);
        t += 2;
        const M = [];
        for (let H = 0; H < R; H++) {
          const W = e.getUint16(t, !1);
          ((t += 2), M.push(r.subarray(t, t + W)), (t += W));
        }
        I.push({ arrayCompleteness: _, nalUnitType: B, nalUnits: M });
      }
      return {
        configurationVersion: i,
        generalProfileSpace: s,
        generalTierFlag: a,
        generalProfileIdc: o,
        generalProfileCompatibilityFlags: c,
        generalConstraintIndicatorFlags: u,
        generalLevelIdc: l,
        minSpatialSegmentationIdc: f,
        parallelismType: d,
        chromaFormatIdc: h,
        bitDepthLumaMinus8: p,
        bitDepthChromaMinus8: g,
        avgFrameRate: m,
        constantFrameRate: S,
        numTemporalLayers: w,
        temporalIdNested: P,
        lengthSizeMinusOne: b,
        arrays: I,
      };
    } catch (e) {
      return ($._error("Error deserializing HEVC Decoder Configuration Record:", e), null);
    }
  };
var Me;
(function (r) {
  ((r[(r.audAllowed = 0)] = "audAllowed"),
    (r[(r.beforeFirstVcl = 1)] = "beforeFirstVcl"),
    (r[(r.afterFirstVcl = 2)] = "afterFirstVcl"),
    (r[(r.eoBitstreamAllowed = 3)] = "eoBitstreamAllowed"),
    (r[(r.noMoreDataAllowed = 4)] = "noMoreDataAllowed"));
})(Me || (Me = {}));
const $c = (r, e) => {
    const t = new Set();
    let i = Me.audAllowed;
    for (const s of ur(r, e)) {
      if (i === Me.noMoreDataAllowed) {
        t.add(s.offset);
        continue;
      }
      const a = Hi(r[s.offset]);
      if (i === Me.eoBitstreamAllowed && a !== 37) {
        t.add(s.offset);
        continue;
      }
      let o = !1;
      (a === 35
        ? i > Me.audAllowed
          ? (o = !0)
          : (i = Me.beforeFirstVcl)
        : a <= 31
          ? i > Me.afterFirstVcl
            ? (o = !0)
            : (i = Me.afterFirstVcl)
          : a === 36
            ? i !== Me.afterFirstVcl
              ? (o = !0)
              : (i = Me.eoBitstreamAllowed)
            : a === 37
              ? i < Me.afterFirstVcl
                ? (o = !0)
                : (i = Me.noMoreDataAllowed)
              : a === 32 || a === 33 || a === 34 || a === 39 || (a >= 41 && a <= 44) || (a >= 48 && a <= 55)
                ? i > Me.beforeFirstVcl
                  ? (o = !0)
                  : (i = Me.beforeFirstVcl)
                : (a === 38 || a === 40 || (a >= 45 && a <= 47) || (a >= 56 && a <= 63)) &&
                  i < Me.afterFirstVcl &&
                  (o = !0),
        o && t.add(s.offset));
    }
    if (t.size === 0) return null;
    const n = [];
    for (const s of ur(r, e)) t.has(s.offset) || n.push(r.subarray(s.offset, s.offset + s.length));
    return Vc(n, e);
  },
  Yc = {
    1: { colourPrimaries: 5, transferCharacteristics: 6, matrixCoefficients: 5 },
    2: { colourPrimaries: 1, transferCharacteristics: 1, matrixCoefficients: 1 },
    3: { colourPrimaries: 6, transferCharacteristics: 6, matrixCoefficients: 6 },
    4: { colourPrimaries: 7, transferCharacteristics: 7, matrixCoefficients: 7 },
    5: { colourPrimaries: 9, transferCharacteristics: 14, matrixCoefficients: 9 },
    7: { colourPrimaries: 1, transferCharacteristics: 13, matrixCoefficients: 0 },
  },
  Ua = (r) => {
    const e = new ie(r);
    if (e.readBits(2) !== 2) return null;
    const i = e.readBits(1),
      s = (e.readBits(1) << 1) + i;
    if (
      (s === 3 && e.skipBits(1),
      e.readBits(1) === 1 || e.readBits(1) !== 0 || (e.skipBits(2), e.readBits(24) !== 4817730))
    )
      return null;
    let u = 8;
    s >= 2 && (u = e.readBits(1) ? 12 : 10);
    const l = e.readBits(3);
    let f = 0,
      d = 0;
    if (l !== 7)
      if (((d = e.readBits(1)), s === 1 || s === 3)) {
        const T = e.readBits(1),
          C = e.readBits(1);
        ((f = !T && !C ? 3 : T && !C ? 2 : 1), e.skipBits(1));
      } else f = 1;
    else ((f = 3), (d = 1), (s === 1 || s === 3) && e.skipBits(1));
    const h = e.readBits(16),
      p = e.readBits(16),
      g = h + 1,
      m = p + 1,
      k = g * m;
    let S = ve(pr).level;
    for (const I of pr)
      if (k <= I.maxPictureSize) {
        S = I.level;
        break;
      }
    const w = Yc[l],
      P = (w == null ? void 0 : w.colourPrimaries) ?? 2,
      b = (w == null ? void 0 : w.transferCharacteristics) ?? 2,
      x = (w == null ? void 0 : w.matrixCoefficients) ?? 2;
    return {
      profile: s,
      level: S,
      bitDepth: u,
      chromaSubsampling: f,
      videoFullRangeFlag: d,
      colourPrimaries: P,
      transferCharacteristics: b,
      matrixCoefficients: x,
    };
  },
  Qc = (r) => r.colourPrimaries !== 2 || r.transferCharacteristics !== 2 || r.matrixCoefficients !== 2,
  Ha = function* (r) {
    const e = new ie(r),
      t = () => {
        let i = 0;
        for (let n = 0; n < 8; n++) {
          const s = e.readAlignedByte();
          if (((i += (s & 127) * 2 ** (n * 7)), !(s & 128))) break;
          if (n === 7 && s & 128) return null;
        }
        return i > 2 ** 32 - 1 ? null : i;
      };
    for (; e.getBitsLeft() >= 8; ) {
      e.skipBits(1);
      const i = e.readBits(4),
        n = e.readBits(1),
        s = e.readBits(1);
      (e.skipBits(1), n && e.skipBits(8));
      let a;
      if (s) {
        const o = t();
        if (o === null) return;
        a = o;
      } else a = Math.floor(e.getBitsLeft() / 8);
      (v(e.pos % 8 === 0), yield { type: i, data: r.subarray(e.pos / 8, e.pos / 8 + a) }, e.skipBits(a * 8));
    }
  },
  dr = (r) => {
    for (const { type: e, data: t } of Ha(r)) {
      if (e !== 1) continue;
      const i = new ie(t),
        n = i.readBits(3);
      i.readBits(1);
      const s = i.readBits(1);
      let a = 0,
        o = 0,
        c = 0;
      if (s) a = i.readBits(5);
      else {
        const C = i.readBits(1);
        let _ = 0;
        if (C) {
          if ((i.skipBits(32), i.skipBits(32), i.readBits(1))) {
            let H = 0;
            for (; H < 32 && !i.readBits(1); ) H++;
            H < 32 && i.skipBits(H);
          }
          ((_ = i.readBits(1)), _ && ((c = i.readBits(5)), i.skipBits(32), i.skipBits(5), i.skipBits(5)));
        }
        const B = i.readBits(1),
          R = i.readBits(5);
        for (let M = 0; M <= R; M++) {
          i.skipBits(12);
          const H = i.readBits(5);
          if ((M === 0 && (a = H), H > 7)) {
            const W = i.readBits(1);
            M === 0 && (o = W);
          }
          if (_ && i.readBits(1)) {
            const K = c + 1;
            (i.skipBits(K), i.skipBits(K), i.skipBits(1));
          }
          B && i.readBits(1) && i.skipBits(4);
        }
      }
      const u = i.readBits(4),
        l = i.readBits(4),
        f = u + 1;
      i.skipBits(f);
      const d = l + 1;
      i.skipBits(d);
      let h = 0;
      if (
        (s ? (h = 0) : (h = i.readBits(1)),
        h && (i.skipBits(4), i.skipBits(3)),
        i.skipBits(1),
        i.skipBits(1),
        i.skipBits(1),
        !s)
      ) {
        (i.skipBits(1), i.skipBits(1), i.skipBits(1), i.skipBits(1));
        const C = i.readBits(1);
        C && (i.skipBits(1), i.skipBits(1));
        const _ = i.readBits(1);
        let B = 0;
        (_ ? (B = 2) : (B = i.readBits(1)), B > 0 && (i.readBits(1) || i.skipBits(1)), C && i.skipBits(3));
      }
      (i.skipBits(1), i.skipBits(1), i.skipBits(1));
      const p = i.readBits(1);
      let g = 8;
      n === 2 && p ? (g = i.readBits(1) ? 12 : 10) : n <= 2 && (g = p ? 10 : 8);
      let m = 0;
      n !== 1 && (m = i.readBits(1));
      let k = 2,
        S = 2,
        w = 2;
      i.readBits(1) && ((k = i.readBits(8)), (S = i.readBits(8)), (w = i.readBits(8)));
      let b = 0,
        x = 1,
        I = 1,
        T = 0;
      return (
        m
          ? (b = i.readBits(1))
          : k === 1 && S === 13 && w === 0
            ? ((b = 1), (x = 0), (I = 0))
            : ((b = i.readBits(1)),
              n === 0
                ? ((x = 1), (I = 1))
                : n === 1
                  ? ((x = 0), (I = 0))
                  : g === 12
                    ? ((x = i.readBits(1)), (I = x ? i.readBits(1) : 0))
                    : ((x = 1), (I = 0)),
              x && I && (T = i.readBits(2))),
        {
          profile: n,
          level: a,
          tier: o,
          bitDepth: g,
          monochrome: m,
          chromaSubsamplingX: x,
          chromaSubsamplingY: I,
          chromaSamplePosition: T,
          videoFullRangeFlag: b,
          colourPrimaries: k,
          transferCharacteristics: S,
          matrixCoefficients: w,
        }
      );
    }
    return null;
  },
  La = (r) => r.colourPrimaries !== 2 || r.transferCharacteristics !== 2 || r.matrixCoefficients !== 2,
  Va = (r) => {
    if (r.length < 28) return null;
    const t = ce(r);
    return t.getUint32(4) !== 1768124518 || t.getUint16(8) < 20
      ? null
      : {
          fullRange: !1,
          colourPrimaries: t.getUint8(22),
          transferCharacteristics: t.getUint8(23),
          matrixCoefficients: t.getUint8(24),
        };
  },
  Zc = (r) => {
    if (r.byteLength < 19) throw new Error("Invalid Opus identification header: too short.");
    const e = ce(r),
      t = e.getUint8(9),
      i = e.getUint16(10, !0),
      n = e.getUint32(12, !0),
      s = e.getInt16(16, !0),
      a = e.getUint8(18);
    let o = null;
    return (
      a && (o = r.subarray(19)),
      {
        outputChannelCount: t,
        preSkip: i,
        inputSampleRate: n,
        outputGain: s,
        channelMappingFamily: a,
        channelMappingTable: o,
      }
    );
  },
  Jc = [
    480, 960, 1920, 2880, 480, 960, 1920, 2880, 480, 960, 1920, 2880, 480, 960, 480, 960, 120, 240, 480, 960, 120, 240,
    480, 960, 120, 240, 480, 960, 120, 240, 480, 960,
  ],
  el = (r) => {
    const e = r[0] >> 3,
      t = r[0] & 3;
    let i;
    return (t === 0 ? (i = 1) : t === 1 || t === 2 ? (i = 2) : (i = r[1] & 63), { durationInSamples: Jc[e] * i });
  },
  tl = (r) => {
    if (r.length < 7) throw new Error("Setup header is too short.");
    if (r[0] !== 5) throw new Error("Wrong packet type in Setup header.");
    if (String.fromCharCode(...r.slice(1, 7)) !== "vorbis")
      throw new Error("Invalid packet signature in Setup header.");
    const t = r.length,
      i = new Uint8Array(t);
    for (let f = 0; f < t; f++) i[f] = r[t - 1 - f];
    const n = new ie(i);
    let s = 0;
    for (; n.getBitsLeft() > 97; )
      if (n.readBits(1) === 1) {
        s = n.pos;
        break;
      }
    if (s === 0) throw new Error("Invalid Setup header: framing bit not found.");
    let a = 0,
      o = !1,
      c = 0;
    for (; n.getBitsLeft() >= 97; ) {
      const f = n.pos,
        d = n.readBits(8),
        h = n.readBits(16),
        p = n.readBits(16);
      if (d > 63 || h !== 0 || p !== 0) {
        n.pos = f;
        break;
      }
      if ((n.skipBits(1), a++, a > 64)) break;
      n.clone().readBits(6) + 1 === a && ((o = !0), (c = a));
    }
    if (!o) throw new Error("Invalid Setup header: mode header not found.");
    if (c > 63) throw new Error(`Unsupported mode count: ${c}.`);
    const u = c;
    ((n.pos = 0), n.skipBits(s));
    const l = Array(u).fill(0);
    for (let f = u - 1; f >= 0; f--) (n.skipBits(40), (l[f] = n.readBits(1)));
    return { modeBlockflags: l };
  },
  Fn = (r, e, t) => {
    switch (r) {
      case "avc": {
        for (const i of Ma(t, e)) {
          const n = t[i.offset],
            s = Di(n);
          if (s >= Ce.NON_IDR_SLICE && s <= Ce.SLICE_DPC) return "delta";
          if (s === Ce.IDR) return "key";
          if (s === Ce.SEI && !Ti()) {
            const a = t.subarray(i.offset, i.offset + i.length),
              o = Cr(a);
            let c = 1;
            do {
              let u = 0;
              for (;;) {
                const d = o[c++];
                if (d === void 0 || ((u += d), d < 255)) break;
              }
              let l = 0;
              for (;;) {
                const d = o[c++];
                if (d === void 0 || ((l += d), d < 255)) break;
              }
              if (u === 6) {
                const d = new ie(o);
                d.pos = 8 * c;
                let h = -1;
                try {
                  h = L(d);
                } catch {}
                const p = d.readBits(1);
                if (h === 0 && p === 1) return "key";
              }
              c += l;
            } while (c < o.length - 1);
          }
        }
        return "delta";
      }
      case "hevc": {
        for (const i of ur(t, e)) {
          const n = Hi(t[i.offset]);
          if (n < pe.BLA_W_LP) return "delta";
          if (n <= pe.RSV_IRAP_VCL23) return "key";
        }
        return "delta";
      }
      case "vp8":
        return (t[0] & 1) === 0 ? "key" : "delta";
      case "vp9": {
        const i = new ie(t);
        if (i.readBits(2) !== 2) return null;
        const n = i.readBits(1);
        return (
          (i.readBits(1) << 1) + n === 3 && i.skipBits(1),
          i.readBits(1) ? null : i.readBits(1) === 0 ? "key" : "delta"
        );
      }
      case "av1": {
        let i = !1;
        for (const { type: n, data: s } of Ha(t))
          if (n === 1) {
            const a = new ie(s);
            (a.skipBits(4), (i = !!a.readBits(1)));
          } else if (n === 3 || n === 6 || n === 7) {
            if (i) return "key";
            const a = new ie(s);
            if (a.readBits(1)) return null;
            const c = a.readBits(2),
              u = a.readBits(1);
            return c === 0 && u === 1 ? "key" : "delta";
          }
        return null;
      }
      case "prores":
        return "key";
      default:
        (_t(r), v(!1));
    }
  },
  il = (r, e) => {
    if (r === "vp8") return (e[0] >> 4) & 1;
    if (r === "vp9") {
      const t = (n) => {
          const s = new ie(n);
          s.skipBits(2);
          const a = s.readBits(1),
            o = s.readBits(1);
          return (a === 1 && o === 1 && s.skipBits(1), s.readBits(1) === 1 ? !0 : (s.skipBits(1), s.readBits(1) === 1));
        },
        i = e[e.length - 1];
      if ((i & 224) === 192) {
        const n = (i & 7) + 1,
          s = ((i >> 3) & 3) + 1,
          a = e.length - (2 + n * s);
        if (e[a] === i) {
          let o = 0,
            c = 0;
          for (let u = 0; u < n; u++) {
            let l = 0;
            for (let f = 0; f < s; f++) l += e[a + 1 + u * s + f] * 2 ** (8 * f);
            (t(e.subarray(c, c + l)) && o++, (c += l));
          }
          return o;
        }
      }
      return t(e) ? 1 : 0;
    }
    return 1;
  },
  qa = (r, e) => (r === "truehd" ? ((e.byteLength >= 8 ? ce(e).getUint32(4) : null) === zc ? "key" : "delta") : "key");
var ci;
(function (r) {
  ((r[(r.STREAMINFO = 0)] = "STREAMINFO"),
    (r[(r.VORBIS_COMMENT = 4)] = "VORBIS_COMMENT"),
    (r[(r.PICTURE = 6)] = "PICTURE"));
})(ci || (ci = {}));
const un = (r, e) => {
    var o, c;
    const t = ce(r);
    let i = 0;
    if (r.length < 4) return;
    const n = t.getUint32(i, !0);
    i += 4;
    const s = Be.decode(r.subarray(i, i + n));
    if (((i += n), n > 0 && (e.raw ?? (e.raw = {}), (o = e.raw).vendor ?? (o.vendor = s)), i + 4 > r.length)) return;
    const a = t.getUint32(i, !0);
    i += 4;
    for (let u = 0; u < a && !(i + 4 > r.length); u++) {
      const l = t.getUint32(i, !0);
      i += 4;
      const f = Be.decode(r.subarray(i, i + l));
      i += l;
      const d = f.indexOf("=");
      if (d === -1) continue;
      const h = f.slice(0, d).toUpperCase(),
        p = f.slice(d + 1);
      switch (
        (e.raw ?? (e.raw = {}),
        Array.isArray(e.raw[h])
          ? e.raw[h].push(p)
          : typeof e.raw[h] == "string"
            ? (e.raw[h] = [e.raw[h], p])
            : ((c = e.raw)[h] ?? (c[h] = p)),
        h)
      ) {
        case "TITLE":
          e.title ?? (e.title = p);
          break;
        case "DESCRIPTION":
          e.description ?? (e.description = p);
          break;
        case "ARTIST":
          e.artist ?? (e.artist = p);
          break;
        case "ALBUM":
          e.album ?? (e.album = p);
          break;
        case "ALBUMARTIST":
          e.albumArtist ?? (e.albumArtist = p);
          break;
        case "COMMENT":
          e.comment ?? (e.comment = p);
          break;
        case "LYRICS":
          e.lyrics ?? (e.lyrics = p);
          break;
        case "TRACKNUMBER":
          {
            const g = p.split("/"),
              m = Number.parseInt(g[0], 10),
              k = g[1] && Number.parseInt(g[1], 10);
            (Number.isInteger(m) && m > 0 && (e.trackNumber ?? (e.trackNumber = m)),
              k && Number.isInteger(k) && k > 0 && (e.tracksTotal ?? (e.tracksTotal = k)));
          }
          break;
        case "TRACKTOTAL":
          {
            const g = Number.parseInt(p, 10);
            Number.isInteger(g) && g > 0 && (e.tracksTotal ?? (e.tracksTotal = g));
          }
          break;
        case "DISCNUMBER":
          {
            const g = p.split("/"),
              m = Number.parseInt(g[0], 10),
              k = g[1] && Number.parseInt(g[1], 10);
            (Number.isInteger(m) && m > 0 && (e.discNumber ?? (e.discNumber = m)),
              k && Number.isInteger(k) && k > 0 && (e.discsTotal ?? (e.discsTotal = k)));
          }
          break;
        case "DISCTOTAL":
          {
            const g = Number.parseInt(p, 10);
            Number.isInteger(g) && g > 0 && (e.discsTotal ?? (e.discsTotal = g));
          }
          break;
        case "DATE":
          {
            const g = fi(p);
            g && (e.date ?? (e.date = g));
          }
          break;
        case "BPM":
          {
            const g = Number.parseInt(p, 10);
            Number.isInteger(g) && g > 0 && (e.beatsPerMinute ?? (e.beatsPerMinute = g));
          }
          break;
        case "GENRE":
          e.genre ?? (e.genre = p);
          break;
        case "METADATA_BLOCK_PICTURE":
          try {
            const g = va(p),
              m = ce(g),
              k = m.getUint32(0, !1),
              S = m.getUint32(4, !1),
              w = Be.decode(g.subarray(8, 8 + S)),
              P = m.getUint32(8 + S, !1),
              b = Be.decode(g.subarray(12 + S, 12 + S + P)),
              x = m.getUint32(S + P + 28),
              I = g.subarray(S + P + 32, S + P + 32 + x);
            (e.images ?? (e.images = []),
              e.images.push({
                data: I,
                mimeType: w,
                kind: k === 3 ? "coverFront" : k === 4 ? "coverBack" : "unknown",
                name: void 0,
                description: b || void 0,
              }));
          } catch {}
          break;
      }
    }
  },
  Mn = [2, 1, 2, 3, 3, 4, 4, 5],
  rl = (r) => {
    if (r.length < 7 || r[0] !== 11 || r[1] !== 119) return null;
    const e = new ie(r);
    (e.skipBits(16), e.skipBits(16));
    const t = e.readBits(2);
    if (t === 3) return null;
    const i = e.readBits(6),
      n = e.readBits(5);
    if (n > 8) return null;
    const s = e.readBits(3),
      a = e.readBits(3);
    ((a & 1) !== 0 && a !== 1 && e.skipBits(2), (a & 4) !== 0 && e.skipBits(2), a === 2 && e.skipBits(2));
    const o = e.readBits(1),
      c = Math.floor(i / 2);
    return { fscod: t, bsid: n, bsmod: s, acmod: a, lfeon: o, bitRateCode: c };
  },
  nl = [
    128,
    138,
    192,
    128,
    140,
    192,
    160,
    174,
    240,
    160,
    176,
    240,
    192,
    208,
    288,
    192,
    210,
    288,
    224,
    242,
    336,
    224,
    244,
    336,
    256,
    278,
    384,
    256,
    280,
    384,
    320,
    348,
    480,
    320,
    350,
    480,
    384,
    416,
    288 * 2,
    384,
    418,
    288 * 2,
    448,
    486,
    336 * 2,
    448,
    488,
    336 * 2,
    256 * 2,
    278 * 2,
    384 * 2,
    256 * 2,
    279 * 2,
    384 * 2,
    320 * 2,
    348 * 2,
    480 * 2,
    320 * 2,
    349 * 2,
    480 * 2,
    384 * 2,
    417 * 2,
    576 * 2,
    384 * 2,
    418 * 2,
    576 * 2,
    448 * 2,
    487 * 2,
    672 * 2,
    448 * 2,
    488 * 2,
    672 * 2,
    512 * 2,
    557 * 2,
    768 * 2,
    512 * 2,
    558 * 2,
    768 * 2,
    640 * 2,
    696 * 2,
    960 * 2,
    640 * 2,
    697 * 2,
    960 * 2,
    768 * 2,
    835 * 2,
    1152 * 2,
    768 * 2,
    836 * 2,
    1152 * 2,
    896 * 2,
    975 * 2,
    1344 * 2,
    896 * 2,
    976 * 2,
    1344 * 2,
    1024 * 2,
    1114 * 2,
    1536 * 2,
    1024 * 2,
    1115 * 2,
    1536 * 2,
    1152 * 2,
    1253 * 2,
    1728 * 2,
    1152 * 2,
    1254 * 2,
    1728 * 2,
    1280 * 2,
    1393 * 2,
    1920 * 2,
    1280 * 2,
    1394 * 2,
    1920 * 2,
  ],
  sl = 1536,
  Dn = [1, 2, 3, 6],
  al = (r) => {
    if (r.length < 6 || r[0] !== 11 || r[1] !== 119) return null;
    const e = new ie(r);
    e.skipBits(16);
    const t = e.readBits(2);
    if ((e.skipBits(3), t !== 0 && t !== 2)) return null;
    const i = e.readBits(11),
      n = e.readBits(2);
    let s = 0,
      a;
    n === 3 ? ((s = e.readBits(2)), (a = 3)) : (a = e.readBits(2));
    const o = e.readBits(3),
      c = e.readBits(1),
      u = e.readBits(5);
    if (u < 11 || u > 16) return null;
    const l = Dn[a];
    let f;
    n < 3 ? (f = Pr[n] / 1e3) : (f = Aa[s] / 1e3);
    const d = Math.round(((i + 1) * f) / (l * 16)),
      h = 0;
    let p = 0,
      g = 0,
      m = 2 * (i + 1);
    for (; m + 2 <= r.length && (e.seekToByte(m), !(e.readBits(16) !== 2935 || e.readBits(2) !== 1)); ) {
      e.skipBits(3);
      const S = e.readBits(11);
      e.skipBits(4);
      const w = e.readBits(3);
      if (
        (e.skipBits(11),
        e.readBits(1) && e.skipBits(8),
        w === 0 && (e.skipBits(5), e.readBits(1) && e.skipBits(8)),
        e.readBits(1))
      ) {
        const P = e.readBits(16);
        for (let b = 0; b < 8; b++) P & (1 << (10 - b)) && (g |= 1 << b);
        P & 2 && (g |= 256);
      }
      (p++, (m += 2 * (S + 1)));
    }
    return {
      dataRate: d,
      substreams: [{ fscod: n, fscod2: s, bsid: u, bsmod: h, acmod: o, lfeon: c, numDepSub: p, chanLoc: g }],
    };
  },
  ol = (r) => {
    const e = [];
    let t = 0;
    for (; t < r.length; ) {
      if (t + 6 > r.length || r[t] !== 11 || r[t + 1] !== 119) return null;
      const i = r[t + 2] >> 6,
        n = ((r[t + 2] & 7) << 8) | r[t + 3],
        a = r[t + 4] >> 6 === 3 ? 3 : (r[t + 4] >> 4) & 3,
        o = r[t + 5] >> 3,
        c = 2 * (n + 1);
      if (o <= 10 || t + c > r.length) return null;
      if (i === 1) {
        const u = ve(e);
        if (!u) return null;
        u.size += c;
      } else e.push({ offset: t, size: c, blockCount: Dn[a] });
      t += c;
    }
    return e;
  },
  cl = (r) => {
    if (r.length < 2) return null;
    const e = new ie(r),
      t = e.readBits(13),
      i = e.readBits(3),
      n = [];
    for (let s = 0; s <= i && !(Math.ceil(e.pos / 8) + 3 > r.length); s++) {
      const a = e.readBits(2),
        o = e.readBits(5);
      (e.skipBits(1), e.skipBits(1));
      const c = e.readBits(3),
        u = e.readBits(3),
        l = e.readBits(1);
      e.skipBits(3);
      const f = e.readBits(4);
      let d = 0;
      (f > 0 ? (d = e.readBits(9)) : e.skipBits(1),
        n.push({ fscod: a, fscod2: null, bsid: o, bsmod: c, acmod: u, lfeon: l, numDepSub: f, chanLoc: d }));
    }
    return n.length === 0 ? null : { dataRate: t, substreams: n };
  },
  Wa = (r) => {
    const e = r.substreams[0];
    return (v(e), e.fscod < 3 ? Pr[e.fscod] : e.fscod2 !== null && e.fscod2 < 3 ? Aa[e.fscod2] : null);
  },
  Xa = (r) => {
    const e = r.substreams[0];
    v(e);
    let t = Mn[e.acmod] + e.lfeon;
    if (e.numDepSub > 0) {
      const i = [2, 2, 1, 1, 2, 2, 2, 1, 1];
      for (let n = 0; n < 9; n++) e.chanLoc & (1 << n) && (t += i[n]);
    }
    return t;
  },
  ll = 1683496997,
  ir = 18,
  dn = 10,
  ul = 4096,
  us = 32,
  ja = 20,
  dl = 8,
  fl = [0, 8e3, 16e3, 32e3, 0, 0, 11025, 22050, 44100, 0, 0, 12e3, 24e3, 48e3, 96e3, 192e3],
  hl = [
    32e3, 56e3, 64e3, 96e3, 112e3, 128e3, 192e3, 224e3, 256e3, 32e4, 384e3, 448e3, 512e3, 576e3, 64e4, 768e3, 96e4,
    1024e3, 1152e3, 128e4, 1344e3, 1408e3, 1411200, 1472e3, 1536e3, 192e4, 2048e3, 3072e3, 384e4, 0, 0, 0,
  ],
  ml = [16, 16, 20, 20, 0, 24, 24, 0],
  fr = [1, 2, 2, 2, 2, 3, 3, 4, 4, 5, 6, 6, 6, 7, 8, 8],
  pl = [1, 2, 2, 2, 2, 3, 18, 19, 6, 7, 518, 323, 83, 519, 582, 535],
  gl = 8,
  kl = 44646,
  yl = [32e3, 44100, 48e3, 0],
  bl = [8e3, 16e3, 32e3, 64e3, 128e3, 22050, 44100, 88200, 176400, 352800, 12e3, 24e3, 48e3, 96e3, 192e3, 384e3],
  Sl = [512, 1024, 2048, 4096],
  Ka = (r) => {
    const e = $a(r),
      t = ce(r);
    let i = e ? Math.ceil(e.frameSize / 4) * 4 : 0,
      n = null;
    for (; i + 4 <= r.length && t.getUint32(i) === ll; ) {
      const a = rr(r.subarray(i));
      if (!a) break;
      (n ?? (n = a), (i += a.frameSize));
    }
    if (e)
      return {
        frameSize: n ? i : e.frameSize,
        sampleRate: e.sampleRate,
        numberOfChannels: e.numberOfChannels,
        sampleCount: e.sampleCount,
        channelLayout: e.channelLayout,
        pcmResolution: e.pcmResolution,
        bitRate: e.bitRate,
        core: e,
        hasExtensions: n !== null,
      };
    if (!(n != null && n.asset)) return null;
    const { asset: s } = n;
    return {
      frameSize: i,
      sampleRate: s.sampleRate,
      numberOfChannels: s.numberOfChannels,
      sampleCount: s.sampleCount,
      channelLayout: s.channelLayout,
      pcmResolution: s.pcmResolution,
      bitRate: 0,
      core: null,
      hasExtensions: !0,
    };
  },
  Ga = (r) => {
    const e = Ka(r);
    return e != null && e.core ? (e.hasExtensions ? "dtsh" : "dtsc") : null;
  },
  $a = (r) => {
    if (r.length < ir || r[0] !== 127 || r[1] !== 254 || r[2] !== 128 || r[3] !== 1) return null;
    const e = new ie(r);
    if ((e.skipBits(32), e.skipBits(1), e.readBits(5) !== us - 1)) return null;
    const t = e.readBits(1),
      i = e.readBits(7) + 1;
    if (i % dl !== 0) return null;
    const n = e.readBits(14) + 1;
    if (n < 96) return null;
    const s = e.readBits(6);
    if (s >= fr.length) return null;
    const a = fl[e.readBits(4)];
    if (a === 0) return null;
    const o = hl[e.readBits(5)];
    if (e.readBits(1) !== 0) return null;
    e.skipBits(4);
    const c = e.readBits(3),
      u = e.readBits(1);
    e.skipBits(1);
    const l = e.readBits(2);
    if (l === 3) return null;
    (e.skipBits(1), t && e.skipBits(16), e.skipBits(7));
    const f = ml[e.readBits(3)];
    if (f === 0) return null;
    const d = l !== 0;
    return {
      frameSize: n,
      sampleRate: a,
      numberOfChannels: fr[s] + (d ? 1 : 0),
      sampleCount: i * us,
      channelLayout: pl[s] | (d ? gl : 0),
      amode: s,
      lfePresent: d,
      bitRate: o,
      pcmResolution: f,
      extAudioId: u ? c : null,
    };
  },
  rr = (r) => {
    if (r.length < dn || r[0] !== 100 || r[1] !== 88 || r[2] !== 32 || r[3] !== 37) return null;
    const e = new ie(r);
    (e.skipBits(32), e.skipBits(8));
    const t = e.readBits(2),
      i = e.readBits(1),
      n = 8 + 4 * i,
      s = 16 + 4 * i;
    e.skipBits(n);
    const a = e.readBits(s) + 1,
      o = { frameSize: a, asset: null };
    if (!e.readBits(1)) return o;
    const c = yl[e.readBits(2)],
      u = 512 * (e.readBits(3) + 1);
    e.readBits(1) && e.skipBits(36);
    const l = e.readBits(3) + 1,
      f = e.readBits(3) + 1,
      d = [];
    for (let k = 0; k < l; k++) d.push(e.readBits(t + 1));
    for (const k of d) e.skipBits(8 * sn(k));
    if (e.readBits(1)) {
      e.skipBits(2);
      const k = (e.readBits(2) + 1) << 2,
        S = e.readBits(2) + 1;
      e.skipBits(S * k);
    }
    for (let k = 0; k < f; k++) e.skipBits(s);
    (e.skipBits(9),
      e.skipBits(3),
      e.readBits(1) && e.skipBits(4),
      e.readBits(1) && e.skipBits(24),
      e.readBits(1) && e.skipBits(8 * (e.readBits(10) + 1)));
    const h = e.readBits(5) + 1,
      p = bl[e.readBits(4)],
      g = e.readBits(8) + 1;
    let m = 0;
    if (e.readBits(1) && (g > 2 && e.skipBits(1), g > 6 && e.skipBits(1), e.readBits(1))) {
      const k = (e.readBits(2) + 1) << 2;
      m = e.readBits(k);
    }
    return c === 0 || e.getBitsLeft() < 0
      ? o
      : {
          frameSize: a,
          asset: {
            sampleRate: p,
            numberOfChannels: g,
            sampleCount: Math.round((u * p) / c),
            channelLayout: m,
            pcmResolution: h,
          },
        };
  },
  wl = (r) => {
    if (r.length < ja) return null;
    const e = ce(r),
      t = e.getUint32(0);
    if (t === 0) return null;
    const i = new ie(r);
    i.seekToByte(13);
    const n = i.readBits(2);
    i.skipBits(5);
    const s = i.readBits(1),
      a = i.readBits(6);
    (i.skipBits(14), i.skipBits(1), i.skipBits(3));
    const o = i.readBits(16);
    let c = null;
    return (
      o !== 0 ? (c = Tl(o)) : a < fr.length && (c = fr[a] + s),
      {
        sampleRate: t,
        maxBitrate: e.getUint32(4),
        avgBitrate: e.getUint32(8),
        pcmSampleDepth: r[12],
        sampleCount: Sl[n],
        channelLayout: o,
        numberOfChannels: c,
      }
    );
  },
  Tl = (r) => sn(r) + sn(r & kl);
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ var xl = function (r, e, t) {
    if (e != null) {
      if (typeof e != "object" && typeof e != "function") throw new TypeError("Object expected.");
      var i, n;
      if (t) {
        if (!Symbol.asyncDispose) throw new TypeError("Symbol.asyncDispose is not defined.");
        i = e[Symbol.asyncDispose];
      }
      if (i === void 0) {
        if (!Symbol.dispose) throw new TypeError("Symbol.dispose is not defined.");
        ((i = e[Symbol.dispose]), t && (n = i));
      }
      if (typeof i != "function") throw new TypeError("Object not disposable.");
      (n &&
        (i = function () {
          try {
            n.call(this);
          } catch (s) {
            return Promise.reject(s);
          }
        }),
        r.stack.push({ value: e, dispose: i, async: t }));
    } else t && r.stack.push({ async: !0 });
    return e;
  },
  Pl = (function (r) {
    return function (e) {
      function t(a) {
        ((e.error = e.hasError ? new r(a, e.error, "An error was suppressed during disposal.") : a), (e.hasError = !0));
      }
      var i,
        n = 0;
      function s() {
        for (; (i = e.stack.pop()); )
          try {
            if (!i.async && n === 1) return ((n = 0), e.stack.push(i), Promise.resolve().then(s));
            if (i.dispose) {
              var a = i.dispose.call(i.value);
              if (i.async)
                return (
                  (n |= 2),
                  Promise.resolve(a).then(s, function (o) {
                    return (t(o), s());
                  })
                );
            } else n |= 1;
          } catch (o) {
            t(o);
          }
        if (n === 1) return e.hasError ? Promise.reject(e.error) : Promise.resolve();
        if (e.hasError) throw e.error;
      }
      return s();
    };
  })(
    typeof SuppressedError == "function"
      ? SuppressedError
      : function (r, e, t) {
          var i = new Error(t);
          return ((i.name = "SuppressedError"), (i.error = r), (i.suppressed = e), i);
        },
  );
Pn();
let ds = -1 / 0,
  fs = -1 / 0,
  Dt = null;
typeof FinalizationRegistry < "u" &&
  (Dt = new FinalizationRegistry((r) => {
    const e = performance.now();
    r.type === "video"
      ? (e - ds >= 1e3 &&
          ($._error(
            "A VideoSample was garbage collected without first being closed. For proper resource management, make sure to call close() on all your VideoSamples as soon as you're done using them.",
          ),
          (ds = e)),
        typeof VideoFrame < "u" && r.data instanceof VideoFrame && r.data.close())
      : (e - fs >= 1e3 &&
          ($._error(
            "An AudioSample was garbage collected without first being closed. For proper resource management, make sure to call close() on all your AudioSamples as soon as you're done using them.",
          ),
          (fs = e)),
        typeof AudioData < "u" && r.data instanceof AudioData && r.data.close());
  }));
class Ft {
  constructor() {
    ((this._referenceCount = 0), (this._lastAllocationBuffer = null));
  }
}
const fn = [
    "I420",
    "I420P10",
    "I420P12",
    "I420A",
    "I420AP10",
    "I420AP12",
    "I422",
    "I422P10",
    "I422P12",
    "I422A",
    "I422AP10",
    "I422AP12",
    "I444",
    "I444P10",
    "I444P12",
    "I444A",
    "I444AP10",
    "I444AP12",
    "NV12",
    "RGBA",
    "RGBX",
    "BGRA",
    "BGRX",
  ],
  Il = new Set(fn);
class Ze {
  get codedWidth() {
    return this.visibleRect.width;
  }
  get codedHeight() {
    return this.visibleRect.height;
  }
  get displayWidth() {
    return this.rotation % 180 === 0 ? this.squarePixelWidth : this.squarePixelHeight;
  }
  get displayHeight() {
    return this.rotation % 180 === 0 ? this.squarePixelHeight : this.squarePixelWidth;
  }
  get microsecondTimestamp() {
    return Math.trunc(si * this.timestamp);
  }
  get microsecondDuration() {
    return Math.trunc(si * this.duration);
  }
  get hasAlpha() {
    return this.format && this.format.includes("A");
  }
  constructor(e, t) {
    var i, n, s, a, o, c, u, l;
    if (
      ((this._closed = !1),
      e instanceof ArrayBuffer ||
        (typeof SharedArrayBuffer < "u" && e instanceof SharedArrayBuffer) ||
        ArrayBuffer.isView(e))
    ) {
      if (!t || typeof t != "object") throw new TypeError("init must be an object.");
      if (t.format === void 0 || !Il.has(t.format)) throw new TypeError("init.format must be one of: " + fn.join(", "));
      if (!Number.isInteger(t.codedWidth) || t.codedWidth <= 0)
        throw new TypeError("init.codedWidth must be a positive integer.");
      if (!Number.isInteger(t.codedHeight) || t.codedHeight <= 0)
        throw new TypeError("init.codedHeight must be a positive integer.");
      if (t.rotation !== void 0 && ![0, 90, 180, 270].includes(t.rotation))
        throw new TypeError("init.rotation, when provided, must be 0, 90, 180, or 270.");
      if (t.flip !== void 0 && typeof t.flip != "boolean")
        throw new TypeError("init.flip, when provided, must be a boolean.");
      if (!Number.isFinite(t.timestamp)) throw new TypeError("init.timestamp must be a number.");
      if (t.duration !== void 0 && (!Number.isFinite(t.duration) || t.duration < 0))
        throw new TypeError("init.duration, when provided, must be a non-negative number.");
      if (t.layout !== void 0) {
        if (!Array.isArray(t.layout)) throw new TypeError("init.layout, when provided, must be an array.");
        for (const p of t.layout) {
          if (!p || typeof p != "object" || Array.isArray(p))
            throw new TypeError("Each entry in init.layout must be an object.");
          if (!Number.isInteger(p.offset) || p.offset < 0)
            throw new TypeError("plane.offset must be a non-negative integer.");
          if (!Number.isInteger(p.stride) || p.stride < 0)
            throw new TypeError("plane.stride must be a non-negative integer.");
        }
        const h = Oi(t.format).length;
        if (t.layout.length !== h) throw new TypeError(`init.layout must have ${h} entries for format ${t.format}.`);
      }
      if (
        (t.visibleRect !== void 0 && Wr(t.visibleRect),
        t.displayWidth !== void 0 && (!Number.isInteger(t.displayWidth) || t.displayWidth <= 0))
      )
        throw new TypeError("init.displayWidth, when provided, must be a positive integer.");
      if (t.displayHeight !== void 0 && (!Number.isInteger(t.displayHeight) || t.displayHeight <= 0))
        throw new TypeError("init.displayHeight, when provided, must be a positive integer.");
      if ((t.displayWidth !== void 0) != (t.displayHeight !== void 0))
        throw new TypeError("init.displayWidth and init.displayHeight must be either both provided or both omitted.");
      ((this.format = t.format),
        (this.rotation = t.rotation ?? 0),
        (this.flip = t.flip ?? !1),
        (this.timestamp = t.timestamp),
        (this.duration = t.duration ?? 0));
      const f = t.layout ?? _l(t.format, t.codedWidth, t.codedHeight);
      let d = t.colorSpace ?? null;
      (d === null &&
        (this.format === "RGBA" || this.format === "RGBX" || this.format === "BGRA" || this.format === "BGRX"
          ? (d = { primaries: "bt709", transfer: "iec61966-2-1", matrix: "rgb", fullRange: !0 })
          : (d = { primaries: "bt709", transfer: "bt709", matrix: "bt709", fullRange: !1 })),
        (this.visibleRect = {
          left: ((i = t.visibleRect) == null ? void 0 : i.left) ?? 0,
          top: ((n = t.visibleRect) == null ? void 0 : n.top) ?? 0,
          width: ((s = t.visibleRect) == null ? void 0 : s.width) ?? t.codedWidth,
          height: ((a = t.visibleRect) == null ? void 0 : a.height) ?? t.codedHeight,
        }),
        t.displayWidth !== void 0
          ? ((this.squarePixelWidth = this.rotation % 180 === 0 ? t.displayWidth : t.displayHeight),
            (this.squarePixelHeight = this.rotation % 180 === 0 ? t.displayHeight : t.displayWidth))
          : ((this.squarePixelWidth = this.visibleRect.width), (this.squarePixelHeight = this.visibleRect.height)),
        (this._data = t._doNotCopy ? $e(e) : $e(e).slice()),
        (this._layout = f),
        (this.colorSpace = new qr(d)));
    } else if (typeof VideoFrame < "u" && e instanceof VideoFrame) {
      if (e.codedWidth === 0) throw new TypeError("data must not be a closed VideoFrame.");
      if ((t == null ? void 0 : t.rotation) !== void 0 && ![0, 90, 180, 270].includes(t.rotation))
        throw new TypeError("init.rotation, when provided, must be 0, 90, 180, or 270.");
      if ((t == null ? void 0 : t.flip) !== void 0 && typeof t.flip != "boolean")
        throw new TypeError("init.flip, when provided, must be a boolean.");
      if ((t == null ? void 0 : t.timestamp) !== void 0 && !Number.isFinite(t == null ? void 0 : t.timestamp))
        throw new TypeError("init.timestamp, when provided, must be a number.");
      if ((t == null ? void 0 : t.duration) !== void 0 && (!Number.isFinite(t.duration) || t.duration < 0))
        throw new TypeError("init.duration, when provided, must be a non-negative number.");
      ((t == null ? void 0 : t.visibleRect) !== void 0 && Wr(t.visibleRect),
        (this._data = e),
        (this._layout = null),
        (this.format = e.format),
        (this.visibleRect = {
          left: ((o = e.visibleRect) == null ? void 0 : o.x) ?? 0,
          top: ((c = e.visibleRect) == null ? void 0 : c.y) ?? 0,
          width: ((u = e.visibleRect) == null ? void 0 : u.width) ?? e.codedWidth,
          height: ((l = e.visibleRect) == null ? void 0 : l.height) ?? e.codedHeight,
        }),
        (this.rotation = (t == null ? void 0 : t.rotation) ?? 0),
        (this.flip = (t == null ? void 0 : t.flip) ?? !1),
        (this.squarePixelWidth = e.displayWidth),
        (this.squarePixelHeight = e.displayHeight),
        (this.timestamp = (t == null ? void 0 : t.timestamp) ?? e.timestamp / 1e6),
        (this.duration = (t == null ? void 0 : t.duration) ?? (e.duration ?? 0) / 1e6));
      const { primaries: f, transfer: d, matrix: h, fullRange: p } = e.colorSpace;
      this.colorSpace = new qr({
        primaries: f !== null && f in gr ? f : null,
        transfer: d !== null && d in kr ? d : null,
        matrix: h !== null && h in yr ? h : null,
        fullRange: p,
      });
    } else if (
      (typeof HTMLImageElement < "u" && e instanceof HTMLImageElement) ||
      (typeof SVGImageElement < "u" && e instanceof SVGImageElement) ||
      (typeof ImageBitmap < "u" && e instanceof ImageBitmap) ||
      (typeof HTMLVideoElement < "u" && e instanceof HTMLVideoElement) ||
      (typeof HTMLCanvasElement < "u" && e instanceof HTMLCanvasElement) ||
      (typeof OffscreenCanvas < "u" && e instanceof OffscreenCanvas)
    ) {
      if (!t || typeof t != "object") throw new TypeError("init must be an object.");
      if (t.rotation !== void 0 && ![0, 90, 180, 270].includes(t.rotation))
        throw new TypeError("init.rotation, when provided, must be 0, 90, 180, or 270.");
      if (t.flip !== void 0 && typeof t.flip != "boolean")
        throw new TypeError("init.flip, when provided, must be a boolean.");
      if (!Number.isFinite(t.timestamp)) throw new TypeError("init.timestamp must be a number.");
      if (t.duration !== void 0 && (!Number.isFinite(t.duration) || t.duration < 0))
        throw new TypeError("init.duration, when provided, must be a non-negative number.");
      if ((t.visibleRect !== void 0 && Wr(t.visibleRect), typeof VideoFrame < "u"))
        return new Ze(
          new VideoFrame(e, {
            timestamp: Math.trunc(t.timestamp * si),
            duration: Math.trunc((t.duration ?? 0) * si) || void 0,
            visibleRect: t.visibleRect && {
              x: t.visibleRect.left,
              y: t.visibleRect.top,
              width: t.visibleRect.width,
              height: t.visibleRect.height,
            },
          }),
          t,
        );
      let f = 0,
        d = 0;
      if (
        ("naturalWidth" in e
          ? ((f = e.naturalWidth), (d = e.naturalHeight))
          : "videoWidth" in e
            ? ((f = e.videoWidth), (d = e.videoHeight))
            : "width" in e && ((f = Number(e.width)), (d = Number(e.height))),
        !f || !d)
      )
        throw new TypeError("Could not determine dimensions.");
      const h = t.visibleRect ?? { left: 0, top: 0, width: f, height: d },
        p = new OffscreenCanvas(h.width, h.height),
        g = p.getContext("2d", { alpha: bc(), willReadFrequently: !0 });
      if (!g)
        throw new Error(
          "OffscreenCanvas must have support for the '2d' context in order to create a VideoSample from this data.",
        );
      (g.drawImage(e, -h.left, -h.top),
        (this._data = p),
        (this._layout = null),
        (this.format = "RGBX"),
        (this.visibleRect = { left: 0, top: 0, width: h.width, height: h.height }),
        (this.squarePixelWidth = h.width),
        (this.squarePixelHeight = h.height),
        (this.rotation = t.rotation ?? 0),
        (this.flip = t.flip ?? !1),
        (this.timestamp = t.timestamp),
        (this.duration = t.duration ?? 0),
        (this.colorSpace = new qr({ matrix: "rgb", primaries: "bt709", transfer: "iec61966-2-1", fullRange: !0 })));
    } else if (e instanceof Ft) {
      if (!t || typeof t != "object") throw new TypeError("init must be an object.");
      if (t.rotation !== void 0 && ![0, 90, 180, 270].includes(t.rotation))
        throw new TypeError("init.rotation, when provided, must be 0, 90, 180, or 270.");
      if (t.flip !== void 0 && typeof t.flip != "boolean")
        throw new TypeError("init.flip, when provided, must be a boolean.");
      if (!Number.isFinite(t.timestamp)) throw new TypeError("init.timestamp must be a number.");
      if (t.duration !== void 0 && (!Number.isFinite(t.duration) || t.duration < 0))
        throw new TypeError("init.duration, when provided, must be a non-negative number.");
      if (((this.format = e.getFormat()), this.format !== null && !fn.includes(this.format)))
        throw new TypeError("getFormat() must return a VideoSamplePixelFormat or null.");
      if (
        ((this.visibleRect = { left: 0, top: 0, width: e.getCodedWidth(), height: e.getCodedHeight() }),
        !Number.isInteger(this.visibleRect.width) || this.visibleRect.width <= 0)
      )
        throw new TypeError("getCodedWidth() must return a positive integer.");
      if (!Number.isInteger(this.visibleRect.height) || this.visibleRect.height <= 0)
        throw new TypeError("getCodedHeight() must return a positive integer.");
      if (
        ((this.squarePixelWidth = e.getSquarePixelWidth()),
        !Number.isInteger(this.squarePixelWidth) || this.squarePixelWidth <= 0)
      )
        throw new TypeError("getSquarePixelWidth() must return a positive integer.");
      if (
        ((this.squarePixelHeight = e.getSquarePixelHeight()),
        !Number.isInteger(this.squarePixelHeight) || this.squarePixelHeight <= 0)
      )
        throw new TypeError("getSquarePixelHeight() must return a positive integer.");
      ((this.rotation = t.rotation ?? 0),
        (this.flip = t.flip ?? !1),
        (this.timestamp = t.timestamp),
        (this.duration = t.duration ?? 0),
        (this.colorSpace = e.getColorSpace()),
        (this._data = e),
        e._referenceCount++);
    } else throw new TypeError("Invalid data type: Must be a BufferSource, CanvasImageSource, or VideoSampleResource.");
    ((this.encodeOptions = (t == null ? void 0 : t.encodeOptions) ?? {}),
      (this.pixelAspectRatio = In({
        num: this.squarePixelWidth * this.codedHeight,
        den: this.squarePixelHeight * this.codedWidth,
      })),
      Dt == null || Dt.register(this, { type: "video", data: this._data }, this));
  }
  clone() {
    if (this._closed) throw new Error("VideoSample is closed.");
    return (
      v(this._data !== null),
      this._data instanceof Ft
        ? new Ze(this._data, {
            timestamp: this.timestamp,
            duration: this.duration,
            rotation: this.rotation,
            flip: this.flip,
            encodeOptions: this.encodeOptions,
          })
        : yi(this._data)
          ? new Ze(this._data.clone(), {
              timestamp: this.timestamp,
              duration: this.duration,
              rotation: this.rotation,
              flip: this.flip,
              encodeOptions: this.encodeOptions,
            })
          : this._data instanceof Uint8Array
            ? (v(this._layout),
              new Ze(this._data, {
                format: this.format,
                layout: this._layout,
                codedWidth: this.codedWidth,
                codedHeight: this.codedHeight,
                timestamp: this.timestamp,
                duration: this.duration,
                colorSpace: this.colorSpace,
                rotation: this.rotation,
                flip: this.flip,
                visibleRect: this.visibleRect,
                displayWidth: this.displayWidth,
                displayHeight: this.displayHeight,
                encodeOptions: this.encodeOptions,
                _doNotCopy: !0,
              }))
            : new Ze(this._data, {
                format: this.format,
                codedWidth: this.codedWidth,
                codedHeight: this.codedHeight,
                timestamp: this.timestamp,
                duration: this.duration,
                colorSpace: this.colorSpace,
                rotation: this.rotation,
                flip: this.flip,
                visibleRect: this.visibleRect,
                displayWidth: this.displayWidth,
                displayHeight: this.displayHeight,
                encodeOptions: this.encodeOptions,
              })
    );
  }
  close() {
    this._closed ||
      (Dt == null || Dt.unregister(this),
      this._data instanceof Ft
        ? (this._data._referenceCount--, this._data._referenceCount === 0 && this._data.close())
        : yi(this._data)
          ? this._data.close()
          : (this._data = null),
      (this._closed = !0));
  }
  allocationSize(e = {}) {
    if ((ks(e), this._closed)) throw new Error("VideoSample is closed.");
    if ((e.format ?? this.format) == null) throw new Error("Cannot get allocation size when format is null.");
    return yi(this._data) ? this._data.allocationSize(e) : ys(this, e).allocationSize;
  }
  async copyTo(e, t = {}) {
    if (!lc(e)) throw new TypeError("destination must be an ArrayBuffer or an ArrayBuffer view.");
    if ((ks(t), this._closed)) throw new Error("VideoSample is closed.");
    if ((t.format ?? this.format) == null) throw new Error("Cannot copy video sample data when format is null.");
    if ((v(this._data !== null), yi(this._data))) return this._data.copyTo(e, t);
    if (
      t.format &&
      !["RGBA", "RGBX", "BGRA", "BGRX"].includes(this.format) &&
      ["RGBA", "RGBX", "BGRA", "BGRX"].includes(t.format)
    )
      if (this._data instanceof Ft) {
        const u = { stack: [], error: void 0, hasError: !1 };
        try {
          const l = xl(
            u,
            await this._data.toRgbSample(
              { timestamp: this.timestamp, duration: this.duration, rotation: this.rotation, flip: this.flip },
              t.colorSpace ?? "srgb",
            ),
            !1,
          );
          if (!(l instanceof Ze)) throw new TypeError("toRgbSample() must return a VideoSample.");
          if (!["RGBA", "RGBX", "BGRA", "BGRX"].includes(l.format))
            throw new Error(
              `Sample returned by toRgbSample was expected to have an RGB format, got '${l.format}' instead.`,
            );
          return await l.copyTo(e, t);
        } catch (l) {
          ((u.error = l), (u.hasError = !0));
        } finally {
          Pl(u);
        }
      } else {
        if (typeof VideoFrame > "u")
          throw new Error(
            "For this sample, converting from a non-RGB to an RGB format requires VideoFrame to be defined.",
          );
        const u = this.toVideoFrame();
        try {
          return await u.copyTo(e, t);
        } finally {
          u.close();
        }
      }
    const i = ys(this, t);
    v(this.format);
    const n = $e(e);
    if (n.byteLength < i.allocationSize)
      throw new TypeError(`Destination buffer too small. Required: ${i.allocationSize}, Available: ${n.byteLength}`);
    const s = Oi(this.format);
    let a;
    if (this._data instanceof Ft) {
      let u = this._data.getDataPlanes();
      if (
        (D(u) && (u = await u),
        !Array.isArray(u) ||
          u.some((l) => !(l.data instanceof Uint8Array) || !Number.isInteger(l.stride) || l.stride < 0))
      )
        throw new TypeError(
          'getDataPlanes() must return an array of objects with a Uint8Array "data" property and a non-negative integer "stride" property.',
        );
      a = u;
    } else if (this._data instanceof Uint8Array)
      (v(this._layout),
        v(this._layout.length === s.length),
        (a = this._layout.map((u, l) => {
          const f = Math.ceil((this.visibleRect.top + this.visibleRect.height) / s[l].heightDivisor);
          return { data: this._data.subarray(u.offset, u.offset + u.stride * f), stride: u.stride };
        })));
    else {
      const l = this._data.getContext("2d");
      v(l);
      const f = l.getImageData(0, 0, this.codedWidth, this.codedHeight);
      a = [{ data: $e(f.data), stride: 4 * this.codedWidth }];
    }
    const o = [],
      c = s.length;
    for (let u = 0; u < c; u++) {
      const l = i.computedLayouts[u],
        f = a[u].stride,
        d = a[u].data;
      let h = l.sourceTop * f;
      h += l.sourceLeftBytes;
      let p = l.destinationOffset;
      const g = l.sourceWidthBytes,
        m = { offset: p, stride: l.destinationStride };
      for (let k = 0; k < l.sourceHeight; k++) {
        if (h + g > d.byteLength) throw new Error("Source buffer OOB read.");
        if (p + g > n.byteLength) throw new Error("Destination buffer OOB write.");
        const S = d.subarray(h, h + g);
        (n.set(S, p), (h += f), (p += l.destinationStride));
      }
      o.push(m);
    }
    if (t.format !== void 0) {
      const u = this.format.startsWith("RGB") !== t.format.startsWith("RGB"),
        l = this.format.includes("X") && t.format.includes("A");
      if (u || l) {
        const f = i.computedLayouts[0];
        for (let d = 0; d < f.sourceHeight; d++) {
          const h = f.destinationOffset + d * f.destinationStride,
            p = h + f.sourceWidthBytes;
          for (let g = h; g < p; g += 4) {
            if (u) {
              const m = n[g],
                k = n[g + 2];
              ((n[g] = k), (n[g + 2] = m));
            }
            l && (n[g + 3] = 255);
          }
        }
      }
    }
    return o;
  }
  toVideoFrame() {
    if (this._closed) throw new Error("VideoSample is closed.");
    if ((v(this._data !== null), this._data instanceof Ft)) {
      if (this.format === null)
        throw new Error("Cannot convert a VideoSampleResource-backed VideoSample to VideoFrame if format is null.");
      const e = this._data.getDataPlanes();
      if (D(e))
        throw new Error(
          "Cannot convert a VideoSampleResource-backed VideoSample to VideoFrame if getDataPlanes() returns a promise.",
        );
      const t = e.reduce((a, o) => a + o.data.byteLength, 0),
        i = new Uint8Array(t);
      let n = 0;
      const s = [];
      for (const a of e) (i.set(a.data, n), s.push(n), (n += a.data.byteLength));
      return new VideoFrame(i, {
        format: this.format,
        layout: e.map((a, o) => ({ offset: s[o], stride: a.stride })),
        codedWidth: this.codedWidth,
        codedHeight: this.codedHeight,
        timestamp: this.microsecondTimestamp,
        duration: this.microsecondDuration || void 0,
        colorSpace: this.colorSpace,
        visibleRect: this.visibleRect,
        displayWidth: this.squarePixelWidth,
        displayHeight: this.squarePixelHeight,
      });
    } else
      return yi(this._data)
        ? new VideoFrame(this._data, {
            timestamp: this.microsecondTimestamp,
            duration: this.microsecondDuration || void 0,
          })
        : this._data instanceof Uint8Array
          ? (v(this._layout),
            new VideoFrame(this._data, {
              format: this.format,
              codedWidth: this.visibleRect.left + this.visibleRect.width,
              codedHeight: this.visibleRect.top + this.visibleRect.height,
              layout: this._layout,
              timestamp: this.microsecondTimestamp,
              duration: this.microsecondDuration || void 0,
              colorSpace: this.colorSpace,
              visibleRect: {
                x: this.visibleRect.left,
                y: this.visibleRect.top,
                width: this.visibleRect.width,
                height: this.visibleRect.height,
              },
              displayWidth: this.squarePixelWidth,
              displayHeight: this.squarePixelHeight,
            }))
          : new VideoFrame(this._data, {
              timestamp: this.microsecondTimestamp,
              duration: this.microsecondDuration || void 0,
            });
  }
  draw(e, t, i, n, s, a, o, c, u) {
    let l = 0,
      f = 0,
      d = this.displayWidth,
      h = this.displayHeight,
      p = 0,
      g = 0,
      m = this.displayWidth,
      k = this.displayHeight;
    if (
      (a !== void 0
        ? ((l = t), (f = i), (d = n), (h = s), (p = a), (g = o), c !== void 0 ? ((m = c), (k = u)) : ((m = d), (k = h)))
        : ((p = t), (g = i), n !== void 0 && ((m = n), (k = s))),
      !(
        (typeof CanvasRenderingContext2D < "u" && e instanceof CanvasRenderingContext2D) ||
        (typeof OffscreenCanvasRenderingContext2D < "u" && e instanceof OffscreenCanvasRenderingContext2D)
      ))
    )
      throw new TypeError("context must be a CanvasRenderingContext2D or OffscreenCanvasRenderingContext2D.");
    if (!Number.isFinite(l)) throw new TypeError("sx must be a number.");
    if (!Number.isFinite(f)) throw new TypeError("sy must be a number.");
    if (!Number.isFinite(d) || d < 0) throw new TypeError("sWidth must be a non-negative number.");
    if (!Number.isFinite(h) || h < 0) throw new TypeError("sHeight must be a non-negative number.");
    if (!Number.isFinite(p)) throw new TypeError("dx must be a number.");
    if (!Number.isFinite(g)) throw new TypeError("dy must be a number.");
    if (!Number.isFinite(m) || m < 0) throw new TypeError("dWidth must be a non-negative number.");
    if (!Number.isFinite(k) || k < 0) throw new TypeError("dHeight must be a non-negative number.");
    if (this._closed) throw new Error("VideoSample is closed.");
    ({ sx: l, sy: f, sWidth: d, sHeight: h } = this._unmapSourceRegion(l, f, d, h, this.rotation, this.flip));
    const S = this.toCanvasImageSource();
    e.save();
    const w = p + m / 2,
      P = g + k / 2;
    (e.translate(w, P), this.flip && e.scale(-1, 1), e.rotate((this.rotation * Math.PI) / 180));
    const b = this.rotation % 180 === 0 ? 1 : m / k;
    (e.scale(1 / b, b), e.drawImage(S, l, f, d, h, -m / 2, -k / 2, m, k), e.restore());
  }
  drawWithFit(e, t) {
    if (
      !(
        (typeof CanvasRenderingContext2D < "u" && e instanceof CanvasRenderingContext2D) ||
        (typeof OffscreenCanvasRenderingContext2D < "u" && e instanceof OffscreenCanvasRenderingContext2D)
      )
    )
      throw new TypeError("context must be a CanvasRenderingContext2D or OffscreenCanvasRenderingContext2D.");
    if (!t || typeof t != "object") throw new TypeError("options must be an object.");
    if (!["fill", "contain", "cover"].includes(t.fit))
      throw new TypeError("options.fit must be 'fill', 'contain', or 'cover'.");
    if (t.rotation !== void 0 && ![0, 90, 180, 270].includes(t.rotation))
      throw new TypeError("options.rotation, when provided, must be 0, 90, 180, or 270.");
    if (t.flip !== void 0 && typeof t.flip != "boolean")
      throw new TypeError("options.flip, when provided, must be a boolean.");
    t.crop !== void 0 && gs(t.crop, "options.");
    const i = e.canvas.width,
      n = e.canvas.height,
      s = t.rotation ?? this.rotation,
      a = t.flip ?? this.flip,
      [o, c] =
        s % 180 === 0
          ? [this.squarePixelWidth, this.squarePixelHeight]
          : [this.squarePixelHeight, this.squarePixelWidth];
    let u = t.crop;
    u && (u = ps(u, o, c));
    let l, f, d, h;
    const {
      sx: p,
      sy: g,
      sWidth: m,
      sHeight: k,
    } = this._unmapSourceRegion(
      (u == null ? void 0 : u.left) ?? 0,
      (u == null ? void 0 : u.top) ?? 0,
      (u == null ? void 0 : u.width) ?? o,
      (u == null ? void 0 : u.height) ?? c,
      s,
      a,
    );
    if (t.fit === "fill") ((l = 0), (f = 0), (d = i), (h = n));
    else {
      const [P, b] = u ? [u.width, u.height] : [o, c],
        x = t.fit === "contain" ? Math.min(i / P, n / b) : Math.max(i / P, n / b);
      ((d = P * x), (h = b * x), (l = (i - d) / 2), (f = (n - h) / 2));
    }
    const S = this.toCanvasImageSource();
    e.save();
    const w = s % 180 === 0 ? 1 : d / h;
    (e.translate(i / 2, n / 2),
      a && e.scale(-1, 1),
      e.rotate((s * Math.PI) / 180),
      e.scale(1 / w, w),
      e.translate(-i / 2, -n / 2),
      e.drawImage(S, p, g, m, k, l, f, d, h),
      e.restore());
  }
  _unmapSourceRegion(e, t, i, n, s, a) {
    return (
      a && (e = (s % 180 === 0 ? this.squarePixelWidth : this.squarePixelHeight) - e - i),
      s === 90
        ? ([e, t, i, n] = [t, this.squarePixelHeight - e - i, n, i])
        : s === 180
          ? ([e, t] = [this.squarePixelWidth - e - i, this.squarePixelHeight - t - n])
          : s === 270 && ([e, t, i, n] = [this.squarePixelWidth - t - n, e, n, i]),
      { sx: e, sy: t, sWidth: i, sHeight: n }
    );
  }
  _drawWithFitAndMipmapping(e, t, i) {
    const n = e.width,
      s = e.height,
      [a, o] =
        i.rotation % 180 === 0
          ? [this.squarePixelWidth, this.squarePixelHeight]
          : [this.squarePixelHeight, this.squarePixelWidth],
      c = i.crop ? i.crop.width : a,
      u = i.crop ? i.crop.height : o;
    let l = 0;
    2 * n < c && 2 * s < u && (l = Math.floor(Math.log2(Math.min(c / n, u / s))));
    const f = n * 2 ** l,
      d = s * 2 ** l,
      { canvas: h, context: p, isNew: g } = l > 0 ? ms(f, d) : { canvas: e, context: t, isNew: i.targetIsFresh };
    ((p.imageSmoothingQuality = "high"),
      i.fillBlack ? ((p.fillStyle = "black"), p.fillRect(0, 0, f, d)) : g || p.clearRect(0, 0, f, d),
      this.drawWithFit(p, { fit: i.fit, rotation: i.rotation, flip: i.flip, crop: i.crop }),
      (p.globalCompositeOperation = "copy"));
    for (let m = l; m > 1; m--) {
      const k = n * 2 ** m,
        S = s * 2 ** m;
      p.drawImage(h, 0, 0, k, S, 0, 0, k / 2, S / 2);
    }
    ((p.globalCompositeOperation = "source-over"),
      l > 0 &&
        ((t.imageSmoothingQuality = "high"),
        (t.globalCompositeOperation = "copy"),
        t.drawImage(h, 0, 0, 2 * n, 2 * s, 0, 0, n, s),
        (t.globalCompositeOperation = "source-over")));
  }
  toCanvasImageSource() {
    if (this._closed) throw new Error("VideoSample is closed.");
    if ((v(this._data !== null), this._data instanceof Ft || this._data instanceof Uint8Array)) {
      const e = this.toVideoFrame();
      return (queueMicrotask(() => e.close()), e);
    } else return this._data;
  }
  async transform(e) {
    if (!e || typeof e != "object") throw new TypeError("options must be an object.");
    if (e.width !== void 0 && (!Number.isInteger(e.width) || e.width <= 0))
      throw new TypeError("options.width, when provided, must be a positive integer.");
    if (e.height !== void 0 && (!Number.isInteger(e.height) || e.height <= 0))
      throw new TypeError("options.height, when provided, must be a positive integer.");
    if (e.roundDimensionsTo !== void 0 && (!Number.isInteger(e.roundDimensionsTo) || e.roundDimensionsTo <= 0))
      throw new TypeError("options.roundDimensionsTo, when provided, must be a positive integer.");
    if (e.fit !== void 0 && !["fill", "contain", "cover"].includes(e.fit))
      throw new TypeError('options.fit, when provided, must be one of "fill", "contain", or "cover".');
    if (e.width !== void 0 && e.height !== void 0 && e.fit === void 0)
      throw new TypeError(
        "When both options.width and options.height are provided, options.fit must also be provided.",
      );
    if (e.rotate !== void 0 && ![0, 90, 180, 270].includes(e.rotate))
      throw new TypeError("options.rotate, when provided, must be 0, 90, 180 or 270.");
    if (e.flip !== void 0 && typeof e.flip != "boolean")
      throw new TypeError("options.flip, when provided, must be a boolean.");
    if ((e.crop !== void 0 && gs(e.crop, "options."), e.alpha !== void 0 && !["keep", "discard"].includes(e.alpha)))
      throw new TypeError("options.alpha, when provided, must be 'keep' or 'discard'.");
    const { rotation: t, flip: i } = oc(this.rotation, this.flip, e.rotate ?? 0, e.flip ?? !1),
      [n, s] =
        t % 180 === 0
          ? [this.squarePixelWidth, this.squarePixelHeight]
          : [this.squarePixelHeight, this.squarePixelWidth];
    let a = e.crop;
    a && (a = ps(a, n, s));
    const o = a ? a.width : n,
      c = a ? a.height : s,
      u = o / c;
    let l, f;
    (e.width !== void 0 && e.height === void 0
      ? ((l = e.width), (f = l / u))
      : e.width === void 0 && e.height !== void 0
        ? ((f = e.height), (l = f * u))
        : e.width !== void 0 && e.height !== void 0
          ? ((l = e.width), (f = e.height))
          : ((l = o), (f = c)),
      (l = nn(l, e.roundDimensionsTo ?? 1)),
      (f = nn(f, e.roundDimensionsTo ?? 1)));
    const d = {
      width: l,
      height: f,
      fit: e.fit ?? "fill",
      rotation: t,
      flip: i,
      crop: a ?? { left: 0, top: 0, width: n, height: s },
      alpha: e.alpha ?? "keep",
    };
    for (const m of Cl) {
      let k = m(this, d);
      if ((D(k) && (k = await k), k !== null)) return k;
    }
    const { canvas: h, context: p, isNew: g } = ms(d.width, d.height);
    return (
      this._drawWithFitAndMipmapping(h, p, {
        fit: d.fit,
        rotation: d.rotation,
        flip: d.flip,
        crop: d.crop,
        targetIsFresh: g,
        fillBlack: d.alpha === "discard",
      }),
      new Ze(h, {
        timestamp: this.timestamp,
        duration: this.duration,
        rotation: 0,
        flip: !1,
        encodeOptions: this.encodeOptions,
      })
    );
  }
  setRotation(e) {
    if (![0, 90, 180, 270].includes(e)) throw new TypeError("newRotation must be 0, 90, 180, or 270.");
    this.rotation = e;
  }
  setFlip(e) {
    if (typeof e != "boolean") throw new TypeError("newFlip must be a boolean.");
    this.flip = e;
  }
  setTimestamp(e) {
    if (!Number.isFinite(e)) throw new TypeError("newTimestamp must be a number.");
    this.timestamp = e;
  }
  setDuration(e) {
    if (!Number.isFinite(e) || e < 0) throw new TypeError("newDuration must be a non-negative number.");
    this.duration = e;
  }
  setEncodeOptions(e) {
    if (!e || typeof e != "object") throw new TypeError("newEncodeOptions must be an object.");
    this.encodeOptions = e;
  }
  [Symbol.dispose]() {
    this.close();
  }
}
const Cl = [],
  vl = 3,
  ki = [];
let hs = 0;
const ms = (r, e) => {
  for (const n of ki)
    if (n.canvas.width === r && n.canvas.height === e)
      return ((n.age = hs++), { canvas: n.canvas, context: n.context, isNew: !1 });
  let t;
  if (typeof OffscreenCanvas < "u") t = new OffscreenCanvas(r, e);
  else {
    if (typeof window > "u" || typeof document > "u")
      throw new Error(
        "Cannot transform VideoSamples in this environment. Either run in an environment with OffscreenCanvas or HTMLCanvasElement, or supply a custom VideoSample transformer using registerVideoSampleTransformer().",
      );
    ((t = document.createElement("canvas")), (t.width = r), (t.height = e));
  }
  const i = t.getContext("2d", { alpha: !0, willReadFrequently: !1 });
  if (!i)
    throw new Error(
      "The '2d' canvas context is required to transform VideoSamples. Register a custom transformer using registerVideoSampleTransformer to work around this limitation.",
    );
  return (
    ki.length >= vl &&
      ki.splice(
        wr(ki, (n) => n.age),
        1,
      ),
    ki.push({ canvas: t, context: i, age: hs++ }),
    { canvas: t, context: i, isNew: !0 }
  );
};
class qr {
  constructor(e) {
    if (e !== void 0) {
      if (!e || typeof e != "object") throw new TypeError("init.colorSpace, when provided, must be an object.");
      const t = Object.keys(gr);
      if (e.primaries != null && !t.includes(e.primaries))
        throw new TypeError(`init.colorSpace.primaries, when provided, must be one of ${t.join(", ")}.`);
      const i = Object.keys(kr);
      if (e.transfer != null && !i.includes(e.transfer))
        throw new TypeError(`init.colorSpace.transfer, when provided, must be one of ${i.join(", ")}.`);
      const n = Object.keys(yr);
      if (e.matrix != null && !n.includes(e.matrix))
        throw new TypeError(`init.colorSpace.matrix, when provided, must be one of ${n.join(", ")}.`);
      if (e.fullRange != null && typeof e.fullRange != "boolean")
        throw new TypeError("init.colorSpace.fullRange, when provided, must be a boolean.");
    }
    ((this.primaries = (e == null ? void 0 : e.primaries) ?? null),
      (this.transfer = (e == null ? void 0 : e.transfer) ?? null),
      (this.matrix = (e == null ? void 0 : e.matrix) ?? null),
      (this.fullRange = (e == null ? void 0 : e.fullRange) ?? null));
  }
  toJSON() {
    return { primaries: this.primaries, transfer: this.transfer, matrix: this.matrix, fullRange: this.fullRange };
  }
}
const yi = (r) => typeof VideoFrame < "u" && r instanceof VideoFrame,
  ps = (r, e, t) => {
    const i = Math.min(r.left, e),
      n = Math.min(r.top, t),
      s = Math.min(r.width, e - i),
      a = Math.min(r.height, t - n);
    return (v(s >= 0), v(a >= 0), { left: i, top: n, width: s, height: a });
  },
  gs = (r, e) => {
    if (!r || typeof r != "object") throw new TypeError(e + "crop, when provided, must be an object.");
    if (!Number.isInteger(r.left) || r.left < 0) throw new TypeError(e + "crop.left must be a non-negative integer.");
    if (!Number.isInteger(r.top) || r.top < 0) throw new TypeError(e + "crop.top must be a non-negative integer.");
    if (!Number.isInteger(r.width) || r.width < 0)
      throw new TypeError(e + "crop.width must be a non-negative integer.");
    if (!Number.isInteger(r.height) || r.height < 0)
      throw new TypeError(e + "crop.height must be a non-negative integer.");
  },
  Wr = (r) => {
    if ((Ic(r, "init.visibleRect"), r.width === 0 || r.height === 0))
      throw new TypeError("init.visibleRect must not be empty.");
  },
  ks = (r) => {
    if (!r || typeof r != "object") throw new TypeError("options must be an object.");
    if (r.colorSpace !== void 0 && !["display-p3", "srgb"].includes(r.colorSpace))
      throw new TypeError("options.colorSpace, when provided, must be 'display-p3' or 'srgb'.");
    if (r.format !== void 0 && typeof r.format != "string")
      throw new TypeError("options.format, when provided, must be a string.");
    if (r.layout !== void 0) {
      if (!Array.isArray(r.layout)) throw new TypeError("options.layout, when provided, must be an array.");
      for (const e of r.layout) {
        if (!e || typeof e != "object") throw new TypeError("Each entry in options.layout must be an object.");
        if (!Number.isInteger(e.offset) || e.offset < 0)
          throw new TypeError("plane.offset must be a non-negative integer.");
        if (!Number.isInteger(e.stride) || e.stride < 0)
          throw new TypeError("plane.stride must be a non-negative integer.");
      }
    }
    if (r.rect !== void 0) {
      if (!r.rect || typeof r.rect != "object") throw new TypeError("options.rect, when provided, must be an object.");
      if (r.rect.x !== void 0 && (!Number.isInteger(r.rect.x) || r.rect.x < 0))
        throw new TypeError("options.rect.x, when provided, must be a non-negative integer.");
      if (r.rect.y !== void 0 && (!Number.isInteger(r.rect.y) || r.rect.y < 0))
        throw new TypeError("options.rect.y, when provided, must be a non-negative integer.");
      if (r.rect.width !== void 0 && (!Number.isInteger(r.rect.width) || r.rect.width < 0))
        throw new TypeError("options.rect.width, when provided, must be a non-negative integer.");
      if (r.rect.height !== void 0 && (!Number.isInteger(r.rect.height) || r.rect.height < 0))
        throw new TypeError("options.rect.height, when provided, must be a non-negative integer.");
    }
  },
  _l = (r, e, t) => {
    const i = Oi(r),
      n = [];
    let s = 0;
    for (const a of i) {
      const o = Math.ceil(e / a.widthDivisor),
        c = Math.ceil(t / a.heightDivisor),
        u = o * a.sampleBytes,
        l = u * c;
      (n.push({ offset: s, stride: u }), (s += l));
    }
    return n;
  },
  Oi = (r) => {
    const e = (t, i, n, s, a) => {
      const o = [
        { sampleBytes: t, widthDivisor: 1, heightDivisor: 1 },
        { sampleBytes: i, widthDivisor: n, heightDivisor: s },
        { sampleBytes: i, widthDivisor: n, heightDivisor: s },
      ];
      return (a && o.push({ sampleBytes: t, widthDivisor: 1, heightDivisor: 1 }), o);
    };
    switch (r) {
      case "I420":
        return e(1, 1, 2, 2, !1);
      case "I420P10":
      case "I420P12":
        return e(2, 2, 2, 2, !1);
      case "I420A":
        return e(1, 1, 2, 2, !0);
      case "I420AP10":
      case "I420AP12":
        return e(2, 2, 2, 2, !0);
      case "I422":
        return e(1, 1, 2, 1, !1);
      case "I422P10":
      case "I422P12":
        return e(2, 2, 2, 1, !1);
      case "I422A":
        return e(1, 1, 2, 1, !0);
      case "I422AP10":
      case "I422AP12":
        return e(2, 2, 2, 1, !0);
      case "I444":
        return e(1, 1, 1, 1, !1);
      case "I444P10":
      case "I444P12":
        return e(2, 2, 1, 1, !1);
      case "I444A":
        return e(1, 1, 1, 1, !0);
      case "I444AP10":
      case "I444AP12":
        return e(2, 2, 1, 1, !0);
      case "NV12":
        return [
          { sampleBytes: 1, widthDivisor: 1, heightDivisor: 1 },
          { sampleBytes: 2, widthDivisor: 2, heightDivisor: 2 },
        ];
      case "RGBA":
      case "RGBX":
      case "BGRA":
      case "BGRX":
        return [{ sampleBytes: 4, widthDivisor: 1, heightDivisor: 1 }];
      default:
        (_t(r), v(!1));
    }
  },
  ys = (r, e) => {
    const t = { x: r.visibleRect.left, y: r.visibleRect.top, width: r.visibleRect.width, height: r.visibleRect.height },
      i = e.rect,
      n = El(t, i, r.visibleRect.left + r.visibleRect.width, r.visibleRect.top + r.visibleRect.height, r.format),
      s = e.layout;
    let a;
    if (!e.format || e.format === r.format) a = r.format;
    else if (["RGBA", "RGBX", "BGRA", "BGRX"].includes(e.format)) a = e.format;
    else throw new Error("NotSupportedError: Invalid destination format.");
    return Rl(n, a, s);
  },
  El = (r, e, t, i, n) => {
    const s = { ...r };
    if (e !== void 0) {
      if (!e.width || !e.height) throw new TypeError("visibleRect dimensions cannot be zero.");
      if ((e.x || 0) + (e.width || 0) > t) throw new TypeError("visibleRect exceeds codedWidth.");
      if ((e.y || 0) + (e.height || 0) > i) throw new TypeError("visibleRect exceeds codedHeight.");
      ((s.x = e.x || 0), (s.y = e.y || 0), (s.width = e.width || 0), (s.height = e.height || 0));
    }
    if (!Bl(n, s)) throw new TypeError("visibleRect alignment is invalid for the format.");
    return s;
  },
  Bl = (r, e) => {
    if (r === null) return !0;
    const t = Oi(r);
    for (let i = 0; i < t.length; i++) {
      const n = t[i],
        s = n.widthDivisor,
        a = n.heightDivisor;
      if ((e.x || 0) % s !== 0 || (e.y || 0) % a !== 0) return !1;
    }
    return !0;
  },
  Rl = (r, e, t) => {
    const i = Oi(e),
      n = i.length;
    if (t !== void 0 && t.length !== n) throw new TypeError(`Layout must have ${n} planes.`);
    let s = 0;
    const a = [],
      o = [];
    for (let c = 0; c < n; c++) {
      const u = i[c],
        l = u.sampleBytes,
        f = u.widthDivisor,
        d = u.heightDivisor,
        h = {
          destinationOffset: 0,
          destinationStride: 0,
          sourceTop: 0,
          sourceHeight: 0,
          sourceLeftBytes: 0,
          sourceWidthBytes: 0,
        };
      if (
        ((h.sourceTop = Math.ceil(Math.trunc(r.y || 0) / d)),
        (h.sourceHeight = Math.ceil(Math.trunc(r.height || 0) / d)),
        (h.sourceLeftBytes = Math.floor(Math.trunc(r.x || 0) / f) * l),
        (h.sourceWidthBytes = Math.ceil(Math.trunc(r.width || 0) / f) * l),
        t !== void 0)
      ) {
        const m = t[c];
        if (m.stride < h.sourceWidthBytes) throw new TypeError(`Stride for plane ${c} is too small.`);
        ((h.destinationOffset = m.offset), (h.destinationStride = m.stride));
      } else ((h.destinationOffset = s), (h.destinationStride = h.sourceWidthBytes));
      const g = h.destinationStride * h.sourceHeight + h.destinationOffset;
      if (g > 4294967295) throw new TypeError("Allocation size exceeds limit.");
      (o.push(g), (s = Math.max(s, g)));
      for (let m = 0; m < c; m++) {
        const k = a[m];
        if (!(o[c] <= k.destinationOffset || o[m] <= h.destinationOffset)) throw new TypeError("Planes overlap.");
      }
      a.push(h);
    }
    return { allocationSize: s, computedLayouts: a };
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const Ya = [],
  Al = [];
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const He = new Uint8Array(0);
class _e {
  constructor(e, t, i, n, s = -1, a, o) {
    if (
      ((this.data = e),
      (this.type = t),
      (this.timestamp = i),
      (this.duration = n),
      (this.sequenceNumber = s),
      e === He && a === void 0)
    )
      throw new Error(
        "Internal error: byteLength must be explicitly provided when constructing metadata-only packets.",
      );
    if ((a === void 0 && (a = e.byteLength), !(e instanceof Uint8Array)))
      throw new TypeError("data must be a Uint8Array.");
    if (t !== "key" && t !== "delta") throw new TypeError('type must be either "key" or "delta".');
    if (!Number.isFinite(i)) throw new TypeError("timestamp must be a number.");
    if (!Number.isFinite(n) || n < 0) throw new TypeError("duration must be a non-negative number.");
    if (!Number.isFinite(s)) throw new TypeError("sequenceNumber must be a number.");
    if (!Number.isInteger(a) || a < 0) throw new TypeError("byteLength must be a non-negative integer.");
    if (o !== void 0 && (typeof o != "object" || !o))
      throw new TypeError("sideData, when provided, must be an object.");
    if ((o == null ? void 0 : o.alpha) !== void 0 && !(o.alpha instanceof Uint8Array))
      throw new TypeError("sideData.alpha, when provided, must be a Uint8Array.");
    if (
      (o == null ? void 0 : o.alphaByteLength) !== void 0 &&
      (!Number.isInteger(o.alphaByteLength) || o.alphaByteLength < 0)
    )
      throw new TypeError("sideData.alphaByteLength, when provided, must be a non-negative integer.");
    ((this.byteLength = a),
      (this.sideData = o ?? {}),
      this.sideData.alpha &&
        this.sideData.alphaByteLength === void 0 &&
        (this.sideData.alphaByteLength = this.sideData.alpha.byteLength));
  }
  get isMetadataOnly() {
    return this.data === He;
  }
  get microsecondTimestamp() {
    return Math.trunc(si * this.timestamp);
  }
  get microsecondDuration() {
    return Math.trunc(si * this.duration);
  }
  toEncodedVideoChunk() {
    if (this.isMetadataOnly) throw new TypeError("Metadata-only packets cannot be converted to a video chunk.");
    if (typeof EncodedVideoChunk > "u") throw new Error("EncodedVideoChunk is not available in this environment.");
    return new EncodedVideoChunk({
      data: this.data,
      type: this.type,
      timestamp: this.microsecondTimestamp,
      duration: this.microsecondDuration,
    });
  }
  alphaToEncodedVideoChunk(e = this.type) {
    if (!this.sideData.alpha) throw new TypeError("This packet does not contain alpha side data.");
    if (this.isMetadataOnly) throw new TypeError("Metadata-only packets cannot be converted to a video chunk.");
    if (typeof EncodedVideoChunk > "u") throw new Error("EncodedVideoChunk is not available in this environment.");
    return new EncodedVideoChunk({
      data: this.sideData.alpha,
      type: e,
      timestamp: this.microsecondTimestamp,
      duration: this.microsecondDuration,
    });
  }
  toEncodedAudioChunk() {
    if (this.isMetadataOnly) throw new TypeError("Metadata-only packets cannot be converted to an audio chunk.");
    if (typeof EncodedAudioChunk > "u") throw new Error("EncodedAudioChunk is not available in this environment.");
    return new EncodedAudioChunk({
      data: this.data,
      type: this.type,
      timestamp: this.microsecondTimestamp,
      duration: this.microsecondDuration,
    });
  }
  static fromEncodedChunk(e, t) {
    if (!(e instanceof EncodedVideoChunk || e instanceof EncodedAudioChunk))
      throw new TypeError("chunk must be an EncodedVideoChunk or EncodedAudioChunk.");
    const i = new Uint8Array(e.byteLength);
    return (e.copyTo(i), new _e(i, e.type, e.timestamp / 1e6, (e.duration ?? 0) / 1e6, void 0, void 0, t));
  }
  clone(e) {
    var t;
    if (e !== void 0 && (typeof e != "object" || e === null))
      throw new TypeError("options, when provided, must be an object.");
    if ((e == null ? void 0 : e.data) !== void 0 && !(e.data instanceof Uint8Array))
      throw new TypeError("options.data, when provided, must be a Uint8Array.");
    if ((e == null ? void 0 : e.type) !== void 0 && e.type !== "key" && e.type !== "delta")
      throw new TypeError('options.type, when provided, must be either "key" or "delta".');
    if ((e == null ? void 0 : e.timestamp) !== void 0 && !Number.isFinite(e.timestamp))
      throw new TypeError("options.timestamp, when provided, must be a number.");
    if ((e == null ? void 0 : e.duration) !== void 0 && !Number.isFinite(e.duration))
      throw new TypeError("options.duration, when provided, must be a number.");
    if ((e == null ? void 0 : e.sequenceNumber) !== void 0 && !Number.isFinite(e.sequenceNumber))
      throw new TypeError("options.sequenceNumber, when provided, must be a number.");
    if ((e == null ? void 0 : e.sideData) !== void 0 && (typeof e.sideData != "object" || e.sideData === null))
      throw new TypeError("options.sideData, when provided, must be an object.");
    return new _e(
      (e == null ? void 0 : e.data) ?? this.data,
      (e == null ? void 0 : e.type) ?? this.type,
      (e == null ? void 0 : e.timestamp) ?? this.timestamp,
      (e == null ? void 0 : e.duration) ?? this.duration,
      (e == null ? void 0 : e.sequenceNumber) ?? this.sequenceNumber,
      ((t = e == null ? void 0 : e.data) == null ? void 0 : t.byteLength) ?? this.byteLength,
      (e == null ? void 0 : e.sideData) ?? this.sideData,
    );
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ class St {
  constructor(e) {
    this.input = e;
  }
  dispose() {}
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const Fl = 2082844800,
  Ml = (r) => {
    let t = (r.hasVideo ? "video/" : r.hasAudio ? "audio/" : "application/") + (r.isQuickTime ? "quicktime" : "mp4");
    if (r.codecStrings.length > 0) {
      const i = [...new Set(r.codecStrings)];
      t += `; codecs="${i.join(", ")}"`;
    }
    return t;
  },
  Qa = (r) => {
    if (r.length < 24) throw new Error("Invalid pssh box: too small.");
    const e = ce(r);
    let t = 0;
    const i = e.getUint8(t);
    ((t += 1), (t += 3));
    const n = Ri(r.subarray(t, t + 16));
    t += 16;
    let s = null;
    if (i > 0) {
      const o = e.getUint32(t);
      if (((t += 4), t + 16 * o + 4 > r.length)) throw new Error("Invalid pssh box: key ID count exceeds box size.");
      if (o > 0) {
        s = [];
        for (let c = 0; c < o; c++) (s.push(Ri(r.subarray(t, t + 16))), (t += 16));
      }
    }
    const a = e.getUint32(t);
    return ((t += 4), { systemId: n, keyIds: s, data: r.slice(t, t + a) });
  },
  Za = (r, e) => {
    if (r.systemId !== e.systemId || !xc(r.data, e.data)) return !1;
    const t = r.keyIds,
      i = e.keyIds;
    return !t || !i ? t === i : t.length === i.length && t.every((n, s) => n === i[s]);
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const tt = 16,
  at = new Uint32Array(256),
  Jt = new Uint32Array(256),
  ei = new Uint32Array(256),
  ti = new Uint32Array(256),
  ii = new Uint32Array(256),
  Re = new Uint32Array(256),
  Ja = new Uint32Array(10);
let eo = !1;
const Dl = () => {
  const r = new Uint8Array(256),
    e = new Uint8Array(256),
    t = new Uint8Array(256);
  for (let s = 0, a = 1; s < 256; s++) ((t[s] = a), (e[a] = s), (a = a ^ (a << 1) ^ (a & 128 ? 283 : 0)));
  const i = (s, a) => (s && a ? t[(e[s] + e[a]) % 255] : 0);
  r[0] = 99;
  for (let s = 1; s < 256; s++) {
    const a = t[255 - e[s]];
    let o = a ^ (a << 1) ^ (a << 2) ^ (a << 3) ^ (a << 4);
    ((o = (o >>> 8) ^ (o & 255) ^ 99), (r[s] = o));
  }
  for (let s = 0; s < 256; s++) {
    const a = r[s],
      o = r.indexOf(s);
    ((at[s] = (a << 24) | (a << 16) | (a << 8) | a), (Re[s] = (o << 24) | (o << 16) | (o << 8) | o));
    const c = i(o, 14),
      u = i(o, 9),
      l = i(o, 13),
      f = i(o, 11),
      d = (c << 24) | (u << 16) | (l << 8) | f;
    ((Jt[s] = d), (ei[s] = (d >>> 8) | (d << 24)), (ti[s] = (d >>> 16) | (d << 16)), (ii[s] = (d >>> 24) | (d << 8)));
  }
  let n = 1;
  for (let s = 0; s < 10; s++) ((Ja[s] = n << 24), (n = (n << 1) ^ (n & 128 ? 283 : 0)));
  eo = !0;
};
class to {
  constructor() {
    ((this.roundkey = new Uint32Array(44)),
      (this.iv = new Uint32Array(tt / Uint32Array.BYTES_PER_ELEMENT)),
      (this.in = new Uint8Array(tt)),
      (this.out = new Uint8Array(tt)),
      (this.inView = new DataView(this.in.buffer)),
      (this.outView = new DataView(this.out.buffer)));
  }
  init({ key: e, iv: t }) {
    (v(e.byteLength === 16), v(t.byteLength === 16), eo || Dl());
    const i = new DataView(e.buffer, e.byteOffset, e.byteLength),
      n = new DataView(t.buffer, t.byteOffset, t.byteLength);
    ((this.roundkey[0] = i.getUint32(0, !1)),
      (this.roundkey[1] = i.getUint32(4, !1)),
      (this.roundkey[2] = i.getUint32(8, !1)),
      (this.roundkey[3] = i.getUint32(12, !1)),
      (this.iv[0] = n.getUint32(0, !1)),
      (this.iv[1] = n.getUint32(4, !1)),
      (this.iv[2] = n.getUint32(8, !1)),
      (this.iv[3] = n.getUint32(12, !1)));
    for (let s = 4; s < 44; s += 4) {
      const a = this.roundkey[s - 1];
      ((this.roundkey[s] =
        this.roundkey[s - 4] ^
        (at[(a >>> 16) & 255] & 4278190080) ^
        (at[(a >>> 8) & 255] & 16711680) ^
        (at[(a >>> 0) & 255] & 65280) ^
        (at[(a >>> 24) & 255] & 255) ^
        Ja[s / 4 - 1]),
        (this.roundkey[s + 1] = this.roundkey[s - 3] ^ this.roundkey[s]),
        (this.roundkey[s + 2] = this.roundkey[s - 2] ^ this.roundkey[s + 1]),
        (this.roundkey[s + 3] = this.roundkey[s - 1] ^ this.roundkey[s + 2]));
    }
    for (let s = 0, a = 40; s < a; s += 4, a -= 4)
      for (let o = 0; o < 4; o++) {
        const c = this.roundkey[s + o];
        ((this.roundkey[s + o] = this.roundkey[a + o]), (this.roundkey[a + o] = c));
      }
    for (let s = 4; s < 40; s += 4)
      for (let a = 0; a < 4; a++) {
        const o = this.roundkey[s + a];
        this.roundkey[s + a] =
          Jt[at[(o >>> 24) & 255] & 255] ^
          ei[at[(o >>> 16) & 255] & 255] ^
          ti[at[(o >>> 8) & 255] & 255] ^
          ii[at[(o >>> 0) & 255] & 255];
      }
  }
  decrypt() {
    let e = this.inView.getUint32(0, !1) ^ this.roundkey[0],
      t = this.inView.getUint32(4, !1) ^ this.roundkey[1],
      i = this.inView.getUint32(8, !1) ^ this.roundkey[2],
      n = this.inView.getUint32(12, !1) ^ this.roundkey[3];
    const s = this.inView.getUint32(0, !1),
      a = this.inView.getUint32(4, !1),
      o = this.inView.getUint32(8, !1),
      c = this.inView.getUint32(12, !1);
    let u, l, f, d;
    for (let k = 1; k < 10; k++) {
      const S = k * 4;
      ((u = Jt[e >>> 24] ^ ei[(n >>> 16) & 255] ^ ti[(i >>> 8) & 255] ^ ii[t & 255] ^ this.roundkey[S]),
        (l = Jt[t >>> 24] ^ ei[(e >>> 16) & 255] ^ ti[(n >>> 8) & 255] ^ ii[i & 255] ^ this.roundkey[S + 1]),
        (f = Jt[i >>> 24] ^ ei[(t >>> 16) & 255] ^ ti[(e >>> 8) & 255] ^ ii[n & 255] ^ this.roundkey[S + 2]),
        (d = Jt[n >>> 24] ^ ei[(i >>> 16) & 255] ^ ti[(t >>> 8) & 255] ^ ii[e & 255] ^ this.roundkey[S + 3]),
        (e = u),
        (t = l),
        (i = f),
        (n = d));
    }
    const h =
        (Re[(e >>> 24) & 255] & 4278190080) ^
        (Re[(n >>> 16) & 255] & 16711680) ^
        (Re[(i >>> 8) & 255] & 65280) ^
        (Re[(t >>> 0) & 255] & 255) ^
        this.roundkey[40],
      p =
        (Re[(t >>> 24) & 255] & 4278190080) ^
        (Re[(e >>> 16) & 255] & 16711680) ^
        (Re[(n >>> 8) & 255] & 65280) ^
        (Re[(i >>> 0) & 255] & 255) ^
        this.roundkey[41],
      g =
        (Re[(i >>> 24) & 255] & 4278190080) ^
        (Re[(t >>> 16) & 255] & 16711680) ^
        (Re[(e >>> 8) & 255] & 65280) ^
        (Re[(n >>> 0) & 255] & 255) ^
        this.roundkey[42],
      m =
        (Re[(n >>> 24) & 255] & 4278190080) ^
        (Re[(i >>> 16) & 255] & 16711680) ^
        (Re[(t >>> 8) & 255] & 65280) ^
        (Re[(e >>> 0) & 255] & 255) ^
        this.roundkey[43];
    (this.outView.setUint32(0, h ^ this.iv[0], !1),
      this.outView.setUint32(4, p ^ this.iv[1], !1),
      this.outView.setUint32(8, g ^ this.iv[2], !1),
      this.outView.setUint32(12, m ^ this.iv[3], !1),
      (this.iv[0] = s),
      (this.iv[1] = a),
      (this.iv[2] = o),
      (this.iv[3] = c));
  }
}
const Ol = (r, e, t) => {
  let i = !1,
    n = !1,
    s = 0;
  const a = 2 ** 16,
    o = 16,
    c = new to(),
    u = () => {
      n || ((n = !0), t());
    };
  return new ReadableStream({
    pull: async (l) => {
      try {
        const f = i ? null : Promise.resolve(e());
        f == null || f.catch(() => {});
        const d = a + o;
        let h = r.requestSliceRange(s, 0, d);
        if ((D(h) && (h = await h), !h || h.length === 0)) throw new Error("Invalid ciphertext.");
        const p = h.length;
        if (p % 16 !== 0) throw new Error("Invalid ciphertext.");
        const g = p === d ? p - o : p,
          m = X(h, g),
          k = new Uint8Array(g);
        f && (c.init(await f), (i = !0));
        for (let S = 0; S < g; S += 16) (c.in.set(m.subarray(S, S + 16)), c.decrypt(), k.set(c.out, S));
        if (g < p) (l.enqueue(k), (s += g));
        else {
          const S = k[g - 1];
          if (S === 0 || S > 16) throw new Error("Invalid PKCS#7 padding. Incorrect key or corrupted data.");
          const w = k.subarray(0, g - S);
          (l.enqueue(w), l.close(), u());
        }
      } catch (f) {
        throw (u(), f);
      }
    },
    cancel: () => {
      u();
    },
  });
};
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const bs = [2, 1, 1, 2, 2, 2, 2, 1, 1, 2, 2, 1, 1],
  Nl = 64;
class On extends St {
  constructor(e) {
    (super(e),
      (this.moovSlice = null),
      (this.currentTrack = null),
      (this.tracks = []),
      (this.idToTrack = new Map()),
      (this.metadataPromise = null),
      (this.movieTimescale = -1),
      (this.movieDurationInTimescale = -1),
      (this.movieMatrix = tn),
      (this.isQuickTime = !1),
      (this.metadataTags = {}),
      (this.currentMetadataKeys = null),
      (this.isFragmented = !1),
      (this.fragmentTrackDefaults = new Map()),
      (this.psshBoxes = []),
      (this.currentFragment = null),
      (this.isReadingTraf = !1),
      (this.currentFragmentTrackState = null),
      (this.lastReadFragment = null),
      (this.fragmentSummaries = new Map()),
      (this.decryptionKeyCache = new Map()),
      (this.boxNestingDepth = 0),
      (this.reader = e._reader));
  }
  async getTrackBackings() {
    return (await this.readMetadata(), this.tracks.map((e) => e.trackBacking));
  }
  async getMimeType() {
    await this.readMetadata();
    const e = await this.getTrackBackings(),
      t = await Promise.all(e.map((i) => i.getDecoderConfig().then((n) => (n == null ? void 0 : n.codec) ?? null)));
    return Ml({
      isQuickTime: this.isQuickTime,
      hasVideo: this.tracks.some((i) => {
        var n;
        return ((n = i.info) == null ? void 0 : n.type) === "video";
      }),
      hasAudio: this.tracks.some((i) => {
        var n;
        return ((n = i.info) == null ? void 0 : n.type) === "audio";
      }),
      codecStrings: t.filter(Boolean),
    });
  }
  async getMetadataTags() {
    return (await this.readMetadata(), this.metadataTags);
  }
  readMetadata() {
    return (
      this.metadataPromise ??
      (this.metadataPromise = (async () => {
        var n, s;
        let e = 0,
          t = !1,
          i = !1;
        for (;;) {
          let a = this.reader.requestSliceRange(e, ni, Ci);
          if ((D(a) && (a = await a), !a)) break;
          const o = e,
            c = xt(a);
          if (!c) break;
          if ((c.name === "ftyp" || c.name === "styp") && a.remainingLength >= 4) {
            const u = he(a, 4);
            this.isQuickTime = u === "qt  ";
          } else if (c.name === "moov") {
            let u = this.reader.requestSlice(a.filePos, c.contentSize);
            if ((D(u) && (u = await u), !u)) break;
            if (((this.moovSlice = u), this.readContiguousBoxes(this.moovSlice), this.movieTimescale === -1))
              throw new Error("Invalid moov box: missing mvhd box.");
            const l = (n = this.metadataTags.raw) == null ? void 0 : n.iTunSMPB;
            for (const f of this.tracks) {
              if (
                typeof l == "string" &&
                ((s = f.info) == null ? void 0 : s.type) === "audio" &&
                f.info.codec === "aac" &&
                f.timestampOffset === 0
              ) {
                const h = Number.parseInt(l.trim().split(/\s+/)[1] ?? "", 16);
                if (h > 0) {
                  const p = h / f.info.sampleRate;
                  f.timestampOffset = Math.round(p * f.timescale);
                }
              }
              const d = f.editListPreviousSegmentDurations / this.movieTimescale;
              f.timestampOffset -= Math.round(d * f.timescale);
            }
            ((t = this.isFragmented && this.reader.fileSize !== null && this.reader.fileSize > o + c.totalSize),
              (i = !0));
            break;
          } else if (c.name === "moof") {
            if (!this.input._initInput)
              throw new Error(
                '"moof" box encountered with no "moov" box present; this file is likely a Segment as described in ISO/IEC 14496-12 Section 8.16. A separate init file that contains a "moov" box is required to read this file, please provide it using InputOptions.initInput.',
              );
            (await this.copyMetadataFromInitInput(this.input._initInput), (t = !1), (i = !0));
            break;
          }
          e = o + c.totalSize;
        }
        if (!i) {
          if (!this.input._initInput) throw new Error('No "moov" box found; the file is invalid or incomplete.');
          await this.copyMetadataFromInitInput(this.input._initInput);
        }
        if (t) {
          v(this.reader.fileSize !== null);
          let a = this.reader.requestSlice(this.reader.fileSize - 4, 4);
          (D(a) && (a = await a), v(a));
          const o = U(a),
            c = this.reader.fileSize - o;
          if (c >= 0 && c <= this.reader.fileSize - Ci) {
            let u = this.reader.requestSliceRange(c, ni, Ci);
            if ((D(u) && (u = await u), u)) {
              const l = xt(u);
              if (l && l.name === "mfra") {
                let f = this.reader.requestSlice(u.filePos, l.contentSize);
                (D(f) && (f = await f), f && this.readContiguousBoxes(f));
              }
            }
          }
        }
        for (const a of this.tracks) {
          const o = a.fragmentLookupTable;
          o.sort((u, l) => u.timestamp - l.timestamp);
          let c = 0;
          for (const u of o) (c === 0 || u.timestamp !== o[c - 1].timestamp) && (o[c++] = u);
          o.length = c;
        }
      })())
    );
  }
  async copyMetadataFromInitInput(e) {
    const t = await e._getDemuxer();
    if (t.constructor !== On) throw new Error("Init input must match the input's format.");
    (await t.readMetadata(),
      (this.movieTimescale = t.movieTimescale),
      (this.movieDurationInTimescale = t.movieDurationInTimescale),
      (this.movieMatrix = t.movieMatrix),
      (this.metadataTags = t.metadataTags),
      (this.isFragmented = !0),
      (this.fragmentTrackDefaults = t.fragmentTrackDefaults),
      (this.psshBoxes = t.psshBoxes));
    for (const i of t.tracks) {
      const n = {
        id: i.id,
        demuxer: this,
        trackBacking: null,
        disposition: i.disposition,
        timescale: i.timescale,
        durationInMediaTimescale: i.durationInMediaTimescale,
        durationInMovieTimescale: i.durationInMovieTimescale,
        matrix: i.matrix,
        internalCodecId: i.internalCodecId,
        name: i.name,
        languageCode: i.languageCode,
        sampleTableByteOffset: null,
        sampleTable: null,
        fragmentLookupTable: [],
        fragmentPositionCache: [],
        editListPreviousSegmentDurations: i.editListPreviousSegmentDurations,
        timestampOffset: i.timestampOffset,
        encryptionInfo: i.encryptionInfo,
        encryptionAuxInfo: null,
        frmaCodecString: null,
        maxBitrate: i.maxBitrate,
        avgBitrate: i.avgBitrate,
        info: i.info,
      };
      if (i.trackBacking) {
        if ((v(n.info), n.info.type === "video" && n.info.width !== -1)) {
          const s = n;
          ((n.trackBacking = new Ss(s)), this.tracks.push(n), this.idToTrack.set(n.id, n));
        } else if (n.info.type === "audio" && n.info.numberOfChannels !== -1) {
          const s = n;
          ((n.trackBacking = new ws(s)), this.tracks.push(n), this.idToTrack.set(n.id, n));
        }
      }
    }
  }
  getSampleTableForTrack(e) {
    var c, u;
    if (e.sampleTable) return e.sampleTable;
    const t = {
      sampleTimingEntries: [],
      sampleCompositionTimeOffsets: [],
      sampleSizes: [],
      sampleCount: 0,
      cumulativeSampleSizes: null,
      keySampleIndices: null,
      chunkOffsets: [],
      sampleToChunk: [],
      sortedCompositionTimeOffsets: null,
    };
    if (((e.sampleTable = t), e.sampleTableByteOffset === null)) return t;
    v(this.moovSlice);
    const i = this.moovSlice.slice(e.sampleTableByteOffset);
    this.currentTrack = e;
    try {
      this.traverseBox(i);
    } catch (l) {
      throw ((e.sampleTable = null), l);
    } finally {
      this.currentTrack = null;
    }
    const n = ve(t.sampleTimingEntries),
      s = ne(t.sampleToChunk, t.chunkOffsets.length - 1, (l) => l.startChunkIndex),
      a = t.sampleToChunk[s];
    if (
      ((t.sampleCount = Math.min(
        t.sampleCount,
        n ? n.startIndex + n.count : 0,
        a ? a.startSampleIndex + (t.chunkOffsets.length - a.startChunkIndex) * a.samplesPerChunk : 0,
      )),
      Ps(t.sampleTimingEntries, t.sampleCount),
      Ps(t.sampleCompositionTimeOffsets, t.sampleCount),
      ((c = e.info) == null ? void 0 : c.type) === "audio" &&
        e.info.codec &&
        qi.includes(e.info.codec) &&
        t.sampleCompositionTimeOffsets.length === 0 &&
        t.sampleTimingEntries.length > 0)
    ) {
      v(((u = e.info) == null ? void 0 : u.type) === "audio");
      const l = Od(e.info.codec),
        f = [],
        d = [];
      for (let h = 0; h < t.sampleToChunk.length; h++) {
        const p = t.sampleToChunk[h],
          g = t.sampleToChunk[h + 1],
          m = Math.min(g ? g.startChunkIndex : 1 / 0, t.chunkOffsets.length) - p.startChunkIndex,
          k = d.length;
        for (let S = 0; S < m; S++) {
          const w = p.startSampleIndex + S * p.samplesPerChunk,
            P = w + p.samplesPerChunk,
            b = ne(t.sampleTimingEntries, w, (W) => W.startIndex),
            x = t.sampleTimingEntries[b],
            I = ne(t.sampleTimingEntries, P, (W) => W.startIndex),
            T = t.sampleTimingEntries[I],
            C = x.startDecodeTimestamp + (w - x.startIndex) * x.delta,
            B = T.startDecodeTimestamp + (P - T.startIndex) * T.delta - C,
            R = ve(f);
          R && R.delta === B
            ? R.count++
            : f.push({ startIndex: d.length, startDecodeTimestamp: C, count: 1, delta: B });
          const H = Math.round((B * e.info.sampleRate) / e.timescale) * l.sampleSize * e.info.numberOfChannels;
          d.push(H);
        }
        ((p.startSampleIndex = k), (p.samplesPerChunk = 1));
      }
      ((t.sampleTimingEntries = f), (t.sampleSizes = d), (t.sampleCount = d.length));
    }
    if (t.sampleCompositionTimeOffsets.length > 0) {
      const l = t.sampleCompositionTimeOffsets,
        f = ve(l),
        d = f.startIndex + f.count;
      d < t.sampleCount &&
        l.push({
          startIndex: d,
          count: t.sampleCount - d,
          offset: 0,
          startTimestamp: -1,
          lastTimestamp: -1,
          maxLastTimestamp: -1,
        });
      const h = l.filter((S) => S.count > 0),
        p = t.sampleTimingEntries;
      let g = 0;
      const m = (S) => {
        for (; g + 1 < p.length && p[g + 1].startIndex <= S; ) g++;
        const w = p[g];
        return w.startDecodeTimestamp + (S - w.startIndex) * w.delta;
      };
      for (const S of h) {
        const w = S.startIndex + S.count - 1;
        ((S.startTimestamp = m(S.startIndex) + S.offset), (S.lastTimestamp = m(w) + S.offset));
      }
      h.sort((S, w) => S.startTimestamp - w.startTimestamp || S.startIndex - w.startIndex);
      let k = -1 / 0;
      for (const S of h) ((k = Math.max(k, S.lastTimestamp)), (S.maxLastTimestamp = k));
      t.sortedCompositionTimeOffsets = h;
    }
    if (t.sampleSizes.length > 1) {
      t.cumulativeSampleSizes = [0];
      for (let l = 0; l < t.sampleSizes.length; l++)
        t.cumulativeSampleSizes.push(t.cumulativeSampleSizes[l] + t.sampleSizes[l]);
    }
    return t;
  }
  readFragment(e) {
    var i;
    if (((i = this.lastReadFragment) == null ? void 0 : i.moofOffset) === e) return this.lastReadFragment.promise;
    const t = (async () => {
      let n = this.reader.requestSliceRange(e, ni, Ci);
      (D(n) && (n = await n), v(n));
      const s = xt(n);
      v((s == null ? void 0 : s.name) === "moof");
      let a = this.reader.requestSlice(e, s.totalSize);
      if ((D(a) && (a = await a), !a)) return null;
      this.traverseBox(a);
      const o = this.currentFragment;
      (v(o && o.moofOffset === e),
        (this.currentFragment = null),
        this.fragmentSummaries.set(e, { moofSize: o.moofSize, trackIds: new Set(o.trackData.keys()) }));
      for (const [, c] of o.trackData) {
        const u = c.track,
          { fragmentPositionCache: l } = u;
        if (!c.startTimestampIsFinal) {
          const p = Ui(u.fragmentLookupTable, o.moofOffset, (k) => k.moofOffset),
            g = u.fragmentLookupTable[p];
          if (
            g &&
            c.trunSampleCounts.length >= g.trunNumber &&
            c.trunSampleCounts[g.trunNumber - 1] >= g.sampleNumber
          ) {
            let k = 0;
            for (let P = 1; P < g.trunNumber; P++) k += c.trunSampleCounts[P - 1];
            k += g.sampleNumber - 1;
            const S = c.samples[k];
            v(S);
            const w = g.timestamp - S.presentationTimestamp;
            Gi(c, w);
          } else {
            const k = ne(l, o.moofOffset - 1, (S) => S.moofOffset);
            if (k !== -1) {
              const S = l[k];
              Gi(c, S.endDecodeTimestamp);
            } else {
              const S = ve(this.getSampleTableForTrack(u).sampleTimingEntries);
              if (S) {
                const { startDecodeTimestamp: w, count: P, delta: b } = S;
                Gi(c, w + P * b);
              }
            }
          }
          c.startTimestampIsFinal = !0;
        }
        const f = ne(l, c.startTimestamp, (p) => p.startTimestamp),
          d = l[f],
          h = l[f + 1];
        if (
          ((!d || d.moofOffset < o.moofOffset) &&
            (!h || h.moofOffset > o.moofOffset) &&
            l.splice(f + 1, 0, {
              moofOffset: o.moofOffset,
              startTimestamp: c.startTimestamp,
              endDecodeTimestamp: c.endDecodeTimestamp,
              hasKeyFrame: c.firstKeyFrameTimestamp !== null,
            }),
          c.encryptionAuxInfo && u.encryptionInfo)
        ) {
          const p = await so(this.reader, u.encryptionInfo, c.encryptionAuxInfo);
          for (let g = 0; g < Math.min(c.samples.length, p.length); g++) {
            const m = p[g];
            c.samples[g].encryption = m;
          }
        }
      }
      return o;
    })();
    return (
      (this.lastReadFragment = { moofOffset: e, promise: t }),
      t.catch(() => {
        var n;
        ((n = this.lastReadFragment) == null ? void 0 : n.promise) === t && (this.lastReadFragment = null);
      }),
      t
    );
  }
  readContiguousBoxes(e) {
    if (this.boxNestingDepth === Nl) throw new Error("Invalid file: boxes are nested too deeply.");
    const t = e.filePos;
    this.boxNestingDepth++;
    try {
      for (; e.filePos - t <= e.length - ni && this.traverseBox(e); );
    } finally {
      this.boxNestingDepth--;
    }
  }
  *iterateContiguousBoxes(e) {
    const t = e.filePos;
    for (; e.filePos - t <= e.length - ni; ) {
      const i = e.filePos,
        n = xt(e);
      if (!n) break;
      (yield { boxInfo: n, slice: e }, (e.filePos = i + n.totalSize));
    }
  }
  traverseBox(e) {
    var a,
      o,
      c,
      u,
      l,
      f,
      d,
      h,
      p,
      g,
      m,
      k,
      S,
      w,
      P,
      b,
      x,
      I,
      T,
      C,
      _,
      B,
      R,
      M,
      H,
      W,
      K,
      Y,
      te,
      ue,
      se,
      re,
      ge,
      ke,
      Te,
      le,
      de,
      ye,
      xe,
      Ne,
      Ye,
      wt,
      Tt,
      Wt,
      At,
      Xt,
      mi,
      pi,
      gi,
      z,
      Q,
      fe,
      Ie,
      je,
      Qe,
      ze;
    const t = e.filePos,
      i = xt(e);
    if (!i) return !1;
    const n = e.filePos,
      s = t + i.totalSize;
    switch (i.name) {
      case "mdia":
      case "minf":
      case "dinf":
      case "mfra":
      case "edts":
      case "sinf":
      case "schi":
        this.readContiguousBoxes(e.slice(n, i.contentSize));
        break;
      case "mvhd":
        {
          const y = j(e);
          e.skip(3);
          let E;
          if (
            (y === 1
              ? ((E = Ue(e)), e.skip(8), (this.movieTimescale = U(e)), (this.movieDurationInTimescale = Ue(e)))
              : ((E = U(e)), e.skip(4), (this.movieTimescale = U(e)), (this.movieDurationInTimescale = U(e))),
            E !== 0 && (this.metadataTags.creationTime = new Date(1e3 * (E - Fl))),
            this.movieTimescale === 0)
          )
            throw new Error("Invalid mvhd box: timescale must not be 0.");
          (e.skip(16), (this.movieMatrix = Ts(e)));
        }
        break;
      case "trak":
        {
          if (this.currentFragment || this.currentTrack) break;
          const y = {
            id: -1,
            demuxer: this,
            trackBacking: null,
            disposition: { ...bt, primary: !1 },
            info: null,
            timescale: -1,
            durationInMovieTimescale: -1,
            durationInMediaTimescale: -1,
            matrix: tn,
            internalCodecId: null,
            name: null,
            languageCode: Oe,
            sampleTableByteOffset: -1,
            sampleTable: null,
            fragmentLookupTable: [],
            fragmentPositionCache: [],
            editListPreviousSegmentDurations: 0,
            timestampOffset: 0,
            encryptionInfo: null,
            encryptionAuxInfo: null,
            frmaCodecString: null,
            maxBitrate: null,
            avgBitrate: null,
          };
          if (
            ((this.currentTrack = y),
            this.readContiguousBoxes(e.slice(n, i.contentSize)),
            y.id !== -1 && y.timescale !== -1 && y.info !== null && y.sampleTableByteOffset !== -1)
          ) {
            if (y.info.type === "video" && y.info.width !== -1) {
              const E = y;
              ((y.trackBacking = new Ss(E)), this.tracks.push(y), this.idToTrack.set(y.id, y));
            } else if (y.info.type === "audio" && y.info.numberOfChannels !== -1) {
              const E = y;
              ((y.trackBacking = new ws(E)), this.tracks.push(y), this.idToTrack.set(y.id, y));
            }
          }
          this.currentTrack = null;
        }
        break;
      case "tkhd":
        {
          const y = this.currentTrack;
          if (!y || this.currentFragment) break;
          const E = j(e),
            O = !!(ct(e) & 1);
          if (((y.disposition.default = O), E === 0))
            (e.skip(8), (y.id = U(e)), e.skip(4), (y.durationInMovieTimescale = U(e)));
          else if (E === 1) (e.skip(16), (y.id = U(e)), e.skip(4), (y.durationInMovieTimescale = Ue(e)));
          else throw new Error(`Incorrect track header version ${E}.`);
          e.skip(16);
          const V = Ts(e);
          y.matrix = or(V, this.movieMatrix);
        }
        break;
      case "elst":
        {
          const y = this.currentTrack;
          if (!y) break;
          const E = j(e);
          e.skip(3);
          let A = !1,
            O = 0;
          const V = U(e);
          for (let N = 0; N < V; N++) {
            const q = E === 1 ? Ue(e) : U(e),
              G = E === 1 ? Ed(e) : Ht(e),
              Z = Ot(e);
            if (A) {
              $._warn("Unsupported edit list: multiple edits are not currently supported. Only using first edit.");
              break;
            }
            if (G === -1) {
              O += q;
              continue;
            }
            if (Z !== 1) {
              $._warn("Unsupported edit list entry: media rate must be 1.");
              break;
            }
            ((y.editListPreviousSegmentDurations = O), (y.timestampOffset = G), (A = !0));
          }
        }
        break;
      case "mdhd":
        {
          const y = this.currentTrack;
          if (!y) break;
          const E = j(e);
          if (
            (e.skip(3),
            E === 0
              ? (e.skip(8), (y.timescale = U(e)), (y.durationInMediaTimescale = U(e)))
              : E === 1 && (e.skip(16), (y.timescale = U(e)), (y.durationInMediaTimescale = Ue(e))),
            y.durationInMediaTimescale === 2 ** (E === 1 ? 64 : 32) - 1 && (y.durationInMediaTimescale = -1),
            y.timescale === 0)
          )
            throw new Error("Invalid mdhd box: timescale must not be 0.");
          let A = Se(e);
          if (A > 0) {
            y.languageCode = "";
            for (let O = 0; O < 3; O++)
              ((y.languageCode = String.fromCharCode(96 + (A & 31)) + y.languageCode), (A >>= 5));
            Ca(y.languageCode) || (y.languageCode = Oe);
          }
        }
        break;
      case "hdlr":
        {
          const y = this.currentTrack;
          if (!y) break;
          e.skip(8);
          const E = he(e, 4);
          E === "vide"
            ? (y.info = {
                type: "video",
                width: -1,
                height: -1,
                squarePixelWidth: -1,
                squarePixelHeight: -1,
                codec: null,
                codecDescription: null,
                colorSpace: { ...Ta },
                avcType: null,
                avcCodecInfo: null,
                hevcType: null,
                hevcCodecInfo: null,
                vp9CodecInfo: null,
                av1CodecInfo: null,
                proresCodecInfo: null,
                proresFormat: null,
              })
            : E === "soun" &&
              (y.info = {
                type: "audio",
                numberOfChannels: -1,
                sampleRate: -1,
                codec: null,
                codecDescription: null,
                aacCodecInfo: null,
                dtsFormat: null,
                pcmLittleEndian: !1,
                pcmSampleSize: null,
              });
        }
        break;
      case "stbl":
        {
          const y = this.currentTrack;
          if (!y) break;
          ((y.sampleTableByteOffset = t), this.readContiguousBoxes(e.slice(n, i.contentSize)));
        }
        break;
      case "stsd":
        {
          const y = this.currentTrack;
          if (!y || y.info === null || y.sampleTable) break;
          const E = j(e);
          e.skip(3);
          const A = U(e);
          for (let O = 0; O < A; O++) {
            const V = e.filePos,
              N = xt(e);
            if (!N) break;
            y.internalCodecId = N.name;
            const q = N.name.toLowerCase();
            if (y.info.type === "video") {
              (e.skip(24),
                (y.info.width = Se(e)),
                (y.info.height = Se(e)),
                (y.info.squarePixelWidth = y.info.width),
                (y.info.squarePixelHeight = y.info.height),
                e.skip(50),
                (y.frmaCodecString = null),
                this.readContiguousBoxes(e.slice(e.filePos, V + N.totalSize - e.filePos)));
              const G = q === "encv" ? y.frmaCodecString : q;
              ((y.frmaCodecString = null),
                G === "avc1" || G === "avc3"
                  ? ((y.info.codec = "avc"), (y.info.avcType = G === "avc1" ? 1 : 3))
                  : G === "hvc1" || G === "hev1"
                    ? ((y.info.codec = "hevc"), (y.info.hevcType = G))
                    : G === "vp08"
                      ? (y.info.codec = "vp8")
                      : G === "vp09"
                        ? (y.info.codec = "vp9")
                        : G === "av01"
                          ? (y.info.codec = "av1")
                          : Wn.includes(q)
                            ? ((y.info.codec = "prores"), (y.info.proresFormat = q))
                            : G === null
                              ? $._warn("Unknown encrypted video codec due to missing frma box.")
                              : $._warn(`Unsupported video codec (sample entry type '${N.name}').`));
            } else {
              e.skip(8);
              const G = Se(e);
              e.skip(6);
              let Z = Se(e),
                J = Se(e);
              e.skip(4);
              let me = U(e) / 65536,
                we = null;
              (E === 0 &&
                G > 0 &&
                (G === 1
                  ? (e.skip(4), (J = 8 * U(e)), e.skip(8))
                  : G === 2 && (e.skip(4), (me = Do(e)), (Z = U(e)), e.skip(4), (J = U(e)), (we = U(e)), e.skip(8))),
                (y.info.numberOfChannels = Z),
                (y.info.sampleRate = me || y.timescale),
                (y.frmaCodecString = null),
                this.readContiguousBoxes(e.slice(e.filePos, V + N.totalSize - e.filePos)));
              const ae = q === "enca" ? y.frmaCodecString : q;
              if (((y.frmaCodecString = null), ae !== "mp4a"))
                if (ae === ".mp3") y.info.codec = "mp3";
                else if (ae === "opus") ((y.info.codec = "opus"), (y.info.sampleRate = Rr));
                else if (ae === "flac") y.info.codec = "flac";
                else if (ae === "ulaw") y.info.codec = "ulaw";
                else if (ae === "alaw") y.info.codec = "alaw";
                else if (ae === "ac-3") y.info.codec = "ac3";
                else if (ae === "ec-3") y.info.codec = "eac3";
                else if (zo.includes(ae)) ((y.info.codec = "dts"), (y.info.dtsFormat = ae));
                else if (ae === "mlpa") y.info.codec = "truehd";
                else if (ae === "twos")
                  J === 8
                    ? (y.info.codec = "pcm-s8")
                    : J === 16
                      ? (y.info.codec = y.info.pcmLittleEndian ? "pcm-s16" : "pcm-s16be")
                      : ($._warn(`Unsupported sample size ${J} for codec 'twos'.`), (y.info.codec = null));
                else if (ae === "sowt")
                  J === 8
                    ? (y.info.codec = "pcm-s8")
                    : J === 16
                      ? (y.info.codec = "pcm-s16")
                      : ($._warn(`Unsupported sample size ${J} for codec 'sowt'.`), (y.info.codec = null));
                else if (ae === "raw ") y.info.codec = "pcm-u8";
                else if (ae === "in24") y.info.codec = y.info.pcmLittleEndian ? "pcm-s24" : "pcm-s24be";
                else if (ae === "in32") y.info.codec = y.info.pcmLittleEndian ? "pcm-s32" : "pcm-s32be";
                else if (ae === "fl32") y.info.codec = y.info.pcmLittleEndian ? "pcm-f32" : "pcm-f32be";
                else if (ae === "fl64") y.info.codec = y.info.pcmLittleEndian ? "pcm-f64" : "pcm-f64be";
                else if (ae === "ipcm") {
                  const oe = y.info.pcmSampleSize;
                  y.info.pcmLittleEndian
                    ? oe === 16
                      ? (y.info.codec = "pcm-s16")
                      : oe === 24
                        ? (y.info.codec = "pcm-s24")
                        : oe === 32
                          ? (y.info.codec = "pcm-s32")
                          : ($._warn(`Invalid ipcm sample size ${oe}.`), (y.info.codec = null))
                    : oe === 16
                      ? (y.info.codec = "pcm-s16be")
                      : oe === 24
                        ? (y.info.codec = "pcm-s24be")
                        : oe === 32
                          ? (y.info.codec = "pcm-s32be")
                          : ($._warn(`Invalid ipcm sample size ${oe}.`), (y.info.codec = null));
                } else if (ae === "fpcm") {
                  const oe = y.info.pcmSampleSize;
                  y.info.pcmLittleEndian
                    ? oe === 32
                      ? (y.info.codec = "pcm-f32")
                      : oe === 64
                        ? (y.info.codec = "pcm-f64")
                        : ($._warn(`Invalid fpcm sample size ${oe}.`), (y.info.codec = null))
                    : oe === 32
                      ? (y.info.codec = "pcm-f32be")
                      : oe === 64
                        ? (y.info.codec = "pcm-f64be")
                        : ($._warn(`Invalid fpcm sample size ${oe}.`), (y.info.codec = null));
                } else if (ae === "lpcm" && we !== null) {
                  const oe = (J + 7) >> 3,
                    Pe = !!(we & 1),
                    Ve = !!(we & 2),
                    qe = we & 4 ? -1 : 0;
                  (J > 0 &&
                    J <= 64 &&
                    (Pe
                      ? J === 32
                        ? (y.info.codec = Ve ? "pcm-f32be" : "pcm-f32")
                        : J === 64 && (y.info.codec = Ve ? "pcm-f64be" : "pcm-f64")
                      : qe & (1 << (oe - 1))
                        ? oe === 1
                          ? (y.info.codec = "pcm-s8")
                          : oe === 2
                            ? (y.info.codec = Ve ? "pcm-s16be" : "pcm-s16")
                            : oe === 3
                              ? (y.info.codec = Ve ? "pcm-s24be" : "pcm-s24")
                              : oe === 4 && (y.info.codec = Ve ? "pcm-s32be" : "pcm-s32")
                        : oe === 1 && (y.info.codec = "pcm-u8")),
                    y.info.codec === null && $._warn("Unsupported PCM format."));
                } else
                  ae === null
                    ? $._warn("Unknown encrypted audio codec due to missing frma box.")
                    : $._warn(`Unsupported audio codec (sample entry type '${N.name}').`);
            }
            e.filePos = V + N.totalSize;
          }
        }
        break;
      case "frma":
        {
          const y = this.currentTrack;
          if (!y) break;
          const A = he(e, 4).toLowerCase();
          y.frmaCodecString = A;
        }
        break;
      case "schm":
        {
          const y = this.currentTrack;
          if (!y) break;
          e.skip(4);
          const E = he(e, 4);
          E === "cenc" || E === "cens" || E === "cbcs"
            ? (y.encryptionInfo = {
                scheme: E,
                defaultKid: null,
                defaultIsProtected: null,
                defaultPerSampleIvSize: null,
                defaultConstantIv: null,
                defaultCryptByteBlock: null,
                defaultSkipByteBlock: null,
              })
            : $._warn(`Unsupported encryption scheme '${E}'.`);
        }
        break;
      case "tenc":
        {
          const y = this.currentTrack;
          if (!y || !y.encryptionInfo) break;
          const E = j(e);
          (e.skip(3), e.skip(1));
          const A = j(e);
          if (
            (E > 0
              ? ((y.encryptionInfo.defaultCryptByteBlock = A >> 4), (y.encryptionInfo.defaultSkipByteBlock = A & 15))
              : ((y.encryptionInfo.defaultCryptByteBlock = 0), (y.encryptionInfo.defaultSkipByteBlock = 0)),
            (y.encryptionInfo.defaultIsProtected = j(e) !== 0),
            (y.encryptionInfo.defaultPerSampleIvSize = j(e)),
            (y.encryptionInfo.defaultKid = Ri(X(e, 16))),
            y.encryptionInfo.defaultPerSampleIvSize > 16)
          )
            throw new Error("Invalid tenc box: IV size must not exceed 16 bytes.");
          if (y.encryptionInfo.defaultIsProtected && y.encryptionInfo.defaultPerSampleIvSize === 0) {
            const O = j(e);
            if (O > 16) throw new Error("Invalid tenc box: IV size must not exceed 16 bytes.");
            const V = new Uint8Array(16);
            (V.set(X(e, O), 0), (y.encryptionInfo.defaultConstantIv = V));
          }
        }
        break;
      case "avcC":
        {
          const y = this.currentTrack;
          if (!y || ((a = y.info) == null ? void 0 : a.type) !== "video" || i.contentSize === 0) break;
          y.info.codecDescription = X(e, i.contentSize);
          const E = (o = Bn(y.info.codecDescription)) == null ? void 0 : o.sequenceParameterSets[0],
            A = E && Lt(E);
          A && xs(y, A.pixelAspectRatio);
        }
        break;
      case "hvcC":
        {
          const y = this.currentTrack;
          if (!y || ((c = y.info) == null ? void 0 : c.type) !== "video" || i.contentSize === 0) break;
          y.info.codecDescription = X(e, i.contentSize);
          const E =
              (l =
                (u = za(y.info.codecDescription)) == null
                  ? void 0
                  : u.arrays.find((O) => O.nalUnitType === pe.SPS_NUT)) == null
                ? void 0
                : l.nalUnits[0],
            A = E && vr(E);
          A && xs(y, A.pixelAspectRatio);
        }
        break;
      case "vpcC":
        {
          const y = this.currentTrack;
          if (!y || ((f = y.info) == null ? void 0 : f.type) !== "video") break;
          e.skip(4);
          const E = j(e),
            A = j(e),
            O = j(e),
            V = O >> 4,
            N = (O >> 1) & 7,
            q = O & 1,
            G = j(e),
            Z = j(e),
            J = j(e);
          y.info.vp9CodecInfo = {
            profile: E,
            level: A,
            bitDepth: V,
            chromaSubsampling: N,
            videoFullRangeFlag: q,
            colourPrimaries: G,
            transferCharacteristics: Z,
            matrixCoefficients: J,
          };
        }
        break;
      case "av1C":
        {
          const y = this.currentTrack;
          if (!y || ((d = y.info) == null ? void 0 : d.type) !== "video") break;
          e.skip(1);
          const E = j(e),
            A = E >> 5,
            O = E & 31,
            V = j(e),
            N = V >> 7,
            q = (V >> 6) & 1,
            G = (V >> 5) & 1,
            Z = (V >> 4) & 1,
            J = (V >> 3) & 1,
            me = (V >> 2) & 1,
            we = V & 3,
            ae = A === 2 && q ? (G ? 12 : 10) : q ? 10 : 8;
          e.skip(1);
          const oe = X(e, i.contentSize - 4),
            Pe = dr(oe);
          y.info.av1CodecInfo = {
            profile: A,
            level: O,
            tier: N,
            bitDepth: ae,
            monochrome: Z,
            chromaSubsamplingX: J,
            chromaSubsamplingY: me,
            chromaSamplePosition: we,
            videoFullRangeFlag: (Pe == null ? void 0 : Pe.videoFullRangeFlag) ?? 0,
            colourPrimaries: (Pe == null ? void 0 : Pe.colourPrimaries) ?? 2,
            transferCharacteristics: (Pe == null ? void 0 : Pe.transferCharacteristics) ?? 2,
            matrixCoefficients: (Pe == null ? void 0 : Pe.matrixCoefficients) ?? 2,
          };
        }
        break;
      case "colr":
        {
          const y = this.currentTrack;
          if (!y || ((h = y.info) == null ? void 0 : h.type) !== "video") break;
          const E = he(e, 4);
          if (E !== "nclx" && E !== "nclc") break;
          const A = Se(e),
            O = Se(e),
            V = Se(e);
          let N;
          (E === "nclx" && (N = !!(j(e) & 128)),
            (y.info.colorSpace = { primaries: ft[A], transfer: ht[O], matrix: mt[V], fullRange: N }));
        }
        break;
      case "pasp":
        {
          const y = this.currentTrack;
          if (!y || ((p = y.info) == null ? void 0 : p.type) !== "video") break;
          const E = U(e),
            A = U(e);
          E > 0 &&
            A > 0 &&
            ((y.info.squarePixelWidth = y.info.width),
            (y.info.squarePixelHeight = y.info.height),
            E > A
              ? (y.info.squarePixelWidth = Math.round((y.info.width * E) / A))
              : (y.info.squarePixelHeight = Math.round((y.info.height * A) / E)));
        }
        break;
      case "btrt":
        {
          const y = this.currentTrack;
          if (!y) break;
          e.skip(4);
          const E = U(e),
            A = U(e);
          ((y.maxBitrate = E > 0 ? E : null), (y.avgBitrate = A > 0 ? A : null));
        }
        break;
      case "wave":
        this.readContiguousBoxes(e.slice(n, i.contentSize));
        break;
      case "esds":
        {
          const y = this.currentTrack;
          if (!y || ((g = y.info) == null ? void 0 : g.type) !== "audio") break;
          e.skip(4);
          const { objectTypeIndication: E, decoderSpecificInfo: A } = Ad(e);
          if (
            (E === 64 || E === 103
              ? ((y.info.codec = "aac"), (y.info.aacCodecInfo = { isMpeg2: E === 103, objectType: null }))
              : E === 105 || E === 107
                ? (y.info.codec = "mp3")
                : E === 221
                  ? (y.info.codec = "vorbis")
                  : E === 169
                    ? (y.info.codec = "dts")
                    : $._warn(`Unsupported audio codec (objectTypeIndication ${E}) - discarding track.`),
            A && ((y.info.codecDescription = A), y.info.codec === "aac"))
          ) {
            const O = vn(y.info.codecDescription);
            (O.outputNumberOfChannels !== null && (y.info.numberOfChannels = O.outputNumberOfChannels),
              O.outputSampleRate !== null && (y.info.sampleRate = O.outputSampleRate));
          }
        }
        break;
      case "enda":
        {
          const y = this.currentTrack;
          if (!y || ((m = y.info) == null ? void 0 : m.type) !== "audio") break;
          y.info.pcmLittleEndian = !!(Se(e) & 255);
        }
        break;
      case "pcmC":
        {
          const y = this.currentTrack;
          if (!y || ((k = y.info) == null ? void 0 : k.type) !== "audio") break;
          e.skip(4);
          const E = j(e);
          ((y.info.pcmLittleEndian = !!(E & 1)), (y.info.pcmSampleSize = j(e)));
        }
        break;
      case "srat":
        {
          const y = this.currentTrack;
          if (!y || ((S = y.info) == null ? void 0 : S.type) !== "audio") break;
          (e.skip(4), (y.info.sampleRate = U(e)));
        }
        break;
      case "dOps":
        {
          const y = this.currentTrack;
          if (!y || ((w = y.info) == null ? void 0 : w.type) !== "audio") break;
          e.skip(1);
          const E = j(e),
            A = Se(e),
            O = U(e),
            V = wn(e),
            N = j(e),
            q = N !== 0 ? X(e, i.contentSize - 11) : new Uint8Array(0),
            G = new Uint8Array(19 + q.byteLength),
            Z = new DataView(G.buffer);
          (Z.setUint32(0, 1332770163, !1),
            Z.setUint32(4, 1214603620, !1),
            Z.setUint8(8, 1),
            Z.setUint8(9, E),
            Z.setUint16(10, A, !0),
            Z.setUint32(12, O, !0),
            Z.setInt16(16, V, !0),
            Z.setUint8(18, N),
            G.set(q, 19),
            (y.info.codecDescription = G),
            (y.info.numberOfChannels = E));
        }
        break;
      case "dfLa":
        {
          const y = this.currentTrack;
          if (!y || ((P = y.info) == null ? void 0 : P.type) !== "audio") break;
          e.skip(4);
          const E = 127,
            A = 128,
            O = e.filePos;
          for (; e.filePos < s; ) {
            const Z = j(e),
              J = ct(e);
            if ((Z & E) === ci.STREAMINFO) {
              e.skip(10);
              const we = U(e),
                ae = we >>> 12,
                oe = ((we >> 9) & 7) + 1;
              ((y.info.sampleRate = ae), (y.info.numberOfChannels = oe), e.skip(20));
            } else e.skip(J);
            if (Z & A) break;
          }
          const V = e.filePos;
          e.filePos = O;
          const N = X(e, V - O),
            q = new Uint8Array(4 + N.byteLength);
          (new DataView(q.buffer).setUint32(0, 1716281667, !1), q.set(N, 4), (y.info.codecDescription = q));
        }
        break;
      case "dac3":
        {
          const y = this.currentTrack;
          if (!y || ((b = y.info) == null ? void 0 : b.type) !== "audio") break;
          const E = X(e, 3),
            A = new ie(E),
            O = A.readBits(2);
          A.skipBits(8);
          const V = A.readBits(3),
            N = A.readBits(1);
          (O < 3 && (y.info.sampleRate = Pr[O]), (y.info.numberOfChannels = Mn[V] + N));
        }
        break;
      case "dec3":
        {
          const y = this.currentTrack;
          if (!y || ((x = y.info) == null ? void 0 : x.type) !== "audio") break;
          const E = X(e, i.contentSize),
            A = cl(E);
          if (!A) {
            $._warn("Invalid dec3 box contents, ignoring.");
            break;
          }
          const O = Wa(A);
          (O !== null && (y.info.sampleRate = O), (y.info.numberOfChannels = Xa(A)));
        }
        break;
      case "ddts":
        {
          const y = this.currentTrack;
          if (!y || ((I = y.info) == null ? void 0 : I.type) !== "audio") break;
          const E = X(e, Math.min(i.contentSize, ja)),
            A = wl(E);
          if (!A) {
            $._warn("Invalid ddts box contents, ignoring.");
            break;
          }
          ((y.info.sampleRate = A.sampleRate),
            A.numberOfChannels !== null && (y.info.numberOfChannels = A.numberOfChannels));
        }
        break;
      case "dmlp":
        {
          const y = this.currentTrack;
          if (!y || ((T = y.info) == null ? void 0 : T.type) !== "audio") break;
          const E = U(e),
            A = E >>> 28;
          if (A === 15) {
            $._warn("Invalid dmlp box contents, ignoring.");
            break;
          }
          y.info.sampleRate = (A & 8 ? 44100 : 48e3) << (A & 7);
          const O = (E >>> 15) & 31,
            N = E & 8191 || O;
          let q = 0;
          for (let G = 0; G < bs.length; G++) N & (1 << G) && (q += bs[G]);
          y.info.numberOfChannels = q;
        }
        break;
      case "stts":
        {
          const y = this.currentTrack;
          if (!y || !y.sampleTable) break;
          e.skip(4);
          const E = U(e);
          let A = 0,
            O = 0;
          for (let V = 0; V < E; V++) {
            const N = U(e),
              q = U(e);
            (y.sampleTable.sampleTimingEntries.push({ startIndex: A, startDecodeTimestamp: O, count: N, delta: q }),
              (A += N),
              (O += N * q));
          }
        }
        break;
      case "ctts":
        {
          const y = this.currentTrack;
          if (!y || !y.sampleTable) break;
          e.skip(4);
          const E = U(e);
          let A = 0;
          for (let O = 0; O < E; O++) {
            const V = U(e),
              N = Ht(e);
            (y.sampleTable.sampleCompositionTimeOffsets.push({
              startIndex: A,
              count: V,
              offset: N,
              startTimestamp: -1,
              lastTimestamp: -1,
              maxLastTimestamp: -1,
            }),
              (A += V));
          }
        }
        break;
      case "stsz":
        {
          const y = this.currentTrack;
          if (!y || !y.sampleTable) break;
          e.skip(4);
          const E = U(e),
            A = U(e);
          if (E === 0)
            for (let O = 0; O < A; O++) {
              const V = U(e);
              y.sampleTable.sampleSizes.push(V);
            }
          else y.sampleTable.sampleSizes.push(E);
          y.sampleTable.sampleCount = A;
        }
        break;
      case "stz2":
        {
          const y = this.currentTrack;
          if (!y || !y.sampleTable) break;
          (e.skip(4), e.skip(3));
          const E = j(e),
            A = U(e);
          if (E !== 4 && E !== 8 && E !== 16) throw new Error(`Invalid stz2 box: unsupported field size ${E}.`);
          const O = X(e, Math.ceil((A * E) / 8)),
            V = new ie(O);
          for (let N = 0; N < A; N++) {
            const q = V.readBits(E);
            y.sampleTable.sampleSizes.push(q);
          }
          y.sampleTable.sampleCount = A;
        }
        break;
      case "stss":
        {
          const y = this.currentTrack;
          if (!y || !y.sampleTable) break;
          (e.skip(4), (y.sampleTable.keySampleIndices = []));
          const E = U(e);
          for (let A = 0; A < E; A++) {
            const O = U(e) - 1;
            y.sampleTable.keySampleIndices.push(O);
          }
          (y.sampleTable.keySampleIndices.sort((A, O) => A - O),
            y.sampleTable.keySampleIndices[0] !== 0 && y.sampleTable.keySampleIndices.unshift(0));
        }
        break;
      case "stsc":
        {
          const y = this.currentTrack;
          if (!y || !y.sampleTable) break;
          e.skip(4);
          const E = U(e);
          let A = 0;
          for (let V = 0; V < E; V++) {
            const N = U(e) - 1,
              q = U(e),
              G = U(e),
              Z = ve(y.sampleTable.sampleToChunk);
            if (Z && N <= Z.startChunkIndex) {
              A++;
              continue;
            }
            y.sampleTable.sampleToChunk.push({
              startSampleIndex: -1,
              startChunkIndex: N,
              samplesPerChunk: q,
              sampleDescriptionIndex: G,
            });
          }
          A > 0 && $._warn(`Skipped ${A} invalid stsc entries whose chunk indices weren't strictly increasing.`);
          let O = 0;
          for (let V = 0; V < y.sampleTable.sampleToChunk.length; V++)
            if (((y.sampleTable.sampleToChunk[V].startSampleIndex = O), V < y.sampleTable.sampleToChunk.length - 1)) {
              const q =
                y.sampleTable.sampleToChunk[V + 1].startChunkIndex - y.sampleTable.sampleToChunk[V].startChunkIndex;
              O += q * y.sampleTable.sampleToChunk[V].samplesPerChunk;
            }
        }
        break;
      case "stco":
        {
          const y = this.currentTrack;
          if (!y || !y.sampleTable) break;
          e.skip(4);
          const E = U(e);
          for (let A = 0; A < E; A++) {
            const O = U(e);
            y.sampleTable.chunkOffsets.push(O);
          }
        }
        break;
      case "co64":
        {
          const y = this.currentTrack;
          if (!y || !y.sampleTable) break;
          e.skip(4);
          const E = U(e);
          for (let A = 0; A < E; A++) {
            const O = Ue(e);
            y.sampleTable.chunkOffsets.push(O);
          }
        }
        break;
      case "mvex":
        ((this.isFragmented = !0), this.readContiguousBoxes(e.slice(n, i.contentSize)));
        break;
      case "mehd":
        {
          const y = j(e);
          e.skip(3);
          const E = y === 1 ? Ue(e) : U(e);
          this.movieDurationInTimescale = E;
        }
        break;
      case "trex":
        {
          e.skip(4);
          const y = U(e),
            E = U(e),
            A = U(e),
            O = U(e),
            V = U(e);
          this.fragmentTrackDefaults.set(y, {
            trackId: y,
            defaultSampleDescriptionIndex: E,
            defaultSampleDuration: A,
            defaultSampleSize: O,
            defaultSampleFlags: V,
          });
        }
        break;
      case "tfra":
        {
          const y = j(e);
          e.skip(3);
          const E = U(e),
            A = this.idToTrack.get(E);
          if (!A) break;
          const O = U(e),
            V = (O & 48) >> 4,
            N = (O & 12) >> 2,
            q = O & 3,
            G = [j, Se, ct, U],
            Z = G[V],
            J = G[N],
            me = G[q],
            we = U(e);
          for (let ae = 0; ae < we; ae++) {
            const oe = y === 1 ? Ue(e) : U(e),
              Pe = y === 1 ? Ue(e) : U(e);
            Z(e);
            const Ve = J(e),
              qe = me(e);
            Ve >= 1 &&
              qe >= 1 &&
              A.fragmentLookupTable.push({ timestamp: oe, moofOffset: Pe, trunNumber: Ve, sampleNumber: qe });
          }
        }
        break;
      case "moof":
        {
          if (this.currentFragment) break;
          this.currentFragment = {
            moofOffset: t,
            moofSize: i.totalSize,
            implicitBaseDataOffset: t,
            trackData: new Map(),
            psshBoxes: [],
            sampleCount: 0,
          };
          try {
            this.readContiguousBoxes(e.slice(n, i.contentSize));
          } catch (y) {
            throw ((this.currentFragment = null), y);
          } finally {
            ((this.currentTrack = null), (this.currentFragmentTrackState = null));
          }
        }
        break;
      case "traf":
        {
          if (!this.currentFragment || this.isReadingTraf) break;
          this.isReadingTraf = !0;
          try {
            this.readContiguousBoxes(e.slice(n, i.contentSize));
          } finally {
            this.isReadingTraf = !1;
          }
          const y = this.currentFragmentTrackState;
          if (((this.currentFragmentTrackState = null), this.currentTrack)) {
            v(y);
            const E = this.currentFragment.trackData.get(this.currentTrack.id);
            e: if (E) {
              if (E.samples.length === 0) {
                this.currentFragment.trackData.delete(this.currentTrack.id);
                break e;
              }
              E.presentationTimestamps = E.samples
                .map((V, N) => ({ presentationTimestamp: V.presentationTimestamp, sampleIndex: N }))
                .sort((V, N) => V.presentationTimestamp - N.presentationTimestamp);
              for (let V = 0; V < E.presentationTimestamps.length; V++) {
                const N = E.presentationTimestamps[V],
                  q = E.samples[N.sampleIndex];
                if (
                  (E.firstKeyFrameTimestamp === null &&
                    q.isKeyFrame &&
                    (E.firstKeyFrameTimestamp = q.presentationTimestamp),
                  V < E.presentationTimestamps.length - 1)
                ) {
                  const Z = E.presentationTimestamps[V + 1].presentationTimestamp - N.presentationTimestamp;
                  q.duration = Z;
                }
              }
              const A = E.samples[E.presentationTimestamps[0].sampleIndex],
                O = E.samples[ve(E.presentationTimestamps).sampleIndex];
              ((E.startTimestamp = A.presentationTimestamp),
                (E.endTimestamp = O.presentationTimestamp + O.duration),
                (E.endDecodeTimestamp = y.currentTimestamp),
                y.startTimestamp !== null && (Gi(E, y.startTimestamp), (E.startTimestampIsFinal = !0)),
                y.encryptionAuxInfo && !E.samples[0].encryption && (E.encryptionAuxInfo = y.encryptionAuxInfo));
            }
            this.currentTrack = null;
          }
        }
        break;
      case "pssh":
        {
          if ((C = this.input._formatOptions.isobmff) != null && C._suppressPsshParsing) break;
          const y = Qa(X(e, i.contentSize));
          this.currentFragment ? this.currentFragment.psshBoxes.push(y) : this.currentTrack || this.psshBoxes.push(y);
        }
        break;
      case "tfhd":
        {
          if (!this.currentFragment || !this.isReadingTraf || this.currentFragmentTrackState) break;
          e.skip(1);
          const y = ct(e),
            E = !!(y & 1),
            A = !!(y & 2),
            O = !!(y & 8),
            V = !!(y & 16),
            N = !!(y & 32),
            q = !!(y & 65536),
            G = !!(y & 131072),
            Z = U(e),
            J = this.fragmentTrackDefaults.get(Z),
            me = {
              baseDataOffset: this.currentFragment.implicitBaseDataOffset,
              sampleDescriptionIndex: (J == null ? void 0 : J.defaultSampleDescriptionIndex) ?? null,
              defaultSampleDuration: (J == null ? void 0 : J.defaultSampleDuration) ?? null,
              defaultSampleSize: (J == null ? void 0 : J.defaultSampleSize) ?? null,
              defaultSampleFlags: (J == null ? void 0 : J.defaultSampleFlags) ?? null,
              startTimestamp: null,
              encryptionAuxInfo: null,
              currentOffset: null,
              currentTimestamp: 0,
            };
          ((this.currentFragmentTrackState = me),
            E ? (me.baseDataOffset = Ue(e)) : G && (me.baseDataOffset = this.currentFragment.moofOffset),
            A && (me.sampleDescriptionIndex = U(e)),
            O && (me.defaultSampleDuration = U(e)),
            V && (me.defaultSampleSize = U(e)),
            N && (me.defaultSampleFlags = U(e)),
            q && (me.defaultSampleDuration = 0));
          const we = this.idToTrack.get(Z);
          if (!we) break;
          if (this.currentFragment.trackData.has(Z)) {
            $._warn(
              `Multiple traf boxes for track ${Z} in the same moof box; ignoring the samples of all but the first.`,
            );
            break;
          }
          this.currentTrack = we;
        }
        break;
      case "tfdt":
        {
          if (!this.currentFragmentTrackState) break;
          const y = j(e);
          e.skip(3);
          const E = y === 0 ? U(e) : Ue(e);
          this.currentFragmentTrackState.startTimestamp = E;
        }
        break;
      case "trun":
        {
          const y = this.currentFragmentTrackState;
          if (!y || !this.currentFragment) break;
          const E = this.currentTrack;
          e.skip(1);
          const A = ct(e),
            O = !!(A & 1),
            V = !!(A & 4),
            N = !!(A & 256),
            q = !!(A & 512),
            G = !!(A & 1024),
            Z = !!(A & 2048),
            J = U(e),
            { defaultSampleDuration: me, defaultSampleSize: we, defaultSampleFlags: ae } = y;
          if (J > 0 && ((!N && me === null) || (!q && we === null) || (!G && ae === null)))
            throw new Error("Invalid trun box: sample values are missing and there are no defaults.");
          if (((this.currentFragment.sampleCount += J), this.currentFragment.sampleCount > 2 ** 20))
            throw new Error("Too many (> 2^20) samples in fragment.");
          let oe = null;
          O && (oe = Ht(e));
          let Pe = null;
          V && (Pe = U(e));
          let Ve = oe !== null ? y.baseDataOffset + oe : (y.currentOffset ?? y.baseDataOffset),
            qe = null;
          E &&
            ((qe = this.currentFragment.trackData.get(E.id) ?? null),
            qe ||
              ((qe = {
                track: E,
                startTimestamp: 0,
                endTimestamp: 0,
                endDecodeTimestamp: 0,
                firstKeyFrameTimestamp: null,
                samples: [],
                presentationTimestamps: [],
                startTimestampIsFinal: !1,
                trunSampleCounts: [],
                encryptionAuxInfo: null,
              }),
              this.currentFragment.trackData.set(E.id, qe)),
            qe.trunSampleCounts.push(J));
          for (let Ar = 0; Ar < J; Ar++) {
            let Wi;
            N ? (Wi = U(e)) : (Wi = me);
            let Xi;
            q ? (Xi = U(e)) : (Xi = we);
            let ji;
            (G ? (ji = U(e)) : (ji = ae), Ar === 0 && Pe !== null && (ji = Pe));
            let Kn = 0;
            (Z && (Kn = Ht(e)),
              qe == null ||
                qe.samples.push({
                  presentationTimestamp: y.currentTimestamp + Kn,
                  duration: Wi,
                  byteOffset: Ve,
                  byteSize: Xi,
                  isKeyFrame: !(ji & 65536),
                  encryption: null,
                }),
              (Ve += Xi),
              (y.currentTimestamp += Wi));
          }
          ((y.currentOffset = Ve), (this.currentFragment.implicitBaseDataOffset = Ve));
        }
        break;
      case "saiz":
        {
          const y = this.currentTrack;
          if (!y || !y.encryptionInfo) break;
          if ((e.skip(1), ct(e) & 1)) {
            const q = he(e, 4),
              G = U(e);
            if (q !== y.encryptionInfo.scheme || G !== 0) break;
          }
          const A = j(e),
            O = U(e);
          let V = null;
          A === 0 && O > 0 && (V = X(e, O));
          const N = Is(y, this.currentFragmentTrackState);
          ((N.defaultSampleInfoSize = A), (N.sampleSizes = V), (N.sampleCount = O));
        }
        break;
      case "saio":
        {
          const y = this.currentTrack;
          if (!y || !y.encryptionInfo) break;
          const E = j(e);
          if (ct(e) & 1) {
            const q = he(e, 4),
              G = U(e);
            if (q !== y.encryptionInfo.scheme || G !== 0) break;
          }
          const O = U(e);
          if (O === 0) break;
          O > 1 && $._warn("Multiple saio entries are not supported; using the first offset only.");
          let V = E === 0 ? U(e) : Number(Ue(e));
          this.currentFragment &&
            (v(this.currentFragmentTrackState), (V += this.currentFragmentTrackState.baseDataOffset));
          const N = Is(y, this.currentFragmentTrackState);
          N.offset = V;
        }
        break;
      case "senc":
        {
          const y = this.currentTrack;
          if (!y || !y.encryptionInfo) break;
          const E = (_ = this.currentFragment) == null ? void 0 : _.trackData.get(y.id);
          if (!E) break;
          e.skip(1);
          const O = !!(ct(e) & 2),
            V = U(e),
            N = y.encryptionInfo.defaultPerSampleIvSize;
          if (N === null) throw new Error("Invalid file: encrypted track is missing its tenc box.");
          for (let q = 0; q < Math.min(V, E.samples.length); q++) {
            const G = new Uint8Array(16);
            if (N > 0) G.set(X(e, N), 0);
            else if (y.encryptionInfo.defaultConstantIv) G.set(y.encryptionInfo.defaultConstantIv, 0);
            else throw new Error("Invalid file: encrypted sample has no IV.");
            let Z = null;
            if (O) {
              const me = Se(e);
              Z = [];
              for (let we = 0; we < me; we++) {
                const ae = Se(e),
                  oe = U(e);
                Z.push({ clearLen: ae, protectedLen: oe });
              }
            }
            const J = E.samples[q];
            J.encryption = { iv: G, subsamples: Z };
          }
        }
        break;
      case "udta":
        {
          const y = this.iterateContiguousBoxes(e.slice(n, i.contentSize));
          for (const { boxInfo: E, slice: A } of y) {
            if (E.name !== "meta" && !this.currentTrack) {
              const O = A.filePos;
              ((B = this.metadataTags).raw ?? (B.raw = {}),
                E.name[0] === "©"
                  ? ((R = this.metadataTags.raw)[(M = E.name)] ?? (R[M] = Ke(A)))
                  : ((H = this.metadataTags.raw)[(W = E.name)] ?? (H[W] = X(A, E.contentSize))),
                (A.filePos = O));
            }
            switch (E.name) {
              case "meta":
                (A.skip(-E.headerSize), this.traverseBox(A));
                break;
              case "©nam":
                this.currentTrack
                  ? (this.currentTrack.name = Ke(A))
                  : ((K = this.metadataTags).title ?? (K.title = Ke(A)));
                break;
              case "name":
                this.currentTrack
                  ? (this.currentTrack.name = Be.decode(X(A, E.contentSize)))
                  : ((Y = this.metadataTags).title ?? (Y.title = Ke(A)));
                break;
              case "©des":
                this.currentTrack || ((te = this.metadataTags).description ?? (te.description = Ke(A)));
                break;
              case "©ART":
                this.currentTrack || ((ue = this.metadataTags).artist ?? (ue.artist = Ke(A)));
                break;
              case "©alb":
                this.currentTrack || ((se = this.metadataTags).album ?? (se.album = Ke(A)));
                break;
              case "albr":
                this.currentTrack || ((re = this.metadataTags).albumArtist ?? (re.albumArtist = Ke(A)));
                break;
              case "©gen":
                this.currentTrack || ((ge = this.metadataTags).genre ?? (ge.genre = Ke(A)));
                break;
              case "©day":
                if (!this.currentTrack) {
                  const O = fi(Ke(A));
                  O && ((ke = this.metadataTags).date ?? (ke.date = O));
                }
                break;
              case "©cmt":
                this.currentTrack || ((Te = this.metadataTags).comment ?? (Te.comment = Ke(A)));
                break;
              case "©lyr":
                this.currentTrack || ((le = this.metadataTags).lyrics ?? (le.lyrics = Ke(A)));
                break;
            }
          }
        }
        break;
      case "meta":
        {
          if (this.currentTrack) break;
          const E = U(e) !== 0;
          ((this.currentMetadataKeys = new Map()),
            E
              ? this.readContiguousBoxes(e.slice(n, i.contentSize))
              : this.readContiguousBoxes(e.slice(n + 4, i.contentSize - 4)),
            (this.currentMetadataKeys = null));
        }
        break;
      case "keys":
        {
          if (!this.currentMetadataKeys) break;
          e.skip(4);
          const y = U(e);
          for (let E = 0; E < y; E++) {
            const A = U(e);
            if (A < 8) throw new Error("Invalid keys box: key size must be at least 8.");
            e.skip(4);
            const O = Be.decode(X(e, A - 8));
            this.currentMetadataKeys.set(E + 1, O);
          }
        }
        break;
      case "ilst":
        {
          if (!this.currentMetadataKeys) break;
          const y = this.iterateContiguousBoxes(e.slice(n, i.contentSize));
          for (const { boxInfo: E, slice: A } of y) {
            let O = E.name;
            const V = (O.charCodeAt(0) << 24) + (O.charCodeAt(1) << 16) + (O.charCodeAt(2) << 8) + O.charCodeAt(3);
            this.currentMetadataKeys.has(V) && (O = this.currentMetadataKeys.get(V));
            let N = null;
            if (O === "----") {
              let q = null;
              const G = A.slice(A.filePos, E.contentSize),
                Z = this.iterateContiguousBoxes(G);
              for (const { boxInfo: J, slice: me } of Z)
                if (J.name === "name" && q === null) {
                  if (J.contentSize < 4) throw new Error("Invalid 'name' box: too small.");
                  (me.skip(4), (q = Be.decode(X(me, J.contentSize - 4))));
                } else J.name === "data" && N === null && ((me.filePos -= J.headerSize), (N = ua(me)));
              if (q === null) continue;
              O = q;
            } else N = ua(A);
            switch (
              ((de = this.metadataTags).raw ?? (de.raw = {}), (ye = this.metadataTags.raw)[O] ?? (ye[O] = N), O)
            ) {
              case "©nam":
              case "titl":
              case "com.apple.quicktime.title":
              case "title":
                typeof N == "string" && ((xe = this.metadataTags).title ?? (xe.title = N));
                break;
              case "©des":
              case "desc":
              case "dscp":
              case "com.apple.quicktime.description":
              case "description":
                typeof N == "string" && ((Ne = this.metadataTags).description ?? (Ne.description = N));
                break;
              case "©ART":
              case "com.apple.quicktime.artist":
              case "artist":
                typeof N == "string" && ((Ye = this.metadataTags).artist ?? (Ye.artist = N));
                break;
              case "©alb":
              case "albm":
              case "com.apple.quicktime.album":
              case "album":
                typeof N == "string" && ((wt = this.metadataTags).album ?? (wt.album = N));
                break;
              case "aART":
              case "album_artist":
                typeof N == "string" && ((Tt = this.metadataTags).albumArtist ?? (Tt.albumArtist = N));
                break;
              case "©cmt":
              case "com.apple.quicktime.comment":
              case "comment":
                typeof N == "string" && ((Wt = this.metadataTags).comment ?? (Wt.comment = N));
                break;
              case "©gen":
              case "gnre":
              case "com.apple.quicktime.genre":
              case "genre":
                typeof N == "string" && ((At = this.metadataTags).genre ?? (At.genre = N));
                break;
              case "©lyr":
              case "lyrics":
                typeof N == "string" && ((Xt = this.metadataTags).lyrics ?? (Xt.lyrics = N));
                break;
              case "©day":
              case "rldt":
              case "com.apple.quicktime.creationdate":
              case "date":
                if (typeof N == "string") {
                  const q = fi(N);
                  q && ((mi = this.metadataTags).date ?? (mi.date = q));
                }
                break;
              case "tmpo":
                if (N instanceof Uint8Array && N.length >= 2) {
                  const q = ce(N).getInt16(0, !1);
                  q > 0 && ((pi = this.metadataTags).beatsPerMinute ?? (pi.beatsPerMinute = q));
                }
                break;
              case "covr":
              case "com.apple.quicktime.artwork":
                N instanceof tr
                  ? ((gi = this.metadataTags).images ?? (gi.images = []),
                    this.metadataTags.images.push({ data: N.data, kind: "coverFront", mimeType: N.mimeType }))
                  : N instanceof Uint8Array &&
                    ((z = this.metadataTags).images ?? (z.images = []),
                    this.metadataTags.images.push({ data: N, kind: "coverFront", mimeType: "image/*" }));
                break;
              case "track":
                if (typeof N == "string") {
                  const q = N.split("/"),
                    G = Number.parseInt(q[0], 10),
                    Z = q[1] && Number.parseInt(q[1], 10);
                  (Number.isInteger(G) && G > 0 && ((Q = this.metadataTags).trackNumber ?? (Q.trackNumber = G)),
                    Z &&
                      Number.isInteger(Z) &&
                      Z > 0 &&
                      ((fe = this.metadataTags).tracksTotal ?? (fe.tracksTotal = Z)));
                }
                break;
              case "trkn":
                if (N instanceof Uint8Array && N.length >= 6) {
                  const q = ce(N),
                    G = q.getUint16(2, !1),
                    Z = q.getUint16(4, !1);
                  (G > 0 && ((Ie = this.metadataTags).trackNumber ?? (Ie.trackNumber = G)),
                    Z > 0 && ((je = this.metadataTags).tracksTotal ?? (je.tracksTotal = Z)));
                }
                break;
              case "disc":
              case "disk":
                if (N instanceof Uint8Array && N.length >= 6) {
                  const q = ce(N),
                    G = q.getUint16(2, !1),
                    Z = q.getUint16(4, !1);
                  (G > 0 && ((Qe = this.metadataTags).discNumber ?? (Qe.discNumber = G)),
                    Z > 0 && ((ze = this.metadataTags).discsTotal ?? (ze.discsTotal = Z)));
                }
                break;
            }
          }
        }
        break;
    }
    return ((e.filePos = s), !0);
  }
}
class io {
  constructor(e) {
    ((this.internalTrack = e),
      (this.packetToSampleIndex = new WeakMap()),
      (this.packetToFragmentLocation = new WeakMap()),
      (this.nextEac3Frames = new WeakMap()));
  }
  getNumber() {
    const e = this.internalTrack.demuxer,
      t = this.internalTrack.trackBacking.getType();
    let i = 0;
    for (const n of e.tracks) if ((n.trackBacking.getType() === t && i++, n === this.internalTrack)) break;
    return i;
  }
  getCodec() {
    throw new Error("Not implemented on base class.");
  }
  getInternalCodecId() {
    return this.internalTrack.internalCodecId;
  }
  getName() {
    return this.internalTrack.name;
  }
  getLanguageCode() {
    return this.internalTrack.languageCode;
  }
  getTimeResolution() {
    return this.internalTrack.timescale;
  }
  isRelativeToUnixEpoch() {
    return !1;
  }
  getUnixTimeForTimestamp() {
    return null;
  }
  getDisposition() {
    return this.internalTrack.disposition;
  }
  getPairingMask() {
    return 1n;
  }
  getBitrate() {
    return this.internalTrack.maxBitrate;
  }
  getAverageBitrate() {
    return this.internalTrack.avgBitrate;
  }
  async getDurationFromMetadata() {
    const e = this.internalTrack;
    if (
      e.durationInMediaTimescale <= 0 ||
      (e.demuxer.isFragmented && e.demuxer.getSampleTableForTrack(e).sampleCount > 0)
    )
      return null;
    v(e.trackBacking);
    const t = await e.trackBacking.getFirstPacket({ metadataOnly: !0 });
    return ((t == null ? void 0 : t.timestamp) ?? 0) + e.durationInMediaTimescale / e.timescale;
  }
  async getLiveRefreshInterval() {
    return null;
  }
  async getFirstPacket(e) {
    const t = await this.fetchPacketForSampleIndex(0, e);
    return t || !this.internalTrack.demuxer.isFragmented ? t : this.fetchFirstFragmentedPacket(!1, e);
  }
  mapTimestampIntoTimescale(e) {
    return nt(e * this.internalTrack.timescale) + this.internalTrack.timestampOffset;
  }
  async getPacket(e, t) {
    const i = this.mapTimestampIntoTimescale(e),
      n = this.internalTrack.demuxer.getSampleTableForTrack(this.internalTrack),
      s = hn(n, i),
      a = await this.fetchPacketForSampleIndex(s, t, i);
    if (!this.internalTrack.demuxer.isFragmented) return a;
    const o = await this.performFragmentedLookup(
      null,
      (c) => {
        const u = c.trackData.get(this.internalTrack.id);
        if (!u) return { sampleIndex: -1, correctSampleFound: !1 };
        const l = ne(u.presentationTimestamps, i, (h) => h.presentationTimestamp),
          f = l !== -1 ? u.presentationTimestamps[l].sampleIndex : -1,
          d = l !== -1 && i < u.endTimestamp;
        return { sampleIndex: f, correctSampleFound: d };
      },
      i,
      i,
      t,
    );
    return !a || !o ? (a ?? o) : a.timestamp > o.timestamp ? a : o;
  }
  async getNextPacket(e, t) {
    const i = this.nextEac3Frames.get(e);
    if (i) return i;
    const n = this.packetToSampleIndex.get(e);
    if (n !== void 0) {
      const a = await this.fetchPacketForSampleIndex(n + 1, t);
      return a || !this.internalTrack.demuxer.isFragmented ? a : this.fetchFirstFragmentedPacket(!1, t);
    }
    const s = this.packetToFragmentLocation.get(e);
    if (s === void 0) throw new Error("Packet was not created from this track.");
    return this.performFragmentedLookup(
      s.fragment,
      (a) => {
        if (a === s.fragment) {
          const o = a.trackData.get(this.internalTrack.id);
          if (s.sampleIndex + 1 < o.samples.length) return { sampleIndex: s.sampleIndex + 1, correctSampleFound: !0 };
        } else if (a.trackData.get(this.internalTrack.id)) return { sampleIndex: 0, correctSampleFound: !0 };
        return { sampleIndex: -1, correctSampleFound: !1 };
      },
      -1 / 0,
      1 / 0,
      t,
    );
  }
  async getKeyPacket(e, t) {
    const i = this.mapTimestampIntoTimescale(e),
      n = this.internalTrack.demuxer.getSampleTableForTrack(this.internalTrack),
      s = zl(n, i),
      a = await this.fetchPacketForSampleIndex(s, t, i);
    if (!this.internalTrack.demuxer.isFragmented) return a;
    const o = await this.performFragmentedLookup(
      null,
      (c) => {
        const u = c.trackData.get(this.internalTrack.id);
        if (!u) return { sampleIndex: -1, correctSampleFound: !1 };
        const l = Ai(
            u.presentationTimestamps,
            (h) => u.samples[h.sampleIndex].isKeyFrame && h.presentationTimestamp <= i,
          ),
          f = l !== -1 ? u.presentationTimestamps[l].sampleIndex : -1,
          d = l !== -1 && i < u.endTimestamp;
        return { sampleIndex: f, correctSampleFound: d };
      },
      i,
      i,
      t,
      !0,
    );
    return !a || !o ? (a ?? o) : a.timestamp > o.timestamp ? a : o;
  }
  async getNextKeyPacket(e, t) {
    const i = this.nextEac3Frames.get(e);
    if (i) return i;
    const n = this.packetToSampleIndex.get(e);
    if (n !== void 0) {
      const a = this.internalTrack.demuxer.getSampleTableForTrack(this.internalTrack),
        o = Ll(a, n),
        c = await this.fetchPacketForSampleIndex(o, t);
      return c || !this.internalTrack.demuxer.isFragmented ? c : this.fetchFirstFragmentedPacket(!0, t);
    }
    const s = this.packetToFragmentLocation.get(e);
    if (s === void 0) throw new Error("Packet was not created from this track.");
    return this.performFragmentedLookup(
      s.fragment,
      (a) => {
        if (a === s.fragment) {
          const o = a.trackData.get(this.internalTrack.id);
          for (let c = s.sampleIndex + 1; c < o.samples.length; c++)
            if (o.samples[c].isKeyFrame) return { sampleIndex: c, correctSampleFound: !0 };
        } else {
          const o = a.trackData.get(this.internalTrack.id);
          if (o && o.firstKeyFrameTimestamp !== null) {
            const c = o.samples.findIndex((u) => u.isKeyFrame);
            return (v(c !== -1), { sampleIndex: c, correctSampleFound: !0 });
          }
        }
        return { sampleIndex: -1, correctSampleFound: !1 };
      },
      -1 / 0,
      1 / 0,
      t,
    );
  }
  fetchFirstFragmentedPacket(e, t) {
    return this.performFragmentedLookup(
      null,
      (i) => {
        const n = i.trackData.get(this.internalTrack.id),
          s = (n == null ? void 0 : n.samples.findIndex((a) => !e || a.isKeyFrame)) ?? -1;
        return { sampleIndex: s, correctSampleFound: s !== -1 };
      },
      -1 / 0,
      1 / 0,
      t,
    );
  }
  async fetchPacketForSampleIndex(e, t, i = -1 / 0) {
    var f, d;
    if (e === -1) return null;
    const n = this.internalTrack.demuxer.getSampleTableForTrack(this.internalTrack),
      s = Ul(n, e);
    if (!s) return null;
    const a = this.internalTrack.demuxer.reader.fileSize;
    if (a !== null && s.sampleOffset + s.sampleSize > a) return null;
    let o;
    if (t.metadataOnly && ((f = this.internalTrack.info) == null ? void 0 : f.codec) !== "eac3") o = He;
    else {
      let h = this.internalTrack.demuxer.reader.requestSlice(s.sampleOffset, s.sampleSize);
      if ((D(h) && (h = await h), !h)) return null;
      if (((o = X(h, s.sampleSize)), this.internalTrack.encryptionInfo)) {
        let p = null;
        if (this.internalTrack.encryptionAuxInfo) {
          const g = await so(
            this.internalTrack.demuxer.reader,
            this.internalTrack.encryptionInfo,
            this.internalTrack.encryptionAuxInfo,
          );
          e < g.length && (p = g[e]);
        }
        (p ?? (p = Cs(this.internalTrack.encryptionInfo)), p && (o = await vs(this.internalTrack, p, o, null)));
      }
    }
    const c = (s.presentationTimestamp - this.internalTrack.timestampOffset) / this.internalTrack.timescale,
      u = s.duration / this.internalTrack.timescale,
      l = new _e(o, s.isKeyFrame ? "key" : "delta", c, u, e, s.sampleSize);
    return ((d = this.internalTrack.info) == null ? void 0 : d.codec) === "eac3"
      ? this.splitEac3Sample(l, t, i, this.packetToSampleIndex, e)
      : (this.packetToSampleIndex.set(l, e), l);
  }
  async fetchPacketInFragment(e, t, i, n) {
    var d, h;
    if (t === -1) return null;
    const a = e.trackData.get(this.internalTrack.id).samples[t];
    v(a);
    const o = this.internalTrack.demuxer.reader.fileSize;
    if (o !== null && a.byteOffset + a.byteSize > o) return null;
    let c;
    if (i.metadataOnly && ((d = this.internalTrack.info) == null ? void 0 : d.codec) !== "eac3") c = He;
    else {
      let p = this.internalTrack.demuxer.reader.requestSlice(a.byteOffset, a.byteSize);
      if ((D(p) && (p = await p), !p)) return null;
      if (((c = X(p, a.byteSize)), this.internalTrack.encryptionInfo)) {
        const g = a.encryption ?? Cs(this.internalTrack.encryptionInfo);
        g && (c = await vs(this.internalTrack, g, c, e));
      }
    }
    const u = (a.presentationTimestamp - this.internalTrack.timestampOffset) / this.internalTrack.timescale,
      l = a.duration / this.internalTrack.timescale,
      f = new _e(c, a.isKeyFrame ? "key" : "delta", u, l, e.moofOffset + t, a.byteSize);
    return ((h = this.internalTrack.info) == null ? void 0 : h.codec) === "eac3"
      ? this.splitEac3Sample(f, i, n, this.packetToFragmentLocation, { fragment: e, sampleIndex: t })
      : (this.packetToFragmentLocation.set(f, { fragment: e, sampleIndex: t }), f);
  }
  async performFragmentedLookup(e, t, i, n, s, a = !1) {
    var g, m;
    const { demuxer: o, fragmentLookupTable: c, fragmentPositionCache: u } = this.internalTrack;
    let l = null,
      f = -1;
    if (e) {
      const { sampleIndex: k, correctSampleFound: S } = t(e);
      if (S) return this.fetchPacketInFragment(e, k, s, i);
      k !== -1 && ((l = e), (f = k));
    }
    let d = ne(c, i, (k) => k.timestamp),
      h = ne(u, i, (k) => k.startTimestamp),
      p = 1 / 0;
    for (;;) {
      for (; d !== -1 && c[d].moofOffset >= p; ) d--;
      for (; h !== -1 && (u[h].moofOffset >= p || (a && !u[h].hasKeyFrame)); ) h--;
      const k =
        Math.max(
          ((g = c[d]) == null ? void 0 : g.moofOffset) ?? 0,
          ((m = u[h]) == null ? void 0 : m.moofOffset) ?? 0,
        ) || null;
      let S,
        w = null;
      e ? (k === null || e.moofOffset >= k ? ((S = e.moofOffset + e.moofSize), (w = e)) : (S = k)) : (S = k ?? 0);
      const P = w ? w.moofOffset : S;
      for (; S < p; ) {
        if (w) {
          const C = w.trackData.get(this.internalTrack.id);
          if (C && C.startTimestamp > n) break;
          w = null;
        }
        const b = o.fragmentSummaries.get(S);
        if (b && !b.trackIds.has(this.internalTrack.id)) {
          S += b.moofSize;
          continue;
        }
        let x = o.reader.requestSliceRange(S, ni, Ci);
        if ((D(x) && (x = await x), !x)) break;
        const I = S,
          T = xt(x);
        if (!T) break;
        if (T.name === "moof") {
          if (((w = await o.readFragment(I)), !w)) break;
          const { sampleIndex: C, correctSampleFound: _ } = t(w);
          if (_) return this.fetchPacketInFragment(w, C, s, i);
          C !== -1 && ((l = w), (f = C));
        }
        S = I + T.totalSize;
      }
      if (k === null || (l && l.moofOffset >= k)) break;
      ((p = P), (e = null));
    }
    return l ? this.fetchPacketInFragment(l, f, s, i) : null;
  }
  splitEac3Sample(e, t, i, n, s) {
    const a = this.internalTrack.info;
    v((a == null ? void 0 : a.type) === "audio");
    const o = ol(e.data) ?? [{ offset: 0, size: e.data.byteLength, blockCount: 6 }],
      c = (i - this.internalTrack.timestampOffset) / this.internalTrack.timescale;
    let u = null,
      l = null,
      f = 0;
    for (let d = 0; d < o.length; d++) {
      const h = o[d],
        p = e.timestamp + (256 * f) / a.sampleRate,
        g = o.length === 1 ? e.duration : (256 * h.blockCount) / a.sampleRate,
        m = new _e(
          t.metadataOnly ? He : e.data.subarray(h.offset, h.offset + h.size),
          "key",
          p,
          g,
          8 * e.sequenceNumber + d,
          h.size,
        );
      (n.set(m, s), l && this.nextEac3Frames.set(l, m), (d === 0 || p <= c) && (u = m), (l = m), (f += h.blockCount));
    }
    return (v(u), u);
  }
}
class Ss extends io {
  constructor(e) {
    (super(e), (this.decoderConfigPromise = null));
  }
  getType() {
    return "video";
  }
  getCodec() {
    return this.internalTrack.info.codec;
  }
  getCodedWidth() {
    return this.internalTrack.info.width;
  }
  getCodedHeight() {
    return this.internalTrack.info.height;
  }
  getSquarePixelWidth() {
    return this.internalTrack.info.squarePixelWidth;
  }
  getSquarePixelHeight() {
    return this.internalTrack.info.squarePixelHeight;
  }
  getTransformationMatrix() {
    return [...this.internalTrack.matrix];
  }
  async getColorSpace() {
    var t, i, n, s;
    const e = await this.getDecoderConfig();
    return e
      ? {
          primaries: (t = e.colorSpace) == null ? void 0 : t.primaries,
          transfer: (i = e.colorSpace) == null ? void 0 : i.transfer,
          matrix: (n = e.colorSpace) == null ? void 0 : n.matrix,
          fullRange: (s = e.colorSpace) == null ? void 0 : s.fullRange,
        }
      : this.internalTrack.info.colorSpace;
  }
  async canBeTransparent() {
    return (
      this.internalTrack.info.codec === "prores" &&
      (this.internalTrack.info.proresFormat === "ap4h" || this.internalTrack.info.proresFormat === "ap4x")
    );
  }
  async getDecoderConfig() {
    return this.internalTrack.info.codec
      ? (this.decoderConfigPromise ??
          (this.decoderConfigPromise = (async () => {
            var t, i, n, s;
            if (this.internalTrack.info.codec === "avc" && !this.internalTrack.info.codecDescription) {
              const a = await this.getFirstPacket({});
              this.internalTrack.info.avcCodecInfo = a && En(a.data);
            } else if (this.internalTrack.info.codec === "hevc" && !this.internalTrack.info.codecDescription) {
              const a = await this.getFirstPacket({});
              this.internalTrack.info.hevcCodecInfo = a && An(a.data);
            } else if (
              this.internalTrack.info.codec === "vp9" &&
              (!this.internalTrack.info.vp9CodecInfo || !Qc(this.internalTrack.info.vp9CodecInfo))
            ) {
              const a = await this.getFirstPacket({}),
                o = a && Ua(a.data);
              o &&
                (this.internalTrack.info.vp9CodecInfo = {
                  ...(this.internalTrack.info.vp9CodecInfo ?? o),
                  videoFullRangeFlag: o.videoFullRangeFlag,
                  colourPrimaries: o.colourPrimaries,
                  transferCharacteristics: o.transferCharacteristics,
                  matrixCoefficients: o.matrixCoefficients,
                });
            } else if (
              this.internalTrack.info.codec === "av1" &&
              (!this.internalTrack.info.av1CodecInfo || !La(this.internalTrack.info.av1CodecInfo))
            ) {
              const a = await this.getFirstPacket({}),
                o = a && dr(a.data);
              o && (this.internalTrack.info.av1CodecInfo = o);
            } else if (this.internalTrack.info.codec === "prores" && !this.internalTrack.info.proresCodecInfo) {
              const a = await this.getFirstPacket({});
              this.internalTrack.info.proresCodecInfo = a && Va(a.data);
            }
            if (!xn(this.internalTrack.info.colorSpace)) {
              const a = Uo(this.internalTrack.info);
              ((t = this.internalTrack.info.colorSpace).primaries ?? (t.primaries = a.primaries),
                (i = this.internalTrack.info.colorSpace).transfer ?? (i.transfer = a.transfer),
                (n = this.internalTrack.info.colorSpace).matrix ?? (n.matrix = a.matrix),
                (s = this.internalTrack.info.colorSpace).fullRange ?? (s.fullRange = a.fullRange));
            }
            const e = {
              codec: Xn(this.internalTrack.info),
              codedWidth: this.internalTrack.info.width,
              codedHeight: this.internalTrack.info.height,
              description: this.internalTrack.info.codecDescription ?? void 0,
              colorSpace: this.internalTrack.info.colorSpace,
            };
            return (
              (this.internalTrack.info.width !== this.internalTrack.info.squarePixelWidth ||
                this.internalTrack.info.height !== this.internalTrack.info.squarePixelHeight) &&
                ((e.displayAspectWidth = this.internalTrack.info.squarePixelWidth),
                (e.displayAspectHeight = this.internalTrack.info.squarePixelHeight)),
              e
            );
          })()))
      : null;
  }
}
class ws extends io {
  constructor(e) {
    (super(e), (this.decoderConfigPromise = null));
  }
  getType() {
    return "audio";
  }
  getCodec() {
    return this.internalTrack.info.codec;
  }
  getNumberOfChannels() {
    return this.internalTrack.info.numberOfChannels;
  }
  getSampleRate() {
    return this.internalTrack.info.sampleRate;
  }
  async getDecoderConfig() {
    return this.internalTrack.info.codec
      ? (this.decoderConfigPromise ??
          (this.decoderConfigPromise = (async () => {
            if (this.internalTrack.info.codec === "dts" && !this.internalTrack.info.dtsFormat) {
              const e = await this.getFirstPacket({});
              this.internalTrack.info.dtsFormat = e && Ga(e.data);
            }
            return {
              codec: jn(this.internalTrack.info),
              numberOfChannels: this.internalTrack.info.numberOfChannels,
              sampleRate: this.internalTrack.info.sampleRate,
              description: this.internalTrack.info.codecDescription ?? void 0,
            };
          })()))
      : null;
  }
}
const hn = (r, e) => {
    if (r.sortedCompositionTimeOffsets) return ro(r, e, !1);
    {
      const t = ne(r.sampleTimingEntries, e, (n) => n.startDecodeTimestamp);
      if (t === -1) return -1;
      const i = r.sampleTimingEntries[t];
      return i.delta === 0
        ? i.startIndex + i.count - 1
        : i.startIndex + Math.min(Math.floor((e - i.startDecodeTimestamp) / i.delta), i.count - 1);
    }
  },
  zl = (r, e) => {
    if (!r.keySampleIndices) return hn(r, e);
    if (r.sortedCompositionTimeOffsets) return ro(r, e, !0);
    {
      const t = hn(r, e),
        i = ne(r.keySampleIndices, t, (n) => n);
      return r.keySampleIndices[i] ?? -1;
    }
  },
  Ul = (r, e) => {
    if (e >= r.sampleCount) return null;
    const t = ne(r.sampleTimingEntries, e, (m) => m.startIndex),
      i = r.sampleTimingEntries[t];
    let s = i.startDecodeTimestamp + (e - i.startIndex) * i.delta;
    const a = ne(r.sampleCompositionTimeOffsets, e, (m) => m.startIndex),
      o = r.sampleCompositionTimeOffsets[a];
    o && e - o.startIndex < o.count && (s += o.offset);
    const c = r.sampleSizes[Math.min(e, r.sampleSizes.length - 1)],
      u = ne(r.sampleToChunk, e, (m) => m.startSampleIndex),
      l = r.sampleToChunk[u],
      f = l.startChunkIndex + Math.floor((e - l.startSampleIndex) / l.samplesPerChunk),
      d = r.chunkOffsets[f],
      h = l.startSampleIndex + (f - l.startChunkIndex) * l.samplesPerChunk;
    let p = d;
    r.sampleSizes.length === 1 ? (p += c * (e - h)) : (p += r.cumulativeSampleSizes[e] - r.cumulativeSampleSizes[h]);
    let g = i.delta;
    if (r.sortedCompositionTimeOffsets) {
      const m = Hl(r, e, s);
      m !== null && (g = m - s);
    }
    return {
      presentationTimestamp: s,
      duration: g,
      sampleOffset: p,
      sampleSize: c,
      chunkOffset: d,
      isKeyFrame: r.keySampleIndices ? Ui(r.keySampleIndices, e, (m) => m) !== -1 : !0,
    };
  },
  ro = (r, e, t) => {
    const i = r.sortedCompositionTimeOffsets;
    let n = -1,
      s = -1 / 0;
    const a = ne(i, e, (o) => o.startTimestamp);
    for (let o = a; o >= 0; o--) {
      const c = i[o];
      if (c.maxLastTimestamp < s) break;
      let u = c.lastTimestamp <= e ? c.startIndex + c.count - 1 : no(r, c, (f, d) => d > e) - 1;
      if (t) {
        const f = ne(r.keySampleIndices, u, (d) => d);
        u = r.keySampleIndices[f] ?? -1;
      }
      if (u < c.startIndex) continue;
      const l = Nn(r, u) + c.offset;
      (l > s || (l === s && u > n)) && ((n = u), (s = l));
    }
    return n;
  },
  Hl = (r, e, t) => {
    var a;
    const i = r.sortedCompositionTimeOffsets,
      n = ne(i, t, (o) => o.startTimestamp);
    let s = ((a = i[n + 1]) == null ? void 0 : a.startTimestamp) ?? null;
    for (let o = n; o >= 0; o--) {
      const c = i[o];
      if (c.maxLastTimestamp < t) break;
      const u = no(r, c, (f, d) => d > t || (d === t && f > e));
      if (u === c.startIndex + c.count) continue;
      const l = Nn(r, u) + c.offset;
      (s === null || l < s) && (s = l);
    }
    return s;
  },
  no = (r, e, t) => {
    let i = e.startIndex,
      n = e.startIndex + e.count;
    for (; i < n; ) {
      const s = Math.floor((i + n) / 2);
      t(s, Nn(r, s) + e.offset) ? (n = s) : (i = s + 1);
    }
    return i;
  },
  Nn = (r, e) => {
    const t = ne(r.sampleTimingEntries, e, (n) => n.startIndex),
      i = r.sampleTimingEntries[t];
    return i.startDecodeTimestamp + (e - i.startIndex) * i.delta;
  },
  Ll = (r, e) => {
    if (!r.keySampleIndices) return e + 1;
    const t = ne(r.keySampleIndices, e, (i) => i);
    return r.keySampleIndices[t + 1] ?? -1;
  },
  Gi = (r, e) => {
    ((r.startTimestamp += e), (r.endTimestamp += e), (r.endDecodeTimestamp += e));
    for (const t of r.samples) t.presentationTimestamp += e;
    for (const t of r.presentationTimestamps) t.presentationTimestamp += e;
  },
  Ts = (r) => [Ot(r), Ot(r), Yr(r), Ot(r), Ot(r), Yr(r), Ot(r), Ot(r), Yr(r)],
  xs = (r, e) => {
    const t = r.info;
    if (t.type !== "video") return;
    const { num: i, den: n } = e;
    !(i > 0 && n > 0) ||
      i === n ||
      (i > n
        ? ((t.squarePixelWidth = Math.round((t.width * i) / n)), (t.squarePixelHeight = t.height))
        : ((t.squarePixelWidth = t.width), (t.squarePixelHeight = Math.round((t.height * n) / i))));
  },
  Ps = (r, e) => {
    for (; r.length > 0 && ve(r).startIndex >= e; ) r.pop();
    const t = ve(r);
    t && (t.count = Math.min(t.count, e - t.startIndex));
  },
  Is = (r, e) =>
    e
      ? (e.encryptionAuxInfo ??
        (e.encryptionAuxInfo = {
          defaultSampleInfoSize: 0,
          sampleSizes: null,
          sampleCount: 0,
          offset: null,
          resolved: null,
        }))
      : (r.encryptionAuxInfo ??
        (r.encryptionAuxInfo = {
          defaultSampleInfoSize: 0,
          sampleSizes: null,
          sampleCount: 0,
          offset: null,
          resolved: null,
        })),
  so = async (r, e, t) => {
    if (t.resolved) return t.resolved;
    if (t.offset === null || t.sampleCount === 0)
      throw new Error("Incomplete saiz/saio info; cannot resolve encryption data.");
    let i = 0;
    if (t.defaultSampleInfoSize > 0) i = t.defaultSampleInfoSize * t.sampleCount;
    else {
      v(t.sampleSizes);
      for (let o = 0; o < t.sampleCount; o++) i += t.sampleSizes[o];
    }
    let n = r.requestSlice(t.offset, i);
    if ((D(n) && (n = await n), !n)) throw new Error("Failed to read auxiliary encryption info.");
    const s = e.defaultPerSampleIvSize;
    if (s === null) throw new Error("Invalid file: encrypted track is missing its tenc box.");
    const a = [];
    for (let o = 0; o < t.sampleCount; o++) {
      const c = t.defaultSampleInfoSize > 0 ? t.defaultSampleInfoSize : t.sampleSizes[o],
        u = new Uint8Array(16);
      if (s > 0) u.set(X(n, s), 0);
      else if (e.defaultConstantIv) u.set(e.defaultConstantIv, 0);
      else throw new Error("Invalid file: encrypted sample has no IV.");
      let l = null;
      if (c > s) {
        const f = Se(n);
        l = [];
        for (let d = 0; d < f; d++) {
          const h = Se(n),
            p = U(n);
          l.push({ clearLen: h, protectedLen: p });
        }
      }
      a.push({ iv: u, subsamples: l });
    }
    return ((t.resolved = a), a);
  },
  Cs = (r) => (r.defaultConstantIv ? { iv: r.defaultConstantIv, subsamples: null } : null),
  vs = async (r, e, t, i) => {
    var c;
    v(r.encryptionInfo);
    const n = r.encryptionInfo;
    if (n.defaultKid === null) throw new Error("Invalid file: encrypted track is missing its tenc box.");
    const s = n.defaultKid;
    let a;
    const o = r.demuxer.decryptionKeyCache.get(s);
    if (o) a = await o;
    else {
      if (!((c = r.demuxer.input._formatOptions.isobmff) != null && c.resolveKeyId))
        throw new Error(
          "Encrypted media samples encountered. To decrypt them, please provide a callback for InputOptions.formatOptions.isobmff.resolveKeyId.",
        );
      const u = (async () => {
        let l = r.demuxer.psshBoxes;
        if (i) {
          l = [...l, ...i.psshBoxes].filter((d) => d.keyIds === null || d.keyIds.includes(s));
          for (let d = 0; d < l.length - 1; d++)
            for (let h = d + 1; h < l.length; h++) Za(l[d], l[h]) && (l.splice(h, 1), h--);
        }
        const f = await r.demuxer.input._formatOptions.isobmff.resolveKeyId({ keyId: s, psshBoxes: l });
        if (
          !((typeof f == "string" && f.length === 32 && uc.test(f)) || (f instanceof Uint8Array && f.byteLength === 16))
        )
          throw new TypeError(
            "resolveKeyId must return a 32-character hex string or a 16-byte Uint8Array containing the decryption key.",
          );
        return f instanceof Uint8Array ? f : dc(f);
      })();
      (r.demuxer.decryptionKeyCache.set(s, u), (a = await u));
    }
    return n.scheme === "cenc" || n.scheme === "cens" ? Vl(a, n, e, t) : ql(a, n, e, t);
  },
  Vl = async (r, e, t, i) => {
    const n = new Uint8Array(16);
    n.set(t.iv, 0);
    const s = await crypto.subtle.importKey("raw", r, { name: "AES-CTR" }, !1, ["decrypt"]),
      a = async (p) => {
        const g = await crypto.subtle.decrypt({ name: "AES-CTR", counter: n, length: 64 }, s, p);
        return new Uint8Array(g);
      };
    if (!t.subsamples) return a(i);
    v(e.defaultCryptByteBlock !== null && e.defaultSkipByteBlock !== null);
    const o = ao(t.subsamples, e.defaultCryptByteBlock, e.defaultSkipByteBlock, i.length);
    let c = 0;
    for (const p of o) for (const g of p.perSubsample) c += g.length;
    const u = new Uint8Array(c);
    let l = 0;
    for (const p of o)
      for (const g of p.perSubsample) (u.set(i.subarray(g.offset, g.offset + g.length), l), (l += g.length));
    const f = await a(u),
      d = new Uint8Array(i);
    let h = 0;
    for (const p of o) for (const g of p.perSubsample) (d.set(f.subarray(h, h + g.length), g.offset), (h += g.length));
    return d;
  },
  ql = (r, e, t, i) => {
    const n = new to();
    n.init({ key: r, iv: t.iv });
    const s = e.defaultCryptByteBlock,
      a = e.defaultSkipByteBlock;
    if ((v(s !== null && a !== null), !t.subsamples)) {
      const l = new Uint8Array(i),
        f = Math.floor(i.length / 16);
      for (let d = 0; d < f; d++) {
        const h = d * 16;
        (n.in.set(i.subarray(h, h + 16)), n.decrypt(), l.set(n.out, h));
      }
      return l;
    }
    if (s === 0 && a === 0) throw new Error("cbcs with subsamples requires pattern encryption.");
    const o = new Uint8Array(i),
      c = ao(t.subsamples, s, a, i.length),
      u = new DataView(t.iv.buffer, t.iv.byteOffset, 16);
    for (const l of c) {
      ((n.iv[0] = u.getUint32(0, !1)),
        (n.iv[1] = u.getUint32(4, !1)),
        (n.iv[2] = u.getUint32(8, !1)),
        (n.iv[3] = u.getUint32(12, !1)));
      for (const f of l.perSubsample) {
        const d = f.length / 16;
        for (let h = 0; h < d; h++) {
          const p = f.offset + h * 16;
          (n.in.set(i.subarray(p, p + 16)), n.decrypt(), o.set(n.out, p));
        }
      }
    }
    return o;
  },
  ao = (r, e, t, i) => {
    const n = [],
      s = e !== 0 || t !== 0;
    let a = 0;
    for (const o of r) {
      if (a + o.clearLen + o.protectedLen > i)
        throw new Error("Invalid encryption info: subsamples exceed the sample size.");
      a += o.clearLen;
      const c = [];
      if (!s) (o.protectedLen > 0 && c.push({ offset: a, length: o.protectedLen }), (a += o.protectedLen));
      else {
        let u = o.protectedLen,
          l = a;
        for (; u > 0 && !(u < 16 * e); ) {
          const f = 16 * e;
          (c.push({ offset: l, length: f }), (l += f), (u -= f));
          const d = Math.min(16 * t, u);
          ((l += d), (u -= d));
        }
        a += o.protectedLen;
      }
      n.push({ perSubsample: c });
    }
    return n;
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ var F;
(function (r) {
  ((r[(r.EBML = 440786851)] = "EBML"),
    (r[(r.EBMLVersion = 17030)] = "EBMLVersion"),
    (r[(r.EBMLReadVersion = 17143)] = "EBMLReadVersion"),
    (r[(r.EBMLMaxIDLength = 17138)] = "EBMLMaxIDLength"),
    (r[(r.EBMLMaxSizeLength = 17139)] = "EBMLMaxSizeLength"),
    (r[(r.DocType = 17026)] = "DocType"),
    (r[(r.DocTypeVersion = 17031)] = "DocTypeVersion"),
    (r[(r.DocTypeReadVersion = 17029)] = "DocTypeReadVersion"),
    (r[(r.Void = 236)] = "Void"),
    (r[(r.Segment = 408125543)] = "Segment"),
    (r[(r.SeekHead = 290298740)] = "SeekHead"),
    (r[(r.Seek = 19899)] = "Seek"),
    (r[(r.SeekID = 21419)] = "SeekID"),
    (r[(r.SeekPosition = 21420)] = "SeekPosition"),
    (r[(r.Duration = 17545)] = "Duration"),
    (r[(r.Info = 357149030)] = "Info"),
    (r[(r.TimestampScale = 2807729)] = "TimestampScale"),
    (r[(r.DateUTC = 17505)] = "DateUTC"),
    (r[(r.Title = 31657)] = "Title"),
    (r[(r.MuxingApp = 19840)] = "MuxingApp"),
    (r[(r.WritingApp = 22337)] = "WritingApp"),
    (r[(r.Tracks = 374648427)] = "Tracks"),
    (r[(r.TrackEntry = 174)] = "TrackEntry"),
    (r[(r.TrackNumber = 215)] = "TrackNumber"),
    (r[(r.TrackUID = 29637)] = "TrackUID"),
    (r[(r.TrackType = 131)] = "TrackType"),
    (r[(r.FlagEnabled = 185)] = "FlagEnabled"),
    (r[(r.FlagDefault = 136)] = "FlagDefault"),
    (r[(r.FlagForced = 21930)] = "FlagForced"),
    (r[(r.FlagOriginal = 21934)] = "FlagOriginal"),
    (r[(r.FlagHearingImpaired = 21931)] = "FlagHearingImpaired"),
    (r[(r.FlagVisualImpaired = 21932)] = "FlagVisualImpaired"),
    (r[(r.FlagCommentary = 21935)] = "FlagCommentary"),
    (r[(r.FlagLacing = 156)] = "FlagLacing"),
    (r[(r.MaxBlockAdditionID = 21998)] = "MaxBlockAdditionID"),
    (r[(r.Name = 21358)] = "Name"),
    (r[(r.Language = 2274716)] = "Language"),
    (r[(r.LanguageBCP47 = 2274717)] = "LanguageBCP47"),
    (r[(r.CodecID = 134)] = "CodecID"),
    (r[(r.CodecPrivate = 25506)] = "CodecPrivate"),
    (r[(r.CodecDelay = 22186)] = "CodecDelay"),
    (r[(r.SeekPreRoll = 22203)] = "SeekPreRoll"),
    (r[(r.DefaultDuration = 2352003)] = "DefaultDuration"),
    (r[(r.Video = 224)] = "Video"),
    (r[(r.PixelWidth = 176)] = "PixelWidth"),
    (r[(r.PixelHeight = 186)] = "PixelHeight"),
    (r[(r.DisplayWidth = 21680)] = "DisplayWidth"),
    (r[(r.DisplayHeight = 21690)] = "DisplayHeight"),
    (r[(r.DisplayUnit = 21682)] = "DisplayUnit"),
    (r[(r.StereoMode = 21432)] = "StereoMode"),
    (r[(r.AlphaMode = 21440)] = "AlphaMode"),
    (r[(r.Audio = 225)] = "Audio"),
    (r[(r.SamplingFrequency = 181)] = "SamplingFrequency"),
    (r[(r.OutputSamplingFrequency = 30901)] = "OutputSamplingFrequency"),
    (r[(r.Channels = 159)] = "Channels"),
    (r[(r.BitDepth = 25188)] = "BitDepth"),
    (r[(r.SimpleBlock = 163)] = "SimpleBlock"),
    (r[(r.BlockGroup = 160)] = "BlockGroup"),
    (r[(r.Block = 161)] = "Block"),
    (r[(r.BlockAdditions = 30113)] = "BlockAdditions"),
    (r[(r.BlockMore = 166)] = "BlockMore"),
    (r[(r.BlockAdditional = 165)] = "BlockAdditional"),
    (r[(r.BlockAddID = 238)] = "BlockAddID"),
    (r[(r.BlockDuration = 155)] = "BlockDuration"),
    (r[(r.ReferenceBlock = 251)] = "ReferenceBlock"),
    (r[(r.Cluster = 524531317)] = "Cluster"),
    (r[(r.Timestamp = 231)] = "Timestamp"),
    (r[(r.Cues = 475249515)] = "Cues"),
    (r[(r.CuePoint = 187)] = "CuePoint"),
    (r[(r.CueTime = 179)] = "CueTime"),
    (r[(r.CueTrackPositions = 183)] = "CueTrackPositions"),
    (r[(r.CueTrack = 247)] = "CueTrack"),
    (r[(r.CueClusterPosition = 241)] = "CueClusterPosition"),
    (r[(r.CueRelativePosition = 240)] = "CueRelativePosition"),
    (r[(r.Colour = 21936)] = "Colour"),
    (r[(r.MatrixCoefficients = 21937)] = "MatrixCoefficients"),
    (r[(r.TransferCharacteristics = 21946)] = "TransferCharacteristics"),
    (r[(r.Primaries = 21947)] = "Primaries"),
    (r[(r.Range = 21945)] = "Range"),
    (r[(r.Projection = 30320)] = "Projection"),
    (r[(r.ProjectionType = 30321)] = "ProjectionType"),
    (r[(r.ProjectionPoseYaw = 30323)] = "ProjectionPoseYaw"),
    (r[(r.ProjectionPosePitch = 30324)] = "ProjectionPosePitch"),
    (r[(r.ProjectionPoseRoll = 30325)] = "ProjectionPoseRoll"),
    (r[(r.Attachments = 423732329)] = "Attachments"),
    (r[(r.AttachedFile = 24999)] = "AttachedFile"),
    (r[(r.FileDescription = 18046)] = "FileDescription"),
    (r[(r.FileName = 18030)] = "FileName"),
    (r[(r.FileMediaType = 18016)] = "FileMediaType"),
    (r[(r.FileData = 18012)] = "FileData"),
    (r[(r.FileUID = 18094)] = "FileUID"),
    (r[(r.Chapters = 272869232)] = "Chapters"),
    (r[(r.Tags = 307544935)] = "Tags"),
    (r[(r.Tag = 29555)] = "Tag"),
    (r[(r.Targets = 25536)] = "Targets"),
    (r[(r.TargetTypeValue = 26826)] = "TargetTypeValue"),
    (r[(r.TargetType = 25546)] = "TargetType"),
    (r[(r.TagTrackUID = 25541)] = "TagTrackUID"),
    (r[(r.TagEditionUID = 25545)] = "TagEditionUID"),
    (r[(r.TagChapterUID = 25540)] = "TagChapterUID"),
    (r[(r.TagAttachmentUID = 25542)] = "TagAttachmentUID"),
    (r[(r.SimpleTag = 26568)] = "SimpleTag"),
    (r[(r.TagName = 17827)] = "TagName"),
    (r[(r.TagLanguage = 17530)] = "TagLanguage"),
    (r[(r.TagString = 17543)] = "TagString"),
    (r[(r.TagBinary = 17541)] = "TagBinary"),
    (r[(r.ContentEncodings = 28032)] = "ContentEncodings"),
    (r[(r.ContentEncoding = 25152)] = "ContentEncoding"),
    (r[(r.ContentEncodingOrder = 20529)] = "ContentEncodingOrder"),
    (r[(r.ContentEncodingScope = 20530)] = "ContentEncodingScope"),
    (r[(r.ContentCompression = 20532)] = "ContentCompression"),
    (r[(r.ContentCompAlgo = 16980)] = "ContentCompAlgo"),
    (r[(r.ContentCompSettings = 16981)] = "ContentCompSettings"),
    (r[(r.ContentEncryption = 20533)] = "ContentEncryption"));
})(F || (F = {}));
const oo = [F.EBML, F.Segment],
  Ni = [F.SeekHead, F.Info, F.Cluster, F.Tracks, F.Cues, F.Attachments, F.Chapters, F.Tags],
  nr = [...oo, ...Ni],
  Wl = Date.UTC(2001, 0, 1),
  co = 8,
  Ge = 2,
  dt = 2 * co,
  lo = (r) => {
    if (r.remainingLength < 1) return null;
    const e = j(r);
    if ((r.skip(-1), e === 0)) return null;
    let t = 1,
      i = 128;
    for (; (e & i) === 0; ) (t++, (i >>= 1));
    return r.remainingLength < t ? null : t;
  },
  Pi = (r) => {
    if (r.remainingLength < 1) return null;
    const e = j(r);
    if (e === 0) return null;
    let t = 1,
      i = 128;
    for (; (e & i) === 0; ) (t++, (i >>= 1));
    if (r.remainingLength < t - 1) return null;
    let n = e & (i - 1);
    for (let s = 1; s < t; s++) ((n *= 256), (n += j(r)));
    return n;
  },
  ee = (r, e) => {
    if (e > 8) throw new Error("Bad unsigned int size " + e);
    let t = 0;
    for (let i = 0; i < e; i++) ((t *= 256), (t += j(r)));
    return t;
  },
  uo = (r, e) => {
    if (e > 8) throw new Error("Bad unsigned int size " + e);
    let t = 0n;
    for (let i = 0; i < e; i++) ((t <<= 8n), (t += BigInt(j(r))));
    return t;
  },
  Xl = (r, e) => (e === 0 ? 0n : BigInt.asIntN(8 * e, uo(r, e))),
  fo = (r) => {
    const e = lo(r);
    return e === null || r.remainingLength < e ? null : ee(r, e);
  },
  ho = (r) => {
    const e = r.filePos,
      t = Pi(r);
    if (t === null) return null;
    const i = r.filePos - e;
    if (t !== 2 ** (7 * i) - 1) return t;
  },
  it = (r) => {
    v(r.remainingLength >= Ge);
    const e = fo(r);
    if (e === null) return null;
    const t = ho(r);
    return t === null ? null : { id: e, size: t };
  },
  ri = (r, e) => {
    const t = X(r, e);
    let i = "";
    for (let n = 0; n < e && t[n] !== 0; n++) i += String.fromCharCode(t[n]);
    return i;
  },
  Kt = (r, e) => {
    const t = X(r, e);
    let i = 0;
    for (; i < e && t[i] !== 0; ) i += 1;
    return Be.decode(t.subarray(0, i));
  },
  Gt = (r, e) => {
    if (e === 0) return 0;
    if (e !== 4 && e !== 8) throw new Error("Bad float size " + e);
    return e === 4 ? Rd(r) : Do(r);
  },
  mn = async (r, e, t, i) => {
    const n = new Set(t);
    let s = e;
    for (; i === null || s < i; ) {
      let a = r.requestSliceRange(s, Ge, dt);
      if ((D(a) && (a = await a), !a)) break;
      const o = it(a);
      if (!o) break;
      if (n.has(o.id)) return { pos: s, found: !0 };
      (ot(o.size), (s = a.filePos + o.size));
    }
    return { pos: i !== null && i > s ? i : s, found: !1 };
  },
  mo = async (r, e, t, i) => {
    const s = new Set(t);
    let a = e;
    for (; a < i; ) {
      let o = r.requestSliceRange(a, 0, Math.min(65536, i - a));
      if ((D(o) && (o = await o), !o || o.length === 0)) break;
      const c = Math.max(o.length - co, 1);
      for (let u = 0; u < c; u++) {
        o.filePos = a;
        const l = fo(o);
        if (l !== null && s.has(l)) return a;
        a++;
      }
    }
    return null;
  },
  Fe = {
    avc: "V_MPEG4/ISO/AVC",
    hevc: "V_MPEGH/ISO/HEVC",
    vp8: "V_VP8",
    vp9: "V_VP9",
    av1: "V_AV1",
    prores: "V_PRORES",
    aac: "A_AAC",
    mp3: "A_MPEG/L3",
    opus: "A_OPUS",
    vorbis: "A_VORBIS",
    flac: "A_FLAC",
    ac3: "A_AC3",
    eac3: "A_EAC3",
    dts: "A_DTS",
    truehd: "A_TRUEHD",
  };
function ot(r) {
  if (r === void 0) throw new Error("Undefined element size is used in a place where it is not supported.");
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const jl = (r) => {
  let t = (r.hasVideo ? "video/" : r.hasAudio ? "audio/" : "application/") + (r.isWebM ? "webm" : "x-matroska");
  if (r.codecStrings.length > 0) {
    const i = [...new Set(r.codecStrings.filter(Boolean))];
    t += `; codecs="${i.join(", ")}"`;
  }
  return t;
};
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ var lt;
(function (r) {
  ((r[(r.None = 0)] = "None"),
    (r[(r.Xiph = 1)] = "Xiph"),
    (r[(r.FixedSize = 2)] = "FixedSize"),
    (r[(r.Ebml = 3)] = "Ebml"));
})(lt || (lt = {}));
var _i;
(function (r) {
  ((r[(r.Block = 1)] = "Block"), (r[(r.Private = 2)] = "Private"), (r[(r.Next = 4)] = "Next"));
})(_i || (_i = {}));
var Ei;
(function (r) {
  ((r[(r.Zlib = 0)] = "Zlib"),
    (r[(r.Bzlib = 1)] = "Bzlib"),
    (r[(r.lzo1x = 2)] = "lzo1x"),
    (r[(r.HeaderStripping = 3)] = "HeaderStripping"));
})(Ei || (Ei = {}));
const Xr = [
    { id: F.SeekHead, flag: "seekHeadSeen" },
    { id: F.Info, flag: "infoSeen" },
    { id: F.Tracks, flag: "tracksSeen" },
    { id: F.Cues, flag: "cuesSeen" },
  ],
  po = 10 * 2 ** 20,
  Kl = 64;
class Gl extends St {
  constructor(e) {
    (super(e),
      (this.readMetadataPromise = null),
      (this.segments = []),
      (this.currentSegment = null),
      (this.currentTrack = null),
      (this.currentCluster = null),
      (this.currentBlock = null),
      (this.currentBlockAdditional = null),
      (this.currentCueTime = null),
      (this.currentDecodingInstruction = null),
      (this.currentProjection = null),
      (this.currentTagTargetIsMovie = !0),
      (this.currentSimpleTagName = null),
      (this.currentAttachedFile = null),
      (this.isWebM = !1),
      (this.claimedSeekTargets = new Set()),
      (this.elementNestingDepth = 0),
      (this.reader = e._reader));
  }
  async getTrackBackings() {
    return (await this.readMetadata(), this.segments.flatMap((e) => e.tracks.map((t) => t.trackBacking)));
  }
  async getMimeType() {
    await this.readMetadata();
    const e = await this.getTrackBackings(),
      t = await Promise.all(e.map((i) => i.getDecoderConfig().then((n) => (n == null ? void 0 : n.codec) ?? null)));
    return jl({
      isWebM: this.isWebM,
      hasVideo: this.segments.some((i) =>
        i.tracks.some((n) => {
          var s;
          return ((s = n.info) == null ? void 0 : s.type) === "video";
        }),
      ),
      hasAudio: this.segments.some((i) =>
        i.tracks.some((n) => {
          var s;
          return ((s = n.info) == null ? void 0 : s.type) === "audio";
        }),
      ),
      codecStrings: t.filter(Boolean),
    });
  }
  async getMetadataTags() {
    await this.readMetadata();
    for (const t of this.segments)
      (t.metadataTagsPromise ||
        (this.reader.fileSize !== null
          ? (t.metadataTagsPromise = this.loadSegmentMetadata(t))
          : (t.metadataTagsPromise = Promise.resolve())),
        await t.metadataTagsPromise);
    let e = {};
    for (const t of this.segments) e = { ...e, ...t.metadataTags };
    return e;
  }
  readMetadata() {
    return (
      this.readMetadataPromise ??
      (this.readMetadataPromise = (async () => {
        let e = 0;
        for (;;) {
          let t = this.reader.requestSliceRange(e, Ge, dt);
          if ((D(t) && (t = await t), !t)) break;
          const i = it(t);
          if (!i) break;
          const n = i.id;
          let s = i.size;
          const a = t.filePos;
          if (n === F.EBML) {
            ot(s);
            let o = this.reader.requestSlice(a, s);
            if ((D(o) && (o = await o), !o)) break;
            this.readContiguousElements(o);
          } else if (n === F.Segment) {
            if ((await this.readSegment(a, s), s === void 0 || this.reader.fileSize === null)) break;
          } else if (n === F.Cluster) {
            if (this.reader.fileSize === null) break;
            s === void 0 && (s = (await mn(this.reader, a, nr, this.reader.fileSize)).pos - a);
            const o = ve(this.segments);
            o && (o.elementEndPos = a + s);
          }
          (ot(s), (e = a + s));
        }
        if (this.segments.length === 0) throw new Error("No Segment element found; the file is invalid or incomplete.");
      })())
    );
  }
  async readSegment(e, t) {
    ((this.currentSegment = {
      seekHeadSeen: !1,
      infoSeen: !1,
      tracksSeen: !1,
      cuesSeen: !1,
      tagsSeen: !1,
      attachmentsSeen: !1,
      timestampScale: -1,
      timestampFactor: -1,
      duration: -1,
      seekEntries: [],
      tracks: [],
      idToTrack: new Map(),
      cuePoints: [],
      dataStartPos: e,
      elementEndPos: t === void 0 ? null : e + t,
      clusterSeekStartPos: e,
      lastReadCluster: null,
      clusterSummaries: new Map(),
      metadataTags: {},
      metadataTagsPromise: null,
    }),
      this.segments.push(this.currentSegment));
    let i = e;
    const n = new Set();
    for (; this.currentSegment.elementEndPos === null || i < this.currentSegment.elementEndPos; ) {
      let o = this.reader.requestSliceRange(i, Ge, dt);
      if ((D(o) && (o = await o), !o)) break;
      const c = i,
        u = it(o);
      if (!u || (!Ni.includes(u.id) && u.id !== F.Void)) {
        const p = await mo(this.reader, c + 1, Ni, Math.min(this.currentSegment.elementEndPos ?? 1 / 0, c + po));
        if (p) {
          i = p;
          continue;
        } else break;
      }
      const { id: l, size: f } = u,
        d = o.filePos,
        h = Xr.findIndex((p) => p.id === l);
      if (h !== -1) {
        const p = Xr[h].flag;
        ((this.currentSegment[p] = !0), l === F.SeekHead && n.add(c - e), ot(f));
        let g = this.reader.requestSlice(d, f);
        (D(g) && (g = await g), g && this.readContiguousElements(g));
      } else if (l === F.Tags || l === F.Attachments) {
        (l === F.Tags ? (this.currentSegment.tagsSeen = !0) : (this.currentSegment.attachmentsSeen = !0), ot(f));
        let p = this.reader.requestSlice(d, f);
        (D(p) && (p = await p), p && this.readContiguousElements(p));
      } else if (l === F.Cluster) {
        this.currentSegment.clusterSeekStartPos = c;
        break;
      }
      if (f === void 0) break;
      i = d + f;
    }
    if (this.reader.fileSize !== null)
      for (let o = 0; o < this.currentSegment.seekEntries.length; o++) {
        const c = this.currentSegment.seekEntries[o];
        if (
          c.id !== F.SeekHead ||
          n.has(c.segmentPosition) ||
          (n.add(c.segmentPosition), !this.claimSeekTarget(e + c.segmentPosition))
        )
          continue;
        let u = this.reader.requestSliceRange(e + c.segmentPosition, Ge, dt);
        if ((D(u) && (u = await u), !u)) continue;
        const l = it(u);
        if (!l || l.id !== F.SeekHead) continue;
        const { size: f } = l;
        ot(f);
        let d = this.reader.requestSlice(u.filePos, f);
        (D(d) && (d = await d), d && this.readContiguousElements(d));
      }
    if (
      (this.currentSegment.seekEntries.sort((o, c) => o.segmentPosition - c.segmentPosition),
      this.reader.fileSize !== null)
    )
      for (const o of this.currentSegment.seekEntries) {
        const c = Xr.find((p) => p.id === o.id);
        if (!c || this.currentSegment[c.flag] || !this.claimSeekTarget(e + o.segmentPosition)) continue;
        let u = this.reader.requestSliceRange(e + o.segmentPosition, Ge, dt);
        if ((D(u) && (u = await u), !u)) continue;
        const l = it(u);
        if (!l) continue;
        const { id: f, size: d } = l;
        if (f !== c.id) continue;
        (ot(d), (this.currentSegment[c.flag] = !0));
        let h = this.reader.requestSlice(u.filePos, d);
        (D(h) && (h = await h), h && this.readContiguousElements(h));
      }
    this.currentSegment.timestampScale === -1 &&
      ((this.currentSegment.timestampScale = 1e6), (this.currentSegment.timestampFactor = 1e9 / 1e6));
    for (const o of this.currentSegment.tracks)
      (o.defaultDurationNs !== null &&
        (o.defaultDuration = (this.currentSegment.timestampFactor * o.defaultDurationNs) / 1e9),
        (o.codecDelay = Math.round((this.currentSegment.timestampFactor * o.codecDelayNs) / 1e9)));
    for (const o of this.currentSegment.cuePoints) {
      const c = this.currentSegment.idToTrack.get(o.trackId);
      c && c.cuePoints.push(o);
    }
    for (const o of this.currentSegment.tracks) {
      const c = o.cuePoints;
      c.sort((l, f) => l.time - f.time);
      let u = 0;
      for (const l of c) (u === 0 || l.time !== c[u - 1].time) && (c[u++] = l);
      c.length = u;
    }
    let s = null,
      a = -1 / 0;
    for (const o of this.currentSegment.tracks) o.cuePoints.length > a && ((a = o.cuePoints.length), (s = o));
    for (const o of this.currentSegment.tracks) o.cuePoints.length === 0 && (o.cuePoints = s.cuePoints);
    this.currentSegment = null;
  }
  async readCluster(e, t) {
    var f, d;
    if (((f = t.lastReadCluster) == null ? void 0 : f.elementStartPos) === e) return t.lastReadCluster;
    let i = this.reader.requestSliceRange(e, Ge, dt);
    (D(i) && (i = await i), v(i));
    const n = e,
      s = it(i);
    v(s);
    const a = s.id;
    v(a === F.Cluster);
    let o = s.size;
    const c = i.filePos;
    o === void 0 && (o = (await mn(this.reader, c, nr, t.elementEndPos)).pos - c);
    let u = this.reader.requestSliceRange(c, 0, o);
    D(u) && (u = await u);
    const l = {
      segment: t,
      elementStartPos: n,
      elementEndPos: c + o,
      dataStartPos: c,
      timestamp: -1,
      trackData: new Map(),
    };
    if (u) {
      this.currentCluster = l;
      try {
        const h = this.readContiguousElements(u, nr);
        l.elementEndPos = h;
      } finally {
        ((this.currentCluster = null), (this.currentBlock = null));
      }
    }
    for (const [, h] of l.trackData) {
      const p = h.track;
      v(h.blocks.length > 0);
      let g = !1;
      for (let x = 0; x < h.blocks.length; x++) {
        const I = h.blocks[x];
        ((I.timestamp += l.timestamp), g || (g = I.lacing !== lt.None));
      }
      h.presentationTimestamps = h.blocks
        .map((x, I) => ({ timestamp: x.timestamp, blockIndex: I }))
        .sort((x, I) => x.timestamp - I.timestamp);
      for (let x = 0; x < h.presentationTimestamps.length; x++) {
        const I = h.presentationTimestamps[x],
          T = h.blocks[I.blockIndex];
        if (x < h.presentationTimestamps.length - 1) {
          const C = h.presentationTimestamps[x + 1];
          T.duration = C.timestamp - T.timestamp;
        } else
          T.duration === 0 &&
            p.defaultDuration != null &&
            T.lacing === lt.None &&
            (T.duration = Math.round(p.defaultDuration));
      }
      if (
        (g &&
          ((h.blocks = this.expandLacedBlocks(h.blocks, p)),
          (h.presentationTimestamps = h.blocks
            .map((x, I) => ({ timestamp: x.timestamp, blockIndex: I }))
            .sort((x, I) => x.timestamp - I.timestamp))),
        ((d = p.info) == null ? void 0 : d.type) === "audio" && p.info.codec)
      ) {
        const x = No.includes(p.info.codec);
        for (const I of h.blocks) (I.decoded || !x) && (I.isKeyFrame = qa(p.info.codec, I.data) === "key");
      }
      const m = h.presentationTimestamps.find((x) => h.blocks[x.blockIndex].isKeyFrame);
      m && (h.firstKeyFrameTimestamp = m.timestamp);
      const k = h.blocks[h.presentationTimestamps[0].blockIndex],
        S = h.blocks[ve(h.presentationTimestamps).blockIndex];
      ((h.startTimestamp = k.timestamp), (h.endTimestamp = S.timestamp + S.duration));
      const w = ne(p.clusterPositionCache, h.startTimestamp, (x) => x.startTimestamp),
        P = p.clusterPositionCache[w],
        b = p.clusterPositionCache[w + 1];
      (!P || P.elementStartPos < n) &&
        (!b || b.elementStartPos > n) &&
        p.clusterPositionCache.splice(w + 1, 0, {
          elementStartPos: l.elementStartPos,
          startTimestamp: h.startTimestamp,
          hasKeyFrame: h.firstKeyFrameTimestamp !== null,
        });
    }
    return (
      (t.lastReadCluster = l),
      t.clusterSummaries.set(e, { elementEndPos: l.elementEndPos, trackIds: new Set(l.trackData.keys()) }),
      l
    );
  }
  getTrackDataInCluster(e, t) {
    let i = e.trackData.get(t);
    if (!i) {
      const n = e.segment.idToTrack.get(t);
      if (!n) return null;
      ((i = {
        track: n,
        startTimestamp: 0,
        endTimestamp: 0,
        firstKeyFrameTimestamp: null,
        blocks: [],
        presentationTimestamps: [],
      }),
        e.trackData.set(t, i));
    }
    return i;
  }
  expandLacedBlocks(e, t) {
    const i = [];
    for (const n of e) {
      if (n.lacing === lt.None) {
        i.push(n);
        continue;
      }
      const s = Je.tempFromBytes(n.data);
      if (s.length === 0) throw new Error("Invalid laced block: no data.");
      const a = [],
        o = j(s) + 1;
      switch (n.lacing) {
        case lt.Xiph:
          {
            let u = 0;
            for (let l = 0; l < o - 1; l++) {
              let f = 0;
              for (; s.bufferPos < s.length; ) {
                const d = j(s);
                if (((f += d), d < 255)) {
                  (a.push(f), (u += f));
                  break;
                }
              }
            }
            a.push(s.length - (s.bufferPos + u));
          }
          break;
        case lt.FixedSize:
          {
            const u = s.length - 1,
              l = Math.floor(u / o);
            for (let f = 0; f < o; f++) a.push(l);
          }
          break;
        case lt.Ebml:
          {
            if (o === 1) {
              a.push(s.length - s.bufferPos);
              break;
            }
            const u = Pi(s);
            if (u === null) throw new Error("Invalid EBML lacing: bad frame size.");
            let l = u;
            a.push(l);
            let f = l;
            for (let d = 1; d < o - 1; d++) {
              const h = s.bufferPos,
                p = Pi(s);
              if (p === null) throw new Error("Invalid EBML lacing: bad frame size.");
              const g = p,
                k = (1 << ((s.bufferPos - h) * 7 - 1)) - 1,
                S = g - k;
              ((l += S), a.push(l), (f += l));
            }
            a.push(s.length - (s.bufferPos + f));
          }
          break;
        default:
          v(!1);
      }
      if (a.length !== o || a.some((u) => u <= 0))
        throw new Error("Invalid block lacing: frame sizes don't match the block.");
      const c = n.duration || Math.round(o * (t.defaultDuration ?? 0));
      for (let u = 0; u < o; u++) {
        const l = a[u],
          f = X(s, l),
          d = Math.floor((c * u) / o),
          h = Math.floor((c * (u + 1)) / o);
        i.push({
          timestamp: n.timestamp + d,
          duration: h - d,
          isKeyFrame: n.isKeyFrame,
          data: f,
          lacing: lt.None,
          decoded: n.decoded,
          postProcessed: !1,
          mainAdditional: n.mainAdditional,
        });
      }
    }
    return i;
  }
  async loadSegmentMetadata(e) {
    for (const t of e.seekEntries) {
      if (!(t.id === F.Tags && !e.tagsSeen)) {
        if (!(t.id === F.Attachments && !e.attachmentsSeen)) continue;
      }
      if (!this.claimSeekTarget(e.dataStartPos + t.segmentPosition)) continue;
      let i = this.reader.requestSliceRange(e.dataStartPos + t.segmentPosition, Ge, dt);
      if ((D(i) && (i = await i), !i)) continue;
      const n = it(i);
      if (!n || n.id !== t.id) continue;
      const { size: s } = n;
      ot(s);
      let a = this.reader.requestSlice(i.filePos, s);
      if ((D(a) && (a = await a), a)) {
        (v(!this.currentSegment), (this.currentSegment = e));
        try {
          this.readContiguousElements(a);
        } finally {
          this.currentSegment = null;
        }
      }
      t.id === F.Tags ? (e.tagsSeen = !0) : t.id === F.Attachments && (e.attachmentsSeen = !0);
    }
  }
  claimSeekTarget(e) {
    return this.claimedSeekTargets.has(e) ? !1 : (this.claimedSeekTargets.add(e), !0);
  }
  readContiguousElements(e, t) {
    if (this.elementNestingDepth === Kl) throw new Error("Invalid file: elements are nested too deeply.");
    this.elementNestingDepth++;
    try {
      for (; e.remainingLength >= Ge; ) {
        const i = e.filePos;
        if (!this.traverseElement(e, t)) return i;
      }
      return e.filePos;
    } finally {
      this.elementNestingDepth--;
    }
  }
  traverseElement(e, t) {
    var o,
      c,
      u,
      l,
      f,
      d,
      h,
      p,
      g,
      m,
      k,
      S,
      w,
      P,
      b,
      x,
      I,
      T,
      C,
      _,
      B,
      R,
      M,
      H,
      W,
      K,
      Y,
      te,
      ue,
      se,
      re,
      ge,
      ke,
      Te,
      le,
      de,
      ye,
      xe,
      Ne,
      Ye,
      wt,
      Tt,
      Wt,
      At,
      Xt,
      mi,
      pi,
      gi;
    const i = it(e);
    if (!i || (t && t.includes(i.id))) return !1;
    const { id: n, size: s } = i,
      a = e.filePos;
    if ((ot(s), a + s > e.end)) return !1;
    switch (n) {
      case F.DocType:
        this.isWebM = ri(e, s) === "webm";
        break;
      case F.Seek:
        {
          if (!this.currentSegment) break;
          const z = { id: -1, segmentPosition: -1 };
          (this.currentSegment.seekEntries.push(z),
            this.readContiguousElements(e.slice(a, s)),
            (z.id === -1 || z.segmentPosition === -1) && this.currentSegment.seekEntries.pop());
        }
        break;
      case F.SeekID:
        {
          const z =
            (o = this.currentSegment) == null ? void 0 : o.seekEntries[this.currentSegment.seekEntries.length - 1];
          if (!z) break;
          z.id = ee(e, s);
        }
        break;
      case F.SeekPosition:
        {
          const z =
            (c = this.currentSegment) == null ? void 0 : c.seekEntries[this.currentSegment.seekEntries.length - 1];
          if (!z) break;
          z.segmentPosition = ee(e, s);
        }
        break;
      case F.TimestampScale:
        {
          if (!this.currentSegment) break;
          const z = s === 0 ? 1e6 : ee(e, s);
          if (z === 0) throw new Error("Invalid TimestampScale element: must not be 0.");
          ((this.currentSegment.timestampScale = z), (this.currentSegment.timestampFactor = 1e9 / z));
        }
        break;
      case F.Duration:
        {
          if (!this.currentSegment) break;
          this.currentSegment.duration = Gt(e, s);
        }
        break;
      case F.DateUTC:
        {
          if (!this.currentSegment) break;
          const z = Xl(e, s);
          this.currentSegment.metadataTags.creationTime = new Date(Wl + Number(z / 1000000n));
        }
        break;
      case F.Title:
        {
          if (!this.currentSegment) break;
          (u = this.currentSegment.metadataTags).title ?? (u.title = Kt(e, s));
        }
        break;
      case F.TrackEntry:
        {
          if (
            !this.currentSegment ||
            ((this.currentTrack = {
              id: -1,
              segment: this.currentSegment,
              demuxer: this,
              clusterPositionCache: [],
              cuePoints: [],
              disposition: { ...bt, primary: !1 },
              trackBacking: null,
              codecId: null,
              codecPrivate: null,
              defaultDuration: null,
              defaultDurationNs: null,
              codecDelay: 0,
              codecDelayNs: 0,
              name: null,
              languageCode: "eng",
              hasLanguageBcp47: !1,
              decodingInstructions: [],
              info: null,
            }),
            this.readContiguousElements(e.slice(a, s)),
            !this.currentTrack)
          )
            break;
          if (
            (this.currentTrack.decodingInstructions.some((z) => {
              var Q;
              return (
                ((Q = z.data) == null ? void 0 : Q.type) !== "decompress" ||
                z.scope !== _i.Block ||
                z.data.algorithm !== Ei.HeaderStripping
              );
            }) &&
              ($._warn(`Track #${this.currentTrack.id} has an unsupported content encoding; dropping.`),
              (this.currentTrack = null)),
            this.currentTrack &&
              this.currentSegment.idToTrack.has(this.currentTrack.id) &&
              ($._warn(`Track #${this.currentTrack.id} is defined more than once; dropping.`),
              (this.currentTrack = null)),
            this.currentTrack && this.currentTrack.id !== -1 && this.currentTrack.codecId && this.currentTrack.info)
          ) {
            const z = this.currentTrack.codecId.indexOf("/"),
              Q = z === -1 ? this.currentTrack.codecId : this.currentTrack.codecId.slice(0, z);
            if (
              this.currentTrack.info.type === "video" &&
              this.currentTrack.info.width !== -1 &&
              this.currentTrack.info.height !== -1
            ) {
              ((this.currentTrack.info.squarePixelWidth = this.currentTrack.info.width),
                (this.currentTrack.info.squarePixelHeight = this.currentTrack.info.height));
              let fe = this.currentTrack.info.displayWidth,
                Ie = this.currentTrack.info.displayHeight;
              const je = this.currentTrack.info.stereoMode;
              if (
                (fe !== null && [1, 8, 9, 11].includes(je) && (fe *= 2),
                Ie !== null && [2, 3, 6, 7].includes(je) && (Ie *= 2),
                this.currentTrack.info.displayUnit === 0 &&
                  (fe ?? (fe = this.currentTrack.info.width), Ie ?? (Ie = this.currentTrack.info.height)),
                this.currentTrack.info.displayUnit !== 4 && fe !== null && Ie !== null)
              ) {
                const ze = fe * this.currentTrack.info.height,
                  y = Ie * this.currentTrack.info.width;
                ze > 0 &&
                  y > 0 &&
                  (ze > y
                    ? (this.currentTrack.info.squarePixelWidth = Math.round((this.currentTrack.info.width * ze) / y))
                    : (this.currentTrack.info.squarePixelHeight = Math.round(
                        (this.currentTrack.info.height * y) / ze,
                      )));
              }
              if (this.currentTrack.codecId === Fe.avc)
                ((this.currentTrack.info.codec = "avc"),
                  (this.currentTrack.info.codecDescription = this.currentTrack.codecPrivate));
              else if (this.currentTrack.codecId === Fe.hevc)
                ((this.currentTrack.info.codec = "hevc"),
                  (this.currentTrack.info.codecDescription = this.currentTrack.codecPrivate));
              else if (Q === Fe.vp8) this.currentTrack.info.codec = "vp8";
              else if (Q === Fe.vp9) this.currentTrack.info.codec = "vp9";
              else if (Q === Fe.av1) this.currentTrack.info.codec = "av1";
              else if (Q === Fe.prores) {
                const ze = this.currentTrack.codecPrivate ? Be.decode(this.currentTrack.codecPrivate) : "";
                Wn.includes(ze) &&
                  ((this.currentTrack.info.codec = "prores"), (this.currentTrack.info.proresFormat = ze));
              }
              const Qe = this.currentTrack;
              ((this.currentTrack.trackBacking = new $l(Qe)),
                this.currentSegment.tracks.push(this.currentTrack),
                this.currentSegment.idToTrack.set(this.currentTrack.id, this.currentTrack));
            } else if (this.currentTrack.info.type === "audio") {
              if (
                (this.currentTrack.info.outputSampleRate !== null &&
                  (this.currentTrack.info.sampleRate = this.currentTrack.info.outputSampleRate),
                Q === Fe.aac)
              ) {
                if (
                  ((this.currentTrack.info.codec = "aac"),
                  (this.currentTrack.info.aacCodecInfo = {
                    isMpeg2: this.currentTrack.codecId.includes("MPEG2"),
                    objectType: null,
                  }),
                  (this.currentTrack.info.codecDescription = this.currentTrack.codecPrivate),
                  !this.currentTrack.codecPrivate && this.currentTrack.codecId !== Fe.aac)
                ) {
                  const Ie = this.currentTrack.codecId.split("/")[2] ?? "",
                    je = ["MAIN", "LC", "SSR", "LTP"].indexOf(Ie) + 1;
                  if (je === 0) throw new Error(`Unknown Matroska AAC codec ID '${this.currentTrack.codecId}'.`);
                  const Qe = this.currentTrack.codecId.endsWith("/SBR");
                  (Qe && this.currentTrack.info.outputSampleRate === null && (this.currentTrack.info.sampleRate *= 2),
                    (this.currentTrack.info.codecDescription = Rc({
                      objectType: Qe ? 5 : je,
                      outputSampleRate: this.currentTrack.info.sampleRate,
                      outputNumberOfChannels: this.currentTrack.info.numberOfChannels,
                    })));
                }
              } else
                this.currentTrack.codecId === Fe.mp3
                  ? (this.currentTrack.info.codec = "mp3")
                  : Q === Fe.opus
                    ? ((this.currentTrack.info.codec = "opus"),
                      (this.currentTrack.info.codecDescription = this.currentTrack.codecPrivate),
                      (this.currentTrack.info.sampleRate = Rr))
                    : Q === Fe.vorbis
                      ? ((this.currentTrack.info.codec = "vorbis"),
                        (this.currentTrack.info.codecDescription = this.currentTrack.codecPrivate))
                      : Q === Fe.flac
                        ? ((this.currentTrack.info.codec = "flac"),
                          (this.currentTrack.info.codecDescription = this.currentTrack.codecPrivate))
                        : Q === Fe.ac3
                          ? ((this.currentTrack.info.codec = "ac3"),
                            (this.currentTrack.info.codecDescription = this.currentTrack.codecPrivate))
                          : Q === Fe.eac3
                            ? ((this.currentTrack.info.codec = "eac3"),
                              (this.currentTrack.info.codecDescription = this.currentTrack.codecPrivate))
                            : Q === Fe.dts
                              ? ((this.currentTrack.info.codec = "dts"),
                                this.currentTrack.codecId === "A_DTS/EXPRESS"
                                  ? (this.currentTrack.info.dtsFormat = "dtse")
                                  : this.currentTrack.codecId === "A_DTS/LOSSLESS" &&
                                    (this.currentTrack.info.dtsFormat = "dtsl"))
                              : Q === Fe.truehd
                                ? (this.currentTrack.info.codec = "truehd")
                                : this.currentTrack.codecId === "A_PCM/INT/LIT"
                                  ? this.currentTrack.info.bitDepth === 8
                                    ? (this.currentTrack.info.codec = "pcm-u8")
                                    : this.currentTrack.info.bitDepth === 16
                                      ? (this.currentTrack.info.codec = "pcm-s16")
                                      : this.currentTrack.info.bitDepth === 24
                                        ? (this.currentTrack.info.codec = "pcm-s24")
                                        : this.currentTrack.info.bitDepth === 32 &&
                                          (this.currentTrack.info.codec = "pcm-s32")
                                  : this.currentTrack.codecId === "A_PCM/INT/BIG"
                                    ? this.currentTrack.info.bitDepth === 8
                                      ? (this.currentTrack.info.codec = "pcm-u8")
                                      : this.currentTrack.info.bitDepth === 16
                                        ? (this.currentTrack.info.codec = "pcm-s16be")
                                        : this.currentTrack.info.bitDepth === 24
                                          ? (this.currentTrack.info.codec = "pcm-s24be")
                                          : this.currentTrack.info.bitDepth === 32 &&
                                            (this.currentTrack.info.codec = "pcm-s32be")
                                    : this.currentTrack.codecId === "A_PCM/FLOAT/IEEE" &&
                                      (this.currentTrack.info.bitDepth === 32
                                        ? (this.currentTrack.info.codec = "pcm-f32")
                                        : this.currentTrack.info.bitDepth === 64 &&
                                          (this.currentTrack.info.codec = "pcm-f64"));
              const fe = this.currentTrack;
              ((this.currentTrack.trackBacking = new Yl(fe)),
                this.currentSegment.tracks.push(this.currentTrack),
                this.currentSegment.idToTrack.set(this.currentTrack.id, this.currentTrack));
            }
          }
          this.currentTrack = null;
        }
        break;
      case F.TrackNumber:
        {
          if (!this.currentTrack) break;
          this.currentTrack.id = ee(e, s);
        }
        break;
      case F.TrackType:
        {
          if (!this.currentTrack) break;
          const z = ee(e, s);
          z === 1
            ? (this.currentTrack.info = {
                type: "video",
                width: -1,
                height: -1,
                displayWidth: null,
                displayHeight: null,
                displayUnit: 0,
                stereoMode: 0,
                squarePixelWidth: -1,
                squarePixelHeight: -1,
                horizontalScale: 1,
                verticalScale: 1,
                rotation: 0,
                codec: null,
                codecDescription: null,
                colorSpace: { ...Ta },
                alphaMode: !1,
                proresFormat: null,
              })
            : z === 2 &&
              (this.currentTrack.info = {
                type: "audio",
                numberOfChannels: 1,
                sampleRate: 8e3,
                outputSampleRate: null,
                bitDepth: -1,
                codec: null,
                codecDescription: null,
                aacCodecInfo: null,
                dtsFormat: null,
              });
        }
        break;
      case F.FlagEnabled:
        {
          if (!this.currentTrack) break;
          (s === 0 ? 1 : ee(e, s)) || (this.currentTrack = null);
        }
        break;
      case F.FlagDefault:
        {
          if (!this.currentTrack) break;
          this.currentTrack.disposition.default = s === 0 || !!ee(e, s);
        }
        break;
      case F.FlagForced:
        {
          if (!this.currentTrack) break;
          this.currentTrack.disposition.forced = !!ee(e, s);
        }
        break;
      case F.FlagOriginal:
        {
          if (!this.currentTrack) break;
          this.currentTrack.disposition.original = !!ee(e, s);
        }
        break;
      case F.FlagHearingImpaired:
        {
          if (!this.currentTrack) break;
          this.currentTrack.disposition.hearingImpaired = !!ee(e, s);
        }
        break;
      case F.FlagVisualImpaired:
        {
          if (!this.currentTrack) break;
          this.currentTrack.disposition.visuallyImpaired = !!ee(e, s);
        }
        break;
      case F.FlagCommentary:
        {
          if (!this.currentTrack) break;
          this.currentTrack.disposition.commentary = !!ee(e, s);
        }
        break;
      case F.CodecID:
        {
          if (!this.currentTrack) break;
          this.currentTrack.codecId = ri(e, s);
        }
        break;
      case F.CodecPrivate:
        {
          if (!this.currentTrack) break;
          this.currentTrack.codecPrivate = X(e, s);
        }
        break;
      case F.DefaultDuration:
        {
          if (!this.currentTrack) break;
          this.currentTrack.defaultDurationNs = ee(e, s);
        }
        break;
      case F.CodecDelay:
        {
          if (!this.currentTrack) break;
          this.currentTrack.codecDelayNs = ee(e, s);
        }
        break;
      case F.Name:
        {
          if (!this.currentTrack) break;
          this.currentTrack.name = Kt(e, s);
        }
        break;
      case F.Language:
        {
          if (!this.currentTrack || this.currentTrack.hasLanguageBcp47) break;
          ((this.currentTrack.languageCode = s === 0 ? "eng" : ri(e, s)),
            Ca(this.currentTrack.languageCode) || (this.currentTrack.languageCode = Oe));
        }
        break;
      case F.LanguageBCP47:
        {
          if (!this.currentTrack) break;
          const Q = ri(e, s).split("-")[0];
          (Q ? (this.currentTrack.languageCode = Q) : (this.currentTrack.languageCode = Oe),
            (this.currentTrack.hasLanguageBcp47 = !0));
        }
        break;
      case F.Video:
        {
          if (((f = (l = this.currentTrack) == null ? void 0 : l.info) == null ? void 0 : f.type) !== "video") break;
          this.readContiguousElements(e.slice(a, s));
        }
        break;
      case F.PixelWidth:
        {
          if (((h = (d = this.currentTrack) == null ? void 0 : d.info) == null ? void 0 : h.type) !== "video") break;
          this.currentTrack.info.width = ee(e, s);
        }
        break;
      case F.PixelHeight:
        {
          if (((g = (p = this.currentTrack) == null ? void 0 : p.info) == null ? void 0 : g.type) !== "video") break;
          this.currentTrack.info.height = ee(e, s);
        }
        break;
      case F.DisplayWidth:
        {
          if (((k = (m = this.currentTrack) == null ? void 0 : m.info) == null ? void 0 : k.type) !== "video") break;
          this.currentTrack.info.displayWidth = ee(e, s);
        }
        break;
      case F.DisplayHeight:
        {
          if (((w = (S = this.currentTrack) == null ? void 0 : S.info) == null ? void 0 : w.type) !== "video") break;
          this.currentTrack.info.displayHeight = ee(e, s);
        }
        break;
      case F.DisplayUnit:
        {
          if (((b = (P = this.currentTrack) == null ? void 0 : P.info) == null ? void 0 : b.type) !== "video") break;
          this.currentTrack.info.displayUnit = ee(e, s);
        }
        break;
      case F.StereoMode:
        {
          if (((I = (x = this.currentTrack) == null ? void 0 : x.info) == null ? void 0 : I.type) !== "video") break;
          this.currentTrack.info.stereoMode = ee(e, s);
        }
        break;
      case F.AlphaMode:
        {
          if (((C = (T = this.currentTrack) == null ? void 0 : T.info) == null ? void 0 : C.type) !== "video") break;
          this.currentTrack.info.alphaMode = ee(e, s) === 1;
        }
        break;
      case F.Colour:
        {
          if (((B = (_ = this.currentTrack) == null ? void 0 : _.info) == null ? void 0 : B.type) !== "video") break;
          this.readContiguousElements(e.slice(a, s));
        }
        break;
      case F.MatrixCoefficients:
        {
          if (((M = (R = this.currentTrack) == null ? void 0 : R.info) == null ? void 0 : M.type) !== "video") break;
          const z = s === 0 ? 2 : ee(e, s),
            Q = mt[z];
          this.currentTrack.info.colorSpace.matrix = Q;
        }
        break;
      case F.Range:
        {
          if (((W = (H = this.currentTrack) == null ? void 0 : H.info) == null ? void 0 : W.type) !== "video") break;
          const z = ee(e, s);
          this.currentTrack.info.colorSpace.fullRange = z === 1 || z === 2 ? z === 2 : void 0;
        }
        break;
      case F.TransferCharacteristics:
        {
          if (((Y = (K = this.currentTrack) == null ? void 0 : K.info) == null ? void 0 : Y.type) !== "video") break;
          const z = s === 0 ? 2 : ee(e, s),
            Q = ht[z];
          this.currentTrack.info.colorSpace.transfer = Q;
        }
        break;
      case F.Primaries:
        {
          if (((ue = (te = this.currentTrack) == null ? void 0 : te.info) == null ? void 0 : ue.type) !== "video")
            break;
          const z = s === 0 ? 2 : ee(e, s),
            Q = ft[z];
          this.currentTrack.info.colorSpace.primaries = Q;
        }
        break;
      case F.Projection:
        {
          if (((re = (se = this.currentTrack) == null ? void 0 : se.info) == null ? void 0 : re.type) !== "video")
            break;
          const z = this.currentTrack.info,
            Q = { type: 0, yaw: 0, pitch: 0, roll: 0 };
          if (
            ((this.currentProjection = Q),
            this.readContiguousElements(e.slice(a, s)),
            (this.currentProjection = null),
            Q.type !== 0)
          )
            break;
          const fe = (Ie) => {
            try {
              return Math.round(Math.cos(ar(Ie) * Sa));
            } catch {
              return 1;
            }
          };
          ((z.horizontalScale = fe(Q.yaw)), (z.verticalScale = fe(Q.pitch)));
          try {
            z.rotation = ar(-Q.roll);
          } catch {}
        }
        break;
      case F.ProjectionType:
        {
          if (!this.currentProjection) break;
          this.currentProjection.type = ee(e, s);
        }
        break;
      case F.ProjectionPoseYaw:
        {
          if (!this.currentProjection) break;
          this.currentProjection.yaw = Gt(e, s);
        }
        break;
      case F.ProjectionPosePitch:
        {
          if (!this.currentProjection) break;
          this.currentProjection.pitch = Gt(e, s);
        }
        break;
      case F.ProjectionPoseRoll:
        {
          if (!this.currentProjection) break;
          this.currentProjection.roll = Gt(e, s);
        }
        break;
      case F.Audio:
        {
          if (((ke = (ge = this.currentTrack) == null ? void 0 : ge.info) == null ? void 0 : ke.type) !== "audio")
            break;
          this.readContiguousElements(e.slice(a, s));
        }
        break;
      case F.SamplingFrequency:
        {
          if (((le = (Te = this.currentTrack) == null ? void 0 : Te.info) == null ? void 0 : le.type) !== "audio")
            break;
          const z = s === 0 ? 8e3 : Gt(e, s);
          if (!(z > 0) || !Number.isFinite(z))
            throw new Error("Invalid SamplingFrequency element: must be a positive, finite number.");
          this.currentTrack.info.sampleRate = z;
        }
        break;
      case F.OutputSamplingFrequency:
        {
          if (((ye = (de = this.currentTrack) == null ? void 0 : de.info) == null ? void 0 : ye.type) !== "audio")
            break;
          const z = Gt(e, s);
          if (!(z > 0) || !Number.isFinite(z))
            throw new Error("Invalid OutputSamplingFrequency element: must be a positive, finite number.");
          this.currentTrack.info.outputSampleRate = z;
        }
        break;
      case F.Channels:
        {
          if (((Ne = (xe = this.currentTrack) == null ? void 0 : xe.info) == null ? void 0 : Ne.type) !== "audio")
            break;
          const z = s === 0 ? 1 : ee(e, s);
          if (z === 0) throw new Error("Invalid Channels element: must not be 0.");
          this.currentTrack.info.numberOfChannels = z;
        }
        break;
      case F.BitDepth:
        {
          if (((wt = (Ye = this.currentTrack) == null ? void 0 : Ye.info) == null ? void 0 : wt.type) !== "audio")
            break;
          this.currentTrack.info.bitDepth = ee(e, s);
        }
        break;
      case F.CuePoint:
        {
          if (!this.currentSegment) break;
          (this.readContiguousElements(e.slice(a, s)), (this.currentCueTime = null));
        }
        break;
      case F.CueTime:
        this.currentCueTime = ee(e, s);
        break;
      case F.CueTrackPositions:
        {
          if (this.currentCueTime === null || !this.currentSegment) break;
          const z = { time: this.currentCueTime, trackId: -1, clusterPosition: -1 };
          (this.currentSegment.cuePoints.push(z),
            this.readContiguousElements(e.slice(a, s)),
            (z.trackId === -1 || z.clusterPosition === -1) && this.currentSegment.cuePoints.pop());
        }
        break;
      case F.CueTrack:
        {
          const z =
            (Tt = this.currentSegment) == null ? void 0 : Tt.cuePoints[this.currentSegment.cuePoints.length - 1];
          if (!z) break;
          z.trackId = ee(e, s);
        }
        break;
      case F.CueClusterPosition:
        {
          const z =
            (Wt = this.currentSegment) == null ? void 0 : Wt.cuePoints[this.currentSegment.cuePoints.length - 1];
          if (!z) break;
          (v(this.currentSegment), (z.clusterPosition = this.currentSegment.dataStartPos + ee(e, s)));
        }
        break;
      case F.Timestamp:
        {
          if (!this.currentCluster) break;
          this.currentCluster.timestamp = ee(e, s);
        }
        break;
      case F.SimpleBlock:
        {
          if (!this.currentCluster) break;
          const z = e.slice(a, s),
            Q = Pi(z);
          if (Q === null || z.remainingLength < 3) break;
          const fe = this.getTrackDataInCluster(this.currentCluster, Q);
          if (!fe) break;
          const Ie = wn(z),
            je = j(z),
            Qe = (je >> 1) & 3,
            ze = !!(je & 128),
            y = X(z, z.remainingLength),
            E = fe.track.decodingInstructions.length > 0;
          fe.blocks.push({
            timestamp: Ie,
            duration: 0,
            isKeyFrame: ze,
            data: y,
            lacing: Qe,
            decoded: !E,
            postProcessed: !1,
            mainAdditional: null,
          });
        }
        break;
      case F.BlockGroup:
        {
          if (!this.currentCluster) break;
          (this.readContiguousElements(e.slice(a, s)), (this.currentBlock = null));
        }
        break;
      case F.Block:
        {
          if (!this.currentCluster) break;
          const z = e.slice(a, s),
            Q = Pi(z);
          if (Q === null || z.remainingLength < 3) break;
          const fe = this.getTrackDataInCluster(this.currentCluster, Q);
          if (!fe) break;
          const Ie = wn(z),
            Qe = (j(z) >> 1) & 3,
            ze = X(z, z.remainingLength),
            y = fe.track.decodingInstructions.length > 0;
          ((this.currentBlock = {
            timestamp: Ie,
            duration: 0,
            isKeyFrame: !0,
            data: ze,
            lacing: Qe,
            decoded: !y,
            postProcessed: !1,
            mainAdditional: null,
          }),
            fe.blocks.push(this.currentBlock));
        }
        break;
      case F.BlockAdditions:
        this.readContiguousElements(e.slice(a, s));
        break;
      case F.BlockMore:
        {
          const z = this.currentBlock;
          if (!z) break;
          const Q = { addId: 1, data: null };
          ((this.currentBlockAdditional = Q),
            this.readContiguousElements(e.slice(a, s)),
            Q.data && Q.addId === 1 && (z.mainAdditional = Q.data),
            (this.currentBlockAdditional = null));
        }
        break;
      case F.BlockAdditional:
        {
          if (!this.currentBlockAdditional) break;
          this.currentBlockAdditional.data = X(e, s);
        }
        break;
      case F.BlockAddID:
        {
          if (!this.currentBlockAdditional) break;
          this.currentBlockAdditional.addId = s === 0 ? 1 : ee(e, s);
        }
        break;
      case F.BlockDuration:
        {
          if (!this.currentBlock) break;
          this.currentBlock.duration = ee(e, s);
        }
        break;
      case F.ReferenceBlock:
        {
          if (!this.currentBlock) break;
          this.currentBlock.isKeyFrame = !1;
        }
        break;
      case F.Tag:
        ((this.currentTagTargetIsMovie = !0), this.readContiguousElements(e.slice(a, s)));
        break;
      case F.Targets:
        this.readContiguousElements(e.slice(a, s));
        break;
      case F.TargetTypeValue:
        (s === 0 ? 50 : ee(e, s)) !== 50 && (this.currentTagTargetIsMovie = !1);
        break;
      case F.TagTrackUID:
      case F.TagEditionUID:
      case F.TagChapterUID:
      case F.TagAttachmentUID:
        this.currentTagTargetIsMovie = !1;
        break;
      case F.SimpleTag:
        {
          if (!this.currentTagTargetIsMovie) break;
          ((this.currentSimpleTagName = null), this.readContiguousElements(e.slice(a, s)));
        }
        break;
      case F.TagName:
        this.currentSimpleTagName = Kt(e, s);
        break;
      case F.TagString:
        {
          if (!this.currentSimpleTagName) break;
          const z = Kt(e, s);
          this.processTagValue(this.currentSimpleTagName, z);
        }
        break;
      case F.TagBinary:
        {
          if (!this.currentSimpleTagName) break;
          const z = X(e, s);
          this.processTagValue(this.currentSimpleTagName, z);
        }
        break;
      case F.AttachedFile:
        {
          if (!this.currentSegment || this.currentAttachedFile) break;
          ((this.currentAttachedFile = {
            fileUid: null,
            fileName: null,
            fileMediaType: null,
            fileData: null,
            fileDescription: null,
          }),
            this.readContiguousElements(e.slice(a, s)));
          const z = this.currentSegment.metadataTags;
          if (
            (this.currentAttachedFile.fileUid &&
              this.currentAttachedFile.fileData &&
              (z.raw ?? (z.raw = {}),
              (z.raw[this.currentAttachedFile.fileUid.toString()] = new Ec(
                this.currentAttachedFile.fileData,
                this.currentAttachedFile.fileMediaType ?? void 0,
                this.currentAttachedFile.fileName ?? void 0,
                this.currentAttachedFile.fileDescription ?? void 0,
              ))),
            (At = this.currentAttachedFile.fileMediaType) != null &&
              At.startsWith("image/") &&
              this.currentAttachedFile.fileData)
          ) {
            const Q = this.currentAttachedFile.fileName;
            let fe = "unknown";
            if (Q) {
              const Ie = Q.toLowerCase();
              Ie.startsWith("cover.") ? (fe = "coverFront") : Ie.startsWith("back.") && (fe = "coverBack");
            }
            (z.images ?? (z.images = []),
              z.images.push({
                data: this.currentAttachedFile.fileData,
                mimeType: this.currentAttachedFile.fileMediaType,
                kind: fe,
                name: this.currentAttachedFile.fileName ?? void 0,
                description: this.currentAttachedFile.fileDescription ?? void 0,
              }));
          }
          this.currentAttachedFile = null;
        }
        break;
      case F.FileUID:
        {
          if (!this.currentAttachedFile) break;
          this.currentAttachedFile.fileUid = uo(e, s);
        }
        break;
      case F.FileName:
        {
          if (!this.currentAttachedFile) break;
          this.currentAttachedFile.fileName = Kt(e, s);
        }
        break;
      case F.FileMediaType:
        {
          if (!this.currentAttachedFile) break;
          this.currentAttachedFile.fileMediaType = ri(e, s);
        }
        break;
      case F.FileData:
        {
          if (!this.currentAttachedFile) break;
          this.currentAttachedFile.fileData = X(e, s);
        }
        break;
      case F.FileDescription:
        {
          if (!this.currentAttachedFile) break;
          this.currentAttachedFile.fileDescription = Kt(e, s);
        }
        break;
      case F.ContentEncodings:
        {
          const z = this.currentTrack;
          if (!z) break;
          (this.readContiguousElements(e.slice(a, s)), z.decodingInstructions.sort((Q, fe) => fe.order - Q.order));
        }
        break;
      case F.ContentEncoding:
        {
          const z = this.currentTrack;
          if (!z) break;
          const Q = { order: 0, scope: _i.Block, data: null };
          ((this.currentDecodingInstruction = Q),
            this.readContiguousElements(e.slice(a, s)),
            Q.data && z.decodingInstructions.push(Q),
            (this.currentDecodingInstruction = null));
        }
        break;
      case F.ContentEncodingOrder:
        {
          if (!this.currentDecodingInstruction) break;
          this.currentDecodingInstruction.order = ee(e, s);
        }
        break;
      case F.ContentEncodingScope:
        {
          if (!this.currentDecodingInstruction) break;
          this.currentDecodingInstruction.scope = s === 0 ? _i.Block : ee(e, s);
        }
        break;
      case F.ContentCompression:
        {
          if (!this.currentDecodingInstruction) break;
          ((this.currentDecodingInstruction.data = { type: "decompress", algorithm: Ei.Zlib, settings: null }),
            this.readContiguousElements(e.slice(a, s)));
        }
        break;
      case F.ContentCompAlgo:
        {
          if (
            ((mi = (Xt = this.currentDecodingInstruction) == null ? void 0 : Xt.data) == null ? void 0 : mi.type) !==
            "decompress"
          )
            break;
          this.currentDecodingInstruction.data.algorithm = ee(e, s);
        }
        break;
      case F.ContentCompSettings:
        {
          if (
            ((gi = (pi = this.currentDecodingInstruction) == null ? void 0 : pi.data) == null ? void 0 : gi.type) !==
            "decompress"
          )
            break;
          this.currentDecodingInstruction.data.settings = X(e, s);
        }
        break;
      case F.ContentEncryption:
        {
          if (!this.currentDecodingInstruction) break;
          this.currentDecodingInstruction.data = { type: "decrypt" };
        }
        break;
    }
    return ((e.filePos = a + s), !0);
  }
  decodeBlockData(e, t) {
    v(e.decodingInstructions.length > 0);
    let i = t;
    for (const n of e.decodingInstructions)
      switch ((v(n.data), n.data.type)) {
        case "decompress":
          switch (n.data.algorithm) {
            case Ei.HeaderStripping:
              if (n.data.settings && n.data.settings.length > 0) {
                const s = n.data.settings,
                  a = new Uint8Array(s.length + i.length);
                (a.set(s, 0), a.set(i, s.length), (i = a));
              }
              break;
          }
          break;
      }
    return i;
  }
  processTagValue(e, t) {
    var n, s;
    if (!((n = this.currentSegment) != null && n.metadataTags)) return;
    const i = this.currentSegment.metadataTags;
    if ((i.raw ?? (i.raw = {}), (s = i.raw)[e] ?? (s[e] = t), typeof t == "string"))
      switch (e.toLowerCase()) {
        case "title":
          i.title ?? (i.title = t);
          break;
        case "description":
          i.description ?? (i.description = t);
          break;
        case "artist":
          i.artist ?? (i.artist = t);
          break;
        case "album":
          i.album ?? (i.album = t);
          break;
        case "album_artist":
          i.albumArtist ?? (i.albumArtist = t);
          break;
        case "genre":
          i.genre ?? (i.genre = t);
          break;
        case "bpm":
          {
            const a = Number.parseInt(t, 10);
            Number.isInteger(a) && a > 0 && (i.beatsPerMinute ?? (i.beatsPerMinute = a));
          }
          break;
        case "comment":
          i.comment ?? (i.comment = t);
          break;
        case "lyrics":
          i.lyrics ?? (i.lyrics = t);
          break;
        case "date":
          {
            const a = fi(t);
            a && (i.date ?? (i.date = a));
          }
          break;
        case "track_number":
        case "part_number":
          {
            const a = t.split("/"),
              o = Number.parseInt(a[0], 10),
              c = a[1] && Number.parseInt(a[1], 10);
            (Number.isInteger(o) && o > 0 && (i.trackNumber ?? (i.trackNumber = o)),
              c && Number.isInteger(c) && c > 0 && (i.tracksTotal ?? (i.tracksTotal = c)));
          }
          break;
        case "disc_number":
        case "disc":
          {
            const a = t.split("/"),
              o = Number.parseInt(a[0], 10),
              c = a[1] && Number.parseInt(a[1], 10);
            (Number.isInteger(o) && o > 0 && (i.discNumber ?? (i.discNumber = o)),
              c && Number.isInteger(c) && c > 0 && (i.discsTotal ?? (i.discsTotal = c)));
          }
          break;
      }
  }
  getDurationFromMetadata(e) {
    if (e.duration <= 0) return null;
    const t = Math.min(...e.tracks.map((i) => i.codecDelay));
    return (e.duration - t) / e.timestampFactor;
  }
}
class go {
  constructor(e) {
    ((this.internalTrack = e), (this.packetToClusterLocation = new WeakMap()));
  }
  getNumber() {
    const e = this.internalTrack.demuxer,
      t = this.internalTrack.trackBacking.getType();
    let i = 0;
    for (const n of e.segments)
      for (const s of n.tracks) if ((s.trackBacking.getType() === t && i++, s === this.internalTrack)) return i;
    v(!1);
  }
  getCodec() {
    throw new Error("Not implemented on base class.");
  }
  getInternalCodecId() {
    return this.internalTrack.codecId;
  }
  getName() {
    return this.internalTrack.name;
  }
  getLanguageCode() {
    return this.internalTrack.languageCode;
  }
  getTimeResolution() {
    return this.internalTrack.segment.timestampFactor;
  }
  isRelativeToUnixEpoch() {
    return !1;
  }
  getUnixTimeForTimestamp() {
    return null;
  }
  getDisposition() {
    return this.internalTrack.disposition;
  }
  getPairingMask() {
    return 1n;
  }
  getBitrate() {
    return null;
  }
  getAverageBitrate() {
    return null;
  }
  async getDurationFromMetadata() {
    return this.internalTrack.demuxer.getDurationFromMetadata(this.internalTrack.segment);
  }
  async getLiveRefreshInterval() {
    return null;
  }
  async getFirstPacket(e) {
    return this.performClusterLookup(
      null,
      (t) =>
        t.trackData.get(this.internalTrack.id)
          ? { blockIndex: 0, correctBlockFound: !0 }
          : { blockIndex: -1, correctBlockFound: !1 },
      -1 / 0,
      1 / 0,
      e,
    );
  }
  intoTimescale(e) {
    return nt(e * this.internalTrack.segment.timestampFactor) + this.internalTrack.codecDelay;
  }
  async getPacket(e, t) {
    const i = this.intoTimescale(e);
    return this.performClusterLookup(
      null,
      (n) => {
        const s = n.trackData.get(this.internalTrack.id);
        if (!s) return { blockIndex: -1, correctBlockFound: !1 };
        const a = ne(s.presentationTimestamps, i, (u) => u.timestamp),
          o = a !== -1 ? s.presentationTimestamps[a].blockIndex : -1,
          c = a !== -1 && i < s.endTimestamp;
        return { blockIndex: o, correctBlockFound: c };
      },
      i,
      i,
      t,
    );
  }
  async getNextPacket(e, t) {
    const i = this.packetToClusterLocation.get(e);
    if (i === void 0) throw new Error("Packet was not created from this track.");
    return this.performClusterLookup(
      i.cluster,
      (n) => {
        if (n === i.cluster) {
          const s = n.trackData.get(this.internalTrack.id);
          if (i.blockIndex + 1 < s.blocks.length) return { blockIndex: i.blockIndex + 1, correctBlockFound: !0 };
        } else if (n.trackData.get(this.internalTrack.id)) return { blockIndex: 0, correctBlockFound: !0 };
        return { blockIndex: -1, correctBlockFound: !1 };
      },
      -1 / 0,
      1 / 0,
      t,
    );
  }
  async getKeyPacket(e, t) {
    const i = this.intoTimescale(e);
    return this.performClusterLookup(
      null,
      (n) => {
        const s = n.trackData.get(this.internalTrack.id);
        if (!s) return { blockIndex: -1, correctBlockFound: !1 };
        const a = Ai(s.presentationTimestamps, (u) => s.blocks[u.blockIndex].isKeyFrame && u.timestamp <= i),
          o = a !== -1 ? s.presentationTimestamps[a].blockIndex : -1,
          c = a !== -1 && i < s.endTimestamp;
        return { blockIndex: o, correctBlockFound: c };
      },
      i,
      i,
      t,
      !0,
    );
  }
  async getNextKeyPacket(e, t) {
    const i = this.packetToClusterLocation.get(e);
    if (i === void 0) throw new Error("Packet was not created from this track.");
    return this.performClusterLookup(
      i.cluster,
      (n) => {
        if (n === i.cluster) {
          const s = n.trackData.get(this.internalTrack.id);
          for (let a = i.blockIndex + 1; a < s.blocks.length; a++)
            if (s.blocks[a].isKeyFrame) return { blockIndex: a, correctBlockFound: !0 };
        } else {
          const s = n.trackData.get(this.internalTrack.id);
          if (s && s.firstKeyFrameTimestamp !== null) {
            const a = s.blocks.findIndex((o) => o.isKeyFrame);
            return (v(a !== -1), { blockIndex: a, correctBlockFound: !0 });
          }
        }
        return { blockIndex: -1, correctBlockFound: !1 };
      },
      -1 / 0,
      1 / 0,
      t,
    );
  }
  async fetchPacketInCluster(e, t, i) {
    var h, p;
    if (t === -1) return null;
    const s = e.trackData.get(this.internalTrack.id).blocks[t];
    if (
      (v(s),
      s.decoded ||
        ((s.data = this.internalTrack.demuxer.decodeBlockData(this.internalTrack, s.data)), (s.decoded = !0)),
      !s.postProcessed)
    ) {
      if (
        ((h = this.internalTrack.info) == null ? void 0 : h.codec) === "prores" &&
        !(s.data.length >= 8 && s.data[4] === 105 && s.data[5] === 99 && s.data[6] === 112 && s.data[7] === 102)
      ) {
        const m = new Uint8Array(s.data.length + 8);
        (ce(m).setUint32(0, m.length, !1),
          (m[4] = 105),
          (m[5] = 99),
          (m[6] = 112),
          (m[7] = 102),
          m.set(s.data, 8),
          (s.data = m));
      }
      s.postProcessed = !0;
    }
    const a = i.metadataOnly ? He : s.data,
      { codecDelay: o, segment: c } = this.internalTrack,
      u = (s.timestamp - o) / c.timestampFactor,
      l = s.duration / c.timestampFactor,
      f = {};
    s.mainAdditional &&
      ((p = this.internalTrack.info) == null ? void 0 : p.type) === "video" &&
      this.internalTrack.info.alphaMode &&
      ((f.alpha = i.metadataOnly ? He : s.mainAdditional), (f.alphaByteLength = s.mainAdditional.byteLength));
    const d = new _e(a, s.isKeyFrame ? "key" : "delta", u, l, e.dataStartPos + t, s.data.byteLength, f);
    return (this.packetToClusterLocation.set(d, { cluster: e, blockIndex: t }), d);
  }
  async performClusterLookup(e, t, i, n, s, a = !1) {
    var m, k;
    const { demuxer: o, segment: c, cuePoints: u, clusterPositionCache: l } = this.internalTrack;
    let f = null,
      d = -1;
    if (e) {
      const { blockIndex: S, correctBlockFound: w } = t(e);
      if (w) return this.fetchPacketInCluster(e, S, s);
      S !== -1 && ((f = e), (d = S));
    }
    let h = ne(u, i, (S) => S.time),
      p = ne(l, i, (S) => S.startTimestamp),
      g = 1 / 0;
    for (;;) {
      for (; h !== -1 && u[h].clusterPosition >= g; ) h--;
      for (; p !== -1 && (l[p].elementStartPos >= g || (a && !l[p].hasKeyFrame)); ) p--;
      const S =
        Math.max(
          ((m = u[h]) == null ? void 0 : m.clusterPosition) ?? 0,
          ((k = l[p]) == null ? void 0 : k.elementStartPos) ?? 0,
        ) || null;
      let w,
        P = null;
      e
        ? S === null || e.elementStartPos >= S
          ? ((w = e.elementEndPos), (P = e))
          : (w = S)
        : (w = S ?? c.clusterSeekStartPos);
      const b = P ? P.elementStartPos : w;
      for (; (c.elementEndPos === null || w <= c.elementEndPos - Ge) && w < g; ) {
        if (P) {
          const M = P.trackData.get(this.internalTrack.id);
          if (M && M.startTimestamp > n) break;
          P = null;
        }
        const x = c.clusterSummaries.get(w);
        if (x && !x.trackIds.has(this.internalTrack.id)) {
          w = x.elementEndPos;
          continue;
        }
        let I = o.reader.requestSliceRange(w, Ge, dt);
        if ((D(I) && (I = await I), !I)) break;
        const T = w,
          C = it(I);
        if (c.elementEndPos === null && C && oo.includes(C.id)) {
          c.elementEndPos = T;
          break;
        }
        if (!C || (!Ni.includes(C.id) && C.id !== F.Void)) {
          const M = await mo(o.reader, T + 1, Ni, Math.min(c.elementEndPos ?? 1 / 0, T + po));
          if (M) {
            w = M;
            continue;
          } else break;
        }
        const _ = C.id;
        let B = C.size;
        const R = I.filePos;
        if (_ === F.Cluster) {
          ((P = await o.readCluster(T, c)), (B = P.elementEndPos - R));
          const { blockIndex: M, correctBlockFound: H } = t(P);
          if (H) return this.fetchPacketInCluster(P, M, s);
          M !== -1 && ((f = P), (d = M));
        }
        (B === void 0 && (v(_ !== F.Cluster), (B = (await mn(o.reader, R, nr, c.elementEndPos)).pos - R)), (w = R + B));
      }
      if (S === null || (f && f.elementStartPos >= S)) break;
      ((g = b), (e = null));
    }
    return f ? this.fetchPacketInCluster(f, d, s) : null;
  }
}
class $l extends go {
  constructor(e) {
    (super(e), (this.decoderConfigPromise = null));
  }
  getType() {
    return "video";
  }
  getCodec() {
    return this.internalTrack.info.codec;
  }
  getCodedWidth() {
    return this.internalTrack.info.width;
  }
  getCodedHeight() {
    return this.internalTrack.info.height;
  }
  getSquarePixelWidth() {
    return this.internalTrack.info.squarePixelWidth;
  }
  getSquarePixelHeight() {
    return this.internalTrack.info.squarePixelHeight;
  }
  getTransformationMatrix() {
    const e = this.internalTrack.info,
      t = or(ac(e.horizontalScale, e.verticalScale), sc(e.rotation));
    return nc(t, e.width, e.height);
  }
  async getColorSpace() {
    var t, i, n, s;
    const e = await this.getDecoderConfig();
    return e
      ? {
          primaries: (t = e.colorSpace) == null ? void 0 : t.primaries,
          transfer: (i = e.colorSpace) == null ? void 0 : i.transfer,
          matrix: (n = e.colorSpace) == null ? void 0 : n.matrix,
          fullRange: (s = e.colorSpace) == null ? void 0 : s.fullRange,
        }
      : this.internalTrack.info.colorSpace;
  }
  async canBeTransparent() {
    return (
      this.internalTrack.info.alphaMode ||
      (this.internalTrack.info.codec === "prores" &&
        (this.internalTrack.info.proresFormat === "ap4h" || this.internalTrack.info.proresFormat === "ap4x"))
    );
  }
  async getDecoderConfig() {
    return this.internalTrack.info.codec
      ? (this.decoderConfigPromise ??
          (this.decoderConfigPromise = (async () => {
            var o, c, u, l;
            const e = this.internalTrack.codecPrivate;
            let t = this.internalTrack.info.codec === "av1" && e ? dr(e.subarray(4)) : null,
              i = null;
            ((this.internalTrack.info.codec === "vp9" ||
              (this.internalTrack.info.codec === "av1" && !t) ||
              this.internalTrack.info.codec === "prores" ||
              (this.internalTrack.info.codec === "avc" && !this.internalTrack.info.codecDescription) ||
              (this.internalTrack.info.codec === "hevc" && !this.internalTrack.info.codecDescription)) &&
              (i = await this.getFirstPacket({})),
              this.internalTrack.info.codec === "av1" && i && (t = dr(i.data)));
            const s = {
              width: this.internalTrack.info.width,
              height: this.internalTrack.info.height,
              codec: this.internalTrack.info.codec,
              codecDescription: this.internalTrack.info.codecDescription,
              colorSpace: this.internalTrack.info.colorSpace,
              avcType: 1,
              avcCodecInfo: this.internalTrack.info.codec === "avc" && i ? En(i.data) : null,
              hevcType: "hev1",
              hevcCodecInfo: this.internalTrack.info.codec === "hevc" && i ? An(i.data) : null,
              vp9CodecInfo: this.internalTrack.info.codec === "vp9" && i ? Ua(i.data) : null,
              av1CodecInfo: t,
              proresCodecInfo: this.internalTrack.info.codec === "prores" && i ? Va(i.data) : null,
              proresFormat: this.internalTrack.info.proresFormat,
            };
            if (!xn(this.internalTrack.info.colorSpace)) {
              const f = Uo(s);
              ((o = this.internalTrack.info.colorSpace).primaries ?? (o.primaries = f.primaries),
                (c = this.internalTrack.info.colorSpace).transfer ?? (c.transfer = f.transfer),
                (u = this.internalTrack.info.colorSpace).matrix ?? (u.matrix = f.matrix),
                (l = this.internalTrack.info.colorSpace).fullRange ?? (l.fullRange = f.fullRange));
            }
            const a = {
              codec: Xn(s),
              codedWidth: this.internalTrack.info.width,
              codedHeight: this.internalTrack.info.height,
              description: this.internalTrack.info.codecDescription ?? void 0,
              colorSpace: this.internalTrack.info.colorSpace,
            };
            return (
              (this.internalTrack.info.width !== this.internalTrack.info.squarePixelWidth ||
                this.internalTrack.info.height !== this.internalTrack.info.squarePixelHeight) &&
                ((a.displayAspectWidth = this.internalTrack.info.squarePixelWidth),
                (a.displayAspectHeight = this.internalTrack.info.squarePixelHeight)),
              a
            );
          })()))
      : null;
  }
}
class Yl extends go {
  constructor(e) {
    (super(e), (this.decoderConfigPromise = null));
  }
  getType() {
    return "audio";
  }
  getCodec() {
    return this.internalTrack.info.codec;
  }
  getNumberOfChannels() {
    return this.internalTrack.info.numberOfChannels;
  }
  getSampleRate() {
    return this.internalTrack.info.sampleRate;
  }
  async getDecoderConfig() {
    return this.internalTrack.info.codec
      ? (this.decoderConfigPromise ??
          (this.decoderConfigPromise = (async () => {
            if (this.internalTrack.info.codec === "dts" && !this.internalTrack.info.dtsFormat) {
              const e = await this.getFirstPacket({});
              this.internalTrack.info.dtsFormat = e && Ga(e.data);
            }
            return {
              codec: jn({
                codec: this.internalTrack.info.codec,
                codecDescription: this.internalTrack.info.codecDescription,
                aacCodecInfo: this.internalTrack.info.aacCodecInfo,
                dtsFormat: this.internalTrack.info.dtsFormat,
              }),
              numberOfChannels: this.internalTrack.info.numberOfChannels,
              sampleRate: this.internalTrack.info.sampleRate,
              description: this.internalTrack.info.codecDescription ?? void 0,
            };
          })()))
      : null;
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ var It;
(function (r) {
  ((r[(r.Unsynchronisation = 128)] = "Unsynchronisation"),
    (r[(r.ExtendedHeader = 64)] = "ExtendedHeader"),
    (r[(r.ExperimentalIndicator = 32)] = "ExperimentalIndicator"),
    (r[(r.Footer = 16)] = "Footer"));
})(It || (It = {}));
var Ut;
(function (r) {
  ((r[(r.ISO_8859_1 = 0)] = "ISO_8859_1"),
    (r[(r.UTF_16_WITH_BOM = 1)] = "UTF_16_WITH_BOM"),
    (r[(r.UTF_16_BE_NO_BOM = 2)] = "UTF_16_BE_NO_BOM"),
    (r[(r.UTF_8 = 3)] = "UTF_8"));
})(Ut || (Ut = {}));
const Et = 128,
  kt = 10,
  ai = [
    "Blues",
    "Classic rock",
    "Country",
    "Dance",
    "Disco",
    "Funk",
    "Grunge",
    "Hip-hop",
    "Jazz",
    "Metal",
    "New age",
    "Oldies",
    "Other",
    "Pop",
    "Rhythm and blues",
    "Rap",
    "Reggae",
    "Rock",
    "Techno",
    "Industrial",
    "Alternative",
    "Ska",
    "Death metal",
    "Pranks",
    "Soundtrack",
    "Euro-techno",
    "Ambient",
    "Trip-hop",
    "Vocal",
    "Jazz & funk",
    "Fusion",
    "Trance",
    "Classical",
    "Instrumental",
    "Acid",
    "House",
    "Game",
    "Sound clip",
    "Gospel",
    "Noise",
    "Alternative rock",
    "Bass",
    "Soul",
    "Punk",
    "Space",
    "Meditative",
    "Instrumental pop",
    "Instrumental rock",
    "Ethnic",
    "Gothic",
    "Darkwave",
    "Techno-industrial",
    "Electronic",
    "Pop-folk",
    "Eurodance",
    "Dream",
    "Southern rock",
    "Comedy",
    "Cult",
    "Gangsta",
    "Top 40",
    "Christian rap",
    "Pop/funk",
    "Jungle music",
    "Native US",
    "Cabaret",
    "New wave",
    "Psychedelic",
    "Rave",
    "Showtunes",
    "Trailer",
    "Lo-fi",
    "Tribal",
    "Acid punk",
    "Acid jazz",
    "Polka",
    "Retro",
    "Musical",
    "Rock 'n' roll",
    "Hard rock",
    "Folk",
    "Folk rock",
    "National folk",
    "Swing",
    "Fast fusion",
    "Bebop",
    "Latin",
    "Revival",
    "Celtic",
    "Bluegrass",
    "Avantgarde",
    "Gothic rock",
    "Progressive rock",
    "Psychedelic rock",
    "Symphonic rock",
    "Slow rock",
    "Big band",
    "Chorus",
    "Easy listening",
    "Acoustic",
    "Humour",
    "Speech",
    "Chanson",
    "Opera",
    "Chamber music",
    "Sonata",
    "Symphony",
    "Booty bass",
    "Primus",
    "Porn groove",
    "Satire",
    "Slow jam",
    "Club",
    "Tango",
    "Samba",
    "Folklore",
    "Ballad",
    "Power ballad",
    "Rhythmic Soul",
    "Freestyle",
    "Duet",
    "Punk rock",
    "Drum solo",
    "A cappella",
    "Euro-house",
    "Dance hall",
    "Goa music",
    "Drum & bass",
    "Club-house",
    "Hardcore techno",
    "Terror",
    "Indie",
    "Britpop",
    "Negerpunk",
    "Polsk punk",
    "Beat",
    "Christian gangsta rap",
    "Heavy metal",
    "Black metal",
    "Crossover",
    "Contemporary Christian",
    "Christian rock",
    "Merengue",
    "Salsa",
    "Thrash metal",
    "Anime",
    "Jpop",
    "Synthpop",
    "Christmas",
    "Art rock",
    "Baroque",
    "Bhangra",
    "Big beat",
    "Breakbeat",
    "Chillout",
    "Downtempo",
    "Dub",
    "EBM",
    "Eclectic",
    "Electro",
    "Electroclash",
    "Emo",
    "Experimental",
    "Garage",
    "Global",
    "IDM",
    "Illbient",
    "Industro-Goth",
    "Jam Band",
    "Krautrock",
    "Leftfield",
    "Lounge",
    "Math rock",
    "New romantic",
    "Nu-breakz",
    "Post-punk",
    "Post-rock",
    "Psytrance",
    "Shoegaze",
    "Space rock",
    "Trop rock",
    "World music",
    "Neoclassical",
    "Audiobook",
    "Audio theatre",
    "Neue Deutsche Welle",
    "Podcast",
    "Indie rock",
    "G-Funk",
    "Dubstep",
    "Garage rock",
    "Psybient",
  ],
  Ql = (r, e) => {
    var f;
    const t = r.filePos;
    (e.raw ?? (e.raw = {}), (f = e.raw).TAG ?? (f.TAG = X(r, Et - 3)), (r.filePos = t));
    const i = $t(r, 30);
    i && (e.title ?? (e.title = i));
    const n = $t(r, 30);
    n && (e.artist ?? (e.artist = n));
    const s = $t(r, 30);
    s && (e.album ?? (e.album = s));
    const a = $t(r, 4),
      o = Number.parseInt(a, 10);
    Number.isInteger(o) && o > 0 && (e.date ?? (e.date = cr(o)));
    const c = X(r, 30);
    let u;
    if (c[28] === 0 && c[29] !== 0) {
      const d = c[29];
      (d > 0 && (e.trackNumber ?? (e.trackNumber = d)), r.skip(-30), (u = $t(r, 28)), r.skip(2));
    } else (r.skip(-30), (u = $t(r, 30)));
    u && (e.comment ?? (e.comment = u));
    const l = j(r);
    l < ai.length && (e.genre ?? (e.genre = ai[l]));
  },
  $t = (r, e) => {
    const t = X(r, e),
      i = Zt(t.indexOf(0), t.length),
      n = t.subarray(0, i);
    let s = "";
    for (let a = 0; a < n.length; a++) s += String.fromCharCode(n[a]);
    return s.trimEnd();
  },
  Vt = async (r, e) => {
    let t = e;
    for (;;) {
      let i = r.requestSlice(t, kt);
      if ((D(i) && (i = await i), !i)) return t;
      const n = Li(i);
      if (!n) return t;
      t = i.filePos + n.size;
    }
  },
  Li = (r) => {
    const e = r.filePos,
      t = he(r, 3),
      i = j(r),
      n = j(r),
      s = j(r),
      a = U(r);
    if (t !== "ID3" || i === 255 || n === 255 || (a & 2155905152) !== 0) return ((r.filePos = e), null);
    let o = lr(a);
    return (i === 4 && s & It.Footer && (o += kt), { majorVersion: i, revision: n, flags: s, size: o });
  },
  _r = (r, e, t) => {
    var c, u, l, f, d, h;
    if (![2, 3, 4].includes(e.majorVersion)) {
      $._warn(`Unsupported ID3v2 major version: ${e.majorVersion}`);
      return;
    }
    if (e.majorVersion === 2 && e.flags & It.ExtendedHeader) {
      $._warn("Skipping compressed ID3v2.2 tag");
      return;
    }
    const i = e.majorVersion === 4 && e.flags & It.Footer ? e.size - kt : e.size,
      n = X(r, i),
      s = new Zl(e, n);
    if (
      (e.flags & It.Unsynchronisation && e.majorVersion <= 3 && s.ununsynchronizeAll(), e.flags & It.ExtendedHeader)
    ) {
      if (s.bytes.length < 4) return;
      const p = s.readU32();
      e.majorVersion === 3 ? (s.pos += p) : (s.pos += lr(p) - 4);
    }
    let a = null,
      o = null;
    for (; s.pos <= s.bytes.length - s.frameHeaderSize(); ) {
      const p = s.readId3V2Frame();
      if (!p) break;
      const g = Math.min(s.pos + p.size, s.bytes.length);
      let m = g,
        k = !1,
        S = !1,
        w = !1,
        P = !1,
        b = !1;
      if (
        (e.majorVersion === 3
          ? ((k = !!(p.flags & 64)), (S = !!(p.flags & 128)), (P = !!(p.flags & 32)))
          : e.majorVersion === 4 &&
            ((P = !!(p.flags & 64)),
            (k = !!(p.flags & 4)),
            (S = !!(p.flags & 8)),
            (w = !!(p.flags & 2) || !!(e.flags & It.Unsynchronisation)),
            (b = !!(p.flags & 1))),
        k)
      ) {
        ($._warn(`Skipping encrypted ID3v2 frame ${p.id}`), (s.pos = g));
        continue;
      }
      if (S) {
        ($._warn(`Skipping compressed ID3v2 frame ${p.id}`), (s.pos = g));
        continue;
      }
      (P && (s.pos += 1), b && (s.pos += 4), w && (m = s.ununsynchronizeRegion(s.pos, m)));
      const x = s.pos,
        I = (T) => {
          if (m - s.pos < T) throw new Error(`Invalid ID3v2 ${p.id} frame: too short.`);
        };
      if ((t.raw ?? (t.raw = {}), p.id === "TXXX" || p.id === "TXX")) {
        const T = (c = t.raw)[(u = p.id)] ?? (c[u] = {});
        I(1);
        const C = s.readId3V2TextEncoding(),
          _ = s.readId3V2Text(C, m),
          B = s.readId3V2Text(C, m);
        T[_] ?? (T[_] = B);
      } else if (p.id[0] === "T") (l = t.raw)[(f = p.id)] ?? (l[f] = s.readId3V2EncodingAndText(m));
      else {
        const T = s.readBytes(m - s.pos),
          C = t.raw[p.id];
        C instanceof Uint8Array
          ? (t.raw[p.id] = [C, T])
          : Array.isArray(C)
            ? C.push(T)
            : ((d = t.raw)[(h = p.id)] ?? (d[h] = T));
      }
      switch (((s.pos = x), p.id)) {
        case "TIT2":
        case "TT2":
          t.title ?? (t.title = s.readId3V2EncodingAndText(m));
          break;
        case "TIT3":
        case "TT3":
          t.description ?? (t.description = s.readId3V2EncodingAndText(m));
          break;
        case "TPE1":
        case "TP1":
          t.artist ?? (t.artist = s.readId3V2EncodingAndText(m));
          break;
        case "TALB":
        case "TAL":
          t.album ?? (t.album = s.readId3V2EncodingAndText(m));
          break;
        case "TPE2":
        case "TP2":
          t.albumArtist ?? (t.albumArtist = s.readId3V2EncodingAndText(m));
          break;
        case "TRCK":
        case "TRK":
          {
            const C = s.readId3V2EncodingAndText(m).split("/"),
              _ = Number.parseInt(C[0], 10),
              B = C[1] && Number.parseInt(C[1], 10);
            (Number.isInteger(_) && _ > 0 && (t.trackNumber ?? (t.trackNumber = _)),
              B && Number.isInteger(B) && B > 0 && (t.tracksTotal ?? (t.tracksTotal = B)));
          }
          break;
        case "TPOS":
        case "TPA":
          {
            const C = s.readId3V2EncodingAndText(m).split("/"),
              _ = Number.parseInt(C[0], 10),
              B = C[1] && Number.parseInt(C[1], 10);
            (Number.isInteger(_) && _ > 0 && (t.discNumber ?? (t.discNumber = _)),
              B && Number.isInteger(B) && B > 0 && (t.discsTotal ?? (t.discsTotal = B)));
          }
          break;
        case "TCON":
        case "TCO":
          {
            const T = s.readId3V2EncodingAndText(m);
            let C = /^\((\d+)\)/.exec(T);
            if (C) {
              const _ = Number.parseInt(C[1]);
              if (ai[_] !== void 0) {
                t.genre ?? (t.genre = ai[_]);
                break;
              }
            }
            if (((C = /^\d+$/.exec(T)), C)) {
              const _ = Number.parseInt(C[0]);
              if (ai[_] !== void 0) {
                t.genre ?? (t.genre = ai[_]);
                break;
              }
            }
            t.genre ?? (t.genre = T);
          }
          break;
        case "TDRC":
          {
            const T = fi(s.readId3V2EncodingAndText(m));
            T && (t.date ?? (t.date = T));
          }
          break;
        case "TYER":
        case "TYE":
          {
            const T = s.readId3V2EncodingAndText(m),
              C = Number.parseInt(T, 10);
            Number.isInteger(C) && (a ?? (a = C));
          }
          break;
        case "TDAT":
        case "TDA":
          o ?? (o = s.readId3V2EncodingAndText(m));
          break;
        case "TBPM":
        case "TBP":
          {
            const T = s.readId3V2EncodingAndText(m),
              C = Number.parseInt(T, 10);
            Number.isInteger(C) && C > 0 && (t.beatsPerMinute ?? (t.beatsPerMinute = C));
          }
          break;
        case "USLT":
        case "ULT":
          {
            I(4);
            const T = s.readId3V2TextEncoding();
            ((s.pos += 3), s.readId3V2Text(T, m), t.lyrics ?? (t.lyrics = s.readId3V2Text(T, m)));
          }
          break;
        case "COMM":
        case "COM":
          {
            I(4);
            const T = s.readId3V2TextEncoding();
            ((s.pos += 3), s.readId3V2Text(T, m) === "" && (t.comment ?? (t.comment = s.readId3V2Text(T, m))));
          }
          break;
        case "APIC":
        case "PIC":
          {
            I(1);
            const T = s.readId3V2TextEncoding();
            let C;
            if (e.majorVersion === 2) {
              I(3);
              const M = s.readAscii(3);
              C = M === "PNG" ? "image/png" : M === "JPG" ? "image/jpeg" : "image/*";
            } else C = s.readId3V2Text(Ut.ISO_8859_1, m);
            I(1);
            const _ = s.readU8(),
              B = s.readId3V2Text(T, m).trimEnd(),
              R = m - s.pos;
            if (R >= 0) {
              const M = s.readBytes(R);
              (t.images || (t.images = []),
                t.images.push({
                  data: M,
                  mimeType: C,
                  kind: _ === 3 ? "coverFront" : _ === 4 ? "coverBack" : "unknown",
                  description: B,
                }));
            }
          }
          break;
        default:
          s.pos += p.size;
          break;
      }
      s.pos = g;
    }
    if (a !== null) {
      let p = cr(a);
      const g = /^(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])$/.exec(o ?? "");
      if (g) {
        const m = Number(g[1]),
          k = cr(a, Number(g[2]) - 1, m);
        k.getUTCDate() === m && (p = k);
      }
      Number.isNaN(p.getTime()) || (t.date ?? (t.date = p));
    }
  };
class Zl {
  constructor(e, t) {
    ((this.header = e),
      (this.bytes = t),
      (this.pos = 0),
      (this.ownsBytes = !1),
      (this.view = new DataView(t.buffer, t.byteOffset, t.byteLength)));
  }
  frameHeaderSize() {
    return this.header.majorVersion === 2 ? 6 : 10;
  }
  ununsynchronizeAll() {
    const e = new Uint8Array(this.bytes.length);
    let t = 0;
    for (let i = 0; i < this.bytes.length; i++) {
      const n = this.bytes[i];
      ((e[t++] = n), n === 255 && i !== this.bytes.length - 1 && this.bytes[i + 1] === 0 && i++);
    }
    ((this.bytes = e.subarray(0, t)), (this.view = ce(this.bytes)));
  }
  ununsynchronizeRegion(e, t) {
    this.ownsBytes || ((this.bytes = this.bytes.slice()), (this.view = ce(this.bytes)), (this.ownsBytes = !0));
    let i = e;
    for (let n = e; n < t; n++) {
      const s = this.bytes[n];
      ((this.bytes[i++] = s), s === 255 && n !== t - 1 && this.bytes[n + 1] === 0 && n++);
    }
    return i;
  }
  readBytes(e) {
    const t = this.bytes.subarray(this.pos, this.pos + e);
    return ((this.pos += e), t);
  }
  readU8() {
    const e = this.view.getUint8(this.pos);
    return ((this.pos += 1), e);
  }
  readU16() {
    const e = this.view.getUint16(this.pos, !1);
    return ((this.pos += 2), e);
  }
  readU24() {
    const e = this.view.getUint16(this.pos, !1),
      t = this.view.getUint8(this.pos + 2);
    return ((this.pos += 3), e * 256 + t);
  }
  readU32() {
    const e = this.view.getUint32(this.pos, !1);
    return ((this.pos += 4), e);
  }
  readAscii(e) {
    let t = "";
    for (let i = 0; i < e; i++) t += String.fromCharCode(this.view.getUint8(this.pos + i));
    return ((this.pos += e), t);
  }
  readId3V2Frame() {
    if (this.header.majorVersion === 2) {
      const e = this.readAscii(3);
      if (e === "\0\0\0") return null;
      const t = this.readU24();
      return { id: e, size: t, flags: 0 };
    } else {
      const e = this.readAscii(4);
      if (e === "\0\0\0\0") return null;
      const t = this.readU32(),
        i = (t & 2155905152) === 0;
      let n = this.header.majorVersion === 4 && i ? lr(t) : t;
      const s = this.readU16(),
        a = this.pos,
        o = (c) => {
          const u = a + c;
          if (u > this.bytes.length) return !1;
          if (u <= this.bytes.length - this.frameHeaderSize()) {
            this.pos = u;
            const l = this.readAscii(4);
            if (l !== "\0\0\0\0" && !/[0-9A-Z]{4}/.test(l)) return !1;
          }
          return !0;
        };
      if (i && !o(n)) {
        const c = this.header.majorVersion === 4 ? t : lr(t);
        o(c) && (n = c);
      }
      return ((this.pos = a), { id: e, size: n, flags: s });
    }
  }
  readId3V2TextEncoding() {
    const e = this.readU8();
    if (e > 3) throw new Error(`Unsupported text encoding: ${e}`);
    return e;
  }
  readId3V2Text(e, t) {
    const i = this.pos,
      n = this.readBytes(t - this.pos);
    switch (e) {
      case Ut.ISO_8859_1: {
        let s = "";
        for (let a = 0; a < n.length; a++) {
          const o = n[a];
          if (o === 0) {
            this.pos = i + a + 1;
            break;
          }
          s += String.fromCharCode(o);
        }
        return s;
      }
      case Ut.UTF_16_WITH_BOM:
        if (n[0] === 255 && n[1] === 254) {
          const s = new oi("utf-16le"),
            a = Zt(
              n.findIndex((o, c) => o === 0 && n[c + 1] === 0 && c % 2 === 0),
              n.length,
            );
          return ((this.pos = i + Math.min(a + 2, n.length)), s.decode(n.subarray(2, a)));
        } else if (n[0] === 254 && n[1] === 255) {
          const s = new oi("utf-16be"),
            a = Zt(
              n.findIndex((o, c) => o === 0 && n[c + 1] === 0 && c % 2 === 0),
              n.length,
            );
          return ((this.pos = i + Math.min(a + 2, n.length)), s.decode(n.subarray(2, a)));
        } else {
          if (n[0] === 0 && n[1] === 0) return ((this.pos = i + 2), "");
          {
            const s = Zt(
              n.findIndex((a) => a === 0),
              n.length,
            );
            return ((this.pos = i + Math.min(s + 1, n.length)), Be.decode(n.subarray(0, s)));
          }
        }
      case Ut.UTF_16_BE_NO_BOM: {
        const s = new oi("utf-16be"),
          a = Zt(
            n.findIndex((o, c) => o === 0 && n[c + 1] === 0 && c % 2 === 0),
            n.length,
          );
        return ((this.pos = i + Math.min(a + 2, n.length)), s.decode(n.subarray(0, a)));
      }
      case Ut.UTF_8: {
        const s = Zt(
          n.findIndex((a) => a === 0),
          n.length,
        );
        return ((this.pos = i + Math.min(s + 1, n.length)), Be.decode(n.subarray(0, s)));
      }
    }
  }
  readId3V2EncodingAndText(e) {
    if (this.pos >= e) return "";
    const t = this.readId3V2TextEncoding();
    return this.readId3V2Text(t, e);
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const pn = async (r, e, t, i) => {
    let n = e;
    for (;;) {
      const s = await gn(r, n, e + t, i);
      if (!s) return null;
      const { header: a } = s,
        o = Ra(a.mpegVersionId, a.channel);
      let c = r.requestSlice(s.startPos + o, 4);
      if ((D(c) && (c = await c), c)) {
        const f = U(c);
        if (f === ln || f === Ba) return s;
      }
      const u = s.startPos + a.totalSize;
      if (u === r.fileSize) return s;
      if (u + Et === r.fileSize) {
        let f = r.requestSlice(u, 3);
        if ((D(f) && (f = await f), f && he(f, 3) === "TAG")) return s;
      }
      const l = await gn(r, u, u + rt);
      if (l && l.header.channel === a.channel && l.header.sampleRate === a.sampleRate) return s;
      n = s.startPos + 1;
    }
  },
  gn = async (r, e, t, i = null) => {
    let s = e;
    for (; t === null || s < t; ) {
      const a = t !== null ? Math.min(65536, t - s) : 65536;
      let o = r.requestSliceRange(s, rt, a);
      if ((D(o) && (o = await o), !o || o.length < rt)) break;
      for (; o.remainingLength >= rt; ) {
        const c = o.filePos,
          u = U(o),
          l = r.fileSize !== null ? r.fileSize - s : null,
          f = xr(u, l);
        if (
          f.header &&
          (!i ||
            (f.header.sampleRate === i.sampleRate &&
              f.header.mpegVersionId === i.mpegVersionId &&
              f.header.layer === i.layer &&
              Mi(f.header.channel) === Mi(i.channel)))
        )
          return { header: f.header, startPos: s };
        ((o.filePos = c + f.bytesAdvanced), (s = o.filePos));
      }
    }
    return null;
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const $i = 32;
class Jl extends St {
  constructor(e) {
    (super(e),
      (this.metadataPromise = null),
      (this.firstFrameHeader = null),
      (this.firstFrameHeaderPos = null),
      (this.xingFrameHeader = null),
      (this.xingFrameHeaderPos = null),
      (this.loadedSamples = []),
      (this.metadataTags = null),
      (this.xingData = null),
      (this.trackBackings = []),
      (this.readingMutex = new br()),
      (this.lastSampleLoaded = !1),
      (this.lastLoadedPos = 0),
      (this.nextTimestampInSamples = 0),
      (this.primingDelay = 0),
      (this.reader = e._reader));
  }
  async readMetadata() {
    return (
      this.metadataPromise ??
      (this.metadataPromise = (async () => {
        for (; !this.firstFrameHeader && !this.lastSampleLoaded; ) await this.advanceReader();
        if (
          (!this.firstFrameHeader &&
            this.xingFrameHeader &&
            ((this.firstFrameHeader = this.xingFrameHeader), (this.firstFrameHeaderPos = this.xingFrameHeaderPos)),
          !this.firstFrameHeader)
        )
          throw new Error("No valid MP3 frame found.");
        this.trackBackings = [new eu(this)];
      })())
    );
  }
  async advanceReader() {
    let e;
    if (this.lastLoadedPos === 0) {
      const c = await Vt(this.reader, 0);
      e = await pn(this.reader, c, 4096, null);
    } else if (((e = await gn(this.reader, this.lastLoadedPos, this.lastLoadedPos + 2, this.firstFrameHeader)), !e)) {
      if (this.firstFrameHeader) {
        let u = this.reader.requestSlice(this.lastLoadedPos, rt + 1);
        if ((D(u) && (u = await u), u))
          for (let l = 0; l < 2; l++) {
            u.filePos = this.lastLoadedPos + l;
            const { header: f } = xr(U(u), null);
            if (f && f.sampleRate !== this.firstFrameHeader.sampleRate) {
              ($._warn(
                `The sample rate changes mid-stream (from ${this.firstFrameHeader.sampleRate} Hz to ${f.sampleRate} Hz), which isn't properly supported or handled by Mediabunny.`,
              ),
                (this.lastSampleLoaded = !0));
              return;
            }
          }
      }
      const c = await Vt(this.reader, this.lastLoadedPos + 1);
      e = await pn(this.reader, c, 2 ** 16, this.firstFrameHeader);
    }
    if (!e) {
      this.lastSampleLoaded = !0;
      return;
    }
    const t = e.header;
    this.lastLoadedPos = e.startPos + t.totalSize - 1;
    const i = Ra(t.mpegVersionId, t.channel);
    let n = this.reader.requestSlice(e.startPos + i, 4);
    if ((D(n) && (n = await n), n)) {
      const c = U(n);
      if (c === ln || c === Ba) {
        if (
          (this.xingFrameHeader || ((this.xingFrameHeader = t), (this.xingFrameHeaderPos = e.startPos)), !this.xingData)
        ) {
          let l = this.reader.requestSlice(e.startPos + i + 4, 8);
          if ((D(l) && (l = await l), l)) {
            const f = X(l, 8),
              d = ce(f),
              h = d.getUint32(0, !1);
            this.xingData = { isVbr: c === ln, frameCount: h & Nt.FrameCount ? d.getUint32(4, !1) : null };
            const p =
              e.startPos +
              i +
              8 +
              (h & Nt.FrameCount ? 4 : 0) +
              (h & Nt.FileSize ? 4 : 0) +
              (h & Nt.Toc ? 100 : 0) +
              (h & Nt.Quality ? 4 : 0);
            if (!this.firstFrameHeader && p + 24 <= e.startPos + t.totalSize) {
              let g = this.reader.requestSlice(p, 24);
              if ((D(g) && (g = await g), g)) {
                const m = X(g, 24),
                  k = String.fromCharCode(...m.subarray(0, 4));
                (k === "LAME" || k === "Lavf" || k === "Lavc") &&
                  ((this.primingDelay = ((m[21] << 4) | (m[22] >> 4)) + Ac),
                  (this.nextTimestampInSamples = -this.primingDelay));
              }
            }
          }
        }
        return;
      }
    }
    let s = t.layer === 1 ? this.reader.requestSlice(e.startPos + rt + 32, 18) : null;
    if ((D(s) && (s = await s), s)) {
      const c = U(s),
        u = Se(s);
      if (c === Dc && u === 1) {
        if (
          (this.xingFrameHeader || ((this.xingFrameHeader = t), (this.xingFrameHeaderPos = e.startPos)), !this.xingData)
        ) {
          s.skip(8);
          const l = U(s);
          this.xingData = { isVbr: !0, frameCount: l };
        }
        return;
      }
    }
    this.firstFrameHeader || ((this.firstFrameHeader = t), (this.firstFrameHeaderPos = e.startPos));
    const a = t.audioSamplesInFrame / this.firstFrameHeader.sampleRate,
      o = {
        timestamp: this.nextTimestampInSamples / this.firstFrameHeader.sampleRate,
        duration: a,
        dataStart: e.startPos,
        dataSize: t.totalSize,
      };
    (this.loadedSamples.push(o), (this.nextTimestampInSamples += t.audioSamplesInFrame));
  }
  async getMimeType() {
    return "audio/mpeg";
  }
  async getTrackBackings() {
    return (await this.readMetadata(), this.trackBackings);
  }
  async getMetadataTags() {
    const e = await this.readingMutex.acquire();
    try {
      if ((await this.readMetadata(), this.metadataTags)) return this.metadataTags;
      this.metadataTags = {};
      let t = 0,
        i = !1;
      for (;;) {
        let n = this.reader.requestSlice(t, kt);
        if ((D(n) && (n = await n), !n)) break;
        const s = Li(n);
        if (!s) break;
        i = !0;
        let a = this.reader.requestSlice(n.filePos, s.size);
        if ((D(a) && (a = await a), !a)) break;
        (_r(a, s, this.metadataTags), (t = n.filePos + s.size));
      }
      if (!i && this.reader.fileSize !== null && this.reader.fileSize >= Et) {
        let n = this.reader.requestSlice(this.reader.fileSize - Et, Et);
        (D(n) && (n = await n), v(n), he(n, 3) === "TAG" && Ql(n, this.metadataTags));
      }
      return this.metadataTags;
    } finally {
      e();
    }
  }
}
class eu {
  constructor(e) {
    this.demuxer = e;
  }
  getType() {
    return "audio";
  }
  getNumber() {
    return 1;
  }
  getTimeResolution() {
    return (v(this.demuxer.firstFrameHeader), this.demuxer.firstFrameHeader.sampleRate);
  }
  isRelativeToUnixEpoch() {
    return !1;
  }
  getUnixTimeForTimestamp() {
    return null;
  }
  getPairingMask() {
    return 1n;
  }
  getBitrate() {
    return null;
  }
  getAverageBitrate() {
    return null;
  }
  async getDurationFromMetadata() {
    var t;
    const e = this.demuxer;
    if (
      (v(e.firstFrameHeader !== null), v(e.firstFrameHeaderPos !== null), e.xingData && e.xingData.frameCount !== null)
    )
      return (
        (e.xingData.frameCount * e.firstFrameHeader.audioSamplesInFrame - e.primingDelay) /
        e.firstFrameHeader.sampleRate
      );
    if (!((t = e.xingData) != null && t.isVbr) && e.reader.fileSize !== null) {
      let i = e.reader.fileSize;
      if (i - e.firstFrameHeaderPos >= Et) {
        let a = e.reader.requestSlice(i - Et, 3);
        (D(a) && (a = await a), v(a), he(a, 3) === "TAG" && (i -= Et));
      }
      if (i - e.firstFrameHeaderPos >= $i) {
        let a = e.reader.requestSlice(i - $i, $i);
        if ((D(a) && (a = await a), v(a), he(a, 8) === "APETAGEX")) {
          a.skip(4);
          const o = gt(a);
          a.skip(4);
          const u = (gt(a) & (1 << 31)) !== 0;
          if (((i -= o + (u ? $i : 0)), i < e.firstFrameHeaderPos)) throw new Error("Invalid APE tag size.");
        }
      }
      const n = Nc(
          e.firstFrameHeader.lowSamplingFrequency,
          e.firstFrameHeader.layer,
          e.firstFrameHeader.bitrate,
          e.firstFrameHeader.sampleRate,
        ),
        s = (i - e.firstFrameHeaderPos) / n;
      return (Math.round(s) * e.firstFrameHeader.audioSamplesInFrame - e.primingDelay) / e.firstFrameHeader.sampleRate;
    }
    return null;
  }
  async getLiveRefreshInterval() {
    return null;
  }
  getName() {
    return null;
  }
  getLanguageCode() {
    return Oe;
  }
  getCodec() {
    return "mp3";
  }
  getInternalCodecId() {
    return null;
  }
  getNumberOfChannels() {
    return (v(this.demuxer.firstFrameHeader), Mi(this.demuxer.firstFrameHeader.channel));
  }
  getSampleRate() {
    return (v(this.demuxer.firstFrameHeader), this.demuxer.firstFrameHeader.sampleRate);
  }
  getDisposition() {
    return { ...bt };
  }
  async getDecoderConfig() {
    return (
      v(this.demuxer.firstFrameHeader),
      {
        codec: "mp3",
        numberOfChannels: Mi(this.demuxer.firstFrameHeader.channel),
        sampleRate: this.demuxer.firstFrameHeader.sampleRate,
      }
    );
  }
  async getPacketAtIndex(e, t) {
    if (e === -1) return null;
    const i = this.demuxer.loadedSamples[e];
    if (!i) return null;
    const n = this.demuxer.reader.fileSize;
    if (n !== null && i.dataStart + i.dataSize > n) return null;
    let s;
    if (t.metadataOnly) s = He;
    else {
      let a = this.demuxer.reader.requestSlice(i.dataStart, i.dataSize);
      if ((D(a) && (a = await a), !a)) return null;
      s = X(a, i.dataSize);
    }
    return new _e(s, "key", i.timestamp, i.duration, e, i.dataSize);
  }
  getFirstPacket(e) {
    return this.getPacketAtIndex(0, e);
  }
  async getNextPacket(e, t) {
    const i = await this.demuxer.readingMutex.acquire();
    try {
      const n = Ui(this.demuxer.loadedSamples, e.timestamp, (a) => a.timestamp);
      if (n === -1) throw new Error("Packet was not created from this track.");
      const s = n + 1;
      for (; s >= this.demuxer.loadedSamples.length && !this.demuxer.lastSampleLoaded; )
        await this.demuxer.advanceReader();
      return this.getPacketAtIndex(s, t);
    } finally {
      i();
    }
  }
  async getPacket(e, t) {
    const i = await this.demuxer.readingMutex.acquire();
    try {
      const n = this.getSampleRate(),
        s = nt(e * n) / n;
      for (;;) {
        const a = ne(this.demuxer.loadedSamples, s, (o) => o.timestamp);
        if (a === -1 && this.demuxer.loadedSamples.length > 0) return null;
        if (this.demuxer.lastSampleLoaded) return this.getPacketAtIndex(a, t);
        if (a >= 0 && a + 1 < this.demuxer.loadedSamples.length) return this.getPacketAtIndex(a, t);
        await this.demuxer.advanceReader();
      }
    } finally {
      i();
    }
  }
  getKeyPacket(e, t) {
    return this.getPacket(e, t);
  }
  getNextKeyPacket(e, t) {
    return this.getNextPacket(e, t);
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const ko = 1399285583,
  tu = 79764919,
  iu = new Uint32Array(256);
for (let r = 0; r < 256; r++) {
  let e = r << 24;
  for (let t = 0; t < 8; t++) e = e & 2147483648 ? (e << 1) ^ tu : e << 1;
  iu[r] = (e >>> 0) & 4294967295;
}
const _s = (r, e, t) => {
    let i = 0,
      n = null;
    if (r.length > 0)
      if (e.codec === "vorbis") {
        v(e.vorbisInfo);
        const s = e.vorbisInfo.modeBlockflags.length,
          o = ((1 << gc(s - 1)) - 1) << 1,
          c = (r[0] & o) >> 1;
        if (c >= e.vorbisInfo.modeBlockflags.length) throw new Error("Invalid mode number.");
        let u = t ?? e.vorbisInfo.blocksizes[0];
        const l = e.vorbisInfo.modeBlockflags[c];
        if (((n = e.vorbisInfo.blocksizes[l]), l === 1)) {
          const f = (o | 1) + 1,
            d = r[0] & f ? 1 : 0;
          u = e.vorbisInfo.blocksizes[d];
        }
        i = (u + n) >> 2;
      } else e.codec === "opus" && (i = el(r).durationInSamples);
    return { durationInSamples: i, vorbisBlockSize: n };
  },
  ru = (r) => {
    let e = "audio/ogg";
    if (r.codecStrings.length > 0) {
      const t = [...new Set(r.codecStrings)];
      e += `; codecs="${t.join(", ")}"`;
    }
    return e;
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const Ct = 27,
  li = 282,
  nu = li + 65025,
  Bi = (r) => {
    const e = r.filePos;
    if (gt(r) !== ko) return null;
    r.skip(1);
    const i = j(r),
      n = Bd(r),
      s = gt(r),
      a = gt(r),
      o = gt(r),
      c = j(r);
    if (c === 0 || r.remainingLength < c) return null;
    const u = new Uint8Array(c);
    for (let h = 0; h < c; h++) u[h] = j(r);
    const l = 27 + c,
      f = u.reduce((h, p) => h + p, 0),
      d = l + f;
    return {
      headerStartPos: e,
      totalSize: d,
      dataStartPos: e + l,
      dataSize: f,
      headerType: i,
      granulePosition: n,
      serialNumber: s,
      sequenceNumber: a,
      checksum: o,
      lacingValues: u,
    };
  },
  su = (r, e, t) => {
    for (; r.filePos < e - 3; ) {
      const i = gt(r),
        n = i & 255,
        s = (i >>> 8) & 255,
        a = (i >>> 16) & 255,
        o = (i >>> 24) & 255,
        c = 79;
      if (!(n !== c && s !== c && a !== c && o !== c)) {
        if ((r.skip(-4), i === ko)) {
          if (t === void 0 || r.filePos + 18 > r.end) return !0;
          r.skip(14);
          const u = gt(r);
          if ((r.skip(-18), u === t)) return !0;
        }
        r.skip(1);
      }
    }
    return !1;
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const Es = 64,
  au = 30,
  ou = 19;
class cu extends St {
  constructor(e) {
    (super(e),
      (this.metadataPromise = null),
      (this.bitstreams = []),
      (this.trackBackings = []),
      (this.metadataTags = {}),
      (this.reader = e._reader));
  }
  async readMetadata() {
    return (
      this.metadataPromise ??
      (this.metadataPromise = (async () => {
        let e = 0;
        for (;;) {
          let t = this.reader.requestSliceRange(e, Ct, li);
          if ((D(t) && (t = await t), !t)) break;
          const i = Bi(t);
          if (!i || !!!(i.headerType & 2)) break;
          if (this.bitstreams.length === Es) throw new Error(`Too many (> ${Es}) logical bitstreams.`);
          (this.bitstreams.push({
            serialNumber: i.serialNumber,
            bosPage: i,
            description: null,
            numberOfChannels: -1,
            sampleRate: -1,
            codecInfo: { codec: null, vorbisInfo: null, opusInfo: null },
            lastMetadataPacket: null,
          }),
            (e = i.headerStartPos + i.totalSize));
        }
        for (const t of this.bitstreams) {
          const i = await this.readPacket(t.bosPage, 0);
          i &&
            (i.data.byteLength >= au &&
            i.data[0] === 1 &&
            i.data[1] === 118 &&
            i.data[2] === 111 &&
            i.data[3] === 114 &&
            i.data[4] === 98 &&
            i.data[5] === 105 &&
            i.data[6] === 115
              ? await this.readVorbisMetadata(i, t)
              : i.data.byteLength >= ou &&
                i.data[0] === 79 &&
                i.data[1] === 112 &&
                i.data[2] === 117 &&
                i.data[3] === 115 &&
                i.data[4] === 72 &&
                i.data[5] === 101 &&
                i.data[6] === 97 &&
                i.data[7] === 100 &&
                (await this.readOpusMetadata(i, t)),
            t.codecInfo.codec !== null && this.trackBackings.push(new lu(t, this)));
        }
      })())
    );
  }
  async readVorbisMetadata(e, t) {
    let i = await this.findNextPacketStart(e);
    if (!i) return;
    const n = await this.readPacket(i.startPage, i.startSegmentIndex);
    if (!n || ((i = await this.findNextPacketStart(n)), !i)) return;
    const s = await this.readPacket(i.startPage, i.startSegmentIndex);
    if (!s || n.data[0] !== 3 || s.data[0] !== 5) return;
    const a = ce(e.data),
      o = a.getUint8(11),
      c = a.getUint32(12, !0);
    if (o === 0 || c === 0)
      throw new Error("Invalid Vorbis identification header: channel count and sample rate must not be 0.");
    const u = [],
      l = (h) => {
        for (; u.push(Math.min(255, h)), !(h < 255); ) h -= 255;
      };
    (l(e.data.length), l(n.data.length));
    const f = new Uint8Array(1 + u.length + e.data.length + n.data.length + s.data.length);
    ((f[0] = 2),
      f.set(u, 1),
      f.set(e.data, 1 + u.length),
      f.set(n.data, 1 + u.length + e.data.length),
      f.set(s.data, 1 + u.length + e.data.length + n.data.length),
      (t.codecInfo.codec = "vorbis"),
      (t.description = f),
      (t.lastMetadataPacket = s),
      (t.numberOfChannels = o),
      (t.sampleRate = c));
    const d = a.getUint8(28);
    ((t.codecInfo.vorbisInfo = {
      blocksizes: [1 << (d & 15), 1 << (d >> 4)],
      modeBlockflags: tl(s.data).modeBlockflags,
    }),
      un(n.data.subarray(7), this.metadataTags));
  }
  async readOpusMetadata(e, t) {
    const i = await this.findNextPacketStart(e);
    if (!i) return;
    const n = await this.readPacket(i.startPage, i.startSegmentIndex);
    if (!n) return;
    ((t.codecInfo.codec = "opus"), (t.description = e.data), (t.lastMetadataPacket = n));
    const s = Zc(e.data);
    ((t.numberOfChannels = s.outputChannelCount),
      (t.sampleRate = Rr),
      (t.codecInfo.opusInfo = { preSkip: s.preSkip }),
      un(n.data.subarray(8), this.metadataTags));
  }
  async readPacket(e, t) {
    v(t < e.lacingValues.length);
    let i = 0;
    for (let f = 0; f < t; f++) i += e.lacingValues[f];
    let n = e,
      s = i,
      a = t;
    const o = [];
    e: for (;;) {
      let f = this.reader.requestSlice(n.dataStartPos, n.dataSize);
      if ((D(f) && (f = await f), !f)) return null;
      const d = X(f, n.dataSize);
      for (;;) {
        if (a === n.lacingValues.length) {
          o.push(d.subarray(i, s));
          break;
        }
        const p = n.lacingValues[a];
        if (((s += p), p < 255)) {
          o.push(d.subarray(i, s));
          break e;
        }
        a++;
      }
      let h = n.headerStartPos + n.totalSize;
      for (;;) {
        let p = this.reader.requestSliceRange(h, Ct, li);
        if ((D(p) && (p = await p), !p)) return null;
        const g = Bi(p);
        if (!g) return null;
        if (((n = g), n.serialNumber === e.serialNumber)) break;
        h = n.headerStartPos + n.totalSize;
      }
      ((i = 0), (s = 0), (a = 0));
    }
    const c = o.reduce((f, d) => f + d.length, 0);
    if (c === 0) throw new Error("Invalid Ogg stream: empty packets are only allowed at the very end of a stream.");
    const u = new Uint8Array(c);
    let l = 0;
    for (let f = 0; f < o.length; f++) {
      const d = o[f];
      (u.set(d, l), (l += d.length));
    }
    return { data: u, endPage: n, endSegmentIndex: a };
  }
  async findNextPacketStart(e) {
    let t = e.endPage,
      i = e.endSegmentIndex + 1;
    if (i === t.lacingValues.length) {
      if (!!(t.headerType & 4)) return null;
      let a = t.headerStartPos + t.totalSize;
      for (;;) {
        let o = this.reader.requestSliceRange(a, Ct, li);
        if ((D(o) && (o = await o), !o)) return null;
        const c = Bi(o);
        if (!c) return null;
        if (c.serialNumber === t.serialNumber) {
          ((t = c), (i = 0));
          break;
        }
        a = c.headerStartPos + c.totalSize;
      }
    }
    return !!(t.headerType & 4) && i === t.lacingValues.length - 1 && t.lacingValues[i] === 0
      ? null
      : { startPage: t, startSegmentIndex: i };
  }
  async getMimeType() {
    await this.readMetadata();
    const e = await Promise.all(
      this.trackBackings.map((t) => t.getDecoderConfig().then((i) => (i == null ? void 0 : i.codec) ?? null)),
    );
    return ru({ codecStrings: e.filter(Boolean) });
  }
  async getTrackBackings() {
    return (await this.readMetadata(), this.trackBackings);
  }
  async getMetadataTags() {
    return (await this.readMetadata(), this.metadataTags);
  }
}
class lu {
  constructor(e, t) {
    ((this.bitstream = e),
      (this.demuxer = t),
      (this.encodedPacketToMetadata = new WeakMap()),
      (this.sequentialScanCache = []),
      (this.sequentialScanMutex = new br()),
      (this.firstTimestampInSamplesPromise = null));
    const i = e.codecInfo.codec;
    (v(i),
      i === "vorbis"
        ? (this.internalSampleRate = e.sampleRate)
        : i === "opus"
          ? (this.internalSampleRate = Rr)
          : (_t(i), v(!1)));
  }
  getType() {
    return "audio";
  }
  getNumber() {
    const e = this.demuxer.trackBackings.findIndex((t) => t.bitstream === this.bitstream);
    return (v(e !== -1), e + 1);
  }
  getNumberOfChannels() {
    return this.bitstream.numberOfChannels;
  }
  getSampleRate() {
    return this.bitstream.sampleRate;
  }
  getTimeResolution() {
    return this.bitstream.sampleRate;
  }
  isRelativeToUnixEpoch() {
    return !1;
  }
  getUnixTimeForTimestamp() {
    return null;
  }
  getPairingMask() {
    return 1n;
  }
  getBitrate() {
    return null;
  }
  getAverageBitrate() {
    return null;
  }
  async getDurationFromMetadata() {
    return null;
  }
  async getLiveRefreshInterval() {
    return null;
  }
  getCodec() {
    return this.bitstream.codecInfo.codec;
  }
  getInternalCodecId() {
    return null;
  }
  async getDecoderConfig() {
    return (
      v(this.bitstream.codecInfo.codec),
      {
        codec: this.bitstream.codecInfo.codec,
        numberOfChannels: this.bitstream.numberOfChannels,
        sampleRate: this.bitstream.sampleRate,
        description: this.bitstream.description ?? void 0,
      }
    );
  }
  getName() {
    return null;
  }
  getLanguageCode() {
    return Oe;
  }
  getDisposition() {
    return { ...bt, primary: !1 };
  }
  granulePositionToTimestampInSamples(e) {
    const t = this.bitstream.codecInfo.codec;
    if ((v(t), t === "vorbis")) return e;
    if (t === "opus") return (v(this.bitstream.codecInfo.opusInfo), e - this.bitstream.codecInfo.opusInfo.preSkip);
    (_t(t), v(!1));
  }
  createEncodedPacketFromOggPacket(e, t, i) {
    if (!e) return null;
    const { durationInSamples: n, vorbisBlockSize: s } = _s(e.data, this.bitstream.codecInfo, t.vorbisLastBlocksize),
      a = new _e(
        i.metadataOnly ? He : e.data,
        "key",
        t.timestampInSamples / this.internalSampleRate,
        n / this.internalSampleRate,
        e.endPage.headerStartPos + e.endSegmentIndex,
        e.data.byteLength,
      );
    return (
      this.encodedPacketToMetadata.set(a, {
        packet: e,
        timestampInSamples: t.timestampInSamples,
        durationInSamples: n,
        vorbisLastBlockSize: t.vorbisLastBlocksize,
        vorbisBlockSize: s,
      }),
      a
    );
  }
  getFirstTimestampInSamples() {
    return (
      this.firstTimestampInSamplesPromise ??
      (this.firstTimestampInSamplesPromise = (async () => {
        const e = this.granulePositionToTimestampInSamples(0);
        v(this.bitstream.lastMetadataPacket);
        let t = await this.demuxer.findNextPacketStart(this.bitstream.lastMetadataPacket);
        if (!t) return e;
        let i = null,
          n = 0,
          s = null,
          a = null;
        for (; t; ) {
          const l = await this.demuxer.readPacket(t.startPage, t.startSegmentIndex);
          if (!l || (i ?? (i = l.endPage), l.endPage.headerStartPos !== i.headerStartPos)) break;
          const { durationInSamples: f, vorbisBlockSize: d } = _s(l.data, this.bitstream.codecInfo, a);
          ((n += f), s ?? (s = f), (a = d), (t = await this.demuxer.findNextPacketStart(l)));
        }
        if (!i) return e;
        v(s !== null);
        const o = i.granulePosition - n;
        if (i.granulePosition !== -1 && !(i.headerType & 4)) return e + o;
        const c = this.bitstream.codecInfo.codec;
        v(c);
        let u;
        return (c === "vorbis" ? (u = -s) : c === "opus" ? (u = 0) : (_t(c), v(!1)), e + Math.max(o, u));
      })())
    );
  }
  async getFirstPacket(e) {
    v(this.bitstream.lastMetadataPacket);
    const t = await this.demuxer.findNextPacketStart(this.bitstream.lastMetadataPacket);
    if (!t) return null;
    const i = await this.getFirstTimestampInSamples(),
      n = await this.demuxer.readPacket(t.startPage, t.startSegmentIndex);
    return this.createEncodedPacketFromOggPacket(n, { timestampInSamples: i, vorbisLastBlocksize: null }, e);
  }
  async getNextPacket(e, t) {
    const i = this.encodedPacketToMetadata.get(e);
    if (!i) throw new Error("Packet was not created from this track.");
    const n = await this.demuxer.findNextPacketStart(i.packet);
    if (!n) return null;
    const s = i.timestampInSamples + i.durationInSamples,
      a = await this.demuxer.readPacket(n.startPage, n.startSegmentIndex);
    return this.createEncodedPacketFromOggPacket(
      a,
      { timestampInSamples: s, vorbisLastBlocksize: i.vorbisBlockSize },
      t,
    );
  }
  async getPacket(e, t) {
    if (this.demuxer.reader.fileSize === null) return this.getPacketSequential(e, t);
    const i = nt(e * this.internalSampleRate),
      n = await this.getFirstTimestampInSamples();
    if (i === n) return this.getFirstPacket(t);
    if (i < n) return null;
    v(this.bitstream.lastMetadataPacket);
    const s = await this.demuxer.findNextPacketStart(this.bitstream.lastMetadataPacket);
    if (!s) return null;
    let a = s.startPage,
      o = this.demuxer.reader.fileSize;
    const c = [a];
    e: for (; a.headerStartPos + a.totalSize < o; ) {
      const w = a.headerStartPos,
        P = Math.floor((w + o) / 2);
      let b = P;
      for (;;) {
        const x = Math.min(b + nu, o - Ct);
        let I = this.demuxer.reader.requestSlice(b, Math.max(x - b, 0));
        if ((D(I) && (I = await I), !I || !su(I, x, this.bitstream.serialNumber))) {
          if (o <= P + Ct) break e;
          o = P + Ct;
          continue e;
        }
        const T = I.filePos;
        let C = this.demuxer.reader.requestSliceRange(T, Ct, li);
        D(C) && (C = await C);
        const _ = C && Bi(C);
        if (!_ || _.serialNumber !== this.bitstream.serialNumber) {
          b = T + 4;
          continue;
        }
        if (_.granulePosition === -1) {
          b = _.headerStartPos + _.totalSize;
          continue;
        }
        this.granulePositionToTimestampInSamples(_.granulePosition) > i ||
        _.headerStartPos + _.totalSize > this.demuxer.reader.fileSize
          ? (o = _.headerStartPos)
          : ((a = _), c.push(_));
        continue e;
      }
    }
    let u = s.startPage;
    for (const w of c) {
      if (w.granulePosition === a.granulePosition) break;
      (!u || w.headerStartPos > u.headerStartPos) && (u = w);
    }
    let l = u;
    const f = [l];
    for (; !(l.serialNumber === this.bitstream.serialNumber && l.granulePosition === a.granulePosition); ) {
      const w = l.headerStartPos + l.totalSize;
      let P = this.demuxer.reader.requestSliceRange(w, Ct, li);
      D(P) && (P = await P);
      const b = P && Bi(P);
      if (!b) {
        ((l = a), f.push(a));
        break;
      }
      ((l = b), l.serialNumber === this.bitstream.serialNumber && f.push(l));
    }
    let d = null,
      h,
      p,
      g = l,
      m = 0;
    if (l.headerStartPos === s.startPage.headerStartPos) ((h = n), (p = !0), (d = 0));
    else {
      (v(l.granulePosition !== -1), (h = 0), (p = !1));
      for (let b = l.lacingValues.length - 1; b >= 0; b--)
        if (l.lacingValues[b] < 255) {
          d = b + 1;
          break;
        }
      if (d === null) throw new Error("Invalid page with granule position: no packets end on this page.");
      m = d - 1;
      const w = { data: He, endPage: g, endSegmentIndex: m },
        P = await this.demuxer.findNextPacketStart(w);
      if (P) {
        const b = Rs(f, l, d);
        v(b);
        const x = Bs(f, b.page, b.segmentIndex);
        x
          ? ((l = x.page), (d = x.segmentIndex))
          : ((l = P.startPage),
            (d = P.startSegmentIndex),
            (h = this.granulePositionToTimestampInSamples(g.granulePosition)),
            (p = !0));
      } else
        for (;;) {
          const b = Rs(f, l, d);
          if (!b) break;
          const x = Bs(f, b.page, b.segmentIndex);
          if (!x) break;
          if (((l = x.page), (d = x.segmentIndex), b.page.headerStartPos !== g.headerStartPos)) {
            ((g = b.page), (m = b.segmentIndex));
            break;
          }
        }
    }
    let k = null,
      S = null;
    for (; l !== null; ) {
      v(d !== null);
      const w = await this.demuxer.readPacket(l, d);
      if (!w) break;
      if (!(l.headerStartPos === s.startPage.headerStartPos && d < s.startSegmentIndex)) {
        let x = this.createEncodedPacketFromOggPacket(
          w,
          { timestampInSamples: h, vorbisLastBlocksize: (S == null ? void 0 : S.vorbisBlockSize) ?? null },
          t,
        );
        v(x);
        let I = this.encodedPacketToMetadata.get(x);
        if (
          (v(I),
          !p && w.endPage.headerStartPos === g.headerStartPos && w.endSegmentIndex === m
            ? ((h = this.granulePositionToTimestampInSamples(g.granulePosition)),
              (p = !0),
              (x = this.createEncodedPacketFromOggPacket(
                w,
                {
                  timestampInSamples: h - I.durationInSamples,
                  vorbisLastBlocksize: (S == null ? void 0 : S.vorbisBlockSize) ?? null,
                },
                t,
              )),
              v(x),
              (I = this.encodedPacketToMetadata.get(x)),
              v(I))
            : (h += I.durationInSamples),
          (k = x),
          (S = I),
          p && (h > i || I.timestampInSamples === i))
        )
          break;
      }
      const b = await this.demuxer.findNextPacketStart(w);
      if (!b) break;
      ((l = b.startPage), (d = b.startSegmentIndex));
    }
    return k;
  }
  async getPacketSequential(e, t) {
    const i = await this.sequentialScanMutex.acquire();
    try {
      const n = nt(e * this.internalSampleRate);
      e = n / this.internalSampleRate;
      const s = ne(this.sequentialScanCache, n, (c) => c.timestampInSamples);
      let a;
      if (s !== -1) {
        const c = this.sequentialScanCache[s];
        a = this.createEncodedPacketFromOggPacket(
          c.packet,
          { timestampInSamples: c.timestampInSamples, vorbisLastBlocksize: c.vorbisLastBlockSize },
          t,
        );
      } else if (((a = await this.getFirstPacket(t)), a && a.timestamp > e)) return null;
      let o = 0;
      for (; a && a.timestamp < e; ) {
        const c = await this.getNextPacket(a, t);
        if (!c || c.timestamp > e) break;
        if (((a = c), o++, o === 100)) {
          o = 0;
          const u = this.encodedPacketToMetadata.get(a);
          (v(u),
            this.sequentialScanCache.length > 0 &&
              v(ve(this.sequentialScanCache).timestampInSamples <= u.timestampInSamples),
            this.sequentialScanCache.push(u));
        }
      }
      return a;
    } finally {
      i();
    }
  }
  getKeyPacket(e, t) {
    return this.getPacket(e, t);
  }
  getNextKeyPacket(e, t) {
    return this.getNextPacket(e, t);
  }
}
const Bs = (r, e, t) => {
    let i = e,
      n = t;
    e: for (;;) {
      for (n--, n; n >= 0; n--)
        if (i.lacingValues[n] < 255) {
          n++;
          break e;
        }
      if ((v(n === -1), !(i.headerType & 1))) {
        n = 0;
        break;
      }
      const a = xa(r, (o) => o.headerStartPos < i.headerStartPos);
      if (!a) return null;
      ((i = a), (n = i.lacingValues.length));
    }
    if ((v(n !== -1), n === i.lacingValues.length)) {
      const s = r[r.indexOf(i) + 1];
      (v(s), (i = s), (n = 0));
    }
    return { page: i, segmentIndex: n };
  },
  Rs = (r, e, t) => {
    if (t > 0) return { page: e, segmentIndex: t - 1 };
    const i = xa(r, (n) => n.headerStartPos < e.headerStartPos);
    return i ? { page: i, segmentIndex: i.lacingValues.length - 1 } : null;
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ var De;
(function (r) {
  ((r[(r.PCM = 1)] = "PCM"),
    (r[(r.IEEE_FLOAT = 3)] = "IEEE_FLOAT"),
    (r[(r.ALAW = 6)] = "ALAW"),
    (r[(r.MULAW = 7)] = "MULAW"),
    (r[(r.EXTENSIBLE = 65534)] = "EXTENSIBLE"));
})(De || (De = {}));
class uu extends St {
  constructor(e) {
    (super(e),
      (this.metadataPromise = null),
      (this.dataStart = -1),
      (this.dataSize = -1),
      (this.dataSizeCapped = !1),
      (this.dataSizeIsPlaceholder = !1),
      (this.audioInfo = null),
      (this.trackBackings = []),
      (this.metadataTags = {}),
      (this.reader = e._reader));
  }
  async readMetadata() {
    return (
      this.metadataPromise ??
      (this.metadataPromise = (async () => {
        let e = this.reader.requestSlice(0, 12);
        (D(e) && (e = await e), v(e));
        const t = he(e, 4),
          i = t !== "RIFX",
          n = t === "RF64",
          s = vt(e, i);
        let a = !n && s === 0,
          o = n || a || s === 4294967295 ? this.reader.fileSize : Math.min(s + 8, this.reader.fileSize ?? 1 / 0);
        if (he(e, 4) !== "WAVE") throw new Error("Invalid WAVE file - wrong format");
        let u = 0,
          l = null,
          f = e.filePos;
        for (; o === null || f < o; ) {
          let h = this.reader.requestSlice(f, 8);
          if ((D(h) && (h = await h), !h)) break;
          const p = he(h, 4);
          let g = vt(h, i);
          const m = h.filePos;
          if (n && u === 0 && p !== "ds64") throw new Error('Invalid RF64 file: First chunk must be "ds64".');
          if (p === "fmt ") await this.parseFmtChunk(m, g, i);
          else if (p === "data") {
            if (
              (l ?? (l = g),
              ((a && l === 0) || (!n && l === 4294967295)) && ((l = Number.MAX_SAFE_INTEGER), (g = l)),
              (this.dataSizeIsPlaceholder = l === Number.MAX_SAFE_INTEGER),
              n && (g = l),
              (this.dataStart = h.filePos),
              (this.dataSize = Math.max(Math.min(l, (o ?? 1 / 0) - this.dataStart), 0)),
              this.reader.fileSize === null)
            )
              break;
          } else if (p === "ds64") {
            let k = this.reader.requestSlice(m, g);
            if ((D(k) && (k = await k), !k)) break;
            if (g < 16) throw new Error('Invalid RF64 file: "ds64" chunk is too small.');
            const S = Math.min(la(k, i), Number.MAX_SAFE_INTEGER);
            ((l = Math.min(la(k, i), Number.MAX_SAFE_INTEGER)),
              (a = S === 0),
              (o = a ? this.reader.fileSize : Math.min(S + 8, this.reader.fileSize ?? 1 / 0)));
          } else
            p === "LIST"
              ? await this.parseListChunk(m, g, i)
              : (p === "ID3 " || p === "id3 ") && (await this.parseId3Chunk(m, g));
          ((f = m + g + (g & 1)), u++);
        }
        if (!this.audioInfo) throw new Error('Invalid WAVE file - missing "fmt " chunk');
        if (this.dataStart === -1) throw new Error('Invalid WAVE file - missing "data" chunk');
        const d = this.audioInfo.blockSizeInBytes;
        ((this.dataSize = Math.floor(this.dataSize / d) * d),
          this.maybeCapDataSize(),
          this.trackBackings.push(new du(this)));
      })())
    );
  }
  async parseFmtChunk(e, t, i) {
    let n = this.reader.requestSlice(e, t);
    if ((D(n) && (n = await n), !n)) return;
    if (t < 14) throw new Error('Invalid WAVE file - "fmt " chunk is too small');
    let s = Qi(n, i);
    const a = Qi(n, i),
      o = vt(n, i);
    if ((n.skip(6), a === 0 || o === 0))
      throw new Error("Invalid WAVE file - channel count and sample rate must be positive");
    let c;
    if ((t < 16 ? (c = 8) : (c = Qi(n, i)), t >= 18 && s !== 357)) {
      const l = Qi(n, i),
        f = t - 18;
      if (Math.min(f, l) >= 22 && s === De.EXTENSIBLE) {
        n.skip(6);
        const h = X(n, 16);
        s = h[0] | (h[1] << 8);
      }
    }
    if (
      ((s === De.MULAW || s === De.ALAW) && (c = 8),
      s !== De.PCM && s !== De.IEEE_FLOAT && s !== De.ALAW && s !== De.MULAW)
    )
      throw new Error(
        `Unsupported WAVE codec (format tag ${s}). Only integer/float PCM, A-law, and μ-law are supported.`,
      );
    if (s === De.PCM && ![8, 16, 24, 32].includes(c))
      throw new Error(`Unsupported WAVE PCM bit depth (${c}). Only 8, 16, 24, and 32 bits are supported.`);
    if (s === De.IEEE_FLOAT && ![32, 64].includes(c))
      throw new Error(`Unsupported WAVE float bit depth (${c}). Only 32 and 64 bits are supported.`);
    const u = Math.ceil(c / 8);
    this.audioInfo = { format: s, numberOfChannels: a, sampleRate: o, sampleSizeInBytes: u, blockSizeInBytes: a * u };
  }
  async parseListChunk(e, t, i) {
    var o, c, u, l, f, d, h, p, g, m, k;
    if (t < 4) return;
    let n = this.reader.requestSlice(e, t);
    if ((D(n) && (n = await n), !n)) return;
    const s = he(n, 4);
    if (s !== "INFO" && s !== "INF0") return;
    let a = n.filePos;
    for (; a <= e + t - 8; ) {
      n.filePos = a;
      const S = he(n, 4),
        w = vt(n, i);
      if (w > n.remainingLength) break;
      const P = X(n, w),
        b = P.indexOf(0),
        x = P.subarray(0, b === -1 ? P.length : b);
      let I;
      try {
        I = cc.decode(x);
      } catch {
        I = "";
        for (const T of x) I += String.fromCharCode(T);
      }
      switch (((o = this.metadataTags).raw ?? (o.raw = {}), (this.metadataTags.raw[S] = I), S)) {
        case "INAM":
        case "TITL":
          (c = this.metadataTags).title ?? (c.title = I);
          break;
        case "TIT3":
          (u = this.metadataTags).description ?? (u.description = I);
          break;
        case "IART":
          (l = this.metadataTags).artist ?? (l.artist = I);
          break;
        case "IPRD":
          (f = this.metadataTags).album ?? (f.album = I);
          break;
        case "IPRT":
        case "ITRK":
        case "TRCK":
          {
            const T = I.split("/"),
              C = Number.parseInt(T[0], 10),
              _ = T[1] && Number.parseInt(T[1], 10);
            (Number.isInteger(C) && C > 0 && ((d = this.metadataTags).trackNumber ?? (d.trackNumber = C)),
              _ && Number.isInteger(_) && _ > 0 && ((h = this.metadataTags).tracksTotal ?? (h.tracksTotal = _)));
          }
          break;
        case "ICRD":
          {
            const T = fi(I);
            T && ((p = this.metadataTags).date ?? (p.date = T));
          }
          break;
        case "YEAR":
          {
            const T = Number.parseInt(I, 10),
              C = cr(T);
            T > 0 && !Number.isNaN(C.getTime()) && ((g = this.metadataTags).date ?? (g.date = C));
          }
          break;
        case "IGNR":
        case "GENR":
          (m = this.metadataTags).genre ?? (m.genre = I);
          break;
        case "ICMT":
        case "CMNT":
        case "COMM":
          (k = this.metadataTags).comment ?? (k.comment = I);
          break;
      }
      a += 8 + w + (w & 1);
    }
  }
  async parseId3Chunk(e, t) {
    if (t < kt) return;
    let i = this.reader.requestSlice(e, t);
    if ((D(i) && (i = await i), !i)) return;
    const n = Li(i);
    if (n) {
      const s = t - kt;
      if (((n.size = Math.min(n.size, s)), n.size > 0)) {
        const a = i.slice(e + kt, n.size);
        _r(a, n, this.metadataTags);
      }
    }
  }
  getCodec() {
    if ((v(this.audioInfo), this.audioInfo.format === De.MULAW)) return "ulaw";
    if (this.audioInfo.format === De.ALAW) return "alaw";
    if (this.audioInfo.format === De.PCM) {
      if (this.audioInfo.sampleSizeInBytes === 1) return "pcm-u8";
      if (this.audioInfo.sampleSizeInBytes === 2) return "pcm-s16";
      if (this.audioInfo.sampleSizeInBytes === 3) return "pcm-s24";
      if (this.audioInfo.sampleSizeInBytes === 4) return "pcm-s32";
    }
    if (this.audioInfo.format === De.IEEE_FLOAT) {
      if (this.audioInfo.sampleSizeInBytes === 4) return "pcm-f32";
      if (this.audioInfo.sampleSizeInBytes === 8) return "pcm-f64";
    }
    v(!1);
  }
  maybeCapDataSize() {
    if ((v(this.audioInfo), this.dataSizeCapped)) return;
    const e = this.reader.fileSize;
    e !== null &&
      ((this.dataSize = Math.min(this.dataSize, er(e - this.dataStart, this.audioInfo.blockSizeInBytes))),
      (this.dataSizeCapped = !0));
  }
  async getMimeType() {
    return "audio/wav";
  }
  async getTrackBackings() {
    return (await this.readMetadata(), this.trackBackings);
  }
  async getMetadataTags() {
    return (await this.readMetadata(), this.metadataTags);
  }
}
const Yt = 2048;
class du {
  constructor(e) {
    this.demuxer = e;
  }
  getType() {
    return "audio";
  }
  getNumber() {
    return 1;
  }
  getCodec() {
    return this.demuxer.getCodec();
  }
  getInternalCodecId() {
    return (v(this.demuxer.audioInfo), this.demuxer.audioInfo.format);
  }
  async getDecoderConfig() {
    const e = this.demuxer.getCodec();
    return e
      ? (v(this.demuxer.audioInfo),
        {
          codec: e,
          numberOfChannels: this.demuxer.audioInfo.numberOfChannels,
          sampleRate: this.demuxer.audioInfo.sampleRate,
        })
      : null;
  }
  getNumberOfChannels() {
    return (v(this.demuxer.audioInfo), this.demuxer.audioInfo.numberOfChannels);
  }
  getSampleRate() {
    return (v(this.demuxer.audioInfo), this.demuxer.audioInfo.sampleRate);
  }
  getTimeResolution() {
    return (v(this.demuxer.audioInfo), this.demuxer.audioInfo.sampleRate);
  }
  isRelativeToUnixEpoch() {
    return !1;
  }
  getUnixTimeForTimestamp() {
    return null;
  }
  getPairingMask() {
    return 1n;
  }
  getBitrate() {
    return null;
  }
  getAverageBitrate() {
    return null;
  }
  async getDurationFromMetadata() {
    return (
      v(this.demuxer.dataSize !== -1),
      this.demuxer.maybeCapDataSize(),
      this.demuxer.dataSizeIsPlaceholder && !this.demuxer.dataSizeCapped
        ? null
        : this.demuxer.dataSize / this.demuxer.audioInfo.blockSizeInBytes / this.demuxer.audioInfo.sampleRate
    );
  }
  async getLiveRefreshInterval() {
    return null;
  }
  getName() {
    return null;
  }
  getLanguageCode() {
    return Oe;
  }
  getDisposition() {
    return { ...bt };
  }
  async getPacketAtIndex(e, t) {
    (v(e >= 0), v(this.demuxer.audioInfo));
    const i = this.demuxer.audioInfo.blockSizeInBytes;
    this.demuxer.maybeCapDataSize();
    const n = this.demuxer.reader.fileSize,
      s = e * Yt * i;
    if (s >= this.demuxer.dataSize) return null;
    const a = Math.min(Yt * i, this.demuxer.dataSize - s);
    if (n === null) {
      let l = this.demuxer.reader.requestSlice(this.demuxer.dataStart + s, a);
      if ((D(l) && (l = await l), !l)) return (v(this.demuxer.reader.fileSize !== null), this.getPacketAtIndex(e, t));
    }
    let o;
    if (t.metadataOnly) o = He;
    else {
      let l = this.demuxer.reader.requestSlice(this.demuxer.dataStart + s, a);
      (D(l) && (l = await l), v(l), (o = X(l, a)));
    }
    const c = (e * Yt) / this.demuxer.audioInfo.sampleRate,
      u = a / i / this.demuxer.audioInfo.sampleRate;
    return new _e(o, "key", c, u, e, a);
  }
  getFirstPacket(e) {
    return this.getPacketAtIndex(0, e);
  }
  async getPacket(e, t) {
    v(this.demuxer.audioInfo);
    const i = Math.floor(
      Math.min(
        nt(e * this.demuxer.audioInfo.sampleRate) / Yt,
        (this.demuxer.dataSize - 1) / (Yt * this.demuxer.audioInfo.blockSizeInBytes),
      ),
    );
    if (i < 0) return null;
    const n = await this.getPacketAtIndex(i, t);
    return n || this.getPacket(e, t);
  }
  getNextPacket(e, t) {
    v(this.demuxer.audioInfo);
    const i = Math.round((e.timestamp * this.demuxer.audioInfo.sampleRate) / Yt);
    return this.getPacketAtIndex(i + 1, t);
  }
  getKeyPacket(e, t) {
    return this.getPacket(e, t);
  }
  getNextKeyPacket(e, t) {
    return this.getNextPacket(e, t);
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const qt = 7,
  Bt = 9,
  kn = async (r, e, t, i) => {
    const n = (a, o) =>
      a.objectType === o.objectType &&
      a.samplingFrequencyIndex === o.samplingFrequencyIndex &&
      a.channelConfiguration === o.channelConfiguration;
    let s = r.requestSliceRange(e, qt, t + Bt);
    if ((D(s) && (s = await s), !s)) return null;
    for (let a = e; a < Math.min(e + t, s.end); a++) {
      if (((s.filePos = a), j(s) !== 255)) continue;
      s.filePos = a;
      const o = zi(s);
      if (!o || (i && !n(o, i))) continue;
      const c = a + o.frameLength;
      if (c === r.fileSize) return o;
      let u = r.requestSliceRange(c, qt, Bt);
      D(u) && (u = await u);
      const l = u && zi(u);
      if (l && n(o, l)) return o;
    }
    return null;
  },
  zi = (r) => {
    const e = r.filePos;
    if (r.remainingLength < qt) return null;
    const t = X(r, qt),
      i = new ie(t);
    if (i.readBits(12) !== 4095 || (i.skipBits(1), i.readBits(2) !== 0)) return null;
    const a = i.readBits(1),
      o = i.readBits(2) + 1,
      c = i.readBits(4);
    if (c >= Rt.length) return null;
    i.skipBits(1);
    const u = i.readBits(3);
    (i.skipBits(1), i.skipBits(1), i.skipBits(1), i.skipBits(1));
    const l = i.readBits(13);
    i.skipBits(11);
    const f = i.readBits(2) + 1;
    if (f !== 1) return null;
    let d = null;
    if (a === 0) {
      if (r.remainingLength < 2) return null;
      d = Se(r);
    }
    return l < r.filePos - e
      ? null
      : {
          objectType: o,
          samplingFrequencyIndex: c,
          channelConfiguration: u,
          frameLength: l,
          numberOfAacFrames: f,
          crcCheck: d,
          startPos: e,
        };
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const yn = 1024;
class fu extends St {
  constructor(e) {
    (super(e),
      (this.metadataPromise = null),
      (this.firstFrameHeader = null),
      (this.numberOfChannels = null),
      (this.loadedSamples = []),
      (this.metadataTags = null),
      (this.trackBackings = []),
      (this.readingMutex = new br()),
      (this.lastSampleLoaded = !1),
      (this.lastLoadedPos = 0),
      (this.nextTimestampInSamples = 0),
      (this.reader = e._reader));
  }
  async readMetadata() {
    return (
      this.metadataPromise ??
      (this.metadataPromise = (async () => {
        for (; !this.firstFrameHeader && !this.lastSampleLoaded; ) await this.advanceReader();
        const e = this.firstFrameHeader;
        if ((v(e), e.channelConfiguration === 0)) {
          const t = e.crcCheck === null ? qt : Bt;
          let i = this.reader.requestSlice(e.startPos + t, e.frameLength - t);
          if ((D(i) && (i = await i), !i)) throw new Error("Invalid ADTS file: the first frame is cut off.");
          const n = _a(X(i, e.frameLength - t));
          if (!n)
            throw new Error(
              "Invalid ADTS file: frames with channel configuration 0 must begin with a program config element.",
            );
          this.numberOfChannels = _n(n.programConfigElement);
        } else this.numberOfChannels = Tr[e.channelConfiguration];
        this.trackBackings = [new hu(this)];
      })())
    );
  }
  async advanceReader() {
    let e;
    if (this.lastLoadedPos === 0) {
      const n = await Vt(this.reader, 0);
      e = await kn(this.reader, n, 4096, null);
    } else {
      let n = this.reader.requestSliceRange(this.lastLoadedPos, qt, Bt);
      if ((D(n) && (n = await n), (e = n && zi(n)), !e)) {
        v(this.firstFrameHeader);
        const s = await Vt(this.reader, this.lastLoadedPos);
        e = await kn(this.reader, s, 2 ** 16, this.firstFrameHeader);
      }
    }
    if (!e) {
      this.lastSampleLoaded = !0;
      return;
    }
    if (this.reader.fileSize !== null && e.startPos + e.frameLength > this.reader.fileSize) {
      this.lastSampleLoaded = !0;
      return;
    }
    this.firstFrameHeader ?? (this.firstFrameHeader = e);
    const t = Rt[this.firstFrameHeader.samplingFrequencyIndex];
    if ((v(t !== void 0), e.samplingFrequencyIndex !== this.firstFrameHeader.samplingFrequencyIndex)) {
      ($._warn(
        `The sample rate changes mid-stream (from ${t} Hz to ${Rt[e.samplingFrequencyIndex]} Hz), which isn't properly supported or handled by Mediabunny.`,
      ),
        (this.lastSampleLoaded = !0));
      return;
    }
    const i = {
      timestamp: this.nextTimestampInSamples / t,
      duration: yn / t,
      dataStart: e.startPos,
      dataSize: e.frameLength,
    };
    (this.loadedSamples.push(i),
      (this.nextTimestampInSamples += yn),
      (this.lastLoadedPos = e.startPos + e.frameLength));
  }
  async getMimeType() {
    return "audio/aac";
  }
  async getTrackBackings() {
    return (await this.readMetadata(), this.trackBackings);
  }
  async getMetadataTags() {
    const e = await this.readingMutex.acquire();
    try {
      if ((await this.readMetadata(), this.metadataTags)) return this.metadataTags;
      this.metadataTags = {};
      let t = 0;
      for (;;) {
        let i = this.reader.requestSlice(t, kt);
        if ((D(i) && (i = await i), !i)) break;
        const n = Li(i);
        if (!n) break;
        let s = this.reader.requestSlice(i.filePos, n.size);
        if ((D(s) && (s = await s), !s)) break;
        (_r(s, n, this.metadataTags), (t = i.filePos + n.size));
      }
      return this.metadataTags;
    } finally {
      e();
    }
  }
}
class hu {
  constructor(e) {
    this.demuxer = e;
  }
  getType() {
    return "audio";
  }
  getNumber() {
    return 1;
  }
  getTimeResolution() {
    return this.getSampleRate();
  }
  isRelativeToUnixEpoch() {
    return !1;
  }
  getUnixTimeForTimestamp() {
    return null;
  }
  getPairingMask() {
    return 1n;
  }
  getBitrate() {
    return null;
  }
  getAverageBitrate() {
    return null;
  }
  async getDurationFromMetadata() {
    return null;
  }
  async getLiveRefreshInterval() {
    return null;
  }
  getName() {
    return null;
  }
  getLanguageCode() {
    return Oe;
  }
  getCodec() {
    return "aac";
  }
  getInternalCodecId() {
    return (v(this.demuxer.firstFrameHeader), this.demuxer.firstFrameHeader.objectType);
  }
  getNumberOfChannels() {
    return (v(this.demuxer.numberOfChannels !== null), this.demuxer.numberOfChannels);
  }
  getSampleRate() {
    v(this.demuxer.firstFrameHeader);
    const e = Rt[this.demuxer.firstFrameHeader.samplingFrequencyIndex];
    return (v(e !== void 0), e);
  }
  getDisposition() {
    return { ...bt };
  }
  async getDecoderConfig() {
    return (
      v(this.demuxer.firstFrameHeader),
      {
        codec: `mp4a.40.${this.demuxer.firstFrameHeader.objectType}`,
        numberOfChannels: this.getNumberOfChannels(),
        sampleRate: this.getSampleRate(),
      }
    );
  }
  async getPacketAtIndex(e, t) {
    if (e === -1) return null;
    const i = this.demuxer.loadedSamples[e];
    if (!i) return null;
    const n = this.demuxer.reader.fileSize;
    if (n !== null && i.dataStart + i.dataSize > n) return null;
    let s;
    if (t.metadataOnly) s = He;
    else {
      let a = this.demuxer.reader.requestSlice(i.dataStart, i.dataSize);
      if ((D(a) && (a = await a), !a)) return null;
      s = X(a, i.dataSize);
    }
    return new _e(s, "key", i.timestamp, i.duration, e, i.dataSize);
  }
  getFirstPacket(e) {
    return this.getPacketAtIndex(0, e);
  }
  async getNextPacket(e, t) {
    const i = await this.demuxer.readingMutex.acquire();
    try {
      const n = Ui(this.demuxer.loadedSamples, e.timestamp, (a) => a.timestamp);
      if (n === -1) throw new Error("Packet was not created from this track.");
      const s = n + 1;
      for (; s >= this.demuxer.loadedSamples.length && !this.demuxer.lastSampleLoaded; )
        await this.demuxer.advanceReader();
      return this.getPacketAtIndex(s, t);
    } finally {
      i();
    }
  }
  async getPacket(e, t) {
    const i = await this.demuxer.readingMutex.acquire();
    try {
      const n = this.getSampleRate(),
        s = nt(e * n) / n;
      for (;;) {
        const a = ne(this.demuxer.loadedSamples, s, (o) => o.timestamp);
        if (a === -1 && this.demuxer.loadedSamples.length > 0) return null;
        if (this.demuxer.lastSampleLoaded) return this.getPacketAtIndex(a, t);
        if (a >= 0 && a + 1 < this.demuxer.loadedSamples.length) return this.getPacketAtIndex(a, t);
        await this.demuxer.advanceReader();
      }
    } finally {
      i();
    }
  }
  getKeyPacket(e, t) {
    return this.getPacket(e, t);
  }
  getNextKeyPacket(e, t) {
    return this.getNextPacket(e, t);
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const mu = (r) =>
    r === 0
      ? null
      : r === 1
        ? 192
        : r >= 2 && r <= 5
          ? 144 * 2 ** r
          : r === 6
            ? "uncommon-u8"
            : r === 7
              ? "uncommon-u16"
              : r >= 8 && r <= 15
                ? 2 ** r
                : null,
  pu = (r, e) => {
    switch (r) {
      case 0:
        return e;
      case 1:
        return 88200;
      case 2:
        return 176400;
      case 3:
        return 192e3;
      case 4:
        return 8e3;
      case 5:
        return 16e3;
      case 6:
        return 22050;
      case 7:
        return 24e3;
      case 8:
        return 32e3;
      case 9:
        return 44100;
      case 10:
        return 48e3;
      case 11:
        return 96e3;
      case 12:
        return "uncommon-u8";
      case 13:
        return "uncommon-u16";
      case 14:
        return "uncommon-u16-10";
      default:
        return null;
    }
  },
  gu = (r) => {
    let e = 0;
    const t = new ie(X(r, 1));
    for (; t.readBits(1) === 1; ) e++;
    if (e === 0) return t.readBits(7);
    const i = [],
      n = e - 1,
      s = new ie(X(r, n)),
      a = 8 - e - 1;
    for (let c = 0; c < a; c++) i.unshift(t.readBits(1));
    for (let c = 0; c < n; c++)
      for (let u = 0; u < 8; u++) {
        const l = s.readBits(1);
        u < 2 || i.unshift(l);
      }
    return i.reduce((c, u, l) => c + u * 2 ** l, 0);
  },
  ku = (r, e) => {
    if (e === "uncommon-u16") return Se(r) + 1;
    if (e === "uncommon-u8") return j(r) + 1;
    if (typeof e == "number") return e;
    (_t(e), v(!1));
  },
  yu = (r, e) =>
    e === "uncommon-u16"
      ? Se(r)
      : e === "uncommon-u16-10"
        ? Se(r) * 10
        : e === "uncommon-u8"
          ? 1e3 * j(r)
          : typeof e == "number"
            ? e
            : null,
  bu = (r) => {
    let t = 0;
    for (const i of r) {
      t ^= i;
      for (let n = 0; n < 8; n++) ((t & 128) !== 0 ? (t = (t << 1) ^ 7) : (t <<= 1), (t &= 255));
    }
    return t;
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ class Su extends St {
  constructor(e) {
    (super(e),
      (this.loadedSamples = []),
      (this.metadataPromise = null),
      (this.trackBacking = null),
      (this.metadataTags = {}),
      (this.audioInfo = null),
      (this.lastLoadedPos = null),
      (this.blockingBit = null),
      (this.readingMutex = new br()),
      (this.lastSampleLoaded = !1),
      (this.reader = e._reader));
  }
  async getMetadataTags() {
    return (await this.readMetadata(), this.metadataTags);
  }
  async getTrackBackings() {
    return (await this.readMetadata(), v(this.trackBacking), [this.trackBacking]);
  }
  async getMimeType() {
    return "audio/flac";
  }
  async readMetadata() {
    return (
      this.metadataPromise ??
      (this.metadataPromise = (async () => {
        var t;
        let e = 0;
        for (;;) {
          let i = this.reader.requestSlice(e, kt);
          if ((D(i) && (i = await i), !i)) break;
          const n = Li(i);
          if (!n) break;
          let s = this.reader.requestSlice(i.filePos, n.size);
          (D(s) && (s = await s), v(s), _r(s, n, this.metadataTags), (e = i.filePos + n.size));
        }
        for (e += 4; this.reader.fileSize === null || e < this.reader.fileSize; ) {
          let i = this.reader.requestSlice(e, 4);
          if ((D(i) && (i = await i), (e += 4), i === null))
            throw new Error(`Metadata block at position ${e} is too small! Corrupted file.`);
          v(i);
          const n = j(i),
            s = ct(i),
            a = (n & 128) !== 0;
          switch (n & 127) {
            case ci.STREAMINFO: {
              if (s < 34) throw new Error(`StreamInfo block at position ${e} is too small! Corrupted file.`);
              let c = this.reader.requestSlice(e, s);
              if ((D(c) && (c = await c), c === null))
                throw new Error(`StreamInfo block at position ${e} is too small! Corrupted file.`);
              const u = X(c, 34),
                l = new ie(u),
                f = l.readBits(16),
                d = l.readBits(16),
                h = l.readBits(24),
                p = l.readBits(24),
                g = l.readBits(20);
              if (g === 0) throw new Error("Invalid StreamInfo block: sample rate is 0. Corrupted file.");
              const m = l.readBits(3) + 1;
              l.readBits(5);
              const k = l.readBits(36);
              l.skipBits(128);
              const S = new Uint8Array(42);
              (S.set(new Uint8Array([102, 76, 97, 67]), 0),
                S.set(new Uint8Array([128, 0, 0, 34]), 4),
                S.set(u, 8),
                (this.audioInfo = {
                  numberOfChannels: m,
                  sampleRate: g,
                  totalSamples: k,
                  minimumBlockSize: f,
                  maximumBlockSize: d,
                  minimumFrameSize: h,
                  maximumFrameSize: p,
                  description: S,
                }),
                (this.trackBacking = new wu(this)));
              break;
            }
            case ci.VORBIS_COMMENT: {
              let c = this.reader.requestSlice(e, s);
              if ((D(c) && (c = await c), !c))
                throw new Error(`Vorbis comment block at position ${e} exceeds the file. Corrupted file.`);
              un(X(c, s), this.metadataTags);
              break;
            }
            case ci.PICTURE: {
              let c = this.reader.requestSlice(e, s);
              if ((D(c) && (c = await c), !c))
                throw new Error(`Picture block at position ${e} exceeds the file. Corrupted file.`);
              try {
                const u = U(c),
                  l = U(c),
                  f = Be.decode(X(c, l)),
                  d = U(c),
                  h = Be.decode(X(c, d));
                c.skip(16);
                const p = U(c),
                  g = X(c, p);
                ((t = this.metadataTags).images ?? (t.images = []),
                  this.metadataTags.images.push({
                    data: g,
                    mimeType: f,
                    kind: u === 3 ? "coverFront" : u === 4 ? "coverBack" : "unknown",
                    description: h,
                  }));
              } catch {}
              break;
            }
          }
          if (((e += s), a)) break;
        }
        if (((this.lastLoadedPos = e), !this.audioInfo))
          throw new Error("Missing STREAMINFO metadata block! Corrupted FLAC file.");
      })())
    );
  }
  async readNextFlacFrame(e) {
    v(this.audioInfo);
    const t = 6,
      i = 16,
      n = 10,
      s = this.audioInfo.maximumBlockSize * this.audioInfo.numberOfChannels * 4 + i + 2,
      a = this.audioInfo.minimumFrameSize || n,
      c = (this.audioInfo.maximumFrameSize || s) + i,
      u = await this.reader.requestSliceRange(e, t, c);
    if (!u) return null;
    const l = this.readFlacFrameHeader(u);
    if (!l) return null;
    for (u.filePos = e + a; ; ) {
      if (u.filePos > u.end - t)
        return { num: l.num, blockSize: l.blockSize, sampleRate: l.sampleRate, size: u.end - e, isLastFrame: !0 };
      if (j(u) === 255) {
        const d = u.filePos,
          h = j(u),
          p = this.blockingBit === 1 ? 249 : 248;
        if (h !== p) {
          u.filePos = d;
          continue;
        }
        u.skip(-2);
        const g = u.filePos - e,
          m = this.readFlacFrameHeader(u);
        if (!m) {
          u.filePos = d;
          continue;
        }
        if (this.blockingBit === 0) {
          if (m.num - l.num !== 1) {
            u.filePos = d;
            continue;
          }
        } else if (m.num - l.num !== l.blockSize) {
          u.filePos = d;
          continue;
        }
        return { num: l.num, blockSize: l.blockSize, sampleRate: l.sampleRate, size: g, isLastFrame: !1 };
      }
    }
  }
  readFlacFrameHeader(e) {
    const t = e.filePos,
      i = X(e, 4),
      n = new ie(i);
    if (n.readBits(15) !== 32764) return null;
    const a = n.readBits(1);
    if (this.blockingBit !== null && a !== this.blockingBit) return null;
    const o = mu(n.readBits(4));
    if (!o) return null;
    v(this.audioInfo);
    const c = pu(n.readBits(4), this.audioInfo.sampleRate);
    if (!c || (n.readBits(4), n.readBits(3), n.readBits(1) !== 0)) return null;
    const l = j(e);
    e.skip(-1);
    const d =
      4 +
      Math.max(Math.clz32(~l << 24), 1) +
      (o === "uncommon-u16" ? 2 : o === "uncommon-u8" ? 1 : 0) +
      (c === "uncommon-u8" ? 1 : typeof c == "number" ? 0 : 2) +
      1;
    if (t + d > e.end) return null;
    const h = gu(e),
      p = ku(e, o),
      g = yu(e, c);
    if (g === null || g !== this.audioInfo.sampleRate) return null;
    const m = e.filePos - t,
      k = j(e);
    (e.skip(-m), e.skip(-1));
    const S = bu(X(e, m));
    return k !== S ? null : ((this.blockingBit = a), { num: h, blockSize: p, sampleRate: g });
  }
  async advanceReader() {
    (await this.readMetadata(), v(this.lastLoadedPos !== null), v(this.audioInfo));
    const e = this.lastLoadedPos,
      t = await this.readNextFlacFrame(e);
    if (!t) {
      this.lastSampleLoaded = !0;
      return;
    }
    const i = this.loadedSamples[this.loadedSamples.length - 1],
      s = { blockOffset: i ? i.blockOffset + i.blockSize : 0, blockSize: t.blockSize, byteOffset: e, byteSize: t.size };
    if (((this.lastLoadedPos = this.lastLoadedPos + t.size), this.loadedSamples.push(s), t.isLastFrame)) {
      this.lastSampleLoaded = !0;
      return;
    }
  }
}
class wu {
  constructor(e) {
    this.demuxer = e;
  }
  getType() {
    return "audio";
  }
  getNumber() {
    return 1;
  }
  getCodec() {
    return "flac";
  }
  getInternalCodecId() {
    return null;
  }
  getNumberOfChannels() {
    return (v(this.demuxer.audioInfo), this.demuxer.audioInfo.numberOfChannels);
  }
  getSampleRate() {
    return (v(this.demuxer.audioInfo), this.demuxer.audioInfo.sampleRate);
  }
  getName() {
    return null;
  }
  getLanguageCode() {
    return Oe;
  }
  getTimeResolution() {
    return (v(this.demuxer.audioInfo), this.demuxer.audioInfo.sampleRate);
  }
  isRelativeToUnixEpoch() {
    return !1;
  }
  getUnixTimeForTimestamp() {
    return null;
  }
  getPairingMask() {
    return 1n;
  }
  getBitrate() {
    return null;
  }
  getAverageBitrate() {
    return null;
  }
  async getDurationFromMetadata() {
    return (
      v(this.demuxer.audioInfo),
      this.demuxer.audioInfo.totalSamples === 0
        ? null
        : this.demuxer.audioInfo.totalSamples / this.demuxer.audioInfo.sampleRate
    );
  }
  async getLiveRefreshInterval() {
    return null;
  }
  getDisposition() {
    return { ...bt };
  }
  async getDecoderConfig() {
    return (
      v(this.demuxer.audioInfo),
      {
        codec: "flac",
        numberOfChannels: this.demuxer.audioInfo.numberOfChannels,
        sampleRate: this.demuxer.audioInfo.sampleRate,
        description: this.demuxer.audioInfo.description,
      }
    );
  }
  async getPacket(e, t) {
    if ((v(this.demuxer.audioInfo), e < 0)) return null;
    const i = await this.demuxer.readingMutex.acquire();
    try {
      const n = nt(e * this.demuxer.audioInfo.sampleRate);
      for (;;) {
        const s = ne(this.demuxer.loadedSamples, n, (o) => o.blockOffset);
        if (s === -1) {
          if (this.demuxer.lastSampleLoaded) return null;
          await this.demuxer.advanceReader();
          continue;
        }
        const a = this.demuxer.loadedSamples[s];
        if (a.blockOffset + a.blockSize <= n) {
          if (this.demuxer.lastSampleLoaded) return this.getPacketAtIndex(this.demuxer.loadedSamples.length - 1, t);
          await this.demuxer.advanceReader();
          continue;
        }
        return this.getPacketAtIndex(s, t);
      }
    } finally {
      i();
    }
  }
  async getNextPacket(e, t) {
    const i = await this.demuxer.readingMutex.acquire();
    try {
      const n = e.sequenceNumber + 1;
      if (this.demuxer.lastSampleLoaded && n >= this.demuxer.loadedSamples.length) return null;
      for (; n >= this.demuxer.loadedSamples.length && !this.demuxer.lastSampleLoaded; )
        await this.demuxer.advanceReader();
      return this.getPacketAtIndex(n, t);
    } finally {
      i();
    }
  }
  getKeyPacket(e, t) {
    return this.getPacket(e, t);
  }
  getNextKeyPacket(e, t) {
    return this.getNextPacket(e, t);
  }
  async getPacketAtIndex(e, t) {
    const i = this.demuxer.loadedSamples[e];
    if (!i) return null;
    let n;
    if (t.metadataOnly) n = He;
    else {
      let o = this.demuxer.reader.requestSlice(i.byteOffset, i.byteSize);
      if ((D(o) && (o = await o), !o)) return null;
      n = X(o, i.byteSize);
    }
    v(this.demuxer.audioInfo);
    const s = i.blockOffset / this.demuxer.audioInfo.sampleRate,
      a = i.blockSize / this.demuxer.audioInfo.sampleRate;
    return new _e(n, "key", s, a, e, i.byteSize);
  }
  async getFirstPacket(e) {
    const t = await this.demuxer.readingMutex.acquire();
    try {
      for (; this.demuxer.loadedSamples.length === 0 && !this.demuxer.lastSampleLoaded; )
        await this.demuxer.advanceReader();
      return this.getPacketAtIndex(0, e);
    } finally {
      t();
    }
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const Xe = 9e4,
  hr = 2 ** 33,
  We = 188,
  Tu = (r) => {
    let e = "video/MP2T";
    const t = [...new Set(r.filter(Boolean))];
    return (t.length > 0 && (e += `; codecs="${t.join(", ")}"`), e);
  },
  yo = (r) => {
    const e = 60 * Xe;
    return { reference: r >= hr - e ? r - e - hr : r - e };
  },
  bo = (r, e) => e.reference + pc(r - e.reference, hr);
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const So =
    "PES packet is missing PTS where it was expected. PES packets without PTS are not currently supported. If you think this file should be supported, please report it.",
  As = 5,
  xu = 1212435798,
  Pu = 1212436562,
  Iu = 1146376960,
  Cu = new Set([133, 134, 162]),
  Fs = new Set();
class zn extends St {
  constructor(e) {
    (super(e),
      (this.metadataPromise = null),
      (this.elementaryStreams = []),
      (this.trackBackingEntries = []),
      (this.packetOffset = 0),
      (this.packetStride = -1),
      (this.sectionEndPositions = []),
      (this.seekChunkSize = 5 * 1024 * 1024),
      (this.minReferencePointByteDistance = -1),
      (this.timestampWrapInfo = null),
      (this.reader = e._reader));
  }
  async readMetadata() {
    return (
      this.metadataPromise ??
      (this.metadataPromise = (async () => {
        const e = We + 16 + 1;
        let t = this.reader.requestSlice(0, e);
        (D(t) && (t = await t), v(t));
        const i = X(t, e);
        if (i[0] === 71 && i[We] === 71) ((this.packetOffset = 0), (this.packetStride = We));
        else if (i[0] === 71 && i[We + 16] === 71) ((this.packetOffset = 0), (this.packetStride = We + 16));
        else if (i[4] === 71 && i[4 + We + 4] === 71) ((this.packetOffset = 4), (this.packetStride = We + 4));
        else throw new Error("Unreachable.");
        const n = 256;
        this.minReferencePointByteDistance = n * this.packetStride;
        let s = this.packetOffset,
          a = null,
          o = !1,
          c = !1,
          u = null;
        for (;;) {
          const l = await this.readPacketHeader(s);
          if (!l) break;
          if (l.payloadUnitStartIndicator === 0) {
            s += this.packetStride;
            continue;
          }
          if (c && !this.elementaryStreams.some((m) => m.pid === l.pid && !m.initialized)) {
            s += this.packetStride;
            continue;
          }
          const f = this.elementaryStreams.some((m) => m.pid === l.pid),
            d = await this.readSection(s, !f, !c);
          if (!d) break;
          const h = 32;
          let p = !1;
          if (
            !c &&
            d.pid !== 0 &&
            (a === null || d.pid === a) &&
            !(d.payload[0] === 0 && d.payload[1] === 0 && d.payload[2] === 1)
          ) {
            const k = new ie(d.payload),
              S = k.readAlignedByte();
            (k.skipBits(8 * S), (p = k.readBits(8) === 2));
          }
          if (d.pid === 0 && !o) {
            const m = new ie(d.payload),
              k = m.readAlignedByte();
            (m.skipBits(8 * k), m.skipBits(14));
            const S = m.readBits(10),
              w = m.pos + 8 * S;
            for (m.skipBits(40); w - m.pos > h; ) {
              const P = m.readBits(16);
              m.skipBits(3);
              const b = m.readBits(13);
              if (P !== 0) {
                if (a !== null) throw new Error("Only files with a single program are supported.");
                a = b;
              }
            }
            if (a === null) throw new Error("Program Association Table must link to a Program Map Table.");
            o = !0;
          } else if (p) {
            const m = new ie(d.payload),
              k = m.readAlignedByte();
            (m.skipBits(8 * k), m.skipBits(12));
            const S = m.readBits(12),
              w = m.pos + 8 * S;
            (m.skipBits(43), m.readBits(13), m.skipBits(6));
            const P = m.readBits(10),
              b = m.pos + 8 * P;
            let x = !1;
            for (; m.pos < b; ) {
              const I = m.readBits(8),
                T = m.readBits(8),
                C = m.pos + 8 * T;
              if (I === As && T >= 4) {
                const _ = m.readBits(32);
                x || (x = _ === xu || _ === Pu);
              }
              m.pos = C;
            }
            for (m.pos = b; w - m.pos > h; ) {
              const I = m.readBits(8);
              m.skipBits(3);
              const T = m.readBits(13);
              m.skipBits(6);
              const C = m.readBits(10),
                _ = m.pos + 8 * C;
              let B = !1,
                R = !1,
                M = !1;
              for (; m.pos < _; ) {
                const K = m.readBits(8),
                  Y = m.readBits(8),
                  te = m.pos + 8 * Y;
                if (K === 106) B = !0;
                else if (K === 122 || K === 204) R = !0;
                else if (K === 123) M = !0;
                else if (K === As && Y >= 4) {
                  const ue = m.readBits(32);
                  M || (M = (ue & 4294967040) === Iu);
                }
                m.pos = te;
              }
              let H = null;
              const W = x && Cu.has(I) ? 130 : I;
              switch (W) {
                case 27:
                case 36:
                  H = {
                    type: "video",
                    codec: I === 27 ? "avc" : "hevc",
                    decoderConfig: null,
                    avcCodecInfo: null,
                    hevcCodecInfo: null,
                    colorSpace: { primaries: null, transfer: null, matrix: null, fullRange: null },
                    width: -1,
                    height: -1,
                    squarePixelWidth: -1,
                    squarePixelHeight: -1,
                    reorderSize: -1,
                  };
                  break;
                case 3:
                case 4:
                case 15:
                case 129:
                case 135:
                case 130:
                case 138:
                  {
                    let K;
                    (W === 3 || W === 4
                      ? (K = "mp3")
                      : W === 15
                        ? (K = "aac")
                        : W === 129
                          ? (K = "ac3")
                          : W === 135
                            ? (K = "eac3")
                            : (K = "dts"),
                      (H = {
                        type: "audio",
                        codec: K,
                        decoderConfig: null,
                        aacCodecInfo: null,
                        dtsFormat: null,
                        numberOfChannels: -1,
                        sampleRate: -1,
                      }));
                  }
                  break;
                case 6:
                  R
                    ? (H = {
                        type: "audio",
                        codec: "eac3",
                        decoderConfig: null,
                        aacCodecInfo: null,
                        dtsFormat: null,
                        numberOfChannels: -1,
                        sampleRate: -1,
                      })
                    : B
                      ? (H = {
                          type: "audio",
                          codec: "ac3",
                          decoderConfig: null,
                          aacCodecInfo: null,
                          dtsFormat: null,
                          numberOfChannels: -1,
                          sampleRate: -1,
                        })
                      : M &&
                        (H = {
                          type: "audio",
                          codec: "dts",
                          decoderConfig: null,
                          aacCodecInfo: null,
                          dtsFormat: null,
                          numberOfChannels: -1,
                          sampleRate: -1,
                        });
                  break;
                default:
                  Fs.has(I) ||
                    ($._warn(`Note: MPEG-TS streams with stream_type 0x${I.toString(16)} are not currently supported.`),
                    Fs.add(I));
              }
              H &&
                this.elementaryStreams.push({
                  demuxer: this,
                  pid: T,
                  streamType: I,
                  initialized: !1,
                  firstSection: null,
                  canBeTrustedWithKeyPackets: !1,
                  info: H,
                  referencePesPackets: [],
                });
            }
            c = !0;
          } else {
            const m = this.elementaryStreams.find((k) => k.pid === d.pid);
            e: if (m && !m.initialized) {
              if (!ut(this, d, !0))
                throw new Error(`Couldn't read first PES packet for Elementary Stream with PID ${m.pid}`);
              ((m.firstSection = d), (m.canBeTrustedWithKeyPackets = d.randomAccessIndicator === 1));
              const S = new Ii(m, d.startPos);
              if (m.info.type === "video") {
                let w = 0;
                for (;;) {
                  if (w === 1 && this.input._initInput) {
                    if (!u) {
                      if (((u = await this.input._initInput._getDemuxer()), u.constructor !== zn))
                        throw new Error("Init input must match the input's format.");
                      await u.readMetadata();
                    }
                    const b = u.elementaryStreams.find(
                      (x) => x.pid === d.pid && x.info.codec === m.info.codec && x.initialized,
                    );
                    if (b) {
                      ((m.info = b.info), (m.initialized = !0));
                      break e;
                    }
                  }
                  w++;
                  const P = S;
                  if (((P.suppliedPacket = null), await S.markNextPacket(), m.info.codec === "avc")) {
                    if (!S.suppliedPacket)
                      throw new Error(
                        "Invalid AVC video stream; could not extract AVCDecoderConfigurationRecord from any packet.",
                      );
                    if (((m.info.avcCodecInfo = En(S.suppliedPacket.data)), !m.info.avcCodecInfo)) continue;
                    const b = m.info.avcCodecInfo.sequenceParameterSets[0];
                    v(b);
                    const x = Lt(b);
                    ((m.info.width = x.displayWidth), (m.info.height = x.displayHeight));
                    const I = x.pixelAspectRatio.num,
                      T = x.pixelAspectRatio.den;
                    ((m.info.squarePixelWidth = m.info.width),
                      (m.info.squarePixelHeight = m.info.height),
                      I > 0 &&
                        T > 0 &&
                        (I > T
                          ? (m.info.squarePixelWidth = Math.round((m.info.width * I) / T))
                          : (m.info.squarePixelHeight = Math.round((m.info.height * T) / I))),
                      (m.info.colorSpace = {
                        primaries: ft[x.colourPrimaries],
                        transfer: ht[x.transferCharacteristics],
                        matrix: mt[x.matrixCoefficients],
                        fullRange: !!x.fullRangeFlag,
                      }),
                      (m.info.reorderSize = x.maxDecFrameBuffering));
                    break;
                  } else if (m.info.codec === "hevc") {
                    if (!S.suppliedPacket)
                      throw new Error(
                        "Invalid HEVC video stream; could not extract HVCDecoderConfigurationRecord from first packet.",
                      );
                    if (((m.info.hevcCodecInfo = An(S.suppliedPacket.data)), !m.info.hevcCodecInfo)) continue;
                    const x = m.info.hevcCodecInfo.arrays.find((_) => _.nalUnitType === pe.SPS_NUT).nalUnits[0];
                    v(x);
                    const I = vr(x);
                    ((m.info.width = I.displayWidth), (m.info.height = I.displayHeight));
                    const T = I.pixelAspectRatio.num,
                      C = I.pixelAspectRatio.den;
                    ((m.info.squarePixelWidth = m.info.width),
                      (m.info.squarePixelHeight = m.info.height),
                      T > 0 &&
                        C > 0 &&
                        (T > C
                          ? (m.info.squarePixelWidth = Math.round((m.info.width * T) / C))
                          : (m.info.squarePixelHeight = Math.round((m.info.height * C) / T))),
                      (m.info.colorSpace = {
                        primaries: ft[I.colourPrimaries],
                        transfer: ht[I.transferCharacteristics],
                        matrix: mt[I.matrixCoefficients],
                        fullRange: !!I.fullRangeFlag,
                      }),
                      (m.info.reorderSize = I.maxDecFrameBuffering));
                    break;
                  } else throw new Error("Unhandled.");
                }
                ((m.info.decoderConfig = {
                  codec: Xn({
                    width: m.info.width,
                    height: m.info.height,
                    codec: m.info.codec,
                    codecDescription: null,
                    colorSpace: m.info.colorSpace,
                    avcType: 1,
                    avcCodecInfo: m.info.avcCodecInfo,
                    hevcType: "hev1",
                    hevcCodecInfo: m.info.hevcCodecInfo,
                    vp9CodecInfo: null,
                    av1CodecInfo: null,
                    proresFormat: null,
                  }),
                  codedWidth: m.info.width,
                  codedHeight: m.info.height,
                  colorSpace: m.info.colorSpace,
                }),
                  (m.info.width !== m.info.squarePixelWidth || m.info.height !== m.info.squarePixelHeight) &&
                    ((m.info.decoderConfig.displayAspectWidth = m.info.squarePixelWidth),
                    (m.info.decoderConfig.displayAspectHeight = m.info.squarePixelHeight)),
                  (m.initialized = !0));
              } else {
                if ((await S.markNextPacket(), !S.suppliedPacket))
                  throw new Error(`Couldn't parse first media packet for Elementary Stream with PID ${m.pid}`);
                if (m.info.codec === "aac") {
                  const w = Je.tempFromBytes(S.suppliedPacket.data),
                    P = zi(w);
                  if (!P)
                    throw new Error("Invalid AAC audio stream; could not read ADTS frame header from first packet.");
                  if (
                    ((m.info.aacCodecInfo = { isMpeg2: !1, objectType: P.objectType }), P.channelConfiguration === 0)
                  ) {
                    const b = P.crcCheck === null ? qt : Bt,
                      x = _a(S.suppliedPacket.data.subarray(b, P.frameLength));
                    if (!x)
                      throw new Error(
                        "Invalid AAC audio stream; ADTS frames with channel configuration 0 must begin with a program config element.",
                      );
                    m.info.numberOfChannels = _n(x.programConfigElement);
                  } else m.info.numberOfChannels = Tr[P.channelConfiguration];
                  m.info.sampleRate = Rt[P.samplingFrequencyIndex];
                } else if (m.info.codec === "mp3") {
                  const w = U(Je.tempFromBytes(S.suppliedPacket.data)),
                    P = xr(w, S.suppliedPacket.data.byteLength);
                  if (!P.header)
                    throw new Error("Invalid MP3 audio stream; could not read frame header from first packet.");
                  ((m.info.numberOfChannels = Mi(P.header.channel)), (m.info.sampleRate = P.header.sampleRate));
                } else if (m.info.codec === "ac3") {
                  const w = rl(S.suppliedPacket.data);
                  if (!w) throw new Error("Invalid AC-3 audio stream; could not read sync frame from first packet.");
                  if (w.fscod === 3)
                    throw new Error("Invalid AC-3 audio stream; reserved sample rate code found in first packet.");
                  ((m.info.numberOfChannels = Mn[w.acmod] + w.lfeon), (m.info.sampleRate = Pr[w.fscod]));
                } else if (m.info.codec === "eac3") {
                  const w = al(S.suppliedPacket.data);
                  if (!w) throw new Error("Invalid E-AC-3 audio stream; could not read sync frame from first packet.");
                  const P = Wa(w);
                  if (P === null)
                    throw new Error("Invalid E-AC-3 audio stream; reserved sample rate code found in first packet.");
                  ((m.info.numberOfChannels = Xa(w)), (m.info.sampleRate = P));
                } else if (m.info.codec === "dts") {
                  const w = Ka(S.suppliedPacket.data);
                  if (!w) throw new Error("Invalid DTS audio stream; could not read frame header from first packet.");
                  ((m.info.numberOfChannels = w.numberOfChannels),
                    (m.info.sampleRate = w.sampleRate),
                    w.core && (m.info.dtsFormat = w.hasExtensions ? "dtsh" : "dtsc"));
                } else throw new Error("Unhandled.");
                ((m.info.decoderConfig = {
                  codec: jn({
                    codec: m.info.codec,
                    codecDescription: null,
                    aacCodecInfo: m.info.aacCodecInfo,
                    dtsFormat: m.info.dtsFormat,
                  }),
                  numberOfChannels: m.info.numberOfChannels,
                  sampleRate: m.info.sampleRate,
                }),
                  (m.initialized = !0));
              }
            }
          }
          if (c && this.elementaryStreams.every((m) => m.initialized)) break;
          p ? (s = this.packetOffset) : (s += this.packetStride);
        }
        if (!c)
          throw o
            ? new Error("No Program Map Table found in the file.")
            : new Error("No Program Association Table found in the file.");
        for (const l of this.elementaryStreams)
          l.initialized &&
            (l.info.type === "video"
              ? this.trackBackingEntries.push(new vu(l))
              : this.trackBackingEntries.push(new _u(l)));
      })())
    );
  }
  async getTrackBackings() {
    return (await this.readMetadata(), this.trackBackingEntries);
  }
  async getMetadataTags() {
    return {};
  }
  async getMimeType() {
    await this.readMetadata();
    const e = await Promise.all(
      this.trackBackingEntries.map((t) => t.getDecoderConfig().then((i) => (i == null ? void 0 : i.codec) ?? null)),
    );
    return Tu(e);
  }
  async readSection(e, t, i = !1) {
    let n = e,
      s = e;
    const a = [];
    let o = 0,
      c = null,
      u = !0,
      l = 0;
    for (;;) {
      const d = await this.readPacket(s);
      if (((s += this.packetStride), !d)) break;
      if (!c) (v(d.payloadUnitStartIndicator === 1), (c = d));
      else {
        if (d.pid !== c.pid)
          if (i) {
            u = !1;
            break;
          } else continue;
        if (d.payloadUnitStartIndicator === 1) break;
      }
      const h = !!(d.adaptationFieldControl & 2),
        p = !!(d.adaptationFieldControl & 1);
      let g = 0;
      if (
        (h && ((g = 1 + d.body[0]), d === c && g > 1 && (l = (d.body[1] >> 6) & 1)),
        p &&
          (g === 0
            ? (a.push(d.body), (o += d.body.byteLength))
            : (a.push(d.body.subarray(g)), (o += d.body.byteLength - g))),
        (n = s),
        !t && o >= 64)
      ) {
        u = !1;
        break;
      }
      if (Ui(this.sectionEndPositions, n, (k) => k) !== -1) {
        u = !1;
        break;
      }
    }
    if (u) {
      const d = ne(this.sectionEndPositions, n, (h) => h);
      this.sectionEndPositions.splice(d + 1, 0, n);
    }
    if (!c) return null;
    let f;
    if (a.length === 1) f = a[0];
    else {
      const d = a.reduce((p, g) => p + g.length, 0);
      f = new Uint8Array(d);
      let h = 0;
      for (const p of a) (f.set(p, h), (h += p.length));
    }
    return { startPos: e, pid: c.pid, payload: f, randomAccessIndicator: l };
  }
  async readPacketHeader(e) {
    let t = this.reader.requestSlice(e, 4);
    if ((D(t) && (t = await t), !t)) return null;
    if (j(t) !== 71) throw new Error("Invalid TS packet sync byte; the file is likely corrupted.");
    const n = Se(t),
      s = (n >> 14) & 1,
      a = n & 8191,
      c = (j(t) >> 4) & 3;
    return { payloadUnitStartIndicator: s, pid: a, adaptationFieldControl: c };
  }
  async readPacket(e) {
    let t = this.reader.requestSlice(e, We);
    if ((D(t) && (t = await t), !t)) return null;
    const i = X(t, We);
    if (i[0] !== 71) throw new Error("Invalid TS packet sync byte; the file is likely corrupted.");
    const s = (i[1] << 8) + i[2],
      a = (s >> 14) & 1,
      o = s & 8191,
      u = (i[3] >> 4) & 3;
    return { payloadUnitStartIndicator: a, pid: o, adaptationFieldControl: u, body: i.subarray(4) };
  }
  normalizeTimestamp(e) {
    return (this.timestampWrapInfo ?? (this.timestampWrapInfo = yo(e)), bo(e, this.timestampWrapInfo));
  }
}
const ut = (r, e, t) => {
  if (e.payload.byteLength < 3) return null;
  const i = new ie(e.payload);
  if (i.readBits(24) !== 1) return null;
  const s = i.readBits(8);
  if (
    (i.skipBits(16),
    s === 188 || s === 190 || s === 191 || s === 240 || s === 241 || s === 255 || s === 242 || s === 248)
  )
    return null;
  i.skipBits(8);
  const a = i.readBits(2);
  i.skipBits(14);
  let o = null;
  if (a === 2 || a === 3)
    ((o = 0),
      i.skipBits(4),
      (o += i.readBits(3) * (1 << 30)),
      i.skipBits(1),
      (o += i.readBits(15) * 32768),
      i.skipBits(1),
      (o += i.readBits(15)),
      (o = r.normalizeTimestamp(o)));
  else if (t) throw new Error(So);
  return { sectionStartPos: e.startPos, pts: o, randomAccessIndicator: e.randomAccessIndicator };
};
class Er {
  constructor(e) {
    ((this.elementaryStream = e), (this.packetBuffers = new WeakMap()), (this.packetSectionStarts = new WeakMap()));
  }
  getNumber() {
    const e = this.elementaryStream.demuxer,
      t = this.elementaryStream.info.type;
    let i = 0;
    for (const n of e.trackBackingEntries)
      if ((n.getType() === t && i++, v(n instanceof Er), n.elementaryStream === this.elementaryStream)) break;
    return i;
  }
  getCodec() {
    throw new Error("Not implemented on base class.");
  }
  getInternalCodecId() {
    return this.elementaryStream.streamType;
  }
  getName() {
    return null;
  }
  getLanguageCode() {
    return Oe;
  }
  getDisposition() {
    return { ...bt, primary: !1 };
  }
  getTimeResolution() {
    return Xe;
  }
  isRelativeToUnixEpoch() {
    return !1;
  }
  getUnixTimeForTimestamp() {
    return null;
  }
  getPairingMask() {
    return 1n;
  }
  getBitrate() {
    return null;
  }
  getAverageBitrate() {
    return null;
  }
  async getDurationFromMetadata() {
    return null;
  }
  async getLiveRefreshInterval() {
    return null;
  }
  createEncodedPacket(e, t, i) {
    let n;
    return (
      this.allPacketsAreKeyPackets() ? (n = "key") : (n = e.randomAccessIndicator === 1 ? "key" : "delta"),
      new _e(i.metadataOnly ? He : e.data, n, e.pts / Xe, Math.max(t / Xe, 0), e.sequenceNumber, e.data.byteLength)
    );
  }
  async getFirstPacket(e) {
    const t = this.elementaryStream.firstSection;
    v(t);
    const i = new Ii(this.elementaryStream, t.startPos),
      n = new jr(this, i),
      s = await n.readNext();
    if (!s) return null;
    const a = this.createEncodedPacket(s.packet, s.duration, e);
    return (this.packetBuffers.set(a, n), this.packetSectionStarts.set(a, s.packet.sectionStartPos), a);
  }
  async getNextPacket(e, t) {
    let i = this.packetBuffers.get(e);
    if (i) {
      this.packetBuffers.delete(e);
      const f = await i.readNext();
      if (!f) return null;
      const d = this.createEncodedPacket(f.packet, f.duration, t);
      return (this.packetBuffers.set(d, i), this.packetSectionStarts.set(d, f.packet.sectionStartPos), d);
    }
    const n = this.packetSectionStarts.get(e);
    if (n === void 0) throw new Error("Packet was not created from this track.");
    const s = this.elementaryStream.demuxer;
    let a = n,
      o = this.getReorderSize(),
      c = n - s.packetStride;
    for (; o > 0 && c >= s.packetOffset; ) {
      const f = await s.readPacketHeader(c);
      if ((v(f), f.pid === this.elementaryStream.pid && f.payloadUnitStartIndicator === 1)) {
        const d = await s.readSection(c, !1);
        v(d);
        const h = ut(s, d, !1);
        h && h.pts !== null && ((a = c), o--);
      }
      c -= s.packetStride;
    }
    const u = new Ii(this.elementaryStream, a);
    i = new jr(this, u);
    const l = e.sequenceNumber;
    for (;;) {
      const f = await i.readNext();
      if (!f) return null;
      if (f.packet.sequenceNumber > l) {
        const d = this.createEncodedPacket(f.packet, f.duration, t);
        return (this.packetBuffers.set(d, i), this.packetSectionStarts.set(d, f.packet.sectionStartPos), d);
      }
    }
  }
  async getNextKeyPacket(e, t) {
    let i = e;
    for (;;) {
      if (((i = await this.getNextPacket(i, t)), !i)) return null;
      if (i.type === "key") return i;
    }
  }
  getPacket(e, t) {
    return this.doPacketLookup(e, !1, t);
  }
  getKeyPacket(e, t) {
    return this.doPacketLookup(e, !0, t);
  }
  async doPacketLookup(e, t, i) {
    var w;
    const n = nt(e * Xe),
      s = this.elementaryStream.demuxer,
      { reader: a, seekChunkSize: o } = s,
      c = this.elementaryStream.pid,
      u = async (P, b) => {
        let x = P;
        for (; x < b; ) {
          const I = await s.readPacketHeader(x);
          if (!I) return null;
          if (I.pid === c && I.payloadUnitStartIndicator === 1) {
            const T = await s.readSection(x, !1);
            if (!T) return null;
            const C = ut(s, T, !1);
            if (C && C.pts !== null) return C;
          }
          x += s.packetStride;
        }
        return null;
      },
      l = this.elementaryStream.firstSection;
    v(l);
    const f = ut(s, l, !0);
    v(f);
    let d;
    const h = this.elementaryStream.referencePesPackets,
      p = ne(h, n, (P) => P.pts),
      g = p !== -1 ? h[p] : null;
    if (g && n - g.pts < Xe / 2) d = g.sectionStartPos;
    else {
      let P = 0;
      if (a.fileSize !== null && n >= f.pts) {
        const b = Math.ceil(a.fileSize / o);
        if (b > 1) {
          let x = 0,
            I = b - 1;
          for (P = x; x <= I; ) {
            const T = Math.floor((x + I) / 2),
              C = er(T * o, s.packetStride) + f.sectionStartPos,
              _ = C + o,
              B = await u(C, _);
            if (!B) {
              I = T - 1;
              continue;
            }
            B.pts <= n ? ((P = T), (x = T + 1)) : (I = T - 1);
          }
        }
      }
      d = er(P * o, s.packetStride) + f.sectionStartPos;
    }
    let m = await u(d, a.fileSize ?? 1 / 0);
    m || (m = f);
    const k = this.getReorderSize(),
      S = async (P, b) => {
        var R;
        const x = new Ii(this.elementaryStream, P),
          I = new jr(this, x);
        for (
          ;
          !(
            (((R = ve(I.presentationOrderPackets)) == null ? void 0 : R.pts) ?? -1 / 0) >= n ||
            !(await I.readNextPacket())
          );

        );
        const T = Ai(I.presentationOrderPackets, b);
        if (T === -1) return null;
        const C = I.presentationOrderPackets[T];
        I.decodeOrderPackets.splice(0, I.decodeOrderPackets.indexOf(C));
        const _ = await I.readNext();
        v(_);
        const B = this.createEncodedPacket(_.packet, _.duration, i);
        return (this.packetBuffers.set(B, I), this.packetSectionStarts.set(B, _.packet.sectionStartPos), B);
      };
    if (!t || this.allPacketsAreKeyPackets()) {
      e: for (;;) {
        let P = m.sectionStartPos + s.packetStride;
        for (;;) {
          const b = await s.readPacketHeader(P);
          if (!b) break e;
          if (b.pid === c && b.payloadUnitStartIndicator === 1) {
            const x = await s.readSection(P, !1);
            if (x) {
              const I = ut(s, x, !1);
              if (I && I.pts !== null) {
                if (I.pts > n) break e;
                ((m = I), bn(this.elementaryStream, m));
                break;
              }
            }
          }
          P += s.packetStride;
        }
      }
      e: for (let P = 0; P < k + 1; P++) {
        let b = m.sectionStartPos - s.packetStride;
        for (; b >= f.sectionStartPos; ) {
          const x = await s.readPacketHeader(b);
          if (!x) break e;
          if (x.pid === c && x.payloadUnitStartIndicator === 1) {
            const I = await s.readSection(b, !1);
            if (I) {
              const T = ut(s, I, !1);
              if (T && T.pts !== null) {
                m = T;
                break;
              }
            }
          }
          b -= s.packetStride;
        }
        if (b < f.sectionStartPos) break;
      }
      return S(m.sectionStartPos, (P) => P.pts <= n);
    } else {
      let P = d,
        b = null;
      for (;;) {
        let x = null;
        const I = P <= f.sectionStartPos;
        let T;
        I ? (T = f) : (T = await u(P, b ?? a.fileSize ?? 1 / 0));
        let C = !1,
          _ = 0,
          B = null;
        e: for (; T && !(b !== null && T.sectionStartPos >= b); ) {
          if (T.pts <= n) {
            let M;
            if (this.elementaryStream.canBeTrustedWithKeyPackets) M = T.randomAccessIndicator === 1;
            else {
              for (
                B ?? (B = new Ii(this.elementaryStream, T.sectionStartPos));
                (!B.suppliedPacket || B.suppliedPacket.sectionStartPos < T.sectionStartPos) &&
                ((B.suppliedPacket = null), await B.markNextPacket(), !!B.suppliedPacket);

              );
              M =
                ((w = B.suppliedPacket) == null ? void 0 : w.sectionStartPos) === T.sectionStartPos &&
                B.suppliedPacket.randomAccessIndicator === 1;
            }
            M && (x = T);
          }
          if ((T.pts > n && (C = !0), C && (_++, _ > k))) break;
          let R = T.sectionStartPos + s.packetStride;
          for (;;) {
            const M = await s.readPacketHeader(R);
            if (!M) break e;
            if (M.pid === c && M.payloadUnitStartIndicator === 1) {
              const H = await s.readSection(R, !1);
              if (H) {
                const W = ut(s, H, !1);
                if (W && W.pts !== null) {
                  ((T = W), bn(this.elementaryStream, T));
                  break;
                }
              }
            }
            R += s.packetStride;
          }
        }
        if (x) {
          let R = x;
          if (_ === 0)
            e: for (let H = 0; H < k + 1; H++) {
              let W = R.sectionStartPos - s.packetStride;
              for (; W >= f.sectionStartPos; ) {
                const K = await s.readPacketHeader(W);
                if (!K) break e;
                if (K.pid === c && K.payloadUnitStartIndicator === 1) {
                  const Y = await s.readSection(W, !1);
                  if (Y) {
                    const te = ut(s, Y, !1);
                    if (te && te.pts !== null) {
                      R = te;
                      break;
                    }
                  }
                }
                W -= s.packetStride;
              }
              if (W < f.sectionStartPos) break;
            }
          const M = await S(R.sectionStartPos, (H) => H.pts <= n && H.randomAccessIndicator === 1);
          if (M) return M;
        }
        if (I) return null;
        ((b = P), (P = Math.max(er(P - f.sectionStartPos - o, s.packetStride) + f.sectionStartPos, f.sectionStartPos)));
      }
    }
  }
}
class vu extends Er {
  getType() {
    return "video";
  }
  getCodec() {
    return this.elementaryStream.info.codec;
  }
  getCodedWidth() {
    return this.elementaryStream.info.width;
  }
  getCodedHeight() {
    return this.elementaryStream.info.height;
  }
  getSquarePixelWidth() {
    return this.elementaryStream.info.squarePixelWidth;
  }
  getSquarePixelHeight() {
    return this.elementaryStream.info.squarePixelHeight;
  }
  getTransformationMatrix() {
    return [...tn];
  }
  async getColorSpace() {
    return this.elementaryStream.info.colorSpace;
  }
  async canBeTransparent() {
    return !1;
  }
  async getDecoderConfig() {
    return (v(this.elementaryStream.info.decoderConfig), this.elementaryStream.info.decoderConfig);
  }
  allPacketsAreKeyPackets() {
    return !1;
  }
  getReorderSize() {
    return this.elementaryStream.info.reorderSize;
  }
}
class _u extends Er {
  getType() {
    return "audio";
  }
  getCodec() {
    return this.elementaryStream.info.codec;
  }
  getNumberOfChannels() {
    return this.elementaryStream.info.numberOfChannels;
  }
  getSampleRate() {
    return this.elementaryStream.info.sampleRate;
  }
  async getDecoderConfig() {
    return (v(this.elementaryStream.info.decoderConfig), this.elementaryStream.info.decoderConfig);
  }
  allPacketsAreKeyPackets() {
    return !0;
  }
  getReorderSize() {
    return 0;
  }
}
const bn = (r, e) => {
  const t = r.referencePesPackets,
    i = ne(t, e.sectionStartPos, (s) => s.sectionStartPos),
    n = r.demuxer.minReferencePointByteDistance;
  if (i >= 0) {
    const s = t[i];
    if (e.pts <= s.pts || e.sectionStartPos - s.sectionStartPos < n) return !1;
  }
  if (i < t.length - 1) {
    const s = t[i + 1];
    if (s.pts < e.pts || s.sectionStartPos - e.sectionStartPos < n) return !1;
  }
  return (
    t.splice(i + 1, 0, {
      sectionStartPos: e.sectionStartPos,
      pts: e.pts,
      randomAccessIndicator: e.randomAccessIndicator,
    }),
    !0
  );
};
class Ii {
  constructor(e, t) {
    ((this.reachedEnd = !1),
      (this.isInPesPacket = !1),
      (this.pesHeaderBytesLeft = 0),
      (this.pesDataBytesLeft = 0),
      (this.currentPos = 0),
      (this.endPos = 0),
      (this.scratch = new Uint8Array(2 ** 16)),
      (this.scratchStartPos = 0),
      (this.pesPackets = []),
      (this.pesPacketDataStartPositions = []),
      (this.lastSuppliedPesPacket = null),
      (this.nextPts = null),
      (this.suppliedPacket = null),
      (this.elementaryStream = e),
      (this.pid = e.pid),
      (this.demuxer = e.demuxer),
      (this.nextTsPacketPos = t));
  }
  ensureBuffered(e) {
    const t = this.endPos - this.currentPos;
    return t >= e ? e : this.bufferData(e - t).then(() => Math.min(this.endPos - this.currentPos, e));
  }
  async bufferData(e) {
    const t = this.endPos + e;
    for (; this.endPos < t && !this.reachedEnd; ) {
      const i = this.nextTsPacketPos,
        n = await this.demuxer.readPacket(i);
      if (!n) {
        this.reachedEnd = !0;
        break;
      }
      if (((this.nextTsPacketPos += this.demuxer.packetStride), n.pid !== this.pid)) continue;
      if (n.payloadUnitStartIndicator === 1) {
        this.isInPesPacket = !1;
        const f = await this.demuxer.readSection(i, !1);
        v(f);
        const d = ut(this.demuxer, f, !1);
        if (!d) continue;
        const h = new ie(f.payload);
        h.skipBits(32);
        const p = h.readBits(16),
          g = 6;
        h.skipBits(16);
        const m = h.readBits(8);
        ((this.pesHeaderBytesLeft = h.pos / 8 + m),
          (this.pesDataBytesLeft = p > 0 ? Math.max(g + p - this.pesHeaderBytesLeft, 0) : 1 / 0),
          (this.isInPesPacket = !0),
          this.pesPackets.push(d),
          this.pesPacketDataStartPositions.push(this.endPos));
      }
      if (!this.isInPesPacket || !(n.adaptationFieldControl & 1)) continue;
      const s = n.body;
      let a = n.adaptationFieldControl & 2 ? 1 + s[0] : 0;
      const o = Math.min(this.pesHeaderBytesLeft, Math.max(s.byteLength - a, 0));
      ((this.pesHeaderBytesLeft -= o), (a += o));
      const c = Math.min(s.byteLength, a + this.pesDataBytesLeft);
      if (c <= a) continue;
      const u = c - a;
      this.pesDataBytesLeft -= u;
      const l = this.endPos - this.scratchStartPos;
      if (l + u > this.scratch.byteLength) {
        const f = new Uint8Array(2 * this.scratch.byteLength);
        (f.set(this.scratch.subarray(0, l)), (this.scratch = f));
      }
      (this.scratch.set(s.subarray(a, c), l), (this.endPos += u));
    }
  }
  readBytes(e) {
    const t = this.currentPos - this.scratchStartPos;
    return ((this.currentPos += e), this.scratch.subarray(t, t + e));
  }
  readU8() {
    return this.scratch[this.currentPos++ - this.scratchStartPos];
  }
  seekTo(e) {
    (v(e >= this.scratchStartPos), (this.currentPos = e));
  }
  skip(e) {
    this.seekTo(this.currentPos + e);
  }
  async markNextPacket() {
    var t;
    v(!this.suppliedPacket);
    const e = this.elementaryStream;
    if (e.info.type === "video") {
      const i = e.info.codec,
        n = 1024;
      if (i !== "avc" && i !== "hevc") throw new Error("Unhandled.");
      const s = i === "avc" ? 1 : 2;
      let a = null,
        o = !1,
        c = 0;
      for (;;) {
        let u = this.ensureBuffered(n);
        if ((D(u) && (u = await u), u === 0)) break;
        const l = this.currentPos,
          f = this.readBytes(u),
          d = f.byteLength;
        let h = 0;
        for (; h < d; ) {
          const p = f.indexOf(0, h);
          if (p === -1 || p >= d) break;
          h = p;
          const g = l + h;
          if (h + 3 >= d) {
            this.seekTo(g);
            break;
          }
          const m = f[h + 1],
            k = f[h + 2],
            S = f[h + 3];
          let w = 0;
          if ((m === 0 && k === 0 && S === 1 ? (w = 4) : m === 0 && k === 1 && (w = 3), w === 0)) {
            h++;
            continue;
          }
          const P = g;
          a ?? (a = P);
          const b = h + w,
            x = b + s;
          if (x + 1 > d) {
            this.seekTo(g);
            break;
          }
          const I = f[b];
          let T, C, _, B;
          if (i === "avc")
            ((T = Di(I)),
              (C = T === Ce.NON_IDR_SLICE || T === Ce.SLICE_DPA || T === Ce.IDR),
              (_ = T === Ce.SEI || T === Ce.SPS || T === Ce.PPS || T === Ce.AUD),
              (B = T === Ce.AUD));
          else {
            if (((T = Hi(I)), (((I & 1) << 5) | (f[b + 1] >> 3)) > 0)) {
              h += w;
              continue;
            }
            ((C = T <= pe.RASL_R || (T >= pe.BLA_W_LP && T <= 21)),
              (_ =
                (T >= pe.VPS_NUT && T <= 35) ||
                T === pe.PREFIX_SEI_NUT ||
                (T >= 41 && T <= 44) ||
                (T >= 48 && T <= 55)),
              (B = T === pe.AUD_NUT));
          }
          let R = !1;
          if (C) {
            let M;
            if (i === "avc") {
              const H = new ie(f.subarray(x));
              let W;
              try {
                W = L(H);
              } catch {
                W = null;
              }
              if (W === null || H.getBitsLeft() < 0) {
                this.seekTo(g);
                break;
              }
              ((M = !o || W <= c), (c = W));
            } else M = f[x] >> 7 === 1;
            M && (o ? (R = !0) : (o = !0));
          } else _ && o ? (R = !0) : B && (a = P);
          if (R) {
            const M = P - a;
            return (this.seekTo(a), this.supplyPacket(M, 0));
          }
          h += w;
        }
        if (u < n) break;
      }
      if (o) {
        v(a !== null);
        const u = this.endPos - a;
        return (this.seekTo(a), this.supplyPacket(u, 0));
      }
    } else {
      const i = e.info.codec,
        n = 128;
      for (;;) {
        let s = this.ensureBuffered(n);
        D(s) && (s = await s);
        const a = this.currentPos;
        for (; this.currentPos - a < s; ) {
          const o = this.readU8();
          if (i === "aac") {
            if (o !== 255) continue;
            this.skip(-1);
            const c = this.currentPos;
            let u = this.ensureBuffered(Bt);
            if ((D(u) && (u = await u), u < Bt)) return;
            const l = this.readBytes(Bt),
              f = zi(Je.tempFromBytes(l));
            if (f) {
              this.seekTo(c);
              let d = this.ensureBuffered(f.frameLength);
              return (D(d) && (d = await d), this.supplyPacket(d, (yn * Xe) / e.info.sampleRate));
            } else this.seekTo(c + 1);
          } else if (i === "mp3") {
            if (o !== 255) continue;
            this.skip(-1);
            const c = this.currentPos;
            let u = this.ensureBuffered(rt);
            if ((D(u) && (u = await u), u < rt)) return;
            const l = this.readBytes(rt),
              f = ce(l).getUint32(0),
              d = xr(f, null);
            if (d.header) {
              this.seekTo(c);
              let h = this.ensureBuffered(d.header.totalSize);
              D(h) && (h = await h);
              const p = (d.header.audioSamplesInFrame * Xe) / e.info.sampleRate;
              return this.supplyPacket(h, p);
            } else this.seekTo(c + 1);
          } else if (i === "ac3") {
            if (o !== 11) continue;
            this.skip(-1);
            const c = this.currentPos;
            let u = this.ensureBuffered(5);
            if ((D(u) && (u = await u), u < 5)) return;
            const l = this.readBytes(5);
            if (l[0] !== 11 || l[1] !== 119) {
              this.seekTo(c + 1);
              continue;
            }
            const f = l[4] >> 6,
              d = l[4] & 63;
            if (f === 3 || d > 37) {
              this.seekTo(c + 1);
              continue;
            }
            const h = nl[3 * d + f];
            (v(h !== void 0), this.seekTo(c), (u = this.ensureBuffered(h)), D(u) && (u = await u));
            const p = (sl * Xe) / e.info.sampleRate;
            return this.supplyPacket(u, p);
          } else if (i === "eac3") {
            if (o !== 11) continue;
            this.skip(-1);
            const c = this.currentPos;
            let u = this.ensureBuffered(5);
            if ((D(u) && (u = await u), u < 5)) return;
            const l = this.readBytes(5);
            if (l[0] !== 11 || l[1] !== 119) {
              this.seekTo(c + 1);
              continue;
            }
            let d = ((((l[2] & 7) << 8) | l[3]) + 1) * 2;
            const p = l[4] >> 6 === 3 ? 3 : (l[4] >> 4) & 3,
              g = Dn[p];
            for (;;) {
              this.seekTo(c);
              const S = d + 4;
              let w = this.ensureBuffered(S);
              if ((D(w) && (w = await w), w < S)) break;
              this.seekTo(c + d);
              const P = this.readBytes(4);
              if (P[0] !== 11 || P[1] !== 119 || P[2] >> 6 !== 1) break;
              d += 2 * ((((P[2] & 7) << 8) | P[3]) + 1);
            }
            (this.seekTo(c), (u = this.ensureBuffered(d)), D(u) && (u = await u));
            const k = (g * 256 * Xe) / e.info.sampleRate;
            return this.supplyPacket(u, k);
          } else if (i === "dts") {
            if (o !== 127 && o !== 100) continue;
            this.skip(-1);
            const c = this.currentPos;
            let u = this.ensureBuffered(ir);
            if ((D(u) && (u = await u), u < ir)) return;
            const l = this.readBytes(ir),
              f = $a(l);
            let d = f ? null : rr(l);
            if (!f && !d) {
              this.seekTo(c + 1);
              continue;
            }
            if (d && !d.asset) {
              this.seekTo(c);
              const m = Math.min(d.frameSize, ul);
              let k = this.ensureBuffered(m);
              (D(k) && (k = await k), (d = rr(this.readBytes(k)) ?? d));
            }
            let h = f ? f.frameSize : d.frameSize;
            if (f) {
              let m = Math.ceil(f.frameSize / 4) * 4;
              for (;;) {
                this.seekTo(c);
                const k = m + dn;
                let S = this.ensureBuffered(k);
                if ((D(S) && (S = await S), S < k)) break;
                this.seekTo(c + m);
                const w = rr(this.readBytes(dn));
                if (!w) break;
                ((m += w.frameSize), (h = m));
              }
            }
            const p = (f == null ? void 0 : f.sampleCount) ?? ((t = d.asset) == null ? void 0 : t.sampleCount);
            if (p === void 0) {
              this.seekTo(c + 1);
              continue;
            }
            (this.seekTo(c), (u = this.ensureBuffered(h)), D(u) && (u = await u));
            const g = (p * Xe) / e.info.sampleRate;
            return this.supplyPacket(u, g);
          } else throw new Error("Unhandled.");
        }
        if (s < n) break;
      }
    }
  }
  supplyPacket(e, t) {
    const i = Ai(this.pesPacketDataStartPositions, (p) => p <= this.currentPos);
    v(i !== -1);
    const n = this.pesPackets[i],
      s = this.pesPacketDataStartPositions[i];
    let a;
    if (this.lastSuppliedPesPacket === n) (v(this.nextPts !== null), (a = this.nextPts));
    else {
      if (n.pts === null) throw new Error(So);
      ((a = n.pts), bn(this.elementaryStream, n));
    }
    ((this.lastSuppliedPesPacket = n), (this.nextPts = a + t));
    const o = n.sectionStartPos,
      c = o + (this.currentPos - s),
      u = this.readBytes(e).slice();
    let l = n.randomAccessIndicator;
    if (l === 0 && !this.elementaryStream.canBeTrustedWithKeyPackets) {
      if (this.elementaryStream.info.type === "audio") l = 1;
      else if (this.elementaryStream.info.decoderConfig) {
        const p = Fn(this.elementaryStream.info.codec, this.elementaryStream.info.decoderConfig, u) === "key";
        l = Number(p);
      }
    }
    const f = Math.round(a);
    this.suppliedPacket = {
      pts: f,
      intrinsicDuration: Math.round(a + t) - f,
      data: u,
      sequenceNumber: c,
      sectionStartPos: o,
      randomAccessIndicator: l,
    };
    const d = this.currentPos - this.scratchStartPos;
    (this.scratch.copyWithin(0, d, this.endPos - this.scratchStartPos), (this.scratchStartPos = this.currentPos));
    const h = Ai(this.pesPacketDataStartPositions, (p) => p <= this.currentPos);
    (this.pesPackets.splice(0, h), this.pesPacketDataStartPositions.splice(0, h));
  }
}
class jr {
  constructor(e, t) {
    ((this.decodeOrderPackets = []),
      (this.reorderBuffer = []),
      (this.presentationOrderPackets = []),
      (this.reachedEnd = !1),
      (this.lastDuration = 0),
      (this.backing = e),
      (this.context = t),
      (this.reorderSize = e.getReorderSize()),
      v(this.reorderSize >= 0));
  }
  async readNext() {
    if (this.decodeOrderPackets.length === 0 && !(await this.readNextPacket())) return null;
    await this.ensureCurrentPacketHasNext();
    const e = this.decodeOrderPackets[0],
      t = this.presentationOrderPackets.indexOf(e);
    let i;
    for (
      t !== -1 && t < this.presentationOrderPackets.length - 1
        ? ((i = this.presentationOrderPackets[t + 1].pts - e.pts), (this.lastDuration = i))
        : e.intrinsicDuration > 0
          ? (i = e.intrinsicDuration)
          : t > 0
            ? (i = e.pts - this.presentationOrderPackets[t - 1].pts)
            : (i = this.lastDuration),
        this.decodeOrderPackets.shift();
      this.presentationOrderPackets.length > 0;

    ) {
      const n = this.presentationOrderPackets[0];
      if (this.decodeOrderPackets.includes(n)) break;
      this.presentationOrderPackets.shift();
    }
    return { packet: e, duration: i };
  }
  async readNextPacket() {
    if (this.reachedEnd) return !1;
    let e;
    return (
      this.context.suppliedPacket
        ? (e = this.context.suppliedPacket)
        : (await this.context.markNextPacket(), (e = this.context.suppliedPacket)),
      (this.context.suppliedPacket = null),
      e
        ? (this.decodeOrderPackets.push(e), this.processPacketThroughReorderBuffer(e), !0)
        : ((this.reachedEnd = !0), this.flushReorderBuffer(), !1)
    );
  }
  async ensureCurrentPacketHasNext() {
    const e = this.decodeOrderPackets[0];
    for (v(e); ; ) {
      const t = this.presentationOrderPackets.indexOf(e);
      if (
        (t !== -1 && t <= this.presentationOrderPackets.length - 2) ||
        this.decodeOrderPackets.length > 4 * (this.reorderSize + 1) ||
        !(await this.readNextPacket())
      )
        break;
    }
  }
  processPacketThroughReorderBuffer(e) {
    if ((this.reorderBuffer.push(e), this.reorderBuffer.length > this.reorderSize)) {
      let t = 0;
      for (let n = 1; n < this.reorderBuffer.length; n++)
        this.reorderBuffer[n].pts < this.reorderBuffer[t].pts && (t = n);
      const i = this.reorderBuffer[t];
      (this.presentationOrderPackets.push(i), this.reorderBuffer.splice(t, 1));
    }
  }
  flushReorderBuffer() {
    (this.reorderBuffer.sort((e, t) => e.pts - t.pts),
      this.presentationOrderPackets.push(...this.reorderBuffer),
      (this.reorderBuffer.length = 0));
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const wo = "application/vnd.apple.mpegurl",
  Ms = "#EXT-X-STREAM-INF:",
  Ds = "#EXT-X-I-FRAME-STREAM-INF:",
  Os = "#EXT-X-MEDIA:",
  mr = "#EXT-X-DEFINE:",
  Sn = "#EXTINF:",
  Ns = "#EXT-X-MAP:",
  zs = "#EXT-X-KEY:",
  Us = "#EXT-X-MEDIA-SEQUENCE:",
  Hs = "#EXT-X-BYTERANGE:",
  Ls = "#EXT-X-PROGRAM-DATE-TIME:",
  Eu = "#EXT-X-DISCONTINUITY",
  Vs = "#EXT-X-DISCONTINUITY-SEQUENCE:",
  qs = "#EXT-X-TARGETDURATION:",
  Bu = "#EXT-X-ENDLIST",
  Ws = "#EXT-X-PLAYLIST-TYPE:",
  Ru = "#EXT-X-I-FRAMES-ONLY",
  Qt = "com.apple.streaming.transportStreamTimestamp",
  To = (r) => r.length === 0 || (r.startsWith("#") && !r.startsWith("#EXT"));
class ui {
  constructor(e, t) {
    this._attributes = {};
    let i = "",
      n = "",
      s = !1,
      a = !1,
      o = !1;
    const c = () => {
      if (!i) return;
      const u = i.trim().toLowerCase();
      Object.prototype.hasOwnProperty.call(this._attributes, u) &&
        $._warn(`Duplicate AttributeName "${u}"; using last value`);
      const l = o || n.startsWith("0x") || n.startsWith("0X");
      ((this._attributes[u] = l && t ? t.substitute(n) : n), (i = ""), (n = ""), (s = !1), (o = !1));
    };
    for (let u = 0; u < e.length; u++) {
      const l = e[u];
      l === '"'
        ? (s && !a && n.length === 0 && (o = !0), (a = !a))
        : l === "=" && !s && !a
          ? (s = !0)
          : l === "," && !a
            ? c()
            : s
              ? (n += l)
              : (i += l);
    }
    if (a) throw new Error("Invalid M3U8 file; unterminated quoted-string AttributeValue.");
    c();
  }
  get(e) {
    return this._attributes[e.toLowerCase()] ?? null;
  }
  getAsNumber(e) {
    const t = this.get(e);
    if (t === null) return null;
    const i = Number(t);
    return Number.isFinite(i) ? i : null;
  }
  merge(e) {
    Object.assign(this._attributes, e._attributes);
  }
}
const Au = /^[A-Za-z0-9_-]+$/,
  Fu = /\{\$([A-Za-z0-9_-]+)\}/g,
  Mu = 2 ** 26;
class xo {
  constructor(e, t) {
    ((this.playlistPath = e),
      (this.importedVariables = t),
      (this.variables = new Map()),
      (this.totalSubstitutedLength = 0));
  }
  define(e) {
    var o;
    const t = new ui(e, this),
      i = t.get("name"),
      n = t.get("import"),
      s = t.get("queryparam");
    if ([i, n, s].filter((c) => c !== null).length !== 1)
      throw new Error("Invalid #EXT-X-DEFINE tag; exactly one of NAME, IMPORT, or QUERYPARAM must be present.");
    if (i !== null) {
      const c = t.get("value");
      if (c === null) throw new Error("Invalid #EXT-X-DEFINE tag; NAME requires VALUE.");
      this.set(i, c);
    } else if (n !== null) {
      const c = (o = this.importedVariables) == null ? void 0 : o.get(n);
      if (c === void 0) throw new Error(`Invalid #EXT-X-DEFINE tag; cannot import undefined variable "${n}".`);
      this.set(n, c);
    } else if (s !== null) {
      const c = Pc(this.playlistPath, s);
      if (c === null) throw new Error(`Invalid #EXT-X-DEFINE tag; query parameter "${s}" is missing.`);
      this.set(s, c);
    }
  }
  substitute(e) {
    return e.replaceAll(Fu, (t, i) => {
      const n = this.variables.get(i);
      if (n === void 0) throw new Error(`Invalid M3U8 file; variable "${i}" is referenced before being defined.`);
      if (((this.totalSubstitutedLength += n.length), this.totalSubstitutedLength > Mu))
        throw new Error("Invalid M3U8 file; variable substitution produces an excessive amount of data.");
      return n;
    });
  }
  get(e) {
    return this.variables.get(e);
  }
  set(e, t) {
    if (!Au.test(e)) throw new Error(`Invalid #EXT-X-DEFINE tag; invalid variable name "${e}".`);
    if (this.variables.has(e)) throw new Error(`Invalid #EXT-X-DEFINE tag; variable "${e}" is already defined.`);
    this.variables.set(e, t);
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ class Du {
  constructor(e, t, i) {
    ((this.nextInputCacheAge = 0),
      (this.inputCache = []),
      (this.trackBackingsPromise = null),
      (this.firstSegment = null),
      (this.hasOnlyKeyPackets = !1),
      (this.learnedSegmentTimestampOffset = null),
      (this.segmentMediaOffsets = new WeakMap()),
      (this.input = e),
      (this.path = t),
      (this.trackDeclarations = i));
  }
  async getDurationFromMetadata(e) {
    const t = await this.getSegmentAt(1 / 0, { skipLiveWait: e.skipLiveWait });
    return t ? t.timestamp + (await this.getFirstSegmentTimestampOffset()) + t.duration : null;
  }
  async getUnixTimeForTimestamp(e) {
    let t = await this.getSegmentAt(e, { skipLiveWait: !0 });
    if ((t ?? (t = await this.getFirstSegment({})), !t || t.unixEpochTimestamp === null)) return null;
    const i = e - (t.timestamp + (await this.getFirstSegmentTimestampOffset()));
    return t.unixEpochTimestamp + i;
  }
  async getTrackBackings() {
    return (
      this.trackBackingsPromise ??
      (this.trackBackingsPromise = (async () => {
        const e = [];
        if (this.trackDeclarations) {
          for (const t of this.trackDeclarations)
            if (t.type === "video") {
              const i = xi(e, (n) => n.getType() === "video") + 1;
              e.push(new js(this, t, i));
            } else if (t.type === "audio") {
              const i = xi(e, (n) => n.getType() === "audio") + 1;
              e.push(new Ks(this, t, i));
            }
        } else {
          if (((this.firstSegment = await this.getFirstSegment({})), !this.firstSegment)) return [];
          const i = await this.getInputForSegment(this.firstSegment.initSegment ?? this.firstSegment).getTracks();
          for (const n of i)
            if (n.type === "video") {
              const s = xi(e, (a) => a.getType() === "video") + 1;
              e.push(new js(this, { type: "video" }, s));
            } else if (n.type === "audio") {
              const s = xi(e, (a) => a.getType() === "audio") + 1;
              e.push(new Ks(this, { type: "audio" }, s));
            }
        }
        return e;
      })())
    );
  }
  getMediaOffset(e, t) {
    let i = this.segmentMediaOffsets.get(e);
    return (
      i ||
      ((i = (async () => {
        const n = await this.getRawTimestampOffset(t);
        if (n === null) return e.timestamp;
        let s = n + (await this.getMediaOffsetForDiscontinuity(e.discontinuityNumber));
        const a = this.getTimestampWrapPeriod();
        if (a < 1 / 0) {
          const o = await Un(t);
          if (o !== null) {
            const c = o + s;
            s += a * Math.round((e.timestamp - c) / a);
          }
        }
        return s;
      })()),
      this.segmentMediaOffsets.set(e, i),
      i)
    );
  }
  dispose() {
    for (const e of this.inputCache) e.input.dispose();
    this.inputCache.length = 0;
  }
}
const Un = async (r) => {
  const e = await r.getTracks(),
    t = [...e.filter((i) => i.type === "video"), ...e.filter((i) => i.type !== "video")];
  for (const i of t) {
    const n = await i.getFirstTimestampOrNull();
    if (n !== null) return n;
  }
  return null;
};
class Po {
  constructor(e, t, i) {
    ((this.packetInfos = new WeakMap()),
      (this.hydrationPromise = null),
      (this.metadataInputTrack = null),
      (this.segmentedInput = e),
      (this.decl = t),
      (this.number = i));
  }
  hydrate() {
    return (
      this.hydrationPromise ??
      (this.hydrationPromise = (async () => {
        const e = await this.getFirstSegment();
        let t = null;
        if (e.initSegment)
          t =
            (await this.segmentedInput.getInputForSegment(e.initSegment).getTracks()).find(
              (n) => n.type === this.decl.type && n.number === this.number,
            ) ?? null;
        else {
          let i = e;
          for (
            ;
            i &&
            ((t =
              (await this.segmentedInput.getInputForSegment(i).getTracks()).find(
                (a) => a.type === this.decl.type && a.number === this.number,
              ) ?? null),
            !t);

          )
            i = await this.segmentedInput.getNextSegment(i, {});
        }
        if (!t) throw new Error("No matching track found in underlying media data.");
        this.metadataInputTrack = t;
      })())
    );
  }
  getType() {
    return this.decl.type;
  }
  getNumber() {
    return this.number;
  }
  delegate(e) {
    return this.metadataInputTrack ? e() : this.hydrate().then(e);
  }
  async getDecoderConfig() {
    return this.delegate(() => this.metadataInputTrack._backing.getDecoderConfig());
  }
  getHasOnlyKeyPackets() {
    return this.delegate(() => {
      var e, t;
      return (
        this.segmentedInput.hasOnlyKeyPackets ||
        (((t = (e = this.metadataInputTrack._backing).getHasOnlyKeyPackets) == null ? void 0 : t.call(e)) ?? null)
      );
    });
  }
  getPairingMask() {
    return 1n;
  }
  getCodec() {
    return this.delegate(() => this.metadataInputTrack._backing.getCodec());
  }
  getInternalCodecId() {
    return this.delegate(() => this.metadataInputTrack._backing.getInternalCodecId());
  }
  getDisposition() {
    return this.delegate(() => this.metadataInputTrack._backing.getDisposition());
  }
  getLanguageCode() {
    return this.delegate(() => this.metadataInputTrack._backing.getLanguageCode());
  }
  getName() {
    return this.delegate(() => this.metadataInputTrack._backing.getName());
  }
  getTimeResolution() {
    return this.delegate(() => this.metadataInputTrack._backing.getTimeResolution());
  }
  async isRelativeToUnixEpoch() {
    const e = await this.getFirstSegment();
    return e.unixEpochTimestamp === e.timestamp;
  }
  getUnixTimeForTimestamp(e) {
    return this.segmentedInput.getUnixTimeForTimestamp(e);
  }
  getBitrate() {
    return this.delegate(() => this.metadataInputTrack._backing.getBitrate());
  }
  getAverageBitrate() {
    return this.delegate(() => this.metadataInputTrack._backing.getAverageBitrate());
  }
  getDurationFromMetadata(e) {
    return this.segmentedInput.getDurationFromMetadata(e);
  }
  getLiveRefreshInterval() {
    return this.segmentedInput.getLiveRefreshInterval();
  }
  async createAdjustedPacket(e, t, i) {
    v(e.sequenceNumber >= 0);
    const n = await this.getFirstSegment(),
      s = await this.segmentedInput.getMediaOffset(t, i.input),
      a = t.timestamp - n.timestamp,
      o = e.clone({
        timestamp: Ia(e.timestamp + s, await i.getTimeResolution()),
        sequenceNumber: Math.floor(1e8 * a) + e.sequenceNumber,
      });
    return (this.packetInfos.set(o, { segment: t, track: i, sourcePacket: e }), o);
  }
  async getFirstPacket(e) {
    const t = await this.getFirstSegment();
    this.segmentedInput.getMediaOffsetForDiscontinuity(t.discontinuityNumber).catch(() => {});
    let i = t;
    for (; i; ) {
      const a = (await this.segmentedInput.getInputForSegment(i).getTracks()).find(
        (o) => o.type === this.decl.type && o.number === this.number,
      );
      if (a) {
        const o = await a._backing.getFirstPacket(e);
        if (o) return this.createAdjustedPacket(o, i, a);
      }
      i = await this.segmentedInput.getNextSegment(i, { skipLiveWait: e.skipLiveWait });
    }
    return null;
  }
  async getFirstSegment() {
    var e;
    if (
      ((e = this.segmentedInput).firstSegment ?? (e.firstSegment = await this.segmentedInput.getFirstSegment({})),
      !this.segmentedInput.firstSegment)
    )
      throw new Error("Missing first segment, can't retrieve track.");
    return this.segmentedInput.firstSegment;
  }
  getNextPacket(e, t) {
    return this._getNextInternal(e, t, !1);
  }
  getNextKeyPacket(e, t) {
    return this._getNextInternal(e, t, !0);
  }
  async _getNextInternal(e, t, i) {
    const n = this.packetInfos.get(e);
    if (!n) throw new Error("Packet was not created from this track.");
    const s = i
      ? await n.track._backing.getNextKeyPacket(n.sourcePacket, t)
      : await n.track._backing.getNextPacket(n.sourcePacket, t);
    if (s) return this.createAdjustedPacket(s, n.segment, n.track);
    let a = n.segment;
    for (;;) {
      const o = await this.segmentedInput.getNextSegment(a, { skipLiveWait: t.skipLiveWait });
      if (!o) return null;
      const l = (await this.segmentedInput.getInputForSegment(o).getTracks()).find(
        (d) => d.type === n.track.type && d.number === n.track.number,
      );
      if (!l) {
        a = o;
        continue;
      }
      let f = await l._backing.getFirstPacket(t);
      if ((f && i && f.type !== "key" && (f = await l._backing.getNextKeyPacket(f, t)), !f)) {
        a = o;
        continue;
      }
      return this.createAdjustedPacket(f, o, l);
    }
  }
  getPacket(e, t) {
    return this._getPacketInternal(e, t, !1);
  }
  getKeyPacket(e, t) {
    return this._getPacketInternal(e, t, !0);
  }
  async _getPacketInternal(e, t, i) {
    let n = await this.segmentedInput.getSegmentAt(e, { skipLiveWait: t.skipLiveWait });
    if ((n ?? (n = await this.segmentedInput.getFirstSegment({})), !n)) return null;
    for (this.segmentedInput.getMediaOffsetForDiscontinuity(n.discontinuityNumber).catch(() => {}); n; ) {
      const s = this.segmentedInput.getInputForSegment(n),
        o = (await s.getTracks()).find((h) => h.type === this.decl.type && h.number === this.number);
      if (!o) {
        n = await this.segmentedInput.getPreviousSegment(n, { skipLiveWait: t.skipLiveWait });
        continue;
      }
      const c = await this.segmentedInput.getMediaOffset(n, s),
        u =
          this.segmentedInput.learnedSegmentTimestampOffset === null
            ? await o._backing.getFirstPacket({ ...t, metadataOnly: !0 })
            : null;
      if (u) {
        const h = u.timestamp + c;
        this.segmentedInput.learnedSegmentTimestampOffset = h - n.timestamp;
        const p = e - h;
        if (p < -n.duration || p >= 2 * n.duration) {
          const g = await this.segmentedInput.getSegmentAt(e, { skipLiveWait: t.skipLiveWait });
          if (g !== n) {
            n = g;
            continue;
          }
        }
      }
      const l = Xs(e, c, await o.getTimeResolution()),
        f = i ? await o._backing.getKeyPacket(l, t) : await o._backing.getPacket(l, t);
      if (!f) {
        n = await this.segmentedInput.getPreviousSegment(n, { skipLiveWait: t.skipLiveWait });
        continue;
      }
      const d = i ? await o._backing.getPacket(l, { ...t, metadataOnly: !0 }) : f;
      if ((v(d), l >= d.timestamp + d.duration)) {
        const h = await this.segmentedInput.getNextSegment(n, { skipLiveWait: t.skipLiveWait });
        if (h) {
          const p = this.segmentedInput.getInputForSegment(h),
            m = (await p.getTracks()).find((S) => S.type === this.decl.type && S.number === this.number);
          let k = m ? await m._backing.getFirstPacket({ ...t, metadataOnly: !0 }) : null;
          if (
            (k && i && k.type !== "key" && (k = await m._backing.getNextKeyPacket(k, { ...t, metadataOnly: !0 })), k)
          ) {
            const S = await this.segmentedInput.getMediaOffset(h, p),
              w = Xs(e, S, await m.getTimeResolution());
            if (k.timestamp <= w) {
              n = h;
              continue;
            }
          }
        }
      }
      return this.createAdjustedPacket(f, n, o);
    }
    return null;
  }
}
const Xs = (r, e, t) => (Math.floor(nt(t * r)) - Math.round(t * e)) / t;
class js extends Po {
  getType() {
    return "video";
  }
  getCodec() {
    return this.delegate(() => this.metadataInputTrack._backing.getCodec());
  }
  getCodedWidth() {
    return this.delegate(() => this.metadataInputTrack._backing.getCodedWidth());
  }
  getCodedHeight() {
    return this.delegate(() => this.metadataInputTrack._backing.getCodedHeight());
  }
  getSquarePixelWidth() {
    return this.delegate(() => this.metadataInputTrack._backing.getSquarePixelWidth());
  }
  getSquarePixelHeight() {
    return this.delegate(() => this.metadataInputTrack._backing.getSquarePixelHeight());
  }
  getTransformationMatrix() {
    return this.delegate(() => this.metadataInputTrack._backing.getTransformationMatrix());
  }
  async getColorSpace() {
    return this.delegate(() => this.metadataInputTrack._backing.getColorSpace());
  }
  async canBeTransparent() {
    return this.delegate(() => this.metadataInputTrack._backing.canBeTransparent());
  }
  async getDecoderConfig() {
    return this.delegate(() => this.metadataInputTrack._backing.getDecoderConfig());
  }
}
class Ks extends Po {
  getType() {
    return "audio";
  }
  getCodec() {
    return this.delegate(() => this.metadataInputTrack._backing.getCodec());
  }
  getNumberOfChannels() {
    return this.delegate(() => this.metadataInputTrack._backing.getNumberOfChannels());
  }
  getSampleRate() {
    return this.delegate(() => this.metadataInputTrack._backing.getSampleRate());
  }
  async getDecoderConfig() {
    return this.delegate(() => this.metadataInputTrack._backing.getDecoderConfig());
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ Pn();
const Io = 0,
  Co = 1 / 0;
class yt extends Cn {
  constructor() {
    (super(),
      (this._disposed = !1),
      (this._refCount = 0),
      (this._usedForHls = !1),
      (this._refFinalizationRegistry = null),
      (this._sizePromise = null),
      (this.onread = null),
      typeof FinalizationRegistry < "u" &&
        (this._refFinalizationRegistry = new FinalizationRegistry((e) => {
          e._decrementRefCount();
        })));
  }
  async getSizeOrNull() {
    if (this._disposed) throw new Ee();
    return (
      this._sizePromise ??
      (this._sizePromise = (async () => {
        let e = this._getFileSize();
        return (e !== void 0 || (await this._read(0, 1, Io, Co), (e = this._getFileSize()), v(e !== void 0)), e);
      })())
    );
  }
  async getSize() {
    if (this._disposed) throw new Ee();
    const e = await this.getSizeOrNull();
    if (e === null) throw new Error("Cannot determine the size of an unsized source.");
    return e;
  }
  slice(e, t) {
    if (!Number.isInteger(e) || e < 0) throw new TypeError("offset must be a non-negative integer.");
    if (t !== void 0 && (!Number.isInteger(t) || t < 0))
      throw new TypeError("length, when provided, must be a non-negative integer.");
    return new qu(this, e, t);
  }
  _dispatchRead(e, t) {
    var i;
    ((i = this.onread) == null || i.call(this, e, t), this._emit("read", { start: e, end: t }));
  }
  ref() {
    return new Hn(this);
  }
  _incrementRefCount() {
    this._refCount++;
  }
  _decrementRefCount() {
    (this._refCount--, this._refCount === 0 && (this._dispose(), (this._disposed = !0)));
  }
}
class Hn {
  constructor(e) {
    var t;
    if (((this._freed = !1), e._disposed)) throw new Error("Cannot ref a disposed source.");
    (e._incrementRefCount(), (t = e._refFinalizationRegistry) == null || t.register(this, e, this), (this._source = e));
  }
  get source() {
    if (!this._source) throw new Error("Can't get source; ref has already been freed.");
    return this._source;
  }
  get freed() {
    return this._freed;
  }
  free() {
    var t;
    if (this._freed) throw new Error("Illegal operation: double free on SourceRef.");
    const e = this.source;
    (v(e._refCount > 0),
      e._decrementRefCount(),
      (t = e._refFinalizationRegistry) == null || t.unregister(this),
      (this._freed = !0),
      (this._source = null));
  }
  [Symbol.dispose]() {
    this.freed || this.free();
  }
}
class hi extends yt {
  constructor(e, t) {
    if (typeof e != "string") throw new TypeError("rootPath must be a string.");
    if (typeof t != "function") throw new TypeError("requestHandler must be a function.");
    (super(), (this.rootPath = e), (this.requestHandler = t));
  }
  _resolveRequest(e) {
    const t = this.requestHandler(e),
      i = (n) => {
        var a;
        if (!(n instanceof yt || n instanceof Hn))
          throw new TypeError("requestHandler must return or resolve to a Source or SourceRef.");
        const s = n instanceof yt ? n.ref() : n;
        return ((a = s.source)._usedForHls || (a._usedForHls = this._usedForHls), s);
      };
    return D(t) ? t.then(i) : i(t);
  }
}
const Gs = (r, e) => r.path === e.path;
class Ou extends hi {
  constructor() {
    (super(...arguments), (this._root = null), (this._rootRequest = null), (this._removeRootReadListener = null));
  }
  _read(e, t, i, n) {
    if (!this._root) {
      if (!this._rootRequest) {
        const a = this._resolveRequest({ path: this.rootPath, isRoot: !0 }),
          o = (c) => {
            const u = c instanceof yt ? c.ref() : c;
            return (
              (this._root = u),
              (this._rootRequest = null),
              (this._removeRootReadListener = u.source.on("read", ({ start: l, end: f }) => {
                this._dispatchRead(l, f);
              })),
              u
            );
          };
        D(a) ? (this._rootRequest = a.then(o)) : (o(a), v(this._root));
      }
      if (this._rootRequest) return this._rootRequest.then(() => this._read(e, t, i, n));
    }
    const s = this._root.source;
    return t > (s._getFileSize() ?? 1 / 0) ? null : s._read(e, t, i, n);
  }
  _getFileSize() {
    if (this._root) return this._root.source._getFileSize();
  }
  _dispose() {
    this._root
      ? (this._removeRootReadListener(), this._root.free())
      : this._rootRequest &&
        this._rootRequest
          .then((e) => {
            (this._removeRootReadListener(), e.free());
          })
          .catch(() => {});
  }
}
typeof FinalizationRegistry < "u" &&
  new FinalizationRegistry((r) => {
    r.cancel().catch(() => {});
  });
const Nu = 0.5 * 2 ** 20,
  zu = (r, e, t) => {
    if (
      e instanceof Error &&
      (e.message.includes("Failed to fetch") ||
        e.message.includes("Load failed") ||
        e.message.includes("NetworkError when attempting to fetch resource")) &&
      typeof window < "u"
    ) {
      let n = null;
      try {
        typeof window < "u" &&
          typeof window.location < "u" &&
          (n = new URL(t instanceof Request ? t.url : t, window.location.href).origin);
      } catch {}
      if (
        (typeof navigator < "u" && typeof navigator.onLine == "boolean" ? navigator.onLine : !0) &&
        n !== null &&
        n !== window.location.origin
      )
        return (
          $._warn(
            "Request will not be retried because a CORS error was suspected due to different origins. You can modify this behavior by providing your own function for the 'getRetryDelay' option.",
          ),
          null
        );
    }
    return Math.min(2 ** (r - 2), 16);
  },
  $s = new Set();
class Ln extends hi {
  constructor(e, t = {}) {
    var a;
    if (typeof e != "string" && !(e instanceof URL) && !(typeof Request < "u" && e instanceof Request))
      throw new TypeError("url must be a string, URL or Request.");
    if (!t || typeof t != "object") throw new TypeError("options must be an object.");
    if (t.requestInit !== void 0 && (!t.requestInit || typeof t.requestInit != "object"))
      throw new TypeError("options.requestInit, when provided, must be an object.");
    if (t.getRetryDelay !== void 0 && typeof t.getRetryDelay != "function")
      throw new TypeError("options.getRetryDelay, when provided, must be a function.");
    if (t.maxCacheSize !== void 0 && (!Sr(t.maxCacheSize) || t.maxCacheSize < 0))
      throw new TypeError("options.maxCacheSize, when provided, must be a non-negative number.");
    if (t.parallelism !== void 0 && (!Number.isInteger(t.parallelism) || t.parallelism < 1))
      throw new TypeError("options.parallelism, when provided, must be a positive number.");
    if (t.fetchFn !== void 0 && typeof t.fetchFn != "function")
      throw new TypeError("options.fetchFn, when provided, must be a function.");
    if (t.handleUnhandledError !== void 0 && typeof t.handleUnhandledError != "function")
      throw new TypeError("options.handleUnhandledError, when provided, must be a function.");
    const i = e instanceof Request ? e.url : e instanceof URL ? e.href : e;
    (super(i, (o) => new Ln(o.path, { ...this._options, requestInit: this._requestInit })),
      (this._offset = 0),
      (this._length = null),
      (this._fileSizeDetermined = !1),
      (this._sequentialBacking = null),
      (this._abortControllers = new Map()),
      (this._sequentialAbortController = null),
      (this._url = e),
      (this._options = t),
      (this._getRetryDelay = t.getRetryDelay ?? zu),
      (this._requestInit = { ...t.requestInit }));
    let n = null;
    if ((a = t.requestInit) != null && a.headers) {
      const o = { ...an(t.requestInit.headers) },
        c = Object.keys(o).find((u) => u.toLowerCase() === "range");
      c !== void 0 && ((n = o[c]), delete o[c], (this._requestInit.headers = o));
    }
    if (e instanceof Request) {
      let o = e;
      const c = e.headers.get("Range");
      (c !== null && (n ?? (n = c), (o = new Request(e)), o.headers.delete("Range"), (this._url = o)),
        (this._requestInit = {
          cache: o.cache,
          credentials: o.credentials,
          integrity: o.integrity,
          keepalive: o.keepalive,
          mode: o.mode === "navigate" ? void 0 : o.mode,
          redirect: o.redirect,
          referrer: o.referrer,
          referrerPolicy: o.referrerPolicy,
          ...this._requestInit,
        }),
        (this._requestInit.headers = Mr({ headers: o.headers }, this._requestInit).headers));
    }
    if (n !== null) {
      const o = Hu(n);
      o && ((this._offset = o.offset), (this._length = o.length));
    }
    const s = 2;
    this._orchestrator = new Vu({
      maxCacheSize: t.maxCacheSize ?? 64 * 2 ** 20,
      maxWorkerCount: t.parallelism ?? s,
      runWorker: this._runWorker.bind(this),
      onIdleWorkerRemoved: (o) => {
        var c;
        ((c = this._abortControllers.get(o)) == null || c.abort(), this._abortControllers.delete(o));
      },
      prefetchProfile: Lu.network,
      handleUnhandledError: t.handleUnhandledError,
    });
  }
  _getFileSize() {
    if (!this._fileSizeDetermined) return this._length !== null ? this._length : void 0;
    const e = this._sequentialBacking ? this._sequentialBacking._endIndex : this._orchestrator.fileSize;
    return e === null ? (this._length !== null ? this._length : null) : Fi(e - this._offset, 0, this._length ?? 1 / 0);
  }
  _read(e, t, i, n) {
    if (this._length !== null && t > this._length) return null;
    const s = this._offset,
      a = this._sequentialBacking
        ? this._sequentialBacking._read(s + e, s + t)
        : this._orchestrator.read(s + e, s + t, Math.max(s + i, s), s + Math.min(n, this._length ?? 1 / 0)),
      o = (c) => (c ? ((c.offset -= this._offset), c) : null);
    return D(a) ? a.then(o) : o(a);
  }
  async _runWorker(e) {
    var n, s;
    let t = 0;
    const i = this._length !== null ? this._offset + this._length - 1 : "";
    for (;;) {
      if (e.aborted) {
        this._orchestrator.signalWorkerStoppedRunning(e);
        return;
      }
      const a = new AbortController();
      this._abortControllers.set(e, a);
      const o = await rs(
          this._options.fetchFn ?? fetch,
          this._url,
          Mr(this._requestInit, { headers: { Range: `bytes=${e.currentPos}-${i}` }, signal: a.signal }),
          this._getRetryDelay,
          () => a.signal.aborted,
        ),
        c = o.status === 416 ? /^bytes \*\/(\d+)$/.exec(o.headers.get("Content-Range") ?? "") : null;
      let u = null;
      if (
        (c ? (u = Number(c[1])) : o.status === 416 && e.currentPos > e.startPos && (u = e.currentPos),
        u !== null && u <= e.currentPos)
      ) {
        ((n = o.body) == null || n.cancel().catch(() => {}),
          this._orchestrator.fileSize === null && this._orchestrator.supplyFileSize(u),
          (this._fileSizeDetermined = !0),
          this._orchestrator.onWorkerFinished(e));
        return;
      }
      if (!o.ok)
        throw (
          (s = o.body) == null || s.cancel().catch(() => {}),
          new Error(`Error fetching ${this.rootPath}: ${o.status} ${o.statusText}`)
        );
      o.redirected && (this.rootPath = o.url);
      e: if (
        this._orchestrator.fileSize === null &&
        !o.headers.has("Content-Encoding") &&
        (o.status === 206 || o.type === "basic")
      ) {
        const d = o.headers.get("Content-Range");
        if (d) {
          const p = /\/(\d+)/.exec(d);
          if (p) {
            this._orchestrator.supplyFileSize(Number(p[1]));
            break e;
          }
        }
        const h = o.headers.get("Content-Length");
        if (h) {
          const p = o.status === 206 ? e.currentPos : 0;
          this._orchestrator.supplyFileSize(p + Number(h));
        }
      }
      if (((this._fileSizeDetermined = !0), !o.body))
        throw new Error(
          "Missing HTTP response body stream. The used fetch function must provide the response body as a ReadableStream.",
        );
      if (o.status !== 206) {
        if (this._sequentialBacking) {
          o.body.cancel().catch(() => {});
          return;
        }
        if (!this._usedForHls) {
          const d = new URL(
            o.url || (this._url instanceof Request ? this._url.url : this._url),
            typeof window < "u" ? window.location.href : void 0,
          );
          d.origin !== "null" &&
            !(d.pathname.endsWith(".m3u8") || d.pathname.endsWith(".m3u")) &&
            ($s.has(d.origin) ||
              ($._warn(
                `HTTP server (origin ${d.origin}) did not respond to a range request with 206 Partial Content, meaning the resource will now be streamed sequentially, with old data being evicted from the cache. Reads into evicted regions will throw. To enable efficient media file streaming across a network, please make sure your server supports range requests. Alternatively, set maxCacheSize to Infinity in the UrlSource options to keep the entire resource in memory.`,
              ),
              $s.add(d.origin)));
        }
        (this._abortControllers.delete(e), this._transitionToSequentialMode(o.body, a));
        return;
      }
      const l = o.body.getReader(),
        f = e.currentPos;
      for (;;) {
        if (e.currentPos >= e.targetPos || e.aborted) {
          (a.abort(), this._orchestrator.signalWorkerStoppedRunning(e));
          return;
        }
        let d;
        try {
          d = await l.read();
        } catch (g) {
          if (a.signal.aborted) throw g;
          const m = this._getRetryDelay(++t, g, this._url);
          if (m !== null) {
            ($._error("Error while reading response stream. Attempting to resume.", g), await vi(1e3 * m));
            break;
          } else throw g;
        }
        if (e.aborted) continue;
        const { done: h, value: p } = d;
        if (h) {
          if (e.currentPos >= e.targetPos) {
            this._orchestrator.onWorkerFinished(e);
            return;
          }
          if (!e.strictTarget && (e.currentPos === f || o.headers.has("Content-Encoding"))) {
            this._orchestrator.onWorkerFinished(e);
            return;
          }
          if (e.currentPos > f) break;
          t++;
          const g = new Error("Range response ended without delivering any data."),
            m = this._getRetryDelay(t, g, this._url);
          if (m === null) throw g;
          ($._error("Retrying range request that ended without delivering any data."), await vi(1e3 * m));
          break;
        }
        ((t = 0),
          this._dispatchResourceRead(e.currentPos, e.currentPos + p.length),
          this._orchestrator.supplyWorkerData(e, p));
      }
    }
  }
  _transitionToSequentialMode(e, t) {
    this._sequentialAbortController = t;
    let i = e.getReader(),
      n = 0,
      s = 0,
      a = 0;
    const o = new ReadableStream({
        pull: async (l) => {
          var f;
          for (;;) {
            let d;
            try {
              d = await i.read();
            } catch (p) {
              if (this._disposed) throw p;
              const g = this._getRetryDelay(++a, p, this._url);
              if (g === null) throw p;
              ($._error("Error while reading response stream. Attempting to resume.", p),
                await vi(1e3 * g),
                (this._sequentialAbortController = new AbortController()),
                this._disposed && this._sequentialAbortController.abort());
              const m = await rs(
                this._options.fetchFn ?? fetch,
                this._url,
                Mr(this._requestInit, {
                  headers: { Range: `bytes=${n}-` },
                  signal: this._sequentialAbortController.signal,
                }),
                this._getRetryDelay,
                () => this._disposed,
              );
              if (!m.ok)
                throw (
                  (f = m.body) == null || f.cancel().catch(() => {}),
                  new Error(`Error fetching ${this.rootPath}: ${m.status} ${m.statusText}`)
                );
              if (!m.body)
                throw new Error(
                  "Missing HTTP response body stream. The used fetch function must provide the response body as a ReadableStream.",
                );
              ((i = m.body.getReader()), (s = m.status === 206 ? 0 : n));
              continue;
            }
            if (d.done) {
              l.close();
              return;
            }
            let h = d.value;
            if (s > 0) {
              const p = Math.min(s, h.length);
              if (((s -= p), (h = h.subarray(p)), h.length === 0)) continue;
            }
            if (((a = 0), h.length !== 0)) {
              ((n += h.length), l.enqueue(h));
              return;
            }
          }
        },
        cancel: () => i.cancel().catch(() => {}),
      }),
      c = new vo(o, {
        maxCacheSize: this._orchestrator.options.maxCacheSize,
        handleUnhandledError: this._options.handleUnhandledError,
      });
    ((c._endIndex = this._orchestrator.fileSize),
      (c._cacheMissErrorMessage =
        "Attempted to read data from an already-evicted part of the cache. Because the HTTP server did not honor the range request, data can only be read sequentially, with old data being evicted from the cache. To fix this issue, either ensure your server responds to range requests with 206 Partial Content, or set maxCacheSize to Infinity in the UrlSource options. Note that the latter will store the entire file in the cache if needed, no matter how large."),
      c.on("read", ({ start: l, end: f }) => this._dispatchResourceRead(l, f)),
      (this._sequentialBacking = c));
    const u = new Set();
    for (const l of this._orchestrator.workers) {
      for (const f of l.pendingSlices) u.add(f);
      ((l.aborted = !0), (l.pendingSlices.length = 0));
    }
    for (const l of this._orchestrator.queuedReads) for (const f of l.pendingSlices) u.add(f);
    ((this._orchestrator.workers.length = 0), (this._orchestrator.queuedReads.length = 0));
    for (const [, l] of this._abortControllers) l.abort();
    this._abortControllers.clear();
    for (const l of u) {
      const f = c._read(l.start, l.start + l.bytes.length);
      D(f)
        ? f.then(
            (d) => {
              d ? (v(d.offset === l.start), l.resolve(d.bytes)) : l.resolve(null);
            },
            (d) => l.reject(d),
          )
        : (v(f === null), l.resolve(null));
    }
  }
  _dispatchResourceRead(e, t) {
    const i = Math.max(e - this._offset, 0),
      n = Math.min(t - this._offset, this._length ?? 1 / 0);
    i < n && this._dispatchRead(i, n);
  }
  _dispose() {
    var e;
    this._orchestrator.dispose();
    for (const [, t] of this._abortControllers) t.abort();
    (this._abortControllers.clear(),
      (e = this._sequentialAbortController) == null || e.abort(),
      this._sequentialBacking && ((this._sequentialBacking._disposed = !0), this._sequentialBacking._dispose()));
  }
}
const Uu = /^bytes=(\d+)-(\d*)$/,
  Hu = (r) => {
    const e = Uu.exec(r.trim());
    if (!e) return null;
    const t = Number(e[1]),
      i = e[2] === "" ? null : Number(e[2]);
    return i !== null && i < t ? null : { offset: t, length: i !== null ? i - t + 1 : null };
  };
typeof FinalizationRegistry < "u" &&
  new FinalizationRegistry((r) => {
    r.close();
  });
class vo extends yt {
  constructor(e, t = {}) {
    if (!(e instanceof ReadableStream)) throw new TypeError("stream must be a ReadableStream.");
    if (!t || typeof t != "object") throw new TypeError("options must be an object.");
    if (t.handleUnhandledError !== void 0 && typeof t.handleUnhandledError != "function")
      throw new TypeError("options.handleUnhandledError, when provided, must be a function.");
    if (t.maxCacheSize !== void 0 && (!Sr(t.maxCacheSize) || t.maxCacheSize < 0))
      throw new TypeError("options.maxCacheSize, when provided, must be a non-negative number.");
    (super(),
      (this._reader = null),
      (this._cache = []),
      (this._pendingSlices = []),
      (this._currentIndex = 0),
      (this._targetIndex = 0),
      (this._maxRequestedIndex = 0),
      (this._endIndex = null),
      (this._pulling = !1),
      (this._cacheMissErrorMessage =
        "Attempted to read data from an already-evicted part of the cache. With ReadableStreamSource, you must access the data more sequentially or increase the size of its cache."),
      (this._stream = e),
      (this._maxCacheSize = t.maxCacheSize ?? 32 * 2 ** 20),
      (this._handleUnhandledError = t.handleUnhandledError));
  }
  _getFileSize() {
    return this._endIndex;
  }
  _read(e, t) {
    if (this._endIndex !== null && t > this._endIndex) return null;
    this._maxRequestedIndex = Math.max(this._maxRequestedIndex, t);
    const i = ne(this._cache, e, (l) => l.start),
      n = i !== -1 ? this._cache[i] : null;
    if (n && n.start <= e && t <= n.end) return { bytes: n.bytes, view: n.view, offset: n.start };
    let s = e;
    const a = [];
    if (i !== -1)
      for (let l = i; l < this._cache.length; l++) {
        const f = this._cache[l];
        if (f.start >= t) break;
        const d = Math.max(e, f.start);
        d > s && this._throwDueToCacheMiss();
        const h = Math.min(t, f.end);
        d < h && (a.push({ start: d, bytes: f.bytes.subarray(d - f.start, h - f.start) }), (s = h));
      }
    if (s === t) return Ys(e, t, a);
    this._currentIndex > s && this._throwDueToCacheMiss();
    const { promise: o, resolve: c, reject: u } = Ae();
    return (
      this._pendingSlices.push({ start: e, end: t, parts: a, resolve: c, reject: u }),
      (this._targetIndex = Math.max(this._targetIndex, t)),
      this._pulling ||
        ((this._pulling = !0),
        this._pull().catch((l) => {
          if (((this._pulling = !1), this._pendingSlices.length > 0))
            (this._pendingSlices.forEach((f) => f.reject(l)), (this._pendingSlices.length = 0));
          else if (this._handleUnhandledError) this._handleUnhandledError(l);
          else throw l;
        })),
      o
    );
  }
  _throwDueToCacheMiss() {
    throw new Error(this._cacheMissErrorMessage);
  }
  async _pull() {
    for (
      this._reader ?? (this._reader = this._stream.getReader());
      this._currentIndex < this._targetIndex && !this._disposed;

    ) {
      const { done: e, value: t } = await this._reader.read();
      if (e) {
        for (const s of this._pendingSlices) s.resolve(null);
        ((this._pendingSlices.length = 0), (this._endIndex = this._currentIndex));
        break;
      }
      const i = this._currentIndex,
        n = this._currentIndex + t.byteLength;
      this._dispatchRead(i, n);
      for (let s = 0; s < this._pendingSlices.length; s++) {
        const a = this._pendingSlices[s],
          o = Math.max(i, a.start),
          c = Math.min(n, a.end);
        o < c &&
          (a.parts.push({ start: o, bytes: t.subarray(o - i, c - i) }),
          c === a.end && (a.resolve(Ys(a.start, a.end, a.parts)), this._pendingSlices.splice(s, 1), s--));
      }
      for (this._cache.push({ start: i, end: n, bytes: t, view: ce(t), age: 0 }); this._cache.length > 0; ) {
        const s = this._cache[0];
        if (this._maxRequestedIndex - s.end <= this._maxCacheSize) break;
        this._cache.shift();
      }
      this._currentIndex += t.byteLength;
    }
    this._pulling = !1;
  }
  _dispose() {
    for (const e of this._pendingSlices) e.reject(new Ee());
    ((this._pendingSlices.length = 0),
      (this._cache.length = 0),
      (this._reader ?? this._stream).cancel().catch(() => {}));
  }
}
const Ys = (r, e, t) => {
    const i = new Uint8Array(e - r);
    for (const n of t) i.set(n.bytes, n.start - r);
    return { bytes: i, view: ce(i), offset: r };
  },
  Lu = {
    network: (r, e, t) => {
      r = Math.max(0, Math.floor((r - 65536) / 65536) * 65536);
      for (const n of t) {
        const a = Math.max((n.startPos + n.targetPos) / 2, n.targetPos - 8388608);
        if (on(r, e, a, n.targetPos)) {
          const o = n.targetPos - n.startPos,
            c = Math.ceil((o + 1) / 8388608) * 8388608,
            u = 2 ** Math.ceil(Math.log2(o + 1)),
            l = Math.min(u, c);
          e = Math.max(e, n.startPos + l);
        }
      }
      return ((e = Math.max(e, r + Nu)), { start: r, end: e });
    },
  };
class Vu {
  constructor(e) {
    ((this.options = e),
      (this.fileSize = null),
      (this.nextAge = 0),
      (this.workers = []),
      (this.cache = []),
      (this.currentCacheSize = 0),
      (this.disposed = !1),
      (this.queuedReads = []));
  }
  read(e, t, i, n) {
    v(!this.disposed);
    const s = this.options.prefetchProfile(e, t, this.workers),
      a = Math.max(s.start, i),
      o = Math.min(s.end, this.fileSize ?? 1 / 0, n);
    v(a <= e && t <= o);
    let c = null;
    const u = ne(this.cache, e, (b) => b.start),
      l = u !== -1 ? this.cache[u] : null;
    l &&
      l.start <= e &&
      t <= l.end &&
      ((l.age = this.nextAge++), (c = { bytes: l.bytes, view: l.view, offset: l.start }));
    const f = ne(this.cache, a, (b) => b.start),
      d = c ? null : new Uint8Array(t - e);
    let h = 0,
      p = a;
    const g = [];
    if (f !== -1) {
      for (let b = f; b < this.cache.length; b++) {
        const x = this.cache[b];
        if (x.start >= o) break;
        if (x.end <= a) continue;
        const I = Math.max(a, x.start),
          T = Math.min(o, x.end);
        if ((v(I <= T), p < I && g.push({ start: p, end: I }), (p = T), d)) {
          const C = Math.max(e, x.start),
            _ = Math.min(t, x.end);
          if (C < _) {
            const B = C - e;
            (d.set(x.bytes.subarray(C - x.start, _ - x.start), B), B === h && (h = _ - e));
          }
        }
        x.age = this.nextAge++;
      }
      p < o && g.push({ start: p, end: o });
    } else g.push({ start: a, end: o });
    if ((d && h >= d.length && (c = { bytes: d, view: ce(d), offset: e }), g.length === 0)) return (v(c), c);
    const { promise: m, resolve: k, reject: S } = Ae(),
      w = [];
    for (const b of g) {
      const x = Math.max(e, b.start),
        I = Math.min(t, b.end);
      x === b.start && I === b.end ? w.push(b) : x < I && w.push({ start: x, end: I });
    }
    const P = d && { start: e, bytes: d, holes: w, resolve: k, reject: S };
    e: for (const b of g) {
      for (const T of this.workers)
        if (this.checkHoleAgainstWorker(T, b, P ? [P] : [])) {
          this.checkQueuedReadsAgainstWorker(T);
          continue e;
        }
      const x = b.end < o || this.fileSize !== null,
        I = this.createWorker(b.start, b.end, x);
      if (I) (P && (I.pendingSlices = [P]), this.runWorker(I));
      else {
        let T = ne(this.queuedReads, b.start, (_) => _.hole.start),
          C = T !== -1 ? this.queuedReads[T] : null;
        for (
          C && b.start <= C.hole.end
            ? ((C.hole.end = Math.max(C.hole.end, b.end)),
              C.strictTarget && (C.strictTarget = x),
              P && C.pendingSlices.push(P))
            : (T++,
              (C = {
                hole: { start: b.start, end: b.end },
                strictTarget: x,
                pendingSlices: P ? [P] : [],
                age: this.nextAge++,
              }),
              this.queuedReads.splice(T, 0, C));
          T + 1 < this.queuedReads.length;

        ) {
          const _ = this.queuedReads[T + 1];
          if (_.hole.start > C.hole.end) break;
          ((C.hole.end = Math.max(C.hole.end, _.hole.end)),
            C.pendingSlices.push(..._.pendingSlices),
            C.strictTarget && (C.strictTarget = _.strictTarget),
            (C.age = Math.min(C.age, _.age)),
            this.queuedReads.splice(T + 1, 1));
        }
      }
    }
    return (
      c
        ? m.catch((b) => {
            if (!this.disposed)
              if (this.options.handleUnhandledError) this.options.handleUnhandledError(b);
              else throw b;
          })
        : (v(d), (c = m.then((b) => b && { bytes: b, view: ce(b), offset: e }))),
      c
    );
  }
  checkHoleAgainstWorker(e, t, i) {
    if (on(t.start - 131072, t.start, e.currentPos, e.targetPos)) {
      e.targetPos = Math.max(e.targetPos, t.end);
      for (let s = 0; s < i.length; s++) {
        const a = i[s];
        e.pendingSlices.includes(a) || e.pendingSlices.push(a);
      }
      return (e.running || this.runWorker(e), !0);
    }
    return !1;
  }
  checkQueuedReadsAgainstWorker(e) {
    let t = !1;
    for (let i = 0; i < this.queuedReads.length; i++) {
      const n = this.queuedReads[i];
      if (this.checkHoleAgainstWorker(e, n.hole, n.pendingSlices)) (this.queuedReads.splice(i, 1), i--, (t = !0));
      else if (t) break;
    }
  }
  createWorker(e, t, i) {
    var s, a;
    if (this.workers.length >= this.options.maxWorkerCount) {
      let o = null,
        c = null;
      for (let u = 0; u < this.workers.length; u++) {
        const l = this.workers[u];
        !l.running && l.pendingSlices.length === 0 && (!o || l.age < o.age) && ((c = u), (o = l));
      }
      if (o)
        (v(c !== null),
          v(o.pendingSlices.length === 0),
          this.workers.splice(c, 1),
          (a = (s = this.options).onIdleWorkerRemoved) == null || a.call(s, o));
      else return null;
    }
    const n = {
      startPos: e,
      currentPos: e,
      targetPos: t,
      strictTarget: i,
      running: !1,
      aborted: this.disposed,
      pendingSlices: [],
      age: this.nextAge++,
    };
    return (this.workers.push(n), n);
  }
  runWorker(e) {
    (v(!e.running),
      v(e.currentPos < e.targetPos),
      (e.running = !0),
      (e.age = this.nextAge++),
      this.options
        .runWorker(e)
        .catch((t) => {
          if (((e.running = !1), e.pendingSlices.length > 0))
            (e.pendingSlices.forEach((i) => i.reject(t)), (e.pendingSlices.length = 0));
          else if (!e.aborted && !this.disposed)
            if (this.options.handleUnhandledError) this.options.handleUnhandledError(t);
            else throw t;
        })
        .finally(() => {
          if (!e.running && this.queuedReads.length > 0) {
            let t = 0;
            for (let s = 1; s < this.queuedReads.length; s++)
              this.queuedReads[s].age < this.queuedReads[t].age && (t = s);
            const i = this.queuedReads[t],
              n = this.createWorker(i.hole.start, i.hole.end, i.strictTarget);
            if (!n) return;
            (this.queuedReads.splice(t, 1), (n.pendingSlices = i.pendingSlices), this.runWorker(n));
          }
        }));
  }
  supplyWorkerData(e, t) {
    var s, a;
    v(!e.aborted);
    const i = e.currentPos,
      n = i + t.length;
    (this.insertIntoCache({ start: i, end: n, bytes: t, view: ce(t), age: this.nextAge++ }),
      (e.currentPos += t.length),
      e.currentPos > e.targetPos && ((e.targetPos = e.currentPos), this.checkQueuedReadsAgainstWorker(e)));
    for (let o = 0; o < e.pendingSlices.length; o++) {
      const c = e.pendingSlices[o],
        u = Math.max(i, c.start),
        l = Math.min(n, c.start + c.bytes.length);
      u < l && c.bytes.set(t.subarray(u - i, l - i), u - c.start);
      for (let f = 0; f < c.holes.length; f++) {
        const d = c.holes[f];
        (i <= d.start && n > d.start && (d.start = n), d.end <= d.start && (c.holes.splice(f, 1), f--));
      }
      c.holes.length === 0 && (c.resolve(c.bytes), e.pendingSlices.splice(o, 1), o--);
    }
    for (let o = 0; o < this.workers.length; o++) {
      const c = this.workers[o];
      e === c ||
        c.running ||
        (on(i, n, c.currentPos, c.targetPos) &&
          (this.workers.splice(o, 1), (a = (s = this.options).onIdleWorkerRemoved) == null || a.call(s, c), o--));
    }
  }
  supplyFileSize(e) {
    (v(this.fileSize === null), (this.fileSize = e));
    for (const t of this.workers) {
      ((t.targetPos = Math.min(t.targetPos, e)), (t.strictTarget = !0));
      for (let i = 0; i < t.pendingSlices.length; i++) {
        const n = t.pendingSlices[i];
        for (const s of n.holes)
          if (s.end > e) {
            (n.resolve(null), t.pendingSlices.splice(i, 1), i--);
            break;
          }
      }
    }
    for (let t = 0; t < this.queuedReads.length; t++) {
      const i = this.queuedReads[t];
      for (let n = 0; n < i.pendingSlices.length; n++) {
        const s = i.pendingSlices[n];
        s.start + s.bytes.length > e && (s.resolve(null), i.pendingSlices.splice(n, 1), n--);
      }
      i.hole.start >= e
        ? (this.queuedReads.splice(t, 1), t--)
        : ((i.hole.end = Math.min(i.hole.end, e)), (i.strictTarget = !0));
    }
  }
  signalWorkerStoppedRunning(e) {
    ((e.running = !1), e.aborted || (e.pendingSlices.length = 0));
  }
  onWorkerFinished(e) {
    var i, n;
    const t = this.workers.indexOf(e);
    (v(t !== -1),
      (e.running = !1),
      this.workers.splice(t, 1),
      (n = (i = this.options).onIdleWorkerRemoved) == null || n.call(i, e),
      this.fileSize === null && this.supplyFileSize(e.currentPos));
    for (const s of e.pendingSlices) s.start + s.bytes.length > e.currentPos && s.resolve(null);
  }
  insertIntoCache(e) {
    if (this.options.maxCacheSize === 0) return;
    let t = ne(this.cache, e.start, (i) => i.start) + 1;
    if (t > 0) {
      const i = this.cache[t - 1];
      if (i.end >= e.end) return;
      if (i.end > e.start) {
        const n = new Uint8Array(e.end - i.start);
        (n.set(i.bytes, 0),
          n.set(e.bytes, e.start - i.start),
          (this.currentCacheSize += e.end - i.end),
          (i.bytes = n),
          (i.view = ce(n)),
          (i.end = e.end),
          t--,
          (e = i));
      } else (this.cache.splice(t, 0, e), (this.currentCacheSize += e.bytes.length));
    } else (this.cache.splice(t, 0, e), (this.currentCacheSize += e.bytes.length));
    for (let i = t + 1; i < this.cache.length; i++) {
      const n = this.cache[i];
      if (e.end <= n.start) break;
      if (e.end >= n.end) {
        (this.cache.splice(i, 1), (this.currentCacheSize -= n.bytes.length), i--);
        continue;
      }
      const s = new Uint8Array(n.end - e.start);
      (s.set(e.bytes, 0),
        s.set(n.bytes, n.start - e.start),
        (this.currentCacheSize -= e.end - n.start),
        (e.bytes = s),
        (e.view = ce(s)),
        (e.end = n.end),
        this.cache.splice(i, 1));
      break;
    }
    for (; this.currentCacheSize > this.options.maxCacheSize; ) {
      let i = 0,
        n = this.cache[0];
      for (let s = 1; s < this.cache.length; s++) {
        const a = this.cache[s];
        a.age < n.age && ((i = s), (n = a));
      }
      if (this.currentCacheSize - n.bytes.length <= this.options.maxCacheSize) break;
      (this.cache.splice(i, 1), (this.currentCacheSize -= n.bytes.length));
    }
  }
  dispose() {
    var e, t;
    for (const i of this.workers) {
      for (const n of i.pendingSlices) n.reject(new Ee());
      ((i.pendingSlices.length = 0),
        (i.aborted = !0),
        i.running || (t = (e = this.options).onIdleWorkerRemoved) == null || t.call(e, i));
    }
    for (const i of this.queuedReads) for (const n of i.pendingSlices) n.reject(new Ee());
    ((this.workers.length = 0), (this.cache.length = 0), (this.queuedReads.length = 0), (this.disposed = !0));
  }
}
class qu extends yt {
  constructor(e, t, i) {
    if ((super(), (this._ref = null), (this._removeReadListener = null), e._disposed))
      throw new Error("Cannot create a slice of a disposed source.");
    ((this._baseSource = e), (this._offset = t), (this._length = i ?? null));
  }
  _getFileSize() {
    if (this._length !== null) return this._length;
    const e = this._baseSource._getFileSize();
    return e == null ? e : Math.max(e - this._offset, 0);
  }
  _read(e, t, i, n) {
    if (this._length !== null && t > this._length) return null;
    const s = this._baseSource._getFileSize(),
      a =
        typeof s == "number" && this._offset + t > s
          ? null
          : this._baseSource._read(
              this._offset + e,
              this._offset + t,
              this._offset + i,
              this._offset + Math.min(n, this._length ?? 1 / 0),
            ),
      o = (c) => {
        if (!c) {
          if (this._length !== null) {
            const u = this._offset + this._length;
            throw new Error(`Underlying data too short, expected a length of at least ${u} bytes.`);
          }
          return null;
        }
        return ((c.offset -= this._offset), c);
      };
    return D(a) ? a.then(o) : o(a);
  }
  _dispose() {
    var e, t;
    ((e = this._ref) == null || e.free(), (t = this._removeReadListener) == null || t.call(this));
  }
  ref() {
    return (
      this._ref ||
        ((this._ref = this._baseSource.ref()),
        (this._removeReadListener = this._baseSource.on("read", ({ start: e, end: t }) => {
          const i = Math.max(e - this._offset, 0),
            n = Math.min(t - this._offset, this._length ?? 1 / 0);
          i < n && this._dispatchRead(i, n);
        }))),
      super.ref()
    );
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ var Qs = function (r, e, t) {
    if (e != null) {
      if (typeof e != "object" && typeof e != "function") throw new TypeError("Object expected.");
      var i, n;
      if (t) {
        if (!Symbol.asyncDispose) throw new TypeError("Symbol.asyncDispose is not defined.");
        i = e[Symbol.asyncDispose];
      }
      if (i === void 0) {
        if (!Symbol.dispose) throw new TypeError("Symbol.dispose is not defined.");
        ((i = e[Symbol.dispose]), t && (n = i));
      }
      if (typeof i != "function") throw new TypeError("Object not disposable.");
      (n &&
        (i = function () {
          try {
            n.call(this);
          } catch (s) {
            return Promise.reject(s);
          }
        }),
        r.stack.push({ value: e, dispose: i, async: t }));
    } else t && r.stack.push({ async: !0 });
    return e;
  },
  Zs = (function (r) {
    return function (e) {
      function t(a) {
        ((e.error = e.hasError ? new r(a, e.error, "An error was suppressed during disposal.") : a), (e.hasError = !0));
      }
      var i,
        n = 0;
      function s() {
        for (; (i = e.stack.pop()); )
          try {
            if (!i.async && n === 1) return ((n = 0), e.stack.push(i), Promise.resolve().then(s));
            if (i.dispose) {
              var a = i.dispose.call(i.value);
              if (i.async)
                return (
                  (n |= 2),
                  Promise.resolve(a).then(s, function (o) {
                    return (t(o), s());
                  })
                );
            } else n |= 1;
          } catch (o) {
            t(o);
          }
        if (n === 1) return e.hasError ? Promise.reject(e.error) : Promise.resolve();
        if (e.hasError) throw e.error;
      }
      return s();
    };
  })(
    typeof SuppressedError == "function"
      ? SuppressedError
      : function (r, e, t) {
          var i = new Error(t);
          return ((i.name = "SuppressedError"), (i.error = r), (i.suppressed = e), i);
        },
  );
const Wu = /^0[xX][0-9a-fA-F]+$/,
  Xu = /^data:.*;base64,/i,
  Js = 1e9;
class ea extends Du {
  constructor(e, t, i, n) {
    (super(e.input, t, i),
      (this.segments = []),
      (this.nextLines = null),
      (this.currentUpdateSegmentsPromise = null),
      (this.streamHasEnded = !1),
      (this.neverRemovesSegments = !1),
      (this.lastSegmentUpdateTime = -1 / 0),
      (this.refreshInterval = 5),
      (this.segmentTimestampOffsetPromise = null),
      (this.rootPath = t),
      (this.demuxer = e),
      (this.nextLines = n));
  }
  runUpdateSegments() {
    return (
      this.currentUpdateSegmentsPromise ??
      (this.currentUpdateSegmentsPromise = (async () => {
        try {
          const e = this.getRemainingWaitTimeMs();
          (e > 0 && (await vi(e)), (this.lastSegmentUpdateTime = performance.now()), await this.updateSegments());
        } finally {
          this.currentUpdateSegmentsPromise = null;
        }
      })())
    );
  }
  getRemainingWaitTimeMs() {
    const e = performance.now() - this.lastSegmentUpdateTime,
      t = Math.max(0, 1e3 * this.refreshInterval - e);
    return t <= 50 ? 0 : t;
  }
  async updateSegments() {
    var w;
    let e = this.nextLines;
    if (((this.nextLines = null), !e)) {
      const P = { stack: [], error: void 0, hasError: !1 };
      try {
        const b = Qs(P, await this.demuxer.input._getSourceUncached({ path: this.rootPath, isRoot: !1 }), !1),
          x = new sr(b.source);
        let I = x.requestSliceRange(0, 0, 64);
        if ((D(I) && (I = await I), I && !Be.decode(X(I, I.length)).trimStart().startsWith("#EXTM3U")))
          throw new Error("Invalid M3U8 file; expected first line to be #EXTM3U.");
        const T = await x.requestEntireFile();
        (v(T), (e = Oo(T, T.length, { ignore: To })), b.source instanceof hi && (this.rootPath = b.source.rootPath));
      } catch (b) {
        ((P.error = b), (P.hasError = !0));
      } finally {
        Zs(P);
      }
    }
    const t =
        ((w = this.input._formatOptions.hls) == null ? void 0 : w.offsetTimestampsByDateTime) !== !1 &&
        (this.segments.length === 0 || this.segments[0].unixEpochTimestamp === this.segments[0].timestamp),
      i = new xo(this.rootPath, this.demuxer.hasMasterPlaylist ? this.demuxer.masterPlaylistVariables : null);
    let n = !1,
      s = 0,
      a = null,
      o = null,
      c = null,
      u = 0,
      l = 0,
      f = null,
      d = null,
      h = null,
      p = null,
      g = null,
      m = ve(this.segments) ?? null;
    const k = (P) => {
        const b = P.indexOf("@"),
          x = Number(b === -1 ? P : P.slice(0, b));
        if (!Number.isInteger(x) || x < 0) throw new Error(`Invalid #EXT-X-BYTERANGE length '${P}'.`);
        let I = null;
        if (b !== -1 && ((I = Number(P.slice(b + 1))), !Number.isInteger(I) || I < 0))
          throw new Error(`Invalid #EXT-X-BYTERANGE offset '${P}'.`);
        return { length: x, offset: I };
      },
      S = (P) => {
        if (((u = P), m && (v(m.sequenceNumber !== null), m.sequenceNumber < P))) {
          const b = (P - m.sequenceNumber) * m.duration;
          ((s = m.timestamp + b),
            (f = m.firstSegment ?? m),
            (d = m.initSegment),
            (g = m.lastProgramDateTimeSeconds),
            (a = m.unixEpochTimestamp !== null ? m.unixEpochTimestamp + b : null),
            (m = null));
        }
      };
    for (let P = 0; P < e.length; P++) {
      const b = e[P];
      if (!n) {
        if (b !== "#EXTM3U") throw new Error("Invalid M3U8 file; expected first line to be #EXTM3U.");
        n = !0;
        continue;
      }
      if (!b.startsWith("#")) {
        if (!m) {
          if (o === null) throw new Error("Invalid M3U8 file; a segment must be preceded by an #EXTINF tag.");
          let x = c;
          if (x && x.method === "AES-128" && !x.iv) {
            const _ = new Uint8Array(tt),
              B = ce(_);
            (B.setUint32(8, Math.floor(u / 2 ** 32)), B.setUint32(12, u), (x = { ...x, iv: _ }));
          }
          const T = {
            path: Pt(this.rootPath, i.substitute(b)),
            offset: (p == null ? void 0 : p.offset) ?? 0,
            length: (p == null ? void 0 : p.length) ?? null,
          };
          f && f.discontinuityNumber !== l && (f = null);
          const C = {
            index: this.segments.length,
            timestamp: s,
            unixEpochTimestamp: a,
            discontinuityNumber: l,
            firstSegment: f,
            sequenceNumber: u,
            location: T,
            duration: o,
            encryption: x,
            initSegment: d,
            lastProgramDateTimeSeconds: g,
          };
          (f ?? (f = C), (s += o), a !== null && (a += o), this.segments.push(C));
        }
        ((o = null), p === null ? (h = null) : (p = null), S(u + 1));
      }
      if (b.startsWith(Sn)) {
        if (m) continue;
        const x = b.slice(Sn.length),
          I = x.indexOf(","),
          T = I === -1 ? x : x.slice(0, I),
          C = Number(T);
        if (!Number.isFinite(C) || C < 0 || C > Js) throw new Error(`Invalid #EXTINF tag duration '${T}'.`);
        o = C;
      } else if (b.startsWith(mr)) i.define(b.slice(mr.length));
      else if (b.startsWith(Ns)) {
        const x = new ui(b.slice(Ns.length), i),
          I = x.get("uri");
        if (!I) throw new Error("Invalid #EXT-X-MAP tag; missing URI attribute.");
        const T = x.get("byterange");
        let C = null;
        if ((T !== null && (C = k(T)), C && C.offset === null))
          throw new Error("Invalid #EXT-X-MAP tag; BYTERANGE attribute must have a specified offset.");
        if (!m) {
          const B = {
            path: Pt(this.rootPath, I),
            offset: (C == null ? void 0 : C.offset) ?? 0,
            length: (C == null ? void 0 : C.length) ?? null,
          };
          if ((c == null ? void 0 : c.method) === "AES-128" && !c.iv)
            throw new Error("IV attribute must be set on #EXT-X-KEY tag preceding the #EXT-X-MAP tag.");
          d = {
            index: -1,
            timestamp: s,
            unixEpochTimestamp: a,
            discontinuityNumber: l,
            firstSegment: null,
            sequenceNumber: null,
            location: B,
            duration: 0,
            encryption: c,
            initSegment: null,
            lastProgramDateTimeSeconds: g,
          };
        }
      } else if (b.startsWith(zs)) {
        const x = new ui(b.slice(zs.length), i),
          I = x.get("method");
        if (I === "NONE") c = null;
        else if (I === "AES-128") {
          const T = x.get("uri");
          if (!T) throw new Error("Invalid #EXT-X-KEY: AES-128 requires a URI attribute.");
          let C = null;
          const _ = x.get("iv");
          if (_) {
            if (!Wu.test(_)) throw new Error(`Unsupported IV format '${_}'.`);
            let R = _.slice(2);
            ((R = R.padStart(2 * tt, "0")), (R = R.slice(-2 * tt)), (C = new Uint8Array(tt)));
            for (let M = 0; M < tt; M++) {
              const H = 2 * M;
              C[M] = parseInt(R.slice(H, H + 2), 16);
            }
          }
          const B = x.get("keyformat") ?? "identity";
          if (B !== "identity")
            throw new Error(
              "For AES-128 encryption, only the 'identity' KEYFORMAT is currently supported. If you think other formats should be supported, please raise an issue.",
            );
          c = { method: "AES-128", keyUri: Pt(this.rootPath, T), iv: C, keyFormat: B };
        } else if (I === "SAMPLE-AES" || I === "SAMPLE-AES-CTR") {
          const T = x.get("uri");
          if (!T) throw new Error(`Invalid #EXT-X-KEY: ${I} requires a URI attribute.`);
          if ((x.get("keyformat") ?? "identity") === "identity")
            throw new Error(
              "For SAMPLE-AES and SAMPLE-AES-CTR encryption, the 'identity' KEYFORMAT is not supported. If you think this format should be supported, please raise an issue.",
            );
          let _ = null;
          if (Xu.test(T)) {
            const B = T.indexOf(","),
              R = va(T.slice(B + 1));
            if (R.length >= 8 && R[4] === 112 && R[5] === 115 && R[6] === 115 && R[7] === 104) {
              const M = ce(R).getUint32(0);
              _ = Qa(R.subarray(8, Math.min(M, R.length)));
            }
          }
          c = { method: I, psshBox: _ };
        } else
          throw new Error(
            `Unsupported encryption method '${I}'. If you think this method should be supported, please raise an issue.`,
          );
      } else if (b.startsWith(Us)) {
        const x = b.slice(Us.length),
          I = Number(x);
        if (!Number.isSafeInteger(I) || I < 0) throw new Error(`Invalid EXT-X-MEDIA-SEQUENCE value '${x}'.`);
        S(I);
      } else if (b.startsWith(Hs)) {
        const x = k(b.slice(Hs.length));
        if (x.offset === null) {
          if (h === null)
            throw new Error("Invalid M3U8 file; #EXT-X-BYTERANGE without offset requires a previous byte range.");
          x.offset = h;
        }
        ((p = x), (h = x.offset + x.length));
      } else if (b.startsWith(Ls)) {
        if (m) continue;
        const x = b.slice(Ls.length),
          I = Date.parse(x);
        if (!Number.isFinite(I)) continue;
        const T = I / 1e3;
        if (g === T) continue;
        if (g === null && this.segments.length > 0) {
          const C = T - s;
          for (const _ of this.segments)
            ((_.unixEpochTimestamp = _.timestamp + C), t && (_.timestamp = _.unixEpochTimestamp));
        }
        ((g = T), (a = T), t && (s = T));
      } else if (b === Eu) ((f = null), l++);
      else if (b.startsWith(Vs)) {
        const x = b.slice(Vs.length),
          I = Number(x);
        if (!Number.isSafeInteger(I) || I < 0) throw new Error(`Invalid EXT-X-DISCONTINUITY-SEQUENCE value '${x}'.`);
        l = I;
      } else if (b.startsWith(qs)) {
        const x = b.slice(qs.length),
          I = Number(x);
        if (!Number.isFinite(I) || I < 0 || I > Js) throw new Error(`Invalid EXT-X-TARGETDURATION value '${x}'.`);
        this.refreshInterval = Fi(I, 0.5, 3600);
      } else if (b === Ru) this.hasOnlyKeyPackets = !0;
      else if (b === Bu) {
        this.streamHasEnded = !0;
        break;
      } else if (b.startsWith(Ws)) {
        const x = b.slice(Ws.length).toLowerCase();
        (x === "vod" && (this.streamHasEnded = !0), (x === "vod" || x === "event") && (this.neverRemovesSegments = !0));
      }
    }
    if (!n) throw new Error("Invalid M3U8 file; no #EXTM3U header.");
  }
  async getFirstSegment() {
    return (
      this.segments.length === 0 && !this.streamHasEnded && (await this.runUpdateSegments()),
      this.segments[0] ?? null
    );
  }
  async getSegmentAt(e, t) {
    this.segments.length === 0 &&
      !this.streamHasEnded &&
      !(t.skipLiveWait && this.getRemainingWaitTimeMs() > 0) &&
      (await this.runUpdateSegments());
    const i = e - (this.learnedSegmentTimestampOffset ?? 0);
    let n = !!t.skipLiveWait && this.getRemainingWaitTimeMs() > 0;
    for (;;) {
      const s = ne(this.segments, i, (o) => o.timestamp);
      if (s === -1) return null;
      if (s < this.segments.length - 1 || this.streamHasEnded || n) return this.segments[s];
      const a = this.segments[s];
      if (i < a.timestamp + a.duration) return a;
      (await this.runUpdateSegments(), t.skipLiveWait && (n = !0));
    }
  }
  async getNextSegment(e, t) {
    const i = e.index;
    v(i !== -1);
    const n = i + 1;
    let s = !!t.skipLiveWait && this.getRemainingWaitTimeMs() > 0;
    for (;;) {
      if (n < this.segments.length) return this.segments[n];
      if (this.streamHasEnded || s) return null;
      (await this.runUpdateSegments(), t.skipLiveWait && (s = !0));
    }
  }
  async getPreviousSegment(e) {
    const t = e.index;
    return (v(t !== -1), this.segments[t - 1] ?? null);
  }
  getInputForSegment(e) {
    var c;
    const t = e,
      i = this.inputCache.find((u) => u.segment === t);
    if (i) return ((i.age = this.nextInputCacheAge++), i.input);
    let n = null;
    t.initSegment
      ? ((n = this.getInputForSegment(t.initSegment)), n.getTracks().catch(() => {}))
      : t.firstSegment && (n = this.getInputForSegment(t.firstSegment));
    const s = {
        ...this.input._formatOptions,
        isobmff: {
          ...this.input._formatOptions.isobmff,
          resolveKeyId:
            ((c = this.input._formatOptions.isobmff) == null ? void 0 : c.resolveKeyId) &&
            ((u) => {
              if (
                !t.encryption ||
                !(t.encryption.method === "SAMPLE-AES" || t.encryption.method === "SAMPLE-AES-CTR") ||
                !t.encryption.psshBox
              )
                return this.input._formatOptions.isobmff.resolveKeyId(u);
              let l = u.psshBoxes;
              const { psshBox: f } = t.encryption;
              return (
                (f.keyIds === null || f.keyIds.includes(u.keyId)) && !l.some((d) => Za(d, f)) && (l = [...l, f]),
                this.input._formatOptions.isobmff.resolveKeyId({ ...u, psshBoxes: l })
              );
            }),
        },
      },
      a = new Br({
        source: new Ou(t.location.path, async (u) => {
          v(u.isRoot);
          const l = { ...u, isRoot: !1 };
          let f;
          const d = t.location.offset > 0 || t.location.length !== null;
          if (!t.encryption || t.encryption.method === "SAMPLE-AES" || t.encryption.method === "SAMPLE-AES-CTR") {
            if (((f = await this.input._getSourceCached(l)), d)) {
              const p = f.source.slice(t.location.offset, t.location.length ?? void 0).ref();
              (f.free(), (f = p));
            }
          } else if (t.encryption.method === "AES-128") {
            const h = t.encryption;
            v(h.iv);
            let p = await this.input._getSourceCached(l);
            if (d) {
              const S = p.source.slice(t.location.offset, t.location.length ?? void 0).ref();
              (p.free(), (p = S));
            }
            const g = new sr(p.source),
              m = Ol(
                g,
                async () => {
                  const k = { stack: [], error: void 0, hasError: !1 };
                  try {
                    const S = Qs(k, await this.input._getSourceCached({ path: h.keyUri, isRoot: !1 }, vd), !1),
                      P = await new sr(S.source).requestSlice(0, tt);
                    if (!P) throw new Error("Invalid AES-128 key; expected at least 16 bytes of data.");
                    return { key: X(P, tt), iv: h.iv };
                  } catch (S) {
                    ((k.error = S), (k.hasError = !0));
                  } finally {
                    Zs(k);
                  }
                },
                () => {
                  p.free();
                },
              );
            f = new vo(m).ref();
          } else v(!1);
          return f;
        }),
        formats: this.input._formats.filter((u) => !(u instanceof Fo)),
        initInput: n ?? void 0,
        formatOptions: s,
      });
    if (
      ((a._onFormatDetermined = (u) => {
        var l, f;
        if (
          (((l = t.encryption) == null ? void 0 : l.method) === "SAMPLE-AES" ||
            ((f = t.encryption) == null ? void 0 : f.method) === "SAMPLE-AES-CTR") &&
          !u._isIsobmff
        )
          throw new Error(
            "The SAMPLE-AES and SAMPLE-AES-CTR encryption methods are currently only supported for ISOBMFF files.",
          );
      }),
      this.inputCache.push({ segment: t, input: a, age: this.nextInputCacheAge++ }),
      this.inputCache.length > 4)
    ) {
      const u = wr(this.inputCache, (l) => l.age);
      (v(u !== -1), this.inputCache.splice(u, 1));
    }
    return a;
  }
  async getLiveRefreshInterval() {
    return (
      !this.streamHasEnded && this.getRemainingWaitTimeMs() === 0 && (await this.runUpdateSegments()),
      this.streamHasEnded ? null : this.refreshInterval
    );
  }
  getMediaOffsetForDiscontinuity(e) {
    return this.demuxer.getMediaOffsetForDiscontinuity(e);
  }
  getFirstSegmentTimestampOffset() {
    return (
      this.segmentTimestampOffsetPromise ??
      (this.segmentTimestampOffsetPromise = (async () => {
        const e = this.demuxer.getReferenceSegmentedInput();
        if (this === e) return 0;
        const [t, i] = await Promise.all([this.getFirstSegment(), e.getFirstSegment()]);
        if (
          (v(t),
          i &&
            ((this.listsAllSegments() && e.listsAllSegments()) ||
              (t.unixEpochTimestamp === t.timestamp && i.unixEpochTimestamp === i.timestamp)))
        )
          return 0;
        const n = this.getInputForSegment(t);
        if (
          (this.getMediaOffsetForDiscontinuity(t.discontinuityNumber).catch(() => {}),
          (await this.getRawTimestampOffset(n)) === null)
        )
          return 0;
        const s = await Un(n);
        if (s === null) throw new Error("The playlist's first segment contains no media.");
        const a = await this.getMediaOffset(t, n),
          o = s + a - t.timestamp;
        return (this.learnedSegmentTimestampOffset ?? (this.learnedSegmentTimestampOffset = o), o);
      })())
    );
  }
  listsAllSegments() {
    return this.segments[0].sequenceNumber === 0 || this.neverRemovesSegments;
  }
  async getRawTimestampOffset(e) {
    var s;
    if ((await e.getFormat()).supportsTimestampedMediaData) return 0;
    const n = (s = (await e.getMetadataTags()).raw) == null ? void 0 : s.PRIV;
    for (const a of vc(n)) {
      if (
        !(a instanceof Uint8Array) ||
        a.length !== Qt.length + 1 + 8 ||
        Be.decode(a.subarray(0, Qt.length)) !== Qt ||
        a[Qt.length] !== 0
      )
        continue;
      const o = ce(a),
        c = o.getUint32(Qt.length + 1),
        u = o.getUint32(Qt.length + 5);
      if (c > 1) continue;
      const l = 2 ** 32 * c + u;
      return bo(l, yo(l)) / Xe - (await e.getFirstTimestamp());
    }
    return null;
  }
  getTimestampWrapPeriod() {
    return hr / Xe;
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const ju = 256,
  Ku = 256;
class Gu extends St {
  constructor(e) {
    (super(e),
      (this.metadataPromise = null),
      (this.trackBackings = null),
      (this.internalTracks = null),
      (this.segmentedInputs = []),
      (this.hasMasterPlaylist = !0),
      (this.masterPlaylistVariables = null),
      (this.mediaOffsets = new Map()));
  }
  readMetadata() {
    return (
      this.metadataPromise ??
      (this.metadataPromise = (async () => {
        v(this.input._rootSource instanceof hi);
        const e = await this.input._reader.requestEntireFile();
        v(e);
        const t = Oo(e, e.length, { ignore: To }),
          { rootPath: i } = this.input._rootSource,
          n = new xo(i, null),
          s = [],
          a = [];
        for (let l = 1; l < t.length; l++) {
          const f = t[l];
          if (f.startsWith(mr)) n.define(f.slice(mr.length));
          else if (f.startsWith(Ms)) {
            const d = l;
            let h = t[++l];
            if (h === void 0) throw new Error("Incorrect M3U8 file; a line must follow the #EXT-X-STREAM-INF tag.");
            h = n.substitute(h);
            const p = Pt(i, h),
              g = new ui(f.slice(Ms.length), n);
            if (g.getAsNumber("bandwidth") === null)
              throw new Error(
                "Invalid M3U8 file; #EXT-X-STREAM-INF tag requires a BANDWIDTH attribute with a valid numerical value.",
              );
            s.push({ fullPath: p, attributes: g, lineNumber: d, hasOnlyKeyPackets: !1 });
          } else if (f.startsWith(Ds)) {
            const d = new ui(f.slice(Ds.length), n),
              h = d.get("uri");
            if (h === null)
              throw new Error("Invalid M3U8 file; #EXT-X-I-FRAME-STREAM-INF tag requires a URI attribute.");
            if (d.getAsNumber("bandwidth") === null)
              throw new Error(
                "Invalid M3U8 file; #EXT-X-I-FRAME-STREAM-INF tag requires a BANDWIDTH attribute with a valid numerical value.",
              );
            const g = Pt(i, h);
            s.push({ fullPath: g, attributes: d, lineNumber: l, hasOnlyKeyPackets: !0 });
          } else if (f.startsWith(Os)) {
            const d = new ui(f.slice(Os.length), n);
            if (d.get("type") === null)
              throw new Error("Invalid M3U8 file; #EXT-X-MEDIA tag requires a TYPE attribute.");
            if (d.get("group-id") === null)
              throw new Error("Invalid M3U8 file; #EXT-X-MEDIA tag requires a GROUP-ID attribute.");
            let g = null;
            const m = d.get("uri");
            (m !== null && (g = Pt(i, m)), a.push({ fullPath: g, attributes: d, lineNumber: l }));
          } else if (f.startsWith(Sn)) {
            const d = new ea(this, i, null, t);
            ((this.segmentedInputs = [d]),
              (this.hasMasterPlaylist = !1),
              (this.trackBackings = await d.getTrackBackings()));
            return;
          }
        }
        if (s.length > ju || a.length > Ku)
          throw new Error("Unsupported M3U8 file; too many variant streams or media tags.");
        this.masterPlaylistVariables = n;
        const o = await Promise.all(
            s.map(async (l, f) => {
              const d = [],
                h = l.attributes.get("codecs");
              let p;
              if (h) p = h.split(",").map((C) => C.trim());
              else {
                const _ = await this.getSegmentedInputForPath(l.fullPath).getTrackBackings(),
                  B = await Promise.all(_.map(async (R) => ({ track: R, codec: await R.getCodec() })));
                p = await Promise.all(
                  B.filter((R) => R.codec !== null).map((R) => R.track.getDecoderConfig().then((M) => M.codec)),
                );
              }
              const g = l.attributes.get("video"),
                m = l.attributes.get("audio"),
                k = p.some((C) => da.includes(wi(C))),
                S = p.some((C) => fa.includes(wi(C)));
              if (g !== null && !k) {
                const C = a.find((_) => {
                  const B = _.attributes.get("group-id"),
                    R = _.attributes.get("type");
                  return B === g && R.toLowerCase() === "video";
                });
                e: if (C) {
                  const _ = C.attributes.get("uri");
                  if (_ === null) break e;
                  const B = Pt(i, _),
                    H = (await this.getSegmentedInputForPath(B).getTrackBackings()).find(
                      (K) => K.getType() === "video",
                    );
                  if (!H || (await H.getCodec()) === null) break e;
                  const W = await H.getDecoderConfig().then((K) => (K == null ? void 0 : K.codec) ?? null);
                  (v(W !== null), p.push(W));
                }
              }
              if (m !== null && !S) {
                const C = a.find((_) => {
                  const B = _.attributes.get("group-id"),
                    R = _.attributes.get("type");
                  return B === m && R.toLowerCase() === "audio";
                });
                e: if (C) {
                  const _ = C.attributes.get("uri");
                  if (_ === null) break e;
                  const B = Pt(i, _),
                    H = (await this.getSegmentedInputForPath(B).getTrackBackings()).find(
                      (K) => K.getType() === "audio",
                    );
                  if (!H || (await H.getCodec()) === null) break e;
                  const W = await H.getDecoderConfig().then((K) => (K == null ? void 0 : K.codec) ?? null);
                  (v(W !== null), p.push(W));
                }
              }
              p = [...new Set(p)];
              const w = l.attributes.getAsNumber("bandwidth");
              v(w !== null);
              const P = l.attributes.getAsNumber("average-bandwidth"),
                b = l.attributes.get("name"),
                x = async (C, _, B) => {
                  const R = new Set(C.map((Y) => wi(Y)));
                  if (R.size === 1) {
                    const [Y] = R;
                    return (v(Y), { codec: Y, fullCodecString: C.length === 1 ? C[0] : null });
                  }
                  const H = (await this.getSegmentedInputForPath(_).getTrackBackings()).filter(
                    (Y) => Y.getType() === B,
                  );
                  if (H.length !== 1)
                    throw new Error(
                      `Unsupported M3U8 file; a variant stream lists several ${B} codecs, but its media doesn't contain exactly one ${B} track.`,
                    );
                  const W = await H[0].getCodec();
                  if (W === null) return null;
                  const K = await H[0].getDecoderConfig();
                  return (v(K), { codec: W, fullCodecString: K.codec });
                },
                I = p.filter((C) => da.includes(wi(C))),
                T = p.filter((C) => fa.includes(wi(C)));
              for (const C of p)
                if (C === I[0]) {
                  const _ = a.filter(
                    (B) => B.attributes.get("group-id") === g && B.attributes.get("type").toLowerCase() === "video",
                  );
                  if (_.length === 0) {
                    const B = l.attributes.get("resolution");
                    let R = null,
                      M = null;
                    if (B) {
                      const W = B.match(/^(\d+)x(\d+)$/);
                      W && ((R = Number(W[1])), (M = Number(W[2])));
                    }
                    const H = await x(I, l.fullPath, "video");
                    H &&
                      d.push({
                        demuxer: this,
                        backingTrack: null,
                        default: !0,
                        autoselect: !0,
                        languageCode: Oe,
                        lineNumber: l.lineNumber,
                        fullPath: l.fullPath,
                        codec: H.codec,
                        fullCodecString: H.fullCodecString,
                        pairingMask: 1n << BigInt(f),
                        peakBitrate: w,
                        averageBitrate: P,
                        name: b,
                        hasOnlyKeyPackets: l.hasOnlyKeyPackets,
                        info: { type: "video", width: R, height: M },
                      });
                  } else {
                    const B = await Promise.all(_.map((R) => x(I, R.fullPath ?? l.fullPath, "video")));
                    for (let R = 0; R < _.length; R++) {
                      const M = _[R],
                        H = B[R];
                      if (!H) continue;
                      const W = M.attributes.get("resolution") ?? l.attributes.get("resolution");
                      let K = null,
                        Y = null;
                      if (W) {
                        const te = W.match(/^(\d+)x(\d+)$/);
                        te && ((K = Number(te[1])), (Y = Number(te[2])));
                      }
                      d.push({
                        demuxer: this,
                        backingTrack: null,
                        default: Yi(M.attributes),
                        autoselect: Yi(M.attributes) || ta(M.attributes),
                        languageCode: ia(M.attributes.get("language")),
                        lineNumber: M.lineNumber,
                        fullPath: M.fullPath ?? l.fullPath,
                        codec: H.codec,
                        fullCodecString: H.fullCodecString,
                        pairingMask: 1n << BigInt(f),
                        peakBitrate: M.fullPath === null ? w : null,
                        averageBitrate: M.fullPath === null ? P : null,
                        name: M.attributes.get("name"),
                        hasOnlyKeyPackets: l.hasOnlyKeyPackets,
                        info: { type: "video", width: K, height: Y },
                      });
                    }
                  }
                } else if (C === T[0]) {
                  const _ = a.filter(
                    (B) => B.attributes.get("group-id") === m && B.attributes.get("type").toLowerCase() === "audio",
                  );
                  if (_.length === 0) {
                    const B = await x(T, l.fullPath, "audio");
                    if (B) {
                      const R = l.attributes.get("channels");
                      d.push({
                        demuxer: this,
                        backingTrack: null,
                        default: !0,
                        autoselect: !0,
                        languageCode: Oe,
                        lineNumber: l.lineNumber,
                        fullPath: l.fullPath,
                        codec: B.codec,
                        fullCodecString: B.fullCodecString,
                        pairingMask: 1n << BigInt(f),
                        peakBitrate: w,
                        averageBitrate: P,
                        name: b,
                        hasOnlyKeyPackets: l.hasOnlyKeyPackets,
                        info: { type: "audio", numberOfChannels: ra(R) },
                      });
                    }
                  } else {
                    const B = await Promise.all(_.map((R) => x(T, R.fullPath ?? l.fullPath, "audio")));
                    for (let R = 0; R < _.length; R++) {
                      const M = _[R],
                        H = B[R];
                      if (!H) continue;
                      const W = M.attributes.get("channels") ?? l.attributes.get("channels");
                      d.push({
                        demuxer: this,
                        backingTrack: null,
                        default: Yi(M.attributes),
                        autoselect: Yi(M.attributes) || ta(M.attributes),
                        languageCode: ia(M.attributes.get("language")),
                        lineNumber: M.lineNumber,
                        fullPath: M.fullPath ?? l.fullPath,
                        codec: H.codec,
                        fullCodecString: H.fullCodecString,
                        pairingMask: 1n << BigInt(f),
                        peakBitrate: M.fullPath === null ? w : null,
                        averageBitrate: M.fullPath === null ? P : null,
                        name: M.attributes.get("name"),
                        hasOnlyKeyPackets: l.hasOnlyKeyPackets,
                        info: { type: "audio", numberOfChannels: ra(W) },
                      });
                    }
                  }
                }
              return d;
            }),
          ),
          c = [],
          u = (l) => {
            const f = c.find((d) => d.fullPath === l.fullPath && d.info.type === l.info.type);
            f
              ? ((f.pairingMask |= l.pairingMask),
                f.default || (f.default = l.default),
                f.autoselect || (f.autoselect = l.autoselect),
                (f.lineNumber = Math.min(f.lineNumber, l.lineNumber)),
                l.peakBitrate !== null && (f.peakBitrate = Math.max(f.peakBitrate ?? -1 / 0, l.peakBitrate)),
                l.averageBitrate !== null &&
                  (f.averageBitrate = Math.max(f.averageBitrate ?? -1 / 0, l.averageBitrate)),
                f.languageCode === Oe && (f.languageCode = l.languageCode))
              : c.push(l);
          };
        for (const l of o) for (const f of l) u(f);
        (c.sort((l, f) => l.lineNumber - f.lineNumber), (this.trackBackings = []));
        for (const l of c)
          l.info.type === "video" ? this.trackBackings.push(new Eo(l)) : this.trackBackings.push(new Bo(l));
        this.internalTracks = c;
      })())
    );
  }
  async getTrackBackings() {
    return (await this.readMetadata(), v(this.trackBackings), this.trackBackings);
  }
  getMediaOffsetForDiscontinuity(e) {
    let t = this.mediaOffsets.get(e);
    return (
      t ||
      ((t = (async () => {
        const i = this.getReferenceSegmentedInput();
        let n = await i.getFirstSegment();
        for (; n && n.discontinuityNumber < e; ) n = await i.getNextSegment(n, {});
        if (!n || n.discontinuityNumber !== e)
          throw new Error(
            `The reference playlist contains no segment in discontinuity ${e}, so the discontinuity can't be synchronized across tracks. If you think this is a bug, please raise an issue and include the playlist.`,
          );
        const s = i.getInputForSegment(n),
          a = (await i.getRawTimestampOffset(s)) ?? 0,
          o = await Un(s);
        if (o === null) throw new Error("The reference playlist's segment contains no media.");
        return n.timestamp - (a + o);
      })()),
      this.mediaOffsets.set(e, t),
      t)
    );
  }
  getReferenceSegmentedInput() {
    if (!this.hasMasterPlaylist) return this.segmentedInputs[0];
    v(this.internalTracks);
    const e = this.internalTracks.filter((a) => !a.hasOnlyKeyPackets),
      t = e.length > 0 ? e : this.internalTracks,
      i = t.filter((a) => a.info.type === "video"),
      n = i.length > 0 ? i : t,
      s = wr(n, (a) => a.peakBitrate ?? 1 / 0);
    return (v(s !== -1), this.getSegmentedInputForPath(n[s].fullPath));
  }
  getSegmentedInputForPath(e) {
    let t = this.segmentedInputs.find((n) => n.path === e);
    if (t) return t;
    let i = null;
    return (
      this.internalTracks &&
        (i = this.internalTracks.filter((s) => s.fullPath === e).map((s) => ({ type: s.info.type }))),
      (t = new ea(this, e, i, null)),
      this.segmentedInputs.push(t),
      t
    );
  }
  async getMetadataTags() {
    return {};
  }
  async getMimeType() {
    return wo;
  }
  dispose() {
    if (this.segmentedInputs) {
      for (const e of this.segmentedInputs) e.dispose();
      this.segmentedInputs.length = 0;
    }
  }
}
class _o {
  constructor(e) {
    ((this.internalTrack = e), (this.hydrationPromise = null));
  }
  hydrate() {
    return (
      this.hydrationPromise ??
      (this.hydrationPromise = (async () => {
        const e = this.internalTrack.demuxer.getSegmentedInputForPath(this.internalTrack.fullPath);
        let t = null;
        const n = (await e.getTrackBackings()).filter((s) => s.getType() === this.getType());
        if (n.length === 1) t = n[0];
        else if (this instanceof Eo) {
          for (const s of n)
            if ((await s.getCodec()) === this.getCodec()) {
              t = s;
              break;
            }
        } else {
          v(this instanceof Bo);
          for (const s of n)
            if ((await s.getCodec()) === this.getCodec()) {
              t = s;
              break;
            }
        }
        if (!t) throw new Error("Could not find matching track in underlying media data.");
        this.internalTrack.backingTrack = t;
      })())
    );
  }
  delegate(e) {
    return this.internalTrack.backingTrack ? e() : this.hydrate().then(e);
  }
  getCodec() {
    throw new Error("Not implemented on base class.");
  }
  getDisposition() {
    return { ...bt, default: this.internalTrack.autoselect, primary: this.internalTrack.default };
  }
  getPairingMask() {
    return this.internalTrack.pairingMask;
  }
  getInternalCodecId() {
    return null;
  }
  getLanguageCode() {
    return this.internalTrack.languageCode;
  }
  getName() {
    return this.internalTrack.name;
  }
  getNumber() {
    v(this.internalTrack.demuxer.internalTracks);
    const e = this.internalTrack.info.type;
    let t = 0;
    for (const i of this.internalTrack.demuxer.internalTracks)
      if ((i.info.type === e && t++, i === this.internalTrack)) break;
    return t;
  }
  getTimeResolution() {
    return this.delegate(() => this.internalTrack.backingTrack.getTimeResolution());
  }
  isRelativeToUnixEpoch() {
    return this.delegate(() => this.internalTrack.backingTrack.isRelativeToUnixEpoch());
  }
  getUnixTimeForTimestamp(e) {
    return this.delegate(() => this.internalTrack.backingTrack.getUnixTimeForTimestamp(e));
  }
  getBitrate() {
    return this.internalTrack.peakBitrate;
  }
  getAverageBitrate() {
    return this.internalTrack.averageBitrate;
  }
  async getDurationFromMetadata(e) {
    return (await this.hydrate(), this.internalTrack.backingTrack.getDurationFromMetadata(e));
  }
  async getLiveRefreshInterval() {
    return (await this.hydrate(), this.internalTrack.backingTrack.getLiveRefreshInterval());
  }
  getHasOnlyKeyPackets() {
    return this.internalTrack.hasOnlyKeyPackets || null;
  }
  async getFirstPacket(e) {
    return (this.prefetchReferencePlaylist(), await this.hydrate(), this.internalTrack.backingTrack.getFirstPacket(e));
  }
  async getPacket(e, t) {
    return (this.prefetchReferencePlaylist(), await this.hydrate(), this.internalTrack.backingTrack.getPacket(e, t));
  }
  async getKeyPacket(e, t) {
    return (this.prefetchReferencePlaylist(), await this.hydrate(), this.internalTrack.backingTrack.getKeyPacket(e, t));
  }
  async getNextPacket(e, t) {
    return (await this.hydrate(), this.internalTrack.backingTrack.getNextPacket(e, t));
  }
  async getNextKeyPacket(e, t) {
    return (await this.hydrate(), this.internalTrack.backingTrack.getNextKeyPacket(e, t));
  }
  prefetchReferencePlaylist() {
    this.internalTrack.demuxer
      .getReferenceSegmentedInput()
      .getFirstSegment()
      .catch(() => {});
  }
}
class Eo extends _o {
  constructor(e) {
    super(e);
  }
  get backingVideoTrack() {
    return this.internalTrack.backingTrack;
  }
  getType() {
    return "video";
  }
  getCodec() {
    return this.internalTrack.codec;
  }
  getCodedWidth() {
    return this.delegate(() => this.backingVideoTrack.getCodedWidth());
  }
  getCodedHeight() {
    return this.delegate(() => this.backingVideoTrack.getCodedHeight());
  }
  getSquarePixelWidth() {
    return this.delegate(() => this.backingVideoTrack.getSquarePixelWidth());
  }
  getSquarePixelHeight() {
    return this.delegate(() => this.backingVideoTrack.getSquarePixelHeight());
  }
  getMetadataDisplayWidth() {
    return this.backingVideoTrack ? null : this.internalTrack.info.width;
  }
  getMetadataDisplayHeight() {
    return this.backingVideoTrack ? null : this.internalTrack.info.height;
  }
  getTransformationMatrix() {
    return this.delegate(() => this.backingVideoTrack.getTransformationMatrix());
  }
  async getColorSpace() {
    return (await this.hydrate(), this.backingVideoTrack.getColorSpace());
  }
  async canBeTransparent() {
    return (await this.hydrate(), this.backingVideoTrack.canBeTransparent());
  }
  getMetadataCodecParameterString() {
    return this.backingVideoTrack ? null : this.internalTrack.fullCodecString;
  }
  async getDecoderConfig() {
    if ((await this.hydrate(), (await this.backingVideoTrack.getCodec()) !== this.getCodec()))
      throw new Error("The codec in the playlist doesn't match the codec of the media data.");
    return this.backingVideoTrack.getDecoderConfig();
  }
}
class Bo extends _o {
  constructor(e) {
    super(e);
  }
  get backingAudioTrack() {
    return this.internalTrack.backingTrack;
  }
  getType() {
    return "audio";
  }
  getCodec() {
    return this.internalTrack.codec;
  }
  getNumberOfChannels() {
    return this.internalTrack.info.numberOfChannels !== null
      ? this.internalTrack.info.numberOfChannels
      : this.delegate(() => this.backingAudioTrack.getNumberOfChannels());
  }
  getSampleRate() {
    return this.delegate(() => this.backingAudioTrack.getSampleRate());
  }
  getMetadataCodecParameterString() {
    return this.backingAudioTrack ? null : this.internalTrack.fullCodecString;
  }
  async getDecoderConfig() {
    if ((await this.hydrate(), (await this.backingAudioTrack.getCodec()) !== this.getCodec()))
      throw new Error("The codec in the playlist doesn't match the codec of the media data.");
    return this.backingAudioTrack.getDecoderConfig();
  }
}
const Yi = (r) => {
    const e = r.get("default");
    if (e === null) return !1;
    const t = e.toUpperCase();
    if (t === "YES") return !0;
    if (t === "NO") return !1;
    throw new Error(`Invalid M3U8 file; #EXT-X-MEDIA DEFAULT attribute must be YES or NO, got "${e}".`);
  },
  ta = (r) => {
    const e = r.get("autoselect");
    if (e === null) return !1;
    const t = e.toUpperCase();
    if (t === "YES") return !0;
    if (t === "NO") return !1;
    throw new Error(`Invalid M3U8 file; #EXT-X-MEDIA AUTOSELECT attribute must be YES or NO, got "${e}".`);
  },
  ia = (r) => {
    if (r === null) return Oe;
    const e = r.split("-")[0];
    return e || Oe;
  },
  ra = (r) => {
    if (r === null) return null;
    const [e, t] = r.split("/");
    if (t !== void 0 && t !== "-") return null;
    const i = Number(e);
    return Number.isInteger(i) && i > 0 ? i : null;
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ class st {
  constructor() {
    this._isIsobmff = !1;
  }
}
class Ro extends st {
  constructor() {
    (super(...arguments), (this._isIsobmff = !0));
  }
  async _getMajorBrand(e) {
    let t = e._reader.requestSlice(0, 12);
    if ((D(t) && (t = await t), !t)) return null;
    const i = U(t),
      n = he(t, 4);
    if (n !== "ftyp" && n !== "styp") return null;
    if (i === 1) {
      let s = e._reader.requestSlice(16, 4);
      return (D(s) && (s = await s), s ? he(s, 4) : null);
    }
    return he(t, 4);
  }
  _createDemuxer(e) {
    return new On(e);
  }
  get supportsTimestampedMediaData() {
    return !0;
  }
}
class $u extends Ro {
  async _getMatchPosition(e) {
    const t = await this._getMajorBrand(e);
    if (t !== null) return t !== "qt  " ? 0 : null;
    let i = 0;
    for (let n = 0; n < 10; n++) {
      let s = e._reader.requestSlice(i, 8);
      if ((D(s) && (s = await s), !s)) return null;
      let a = U(s),
        o = 8;
      if (a === 1) {
        let u = e._reader.requestSlice(i + 8, 8);
        if ((D(u) && (u = await u), !u)) return null;
        ((a = Ue(u)), (o = 16));
      }
      if (a < o) return null;
      const c = he(s, 4);
      if (c === "moof" || c === "sidx" || c === "moov" || c === "mdat") return 0;
      if (c === "emsg" || c === "prft" || c === "free" || c === "skip" || c === "wide") i += a;
      else return null;
    }
    return null;
  }
  get name() {
    return "MP4";
  }
  get mimeType() {
    return "video/mp4";
  }
}
class Yu extends Ro {
  async _getMatchPosition(e) {
    return (await this._getMajorBrand(e)) === "qt  " ? 0 : null;
  }
  get name() {
    return "QuickTime File Format";
  }
  get mimeType() {
    return "video/quicktime";
  }
}
class Ao extends st {
  async isSupportedEBMLOfDocType(e, t) {
    let i = e._reader.requestSlice(0, dt);
    if ((D(i) && (i = await i), !i)) return !1;
    const n = lo(i);
    if (n === null || n < 1 || n > 8 || ee(i, n) !== F.EBML) return !1;
    const a = ho(i);
    if (typeof a != "number") return !1;
    let o = e._reader.requestSlice(i.filePos, a);
    if ((D(o) && (o = await o), !o)) return !1;
    const c = i.filePos;
    for (; o.filePos <= c + a - Ge; ) {
      const u = it(o);
      if (!u) break;
      const { id: l, size: f } = u,
        d = o.filePos;
      if (f === void 0 || d + f > c + a || (f > 8 && l !== F.DocType)) return !1;
      switch (l) {
        case F.EBMLReadVersion:
          if (ee(o, f) !== 1) return !1;
          break;
        case F.DocType:
          if (ri(o, f) !== t) return !1;
          break;
        case F.DocTypeReadVersion:
          if (ee(o, f) > 4) return !1;
          break;
      }
      o.filePos = d + f;
    }
    return !0;
  }
  async _getMatchPosition(e) {
    return (await this.isSupportedEBMLOfDocType(e, "matroska")) ? 0 : null;
  }
  _createDemuxer(e) {
    return new Gl(e);
  }
  get name() {
    return "Matroska";
  }
  get mimeType() {
    return "video/x-matroska";
  }
  get supportsTimestampedMediaData() {
    return !0;
  }
}
class Qu extends Ao {
  async _getMatchPosition(e) {
    return (await this.isSupportedEBMLOfDocType(e, "webm")) ? 0 : null;
  }
  get name() {
    return "WebM";
  }
  get mimeType() {
    return "video/webm";
  }
}
class Zu extends st {
  async _getMatchPosition(e) {
    const t = await Vt(e._reader, 0),
      i = await pn(e._reader, t, 4096, null);
    return i ? (i.startPos === t ? 0 : i.startPos) : null;
  }
  _createDemuxer(e) {
    return new Jl(e);
  }
  get name() {
    return "MP3";
  }
  get mimeType() {
    return "audio/mpeg";
  }
  get supportsTimestampedMediaData() {
    return !1;
  }
}
class Ju extends st {
  async _getMatchPosition(e) {
    let t = e._reader.requestSlice(0, 12);
    if ((D(t) && (t = await t), !t)) return null;
    const i = he(t, 4);
    return i !== "RIFF" && i !== "RIFX" && i !== "RF64" ? null : (t.skip(4), he(t, 4) === "WAVE" ? 0 : null);
  }
  _createDemuxer(e) {
    return new uu(e);
  }
  get name() {
    return "WAVE";
  }
  get mimeType() {
    return "audio/wav";
  }
  get supportsTimestampedMediaData() {
    return !1;
  }
}
class ed extends st {
  async _getMatchPosition(e) {
    let t = e._reader.requestSlice(0, 4);
    return (D(t) && (t = await t), t && he(t, 4) === "OggS" ? 0 : null);
  }
  _createDemuxer(e) {
    return new cu(e);
  }
  get name() {
    return "Ogg";
  }
  get mimeType() {
    return "application/ogg";
  }
  get supportsTimestampedMediaData() {
    return !0;
  }
}
class td extends st {
  async _getMatchPosition(e) {
    const t = await Vt(e._reader, 0);
    let i = e._reader.requestSlice(t, 4);
    return (D(i) && (i = await i), i && he(i, 4) === "fLaC" ? 0 : null);
  }
  get name() {
    return "FLAC";
  }
  get mimeType() {
    return "audio/flac";
  }
  get supportsTimestampedMediaData() {
    return !1;
  }
  _createDemuxer(e) {
    return new Su(e);
  }
}
class id extends st {
  async _getMatchPosition(e) {
    const t = await Vt(e._reader, 0),
      i = await kn(e._reader, t, 4096, null);
    return i ? (i.startPos === t ? 0 : i.startPos) : null;
  }
  _createDemuxer(e) {
    return new fu(e);
  }
  get name() {
    return "ADTS";
  }
  get mimeType() {
    return "audio/aac";
  }
  get supportsTimestampedMediaData() {
    return !1;
  }
}
class rd extends st {
  async _getMatchPosition(e) {
    const t = We + 16 + 1;
    let i = e._reader.requestSlice(0, t);
    if ((D(i) && (i = await i), !i)) return null;
    const n = X(i, t);
    return (n[0] === 71 && n[We] === 71) || (n[0] === 71 && n[We + 16] === 71) || (n[4] === 71 && n[4 + We + 4] === 71)
      ? 0
      : null;
  }
  _createDemuxer(e) {
    return new zn(e);
  }
  get name() {
    return "MPEG Transport Stream";
  }
  get mimeType() {
    return "video/MP2T";
  }
  get supportsTimestampedMediaData() {
    return !0;
  }
}
class Fo extends st {
  async _getMatchPosition(e) {
    let t = e._reader.requestSlice(0, 7);
    if ((D(t) && (t = await t), !t || !(he(t, 7) === "#EXTM3U"))) return null;
    if (!(e._rootSource instanceof hi))
      throw new TypeError("HLS inputs require `InputOptions.source` to be a PathedSource or a ref to one.");
    return ((e._rootSource._usedForHls = !0), 0);
  }
  _createDemuxer(e) {
    return new Gu(e);
  }
  get name() {
    return "HTTP Live Streaming (HLS)";
  }
  get mimeType() {
    return wo;
  }
  get supportsTimestampedMediaData() {
    return !0;
  }
}
const nd = new $u(),
  sd = new Yu(),
  ad = new Ao(),
  od = new Qu(),
  cd = new Zu(),
  ld = new Ju(),
  ud = new ed(),
  dd = new id(),
  fd = new td(),
  hd = new rd(),
  md = new Fo(),
  pd = [md, nd, sd, ad, od, ld, ud, fd, cd, dd, hd],
  gd = (r, e) => {
    if (!r || typeof r != "object") throw new TypeError(`${e}, when provided, must be an object.`);
    if (r.isobmff !== void 0) {
      if (!r.isobmff || typeof r.isobmff != "object")
        throw new TypeError(`${e}.isobmff, when provided, must be an object.`);
      if (r.isobmff.resolveKeyId !== void 0 && typeof r.isobmff.resolveKeyId != "function")
        throw new TypeError(`${e}.isobmff.resolveKeyId, when provided, must be a function.`);
    }
    if (r.hls !== void 0) {
      if (!r.hls || typeof r.hls != "object") throw new TypeError(`${e}.hls, when provided, must be an object.`);
      if (r.hls.offsetTimestampsByDateTime !== void 0 && typeof r.hls.offsetTimestampsByDateTime != "boolean")
        throw new TypeError(`${e}.hls.offsetTimestampsByDateTime, when provided, must be a boolean.`);
    }
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const Mt = (r) => {
    if (!r || typeof r != "object") throw new TypeError("options must be an object.");
    if (r.metadataOnly !== void 0 && typeof r.metadataOnly != "boolean")
      throw new TypeError("options.metadataOnly, when defined, must be a boolean.");
    if (r.verifyKeyPackets !== void 0 && typeof r.verifyKeyPackets != "boolean")
      throw new TypeError("options.verifyKeyPackets, when defined, must be a boolean.");
    if (r.verifyKeyPackets && r.metadataOnly)
      throw new TypeError("options.verifyKeyPackets and options.metadataOnly cannot be enabled together.");
    if (r.skipLiveWait !== void 0 && typeof r.skipLiveWait != "boolean")
      throw new TypeError("options.skipLiveWait, when defined, must be a boolean.");
  },
  di = (r) => {
    if (!Sr(r)) throw new TypeError("timestamp must be a number.");
  },
  Kr = (r, e, t) =>
    t.verifyKeyPackets
      ? e.then(async (i) => {
          if (!i || i.type === "delta") return i;
          const n = await r.determinePacketType(i);
          return (n && (i.type = n), i);
        })
      : e;
class Vn {
  constructor(e) {
    if (!(e instanceof Vi)) throw new TypeError("track must be an InputTrack.");
    this._track = e;
  }
  async getFirstPacket(e = {}) {
    if ((Mt(e), this._track.input._disposed)) throw new Ee();
    return Kr(this._track, this._track._backing.getFirstPacket(e), e);
  }
  async getFirstKeyPacket(e = {}) {
    Mt(e);
    const t = await this.getFirstPacket(e);
    return t ? (t.type === "key" ? t : this.getNextKeyPacket(t, e)) : null;
  }
  async getPacket(e, t = {}) {
    if ((di(e), Mt(t), this._track.input._disposed)) throw new Ee();
    return Kr(this._track, this._track._backing.getPacket(e, t), t);
  }
  async getNextPacket(e, t = {}) {
    if (!(e instanceof _e)) throw new TypeError("packet must be an EncodedPacket.");
    if ((Mt(t), this._track.input._disposed)) throw new Ee();
    return Kr(this._track, this._track._backing.getNextPacket(e, t), t);
  }
  async getKeyPacket(e, t = {}) {
    if ((di(e), Mt(t), this._track.input._disposed)) throw new Ee();
    if (!t.verifyKeyPackets) return this._track._backing.getKeyPacket(e, t);
    let i = await this._track._backing.getKeyPacket(e, t);
    for (; i; ) {
      if ((v(i.type === "key"), (await this._track.determinePacketType(i)) !== "delta")) return i;
      let s = 1 / (await this._track.getTimeResolution()),
        a;
      for (; (a = await this._track._backing.getKeyPacket(i.timestamp - s, t)), !(!a || a.timestamp < i.timestamp); )
        s *= 2;
      i = a;
    }
    return null;
  }
  async getNextKeyPacket(e, t = {}) {
    if (!(e instanceof _e)) throw new TypeError("packet must be an EncodedPacket.");
    if ((Mt(t), this._track.input._disposed)) throw new Ee();
    if (!t.verifyKeyPackets) return this._track._backing.getNextKeyPacket(e, t);
    let i = await this._track._backing.getNextKeyPacket(e, t);
    for (; i; ) {
      if ((v(i.type === "key"), (await this._track.determinePacketType(i)) !== "delta")) return i;
      i = await this._track._backing.getNextKeyPacket(i, t);
    }
    return null;
  }
  packets(e, t, i = {}) {
    if (e !== void 0 && !(e instanceof _e)) throw new TypeError("startPacket must be an EncodedPacket.");
    if (e !== void 0 && e.isMetadataOnly && !(i != null && i.metadataOnly))
      throw new TypeError("startPacket can only be metadata-only if options.metadataOnly is enabled.");
    if (t !== void 0 && !(t instanceof _e)) throw new TypeError("endPacket must be an EncodedPacket.");
    if ((Mt(i), this._track.input._disposed)) throw new Ee();
    const n = [];
    let { promise: s, resolve: a } = Ae(),
      { promise: o, resolve: c } = Ae(),
      u = !1,
      l = !1,
      f = null,
      d = !1;
    const h = () => {
      if (n.length >= 128) return !0;
      if (n.length < 8) return !1;
      let g = 1 / 0,
        m = -1 / 0;
      for (const k of n) ((g = Math.min(g, k.timestamp)), (m = Math.max(m, k.timestamp)));
      return m - g >= 1;
    };
    (async () => {
      let g = e ?? (await this.getFirstPacket(i));
      for (
        ;
        g && !l && !this._track.input._disposed && !(t && g.sequenceNumber >= (t == null ? void 0 : t.sequenceNumber));

      ) {
        if (h()) {
          (({ promise: o, resolve: c } = Ae()), await o);
          continue;
        }
        (n.push(g), a(), ({ promise: s, resolve: a } = Ae()), (g = await this.getNextPacket(g, i)));
      }
      ((u = !0), a());
    })().catch((g) => {
      d || ((f = g), (d = !0), a());
    });
    const p = this._track;
    return {
      async next() {
        for (;;) {
          if (p.input._disposed) throw new Ee();
          if (l) return { value: void 0, done: !0 };
          if (d) throw f;
          if (n.length > 0) {
            const g = n.shift();
            return (c(), { value: g, done: !1 });
          } else {
            if (u) return { value: void 0, done: !0 };
            await s;
          }
        }
      },
      async return() {
        return ((l = !0), c(), a(), { value: void 0, done: !0 });
      },
      async throw(g) {
        throw g;
      },
      [Symbol.asyncIterator]() {
        return this;
      },
    };
  }
}
const na = 4;
class kd {
  constructor(e, t) {
    ((this.onSample = e), (this.onError = t), (this.onDequeue = null));
  }
}
class yd {
  mediaSamplesInRange(e = -1 / 0, t = 1 / 0, i) {
    (di(e), di(t));
    const n = [];
    let s = !1,
      a = null,
      { promise: o, resolve: c } = Ae(),
      { promise: u, resolve: l } = Ae(),
      f = !1,
      d = !1,
      h = !1,
      p = null,
      g = null,
      m = !1;
    const k = { ...i, verifyKeyPackets: !0, metadataOnly: !1 },
      S = this._track,
      w = () => {
        (a == null || a.close(), (a = null));
        for (const b of n) b.close();
        n.length = 0;
      },
      P = () => {
        ((h = !0), (d = !0), l(), c());
      };
    return (
      S.input._disposed || S.input._disposeCallbacks.add(P),
      (async () => {
        ((p = await this._createDecoder(
          (R) => {
            if ((l(), R.timestamp >= t && (d = !0), d)) {
              R.close();
              return;
            }
            (a && (R.timestamp > e ? (n.push(a), (s = !0)) : a.close()),
              R.timestamp >= e && (n.push(R), (s = !0)),
              (a = s ? null : R),
              n.length > 0 && (c(), ({ promise: o, resolve: c } = Ae())));
          },
          (R) => {
            m || ((g = R), (m = !0), c());
          },
        )),
          (p.onDequeue = () => l()));
        const b = this._createPacketSink(),
          x = await this._getPreRollDuration(),
          I = await b.getPacket(e, k),
          T =
            (await b.getKeyPacket(((I == null ? void 0 : I.timestamp) ?? e) - x, k)) ?? (await b.getFirstKeyPacket(k));
        let C = T;
        const B = b.packets(T ?? void 0, void 0, k);
        for (await B.next(); C && !d && !this._track.input._disposed; ) {
          if (n.length + p.getDecodeQueueSize() >= na) {
            (({ promise: u, resolve: l } = Ae()), await u);
            continue;
          }
          p.decode(C);
          const R = await B.next();
          if (R.done) break;
          C = R.value;
        }
        (await B.return(),
          !h && !this._track.input._disposed && (await p.flush()),
          !s && a && (n.push(a), (a = null)),
          (f = !0),
          c());
      })()
        .catch((b) => {
          m || ((g = b), (m = !0), c());
        })
        .finally(() => {
          (S.input._disposeCallbacks.delete(P), p == null || p.close(), S.input._disposed && w());
        }),
      {
        async next() {
          for (;;) {
            if (S.input._disposed) throw (P(), w(), new Ee());
            if (h) return { value: void 0, done: !0 };
            if (m) throw (P(), w(), g);
            if (n.length > 0) {
              const b = n.shift();
              return (l(), { value: b, done: !1 });
            } else if (!f) await o;
            else return { value: void 0, done: !0 };
          }
        },
        async return() {
          return (P(), w(), { value: void 0, done: !0 });
        },
        async throw(b) {
          throw (await this.return(), b);
        },
        [Symbol.asyncIterator]() {
          return this;
        },
      }
    );
  }
  mediaSamplesAtTimestamps(e, t) {
    hc(e);
    const i = fc(e),
      n = [],
      s = [];
    let { promise: a, resolve: o } = Ae(),
      { promise: c, resolve: u } = Ae(),
      l = !1,
      f = !1;
    const { promise: d, resolve: h } = Ae();
    let p = null,
      g = null,
      m = !1;
    const k = (T) => {
      (s.push(T), o(), ({ promise: a, resolve: o } = Ae()));
    };
    let S = null;
    const w = (T) => {
        for (let C = 0; C < T; C++) k(S && (C < T - 1 ? S.clone() : S));
        (T === 0 && (S == null || S.close()), (S = null));
      },
      P = { ...t, verifyKeyPackets: !0, metadataOnly: !1 },
      b = this._track,
      x = () => {
        (S == null || S.close(), (S = null));
        for (const T of s) T == null || T.close();
        s.length = 0;
      },
      I = () => {
        ((f = !0), h(), u(), o());
      };
    return (
      b.input._disposed || b.input._disposeCallbacks.add(I),
      (async () => {
        ((p = await this._createDecoder(
          (Y) => {
            if ((u(), f)) {
              Y.close();
              return;
            }
            let te = 0;
            for (; n.length > 0 && Y.timestamp - n[0] > 1e-10; ) (te++, n.shift());
            (w(te), (S = Y));
          },
          (Y) => {
            m || ((g = Y), (m = !0), o());
          },
        )),
          (p.onDequeue = () => u()));
        const T = this._createPacketSink(),
          C = await this._getPreRollDuration();
        let _ = null,
          B = -1 / 0,
          R = null,
          M = null,
          H = -1;
        const W = async () => {
            (v(R), v(p));
            let Y = M;
            for (Y || ((Y = R), p.decode(Y)); Y.sequenceNumber < H; ) {
              for (; s.length + p.getDecodeQueueSize() >= na && !f; ) (({ promise: c, resolve: u } = Ae()), await c);
              if (f) break;
              const te = await T.getNextPacket(Y, P);
              if (!te) throw new Error("Internal error: couldn't get next packet when one was expected.");
              (p.decode(te), (Y = te));
            }
            M = Y;
          },
          K = async () => {
            (v(p), await p.flush(), w(n.length), (n.length = 0));
          };
        try {
          for (;;) {
            const Y = i.next();
            Y.catch(() => {});
            const te = await Promise.race([Y, d]);
            if (!te || te.done) break;
            const ue = te.value;
            if ((di(ue), f || this._track.input._disposed)) break;
            const se = await T.getPacket(ue, P);
            let re = se && (await T.getKeyPacket(se.timestamp - C, P));
            if (se && !re) {
              const ge = await T.getFirstKeyPacket(P);
              ge && ge.timestamp <= se.timestamp && (re = ge);
            }
            if (!se || !re) {
              (_ && (await K()), k(null), (_ = null));
              continue;
            }
            ((!_ || re.sequenceNumber > H + 1 || ue < B) && (_ && (await K()), (R = re), (M = null), (H = -1)),
              n.push(ue),
              (H = Math.max(se.sequenceNumber, H)),
              (_ = se),
              (B = ue),
              await W());
          }
        } finally {
          i.return().catch(() => {});
        }
        (!f && !this._track.input._disposed && (await K()), (l = !0), o());
      })()
        .catch((T) => {
          m || ((g = T), (m = !0), o());
        })
        .finally(() => {
          (b.input._disposeCallbacks.delete(I), p == null || p.close(), b.input._disposed && x());
        }),
      {
        async next() {
          for (;;) {
            if (b.input._disposed) throw (I(), x(), new Ee());
            if (f) return { value: void 0, done: !0 };
            if (m) throw (I(), x(), g);
            if (s.length > 0) {
              const T = s.shift();
              return (v(T !== void 0), u(), { value: T, done: !1 });
            } else if (!l) await a;
            else return { value: void 0, done: !0 };
          }
        },
        async return() {
          return (I(), x(), { value: void 0, done: !0 });
        },
        async throw(T) {
          throw (await this.return(), T);
        },
        [Symbol.asyncIterator]() {
          return this;
        },
      }
    );
  }
}
class bd extends kd {
  constructor(e, t, i, n, s, a, o) {
    var u, l, f, d;
    (super(e, t),
      (this.codec = i),
      (this.decoderConfig = n),
      (this.rotation = s),
      (this.flip = a),
      (this.timeResolution = o),
      (this.decoder = null),
      (this.customDecoder = null),
      (this.customDecoderCallSerializer = new yc()),
      (this.customDecoderQueueSize = 0),
      (this.inputTimestamps = []),
      (this.sampleQueue = []),
      (this.currentPacketIndex = 0),
      (this.raslSkipped = !1),
      (this.alphaDecoder = null),
      (this.alphaHadKeyframe = !1),
      (this.colorQueue = []),
      (this.alphaQueue = []),
      (this.merger = null),
      (this.decodedAlphaChunkCount = 0),
      (this.alphaDecoderQueueSize = 0),
      (this.nullAlphaFrameQueue = []),
      (this.currentAlphaPacketIndex = 0),
      (this.alphaRaslSkipped = !1),
      (this.finalSamples = []),
      (this.mergeAlphaPromises = []),
      (this.flushing = !1),
      (this.frameCopyContext = null));
    const c = Ya.find((h) => h.supports(i, n));
    if (c)
      ((this.customDecoder = new c()),
        (this.customDecoder.codec = i),
        (this.customDecoder.config = n),
        (this.customDecoder.onSample = (h) => {
          if (!(h instanceof Ze)) throw new TypeError("The argument passed to onSample must be a VideoSample.");
          this.finalizeAndEmitSample(h);
        }),
        (this.customDecoder.onError = (h) => {
          t(h);
        }),
        this.customDecoderCallSerializer.call(() => this.customDecoder.init()).catch((h) => t(h)));
    else {
      const h = (g) => {
        if (this.alphaQueue.length > 0) {
          const m = this.alphaQueue.shift();
          (v(m !== void 0), this.mergeAlpha(g, m));
        } else this.colorQueue.push(g);
      };
      if (Ti()) {
        if (i === "avc" && this.decoderConfig.description) {
          const g = Bn($e(this.decoderConfig.description));
          if (g && g.sequenceParameterSets.length > 0) {
            const m = Lt(g.sequenceParameterSets[0]);
            m &&
              m.frameMbsOnlyFlag === 0 &&
              (this.decoderConfig = { ...this.decoderConfig, hardwareAcceleration: "prefer-software" });
            let k = !1;
            for (let S = 0; S < g.sequenceParameterSets.length; S++) {
              const w = Lt(g.sequenceParameterSets[S]);
              w &&
                w.maxDecFrameBuffering !== 0 &&
                w.bitstreamRestrictionFlag !== 1 &&
                ((g.sequenceParameterSets[S] = cs(w)), (k = !0));
            }
            k && (this.decoderConfig = { ...this.decoderConfig, description: Lc(g) });
          }
        }
        xn(this.decoderConfig.colorSpace) ||
          (this.decoderConfig = {
            ...this.decoderConfig,
            colorSpace: {
              primaries: ((u = this.decoderConfig.colorSpace) == null ? void 0 : u.primaries) ?? "bt709",
              matrix: ((l = this.decoderConfig.colorSpace) == null ? void 0 : l.matrix) ?? "bt709",
              transfer: ((f = this.decoderConfig.colorSpace) == null ? void 0 : f.transfer) ?? "bt709",
              fullRange: ((d = this.decoderConfig.colorSpace) == null ? void 0 : d.fullRange) ?? !1,
            },
          });
      }
      const p = new Error("Decoding error").stack;
      ((this.decoder = new VideoDecoder({
        output: (g) => {
          try {
            h(this.copyFrameIfNeeded(g));
          } catch (m) {
            this.onError(m);
          }
        },
        error: (g) => {
          ((g.stack = p), this.onError(g));
        },
      })),
        this.decoder.addEventListener("dequeue", () => {
          var g;
          (g = this.onDequeue) == null || g.call(this);
        }),
        this.decoder.configure(this.decoderConfig));
    }
  }
  getDecodeQueueSize() {
    var e;
    return this.customDecoder
      ? this.customDecoderQueueSize
      : (v(this.decoder),
        Math.max(this.decoder.decodeQueueSize, ((e = this.alphaDecoder) == null ? void 0 : e.decodeQueueSize) ?? 0) +
          this.finalSamples.length);
  }
  decode(e) {
    if (this.codec === "hevc" && this.currentPacketIndex > 0 && !this.raslSkipped) {
      if (this.hasHevcRaslPicture(e.data)) return;
      this.raslSkipped = !0;
    }
    if (this.customDecoder)
      (this.customDecoderQueueSize++,
        this.customDecoderCallSerializer
          .call(() => this.customDecoder.decode(e))
          .catch((t) => this.onError(t))
          .finally(() => {
            var t;
            (this.customDecoderQueueSize--, (t = this.onDequeue) == null || t.call(this));
          }));
    else {
      if ((v(this.decoder), !Or())) {
        const t = il(this.codec, e.data);
        for (let i = 0; i < t; i++) is(this.inputTimestamps, e.timestamp, (n) => n);
      }
      if (Ti() && this.currentPacketIndex === 0) {
        const t = this.fixFirstPacketDataForChromium(e.data);
        t && (e = e.clone({ data: t }));
      }
      (this.decoder.decode(e.toEncodedVideoChunk()), this.decodeAlphaData(e));
    }
    this.currentPacketIndex++;
  }
  decodeAlphaData(e) {
    if (!e.sideData.alpha) {
      this.pushNullAlphaFrame();
      return;
    }
    if ((this.merger || (this.merger = new Sd()), !this.alphaDecoder)) {
      const i = (s) => {
          if (this.colorQueue.length > 0) {
            const a = this.colorQueue.shift();
            (v(a !== void 0), this.mergeAlpha(a, s));
          } else this.alphaQueue.push(s);
          for (
            this.decodedAlphaChunkCount++;
            this.nullAlphaFrameQueue.length > 0 && this.nullAlphaFrameQueue[0] === this.decodedAlphaChunkCount;

          )
            if ((this.nullAlphaFrameQueue.shift(), this.colorQueue.length > 0)) {
              const a = this.colorQueue.shift();
              (v(a !== void 0), this.mergeAlpha(a, null));
            } else this.alphaQueue.push(null);
          this.alphaDecoderQueueSize--;
        },
        n = new Error("Decoding error").stack;
      ((this.alphaDecoder = new VideoDecoder({
        output: (s) => {
          try {
            i(this.copyFrameIfNeeded(s));
          } catch (a) {
            this.onError(a);
          }
        },
        error: (s) => {
          ((s.stack = n), this.onError(s));
        },
      })),
        this.alphaDecoder.addEventListener("dequeue", () => {
          var s;
          (s = this.onDequeue) == null || s.call(this);
        }),
        this.alphaDecoder.configure({
          ...this.decoderConfig,
          colorSpace: { fullRange: !0, matrix: "bt709", primaries: "bt709", transfer: "bt709" },
        }));
    }
    const t = Fn(this.codec, this.decoderConfig, e.sideData.alpha);
    if ((this.alphaHadKeyframe || (this.alphaHadKeyframe = t === "key"), this.alphaHadKeyframe)) {
      if (this.codec === "hevc" && this.currentAlphaPacketIndex > 0 && !this.alphaRaslSkipped) {
        if (this.hasHevcRaslPicture(e.sideData.alpha)) {
          this.pushNullAlphaFrame();
          return;
        }
        this.alphaRaslSkipped = !0;
      }
      if (Ti() && this.currentAlphaPacketIndex === 0) {
        const i = this.fixFirstPacketDataForChromium(e.sideData.alpha);
        i && (e = e.clone({ sideData: { ...e.sideData, alpha: i } }));
      }
      (this.currentAlphaPacketIndex++,
        this.alphaDecoder.decode(e.alphaToEncodedVideoChunk(t ?? e.type)),
        this.alphaDecoderQueueSize++);
    } else this.pushNullAlphaFrame();
  }
  fixFirstPacketDataForChromium(e) {
    if (this.codec === "avc") {
      const t = [];
      let i = !1;
      for (const n of Ma(e, this.decoderConfig)) {
        const s = Di(e[n.offset]);
        if ((i || (i = s >= 1 && s <= 5), s === Ce.AUD)) {
          if (i) break;
          t.length = 0;
        }
        (s >= 20 && s <= 31) || t.push(e.subarray(n.offset, n.offset + n.length));
      }
      if (!this.decoderConfig.description)
        for (let n = 0; n < t.length; n++) {
          const s = t[n];
          if (Di(s[0]) !== Ce.SPS) continue;
          const a = Lt(s);
          a && a.maxDecFrameBuffering !== 0 && a.bitstreamRestrictionFlag !== 1 && (t[n] = cs(a));
        }
      return Hc(t, this.decoderConfig);
    } else return this.codec === "hevc" ? $c(e, this.decoderConfig) : null;
  }
  pushNullAlphaFrame() {
    this.alphaDecoderQueueSize === 0
      ? this.alphaQueue.push(null)
      : this.nullAlphaFrameQueue.push(this.decodedAlphaChunkCount + this.alphaDecoderQueueSize);
  }
  hasHevcRaslPicture(e) {
    for (const t of ur(e, this.decoderConfig)) {
      const i = Hi(e[t.offset]);
      if (i === pe.RASL_N || i === pe.RASL_R) return !0;
    }
    return !1;
  }
  sampleHandler(e) {
    if (Or()) {
      if (this.sampleQueue.length > 0 && e.timestamp >= ve(this.sampleQueue).timestamp) {
        for (const t of this.sampleQueue) this.finalizeAndEmitSample(t);
        this.sampleQueue.length = 0;
      }
      is(this.sampleQueue, e, (t) => t.timestamp);
    } else {
      const t = this.inputTimestamps.shift();
      (v(t !== void 0), e.setTimestamp(t), this.finalizeAndEmitSample(e));
    }
  }
  finalizeAndEmitSample(e) {
    (e.setTimestamp(Math.round(e.timestamp * this.timeResolution) / this.timeResolution),
      e.setDuration(Math.round(e.duration * this.timeResolution) / this.timeResolution),
      e.setRotation(this.rotation),
      e.setFlip(this.flip),
      this.onSample(e));
  }
  async mergeAlpha(e, t) {
    const i = Ae();
    this.mergeAlphaPromises.push(i.promise);
    const n = { sample: null };
    this.finalSamples.push(n);
    try {
      if (!t) n.sample = new Ze(e);
      else {
        v(this.merger);
        const s = await this.merger.merge(e, t);
        n.sample = new Ze(s);
      }
      for (; this.finalSamples.length > 0 && this.finalSamples[0].sample !== null; ) {
        const s = this.finalSamples.shift();
        this.sampleHandler(s.sample);
      }
    } catch (s) {
      for (rn(this.finalSamples, n); this.finalSamples.length > 0 && this.finalSamples[0].sample !== null; )
        this.finalSamples.shift().sample.close();
      this.onError(s);
    } finally {
      (rn(this.mergeAlphaPromises, i.promise), i.resolve());
    }
  }
  copyFrameIfNeeded(e) {
    if (!Ti() || !Sc()) return e;
    const t = e.visibleRect,
      i = t.width,
      n = t.height;
    if (!this.frameCopyContext) {
      let o;
      if (
        (typeof OffscreenCanvas < "u"
          ? (o = new OffscreenCanvas(i, n).getContext("2d", { alpha: !1 }))
          : (o = document.createElement("canvas").getContext("2d", { alpha: !1 })),
        !o)
      )
        throw new Error("The '2d' canvas context is required to decode video on Chromium for Android.");
      this.frameCopyContext = o;
    }
    const s = this.frameCopyContext.canvas;
    ((s.width !== i || s.height !== n) && ((s.width = i), (s.height = n)),
      this.frameCopyContext.drawImage(e, 0, 0, i, n),
      this.flushing && this.frameCopyContext.getImageData(0, 0, 1, 1));
    const a = new VideoFrame(s, {
      timestamp: e.timestamp,
      duration: e.duration ?? void 0,
      displayWidth: e.displayWidth,
      displayHeight: e.displayHeight,
    });
    return (e.close(), a);
  }
  async flush() {
    var e;
    if (
      (this.customDecoder
        ? await this.customDecoderCallSerializer.call(() => this.customDecoder.flush())
        : (v(this.decoder),
          (this.flushing = !0),
          await Promise.all([this.decoder.flush(), (e = this.alphaDecoder) == null ? void 0 : e.flush()]),
          (this.flushing = !1),
          await Promise.all(this.mergeAlphaPromises),
          (this.inputTimestamps.length = 0),
          this.colorQueue.forEach((t) => t.close()),
          (this.colorQueue.length = 0),
          this.alphaQueue.forEach((t) => (t == null ? void 0 : t.close())),
          (this.alphaQueue.length = 0),
          (this.alphaHadKeyframe = !1),
          (this.decodedAlphaChunkCount = 0),
          (this.alphaDecoderQueueSize = 0),
          (this.nullAlphaFrameQueue.length = 0),
          (this.currentAlphaPacketIndex = 0),
          (this.alphaRaslSkipped = !1)),
      Or())
    ) {
      for (const t of this.sampleQueue) this.finalizeAndEmitSample(t);
      this.sampleQueue.length = 0;
    }
    ((this.currentPacketIndex = 0), (this.raslSkipped = !1));
  }
  close() {
    var e;
    this.customDecoder
      ? this.customDecoderCallSerializer.call(() => this.customDecoder.close()).catch((t) => this.onError(t))
      : (v(this.decoder),
        this.decoder.state !== "closed" && this.decoder.close(),
        this.alphaDecoder && this.alphaDecoder.state !== "closed" && this.alphaDecoder.close(),
        this.colorQueue.forEach((t) => t.close()),
        (this.colorQueue.length = 0),
        this.alphaQueue.forEach((t) => (t == null ? void 0 : t.close())),
        (this.alphaQueue.length = 0),
        (e = this.merger) == null || e.close());
    for (const t of this.sampleQueue) t.close();
    this.sampleQueue.length = 0;
  }
}
class Sd {
  constructor() {
    ((this.workers = []), (this.nextWorkerIndex = 0), (this.pendingRequests = new Map()), (this.nextRequestId = 0));
  }
  merge(e, t) {
    if (this.workers.length === 0) {
      const a = Fi(navigator.hardwareConcurrency, 1, 4);
      for (let o = 0; o < a; o++) {
        const c = Cc("color-alpha-merger", wd);
        (c.addEventListener("message", (u) => {
          const l = u.data,
            f = this.pendingRequests.get(l.id);
          if (!f) {
            "frame" in l && l.frame.close();
            return;
          }
          (this.pendingRequests.delete(l.id), "error" in l ? f.reject(new Error(l.error)) : f.resolve(l.frame));
        }),
          c.addEventListener("error", (u) => {
            const l = new Error(u.message || "Color/alpha merge worker error.");
            for (const f of this.pendingRequests.values()) f.reject(l);
            this.pendingRequests.clear();
          }),
          this.workers.push(c));
      }
    }
    const i = this.nextRequestId++,
      n = Ae();
    this.pendingRequests.set(i, n);
    const s = this.workers[this.nextWorkerIndex];
    return (
      (this.nextWorkerIndex = (this.nextWorkerIndex + 1) % this.workers.length),
      s.postMessage({ id: i, color: e, alpha: t }, { transfer: [e, t] }),
      n.promise
    );
  }
  close() {
    for (const t of this.workers) t.terminate();
    this.workers.length = 0;
    const e = new Error("Color/alpha merger closed.");
    for (const t of this.pendingRequests.values()) t.reject(e);
    this.pendingRequests.clear();
  }
}
const wd = () => {
    let r = null,
      e = null,
      t = Promise.resolve();
    self.addEventListener("message", (c) => {
      const { id: u, color: l, alpha: f } = c.data;
      t = t.then(async () => {
        try {
          const d = await i(l, f);
          self.postMessage({ id: u, frame: d }, { transfer: [d] });
        } catch (d) {
          self.postMessage({ id: u, error: d.message });
        } finally {
          (l.close(), f.close());
        }
      });
    });
    const i = async (c, u) => {
        const l = c.format,
          f = u.format;
        if (!l || !f) throw new Error("CPU color/alpha merging requires a known VideoFrame format.");
        const d = l.includes("P10"),
          h = l.includes("P12"),
          p = f.includes("P10"),
          g = f.includes("P12");
        if (p !== d || g !== h)
          throw new Error(
            `CPU color/alpha merging requires the alpha frame to have the same bit depth as the color frame (color: '${l}', alpha: '${f}').`,
          );
        if (l === "RGBX" || l === "RGBA" || l === "BGRX" || l === "BGRA") return await n(c, u, l);
        if (
          l === "I420" ||
          l === "I420P10" ||
          l === "I420P12" ||
          l === "I422" ||
          l === "I422P10" ||
          l === "I422P12" ||
          l === "I444" ||
          l === "I444P10" ||
          l === "I444P12"
        )
          return await s(c, u, l);
        if (l === "NV12") return await a(c, u);
        throw new Error(`CPU color/alpha merging does not support format '${l}'.`);
      },
      n = async (c, u, l) => {
        var S, w;
        const f = ((S = c.visibleRect) == null ? void 0 : S.width) ?? c.codedWidth,
          d = ((w = c.visibleRect) == null ? void 0 : w.height) ?? c.codedHeight,
          h = f * d,
          p = new Uint8Array(h * 4);
        await c.copyTo(p);
        const g = await o(u, f, d, 1);
        for (let P = 0, b = 3; P < h; P++, b += 4) p[b] = g[P];
        const k = {
          format: l === "RGBX" || l === "RGBA" ? "RGBA" : "BGRA",
          codedWidth: f,
          codedHeight: d,
          displayWidth: c.displayWidth,
          displayHeight: c.displayHeight,
          colorSpace: c.colorSpace.toJSON(),
          timestamp: c.timestamp,
          duration: c.duration ?? void 0,
          transfer: [p.buffer],
        };
        return new VideoFrame(p, k);
      },
      s = async (c, u, l) => {
        var M, H;
        const f = ((M = c.visibleRect) == null ? void 0 : M.width) ?? c.codedWidth,
          d = ((H = c.visibleRect) == null ? void 0 : H.height) ?? c.codedHeight,
          h = l.includes("P10"),
          p = l.includes("P12"),
          g = h || p ? 2 : 1;
        let m, k;
        l.startsWith("I420")
          ? ((m = Math.ceil(f / 2)), (k = Math.ceil(d / 2)))
          : l.startsWith("I422")
            ? ((m = Math.ceil(f / 2)), (k = d))
            : ((m = f), (k = d));
        const S = f * d,
          w = m * k,
          P = S * g,
          b = w * g,
          x = S * g,
          I = P + 2 * b + x,
          T = new Uint8Array(I);
        await c.copyTo(T);
        const C = await o(u, f, d, g),
          _ = P + 2 * b;
        T.set(C, _);
        const R = {
          format: l.slice(0, 4) + "A" + l.slice(4),
          codedWidth: f,
          codedHeight: d,
          displayWidth: c.displayWidth,
          displayHeight: c.displayHeight,
          colorSpace: c.colorSpace.toJSON(),
          timestamp: c.timestamp,
          duration: c.duration ?? void 0,
          transfer: [T.buffer],
        };
        return new VideoFrame(T, R);
      },
      a = async (c, u) => {
        var I, T;
        const l = ((I = c.visibleRect) == null ? void 0 : I.width) ?? c.codedWidth,
          f = ((T = c.visibleRect) == null ? void 0 : T.height) ?? c.codedHeight,
          d = l * f,
          h = Math.ceil(l / 2),
          p = Math.ceil(f / 2),
          g = h * p,
          m = c.allocationSize();
        ((!e || e.byteLength !== m) && (e = new Uint8Array(m)), await c.copyTo(e));
        const k = new Uint8Array(d + 2 * g + d);
        k.set(e.subarray(0, d), 0);
        const S = d,
          w = d + g,
          P = d;
        for (let C = 0; C < g; C++) ((k[S + C] = e[P + C * 2]), (k[w + C] = e[P + C * 2 + 1]));
        const b = await o(u, l, f, 1);
        k.set(b, d + 2 * g);
        const x = {
          format: "I420A",
          codedWidth: l,
          codedHeight: f,
          displayWidth: c.displayWidth,
          displayHeight: c.displayHeight,
          colorSpace: c.colorSpace.toJSON(),
          timestamp: c.timestamp,
          duration: c.duration ?? void 0,
          transfer: [k.buffer],
        };
        return new VideoFrame(k, x);
      },
      o = async (c, u, l, f) => {
        const d = c.allocationSize();
        ((!r || r.byteLength !== d) && (r = new Uint8Array(d)), await c.copyTo(r));
        const h = c.format;
        if (h === "RGBA" || h === "BGRA" || h === "RGBX" || h === "BGRX") {
          const p = h === "RGBA" || h === "RGBX" ? 0 : 2,
            g = u * l;
          for (let m = 0; m < g; m++) r[m] = r[m * 4 + p];
          return r.subarray(0, g);
        } else {
          const p = r.subarray(0, u * l * f);
          if (c.colorSpace.fullRange === !1) {
            const g = h.includes("P12") ? 12 : h.includes("P10") ? 10 : 8,
              m = 16 << (g - 8),
              k = 235 << (g - 8),
              S = (1 << g) - 1,
              w = f === 2 ? new Uint16Array(p.buffer, 0, u * l) : p;
            for (let P = 0; P < w.length; P++) {
              const b = Math.round(((w[P] - m) * S) / (k - m));
              w[P] = Math.min(Math.max(b, 0), S);
            }
          }
          return p;
        }
      };
  },
  Td = (r) => {
    if (!r || typeof r != "object") throw new TypeError("decoderOptions must be an object.");
    if (
      r.hardwareAcceleration !== void 0 &&
      !["no-preference", "prefer-hardware", "prefer-software"].includes(r.hardwareAcceleration)
    )
      throw new TypeError(
        "decoderOptions.hardwareAcceleration, when provided, must be 'no-preference', 'prefer-hardware' or 'prefer-software'.",
      );
    if (r.optimizeForLatency !== void 0 && typeof r.optimizeForLatency != "boolean")
      throw new TypeError("decoderOptions.optimizeForLatency, when provided, must be a boolean.");
  };
class xd extends yd {
  constructor(e, t = {}) {
    if (!(e instanceof qn)) throw new TypeError("videoTrack must be an InputVideoTrack.");
    (Td(t), super(), (this._track = e), (this._decoderOptions = t));
  }
  async _createDecoder(e, t) {
    if (!(await this._track.canDecode()))
      throw typeof VideoDecoder > "u"
        ? new Error(wc("VideoDecoder"))
        : new Error(
            "This video track cannot be decoded in this environment. Make sure to check decodability before using a track.",
          );
    const i = await this._track.getCodec(),
      n = await this._track.getRotation(),
      s = await this._track.getFlip();
    let a = await this._track.getDecoderConfig();
    const o = await this._track.getTimeResolution();
    return (
      v(i && a),
      (a = {
        ...a,
        hardwareAcceleration: this._decoderOptions.hardwareAcceleration,
        optimizeForLatency: this._decoderOptions.optimizeForLatency,
      }),
      new bd(e, t, i, a, n, s, o)
    );
  }
  _createPacketSink() {
    return new Vn(this._track);
  }
  async _getPreRollDuration() {
    return 0;
  }
  async getSample(e, t = {}) {
    di(e);
    for await (const i of this.mediaSamplesAtTimestamps([e], t)) return i;
    throw new Error("Internal error: Iterator returned nothing.");
  }
  samples(e, t, i = {}) {
    return this.mediaSamplesInRange(e, t, i);
  }
  samplesAtTimestamps(e, t = {}) {
    return this.mediaSamplesAtTimestamps(e, t);
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ class Vi {
  constructor(e, t) {
    ((this.input = e), (this._backing = t));
  }
  isVideoTrack() {
    return this instanceof qn;
  }
  isAudioTrack() {
    return this instanceof Mo;
  }
  get id() {
    const e = this.input._trackBackingsCache;
    v(e);
    const t = e.indexOf(this._backing);
    return (v(t !== -1), t + 1);
  }
  get number() {
    return this._backing.getNumber();
  }
  async getInternalCodecId() {
    return this._backing.getInternalCodecId();
  }
  get internalCodecId() {
    return be(this._backing.getInternalCodecId(), "internalCodecId", "getInternalCodecId");
  }
  async getLanguageCode() {
    return this._backing.getLanguageCode();
  }
  get languageCode() {
    return be(this._backing.getLanguageCode(), "languageCode", "getLanguageCode");
  }
  async getName() {
    return this._backing.getName();
  }
  get name() {
    return be(this._backing.getName(), "name", "getName");
  }
  async getTimeResolution() {
    return this._backing.getTimeResolution();
  }
  get timeResolution() {
    return be(this._backing.getTimeResolution(), "timeResolution", "getTimeResolution");
  }
  async isRelativeToUnixEpoch() {
    return this._backing.isRelativeToUnixEpoch();
  }
  async getUnixTimeForTimestamp(e) {
    return this._backing.getUnixTimeForTimestamp(e);
  }
  async hasUnixTimeMapping() {
    return (await this._backing.getUnixTimeForTimestamp(await this.getFirstTimestamp())) !== null;
  }
  async getDisposition() {
    return this._backing.getDisposition();
  }
  get disposition() {
    return be(this._backing.getDisposition(), "disposition", "getDisposition");
  }
  async getBitrate() {
    return this._backing.getBitrate();
  }
  async getAverageBitrate() {
    return this._backing.getAverageBitrate();
  }
  async getFirstTimestamp() {
    return (await this.getFirstTimestampOrNull()) ?? 0;
  }
  async getFirstTimestampOrNull() {
    const e = await this._backing.getFirstPacket({ metadataOnly: !0 });
    return (e == null ? void 0 : e.timestamp) ?? null;
  }
  async computeDuration(e) {
    return (await this.computeDurationOrNull(e)) ?? 0;
  }
  async computeDurationOrNull(e) {
    const t = await this._backing.getPacket(1 / 0, { metadataOnly: !0, ...e });
    return t ? Ia(t.timestamp + t.duration, await this.getTimeResolution()) : null;
  }
  async getDurationFromMetadata(e = {}) {
    return this._backing.getDurationFromMetadata(e);
  }
  async computePacketStats(e = 1 / 0, t) {
    const i = new Vn(this);
    let n = 1 / 0,
      s = -1 / 0,
      a = 0,
      o = 0;
    for await (const u of i.packets(void 0, void 0, { metadataOnly: !0, ...t })) {
      if (a >= e && u.timestamp >= s && s > n) break;
      ((n = Math.min(n, u.timestamp)), (s = Math.max(s, u.timestamp + u.duration)), a++, (o += u.byteLength));
    }
    const c = s - n;
    return {
      packetCount: a,
      averagePacketRate: a > 0 ? Number((a / c).toPrecision(16)) : 0,
      averageBitrate: o > 0 ? Number(((8 * o) / c).toPrecision(16)) : 0,
    };
  }
  async isLive() {
    return (await this._backing.getLiveRefreshInterval()) !== null;
  }
  async getLiveRefreshInterval() {
    return this._backing.getLiveRefreshInterval();
  }
  canBePairedWith(e) {
    if (!(e instanceof Vi)) throw new TypeError("other must be an InputTrack.");
    return this.input !== e.input || this === e
      ? !1
      : (this._backing.getPairingMask() & e._backing.getPairingMask()) !== 0n;
  }
  async getPairableTracks(e) {
    return this.input.getTracks(zt({ filter: (t) => t.canBePairedWith(this) }, e));
  }
  async getPairableVideoTracks(e) {
    return this.input.getVideoTracks(zt({ filter: (t) => t.canBePairedWith(this) }, e));
  }
  async getPairableAudioTracks(e) {
    return this.input.getAudioTracks(zt({ filter: (t) => t.canBePairedWith(this) }, e));
  }
  async getPrimaryPairableVideoTrack(e) {
    return this.input.getPrimaryVideoTrack(zt({ filter: (t) => t.canBePairedWith(this) }, e));
  }
  async getPrimaryPairableAudioTrack(e) {
    return this.input.getPrimaryAudioTrack(zt({ filter: (t) => t.canBePairedWith(this) }, e));
  }
  async hasPairableTrack(e) {
    e && (e = Gr(e));
    const t = await this.input.getTracks();
    for (const i of t) if (this.canBePairedWith(i) && (!e || (await e(i)))) return !0;
    return !1;
  }
  hasPairableVideoTrack(e) {
    return (e && (e = Gr(e)), this.hasPairableTrack(async (t) => t.isVideoTrack() && (!e || (await e(t)))));
  }
  hasPairableAudioTrack(e) {
    return (e && (e = Gr(e)), this.hasPairableTrack(async (t) => t.isAudioTrack() && (!e || (await e(t)))));
  }
}
const be = (r, e, t) => {
    if (D(r))
      throw new Error(
        `'${e}' is deprecated and not available synchronously for this track. Use the preferred '${t}()' instead.`,
      );
    return r;
  },
  Gr = (r) => {
    if (r !== void 0 && typeof r != "function") throw new TypeError("predicate, when provided, must be a function.");
    return r
      ? (e) => {
          const t = (n) => {
              if (typeof n != "boolean") throw new TypeError("predicate must return or resolve to a boolean value.");
              return n;
            },
            i = r(e);
          return D(i) ? i.then(t) : t(i);
        }
      : void 0;
  };
class qn extends Vi {
  constructor(e, t) {
    (super(e, t), (this._pixelAspectRatioCache = null));
  }
  get type() {
    return "video";
  }
  async getCodec() {
    return this._backing.getCodec();
  }
  get codec() {
    return be(this._backing.getCodec(), "codec", "getCodec");
  }
  async hasOnlyKeyPackets() {
    var e, t;
    return (
      (await ((t = (e = this._backing).getHasOnlyKeyPackets) == null ? void 0 : t.call(e))) ??
      (await this._backing.getCodec()) === "prores"
    );
  }
  async getCodedWidth() {
    return this._backing.getCodedWidth();
  }
  get codedWidth() {
    return be(this._backing.getCodedWidth(), "codedWidth", "getCodedWidth");
  }
  async getCodedHeight() {
    return this._backing.getCodedHeight();
  }
  get codedHeight() {
    return be(this._backing.getCodedHeight(), "codedHeight", "getCodedHeight");
  }
  async getTransformationMatrix() {
    return this._backing.getTransformationMatrix();
  }
  async getRotation() {
    return Ki(await this._backing.getTransformationMatrix());
  }
  get rotation() {
    return Ki(be(this._backing.getTransformationMatrix(), "rotation", "getRotation"));
  }
  async getFlip() {
    return wa(await this._backing.getTransformationMatrix());
  }
  async getSquarePixelWidth() {
    return this._backing.getSquarePixelWidth();
  }
  get squarePixelWidth() {
    return be(this._backing.getSquarePixelWidth(), "squarePixelWidth", "getSquarePixelWidth");
  }
  async getSquarePixelHeight() {
    return this._backing.getSquarePixelHeight();
  }
  get squarePixelHeight() {
    return be(this._backing.getSquarePixelHeight(), "squarePixelHeight", "getSquarePixelHeight");
  }
  async getPixelAspectRatio() {
    return (
      this._pixelAspectRatioCache ??
      (this._pixelAspectRatioCache = sa(
        (await this.getSquarePixelWidth()) * (await this.getCodedHeight()),
        (await this.getSquarePixelHeight()) * (await this.getCodedWidth()),
      ))
    );
  }
  get pixelAspectRatio() {
    return (
      this._pixelAspectRatioCache ??
      (this._pixelAspectRatioCache = sa(
        be(this._backing.getSquarePixelWidth(), "pixelAspectRatio", "getPixelAspectRatio") *
          be(this._backing.getCodedHeight(), "pixelAspectRatio", "getPixelAspectRatio"),
        be(this._backing.getSquarePixelHeight(), "pixelAspectRatio", "getPixelAspectRatio") *
          be(this._backing.getCodedWidth(), "pixelAspectRatio", "getPixelAspectRatio"),
      ))
    );
  }
  async getDisplayWidth() {
    var i, n;
    const e = await ((n = (i = this._backing).getMetadataDisplayWidth) == null ? void 0 : n.call(i));
    return e ?? ((await this.getRotation()) % 180 === 0 ? this.getSquarePixelWidth() : this.getSquarePixelHeight());
  }
  get displayWidth() {
    var n, s;
    const e = (s = (n = this._backing).getMetadataDisplayWidth) == null ? void 0 : s.call(n);
    if (e !== void 0) {
      const a = be(e, "displayWidth", "getDisplayWidth");
      if (a !== null) return a;
    }
    const i =
      Ki(be(this._backing.getTransformationMatrix(), "displayWidth", "getDisplayWidth")) % 180 === 0
        ? this._backing.getSquarePixelWidth()
        : this._backing.getSquarePixelHeight();
    return be(i, "displayWidth", "getDisplayWidth");
  }
  async getDisplayHeight() {
    var i, n;
    const e = await ((n = (i = this._backing).getMetadataDisplayHeight) == null ? void 0 : n.call(i));
    return e ?? ((await this.getRotation()) % 180 === 0 ? this.getSquarePixelHeight() : this.getSquarePixelWidth());
  }
  get displayHeight() {
    var n, s;
    const e = (s = (n = this._backing).getMetadataDisplayHeight) == null ? void 0 : s.call(n);
    if (e !== void 0) {
      const a = be(e, "displayHeight", "getDisplayHeight");
      if (a !== null) return a;
    }
    const i =
      Ki(be(this._backing.getTransformationMatrix(), "displayHeight", "getDisplayHeight")) % 180 === 0
        ? this._backing.getSquarePixelHeight()
        : this._backing.getSquarePixelWidth();
    return be(i, "displayHeight", "getDisplayHeight");
  }
  async getColorSpace() {
    return this._backing.getColorSpace();
  }
  async hasHighDynamicRange() {
    const e = await this._backing.getColorSpace();
    return e.transfer === "pq" || e.transfer === "hlg";
  }
  async canBeTransparent() {
    return this._backing.canBeTransparent();
  }
  async getDecoderConfig() {
    return this._backing.getDecoderConfig();
  }
  async getCodecParameterString() {
    var i, n;
    const e = await ((n = (i = this._backing).getMetadataCodecParameterString) == null ? void 0 : n.call(i));
    if (e != null) return e;
    const t = await this._backing.getDecoderConfig();
    return (t == null ? void 0 : t.codec) ?? null;
  }
  async canDecode() {
    try {
      const e = await this._backing.getDecoderConfig();
      if (!e) return !1;
      const t = await this._backing.getCodec();
      return (
        v(t !== null),
        Ya.some((n) => n.supports(t, e))
          ? !0
          : typeof VideoDecoder > "u"
            ? !1
            : (await VideoDecoder.isConfigSupported(e)).supported === !0
      );
    } catch (e) {
      return ($._error("Error during decodability check:", e), !1);
    }
  }
  async determinePacketType(e) {
    if (!(e instanceof _e)) throw new TypeError("packet must be an EncodedPacket.");
    if (e.isMetadataOnly) throw new TypeError("packet must not be metadata-only to determine its type.");
    const t = await this.getCodec();
    if (t === null) return null;
    const i = await this.getDecoderConfig();
    return (v(i), Fn(t, i, e.data));
  }
  async computeFrameRateMetrics(e = {}) {
    if (!e || typeof e != "object") throw new TypeError("options must be an object.");
    if (e.targetPacketCount !== void 0 && (!Sr(e.targetPacketCount) || e.targetPacketCount < 0))
      throw new TypeError("options.targetPacketCount must be a non-negative number.");
    const t = await this.getTimeResolution(),
      i = e.targetPacketCount ?? 256,
      n = new Vn(this),
      s = [];
    let a = -1 / 0,
      o = 0;
    for await (const _ of n.packets(void 0, void 0, { metadataOnly: !0 })) {
      if (s.length >= i && _.timestamp >= a) break;
      (s.push(_.timestamp), (a = Math.max(a, _.timestamp)), o++);
    }
    const c = new Float64Array(s.length);
    for (let _ = 0; _ < s.length; _++) c[_] = Math.round(s[_] * t);
    c.sort();
    let u = 1;
    for (let _ = 1; _ < c.length; _++) c[_] !== c[u - 1] && (c[u++] = c[_]);
    if (u < 2)
      return {
        underlyingFrameRate: null,
        bestGuessFrameRate: t,
        minFrameRate: t,
        maxFrameRate: t,
        averageFrameRate: t,
        medianFrameRate: t,
        frameRateIsConstant: !0,
        probedPacketCount: o,
      };
    const l = c.subarray(0, u),
      f = Pd(l, t),
      d = f ?? t,
      h = f !== null ? t / f : null,
      p = new Map();
    let g = 1 / 0,
      m = -1 / 0,
      k = 0;
    for (let _ = 1; _ < u; _++) {
      const B = l[_] - l[_ - 1],
        R = h !== null ? Math.max(1, Math.round(B / h)) : B;
      (p.set(R, (p.get(R) ?? 0) + 1), (g = Math.min(g, R)), (m = Math.max(m, R)), (k += R));
    }
    const S = u - 1,
      w = [...p.keys()].sort((_, B) => _ - B),
      P = (S - 1) >> 1,
      b = S >> 1;
    let x = 0,
      I = 0,
      T = 0;
    for (const _ of w)
      if (((T += p.get(_)), x === 0 && T > P && (x = _), T > b)) {
        I = _;
        break;
      }
    const C = (d / x + d / I) / 2;
    return {
      underlyingFrameRate: f,
      bestGuessFrameRate: f !== null ? f : Id(C),
      minFrameRate: d / m,
      maxFrameRate: d / g,
      averageFrameRate: (d * S) / k,
      medianFrameRate: C,
      frameRateIsConstant: f !== null && g === 1 && m === 1,
      probedPacketCount: o,
    };
  }
}
const sa = (r, e) => (r === 0 || e === 0 ? { num: 1, den: 1 } : In({ num: r, den: e }));
class Mo extends Vi {
  constructor(e, t) {
    super(e, t);
  }
  get type() {
    return "audio";
  }
  async getCodec() {
    return this._backing.getCodec();
  }
  get codec() {
    return be(this._backing.getCodec(), "codec", "getCodec");
  }
  async hasOnlyKeyPackets() {
    var t, i;
    const e = await this._backing.getCodec();
    return (
      (await ((i = (t = this._backing).getHasOnlyKeyPackets) == null ? void 0 : i.call(t))) ??
      (e === null || !No.includes(e))
    );
  }
  async getNumberOfChannels() {
    return this._backing.getNumberOfChannels();
  }
  get numberOfChannels() {
    return be(this._backing.getNumberOfChannels(), "numberOfChannels", "getNumberOfChannels");
  }
  async getSampleRate() {
    return this._backing.getSampleRate();
  }
  get sampleRate() {
    return be(this._backing.getSampleRate(), "sampleRate", "getSampleRate");
  }
  async getDecoderConfig() {
    return this._backing.getDecoderConfig();
  }
  async getCodecParameterString() {
    var i, n;
    const e = await ((n = (i = this._backing).getMetadataCodecParameterString) == null ? void 0 : n.call(i));
    if (e != null) return e;
    const t = await this._backing.getDecoderConfig();
    return (t == null ? void 0 : t.codec) ?? null;
  }
  async getPreRollDuration() {
    const e = await this._backing.getCodec();
    if (e === null) return null;
    const t = await this._backing.getDecoderConfig();
    return (v(t), Md(e, t));
  }
  async canDecode() {
    try {
      const e = await this._backing.getDecoderConfig();
      if (!e) return !1;
      const t = await this._backing.getCodec();
      return (
        v(t !== null),
        Al.some((i) => i.supports(t, e)) || qi.includes(e.codec)
          ? !0
          : typeof AudioDecoder > "u"
            ? !1
            : (await AudioDecoder.isConfigSupported(e)).supported === !0
      );
    } catch (e) {
      return ($._error("Error during decodability check:", e), !1);
    }
  }
  async determinePacketType(e) {
    if (!(e instanceof _e)) throw new TypeError("packet must be an EncodedPacket.");
    if (e.isMetadataOnly) throw new TypeError("packet must not be metadata-only to determine its type.");
    const t = await this.getCodec();
    return t === null ? null : qa(t, e.data);
  }
}
const aa = (r) => -(r ?? -1 / 0),
  bi = (r) => -r,
  Si = (r) => {
    if (typeof r != "object" || !r) throw new TypeError("query must be an object.");
    if (r.filter !== void 0 && typeof r.filter != "function")
      throw new TypeError("query.filter, when provided, must be a function.");
    if (r.sortBy !== void 0 && typeof r.sortBy != "function")
      throw new TypeError("query.sortBy, when provided, must be a function.");
    return {
      filter: r.filter
        ? (e) => {
            const t = (n) => {
                if (typeof n != "boolean") throw new TypeError("query.filter must return or resolve to a boolean.");
                return n;
              },
              i = r.filter(e);
            return D(i) ? i.then(t) : t(i);
          }
        : void 0,
      sortBy: r.sortBy
        ? (e) => {
            const t = (n) => {
                if (typeof n != "number" && (!Array.isArray(n) || !n.every((s) => typeof s == "number")))
                  throw new TypeError("query.sortBy must return or resolve to a number or an array of numbers.");
                return n;
              },
              i = r.sortBy(e);
            return D(i) ? i.then(t) : t(i);
          }
        : void 0,
    };
  },
  zt = (r, e) => ({
    filter:
      (r != null && r.filter) || (e != null && e.filter)
        ? (t) => {
            var s;
            const i = ((s = r == null ? void 0 : r.filter) == null ? void 0 : s.call(r, t)) ?? !0,
              n = (a) => {
                var o;
                return a === !1 ? !1 : (((o = e == null ? void 0 : e.filter) == null ? void 0 : o.call(e, t)) ?? !0);
              };
            return D(i) ? i.then(n) : n(i);
          }
        : void 0,
    sortBy:
      (r != null && r.sortBy) || (e != null && e.sortBy)
        ? (t) => {
            var a, o;
            const i = ((a = r == null ? void 0 : r.sortBy) == null ? void 0 : a.call(r, t)) ?? [],
              n = ((o = e == null ? void 0 : e.sortBy) == null ? void 0 : o.call(e, t)) ?? [],
              s = (c, u) => [...(Array.isArray(c) ? c : [c]), ...(Array.isArray(u) ? u : [u])];
            return D(i) || D(n) ? Promise.all([i, n]).then(([c, u]) => s(c, u)) : s(i, n);
          }
        : void 0,
  }),
  $r = async (r, e) => {
    let t = r;
    if (e != null && e.filter) {
      const a = r.map((c) => e.filter(c));
      if (a.some((c) => D(c))) {
        const c = await Promise.all(a);
        t = r.filter((u, l) => c[l]);
      } else t = r.filter((c, u) => a[u]);
    }
    if (!(e != null && e.sortBy)) return t;
    const i = t.map((a) => e.sortBy(a)),
      s = i.some((a) => D(a)) ? await Promise.all(i) : i;
    return t
      .map((a, o) => ({ track: a, sortValue: s[o] }))
      .sort((a, o) => {
        const c = Array.isArray(a.sortValue) ? a.sortValue : [a.sortValue],
          u = Array.isArray(o.sortValue) ? o.sortValue : [o.sortValue],
          l = Math.max(c.length, u.length);
        for (let f = 0; f < l; f++) {
          const d = c[f] ?? 0,
            h = u[f] ?? 0;
          if (d !== h) return d - h;
        }
        return 0;
      })
      .map((a) => a.track);
  },
  Pd = (r, e) => {
    const n = 1.000000001,
      s = 1e3,
      a = [12, 15, 20, 24e3 / 1001, 24, 25, 3e4 / 1001, 30, 48, 50, 6e4 / 1001, 60, 100, 12e4 / 1001, 120, 144, 240];
    if (r.length < 2) return null;
    const o = new Float64Array(r.length - 1);
    for (let T = 1; T < r.length; T++) {
      const C = r[T] - r[T - 1];
      if (!(C > 0)) return null;
      o[T - 1] = C;
    }
    const c = o.slice();
    c.sort();
    let u = c[Math.floor(c.length * 0.05)],
      l = 1;
    for (let T = 0; T < 6; T++) {
      let C = 0,
        _ = 0;
      for (const R of o) {
        const M = Math.max(1, Math.round(R / u));
        Math.abs(R - M * u) >= n + M * l || ((C += R), (_ += M));
      }
      if (_ === 0) return null;
      const B = C / _;
      if (((l = 1 / Math.min(_, s)), Math.abs(B - u) <= 1e-12 * Math.max(1, u))) {
        u = B;
        break;
      }
      u = B;
    }
    let f = 0,
      d = 0,
      h = 0;
    for (const T of o) {
      const C = Math.max(1, Math.round(T / u));
      Math.abs(T - C * u) >= n + C * l || (f++, (d += T), (h += C));
    }
    if (f / o.length < 0.98) return null;
    u = d / h;
    const p = 1 / Math.min(h, s),
      g = Math.max(Number.EPSILON, u - p),
      m = u + p,
      k = e / m,
      S = e / g,
      w = e / u;
    let P = null,
      b = 1 / 0;
    for (const T of a) {
      if (T < k || T > S) continue;
      const C = Math.abs(T / w - 1);
      C < b && ((P = T), (b = C));
    }
    if (P === null) {
      const T = oa(g, m, 1e6),
        C = oa(k, S, 1e6);
      if (C && (!T || C.den < T.den || (C.den === T.den && C.num <= T.num))) P = C.num / C.den;
      else if (T) P = (e * T.den) / T.num;
      else return null;
    }
    const x = e / P;
    let I = 0;
    for (const T of o) {
      const C = Math.max(1, Math.round(T / x));
      Math.abs(T - C * x) < n && I++;
    }
    return I / o.length < 0.98 ? null : P;
  },
  oa = (r, e, t) => {
    for (let i = 1; i <= t; i++) {
      const n = Math.floor(r * i) + 1;
      if (n / i < e) return In({ num: n, den: i });
    }
    return null;
  },
  Id = (r) => {
    const e = [23.976023976023978, 29.970029970029973, 59.940059940059946, 119.88011988011989],
      t = [12, 15, 20, 24, 25, 30, 48, 50, 60, 100, 120, 144, 240],
      i = 5e-4,
      n = 0.025;
    for (const o of e) if (Math.abs(o / r - 1) <= i) return o;
    let s = r,
      a = 1 / 0;
    for (const o of t) {
      const c = Math.abs(o / r - 1);
      c <= n && c < a && ((s = o), (a = c));
    }
    return s;
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ Pn();
const Cd = 1,
  vd = 2;
class Br extends Cn {
  get disposed() {
    return this._disposed;
  }
  constructor(e) {
    if (
      (super(),
      (this._demuxerPromise = null),
      (this._format = null),
      (this._trackBackingsCache = null),
      (this._backingToTrack = new Map()),
      (this._disposed = !1),
      (this._disposeCallbacks = new Set()),
      (this._nextSourceCacheAge = 0),
      (this._sourceRefs = []),
      (this._sourceCache = []),
      (this._sourceCachePromises = []),
      (this._onFormatDetermined = null),
      !e || typeof e != "object")
    )
      throw new TypeError("options must be an object.");
    if (!Array.isArray(e.formats) || e.formats.some((t) => !(t instanceof st)))
      throw new TypeError("options.formats must be an array of InputFormat.");
    if (!(e.source instanceof yt || e.source instanceof Hn))
      throw new TypeError("options.source must be a Source or SourceRef.");
    if (e.source instanceof yt && e.source._disposed)
      throw new TypeError("options.source must not be a disposed Source.");
    if (e.initInput !== void 0 && !(e.initInput instanceof Br))
      throw new TypeError("options.initInput, when provided, must be an Input.");
    (e.formatOptions !== void 0 && gd(e.formatOptions, "formatOptions"),
      (this._formats = e.formats),
      (this._initInput = e.initInput ?? null),
      (this._formatOptions = e.formatOptions ?? {}),
      e.source instanceof yt ? (this._rootRef = e.source.ref()) : (this._rootRef = e.source),
      this._sourceRefs.push(this._rootRef));
  }
  get _rootSource() {
    if (this._disposed) throw new Ee();
    return this._rootRef.source;
  }
  async _getSourceUncached(e) {
    v(this._rootSource instanceof hi);
    const t = await this._rootSource._resolveRequest(e);
    return (this._emit("source", { source: t.source, request: e, isRoot: e.isRoot }), t);
  }
  _getSourceCached(e, t = Cd) {
    const i = this._sourceCache.find((a) => a.cacheGroup === t && Gs(a.request, e));
    if (i) return ((i.age = this._nextSourceCacheAge++), Promise.resolve(i.sourceRef.source.ref()));
    const n = this._sourceCachePromises.find((a) => a.cacheGroup === t && Gs(a.request, e));
    if (n) return n.promise.then((a) => a.sourceRef.source.ref());
    const s = (async () => {
      let a;
      try {
        a = await this._getSourceUncached(e);
      } finally {
        const l = this._sourceCachePromises.findIndex((f) => f.request === e);
        (v(l !== -1), this._sourceCachePromises.splice(l, 1));
      }
      if (this._disposed) throw (a.free(), new Ee());
      if (xi(this._sourceCache, (l) => l.cacheGroup === t && l.sourceRef.source._refCount === 1) >= 4) {
        const l = wr(this._sourceCache, (d) =>
          d.cacheGroup === t && d.sourceRef.source._refCount === 1 ? d.age : 1 / 0,
        );
        v(l !== -1);
        const f = this._sourceCache[l];
        (this._sourceCache.splice(l, 1), f.sourceRef.free(), rn(this._sourceRefs, f.sourceRef));
      }
      return (this._sourceRefs.push(a), { request: e, sourceRef: a, age: this._nextSourceCacheAge++, cacheGroup: t });
    })();
    return (
      this._sourceCachePromises.push({ request: e, cacheGroup: t, promise: s }),
      s.then((a) => {
        const o = a.sourceRef.source.ref();
        return (this._sourceCache.push(a), o);
      })
    );
  }
  _getDemuxer() {
    return (
      this._demuxerPromise ??
      (this._demuxerPromise = (async () => {
        var i;
        ((this._reader = new sr(this._rootSource)),
          this._emit("source", { source: this._rootSource, request: null, isRoot: !0 }));
        let e = null,
          t = 1 / 0;
        for (const n of this._formats) {
          const s = await n._getMatchPosition(this);
          if (s !== null && s < t && ((e = n), (t = s), s === 0)) break;
        }
        if (!e) throw new ca();
        return ((this._format = e), (i = this._onFormatDetermined) == null || i.call(this, e), e._createDemuxer(this));
      })())
    );
  }
  get source() {
    return this._rootSource;
  }
  async getFormat() {
    return (await this._getDemuxer(), v(this._format), this._format);
  }
  async canRead() {
    try {
      return (await this._getDemuxer(), !0);
    } catch (e) {
      if (e instanceof ca) return !1;
      throw e;
    }
  }
  async getFirstTimestamp(e) {
    e ?? (e = await this.getTracks());
    const t = e.filter((s) => s !== null);
    if (t.length === 0) return 0;
    const i = await Promise.all(t.map((s) => s.getFirstTimestampOrNull())),
      n = Math.min(...i.map((s) => s ?? 1 / 0));
    return n === 1 / 0 ? 0 : n;
  }
  async computeDuration(e, t) {
    e ?? (e = await this.getTracks());
    const i = e.filter((a) => a !== null);
    if (i.length === 0) return 0;
    const n = await Promise.all(i.map((a) => a.computeDurationOrNull(t))),
      s = Math.max(...n.map((a) => a ?? -1 / 0));
    return s === -1 / 0 ? 0 : s;
  }
  async getDurationFromMetadata(e, t) {
    e ?? (e = await this.getTracks());
    const i = e.filter((a) => a !== null),
      s = (await Promise.all(i.map((a) => a.getDurationFromMetadata(t)))).filter((a) => a !== null);
    return s.length === 0 ? null : Math.max(...s);
  }
  async getTracks(e) {
    e && (e = Si(e));
    const i = (await this._getTrackBackings()).map((n) => this._wrapBackingAsTrack(n));
    return $r(i, e);
  }
  async getVideoTracks(e) {
    e && (e = Si(e));
    const i = (await this.getTracks()).filter((n) => n.isVideoTrack());
    return $r(i, e);
  }
  async getAudioTracks(e) {
    e && (e = Si(e));
    const i = (await this.getTracks()).filter((n) => n.isAudioTrack());
    return $r(i, e);
  }
  async getPrimaryVideoTrack(e) {
    e && (e = Si(e));
    const t = zt(e, {
      sortBy: async (n) => [
        bi((await n.getDisposition()).default),
        bi(await n.hasPairableAudioTrack()),
        bi(!(await n.hasOnlyKeyPackets())),
        aa(await n.getBitrate()),
      ],
    });
    return (await this.getVideoTracks(t))[0] ?? null;
  }
  async getPrimaryAudioTrack(e) {
    e && (e = Si(e));
    const t = await this.getPrimaryVideoTrack(),
      i = zt(e, {
        sortBy: async (s) => [
          bi(!t || s.canBePairedWith(t)),
          bi((await s.getDisposition()).default),
          aa(await s.getBitrate()),
        ],
      });
    return (await this.getAudioTracks(i))[0] ?? null;
  }
  async _getTrackBackings() {
    const e = await this._getDemuxer();
    return this._trackBackingsCache ?? (this._trackBackingsCache = await e.getTrackBackings());
  }
  _wrapBackingAsTrack(e) {
    const t = this._backingToTrack.get(e);
    if (t) return t;
    const n = e.getType() === "video" ? new qn(this, e) : new Mo(this, e);
    return (this._backingToTrack.set(e, n), n);
  }
  async getMimeType() {
    return (await this._getDemuxer()).getMimeType();
  }
  async getMetadataTags() {
    return (await this._getDemuxer()).getMetadataTags();
  }
  dispose() {
    if (!this._disposed) {
      this._disposed = !0;
      for (const e of this._disposeCallbacks) e();
      this._disposeCallbacks.clear();
      for (const e of this._sourceRefs) e.free();
      ((this._sourceRefs.length = 0),
        (this._sourceCache.length = 0),
        this._demuxerPromise && this._demuxerPromise.then((e) => e.dispose()).catch(() => {}));
    }
  }
  [Symbol.dispose]() {
    this.dispose();
  }
}
class ca extends Error {
  constructor(e = "Input has an unsupported or unrecognizable format.") {
    (super(e), (this.name = "UnsupportedInputFormatError"));
  }
}
class Ee extends Error {
  constructor(e = "Input has been disposed.") {
    (super(e), (this.name = "InputDisposedError"));
  }
}
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ class sr {
  constructor(e) {
    this.source = e;
  }
  get fileSize() {
    const e = this.source._getFileSize();
    if (e === void 0) throw new Error("Reading file size too early; read required first.");
    return e;
  }
  get fileSizeNonStrict() {
    return this.source._getFileSize() ?? null;
  }
  requestSlice(e, t) {
    if (this.source._disposed) throw new Ee();
    if (e < 0 || (this.fileSizeNonStrict !== null && e + t > this.fileSizeNonStrict)) return null;
    if (t === 0) {
      const s = new Uint8Array(0);
      return new Je(s, ce(s), 0, e, e);
    }
    const i = e + t,
      n = this.source._read(e, i, Io, Co);
    return D(n)
      ? n.then((s) => (s ? new Je(s.bytes, s.view, s.offset, e, i) : null))
      : n
        ? new Je(n.bytes, n.view, n.offset, e, i)
        : null;
  }
  requestSliceRange(e, t, i) {
    if (this.source._disposed) throw new Ee();
    if (e < 0) return null;
    if (this.fileSizeNonStrict !== null) return this.requestSlice(e, Fi(this.fileSizeNonStrict - e, t, i));
    {
      const n = this.requestSlice(e, i),
        s = (a) =>
          a || (v(this.fileSizeNonStrict !== null), this.requestSlice(e, Fi(this.fileSizeNonStrict - e, t, i)));
      return D(n) ? n.then(s) : s(n);
    }
  }
  requestEntireFile() {
    if (this.fileSizeNonStrict !== null) return this.requestSlice(0, this.fileSizeNonStrict);
    const e = 1024;
    return (async () => {
      const t = [];
      let i = 0;
      for (;;) {
        if (t.length === 1 && this.fileSizeNonStrict !== null) return this.requestSlice(0, this.fileSizeNonStrict);
        let a = this.requestSliceRange(i, 0, e);
        if ((D(a) && (a = await a), !a || a.length === 0)) break;
        const o = X(a, a.length);
        (t.push(o), (i += a.length));
      }
      const n = new Uint8Array(i);
      let s = 0;
      for (const a of t) (n.set(a, s), (s += a.length));
      return new Je(n, ce(n), 0, 0, i);
    })();
  }
}
class Je {
  constructor(e, t, i, n, s) {
    ((this.bytes = e), (this.view = t), (this.offset = i), (this.start = n), (this.end = s), (this.bufferPos = n - i));
  }
  static tempFromBytes(e) {
    return new Je(e, ce(e), 0, 0, e.length);
  }
  get length() {
    return this.end - this.start;
  }
  get filePos() {
    return this.offset + this.bufferPos;
  }
  set filePos(e) {
    this.bufferPos = e - this.offset;
  }
  get remainingLength() {
    return Math.max(this.end - this.filePos, 0);
  }
  skip(e) {
    this.bufferPos += e;
  }
  slice(e, t = this.end - e) {
    if (e < this.start || e + t > this.end) throw new RangeError("Slicing outside of original slice.");
    return new Je(this.bytes, this.view, this.offset, e, e + t);
  }
}
const Le = (r, e) => {
    if (e < 0 || r.filePos < r.start || r.filePos + e > r.end)
      throw new RangeError(
        `Tried reading [${r.filePos}, ${r.filePos + e}), but slice is [${r.start}, ${r.end}). This is likely an internal error, please report it alongside the file that caused it.`,
      );
  },
  X = (r, e) => {
    Le(r, e);
    const t = r.bytes.subarray(r.bufferPos, r.bufferPos + e);
    return ((r.bufferPos += e), t);
  },
  j = (r) => (Le(r, 1), r.view.getUint8(r.bufferPos++)),
  Qi = (r, e) => {
    Le(r, 2);
    const t = r.view.getUint16(r.bufferPos, e);
    return ((r.bufferPos += 2), t);
  },
  Se = (r) => {
    Le(r, 2);
    const e = r.view.getUint16(r.bufferPos, !1);
    return ((r.bufferPos += 2), e);
  },
  ct = (r) => {
    Le(r, 3);
    const e = Pa(r.view, r.bufferPos);
    return ((r.bufferPos += 3), e);
  },
  wn = (r) => {
    Le(r, 2);
    const e = r.view.getInt16(r.bufferPos, !1);
    return ((r.bufferPos += 2), e);
  },
  vt = (r, e) => {
    Le(r, 4);
    const t = r.view.getUint32(r.bufferPos, e);
    return ((r.bufferPos += 4), t);
  },
  U = (r) => {
    Le(r, 4);
    const e = r.view.getUint32(r.bufferPos, !1);
    return ((r.bufferPos += 4), e);
  },
  gt = (r) => {
    Le(r, 4);
    const e = r.view.getUint32(r.bufferPos, !0);
    return ((r.bufferPos += 4), e);
  },
  Ht = (r) => {
    Le(r, 4);
    const e = r.view.getInt32(r.bufferPos, !1);
    return ((r.bufferPos += 4), e);
  },
  _d = (r) => {
    Le(r, 4);
    const e = r.view.getInt32(r.bufferPos, !0);
    return ((r.bufferPos += 4), e);
  },
  la = (r, e) => {
    let t, i;
    return (e ? ((t = vt(r, !0)), (i = vt(r, !0))) : ((i = vt(r, !1)), (t = vt(r, !1))), i * 4294967296 + t);
  },
  Ue = (r) => {
    const e = U(r),
      t = U(r);
    return e * 4294967296 + t;
  },
  Ed = (r) => {
    const e = Ht(r),
      t = U(r);
    return e * 4294967296 + t;
  },
  Bd = (r) => {
    const e = gt(r);
    return _d(r) * 4294967296 + e;
  },
  Rd = (r) => {
    Le(r, 4);
    const e = r.view.getFloat32(r.bufferPos, !1);
    return ((r.bufferPos += 4), e);
  },
  Do = (r) => {
    Le(r, 8);
    const e = r.view.getFloat64(r.bufferPos, !1);
    return ((r.bufferPos += 8), e);
  },
  he = (r, e) => {
    Le(r, e);
    let t = "";
    for (let i = 0; i < e; i++) t += String.fromCharCode(r.bytes[r.bufferPos++]);
    return t;
  },
  Oo = (r, e, t) =>
    Be.decode(X(r, e))
      .split(
        `
`,
      )
      .map((s) => s.trim())
      .filter((s) => {
        var a;
        return s.length > 0 && !((a = t == null ? void 0 : t.ignore) != null && a.call(t, s));
      });
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const ni = 8,
  Ci = 16,
  xt = (r) => {
    let e = U(r);
    const t = he(r, 4);
    let i = 8;
    e === 1 && ((e = Ue(r)), (i = 16));
    const s = e - i;
    return s < 0 ? null : { name: t, totalSize: e, headerSize: i, contentSize: s };
  },
  Ot = (r) => Ht(r) / 65536,
  Yr = (r) => Ht(r) / 1073741824,
  Qr = (r) => {
    let e = 0;
    for (let t = 0; t < 4; t++) {
      e <<= 7;
      const i = j(r);
      if (((e |= i & 127), (i & 128) === 0)) break;
    }
    return e;
  },
  Ad = (r) => {
    if (j(r) !== 3) throw new Error("Invalid esds: expected ES_Descriptor.");
    (Qr(r), r.skip(2));
    const t = j(r),
      i = (t & 128) !== 0,
      n = (t & 64) !== 0,
      s = (t & 32) !== 0;
    if ((i && r.skip(2), n)) {
      const f = j(r);
      r.skip(f);
    }
    if ((s && r.skip(2), j(r) !== 4)) throw new Error("Invalid esds: expected DecoderConfigDescriptor.");
    const o = Qr(r),
      c = r.filePos,
      u = j(r);
    r.skip(12);
    let l = null;
    if (o > r.filePos - c) {
      if (j(r) !== 5) throw new Error("Invalid esds: expected DecoderSpecificInfo.");
      const d = Qr(r);
      l = X(r, d);
    }
    return { objectTypeIndication: u, decoderSpecificInfo: l };
  },
  Ke = (r) => {
    let e = Se(r);
    return (r.skip(2), (e = Math.min(e, r.remainingLength)), Be.decode(X(r, e)));
  },
  ua = (r) => {
    const e = xt(r);
    if (!e || e.name !== "data" || e.contentSize < 8 || r.remainingLength < 8) return null;
    const t = U(r);
    r.skip(4);
    const i = X(r, e.contentSize - 8);
    switch (t) {
      case 1:
        return Be.decode(i);
      case 2:
        return new oi("utf-16be").decode(i);
      case 13:
        return new tr(i, "image/jpeg");
      case 14:
        return new tr(i, "image/png");
      case 27:
        return new tr(i, "image/bmp");
      default:
        return i;
    }
  };
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const da = ["avc", "hevc", "vp9", "av1", "vp8", "prores"],
  qi = [
    "pcm-s16",
    "pcm-s16be",
    "pcm-s24",
    "pcm-s24be",
    "pcm-s32",
    "pcm-s32be",
    "pcm-f32",
    "pcm-f32be",
    "pcm-f64",
    "pcm-f64be",
    "pcm-u8",
    "pcm-s8",
    "ulaw",
    "alaw",
  ],
  Fd = ["aac", "opus", "mp3", "vorbis", "flac", "ac3", "eac3", "dts", "truehd"],
  fa = [...Fd, ...qi],
  No = ["truehd"],
  ha = [
    { maxMacroblocks: 99, maxBitrate: 64e3, maxDpbMbs: 396, level: 10 },
    { maxMacroblocks: 396, maxBitrate: 192e3, maxDpbMbs: 900, level: 11 },
    { maxMacroblocks: 396, maxBitrate: 384e3, maxDpbMbs: 2376, level: 12 },
    { maxMacroblocks: 396, maxBitrate: 768e3, maxDpbMbs: 2376, level: 13 },
    { maxMacroblocks: 396, maxBitrate: 2e6, maxDpbMbs: 2376, level: 20 },
    { maxMacroblocks: 792, maxBitrate: 4e6, maxDpbMbs: 4752, level: 21 },
    { maxMacroblocks: 1620, maxBitrate: 4e6, maxDpbMbs: 8100, level: 22 },
    { maxMacroblocks: 1620, maxBitrate: 1e7, maxDpbMbs: 8100, level: 30 },
    { maxMacroblocks: 3600, maxBitrate: 14e6, maxDpbMbs: 18e3, level: 31 },
    { maxMacroblocks: 5120, maxBitrate: 2e7, maxDpbMbs: 20480, level: 32 },
    { maxMacroblocks: 8192, maxBitrate: 2e7, maxDpbMbs: 32768, level: 40 },
    { maxMacroblocks: 8192, maxBitrate: 5e7, maxDpbMbs: 32768, level: 41 },
    { maxMacroblocks: 8704, maxBitrate: 5e7, maxDpbMbs: 34816, level: 42 },
    { maxMacroblocks: 22080, maxBitrate: 135e6, maxDpbMbs: 110400, level: 50 },
    { maxMacroblocks: 36864, maxBitrate: 24e7, maxDpbMbs: 184320, level: 51 },
    { maxMacroblocks: 36864, maxBitrate: 24e7, maxDpbMbs: 184320, level: 52 },
    { maxMacroblocks: 139264, maxBitrate: 24e7, maxDpbMbs: 696320, level: 60 },
    { maxMacroblocks: 139264, maxBitrate: 48e7, maxDpbMbs: 696320, level: 61 },
    { maxMacroblocks: 139264, maxBitrate: 8e8, maxDpbMbs: 696320, level: 62 },
  ],
  pr = [
    { maxPictureSize: 36864, maxBitrate: 2e5, level: 10 },
    { maxPictureSize: 73728, maxBitrate: 8e5, level: 11 },
    { maxPictureSize: 122880, maxBitrate: 18e5, level: 20 },
    { maxPictureSize: 245760, maxBitrate: 36e5, level: 21 },
    { maxPictureSize: 552960, maxBitrate: 72e5, level: 30 },
    { maxPictureSize: 983040, maxBitrate: 12e6, level: 31 },
    { maxPictureSize: 2228224, maxBitrate: 18e6, level: 40 },
    { maxPictureSize: 2228224, maxBitrate: 3e7, level: 41 },
    { maxPictureSize: 8912896, maxBitrate: 6e7, level: 50 },
    { maxPictureSize: 8912896, maxBitrate: 12e7, level: 51 },
    { maxPictureSize: 8912896, maxBitrate: 18e7, level: 52 },
    { maxPictureSize: 35651584, maxBitrate: 18e7, level: 60 },
    { maxPictureSize: 35651584, maxBitrate: 24e7, level: 61 },
    { maxPictureSize: 35651584, maxBitrate: 48e7, level: 62 },
  ],
  ma = [
    { maxPictureSize: 147456, maxHSize: 2048, maxVSize: 1152, maxBitrate: 15e5, tier: "M", level: 0 },
    { maxPictureSize: 278784, maxHSize: 2816, maxVSize: 1584, maxBitrate: 3e6, tier: "M", level: 1 },
    { maxPictureSize: 665856, maxHSize: 4352, maxVSize: 2448, maxBitrate: 6e6, tier: "M", level: 4 },
    { maxPictureSize: 1065024, maxHSize: 5504, maxVSize: 3096, maxBitrate: 1e7, tier: "M", level: 5 },
    { maxPictureSize: 2359296, maxHSize: 6144, maxVSize: 3456, maxBitrate: 12e6, tier: "M", level: 8 },
    { maxPictureSize: 2359296, maxHSize: 6144, maxVSize: 3456, maxBitrate: 3e7, tier: "H", level: 8 },
    { maxPictureSize: 2359296, maxHSize: 6144, maxVSize: 3456, maxBitrate: 2e7, tier: "M", level: 9 },
    { maxPictureSize: 2359296, maxHSize: 6144, maxVSize: 3456, maxBitrate: 5e7, tier: "H", level: 9 },
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 3e7, tier: "M", level: 12 },
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 1e8, tier: "H", level: 12 },
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 4e7, tier: "M", level: 13 },
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 16e7, tier: "H", level: 13 },
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 6e7, tier: "M", level: 14 },
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 24e7, tier: "H", level: 14 },
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 6e7, tier: "M", level: 15 },
    { maxPictureSize: 8912896, maxHSize: 8192, maxVSize: 4352, maxBitrate: 24e7, tier: "H", level: 15 },
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 6e7, tier: "M", level: 16 },
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 24e7, tier: "H", level: 16 },
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 1e8, tier: "M", level: 17 },
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 48e7, tier: "H", level: 17 },
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 16e7, tier: "M", level: 18 },
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 8e8, tier: "H", level: 18 },
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 16e7, tier: "M", level: 19 },
    { maxPictureSize: 35651584, maxHSize: 16384, maxVSize: 8704, maxBitrate: 8e8, tier: "H", level: 19 },
  ],
  pa = ".01.01.01.01.00",
  ga = ".0.110.01.01.01.0",
  Wn = ["ap4x", "ap4h", "apch", "apcn", "apcs", "apco"],
  zo = ["dtsc", "dtsh", "dtsl", "dtse"],
  Xn = (r) => {
    const {
      codec: e,
      codecDescription: t,
      colorSpace: i,
      avcCodecInfo: n,
      hevcCodecInfo: s,
      vp9CodecInfo: a,
      av1CodecInfo: o,
      proresFormat: c,
    } = r;
    if (e === "avc") {
      if ((v(r.avcType !== null), n)) {
        const u = new Uint8Array([n.avcProfileIndication, n.profileCompatibility, n.avcLevelIndication]);
        return `avc${r.avcType}.${Ri(u)}`;
      }
      if (!t || t.byteLength < 4)
        throw new TypeError("AVC decoder description is not provided or is not at least 4 bytes long.");
      return `avc${r.avcType}.${Ri(t.subarray(1, 4))}`;
    } else if (e === "hevc") {
      v(r.hevcType !== null);
      let u, l, f, d, h, p;
      if (s)
        ((u = s.generalProfileSpace),
          (l = s.generalProfileIdc),
          (f = ts(s.generalProfileCompatibilityFlags)),
          (d = s.generalTierFlag),
          (h = s.generalLevelIdc),
          (p = [...s.generalConstraintIndicatorFlags]));
      else {
        if (!t || t.byteLength < 23)
          throw new TypeError("HEVC decoder description is not provided or is not at least 23 bytes long.");
        const m = ce(t),
          k = m.getUint8(1);
        ((u = (k >> 6) & 3),
          (l = k & 31),
          (f = ts(m.getUint32(2))),
          (d = (k >> 5) & 1),
          (h = m.getUint8(12)),
          (p = []));
        for (let S = 0; S < 6; S++) p.push(m.getUint8(6 + S));
      }
      let g = `${r.hevcType}.`;
      for (
        g += ["", "A", "B", "C"][u] + l,
          g += ".",
          g += f.toString(16).toUpperCase(),
          g += ".",
          g += d === 0 ? "L" : "H",
          g += h;
        p.length > 0 && p[p.length - 1] === 0;

      )
        p.pop();
      return (p.length > 0 && ((g += "."), (g += p.map((m) => m.toString(16).toUpperCase()).join("."))), g);
    } else {
      if (e === "vp8") return "vp8";
      if (e === "vp9") {
        const u = r.width * r.height;
        let l = ve(pr).level;
        for (const P of pr)
          if (u <= P.maxPictureSize) {
            l = P.level;
            break;
          }
        if (!a) return `vp09.00.${l.toString().padStart(2, "0")}.08`;
        const f = a.profile.toString().padStart(2, "0"),
          d = (a.level === 0 ? l : a.level).toString().padStart(2, "0"),
          h = a.bitDepth.toString().padStart(2, "0"),
          p = a.chromaSubsampling.toString().padStart(2, "0"),
          g = a.colourPrimaries.toString().padStart(2, "0"),
          m = a.transferCharacteristics.toString().padStart(2, "0"),
          k = a.matrixCoefficients.toString().padStart(2, "0"),
          S = a.videoFullRangeFlag.toString().padStart(2, "0");
        let w = `vp09.${f}.${d}.${h}.${p}`;
        return ((w += `.${g}.${m}.${k}.${S}`), w.endsWith(pa) && (w = w.slice(0, -pa.length)), w);
      } else if (e === "av1") {
        if (!o) {
          const P = r.width * r.height;
          let b = ve(ma).level;
          for (const x of ma)
            if (P <= x.maxPictureSize && r.width <= x.maxHSize && r.height <= x.maxVSize) {
              b = x.level;
              break;
            }
          return `av01.0.${b.toString().padStart(2, "0")}M.08`;
        }
        const u = o.profile,
          l = o.level.toString().padStart(2, "0"),
          f = o.tier ? "H" : "M",
          d = o.bitDepth.toString().padStart(2, "0"),
          h = o.monochrome ? "1" : "0",
          p =
            100 * o.chromaSubsamplingX +
            10 * o.chromaSubsamplingY +
            1 * (o.chromaSubsamplingX && o.chromaSubsamplingY ? o.chromaSamplePosition : 0);
        let g, m, k, S;
        La(o)
          ? ((g = o.colourPrimaries),
            (m = o.transferCharacteristics),
            (k = o.matrixCoefficients),
            (S = o.videoFullRangeFlag))
          : ((g = i != null && i.primaries ? gr[i.primaries] : 1),
            (m = i != null && i.transfer ? kr[i.transfer] : 1),
            (k = i != null && i.matrix ? yr[i.matrix] : 1),
            (S = i != null && i.fullRange ? 1 : 0));
        let w = `av01.${u}.${l}${f}.${d}`;
        return (
          (w += `.${h}.${p.toString().padStart(3, "0")}`),
          (w += `.${g.toString().padStart(2, "0")}`),
          (w += `.${m.toString().padStart(2, "0")}`),
          (w += `.${k.toString().padStart(2, "0")}`),
          (w += `.${S}`),
          w.endsWith(ga) && (w = w.slice(0, -ga.length)),
          w
        );
      } else {
        if (e === "prores") return c ?? "apch";
        e !== null && _t(e);
      }
    }
    throw new TypeError(`Unhandled codec '${e}'.`);
  },
  Uo = (r) => {
    var e, t, i, n, s, a;
    switch (r.codec) {
      case "avc":
        {
          let o = (e = r.avcCodecInfo) == null ? void 0 : e.sequenceParameterSets[0];
          if (
            (!o &&
              r.codecDescription &&
              (o = (t = Bn(r.codecDescription)) == null ? void 0 : t.sequenceParameterSets[0]),
            o)
          ) {
            const c = Lt(o);
            if (c)
              return {
                primaries: ft[c.colourPrimaries],
                transfer: ht[c.transferCharacteristics],
                matrix: mt[c.matrixCoefficients],
                fullRange: !!c.fullRangeFlag,
              };
          }
        }
        break;
      case "hevc":
        {
          let o =
            (n = (i = r.hevcCodecInfo) == null ? void 0 : i.arrays.find((c) => c.nalUnitType === pe.SPS_NUT)) == null
              ? void 0
              : n.nalUnits[0];
          if (
            (!o &&
              r.codecDescription &&
              (o =
                (a =
                  (s = za(r.codecDescription)) == null ? void 0 : s.arrays.find((c) => c.nalUnitType === pe.SPS_NUT)) ==
                null
                  ? void 0
                  : a.nalUnits[0]),
            o)
          ) {
            const c = vr(o);
            if (c)
              return {
                primaries: ft[c.colourPrimaries],
                transfer: ht[c.transferCharacteristics],
                matrix: mt[c.matrixCoefficients],
                fullRange: !!c.fullRangeFlag,
              };
          }
        }
        break;
      case "vp8":
        break;
      case "vp9":
        if (r.vp9CodecInfo)
          return {
            primaries: ft[r.vp9CodecInfo.colourPrimaries],
            transfer: ht[r.vp9CodecInfo.transferCharacteristics],
            matrix: mt[r.vp9CodecInfo.matrixCoefficients],
            fullRange: !!r.vp9CodecInfo.videoFullRangeFlag,
          };
        break;
      case "av1":
        if (r.av1CodecInfo)
          return {
            primaries: ft[r.av1CodecInfo.colourPrimaries],
            transfer: ht[r.av1CodecInfo.transferCharacteristics],
            matrix: mt[r.av1CodecInfo.matrixCoefficients],
            fullRange: !!r.av1CodecInfo.videoFullRangeFlag,
          };
        break;
      case "prores":
        if (r.proresCodecInfo)
          return {
            primaries: ft[r.proresCodecInfo.colourPrimaries],
            transfer: ht[r.proresCodecInfo.transferCharacteristics],
            matrix: r.proresCodecInfo.matrixCoefficients === 0 ? void 0 : mt[r.proresCodecInfo.matrixCoefficients],
            fullRange: r.proresCodecInfo.fullRange,
          };
        break;
    }
    return { primaries: void 0, transfer: void 0, matrix: void 0, fullRange: void 0 };
  },
  jn = (r) => {
    const { codec: e, codecDescription: t, aacCodecInfo: i, dtsFormat: n } = r;
    if (e === "aac") {
      if (!i) throw new TypeError("AAC codec info must be provided.");
      if (i.isMpeg2) return "mp4a.67";
      {
        let s;
        return (i.objectType !== null ? (s = i.objectType) : (s = vn(t).objectType), `mp4a.40.${s}`);
      }
    } else {
      if (e === "mp3") return "mp3";
      if (e === "opus") return "opus";
      if (e === "vorbis") return "vorbis";
      if (e === "flac") return "flac";
      if (e === "ac3") return "ac-3";
      if (e === "eac3") return "ec-3";
      if (e === "dts") return n ?? "dtsc";
      if (e === "truehd") return "mlpa";
      if (e && qi.includes(e)) return e;
    }
    throw new TypeError(`Unhandled codec '${e}'.`);
  },
  Md = (r, e) => {
    switch (r) {
      case "aac": {
        if (!e.description) return 1024 / e.sampleRate;
        const t = vn($e(e.description));
        if (t.coreSampleRate === null) throw new Error("Invalid AAC sampling frequency index.");
        return t.frameLength / t.coreSampleRate;
      }
      case "opus":
        return Dd;
      case "mp3": {
        const { sampleRate: t, numberOfChannels: i } = e,
          n = t >= 32e3,
          s = n ? 1152 : 576,
          a = n ? 32e3 : 8e3,
          o = n ? 511 : 255,
          c = n ? (i === 1 ? 17 : 32) : i === 1 ? 9 : 17,
          l = Math.floor(((s / 8) * a) / t) - rt - c;
        return ((1 + Math.ceil(o / l)) * s) / t;
      }
      case "vorbis": {
        v(e.description);
        const t = $e(e.description);
        let i = 1,
          n = 2;
        for (; n > 0; ) t[i++] < 255 && n--;
        return (1 << (t[i + 28] >> 4)) / 2 / e.sampleRate;
      }
      case "ac3":
      case "eac3":
        return 256 / e.sampleRate;
      case "dts":
        return 512 / e.sampleRate;
      case "flac":
      case "truehd":
      case "pcm-s16":
      case "pcm-s16be":
      case "pcm-s24":
      case "pcm-s24be":
      case "pcm-s32":
      case "pcm-s32be":
      case "pcm-f32":
      case "pcm-f32be":
      case "pcm-f64":
      case "pcm-f64be":
      case "pcm-u8":
      case "pcm-s8":
      case "ulaw":
      case "alaw":
        return 0;
      default:
        (_t(r), v(!1));
    }
  },
  Rr = 48e3,
  Dd = 0.4,
  Ho = /^pcm-([usf])(\d+)(be)?$/,
  Od = (r) => {
    if ((v(qi.includes(r)), r === "ulaw"))
      return { dataType: "ulaw", sampleSize: 1, littleEndian: !0, silentValue: 255 };
    if (r === "alaw") return { dataType: "alaw", sampleSize: 1, littleEndian: !0, silentValue: 213 };
    const e = Ho.exec(r);
    v(e);
    let t;
    e[1] === "u" ? (t = "unsigned") : e[1] === "s" ? (t = "signed") : (t = "float");
    const i = Number(e[2]) / 8,
      n = e[3] !== "be",
      s = r === "pcm-u8" ? 2 ** 7 : 0;
    return { dataType: t, sampleSize: i, littleEndian: n, silentValue: s };
  },
  wi = (r) =>
    r.startsWith("avc1") || r.startsWith("avc3")
      ? "avc"
      : r.startsWith("hev1") || r.startsWith("hvc1")
        ? "hevc"
        : r === "vp8"
          ? "vp8"
          : r.startsWith("vp09")
            ? "vp9"
            : r.startsWith("av01")
              ? "av1"
              : Wn.includes(r)
                ? "prores"
                : r === "mp3" || r === "mp4a.69" || r === "mp4a.6B" || r === "mp4a.6b" || r === "mp4a.40.34"
                  ? "mp3"
                  : r.startsWith("mp4a.40.") || r === "mp4a.67"
                    ? "aac"
                    : r === "opus" || r === "Opus"
                      ? "opus"
                      : r === "vorbis"
                        ? "vorbis"
                        : r === "flac" || r === "fLaC"
                          ? "flac"
                          : r === "ac-3" || r === "ac3"
                            ? "ac3"
                            : r === "ec-3" || r === "eac3"
                              ? "eac3"
                              : zo.includes(r)
                                ? "dts"
                                : r === "mlpa"
                                  ? "truehd"
                                  : r === "ulaw"
                                    ? "ulaw"
                                    : r === "alaw"
                                      ? "alaw"
                                      : Ho.test(r)
                                        ? r
                                        : r === "webvtt"
                                          ? "webvtt"
                                          : null;
/*!
 * Copyright (c) 2026-present, Vanilagy and contributors
 *
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/.
 */ const Lo = Symbol.for("mediabunny loaded");
globalThis[Lo] &&
  $._error(`[WARNING]
Mediabunny was loaded twice. This will likely cause Mediabunny not to work correctly. Check if multiple dependencies are importing different versions of Mediabunny, or if something is being bundled incorrectly.`);
globalThis[Lo] = !0;
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Hardware WebCodecs Video Source Decoder for Tier 5 GPU Export v2:
 * Uses `mediabunny` (`Input`, `UrlSource`, `VideoSampleSink`) to demux MP4/MOV/WebM/MKV
 * sequentially over HTTP Range and yield hardware-decoded GPU `VideoSample` frames
 * with strict `.close()` lifecycle management (0 VRAM leak even on 2-hour timelines!).
 */ class ka {
  constructor(e, t, i) {
    ((this.input = null),
      (this.iterator = null),
      (this.currentSample = null),
      (this.nextSample = null),
      (this.finished = !1),
      (this.initialized = !1),
      (this.displayWidth = 1920),
      (this.displayHeight = 1080),
      (this.url = e),
      (this.startSec = Math.max(0, t)),
      (this.endSec = Math.max(this.startSec + 0.05, i)));
  }
  async open() {
    if (this.initialized) return !0;
    this.initialized = !0;
    try {
      this.input = new Br({ formats: pd, source: new Ln(this.url) });
      const e = await this.input.getPrimaryVideoTrack();
      if (!e || !(await e.canDecode())) return !1;
      ((this.displayWidth = e.displayWidth || e.codedWidth || 1920),
        (this.displayHeight = e.displayHeight || e.codedHeight || 1080));
      const i = new xd(e);
      return (
        (this.iterator = i.samples(Math.max(0, this.startSec - 0.05), this.endSec + 0.25)),
        await this.advance(),
        await this.advance(),
        !!(this.currentSample || this.nextSample)
      );
    } catch (e) {
      return (console.warn("[Export V2 Decoder] Failed to open video source:", this.url, e), this.close(), !1);
    }
  }
  async advance() {
    if (!(this.finished || !this.iterator))
      try {
        const e = await this.iterator.next();
        if (e.done || !e.value) {
          this.finished = !0;
          return;
        }
        this.currentSample && this.nextSample
          ? (this.currentSample.close(), (this.currentSample = this.nextSample), (this.nextSample = e.value))
          : this.currentSample
            ? (this.nextSample = e.value)
            : (this.currentSample = e.value);
      } catch {
        this.finished = !0;
      }
  }
  async getDrawableAt(e) {
    if (!this.initialized && !(await this.open())) return null;
    const t = Math.max(0, e * 1e6);
    for (; this.nextSample && this.nextSample.microsecondTimestamp <= t + 8e3; ) {
      if (this.finished) {
        (this.currentSample && this.currentSample.close(),
          (this.currentSample = this.nextSample),
          (this.nextSample = null));
        break;
      }
      await this.advance();
    }
    const i = this.currentSample || this.nextSample;
    if (!i) return null;
    const n = i.displayWidth || this.displayWidth,
      s = i.displayHeight || this.displayHeight;
    return {
      width: n,
      height: s,
      drawTo: (a, o, c, u, l, f, d, h, p) => {
        f !== void 0 && d !== void 0 && h !== void 0 && p !== void 0
          ? i.draw(a, f, d, h, p, o, c, u, l)
          : i.draw(a, o, c, u, l);
      },
    };
  }
  close() {
    var e, t, i, n, s, a, o;
    try {
      (e = this.currentSample) == null || e.close();
    } catch {}
    try {
      (t = this.nextSample) == null || t.close();
    } catch {}
    ((this.currentSample = null),
      (this.nextSample = null),
      this.iterator &&
        ((a = (n = (i = this.iterator).return) == null ? void 0 : (s = n.call(i)).catch) == null || a.call(s, () => {}),
        (this.iterator = null)));
    try {
      (o = this.input) == null || o.dispose();
    } catch {}
    ((this.input = null), (this.finished = !0));
  }
}
class Zr {
  constructor(e) {
    ((this.bitmap = null), (this.loaded = !1), (this.url = e));
  }
  async open() {
    if (this.loaded) return !!this.bitmap;
    this.loaded = !0;
    try {
      const e = await fetch(this.url);
      if (!e.ok) return !1;
      const t = await e.blob();
      return ((this.bitmap = await createImageBitmap(t)), !0);
    } catch {
      return !1;
    }
  }
  async getDrawableAt() {
    this.loaded || (await this.open());
    const e = this.bitmap;
    return e
      ? {
          width: e.width,
          height: e.height,
          drawTo: (t, i, n, s, a, o, c, u, l) => {
            o !== void 0 && c !== void 0 && u !== void 0 && l !== void 0
              ? t.drawImage(e, o, c, u, l, i, n, s, a)
              : t.drawImage(e, i, n, s, a);
          },
        }
      : null;
  }
  close() {
    var e;
    try {
      (e = this.bitmap) == null || e.close();
    } catch {}
    this.bitmap = null;
  }
}
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Tier 5 GPU Effects & Color Adjust Pass:
 * Reuses CatCut's exact `getAdjustCssFilter` and 170-preset `EFFECTS_REGISTRY` on Skia GPU
 * (`OffscreenCanvasRenderingContext2D.filter`) plus shake, zoom punch, mirror, and radial/linear overlays.
 */ function ya(r) {
  return r
    ? r
        .replace(/url\([^)]*\)/g, "")
        .replace(/\s+/g, " ")
        .trim()
    : "";
}
function Nd(r, e, t, i) {
  const n = [];
  let s = { r: 1, g: 1, b: 1 };
  if (t && e) {
    s = Wo(e.temp ?? 0, e.tint ?? 0);
    const h = ya(Xo(e));
    h && n.push(h);
  }
  const a = ba(r.filter((h) => h.enabled !== !1 && i >= h.timelineStart && i < h.timelineStart + h.duration));
  let o = 0,
    c = 0,
    u = 1,
    l = 1,
    f = 0;
  const d = [];
  for (const h of a) {
    const p = h.filterId || h.effectId || "",
      g = jo(p),
      m = h.filterParams || h.effectParams || h.params || (g == null ? void 0 : g.defaultParams) || {};
    if (g) {
      const w = ya(g.getCssFilter(m));
      if ((w && n.push(w), g.getCssOverlay)) {
        const P = g.getCssOverlay(m);
        P != null && P.style && d.push({ id: p || h.id, style: P.style });
      }
    }
    const k = Number(m.intensity ?? 55) / 100,
      S = Math.max(0, i - h.timelineStart);
    if (p === "shake") {
      const w = Math.max(2, Math.round(k * 16));
      ((o += Math.sin(i * 48) * w), (c += Math.cos(i * 38) * w));
    } else if (p === "hit_shake_subtle") {
      const w = Math.max(1.5, k * 6);
      ((o += Math.sin(i * 14) * w), (c += Math.cos(i * 17) * w));
    } else if (p === "hit_earthquake") {
      const w = Math.max(5, k * 24);
      ((o += Math.sin(i * 68) * w), (c += Math.cos(i * 59) * w));
    } else if (p === "hit_vertical_bounce") {
      const w = Math.max(4, k * 20);
      c += Math.sin(i * 42) * w;
    } else if (p === "hit_horizontal_jolt") {
      const w = Math.max(4, k * 20);
      o += Math.sin(i * 46) * w;
    } else if (p === "hit_zoom_punch") {
      const w = 1 + (0.08 + k * 0.14) * Math.abs(Math.sin(S * 6.5));
      ((u *= w), (l *= w));
    } else
      p === "glitch_mirror_h"
        ? (u *= -1)
        : p === "glitch_mirror_v"
          ? (l *= -1)
          : (p === "pixelate" || p === "tex_pixel_fine" || p === "tex_pixel_chunky") &&
            (f = p === "tex_pixel_fine" ? 8 : p === "tex_pixel_chunky" ? 24 : Math.max(6, Math.round(k * 24)));
  }
  return {
    canvasFilter: n.join(" "),
    colorBal: s,
    shakeX: o,
    shakeY: c,
    extraScaleX: u,
    extraScaleY: l,
    overlayDefs: d,
    pixelateSize: f,
  };
}
function zd(r, e, t, i) {
  const { r: n, g: s, b: a } = e.colorBal;
  if (Math.abs(n - 1) > 0.02 || Math.abs(s - 1) > 0.02 || Math.abs(a - 1) > 0.02) {
    r.save();
    const o = n - 1,
      c = s - 1,
      u = a - 1,
      l = Math.max(Math.abs(o), Math.abs(c), Math.abs(u)),
      f = Math.max(0, Math.min(255, Math.round(128 + o * 220))),
      d = Math.max(0, Math.min(255, Math.round(128 + c * 220))),
      h = Math.max(0, Math.min(255, Math.round(128 + u * 220)));
    ((r.globalCompositeOperation = "soft-light"),
      (r.globalAlpha = Math.min(0.45, l * 0.9)),
      (r.fillStyle = `rgb(${f},${d},${h})`),
      r.fillRect(0, 0, t, i),
      r.restore());
  }
  for (const o of e.overlayDefs) {
    const c = o.style,
      u = String(c.background || c.backgroundImage || c.backgroundColor || ""),
      l = c.opacity !== void 0 ? Math.max(0, Math.min(1, Number(c.opacity))) : 1;
    if (!(l <= 0.005)) {
      if ((r.save(), (r.globalAlpha = l), c.mixBlendMode && c.mixBlendMode !== "normal"))
        try {
          r.globalCompositeOperation = c.mixBlendMode;
        } catch {}
      if (u.includes("radial-gradient")) {
        const f = r.createRadialGradient(
            t * 0.5,
            i * 0.5,
            Math.min(t, i) * 0.22,
            t * 0.5,
            i * 0.5,
            Math.hypot(t, i) * 0.55,
          ),
          d = u.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}|transparent/g);
        d &&
          d.length >= 2 &&
          (d.forEach((h, p) => {
            try {
              f.addColorStop(p / (d.length - 1), h === "transparent" ? "rgba(0,0,0,0)" : h);
            } catch {}
          }),
          (r.fillStyle = f),
          r.fillRect(0, 0, t, i));
      } else if (u.includes("linear-gradient")) {
        const f = r.createLinearGradient(0, 0, t, i),
          d = u.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}|transparent/g);
        d &&
          d.length >= 2 &&
          (d.forEach((h, p) => {
            try {
              f.addColorStop(p / (d.length - 1), h === "transparent" ? "rgba(0,0,0,0)" : h);
            } catch {}
          }),
          (r.fillStyle = f),
          r.fillRect(0, 0, t, i));
      } else u && (u.startsWith("#") || u.startsWith("rgb")) && ((r.fillStyle = u), r.fillRect(0, 0, t, i));
      r.restore();
    }
  }
}
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Tier 5 Direct GPU Sticker Texture Cache:
 * Pre-rasterizes each unique sticker (static WebP or 1 animated SVG loop cycle) directly into
 * GPU `ImageBitmap` textures in ~20ms — eliminating `.mov` pre-rendering completely (0ms disk I/O)!
 */ const Ud = 280;
function Vo(r) {
  return new Promise((e, t) => {
    const i = new Image();
    ((i.crossOrigin = "anonymous"), (i.onload = () => e(i)), (i.onerror = (n) => t(n)), (i.src = r));
  });
}
function Hd(r) {
  if (!r) return null;
  const e = r.match(/viewBox\s*=\s*["']\s*[-+]?[\d.]+\s+[-+]?[\d.]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  if (!e) return null;
  const t = parseFloat(e[1]),
    i = parseFloat(e[2]);
  return Number.isFinite(t) && Number.isFinite(i) && t > 0 && i > 0 ? t / i : null;
}
function qo(r, e, t, i) {
  const n = i && i > 0 ? i : e.naturalWidth > 0 && e.naturalHeight > 0 ? e.naturalWidth / e.naturalHeight : 1,
    s = n >= 1 ? t : t * n,
    a = n >= 1 ? t / n : t;
  r.drawImage(e, (t - s) / 2, (t - a) / 2, s, a);
}
async function Ld(r, e) {
  try {
    const t = Hd(r),
      i = t && t < 1 ? Math.max(1, Math.round(e * t)) : e,
      n = t && t > 1 ? Math.max(1, Math.round(e / t)) : e,
      s = t
        ? r.replace(
            /<svg\b([^>]*)>/i,
            (l, f) =>
              `<svg${String(f || "")
                .replace(/\swidth\s*=\s*["'][^"']*["']/gi, "")
                .replace(/\sheight\s*=\s*["'][^"']*["']/gi, "")} width="${i}" height="${n}">`,
          )
        : r,
      a = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`,
      o = await Vo(a),
      c = new OffscreenCanvas(e, e),
      u = c.getContext("2d");
    return u ? (u.clearRect(0, 0, e, e), qo(u, o, e, t), c.transferToImageBitmap()) : null;
  } catch {
    return null;
  }
}
const Zi = new Map(),
  Jr = new Map();
class Vd {
  constructor() {
    this.rasterSize = 768;
  }
  async preloadStickers(e, t) {
    const i = Array.from(new Set(e.map((n) => n.stickerId).filter((n) => !!n)));
    await Promise.all(
      i.map(async (n) => {
        if (Zi.has(n)) return;
        const s = Jr.get(n);
        if (s) return s;
        const a = (async () => {
          const o = Ko(n);
          if (o)
            try {
              if (o.animated && o.renderSvg) {
                const c = o.loopDuration || 1.5,
                  u = Math.max(8, Math.min(28, Math.round(c * Math.min(t, 18)))),
                  f = (
                    await Promise.all(
                      Array.from({ length: u }, (d, h) => {
                        const p = (h / u) % 1;
                        return Ld(o.renderSvg(p), this.rasterSize);
                      }),
                    )
                  ).filter((d) => !!d);
                f.length > 0 && Zi.set(n, { isAnimatedSvg: !0, loopDuration: c, fps: t, frames: f });
              } else {
                const c = o.imageUrl || Go(o),
                  u = await Vo(c),
                  l = new OffscreenCanvas(this.rasterSize, this.rasterSize),
                  f = l.getContext("2d");
                if (!f) return;
                qo(f, u, this.rasterSize);
                const d = l.transferToImageBitmap();
                Zi.set(n, { isAnimatedSvg: !1, loopDuration: 1, fps: t, frames: [d] });
              }
            } catch (c) {
              console.warn("[Export V2 Sticker Cache] Failed to preload sticker:", n, c);
            } finally {
              Jr.delete(n);
            }
        })();
        (Jr.set(n, a), await a);
      }),
    );
  }
  drawStickerClip(e, t, i, n, s) {
    if (!t.stickerId) return;
    const a = Zi.get(t.stickerId);
    if (!a || a.frames.length === 0) return;
    const o = Math.max(0, i - t.timelineStart);
    let c;
    if (a.isAnimatedSvg && a.frames.length > 1) {
      const R = (((o % a.loopDuration) + a.loopDuration) % a.loopDuration) / a.loopDuration,
        M = Math.min(a.frames.length - 1, Math.floor(R * a.frames.length));
      c = a.frames[M];
    } else c = a.frames[0];
    const u = s > n,
      l = s / (u ? 1920 : 1080),
      f = Ji(t, i),
      d = (f.scale ?? t.scale ?? 100) / 100,
      h = (t.uniformScale !== !1 ? (f.scale ?? t.scale ?? 100) : (f.scaleX ?? t.scaleX ?? 100)) / 100,
      p = (t.uniformScale !== !1 ? (f.scale ?? t.scale ?? 100) : (f.scaleY ?? t.scaleY ?? 100)) / 100,
      g = t.mirror || t.isMirrored || (t.scaleX !== void 0 && t.scaleX < 0) ? -1 : 1,
      m = $o(t.animationLoop, o, t.animationLoopSpeed ?? 1.2),
      k = en(t, o),
      S = Ud * Yo(n, s) * l,
      w = (((k == null ? void 0 : k.translateX) ?? 0) / 100) * S,
      P = (((k == null ? void 0 : k.translateY) ?? 0) / 100) * S,
      b = n / 2 + (f.positionX ?? t.positionX ?? 0) * l + m.tx * l + w,
      x = s / 2 + (f.positionY ?? t.positionY ?? 0) * l + m.ty * l + P,
      I = (f.rotate ?? t.rotate ?? 0) + m.rotateDeg + ((k == null ? void 0 : k.rotate) ?? 0),
      T = Math.abs(h) * g * m.scaleX * ((k == null ? void 0 : k.scaleX) ?? 1),
      C = Math.abs(p) * m.scaleY * ((k == null ? void 0 : k.scaleY) ?? 1),
      _ = (f.opacity ?? t.opacity ?? 100) / 100,
      B = Math.max(0, Math.min(1, _ * m.opacity * ((k == null ? void 0 : k.opacity) ?? 1)));
    B <= 0.002 ||
      Math.abs(d) < 0.001 ||
      (e.save(),
      (e.globalAlpha = B),
      e.translate(b, x),
      Math.abs(I) > 0.05 && e.rotate((I * Math.PI) / 180),
      e.scale(T, C),
      (e.shadowColor = "rgba(0,0,0,0.45)"),
      (e.shadowBlur = 14 * l),
      (e.shadowOffsetY = 4 * l),
      e.drawImage(c, -S / 2, -S / 2, S, S),
      e.restore());
  }
  dispose() {}
}
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Tier 5 Hybrid GPU Frame Compositor:
 * Renders a complete timeline frame at timestamp `t` onto a hardware-accelerated OffscreenCanvas:
 * 1. Base Track Video/Image (Canvas Blur + Foreground + Transform/Keyframe + Crop + Clip Animations + Masks)
 * 2. Direct WebGL2 GLSL Transitions (0ms pre-render!)
 * 3. Upper Visual Overlay Tracks (Video/Image PIPs)
 * 4. Skia GPU Effects (170 presets) & Color Adjust
 * 5. Direct GPU Stickers (ImageBitmap cache)
 * 6. Cached GPU Text, Captions & Text Effects (Chrome/Gold/Neon/Brush)
 */ class Kd {
  constructor(e) {
    ((this.glTransition = null),
      (this.stickerCache = new Vd()),
      (this.textRenderer = new Qo()),
      (this.comboSrcCanvas = null),
      (this.comboOutCanvas = null),
      (this.vfxCanvas = null),
      (this.baseSlots = []),
      (this.upperVisualSlots = []),
      (this.effectClips = []),
      (this.gpuVideoEffectClips = []),
      (this.stickerClips = []),
      (this.textClips = []),
      (this.transitions = []),
      (this.profDecodeMs = 0),
      (this.profDrawMs = 0));
    const {
      width: t,
      height: i,
      fps: n,
      overlayClips: s,
      mediaAssets: a,
      hiddenTracks: o,
      mediaUrlMap: c,
      rangeStartSec: u = 0,
      rangeEndSec: l = 1 / 0,
    } = e;
    ((this.width = t),
      (this.height = i),
      (this.fps = n),
      (this.mediaUrlMap = c),
      (this.outputCanvas = new OffscreenCanvas(t, i)),
      (this.outCtx = this.outputCanvas.getContext("2d", { alpha: !1 })),
      (this.slotCanvasA = new OffscreenCanvas(t, i)),
      (this.slotCtxA = this.slotCanvasA.getContext("2d", { alpha: !1 })),
      (this.slotCanvasB = new OffscreenCanvas(t, i)),
      (this.slotCtxB = this.slotCanvasB.getContext("2d", { alpha: !1 })),
      (this.blurCanvas = new OffscreenCanvas(Math.max(120, Math.round(t / 4)), Math.max(120, Math.round(i / 4)))),
      (this.blurCtx = this.blurCanvas.getContext("2d", { alpha: !1 })),
      (this.glTransition = null));
    const f = (s || []).filter((g) => g && !g.disabled && !o[g.trackIndex] && g.duration > 0),
      d = f
        .filter((g) => g.trackIndex === 1 && (g.type === "video" || g.type === "image" || g.isFreeze))
        .sort((g, m) => g.timelineStart - m.timelineStart),
      h = Zo(d, (g) => Gn(g), a, n);
    for (let g = 0; g < d.length - 1; g++) {
      const m = d[g],
        k = h.get(g);
      if (!m.outTransition || !(k != null && k.isApplicable) || k.duration <= 0) continue;
      const S = Gn(m.outTransition.transitionId),
        w = m.timelineStart + m.duration,
        P = k.duration / 2;
      this.transitions.push({
        cutIdx: g,
        clipAIdx: g,
        clipBIdx: g + 1,
        startSec: w - P,
        endSec: w + P,
        duration: k.duration,
        shaderId:
          (S == null ? void 0 : S.glShaderId) ||
          (S == null ? void 0 : S.ffmpegTransition) ||
          m.outTransition.transitionId ||
          null,
        transitionId: m.outTransition.transitionId,
        params: { ...((S == null ? void 0 : S.defaultParams) || {}), ...(m.outTransition.params || {}) },
      });
    }
    d.forEach((g, m) => {
      const k = m > 0 ? this.transitions.find((T) => T.clipBIdx === m) : null,
        S = this.transitions.find((T) => T.clipAIdx === m),
        w = k ? Math.min(g.timelineStart, k.startSec) : g.timelineStart,
        P = S ? Math.max(g.timelineStart + g.duration, S.endSec) : g.timelineStart + g.duration,
        b = P > u - 0.1 && w < l + 0.1;
      let x = null;
      const I = this.mediaUrlMap[g.id];
      if (b && I)
        if (g.type === "image" || g.isFreeze) x = new Zr(I);
        else {
          const T = Number(g.speed) || 1,
            C = Math.max(w, u),
            _ = Math.min(P, l),
            B = Math.max(0, (g.mediaOffset || 0) + (C - g.timelineStart) * T),
            R = Math.max(B + 0.1, (g.mediaOffset || 0) + (_ - g.timelineStart) * T);
          x = new ka(I, B, R);
        }
      this.baseSlots.push({ clip: g, reader: x, activeStart: w, activeEnd: P });
    });
    const p = f
      .filter((g) => g.trackIndex > 1 && (g.type === "video" || g.type === "image" || g.isFreeze))
      .sort((g, m) => g.trackIndex - m.trackIndex || g.timelineStart - m.timelineStart);
    for (const g of p) {
      const m = g.timelineStart,
        k = g.timelineStart + g.duration,
        S = k > u - 0.1 && m < l + 0.1,
        w = this.mediaUrlMap[g.id];
      let P = null;
      if (S && w)
        if (g.type === "image" || g.isFreeze) P = new Zr(w);
        else {
          const b = Number(g.speed) || 1,
            x = Math.max(m, u),
            I = Math.min(k, l),
            T = Math.max(0, (g.mediaOffset || 0) + (x - g.timelineStart) * b),
            C = Math.max(T + 0.1, (g.mediaOffset || 0) + (I - g.timelineStart) * b);
          P = new ka(w, T, C);
        }
      this.upperVisualSlots.push({ clip: g, reader: P, activeStart: m, activeEnd: k });
    }
    ((this.effectClips = f.filter((g) => g.type === "filter" || g.type === "effect")),
      (this.gpuVideoEffectClips = ba(f.filter((g) => g.type === "effect" && !!Fr(g.effectId)))),
      (this.stickerClips = f
        .filter((g) => g.type === "sticker")
        .sort((g, m) => g.trackIndex - m.trackIndex || g.timelineStart - m.timelineStart)),
      (this.textClips = f
        .filter((g) => g.type === "text")
        .sort((g, m) => g.trackIndex - m.trackIndex || g.timelineStart - m.timelineStart)));
  }
  async initialize() {
    await Promise.all([
      this.stickerCache.preloadStickers(this.stickerClips, this.fps),
      this.textRenderer.preloadFonts(this.textClips),
    ]);
  }
  async getSlotDrawable(e, t) {
    if (!e.reader) return null;
    const i = performance.now();
    try {
      if (e.reader instanceof Zr) return await e.reader.getDrawableAt();
      const n = Number(e.clip.speed) || 1,
        s = t - e.clip.timelineStart,
        a = Math.max(0, e.clip.mediaOffset || 0),
        o = Math.max(a, a + s * n);
      return await e.reader.getDrawableAt(o);
    } finally {
      this.profDecodeMs += performance.now() - i;
    }
  }
  async renderBaseSlotToContext(e, t, i, n) {
    const s = this.width,
      a = this.height,
      o = t.clip,
      c = a > s,
      u = a / (c ? 1920 : 1080);
    (e.save(), (e.fillStyle = "#000000"), e.fillRect(0, 0, s, a));
    const l = await this.getSlotDrawable(t, i);
    if (!l) {
      e.restore();
      return;
    }
    const f = Math.max(0, Math.min(o.duration, i - o.timelineStart)),
      d = en(o, f),
      h = Ji(o, i),
      p = (d == null ? void 0 : d.opacity) !== void 0 ? Math.max(0, Math.min(1, d.opacity)) : 1,
      m = Math.max(0, Math.min(1, (h.opacity ?? o.opacity ?? 100) / 100)) * p;
    if (m <= 0.002) {
      e.restore();
      return;
    }
    d != null && d.clipPath && $n(e, d.clipPath, s, a);
    const k = o.canvasEnabled !== !1 && o.canvasType === "Blur",
      S = !!(
        o.mirror ||
        o.isMirrored ||
        o.flipH ||
        (h.scaleX !== void 0 && Number(h.scaleX) < 0) ||
        (o.scaleX !== void 0 && Number(o.scaleX) < 0)
      );
    if (k) {
      const de = Jo(o.canvasBlurLevel || 2).replace(
          /blur\(([\d.]+)px\)/i,
          (Wt, At) => `blur(${Math.max(1.5, parseFloat(At) / 4).toFixed(1)}px)`,
        ),
        ye = this.blurCanvas.width,
        xe = this.blurCanvas.height,
        Ne = Math.max(ye / l.width, xe / l.height) * 1.12,
        Ye = l.width * Ne,
        wt = l.height * Ne;
      (this.blurCtx.save(), (this.blurCtx.fillStyle = "#000000"), this.blurCtx.fillRect(0, 0, ye, xe));
      const Tt = [de, n.canvasFilter].filter(Boolean).join(" ");
      (Tt && (this.blurCtx.filter = Tt),
        S && (this.blurCtx.translate(ye, 0), this.blurCtx.scale(-1, 1)),
        l.drawTo(this.blurCtx, (ye - Ye) / 2, (xe - wt) / 2, Ye, wt),
        this.blurCtx.restore(),
        e.save(),
        (e.globalAlpha = m),
        (e.imageSmoothingEnabled = !0),
        (e.imageSmoothingQuality = "medium"),
        e.drawImage(this.blurCanvas, 0, 0, s, a),
        e.restore());
    } else
      o.canvasEnabled !== !1 &&
        o.canvasColor &&
        o.canvasColor !== "black" &&
        o.canvasColor !== "#000000" &&
        (e.save(), (e.globalAlpha = m), (e.fillStyle = o.canvasColor), e.fillRect(0, 0, s, a), e.restore());
    const w = !!(o.cropEnabled && o.cropRect && o.cropRect.width > 0 && o.cropRect.height > 0),
      P = o.cropRect || { x: 0, y: 0, width: 1, height: 1 },
      b = w ? Math.round(P.x * l.width) : 0,
      x = w ? Math.round(P.y * l.height) : 0,
      I = w ? Math.max(2, Math.round(P.width * l.width)) : l.width,
      T = w ? Math.max(2, Math.round(P.height * l.height)) : l.height,
      C = Math.min(s / l.width, a / l.height),
      _ = w ? l.width * C * P.width : I * C,
      B = w ? l.height * C * P.height : T * C,
      R = Yn(d),
      M = (h.scale ?? o.scale ?? 100) / 100,
      H = !R && d != null && d.rotateY ? Math.cos((d.rotateY * Math.PI) / 180) : 1,
      W = !R && d != null && d.rotateX ? Math.cos((d.rotateX * Math.PI) / 180) : 1,
      K =
        (Math.abs(h.scaleX ?? o.scaleX ?? 100) / 100) *
        M *
        (S ? -1 : 1) *
        (R ? 1 : ((d == null ? void 0 : d.scaleX) ?? 1) * H) *
        n.extraScaleX,
      Y =
        ((h.scaleY ?? o.scaleY ?? 100) / 100) *
        M *
        (R ? 1 : ((d == null ? void 0 : d.scaleY) ?? 1) * W) *
        n.extraScaleY,
      te = (h.rotate ?? o.rotate ?? 0) + (o.cropRotation || 0) + (R ? 0 : ((d == null ? void 0 : d.rotate) ?? 0)),
      ue =
        (h.positionX ?? o.positionX ?? 0) * u +
        (R ? 0 : (((d == null ? void 0 : d.translateX) ?? 0) / 100) * _) +
        n.shakeX * u,
      se =
        (h.positionY ?? o.positionY ?? 0) * u +
        (R ? 0 : (((d == null ? void 0 : d.translateY) ?? 0) / 100) * B) +
        n.shakeY * u,
      re = [];
    if (
      (!R && d != null && d.blur && d.blur > 0.1 && re.push(`blur(${(d.blur * u).toFixed(1)}px)`),
      !R &&
        (d == null ? void 0 : d.brightness) !== void 0 &&
        Math.abs(d.brightness - 1) > 0.01 &&
        re.push(`brightness(${d.brightness.toFixed(3)})`),
      !R &&
        (d == null ? void 0 : d.contrast) !== void 0 &&
        Math.abs(d.contrast - 1) > 0.01 &&
        re.push(`contrast(${d.contrast.toFixed(3)})`),
      !R &&
        (d == null ? void 0 : d.saturate) !== void 0 &&
        Math.abs(d.saturate - 1) > 0.01 &&
        re.push(`saturate(${d.saturate.toFixed(3)})`),
      !R && d != null && d.sepia && d.sepia > 0.01 && re.push(`sepia(${Math.max(0, Math.min(1, d.sepia)).toFixed(3)})`),
      !R && d != null && d.rgbShift && d.rgbShift > 0.5)
    ) {
      const le = (d.rgbShift * u).toFixed(1);
      re.push(`drop-shadow(${le}px 0 0 rgba(255,0,80,0.45)) drop-shadow(-${le}px 0 0 rgba(0,235,255,0.45))`);
    }
    const ge = o.blendEnabled !== !1 ? Qn(o.blendMode) : "",
      ke = [n.canvasFilter, ge, ...re].filter(Boolean).join(" ");
    (e.save(),
      (e.globalAlpha = m),
      o.blendEnabled !== !1 && o.blendMode && (e.globalCompositeOperation = Zn(o.blendMode)),
      ke && (e.filter = ke),
      e.translate(s / 2 + ue, a / 2 + se),
      Math.abs(te) > 0.05 && e.rotate((te * Math.PI) / 180),
      !R &&
        ((d != null && d.skewX) || (d != null && d.skewY)) &&
        e.transform(1, Math.tan(((d.skewY ?? 0) * Math.PI) / 180), Math.tan(((d.skewX ?? 0) * Math.PI) / 180), 1, 0, 0),
      e.scale(K, Y));
    let Te = !1;
    if (R && d) {
      const le = Math.max(2, Math.round(_)),
        de = Math.max(2, Math.round(B));
      (!this.comboSrcCanvas || this.comboSrcCanvas.width !== le || this.comboSrcCanvas.height !== de) &&
        ((this.comboSrcCanvas = new OffscreenCanvas(le, de)), (this.comboOutCanvas = new OffscreenCanvas(le, de)));
      const ye = this.comboSrcCanvas.getContext("2d");
      if (ye && this.comboOutCanvas) {
        (ye.clearRect(0, 0, le, de), w ? l.drawTo(ye, 0, 0, le, de, b, x, I, T) : l.drawTo(ye, 0, 0, le, de));
        try {
          Jn.renderCombo(this.comboSrcCanvas, this.comboOutCanvas, d) &&
            (e.drawImage(this.comboOutCanvas, -_ / 2, -B / 2, _, B), (Te = !0));
        } catch {
          Te = !1;
        }
      }
    }
    if (
      (Te || (w ? l.drawTo(e, -_ / 2, -B / 2, _, B, b, x, I, T) : l.drawTo(e, -_ / 2, -B / 2, _, B)),
      d != null && d.flashOpacity && d.flashOpacity > 0.005)
    ) {
      (e.save(),
        (e.filter = "none"),
        (e.globalCompositeOperation = "lighter"),
        (e.globalAlpha = m * Math.max(0, Math.min(1, d.flashOpacity))));
      const le = (d.flashColor || "#ffffff").trim();
      if (le.toLowerCase().includes("gradient")) {
        const de = le.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/g),
          ye = Math.max(_, B) * 0.6,
          xe = e.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, ye));
        (xe.addColorStop(0, (de == null ? void 0 : de[0]) || "rgba(255,255,255,0.95)"),
          xe.addColorStop(1, (de == null ? void 0 : de[1]) || "rgba(255,255,255,0)"),
          (e.fillStyle = xe));
      } else e.fillStyle = le;
      (e.fillRect(-_ / 2, -B / 2, _, B), e.restore());
    }
    if (d != null && d.vortexPull && d.vortexPull > 0.02) {
      const le = Math.min(1, d.vortexPull);
      if (d.glslShaderId === "smaller_tunnel") {
        const de = 1 / (1 + le * 1.35),
          ye = 10;
        for (let xe = ye; xe >= 1; xe--) {
          const Ne = xe / ye,
            Ye = de + (1.25 - de) * Ne;
          (e.save(),
            (e.globalAlpha = m * (0.22 + (1 - Ne) * 0.25)),
            e.scale(Ye, Ye),
            w ? l.drawTo(e, -_ / 2, -B / 2, _, B, b, x, I, T) : l.drawTo(e, -_ / 2, -B / 2, _, B),
            e.restore());
        }
        (e.save(),
          (e.globalAlpha = m),
          e.scale(de, de),
          w ? l.drawTo(e, -_ / 2, -B / 2, _, B, b, x, I, T) : l.drawTo(e, -_ / 2, -B / 2, _, B),
          e.restore());
      } else
        for (let ye = 1; ye <= 12; ye++) {
          const xe = ye / 12,
            Ne = 1 + xe * le * 1.15;
          (e.save(),
            (e.globalAlpha = m * (0.24 * le * (1 - xe * 0.65))),
            e.scale(Ne, Ne),
            w ? l.drawTo(e, -_ / 2, -B / 2, _, B, b, x, I, T) : l.drawTo(e, -_ / 2, -B / 2, _, B),
            e.restore());
        }
    }
    (e.restore(), e.restore());
  }
  async renderFrameAt(e) {
    const t = this.outCtx,
      i = this.width,
      n = this.height,
      s = this.transitions.find((k) => e >= k.startSec && e < k.endSec);
    let a;
    if (s) a = this.baseSlots[s.clipAIdx];
    else
      for (let k = 0; k < this.baseSlots.length; k++) {
        const S = this.baseSlots[k],
          w = k + 1 < this.baseSlots.length ? this.baseSlots[k + 1] : null,
          P = S.clip.timelineStart + S.clip.duration,
          x = !!(w && Math.abs(w.clip.timelineStart - P) <= 0.065) ? w.clip.timelineStart : P,
          I = !w;
        e >= S.clip.timelineStart - 0.001 && (I ? e <= x + 0.08 : e < x - 0.001) && (a = S);
      }
    for (const k of this.baseSlots) k.reader && e > k.activeEnd + 0.35 && (k.reader.close(), (k.reader = null));
    for (const k of this.upperVisualSlots) k.reader && e > k.activeEnd + 0.35 && (k.reader.close(), (k.reader = null));
    const o = a ? Ji(a.clip, e) : null,
      c = Nd(this.effectClips, o, a ? a.clip.adjustEnabled !== !1 : !1, e);
    if (s) {
      const k = this.baseSlots[s.clipAIdx],
        S = this.baseSlots[s.clipBIdx],
        w = Math.max(0, Math.min(1, (e - s.startSec) / Math.max(0.01, s.duration)));
      if (
        (await this.renderBaseSlotToContext(this.slotCtxA, k, e, c),
        await this.renderBaseSlotToContext(this.slotCtxB, S, e, c),
        s.shaderId)
      ) {
        this.glTransition || (this.glTransition = new ec(this.width, this.height));
        const P = this.glTransition.renderTransition(this.slotCanvasA, this.slotCanvasB, s.shaderId, w, s.params);
        P
          ? t.drawImage(P, 0, 0, i, n)
          : (t.drawImage(this.slotCanvasA, 0, 0, i, n),
            t.save(),
            (t.globalAlpha = w),
            t.drawImage(this.slotCanvasB, 0, 0, i, n),
            t.restore());
      } else
        (t.drawImage(this.slotCanvasA, 0, 0, i, n),
          t.save(),
          (t.globalAlpha = w),
          t.drawImage(this.slotCanvasB, 0, 0, i, n),
          t.restore());
    } else a ? await this.renderBaseSlotToContext(t, a, e, c) : ((t.fillStyle = "#000000"), t.fillRect(0, 0, i, n));
    zd(t, c, i, n);
    const u = [],
      l = n > i,
      f = n / (l ? 1920 : 1080);
    for (const k of this.upperVisualSlots)
      e >= k.activeStart &&
        e < k.activeEnd &&
        u.push({
          trackIndex: k.clip.trackIndex || 2,
          order: 1,
          kind: "media",
          draw: async () => {
            const S = await this.getSlotDrawable(k, e);
            if (!S) return;
            const w = Ji(k.clip, e),
              P = Math.max(0, Math.min(k.clip.duration, e - k.clip.timelineStart)),
              b = en(k.clip, P),
              x = Yn(b),
              I = (b == null ? void 0 : b.opacity) !== void 0 ? Math.max(0, Math.min(1, b.opacity)) : 1,
              T = Math.max(0, Math.min(1, (w.opacity ?? k.clip.opacity ?? 100) / 100)) * I;
            if (T <= 0.002) return;
            const C = Math.min(i / S.width, n / S.height),
              _ = S.width * C,
              B = S.height * C,
              R = (w.scale ?? k.clip.scale ?? 100) / 100,
              M = !x && b != null && b.rotateY ? Math.cos((b.rotateY * Math.PI) / 180) : 1,
              H = !x && b != null && b.rotateX ? Math.cos((b.rotateX * Math.PI) / 180) : 1,
              W =
                ((w.scaleX ?? k.clip.scaleX ?? 100) / 100) *
                R *
                (k.clip.mirror ? -1 : 1) *
                (x ? 1 : ((b == null ? void 0 : b.scaleX) ?? 1) * M),
              K = ((w.scaleY ?? k.clip.scaleY ?? 100) / 100) * R * (x ? 1 : ((b == null ? void 0 : b.scaleY) ?? 1) * H),
              Y = (w.rotate ?? k.clip.rotate ?? 0) + (x ? 0 : ((b == null ? void 0 : b.rotate) ?? 0)),
              te =
                (w.positionX ?? k.clip.positionX ?? 0) * f +
                (x ? 0 : (((b == null ? void 0 : b.translateX) ?? 0) / 100) * _),
              ue =
                (w.positionY ?? k.clip.positionY ?? 0) * f +
                (x ? 0 : (((b == null ? void 0 : b.translateY) ?? 0) / 100) * B);
            (t.save(),
              b != null && b.clipPath && $n(t, b.clipPath, i, n),
              (t.globalAlpha = T),
              k.clip.blendEnabled !== !1 &&
                k.clip.blendMode &&
                k.clip.blendMode !== "Normal" &&
                (t.globalCompositeOperation = Zn(k.clip.blendMode)));
            const se = [],
              re = k.clip.blendEnabled !== !1 ? Qn(k.clip.blendMode) : "";
            (re && se.push(re),
              !x && b != null && b.blur && b.blur > 0.1 && se.push(`blur(${(b.blur * f).toFixed(1)}px)`),
              !x &&
                (b == null ? void 0 : b.brightness) !== void 0 &&
                Math.abs(b.brightness - 1) > 0.01 &&
                se.push(`brightness(${b.brightness.toFixed(3)})`),
              !x &&
                (b == null ? void 0 : b.contrast) !== void 0 &&
                Math.abs(b.contrast - 1) > 0.01 &&
                se.push(`contrast(${b.contrast.toFixed(3)})`),
              !x &&
                (b == null ? void 0 : b.saturate) !== void 0 &&
                Math.abs(b.saturate - 1) > 0.01 &&
                se.push(`saturate(${b.saturate.toFixed(3)})`),
              !x &&
                b != null &&
                b.sepia &&
                b.sepia > 0.01 &&
                se.push(`sepia(${Math.max(0, Math.min(1, b.sepia)).toFixed(3)})`),
              se.length > 0 && (t.filter = se.join(" ")),
              t.translate(i / 2 + te, n / 2 + ue),
              Math.abs(Y) > 0.05 && t.rotate((Y * Math.PI) / 180),
              !x &&
                ((b != null && b.skewX) || (b != null && b.skewY)) &&
                t.transform(
                  1,
                  Math.tan(((b.skewY ?? 0) * Math.PI) / 180),
                  Math.tan(((b.skewX ?? 0) * Math.PI) / 180),
                  1,
                  0,
                  0,
                ),
              t.scale(W, K));
            let ge = !1;
            if (x && b) {
              const ke = Math.max(2, Math.round(_)),
                Te = Math.max(2, Math.round(B));
              (!this.comboSrcCanvas || this.comboSrcCanvas.width !== ke || this.comboSrcCanvas.height !== Te) &&
                ((this.comboSrcCanvas = new OffscreenCanvas(ke, Te)),
                (this.comboOutCanvas = new OffscreenCanvas(ke, Te)));
              const le = this.comboSrcCanvas.getContext("2d");
              if (le && this.comboOutCanvas) {
                (le.clearRect(0, 0, ke, Te), S.drawTo(le, 0, 0, ke, Te));
                try {
                  Jn.renderCombo(this.comboSrcCanvas, this.comboOutCanvas, b) &&
                    (t.drawImage(this.comboOutCanvas, -_ / 2, -B / 2, _, B), (ge = !0));
                } catch {}
              }
            }
            (ge || S.drawTo(t, -_ / 2, -B / 2, _, B), t.restore());
          },
        });
    for (const k of this.stickerClips)
      e >= k.timelineStart &&
        e < k.timelineStart + k.duration &&
        u.push({
          trackIndex: k.trackIndex || 3,
          order: 2,
          kind: "sticker",
          draw: () => this.stickerCache.drawStickerClip(t, k, e, i, n),
        });
    for (const k of this.textClips)
      e >= k.timelineStart &&
        e < k.timelineStart + k.duration &&
        u.push({
          trackIndex: k.trackIndex || 4,
          order: 3,
          kind: "text",
          draw: () => this.textRenderer.drawTextClip(t, k, e, i, n),
        });
    u.sort((k, S) => k.trackIndex - S.trackIndex || k.order - S.order);
    const d =
        this.gpuVideoEffectClips.length > 0 && typeof document < "u"
          ? this.gpuVideoEffectClips.filter(
              (k) => k.enabled !== !1 && !k.disabled && e >= k.timelineStart && e < k.timelineStart + k.duration,
            )
          : [],
      h = d.reduce((k, S) => Math.max(k, S.trackIndex ?? 2), -1),
      p = d.some((k) => {
        var S;
        return ((S = Fr(k.effectId)) == null ? void 0 : S.shaderMode) === "earth_zoom";
      }),
      g = [],
      m = [];
    for (const k of u)
      d.length > 0 && (k.trackIndex > h || (p && (k.kind === "text" || k.kind === "sticker"))) ? m.push(k) : g.push(k);
    for (const k of g) await k.draw();
    if (d.length > 0) {
      const k = p && c.canvasFilter ? c.canvasFilter : "";
      for (const S of d) {
        const w = Fr(S.effectId);
        if (!w) continue;
        const P = S.effectParams || {},
          b = { ...w.defaultParams };
        for (const C of Object.keys(P)) {
          const _ = Number(P[C]);
          Number.isFinite(_) && (b[C] = _);
        }
        const x = Math.max(0, e - S.timelineStart),
          I = Math.max(0.1, S.duration || 3);
        if (w.shaderMode !== "none" && w.particleMode === "none") {
          tc.renderToContext(this.outputCanvas, t, i, n, w, x, I, b, k);
          continue;
        }
        (this.vfxCanvas || (this.vfxCanvas = document.createElement("canvas")),
          (this.vfxCanvas.width !== i || this.vfxCanvas.height !== n) &&
            ((this.vfxCanvas.width = i), (this.vfxCanvas.height = n)));
        const T = ic(this.outputCanvas, this.vfxCanvas, w, x, I, b, !1);
        T.rendered &&
          (t.save(),
          T.opaqueBase && t.clearRect(0, 0, i, n),
          k && (t.filter = k),
          t.drawImage(this.vfxCanvas, 0, 0, i, n),
          t.restore());
      }
      if (s) {
        const S = (s.transitionId || "").toLowerCase(),
          w = (s.shaderId || "").toLowerCase(),
          P = Math.max(0, Math.min(1, (e - s.startSec) / Math.max(0.01, s.duration)));
        let b = null,
          x = 0;
        (S === "fade_black" || w === "fadeblack"
          ? ((b = "#000000"), (x = P < 0.46 ? P / 0.46 : P <= 0.54 ? 1 : Math.max(0, 1 - (P - 0.54) / 0.46)))
          : S === "fade_white" || w === "fadewhite"
            ? ((b = "#ffffff"), (x = P < 0.46 ? P / 0.46 : P <= 0.54 ? 1 : Math.max(0, 1 - (P - 0.54) / 0.46)))
            : (S === "dark_phantom" || w === "darkphantom") &&
              ((b = "#000000"), (x = Math.min(1, Math.pow(Math.sin(P * Math.PI), 1.35) * 0.96))),
          b &&
            x > 0.002 &&
            (t.save(),
            (t.globalAlpha = Math.max(0, Math.min(1, x))),
            (t.fillStyle = b),
            t.fillRect(0, 0, i, n),
            t.restore()));
      }
    }
    for (const k of m) await k.draw();
    return this.outputCanvas;
  }
  dispose() {
    var e, t;
    for (const i of this.baseSlots) ((e = i.reader) == null || e.close(), (i.reader = null));
    for (const i of this.upperVisualSlots) ((t = i.reader) == null || t.close(), (i.reader = null));
    (this.glTransition && (this.glTransition.dispose(), (this.glTransition = null)),
      this.stickerCache.dispose(),
      this.textRenderer.dispose());
    try {
      ((this.outputCanvas.width = 1),
        (this.outputCanvas.height = 1),
        (this.slotCanvasA.width = 1),
        (this.slotCanvasA.height = 1),
        (this.slotCanvasB.width = 1),
        (this.slotCanvasB.height = 1),
        (this.blurCanvas.width = 1),
        (this.blurCanvas.height = 1),
        this.comboSrcCanvas &&
          ((this.comboSrcCanvas.width = 1), (this.comboSrcCanvas.height = 1), (this.comboSrcCanvas = null)),
        this.comboOutCanvas &&
          ((this.comboOutCanvas.width = 1), (this.comboOutCanvas.height = 1), (this.comboOutCanvas = null)),
        this.vfxCanvas && ((this.vfxCanvas.width = 1), (this.vfxCanvas.height = 1), (this.vfxCanvas = null)));
    } catch {}
  }
}
export { Kd as GpuFrameCompositor };
