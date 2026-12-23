import { r as $, j as o, X as rt, u as et, v as ot } from "./vendor-react-CSjxeSRk.js";
import { a1 as F, a3 as ct, a8 as R, a9 as W, aa as M } from "./index-JcJKhAqs.js";
import "./vendor-gl-DKnUHBoi.js";
const mt = ({
  replaceModalState: n,
  setReplaceModalState: g,
  replaceVideoRef: s,
  segments: O,
  setSegments: S,
  overlayClips: tt,
  setOverlayClips: nt,
  isProxyEnabled: A,
  saveToUndo: it,
  handleSaveCurrentProject: z,
  setStatusMessage: q,
  videoPlayerRef: B,
  videoPlayerRefB: Y,
  lastActiveMediaClipIdRef: G,
  getFilmstripThumbs: E,
  currentTime: N = 0,
  projectMediaAssets: H = [],
}) => {
  var Z;
  const L = n.incomingAsset
      ? A && n.incomingAsset.proxyStatus === "ready" && n.incomingAsset.proxyUrl
        ? n.incomingAsset.proxyUrl
        : n.incomingAsset.proxyUrl || n.incomingAsset.url
      : "",
    J = L ? E(L, (Z = n.incomingAsset) == null ? void 0 : Z.id) || F(L) || [] : [],
    [X, _] = $.useState(J.length >= 16 ? J : []),
    K = $.useRef(null),
    I = $.useRef(null),
    Q = (t, r = !1) => {
      if ((t.preventDefault(), !n.incomingAsset)) return;
      (s.current && !s.current.paused && s.current.pause(), n.isPlaying && g((i) => ({ ...i, isPlaying: !1 })));
      const h = K.current;
      if (!h) return;
      const d = h.getBoundingClientRect(),
        u = d.width || 400,
        a = Math.max(0.5, n.incomingAsset.duration),
        l = Math.max(0, a - n.targetDuration);
      let j = n.cropStartTime;
      if (!r) {
        const w = Math.max(0, Math.min(1, (t.clientX - d.left) / u)) * a;
        if (
          ((j = Math.max(0, Math.min(l, w - n.targetDuration / 2))), g((x) => ({ ...x, cropStartTime: j })), I.current)
        ) {
          const x = l > 0 ? j / a : 0;
          I.current.style.left = `${x * 100}%`;
        }
        if (s.current)
          try {
            s.current.currentTime = j;
          } catch {}
      }
      const y = t.clientX;
      let f = j,
        e = !1,
        b = null,
        T = null;
      const P = () => {
          if (b === null) {
            e = !1;
            return;
          }
          const i = s.current;
          if (!i || i.readyState === 0) {
            e = !1;
            return;
          }
          const w = b;
          ((b = null), (e = !0));
          let x = !1;
          const U = () => {
            x ||
              ((x = !0),
              i.removeEventListener("seeked", U),
              T && (clearTimeout(T), (T = null)),
              requestAnimationFrame(() => {
                b !== null ? P() : (e = !1);
              }));
          };
          (i.addEventListener("seeked", U, { once: !0 }),
            (T = setTimeout(() => {
              x || U();
            }, 500)));
          try {
            i.currentTime = w;
          } catch {
            U();
          }
        },
        c = (i) => {
          const x = ((i.clientX - y) / u) * a;
          if (((f = Math.max(0, Math.min(l, j + x))), I.current)) {
            const U = l > 0 ? f / a : 0;
            I.current.style.left = `${U * 100}%`;
          }
          ((b = f), e || P());
        },
        k = () => {
          if (
            (T && (clearTimeout(T), (T = null)),
            (b = null),
            window.removeEventListener("mousemove", c),
            window.removeEventListener("mouseup", k),
            g((i) => ({ ...i, cropStartTime: f })),
            s.current)
          )
            try {
              s.current.currentTime = f;
            } catch {}
        };
      (window.addEventListener("mousemove", c), window.addEventListener("mouseup", k));
    };
  return (
    $.useEffect(() => {
      if (!n.isOpen || !n.incomingAsset) return;
      const t = n.incomingAsset,
        r = A && t.proxyStatus === "ready" && t.proxyUrl ? t.proxyUrl : t.proxyUrl || t.url,
        h = Math.max(0.5, t.duration || 10),
        d = E(r, t.id);
      if (d && d.length >= 16) {
        _(d);
        return;
      }
      const u = F(r) || (t.url ? F(t.url) : null);
      if (u && u.length >= 16) {
        _(u);
        return;
      }
      let a = !1;
      return (
        ct(r, 16, h, (l) => {
          !a && l && l.length > 0 && _(l);
        }).then((l) => {
          !a && l && l.length > 0 && _(l);
        }),
        () => {
          a = !0;
        }
      );
    }, [n.isOpen, n.incomingAsset, A, E]),
    !n.isOpen || !n.incomingAsset
      ? null
      : o.jsx("div", {
          className:
            "fixed inset-0 bg-black/75 backdrop-blur-sm z-[99999] flex items-center justify-center p-4 animate-in fade-in duration-150 select-none",
          onClick: () => {
            (s.current && s.current.pause(), g((t) => ({ ...t, isOpen: !1, isPlaying: !1 })));
          },
          children: o.jsxs("div", {
            className:
              "bg-[#1e1f26] border border-[#2e303d] rounded-2xl shadow-2xl w-full max-w-[440px] overflow-hidden flex flex-col p-4 space-y-1.5 animate-in zoom-in-95 duration-150",
            onClick: (t) => t.stopPropagation(),
            children: [
              o.jsxs("div", {
                className: "flex items-center justify-between pb-1 border-b border-[#2a2c38]",
                children: [
                  o.jsx("h3", { className: "text-sm font-bold text-white tracking-wide", children: "Replace" }),
                  o.jsx("button", {
                    type: "button",
                    onClick: () => {
                      (s.current && s.current.pause(), g((t) => ({ ...t, isOpen: !1, isPlaying: !1 })));
                    },
                    className:
                      "w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer",
                    children: o.jsx(rt, { className: "w-4 h-4" }),
                  }),
                ],
              }),
              o.jsx("div", {
                className: "relative w-full h-[280px] flex items-center justify-center overflow-hidden bg-transparent",
                children:
                  n.incomingAsset.type === "video"
                    ? o.jsx("video", {
                        ref: s,
                        src:
                          A && n.incomingAsset.proxyStatus === "ready" && n.incomingAsset.proxyUrl
                            ? n.incomingAsset.proxyUrl
                            : n.incomingAsset.url,
                        className: "w-full h-full object-contain rounded-none cursor-pointer",
                        playsInline: !0,
                        preload: "auto",
                        onLoadedMetadata: () => {
                          if (s.current && n.cropStartTime > 0)
                            try {
                              s.current.currentTime = n.cropStartTime;
                            } catch {}
                        },
                        onClick: () => {
                          s.current &&
                            (n.isPlaying
                              ? (s.current.pause(), g((t) => ({ ...t, isPlaying: !1 })))
                              : ((s.current.currentTime = n.cropStartTime),
                                s.current.play().catch(() => {}),
                                g((t) => ({ ...t, isPlaying: !0 }))));
                        },
                        onTimeUpdate: (t) => {
                          if (!n.isPlaying) return;
                          const r = t.currentTarget.currentTime,
                            h = n.cropStartTime + n.targetDuration;
                          r >= h &&
                            (t.currentTarget.pause(),
                            (t.currentTarget.currentTime = n.cropStartTime),
                            g((d) => ({ ...d, isPlaying: !1 })));
                        },
                        onEnded: () => {
                          (s.current && (s.current.currentTime = n.cropStartTime), g((t) => ({ ...t, isPlaying: !1 })));
                        },
                      })
                    : o.jsx("img", {
                        src: n.incomingAsset.url,
                        className: "w-full h-full object-contain rounded-none",
                        alt: n.incomingAsset.name,
                      }),
              }),
              n.incomingAsset.type === "video" &&
                o.jsx("div", {
                  className: "flex items-center justify-center py-0.5",
                  children: o.jsx("button", {
                    type: "button",
                    onClick: () => {
                      s.current &&
                        (n.isPlaying
                          ? (s.current.pause(), g((t) => ({ ...t, isPlaying: !1 })))
                          : ((s.current.currentTime = n.cropStartTime),
                            s.current.play().catch(() => {}),
                            g((t) => ({ ...t, isPlaying: !0 }))));
                    },
                    className:
                      "p-1 text-slate-300 hover:text-white transition-colors cursor-pointer flex items-center justify-center bg-transparent border-none outline-none focus:outline-none focus:ring-0 active:bg-transparent",
                    children: n.isPlaying
                      ? o.jsx(et, { className: "w-4 h-4 fill-current text-slate-300 hover:text-white" })
                      : o.jsx(ot, { className: "w-4 h-4 fill-current text-slate-300 hover:text-white ml-0.5" }),
                  }),
                }),
              o.jsxs("div", {
                className: "space-y-1",
                children: [
                  o.jsxs("div", {
                    ref: K,
                    onMouseDown: (t) => Q(t, !1),
                    className:
                      "relative w-full h-11 bg-[#121318] rounded-xl border border-[#2b2d3d] overflow-hidden flex items-center cursor-pointer select-none",
                    children: [
                      (() => {
                        const t = n.incomingAsset,
                          r = X && X.length > 0 ? X : E(t.proxyUrl || t.url, t.id),
                          h = t.poster && t.poster.startsWith("data:image/") ? t.poster : null,
                          d = Math.max(12, Math.min(16, r.length || 12));
                        return o.jsx("div", {
                          className: "absolute inset-0 flex",
                          children: Array.from({ length: d }).map((u, a) => {
                            const l = a / (d - 1),
                              j = r && r.length > 0 ? Math.min(r.length - 1, Math.round(l * (r.length - 1))) : 0,
                              y = r && r.length > 0 ? r[j] : null,
                              f = y && y.startsWith("data:image/") ? y : h;
                            return o.jsx(
                              "div",
                              {
                                className: "h-full flex-1 border-r border-black/20 overflow-hidden bg-[#181a22]",
                                children: f
                                  ? o.jsx("img", {
                                      src: f,
                                      className: "w-full h-full object-cover opacity-70 pointer-events-none",
                                      alt: "",
                                    })
                                  : null,
                              },
                              a,
                            );
                          }),
                        });
                      })(),
                      (() => {
                        const t = Math.max(0.5, n.incomingAsset.duration),
                          r = Math.min(1, Math.max(0.05, n.targetDuration / t)),
                          d = Math.max(0, t - n.targetDuration) > 0 ? Math.min(1, Math.max(0, n.cropStartTime / t)) : 0;
                        return o.jsx("div", {
                          ref: I,
                          style: { left: `${d * 100}%`, width: `${r * 100}%` },
                          className:
                            "absolute top-0 bottom-0 border-2 border-[#FFE600] rounded bg-[#FFE600]/15 shadow-lg shadow-black/60 cursor-ew-resize flex items-center justify-between px-1 z-20 select-none touch-none",
                          onMouseDown: (u) => {
                            (u.stopPropagation(), Q(u, !0));
                          },
                        });
                      })(),
                    ],
                  }),
                  o.jsx("div", {
                    className: "text-center catcut-micro text-slate-300 font-semibold pt-0.5 tabular-nums",
                    children: R(n.targetDuration),
                  }),
                ],
              }),
              o.jsxs("div", {
                className: "flex items-center justify-between gap-2 pt-2 border-t border-[#2a2c38]",
                children: [
                  o.jsxs("label", {
                    className: "flex items-center gap-2 catcut-label text-slate-200 cursor-pointer select-none",
                    children: [
                      o.jsx("input", {
                        type: "checkbox",
                        checked: n.useOriginalEffects,
                        onChange: (t) => g((r) => ({ ...r, useOriginalEffects: t.target.checked })),
                        className:
                          "w-3.5 h-3.5 rounded bg-[#101116] border-[#3a3c4d] text-cyan-400 focus:ring-0 focus:outline-none cursor-pointer accent-cyan-400",
                      }),
                      o.jsx("span", { children: "Use the original video effect" }),
                    ],
                  }),
                  o.jsxs("div", {
                    className: "flex items-center gap-2",
                    children: [
                      o.jsx("button", {
                        type: "button",
                        onClick: () => {
                          it();
                          const t = n.incomingAsset;
                          if (t) {
                            if (
                              (s.current && s.current.pause(), n.targetSegmentIdx !== void 0 && O[n.targetSegmentIdx])
                            ) {
                              const r = n.targetSegmentIdx,
                                h = t.type === "video" || t.type === "image",
                                d = (H || []).find((i) =>
                                  h &&
                                  (i.type === "audio" || /\.(mp3|wav|ogg|aac|m4a|flac)$/i.test(i.url || i.name || ""))
                                    ? !1
                                    : (t.id && i.id === t.id) || (t.url && (i.url === t.url || i.originalUrl === t.url))
                                      ? !0
                                      : t.name && i.name && i.name === t.name
                                        ? h
                                          ? i.type !== "audio"
                                          : i.type === t.type
                                        : !1,
                                ),
                                u = d && d.type !== "audio" ? d : t.type !== "audio" ? t : null,
                                a = (u == null ? void 0 : u.url) || t.url,
                                l = n.cropStartTime || 0,
                                j = n.targetDuration || 5,
                                y = t.duration || j,
                                f = Math.min(j, Math.max(0.5, y - l));
                              S((i) => {
                                const w = [...i];
                                return (
                                  (w[r] = {
                                    ...w[r],
                                    short_title: (u == null ? void 0 : u.name) || t.name || w[r].short_title,
                                    matched_video_id: (u == null ? void 0 : u.id) || t.id,
                                    matched_video_url: a,
                                    matched_start: l,
                                    matched_end: l + f,
                                  }),
                                  w
                                );
                              });
                              const e = O[r],
                                b = (e == null ? void 0 : e.timelineStart) ?? 0,
                                T = (e == null ? void 0 : e.duration) ?? f;
                              if (N !== void 0 && N >= b && N < b + T) {
                                const i = A && t.proxyUrl ? t.proxyUrl : a,
                                  w = i.startsWith("http") ? i : window.location.origin + i,
                                  x = Math.max(0, N - b),
                                  U = Math.max(0.01, l + x * ((e == null ? void 0 : e.speed) ?? 1)),
                                  D = e == null ? void 0 : e.visual_id,
                                  m = D ? `seg_${D}` : `seg_${r}`;
                                ((G.current = m),
                                  [B.current, Y.current].forEach((v) => {
                                    if (!v) return;
                                    v.src !== w && !v.src.endsWith(a) && ((v.src = w), (v.preload = "auto"), v.load());
                                    const p = () => {
                                      try {
                                        v.currentTime = U;
                                      } catch {}
                                    };
                                    v.readyState >= 1 ? p() : v.addEventListener("loadedmetadata", p, { once: !0 });
                                  }));
                              }
                              const c = e == null ? void 0 : e.matched_video_url,
                                k = e == null ? void 0 : e.matched_video_id;
                              (c &&
                                c !== a &&
                                (W(c, k),
                                window.dispatchEvent(
                                  new CustomEvent("catcut:invalidate-filmstrip", { detail: { url: c, assetId: k } }),
                                )),
                                a && M(a).catch(() => {}),
                                z(),
                                q(`Replaced clip with "${(u == null ? void 0 : u.name) || t.name}" (${R(f)})`),
                                g((i) => ({ ...i, isOpen: !1, isPlaying: !1 })));
                              return;
                            }
                            if (n.targetClipId) {
                              const r = n.targetClipId,
                                h = n.cropStartTime || 0,
                                d = n.targetDuration || 5,
                                u = t.duration || d,
                                a = Math.min(d, Math.max(0.5, u - h)),
                                l = t.type === "video" || t.type === "image",
                                y =
                                  (H || []).find((m) =>
                                    l &&
                                    (m.type === "audio" || /\.(mp3|wav|ogg|aac|m4a|flac)$/i.test(m.url || m.name || ""))
                                      ? !1
                                      : (t.id && m.id === t.id) ||
                                          (t.url && (m.url === t.url || m.originalUrl === t.url))
                                        ? !0
                                        : t.name && m.name && m.name === t.name
                                          ? l
                                            ? m.type !== "audio"
                                            : m.type === t.type
                                          : !1,
                                  ) || t,
                                f = y.url,
                                e = y.proxyUrl,
                                b = y.proxyStatus || "none",
                                T = y.originalUrl || y.url,
                                P = t.name || y.name;
                              (nt((m) =>
                                m.map((v) => {
                                  if (v.id !== r) return v;
                                  const p = {
                                    ...v,
                                    url: f,
                                    assetId: y.id || t.id,
                                    name: P,
                                    type: t.type === "image" ? "image" : "video",
                                    mediaOffset: h,
                                    duration: a,
                                    originalUrl: T,
                                    proxyUrl: e,
                                    proxyStatus: b,
                                  };
                                  return (
                                    delete p.localUrl,
                                    n.useOriginalEffects ||
                                      ((p.scale = 100),
                                      (p.positionX = 0),
                                      (p.positionY = 0),
                                      (p.rotate = 0),
                                      (p.opacity = 100),
                                      (p.keyframes = [])),
                                    p
                                  );
                                }),
                              ),
                                (G.current = null));
                              const c = tt.find((m) => m.id === r),
                                k = (c == null ? void 0 : c.timelineStart) ?? 0,
                                i = (c == null ? void 0 : c.duration) ?? a;
                              if (N !== void 0 && N >= k && N < k + i) {
                                const m = A && b === "ready" && e ? e : f,
                                  v = m.startsWith("http") ? m : window.location.origin + m,
                                  p = Math.max(0, N - k),
                                  st = Math.max(0.01, h + p * ((c == null ? void 0 : c.speed) ?? 1));
                                [B.current, Y.current].forEach((C) => {
                                  if (!C) return;
                                  ((C.src = v), (C.preload = "auto"), C.load());
                                  const V = () => {
                                    try {
                                      C.currentTime = st;
                                    } catch {}
                                  };
                                  C.readyState >= 1 ? V() : C.addEventListener("loadedmetadata", V, { once: !0 });
                                });
                              }
                              const x = c == null ? void 0 : c.url,
                                U = c == null ? void 0 : c.assetId,
                                D = c == null ? void 0 : c.proxyUrl;
                              (x &&
                                x !== f &&
                                (W(x, U),
                                D && W(D),
                                window.dispatchEvent(
                                  new CustomEvent("catcut:invalidate-filmstrip", { detail: { url: x, assetId: U } }),
                                )),
                                f && M(f).catch(() => {}),
                                z(),
                                q(`Replaced overlay clip with "${t.name}"`),
                                g((m) => ({ ...m, isOpen: !1, isPlaying: !1 })));
                            }
                          }
                        },
                        className:
                          "px-4 py-1.5 rounded-lg bg-[#00c8ff] hover:bg-[#00b2e6] text-[#111318] font-semibold catcut-btn-text transition-colors cursor-pointer",
                        children: "Replace clip",
                      }),
                      o.jsx("button", {
                        type: "button",
                        onClick: () => {
                          (s.current && s.current.pause(), g((t) => ({ ...t, isOpen: !1, isPlaying: !1 })));
                        },
                        className:
                          "px-4 py-1.5 rounded-lg bg-[#2e303d] hover:bg-[#3d4050] text-slate-300 hover:text-white catcut-btn-text transition-colors cursor-pointer",
                        children: "Cancel",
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
export { mt as ReplaceMediaModal, mt as default };
