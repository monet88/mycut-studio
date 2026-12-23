import { R as i, j as n, X as Ue, C as Xe } from "./vendor-react-CSjxeSRk.js";
import { al as ze, am as _e, an as Ae } from "./index-JcJKhAqs.js";
import "./vendor-gl-DKnUHBoi.js";
const Oe = ({
  cropModalClipId: m,
  overlayClips: ke,
  setCropModalClipId: Fe,
  cropStageContainerRef: ue,
  cropMediaNaturalSize: k,
  setCropMediaNaturalSize: F,
  cropDraftRotation: G,
  setCropDraftRotation: de,
  cropDraftRect: l,
  setCropDraftRect: Pe,
  cropDraftAspect: P,
  setCropDraftAspect: Be,
  cropMediaRef: y,
  cropScrubberTime: w,
  setCropScrubberTime: $e,
  cropAspectDropdownRef: Te,
  isCropAspectDropdownOpen: me,
  setIsCropAspectDropdownOpen: Me,
  handleSelectCropAspect: We,
  handleResetCrop: He,
  handleConfirmCrop: Le,
}) => {
  const o = m ? ke.find((e) => e.id === m) : null,
    b = !!(o && (o.type === "video" || o.isCompound)),
    R = Math.max(0.05, (o == null ? void 0 : o.duration) || 5),
    f = (o == null ? void 0 : o.mediaOffset) || 0,
    j = Math.max(0.1, Number(o == null ? void 0 : o.speed) || 1),
    J = o && o.proxyStatus === "ready" && o.proxyUrl ? o.proxyUrl : (o == null ? void 0 : o.url) || "",
    K = i.useRef(null),
    Q = i.useRef(null),
    X = i.useRef(null),
    z = i.useRef(null),
    E = i.useRef(null),
    L = i.useRef(l),
    Z = i.useRef(!1),
    $ = i.useRef(null),
    T = i.useRef(null),
    fe = i.useRef(null),
    [xe, Re] = i.useState({ width: 880, height: 500 });
  (i.useLayoutEffect(() => {
    if (!m) return;
    const e = fe.current;
    if (!e) return;
    const t = () => {
      const r = e.clientWidth,
        a = e.clientHeight;
      r > 20 && a > 20 && Re((c) => (c.width === r && c.height === a ? c : { width: r, height: a }));
    };
    if ((t(), typeof ResizeObserver < "u")) {
      const r = new ResizeObserver(t);
      return (r.observe(e), () => r.disconnect());
    }
  }, [m]),
    i.useEffect(() => {
      if (!m || !o) return;
      const e = y.current;
      if (e)
        if (b) {
          const t = e;
          t.videoWidth > 0 && t.videoHeight > 0 && F({ width: t.videoWidth, height: t.videoHeight });
        } else {
          const t = e;
          t.naturalWidth > 0 && t.naturalHeight > 0 && F({ width: t.naturalWidth, height: t.naturalHeight });
        }
    }, [m, J, b, o, y, F]));
  const ge = i.useRef(null),
    [we, V] = i.useState(!1),
    [I, S] = i.useState(!1),
    U = i.useRef(!1),
    be = i.useMemo(() => {
      if (!m || !o || !b) return null;
      const e = f + w * j,
        t = [o.proxyUrl, o.url, o.originalUrl].filter(Boolean);
      for (const r of t) {
        const a = ze(r, e, 4) || _e(r);
        if (a) return a;
      }
      return null;
    }, [m, o, b, f, w, j]);
  i.useLayoutEffect(() => {
    if (!m || !o || !b) {
      (V(!1), S(!1), (U.current = !1));
      return;
    }
    (S(!1), (U.current = !1));
    const e = ge.current;
    if (!e) {
      V(!1);
      return;
    }
    const t = [o.proxyUrl, o.url, o.originalUrl].filter(Boolean),
      r = (s) => !!(s && t.some((u) => s === u || s.endsWith(u) || u.endsWith(s))),
      a = Array.from(document.querySelectorAll("video[data-video-slot]")),
      c = f + p.current * j,
      h = a
        .filter((s) => s.readyState >= 2 && s.videoWidth > 0 && s.videoHeight > 0 && r(s.currentSrc || s.src))
        .sort((s, u) => Math.abs(s.currentTime - c) - Math.abs(u.currentTime - c))[0];
    if (h) {
      (e.width !== h.videoWidth || e.height !== h.videoHeight) &&
        ((e.width = h.videoWidth), (e.height = h.videoHeight));
      const s = e.getContext("2d");
      if (s)
        try {
          (s.drawImage(h, 0, 0, e.width, e.height),
            V(!0),
            F((u) =>
              u.width === h.videoWidth && u.height === h.videoHeight
                ? u
                : { width: h.videoWidth, height: h.videoHeight },
            ));
          return;
        } catch {}
    }
    V(!1);
  }, [m, J, b, o, f, j, F]);
  const ve = i.useRef(null),
    D = i.useRef(null),
    ee = i.useRef(null),
    te = i.useRef(null),
    p = i.useRef(w),
    ne = i.useRef(!1),
    Y = i.useRef(null),
    M = i.useRef(null),
    W = i.useRef(null),
    q = i.useCallback((e) => {
      const t = Math.max(0, e),
        r = Math.floor(t / 60),
        a = Math.floor(t % 60),
        c = Math.floor((t % 1) * 30);
      return `${String(r).padStart(2, "0")}:${String(a).padStart(2, "0")}:${String(c).padStart(2, "0")}`;
    }, []),
    _ = i.useCallback(
      (e) => {
        const t = Math.max(0, Math.min(100, (e / Math.max(0.05, R)) * 100));
        (D.current && (D.current.style.left = `${t}%`),
          ee.current && (ee.current.style.width = `${t}%`),
          te.current && (te.current.textContent = q(e)));
      },
      [R, q],
    ),
    se = i.useCallback(
      (e, t = !1) => {
        const r = y.current;
        if (!r || r.readyState < 1) return;
        const a = f + e * j,
          c = Number.isFinite(r.duration) && r.duration > 0 ? Math.max(0, r.duration - 0.01) : a,
          x = Math.max(0, Math.min(c, a));
        if (r.seeking && !t) {
          Y.current = x;
          return;
        }
        if (((Y.current = null), Math.abs(r.currentTime - x) > 0.008))
          try {
            r.currentTime = x;
          } catch {}
      },
      [f, j, y],
    ),
    Ee = i.useCallback(() => {
      ((U.current = !0), S(!0));
      const e = Y.current;
      if (e === null) return;
      Y.current = null;
      const t = y.current;
      if (!(!t || t.readyState < 1) && Math.abs(t.currentTime - e) > 0.008)
        try {
          t.currentTime = e;
        } catch {}
    }, [y]);
  i.useEffect(() => {
    ne.current || ((p.current = w), _(w));
  }, [w, _]);
  const O = i.useCallback((e) => {
    const t = `${e.y * 100}%`,
      r = `${(1 - (e.y + e.height)) * 100}%`,
      a = `${e.x * 100}%`,
      c = `${(1 - (e.x + e.width)) * 100}%`,
      x = `${e.width * 100}%`,
      h = `${e.height * 100}%`;
    (K.current && (K.current.style.height = t),
      Q.current && (Q.current.style.height = r),
      X.current && ((X.current.style.top = t), (X.current.style.bottom = r), (X.current.style.width = a)),
      z.current && ((z.current.style.top = t), (z.current.style.bottom = r), (z.current.style.width = c)),
      E.current &&
        ((E.current.style.top = t),
        (E.current.style.left = a),
        (E.current.style.width = x),
        (E.current.style.height = h)));
  }, []);
  if (
    (i.useEffect(() => {
      Z.current || ((L.current = l), O(l));
    }, [l, O]),
    i.useEffect(
      () => () => {
        var e, t;
        ($.current !== null && cancelAnimationFrame($.current),
          W.current !== null && cancelAnimationFrame(W.current),
          (e = T.current) == null || e.call(T),
          (t = M.current) == null || t.call(M));
      },
      [],
    ),
    i.useEffect(() => {
      if (!o || !b) return;
      const e = y.current;
      if (e && e.currentTime !== void 0) {
        const t = f + w;
        e.readyState >= 1 && (e.currentTime = t);
      }
    }, [m, f, b]),
    !m || !o)
  )
    return null;
  const N = (e, t) => {
      var Ne;
      (e.preventDefault(), e.stopPropagation(), (Ne = T.current) == null || Ne.call(T));
      const r = ue.current;
      if (!r) return;
      const a = r.getBoundingClientRect();
      if (a.width <= 1 || a.height <= 1) return;
      const c = k.width > 0 && k.height > 0 ? k.width / k.height : 1,
        x = e.clientX,
        h = e.clientY,
        s = { ...L.current };
      Z.current = !0;
      const u = () => {
          $.current === null &&
            ($.current = requestAnimationFrame(() => {
              (($.current = null), O(L.current));
            }));
        },
        g = (oe) => {
          oe.preventDefault();
          const ae = (oe.clientX - x) / a.width,
            le = (oe.clientY - h) / a.height;
          if (t === "move") {
            const d = Math.max(0, Math.min(1 - s.width, s.x + ae)),
              C = Math.max(0, Math.min(1 - s.height, s.y + le));
            ((L.current = {
              x: parseFloat(d.toFixed(4)),
              y: parseFloat(C.toFixed(4)),
              width: s.width,
              height: s.height,
            }),
              u());
            return;
          }
          let ce = s.x,
            he = s.y,
            A = s.width,
            B = s.height;
          if (t.includes("w")) {
            const d = Math.max(0, Math.min(s.x + s.width - 0.05, s.x + ae));
            ((A = s.width + (s.x - d)), (ce = d));
          }
          if ((t.includes("e") && (A = Math.max(0.05, Math.min(1 - s.x, s.width + ae))), t.includes("n"))) {
            const d = Math.max(0, Math.min(s.y + s.height - 0.05, s.y + le));
            ((B = s.height + (s.y - d)), (he = d));
          }
          if ((t.includes("s") && (B = Math.max(0.05, Math.min(1 - s.y, s.height + le))), P !== "Free")) {
            let d = 1;
            P === "1:1"
              ? (d = 1)
              : P === "3:4"
                ? (d = 3 / 4)
                : P === "4:3"
                  ? (d = 4 / 3)
                  : P === "16:9"
                    ? (d = 16 / 9)
                    : P === "9:16" && (d = 9 / 16);
            const C = d / (c || 1);
            t === "n" || t === "s"
              ? (A = Math.max(0.05, Math.min(1 - ce, B * C)))
              : (B = Math.max(0.05, Math.min(1 - he, A / C)));
          }
          ((L.current = {
            x: parseFloat(ce.toFixed(4)),
            y: parseFloat(he.toFixed(4)),
            width: parseFloat(A.toFixed(4)),
            height: parseFloat(B.toFixed(4)),
          }),
            u());
        },
        v = () => {
          (window.removeEventListener("pointermove", g),
            window.removeEventListener("pointerup", H),
            window.removeEventListener("pointercancel", H),
            (T.current = null));
        },
        H = () => {
          (v(),
            $.current !== null && (cancelAnimationFrame($.current), ($.current = null)),
            (Z.current = !1),
            O(L.current),
            Pe({ ...L.current }));
        };
      ((T.current = v),
        window.addEventListener("pointermove", g, { passive: !1 }),
        window.addEventListener("pointerup", H),
        window.addEventListener("pointercancel", H));
    },
    Se = (e) => {
      var u;
      (e.preventDefault(), e.stopPropagation(), (u = M.current) == null || u.call(M));
      const t = ve.current;
      if (!t) return;
      const r = t.getBoundingClientRect();
      if (r.width <= 1) return;
      ne.current = !0;
      const a = (g) => Math.max(0, Math.min(1, (g - r.left) / r.width)) * R,
        c = (g, v) => {
          const H = a(g);
          if (((p.current = H), v)) {
            (_(H), se(H, !1));
            return;
          }
          W.current === null &&
            (W.current = requestAnimationFrame(() => {
              ((W.current = null), _(p.current), se(p.current, !1));
            }));
        };
      c(e.clientX, !0);
      const x = (g) => {
          (g.preventDefault(), c(g.clientX, !1));
        },
        h = () => {
          (window.removeEventListener("pointermove", x),
            window.removeEventListener("pointerup", s),
            window.removeEventListener("pointercancel", s),
            (M.current = null));
        },
        s = (g) => {
          (h(), W.current !== null && (cancelAnimationFrame(W.current), (W.current = null)));
          const v = a(g.clientX);
          ((p.current = v), (ne.current = !1), _(v), se(v, !0), $e(parseFloat(v.toFixed(3))));
        };
      ((M.current = h),
        window.addEventListener("pointermove", x, { passive: !1 }),
        window.addEventListener("pointerup", s),
        window.addEventListener("pointercancel", s));
    },
    ye = k.width > 0 && k.height > 0 ? k.width / k.height : 16 / 9,
    je = Math.max(160, xe.width - 8),
    re = Math.max(160, xe.height - 8);
  let pe = je,
    ie = je / ye;
  return (
    ie > re && ((ie = re), (pe = re * ye)),
    n.jsx("div", {
      className: "fixed inset-0 z-[99995] bg-black/85 flex items-center justify-center p-5 select-none",
      children: n.jsxs("div", {
        className:
          "w-[960px] max-w-[94vw] h-[680px] max-h-[90vh] bg-[#18181b] rounded-2xl shadow-2xl flex flex-col overflow-hidden",
        children: [
          n.jsxs("div", {
            className: "h-11 px-5 flex items-center justify-between shrink-0 bg-[#1b1b1e]",
            children: [
              n.jsx("h3", { className: "catcut-title text-slate-100 font-semibold text-sm", children: "Crop" }),
              n.jsx("button", {
                type: "button",
                onClick: () => Fe(null),
                className:
                  "p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer",
                children: n.jsx(Ue, { className: "w-4 h-4" }),
              }),
            ],
          }),
          n.jsxs("div", {
            className: "flex-1 min-h-0 bg-[#0e0e10] flex flex-col items-center px-6 pt-4 pb-3 relative overflow-hidden",
            children: [
              n.jsx("div", {
                ref: fe,
                className: "flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden",
                children: n.jsxs("div", {
                  ref: ue,
                  style: {
                    width: `${Math.round(pe)}px`,
                    height: `${Math.round(ie)}px`,
                    transform: `rotate(${G}deg)`,
                    transformOrigin: "center center",
                  },
                  className:
                    "relative flex items-center justify-center bg-black shadow-2xl overflow-hidden touch-none select-none shrink-0",
                  children: [
                    b
                      ? n.jsxs(n.Fragment, {
                          children: [
                            n.jsx("canvas", {
                              ref: ge,
                              className: "absolute inset-0 w-full h-full object-contain pointer-events-none",
                              style: { opacity: we && !I ? 1 : 0 },
                            }),
                            !we &&
                              !I &&
                              be &&
                              n.jsx("img", {
                                src: be,
                                alt: "",
                                className: "absolute inset-0 w-full h-full object-contain pointer-events-none",
                              }),
                            n.jsx("video", {
                              ref: y,
                              src: J,
                              className: "relative w-full h-full object-contain pointer-events-none",
                              style: { opacity: I ? 1 : 0 },
                              preload: "auto",
                              playsInline: !0,
                              muted: !0,
                              onSeeked: Ee,
                              onLoadedMetadata: (e) => {
                                const t = e.currentTarget;
                                t.videoWidth && t.videoHeight && F({ width: t.videoWidth, height: t.videoHeight });
                                const r = f + p.current * j,
                                  a =
                                    Number.isFinite(t.duration) && t.duration > 0 ? Math.max(0, t.duration - 0.01) : r,
                                  c = Math.max(0, Math.min(a, r));
                                Math.abs(t.currentTime - c) > 0.01
                                  ? (t.currentTime = c)
                                  : t.readyState >= 2 && ((U.current = !0), S(!0));
                              },
                              onLoadedData: (e) => {
                                const t = e.currentTarget;
                                t.videoWidth &&
                                  t.videoHeight &&
                                  F((a) =>
                                    a.width === t.videoWidth && a.height === t.videoHeight
                                      ? a
                                      : { width: t.videoWidth, height: t.videoHeight },
                                  );
                                const r = f + p.current * j;
                                !t.seeking && (U.current || Math.abs(t.currentTime - r) <= 0.05) && S(!0);
                              },
                              onCanPlay: (e) => {
                                const t = e.currentTarget,
                                  r = f + p.current * j;
                                !t.seeking &&
                                  t.readyState >= 2 &&
                                  (U.current || Math.abs(t.currentTime - r) <= 0.08) &&
                                  S(!0);
                              },
                            }),
                          ],
                        })
                      : n.jsx("img", {
                          ref: y,
                          src: o.url || "",
                          alt: o.name,
                          className: "w-full h-full object-contain pointer-events-none",
                          onLoad: (e) => {
                            const t = e.currentTarget;
                            t.naturalWidth && t.naturalHeight && F({ width: t.naturalWidth, height: t.naturalHeight });
                          },
                        }),
                    n.jsx("div", {
                      ref: K,
                      className: "absolute inset-x-0 top-0 bg-black/60 pointer-events-none will-change-[height]",
                      style: { height: `${l.y * 100}%` },
                    }),
                    n.jsx("div", {
                      ref: Q,
                      className: "absolute inset-x-0 bottom-0 bg-black/60 pointer-events-none will-change-[height]",
                      style: { height: `${(1 - (l.y + l.height)) * 100}%` },
                    }),
                    n.jsx("div", {
                      ref: X,
                      className: "absolute bg-black/60 pointer-events-none will-change-[top,bottom,width]",
                      style: {
                        top: `${l.y * 100}%`,
                        bottom: `${(1 - (l.y + l.height)) * 100}%`,
                        left: 0,
                        width: `${l.x * 100}%`,
                      },
                    }),
                    n.jsx("div", {
                      ref: z,
                      className: "absolute bg-black/60 pointer-events-none will-change-[top,bottom,width]",
                      style: {
                        top: `${l.y * 100}%`,
                        bottom: `${(1 - (l.y + l.height)) * 100}%`,
                        right: 0,
                        width: `${(1 - (l.x + l.width)) * 100}%`,
                      },
                    }),
                    n.jsxs("div", {
                      ref: E,
                      style: {
                        top: `${l.y * 100}%`,
                        left: `${l.x * 100}%`,
                        width: `${l.width * 100}%`,
                        height: `${l.height * 100}%`,
                      },
                      className:
                        "absolute border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)] cursor-move z-20 group will-change-[top,left,width,height]",
                      onPointerDown: (e) => N(e, "move"),
                      children: [
                        n.jsxs("div", {
                          className:
                            "absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none opacity-40 group-hover:opacity-80 transition-opacity",
                          children: [
                            n.jsx("div", { className: "border-r border-b border-white/60" }),
                            n.jsx("div", { className: "border-r border-b border-white/60" }),
                            n.jsx("div", { className: "border-b border-white/60" }),
                            n.jsx("div", { className: "border-r border-b border-white/60" }),
                            n.jsx("div", { className: "border-r border-b border-white/60" }),
                            n.jsx("div", { className: "border-b border-white/60" }),
                            n.jsx("div", { className: "border-r border-white/60" }),
                            n.jsx("div", { className: "border-r border-white/60" }),
                            n.jsx("div", {}),
                          ],
                        }),
                        n.jsx("div", {
                          onPointerDown: (e) => N(e, "nw"),
                          className:
                            "absolute -top-2 -left-2 w-4 h-4 border-t-3 border-l-3 border-[#00c8ff] cursor-nwse-resize z-30 hover:scale-125 transition-transform",
                        }),
                        n.jsx("div", {
                          onPointerDown: (e) => N(e, "ne"),
                          className:
                            "absolute -top-2 -right-2 w-4 h-4 border-t-3 border-r-3 border-[#00c8ff] cursor-nesw-resize z-30 hover:scale-125 transition-transform",
                        }),
                        n.jsx("div", {
                          onPointerDown: (e) => N(e, "se"),
                          className:
                            "absolute -bottom-2 -right-2 w-4 h-4 border-b-3 border-r-3 border-[#00c8ff] cursor-nwse-resize z-30 hover:scale-125 transition-transform",
                        }),
                        n.jsx("div", {
                          onPointerDown: (e) => N(e, "sw"),
                          className:
                            "absolute -bottom-2 -left-2 w-4 h-4 border-b-3 border-l-3 border-[#00c8ff] cursor-nesw-resize z-30 hover:scale-125 transition-transform",
                        }),
                        n.jsx("div", {
                          onPointerDown: (e) => N(e, "n"),
                          className:
                            "absolute -top-2 left-1/2 -translate-x-1/2 w-10 h-3 rounded-full bg-white border border-slate-900 shadow-md cursor-ns-resize z-30 hover:scale-105 active:scale-95",
                        }),
                        n.jsx("div", {
                          onPointerDown: (e) => N(e, "s"),
                          className:
                            "absolute -bottom-2 left-1/2 -translate-x-1/2 w-10 h-3 rounded-full bg-white border border-slate-900 shadow-md cursor-ns-resize z-30 hover:scale-105 active:scale-95",
                        }),
                        n.jsx("div", {
                          onPointerDown: (e) => N(e, "w"),
                          className:
                            "absolute top-1/2 -translate-y-1/2 -left-2 w-3 h-10 rounded-full bg-white border border-slate-900 shadow-md cursor-ew-resize z-30 hover:scale-105 active:scale-95",
                        }),
                        n.jsx("div", {
                          onPointerDown: (e) => N(e, "e"),
                          className:
                            "absolute top-1/2 -translate-y-1/2 -right-2 w-3 h-10 rounded-full bg-white border border-slate-900 shadow-md cursor-ew-resize z-30 hover:scale-105 active:scale-95",
                        }),
                      ],
                    }),
                  ],
                }),
              }),
              b &&
                n.jsxs("div", {
                  className:
                    "w-[460px] max-w-full mt-3 shrink-0 flex items-center gap-3 px-4 py-1.5 bg-[#18181b] rounded-full shadow-lg select-none",
                  children: [
                    n.jsxs("div", {
                      className: "flex items-center gap-1.5 shrink-0 tabular-nums",
                      children: [
                        n.jsx("span", {
                          ref: te,
                          className: "catcut-micro text-slate-200 font-medium",
                          children: q(w),
                        }),
                        n.jsxs("span", { className: "catcut-micro text-slate-500", children: ["| ", q(R)] }),
                      ],
                    }),
                    n.jsxs("div", {
                      ref: ve,
                      onPointerDown: Se,
                      className: "relative flex-1 h-5 flex items-center cursor-pointer touch-none group",
                      children: [
                        n.jsx("div", {
                          className: "w-full h-[3px] bg-[#34353d] rounded-full overflow-hidden pointer-events-none",
                          children: n.jsx("div", {
                            ref: ee,
                            className: "h-full bg-[#e6e7ec] rounded-full will-change-[width]",
                            style: { width: `${Math.max(0, Math.min(100, (w / R) * 100))}%` },
                          }),
                        }),
                        n.jsx("div", {
                          ref: D,
                          className:
                            "absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[7px] h-[15px] rounded-[3px] bg-slate-100 shadow-[0_1px_4px_rgba(0,0,0,0.75)] pointer-events-none will-change-[left] group-hover:scale-y-110 transition-transform",
                          style: { left: `${Math.max(0, Math.min(100, (w / R) * 100))}%` },
                        }),
                      ],
                    }),
                  ],
                }),
            ],
          }),
          n.jsxs("div", {
            className: "h-12 px-5 bg-[#1b1b1e] flex items-center justify-between shrink-0",
            children: [
              n.jsxs("div", {
                className: "flex items-center gap-3",
                children: [
                  n.jsx("span", { className: "catcut-label text-slate-300 font-medium", children: "Rotation" }),
                  n.jsx("input", {
                    type: "range",
                    min: -180,
                    max: 180,
                    value: G,
                    onChange: (e) => de(parseInt(e.target.value, 10)),
                    className: "w-32 h-1.5 accent-cyan-400 bg-[#2a2c38] rounded-full cursor-pointer",
                  }),
                  n.jsx(Ae, {
                    value: G,
                    min: -180,
                    max: 180,
                    step: 1,
                    suffix: "°",
                    inputWidth: "w-8",
                    onChange: (e) => de(e),
                  }),
                ],
              }),
              n.jsxs("div", {
                className: "relative",
                ref: Te,
                children: [
                  n.jsxs("div", {
                    className: "flex items-center gap-2",
                    children: [
                      n.jsx("span", { className: "catcut-label text-slate-300 font-medium", children: "Crop" }),
                      n.jsxs("button", {
                        type: "button",
                        onClick: () => Me(!me),
                        className:
                          "flex items-center justify-between gap-3 bg-[#23242c] hover:bg-[#2c2d38] text-slate-200 px-3 py-1.5 rounded-lg catcut-control font-medium cursor-pointer transition-colors",
                        children: [
                          n.jsx("span", { children: P }),
                          n.jsx(Xe, { className: "w-3.5 h-3.5 text-slate-400" }),
                        ],
                      }),
                    ],
                  }),
                  me &&
                    n.jsx("div", {
                      className:
                        "absolute bottom-full mb-2 left-10 bg-[#22232b] rounded-xl shadow-2xl py-1 min-w-[130px] z-50 animate-fadeIn",
                      children: ["Free", "1:1", "3:4", "4:3", "16:9", "9:16"].map((e) =>
                        n.jsxs(
                          "button",
                          {
                            type: "button",
                            onClick: () => We(e),
                            className:
                              "w-full flex items-center gap-2.5 px-3 py-1.5 catcut-control text-slate-200 hover:text-white hover:bg-[#2d2f3b] transition-colors cursor-pointer",
                            children: [
                              n.jsx("span", { className: "w-3 text-cyan-400 font-bold", children: P === e ? "✓" : "" }),
                              n.jsx("span", { children: e }),
                            ],
                          },
                          e,
                        ),
                      ),
                    }),
                ],
              }),
              n.jsxs("div", {
                className: "flex items-center gap-3",
                children: [
                  n.jsx("button", {
                    type: "button",
                    onClick: He,
                    className:
                      "px-4 py-1.5 rounded-lg bg-[#282a34] hover:bg-[#343644] text-slate-200 hover:text-white catcut-btn-text transition-colors cursor-pointer",
                    children: "Reset",
                  }),
                  n.jsx("button", {
                    type: "button",
                    onClick: Le,
                    className:
                      "px-5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-black font-semibold catcut-btn-text transition-all shadow-[0_0_15px_rgba(0,200,255,0.35)] cursor-pointer",
                    children: "Confirm",
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    })
  );
};
export { Oe as CropModal, Oe as default };
