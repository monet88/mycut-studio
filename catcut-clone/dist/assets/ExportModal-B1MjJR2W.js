import { r as le, R as Ze, j as n, X as zn, m as Kn, a2 as Hn, aa as Za } from "./vendor-react-CSjxeSRk.js";
import {
  ao as Vn,
  ap as qa,
  I as wn,
  L as Jn,
  aq as Ut,
  J as Gn,
  K as Zn,
  ar as qn,
  C as Qa,
  as as Qn,
  at as Sa,
  au as aa,
  av as eo,
  x as to,
  aw as ao,
  ax as no,
  ay as oo,
  az as ro,
  aA as vn,
  aB as en,
  aC as Mn,
  aD as ja,
  aE as so,
  aF as ea,
  aG as Na,
  aH as tn,
  u as io,
  ac as co,
  aI as an,
  aJ as lo,
  am as uo,
  aK as fo,
  al as mo,
  aL as ho,
  aM as po,
  aN as xo,
  aO as nn,
  aP as bo,
  aQ as yo,
  aR as go,
  aS as wo,
  aT as vo,
  ag as Mo,
  aU as So,
  aV as jo,
  aW as Co,
  aX as To,
} from "./index-JcJKhAqs.js";
import { GpuFrameCompositor as No } from "./gpuFrameCompositor-DQrkdqJx.js";
import "./vendor-gl-DKnUHBoi.js";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Ultra-Fast Zero-GOP-Seek GPU WebGL2 D-Second Seam Exporter:
 * 1. Backend FFmpeg extracts the exact D-second frames sequentially from local disk (~0.15s/seam, ZERO GOP seeks!).
 * 2. Off-main-thread `createImageBitmap` decodes all frames in parallel (~40ms).
 * 3. Hardware WebGL2 GPU renders the EXACT live Player shader + uniform defaults (~60ms).
 * 4. Uploads length-prefixed binary JPEG stream (`application/octet-stream`) to `/api/export/gl-seam-bin`
 *    so FFmpeg encodes `seam.mp4` and splices it inside Tier-2 Unified 1-Pass!
 */ function je(e, l = 0) {
  const a = Number(e);
  return Number.isFinite(a) ? Math.round(a * 1e3) / 1e3 : l;
}
function on(e, l) {
  const a = Ut(e, l),
    o = (a == null ? void 0 : a.scaleX) ?? e.scaleX ?? 100,
    c = !!(
      e.mirror ||
      e.isMirrored ||
      e.flipH ||
      ((a == null ? void 0 : a.scaleX) !== void 0 && Number(a.scaleX) < 0) ||
      (e.scaleX !== void 0 && Number(e.scaleX) < 0)
    ),
    d = Math.abs(Number(o) || 100),
    r = !!(e.cropEnabled && e.cropRect && e.cropRect.width > 0 && e.cropRect.height > 0),
    f =
      r && e.cropRect
        ? {
            x: je(e.cropRect.x, 0),
            y: je(e.cropRect.y, 0),
            width: je(e.cropRect.width, 1),
            height: je(e.cropRect.height, 1),
          }
        : null,
    s = e.canvasType || (e.canvasBlurLevel ? "Blur" : "None");
  return {
    mirror: c,
    isMirrored: c,
    flipH: c,
    scale: je((a == null ? void 0 : a.scale) ?? e.scale ?? 100, 100),
    scaleX: je(d * (c ? -1 : 1), c ? -100 : 100),
    scaleY: je((a == null ? void 0 : a.scaleY) ?? e.scaleY ?? 100, 100),
    positionX: je((a == null ? void 0 : a.positionX) ?? e.positionX ?? 0, 0),
    positionY: je((a == null ? void 0 : a.positionY) ?? e.positionY ?? 0, 0),
    rotate: je((a == null ? void 0 : a.rotate) ?? e.rotate ?? 0, 0),
    cropEnabled: r,
    cropRect: f,
    cropRotation: je(e.cropRotation ?? 0, 0),
    canvasEnabled: e.canvasEnabled !== !1,
    canvasType: s,
    canvasBlurLevel: Number(e.canvasBlurLevel) || 2,
    canvasColor: String(e.canvasColor || "black"),
    adjustEnabled: e.adjustEnabled !== !1,
    temp: je((a == null ? void 0 : a.temp) ?? e.temp ?? 0, 0),
    tint: je((a == null ? void 0 : a.tint) ?? e.tint ?? 0, 0),
    saturation: je((a == null ? void 0 : a.saturation) ?? e.saturation ?? 0, 0),
    exposure: je((a == null ? void 0 : a.exposure) ?? e.exposure ?? 0, 0),
    contrast: je((a == null ? void 0 : a.contrast) ?? e.contrast ?? 0, 0),
    highlight: je((a == null ? void 0 : a.highlight) ?? e.highlight ?? 0, 0),
    shadow: je((a == null ? void 0 : a.shadow) ?? e.shadow ?? 0, 0),
    whites: je((a == null ? void 0 : a.whites) ?? e.whites ?? 0, 0),
    blacks: je((a == null ? void 0 : a.blacks) ?? e.blacks ?? 0, 0),
    brilliance: je((a == null ? void 0 : a.brilliance) ?? e.brilliance ?? 0, 0),
    sharpen: je((a == null ? void 0 : a.sharpen) ?? e.sharpen ?? 0, 0),
    clarity: je((a == null ? void 0 : a.clarity) ?? e.clarity ?? 0, 0),
    speed: Math.max(0.05, je(e.speed ?? 1, 1)),
  };
}
const rn = new Float32Array([1, 0, 0, 0, -1, 0, 0, 1, 1]);
function sn(e, l) {
  const a = (l || []).find(
    (o) =>
      (e.assetId && (o.id === e.assetId || o.tempImportKey === e.assetId)) ||
      (e.originalUrl && (o.originalUrl === e.originalUrl || o.url === e.originalUrl)) ||
      (e.url && (o.url === e.url || o.originalUrl === e.url)),
  );
  return e.originalUrl || (a == null ? void 0 : a.originalUrl) || e.url || (a == null ? void 0 : a.url) || "";
}
function cn(e) {
  return createImageBitmap(new Blob([e], { type: "image/jpeg" }));
}
function ko(e) {
  const l = new DataView(e);
  let a = 0;
  const o = l.getUint32(a, !0);
  a += 4;
  const c = l.getUint32(a, !0);
  a += 4;
  const d = [];
  for (let s = 0; s < c && a + 4 <= e.byteLength; s++) {
    const i = l.getUint32(a, !0);
    ((a += 4), d.push(new Uint8Array(e, a, i)), (a += i));
  }
  const r = a + 4 <= e.byteLength ? l.getUint32(a, !0) : 0;
  a += 4;
  const f = [];
  for (let s = 0; s < r && a + 4 <= e.byteLength; s++) {
    const i = l.getUint32(a, !0);
    ((a += 4), f.push(new Uint8Array(e, a, i)), (a += i));
  }
  return { totalFrames: o, framesA: d, framesB: f };
}
function Ao(e, l = 0.85) {
  return new Promise((a, o) => {
    e.toBlob(
      (c) => {
        if (!c) return o(new Error("canvas.toBlob returned null"));
        c.arrayBuffer().then((d) => a(new Uint8Array(d)), o);
      },
      "image/jpeg",
      l,
    );
  });
}
function Eo(e) {
  let l = 0;
  for (const c of e) l += c.byteLength;
  const a = new Uint8Array(l);
  let o = 0;
  for (const c of e) (a.set(c, o), (o += c.byteLength));
  return a;
}
let ln = "",
  wa;
