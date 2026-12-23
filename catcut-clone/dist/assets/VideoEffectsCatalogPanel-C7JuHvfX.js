import { R as te, r as o, j as a, O as ae, H as ge, X as he, G as me } from "./vendor-react-CSjxeSRk.js";
import {
  u as pe,
  g as xe,
  v as F,
  b as be,
  d as ve,
  a as ye,
  h as we,
  l as Ee,
  m as E,
  t as Se,
  p as Ce,
  o as ke,
  n as je,
  j as Ne,
  k as Fe,
  V as Ie,
  q as Te,
  r as V,
  w as U,
  M as Re,
  s as De,
  c as Pe,
  x as re,
} from "./index-JcJKhAqs.js";
import { p as se, s as ne, c as oe } from "./city-DhxADzHK.js";
import "./vendor-gl-DKnUHBoi.js";
const B = { portrait: se, street: ne, city: oe };
function ie(c) {
  return c && c in B ? B[c] : B.city;
}
const T = [
    { id: "All" },
    { id: "Trending" },
    { id: "Earth & 3D", categories: ["Earth & 3D"] },
    { id: "Camera", categories: ["Camera & Shake", "Zoom & Motion"] },
    { id: "Camera HUD", categories: ["Camera HUD & REC"] },
    { id: "Lens & Light", categories: ["Lens", "Light & Flash"] },
    { id: "Glitch & VHS", categories: ["Glitch", "Retro / VHS"] },
    { id: "Distortion", categories: ["Distortion"] },
    { id: "Weather", categories: ["Storm & Weather", "Smoke & Fog"] },
    { id: "Particles", categories: ["Particles & Nature"] },
    { id: "Nightclub", categories: ["Nightclub & Beats"] },
    { id: "Frames", categories: ["Opening & Closing", "Grid & Split", "Comic & Mosaic"] },
  ],
  L = new Map(),
  R = new Map(),
  p = [],
  O = new Set();
let X = !1,
  z = !1,
  J = !1,
  w = null;
