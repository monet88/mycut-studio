import { r as p } from "./vendor-react-CSjxeSRk.js";
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Tracks which remote Cloudflare R2 binary assets (`audio/*`, `stickers/*`)
 * are already permanently cached on disk vs not yet downloaded, powering
 * CapCut's exact Download (↓) -> Spinner -> Add (+) state machine.
 */ let l = !1,
  i = null;
const n = new Set(),
  a = new Set(),
  f = new Set();
let d = 0;
function o() {
  ((d += 1),
    f.forEach((e) => {
      try {
        e();
      } catch {}
    }));
}
function y(e) {
  return (
    f.add(e),
    () => {
      f.delete(e);
    }
  );
}
function h() {
  return d;
}
function m() {
  return p.useSyncExternalStore(y, h, h);
}
function c(e) {
  if (!e) return null;
  const t = e.split("?")[0].trim();
  if (t.startsWith("data:") || t.startsWith("blob:") || t.startsWith("http://") || t.startsWith("https://"))
    return null;
  const r = t.replace(/^\/public\//, "").replace(/^\/+/, "");
  return /^audio\/(music|sfx)\/[^/]+\.(mp3|wav|ogg|m4a)$/i.test(r) ||
    /^stickers\/([^/]+\/)?[^/]+\.(png|jpg|jpeg|webp|gif|svg)$/i.test(r)
    ? r
    : null;
}
function w(e = !1) {
  if (l && !e) return Promise.resolve();
  if (i && !e) return i;
  const t = (async () => {
    try {
      const r = await fetch("/api/r2/cache-status", { cache: "no-store" });
      if (!r.ok) return;
      const s = await r.json();
      if (Array.isArray(s == null ? void 0 : s.audio)) for (const u of s.audio) n.add(String(u));
      if (Array.isArray(s == null ? void 0 : s.stickers)) for (const u of s.stickers) n.add(String(u));
      ((l = !0), o());
    } catch {
    } finally {
      i === t && (i = null);
    }
  })();
  return ((i = t), t);
}
function A(e) {
  const t = c(e);
  return !t || !l ? !0 : n.has(t);
}
function R(e) {
  const t = c(e);
  return t ? a.has(t) : !1;
}
function S(e) {
  const t = c(e);
  t && (!n.has(t) || a.has(t)) && (n.add(t), a.delete(t), o());
}
async function k(e) {
  const t = c(e);
  if (!t || n.has(t)) return !0;
  if (a.has(t)) return !1;
  (a.add(t), o());
  try {
    const r = await fetch("/api/r2/prefetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ relPath: t }),
      }),
      s = await r.json().catch(() => null);
    return r.ok && s != null && s.ok ? (n.add(t), !0) : !1;
  } catch {
    return !1;
  } finally {
    (a.delete(t), o());
  }
}
export { R as a, k as d, w as e, A as i, S as m, m as u };
