import { j as e, a0 as p, bb as j, a1 as y } from "./vendor-react-CSjxeSRk.js";
const g = ({
  isOpen: m,
  aiClippingPacing: t,
  adaptiveMaxDuration: a,
  customPacingType: u,
  customPacingDuration: x,
  customMinDuration: b,
  customMaxDuration: h,
  aiClippingStep: l,
  aiClippingProgress: c,
  error: f,
  onRetry: n,
  onClose: r,
}) => {
  if (!m) return null;
  const d =
    t === "adaptive" || t === "flexible"
      ? a === 0 || a === void 0
        ? "Adaptive Voice (Auto)"
        : `Adaptive Voice (Max ${Number(a).toFixed(1)}s)`
      : t === "medium" || t === "balanced"
        ? "2.0s - 3.5s (Medium)"
        : t === "long"
          ? "3.5s - 5.0s (Long)"
          : t === "ultra_fast"
            ? "1.0s - 1.5s"
            : t === "custom"
              ? u === "range"
                ? `Custom Range (${b || 2}s - ${h || 5}s)`
                : `Custom (${x || 3}s)`
              : "1.0s - 2.0s (Short)";
  return e.jsx("div", {
    className:
      "fixed inset-0 z-[200000] bg-black/80 backdrop-blur-md flex items-center justify-center select-none animate-fadeIn",
    children: e.jsx("div", {
      className:
        "bg-[#181a20] border border-[#2a2f3d] rounded-2xl shadow-2xl p-7 flex flex-col items-center justify-center min-w-[360px] max-w-[90vw] text-center",
      children: f
        ? e.jsxs("div", {
            className: "w-full flex flex-col items-center py-2 animate-fadeIn",
            children: [
              e.jsx("div", {
                className:
                  "w-14 h-14 mb-3 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shadow-lg shadow-amber-500/5",
                children: e.jsx(p, { className: "w-7 h-7 text-amber-400" }),
              }),
              e.jsx("h4", {
                className: "catcut-title font-semibold text-slate-100 mb-1.5 tracking-tight",
                children: "Processing Interrupted",
              }),
              e.jsx("p", {
                className: "catcut-meta text-slate-400 mb-6 max-w-[320px] leading-relaxed",
                children:
                  "The AI process encountered a network error or connection timeout. Please check your connection and try again.",
              }),
              e.jsxs("div", {
                className: "flex gap-2.5 w-full",
                children: [
                  r &&
                    e.jsx("button", {
                      type: "button",
                      onClick: r,
                      className:
                        "flex-1 py-2.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/80 border border-slate-700/50 text-slate-300 catcut-control font-medium transition-all cursor-pointer",
                      children: "Close",
                    }),
                  n &&
                    e.jsxs("button", {
                      type: "button",
                      onClick: n,
                      className:
                        "flex-1 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 catcut-control font-semibold transition-all cursor-pointer shadow-md shadow-cyan-500/20 flex items-center justify-center gap-1.5",
                      children: [e.jsx(j, { className: "w-3.5 h-3.5" }), e.jsx("span", { children: "Retry Now" })],
                    }),
                ],
              }),
            ],
          })
        : e.jsxs(e.Fragment, {
            children: [
              e.jsxs("div", {
                className: "w-16 h-16 mb-4 relative flex items-center justify-center",
                children: [
                  e.jsx("div", {
                    className:
                      "absolute inset-0 rounded-full border-3 border-cyan-500/20 border-t-cyan-400 animate-spin",
                  }),
                  e.jsx(y, { className: "w-7 h-7 text-cyan-400 animate-pulse" }),
                ],
              }),
              e.jsx("h4", {
                className: "catcut-title font-semibold text-slate-100 mb-1 tracking-tight",
                children: "AI Clipping...",
              }),
              e.jsxs("p", {
                className: "catcut-meta text-slate-400 mb-5",
                children: ["Auto-syncing ", d, " pace & building 3 tracks"],
              }),
              e.jsx("div", {
                className: "w-full space-y-2.5 mb-6 text-left",
                children: [
                  { step: 1, label: "🎙️ Voice Transcription", desc: "Sync subtitle timing" },
                  { step: 2, label: "🎯 Hook Selection", desc: "Maximize audience retention" },
                  { step: 3, label: `🎬 Pacing ${d}`, desc: "Split video scenes" },
                  { step: 4, label: "✨ Build 3 Tracks", desc: "Video + Voice + Subtitles" },
                ].map((s) => {
                  const i = l > s.step,
                    o = l === s.step;
                  return e.jsxs(
                    "div",
                    {
                      className: `p-2.5 rounded-xl border transition-all flex items-center justify-between ${i ? "bg-emerald-950/30 border-emerald-500/30 text-emerald-300" : o ? "bg-cyan-950/40 border-cyan-500/50 text-cyan-300 shadow-sm" : "bg-slate-900/30 border-slate-800/40 text-slate-500 opacity-60"}`,
                      children: [
                        e.jsxs("div", {
                          className: "flex flex-col",
                          children: [
                            e.jsx("span", { className: "catcut-control font-medium", children: s.label }),
                            e.jsx("span", { className: "catcut-micro opacity-75", children: s.desc }),
                          ],
                        }),
                        e.jsx("div", {
                          className: "shrink-0 ml-2",
                          children: i
                            ? e.jsx("span", { className: "text-emerald-400 font-bold catcut-control", children: "✓" })
                            : o
                              ? e.jsx("div", {
                                  className:
                                    "w-3.5 h-3.5 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin",
                                })
                              : e.jsx("span", { className: "text-slate-600 catcut-micro", children: "○" }),
                        }),
                      ],
                    },
                    s.step,
                  );
                }),
              }),
              e.jsx("div", {
                className: "w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mb-2",
                children: e.jsx("div", {
                  className:
                    "h-full bg-gradient-to-r from-cyan-400 to-blue-500 transition-all duration-300 rounded-full",
                  style: { width: `${c}%` },
                }),
              }),
              e.jsxs("span", { className: "catcut-meta text-cyan-400 font-medium tabular-nums", children: [c, "%"] }),
              e.jsxs("div", {
                className: "flex items-center justify-center gap-1.5 mt-3 text-slate-500 catcut-micro",
                children: [
                  e.jsx("span", { className: "w-1.5 h-1.5 rounded-full bg-cyan-400/80 animate-ping inline-block" }),
                  e.jsx("span", { children: "Auto-optimizing and streaming AI processing pipeline..." }),
                ],
              }),
            ],
          }),
    }),
  });
};
export { g as AiClippingModal, g as default };
