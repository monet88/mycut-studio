import {
  R as $,
  r as o,
  j as e,
  O as L,
  H,
  X as q,
  k as B,
  aa as Q,
  a4 as J,
  G as W,
} from "./vendor-react-CSjxeSRk.js";
import {
  u as V,
  a as Z,
  S as E,
  g as ee,
  y as i,
  h as te,
  b as ae,
  d as se,
  z as oe,
  A as re,
  p as ne,
  B as le,
  C as _,
  n as ce,
  j as ie,
  k as de,
  V as ue,
  M as fe,
  s as pe,
  c as ge,
} from "./index-JcJKhAqs.js";
import { e as xe, u as he, i as me, a as be, d as ve } from "./r2AssetCacheStore-Co2gKM4x.js";
import "./vendor-gl-DKnUHBoi.js";
const ke = $.memo(function ({ item: s, isFavorite: v, isPreviewing: f, onPreview: S, onAdd: j, onToggleFav: C }) {
    const { t: h } = V(),
      [l, k] = o.useState(!1),
      [N, b] = o.useState(null),
      p = o.useRef(null);
    (o.useEffect(() => {
      if (!s.animated || !s.renderSvg) {
        b(null);
        return;
      }
      if (!l && !f) {
        b(null);
        return;
      }
      let a = 0;
      const g = performance.now(),
        x = (s.loopDuration || 1.5) * 1e3,
        I = (D) => {
          const P = ((D - g) % x) / x;
          (b(s.renderSvg(P)), (a = requestAnimationFrame(I)));
        };
      return ((a = requestAnimationFrame(I)), () => cancelAnimationFrame(a));
    }, [l, f, s]),
      o.useEffect(() => {
        if (!f) return;
        const a = (g) => {
          p.current && g.stickerId === s.id && (p.current.style.left = `${(g.progress * 100).toFixed(2)}%`);
        };
        return (a(i.getState()), i.subscribe(a));
      }, [f, s.id]));
    const w = o.useMemo(() => _(s), [s]);
    he();
    const y = s.kind !== "image" || me(s.imageUrl),
      r = !y && be(s.imageUrl),
      m = (a) => {
        if ((a.stopPropagation(), !y)) {
          ve(s.imageUrl);
          return;
        }
        j(s);
      };
    return e.jsxs("div", {
      "data-sticker-card": !0,
      draggable: !1,
      onDragStart: (a) => a.preventDefault(),
      onClick: () => S(s),
      onDoubleClick: m,
      onMouseEnter: () => k(!0),
      onMouseLeave: () => k(!1),
      onMouseDown: (a) => {
        if (a.button !== 0) return;
        const g = s.imageUrl || w,
          x = {
            kind: "sticker",
            type: "sticker",
            stickerId: s.id,
            stickerKind: s.kind,
            name: s.name,
            url: g,
            duration: 3,
          };
        pe({
          mouseDownEvent: a,
          payload: x,
          ghostOffsetX: 38,
          ghostOffsetY: 38,
          createGhostElement: () => ge({ kind: "sticker", name: s.name, durationSec: 3, posterSrc: g }),
        });
      },
      className: "catalog-card group flex flex-col cursor-pointer select-none",
      style: { contain: "layout paint style" },
      children: [
        e.jsxs("div", {
          className: `relative w-full aspect-square rounded-xl bg-[#26262a] overflow-hidden flex items-center justify-center p-2 transition-colors ${f ? "ring-1 ring-[#00c8ff] ring-inset bg-[#2c2c32]" : "hover:bg-[#2c2c32]"}`,
          children: [
            N
              ? e.jsx("div", {
                  className:
                    "w-full h-full flex items-center justify-center pointer-events-none [&>svg]:w-full [&>svg]:h-full [&>svg]:object-contain",
                  dangerouslySetInnerHTML: { __html: N },
                })
              : e.jsx("img", {
                  src: w,
                  alt: s.name,
                  draggable: !1,
                  decoding: "async",
                  className: "w-full h-full object-contain pointer-events-none",
                }),
            f &&
              e.jsx("div", {
                ref: p,
                className: "absolute top-0 bottom-0 w-[1px] bg-neutral-300/90 pointer-events-none z-10",
                style: { left: "0%" },
              }),
            e.jsx("button", {
              type: "button",
              draggable: !1,
              onMouseDown: (a) => a.stopPropagation(),
              onDoubleClick: (a) => a.stopPropagation(),
              onClick: (a) => C(a, s.id),
              "data-catcut-tooltip": h(v ? "catalog.removeFromFavorites" : "catalog.addToFavorites"),
              "data-tooltip-delay": "300",
              className: `absolute top-1 right-1 w-5 h-5 rounded-full flex items-center justify-center transition-opacity cursor-pointer z-20 ${v ? "bg-black/60 text-amber-400 opacity-100" : "bg-black/50 text-[var(--ui-milky)] hover:text-amber-300 opacity-0 group-hover:opacity-100"}`,
              children: e.jsx(L, { className: `w-3 h-3 ${v ? "fill-amber-400" : ""}` }),
            }),
            y
              ? e.jsx("button", {
                  type: "button",
                  draggable: !1,
                  onMouseDown: (a) => a.stopPropagation(),
                  onDoubleClick: (a) => a.stopPropagation(),
                  onClick: m,
                  "data-catcut-tooltip": h("catalog.addToTrack"),
                  "data-tooltip-delay": "300",
                  className: `absolute bottom-1 right-1 w-4 h-4 rounded-full flex items-center justify-center shadow-md transition-opacity hover:scale-110 cursor-pointer z-20 ${f ? "bg-[#00c8ff] hover:bg-[#38d7ff] text-white opacity-100" : "bg-[#00c8ff] hover:bg-[#38d7ff] text-white opacity-0 group-hover:opacity-100"}`,
                  children: e.jsx(W, { className: "w-2.5 h-2.5 text-white stroke-[3.5]" }),
                })
              : e.jsx("button", {
                  type: "button",
                  draggable: !1,
                  onMouseDown: (a) => a.stopPropagation(),
                  onDoubleClick: (a) => a.stopPropagation(),
                  onClick: m,
                  "data-catcut-tooltip": h(r ? "catalog.downloading" : "catalog.download"),
                  "data-tooltip-delay": "300",
                  className:
                    "absolute bottom-1 right-1 w-5 h-5 rounded-lg flex items-center justify-center text-[var(--ui-milky)] hover:text-white transition-colors cursor-pointer z-20 opacity-100 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]",
                  children: r
                    ? e.jsx(Q, { className: "w-3.5 h-3.5 text-[var(--ui-milky)] animate-spin" })
                    : e.jsx(J, { className: "w-3.5 h-3.5 stroke-[2]" }),
                }),
          ],
        }),
        e.jsx(fe, { text: s.name, className: "mt-1 text-center catcut-micro text-[#a1a1aa] leading-tight" }),
      ],
    });
  }),
  Ce = $.memo(function ({
    currentTime: s,
    overlayClips: v,
    setOverlayClips: f,
    setSelectedClipId: S,
    setSelectedClipIds: j,
    setStatusMessage: C,
    saveToUndo: h,
  }) {
    const [l, k] = o.useState("trending"),
      [N, b] = o.useState("top"),
      { t: p, language: w } = V(),
      y = Z(),
      [r, m] = o.useState(""),
      a = o.useRef({});
    o.useEffect(() => {
      if (r.trim()) return;
      const t = a.current[l];
      t && t.scrollIntoView({ block: "nearest" });
    }, [l, r]);
    const g = o.useCallback(
        (t) => {
          if (r.trim()) return;
          const n = E.findIndex((u) => u.id === l);
          if (n === -1) return;
          const d = t === "next" ? n + 1 : n - 1;
          d < 0 || d >= E.length || (b(t === "next" ? "top" : "bottom"), k(E[d].id));
        },
        [l, r],
      ),
      [x, I] = o.useState(() => ee().stickers || []),
      [D, P] = o.useState(() => i.getState().stickerId),
      O = o.useRef(v);
    O.current = v;
    const F = o.useRef(s);
    ((F.current = s),
      o.useEffect(() => {
        (te(), xe(), ae());
        const t = se((u) => {
            I(u.stickers || []);
          }),
          n = i.subscribe((u) => {
            P((c) => (c === u.stickerId ? c : u.stickerId));
          }),
          d = (u) => {
            if (!i.getState().stickerId) return;
            const c = u.target;
            (c != null && c.closest("[data-sticker-card]")) ||
              (c != null && c.closest("[data-sticker-preview-pill]")) ||
              i.stopPreview();
          };
        return (
          window.addEventListener("mousedown", d, !0),
          () => {
            (t(), n(), window.removeEventListener("mousedown", d, !0), i.stopPreview());
          }
        );
      }, []));
    const R = o.useMemo(() => new Set(x), [x]),
      U = o.useMemo(() => oe(l, r, R), [l, r, R, y]),
      G = o.useCallback((t, n) => {
        (t.stopPropagation(), re(n));
      }, []),
      X = o.useCallback((t) => {
        i.getState().stickerId === t.id ? i.togglePlay() : i.startPreview(t.id);
      }, []),
      K = o.useCallback(
        (t) => {
          (h(), i.stopPreview());
          const n = ne.getTime(),
            d = typeof n == "number" && !isNaN(n) ? n : F.current || 0,
            u = 3,
            c = `stk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            T = t.defaultScale ?? 100;
          let A = 2;
          (f((M) => {
            A = le(d, u, M);
            const Y = {
              id: c,
              name: t.name,
              type: "sticker",
              stickerId: t.id,
              stickerKind: t.kind,
              url: t.imageUrl || _(t),
              timelineStart: parseFloat(d.toFixed(2)),
              duration: u,
              trackIndex: A,
              scale: T,
              scaleX: T,
              scaleY: T,
              uniformScale: !0,
              positionX: 0,
              positionY: 0,
              rotate: 0,
              opacity: 100,
              enabled: !0,
            };
            return ce([...M, Y]);
          }),
            ie({ id: c, type: "sticker", trackIndex: A }, { setSelectedOverlayId: S, setSelectedClipIds: j }),
            C(`Added sticker "${t.name}" to timeline`));
        },
        [h, f, S, j, C],
      );
    return e.jsxs("div", {
      className: "flex-1 min-h-0 flex flex-col bg-[#1b1b1e]",
      children: [
        e.jsxs("div", {
          className: "h-[36px] bg-[#222226] shrink-0 px-3 flex items-center justify-between select-none",
          children: [
            e.jsx("h4", { className: "catcut-heading-panel", children: p("rail.stickers") }),
            D &&
              e.jsx("button", {
                type: "button",
                onClick: () => i.stopPreview(),
                className: "catcut-micro text-[#00c8ff] hover:text-white transition-colors cursor-pointer",
                children: p("catalog.stopPreview"),
              }),
          ],
        }),
        e.jsxs("div", {
          className: "flex-1 min-h-0 flex overflow-hidden bg-[#1b1b1e]",
          children: [
            e.jsxs("div", {
              className: "w-[116px] border-r border-[#28282c] bg-[#1b1b1e] flex flex-col shrink-0 select-none",
              children: [
                e.jsx("div", {
                  className: "h-[44px] px-1.5 border-b border-[#28282c] flex items-center shrink-0",
                  children: e.jsxs("button", {
                    type: "button",
                    onClick: () => {
                      (b("top"), k("favorites"), m(""));
                    },
                    className: `w-full h-7 px-2 rounded-lg flex items-center gap-1.5 text-left catcut-control transition-colors cursor-pointer ${l === "favorites" && !r ? "bg-[#28282d] text-[#00c8ff] font-medium" : "text-[#a1a1aa] hover:text-[#e4e4e7] hover:bg-[#232328]"}`,
                    children: [
                      e.jsx(L, {
                        className: `w-3 h-3 shrink-0 ${l === "favorites" && !r ? "text-amber-400 fill-amber-400" : "text-[#71717a]"}`,
                      }),
                      e.jsx("span", { className: "truncate", children: p("catalog.favorites") }),
                      x.length > 0 &&
                        e.jsx("span", {
                          className: "ml-auto catcut-micro text-[#71717a] font-mono shrink-0",
                          children: x.length,
                        }),
                    ],
                  }),
                }),
                e.jsx("div", {
                  className: "flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col py-1.5 gap-0.5",
                  children: E.map((t) => {
                    const n = l === t.id && !r;
                    return e.jsx(
                      "button",
                      {
                        ref: (d) => {
                          a.current[t.id] = d;
                        },
                        type: "button",
                        onClick: () => {
                          (b("top"), k(t.id), m(""));
                        },
                        className: `mx-1.5 px-2 py-[5px] rounded-lg text-left catcut-control transition-colors cursor-pointer truncate shrink-0 ${n ? "bg-[#28282d] text-[#00c8ff] font-medium" : "text-[#a1a1aa] hover:text-[#e4e4e7] hover:bg-[#232328]"}`,
                        children: w === "vi" && t.labelVi ? t.labelVi : de(t.label, w),
                      },
                      t.id,
                    );
                  }),
                }),
              ],
            }),
            e.jsxs("div", {
              className: "flex-1 min-h-0 flex flex-col bg-[#1b1b1e] overflow-hidden",
              children: [
                e.jsx("div", {
                  className: "h-[44px] px-2 border-b border-[#28282c] flex items-center shrink-0",
                  children: e.jsxs("div", {
                    className: "relative flex items-center w-full",
                    children: [
                      e.jsx(H, { className: "w-3.5 h-3.5 absolute left-2.5 text-[#71717a] pointer-events-none" }),
                      e.jsx("input", {
                        type: "text",
                        value: r,
                        onChange: (t) => m(t.target.value),
                        placeholder: p("catalog.searchStickers"),
                        className:
                          "w-full h-7 pl-8 pr-7 bg-[#252528] border-0 rounded-lg text-[#e4e4e7] catcut-control placeholder:text-[#71717a] outline-none transition-colors",
                      }),
                      r &&
                        e.jsx("button", {
                          type: "button",
                          onClick: () => m(""),
                          className: "absolute right-2 text-[#8e8e93] hover:text-[#e4e4e7] p-0.5 cursor-pointer",
                          children: e.jsx(q, { className: "w-3 h-3" }),
                        }),
                    ],
                  }),
                }),
                e.jsx(ue, {
                  items: U,
                  columns: 4,
                  gapX: 8,
                  gapY: 10,
                  labelHeight: 20,
                  overscanRows: 3,
                  paddingX: 10,
                  paddingY: 10,
                  resetScrollKey: `${l}:${r}`,
                  initialScrollEdge: N,
                  onEdgeOverscroll: g,
                  getItemKey: (t) => t.id,
                  renderItem: (t) =>
                    e.jsx(ke, {
                      item: t,
                      isFavorite: R.has(t.id),
                      isPreviewing: D === t.id,
                      onPreview: X,
                      onAdd: K,
                      onToggleFav: G,
                    }),
                  emptyState: e.jsxs("div", {
                    className: "py-12 flex flex-col items-center justify-center text-center px-4",
                    children: [
                      e.jsx(B, { className: "w-7 h-7 text-[#52525b] mb-2" }),
                      e.jsx("p", { className: "catcut-control text-[#71717a]", children: p("catalog.noStickers") }),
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
export { Ce as StickersCatalogPanel };