async function Io(e, l, a) {
  if (typeof VideoEncoder > "u" || typeof VideoFrame > "u") return null;
  const o = `${e}x${l}@${a}`;
  if (ln === o && wa !== void 0) return wa;
  const c = (async () => {
      const f = ["avc1.4d002a", "avc1.64002a", "avc1.42002a"];
      for (const s of f) {
        const i = {
          codec: s,
          width: e,
          height: l,
          bitrate: Math.max(8e6, Math.round(((e * l) / 2073600) * 14e6)),
          framerate: a,
          hardwareAcceleration: "prefer-hardware",
          latencyMode: "realtime",
          avc: { format: "annexb" },
        };
        try {
          if ((await VideoEncoder.isConfigSupported(i)).supported) return i;
        } catch {}
      }
      return null;
    })(),
    d = new Promise((f) => setTimeout(() => f(null), 400)),
    r = await Promise.race([c, d]);
  return (r !== null && ((ln = o), (wa = r)), r);
}
function Bo(e) {
  let l = 4;
  for (const d of e) l += 4 + d.byteLength;
  const a = new Uint8Array(l),
    o = new DataView(a.buffer);
  o.setUint32(0, e.length, !0);
  let c = 4;
  for (const d of e) (o.setUint32(c, d.byteLength, !0), (c += 4), a.set(d, c), (c += d.byteLength));
  return a;
}
function Po(e, l) {
  const a = wn(l),
    o = Gn(a.source),
    c = e.createShader(e.VERTEX_SHADER),
    d = e.createShader(e.FRAGMENT_SHADER);
  if (!c || !d) return null;
  if (
    (e.shaderSource(c, Zn),
    e.compileShader(c),
    !e.getShaderParameter(c, e.COMPILE_STATUS) ||
      (e.shaderSource(d, o), e.compileShader(d), !e.getShaderParameter(d, e.COMPILE_STATUS)))
  )
    return (e.deleteShader(c), e.deleteShader(d), null);
  const r = e.createProgram();
  return r
    ? (e.attachShader(r, c),
      e.attachShader(r, d),
      e.linkProgram(r),
      e.deleteShader(c),
      e.deleteShader(d),
      e.getProgramParameter(r, e.LINK_STATUS) ? r : (e.deleteProgram(r), null))
    : (e.deleteShader(c), e.deleteShader(d), null);
}
function dn(e, l, a) {
  (e.bindTexture(e.TEXTURE_2D, l),
    e.texParameteri(e.TEXTURE_2D, e.TEXTURE_WRAP_S, e.CLAMP_TO_EDGE),
    e.texParameteri(e.TEXTURE_2D, e.TEXTURE_WRAP_T, e.CLAMP_TO_EDGE),
    e.texParameteri(e.TEXTURE_2D, e.TEXTURE_MIN_FILTER, e.LINEAR),
    e.texParameteri(e.TEXTURE_2D, e.TEXTURE_MAG_FILTER, e.LINEAR),
    e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL, 0),
    e.texImage2D(e.TEXTURE_2D, 0, e.RGBA, e.RGBA, e.UNSIGNED_BYTE, a));
}
async function $o({
  jobId: e,
  overlayClips: l,
  mediaAssets: a,
  hiddenTracks: o = {},
  width: c,
  height: d,
  fps: r,
  signal: f,
  onProgress: s,
  onProgressFrac: i,
}) {
  var Ce;
  const M = (l || [])
    .filter(
      (w) =>
        !w.disabled &&
        !o[w.trackIndex] &&
        w.duration > 0 &&
        w.trackIndex === 1 &&
        (w.type === "video" || w.type === "image" || w.isFreeze),
    )
    .sort((w, g) => w.timelineStart - g.timelineStart);
  if (M.length < 2) return {};
  const K = Vn(M, (w) => qa(w), a, r),
    B = [];
  for (let w = 0; w < M.length - 1; w++) {
    const g = M[w],
      j = M[w + 1],
      L = K.get(w);
    if (!g.outTransition || !(L != null && L.isApplicable) || L.duration <= 0) continue;
    const F = qa(g.outTransition.transitionId);
    F != null &&
      F.glShaderId &&
      B.push({
        idx: w,
        clipA: g,
        clipB: j,
        duration: L.duration,
        shaderId: F.glShaderId,
        params: { ...(F.defaultParams || {}), ...(g.outTransition.params || {}) },
      });
  }
  if (B.length === 0) return {};
  const q = performance.now();
  (s == null || s(`Preparing ${B.length} GL transition seam(s)...`), i == null || i(0.05));
  let A = 0;
  const y = {},
    pe = await Promise.all(
      B.map(async (w) => {
        const g = () => {
            ((A += 1), i == null || i(0.05 + 0.45 * (A / Math.max(1, B.length))));
          },
          j = sn(w.clipA, a),
          L = sn(w.clipB, a);
        if (!j || !L) return null;
        const F = Math.max(0.05, Number(w.clipA.speed) || 1);
        Math.max(0.05, Number(w.clipB.speed) || 1);
        const Y = Math.max(0, Number(w.clipA.mediaOffset) || 0),
          C = Math.max(0, Number(w.clipB.mediaOffset) || 0),
          Q = Y + w.clipA.duration * F,
          v = Math.max(0, Q - (w.duration / 2) * F),
          ee = C,
          te = w.duration / 2,
          ue = on(w.clipA, w.clipA.timelineStart + w.clipA.duration),
          ne = on(w.clipB, w.clipB.timelineStart);
        try {
          const fe = await fetch("/api/export/gl-seam-extract", {
            method: "POST",
            signal: f,
            headers: { "Content-Type": "application/json", Accept: "application/octet-stream" },
            body: JSON.stringify({
              jobId: e,
              seamKey: `cut_${w.idx}`,
              urlA: j,
              startA: v,
              isImgA: w.clipA.type === "image" || !!w.clipA.isFreeze,
              styleA: ue,
              urlB: L,
              startB: ee,
              headPadB: te,
              isImgB: w.clipB.type === "image" || !!w.clipB.isFreeze,
              styleB: ne,
              duration: w.duration,
              fps: r,
              width: c,
              height: d,
              shaderId: w.shaderId,
              params: w.params,
            }),
          });
          if (!fe.ok) return (g(), null);
          if ((fe.headers.get("content-type") || "").includes("application/octet-stream")) {
            const S = fe.headers.get("x-cache-key") || "",
              z = await fe.arrayBuffer(),
              { totalFrames: P, framesA: ie, framesB: k } = ko(z);
            return (g(), { cut: w, framesA: ie, framesB: k, totalFrames: P, cacheKey: S });
          }
          const m = await fe.json();
          return (m.cachedSeamPath && (y[String(w.idx)] = m.cachedSeamPath), g(), null);
        } catch {
          return (g(), null);
        }
      }),
    ),
    W = performance.now(),
    re = pe.filter((w) => !!w);
  if (re.length === 0)
    return (console.log(`[GL Seam Perf] All ${B.length} seam(s) hit cache in ${Math.round(W - q)}ms`), y);
  const [Z, O] = await Promise.all([
      Io(c, d, r),
      Promise.all(
        re.map(async (w) => {
          var L, F;
          if (!((L = w.framesA) != null && L.length) || !((F = w.framesB) != null && F.length)) return null;
          const [g, j] = await Promise.all([Promise.all(w.framesA.map(cn)), Promise.all(w.framesB.map(cn))]);
          return { bmpsA: g, bmpsB: j };
        }),
      ),
    ]),
    de = document.createElement("canvas");
  ((de.width = c), (de.height = d));
  const I = de.getContext("webgl2", {
    alpha: !1,
    antialias: !1,
    depth: !1,
    stencil: !1,
    preserveDrawingBuffer: !0,
    powerPreference: "high-performance",
  });
  if (!I)
    return (
      O.forEach((w) => {
        (w == null || w.bmpsA.forEach((g) => g.close()), w == null || w.bmpsB.forEach((g) => g.close()));
      }),
      y
    );
  const be = I.createVertexArray(),
    se = I.createTexture(),
    _ = I.createTexture();
  if (!se || !_) return y;
  const R = [];
  let Me = "mjpeg";
  try {
    for (let j = 0; j < re.length; j++) {
      const L = re[j],
        F = O[j];
      if (f != null && f.aborted) {
        (F == null || F.bmpsA.forEach((ne) => ne.close()), F == null || F.bmpsB.forEach((ne) => ne.close()));
        continue;
      }
      const { cut: Y, totalFrames: C, cacheKey: Q } = L;
      if (!F) continue;
      const { bmpsA: v, bmpsB: ee } = F,
        te = Po(I, Y.shaderId);
      if (!te) {
        (v.forEach((ne) => ne.close()), ee.forEach((ne) => ne.close()));
        continue;
      }
      const ue = wn(Y.shaderId);
      try {
        const ne = Math.max(2, C || Math.max(v.length, ee.length));
        (I.viewport(0, 0, c, d), I.useProgram(te), be && I.bindVertexArray(be));
        const fe = I.getUniformLocation(te, "uFrom"),
          E = I.getUniformLocation(te, "uTo"),
          m = I.getUniformLocation(te, "uFromM"),
          S = I.getUniformLocation(te, "uToM"),
          z = I.getUniformLocation(te, "progress"),
          P = I.getUniformLocation(te, "ratio"),
          ie = {},
          k = ($) => {
            const u = ne > 1 ? $ / (ne - 1) : 0.5,
              V = v[Math.min($, v.length - 1)],
              J = ee[Math.min($, ee.length - 1)];
            (I.activeTexture(I.TEXTURE0),
              dn(I, se, V),
              fe && I.uniform1i(fe, 0),
              I.activeTexture(I.TEXTURE1),
              dn(I, _, J),
              E && I.uniform1i(E, 1),
              m && I.uniformMatrix3fv(m, !1, rn),
              S && I.uniformMatrix3fv(S, !1, rn),
              z && I.uniform1f(z, u),
              P && I.uniform1f(P, c / Math.max(1, d)),
              Jn(I, te, ue, Y.params, ie),
              I.drawArrays(I.TRIANGLES, 0, 3));
          };
        let H = null,
          X = "mjpeg";
        if (Z)
          try {
            const $ = [];
            let u = null;
            const V = new VideoEncoder({
              output: (me) => {
                const G = new Uint8Array(me.byteLength);
                (me.copyTo(G), $.push(G));
              },
              error: (me) => {
                u = me;
              },
            });
            V.configure(Z);
            const J = Math.round(1e6 / Math.max(1, r));
            for (let me = 0; me < ne && !((f != null && f.aborted) || u); me++) {
              k(me);
              const G = new VideoFrame(de, { timestamp: me * J, duration: J });
              (V.encode(G, { keyFrame: me === 0 || me % r === 0 }), G.close());
            }
            !(f != null && f.aborted) && !u && (await V.flush());
            try {
              V.close();
            } catch {}
            !u && $.length > 0 && ((H = Eo($)), (X = "h264-annexb"), (Me = "h264-annexb"));
          } catch ($) {
            (console.warn("[GL Seam] WebCodecs H.264 fallback to MJPEG:", $), (H = null));
          }
        if (!H && !(f != null && f.aborted)) {
          const $ = [];
          for (let u = 0; u < ne && !(f != null && f.aborted); u++) (k(u), $.push(await Ao(de, 0.85)));
          $.length > 0 && ((H = Bo($)), (X = "mjpeg"));
        }
        if (!(f != null && f.aborted) && H && H.byteLength > 0) {
          const $ = String(Y.idx),
            u = {
              "Content-Type": "application/octet-stream",
              "X-Job-Id": e,
              "X-Seam-Key": `cut_${Y.idx}`,
              "X-Codec": X,
              "X-Fps": String(r),
              "X-Width": String(c),
              "X-Height": String(d),
            };
          (Q && (u["X-Cache-Key"] = Q),
            R.push(
              fetch("/api/export/gl-seam-bin", { method: "POST", signal: f, headers: u, body: H })
                .then(async (V) => {
                  if (V.ok) {
                    const J = await V.json();
                    J.seamPath && (y[$] = J.seamPath);
                  }
                })
                .catch(() => {}),
            ));
        }
      } finally {
        for (const ne of v) ne.close();
        for (const ne of ee) ne.close();
        (I.deleteProgram(te), i == null || i(0.5 + 0.45 * ((j + 1) / Math.max(1, re.length))));
      }
    }
    const w = performance.now();
    (R.length > 0 && (await Promise.all(R)), i == null || i(1));
    const g = performance.now();
    console.log(
      `[GL Seam Perf] ${re.length}/${B.length} rendered (${Me}) | extract=${Math.round(W - q)}ms | webgl+encode=${Math.round(w - W)}ms | uploadWait=${Math.round(g - w)}ms | total=${Math.round(g - q)}ms`,
    );
  } finally {
    (I.deleteTexture(se),
      I.deleteTexture(_),
      be && I.deleteVertexArray(be),
      (Ce = I.getExtension("WEBGL_lose_context")) == null || Ce.loseContext());
  }
  return y;
}
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Cached 1:1 Transparent Sticker Exporter:
 * - Static stickers (3D Emoji WebP / static SVG): 1 transparent PNG (~5ms, cached permanently).
 * - Animated stickers (Animated SVG or Loop Animation): 1 loop cycle rendered to alpha PNGs ->
 *   lossless alpha .mov cached by content hash (~1ms on repeat exports!).
 */ function Ca(e) {
  if (!e) return null;
  let l = e;
  if (l.startsWith("data:image/svg+xml")) {
    const d = l.indexOf(",");
    if (d >= 0)
      try {
        l = decodeURIComponent(l.slice(d + 1));
      } catch {
        l = l.slice(d + 1);
      }
  }
  const a = l.match(/viewBox\s*=\s*["']\s*[-+]?[\d.]+\s+[-+]?[\d.]+\s+([\d.]+)\s+([\d.]+)\s*["']/i);
  if (!a) return null;
  const o = parseFloat(a[1]),
    c = parseFloat(a[2]);
  return Number.isFinite(o) && Number.isFinite(c) && o > 0 && c > 0 ? o / c : null;
}
function un(e, l, a, o, c, d, r) {
  const f = l.naturalWidth || 0,
    s = l.naturalHeight || 0,
    i = r && Number.isFinite(r) && r > 0 ? r : f > 0 && s > 0 ? f / s : 1,
    M = c / Math.max(1, d);
  let K = c,
    B = d;
  i > M ? ((K = c), (B = c / i)) : ((B = d), (K = d * i));
  const q = a + (c - K) / 2,
    A = o + (d - B) / 2;
  e.drawImage(l, q, A, K, B);
}
function Ro(e, l) {
  const a = Ca(e);
  if (!a) return { svg: e, aspect: null };
  const o = a >= 1 ? l : Math.max(1, Math.round(l * a)),
    c = a >= 1 ? Math.max(1, Math.round(l / a)) : l;
  return {
    svg: e.replace(
      /<svg\b([^>]*)>/i,
      (r, f) =>
        `<svg${String(f || "")
          .replace(/\swidth\s*=\s*["'][^"']*["']/gi, "")
          .replace(/\sheight\s*=\s*["'][^"']*["']/gi, "")} width="${o}" height="${c}">`,
    ),
    aspect: a,
  };
}
function va(e) {
  return new Promise((l, a) => {
    const o = new Image();
    ((o.crossOrigin = "anonymous"), (o.onload = () => l(o)), (o.onerror = (c) => a(c)), (o.src = e));
  });
}
function fn(e) {
  return new Promise((l, a) => {
    e.toBlob((o) => {
      if (!o) return a(new Error("canvas.toBlob(png) returned null"));
      o.arrayBuffer().then((c) => l(new Uint8Array(c)), a);
    }, "image/png");
  });
}
function Fo(e) {
  let l = 4;
  for (const d of e) l += 4 + d.byteLength;
  const a = new Uint8Array(l),
    o = new DataView(a.buffer);
  o.setUint32(0, e.length, !0);
  let c = 4;
  for (const d of e) (o.setUint32(c, d.byteLength, !0), (c += 4), a.set(d, c), (c += d.byteLength));
  return a;
}
async function Lo(e) {
  const { overlayClips: l, hiddenTracks: a = {}, fps: o, signal: c } = e,
    d = (l || []).filter((i) => i.type === "sticker" && !i.disabled && !a[i.trackIndex] && i.duration > 0);
  if (d.length === 0) return {};
  const r = 640,
    f = {},
    s = new Map();
  for (const i of d) {
    const M = qn(i.stickerId);
    if (!M) continue;
    const K = !!(i.animationLoop && i.animationLoop !== "none"),
      B = !!(M.animated && M.renderSvg) || K,
      q = i.animationLoop || "none",
      A = i.animationLoopSpeed ?? 1.2,
      y = K ? Math.max(0.4, A) : M.loopDuration || 1.5,
      pe = `${M.id}|${B ? 1 : 0}|${y.toFixed(2)}|${q}|${A.toFixed(2)}|${o}`,
      W = s.get(pe);
    W
      ? W.clips.push(i)
      : s.set(pe, {
          sig: pe,
          clips: [i],
          def: M,
          isAnimated: B,
          loopDuration: y,
          animationLoop: q,
          animationLoopSpeed: A,
        });
  }
  return (
    await Promise.all(
      Array.from(s.values()).map(async (i) => {
        if (c != null && c.aborted) return;
        const { def: M, isAnimated: K, loopDuration: B, animationLoop: q, animationLoopSpeed: A, clips: y } = i,
          pe = (W) => {
            for (const re of y) f[re.id] = W;
          };
        try {
          const W = await fetch("/api/export/sticker-cache-check", {
            method: "POST",
            signal: c,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              stickerId: M.id,
              animated: K,
              loopDuration: B,
              animationLoop: q,
              animationLoopSpeed: A,
              fps: o,
              size: r,
            }),
          });
          if (!W.ok) return;
          const re = await W.json();
          if (re.hit && re.path) {
            pe({ path: re.path, isVideo: !!re.isVideo });
            return;
          }
          const Z = document.createElement("canvas");
          ((Z.width = r), (Z.height = r));
          const O = Z.getContext("2d");
          if (!O) return;
          const de = re.cacheKey;
          if (K) {
            const I = !!(q && q !== "none"),
              be = Math.max(6, Math.min(180, Math.round(B * o))),
              se = M.kind === "image" ? M.imageUrl || Qa(M) : null,
              _ = se ? await va(se) : null;
            let Me = se ? Ca(se) : null;
            const Ce = _
                ? new Array(be).fill(_)
                : await Promise.all(
                    Array.from({ length: be }, (L, F) => {
                      if (!M.renderSvg) return Promise.resolve(null);
                      const Y = M.loopDuration || 1.5,
                        C = I ? ((F / o) % Y) / Y : F / be,
                        { svg: Q, aspect: v } = Ro(M.renderSvg(C), r);
                      return (
                        v && !Me && (Me = v),
                        va(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(Q)}`).catch(() => null)
                      );
                    }),
                  ),
              w = [],
              g = I ? r * 0.08 : 0,
              j = r - g * 2;
            for (let L = 0; L < be && !(c != null && c.aborted); L++) {
              const F = L / o,
                Y = Qn(y[0].animationLoop, F, A),
                C = Ce[L];
              C &&
                (O.save(),
                O.clearRect(0, 0, r, r),
                (O.globalAlpha = Math.max(0, Math.min(1, Y.opacity))),
                O.translate(r / 2 + Y.tx, r / 2 + Y.ty),
                O.rotate((Y.rotateDeg * Math.PI) / 180),
                O.scale(Y.scaleX, Y.scaleY),
                un(O, C, -j / 2, -j / 2, j, j, Me),
                O.restore(),
                w.push(await fn(Z)));
            }
            if (!(c != null && c.aborted) && w.length > 0) {
              const L = Fo(w),
                F = await fetch("/api/export/sticker-upload", {
                  method: "POST",
                  signal: c,
                  headers: {
                    "Content-Type": "application/octet-stream",
                    "X-Cache-Key": de,
                    "X-Animated": "1",
                    "X-Fps": String(o),
                  },
                  body: L,
                });
              if (F.ok) {
                const Y = await F.json();
                Y.path && pe({ path: Y.path, isVideo: !0 });
              }
            }
          } else {
            const I = M.imageUrl || Qa(M),
              be = Ca(I),
              se = await va(I);
            (O.clearRect(0, 0, r, r), un(O, se, 0, 0, r, r, be));
            const _ = await fn(Z),
              R = await fetch("/api/export/sticker-upload", {
                method: "POST",
                signal: c,
                headers: {
                  "Content-Type": "application/octet-stream",
                  "X-Cache-Key": de,
                  "X-Animated": "0",
                  "X-Fps": String(o),
                },
                body: _,
              });
            if (R.ok) {
              const Me = await R.json();
              Me.path && pe({ path: Me.path, isVideo: !1 });
            }
          }
        } catch (W) {
          console.warn(`[Export Sticker] Failed to prepare sticker ${M.id}:`, W);
        }
      }),
    ),
    f
  );
}
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * GPU Video Effects Pre-Renderer for Native FFmpeg Export (`/api/export-video`):
 * Mirrors `exportGlSeamRenderer.ts` & `exportStickerRenderer.ts`:
 * - Merges active GPU Video Effect clips (`VIDEO_EFFECTS_REGISTRY`) into compact time spans `[start, end]`.
 * - Pure alpha/particle/smoke/light spans (`!needsSource`) render onto transparent PNG sequences ->
 *   `/api/export/sticker-upload` (lossless `qtrle` alpha `.mov`) so FFmpeg overlays them cleanly
 *   on top of Video + Text at `enable='between(t,start,end)'`.
 * - Source-distorting spans (`needsSource`: Glitch, Ripple, Twirl, Pinch, VHS, Grid, Mosaic, Opening)
 *   render ONLY that short span via `GpuFrameCompositor` (compositing Video + Filters + Text + Stickers +
 *   stacked GPU Video Effects 1:1!) and upload via `/api/export/gl-seam-bin` -> `.mp4`, so FFmpeg overlays
 *   the pixel-exact distorted span (including distorted Text!) over `[start, end]`.
 */ function _o(e) {
  let l = 2166136261,
    a = 2654435769,
    o = 1367130551;
  for (let c = 0; c < e.length; c++) {
    const d = e.charCodeAt(c);
    ((l ^= d),
      (l = Math.imul(l, 16777619)),
      (a ^= d + ((c & 255) << 3)),
      (a = Math.imul(a, 2246822507)),
      (o ^= d + ((c & 63) << 5)),
      (o = Math.imul(o, 668265263)));
  }
  return (
    (l >>> 0).toString(16).padStart(8, "0") +
    (a >>> 0).toString(16).padStart(8, "0") +
    (o >>> 0).toString(16).padStart(8, "0")
  );
}
function Uo(e) {
  let l = 0;
  for (const c of e) l += c.byteLength;
  const a = new Uint8Array(l);
  let o = 0;
  for (const c of e) (a.set(c, o), (o += c.byteLength));
  return a;
}
const ta = new Map();
async function Xo(e, l, a) {
  if (typeof VideoEncoder > "u" || typeof VideoFrame > "u") return null;
  const o = `${e}x${l}@${a}`;
  if (ta.has(o)) return ta.get(o) ?? null;
  const c = Math.min(2e7, Math.max(8e6, Math.round(e * l * a * 0.16))),
    d = [
      {
        codec: "avc1.64002a",
        width: e,
        height: l,
        bitrate: c,
        framerate: a,
        hardwareAcceleration: "prefer-hardware",
        latencyMode: "realtime",
        avc: { format: "annexb" },
      },
      {
        codec: "avc1.4d002a",
        width: e,
        height: l,
        bitrate: c,
        framerate: a,
        hardwareAcceleration: "prefer-hardware",
        latencyMode: "realtime",
        avc: { format: "annexb" },
      },
      {
        codec: "avc1.640032",
        width: e,
        height: l,
        bitrate: c,
        framerate: a,
        hardwareAcceleration: "prefer-hardware",
        latencyMode: "realtime",
        avc: { format: "annexb" },
      },
      {
        codec: "avc1.42e02a",
        width: e,
        height: l,
        bitrate: c,
        framerate: a,
        hardwareAcceleration: "prefer-hardware",
        latencyMode: "realtime",
        avc: { format: "annexb" },
      },
    ];
  for (const r of d)
    try {
      const f = await Promise.race([
        VideoEncoder.isConfigSupported(r),
        new Promise((s) => setTimeout(() => s({ supported: !1 }), 1200)),
      ]);
      if (f != null && f.supported) {
        const s = f.config || r;
        return (ta.set(o, s), s);
      }
    } catch {}
  return (ta.set(o, null), null);
}
function Oo(e, l, a, o, c, d) {
  const r = l
      .filter((s) => {
        if (!s || s.disabled) return !1;
        const i = Number(s.timelineStart) || 0;
        return i + (Number(s.duration) || 0) > e.start - 0.05 && i < e.end + 0.05;
      })
      .map((s) => ({
        id: s.id,
        type: s.type,
        url: a[s.id] || s.originalUrl || s.url || "",
        ts: Number(s.timelineStart || 0).toFixed(3),
        dur: Number(s.duration || 0).toFixed(3),
        off: Number(s.mediaOffset || 0).toFixed(3),
        spd: Number(s.speed || 1).toFixed(3),
        ti: s.trackIndex,
        sc: [
          s.scale,
          s.scaleX,
          s.scaleY,
          s.positionX,
          s.positionY,
          s.rotate,
          s.mirror,
          s.opacity,
          s.blendEnabled,
          s.blendMode,
        ],
        cr: s.cropEnabled ? s.cropRect : null,
        adj:
          s.adjustEnabled !== !1
            ? [
                s.temp,
                s.tint,
                s.saturation,
                s.exposure,
                s.contrast,
                s.highlight,
                s.shadow,
                s.whites,
                s.blacks,
                s.brilliance,
              ]
            : null,
        fx:
          s.type === "filter" || s.type === "effect" ? [s.filterId, s.effectId, s.filterParams, s.effectParams] : null,
        an: [s.animationIn, s.animationOut, s.animationCombo],
        tr: s.outTransition ? [s.outTransition.transitionId, s.outTransition.duration, s.outTransition.params] : null,
        kf: Array.isArray(s.keyframes) ? s.keyframes.length : 0,
      })),
    f = JSON.stringify({
      v: "vfx_src_v2",
      s: e.start.toFixed(3),
      e: e.end.toFixed(3),
      w: o,
      h: c,
      fps: d,
      fx: e.clips.map((s) => ({
        id: s.effectId,
        ts: Number(s.timelineStart || 0).toFixed(3),
        dur: Number(s.duration || 0).toFixed(3),
        p: s.effectParams || {},
        ti: s.trackIndex,
      })),
      vis: r,
    });
  return _o(f);
}
function Do(e, l) {
  const a = (l || []).find(
    (o) =>
      (e.assetId && (o.id === e.assetId || o.tempImportKey === e.assetId)) ||
      (e.originalUrl && (o.originalUrl === e.originalUrl || o.url === e.originalUrl)) ||
      (e.url && (o.url === e.url || o.originalUrl === e.url)),
  );
  return e.originalUrl || (a == null ? void 0 : a.originalUrl) || e.url || (a == null ? void 0 : a.url) || "";
}
function mn(e, l, a) {
  return typeof OffscreenCanvas < "u" && e instanceof OffscreenCanvas
    ? e
        .convertToBlob({ type: l, quality: a })
        .then((o) => o.arrayBuffer())
        .then((o) => new Uint8Array(o))
    : new Promise((o, c) => {
        e.toBlob(
          (d) => {
            if (!d) return c(new Error("toBlob returned null"));
            d.arrayBuffer().then((r) => o(new Uint8Array(r)), c);
          },
          l,
          a,
        );
      });
}
function hn(e) {
  let l = 4;
  for (const d of e) l += 4 + d.byteLength;
  const a = new Uint8Array(l),
    o = new DataView(a.buffer);
  o.setUint32(0, e.length, !0);
  let c = 4;
  for (const d of e) (o.setUint32(c, d.byteLength, !0), (c += 4), a.set(d, c), (c += d.byteLength));
  return a;
}
function pn(e, l, a) {
  const o = Math.max(2, e || 1080),
    c = Math.max(2, l || 1920),
    d = Math.min(1, a / Math.max(o, c)),
    r = Math.max(2, Math.round((o * d) / 2) * 2),
    f = Math.max(2, Math.round((c * d) / 2) * 2);
  return { w: r, h: f };
}
async function Yo(e) {
  const {
      jobId: l,
      overlayClips: a,
      mediaAssets: o,
      hiddenTracks: c = {},
      width: d,
      height: r,
      fps: f,
      signal: s,
      onProgressFrac: i,
    } = e,
    M = Sa(
      (a || []).filter((g) => {
        if (
          !g ||
          g.type !== "effect" ||
          c[g.trackIndex] ||
          g.disabled ||
          g.enabled === !1 ||
          g.duration <= 0.02 ||
          !aa(g.effectId)
        )
          return !1;
        const j = g.trackIndex ?? 2,
          L = Math.max(0, g.timelineStart),
          F = L + g.duration;
        return !(a || []).some((C) => {
          if (
            !C ||
            C.disabled ||
            c[C.trackIndex] ||
            (C.trackIndex ?? 1) <= j ||
            (C.type !== "video" && C.type !== "image" && !C.isCompound && !C.isFreeze)
          )
            return !1;
          const Q = Math.max(0, C.timelineStart || 0),
            v = Q + (C.duration || 0);
          if (Q > L + 0.02 || v < F - 0.02) return !1;
          const ee = C.blendEnabled !== !1 && C.blendMode ? String(C.blendMode).trim().toLowerCase() : "";
          if ((ee && ee !== "default" && ee !== "normal") || (C.opacity ?? 100) < 99.5) return !1;
          const te = C.scale ?? 100,
            ue = Math.abs(C.scaleX ?? 100) * (te / 100),
            ne = Math.abs(C.scaleY ?? 100) * (te / 100);
          if (
            ue < 99.5 ||
            ne < 99.5 ||
            Math.abs(C.positionX ?? 0) > 1 ||
            Math.abs(C.positionY ?? 0) > 1 ||
            Math.abs(C.rotate ?? 0) > 0.1
          )
            return !1;
          const fe = !!(C.cropEnabled && C.cropRect && (C.cropRect.width < 0.999 || C.cropRect.height < 0.999)),
            E =
              C.maskEnabled !== !1 &&
              Array.isArray(C.masks) &&
              C.masks.length > 0 &&
              C.masks.some((m) => m.enabled !== !1);
          return !fe && !E && !C.animationIn && !C.animationOut && !C.animationCombo;
        });
      }),
    );
  if (M.length === 0) return [];
  const K = [...M].sort((g, j) => g.timelineStart - j.timelineStart),
    B = [];
  for (const g of K) {
    const j = aa(g.effectId),
      L = eo.needsSourceTexture(j),
      F = Math.max(0, g.timelineStart),
      Y = Math.max(F + 0.05, g.timelineStart + g.duration),
      C = B[B.length - 1];
    C && F <= C.end + 0.015
      ? ((C.end = Math.max(C.end, Y)),
        C.clips.push(g),
        (C.maxTrackIndex = Math.max(C.maxTrackIndex, g.trackIndex || 2)),
        (C.needsSource = C.needsSource || L))
      : B.push({ start: F, end: Y, clips: [g], maxTrackIndex: g.trackIndex || 2, needsSource: L });
  }
  const q = [],
    A = Math.max(12, Math.min(60, f)),
    y = (a || []).filter((g) => g && g.type !== "text" && g.type !== "sticker"),
    pe = {};
  for (const g of y)
    if (!(!g || g.disabled || c[g.trackIndex]) && (g.type === "video" || g.type === "image" || g.isFreeze)) {
      const j = Do(g, o);
      j && (pe[g.id] = j);
    }
  const W = typeof window < "u" ? window.__CATCUT_BOOT_PREFS__ : null,
    re =
      typeof (W == null ? void 0 : W.isLowRamDevice) == "boolean"
        ? W.isLowRamDevice
        : typeof navigator < "u" && Number(navigator.deviceMemory || 0) > 0 && Number(navigator.deviceMemory) <= 4,
    Z = re ? 1280 : 1920,
    O = re ? 2 : 6,
    de = re ? 0.86 : 0.94,
    { w: I, h: be } = pn(d, r, Z),
    se = new Map(),
    _ = [];
  for (let g = 0; g < B.length; g++)
    if (B[g].needsSource) {
      const j = Oo(B[g], y, pe, I, be, A);
      (se.set(g, j), _.push(j));
    }
  let R = {};
  if (_.length > 0 && !(s != null && s.aborted))
    try {
      const g = await fetch("/api/export/gl-seam-cache-check-batch", {
        method: "POST",
        signal: s,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cacheKeys: _ }),
      });
      if (g.ok) {
        const j = await g.json();
        j != null && j.hits && typeof j.hits == "object" && (R = j.hits);
      }
    } catch {}
  const Ce = B.some((g, j) => g.needsSource && !R[se.get(j) || ""]) ? await Xo(I, be, A) : null,
    w = Math.max(1, B.length);
  i == null || i(0.05);
  for (let g = 0; g < B.length && !(s != null && s.aborted); g++) {
    const j = B[g],
      L = Math.max(0.05, j.end - j.start),
      F = Math.max(2, Math.ceil(L * A));
    try {
      if (j.needsSource) {
        const Y = se.get(g) || "",
          C = Y ? R[Y] : "";
        if (C) {
          (q.push({
            id: `vfx_span_${g}`,
            path: C,
            start: j.start,
            end: j.end,
            trackIndex: j.maxTrackIndex,
            hasAlpha: !1,
            belowText: !0,
          }),
            i == null || i((g + 1) / w));
          continue;
        }
        const Q = I,
          v = be,
          ee = new No({
            width: Q,
            height: v,
            fps: A,
            overlayClips: y,
            mediaAssets: o,
            hiddenTracks: c,
            mediaUrlMap: pe,
            rangeStartSec: j.start,
            rangeEndSec: j.end,
          });
        try {
          await ee.initialize();
          let te = null,
            ue = "mjpeg";
          if (Ce)
            try {
              const E = [];
              let m = null;
              const S = new VideoEncoder({
                output: (P) => {
                  const ie = new Uint8Array(P.byteLength);
                  (P.copyTo(ie), E.push(ie));
                },
                error: (P) => {
                  m = P;
                },
              });
              S.configure(Ce);
              const z = Math.round(1e6 / Math.max(1, A));
              for (
                let P = 0;
                P < F &&
                !(
                  (s != null && s.aborted) ||
                  m ||
                  (S.encodeQueueSize >= O &&
                    (await new Promise((X) => {
                      let $ = !1;
                      const u = () => {
                        if (!$) {
                          $ = !0;
                          try {
                            S.removeEventListener("dequeue", u);
                          } catch {}
                          X();
                        }
                      };
                      try {
                        S.addEventListener("dequeue", u, { once: !0 });
                      } catch {}
                      setTimeout(u, 30);
                    }),
                    (s != null && s.aborted) || m))
                );
                P++
              ) {
                const ie = j.start + P / A,
                  k = await ee.renderFrameAt(ie),
                  H = new VideoFrame(k, { timestamp: P * z, duration: z });
                (S.encode(H, { keyFrame: P === 0 || P % A === 0 }),
                  H.close(),
                  (P % 4 === 0 || P === F - 1) && (i == null || i((g + ((P + 1) / F) * 0.9) / w)),
                  P % 8 === 7 && (await new Promise((X) => setTimeout(X, 0))));
              }
              !(s != null && s.aborted) && !m && (await S.flush());
              try {
                S.close();
              } catch {}
              (!m && E.length > 0 && ((te = Uo(E)), (ue = "h264-annexb")), (E.length = 0));
            } catch {}
          if (!te && !(s != null && s.aborted)) {
            const E = [];
            for (let m = 0; m < F && !(s != null && s.aborted); m++) {
              const S = j.start + m / A,
                z = await ee.renderFrameAt(S);
              (E.push(await mn(z, "image/jpeg", de)),
                (m % 4 === 0 || m === F - 1) && (i == null || i((g + ((m + 1) / F) * 0.9) / w)));
            }
            (E.length > 0 && ((te = hn(E)), (ue = "mjpeg")), (E.length = 0));
          }
          if ((s != null && s.aborted) || !te || te.byteLength === 0) continue;
          const ne = {
            "Content-Type": "application/octet-stream",
            "X-Job-Id": l,
            "X-Seam-Key": `vfx_span_${g}`,
            "X-Codec": ue,
            "X-Fps": String(A),
            "X-Width": String(d),
            "X-Height": String(r),
          };
          Y && (ne["X-Cache-Key"] = Y);
          const fe = await fetch("/api/export/gl-seam-bin", { method: "POST", signal: s, headers: ne, body: te });
          if (fe.ok) {
            const E = await fe.json();
            E.seamPath &&
              q.push({
                id: `vfx_span_${g}`,
                path: E.seamPath,
                start: j.start,
                end: j.end,
                trackIndex: j.maxTrackIndex,
                hasAlpha: !1,
                belowText: !0,
              });
          }
          i == null || i((g + 1) / w);
        } finally {
          ee.dispose();
        }
      } else {
        const { w: Y, h: C } = pn(d, r, 720),
          Q = document.createElement("canvas");
        ((Q.width = Y), (Q.height = C));
        const v = Q.getContext("2d");
        if (!v) continue;
        const ee = Sa(j.clips),
          te = [];
        for (let E = 0; E < F && !(s != null && s.aborted); E++) {
          const m = j.start + E / A;
          v.clearRect(0, 0, Y, C);
          for (const S of ee) {
            if (m < S.timelineStart || m >= S.timelineStart + S.duration) continue;
            const z = aa(S.effectId);
            if (!z) continue;
            const P = S.effectParams || {},
              ie = { ...z.defaultParams };
            for (const k of Object.keys(P)) {
              const H = Number(P[k]);
              Number.isFinite(H) && (ie[k] = H);
            }
            to(null, Q, z, Math.max(0, m - S.timelineStart), Math.max(0.1, S.duration || 3), ie, !0);
          }
          (te.push(await mn(Q, "image/png")), (E % 4 === 0 || E === F - 1) && (i == null || i((g + (E + 1) / F) / w)));
        }
        if ((s != null && s.aborted) || te.length === 0) continue;
        const ue = hn(te);
        ((te.length = 0), (Q.width = 1), (Q.height = 1));
        const ne = `vfx_${l.replace(/[^a-zA-Z0-9]/g, "")}_${g}_${Date.now()}`,
          fe = await fetch("/api/export/sticker-upload", {
            method: "POST",
            signal: s,
            headers: {
              "Content-Type": "application/octet-stream",
              "X-Cache-Key": ne,
              "X-Animated": "1",
              "X-Fps": String(A),
            },
            body: ue,
          });
        if (fe.ok) {
          const E = await fe.json();
          E.path &&
            q.push({
              id: `vfx_span_${g}`,
              path: E.path,
              start: j.start,
              end: j.end,
              trackIndex: j.maxTrackIndex,
              hasAlpha: !0,
            });
        }
      }
    } catch (Y) {
      console.warn(`[Export Video Effects] Failed to pre-render VFX span #${g}:`, Y);
    }
  }
  return q;
}
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * GPU WebGL2 Animated Clip Pre-Renderer for Native FFmpeg Export (`/api/export-video`):
 * Renders animated Image/Freeze clips (In / Out / Combo — including `Smaller`, `Pan Left`,
 * `Sway Out`, `Zoom Spin`, and all 60+ WebGL Combo presets) at FULL native export resolution
 * using the exact same `evaluateClipAnimation` + `glslAnimationRunner` WebGL2 shaders as the Player.
 *
 * Guarantees:
 * - 100% 1:1 Player parity (zero missing presets like `combo_smaller`!)
 * - Silky floating-point sub-pixel motion + seamless mirrored edges + optical radial/spin/motion blur
 * - Content-hash cached on disk via `/api/export/gl-seam-bin` (1ms on repeat exports!)
 */ function Wo(e, l) {
  const a = (l || []).find(
    (o) =>
      (e.assetId && (o.id === e.assetId || o.tempImportKey === e.assetId)) ||
      (e.originalUrl && (o.originalUrl === e.originalUrl || o.url === e.originalUrl)) ||
      (e.url && (o.url === e.url || o.originalUrl === e.url)),
  );
  return e.originalUrl || (a == null ? void 0 : a.originalUrl) || e.url || (a == null ? void 0 : a.url) || "";
}
function zo(e) {
  let l = 2166136261,
    a = 2654435769;
  for (let o = 0; o < e.length; o++) {
    const c = e.charCodeAt(o);
    ((l ^= c), (l = Math.imul(l, 16777619)), (a ^= c + ((o & 255) << 3)), (a = Math.imul(a, 2246822507)));
  }
  return (l >>> 0).toString(16).padStart(8, "0") + (a >>> 0).toString(16).padStart(8, "0");
}
function Ko(e) {
  return new Promise((l, a) => {
    const o = new Image();
    (!e.startsWith("data:") && !e.startsWith("blob:") && (o.crossOrigin = "anonymous"),
      (o.onload = () => {
        o.naturalWidth > 0 && o.naturalHeight > 0 ? l(o) : a(new Error(`Image loaded with 0 dimensions: ${e}`));
      }),
      (o.onerror = () => a(new Error(`Failed to load image: ${e}`))),
      (o.src = e));
  });
}
function Ho(e, l = 0.94) {
  return new Promise((a, o) => {
    e.toBlob(
      (c) => {
        if (!c) return o(new Error("toBlob returned null"));
        c.arrayBuffer().then((d) => a(new Uint8Array(d)), o);
      },
      "image/jpeg",
      l,
    );
  });
}
function Vo(e) {
  let l = 4;
  for (const d of e) l += 4 + d.byteLength;
  const a = new Uint8Array(l),
    o = new DataView(a.buffer);
  o.setUint32(0, e.length, !0);
  let c = 4;
  for (const d of e) (o.setUint32(c, d.byteLength, !0), (c += 4), a.set(d, c), (c += d.byteLength));
  return a;
}
function Jo(e, l, a, o) {
  const c = (l || "#ffffff").trim();
  if (!c.toLowerCase().includes("gradient")) return c;
  const d = c.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/g),
    r = Math.max(a, o) * 1.15,
    f = e.createRadialGradient(0, 0, 0, 0, 0, Math.max(1, r));
  return (
    f.addColorStop(0, (d == null ? void 0 : d[0]) || "rgba(255,255,255,0.95)"),
    f.addColorStop(1, (d == null ? void 0 : d[1]) || "rgba(255,255,255,0)"),
    f
  );
}
function Go(e, l, a, o, c, d, r) {
  const f = a.naturalWidth,
    s = a.naturalHeight,
    i = (o.timelineStart || 0) + c,
    M = d / Math.max(1, r),
    B = M < 1 ? Math.round(1080 / Math.max(0.1, M)) : 1080,
    q = r / Math.max(1, B),
    A = Ut(o, i);
  ((e.fillStyle = "#000000"), e.fillRect(0, 0, d, r));
  const y = no(o, c),
    pe = oo(y),
    W = (y == null ? void 0 : y.opacity) !== void 0 ? Math.max(0, Math.min(1, y.opacity)) : 1,
    Z = Math.max(0, Math.min(1, (A.opacity ?? o.opacity ?? 100) / 100)) * W;
  if (Z <= 0.002) return;
  (e.save(), y != null && y.clipPath && ro(e, y.clipPath, d, r));
  const O = !!(
      o.mirror ||
      o.isMirrored ||
      o.flipH ||
      (A.scaleX !== void 0 && Number(A.scaleX) < 0) ||
      (o.scaleX !== void 0 && Number(o.scaleX) < 0)
    ),
    de = o.canvasEnabled !== !1,
    I = o.canvasType || (o.canvasBlurLevel ? "Blur" : "None");
  if (de && I === "Color" && o.canvasColor)
    (e.save(), (e.globalAlpha = Z), (e.fillStyle = o.canvasColor), e.fillRect(0, 0, d, r), e.restore());
  else if (de && (I === "Blur" || o.canvasBlurLevel)) {
    const J = vn(o.canvasBlurLevel || 2),
      me = r / 1080,
      G = J.replace(/blur\(([\d.]+)px\)/, (We, Te) => `blur(${(parseFloat(Te) * me).toFixed(1)}px)`);
    (e.save(), (e.globalAlpha = Z), (e.filter = G));
    const D = Math.max(d / f, r / s) * 1.12,
      ce = f * D,
      Ie = s * D;
    (O && (e.translate(d, 0), e.scale(-1, 1)), e.drawImage(a, (d - ce) * 0.5, (r - Ie) * 0.5, ce, Ie), e.restore());
  }
  const be = !!(o.cropEnabled && o.cropRect && o.cropRect.width > 0 && o.cropRect.height > 0),
    se = o.cropRect || { x: 0, y: 0, width: 1, height: 1 },
    _ = se.width > 0.001 ? se.width : 1,
    R = se.height > 0.001 ? se.height : 1,
    Me = be ? se.x * f : 0,
    Ce = be ? se.y * s : 0,
    w = be ? _ * f : f,
    g = be ? R * s : s,
    j = w / Math.max(1, g),
    L = d / Math.max(1, r),
    F = A.scale ?? o.scale ?? 100,
    Y = A.positionX ?? o.positionX ?? 0,
    C = A.positionY ?? o.positionY ?? 0,
    Q = !be && Math.abs(F - 100) < 0.5 && Math.abs(Y) < 0.5 && Math.abs(C) < 0.5;
  let v = d,
    ee = r;
  if (Q && Math.abs(j - L) < 0.03) {
    const J = Math.max(d / w, r / g);
    ((v = w * J), (ee = g * J));
  } else j >= L ? ((v = d), (ee = d / j)) : ((ee = r), (v = r * j));
  const te = y != null && y.vortexPull ? Math.max(0, Math.min(1, y.vortexPull)) : 0;
  let ue = null,
    ne = !1;
  if (y && (pe || te > 0.02)) {
    const J = Math.max(2, Math.round(v)),
      me = Math.max(2, Math.round(ee));
    (l.width !== J || l.height !== me) && ((l.width = J), (l.height = me));
    const G = be ? se : null;
    try {
      (pe
        ? en.renderCombo(a, l, y, G)
        : en.render(a, l, y.glslShaderId === "smaller_tunnel" ? "smaller_tunnel" : "radial_zoom_blur", te, "in", G)) &&
        ((ue = l), (ne = pe));
    } catch {
      ((ue = null), (ne = !1));
    }
  }
  let fe = A.scaleX ?? o.scaleX ?? 100;
  const E = A.scaleY ?? o.scaleY ?? 100;
  O && fe > 0 && (fe = -fe);
  const m = !!(y && !ne),
    S = m && y != null && y.rotateY ? Math.cos((y.rotateY * Math.PI) / 180) : 1,
    z = m && y != null && y.rotateX ? Math.cos((y.rotateX * Math.PI) / 180) : 1,
    P = (fe / 100) * (F / 100) * (m ? ((y == null ? void 0 : y.scaleX) ?? 1) * S : 1),
    ie = (E / 100) * (F / 100) * (m ? ((y == null ? void 0 : y.scaleY) ?? 1) * z : 1),
    k = (A.rotate ?? o.rotate ?? 0) + (o.cropRotation || 0) + (m ? ((y == null ? void 0 : y.rotate) ?? 0) : 0),
    H = Y * q + (m ? (((y == null ? void 0 : y.translateX) ?? 0) / 100) * v : 0),
    X = C * q + (m ? (((y == null ? void 0 : y.translateY) ?? 0) / 100) * ee : 0),
    $ = m ? ((y == null ? void 0 : y.skewX) ?? 0) : 0,
    u = m ? ((y == null ? void 0 : y.skewY) ?? 0) : 0,
    V = [];
  if (o.adjustEnabled !== !1) {
    const J = Mn(A);
    if (J) {
      const me = J.replace(/url\([^)]*\)/g, "").trim();
      me && V.push(me);
    }
  }
  (m &&
    y &&
    (y.blur && y.blur > 0.05 && V.push(`blur(${(y.blur * q).toFixed(2)}px)`),
    y.brightness !== void 0 && Math.abs(y.brightness - 1) > 0.01 && V.push(`brightness(${y.brightness.toFixed(3)})`),
    y.contrast !== void 0 && Math.abs(y.contrast - 1) > 0.01 && V.push(`contrast(${y.contrast.toFixed(3)})`),
    y.saturate !== void 0 && Math.abs(y.saturate - 1) > 0.01 && V.push(`saturate(${y.saturate.toFixed(3)})`),
    y.sepia && y.sepia > 0.01 && V.push(`sepia(${Math.max(0, Math.min(1, y.sepia)).toFixed(3)})`)),
    e.save(),
    (e.globalAlpha = Z),
    V.length > 0 && (e.filter = V.join(" ")),
    e.translate(d * 0.5 + H, r * 0.5 + X),
    Math.abs(k) > 0.05 && e.rotate((k * Math.PI) / 180),
    (Math.abs($) > 0.05 || Math.abs(u) > 0.05) &&
      e.transform(1, Math.tan((u * Math.PI) / 180), Math.tan(($ * Math.PI) / 180), 1, 0, 0),
    e.scale(P, ie),
    ue ? e.drawImage(ue, -v * 0.5, -ee * 0.5, v, ee) : e.drawImage(a, Me, Ce, w, g, -v * 0.5, -ee * 0.5, v, ee),
    y != null &&
      y.flashOpacity &&
      y.flashOpacity > 0.005 &&
      (e.save(),
      (e.filter = "none"),
      (e.globalCompositeOperation = "lighter"),
      (e.globalAlpha = Z * Math.max(0, Math.min(1, y.flashOpacity))),
      (e.fillStyle = Jo(e, y.flashColor, v * 0.5, ee * 0.5)),
      e.fillRect(-v * 0.5, -ee * 0.5, v, ee),
      e.restore()),
    e.restore(),
    e.restore());
}
async function Zo(e) {
  var se;
  const { jobId: l, overlayClips: a, mediaAssets: o, hiddenTracks: c = {}, width: d, height: r, fps: f, signal: s } = e,
    i = (a || []).filter(
      (_) =>
        _ &&
        !_.disabled &&
        !c[_.trackIndex] &&
        _.trackIndex === 1 &&
        (_.type === "image" || _.isFreeze) &&
        _.duration > 0.02 &&
        ao(_),
    );
  if (i.length === 0) return {};
  const M = Math.max(2, Math.round((d || 1080) / 2) * 2),
    K = Math.max(2, Math.round((r || 1920) / 2) * 2),
    B = Math.min(1, 1920 / Math.max(M, K)),
    q = Math.max(2, Math.round((M * B) / 2) * 2),
    A = Math.max(2, Math.round((K * B) / 2) * 2),
    y = Math.max(12, Math.min(60, f)),
    pe = {},
    W = [];
  for (let _ = 0; _ < i.length; _++) {
    const R = i[_],
      Me = Wo(R, o);
    if (!Me) continue;
    const Ce = Math.max(0.05, R.duration),
      w = Math.max(2, Math.ceil(Ce * y)),
      g = JSON.stringify({
        v: 1,
        url: Me,
        rw: q,
        rh: A,
        safeFps: y,
        dur: Ce.toFixed(4),
        in: R.animationIn || "",
        inDur: R.animationInDuration || 0,
        out: R.animationOut || "",
        outDur: R.animationOutDuration || 0,
        combo: R.animationCombo || "",
        cStart: R.animationComboStart || 0,
        cEnd: R.animationComboEnd || 0,
        sc: R.scale ?? 100,
        sx: R.scaleX ?? 100,
        sy: R.scaleY ?? 100,
        px: R.positionX ?? 0,
        py: R.positionY ?? 0,
        rot: R.rotate ?? 0,
        mir: !!(R.mirror || R.isMirrored || R.flipH || (R.scaleX !== void 0 && Number(R.scaleX) < 0)),
        crop: R.cropEnabled ? R.cropRect : null,
        cType: R.canvasEnabled !== !1 ? R.canvasType || "" : "off",
        cBlur: R.canvasBlurLevel || 0,
        cCol: R.canvasColor || "",
        kf: ((se = R.keyframes) == null ? void 0 : se.length) || 0,
      }),
      j = `anim${zo(g)}`;
    W.push({ idx: _, clip: R, url: Me, clipDur: Ce, totalFrames: w, cacheKey: j });
  }
  if (W.length === 0) return {};
  let re = {};
  try {
    const _ = await fetch("/api/export/gl-seam-cache-check-batch", {
      method: "POST",
      signal: s,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cacheKeys: W.map((R) => R.cacheKey) }),
    });
    if (_.ok) {
      const R = await _.json();
      R && typeof R.hits == "object" && (re = R.hits);
    }
  } catch {}
  const Z = [];
  for (const _ of W) re[_.cacheKey] ? (pe[_.clip.id] = re[_.cacheKey]) : Z.push(_);
  if (Z.length === 0) return pe;
  const O = await Promise.all(Z.map((_) => Ko(_.url).catch(() => null))),
    de = 4,
    I = Array.from({ length: de }, () => {
      const _ = document.createElement("canvas");
      return ((_.width = q), (_.height = A), { canvas: _, ctx: _.getContext("2d", { alpha: !1 }) });
    }),
    be = document.createElement("canvas");
  for (let _ = 0; _ < Z.length && !(s != null && s.aborted); _++) {
    const { idx: R, clip: Me, clipDur: Ce, totalFrames: w, cacheKey: g } = Z[_],
      j = O[_];
    if (j)
      try {
        const L = new Array(w);
        for (let Q = 0; Q < w && !(s != null && s.aborted); Q += de) {
          const v = Math.min(de, w - Q),
            ee = [];
          for (let ue = 0; ue < v; ue++) {
            const ne = Q + ue,
              fe = Math.min(Ce, ne / y),
              E = I[ue];
            (Go(E.ctx, be, j, Me, fe, q, A), ee.push(Ho(E.canvas, 0.92)));
          }
          const te = await Promise.all(ee);
          for (let ue = 0; ue < v; ue++) L[Q + ue] = te[ue];
        }
        if (s != null && s.aborted) continue;
        const F = L.filter(Boolean);
        if (F.length === 0) continue;
        const Y = Vo(F),
          C = await fetch("/api/export/gl-seam-bin", {
            method: "POST",
            signal: s,
            headers: {
              "Content-Type": "application/octet-stream",
              "X-Job-Id": l,
              "X-Seam-Key": `anim_clip_${R}`,
              "X-Cache-Key": g,
              "X-Codec": "mjpeg",
              "X-Fps": String(y),
              "X-Width": String(M),
              "X-Height": String(K),
            },
            body: Y,
          });
        if (C.ok) {
          const Q = await C.json();
          Q.seamPath && (pe[Me.id] = Q.seamPath);
        }
      } catch (L) {
        console.warn(`[Export Animated Clips] Failed WebGL pre-render for ${Me.id}:`, L);
      }
  }
  return pe;
}
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 1:1 Static CSS Filter Tint / Gradient / Vignette / Light-Leak Export Renderer:
 * Renders any timeline filter's `getCssOverlay()` (linear-gradient, radial-gradient,
 * repeating-linear-gradient, inset box-shadow vignette, etc.) ONCE into a lightweight
 * transparent PNG via SVG <foreignObject> (~2ms), cached on disk by content hash, so
 * FFmpeg blends it natively with exact W3C `mix-blend-mode` + alpha parity!
 */ const qo = [
  "background",
  "backgroundColor",
  "backgroundImage",
  "backgroundSize",
  "backgroundPosition",
  "backgroundRepeat",
  "boxShadow",
  "border",
  "borderRadius",
  "opacity",
  "filter",
];
function Qo(e) {
  return e.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`);
}
function er(e) {
  return e.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function Sn(e, l, a) {
  const o = [`width:${l}px`, `height:${a}px`, "box-sizing:border-box"];
  for (const c of qo) {
    const d = e[c];
    d == null || d === "" || o.push(`${Qo(String(c))}:${String(d)}`);
  }
  return o.join(";");
}
async function tr(e) {
  if (typeof crypto < "u" && crypto.subtle) {
    const o = new TextEncoder().encode(e),
      c = await crypto.subtle.digest("SHA-1", o);
    return Array.from(new Uint8Array(c))
      .map((d) => d.toString(16).padStart(2, "0"))
      .join("");
  }
  let l = 3735928559,
    a = 1103547991;
  for (let o = 0; o < e.length; o++) {
    const c = e.charCodeAt(o);
    ((l = Math.imul(l ^ c, 2654435761)), (a = Math.imul(a ^ c, 1597334677)));
  }
  return (l >>> 0).toString(16).padStart(8, "0") + (a >>> 0).toString(16).padStart(8, "0");
}
async function ar(e, l, a) {
  const c = Math.min(1, 540 / Math.max(l, a, 1)),
    d = Math.max(16, Math.round((l * c) / 2) * 2),
    r = Math.max(16, Math.round((a * c) / 2) * 2),
    f = Sn(e, d, r),
    s = `<svg xmlns="http://www.w3.org/2000/svg" width="${d}" height="${r}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="${er(f)}"></div></foreignObject></svg>`,
    i = new Image();
  ((i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`),
    await new Promise((B, q) => {
      ((i.onload = () => B()), (i.onerror = () => q(new Error("Failed to render filter CSS overlay SVG"))));
    }));
  const M = document.createElement("canvas");
  ((M.width = d), (M.height = r));
  const K = M.getContext("2d");
  return K
    ? (K.clearRect(0, 0, d, r),
      K.drawImage(i, 0, 0, d, r),
      await new Promise((B) => {
        try {
          M.toBlob((q) => B(q), "image/png");
        } catch {
          B(null);
        }
      }))
    : null;
}
async function nr(e) {
  const { overlayClips: l, hiddenTracks: a, width: o, height: c, signal: d } = e,
    r = Sa(
      (l || []).filter(
        (i) =>
          (i.type === "filter" || i.type === "effect") &&
          !a[i.trackIndex] &&
          !i.disabled &&
          i.enabled !== !1 &&
          i.duration > 0.01 &&
          !!(i.filterId || i.effectId),
      ),
    );
  if (r.length === 0) return [];
  const f = [],
    s = new Map();
  for (const i of r) {
    if (d != null && d.aborted) break;
    const M = i.filterId || i.effectId || "",
      K = ja(M);
    if (!K || !K.getCssOverlay) continue;
    const B = i.filterParams || i.effectParams || K.defaultParams,
      q = K.getCssOverlay(B);
    if (!q || !q.style) continue;
    const A = q.style;
    if (!!!(A.background || A.backgroundColor || A.backgroundImage || A.boxShadow || A.border)) continue;
    const pe = A.opacity !== void 0 ? Number(A.opacity) : 1;
    if (!Number.isFinite(pe) || pe <= 0.005) continue;
    const W = String(A.mixBlendMode || "normal").toLowerCase(),
      re = JSON.stringify({ v: 1, w: Math.round(o), h: Math.round(c), css: Sn(A, 100, 100) }),
      Z = await tr(re);
    let O = s.get(Z);
    if (!O)
      try {
        const de = await fetch("/api/export/filter-overlay-cache-check", {
          method: "POST",
          signal: d,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cacheKey: Z }),
        });
        if (de.ok) {
          const I = await de.json();
          I != null && I.hit && typeof I.path == "string" && (O = I.path);
        }
      } catch {}
    if (!O)
      try {
        const de = await ar(A, o, c);
        if (!de || de.size < 16) continue;
        const I = await de.arrayBuffer(),
          be = await fetch("/api/export/filter-overlay-upload", {
            method: "POST",
            signal: d,
            headers: { "Content-Type": "application/octet-stream", "x-cache-key": Z },
            body: I,
          });
        if (be.ok) {
          const se = await be.json();
          typeof (se == null ? void 0 : se.path) == "string" && (O = se.path);
        }
      } catch (de) {
        if (d != null && d.aborted) break;
        console.warn(`[Export Filter Overlay] Skipped CSS overlay for ${M}:`, de);
        continue;
      }
    O &&
      (s.set(Z, O),
      f.push({
        clipId: i.id,
        path: O,
        start: Math.max(0, i.timelineStart),
        end: Math.max(0.04, i.timelineStart + i.duration),
        trackIndex: i.trackIndex ?? 1,
        blendMode: W,
      }));
  }
  return f;
}
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Static Text & Caption PNG Pre-Renderer for CUDA `overlay_cuda` Export:
 * Reuses `GpuTextRenderer` (1:1 Chromium Canvas2D typography, multi-color textFormatRanges,
 * gradients, double strokes, shadows, neon glow, bgShape polygons, Cover Box solid/pill)
 * to render static text overlays once into tight cropped-band transparent PNGs cached on disk,
 * enabling FFmpeg Tier-4 CUDA Zero-Copy (`overlay_cuda`) to bypass slow CPU `ass=` rendering.
 */ function ka(e) {
  return String(e.textContent ?? e.text ?? e.name ?? "");
}
function jn(e) {
  if (
    !e ||
    e.type !== "text" ||
    e.disabled ||
    (e.duration || 0) <= 0.01 ||
    !ka(e).trim() ||
    (e.textAnimationIn && e.textAnimationIn !== "none") ||
    (e.textAnimationOut && e.textAnimationOut !== "none") ||
    (e.textAnimationLoop && e.textAnimationLoop !== "none") ||
    (Array.isArray(e.keyframes) && e.keyframes.length > 1) ||
    e.curveEnabled ||
    e.isVerticalText ||
    e.textOrientation === "vertical" ||
    (e.coverBoxEnabled && (e.coverBoxType || "blur") === "blur") ||
    (e.scaleX !== void 0 && e.scaleY !== void 0 && Math.abs(Number(e.scaleX) - Number(e.scaleY)) > 0.5) ||
    ((e.isCaption && e.wordCountMode) || 0) > 0
  )
    return !1;
  const a = e.captionTemplate || "";
  if (a && a !== "none") {
    if (a.startsWith("single_word_")) return !1;
    const o = Na.find((c) => c.id === a);
    if (
      o &&
      ((typeof o.wordCount == "number" && o.wordCount > 0) ||
        (o.effect && o.effect !== "none") ||
        o.activeColor ||
        o.activeBgColor ||
        o.underlineColor)
    )
      return !1;
  }
  return !0;
}
function or(e) {
  if (
    !e ||
    e.type !== "text" ||
    e.disabled ||
    (e.duration || 0) <= 0.01 ||
    !ka(e).trim() ||
    jn(e) ||
    e.curveEnabled ||
    e.isVerticalText ||
    e.textOrientation === "vertical" ||
    (e.coverBoxEnabled && (e.coverBoxType || "blur") === "blur") ||
    (e.scaleX !== void 0 && e.scaleY !== void 0 && Math.abs(Number(e.scaleX) - Number(e.scaleY)) > 0.5)
  )
    return !1;
  const l = e.captionTemplate || "",
    a = l && l !== "none" ? Na.find((s) => s.id === l) : void 0,
    o =
      typeof (a == null ? void 0 : a.wordCount) == "number"
        ? a.wordCount
        : l.startsWith("single_word_")
          ? 1
          : (e.isCaption && e.wordCountMode) || 0,
    c = !!(l && l !== "none"),
    d = !!(
      (e.textAnimationIn && e.textAnimationIn !== "none") ||
      (e.textAnimationOut && e.textAnimationOut !== "none") ||
      (e.textAnimationLoop && e.textAnimationLoop !== "none")
    ),
    r = Array.isArray(e.keyframes) && e.keyframes.length > 1,
    f = o > 0 || c;
  return d || r || f;
}
async function Ma(e) {
  if (typeof crypto < "u" && crypto.subtle) {
    const o = new TextEncoder().encode(e),
      c = await crypto.subtle.digest("SHA-1", o);
    return Array.from(new Uint8Array(c))
      .map((d) => d.toString(16).padStart(2, "0"))
      .join("");
  }
  let l = 3735928559,
    a = 1103547991;
  for (let o = 0; o < e.length; o++) {
    const c = e.charCodeAt(o);
    ((l = Math.imul(l ^ c, 2654435761)), (a = Math.imul(a ^ c, 1597334677)));
  }
  return (l >>> 0).toString(16).padStart(8, "0") + (a >>> 0).toString(16).padStart(8, "0");
}
function _t(e, l) {
  if (typeof OffscreenCanvas < "u") {
    const o = new OffscreenCanvas(e, l);
    return { canvas: o, ctx: o.getContext("2d", { willReadFrequently: !0 }) };
  }
  const a = document.createElement("canvas");
  return ((a.width = e), (a.height = l), { canvas: a, ctx: a.getContext("2d", { willReadFrequently: !0 }) });
}
async function xn(e) {
  if (typeof OffscreenCanvas < "u" && e instanceof OffscreenCanvas) {
    const a = await e.convertToBlob({ type: "image/png" });
    return !a || a.size < 16 ? null : new Uint8Array(await a.arrayBuffer());
  }
  const l = await new Promise((a) => {
    try {
      e.toBlob((o) => a(o), "image/png");
    } catch {
      a(null);
    }
  });
  return !l || l.size < 16 ? null : new Uint8Array(await l.arrayBuffer());
}
function bn(e, l, a) {
  const o = e.getImageData(0, 0, l, a).data,
    c = 2,
    d = 2;
  let r = a,
    f = -1;
  for (let s = 0; s < a; s += d) {
    const i = s * l * 4;
    let M = !1;
    for (let K = 0; K < l; K += c)
      if (o[i + K * 4 + 3] > 2) {
        M = !0;
        break;
      }
    M && (s < r && (r = s), s + d > f && (f = s + d));
  }
  return f < 0 || r >= a ? null : { minY: Math.max(0, r - 12), maxY: Math.min(a, f + 12) };
}
function yn(e, l, a) {
  const o = e.getImageData(0, 0, l, a).data,
    c = 2,
    d = 2;
  let r = l,
    f = -1,
    s = a,
    i = -1;
  for (let M = 0; M < a; M += d) {
    const K = M * l * 4;
    for (let B = 0; B < l; B += c)
      o[K + B * 4 + 3] > 2 && (B < r && (r = B), B + c > f && (f = B + c), M < s && (s = M), M + d > i && (i = M + d));
  }
  return f < 0 || i < 0 || r >= l || s >= a ? null : { minX: r, maxX: f, minY: s, maxY: i };
}
function rr(e) {
  let l = 4;
  for (const d of e) l += 4 + d.byteLength;
  const a = new Uint8Array(l),
    o = new DataView(a.buffer);
  o.setUint32(0, e.length, !0);
  let c = 4;
  for (const d of e) (o.setUint32(c, d.byteLength, !0), (c += 4), a.set(d, c), (c += d.byteLength));
  return a;
}
function sr(e, l, a, o, c, d, r, f) {
  return JSON.stringify({
    v: 6,
    base: Ta(e, l, a, c, d, r, f),
    fps: o,
    dur: Number(e.duration || 0).toFixed(3),
    ai: e.textAnimationIn || "none",
    aid: e.textAnimationInDuration ?? 0,
    ao: e.textAnimationOut || "none",
    aod: e.textAnimationOutDuration ?? 0,
    al: e.textAnimationLoop || "none",
    als: e.textAnimationLoopSpeed ?? 0,
    kf: Array.isArray(e.keyframes) && e.keyframes.length > 1 ? e.keyframes : null,
    wcm: (e.isCaption && e.wordCountMode) || 0,
    words: Array.isArray(e.words) ? e.words : null,
  });
}
function Ta(e, l, a, o, c, d, r) {
  const f = Array.isArray(e.keyframes) && e.keyframes.length === 1 ? e.keyframes[0] : void 0;
  return JSON.stringify({
    v: 3,
    w: l,
    h: a,
    bx: o,
    by: c,
    bw: d,
    bh: r,
    txt: ka(e),
    ff: e.fontFamily || "",
    fs: (f == null ? void 0 : f.fontSize) ?? e.fontSize ?? 13,
    fb: e.fontBold,
    fi: e.fontItalic,
    fu: e.fontUnderline,
    tc: e.textCase || "",
    col: e.textColor || "",
    rng: e.textFormatRanges || null,
    ls: e.letterSpacing || 0,
    lh: e.lineHeight || 0,
    ta: e.textAlign || "center",
    ww: e.textWrapWidth || 0,
    st: e.strokeEnabled
      ? `${e.strokeColor || ""}:${(f == null ? void 0 : f.strokeThickness) ?? e.strokeThickness ?? 50}`
      : 0,
    sh: e.shadowEnabled
      ? `${e.shadowColor || ""}:${(f == null ? void 0 : f.shadowOpacity) ?? e.shadowOpacity}:${(f == null ? void 0 : f.shadowBlur) ?? e.shadowBlur}:${(f == null ? void 0 : f.shadowDistance) ?? e.shadowDistance}:${(f == null ? void 0 : f.shadowAngle) ?? e.shadowAngle}`
      : 0,
    gl: e.glowEnabled
      ? `${e.glowColor || ""}:${e.glowType || ""}:${(f == null ? void 0 : f.glowIntensity) ?? e.glowIntensity}:${(f == null ? void 0 : f.glowRange) ?? e.glowRange}:${(f == null ? void 0 : f.glowOffsetX) ?? e.glowOffsetX}:${(f == null ? void 0 : f.glowOffsetY) ?? e.glowOffsetY}`
      : 0,
    bg: e.backgroundEnabled
      ? `${e.backgroundColor || ""}:${e.backgroundOpacity}:${e.backgroundHeight}:${e.backgroundRoundness}`
      : 0,
    cb: e.coverBoxEnabled
      ? `${e.coverBoxType || ""}:${e.coverBoxColor || ""}:${e.coverBoxOpacity}:${e.coverBoxWidth}:${e.coverBoxHeight}:${e.coverBoxRoundness}:${e.coverBoxOffsetY}`
      : 0,
    te: e.textEffectId || "",
    ct: e.captionTemplate || "",
    cap: !!e.isCaption,
    px: (f == null ? void 0 : f.positionX) ?? e.positionX ?? 0,
    py: (f == null ? void 0 : f.positionY) ?? e.positionY,
    sc: (f == null ? void 0 : f.scale) ?? e.scale ?? 100,
    rot: (f == null ? void 0 : f.rotate) ?? e.rotate ?? 0,
    op: (f == null ? void 0 : f.opacity) ?? e.opacity ?? 100,
  });
}
function ir(e) {
  const l = new TextEncoder(),
    a = e.map((f) => l.encode(f.cacheKey));
  let o = 4;
  for (let f = 0; f < e.length; f++) o += 2 + a[f].byteLength + 4 + e[f].bytes.byteLength;
  const c = new Uint8Array(o),
    d = new DataView(c.buffer);
  d.setUint32(0, e.length, !0);
  let r = 4;
  for (let f = 0; f < e.length; f++) {
    const s = a[f],
      i = e[f].bytes;
    (d.setUint16(r, s.byteLength, !0),
      (r += 2),
      c.set(s, r),
      (r += s.byteLength),
      d.setUint32(r, i.byteLength, !0),
      (r += 4),
      c.set(i, r),
      (r += i.byteLength));
  }
  return c;
}
function gn(e, l, a) {
  const o = Number(e.trackIndex) || 1,
    c = Number(e.timelineStart) || 0,
    d = c + (Number(e.duration) || 0);
  return (l || []).some((r) => {
    if (!r || r.type === "sticker" || (r.type !== "video" && r.type !== "image" && r.type !== "compound")) return !1;
    const f = Number(r.trackIndex) || 1;
    if (f <= o || a[f] || r.disabled || (Number(r.duration) || 0) <= 0) return !1;
    const s = r.mask;
    if (
      (s && s.type && s.type !== "none") ||
      (r.maskEnabled !== !1 &&
        Array.isArray(r.masks) &&
        r.masks.some((K) => K && K.enabled !== !1 && K.type !== "none"))
    )
      return !1;
    const i = Number(r.timelineStart) || 0,
      M = i + (Number(r.duration) || 0);
    return i <= c + 0.05 && M >= d - 0.05;
  });
}
async function cr(e) {
  const { overlayClips: l, hiddenTracks: a = {}, width: o, height: c, fps: d = 30, signal: r, onProgressFrac: f } = e,
    s = Math.max(2, Math.floor(o / 2) * 2),
    i = Math.max(2, Math.floor(c / 2) * 2),
    M = Math.max(1, Math.min(60, Math.round(Number(d) || 30))),
    K = () =>
      new Promise((m) => {
        typeof requestAnimationFrame == "function" ? requestAnimationFrame(() => m()) : setTimeout(m, 0);
      }),
    B = (l || []).filter((m) => !a[m.trackIndex] && jn(m)),
    q = (l || []).filter((m) => !a[m.trackIndex] && or(m));
  if (B.length === 0 && q.length === 0) return { textPngOverlays: [], handledClipIds: [] };
  const A = [],
    y = [];
  for (const m of B) gn(m, l, a) ? A.push(m.id) : y.push(m);
  const pe = [];
  for (const m of q) gn(m, l, a) ? A.push(m.id) : pe.push(m);
  const W = pe.reduce((m, S) => m + Math.max(0.04, Number(S.duration) || 0), 0),
    re = W > 0 && W <= 120 ? pe : [];
  if (y.length === 0 && re.length === 0) return { textPngOverlays: [], handledClipIds: A };
  const Z = new so();
  if ((await Z.preloadFonts([...y, ...re]), r != null && r.aborted)) return { textPngOverlays: [], handledClipIds: [] };
  const O = _t(s, i);
  if (!O.ctx) return { textPngOverlays: [], handledClipIds: [] };
  const de = (l || []).filter(
      (m) =>
        !a[m.trackIndex] &&
        !m.disabled &&
        (Number(m.duration) || 0) > 0 &&
        (m.type === "video" || m.type === "image" || m.type === "compound"),
    ),
    be = de.some((m) => {
      const S = Array.isArray(m.keyframes) && m.keyframes.length > 0;
      return m.type === "video" || (m.type === "image" && !S);
    })
      ? Math.min(
          ...de
            .filter(
              (m) =>
                m.type === "video" || (m.type === "image" && !(Array.isArray(m.keyframes) && m.keyframes.length > 0)),
            )
            .map((m) => Number(m.trackIndex) || 1),
        )
      : 1,
    se = new Set();
  for (const m of l || []) {
    if (a[m.trackIndex] || m.disabled || (Number(m.duration) || 0) <= 0) continue;
    const S = Number(m.trackIndex) || 1;
    (m.type === "sticker" ||
      m.type === "effect" ||
      ((m.type === "video" || m.type === "image" || m.type === "compound") &&
        (S > be || (m.type === "image" && Array.isArray(m.keyframes) && m.keyframes.length > 0)))) &&
      se.add(S);
  }
  const _ = Array.from(se).sort((m, S) => m - S),
    R = 0.25,
    Me = Math.max(64, Math.round(s * R)),
    Ce = Math.max(64, Math.round(i * R)),
    w = _t(Me, Ce),
    g = Me / s,
    j = Ce / i,
    L = new Map();
  let F = typeof performance < "u" ? performance.now() : 0;
  for (let m = 0; m < y.length; m++) {
    const S = y[m];
    if (r != null && r.aborted) break;
    const z = S.timelineStart + Math.max(0.01, (S.duration || 0.1) * 0.5);
    let P = null;
    if (w.ctx) {
      (w.ctx.clearRect(0, 0, Me, Ce),
        w.ctx.save(),
        w.ctx.scale(g, j),
        Z.drawTextClip(w.ctx, S, z, s, i),
        w.ctx.restore());
      const ie = bn(w.ctx, Me, Ce);
      ie && (P = { minY: Math.max(0, Math.floor(ie.minY / j) - 16), maxY: Math.min(i, Math.ceil(ie.maxY / j) + 16) });
    } else (O.ctx.clearRect(0, 0, s, i), Z.drawTextClip(O.ctx, S, z, s, i), (P = bn(O.ctx, s, i)));
    if (P) {
      const ie = Number(S.trackIndex) || 1,
        k = _.filter((X) => X < ie).length,
        H = L.get(k) || [];
      (H.push({ clip: S, trackIndex: ie, minY: P.minY, maxY: P.maxY }), L.set(k, H));
    }
    typeof performance < "u" &&
      performance.now() - F >= 12 &&
      (f && y.length > 0 && f(Math.min(0.45, ((m + 1) / y.length) * 0.45)), await K(), (F = performance.now()));
  }
  if ((f && y.length > 0 && f(0.45), r != null && r.aborted))
    return (Z.dispose(), { textPngOverlays: [], handledClipIds: [] });
  const Y = Math.max(120, Math.round(i * 0.42)),
    C = [],
    Q = async (m) => {
      const S = new Map();
      for (const z of m) {
        const P = S.get(z.trackIndex) || [];
        (P.push(z), S.set(z.trackIndex, P));
      }
      for (const [z, P] of S.entries()) {
        P.sort((k, H) => k.minY - H.minY);
        const ie = [];
        for (const k of P) {
          let H = !1;
          for (const X of ie) {
            const $ = Math.min(X.minY, k.minY),
              u = Math.max(X.maxY, k.maxY);
            if (u - $ <= Y) {
              ((X.minY = $), (X.maxY = u), X.items.push(k), (H = !0));
              break;
            }
          }
          H || ie.push({ minY: k.minY, maxY: k.maxY, items: [k] });
        }
        for (const k of ie) {
          const X = s,
            $ = Math.max(0, Math.floor(k.minY / 2) * 2),
            u = Math.min(i, Math.ceil(k.maxY / 2) * 2),
            V = Math.max(2, Math.min(i - $, u - $));
          for (const J of k.items) {
            const me = Ta(J.clip, s, i, 0, $, X, V),
              G = await Ma(me),
              D = Math.max(0, Number(J.clip.timelineStart) || 0),
              ce = Math.max(D + 0.04, D + (Number(J.clip.duration) || 0.04));
            C.push({
              clips: [J.clip],
              trackIndex: z,
              start: D,
              end: ce,
              bandX: 0,
              bandY: $,
              bandW: X,
              bandH: V,
              cacheKey: G,
            });
          }
        }
      }
    };
  for (const m of L.values()) {
    const S = m.map((D) => {
      const ce = Math.max(0, Number(D.clip.timelineStart) || 0),
        Ie = Math.max(ce + 0.04, ce + (Number(D.clip.duration) || 0.04));
      return { ...D, start: Math.round(ce * 1e3) / 1e3, end: Math.round(Ie * 1e3) / 1e3 };
    });
    let z = !1;
    for (let D = 0; D < S.length && !z; D++)
      for (let ce = D + 1; ce < S.length; ce++)
        if (S[D].start < S[ce].end - 0.004 && S[ce].start < S[D].end - 0.004) {
          z = !0;
          break;
        }
    if (!z) {
      await Q(m);
      continue;
    }
    const P = new Set();
    let ie = i,
      k = 0,
      H = 1;
    for (const D of S)
      (P.add(D.start),
        P.add(D.end),
        D.minY < ie && (ie = D.minY),
        D.maxY > k && (k = D.maxY),
        D.trackIndex > H && (H = D.trackIndex));
    const X = Array.from(P).sort((D, ce) => D - ce),
      $ = [];
    for (let D = 0; D < X.length - 1; D++) {
      const ce = X[D],
        Ie = X[D + 1];
      if (Ie - ce < 0.005) continue;
      const We = S.filter((Te) => Te.start <= ce + 0.001 && Te.end >= Ie - 0.001).sort(
        (Te, ze) =>
          Te.trackIndex - ze.trackIndex ||
          (Number(Te.clip.timelineStart) || 0) - (Number(ze.clip.timelineStart) || 0) ||
          String(Te.clip.id).localeCompare(String(ze.clip.id)),
      );
      We.length > 0 && $.push({ start: ce, end: Ie, active: We });
    }
    if ($.length === 0 || $.length > 1200) {
      await Q(m);
      continue;
    }
    const u = 0,
      V = s,
      J = Math.max(0, Math.floor(ie / 2) * 2),
      me = Math.min(i, Math.ceil(k / 2) * 2),
      G = Math.max(2, Math.min(i - J, me - J));
    for (const D of $) {
      const ce = D.active.map((Te) => Te.clip),
        Ie = JSON.stringify({
          v: 2,
          w: s,
          h: i,
          bx: u,
          by: J,
          bw: V,
          bh: G,
          clips: ce.map((Te) => Ta(Te, s, i, u, J, V, G)),
        }),
        We = await Ma(Ie);
      C.push({
        clips: ce,
        clipIds: ce.map((Te) => Te.id),
        trackIndex: H,
        start: D.start,
        end: D.end,
        bandX: u,
        bandY: J,
        bandW: V,
        bandH: G,
        cacheKey: We,
      });
    }
  }
  if (C.length === 0 && re.length === 0) return (Z.dispose(), { textPngOverlays: [], handledClipIds: A });
  const v = Array.from(new Set(C.map((m) => m.cacheKey))),
    ee = new Map();
  if (v.length > 0)
    try {
      const m = await fetch("/api/export/text-overlay-cache-check-batch", {
        method: "POST",
        signal: r,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keys: v }),
      });
      if (m.ok) {
        const S = await m.json();
        if (S != null && S.hits && typeof S.hits == "object")
          for (const [z, P] of Object.entries(S.hits)) typeof P == "string" && P.length > 0 && ee.set(z, P);
      }
    } catch {}
  const te = new Map();
  for (const m of C) !ee.has(m.cacheKey) && !te.has(m.cacheKey) && te.set(m.cacheKey, m);
  if (te.size > 0 && !(r != null && r.aborted)) {
    const m = new Map(),
      S = [];
    let z = 0;
    const P = async () => {
      if (S.length === 0) return;
      const X = ir(S);
      ((S.length = 0), (z = 0));
      try {
        const $ = await fetch("/api/export/text-overlay-upload-batch", {
          method: "POST",
          signal: r,
          headers: { "Content-Type": "application/octet-stream" },
          body: X.buffer.slice(X.byteOffset, X.byteOffset + X.byteLength),
        });
        if ($.ok) {
          const u = await $.json();
          if (u != null && u.paths && typeof u.paths == "object")
            for (const [V, J] of Object.entries(u.paths)) typeof J == "string" && J.length > 0 && ee.set(V, J);
        }
      } catch ($) {
        (r != null && r.aborted) ||
          console.warn("[Export Text Overlay] Batch upload failed, missing clips will fall back to ASS:", $);
      }
    };
    let ie = 0;
    const k = te.size;
    let H = typeof performance < "u" ? performance.now() : 0;
    for (const [X, $] of te.entries()) {
      if (r != null && r.aborted) break;
      O.ctx.clearRect(0, 0, s, i);
      for (const me of $.clips) {
        const G = me.timelineStart + Math.max(0.01, (me.duration || 0.1) * 0.5);
        Z.drawTextClip(O.ctx, me, G, s, i);
      }
      const u = `${$.bandW}x${$.bandH}`;
      let V = m.get(u);
      if ((V || ((V = _t($.bandW, $.bandH)), m.set(u, V)), !V.ctx)) continue;
      (V.ctx.clearRect(0, 0, $.bandW, $.bandH),
        V.ctx.drawImage(O.canvas, $.bandX, $.bandY, $.bandW, $.bandH, 0, 0, $.bandW, $.bandH));
      const J = await xn(V.canvas);
      J &&
        (S.push({ cacheKey: X, bytes: J }),
        (z += J.byteLength + 64),
        (ie += 1),
        (z >= 35 * 1024 * 1024 || S.length >= 250) && (await P()),
        typeof performance < "u" &&
          performance.now() - H >= 16 &&
          (f && k > 0 && f(0.45 + Math.min(0.5, (ie / k) * 0.5)), await K(), (H = performance.now())));
    }
    await P();
  }
  const ue = [],
    ne = new Map(),
    fe = new Map();
  for (const m of C) {
    const S = m.clipIds && m.clipIds.length > 0 ? m.clipIds : [m.clips[0].id];
    for (const P of S) ne.set(P, (ne.get(P) || 0) + 1);
    const z = ee.get(m.cacheKey);
    if (z) {
      for (const P of S) fe.set(P, (fe.get(P) || 0) + 1);
      ue.push({
        clipId: m.clips[0].id,
        ...(m.clipIds ? { clipIds: m.clipIds } : {}),
        path: z,
        start: m.start,
        end: m.end,
        trackIndex: m.trackIndex,
        bandX: m.bandX,
        bandY: m.bandY,
        bandW: m.bandW,
        bandH: m.bandH,
      });
    }
  }
  const E = new Set(A);
  for (const [m, S] of ne.entries()) S > 0 && fe.get(m) === S && E.add(m);
  if (re.length > 0 && !(r != null && r.aborted)) {
    const S = Math.max(64, Math.round(s * 0.25)),
      z = Math.max(64, Math.round(i * 0.25)),
      P = _t(S, z),
      ie = new Map();
    for (const k of re) {
      if (r != null && r.aborted) break;
      const H = Math.max(0, Number(k.timelineStart) || 0),
        X = Math.max(0.04, Number(k.duration) || 0.04),
        $ = H + X,
        u = new Set([0, X * 0.5, Math.max(0, X - 0.001)]),
        V = k.textAnimationIn && k.textAnimationIn !== "none" ? ea(k.textAnimationIn) : void 0,
        J = k.textAnimationOut && k.textAnimationOut !== "none" ? ea(k.textAnimationOut) : void 0,
        me = !!(k.textAnimationLoop && k.textAnimationLoop !== "none"),
        G = Array.isArray(k.keyframes) && k.keyframes.length > 1,
        D = k.captionTemplate || "",
        ce = D && D !== "none" ? Na.find((ke) => ke.id === D) : void 0,
        Ie =
          typeof (ce == null ? void 0 : ce.wordCount) == "number"
            ? ce.wordCount
            : D.startsWith("single_word_")
              ? 1
              : (k.isCaption && k.wordCountMode) || 0,
        We = (ce == null ? void 0 : ce.effect) === "typewriter" || D === "full_typewriter",
        Te = !!(D && D !== "none");
      if (V) {
        const ke = Math.min(X, Math.max(0.1, k.textAnimationInDuration ?? V.defaultDuration ?? 0.7));
        for (const ae of [0.1, 0.35, 0.65, 0.9]) u.add(Math.min(X - 0.001, Math.max(0, ke * ae)));
      }
      if (J) {
        const ke = V ? Math.min(X, Math.max(0.1, k.textAnimationInDuration ?? V.defaultDuration ?? 0.7)) : 0,
          ae = Math.min(Math.max(0, X - ke), Math.max(0.1, k.textAnimationOutDuration ?? J.defaultDuration ?? 0.7)),
          Fe = Math.max(0, X - ae);
        for (const ct of [0.15, 0.45, 0.75, 0.93]) u.add(Math.min(X - 0.001, Math.max(0, Fe + ae * ct)));
      }
      if (me || G || Ie > 0 || We || Te)
        for (const ke of [0.05, 0.18, 0.34, 0.5, 0.66, 0.82, 0.95]) u.add(Math.min(X - 0.001, Math.max(0, X * ke)));
      let ze = s,
        Ke = -1,
        ve = i,
        qe = -1;
      const Ve = P.ctx,
        Be = S / s,
        mt = z / i;
      for (const ke of u)
        if (Ve) {
          (Ve.clearRect(0, 0, S, z), Ve.save(), Ve.scale(Be, mt), Z.drawTextClip(Ve, k, H + ke, s, i), Ve.restore());
          const ae = yn(Ve, S, z);
          if (ae) {
            const Fe = Math.floor(ae.minX / Be),
              ct = Math.ceil(ae.maxX / Be),
              Je = Math.floor(ae.minY / mt),
              vt = Math.ceil(ae.maxY / mt);
            (Fe < ze && (ze = Fe), ct > Ke && (Ke = ct), Je < ve && (ve = Je), vt > qe && (qe = vt));
          }
        } else {
          (O.ctx.clearRect(0, 0, s, i), Z.drawTextClip(O.ctx, k, H + ke, s, i));
          const ae = yn(O.ctx, s, i);
          ae &&
            (ae.minX < ze && (ze = ae.minX),
            ae.maxX > Ke && (Ke = ae.maxX),
            ae.minY < ve && (ve = ae.minY),
            ae.maxY > qe && (qe = ae.maxY));
        }
      if (Ke < 0 || qe < 0) continue;
      const Qe = 28,
        ht = Math.max(0, Math.floor((ze - Qe) / 2) * 2),
        et = Math.max(0, Math.floor((ve - Qe) / 2) * 2),
        At = Math.min(s, Math.ceil((Ke + Qe) / 2) * 2),
        Et = Math.min(i, Math.ceil((qe + Qe) / 2) * 2),
        Pe = Math.max(2, Math.min(s - ht, At - ht)),
        Xe = Math.max(2, Math.min(i - et, Et - et)),
        De = sr(k, s, i, M, ht, et, Pe, Xe),
        pt = await Ma(De);
      let xe = null;
      try {
        const ke = await fetch("/api/export/text-anim-cache-check", {
          method: "POST",
          signal: r,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cacheKey: pt }),
        });
        if (ke.ok) {
          const ae = await ke.json();
          ae != null && ae.hit && typeof ae.path == "string" && ae.path.length > 0 && (xe = ae.path);
        }
      } catch {}
      if (!xe && !(r != null && r.aborted)) {
        const ke = `${Pe}x${Xe}`;
        let ae = ie.get(ke);
        if ((ae || ((ae = [_t(Pe, Xe), _t(Pe, Xe)].filter((Fe) => !!Fe.ctx)), ie.set(ke, ae)), ae.length > 0)) {
          const Fe = Math.max(1, Math.ceil(X * M)),
            ct = !me && !G && Ie === 0 && !We && !Te,
            Je = Pe * Xe * 4,
            vt = Je * Fe;
          if (vt <= 80 * 1024 * 1024) {
            const _e = ae[0].ctx,
              tt = new Uint8Array(vt);
            let lt = null;
            for (let Ae = 0; Ae < Fe && !(r != null && r.aborted); Ae++) {
              const $e = Math.min(X - 0.001, Ae / M),
                xt = ct && !tn(k, $e, ea);
              if (xt && lt) {
                tt.set(lt, Ae * Je);
                continue;
              }
              (_e.clearRect(0, 0, Pe, Xe),
                _e.save(),
                _e.translate(-ht, -et),
                Z.drawTextClip(_e, k, H + $e, s, i),
                _e.restore());
              const Mt = _e.getImageData(0, 0, Pe, Xe).data;
              (tt.set(Mt, Ae * Je),
                xt && !lt && (lt = tt.subarray(Ae * Je, (Ae + 1) * Je)),
                (Ae & 15) === 15 && (await new Promise((he) => setTimeout(he, 0))));
            }
            if (!(r != null && r.aborted))
              try {
                const Ae = await fetch("/api/export/text-anim-upload", {
                  method: "POST",
                  signal: r,
                  headers: {
                    "Content-Type": "application/octet-stream",
                    "x-cache-key": pt,
                    "x-format": "raw-rgba",
                    "x-fps": String(M),
                    "x-width": String(Pe),
                    "x-height": String(Xe),
                    "x-frame-count": String(Fe),
                  },
                  body: tt.buffer,
                });
                if (Ae.ok) {
                  const $e = await Ae.json();
                  typeof ($e == null ? void 0 : $e.path) == "string" && $e.path.length > 0 && (xe = $e.path);
                }
              } catch (Ae) {
                (r != null && r.aborted) ||
                  console.warn("[Export Animated Text] Raw RGBA upload failed, falling back to ASS:", Ae);
              }
          } else {
            const _e = new Array(Fe).fill(null);
            let tt = null;
            const lt = (he, He) => {
                const Ue = he.ctx;
                return (
                  Ue.clearRect(0, 0, Pe, Xe),
                  Ue.save(),
                  Ue.translate(-ht, -et),
                  Z.drawTextClip(Ue, k, He, s, i),
                  Ue.restore(),
                  xn(he.canvas)
                );
              },
              Ae = [];
            let $e = -1;
            for (let he = 0; he < Fe; he++) {
              const He = Math.min(X - 0.001, he / M);
              ct && !tn(k, He, ea) ? $e === -1 && ($e = he) : Ae.push(he);
            }
            if ($e !== -1 && !(r != null && r.aborted)) {
              const he = H + Math.min(X - 0.001, $e / M);
              tt = await lt(ae[0], he);
            }
            const xt = ae.length;
            for (let he = 0; he < Ae.length && !(r != null && r.aborted); he += xt) {
              const He = Ae.slice(he, he + xt),
                Ue = await Promise.all(
                  He.map((dt, It) => {
                    const Bt = H + Math.min(X - 0.001, dt / M);
                    return lt(ae[It], Bt);
                  }),
                );
              for (let dt = 0; dt < He.length; dt++) _e[He[dt]] = Ue[dt];
            }
            if (tt) for (let he = 0; he < Fe; he++) _e[he] || (_e[he] = tt);
            const Mt = _e.filter((he) => !!he);
            if (Mt.length > 0 && !(r != null && r.aborted))
              try {
                const he = rr(Mt),
                  He = await fetch("/api/export/text-anim-upload", {
                    method: "POST",
                    signal: r,
                    headers: {
                      "Content-Type": "application/octet-stream",
                      "x-cache-key": pt,
                      "x-format": "png",
                      "x-fps": String(M),
                      "x-width": String(Pe),
                      "x-height": String(Xe),
                      "x-frame-count": String(Mt.length),
                    },
                    body: he.buffer.slice(he.byteOffset, he.byteOffset + he.byteLength),
                  });
                if (He.ok) {
                  const Ue = await He.json();
                  typeof (Ue == null ? void 0 : Ue.path) == "string" && Ue.path.length > 0 && (xe = Ue.path);
                }
              } catch (he) {
                (r != null && r.aborted) ||
                  console.warn("[Export Animated Text] Upload failed, falling back to ASS:", he);
              }
          }
        }
      }
      xe &&
        (ue.push({
          clipId: k.id,
          path: xe,
          start: H,
          end: $,
          trackIndex: Number(k.trackIndex) || 1,
          bandX: ht,
          bandY: et,
          bandW: Pe,
          bandH: Xe,
          isAnimatedMov: !0,
        }),
        E.add(k.id));
    }
  }
  return (Z.dispose(), { textPngOverlays: ue, handledClipIds: Array.from(E) });
}
const lr = Ze.memo(
    ({ pctTextRef: e }) =>
      n.jsx("span", { ref: e, className: "text-cyan-300 font-bold shrink-0 tabular-nums", children: "0%" }),
    () => !0,
  ),
  dr = Ze.memo(
    ({ barFillRef: e }) =>
      n.jsx("div", {
        className: "w-full bg-[#121214] rounded-full h-2 overflow-hidden",
        children: n.jsx("div", {
          ref: e,
          className:
            "w-full origin-left will-change-transform bg-gradient-to-r from-[#00c8ff] via-[#00e5ff] to-[#00b0ff] h-full rounded-full shadow-[0_0_10px_rgba(0,200,255,0.6)]",
          style: { transform: "scaleX(0)" },
        }),
      }),
    () => !0,
  ),
  ur = ({ stageLabel: e, pctTextRef: l, barFillRef: a }) =>
    n.jsxs("div", {
      className: "w-full space-y-1 pt-1 animate-in fade-in duration-150",
      children: [
        n.jsxs("div", {
          className: "flex items-center justify-between text-xs gap-2",
          children: [
            n.jsx("span", { className: "text-slate-400 truncate", children: e }),
            n.jsx(lr, { pctTextRef: l }),
          ],
        }),
        n.jsx(dr, { barFillRef: a }),
      ],
    }),
  vr = ({
    isOpen: e,
    onClose: l,
    overlayClips: a,
    projectMediaAssets: o,
    segments: c,
    videos: d,
    hiddenTracks: r,
    mutedTracks: f = {},
    previewAsset: s,
    exportOptions: i,
    detectedVideoRatio: M,
    setDetectedVideoRatio: K,
    totalTimelineDuration: B,
    exportVideoConfig: q,
    currentProjectId: A,
    currentProjectName: y,
    setExportVideoConfig: pe,
    isExporting: W,
    setIsExporting: re,
    exportProgress: Z,
    setExportProgress: O,
    isZipDownloading: de,
    setIsZipDownloading: I,
    isZipExportSectionOpen: be,
    setIsZipExportSectionOpen: se,
    isVideoExportSectionOpen: _,
    setIsVideoExportSectionOpen: R,
    isAudioExportSectionOpen: Me,
    setIsAudioExportSectionOpen: Ce,
    activeExportDropdown: w,
    setActiveExportDropdown: g,
    exportAbortControllerRef: j,
    exportIntervalRef: L,
    folderInputRef: F,
    setStatusMessage: Y,
    setErrorMessage: C,
    videoFilter: Q,
  }) => {
    var Da;
    const { t: v, language: ee } = io(),
      { timelines: te, activeTimeline: ue, activeTimelineId: ne } = co(),
      fe = A && te.length > 1 && ne ? `${A}::${ne}` : A || void 0,
      [E, m] = le.useState(null),
      [S, z] = le.useState(_),
      [P, ie] = le.useState(Me),
      [k, H] = le.useState(!1),
      [X, $] = le.useState(be),
      [u, V] = le.useState(q),
      J = le.useRef(null),
      me = le.useRef(0);
    (le.useEffect(() => {
      q !== J.current && V(q);
    }, [q]),
      le.useEffect(() => {
        e || m(null);
      }, [e]));
    const G = Ze.useCallback(
        (t) => {
          V((h) => {
            const p = typeof t == "function" ? t(h) : t;
            return (
              (J.current = p),
              Ze.startTransition(() => {
                pe(p);
              }),
              p
            );
          });
        },
        [pe],
      ),
      D = Ze.useCallback(
        (t) => {
          z((h) => {
            const p = typeof t == "function" ? t(h) : t;
            return (Ze.startTransition(() => R(p)), p);
          });
        },
        [R],
      ),
      ce = Ze.useCallback(
        (t) => {
          ie((h) => {
            const p = typeof t == "function" ? t(h) : t;
            return (Ze.startTransition(() => Ce(p)), p);
          });
        },
        [Ce],
      ),
      Ie = Ze.useCallback(
        (t) => {
          $((h) => {
            const p = typeof t == "function" ? t(h) : t;
            return (Ze.startTransition(() => se(p)), p);
          });
        },
        [se],
      ),
      We = le.useRef(null),
      Te = le.useRef(null),
      ze = le.useRef(null),
      Ke = le.useRef(null),
      ve = le.useRef(null),
      qe = le.useRef(null),
      Ve = le.useRef(null),
      Be = le.useRef(0),
      mt = le.useRef(0),
      Qe = le.useRef(-1),
      [ht, et] = le.useState(""),
      [At, Et] = le.useState(null),
      [Pe, Xe] = le.useState(() => an(fe));
    (le.useEffect(() => {
      if (!e || !u.exportVideo || !fe) return;
      let t = !1;
      const h = an(fe);
      Xe(h || null);
      let p = 0,
        b = 0,
        N = null;
      return (
        (p = requestAnimationFrame(() => {
          b = requestAnimationFrame(() => {
            t ||
              (N = setTimeout(
                () => {
                  t ||
                    lo({
                      projectId: fe,
                      overlayClips: a || [],
                      segments: c || [],
                      mediaAssets: o || [],
                      hiddenTracks: r || {},
                      exportOptions: i,
                      detectedVideoRatio: M,
                      isProxyEnabled: !!(i != null && i.isProxyEnabled),
                      maxSide: 540,
                      force: !0,
                    })
                      .then((U) => {
                        !t && U && Xe(U);
                      })
                      .catch(() => {});
                },
                h ? 160 : 40,
              ));
          });
        })),
        () => {
          ((t = !0), p && cancelAnimationFrame(p), b && cancelAnimationFrame(b), N && clearTimeout(N));
        }
      );
    }, [e, u.exportVideo, fe, a, c, o, r, i, M]),
      le.useEffect(() => {
        if (!W) {
          ((Be.current = 0), (mt.current = 0), (Qe.current = -1));
          return;
        }
        const t = Math.max(0, Math.min(100, Number(Z) || 0));
        t >= 100 ? (Be.current = 100) : (Be.current = Math.max(Be.current, t));
      }, [Z, W]),
      le.useEffect(() => {
        if (!W) return;
        ((mt.current = 0), (Qe.current = -1));
        let t = 0,
          h = performance.now();
        const p = (N) => {
          const U = Math.max(0, Math.min(100, N));
          qe.current && (qe.current.style.transform = `scaleX(${(U / 100).toFixed(5)})`);
          const T = Math.max(Qe.current, Math.min(100, Math.round(U)));
          Ve.current && T !== Qe.current && ((Qe.current = T), (Ve.current.textContent = `${T}%`));
        };
        p(Math.min(1, Be.current));
        const b = (N) => {
          const U = Math.min(0.05, Math.max(0.001, (N - h) / 1e3));
          h = N;
          const T = Math.min(100, Math.max(0, Be.current));
          let ye = mt.current;
          if (T > ye) {
            const Ee = T >= 100 ? 20 : 12,
              gt = 1 - Math.exp(-U * Ee),
              ge = (T - ye) * gt;
            ((ye = ye + ge), T - ye < 0.15 && (ye = T));
          }
          ((mt.current = ye), p(ye), (t = requestAnimationFrame(b)));
        };
        return (
          (t = requestAnimationFrame(b)),
          () => {
            t && cancelAnimationFrame(t);
          }
        );
      }, [W]),
      le.useEffect(
        () => () => {
          ve.current && (clearInterval(ve.current), (ve.current = null));
        },
        [],
      ),
      le.useEffect(() => {
        if (!e) return;
        const t = (h) => {
          h.key === "Escape" && (h.stopPropagation(), E ? m(null) : W || l());
        };
        return (window.addEventListener("keydown", t, !0), () => window.removeEventListener("keydown", t, !0));
      }, [e, E, W, l, m]));
    const De = (t) => {
        if (!t) return "";
        const h = t.replace(/\\/g, "/"),
          p = h.lastIndexOf("/");
        return p > 0 ? h.substring(0, p) : h;
      },
      pt =
        i.aspectRatio && i.aspectRatio !== "Original"
          ? i.aspectRatio.replace(":", "/")
          : M
            ? M.replace(/\s+/g, "")
            : i.orientation === "vertical"
              ? "9/16"
              : "16/9";
    let xe = 16 / 9;
    if (pt.includes("/")) {
      const [t, h] = pt.split("/"),
        p = parseFloat(t),
        b = parseFloat(h);
      p > 0 && b > 0 && (xe = p / b);
    }
    Math.abs(xe - 9 / 16) / (9 / 16) < 0.02
      ? (xe = 9 / 16)
      : Math.abs(xe - 16 / 9) / (16 / 9) < 0.02
        ? (xe = 16 / 9)
        : Math.abs(xe - 4 / 3) / (4 / 3) < 0.02
          ? (xe = 4 / 3)
          : Math.abs(xe - 3 / 4) / (3 / 4) < 0.02
            ? (xe = 3 / 4)
            : Math.abs(xe - 1) < 0.02 && (xe = 1);
    const ke = xe > 1.05,
      ae = xe >= 0.95 && xe <= 1.05,
      Fe = ke ? 200 : ae ? 220 : 320,
      ct = Math.round(Fe * xe),
      [Je, vt] = le.useState({ width: ct, height: Fe });
    le.useLayoutEffect(() => {
      if (!e || Pe) return;
      const t = ze.current;
      if (!t) return;
      const h = () => {
        t.clientHeight > 10 &&
          t.clientWidth > 10 &&
          vt((b) =>
            b.width === t.clientWidth && b.height === t.clientHeight
              ? b
              : { width: t.clientWidth, height: t.clientHeight },
          );
      };
      h();
      const p = new ResizeObserver(h);
      return (p.observe(t), () => p.disconnect());
    }, [e, pt, Pe]);
    let _e = 0;
    const tt = (c || []).map((t) => {
        const h =
            t.matched_end !== void 0 && t.matched_start !== void 0
              ? t.matched_end - t.matched_start
              : t.target_duration || t.duration || 5,
          p = _e,
          b = _e + h;
        return ((_e = b), { ...t, timelineStart: p, timelineEnd: b, duration: h });
      }),
      lt = (a || []).filter(
        (t) =>
          (t.type === "video" || t.isCompound) &&
          !r[t.trackIndex] &&
          !t.disabled &&
          (t.url || t.originalUrl || t.proxyUrl),
      ),
      Ae = tt
        .filter((t) => t && (t.matched_video_url || t.url || t.matched_video_id))
        .map((t) => {
          const h = t.matched_video_url
              ? { url: t.matched_video_url }
              : d.find((U) => String(U.id) === String(t.matched_video_id)) ||
                o.find((U) => String(U.id) === String(t.matched_video_id)),
            p = (h == null ? void 0 : h.url) || t.matched_video_url || t.url || "",
            b = h == null ? void 0 : h.proxyUrl,
            N = h == null ? void 0 : h.proxyStatus;
          return {
            id: `seg_${t.visual_id || t.id}`,
            type: "video",
            url: p,
            originalUrl: p,
            proxyUrl: b,
            proxyStatus: N,
            timelineStart: t.timelineStart || 0,
            duration: t.duration || t.target_duration || 5,
            mediaOffset: t.matched_start || 0,
            trackIndex: 1,
            speed: t.speed || 1,
            assetId: t.matched_video_id,
          };
        }),
      $e = [...lt, ...Ae],
      xt = (a || []).filter(
        (t) =>
          (t.type === "image" || !t.type) && !r[t.trackIndex] && !t.disabled && (t.url || t.originalUrl || t.proxyUrl),
      ),
      Mt = $e
        .filter((t) => (t.timelineStart || 0) <= 0.05 && (t.timelineStart || 0) + (t.duration || 0) > 0.05)
        .sort((t, h) => (t.trackIndex || 1) - (h.trackIndex || 1))[0],
      he = xt
        .filter((t) => (t.timelineStart || 0) <= 0.05 && (t.timelineStart || 0) + (t.duration || 0) > 0.05)
        .sort((t, h) => (t.trackIndex || 1) - (h.trackIndex || 1))[0],
      He = [...$e].sort((t, h) => (t.timelineStart || 0) - (h.timelineStart || 0))[0],
      Ue = [...xt].sort((t, h) => (t.timelineStart || 0) - (h.timelineStart || 0))[0],
      dt = Mt || ($e.length === 0 ? he : null),
      It = He || Ue,
      Bt =
        dt ||
        It ||
        (o == null ? void 0 : o.find((t) => t.type === "video")) ||
        (o == null ? void 0 : o.find((t) => t.type === "image")),
      at = dt ? 0 : (It == null ? void 0 : It.timelineStart) || 0,
      x = (() => {
        const t = Bt;
        if (!t || !t.isCompound || !Array.isArray(t.childrenClips) || t.childrenClips.length === 0) return t;
        const h = (N) => {
            const U = [];
            for (const T of N)
              !T ||
                T.disabled ||
                (T.isCompound && Array.isArray(T.childrenClips) && T.childrenClips.length > 0
                  ? U.push(...h(T.childrenClips))
                  : (T.type === "video" || T.type === "image" || (!T.type && T.url)) &&
                    T.type !== "audio" &&
                    U.push(T));
            return U;
          },
          b = h(t.childrenClips).sort((N, U) => (N.timelineStart || 0) - (U.timelineStart || 0))[0];
        return b
          ? {
              ...b,
              timelineStart: t.timelineStart || 0,
              cropEnabled: t.cropEnabled ? t.cropEnabled : b.cropEnabled,
              cropRect: t.cropEnabled && t.cropRect ? t.cropRect : b.cropRect,
              mirror: t.mirror ?? b.mirror,
            }
          : t;
      })(),
      Cn = (x == null ? void 0 : x.timelineStart) || 0,
      Tn = (x == null ? void 0 : x.speed) || 1,
      bt = x ? Math.max(0, Math.max(0, at - Cn) * Tn + (x.mediaOffset || 0)) : 0,
      we = (o || []).find(
        (t) =>
          ((x == null ? void 0 : x.assetId) && (t.id === x.assetId || t.tempImportKey === x.assetId)) ||
          ((x == null ? void 0 : x.url) && (t.url === x.url || t.originalUrl === x.url || t.localUrl === x.url)) ||
          ((x == null ? void 0 : x.originalUrl) &&
            (t.url === x.originalUrl || t.originalUrl === x.originalUrl || t.localUrl === x.originalUrl)),
      ),
      Aa =
        (x == null ? void 0 : x.proxyStatus) === "ready" && x != null && x.proxyUrl
          ? x.proxyUrl
          : (we == null ? void 0 : we.proxyStatus) === "ready" && we != null && we.proxyUrl
            ? we.proxyUrl
            : (x == null ? void 0 : x.url) || (x == null ? void 0 : x.originalUrl),
      Ye = Aa || (s == null ? void 0 : s.url) || ((Da = d[0]) == null ? void 0 : Da.url) || "/catcut-logo.png",
      yt =
        (x == null ? void 0 : x.type) === "image"
          ? !1
          : Ye.endsWith(".mp4") ||
            Ye.endsWith(".webm") ||
            Ye.endsWith(".mov") ||
            Ye.includes("blob:") ||
            (x == null ? void 0 : x.type) === "video",
      Ea =
        we != null && we.canonicalPoster && !we.canonicalPoster.includes("/cache/filmstrips/")
          ? we.canonicalPoster
          : we != null && we.thumbnailUrl && !we.thumbnailUrl.includes("/cache/filmstrips/")
            ? we.thumbnailUrl
            : uo(Ye),
      St = yt
        ? fo(Ye, bt) || Ea || mo(Ye, bt, 0.5)
        : (x == null ? void 0 : x.type) === "image"
          ? Ea || Aa || x.url || x.originalUrl
          : null,
      Nn = (a || []).filter(
        (t) =>
          (t.type === "filter" || t.type === "effect") &&
          t.enabled !== !1 &&
          !r[t.trackIndex] &&
          !t.disabled &&
          at >= t.timelineStart &&
          at < t.timelineStart + t.duration,
      ),
      Ia = [],
      Ba = [];
    for (const t of Nn) {
      const h = ja(t.filterId || t.effectId || "");
      if (!h) continue;
      const p = t.filterParams || t.effectParams || h.defaultParams,
        b = h.getCssFilter(p);
      if ((b && Ia.push(b), h.getCssOverlay)) {
        const N = h.getCssOverlay(p);
        N && Ba.push(n.jsx("div", { ...N }, t.id));
      }
    }
    const Se = x ? Ut(x, at) : null,
      Wt = (x == null ? void 0 : x.adjustEnabled) !== !1 && Se ? Mn(Se) : "",
      kn = [Wt, ...Ia].filter(Boolean).join(" "),
      na = (x == null ? void 0 : x.canvasType) || (x != null && x.canvasBlurLevel ? "Blur" : "None"),
      Pa = (x == null ? void 0 : x.canvasEnabled) !== !1 && na !== "None",
      $a = Pa && (na === "Blur" || !!(x != null && x.canvasBlurLevel)),
      Ra = Pa && na === "Color" && !!(x != null && x.canvasColor),
      An = (x == null ? void 0 : x.canvasBlurLevel) || 2,
      oa = vn(An),
      Xt = !!(x != null && x.cropEnabled && x != null && x.cropRect),
      En = (x == null ? void 0 : x.cropRect) || { x: 0, y: 0, width: 1, height: 1 },
      In = !!(
        (x != null && x.mirror) ||
        (x != null && x.flipH) ||
        ((Se == null ? void 0 : Se.scaleX) !== void 0 && Number(Se.scaleX) < 0) ||
        ((x == null ? void 0 : x.scaleX) !== void 0 && Number(x.scaleX) < 0)
      ),
      ra =
        Q === "vhs"
          ? "contrast-[1.2] brightness-[1.1] saturate-[1.3] sepia-[0.1]"
          : Q === "cyberpunk"
            ? "saturate-[1.8] hue-rotate-[-30deg] contrast-[1.1]"
            : Q === "warm"
              ? "sepia-[0.3] saturate-[1.2]"
              : Q === "cold"
                ? "saturate-[0.8] brightness-[0.95] hue-rotate-[15deg] contrast-[1.05]"
                : Q === "monochrome"
                  ? "grayscale-[1] contrast-[1.3]"
                  : "",
      [Bn, Pt] = le.useState(!yt);
    if (
      (le.useEffect(() => {
        if ((Et(null), !yt)) {
          Pt(!0);
          return;
        }
        Pt(!1);
      }, [e, Ye, bt, yt]),
      le.useEffect(() => {
        if (!e || !yt) return;
        const t = We.current;
        if (!t) return;
        const h = () => {
          const p = Math.max(0.001, bt);
          if (Math.abs(t.currentTime - p) > 0.02)
            try {
              t.currentTime = p;
            } catch (N) {
              console.warn("Cover video seek error:", N);
            }
          else Pt(!0);
          const b = Te.current;
          if (b && Math.abs(b.currentTime - p) > 0.02)
            try {
              b.currentTime = p;
            } catch {}
        };
        if (t.readyState >= 2) h();
        else
          return (
            t.addEventListener("loadeddata", h, { once: !0 }),
            t.addEventListener("loadedmetadata", h, { once: !0 }),
            () => {
              (t.removeEventListener("loadeddata", h), t.removeEventListener("loadedmetadata", h));
            }
          );
      }, [e, Ye, bt, yt]),
      le.useEffect(() => {
        const t = (h) => {
          var b;
          const p = (b = h == null ? void 0 : h.detail) == null ? void 0 : b.downloadDir;
          if (p) {
            const N = p.replace(/\\/g, "/").replace(/\/+$/, "");
            G((U) => {
              const T = U.exportTo
                ? U.exportTo.split("/").pop() || `${U.name || "0815"}.mp4`
                : `${U.name || "0815"}.mp4`;
              return { ...U, exportTo: `${N}/${T}` };
            });
          }
        };
        return (
          window.addEventListener("catcut:settings-updated", t),
          () => window.removeEventListener("catcut:settings-updated", t)
        );
      }, [G]),
      le.useEffect(() => {
        e &&
          fetch("/api/settings")
            .then((t) => t.json())
            .then(async (t) => {
              if (t != null && t.downloadDir) {
                const h = t.downloadDir.replace(/\\/g, "/").replace(/\/+$/, ""),
                  p = u.name || y || "0815",
                  b = u.format || "mp4";
                try {
                  const N = await fetch("/api/export/check-unique-name", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ dir: h, name: p, format: b }),
                  });
                  if (N.ok) {
                    const U = await N.json();
                    if (U != null && U.suggestedName) {
                      G((T) => ({ ...T, name: U.suggestedName, exportTo: U.fullPath }));
                      return;
                    }
                  }
                } catch {}
                G((N) => {
                  const U = N.exportTo
                    ? N.exportTo.split("/").pop() || `${N.name || "0815"}.mp4`
                    : `${N.name || "0815"}.mp4`;
                  return (N.exportTo ? N.exportTo.replace(/\\/g, "/").replace(/\/[^\/]+$/, "") : "") !== h
                    ? { ...N, exportTo: `${h}/${U}` }
                    : N;
                });
              }
            })
            .catch(() => {});
      }, [e, G]),
      !e)
    )
      return null;
    const sa = xe < 1,
      Fa = sa ? 1080 : Math.round(1080 * xe),
      zt = sa ? Math.round(1080 / xe) : 1080,
      ia = Je.height > 0 ? Je.height / zt : 320 / zt,
      La = ia || 1,
      Pn = Se ? (Se.positionX * La).toFixed(2) : "0",
      $n = Se ? (Se.positionY * La).toFixed(2) : "0",
      Rn =
        (Math.abs((Se == null ? void 0 : Se.scaleX) ?? 100) / 100) *
        (((Se == null ? void 0 : Se.scale) ?? 100) / 100) *
        (In ? -1 : 1),
      Fn = (((Se == null ? void 0 : Se.scaleY) ?? 100) / 100) * (((Se == null ? void 0 : Se.scale) ?? 100) / 100),
      Ln = (Se ? Se.rotate : 0) + ((x == null ? void 0 : x.cropRotation) || 0),
      _n = Se ? Se.opacity / 100 : 1,
      Un = At && At > 0 && Number.isFinite(At) ? At : ho(x, We.current, o, xe),
      Oe = po(Un, xe, Xt, En),
      ca = (u.audioFormat || "MP3").toUpperCase(),
      _a = Number(((B * (ca === "WAV" ? 1.411 : ca === "FLAC" ? 0.75 : ca === "AAC" ? 0.192 : 0.32)) / 8).toFixed(2)),
      nt = (u.resolution || "1080P").toUpperCase(),
      $t = nt.includes("8K")
        ? 4320
        : nt.includes("4K")
          ? 2160
          : nt.includes("2K")
            ? 1440
            : nt.includes("1080")
              ? 1080
              : nt.includes("720")
                ? 720
                : 480;
    let jt = 8.5,
      Rt = 3.5,
      Ft = 16;
    nt.includes("8K")
      ? ((jt = 60), (Rt = 60 * 0.35), (Ft = 60 * 1.6))
      : nt.includes("4K")
        ? ((jt = 32), (Rt = 32 * 0.35), (Ft = 32 * 1.6))
        : nt.includes("2K")
          ? ((jt = 18), (Rt = 18 * 0.35), (Ft = 18 * 1.6))
          : nt.includes("720")
            ? ((jt = 5.5), (Rt = 5.5 * 0.35), (Ft = 5.5 * 1.6))
            : nt.includes("480") && ((jt = 2.5), (Rt = 2.5 * 0.35), (Ft = 2.5 * 1.6));
    const ot = (u.bitrate || "Recommended").toLowerCase(),
      Kt = Math.round(jt * 1e3),
      la = Number(u.customBitrateKbps),
      da = Number.isFinite(la) && la > 0 ? Math.max(500, Math.min(15e4, Math.round(la))) : Kt,
      ua = (u.format || "mp4").toLowerCase();
    let ut = ot === "custom" ? da / 1e3 : ot === "lower" ? Rt : ot === "higher" ? Ft : jt;
    if (ot !== "custom") {
      const t = Number.isFinite(xe) && xe > 0 ? xe : 1.7777777777777777,
        h = t < 1 ? $t : Math.round($t * t),
        p = t < 1 ? Math.round($t / t) : $t,
        b = $t * Math.round($t * (16 / 9)),
        N = Math.max(0.55, Math.min(1.6, (h * p) / Math.max(1, b)));
      ut *= N;
      const U = parseInt(String(u.frameRate || "30"), 10) || 30;
      (U >= 50 ? (ut *= 1.25) : U <= 25 && (ut *= 0.88), ua === "webm" ? (ut *= 0.72) : ua === "mov" && (ut *= 1.05));
      const T = (u.codec || "H.264").toUpperCase();
      T.includes("HEVC") || T.includes("265") ? (ut *= 0.65) : T.includes("AV1") && (ut *= 0.55);
    }
    ut *= 0.935;
    const Xn = (ut + (ua === "webm" ? 0.128 : 0.192)) / 8,
      Ua = Math.max(0.1, B * Xn),
      Xa = (o || []).reduce((t, h) => t + (h.fileSize || h.size || 0), 0),
      Oa = Xa > 0 ? Math.max(1, Math.round(Xa / (1024 * 1024))) : Math.max(1, Math.round(B * 1.2)),
      Ht = (t) => {
        const h = v("export.about");
        return !Number.isFinite(t) || t <= 0
          ? `${h} 0 MB`
          : t < 1
            ? `${h} ${Math.max(1, Math.round(t * 1024))} KB`
            : t < 10
              ? `${h} ${t.toFixed(1)} MB`
              : t >= 1024
                ? `${h} ${(t / 1024).toFixed(2)} GB`
                : `${h} ${Math.round(t)} MB`;
      },
      Vt = Ze.useMemo(() => xo(a || [], r || {}), [a, r]),
      rt = Vt.length > 0,
      Ct = !!u.exportCaptions && rt,
      Tt = String(u.captionFormat || "SRT").toUpperCase() === "TXT" ? "TXT" : "SRT";
    let Ot = Ht(Ua);
    if (Ct && !u.exportVideo && !u.exportAudio && !u.exportZip) {
      const t = new Blob([nn(Vt, Tt)]).size;
      Ot = `${v("export.about")} ${Math.max(1, Math.ceil(t / 1024))} KB`;
    } else if (u.exportZip && !u.exportVideo && !u.exportAudio) Ot = Ht(Oa);
    else if (u.exportAudio && !u.exportVideo) Ot = Ht(_a);
    else if (u.exportVideo) {
      let t = Ua;
      (u.exportAudio && (t += _a), u.exportZip && (t += Oa), (Ot = Ht(t)));
    }
    const Jt = u.exportVideo
        ? u.format || "mp4"
        : u.exportAudio
          ? (u.audioFormat || "mp3").toLowerCase()
          : Ct
            ? Tt.toLowerCase()
            : u.format || "mp4",
      Dt = (t, h) => {
        const p = document.createElement("a");
        ((p.href = t),
          (p.download = h),
          document.body.appendChild(p),
          p.click(),
          document.body.removeChild(p),
          setTimeout(() => {
            fetch("/api/cleanup-export-file", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ fileUrl: t }),
            }).catch(() => {});
          }, 8e3));
      };
    return n.jsxs("div", {
      className: "fixed inset-0 bg-[#000000bd] z-[999999] flex items-center justify-center p-4",
      onClick: () => m(null),
      children: [
        E &&
          n.jsx("div", {
            className: "fixed inset-0 z-[60]",
            onClick: (t) => {
              (t.stopPropagation(), m(null));
            },
          }),
        n.jsxs("div", {
          className:
            "bg-[#1b1b1e] rounded-2xl shadow-2xl w-[720px] max-w-full flex flex-col relative text-slate-200 select-none overflow-visible",
          onClick: (t) => t.stopPropagation(),
          children: [
            n.jsxs("div", {
              className: "px-6 py-3.5 bg-[#1b1b1e] flex items-center justify-between shrink-0 rounded-t-2xl",
              children: [
                n.jsx("h3", { className: "catcut-heading-modal", children: v("export.title") }),
                n.jsx("button", {
                  type: "button",
                  onClick: () => l(),
                  className:
                    "text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer",
                  children: n.jsx(zn, { className: "w-4 h-4" }),
                }),
              ],
            }),
            n.jsxs("div", {
              className: "flex-1 flex flex-col md:flex-row gap-6 p-6 overflow-visible items-center md:items-center",
              children: [
                n.jsx("div", {
                  className: "w-full md:w-[260px] shrink-0 flex items-center justify-center relative",
                  children:
                    !u.exportVideo && u.exportAudio
                      ? n.jsxs("div", {
                          className:
                            "w-full h-[220px] rounded-xl bg-gradient-to-br from-[#1c1d27] via-[#151620] to-[#1e2436] flex flex-col items-center justify-center p-5 shadow-2xl relative overflow-hidden",
                          children: [
                            n.jsx("div", {
                              className:
                                "w-14 h-14 rounded-2xl bg-cyan-500/10 flex items-center justify-center mb-3 shadow-[0_0_20px_rgba(6,182,212,0.2)]",
                              children: n.jsx(Kn, { className: "w-7 h-7 text-cyan-400" }),
                            }),
                            n.jsx("div", {
                              className: "catcut-heading-section text-white mb-1",
                              children: u.audioFormat === "WAV" ? "Waveform Audio (WAV)" : "MPEG Audio (MP3)",
                            }),
                            n.jsx("div", {
                              className: "catcut-meta",
                              children:
                                u.audioFormat === "WAV" ? "Lossless Studio Audio" : "128 kbps · Standard Stereo",
                            }),
                            n.jsxs("div", {
                              className: "flex items-end gap-1.5 mt-3.5 h-5",
                              children: [
                                n.jsx("div", { className: "w-1 bg-cyan-400/80 rounded-full h-3 animate-pulse" }),
                                n.jsx("div", {
                                  className: "w-1 bg-cyan-400 rounded-full h-5 animate-pulse",
                                  style: { animationDelay: "150ms" },
                                }),
                                n.jsx("div", {
                                  className: "w-1 bg-cyan-400/90 rounded-full h-4 animate-pulse",
                                  style: { animationDelay: "300ms" },
                                }),
                                n.jsx("div", {
                                  className: "w-1 bg-cyan-400 rounded-full h-5 animate-pulse",
                                  style: { animationDelay: "75ms" },
                                }),
                                n.jsx("div", {
                                  className: "w-1 bg-cyan-400/70 rounded-full h-2 animate-pulse",
                                  style: { animationDelay: "225ms" },
                                }),
                              ],
                            }),
                            n.jsx("div", {
                              className:
                                "absolute top-2.5 left-2.5 bg-black/70 px-2 py-0.5 rounded catcut-meta text-cyan-300 border border-cyan-400/20",
                              children: v("export.audioOnly"),
                            }),
                          ],
                        })
                      : n.jsxs("div", {
                          ref: ze,
                          style: { aspectRatio: pt },
                          className: `relative rounded-xl overflow-hidden shadow-2xl flex items-center justify-center bg-black/40 ${ke ? "w-full max-h-[200px] h-auto" : ae ? "w-[220px] h-[220px]" : "h-[320px] w-auto max-w-full"}`,
                          children: [
                            !Pe &&
                              n.jsxs(n.Fragment, {
                                children: [
                                  ($a || Ra) &&
                                    n.jsx("div", {
                                      className:
                                        "absolute inset-0 w-full h-full overflow-hidden pointer-events-none rounded-xl",
                                      style: {
                                        zIndex: 0,
                                        backgroundColor: (Ra && (x == null ? void 0 : x.canvasColor)) || "#000000",
                                      },
                                      children:
                                        $a &&
                                        n.jsxs(n.Fragment, {
                                          children: [
                                            St &&
                                              n.jsx("img", {
                                                src: St,
                                                alt: "",
                                                className:
                                                  "absolute inset-[-10%] w-[120%] h-[120%] max-w-none max-h-none object-cover pointer-events-none",
                                                style: { filter: [oa, Wt].filter(Boolean).join(" ") || void 0 },
                                              }),
                                            yt
                                              ? !(W && St) &&
                                                n.jsx("video", {
                                                  ref: Te,
                                                  src: Ye,
                                                  muted: !0,
                                                  playsInline: !0,
                                                  preload: "auto",
                                                  crossOrigin: "anonymous",
                                                  className:
                                                    "absolute inset-[-10%] w-[120%] h-[120%] max-w-none max-h-none object-cover pointer-events-none",
                                                  style: { filter: [oa, Wt].filter(Boolean).join(" ") || void 0 },
                                                  onLoadedMetadata: (t) => {
                                                    const h = Math.max(0.001, bt);
                                                    try {
                                                      t.currentTarget.currentTime = h;
                                                    } catch {}
                                                  },
                                                })
                                              : n.jsx("img", {
                                                  src: Ye,
                                                  alt: "",
                                                  className:
                                                    "absolute inset-[-10%] w-[120%] h-[120%] max-w-none max-h-none object-cover pointer-events-none",
                                                  style: { filter: [oa, Wt].filter(Boolean).join(" ") || void 0 },
                                                }),
                                          ],
                                        }),
                                    }),
                                  n.jsx("div", {
                                    className:
                                      "absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden",
                                    style: { zIndex: 1 },
                                    children: n.jsx("div", {
                                      className: "relative flex items-center justify-center pointer-events-none",
                                      style: {
                                        width: Oe.boxWidth,
                                        height: Oe.boxHeight,
                                        transform: Se
                                          ? `translate3d(${Pn}px, ${$n}px, 0px) scale(${Rn}, ${Fn}) rotate(${Ln}deg)`
                                          : void 0,
                                        transformOrigin: "center center",
                                        opacity: _n,
                                        mixBlendMode:
                                          (x == null ? void 0 : x.blendEnabled) !== !1
                                            ? yo(x == null ? void 0 : x.blendMode)
                                            : "normal",
                                        filter:
                                          [
                                            kn,
                                            (x == null ? void 0 : x.blendEnabled) !== !1
                                              ? bo(x == null ? void 0 : x.blendMode)
                                              : "",
                                          ]
                                            .filter(Boolean)
                                            .join(" ") || void 0,
                                        overflow: Xt ? "hidden" : "visible",
                                      },
                                      children: yt
                                        ? n.jsxs(n.Fragment, {
                                            children: [
                                              St &&
                                                n.jsx("img", {
                                                  src: St,
                                                  alt: "Cover",
                                                  style: {
                                                    position: "absolute",
                                                    width: Oe.mediaWidth,
                                                    height: Oe.mediaHeight,
                                                    left: Oe.mediaLeft,
                                                    top: Oe.mediaTop,
                                                    maxWidth: "none",
                                                    maxHeight: "none",
                                                    objectFit: Xt ? "fill" : "contain",
                                                    zIndex: 0,
                                                  },
                                                  className: `rounded-none pointer-events-none ${ra}`,
                                                  onLoad: (t) => {
                                                    const h = t.currentTarget;
                                                    if (h.naturalWidth > 0 && h.naturalHeight > 0) {
                                                      const p = h.naturalWidth / h.naturalHeight;
                                                      Et((b) => (b === null ? p : b));
                                                    }
                                                  },
                                                }),
                                              !(W && St) &&
                                                n.jsx("video", {
                                                  ref: We,
                                                  src: Ye,
                                                  style: {
                                                    position: "absolute",
                                                    width: Oe.mediaWidth,
                                                    height: Oe.mediaHeight,
                                                    left: Oe.mediaLeft,
                                                    top: Oe.mediaTop,
                                                    maxWidth: "none",
                                                    maxHeight: "none",
                                                    objectFit: Xt ? "fill" : "contain",
                                                    backgroundColor: "transparent",
                                                    zIndex: 1,
                                                  },
                                                  className: `rounded-none pointer-events-none ${ra} ${Bn ? "opacity-100" : St ? "opacity-0" : "opacity-100"}`,
                                                  muted: !0,
                                                  playsInline: !0,
                                                  preload: "auto",
                                                  crossOrigin: "anonymous",
                                                  onLoadedMetadata: (t) => {
                                                    const h = t.currentTarget;
                                                    if (h.videoWidth && h.videoHeight) {
                                                      const b = h.videoWidth / h.videoHeight;
                                                      Et(b);
                                                      const N =
                                                        Math.abs(b - 9 / 16) / (9 / 16) < 0.02
                                                          ? "9 / 16"
                                                          : Math.abs(b - 16 / 9) / (16 / 9) < 0.02
                                                            ? "16 / 9"
                                                            : Math.abs(b - 4 / 3) / (4 / 3) < 0.02
                                                              ? "4 / 3"
                                                              : Math.abs(b - 3 / 4) / (3 / 4) < 0.02
                                                                ? "3 / 4"
                                                                : Math.abs(b - 1) < 0.02
                                                                  ? "1 / 1"
                                                                  : `${h.videoWidth} / ${h.videoHeight}`;
                                                      K(N);
                                                    }
                                                    const p = Math.max(0.001, bt);
                                                    try {
                                                      h.currentTime = p;
                                                    } catch {}
                                                  },
                                                  onCanPlay: () => {
                                                    Pt(!0);
                                                  },
                                                  onSeeked: () => {
                                                    if ((Pt(!0), Te.current))
                                                      try {
                                                        Te.current.currentTime = Math.max(0.001, bt);
                                                      } catch {}
                                                  },
                                                }),
                                            ],
                                          })
                                        : n.jsx("img", {
                                            src: Ye,
                                            alt: "Cover",
                                            style: {
                                              position: "absolute",
                                              width: Oe.mediaWidth,
                                              height: Oe.mediaHeight,
                                              left: Oe.mediaLeft,
                                              top: Oe.mediaTop,
                                              maxWidth: "none",
                                              maxHeight: "none",
                                              objectFit: Xt ? "fill" : "contain",
                                              backgroundColor: "transparent",
                                            },
                                            className: `rounded-none pointer-events-none ${ra}`,
                                            onLoad: (t) => {
                                              const h = t.currentTarget;
                                              if (h.naturalWidth && h.naturalHeight) {
                                                const p = h.naturalWidth / h.naturalHeight;
                                                Et(p);
                                                const b =
                                                  Math.abs(p - 9 / 16) / (9 / 16) < 0.02
                                                    ? "9 / 16"
                                                    : Math.abs(p - 16 / 9) / (16 / 9) < 0.02
                                                      ? "16 / 9"
                                                      : Math.abs(p - 4 / 3) / (4 / 3) < 0.02
                                                        ? "4 / 3"
                                                        : Math.abs(p - 3 / 4) / (3 / 4) < 0.02
                                                          ? "3 / 4"
                                                          : Math.abs(p - 1) < 0.02
                                                            ? "1 / 1"
                                                            : `${h.naturalWidth} / ${h.naturalHeight}`;
                                                K(b);
                                              }
                                              Pt(!0);
                                            },
                                          }),
                                    }),
                                  }),
                                  Ba,
                                  n.jsx("div", {
                                    className:
                                      "absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden [&_*]:pointer-events-none [&_*]:!border-transparent",
                                    style: { zIndex: 5 },
                                    children: n.jsxs("div", {
                                      style: {
                                        width: `${Fa}px`,
                                        height: `${zt}px`,
                                        transform: `scale(${ia})`,
                                        transformOrigin: "center center",
                                      },
                                      className: "relative shrink-0 pointer-events-none",
                                      children: [
                                        n.jsx(go, {
                                          overlayClips: (a || []).filter(
                                            (t) =>
                                              t.id !== (Bt == null ? void 0 : Bt.id) &&
                                              t.id !== (x == null ? void 0 : x.id),
                                          ),
                                          hiddenTracks: r,
                                          currentTime: at,
                                          lockedTime: at,
                                          getInterpolatedClipState: Ut,
                                          setDetectedVideoRatio: () => {},
                                          targetAspectNum: xe,
                                          projectMediaAssets: o,
                                        }),
                                        n.jsx(wo, {
                                          overlayClips: a || [],
                                          hiddenTracks: r,
                                          currentTime: at,
                                          lockedTime: at,
                                          selectedOverlayId: null,
                                          setSelectedOverlayId: () => {},
                                          getInterpolatedClipState: Ut,
                                          canvasScale: ia,
                                          stageWidth: Fa,
                                          stageHeight: zt,
                                        }),
                                        n.jsx(vo, {
                                          isVertical: sa,
                                          overlayClips: a || [],
                                          hiddenTracks: r,
                                          currentTime: at,
                                          lockedTime: at,
                                          selectedOverlayId: null,
                                          setSelectedOverlayId: () => {},
                                          setSelectedClipIds: () => {},
                                          inspectorTab: "text",
                                          setInspectorTab: () => {},
                                          getInterpolatedClipState: Ut,
                                          handleStartMoveDrag: () => {},
                                          handleStartScaleDrag: () => {},
                                          handleStartRotateDrag: () => {},
                                        }),
                                      ],
                                    }),
                                  }),
                                ],
                              }),
                            Pe &&
                              n.jsx("img", {
                                src: Pe,
                                alt: "Export frame 0 cover",
                                className:
                                  "absolute inset-0 w-full h-full object-cover pointer-events-none select-none",
                                style: { zIndex: 12 },
                              }),
                          ],
                        }),
                }),
                n.jsxs("div", {
                  className: "flex-1 w-full overflow-visible space-y-3",
                  children: [
                    te.length > 1 &&
                      ue &&
                      n.jsxs("div", {
                        className: "grid grid-cols-[112px_1fr] items-center gap-3",
                        "data-export-timeline-row": "true",
                        children: [
                          n.jsx("label", { className: "catcut-label text-left", children: v("export.timeline") }),
                          n.jsx("div", {
                            className: "catcut-value bg-[#121214] rounded-lg px-3 py-1.5 text-slate-200 truncate",
                            children: ue.name,
                          }),
                        ],
                      }),
                    n.jsxs("div", {
                      className: "grid grid-cols-[112px_1fr] items-center gap-3",
                      children: [
                        n.jsx("label", { className: "catcut-label text-left", children: v("export.name") }),
                        n.jsx("input", {
                          type: "text",
                          value: u.name,
                          onChange: (t) => {
                            const h = t.target.value;
                            G((p) => ({ ...p, name: h, exportTo: `${De(p.exportTo)}/${h}.${Jt}` }));
                          },
                          onBlur: async () => {
                            const t = De(u.exportTo);
                            if (!(!t || !u.name))
                              try {
                                const h = await fetch("/api/export/check-unique-name", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ dir: t, name: u.name, format: Jt }),
                                });
                                if (h.ok) {
                                  const p = await h.json();
                                  p != null &&
                                    p.suggestedName &&
                                    p.suggestedName !== u.name &&
                                    G((b) => ({ ...b, name: p.suggestedName, exportTo: p.fullPath }));
                                }
                              } catch {}
                          },
                          className:
                            "catcut-value bg-[#121214] border-0 focus:border-0 rounded-lg px-3 py-1.5 outline-none w-full text-slate-200",
                        }),
                      ],
                    }),
                    n.jsxs("div", {
                      className: "grid grid-cols-[112px_1fr] items-center gap-3",
                      children: [
                        n.jsx("label", { className: "catcut-label text-left", children: v("export.exportTo") }),
                        n.jsxs("div", {
                          className:
                            "flex items-center justify-between gap-2 bg-[#121214] border-0 rounded-lg px-3 py-1.5 min-w-0",
                          children: [
                            (() => {
                              const t = De(u.exportTo).replace(/[\/\\]+/g, "\\");
                              return n.jsx("span", {
                                className: "catcut-value catcut-label truncate text-left select-all text-[#c0c4d6]",
                                title: t,
                                children: Mo(t, 38),
                              });
                            })(),
                            n.jsx("button", {
                              type: "button",
                              onClick: async () => {
                                var p;
                                let t = null;
                                const h = De(u.exportTo);
                                try {
                                  (p = window.catcut) != null &&
                                    p.openFolderDialog &&
                                    (t = await window.catcut.openFolderDialog({
                                      title: "Select Export Folder",
                                      defaultPath: h || void 0,
                                    }));
                                } catch (b) {
                                  console.warn("[Export] Folder picker cancelled:", b);
                                  return;
                                }
                                if (t) {
                                  const b = t.replace(/\\/g, "/").replace(/\/+$/, "");
                                  let N = u.name,
                                    U = `${b}/${N}.${Jt}`;
                                  try {
                                    const T = await fetch("/api/export/check-unique-name", {
                                      method: "POST",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ dir: b, name: u.name, format: Jt }),
                                    });
                                    if (T.ok) {
                                      const ye = await T.json();
                                      ye != null && ye.suggestedName && ((N = ye.suggestedName), (U = ye.fullPath));
                                    }
                                  } catch {}
                                  (G((T) => ({ ...T, name: N, exportTo: U })),
                                    fetch("/api/settings", {
                                      method: "POST",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ downloadDir: b }),
                                    }).catch(() => {}),
                                    window.dispatchEvent(
                                      new CustomEvent("catcut:settings-updated", { detail: { downloadDir: b } }),
                                    ));
                                }
                              },
                              className:
                                "p-1 text-slate-400 hover:text-cyan-400 hover:bg-white/10 rounded-lg cursor-pointer transition-colors shrink-0",
                              title: v("export.browseFolder"),
                              children: n.jsx(Hn, { className: "w-3.5 h-3.5" }),
                            }),
                          ],
                        }),
                      ],
                    }),
                    n.jsx("div", { className: "h-[1px] bg-white/5 my-1" }),
                    n.jsxs("div", {
                      className: "space-y-2.5",
                      children: [
                        n.jsxs("div", {
                          className: "flex items-center justify-between cursor-pointer select-none group",
                          onClick: () => D((t) => !t),
                          children: [
                            n.jsxs("label", {
                              className: "flex items-center gap-2 cursor-pointer",
                              onClick: (t) => t.stopPropagation(),
                              children: [
                                n.jsx("input", {
                                  type: "checkbox",
                                  checked: u.exportVideo,
                                  onChange: (t) => {
                                    const h = t.target.checked;
                                    (G((p) => {
                                      const b = h,
                                        N = !!(p.exportAudio || (p.exportCaptions && rt) || p.exportZip),
                                        U = !b && !N ? !0 : p.exportAudio,
                                        T = b
                                          ? p.format || "mp4"
                                          : U
                                            ? (p.audioFormat || "mp3").toLowerCase()
                                            : p.exportCaptions && rt
                                              ? String(p.captionFormat || "srt").toLowerCase()
                                              : p.format || "mp4";
                                      return {
                                        ...p,
                                        exportVideo: b,
                                        exportAudio: U,
                                        exportTo: `${De(p.exportTo)}/${p.name}.${T}`,
                                      };
                                    }),
                                      D(h));
                                  },
                                  className: "accent-cyan-400 cursor-pointer w-3.5 h-3.5",
                                }),
                                n.jsx("span", { className: "catcut-heading-section", children: v("export.video") }),
                              ],
                            }),
                            n.jsx("button", {
                              type: "button",
                              onClick: (t) => {
                                (t.stopPropagation(), D((h) => !h));
                              },
                              className: "p-1 text-slate-400 hover:text-white rounded cursor-pointer transition-colors",
                              children: n.jsx("svg", {
                                className: `w-3.5 h-3.5 transition-transform ${S ? "rotate-180" : ""}`,
                                viewBox: "0 0 24 24",
                                fill: "none",
                                stroke: "currentColor",
                                strokeWidth: "2",
                                children: n.jsx("path", { d: "M6 9l6 6 6-6" }),
                              }),
                            }),
                          ],
                        }),
                        S &&
                          n.jsxs("div", {
                            className: "space-y-2.5 pt-1",
                            children: [
                              n.jsxs("div", {
                                className: `grid grid-cols-[112px_1fr] items-center gap-3 relative ${E === "resolution" ? "z-[95]" : "z-[15]"}`,
                                children: [
                                  n.jsx("label", {
                                    className: "catcut-label text-left",
                                    children: v("export.resolution"),
                                  }),
                                  n.jsxs("div", {
                                    className: "relative",
                                    children: [
                                      n.jsxs("button", {
                                        type: "button",
                                        disabled: !u.exportVideo,
                                        onClick: (t) => {
                                          (t.stopPropagation(), m(E === "resolution" ? null : "resolution"));
                                        },
                                        className: `w-full catcut-value bg-[#121214] border-0 rounded-lg px-3 py-1.5 flex items-center justify-between ${u.exportVideo ? "text-slate-100 cursor-pointer" : "text-slate-500 opacity-50 cursor-not-allowed"}`,
                                        children: [
                                          n.jsx("span", { children: u.resolution }),
                                          n.jsx("svg", {
                                            className: `w-3 h-3 text-slate-400 transition-transform ${E === "resolution" ? "rotate-180" : ""}`,
                                            viewBox: "0 0 24 24",
                                            fill: "none",
                                            stroke: "currentColor",
                                            strokeWidth: "2.5",
                                            children: n.jsx("path", { d: "M6 9l6 6 6-6" }),
                                          }),
                                        ],
                                      }),
                                      E === "resolution" &&
                                        u.exportVideo &&
                                        n.jsx("div", {
                                          className:
                                            "absolute left-0 top-full mt-1 w-full bg-[#1b1b1e] rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.95)] py-1 z-[100]",
                                          children: ["480P", "720P", "1080P", "2K", "4K", "8K"].map((t) => {
                                            const h = u.resolution === t;
                                            return n.jsxs(
                                              "div",
                                              {
                                                onClick: (p) => {
                                                  (p.stopPropagation(), G((b) => ({ ...b, resolution: t })), m(null));
                                                },
                                                className:
                                                  "px-3 py-1.5 flex items-center justify-between cursor-pointer catcut-meta text-xs transition-colors text-slate-300 hover:text-white hover:bg-white/5",
                                                children: [
                                                  n.jsx("span", { children: t }),
                                                  h && n.jsx("span", { className: "text-[#00c8ff]", children: "✓" }),
                                                ],
                                              },
                                              t,
                                            );
                                          }),
                                        }),
                                    ],
                                  }),
                                ],
                              }),
                              n.jsxs("div", {
                                className: `grid grid-cols-[112px_1fr] items-center gap-3 relative ${E === "format" ? "z-[95]" : "z-[14]"}`,
                                children: [
                                  n.jsx("label", { className: "catcut-label text-left", children: v("export.format") }),
                                  n.jsxs("div", {
                                    className: "relative",
                                    children: [
                                      n.jsxs("button", {
                                        type: "button",
                                        disabled: !u.exportVideo,
                                        onClick: (t) => {
                                          (t.stopPropagation(), m(E === "format" ? null : "format"));
                                        },
                                        className: `w-full catcut-value bg-[#121214] border-0 rounded-lg px-3 py-1.5 flex items-center justify-between ${u.exportVideo ? "text-slate-100 cursor-pointer" : "text-slate-500 opacity-50 cursor-not-allowed"}`,
                                        children: [
                                          n.jsx("span", { className: "uppercase", children: u.format }),
                                          n.jsx("svg", {
                                            className: `w-3 h-3 text-slate-400 transition-transform ${E === "format" ? "rotate-180" : ""}`,
                                            viewBox: "0 0 24 24",
                                            fill: "none",
                                            stroke: "currentColor",
                                            strokeWidth: "2.5",
                                            children: n.jsx("path", { d: "M6 9l6 6 6-6" }),
                                          }),
                                        ],
                                      }),
                                      E === "format" &&
                                        u.exportVideo &&
                                        n.jsx("div", {
                                          className:
                                            "absolute left-0 top-full mt-1 w-full bg-[#1b1b1e] rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.95)] py-1 z-[100]",
                                          children: [
                                            { id: "mp4", label: "MP4" },
                                            { id: "webm", label: "WebM" },
                                          ].map((t) => {
                                            const h = u.format === t.id;
                                            return n.jsxs(
                                              "div",
                                              {
                                                onClick: (p) => {
                                                  p.stopPropagation();
                                                  const b = t.id,
                                                    N = De(u.exportTo),
                                                    U = u.name,
                                                    T = N ? `${N}/${U}.${b}` : u.exportTo;
                                                  if ((m(null), G((ye) => ({ ...ye, format: b, exportTo: T })), N)) {
                                                    const ye = ++me.current;
                                                    fetch("/api/export/check-unique-name", {
                                                      method: "POST",
                                                      headers: { "Content-Type": "application/json" },
                                                      body: JSON.stringify({ dir: N, name: U, format: b }),
                                                    })
                                                      .then((Ee) => (Ee.ok ? Ee.json() : null))
                                                      .then((Ee) => {
                                                        ye === me.current &&
                                                          Ee != null &&
                                                          Ee.suggestedName &&
                                                          Ee.fullPath &&
                                                          G((gt) =>
                                                            gt.format === b
                                                              ? { ...gt, name: Ee.suggestedName, exportTo: Ee.fullPath }
                                                              : gt,
                                                          );
                                                      })
                                                      .catch(() => {});
                                                  }
                                                },
                                                className:
                                                  "px-3 py-1.5 flex items-center justify-between cursor-pointer catcut-meta text-xs transition-colors text-slate-300 hover:text-white hover:bg-white/5",
                                                children: [
                                                  n.jsx("span", { children: t.label }),
                                                  h && n.jsx("span", { className: "text-[#00c8ff]", children: "✓" }),
                                                ],
                                              },
                                              t.id,
                                            );
                                          }),
                                        }),
                                    ],
                                  }),
                                ],
                              }),
                              n.jsxs("div", {
                                className: `grid grid-cols-[112px_1fr] items-center gap-3 relative ${E === "framerate" ? "z-[95]" : "z-[13]"}`,
                                children: [
                                  n.jsx("label", {
                                    className: "catcut-label text-left",
                                    children: v("export.frameRate"),
                                  }),
                                  n.jsxs("div", {
                                    className: "relative",
                                    children: [
                                      n.jsxs("button", {
                                        type: "button",
                                        disabled: !u.exportVideo,
                                        onClick: (t) => {
                                          (t.stopPropagation(), m(E === "framerate" ? null : "framerate"));
                                        },
                                        className: `w-full catcut-value bg-[#121214] border-0 rounded-lg px-3 py-1.5 flex items-center justify-between ${u.exportVideo ? "text-slate-100 cursor-pointer" : "text-slate-500 opacity-50 cursor-not-allowed"}`,
                                        children: [
                                          n.jsx("span", { children: u.frameRate }),
                                          n.jsx("svg", {
                                            className: `w-3 h-3 text-slate-400 transition-transform ${E === "framerate" ? "rotate-180" : ""}`,
                                            viewBox: "0 0 24 24",
                                            fill: "none",
                                            stroke: "currentColor",
                                            strokeWidth: "2.5",
                                            children: n.jsx("path", { d: "M6 9l6 6 6-6" }),
                                          }),
                                        ],
                                      }),
                                      E === "framerate" &&
                                        u.exportVideo &&
                                        n.jsx("div", {
                                          className:
                                            "absolute left-0 top-full mt-1 w-full bg-[#1b1b1e] rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.95)] py-1 z-[100]",
                                          children: ["30fps", "60fps"].map((t) => {
                                            const h = u.frameRate === t;
                                            return n.jsxs(
                                              "div",
                                              {
                                                onClick: (p) => {
                                                  (p.stopPropagation(), G((b) => ({ ...b, frameRate: t })), m(null));
                                                },
                                                className:
                                                  "px-3 py-1.5 flex items-center justify-between cursor-pointer catcut-meta text-xs transition-colors text-slate-300 hover:text-white hover:bg-white/5",
                                                children: [
                                                  n.jsx("span", { children: t }),
                                                  h && n.jsx("span", { className: "text-[#00c8ff]", children: "✓" }),
                                                ],
                                              },
                                              t,
                                            );
                                          }),
                                        }),
                                    ],
                                  }),
                                ],
                              }),
                              n.jsxs("div", {
                                className: `grid grid-cols-[112px_1fr] items-center gap-3 relative ${E === "bitrate" ? "z-[95]" : "z-[12]"}`,
                                children: [
                                  n.jsx("label", {
                                    className: "catcut-label text-left",
                                    children: v("export.bitRate"),
                                  }),
                                  n.jsxs("div", {
                                    className: "relative",
                                    children: [
                                      n.jsxs("button", {
                                        type: "button",
                                        disabled: !u.exportVideo,
                                        onClick: (t) => {
                                          (t.stopPropagation(), m(E === "bitrate" ? null : "bitrate"));
                                        },
                                        className: `w-full catcut-value bg-[#121214] border-0 rounded-lg px-3 py-1.5 flex items-center justify-between ${u.exportVideo ? "text-slate-100 cursor-pointer" : "text-slate-500 opacity-50 cursor-not-allowed"}`,
                                        children: [
                                          n.jsx("span", {
                                            children: v(
                                              ot === "lower"
                                                ? "export.bitRateLower"
                                                : ot === "higher"
                                                  ? "export.bitRateHigher"
                                                  : ot === "custom"
                                                    ? "export.bitRateCustom"
                                                    : "export.bitRateRecommended",
                                            ),
                                          }),
                                          n.jsx("svg", {
                                            className: `w-3 h-3 text-slate-400 transition-transform ${E === "bitrate" ? "rotate-180" : ""}`,
                                            viewBox: "0 0 24 24",
                                            fill: "none",
                                            stroke: "currentColor",
                                            strokeWidth: "2.5",
                                            children: n.jsx("path", { d: "M6 9l6 6 6-6" }),
                                          }),
                                        ],
                                      }),
                                      E === "bitrate" &&
                                        u.exportVideo &&
                                        n.jsx("div", {
                                          className:
                                            "absolute left-0 top-full mt-1 w-full bg-[#1b1b1e] rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.95)] py-1 z-[100]",
                                          children: [
                                            { id: "Lower", label: v("export.bitRateLower") },
                                            { id: "Recommended", label: v("export.bitRateRecommended") },
                                            { id: "Higher", label: v("export.bitRateHigher") },
                                            { id: "Custom", label: v("export.bitRateCustom") },
                                          ].map((t) => {
                                            const h = ot === t.id.toLowerCase();
                                            return n.jsxs(
                                              "div",
                                              {
                                                onClick: (p) => {
                                                  (p.stopPropagation(),
                                                    G((b) => ({
                                                      ...b,
                                                      bitrate: t.id,
                                                      ...(t.id === "Custom" && !b.customBitrateKbps
                                                        ? { customBitrateKbps: Kt }
                                                        : {}),
                                                    })),
                                                    m(null));
                                                },
                                                className:
                                                  "px-3 py-1.5 flex items-center justify-between cursor-pointer catcut-meta text-xs transition-colors text-slate-300 hover:text-white hover:bg-white/5",
                                                children: [
                                                  n.jsx("span", { className: "font-medium", children: t.label }),
                                                  h && n.jsx("span", { className: "text-[#00c8ff]", children: "✓" }),
                                                ],
                                              },
                                              t.id,
                                            );
                                          }),
                                        }),
                                    ],
                                  }),
                                ],
                              }),
                              ot === "custom" &&
                                u.exportVideo &&
                                n.jsxs("div", {
                                  className: "grid grid-cols-[112px_1fr] items-center gap-3",
                                  children: [
                                    n.jsx("span", {}),
                                    n.jsxs("div", {
                                      className: "flex items-center bg-[#121214] rounded-lg px-3 py-1.5 gap-2",
                                      children: [
                                        n.jsx("input", {
                                          type: "text",
                                          inputMode: "numeric",
                                          value: u.customBitrateKbps ?? Kt,
                                          onChange: (t) => {
                                            const h = t.target.value.replace(/[^\d]/g, "").slice(0, 6);
                                            G((p) => ({ ...p, customBitrateKbps: h === "" ? "" : Number(h) }));
                                          },
                                          onBlur: () => {
                                            G((t) => ({ ...t, customBitrateKbps: da }));
                                          },
                                          placeholder: String(Kt),
                                          className:
                                            "catcut-value bg-transparent border-0 outline-none w-full text-slate-100 tabular-nums",
                                        }),
                                        n.jsx("span", {
                                          className: "catcut-meta text-slate-400 shrink-0 select-none",
                                          children: "kbps",
                                        }),
                                      ],
                                    }),
                                  ],
                                }),
                            ],
                          }),
                      ],
                    }),
                    n.jsx("div", { className: "h-[1px] bg-white/5 my-2" }),
                    n.jsxs("div", {
                      className: "space-y-2.5",
                      children: [
                        n.jsxs("div", {
                          className: "flex items-center justify-between cursor-pointer select-none group",
                          onClick: () => ce((t) => !t),
                          children: [
                            n.jsxs("label", {
                              className: "flex items-center gap-2 cursor-pointer",
                              onClick: (t) => t.stopPropagation(),
                              children: [
                                n.jsx("input", {
                                  type: "checkbox",
                                  checked: u.exportAudio,
                                  onChange: (t) => {
                                    const h = t.target.checked;
                                    (G((p) => {
                                      const b = h,
                                        N = !!(p.exportVideo || (p.exportCaptions && rt) || p.exportZip),
                                        U = !b && !N ? !0 : p.exportVideo,
                                        T = U
                                          ? p.format || "mp4"
                                          : b
                                            ? (p.audioFormat || "mp3").toLowerCase()
                                            : p.exportCaptions && rt
                                              ? String(p.captionFormat || "srt").toLowerCase()
                                              : p.format || "mp4";
                                      return {
                                        ...p,
                                        exportAudio: b,
                                        exportVideo: U,
                                        exportTo: `${De(p.exportTo)}/${p.name}.${T}`,
                                      };
                                    }),
                                      ce(h));
                                  },
                                  className: "accent-cyan-400 cursor-pointer w-3.5 h-3.5",
                                }),
                                n.jsx("span", { className: "catcut-heading-section", children: v("export.audio") }),
                              ],
                            }),
                            n.jsx("button", {
                              type: "button",
                              onClick: (t) => {
                                (t.stopPropagation(), ce((h) => !h));
                              },
                              className: "p-1 text-slate-400 hover:text-white rounded cursor-pointer transition-colors",
                              children: n.jsx("svg", {
                                className: `w-3.5 h-3.5 text-slate-400 transition-transform ${P ? "rotate-180" : ""}`,
                                viewBox: "0 0 24 24",
                                fill: "none",
                                stroke: "currentColor",
                                strokeWidth: "2",
                                children: n.jsx("path", { d: "M6 9l6 6 6-6" }),
                              }),
                            }),
                          ],
                        }),
                        P &&
                          n.jsx("div", {
                            className: "space-y-2.5 pt-1",
                            children: n.jsxs("div", {
                              className: `grid grid-cols-[112px_1fr] items-center gap-3 relative ${E === "audioformat" ? "z-[95]" : "z-[10]"}`,
                              children: [
                                n.jsx("label", { className: "catcut-label text-left", children: v("export.format") }),
                                n.jsxs("div", {
                                  className: "relative",
                                  children: [
                                    n.jsxs("button", {
                                      type: "button",
                                      onClick: (t) => {
                                        (t.stopPropagation(), m(E === "audioformat" ? null : "audioformat"));
                                      },
                                      className:
                                        "w-full catcut-value bg-[#121214] border-0 rounded-lg px-3 py-1.5 flex items-center justify-between cursor-pointer",
                                      children: [
                                        n.jsx("span", { className: "uppercase", children: u.audioFormat || "MP3" }),
                                        n.jsx("svg", {
                                          className: `w-3 h-3 text-slate-400 transition-transform ${E === "audioformat" ? "rotate-180" : ""}`,
                                          viewBox: "0 0 24 24",
                                          fill: "none",
                                          stroke: "currentColor",
                                          strokeWidth: "2.5",
                                          children: n.jsx("path", { d: "M6 9l6 6 6-6" }),
                                        }),
                                      ],
                                    }),
                                    E === "audioformat" &&
                                      n.jsx("div", {
                                        className:
                                          "absolute left-0 top-full mt-1 w-full bg-[#1b1b1e] rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.95)] py-1 z-[100]",
                                        children: [
                                          { id: "MP3", label: "MP3 (128kbps)" },
                                          { id: "WAV", label: "WAV" },
                                        ].map((t) => {
                                          const h = (u.audioFormat || "MP3").toUpperCase() === t.id;
                                          return n.jsxs(
                                            "div",
                                            {
                                              onClick: (p) => {
                                                (p.stopPropagation(),
                                                  G((b) => ({
                                                    ...b,
                                                    audioFormat: t.id,
                                                    exportTo:
                                                      b.exportAudio && !b.exportVideo
                                                        ? `${De(b.exportTo)}/${b.name}.${t.id.toLowerCase()}`
                                                        : b.exportTo,
                                                  })),
                                                  m(null));
                                              },
                                              className:
                                                "px-3 py-1.5 flex items-center justify-between cursor-pointer catcut-meta text-xs transition-colors text-slate-300 hover:text-white hover:bg-white/5",
                                              children: [
                                                n.jsx("span", { children: t.label }),
                                                h && n.jsx("span", { className: "text-[#00c8ff]", children: "✓" }),
                                              ],
                                            },
                                            t.id,
                                          );
                                        }),
                                      }),
                                  ],
                                }),
                              ],
                            }),
                          }),
                      ],
                    }),
                    n.jsx("div", { className: "h-[1px] bg-white/5 my-2" }),
                    n.jsxs("div", {
                      className: "space-y-2.5",
                      children: [
                        n.jsxs("div", {
                          className: "flex items-center justify-between select-none group cursor-pointer",
                          onClick: () => H((t) => !t),
                          children: [
                            n.jsxs("label", {
                              className: `flex items-center gap-2 ${rt ? "cursor-pointer" : "cursor-not-allowed"}`,
                              onClick: (t) => {
                                rt && t.stopPropagation();
                              },
                              children: [
                                n.jsx("input", {
                                  type: "checkbox",
                                  disabled: !rt,
                                  checked: Ct,
                                  onChange: (t) => {
                                    if (!rt) return;
                                    const h = t.target.checked;
                                    (G((p) => {
                                      const b = String(p.captionFormat || "SRT").toLowerCase(),
                                        N = p.exportVideo
                                          ? p.format || "mp4"
                                          : p.exportAudio
                                            ? (p.audioFormat || "mp3").toLowerCase()
                                            : h
                                              ? b
                                              : p.format || "mp4";
                                      return {
                                        ...p,
                                        exportCaptions: h,
                                        captionFormat: p.captionFormat || "SRT",
                                        exportTo: `${De(p.exportTo)}/${p.name}.${N}`,
                                      };
                                    }),
                                      H(h));
                                  },
                                  className: "accent-cyan-400 cursor-pointer w-3.5 h-3.5 disabled:cursor-not-allowed",
                                }),
                                n.jsxs("span", {
                                  className: "catcut-heading-section flex items-center gap-1.5",
                                  children: [
                                    n.jsx("span", { children: v("export.captions") }),
                                    rt &&
                                      n.jsx("span", {
                                        className: "catcut-micro px-1.5 py-0.5 rounded bg-white/[0.06] text-[#9a9aa3]",
                                        children: Vt.length,
                                      }),
                                  ],
                                }),
                              ],
                            }),
                            n.jsx("button", {
                              type: "button",
                              onClick: (t) => {
                                (t.stopPropagation(), H((h) => !h));
                              },
                              className: "p-1 text-slate-400 hover:text-white rounded cursor-pointer transition-colors",
                              children: n.jsx("svg", {
                                className: `w-3.5 h-3.5 text-slate-400 transition-transform ${k ? "rotate-180" : ""}`,
                                viewBox: "0 0 24 24",
                                fill: "none",
                                stroke: "currentColor",
                                strokeWidth: "2",
                                children: n.jsx("path", { d: "M6 9l6 6 6-6" }),
                              }),
                            }),
                          ],
                        }),
                        k &&
                          n.jsxs("div", {
                            className: "space-y-2.5 pt-1",
                            children: [
                              n.jsxs("div", {
                                className: `grid grid-cols-[112px_1fr] items-center gap-3 relative ${E === "captionformat" ? "z-[95]" : "z-[10]"}`,
                                children: [
                                  n.jsx("label", { className: "catcut-label text-left", children: v("export.format") }),
                                  n.jsxs("div", {
                                    className: "relative",
                                    children: [
                                      n.jsxs("button", {
                                        type: "button",
                                        disabled: !Ct,
                                        onClick: (t) => {
                                          (t.stopPropagation(), m(E === "captionformat" ? null : "captionformat"));
                                        },
                                        className: `w-full catcut-value bg-[#121214] border-0 rounded-lg px-3 py-1.5 flex items-center justify-between ${Ct ? "text-slate-100 cursor-pointer" : "text-slate-500 opacity-50 cursor-not-allowed"}`,
                                        children: [
                                          n.jsx("span", { className: "uppercase", children: Tt }),
                                          n.jsx("svg", {
                                            className: `w-3 h-3 text-slate-400 transition-transform ${E === "captionformat" ? "rotate-180" : ""}`,
                                            viewBox: "0 0 24 24",
                                            fill: "none",
                                            stroke: "currentColor",
                                            strokeWidth: "2.5",
                                            children: n.jsx("path", { d: "M6 9l6 6 6-6" }),
                                          }),
                                        ],
                                      }),
                                      E === "captionformat" &&
                                        n.jsx("div", {
                                          className:
                                            "absolute left-0 top-full mt-1 w-full bg-[#1b1b1e] rounded-xl shadow-[0_12px_36px_rgba(0,0,0,0.95)] py-1 z-[100]",
                                          children: ["SRT", "TXT"].map((t) => {
                                            const h = Tt === t;
                                            return n.jsxs(
                                              "div",
                                              {
                                                onClick: (p) => {
                                                  (p.stopPropagation(),
                                                    G((b) => ({
                                                      ...b,
                                                      captionFormat: t,
                                                      exportTo:
                                                        !b.exportVideo && !b.exportAudio
                                                          ? `${De(b.exportTo)}/${b.name}.${t.toLowerCase()}`
                                                          : b.exportTo,
                                                    })),
                                                    m(null));
                                                },
                                                className:
                                                  "px-3 py-1.5 flex items-center justify-between cursor-pointer catcut-meta text-xs transition-colors text-slate-300 hover:text-white hover:bg-white/5",
                                                children: [
                                                  n.jsx("span", { children: t }),
                                                  h && n.jsx("span", { className: "text-[#00c8ff]", children: "✓" }),
                                                ],
                                              },
                                              t,
                                            );
                                          }),
                                        }),
                                    ],
                                  }),
                                ],
                              }),
                              n.jsxs("div", {
                                className: "grid grid-cols-[112px_1fr] items-center gap-3",
                                children: [
                                  n.jsx("span", {
                                    className: "catcut-label text-left text-[#8e8e98]",
                                    children: v("export.captionsEncoding"),
                                  }),
                                  n.jsx("span", {
                                    className: "catcut-meta text-[#9a9aa3] text-left",
                                    children: "Unicode / UTF-8",
                                  }),
                                ],
                              }),
                            ],
                          }),
                      ],
                    }),
                    n.jsx("div", { className: "h-[1px] bg-white/5 my-2" }),
                    (() => {
                      const t =
                          a.length > 0
                            ? a.filter((T) => !T.disabled && T.duration > 0 && T.type !== "text" && !T.isCaption)
                            : (c || []).map((T) => ({ type: "video" })),
                        h = t.filter((T) => T.type === "video" || T.type === "compound").length,
                        p = t.filter((T) => T.type === "image").length,
                        b = t.filter((T) => T.type === "audio").length,
                        N = t.length,
                        U = async () => {
                          if (!(de || N === 0)) {
                            I(!0);
                            try {
                              const ye = await (
                                await fetch("/api/export-timeline-zip", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    projectId: A,
                                    projectName: y || u.name || "CatCut_Project",
                                    exportOptions: {
                                      ...i,
                                      aspectRatio:
                                        i != null &&
                                        i.aspectRatio &&
                                        i.aspectRatio !== "Original" &&
                                        i.aspectRatio !== "Ratio"
                                          ? i.aspectRatio
                                          : M
                                            ? M.replace(/\s+/g, "").replace("/", ":")
                                            : "16:9",
                                      orientation:
                                        (i == null ? void 0 : i.orientation) ||
                                        (M === "9:16" || (i == null ? void 0 : i.aspectRatio) === "9:16"
                                          ? "vertical"
                                          : "horizontal"),
                                      resolution: (i == null ? void 0 : i.resolution) || "1080p",
                                    },
                                    totalTimelineDuration: B,
                                    overlayClips: a,
                                    projectMediaAssets: o,
                                    segments: c,
                                    videos: d,
                                    videoFilter: Q,
                                    options: { name: u.name || y || "CatCut_Project" },
                                  }),
                                })
                              ).json();
                              if (ye.downloadUrl)
                                (Dt(ye.downloadUrl, ye.zipName || `${u.name || "CatCut"}_media.zip`),
                                  Y(`✅ Downloaded ZIP archive successfully (${N} clips)!`));
                              else throw new Error(ye.error || "Failed to generate ZIP archive");
                            } catch (T) {
                              C(`⚠️ Download ZIP error: ${T.message || T}`);
                            } finally {
                              I(!1);
                            }
                          }
                        };
                      return n.jsxs("div", {
                        className: "space-y-2.5",
                        children: [
                          n.jsxs("div", {
                            className: "flex items-center justify-between cursor-pointer select-none group",
                            onClick: () => Ie((T) => !T),
                            children: [
                              n.jsxs("label", {
                                className: "flex items-center gap-2 cursor-pointer",
                                onClick: (T) => T.stopPropagation(),
                                children: [
                                  n.jsx("input", {
                                    type: "checkbox",
                                    checked: u.exportZip,
                                    onChange: (T) => {
                                      const ye = T.target.checked;
                                      (G((Ee) => ({ ...Ee, exportZip: ye })), Ie(ye));
                                    },
                                    className: "accent-cyan-400 cursor-pointer w-3.5 h-3.5",
                                  }),
                                  n.jsxs("span", {
                                    className: "catcut-heading-section flex items-center gap-1.5",
                                    children: [
                                      n.jsx("span", { children: v("export.exportZip") }),
                                      n.jsx("span", {
                                        className: "catcut-micro px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400",
                                        children: v("export.mediaArchive"),
                                      }),
                                    ],
                                  }),
                                ],
                              }),
                              n.jsx("button", {
                                type: "button",
                                onClick: (T) => {
                                  (T.stopPropagation(), Ie((ye) => !ye));
                                },
                                className:
                                  "p-1 text-slate-400 hover:text-white rounded cursor-pointer transition-colors",
                                children: n.jsx("svg", {
                                  className: `w-3.5 h-3.5 transition-transform ${X ? "rotate-180" : ""}`,
                                  viewBox: "0 0 24 24",
                                  fill: "none",
                                  stroke: "currentColor",
                                  strokeWidth: "2",
                                  children: n.jsx("path", { d: "M6 9l6 6 6-6" }),
                                }),
                              }),
                            ],
                          }),
                          X &&
                            n.jsx("div", {
                              className: "space-y-3 pt-1 animate-in fade-in zoom-in-95 duration-100",
                              children: n.jsxs("div", {
                                className: "bg-[#121214] rounded-xl p-3 flex flex-col gap-2.5 shadow-inner",
                                children: [
                                  n.jsxs("div", {
                                    className: "flex items-center justify-between gap-2",
                                    children: [
                                      n.jsxs("div", {
                                        className: "flex items-center gap-1.5",
                                        children: [
                                          n.jsxs("span", {
                                            className: "catcut-heading-section text-slate-200",
                                            children: ["📊 ", v("export.mediaSummary")],
                                          }),
                                          n.jsxs("span", {
                                            className:
                                              "catcut-micro px-1.5 py-0.5 rounded bg-cyan-950 text-cyan-300 font-medium",
                                            children: [N, " media"],
                                          }),
                                        ],
                                      }),
                                      n.jsx("button", {
                                        type: "button",
                                        disabled: de || N === 0,
                                        onClick: U,
                                        className: `flex items-center gap-1.5 px-3 py-1.5 rounded-lg catcut-btn-text text-white transition-all shadow-md active:scale-95 cursor-pointer ${de ? "bg-[#0088aa] opacity-90 cursor-not-allowed" : N === 0 ? "bg-[#222226] text-slate-500 cursor-not-allowed" : "bg-gradient-to-r from-[#00c8ff] to-[#0099ff] hover:brightness-110 hover:shadow-cyan-500/30 shadow-cyan-500/20"}`,
                                        children: de
                                          ? n.jsxs(n.Fragment, {
                                              children: [
                                                n.jsx(Za, { className: "w-4 h-4 animate-spin text-white" }),
                                                n.jsx("span", { children: v("export.compressingZip") }),
                                              ],
                                            })
                                          : n.jsxs(n.Fragment, {
                                              children: [
                                                n.jsxs("svg", {
                                                  className: "w-3.5 h-3.5",
                                                  viewBox: "0 0 24 24",
                                                  fill: "none",
                                                  stroke: "currentColor",
                                                  strokeWidth: "2.2",
                                                  children: [
                                                    n.jsx("path", { d: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" }),
                                                    n.jsx("polyline", { points: "7 10 12 15 17 10" }),
                                                    n.jsx("line", { x1: "12", y1: "15", x2: "12", y2: "3" }),
                                                  ],
                                                }),
                                                n.jsx("span", { children: v("export.downloadZip") }),
                                              ],
                                            }),
                                      }),
                                    ],
                                  }),
                                  n.jsxs("div", {
                                    className: "grid grid-cols-3 gap-2",
                                    children: [
                                      n.jsxs("div", {
                                        className:
                                          "bg-[#1b1b1e] rounded-xl p-2 flex flex-col items-center justify-center gap-0.5",
                                        children: [
                                          n.jsxs("div", {
                                            className: "flex items-center gap-1 catcut-meta text-slate-400",
                                            children: [
                                              n.jsx("span", { children: "🎬" }),
                                              n.jsx("span", { children: v("media.video") }),
                                            ],
                                          }),
                                          n.jsx("span", {
                                            className: "catcut-value font-bold text-cyan-400 tabular-nums",
                                            children: h,
                                          }),
                                        ],
                                      }),
                                      n.jsxs("div", {
                                        className:
                                          "bg-[#1b1b1e] rounded-xl p-2 flex flex-col items-center justify-center gap-0.5",
                                        children: [
                                          n.jsxs("div", {
                                            className: "flex items-center gap-1 catcut-meta text-slate-400",
                                            children: [
                                              n.jsx("span", { children: "🖼️" }),
                                              n.jsx("span", { children: v("media.image") }),
                                            ],
                                          }),
                                          n.jsx("span", {
                                            className: "catcut-value font-bold text-amber-400 tabular-nums",
                                            children: p,
                                          }),
                                        ],
                                      }),
                                      n.jsxs("div", {
                                        className:
                                          "bg-[#1b1b1e] rounded-xl p-2 flex flex-col items-center justify-center gap-0.5",
                                        children: [
                                          n.jsxs("div", {
                                            className: "flex items-center gap-1 catcut-meta text-slate-400",
                                            children: [
                                              n.jsx("span", { children: "🎵" }),
                                              n.jsx("span", { children: v("media.audio") }),
                                            ],
                                          }),
                                          n.jsx("span", {
                                            className: "catcut-value font-bold text-emerald-400 tabular-nums",
                                            children: b,
                                          }),
                                        ],
                                      }),
                                    ],
                                  }),
                                ],
                              }),
                            }),
                        ],
                      });
                    })(),
                  ],
                }),
              ],
            }),
            n.jsxs("div", {
              className:
                "px-6 py-3.5 bg-[#1b1b1e] flex flex-col gap-2.5 shrink-0 rounded-b-2xl relative overflow-hidden",
              children: [
                n.jsxs("div", {
                  className: "flex items-center justify-between",
                  children: [
                    n.jsxs("div", {
                      className: "flex items-center gap-2 catcut-meta",
                      children: [
                        n.jsxs("svg", {
                          className: "w-4 h-4 text-slate-400",
                          viewBox: "0 0 24 24",
                          fill: "none",
                          stroke: "currentColor",
                          strokeWidth: "2",
                          children: [
                            n.jsx("rect", { x: "2", y: "2", width: "20", height: "20", rx: "2.18", ry: "2.18" }),
                            n.jsx("line", { x1: "7", y1: "2", x2: "7", y2: "22" }),
                            n.jsx("line", { x1: "17", y1: "2", x2: "17", y2: "22" }),
                            n.jsx("line", { x1: "2", y1: "12", x2: "22", y2: "12" }),
                            n.jsx("line", { x1: "2", y1: "7", x2: "7", y2: "7" }),
                            n.jsx("line", { x1: "2", y1: "17", x2: "7", y2: "17" }),
                            n.jsx("line", { x1: "17", y1: "17", x2: "22", y2: "17" }),
                            n.jsx("line", { x1: "17", y1: "7", x2: "22", y2: "7" }),
                          ],
                        }),
                        n.jsxs("span", { children: [v("export.duration"), ": ", So(B, ee)] }),
                        n.jsx("span", { className: "mx-1", children: "|" }),
                        n.jsxs("span", { children: [v("export.size"), ": ", Ot] }),
                      ],
                    }),
                    n.jsxs("div", {
                      className: "flex items-center gap-3",
                      children: [
                        n.jsx("button", {
                          type: "button",
                          disabled: W,
                          onClick: async () => {
                            var gt;
                            if (W) return;
                            (re(!0),
                              O(1),
                              et(v("export.exporting")),
                              await new Promise((ge) => {
                                requestAnimationFrame(() => requestAnimationFrame(() => ge()));
                              }));
                            const t =
                                i.aspectRatio && i.aspectRatio !== "Original"
                                  ? i.aspectRatio
                                  : we != null && we.width && we != null && we.height
                                    ? Math.abs(we.width / we.height - 9 / 16) / (9 / 16) < 0.02
                                      ? "9:16"
                                      : Math.abs(we.width / we.height - 16 / 9) / (16 / 9) < 0.02
                                        ? "16:9"
                                        : `${we.width}:${we.height}`
                                    : M
                                      ? M.replace(/\s+/g, "").replace("/", ":")
                                      : i.orientation === "vertical"
                                        ? "9:16"
                                        : "16:9",
                              h = xe < 1 || i.orientation === "vertical" ? "vertical" : "horizontal";
                            u.exportZip && !u.exportVideo && u.exportAudio;
                            const p = !u.exportVideo && u.exportAudio,
                              b = new AbortController();
                            j.current = b;
                            const N = `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
                            Ke.current = N;
                            const U =
                                typeof ((gt = window.catcut) == null ? void 0 : gt.showItemInFolder) == "function",
                              T = (ge) => {
                                if (!(!ge || !U))
                                  try {
                                    window.catcut.showItemInFolder(ge);
                                  } catch {}
                              },
                              ye = (ge) => {
                                const Ne = Math.max(0, Math.min(85, (ge == null ? void 0 : ge.floorPct) ?? 0));
                                let Re = 1;
                                (ve.current && (clearInterval(ve.current), (ve.current = null)),
                                  (ge != null && ge.skipPrepTimer) ||
                                    (ve.current = setInterval(() => {
                                      Re < 8
                                        ? ((Re += 1),
                                          (Be.current = Math.max(Be.current, Re)),
                                          O((Ge) => Math.max(Ge, Re)))
                                        : ve.current && (clearInterval(ve.current), (ve.current = null));
                                    }, 550)),
                                  L.current && clearInterval(L.current),
                                  (L.current = setInterval(async () => {
                                    try {
                                      const Ge = await fetch(`/api/export-progress/${N}`, { signal: b.signal });
                                      if (Ge.ok) {
                                        const st = await Ge.json();
                                        if (typeof st.progress == "number" && st.progress > 0) {
                                          st.progress >= 9 &&
                                            ve.current &&
                                            (clearInterval(ve.current), (ve.current = null));
                                          const wt =
                                              Ne > 0
                                                ? Math.round(Ne + (Math.min(100, st.progress) / 100) * (99 - Ne))
                                                : Math.min(99, st.progress),
                                            ft = Math.min(99, wt);
                                          ((Be.current = Math.max(Be.current, ft)), O((Nt) => Math.max(Nt, ft)));
                                        }
                                      }
                                    } catch {}
                                  }, 120)));
                              },
                              Ee = De(u.exportTo);
                            Ee &&
                              (fetch("/api/settings", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ downloadDir: Ee }),
                              }).catch(() => {}),
                              window.dispatchEvent(
                                new CustomEvent("catcut:settings-updated", { detail: { downloadDir: Ee } }),
                              ));
                            try {
                              if (u.exportZip) {
                                const Ne = await (
                                  await fetch("/api/export-timeline-zip", {
                                    method: "POST",
                                    signal: b.signal,
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      jobId: N,
                                      projectId: A,
                                      projectName: y || u.name || "CatCut_Project",
                                      exportOptions: {
                                        ...i,
                                        aspectRatio:
                                          i != null &&
                                          i.aspectRatio &&
                                          i.aspectRatio !== "Original" &&
                                          i.aspectRatio !== "Ratio"
                                            ? i.aspectRatio
                                            : M
                                              ? M.replace(/\s+/g, "").replace("/", ":")
                                              : "16:9",
                                        orientation:
                                          (i == null ? void 0 : i.orientation) ||
                                          (M === "9:16" || (i == null ? void 0 : i.aspectRatio) === "9:16"
                                            ? "vertical"
                                            : "horizontal"),
                                        resolution: (i == null ? void 0 : i.resolution) || "1080p",
                                      },
                                      totalTimelineDuration: B,
                                      overlayClips: a,
                                      projectMediaAssets: o,
                                      segments: c,
                                      videos: d,
                                      videoFilter: Q,
                                      options: { name: u.name || y || "CatCut_Project" },
                                    }),
                                  })
                                ).json();
                                if (Ne.downloadUrl) Dt(Ne.downloadUrl, Ne.zipName || `${u.name || "CatCut"}_media.zip`);
                                else throw new Error(Ne.error || "Failed to generate ZIP archive");
                              }
                              if (p) {
                                ye();
                                const ge = (u.audioFormat || "mp3").toLowerCase(),
                                  Ne = await fetch("/api/export-video", {
                                    method: "POST",
                                    signal: b.signal,
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      jobId: N,
                                      projectId: A,
                                      overlayClips: a,
                                      projectMediaAssets: o,
                                      segments: c,
                                      videos: d,
                                      hiddenTracks: r,
                                      mutedTracks: f,
                                      options: {
                                        ...i,
                                        name: u.name,
                                        exportTo: u.exportTo,
                                        exportAudio: !0,
                                        exportVideo: !1,
                                        skipOpenFolder: U,
                                        audioFormat: u.audioFormat || "MP3",
                                        format: ge,
                                      },
                                    }),
                                  }),
                                  Re = await Ne.json();
                                if (!Ne.ok) throw new Error(Re.error || `Export failed with status ${Ne.status}`);
                                const Ge = Re.savedPath;
                                Ge
                                  ? (Y(`🎉 Exported audio successfully to: ${Ge}`), T(Ge))
                                  : Re.downloadUrl && Dt(Re.downloadUrl, `${u.name}.${ge}`);
                              } else if (u.exportVideo) {
                                const ge = String(u.resolution || "1080p").toLowerCase(),
                                  Ne =
                                    ge.includes("4k") || ge.includes("2160")
                                      ? 2160
                                      : ge.includes("2k") || ge.includes("1440")
                                        ? 1440
                                        : ge.includes("720")
                                          ? 720
                                          : ge.includes("480")
                                            ? 480
                                            : 1080,
                                  [Re, Ge] = (t || "16:9").split(/[:/]/).map(Number),
                                  st = Re > 0 && Ge > 0 ? Re / Ge : 16 / 9,
                                  wt = Math.round((st >= 1 ? Ne * st : Ne) / 2) * 2,
                                  ft = Math.round((st >= 1 ? Ne : Ne / st) / 2) * 2,
                                  Nt = parseInt(String(u.frameRate || i.fps || 30), 10) || 30;
                                try {
                                  (jo(), Co());
                                } catch {}
                                const kt = (a || []).some(
                                    (oe) =>
                                      oe &&
                                      oe.type === "effect" &&
                                      !r[oe.trackIndex] &&
                                      !oe.disabled &&
                                      oe.enabled !== !1 &&
                                      oe.duration > 0.02 &&
                                      !!aa(oe.effectId),
                                  ),
                                  Ya = kt ? 50 : 10;
                                let fa = 0;
                                const Yt = (oe) => {
                                    const Le = Math.min(Ya, Math.max(1, Math.round(oe)));
                                    ((Be.current = Math.max(Be.current, Le)), O((it) => Math.max(it, Le)));
                                  },
                                  Lt = (oe, Le = !1) =>
                                    oe.then(
                                      (it) => (
                                        (fa += 1),
                                        Yt(kt ? (Le ? Ya : 1 + Math.min(3, (fa / 5) * 3)) : 1 + (fa / 6) * 8),
                                        it
                                      ),
                                    ),
                                  Gt = typeof window < "u" ? window.__CATCUT_BOOT_PREFS__ : null,
                                  Wa = typeof navigator < "u" ? Number(navigator.deviceMemory || 0) : 0,
                                  On =
                                    typeof (Gt == null ? void 0 : Gt.isLowRamDevice) == "boolean"
                                      ? Gt.isLowRamDevice
                                      : Wa > 0 && Wa <= 4,
                                  za = () =>
                                    Lt(
                                      $o({
                                        jobId: N,
                                        overlayClips: a,
                                        mediaAssets: o,
                                        hiddenTracks: r,
                                        width: wt,
                                        height: ft,
                                        fps: Nt,
                                        signal: b.signal,
                                        onProgressFrac: (oe) => Yt(kt ? 2 + oe * 2 : 2 + oe * 7),
                                      }),
                                    ),
                                  Ka = () => Lt(Lo({ overlayClips: a, hiddenTracks: r, fps: Nt, signal: b.signal })),
                                  Ha = () =>
                                    Lt(
                                      Yo({
                                        jobId: N,
                                        overlayClips: a,
                                        mediaAssets: o,
                                        hiddenTracks: r,
                                        width: wt,
                                        height: ft,
                                        fps: Nt,
                                        signal: b.signal,
                                        onProgressFrac: (oe) => {
                                          const Le = Math.max(0, Math.min(1, oe));
                                          Yt(kt ? 4 + Le * 46 : 2 + Le * 8);
                                        },
                                      }),
                                      !0,
                                    ),
                                  Va = () =>
                                    Lt(
                                      Zo({
                                        jobId: N,
                                        overlayClips: a,
                                        mediaAssets: o,
                                        hiddenTracks: r,
                                        width: wt,
                                        height: ft,
                                        fps: Nt,
                                        signal: b.signal,
                                      }),
                                    ),
                                  Ja = () =>
                                    Lt(
                                      nr({ overlayClips: a, hiddenTracks: r, width: wt, height: ft, signal: b.signal }),
                                    ),
                                  Ga = () =>
                                    Lt(
                                      cr({
                                        overlayClips: a,
                                        hiddenTracks: r,
                                        width: wt,
                                        height: ft,
                                        fps: Nt,
                                        signal: b.signal,
                                        onProgressFrac: (oe) => {
                                          const Le = Math.max(0, Math.min(1, oe));
                                          Yt(kt ? 1 + Le * 2 : 1 + Le * 7);
                                        },
                                      }),
                                    );
                                let ma, ha, pa, xa, ba, Zt;
                                On
                                  ? ((ma = await za()),
                                    (ha = await Ka()),
                                    (pa = await Ha()),
                                    (xa = await Va()),
                                    (ba = await Ja()),
                                    (Zt = await Ga()))
                                  : ([ma, ha, pa, xa, ba, Zt] = await Promise.all([
                                      za(),
                                      Ka(),
                                      Ha(),
                                      Va(),
                                      Ja(),
                                      Ga(),
                                    ]));
                                const Dn = a.map((oe) => {
                                    if (
                                      (oe.type === "filter" || oe.type === "effect") &&
                                      (oe.filterId || oe.effectId)
                                    ) {
                                      const Le = ja(oe.filterId || oe.effectId || "");
                                      if (Le) {
                                        const it = oe.filterParams || oe.effectParams || Le.defaultParams,
                                          Qt = Le.getFFmpegFilter(it, wt, ft);
                                        if (Qt) return { ...oe, resolvedFFmpegFilter: Qt };
                                      }
                                    }
                                    return oe;
                                  }),
                                  Yn = (o || []).map((oe) => {
                                    if (!oe || typeof oe != "object") return oe;
                                    const {
                                      canonicalPoster: Le,
                                      thumbnailUrl: it,
                                      filmstrip: Qt,
                                      waveformPeaks: pr,
                                      previewDataUrl: xr,
                                      ...Wn
                                    } = oe;
                                    return Wn;
                                  });
                                (et(v("export.exporting")), ye({ floorPct: kt ? 50 : 0, skipPrepTimer: kt }));
                                const ya = await fetch("/api/export-video", {
                                    method: "POST",
                                    signal: b.signal,
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                      jobId: N,
                                      projectId: A,
                                      overlayClips: Dn,
                                      projectMediaAssets: Yn,
                                      segments: c,
                                      videos: d,
                                      hiddenTracks: r,
                                      mutedTracks: f,
                                      glTransitionSeams: ma,
                                      stickerMediaMap: ha,
                                      videoEffectOverlays: pa,
                                      preRenderedAnimClips: xa,
                                      filterTintOverlays: ba,
                                      textPngOverlays: Zt.textPngOverlays,
                                      handledTextClipIds: Zt.handledClipIds,
                                      options: {
                                        ...i,
                                        name: u.name,
                                        exportTo: u.exportTo,
                                        resolution: u.resolution,
                                        bitrate: u.bitrate || "Recommended",
                                        ...(ot === "custom" ? { customBitrateKbps: da } : {}),
                                        aspectRatio: t,
                                        orientation: h,
                                        format: u.format,
                                        skipOpenFolder: U,
                                        fps: u.frameRate === "60fps" ? 60 : 30,
                                      },
                                    }),
                                  }),
                                  qt = await ya.json();
                                if (!ya.ok) throw new Error(qt.error || `Export failed with status ${ya.status}`);
                                const ga = qt.savedPath;
                                if (
                                  (ga
                                    ? (Y(`🎉 Exported successfully to: ${ga}`), T(ga))
                                    : qt.downloadUrl && Dt(qt.downloadUrl, `${u.name}.${u.format}`),
                                  u.exportAudio)
                                ) {
                                  const oe = (u.audioFormat || "mp3").toLowerCase(),
                                    it = await (
                                      await fetch("/api/export-video", {
                                        method: "POST",
                                        signal: b.signal,
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({
                                          jobId: `${N}_audio`,
                                          projectId: A,
                                          overlayClips: a,
                                          projectMediaAssets: o,
                                          segments: c,
                                          videos: d,
                                          hiddenTracks: r,
                                          mutedTracks: f,
                                          options: {
                                            ...i,
                                            name: u.name,
                                            exportTo: u.exportTo ? u.exportTo.replace(/\.[^/.]+$/, `.${oe}`) : void 0,
                                            exportAudio: !0,
                                            exportVideo: !1,
                                            skipOpenFolder: !0,
                                            audioFormat: u.audioFormat || "MP3",
                                            format: oe,
                                          },
                                        }),
                                      })
                                    ).json();
                                  it.savedPath || (it.downloadUrl && Dt(it.downloadUrl, `${u.name}.${oe}`));
                                }
                              }
                              if (Ct) {
                                const ge = nn(Vt, Tt);
                                if (ge.trim()) {
                                  const Ne = await fetch("/api/export/captions", {
                                      method: "POST",
                                      signal: b.signal,
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({
                                        dir: Ee || void 0,
                                        name: u.name || y || "CatCut_Captions",
                                        format: Tt,
                                        content: ge,
                                      }),
                                    }),
                                    Re = await Ne.json();
                                  if (!Ne.ok) throw new Error(Re.error || "Failed to export captions");
                                  !u.exportVideo &&
                                    !u.exportAudio &&
                                    !u.exportZip &&
                                    Re.savedPath &&
                                    (Y(`🎉 Exported ${Tt} captions to: ${Re.savedPath}`), T(Re.savedPath));
                                }
                              }
                              (ve.current && clearInterval(ve.current),
                                (ve.current = null),
                                L.current && clearInterval(L.current),
                                (L.current = null),
                                (j.current = null),
                                (Ke.current = null),
                                O(100),
                                (Be.current = 100),
                                To(),
                                setTimeout(() => {
                                  (re(!1), O(0), et(""), l());
                                }, 360));
                            } catch (ge) {
                              (ve.current && clearInterval(ve.current),
                                (ve.current = null),
                                L.current && clearInterval(L.current),
                                (L.current = null),
                                (j.current = null),
                                (Ke.current = null),
                                re(!1),
                                O(0),
                                ge.name !== "AbortError" && C(`⚠️ Export error: ${ge.message || ge}`));
                            }
                          },
                          className: `px-6 py-2 text-white catcut-btn-text rounded-lg transition-all shadow-md shadow-[#00c8ff]/20 active:scale-95 cursor-pointer flex items-center justify-center gap-2 ${W ? "bg-[#0090b8] cursor-not-allowed opacity-90" : "bg-[#00c8ff] hover:bg-[#26d0ff]"}`,
                          children: W
                            ? n.jsxs(n.Fragment, {
                                children: [
                                  n.jsx(Za, { className: "w-4 h-4 animate-spin text-white" }),
                                  n.jsx("span", { children: v("export.exporting") }),
                                ],
                              })
                            : Ct && !u.exportVideo && !u.exportAudio && !u.exportZip
                              ? v("export.exportCaptionsBtn")
                              : u.exportZip && !u.exportVideo && !u.exportAudio
                                ? v("export.exportZipBtn")
                                : u.exportVideo
                                  ? v("export.exportBtn")
                                  : v("export.exportAudioBtn"),
                        }),
                        n.jsx("button", {
                          type: "button",
                          onClick: () => {
                            if (W) {
                              const t = Ke.current;
                              (ve.current && (clearInterval(ve.current), (ve.current = null)),
                                j.current && (j.current.abort(), (j.current = null)),
                                L.current && (clearInterval(L.current), (L.current = null)),
                                (Ke.current = null),
                                fetch("/api/export-cancel", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    jobId: t,
                                    audioJobId: t ? `${t}_audio` : void 0,
                                    projectId: A,
                                  }),
                                }).catch(() => {}),
                                re(!1),
                                O(0),
                                Y("⏹️ Export process cancelled."));
                            } else l();
                          },
                          className:
                            "px-5 py-2 bg-[#222226] hover:bg-[#28282c] border-0 hover:text-white text-slate-200 catcut-btn-text rounded-lg transition-all cursor-pointer shadow-sm active:scale-95",
                          children: v("export.cancel"),
                        }),
                      ],
                    }),
                  ],
                }),
                W && n.jsx(ur, { stageLabel: ht || v("export.exporting"), pctTextRef: Ve, barFillRef: qe }),
              ],
            }),
          ],
        }),
      ],
    });
  };
export { vr as ExportModal, vr as default };
