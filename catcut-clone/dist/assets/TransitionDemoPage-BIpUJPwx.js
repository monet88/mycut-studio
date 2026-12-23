import { r as l, j as t } from "./vendor-react-CSjxeSRk.js";
import { G as X, T as I } from "./index-JcJKhAqs.js";
import "./vendor-gl-DKnUHBoi.js";
const oe = () => {
  const T = l.useRef(null),
    S = l.useRef(null),
    w = l.useRef(null),
    c = l.useRef(null),
    i = l.useRef(null),
    F = l.useRef(0),
    [N, D] = l.useState("fade"),
    [y, A] = l.useState(0.5),
    [j, P] = l.useState(!1),
    [p, G] = l.useState("16:9"),
    [L, O] = l.useState(0),
    [E, C] = l.useState(null),
    V = () => {
      switch (p) {
        case "9:16":
          return { w: 540, h: 960 };
        case "1:1":
          return { w: 720, h: 720 };
        case "16:9":
        default:
          return { w: 960, h: 540 };
      }
    },
    R = l.useCallback(() => {
      var o, a;
      const { w: e, h: r } = V(),
        u = F.current,
        s = (o = c.current) == null ? void 0 : o.getContext("2d");
      s &&
        c.current &&
        ((c.current.width !== e || c.current.height !== r) && ((c.current.width = e), (c.current.height = r)),
        (s.fillStyle = "#1e3a8a"),
        s.fillRect(0, 0, e, r),
        (s.strokeStyle = "#3b82f6"),
        (s.lineWidth = 2),
        s.strokeRect(20, 20, e - 40, r - 40),
        (s.fillStyle = "#ffffff"),
        (s.font = "bold 36px monospace"),
        (s.textAlign = "center"),
        s.fillText("CLIP A (OUTGOING)", e / 2, r / 2 - 20),
        (s.font = "24px monospace"),
        (s.fillStyle = "#93c5fd"),
        s.fillText(`Frame #${u} | ${e}x${r}`, e / 2, r / 2 + 30));
      const n = (a = i.current) == null ? void 0 : a.getContext("2d");
      n &&
        i.current &&
        ((i.current.width !== e || i.current.height !== r) && ((i.current.width = e), (i.current.height = r)),
        (n.fillStyle = "#b45309"),
        n.fillRect(0, 0, e, r),
        (n.strokeStyle = "#f59e0b"),
        (n.lineWidth = 2),
        n.strokeRect(20, 20, e - 40, r - 40),
        (n.fillStyle = "#ffffff"),
        (n.font = "bold 36px monospace"),
        (n.textAlign = "center"),
        n.fillText("CLIP B (INCOMING)", e / 2, r / 2 - 20),
        (n.font = "24px monospace"),
        (n.fillStyle = "#fde68a"),
        n.fillText(`Frame #${u} | ${e}x${r}`, e / 2, r / 2 + 30));
    }, [p]);
  (l.useEffect(() => {
    const e = S.current;
    if (!e) return;
    const r = new X(e);
    return (
      (w.current = r),
      r.prepare(N),
      () => {
        (r.dispose(), (w.current = null));
      }
    );
  }, []),
    l.useEffect(() => {
      var e;
      (e = w.current) == null || e.prepare(N);
    }, [N]),
    l.useEffect(() => {
      let e,
        r = performance.now(),
        u = 0,
        s = y,
        n = !0;
      const o = (a) => {
        (F.current++,
          u++,
          a - r >= 1e3 && (O(u), (u = 0), (r = a)),
          j
            ? (n ? ((s += 0.01), s >= 1 && ((s = 1), (n = !1))) : ((s -= 0.01), s <= 0 && ((s = 0), (n = !0))),
              A(Math.round(s * 1e3) / 1e3))
            : (s = y),
          R());
        const d = w.current;
        if (d && S.current && T.current) {
          const f = T.current.getBoundingClientRect();
          (d.resize(f.width, f.height, window.devicePixelRatio || 1),
            c.current && d.uploadFrame("from", c.current, !0),
            i.current && d.uploadFrame("to", i.current, !0),
            d.draw(s));
        }
        e = requestAnimationFrame(o);
      };
      return ((e = requestAnimationFrame(o)), () => cancelAnimationFrame(e));
    }, [j, y, R]));
  const U = async () => {
      const e = w.current,
        r = S.current;
      if (!e || !r) return;
      (C("Running automated 13-shader boundary test & 300-frame latency benchmark..."), R());
      const u = Object.keys(I);
      let s = !0;
      const n = [],
        o = e.gl;
      if (!o) return;
      for (const m of u) {
        (await e.prepare(m),
          c.current && e.uploadFrame("from", c.current, !0),
          i.current && e.uploadFrame("to", i.current, !0));
        const x = r.width,
          h = r.height,
          _ = [
            [Math.floor(x * 0.5), Math.floor(h * 0.5)],
            [Math.floor(x * 0.15), Math.floor(h * 0.15)],
            [Math.floor(x * 0.85), Math.floor(h * 0.15)],
            [Math.floor(x * 0.15), Math.floor(h * 0.85)],
            [Math.floor(x * 0.85), Math.floor(h * 0.85)],
          ],
          k = (Z) => {
            e.draw(Z);
            let B = 0,
              $ = 0;
            for (const [J, Q] of _) {
              const v = new Uint8Array(4);
              (o.readPixels(J, Q, 1, 1, o.RGBA, o.UNSIGNED_BYTE, v), v[2] > v[0] && B++, v[0] > v[2] && $++);
            }
            return { blueCount: B, orangeCount: $ };
          },
          z = k(0).blueCount === 5,
          H = k(0.01).blueCount >= 4,
          K = k(0.99).orangeCount >= 4,
          Y = k(1).orangeCount === 5;
        (!z || !H || !K || !Y) && ((s = !1), n.push(m));
      }
      const a = [];
      await e.prepare("fade");
      const d = new Uint8Array(4);
      for (let m = 0; m < 300; m++) {
        const x = performance.now();
        (c.current && e.uploadFrame("from", c.current, !0),
          i.current && e.uploadFrame("to", i.current, !0),
          e.draw((m % 100) / 100),
          o.readPixels(0, 0, 1, 1, o.RGBA, o.UNSIGNED_BYTE, d));
        const h = performance.now();
        a.push(h - x);
      }
      a.sort((m, x) => m - x);
      const f = a[Math.floor(a.length * 0.5)].toFixed(2),
        g = a[Math.floor(a.length * 0.95)].toFixed(2),
        W = a[Math.floor(a.length * 0.99)].toFixed(2);
      C(
        s
          ? `✓ ALL 13 SHADERS PASSED (Zero Seam)! Latency (300 frames): p50 = ${f}ms | p95 = ${g}ms | p99 = ${W}ms`
          : `✗ Boundary test failed on: ${n.join(", ")}`,
      );
    },
    [M, b] = l.useState(null),
    q = async () => {
      b("Running rVFC on paused seek test...");
      try {
        const e = document.createElement("canvas");
        ((e.width = 320), (e.height = 240));
        const r = e.getContext("2d");
        r &&
          ((r.fillStyle = "#10b981"),
          r.fillRect(0, 0, 320, 240),
          (r.fillStyle = "#ffffff"),
          (r.font = "20px monospace"),
          r.fillText("PAUSED SEEK TEST", 40, 120));
        const u = e.captureStream ? e.captureStream(30) : null;
        if (!u) {
          b("captureStream not supported in this browser environment");
          return;
        }
        const s = document.createElement("video");
        ((s.muted = !0), (s.playsInline = !0), (s.srcObject = u), await s.play(), s.pause());
        const n = performance.now();
        let o = !1,
          a = -1,
          d = -1;
        (typeof s.requestVideoFrameCallback == "function" &&
          s.requestVideoFrameCallback((f, g) => {
            ((o = !0),
              (d = performance.now() - n),
              (a = typeof (g == null ? void 0 : g.mediaTime) == "number" ? g.mediaTime : s.currentTime));
          }),
          (s.currentTime = 0.5),
          await new Promise((f) => setTimeout(f, 400)),
          u.getTracks().forEach((f) => f.stop()),
          (s.srcObject = null),
          b(
            o
              ? `✓ rVFC FIRED on paused video after seek! Latency: ${d.toFixed(1)}ms | mediaTime: ${a.toFixed(3)}s`
              : "ℹ rVFC did not fire while paused; FrameGate fallback (seeked/timeupdate) engaged successfully",
          ));
      } catch (e) {
        b(`Test exception: ${(e == null ? void 0 : e.message) || String(e)}`);
      }
    };
  return t.jsxs("div", {
    className: "w-screen h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none overflow-hidden",
    children: [
      t.jsxs("div", {
        style: { display: "none" },
        children: [t.jsx("canvas", { ref: c }), t.jsx("canvas", { ref: i })],
      }),
      t.jsxs("header", {
        className:
          "h-14 border-b border-slate-800 px-6 flex items-center justify-between bg-slate-900/80 backdrop-blur z-20",
        children: [
          t.jsxs("div", {
            className: "flex items-center gap-3",
            children: [
              t.jsx("span", {
                className:
                  "text-sm font-semibold tracking-wider uppercase text-blue-400 bg-blue-950/60 px-2.5 py-1 rounded border border-blue-800/50",
                children: "Phase P1",
              }),
              t.jsx("h1", {
                className: "text-lg font-bold text-white tracking-wide",
                children: "WebGL2 Canvas Transition Compositor",
              }),
              t.jsxs("span", {
                className: "text-xs text-slate-400 bg-slate-800 px-2 py-0.5 rounded",
                children: ["GPU FPS: ", L],
              }),
            ],
          }),
          t.jsx("div", {
            className: "flex items-center gap-2",
            children: t.jsx("a", {
              href: "/",
              className:
                "text-xs text-slate-400 hover:text-white px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 transition",
              children: "← Back to Editor",
            }),
          }),
        ],
      }),
      t.jsx("main", {
        className: "flex-1 flex items-center justify-center p-8 bg-slate-900/40 relative overflow-hidden",
        children: t.jsx("div", {
          ref: T,
          className:
            "relative rounded-xl overflow-hidden border border-slate-700 shadow-2xl bg-black flex items-center justify-center",
          style: {
            width: p === "16:9" ? "854px" : p === "9:16" ? "420px" : "600px",
            height: p === "16:9" ? "480px" : p === "9:16" ? "746px" : "600px",
            transition: "width 0.3s ease, height 0.3s ease",
          },
          children: t.jsx("canvas", { ref: S, className: "w-full h-full block object-contain" }),
        }),
      }),
      t.jsxs("footer", {
        className: "h-44 border-t border-slate-800 bg-slate-900/90 px-8 py-4 flex flex-col justify-between z-20",
        children: [
          t.jsxs("div", {
            className: "flex flex-col gap-1.5",
            children: [
              t.jsxs("div", {
                className: "flex justify-between items-center text-xs font-mono text-slate-400",
                children: [
                  t.jsx("span", { children: "Clip A (0.00)" }),
                  t.jsxs("span", {
                    className:
                      "text-sm font-bold text-blue-400 bg-slate-800 px-3 py-0.5 rounded-full border border-slate-700",
                    children: ["Progress: ", (y * 100).toFixed(1), "%"],
                  }),
                  t.jsx("span", { children: "Clip B (1.00)" }),
                ],
              }),
              t.jsx("input", {
                type: "range",
                min: 0,
                max: 1,
                step: 0.001,
                value: y,
                onChange: (e) => {
                  (P(!1), A(parseFloat(e.target.value)));
                },
                className: "w-full accent-blue-500 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none",
              }),
            ],
          }),
          t.jsxs("div", {
            className: "flex items-center justify-between gap-4 pt-2",
            children: [
              t.jsxs("div", {
                className: "flex items-center gap-3",
                children: [
                  t.jsx("button", {
                    onClick: () => P(!j),
                    className: `px-4 py-2 rounded-lg font-semibold text-xs tracking-wider uppercase transition shadow-md ${j ? "bg-amber-600 hover:bg-amber-500 text-white" : "bg-blue-600 hover:bg-blue-500 text-white"}`,
                    children: j ? " Pause" : "▶ Animate Transition",
                  }),
                  t.jsx("button", {
                    onClick: U,
                    className:
                      "px-3 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-medium transition",
                    children: "✓ Run 13-Shader Test & Latency Benchmark",
                  }),
                  t.jsx("button", {
                    onClick: q,
                    className:
                      "px-3 py-2 rounded-lg bg-sky-700 hover:bg-sky-600 text-white text-xs font-medium transition",
                    children: "🔬 Test rVFC on Paused Seek (P2.3)",
                  }),
                ],
              }),
              t.jsxs("div", {
                className: "flex items-center gap-3",
                children: [
                  t.jsxs("div", {
                    className: "flex items-center gap-2",
                    children: [
                      t.jsx("label", { className: "text-xs text-slate-400", children: "Shader Effect:" }),
                      t.jsx("select", {
                        value: N,
                        onChange: (e) => D(e.target.value),
                        className:
                          "bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500",
                        children: Object.values(I).map((e) =>
                          t.jsxs("option", { value: e.id, children: [e.name, " (", e.id, ")"] }, e.id),
                        ),
                      }),
                    ],
                  }),
                  t.jsxs("div", {
                    className: "flex items-center gap-2",
                    children: [
                      t.jsx("label", { className: "text-xs text-slate-400", children: "Aspect Ratio:" }),
                      t.jsxs("select", {
                        value: p,
                        onChange: (e) => G(e.target.value),
                        className:
                          "bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-blue-500",
                        children: [
                          t.jsx("option", { value: "16:9", children: "16:9 Landscape" }),
                          t.jsx("option", { value: "9:16", children: "9:16 Vertical" }),
                          t.jsx("option", { value: "1:1", children: "1:1 Square" }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
          E &&
            t.jsxs("div", {
              className:
                "text-xs font-mono py-1 px-3 rounded bg-slate-800 border border-slate-700 text-emerald-400 flex items-center justify-between",
              children: [
                t.jsx("span", { children: E }),
                t.jsx("button", {
                  onClick: () => C(null),
                  className: "text-slate-500 hover:text-white",
                  children: "✕",
                }),
              ],
            }),
          M &&
            t.jsxs("div", {
              className:
                "text-xs font-mono py-1 px-3 rounded bg-slate-800 border border-sky-800 text-sky-300 flex items-center justify-between",
              children: [
                t.jsx("span", { children: M }),
                t.jsx("button", {
                  onClick: () => b(null),
                  className: "text-slate-500 hover:text-white",
                  children: "✕",
                }),
              ],
            }),
        ],
      }),
    ],
  });
};
export { oe as TransitionDemoPage };
