import { R, r as o, j as t, O as D, G as Y, H as q, X } from "./vendor-react-CSjxeSRk.js";
import {
  M as B,
  s as H,
  c as K,
  u as Q,
  E as F,
  f as u,
  a as J,
  g as W,
  h as Z,
  b as U,
  d as ee,
  e as te,
  t as ae,
  p as se,
  i as re,
  n as oe,
  j as ne,
  D as A,
  k as le,
  V as ie,
  F as ce,
} from "./index-JcJKhAqs.js";
import { c as de, s as fe, p as ue } from "./city-DhxADzHK.js";
import "./vendor-gl-DKnUHBoi.js";
const pe = { portrait: ue, street: fe, city: de },
  me = R.memo(function ({ item: r, isFavorite: h, isActive: d, onSelect: y, onApply: w, onToggleFav: j }) {
    const c = o.useRef(null);
    o.useEffect(() => {
      if (!d) return;
      let s = 0;
      const l = performance.now(),
        m = 2500,
        v = (N) => {
          const E = (N - l) / m;
          if (E >= 1) {
            (c.current && (c.current.style.left = "100%"), u.stopPreview());
            return;
          }
          (c.current && (c.current.style.left = `${(E * 100).toFixed(2)}%`), (s = requestAnimationFrame(v)));
        };
      return ((s = requestAnimationFrame(v)), () => cancelAnimationFrame(s));
    }, [d]);
    const p = (s) => {
        (s.stopPropagation(), y(r.id));
      },
      b = (s) => {
        (s.stopPropagation(), u.stopPreview(), w(r));
      },
      i = o.useMemo(() => r.getCssFilter(r.defaultParams) || void 0, [r]),
      f = o.useMemo(() => (r.getCssOverlay ? r.getCssOverlay(r.defaultParams) : null), [r]),
      C = pe[r.sampleSubject ?? "portrait"];
    return t.jsxs("div", {
      "data-effect-card": !0,
      draggable: !1,
      onDragStart: (s) => s.preventDefault(),
      onClick: p,
      onDoubleClick: b,
      onMouseDown: (s) => {
        if (s.button !== 0) return;
        const l = { kind: "filter", type: "filter", filterId: r.id, effectId: r.id, name: r.name, duration: 3 };
        H({
          mouseDownEvent: s,
          payload: l,
          ghostOffsetX: 38,
          ghostOffsetY: 38,
          createGhostElement: () => K({ kind: "filter", name: r.name, durationSec: 3, posterSrc: C }),
        });
      },
      className: "catalog-card group flex flex-col cursor-pointer select-none",
      style: { contain: "layout paint style" },
      children: [
        t.jsxs("div", {
          className:
            "relative w-full aspect-square rounded-xl bg-[#222226] overflow-hidden flex items-center justify-center",
          children: [
            t.jsx("img", {
              src: C,
              alt: r.name,
              draggable: !1,
              decoding: "async",
              style: { filter: i },
              className: "w-full h-full object-cover pointer-events-none",
            }),
            f && t.jsx("div", { className: f.className || "absolute inset-0 pointer-events-none", style: f.style }),
            d &&
              t.jsxs(t.Fragment, {
                children: [
                  t.jsx("div", {
                    className: "absolute inset-0 rounded-xl ring-1 ring-[#00c8ff] ring-inset pointer-events-none z-10",
                  }),
                  t.jsx("div", {
                    ref: c,
                    className: "absolute top-0 bottom-0 w-[1px] bg-neutral-300/90 pointer-events-none z-10",
                    style: { left: "0%" },
                  }),
                ],
              }),
            t.jsx("button", {
              type: "button",
              draggable: !1,
              onMouseDown: (s) => s.stopPropagation(),
              onDoubleClick: (s) => s.stopPropagation(),
              onClick: (s) => j(s, r.id),
              className: `absolute top-1 right-1 p-0.5 rounded-full transition-opacity cursor-pointer z-20 ${h ? "bg-black/70 text-amber-400 opacity-100" : "bg-black/55 text-white/80 hover:text-amber-400 opacity-0 group-hover:opacity-100"}`,
              children: t.jsx(D, { className: `w-2.5 h-2.5 ${h ? "fill-amber-400" : ""}` }),
            }),
            t.jsx("button", {
              type: "button",
              draggable: !1,
              onMouseDown: (s) => s.stopPropagation(),
              onDoubleClick: (s) => s.stopPropagation(),
              onClick: b,
              className: `absolute bottom-1 right-1 w-4 h-4 rounded-full flex items-center justify-center transition-all hover:scale-110 cursor-pointer shadow-md z-20 ${d ? "bg-[#00c8ff] hover:bg-[#38d7ff] text-white opacity-100" : "bg-[#00c8ff] hover:bg-[#38d7ff] text-white opacity-0 group-hover:opacity-100"}`,
              "data-catcut-tooltip": "Add to track",
              "data-tooltip-delay": "300",
              children: t.jsx(Y, { className: "w-2.5 h-2.5 text-white stroke-[3.5]" }),
            }),
          ],
        }),
        t.jsx(B, { text: r.name, className: "mt-1 text-[11px] leading-tight px-0.5 text-[#a1a1aa]" }),
      ],
    });
  }),
  ve = R.memo(function ({
    overlayClips: r,
    setOverlayClips: h,
    setSelectedOverlayId: d,
    setSelectedClipIds: y,
    currentTime: w = 0,
    saveToUndo: j,
    setStatusMessage: c,
  }) {
    const { t: p, language: b } = Q(),
      [i, f] = o.useState("Trending"),
      [C, s] = o.useState("top"),
      [l, m] = o.useState(""),
      v = o.useRef({});
    o.useEffect(() => {
      if (l.trim()) return;
      const e = v.current[i];
      e && e.scrollIntoView({ block: "nearest" });
    }, [i, l]);
    const N = o.useCallback(
        (e) => {
          if (l.trim()) return;
          const a = F.indexOf(i);
          if (a === -1) return;
          const n = e === "next" ? a + 1 : a - 1;
          n < 0 || n >= F.length || (s(e === "next" ? "top" : "bottom"), f(F[n]));
        },
        [i, l],
      ),
      E = o.useSyncExternalStore(u.subscribe, u.getState),
      $ = J(),
      [x, S] = o.useState(() => W().effects);
    (o.useEffect(
      () => () => {
        u.stopPreview();
      },
      [],
    ),
      o.useEffect(() => (Z(), U().then((a) => S(a.effects)), ee((a) => S(a.effects))), []));
    const L = o.useRef(r);
    L.current = r;
    const P = o.useRef(w);
    P.current = w;
    const _ = o.useMemo(() => {
        let e = te;
        if (l.trim()) {
          const a = l.toLowerCase().trim();
          e = e.filter(
            (n) =>
              n.name.toLowerCase().includes(a) ||
              n.category.toLowerCase().includes(a) ||
              n.description.toLowerCase().includes(a),
          );
        } else if (i === "Favorites") {
          const a = new Set(x);
          e = e.filter((n) => a.has(n.id));
        } else if (i === "All") {
          const a = e.filter((g) => g.trending),
            n = e.filter((g) => !g.trending);
          e = [...a, ...n];
        } else i === "Trending" ? (e = e.filter((a) => a.trending)) : (e = e.filter((a) => a.category === i));
        return e;
      }, [l, i, x, $]),
      G = o.useCallback(
        async (e, a) => {
          e.stopPropagation();
          const n = await ae(a);
          c(n ? "⭐ Added to Favorite Effects" : "Removed from Favorite Effects");
        },
        [c],
      ),
      O = o.useCallback(
        (e) => {
          j();
          const a = se.getTime(),
            n = typeof a == "number" && !isNaN(a) ? a : P.current || 0,
            g = 3,
            I = `flt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          let k = 2;
          (u.stopPreview(),
            h((T) => {
              k = re(n, g, T);
              const V = {
                id: I,
                name: e.name,
                type: "filter",
                filterId: e.id,
                effectId: e.id,
                timelineStart: parseFloat(n.toFixed(2)),
                duration: parseFloat(g.toFixed(2)),
                trackIndex: k,
                enabled: !0,
                filterParams: { ...e.defaultParams },
                effectParams: { ...e.defaultParams },
              };
              return oe([...T, V]);
            }),
            ne({ id: I, type: "filter", trackIndex: k }, { setSelectedOverlayId: d, setSelectedClipIds: y }),
            c(`Added filter "${e.name}" to timeline`));
        },
        [j, h, d, y, c],
      ),
      z = o.useMemo(() => new Set(x), [x]);
    return t.jsxs("div", {
      className: "flex-1 min-h-0 flex flex-col bg-[#1b1b1e]",
      children: [
        t.jsx("div", {
          className: "h-[36px] bg-[#222226] shrink-0 px-3 flex items-center justify-between select-none",
          children: t.jsx("h4", { className: "catcut-heading-panel", children: p("rail.filters") }),
        }),
        t.jsxs("div", {
          className: "flex-1 min-h-0 flex overflow-hidden bg-[#1b1b1e]",
          children: [
            t.jsxs("div", {
              className: "w-[116px] border-r border-[#28282c] bg-[#1b1b1e] flex flex-col shrink-0 select-none",
              children: [
                t.jsx("div", {
                  className: "h-[44px] px-1.5 border-b border-[#28282c] flex items-center shrink-0",
                  children: t.jsxs("button", {
                    type: "button",
                    onClick: () => {
                      (s("top"), f("Favorites"), m(""));
                    },
                    className: `w-full h-7 px-2 rounded-lg flex items-center gap-1.5 text-left catcut-control transition-colors cursor-pointer ${i === "Favorites" && !l ? "bg-[#28282d] text-[#00c8ff] font-medium" : "text-[#a1a1aa] hover:text-[#e4e4e7] hover:bg-[#232328]"}`,
                    children: [
                      t.jsx(D, {
                        className: `w-3 h-3 shrink-0 ${i === "Favorites" && !l ? "text-amber-400 fill-amber-400" : "text-[#71717a]"}`,
                      }),
                      t.jsx("span", { className: "truncate", children: p("catalog.favorites") }),
                      x.length > 0 &&
                        t.jsx("span", {
                          className: "ml-auto catcut-micro text-[#71717a] font-mono shrink-0",
                          children: x.length,
                        }),
                    ],
                  }),
                }),
                t.jsx("div", {
                  className: "flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col py-1.5 gap-0.5",
                  children: F.map((e) => {
                    const a = i === e && !l;
                    return t.jsx(
                      "button",
                      {
                        ref: (n) => {
                          v.current[e] = n;
                        },
                        type: "button",
                        onClick: () => {
                          (s("top"), f(e), m(""));
                        },
                        className: `mx-1.5 px-2 py-[5px] rounded-lg text-left catcut-control transition-colors cursor-pointer truncate shrink-0 ${a ? "bg-[#28282d] text-[#00c8ff] font-medium" : "text-[#a1a1aa] hover:text-[#e4e4e7] hover:bg-[#232328]"}`,
                        children: b === "vi" && A.get(e) ? A.get(e) : le(e, b),
                      },
                      e,
                    );
                  }),
                }),
              ],
            }),
            t.jsxs("div", {
              className: "flex-1 min-h-0 flex flex-col bg-[#1b1b1e] overflow-hidden",
              children: [
                t.jsx("div", {
                  className: "h-[44px] px-2 border-b border-[#28282c] flex items-center shrink-0",
                  children: t.jsxs("div", {
                    className: "relative flex items-center w-full",
                    children: [
                      t.jsx(q, { className: "w-3.5 h-3.5 absolute left-2.5 text-[#71717a] pointer-events-none" }),
                      t.jsx("input", {
                        type: "text",
                        value: l,
                        onChange: (e) => m(e.target.value),
                        placeholder: p("catalog.searchFilters"),
                        className:
                          "w-full h-7 pl-8 pr-7 bg-[#252528] border-0 rounded-lg text-[#e4e4e7] catcut-control placeholder:text-[#71717a] outline-none transition-colors",
                      }),
                      l &&
                        t.jsx("button", {
                          type: "button",
                          onClick: () => m(""),
                          className: "absolute right-2 text-[#8e8e93] hover:text-[#e4e4e7] p-0.5 cursor-pointer",
                          children: t.jsx(X, { className: "w-3 h-3" }),
                        }),
                    ],
                  }),
                }),
                t.jsx(ie, {
                  items: _,
                  columns: 4,
                  gapX: 8,
                  gapY: 10,
                  labelHeight: 20,
                  overscanRows: 3,
                  paddingX: 10,
                  paddingY: 10,
                  resetScrollKey: `${i}:${l}`,
                  initialScrollEdge: C,
                  onEdgeOverscroll: N,
                  getItemKey: (e) => e.id,
                  renderItem: (e) =>
                    t.jsx(me, {
                      item: e,
                      isFavorite: z.has(e.id),
                      isActive: E.filterId === e.id,
                      onSelect: (a) => u.togglePreview(a),
                      onApply: O,
                      onToggleFav: G,
                    }),
                  emptyState: t.jsxs("div", {
                    className: "h-40 flex flex-col items-center justify-center text-center p-4 text-[#71717a] gap-1.5",
                    children: [
                      t.jsx(ce, { className: "w-6 h-6 text-[#52525b] mb-1" }),
                      t.jsx("span", {
                        className: "catcut-body text-[#a1a1aa] font-medium",
                        children: p("catalog.noFilters"),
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
export { me as EffectCard, ve as EffectsCatalogPanel };
