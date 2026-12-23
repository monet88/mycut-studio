import { r as f, j as c, R as de, O as ue, G as Ee, T as Ie, H as Pe, X as we } from "./vendor-react-CSjxeSRk.js";
import {
  H as Ae,
  I as Re,
  J as Me,
  K as Ce,
  L as Ne,
  N as X,
  O as je,
  P as Le,
  M as De,
  Q as ke,
  R as Fe,
  u as Be,
  g as Ue,
  b as Xe,
  d as Ge,
  a as Je,
  h as Ve,
  U as ze,
  W as Oe,
  X as Ye,
  p as Ke,
  Y as W,
  Z as We,
  k as Qe,
  V as _e,
  _ as qe,
} from "./index-JcJKhAqs.js";
import "./vendor-gl-DKnUHBoi.js";
let Q = null;
const le = new Float32Array([1, 0, 0, 0, -1, 0, 0, 1, 1]);
function He() {
  if (Q) return Q;
  if (typeof document > "u") return null;
  const u = document.createElement("canvas");
  ((u.width = 180),
    (u.height = 180),
    (u.style.position = "absolute"),
    (u.style.inset = "0"),
    (u.style.width = "100%"),
    (u.style.height = "100%"),
    (u.style.pointerEvents = "none"),
    (u.style.display = "block"));
  const n = u.getContext("webgl2", {
    alpha: !1,
    antialias: !1,
    depth: !1,
    stencil: !1,
    preserveDrawingBuffer: !1,
    powerPreference: "default",
  });
  if (!n) return null;
  const l = n.createVertexArray(),
    r = n.getExtension("KHR_parallel_shader_compile");
  return (
    (Q = {
      canvas: u,
      gl: n,
      vao: l,
      parallelExt: r,
      programs: new Map(),
      textures: new Map(),
      loadingImages: new Set(),
    }),
    Q
  );
}
function fe(u, n) {
  const l = u.programs.get(n);
  if (l) return l;
  const { gl: r } = u,
    o = Re(n),
    p = Me(o.source),
    d = r.createShader(r.VERTEX_SHADER),
    T = r.createShader(r.FRAGMENT_SHADER),
    y = r.createProgram();
  if (!d || !T || !y) {
    (d && r.deleteShader(d), T && r.deleteShader(T), y && r.deleteProgram(y));
    const M = { status: "failed" };
    return (u.programs.set(n, M), M);
  }
  (r.shaderSource(d, Ce),
    r.compileShader(d),
    r.shaderSource(T, p),
    r.compileShader(T),
    r.attachShader(y, d),
    r.attachShader(y, T),
    r.linkProgram(y));
  const P = { status: "pending", program: y, vs: d, fs: T, shaderDef: o };
  return (u.programs.set(n, P), P);
}
function Ze(u, n) {
  const l = u.programs.get(n) ?? fe(u, n);
  if (l.status === "ready") return l;
  if (l.status === "failed") return null;
  const { gl: r, parallelExt: o } = u;
  if (o && !r.getProgramParameter(l.program, o.COMPLETION_STATUS_KHR)) return null;
  try {
    r.detachShader(l.program, l.vs);
  } catch {}
  try {
    r.detachShader(l.program, l.fs);
  } catch {}
  if ((r.deleteShader(l.vs), r.deleteShader(l.fs), !r.getProgramParameter(l.program, r.LINK_STATUS)))
    return (r.deleteProgram(l.program), u.programs.set(n, { status: "failed" }), null);
  const p = {
    status: "ready",
    program: l.program,
    shaderDef: l.shaderDef,
    uFromLoc: r.getUniformLocation(l.program, "uFrom"),
    uToLoc: r.getUniformLocation(l.program, "uTo"),
    uFromMLoc: r.getUniformLocation(l.program, "uFromM"),
    uToMLoc: r.getUniformLocation(l.program, "uToM"),
    uProgressLoc: r.getUniformLocation(l.program, "progress"),
    uRatioLoc: r.getUniformLocation(l.program, "ratio"),
    customLocs: {},
  };
  return (u.programs.set(n, p), p);
}
function _(u, n) {
  const l = u.textures.get(n);
  if (l) return l;
  if (u.loadingImages.has(n)) return null;
  u.loadingImages.add(n);
  const r = new Image();
  return (
    (r.crossOrigin = "anonymous"),
    (r.onload = () => {
      const { gl: o } = u,
        p = o.createTexture();
      p &&
        (o.bindTexture(o.TEXTURE_2D, p),
        o.texParameteri(o.TEXTURE_2D, o.TEXTURE_WRAP_S, o.CLAMP_TO_EDGE),
        o.texParameteri(o.TEXTURE_2D, o.TEXTURE_WRAP_T, o.CLAMP_TO_EDGE),
        o.texParameteri(o.TEXTURE_2D, o.TEXTURE_MIN_FILTER, o.LINEAR),
        o.texParameteri(o.TEXTURE_2D, o.TEXTURE_MAG_FILTER, o.LINEAR),
        o.pixelStorei(o.UNPACK_FLIP_Y_WEBGL, 0),
        o.texImage2D(o.TEXTURE_2D, 0, o.RGBA, o.RGBA, o.UNSIGNED_BYTE, r),
        u.textures.set(n, p),
        u.loadingImages.delete(n));
    }),
    (r.onerror = () => {
      u.loadingImages.delete(n);
    }),
    (r.src = n),
    null
  );
}
const $e = ({ shaderId: u, fromSrc: n, toSrc: l }) => {
    const r = f.useRef(null);
    return (
      f.useEffect(() => {
        var b;
        const o = r.current,
          p = He();
        if (!o || !p) return;
        const { gl: d, canvas: T } = p;
        ((T.style.opacity = "0"),
          o.appendChild(T),
          fe(p, u),
          (b = Ae.renderer.getCompositor()) == null || b.precompileAsync(u),
          _(p, n),
          _(p, l));
        let y = 0,
          P = 0,
          M = !1;
        const J = 1500,
          j = 180,
          L = 1020,
          C = (B) => {
            if (document.hidden || o.offsetParent === null) {
              y = requestAnimationFrame(C);
              return;
            }
            const x = Ze(p, u),
              U = _(p, n),
              v = _(p, l);
            if (x && U && v) {
              P || (P = B);
              const m = (B - P) % J;
              let N = 0;
              (m <= j ? (N = 0) : m < j + L ? (N = (m - j) / L) : (N = 1),
                d.viewport(0, 0, T.width, T.height),
                d.useProgram(x.program),
                p.vao && d.bindVertexArray(p.vao),
                d.activeTexture(d.TEXTURE0),
                d.bindTexture(d.TEXTURE_2D, U),
                x.uFromLoc && d.uniform1i(x.uFromLoc, 0),
                d.activeTexture(d.TEXTURE1),
                d.bindTexture(d.TEXTURE_2D, v),
                x.uToLoc && d.uniform1i(x.uToLoc, 1),
                x.uFromMLoc && d.uniformMatrix3fv(x.uFromMLoc, !1, le),
                x.uToMLoc && d.uniformMatrix3fv(x.uToMLoc, !1, le),
                x.uProgressLoc && d.uniform1f(x.uProgressLoc, N),
                x.uRatioLoc && d.uniform1f(x.uRatioLoc, 1),
                Ne(d, x.program, x.shaderDef, void 0, x.customLocs),
                d.drawArrays(d.TRIANGLES, 0, 3),
                M || ((M = !0), (T.style.opacity = "1")));
            }
            y = requestAnimationFrame(C);
          };
        return (
          (y = requestAnimationFrame(C)),
          () => {
            (cancelAnimationFrame(y), T.parentElement === o && o.removeChild(T));
          }
        );
      }, [u, n, l]),
      c.jsx("div", { ref: r, className: "absolute inset-0 pointer-events-none z-[5]" })
    );
  },
  et =
    "data:image/webp;base64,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",
  tt = "/assets/windmill-Dk21ZdLd.webp",
  O = [
    { id: "All" },
    { id: "Trending" },
    { id: "Basic", categories: ["Basic", "Fade", "Smooth"] },
    { id: "Slide & Wipe", categories: ["Slide", "Wipe"] },
    { id: "Camera & Blur", categories: ["Camera", "Blur"] },
    { id: "3D", categories: ["3D"] },
    { id: "Glitch", categories: ["Glitch"] },
    { id: "Open / Close", categories: ["Open / Close"] },
    { id: "Creative", categories: ["Creative"] },
  ],
  ce = { mountain: Le, person: et, chair_grass: je, windmill: tt },
  nt = de.memo(function ({ item: n, isFavorite: l, isActive: r, onSelect: o, onApply: p, onToggleFav: d }) {
    const [T, y] = f.useState(!1),
      P = f.useRef(null),
      M = f.useRef(null);
    (f.useEffect(
      () => () => {
        P.current && clearTimeout(P.current);
      },
      [],
    ),
      f.useEffect(() => {
        if (!r) return;
        const m = (N) => {
          M.current && N.transitionId === n.id && (M.current.style.left = `${(N.progress * 100).toFixed(2)}%`);
        };
        return (m(X.getState()), X.subscribeProgress(m));
      }, [r, n.id]));
    const [J, j] = n.samplePair ?? ["mountain", "chair_grass"],
      L = ce[J],
      C = ce[j],
      b = n.glShaderId || n.id,
      B = () => {
        P.current = window.setTimeout(() => {
          y(!0);
        }, 60);
      },
      x = () => {
        (P.current && (clearTimeout(P.current), (P.current = null)), y(!1));
      },
      U = (m) => {
        (m.stopPropagation(), o(n.id, n.defaultDuration || 0.8));
      },
      v = (m) => {
        (m.stopPropagation(), X.stopPreview(), p(n));
      };
    return c.jsxs("div", {
      "data-transition-card": !0,
      draggable: !0,
      onClick: U,
      onDoubleClick: v,
      onDragStart: (m) => {
        (m.dataTransfer.setData("application/json", JSON.stringify({ kind: "transition", transitionId: n.id })),
          m.dataTransfer.setData("catcut/transition", n.id),
          (m.dataTransfer.effectAllowed = "copy"));
      },
      onMouseEnter: B,
      onMouseLeave: x,
      className: "catalog-card group flex flex-col cursor-pointer select-none",
      style: { contain: "layout paint style" },
      children: [
        c.jsxs("div", {
          className:
            "relative w-full aspect-square rounded-xl bg-[#222226] overflow-hidden flex items-center justify-center",
          children: [
            c.jsx("img", {
              src: L,
              alt: n.name,
              draggable: !1,
              decoding: "async",
              className: "w-full h-full object-cover pointer-events-none",
            }),
            (T || r) && c.jsx($e, { shaderId: b, fromSrc: L, toSrc: C }),
            r &&
              c.jsxs(c.Fragment, {
                children: [
                  c.jsx("div", {
                    className: "absolute inset-0 rounded-xl ring-1 ring-[#00c8ff] ring-inset pointer-events-none z-10",
                  }),
                  c.jsx("div", {
                    ref: M,
                    className: "absolute top-0 bottom-0 w-[1px] bg-neutral-300/90 pointer-events-none z-10",
                    style: { left: "0%" },
                  }),
                ],
              }),
            c.jsx("button", {
              type: "button",
              draggable: !1,
              onMouseDown: (m) => m.stopPropagation(),
              onDoubleClick: (m) => m.stopPropagation(),
              onClick: (m) => d(m, n.id),
              className: `absolute top-1 right-1 p-0.5 rounded-full transition-opacity cursor-pointer z-20 ${l ? "bg-black/70 text-amber-400 opacity-100" : "bg-black/55 text-white/80 hover:text-amber-400 opacity-0 group-hover:opacity-100"}`,
              children: c.jsx(ue, { className: `w-2.5 h-2.5 ${l ? "fill-amber-400" : ""}` }),
            }),
            c.jsx("button", {
              type: "button",
              draggable: !1,
              onMouseDown: (m) => m.stopPropagation(),
              onDoubleClick: (m) => m.stopPropagation(),
              onClick: v,
              className: `absolute bottom-1 right-1 w-4 h-4 rounded-full flex items-center justify-center transition-all hover:scale-110 cursor-pointer shadow-md z-20 ${r ? "bg-[#00c8ff] hover:bg-[#38d7ff] text-white opacity-100" : "bg-[#00c8ff] hover:bg-[#38d7ff] text-white opacity-0 group-hover:opacity-100"}`,
              "data-catcut-tooltip": "Apply transition",
              "data-tooltip-delay": "300",
              children: c.jsx(Ee, { className: "w-2.5 h-2.5 text-white stroke-[3.5]" }),
            }),
          ],
        }),
        c.jsx(De, { text: n.name, className: "mt-1 text-[11px] leading-tight px-0.5 text-[#a1a1aa]" }),
      ],
    });
  }),
  it = de.memo(function ({
    overlayClips: n,
    setOverlayClips: l,
    selectedClipId: r,
    selectedClipIds: o,
    saveToUndo: p,
    setStatusMessage: d,
    mediaAssets: T,
    projectFps: y = 30,
  }) {
    const P = ke(),
      M = Fe(),
      J = r !== void 0 ? r : P,
      j = o !== void 0 ? o : M,
      { t: L, language: C } = Be(),
      [b, B] = f.useState("Trending"),
      [x, U] = f.useState("top"),
      [v, m] = f.useState(""),
      N = f.useRef({});
    f.useEffect(() => {
      if (v.trim()) return;
      const e = N.current[b];
      e && e.scrollIntoView({ block: "nearest" });
    }, [b, v]);
    const me = f.useCallback(
        (e) => {
          if (v.trim()) return;
          const t = O.findIndex((a) => a.id === b);
          if (t === -1) return;
          const s = e === "next" ? t + 1 : t - 1;
          s < 0 || s >= O.length || (U(e === "next" ? "top" : "bottom"), B(O[s].id));
        },
        [b, v],
      ),
      ge = f.useSyncExternalStore(X.subscribe, X.getState),
      [V, $] = f.useState(() => Ue().transitions);
    (f.useEffect(
      () => () => {
        X.stopPreview();
      },
      [],
    ),
      f.useEffect(() => (Xe().then((t) => $(t.transitions)), Ge((t) => $(t.transitions))), []));
    const A = f.useMemo(() => {
        const e = J || (j && j[0]);
        if (!e) return null;
        const t = n.find((a) => a.id === e);
        if (t) return t;
        if (e.startsWith("tr_") || e.startsWith("cut_")) {
          const a = e.startsWith("cut_") ? e.slice(4) : e.slice(3),
            h = n.find((D) => D.id === a);
          if (h) return h;
        }
        const s = n.find((a) => a.outTransition && (a.outTransition.id === e || `tr_${a.outTransition.id}` === e));
        return s || null;
      }, [n, J, j]),
      ee = f.useMemo(() => {
        var s;
        if (!A) return null;
        if ((s = A.outTransition) != null && s.toClipId) {
          const a = n.find((h) => {
            var D;
            return h.id === ((D = A.outTransition) == null ? void 0 : D.toClipId) && !h.disabled;
          });
          if (a) return a;
        }
        const e = n
            .filter((a) => a.trackIndex === A.trackIndex && !a.disabled)
            .sort((a, h) => a.timelineStart - h.timelineStart),
          t = e.findIndex((a) => a.id === A.id);
        if (t >= 0 && t < e.length - 1) {
          const a = e[t + 1];
          if (Math.abs(a.timelineStart - (A.timelineStart + A.duration)) < 0.15) return a;
        }
        return null;
      }, [n, A]),
      te = f.useRef(n);
    te.current = n;
    const q = f.useRef(A);
    q.current = A;
    const pe = f.useRef(ee);
    pe.current = ee;
    const ne = f.useRef(T);
    ne.current = T;
    const re = Je();
    f.useEffect(() => {
      Ve();
    }, []);
    const H = f.useMemo(() => {
        const e = new Set(O.map((a) => a.id)),
          t = new Set();
        for (const a of O) a.categories && a.categories.forEach((h) => t.add(h));
        const s = ze
          .filter((a) => !e.has(a.id) && !t.has(a.id))
          .map((a) => ({ id: a.id, label: a.label, labelVi: a.labelVi, categories: [a.id] }));
        return [...O, ...s];
      }, [re]),
      xe = f.useMemo(() => {
        let e = Oe;
        if (v.trim()) {
          const t = v.toLowerCase().trim();
          e = e.filter(
            (s) =>
              s.name.toLowerCase().includes(t) ||
              s.category.toLowerCase().includes(t) ||
              s.description.toLowerCase().includes(t),
          );
        } else if (b === "Favorites") {
          const t = new Set(V);
          e = e.filter((s) => t.has(s.id));
        } else if (b === "All") {
          const t = e.filter((h) => h.trending),
            s = t.findIndex((h) => h.id === "dark_phantom");
          if (s > 4) {
            const [h] = t.splice(s, 1);
            t.splice(4, 0, h);
          }
          const a = e.filter((h) => !h.trending);
          e = [...t, ...a];
        } else if (b === "Trending") {
          e = e.filter((s) => s.trending);
          const t = e.findIndex((s) => s.id === "dark_phantom");
          if (t > 4) {
            const [s] = e.splice(t, 1);
            e.splice(4, 0, s);
          }
        } else {
          const t = H.find((s) => s.id === b);
          if (t != null && t.categories && t.categories.length > 0) {
            const s = new Set(t.categories);
            e = e.filter((a) => s.has(a.category));
          } else e = e.filter((s) => s.category === b);
        }
        return e;
      }, [v, b, V, H, re]),
      he = f.useCallback(
        async (e, t) => {
          e.stopPropagation();
          const s = await Ye(t);
          d(s ? "⭐ Added to Favorite Transitions" : "Removed from Favorite Transitions");
        },
        [d],
      ),
      Te = f.useCallback(
        (e) => {
          var se, ae;
          X.stopPreview();
          const t = Ke.getTime(),
            s =
              W.getSelectedOverlayId() ||
              W.getSelectedClipIds()[0] ||
              ((se = q.current) == null ? void 0 : se.id) ||
              null,
            a = (E) =>
              !E.disabled &&
              E.type !== "audio" &&
              E.type !== "text" &&
              E.type !== "effect" &&
              E.type !== "filter" &&
              E.type !== "sticker",
            h = (E) => {
              const F = new Map();
              for (const i of E) {
                if (!a(i)) continue;
                const g = F.get(i.trackIndex) || [];
                (g.push(i), F.set(i.trackIndex, g));
              }
              const R = [];
              if (
                (F.forEach((i, g) => {
                  i.sort((S, I) => S.timelineStart - I.timelineStart);
                  for (let S = 0; S < i.length - 1; S++) {
                    const I = i[S],
                      oe = i[S + 1],
                      ie = I.timelineStart + I.duration;
                    Math.abs(oe.timelineStart - ie) < 0.15 && R.push({ sel: I, next: oe, seamTime: ie, trackIndex: g });
                  }
                }),
                R.length === 0)
              )
                return { sel: null, next: null };
              let w = null,
                K = !1;
              if (s) {
                if (((w = E.find((i) => i.id === s) || null), !w && (s.startsWith("tr_") || s.startsWith("cut_")))) {
                  K = !0;
                  const i = s.startsWith("cut_") ? s.slice(4) : s.slice(3);
                  w = E.find((g) => g.id === i) || null;
                }
                if (!w) {
                  const i = E.find(
                    (g) => g.outTransition && (g.outTransition.id === s || `tr_${g.outTransition.id}` === s),
                  );
                  i && ((K = !0), (w = i));
                }
              }
              if (K && w) {
                const i = R.find((g) => g.sel.id === w.id);
                if (i) return { sel: i.sel, next: i.next };
              }
              const z = w && a(w) ? w.trackIndex : 1,
                G = R.filter((i) => Math.abs(i.seamTime - t) <= 0.5).sort((i, g) => {
                  const S = i.trackIndex === z ? 0 : 1,
                    I = g.trackIndex === z ? 0 : 1;
                  return S !== I ? S - I : Math.abs(i.seamTime - t) - Math.abs(g.seamTime - t);
                });
              if (G.length > 0) return { sel: G[0].sel, next: G[0].next };
              const ye = E.filter(
                (i) => a(i) && t >= i.timelineStart - 0.02 && t <= i.timelineStart + i.duration + 0.02,
              ).sort((i, g) => {
                const S = i.trackIndex === z ? 0 : 1,
                  I = g.trackIndex === z ? 0 : 1;
                return S !== I ? S - I : i.trackIndex - g.trackIndex;
              });
              for (const i of ye) {
                const g = R.find((I) => I.sel.id === i.id);
                if (g) return { sel: g.sel, next: g.next };
                const S = R.find((I) => I.next.id === i.id);
                if (S) return { sel: S.sel, next: S.next };
              }
              if (w) {
                const i = R.find((g) => g.sel.id === w.id);
                if (i) return { sel: i.sel, next: i.next };
              }
              const Z = [...R].sort((i, g) => {
                const S = i.trackIndex === 1 ? 0 : 1,
                  I = g.trackIndex === 1 ? 0 : 1;
                return S !== I ? S - I : Math.abs(i.seamTime - t) - Math.abs(g.seamTime - t);
              })[0];
              return Z ? { sel: Z.sel, next: Z.next } : { sel: null, next: null };
            },
            D = te.current,
            { sel: k, next: Y } = h(D);
          if (!k || !Y) {
            d("⚠️ Transitions require two adjacent clips touching on the same track");
            return;
          }
          if ((p(), ((ae = k.outTransition) == null ? void 0 : ae.transitionId) === e.id))
            (l((E) =>
              E.map((F) => {
                if (F.id !== k.id) return F;
                const { outTransition: R, ...w } = F;
                return w;
              }),
            ),
              W.selectClip(null),
              d(`✨ Removed transition "${e.name}"`));
          else {
            const E = We(k, Y, e, ne.current, D, y),
              F = E.maxDuration > 0 ? E.maxDuration : Math.min(k.duration, Y.duration, 5),
              R = Math.max(0.1, Math.min(F, E.defaultClamped || 0.5)),
              K = {
                id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                transitionId: e.id,
                duration: R,
                fromClipId: k.id,
                toClipId: Y.id,
                params: { ...e.defaultParams },
              };
            (l((z) => z.map((G) => (G.id === k.id ? { ...G, outTransition: K } : G))),
              W.selectClip(`tr_${k.id}`),
              d(`✨ Applied "${e.name}" transition (${R}s) between "${k.name || "A"}" & "${Y.name || "B"}"`));
          }
        },
        [p, l, d, y],
      ),
      be = f.useCallback((e, t) => {
        X.togglePreview(e, t || 0.8);
      }, []),
      ve = f.useCallback(
        (e) => {
          e.stopPropagation();
          const t = q.current;
          !t ||
            !t.outTransition ||
            (p(),
            l((s) =>
              s.map((a) => {
                if (a.id !== t.id) return a;
                const { outTransition: h, ...D } = a;
                return D;
              }),
            ),
            d("🗑️ Cleared transition"));
        },
        [p, l, d],
      ),
      Se = f.useMemo(() => new Set(V), [V]);
    return c.jsxs("div", {
      className: "flex-1 min-h-0 flex flex-col bg-[#1b1b1e]",
      children: [
        c.jsxs("div", {
          className: "h-[36px] bg-[#222226] shrink-0 px-3 flex items-center justify-between select-none",
          children: [
            c.jsx("h4", { className: "catcut-heading-panel", children: C === "vi" ? "Chuyển tiếp" : "Transitions" }),
            A &&
              A.outTransition &&
              c.jsxs("button", {
                onClick: ve,
                className:
                  "flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 catcut-micro transition-colors border border-rose-500/20 cursor-pointer",
                children: [
                  c.jsx(Ie, { className: "w-2.5 h-2.5" }),
                  c.jsx("span", { children: C === "vi" ? "Gỡ bỏ" : "Remove" }),
                ],
              }),
          ],
        }),
        c.jsxs("div", {
          className: "flex-1 min-h-0 flex overflow-hidden bg-[#1b1b1e]",
          children: [
            c.jsxs("div", {
              className: "w-[116px] border-r border-[#28282c] bg-[#1b1b1e] flex flex-col shrink-0 select-none",
              children: [
                c.jsx("div", {
                  className: "h-[44px] px-1.5 border-b border-[#28282c] flex items-center shrink-0",
                  children: c.jsxs("button", {
                    type: "button",
                    onClick: () => {
                      (U("top"), B("Favorites"), m(""));
                    },
                    className: `w-full h-7 px-2 rounded-lg flex items-center gap-1.5 text-left catcut-control transition-colors cursor-pointer ${b === "Favorites" && !v ? "bg-[#28282d] text-[#00c8ff] font-medium" : "text-[#a1a1aa] hover:text-[#e4e4e7] hover:bg-[#232328]"}`,
                    children: [
                      c.jsx(ue, {
                        className: `w-3 h-3 shrink-0 ${b === "Favorites" && !v ? "text-amber-400 fill-amber-400" : "text-[#71717a]"}`,
                      }),
                      c.jsx("span", { className: "truncate", children: L("catalog.favorites") }),
                      V.length > 0 &&
                        c.jsx("span", {
                          className: "ml-auto catcut-micro text-[#71717a] font-mono shrink-0",
                          children: V.length,
                        }),
                    ],
                  }),
                }),
                c.jsx("div", {
                  className: "flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col py-1.5 gap-0.5",
                  children: H.map((e) => {
                    const t = b === e.id && !v;
                    return c.jsx(
                      "button",
                      {
                        ref: (s) => {
                          N.current[e.id] = s;
                        },
                        type: "button",
                        onClick: () => {
                          (U("top"), B(e.id), m(""));
                        },
                        className: `mx-1.5 px-2 py-[5px] rounded-lg text-left catcut-control transition-colors cursor-pointer truncate shrink-0 ${t ? "bg-[#28282d] text-[#00c8ff] font-medium" : "text-[#a1a1aa] hover:text-[#e4e4e7] hover:bg-[#232328]"}`,
                        children: C === "vi" && e.labelVi ? e.labelVi : Qe(e.label || e.id, C),
                      },
                      e.id,
                    );
                  }),
                }),
              ],
            }),
            c.jsxs("div", {
              className: "flex-1 min-h-0 flex flex-col bg-[#1b1b1e] overflow-hidden",
              children: [
                c.jsx("div", {
                  className: "h-[44px] px-2 border-b border-[#28282c] flex items-center shrink-0",
                  children: c.jsxs("div", {
                    className: "relative flex items-center w-full",
                    children: [
                      c.jsx(Pe, { className: "w-3.5 h-3.5 absolute left-2.5 text-[#71717a] pointer-events-none" }),
                      c.jsx("input", {
                        type: "text",
                        value: v,
                        onChange: (e) => m(e.target.value),
                        placeholder: L("catalog.searchTransitions"),
                        className:
                          "w-full h-7 pl-8 pr-7 bg-[#252528] border-0 rounded-lg text-[#e4e4e7] catcut-control placeholder:text-[#71717a] outline-none transition-colors",
                      }),
                      v &&
                        c.jsx("button", {
                          type: "button",
                          onClick: () => m(""),
                          className: "absolute right-2 text-[#8e8e93] hover:text-[#e4e4e7] p-0.5 cursor-pointer",
                          children: c.jsx(we, { className: "w-3 h-3" }),
                        }),
                    ],
                  }),
                }),
                c.jsx(_e, {
                  items: xe,
                  columns: 4,
                  gapX: 8,
                  gapY: 10,
                  labelHeight: 20,
                  overscanRows: 3,
                  paddingX: 10,
                  paddingY: 10,
                  resetScrollKey: `${b}:${v}`,
                  initialScrollEdge: x,
                  onEdgeOverscroll: me,
                  getItemKey: (e) => e.id,
                  renderItem: (e) =>
                    c.jsx(nt, {
                      item: e,
                      isFavorite: Se.has(e.id),
                      isActive: ge.transitionId === e.id,
                      onSelect: be,
                      onApply: Te,
                      onToggleFav: he,
                    }),
                  emptyState: c.jsxs("div", {
                    className: "h-40 flex flex-col items-center justify-center text-center p-4 text-[#71717a] gap-1.5",
                    children: [
                      c.jsx(qe, { className: "w-6 h-6 text-[#52525b] mb-1" }),
                      c.jsx("span", {
                        className: "catcut-body text-[#a1a1aa] font-medium",
                        children: L("catalog.noTransitions"),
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
export { nt as TransitionCard, it as TransitionsCatalogPanel };
