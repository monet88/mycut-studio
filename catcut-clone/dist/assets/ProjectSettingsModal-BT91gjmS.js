import { R as i, j as e, X as ve, a2 as be, Z as je, T as ye } from "./vendor-react-CSjxeSRk.js";
import {
  ab as Ce,
  u as Ne,
  ac as Se,
  ad as we,
  ae as Re,
  af as N,
  ag as Te,
  ah as b,
  ai as De,
  aj as ke,
  ak as Ie,
} from "./index-JcJKhAqs.js";
import "./vendor-gl-DKnUHBoi.js";
const ze = ({
  isOpen: _,
  onClose: W,
  folderInputRef: Y,
  currentProjectName: j,
  setCurrentProjectName: E,
  importedMediaMode: S,
  setImportedMediaMode: O,
  exportOptions: s,
  setExportOptions: ee,
  setManualRatioChosen: A,
  saveToUndo: te,
  setStatusMessage: p,
  handleSaveCurrentProject: ae,
  currentProjectId: le,
}) => {
  const se = Ce("projectSettings"),
    h = _ !== void 0 ? _ : se,
    w =
      W ||
      (() => {
        (N.setSettingsTargetTimelineId(null), De.close("projectSettings"));
      }),
    { t: n } = Ne(),
    { timelines: m, activeTimelineId: g } = Se(),
    H = we(),
    ce = m.length > 1,
    [K, L] = i.useState(""),
    [R, M] = i.useState("0.00 MB"),
    [U, Z] = i.useState(0),
    [ie, G] = i.useState(!1),
    [J, Q] = i.useState(!1),
    o = le || Re(),
    [ne, re] = i.useState(""),
    [T, D] = i.useState(j),
    [k, oe] = i.useState(S),
    [d, I] = i.useState((s == null ? void 0 : s.aspectRatio) || "Original"),
    [V, P] = i.useState((s == null ? void 0 : s.resolution) || "1080p"),
    [X, $] = i.useState((s == null ? void 0 : s.fps) === 60 ? 60 : 30),
    [B, y] = i.useState(!1);
  i.useEffect(() => {
    var t;
    if (h) {
      const l = H || g || ((t = m[0]) == null ? void 0 : t.id) || "",
        a = m.find((u) => u.id === l),
        c = l && l !== g && a != null && a.exportOptions ? a.exportOptions : s;
      (L(l),
        D(j),
        oe(S),
        I((c == null ? void 0 : c.aspectRatio) || "Original"),
        P((c == null ? void 0 : c.resolution) || "1080p"),
        $((c == null ? void 0 : c.fps) === 60 ? 60 : 30),
        y(!1));
    }
  }, [h, H]);
  const de = i.useCallback(
    (t) => {
      L(t);
      const l = m.find((c) => c.id === t),
        a = t === g ? s : (l == null ? void 0 : l.exportOptions) || s;
      (I((a == null ? void 0 : a.aspectRatio) || "Original"),
        P((a == null ? void 0 : a.resolution) || "1080p"),
        $((a == null ? void 0 : a.fps) === 60 ? 60 : 30));
    },
    [m, g, s],
  );
  i.useEffect(() => {
    h &&
      fetch("/api/settings")
        .then((t) => t.json())
        .then((t) => {
          if (t != null && t.draftsDir) {
            let l = t.draftsDir;
            (/^[a-zA-Z]:[/\\]*$/.test(l.trim()) && (l = `${l.trim().substring(0, 2)}\\Catcut\\Catcut Projects`), re(l));
          }
        })
        .catch(() => {});
  }, [h]);
  const ue = () => {
      (fetch("/api/media/reveal-in-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: o }),
      }).catch(() => {}),
        p("📂 Opened project directory in Explorer"));
    },
    z = i.useRef(!1),
    x = i.useRef(null),
    q = async (t = !1) => {
      if (!(!o || z.current)) {
        ((z.current = !0), !t && !R && G(!0));
        try {
          const l = await fetch(`/api/projects/${o}/cache-info`);
          if (l.ok) {
            const a = await l.json();
            (M(a.formattedSize || "0.00 MB"), Z(a.bytes || 0));
          }
        } catch {
        } finally {
          ((z.current = !1), G(!1));
        }
      }
    },
    v = i.useCallback(() => {
      (y(!1), N.setSettingsTargetTimelineId(null), w());
    }, [w]);
  i.useEffect(() => {
    if (h) {
      q(!1);
      const t = (a) => {
          var c;
          (!((c = a == null ? void 0 : a.detail) != null && c.projectId) || a.detail.projectId === o) &&
            (x.current && clearTimeout(x.current),
            (x.current = setTimeout(() => {
              q(!0);
            }, 800)));
        },
        l = (a) => {
          a.key === "Escape" && (a.stopPropagation(), v());
        };
      return (
        window.addEventListener("catcut:project-cache-updated", t),
        window.addEventListener("keydown", l, !0),
        () => {
          (x.current && clearTimeout(x.current),
            window.removeEventListener("catcut:project-cache-updated", t),
            window.removeEventListener("keydown", l, !0));
        }
      );
    }
  }, [h, o, v]);
  const fe = () => {
      !o || U <= 0 || y(!0);
    },
    he = () => {
      const t = T.trim() || j,
        l = d === "9:16" || d === "3:4" || d === "5.8-inch",
        a = K || g,
        c = !a || a === g,
        u = m.find((C) => C.id === a),
        r = c ? s : (u == null ? void 0 : u.exportOptions) || s,
        f = {
          ...r,
          aspectRatio: d,
          orientation: d === "Original" ? (r == null ? void 0 : r.orientation) : l ? "vertical" : "horizontal",
          resolution: V,
          fps: X,
        },
        ge = B && !!o;
      (y(!1), N.setSettingsTargetTimelineId(null), w(), t !== j && E(t), k !== S && (O(k), te()));
      const pe =
        f.aspectRatio !== (r == null ? void 0 : r.aspectRatio) ||
        f.orientation !== (r == null ? void 0 : r.orientation) ||
        f.resolution !== (r == null ? void 0 : r.resolution) ||
        f.fps !== (r == null ? void 0 : r.fps);
      (a && N.updateTimelineSettings(a, { exportOptions: f, manualRatioChosen: d !== "Original" }),
        pe && (Ie(), c && (ee(f), A && f.aspectRatio !== (s == null ? void 0 : s.aspectRatio) && A(d !== "Original"))),
        ae({ currentProjectName: t, exportOptions: c ? f : s, importedMediaMode: k }),
        ge && o
          ? (Q(!0),
            fetch(`/api/projects/${o}/clear-cache`, { method: "POST" })
              .then(async (C) => {
                if (C.ok) {
                  const xe = await C.json();
                  (M("0.00 MB"),
                    Z(0),
                    ke(o),
                    p == null ||
                      p(`✅ Saved project settings "${t}" & cleared cache (${xe.freedFormatted || "0 KB"})!`));
                }
              })
              .catch(() => {})
              .finally(() => Q(!1)))
          : p(`✅ Saved project settings "${t}"!`));
    };
  if (!h) return null;
  const F = B ? 0 : U,
    me = B ? "0.00 MB" : R || "0.00 MB";
  return e.jsx("div", {
    className:
      "fixed inset-0 z-[99999] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 select-none animate-in fade-in duration-150",
    onClick: v,
    children: e.jsxs("div", {
      className:
        "bg-[#1b1b1e] rounded-2xl shadow-2xl max-w-[490px] w-full flex flex-col relative text-slate-200 select-none overflow-hidden animate-in zoom-in-95 duration-150",
      onClick: (t) => t.stopPropagation(),
      children: [
        e.jsxs("div", {
          className: "h-12 px-5 bg-[#161618] flex items-center justify-between shrink-0 rounded-t-2xl",
          children: [
            e.jsx("h3", {
              className: "catcut-heading-modal tracking-wide text-[#e2e8f0]",
              children: n("editor.projectSettings"),
            }),
            e.jsx("button", {
              type: "button",
              onClick: v,
              className:
                "p-1.5 rounded-lg text-slate-400 hover:text-[#e2e8f0] hover:bg-white/10 transition-colors cursor-pointer",
              children: e.jsx(ve, { className: "w-4 h-4" }),
            }),
          ],
        }),
        e.jsxs("div", {
          className: "p-5 space-y-4 bg-[#1b1b1e]",
          children: [
            e.jsx("input", {
              type: "file",
              ref: Y,
              webkitdirectory: "",
              directory: "",
              className: "hidden",
              onChange: (t) => {
                const l = t.target.files;
                if (l && l.length > 0) {
                  const a = l[0],
                    u = (a.webkitRelativePath || "").split("/")[0] || a.name;
                  u && D(u);
                }
              },
            }),
            e.jsxs("div", {
              className: "bg-[#141416] rounded-xl p-4 space-y-3.5",
              children: [
                e.jsxs("div", {
                  className: "grid grid-cols-[110px_1fr] items-center gap-2",
                  children: [
                    e.jsx("label", { className: "catcut-label text-[#c0c4d6] text-left", children: n("editor.name") }),
                    e.jsx("input", {
                      type: "text",
                      value: T,
                      onChange: (t) => D(t.target.value),
                      className: "catcut-editor-input px-3 py-1.5 catcut-value text-slate-200 w-full",
                    }),
                  ],
                }),
                e.jsxs("div", {
                  className: "grid grid-cols-[110px_1fr] items-center gap-2",
                  children: [
                    e.jsx("label", {
                      className: "catcut-label text-[#c0c4d6] text-left",
                      children: n("editor.saveTo"),
                    }),
                    e.jsxs("div", {
                      className: "flex items-center justify-between gap-2 bg-[#1d1d21] rounded-lg px-3 py-1.5 min-w-0",
                      children: [
                        (() => {
                          const t = `${ne}/${T || o || "Test1"}`.replace(/[\/\\]+/g, "\\");
                          return e.jsx("span", {
                            className: "catcut-value catcut-label truncate text-left select-all text-[#c0c4d6]",
                            title: t,
                            children: Te(t, 38),
                          });
                        })(),
                        e.jsx("button", {
                          type: "button",
                          onClick: ue,
                          className:
                            "p-1 text-slate-400 hover:text-cyan-400 hover:bg-white/10 rounded-lg cursor-pointer transition-colors shrink-0",
                          "data-catcut-tooltip": n("editor.openProjectFolder"),
                          children: e.jsx(be, { className: "w-3.5 h-3.5" }),
                        }),
                      ],
                    }),
                  ],
                }),
                !1,
                e.jsx("div", { className: "border-t border-[#25252a] my-2" }),
                ce &&
                  e.jsxs("div", {
                    className: "grid grid-cols-[110px_1fr] items-center gap-2",
                    "data-settings-apply-to-timeline": "true",
                    children: [
                      e.jsx("label", {
                        className: "catcut-label text-[#c0c4d6] text-left",
                        children: n("timeline.applyTo"),
                      }),
                      e.jsx(b, {
                        value: K || g,
                        onChange: (t) => de(String(t)),
                        options: m.map((t) => ({ value: t.id, label: t.name })),
                      }),
                    ],
                  }),
                e.jsxs("div", {
                  className: "grid grid-cols-[110px_1fr] items-center gap-2",
                  children: [
                    e.jsx("label", {
                      className: "catcut-label text-[#c0c4d6] text-left",
                      children: n("editor.aspectRatio"),
                    }),
                    e.jsx(b, {
                      value: d,
                      onChange: (t) => I(t),
                      options: [
                        { value: "Original", label: n("player.original") },
                        { value: "16:9", label: "16:9" },
                        { value: "4:3", label: "4:3" },
                        { value: "2.35:1", label: "2.35:1" },
                        { value: "2:1", label: "2:1" },
                        { value: "1.85:1", label: "1.85:1" },
                        { value: "9:16", label: "9:16" },
                        { value: "3:4", label: "3:4" },
                        { value: "5.8-inch", label: "5.8-inch" },
                        { value: "1:1", label: "1:1" },
                      ],
                    }),
                  ],
                }),
                e.jsxs("div", {
                  className: "grid grid-cols-[110px_1fr] items-center gap-2",
                  children: [
                    e.jsx("label", {
                      className: "catcut-label text-[#c0c4d6] text-left",
                      children: n("editor.resolution"),
                    }),
                    e.jsx(b, {
                      value: V,
                      onChange: (t) => P(t),
                      options: [
                        { value: "Adapted", label: n("editor.adapted") },
                        { value: "1080p", label: "1080p Full HD" },
                        { value: "2K", label: "2K Quad HD" },
                        { value: "4K", label: "4K Ultra HD" },
                        { value: "720p", label: "720p HD" },
                        { value: "480p", label: "480p SD" },
                      ],
                    }),
                  ],
                }),
                e.jsxs("div", {
                  className: "grid grid-cols-[110px_1fr] items-center gap-2",
                  children: [
                    e.jsxs("label", {
                      className: "catcut-label text-[#c0c4d6] text-left flex items-center gap-1",
                      children: [
                        e.jsx("span", { children: n("editor.frameRate") }),
                        e.jsx(je, { className: "w-3 h-3 text-slate-500" }),
                      ],
                    }),
                    e.jsx(b, {
                      value: X,
                      onChange: (t) => $(Number(t) === 60 ? 60 : 30),
                      options: [
                        { value: 30, label: "30.00 fps" },
                        { value: 60, label: "60.00 fps" },
                      ],
                    }),
                  ],
                }),
                e.jsxs("div", {
                  className: "grid grid-cols-[110px_1fr] items-center gap-2",
                  children: [
                    e.jsx("label", {
                      className: "catcut-label text-[#c0c4d6] text-left",
                      children: n("editor.colorSpace"),
                    }),
                    e.jsx(b, {
                      value: "Rec. 709 SDR",
                      onChange: () => {},
                      options: [
                        { value: "Rec. 709 SDR", label: "Rec. 709 SDR" },
                        { value: "HDR", label: "HDR Rec. 2020" },
                      ],
                    }),
                  ],
                }),
                e.jsxs("div", {
                  className: "grid grid-cols-[110px_1fr] items-center gap-2 pt-2",
                  children: [
                    e.jsx("label", {
                      className: "catcut-label text-[#c0c4d6] text-left",
                      children: n("editor.cacheSize"),
                    }),
                    e.jsxs("div", {
                      className: "flex items-center gap-3",
                      children: [
                        e.jsx("span", {
                          className: "catcut-value text-slate-200 font-mono text-xs",
                          children: ie && !R ? n("editor.calculating") : me,
                        }),
                        e.jsx("button", {
                          type: "button",
                          disabled: J || F <= 0,
                          onClick: fe,
                          className: `p-1.5 rounded-lg transition-all cursor-pointer ${F > 0 ? "catcut-editor-btn hover:!bg-rose-500/20 hover:!text-rose-400" : "bg-[#18181a] text-slate-600 cursor-not-allowed opacity-40"}`,
                          "data-catcut-tooltip": F > 0 ? n("editor.clearProjectCache") : n("editor.cacheEmpty"),
                          children: e.jsx(ye, { className: `w-3.5 h-3.5 ${J ? "animate-spin text-rose-400" : ""}` }),
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
        e.jsxs("div", {
          className: "px-5 py-3 bg-[#161618] flex items-center justify-end gap-3 rounded-b-2xl",
          children: [
            e.jsx("button", {
              type: "button",
              onClick: he,
              className:
                "px-5 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold catcut-btn-text rounded-lg transition-all cursor-pointer shadow-md active:scale-95 text-center min-w-[110px]",
              children: n("common.save"),
            }),
            e.jsx("button", {
              type: "button",
              onClick: v,
              className:
                "px-5 py-2 catcut-editor-btn text-slate-300 hover:text-white catcut-btn-text rounded-lg text-center min-w-[110px]",
              children: n("common.cancel"),
            }),
          ],
        }),
      ],
    }),
  });
};
export { ze as ProjectSettingsModal, ze as default };
