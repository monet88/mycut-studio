import { j as s, u as m, v as x } from "./vendor-react-CSjxeSRk.js";
import { a7 as h } from "./index-JcJKhAqs.js";
import "./vendor-gl-DKnUHBoi.js";
const j = ({ audioName: r, isAudioReviewPlaying: c, toggleReviewAudio: i, activeFormulaIndex: a, formulaValues: d }) =>
  s.jsxs("div", {
    className: "flex-1 min-h-0 flex flex-col bg-[#141519]",
    children: [
      s.jsxs("div", {
        className: "p-3 border-b border-slate-800 bg-[#12131a] shrink-0 select-none flex items-center justify-between",
        children: [
          s.jsxs("div", {
            children: [
              s.jsx("h4", { className: "catcut-label text-slate-300", children: "22 Rhythm Formulas" }),
              s.jsx("p", {
                className: "catcut-micro text-slate-500",
                children: "RMS, MFCC, Pitch & ADSR Decomposition Algorithms",
              }),
            ],
          }),
          r &&
            s.jsxs("button", {
              type: "button",
              onClick: i,
              className: `px-2 py-1 rounded-lg catcut-micro font-normal flex items-center gap-1 transition-all ${c ? "bg-cyan-500 text-slate-950 shadow" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`,
              children: [
                c
                  ? s.jsx(m, { className: "w-2.5 h-2.5 fill-current" })
                  : s.jsx(x, { className: "w-2.5 h-2.5 fill-current" }),
                s.jsx("span", { children: c ? "Pause Review" : "Play Review" }),
              ],
            }),
        ],
      }),
      s.jsx("div", {
        className: "flex-1 min-h-0 overflow-y-auto p-3 custom-scrollbar space-y-1.5 bg-[#14151a]",
        children: h.map((e, n) => {
          const t = a !== null && a === n,
            l = a !== null && a > n,
            o = d[e.id] || "Pending Analysis";
          return s.jsxs(
            "div",
            {
              className: `p-2 rounded-xl border flex flex-col gap-1 transition-all ${t ? "bg-cyan-950/20 border-cyan-500 shadow" : l ? "bg-[#181a25]/60 border-slate-800/80" : "bg-[#12131a]/40 border-transparent"}`,
              children: [
                s.jsxs("div", {
                  className: "flex items-center justify-between",
                  children: [
                    s.jsxs("span", {
                      className: "font-normal catcut-meta text-cyan-400 tabular-nums",
                      children: ["#", String(e.id).padStart(2, "0"), " ", e.name],
                    }),
                    t
                      ? s.jsx("span", {
                          className: "catcut-micro text-cyan-400 font-normal animate-pulse",
                          children: "SCANNING...",
                        })
                      : l
                        ? s.jsx("span", { className: "catcut-micro text-cyan-500", children: "Matched" })
                        : s.jsx("span", { className: "catcut-micro text-slate-600", children: "Idle" }),
                  ],
                }),
                s.jsx("p", { className: "catcut-micro text-slate-400 leading-tight", children: e.desc }),
                s.jsxs("div", {
                  className: "flex items-center gap-2 mt-0.5",
                  children: [
                    s.jsx("div", {
                      className: "flex-1 bg-slate-950 h-1 rounded overflow-hidden",
                      children: s.jsx("div", {
                        className: `h-full transition-all duration-300 ${t ? "bg-cyan-400 animate-pulse" : l ? "bg-cyan-500" : "bg-slate-800"}`,
                        style: { width: t ? "70%" : l ? "100%" : "0%" },
                      }),
                    }),
                    s.jsx("span", { className: "catcut-micro text-slate-500 shrink-0", children: o }),
                  ],
                }),
              ],
            },
            e.id,
          );
        }),
      }),
    ],
  });
export { j as AudioDiagnosisPanel, j as default };
