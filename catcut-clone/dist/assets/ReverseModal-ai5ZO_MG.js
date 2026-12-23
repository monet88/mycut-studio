import { j as L } from "./vendor-react-CSjxeSRk.js";
import { u as c } from "./index-JcJKhAqs.js";
import "./vendor-gl-DKnUHBoi.js";
const m = ({ isOpen: t, reverseProgress: s, onCancel: l }) => {
  const { language: n, t: a } = c();
  if (!t) return null;
  const r = n === "vi" ? "Đang đảo ngược clip..." : "Reversing clip...",
    e = Math.max(0, Math.min(100, Math.round(s)));
  return L.jsx("div", {
    className:
      "fixed inset-0 z-[99999] bg-black/75 backdrop-blur-sm flex items-center justify-center select-none animate-fadeIn",
    children: L.jsxs("div", {
      className:
        "bg-[#24252a] border border-[#343642] rounded-2xl shadow-2xl p-8 flex flex-col items-center justify-center min-w-[320px] max-w-[90vw] text-center",
      children: [
        L.jsx("div", {
          className: "w-16 h-16 mb-5 flex items-center justify-center text-[#94a3b8]",
          children: L.jsx("svg", {
            className: "w-14 h-14 opacity-85",
            xmlns: "http://www.w3.org/2000/svg",
            viewBox: "0 0 1271 1161",
            fill: "currentColor",
            children: L.jsx("path", {
              d: "M 417,610 L 407,610 L 403,624 L 386,641 L 380,656 L 369,668 L 355,675 L 347,691 L 358,702 L 373,711 L 400,720 L 407,719 L 418,695 L 434,673 L 449,658 L 473,641 L 456,624 L 438,615 L 418,610 Z M 232,699 L 212,681 L 199,661 L 192,636 L 192,609 L 201,578 L 220,549 L 251,523 L 287,510 L 274,481 L 266,452 L 263,432 L 263,397 L 267,371 L 276,340 L 290,309 L 311,277 L 298,183 L 297,90 L 302,47 L 308,25 L 315,12 L 332,1 L 347,1 L 370,8 L 400,24 L 432,47 L 482,95 L 506,126 L 527,160 L 568,144 L 630,134 L 665,134 L 706,139 L 763,157 L 797,113 L 842,67 L 895,26 L 928,8 L 950,1 L 970,2 L 984,13 L 992,32 L 997,63 L 998,143 L 993,202 L 979,276 L 993,298 L 1006,326 L 1020,371 L 1026,413 L 1023,460 L 1010,505 L 981,556 L 934,604 L 878,641 L 909,661 L 1117,609 L 1201,592 L 1250,601 L 1261,607 L 1262,613 L 1246,625 L 1184,655 L 864,792 L 1011,857 L 1196,945 L 1261,980 L 1268,985 L 1269,991 L 1259,997 L 1237,1003 L 1198,1006 L 1070,971 L 909,922 L 899,1001 L 918,1030 L 927,1061 L 946,1082 L 953,1105 L 953,1117 L 948,1134 L 928,1152 L 893,1159 L 816,1159 L 794,1157 L 776,1152 L 764,1145 L 752,1131 L 736,1095 L 715,1062 L 573,1063 L 550,1061 L 529,1092 L 522,1118 L 515,1132 L 506,1142 L 490,1152 L 451,1159 L 390,1160 L 351,1156 L 334,1148 L 323,1135 L 319,1125 L 318,1102 L 330,1073 L 287,1075 L 267,1071 L 251,1064 L 233,1052 L 221,1040 L 211,1026 L 200,1001 L 153,986 L 125,972 L 96,953 L 63,924 L 39,895 L 23,869 L 7,829 L 1,796 L 1,757 L 7,726 L 22,693 L 46,664 L 69,647 L 105,633 L 132,634 L 149,641 L 163,653 L 171,668 L 173,684 L 164,707 L 131,736 L 121,754 L 119,786 L 126,814 L 140,840 L 168,871 L 198,892 L 222,903 L 238,906 L 261,873 L 287,850 L 309,836 L 347,819 L 374,811 L 400,807 L 404,798 L 404,788 L 360,780 L 314,762 L 281,739 L 255,708 L 233,699 Z",
              fillRule: "evenodd",
            }),
          }),
        }),
        L.jsx("h4", { className: "catcut-title font-semibold text-slate-100 mb-1 tracking-wide", children: r }),
        L.jsxs("span", { className: "catcut-meta text-slate-400 mb-4 font-medium tabular-nums", children: [e, "%"] }),
        L.jsx("div", {
          className: "w-56 h-1.5 bg-[#18191e] rounded-full overflow-hidden mb-6",
          children: L.jsx("div", {
            className: "h-full bg-[#00c8ff] rounded-full transition-all duration-200 ease-out",
            style: { width: `${e}%` },
          }),
        }),
        L.jsx("button", {
          type: "button",
          onClick: l,
          className:
            "px-8 py-2 rounded-lg bg-[#383a46] hover:bg-[#464858] text-slate-200 catcut-btn-text transition-colors cursor-pointer border border-[#444656]",
          children: a("common.cancel"),
        }),
      ],
    }),
  });
};
export { m as ReverseModal, m as default };