const k = 96;
function ee(c, t) {
  L.set(c, t);
  const r = R.get(c);
  r &&
    (r.forEach((n) => {
      try {
        n();
      } catch {}
    }),
    R.delete(c));
}
function Ae(c, t, r, n) {
  if (L.get(r)) {
    n();
    return;
  }
  const y = U(t);
  if (!y || typeof document > "u") {
    (V(t), n());
    return;
  }
  w || ((w = document.createElement("canvas")), (w.width = k), (w.height = k));
  const f = w.getContext("2d");
  if (!f) {
    n();
    return;
  }
  if (
    (f.clearRect(0, 0, k, k),
    f.drawImage(y, 0, 0, k, k),
    re(y, w, c, c.previewTimeSec ?? 0.8, 3, c.defaultParams, !0),
    typeof w.toBlob == "function")
  )
    try {
      w.toBlob(
        (d) => {
          if (d && d.size > 0) {
            const b = URL.createObjectURL(d);
            ee(r, b);
          }
          n();
        },
        "image/webp",
        0.84,
      );
      return;
    } catch {}
  try {
    const d = w.toDataURL("image/webp", 0.84);
    d && d.length > 32 && ee(r, d);
  } catch {}
  n();
}
function H() {
  if (((X = !1), z || p.length === 0)) return;
  let c = 0;
  const t = p.length;
  for (; c < t && p.length > 0; ) {
    const r = p.shift();
    if (L.has(r.key)) {
      O.delete(r.key);
      continue;
    }
    if (!U(r.sampleUrl)) {
      (p.push(r), c++);
      continue;
    }
    (O.delete(r.key),
      (z = !0),
      Ae(r.item, r.sampleUrl, r.key, () => {
        ((z = !1), p.length > 0 && I());
      }));
    return;
  }
  p.length > 0 && I();
}
function I() {
  if (X || z || typeof window > "u") return;
  X = !0;
  const c = p.some((r) => r.urgent),
    t = window.requestIdleCallback;
  c
    ? typeof t == "function"
      ? t(H, { timeout: 50 })
      : globalThis.setTimeout(H, 16)
    : typeof t == "function"
      ? t(H, { timeout: 1500 })
      : globalThis.setTimeout(H, 48);
}
function ce(c, t, r) {
  const n = `${c.id}|${t}`;
  if (L.has(n)) return;
  const S = !!r;
  if (r) {
    let f = R.get(n);
    (f || ((f = new Set()), R.set(n, f)), f.add(r));
  }
  if (!O.has(n))
    (O.add(n),
      S
        ? p.unshift({ item: c, sampleUrl: t, key: n, urgent: !0 })
        : p.push({ item: c, sampleUrl: t, key: n, urgent: !1 }));
  else if (S) {
    const f = p.findIndex((d) => d.key === n);
    if (f > 0) {
      const [d] = p.splice(f, 1);
      ((d.urgent = !0), p.unshift(d));
    }
  }
  if (
    (U(t)
      ? I()
      : V(t, () => {
          I();
        }),
    r)
  )
    return () => {
      const f = R.get(n);
      f && (f.delete(r), f.size === 0 && R.delete(n));
    };
}
function Ge() {
  if (J || typeof window > "u") return;
  ((J = !0), V(se, I), V(ne, I), V(oe, I));
  const c = E.filter((r) => r.trending).slice(0, 32),
    t = c.length >= 16 ? c : E.slice(0, 32);
  for (const r of t) {
    const n = ie(r.sampleSubject ?? "portrait");
    ce(r, n);
  }
}
const Ve = te.memo(function ({ item: t, isFavorite: r, isPreviewing: n, onPreview: S, onApply: y, onToggleFav: f }) {
    const [, d] = o.useState(0),
      b = o.useRef(null),
      x = o.useRef(null),
      g = o.useRef(null),
      v = ie(t.sampleSubject ?? "portrait"),
      q = `${t.id}|${v}`,
      C = L.get(q) || null;
    (o.useEffect(() => {
      if (!C)
        return ce(t, v, () => {
          d((s) => s + 1);
        });
    }, [C, t, v]),
      o.useEffect(() => {
        if (!n) return;
        const s = (h) => {
          g.current && h.effectId === t.id && (g.current.style.left = `${(h.progress * 100).toFixed(2)}%`);
        };
        return (s(F.getState()), F.subscribeProgress(s));
      }, [n, t.id]),
      o.useEffect(
        () => () => {
          x.current !== null && cancelAnimationFrame(x.current);
        },
        [],
      ));
    const m = o.useCallback(() => {
        (x.current !== null && (cancelAnimationFrame(x.current), (x.current = null)),
          b.current && (b.current.style.opacity = "0"));
      }, []),
      j = o.useRef(0),
      M = o.useCallback(() => {
        const s = U(v),
          h = b.current;
        if (!s || !h) return;
        x.current !== null && cancelAnimationFrame(x.current);
        const Q = performance.now();
        let G = 0;
        h.style.opacity = "1";
        const D = (N) => {
          if (!document.hidden && N >= j.current && N - G >= 42) {
            G = N;
            const P = ((N - Q) / 1e3) % 4,
              A = h.getContext("2d");
            A &&
              (A.clearRect(0, 0, h.width, h.height),
              A.drawImage(s, 0, 0, h.width, h.height),
              re(s, h, t, P, 4, t.defaultParams, !0));
          }
          x.current = requestAnimationFrame(D);
        };
        x.current = requestAnimationFrame(D);
      }, [t, v]),
      $ = (s) => {
        (s.stopPropagation(), (j.current = performance.now() + 260), y(t));
      };
    return a.jsxs("div", {
      "data-video-effect-card": !0,
      draggable: !1,
      onDragStart: (s) => s.preventDefault(),
      onClick: () => S(t),
      onDoubleClick: $,
      onMouseEnter: M,
      onMouseLeave: m,
      onMouseDown: (s) => {
        if (s.button !== 0) return;
        const h = { kind: "effect", type: "effect", effectId: t.id, name: t.name, duration: 3 };
        De({
          mouseDownEvent: s,
          payload: h,
          ghostOffsetX: 38,
          ghostOffsetY: 38,
          onDragBegin: () => {
            m();
          },
          createGhostElement: () => Pe({ kind: "effect", name: t.name, durationSec: 3, posterSrc: C || v }),
        });
      },
      className: "catalog-card group flex flex-col cursor-pointer select-none",
      style: { contain: "layout paint style" },
      children: [
        a.jsxs("div", {
          className:
            "relative w-full aspect-square rounded-xl bg-[#222226] overflow-hidden flex items-center justify-center",
          children: [
            a.jsx("img", {
              src: C || v,
              alt: t.name,
              draggable: !1,
              decoding: "async",
              onError: (s) => {
                const h = s.currentTarget;
                h.src !== B.city && (h.src = B.city);
              },
              className: "w-full h-full object-cover pointer-events-none",
            }),
            a.jsx("canvas", {
              ref: b,
              width: k,
              height: k,
              className: "absolute inset-0 w-full h-full object-cover pointer-events-none",
              style: { opacity: 0 },
            }),
            n &&
              a.jsxs(a.Fragment, {
                children: [
                  a.jsx("div", {
                    className: "absolute inset-0 rounded-xl ring-1 ring-[#00c8ff] ring-inset pointer-events-none z-10",
                  }),
                  a.jsx("div", {
                    ref: g,
                    className: "absolute top-0 bottom-0 w-[1px] bg-neutral-300/90 pointer-events-none z-10",
                    style: { left: "0%" },
                  }),
                ],
              }),
            a.jsx("button", {
              type: "button",
              draggable: !1,
              onMouseDown: (s) => s.stopPropagation(),
              onDoubleClick: (s) => s.stopPropagation(),
              onClick: (s) => f(s, t.id),
              title: r ? "Remove from Favorites" : "Add to Favorites",
              className: `absolute top-1 right-1 z-20 p-0.5 rounded-full transition-opacity cursor-pointer ${r ? "bg-black/70 text-amber-400 opacity-100" : "bg-black/55 text-white/80 hover:text-amber-400 opacity-0 group-hover:opacity-100"}`,
              children: a.jsx(ae, { className: `w-2.5 h-2.5 ${r ? "fill-amber-400" : ""}` }),
            }),
            a.jsx("button", {
              type: "button",
              draggable: !1,
              onMouseDown: (s) => s.stopPropagation(),
              onDoubleClick: (s) => s.stopPropagation(),
              onClick: $,
              className: `absolute bottom-1 right-1 w-4 h-4 rounded-full flex items-center justify-center transition-all hover:scale-110 cursor-pointer shadow-md z-20 ${n ? "bg-[#00c8ff] hover:bg-[#38d7ff] text-white opacity-100" : "bg-[#00c8ff] hover:bg-[#38d7ff] text-white opacity-0 group-hover:opacity-100"}`,
              "data-catcut-tooltip": "Add to track",
              "data-tooltip-delay": "300",
              children: a.jsx(me, { className: "w-2.5 h-2.5 text-white stroke-[3.5]" }),
            }),
          ],
        }),
        a.jsx(Re, { text: t.name, className: "mt-1 text-[11px] leading-tight text-center px-0.5 text-[#a1a1aa]" }),
      ],
    });
  }),
  _e = te.memo(function ({
    currentTime: t,
    overlayClips: r,
    setOverlayClips: n,
    setSelectedOverlayId: S,
    setSelectedClipIds: y,
    saveToUndo: f,
    setStatusMessage: d,
  }) {
    const { t: b, language: x } = pe(),
      [g, v] = o.useState("Trending"),
      [q, C] = o.useState("top"),
      [m, j] = o.useState(""),
      M = o.useRef({});
    o.useEffect(() => {
      if (m.trim()) return;
      const e = M.current[g];
      e && e.scrollIntoView({ block: "nearest" });
    }, [g, m]);
    const $ = o.useCallback(
        (e) => {
          if (m.trim()) return;
          const u = T.findIndex((l) => l.id === g);
          if (u === -1) return;
          const i = e === "next" ? u + 1 : u - 1;
          i < 0 || i >= T.length || (C(e === "next" ? "top" : "bottom"), v(T[i].id));
        },
        [g, m],
      ),
      [s, h] = o.useState(() => xe().effects),
      Q = o.useSyncExternalStore(F.subscribe, F.getState),
      G = o.useRef(r);
    G.current = r;
    const D = o.useRef(t);
    ((D.current = t),
      o.useEffect(
        () => (
          be().catch(() => {}),
          ve((e) => {
            h(e.effects || []);
          })
        ),
        [],
      ));
    const N = ye();
    o.useEffect(
      () => (
        we(),
        () => {
          F.stopPreview();
        }
      ),
      [],
    );
    const P = o.useMemo(() => {
        const e = new Set(T.map((l) => l.id)),
          u = new Set();
        for (const l of T) l.categories && l.categories.forEach((_) => u.add(_));
        const i = Ee.filter((l) => !e.has(l.id) && !u.has(l.id)).map((l) => ({
          id: l.id,
          label: l.label,
          labelVi: l.labelVi,
          categories: [l.id],
        }));
        return [...T, ...i];
      }, [N]),
      A = o.useMemo(() => {
        const e = m.trim().toLowerCase();
        if (e)
          return E.filter(
            (i) =>
              i.name.toLowerCase().includes(e) ||
              i.category.toLowerCase().includes(e) ||
              i.description.toLowerCase().includes(e) ||
              (i.tags && i.tags.some((l) => l.toLowerCase().includes(e))),
          );
        if (g === "Favorites") {
          const i = new Set(s);
          return E.filter((l) => i.has(l.id));
        }
        if (g === "All") return E;
        if (g === "Trending") return E.filter((i) => i.trending).slice(0, 48);
        const u = P.find((i) => i.id === g);
        if (u != null && u.categories && u.categories.length > 0) {
          const i = new Set(u.categories);
          return E.filter((l) => i.has(l.category));
        }
        return E.filter((i) => i.category === g);
      }, [m, g, s, P, N]),
      le = o.useCallback(
        async (e, u) => {
          e.stopPropagation();
          const i = await Se(u);
          d(i ? "Added to Favorite Effects" : "Removed from Favorite Effects");
        },
        [d],
      ),
      fe = o.useCallback((e) => {
        F.togglePreview(e.id);
      }, []),
      ue = o.useCallback(
        (e) => {
          (F.stopPreview(), f());
          const u = Ce.getTime(),
            i = typeof u == "number" && !isNaN(u) ? u : D.current || 0,
            l = 3,
            _ = `vfx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          let K = 2;
          (n((Z) => {
            K = ke(i, l, Z);
            const de = {
              id: _,
              name: e.name,
              type: "effect",
              effectId: e.id,
              timelineStart: parseFloat(i.toFixed(2)),
              duration: parseFloat(l.toFixed(2)),
              trackIndex: K,
              enabled: !0,
              effectParams: { ...e.defaultParams },
            };
            return je([...Z, de]);
          }),
            Ne({ id: _, type: "effect", trackIndex: K }, { setSelectedOverlayId: S, setSelectedClipIds: y }),
            d(`Added video effect "${e.name}" to timeline`));
        },
        [f, n, S, y, d],
      ),
      Y = o.useMemo(() => new Set(s), [s]),
      W = o.useMemo(() => E.filter((e) => Y.has(e.id)).length, [Y]);
    return a.jsxs("div", {
      className: "flex-1 min-h-0 flex flex-col bg-[#1b1b1e]",
      children: [
        a.jsx("div", {
          className: "h-[36px] bg-[#222226] shrink-0 px-3 flex items-center justify-between select-none",
          children: a.jsx("h4", { className: "catcut-heading-panel", children: b("rail.effects") }),
        }),
        a.jsxs("div", {
          className: "flex-1 min-h-0 flex overflow-hidden bg-[#1b1b1e]",
          children: [
            a.jsxs("div", {
              className: "w-[116px] border-r border-[#28282c] bg-[#1b1b1e] flex flex-col shrink-0 select-none",
              children: [
                a.jsx("div", {
                  className: "h-[44px] px-1.5 border-b border-[#28282c] flex items-center shrink-0",
                  children: a.jsxs("button", {
                    type: "button",
                    onClick: () => {
                      (C("top"), v("Favorites"), j(""));
                    },
                    className: `w-full h-7 px-2 rounded-lg flex items-center gap-1.5 text-left catcut-control transition-colors cursor-pointer ${g === "Favorites" && !m ? "bg-[#28282d] text-[#00c8ff] font-medium" : "text-[#a1a1aa] hover:text-[#e4e4e7] hover:bg-[#232328]"}`,
                    children: [
                      a.jsx(ae, {
                        className: `w-3 h-3 shrink-0 ${g === "Favorites" && !m ? "text-amber-400 fill-amber-400" : "text-[#71717a]"}`,
                      }),
                      a.jsx("span", { className: "truncate", children: b("catalog.favorites") }),
                      W > 0 &&
                        a.jsx("span", {
                          className: "ml-auto catcut-micro text-[#71717a] font-mono shrink-0",
                          children: W,
                        }),
                    ],
                  }),
                }),
                a.jsx("div", {
                  className: "flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col py-1.5 gap-0.5",
                  children: P.map((e) => {
                    const u = g === e.id && !m;
                    return a.jsx(
                      "button",
                      {
                        ref: (i) => {
                          M.current[e.id] = i;
                        },
                        type: "button",
                        onClick: () => {
                          (C("top"), v(e.id), j(""));
                        },
                        className: `mx-1.5 px-2 py-[5px] rounded-lg text-left catcut-control transition-colors cursor-pointer truncate shrink-0 ${u ? "bg-[#28282d] text-[#00c8ff] font-medium" : "text-[#a1a1aa] hover:text-[#e4e4e7] hover:bg-[#232328]"}`,
                        children: x === "vi" && e.labelVi ? e.labelVi : Fe(e.label || e.id, x),
                      },
                      e.id,
                    );
                  }),
                }),
              ],
            }),
            a.jsxs("div", {
              className: "flex-1 min-h-0 flex flex-col bg-[#1b1b1e] overflow-hidden",
              children: [
                a.jsx("div", {
                  className: "h-[44px] px-2 border-b border-[#28282c] flex items-center shrink-0",
                  children: a.jsxs("div", {
                    className: "relative flex items-center w-full",
                    children: [
                      a.jsx(ge, { className: "w-3.5 h-3.5 absolute left-2.5 text-[#71717a] pointer-events-none" }),
                      a.jsx("input", {
                        type: "text",
                        value: m,
                        onChange: (e) => j(e.target.value),
                        placeholder: b("catalog.searchEffects"),
                        className:
                          "w-full h-7 pl-8 pr-7 bg-[#252528] border-0 rounded-lg text-[#e4e4e7] catcut-control placeholder:text-[#71717a] outline-none transition-colors",
                      }),
                      m &&
                        a.jsx("button", {
                          type: "button",
                          onClick: () => j(""),
                          className: "absolute right-2 text-[#8e8e93] hover:text-[#e4e4e7] p-0.5 cursor-pointer",
                          children: a.jsx(he, { className: "w-3 h-3" }),
                        }),
                    ],
                  }),
                }),
                a.jsx(Ie, {
                  items: A,
                  columns: 4,
                  gapX: 8,
                  gapY: 10,
                  labelHeight: 20,
                  overscanRows: 3,
                  paddingX: 10,
                  paddingY: 10,
                  resetScrollKey: `${g}:${m}`,
                  initialScrollEdge: q,
                  onEdgeOverscroll: $,
                  getItemKey: (e) => e.id,
                  renderItem: (e) =>
                    a.jsx(Ve, {
                      item: e,
                      isFavorite: Y.has(e.id),
                      isPreviewing: Q.effectId === e.id,
                      onPreview: fe,
                      onApply: ue,
                      onToggleFav: le,
                    }),
                  emptyState: a.jsxs("div", {
                    className: "h-40 flex flex-col items-center justify-center text-center p-4 text-[#71717a] gap-1.5",
                    children: [
                      a.jsx(Te, { className: "w-6 h-6 text-[#52525b] mb-1" }),
                      a.jsx("span", {
                        className: "catcut-body text-[#a1a1aa] font-medium",
                        children: b("catalog.noEffects"),
                      }),
                    ],
                  }),
                }),
              ],
            }),
          ],
        }),
      ],
    });
  });
export { _e as VideoEffectsCatalogPanel, _e as default, Ge as prebakeInitialVideoEffectThumbs };
