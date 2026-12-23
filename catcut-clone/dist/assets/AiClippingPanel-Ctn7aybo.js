import {
  R as i,
  e as He,
  j as e,
  v as Ze,
  X as Ht,
  u as ns,
  p as Ka,
  q as Bt,
  F as ut,
  af as Ot,
  G as Js,
  ba as Cn,
  az as qa,
  ac as Mn,
  bb as ye,
  T as kt,
  a1 as bt,
  a0 as Ks,
  x as ze,
  bc as zt,
  aL as dt,
  aI as fs,
  W as gs,
  a6 as Ya,
  ai as Va,
  bd as qs,
  n as Ua,
  ab as An,
  C as as,
  be as Tn,
  ah as Ys,
  bf as Qs,
  a4 as Xs,
  m as $n,
  a9 as es,
  aN as _a,
  r as ts,
  a5 as Dn,
  S as La,
  aj as Ba,
  ad as Oa,
} from "./vendor-react-CSjxeSRk.js";
import { a1 as ps, a2 as za, a3 as Qa, a4 as Fn, a5 as In, a6 as Oe } from "./index-JcJKhAqs.js";
import "./vendor-gl-DKnUHBoi.js";
function En(r) {
  const h = [r.currentText || "", ...(r.allSentences || []).map((y) => y.text || "")].join(" ").toLowerCase(),
    S = (h.match(/\b(they|their|them|themselves|duo|couple|pair|two|hai người|cặp đôi|bộ đôi)\b/g) || []).length,
    M = (h.match(/\b(she|her|hers|herself|cô ấy|cô gái|chị ấy|bà ấy)\b/g) || []).length,
    d = (h.match(/\b(he|his|him|himself|anh ta|chàng trai|anh ấy|ông ấy)\b/g) || []).length;
  return S >= M && S >= d && S > 0 ? "duo" : M > d ? "female" : "male";
}
function ss(r, h) {
  const S = h === "female";
  return h === "duo"
    ? r
        .replace(/\[he\/she\]/gi, (d) => (d[1] === "H" ? "They" : "they"))
        .replace(/\[his\/her\]/gi, (d) => (d[1] === "H" ? "Their" : "their"))
        .replace(/\[him\/her\]/gi, (d) => (d[1] === "H" ? "Them" : "them"))
        .replace(/\[himself\/herself\]/gi, () => "themselves")
        .replace(/\bwas\b/g, "were")
        .replace(/\[thanh niên\/cô gái\]/gi, "cặp đôi")
        .replace(/\[anh ta\/cô ấy\]/gi, "họ")
        .replace(/\[anh\/cô\]/gi, "họ")
        .replace(/\[ông ta\/bà ấy\]/gi, "họ")
    : r
        .replace(/\[he\/she\]/gi, (d) => (d[1] === "H" ? (S ? "She" : "He") : S ? "she" : "he"))
        .replace(/\[his\/her\]/gi, (d) => (d[1] === "H" ? (S ? "Her" : "His") : S ? "her" : "his"))
        .replace(/\[him\/her\]/gi, (d) => (d[1] === "H" ? (S ? "Her" : "Him") : S ? "her" : "him"))
        .replace(/\[himself\/herself\]/gi, () => (S ? "herself" : "himself"))
        .replace(/\[thanh niên\/cô gái\]/gi, (d) =>
          d[1] === "T" ? (S ? "Cô gái" : "Thanh niên") : S ? "cô gái" : "thanh niên",
        )
        .replace(/\[anh ta\/cô ấy\]/gi, (d) => (d[1] === "A" ? (S ? "Cô ấy" : "Anh ta") : S ? "cô ấy" : "anh ta"))
        .replace(/\[anh\/cô\]/gi, (d) => (d[1] === "A" ? (S ? "Cô" : "Anh") : S ? "cô" : "anh"))
        .replace(/\[ông ta\/bà ấy\]/gi, (d) => (d[1] === "Ô" ? (S ? "Bà ấy" : "Ông ta") : S ? "bà ấy" : "ông ta"));
}
function Rn(r) {
  const h = (r.language || "").toLowerCase().startsWith("vi"),
    S = r.act || 1,
    M = r.sentenceIndex,
    d = r.gender || En(r);
  if (M === 0)
    return h
      ? [
          { id: "v1", style: "Cực sốc", text: "Cái quái gì thế này?" },
          { id: "v2", style: "Châm biếm", text: "Cút ngay khỏi tiệm của tao, đồ ăn mày!" },
          { id: "v3", style: "Kích động", text: "Mày bị điên hay sao mà tha đống rác này đến đây?!" },
          { id: "v4", style: "Kinh hãi", text: "Trời đất ơi, vứt cái thứ quái quỷ này ra xa tao ngay!" },
        ]
      : [
          { id: "v1", style: "Viral Shock", text: "What the hell is this shit?" },
          { id: "v2", style: "Extreme Disbelief", text: "Get the hell outta here!" },
          { id: "v3", style: "Sarcastic Outrage", text: "Are you kidding me right now?" },
          { id: "v4", style: "Dramatic Bewilderment", text: "You've gotta be out of your mind!" },
        ];
  if (M === 1) {
    const y = (r.currentText || "").match(
        /(\$[\d,]+|\b(five|six|four|three|eight|seven|ten|\d+)\s*(thousand|hundred)?\s*dollars\b)/i,
      ),
      b = y ? y[0] : "five thousand dollars",
      A = y ? y[0] : "$5,000";
    return (
      h
        ? d === "duo"
          ? [
              {
                id: "v1",
                style: "Broke Duo (Cặp đôi liều lĩnh)",
                text: `Cặp đôi rách rưới này liều mạng chi ${A} ôm trọn chiếc hòm bị bỏ hoang, hi vọng đổi đời. Nhưng rồi...`,
              },
              {
                id: "v2",
                style: "Greedy Couple (Cặp đôi tham lam)",
                text: `Cặp đôi tham lam này đã tất tay ${A} mua chiếc container cũ nát, mong kiếm một gia tài. Nhưng rồi...`,
              },
              {
                id: "v3",
                style: "Clueless Pair (Bộ đôi ngây thơ)",
                text: `Bộ đôi ngây thơ này chi ${A} mua căn kho bí ẩn, đinh ninh rằng có báu vật đang giấu bên trong. Nhưng rồi...`,
              },
              {
                id: "v4",
                style: "Desperate Duo (Cặp đôi tuyệt vọng)",
                text: `Cặp đôi tuyệt vọng này đánh cược ${A} đấu giá căn phòng kho mù, mong mỏi ra về giàu sụ. Nhưng rồi...`,
              },
              {
                id: "v5",
                style: "Chaotic Pair (Bộ đôi liều mạng)",
                text: `Bộ đôi liều mạng này dốc trọn ${A} vào căn kho bỏ hoang, hi vọng tìm được lối thoát tài chính. Nhưng rồi...`,
              },
            ]
          : [
              {
                id: "v1",
                style: "Broke Bum (Tất tay mạo hiểm)",
                text: `[Thằng ăn mày/Cô ả bần cùng] này liều mạng chi ${A} ôm trọn chiếc hòm bị bỏ hoang, hi vọng đổi đời. Nhưng rồi...`,
              },
              {
                id: "v2",
                style: "Greedy Flipper (Tham lam trúng lớn)",
                text: `[Tay buôn tham lam này/Nữ quái tham lam này] đã tất tay ${A} mua chiếc container cũ nát, mong kiếm một gia tài. Nhưng rồi...`,
              },
              {
                id: "v3",
                style: "Clueless Gambler (Tin có báu vật - Mới)",
                text: `[Con bạc mù quáng này/Tay mơ ngây thơ này] chi ${A} mua căn kho bí ẩn, đinh ninh rằng có báu vật đang giấu bên trong. Nhưng rồi...`,
              },
              {
                id: "v4",
                style: "Broke-ass Clown (Kho bị bỏ rơi - Mới)",
                text: `[Thằng hề rách rưới này/Ả hề rách rưới này] bỏ ra ${A} ôm căn phòng kho mà chẳng ai thèm ngó ngàng, hi vọng đào trúng mỏ vàng. Nhưng rồi...`,
              },
              {
                id: "v5",
                style: "Desperate Sucker (Cược kho mù)",
                text: `[Kẻ tuyệt vọng bị lừa này/Con mồi đáng thương này] đánh cược ${A} đấu giá căn phòng kho mù, mong mỏi ra về giàu sụ. Nhưng rồi...`,
              },
              {
                id: "v6",
                style: "Deadbeat Loser (Đốt tiền liều)",
                text: `[Kẻ thất bại bần hàn này/Tay trắng liều mạng này] ném bay ${A} vào căn hầm chưa từng mở khóa, mong ước đổi đời. Nhưng rồi...`,
              },
              {
                id: "v7",
                style: "Pathetic Mark (Con mồi thảm hại)",
                text: `[Con mồi thảm hại này/Kẻ khờ dại này] dốc trọn ${A} vào căn kho bỏ hoang, hi vọng tìm được lối thoát tài chính. Nhưng rồi...`,
              },
              {
                id: "v8",
                style: "Trashy Sucker (Kẻ hám đồ rác)",
                text: `[Kẻ hám đồ rác này/Tay gom rác này] dồn ${A} vào chiếc locker cũ, tin chắc [anh ta/cô ấy] đã đào trúng mỏ vàng. Nhưng rồi...`,
              },
              {
                id: "v9",
                style: "Life Savings (Cược cả gia tài)",
                text: "Đánh cược cả tiền tiết kiệm cả đời vào căn hầm bí ẩn, [anh ta/cô ấy] cầu mong một phép màu. Nhưng rồi...",
              },
            ]
        : d === "duo"
          ? [
              {
                id: "v1",
                style: "Broke-ass Duo (High-Stakes Gamble)",
                text: `This broke-ass duo dropped ${b} on an abandoned unit, praying to strike gold. But then...`,
              },
              {
                id: "v2",
                style: "Greedy Couple (Massive Payday)",
                text: `This greedy couple risked ${b} on a mystery locker, expecting a massive payday. But then...`,
              },
              {
                id: "v3",
                style: "Clueless Pair (Convinced Inside)",
                text: `This clueless pair paid ${b} for a mystery locker, convinced something valuable was hiding inside. But then...`,
              },
              {
                id: "v4",
                style: "Desperate Duo (Blind Locker Gamble)",
                text: `This desperate duo gambled ${b} on a blind locker, expecting to walk away rich. But then...`,
              },
              {
                id: "v5",
                style: "Chaotic Pair (High-Stakes Sunk Cost)",
                text: `This chaotic pair spent ${b} on a storage unit nobody wanted, hoping to find a hidden fortune. But then...`,
              },
              {
                id: "v6",
                style: "Delusional Partners (Goldmine Illusion)",
                text: `These delusional partners sank ${b} into an abandoned locker, convinced they had struck a goldmine. But then...`,
              },
              {
                id: "v7",
                style: "Life Savings Risk (All-In Duo)",
                text: "Risking their life savings on an unopened storage vault, they prayed for a miracle. But then...",
              },
            ]
          : [
              {
                id: "v1",
                style: "Broke Bum (High-Stakes Gamble)",
                text: `This broke bum dropped ${b} on an abandoned unit, praying to strike gold. But then...`,
              },
              {
                id: "v2",
                style: "Greedy Flipper (Massive Payday)",
                text: `This greedy flipper risked ${b} on a mystery locker, expecting a massive payday. But then...`,
              },
              {
                id: "v3",
                style: "Clueless Gambler (Convinced Inside - New)",
                text: `This clueless gambler paid ${b} for a mystery locker, convinced something valuable was hiding inside. But then...`,
              },
              {
                id: "v4",
                style: "Broke-ass Clown (Nobody Wanted - New)",
                text: `This broke-ass clown spent ${b} on a storage unit nobody wanted, hoping to find a hidden fortune. But then...`,
              },
              {
                id: "v5",
                style: "Desperate Sucker (Blind Locker Gamble)",
                text: `This desperate sucker gambled ${b} on a blind locker, expecting to walk away rich. But then...`,
              },
              {
                id: "v6",
                style: "Deadbeat Loser (Unopened Vault)",
                text: `This deadbeat loser blew ${b} on an unopened storage vault, hoping to strike it rich. But then...`,
              },
              {
                id: "v7",
                style: "Pathetic Mark (Desperate Miracle)",
                text: `This pathetic mark dropped ${b} on a blind storage unit, praying for a miracle. But then...`,
              },
              {
                id: "v8",
                style: "Trashy Sucker (Goldmine Illusion)",
                text: `This trashy sucker sank ${b} into an abandoned locker, convinced [he/she] had struck a goldmine. But then...`,
              },
              {
                id: "v9",
                style: "Life Savings Risk (All-In)",
                text: "Risking [his/her] life savings on an unopened storage vault, [he/she] prayed for a miracle. But then...",
              },
            ]
    ).map((P) => ({ ...P, text: ss(P.text, d) }));
  }
  return S === 2 || M === 5
    ? (h
        ? [
            {
              id: "v1",
              style: "Cổ điển",
              text: "Mới đầu, kho hàng trông như một khoản lỗ trắng. Nhưng rồi [anh ta/cô ấy] phát hiện ra...",
            },
            {
              id: "v2",
              style: "Hối hận trả giá (Mới)",
              text: "[Anh ta/Cô ấy] đã bắt đầu hối hận vì cú trả giá liều lĩnh, cho đến khi một thứ giấu kín trong kho lọt vào mắt [anh/cô]...",
            },
            {
              id: "v3",
              style: "Thảm họa",
              text: "Mọi thứ ngỡ như một thảm họa toàn tập, cho đến khi một thứ trong góc tối lọt vào mắt [anh/cô]...",
            },
            {
              id: "v4",
              style: "Hối hận",
              text: "Ngay khi cảm giác hối hận vì mua kho ập đến, [anh ta/cô ấy] liền đào ra...",
            },
            {
              id: "v5",
              style: "Đầu hàng",
              text: "[Anh ta/Cô ấy] đã chuẩn bị chấp nhận thua cuộc, nhưng bị chôn vùi dưới lớp bụi lại là...",
            },
          ]
        : [
            {
              id: "v1",
              style: "Classic Loss",
              text: "At first, the locker looked like a complete loss. But then [he/she] discovered...",
            },
            {
              id: "v2",
              style: "Regret The Bid (New)",
              text: "[He/She] was starting to regret the bid, until something hidden in the unit caught [his/her] eye...",
            },
            {
              id: "v3",
              style: "Absolute Disaster",
              text: "Things were looking like an absolute disaster, until something caught [his/her] eye in the dark...",
            },
            {
              id: "v4",
              style: "Buyer's Remorse",
              text: "Just as the buyer's remorse was setting in, [he/she] uncovered...",
            },
            {
              id: "v5",
              style: "Total Defeat",
              text: "[He/She] was ready to accept total defeat, but buried beneath the dust was...",
            },
          ]
      ).map((b) => ({ ...b, text: ss(b.text, d) }))
    : S === 3 || M === 7
      ? (h
          ? [
              {
                id: "v1",
                style: "Gia tài nhỏ",
                text: "Sau khi nhận ra chúng có thể đáng giá cả gia tài, [anh ta/cô ấy] vội mang đến chuyên gia để thẩm định.",
              },
              {
                id: "v2",
                style: "Vượt tầm hiểu biết",
                text: "Biết rằng món đồ này vượt xa tầm hiểu biết của mình, [anh/cô] liền mang thẳng đến cho một chuyên gia lão luyện.",
              },
              {
                id: "v3",
                style: "Thứ phi thường",
                text: "Nghi ngờ mình đã tình cờ vớ được thứ phi thường, [anh ta/cô ấy] tìm đến nhà giám định cổ vật danh tiếng.",
              },
              {
                id: "v4",
                style: "Sáng mắt vì tiền",
                text: "Với ánh mắt sáng rực nhìn thấy tiền, [anh/cô] lập tức đem phát hiện bí ẩn đến gặp chuyên gia được chứng nhận.",
              },
            ]
          : [
              {
                id: "v1",
                style: "Small Fortune",
                text: "After realizing they could be worth a small fortune, [he/she] rushed to an expert for an appraisal.",
              },
              {
                id: "v2",
                style: "Beyond Expertise",
                text: "Knowing this piece was far beyond [his/her] expertise, [he/she] brought it straight to a seasoned specialist.",
              },
              {
                id: "v3",
                style: "Extraordinary Find",
                text: "Suspecting [he/she] had stumbled onto something extraordinary, [he/she] consulted a renowned antique appraiser.",
              },
              {
                id: "v4",
                style: "Dollar Signs",
                text: "With dollar signs in [his/her] eyes, [he/she] immediately took the mystery find to a certified expert.",
              },
            ]
        ).map((b) => ({ ...b, text: ss(b.text, d) }))
      : S === 4 || M === 9
        ? (h
            ? [
                {
                  id: "v1",
                  style: "Soi sâu chi tiết",
                  text: "Dù riêng lịch sử đã rất ấn tượng, nhưng chuyên gia bắt đầu soi sâu hơn vào từng chi tiết nhỏ.",
                },
                {
                  id: "v2",
                  style: "Bài test thực sự",
                  text: "Chuyên gia đã xác nhận nguồn gốc lịch sử của chúng, nhưng bài kiểm tra thực sự vẫn còn ở phía trước.",
                },
                {
                  id: "v3",
                  style: "Đồ cổ quý hiếm",
                  text: "Chuyên gia xác nhận đây là những món đồ cổ hiếm thấy, nhưng hãy xem người thẩm định nói gì về phần còn lại.",
                },
                {
                  id: "v4",
                  style: "Tin chấn động",
                  text: "Đó đã là một tin chấn động, nhưng người thẩm định vẫn chưa dừng lại ở việc xem xét tình trạng.",
                },
              ]
            : [
                {
                  id: "v1",
                  style: "Dug Deeper",
                  text: "While the history alone was impressive, the expert dug deeper into the fine details.",
                },
                {
                  id: "v2",
                  style: "Real Test Ahead",
                  text: "The specialist confirmed its historical origins, but the real test was yet to come.",
                },
                {
                  id: "v3",
                  style: "Rare Collectibles",
                  text: "The expert identified them as rare vintage collectibles, but let's see what the appraiser says about the rest.",
                },
                {
                  id: "v4",
                  style: "Huge News",
                  text: "That was already huge news, but the appraiser wasn't done inspecting the condition.",
                },
              ]
          ).map((b) => ({ ...b, text: ss(b.text, d) }))
        : S === 5 || M === 11
          ? (h
              ? [
                  {
                    id: "v1",
                    style: "Khoảnh khắc sự thật",
                    text: "Giờ là khoảnh khắc của sự thật. Liệu đống đồ này có đáng cả một gia tài, hay chỉ là rác rưởi?",
                  },
                  {
                    id: "v2",
                    style: "Câu hỏi triệu đô",
                    text: "Đây là câu hỏi triệu đô: [anh ta/cô ấy] đã trúng độc đắc, hay mất trắng toàn bộ?",
                  },
                  {
                    id: "v3",
                    style: "Cháy túi hay đổi đời",
                    text: "Tất cả quy về con số cuối cùng này: liệu canh bạc có sinh lời, hay khiến [anh ta/cô ấy] cháy túi?",
                  },
                  {
                    id: "v4",
                    style: "Mỏ vàng hay tay trắng",
                    text: "Sự hồi hộp nghẹt thở: liệu [anh ta/cô ấy] có đào trúng mỏ vàng, hay ra về tay trắng?",
                  },
                ]
              : [
                  {
                    id: "v1",
                    style: "Moment of Truth",
                    text: "Now comes the moment of truth. Are these worth a fortune, or not?",
                  },
                  {
                    id: "v2",
                    style: "Million-Dollar Question",
                    text: "This is the million-dollar question: did [he/she] hit the jackpot, or lose it all?",
                  },
                  {
                    id: "v3",
                    style: "Pay Off or Broke",
                    text: "It all comes down to this final number: will this gamble pay off, or leave [him/her] dead broke?",
                  },
                  {
                    id: "v4",
                    style: "Gold or Empty-Handed",
                    text: "The anticipation is unbearable: did [he/she] strike pure gold, or walk away empty-handed?",
                  },
                ]
            ).map((b) => ({ ...b, text: ss(b.text, d) }))
          : h
            ? [
                { id: "v1", style: "Kịch tính", text: "Nhưng câu chuyện chưa dừng lại ở đó..." },
                { id: "v2", style: "Tò mò", text: "Điều bất ngờ nhất vẫn còn đang chờ đợi ở phía trước..." },
                { id: "v3", style: "Căng thẳng", text: "Tất cả con mắt đều đổ dồn vào món đồ tiếp theo..." },
                { id: "v4", style: "Bùng nổ", text: "Khoảnh khắc định đoạt số phận đã điểm..." },
              ]
            : [
                { id: "v1", style: "Suspense", text: "But the story was far from over..." },
                { id: "v2", style: "Curiosity", text: "The biggest surprise was yet to come..." },
                { id: "v3", style: "Tension", text: "All eyes were locked onto the next reveal..." },
                { id: "v4", style: "Climax", text: "The decisive moment had finally arrived..." },
              ];
}
const Pn = ({ sentence: r, timelineVideos: h, onClose: S, onSaveTrim: M }) => {
  const d = h.find((n) => (n.assetId || n.id) === r.matchedAssetId) || h[0],
    y = i.useRef(null),
    b = i.useRef(null),
    A = (d == null ? void 0 : d.proxyUrl) || (d == null ? void 0 : d.url),
    T = r.audioSource === "AI_VOICE",
    P = typeof r.volume == "number" ? r.volume : T ? 0 : 1,
    [C, u] = i.useState(P),
    [c, V] = i.useState(P === 0),
    [te, se] = i.useState(!1),
    ce = typeof r.startSec == "number" ? Math.max(0, r.startSec) : 0,
    ue = typeof r.endSec == "number" ? r.endSec : 0,
    ge = typeof r.duration == "number" && r.duration > 0 ? r.duration : 0,
    be = ue > ce ? ue : ce + (ge > 0 ? ge : ue > 0 && ue < 60 ? ue : 3),
    [j, ae] = i.useState(ce),
    [l, _] = i.useState(be),
    [W, $] = i.useState(!1),
    [F, E] = i.useState(ce),
    B = (d == null ? void 0 : d.duration) || Math.max(l + 60, 300),
    [N, k] = i.useState(() => {
      const n = d == null ? void 0 : d.proxyUrl,
        w = d == null ? void 0 : d.url,
        D = (n && ps(n)) || (w && ps(w)) || (n && za.get(n)) || (w && za.get(w));
      return D && D.length > 0 ? D : [];
    });
  i.useEffect(() => {
    if (N.length >= 16) return;
    const n = (d == null ? void 0 : d.proxyUrl) || (d == null ? void 0 : d.url);
    if (!n) return;
    const w = ps(n) || (d != null && d.url ? ps(d.url) : null);
    if (w && w.length >= 16) {
      k(w);
      return;
    }
    let D = !1;
    const ee = (d == null ? void 0 : d.duration) || 300;
    return (
      Qa(n, 16, ee, (x) => {
        !D && x && x.length > 0 && k(x);
      }).then((x) => {
        !D && x && x.length > 0 && k(x);
      }),
      () => {
        D = !0;
      }
    );
  }, [d, N.length]);
  const [O, oe] = i.useState(10),
    fe = Math.max(0, j - O),
    he = Math.min(B, l + O),
    L = Math.max(1, he - fe);
  (i.useEffect(() => {
    y.current && ((y.current.muted = c), (y.current.volume = c ? 0 : C));
  }, [c, C]),
    i.useEffect(() => {
      y.current && ((y.current.currentTime = j), E(j));
    }, [j]));
  const X = () => {
      if (!y.current) return;
      const n = y.current.currentTime;
      (E(n), n >= l && (y.current.pause(), (y.current.currentTime = j), $(!1)));
    },
    J = () => {
      y.current &&
        (W
          ? (y.current.pause(), $(!1))
          : ((y.current.currentTime < j || y.current.currentTime >= l) && (y.current.currentTime = j),
            y.current
              .play()
              .then(() => $(!0))
              .catch(() => {})));
    },
    I = (n) => {
      (u(n), V(n === 0));
    },
    ne = () => {
      c ? (V(!1), C === 0 && u(1)) : V(!0);
    },
    K = (n) => {
      const w = Math.floor(n / 60),
        D = Math.floor(n % 60),
        ee = Math.floor((n % 1) * 10);
      return `${w.toString().padStart(2, "0")}:${D.toString().padStart(2, "0")}.${ee}`;
    },
    [le, z] = i.useState(null),
    me = i.useRef({ mouseX: 0, startSec: 0, endSec: 0 }),
    H = (n, w) => {
      (w.stopPropagation(), w.preventDefault(), z(n), (me.current = { mouseX: w.clientX, startSec: j, endSec: l }));
    },
    $e = (n) => {
      if (le || !b.current) return;
      const w = b.current.getBoundingClientRect(),
        D = Math.max(0, Math.min(1, (n.clientX - w.left) / w.width)),
        ee = fe + D * L;
      y.current && ((y.current.currentTime = ee), E(ee));
    };
  i.useEffect(() => {
    if (!le) return;
    const n = (D) => {
        if (!b.current) return;
        const ee = b.current.getBoundingClientRect(),
          Y = ((D.clientX - me.current.mouseX) / ee.width) * L;
        if (le === "in") {
          const ve = Math.max(0, Math.min(me.current.endSec - 0.5, parseFloat((me.current.startSec + Y).toFixed(2))));
          (ae(ve), y.current && ((y.current.currentTime = ve), E(ve)));
        } else if (le === "out") {
          const ve = Math.min(B, Math.max(me.current.startSec + 0.5, parseFloat((me.current.endSec + Y).toFixed(2))));
          (_(ve), y.current && ((y.current.currentTime = ve), E(ve)));
        } else if (le === "body") {
          const ve = me.current.endSec - me.current.startSec;
          let ke = parseFloat((me.current.startSec + Y).toFixed(2)),
            Se = parseFloat((ke + ve).toFixed(2));
          (ke < 0 ? ((ke = 0), (Se = ve)) : Se > B && ((Se = B), (ke = Math.max(0, B - ve))),
            ae(ke),
            _(Se),
            y.current && ((y.current.currentTime = ke), E(ke)));
        }
      },
      w = () => {
        z(null);
      };
    return (
      window.addEventListener("mousemove", n),
      window.addEventListener("mouseup", w),
      () => {
        (window.removeEventListener("mousemove", n), window.removeEventListener("mouseup", w));
      }
    );
  }, [le, L, B]);
  const Z = Math.max(0, Math.min(100, ((j - fe) / L) * 100)),
    je = Math.max(0, Math.min(100, ((he - l) / L) * 100)),
    Q = Math.max(0, Math.min(100, ((F - fe) / L) * 100)),
    we = () => {
      (ae(ce), _(be));
    };
  return He.createPortal(
    e.jsx("div", {
      className:
        "fixed inset-0 z-[9999999] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150",
      onClick: S,
      children: e.jsxs("div", {
        className:
          "w-[620px] max-w-[95vw] bg-[#1c1c20] border border-[#2e2e34] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150",
        onClick: (n) => n.stopPropagation(),
        children: [
          e.jsxs("div", {
            className: "h-12 border-b border-[#28282c] bg-[#222226] px-4 flex items-center justify-between shrink-0",
            children: [
              e.jsxs("div", {
                className: "flex items-center gap-2",
                children: [
                  e.jsx(Ze, { className: "w-4 h-4 text-slate-400" }),
                  e.jsx("h4", {
                    className: "catcut-label font-bold text-white leading-none",
                    children: "Preview & Trim Footage",
                  }),
                  r.act
                    ? e.jsxs("span", {
                        className:
                          "catcut-micro font-medium text-cyan-300 bg-cyan-950/70 border border-cyan-800/60 px-2 py-0.5 rounded",
                        children: ["Act ", r.act],
                      })
                    : null,
                  (d == null ? void 0 : d.proxyUrl) &&
                    e.jsx("span", {
                      className:
                        "catcut-micro font-medium text-emerald-400 bg-emerald-950/50 border border-emerald-800/50 px-1.5 py-0.2 rounded-xl",
                      title: "Using fast proxy stream",
                      children: "Proxy HD",
                    }),
                ],
              }),
              e.jsx("button", {
                type: "button",
                onClick: S,
                className:
                  "p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#28282c] transition-colors cursor-pointer",
                title: "Close",
                children: e.jsx(Ht, { className: "w-4 h-4 text-slate-400" }),
              }),
            ],
          }),
          e.jsxs("div", {
            className: "relative bg-black flex items-center justify-center h-[270px] overflow-hidden group select-none",
            children: [
              A
                ? e.jsx("video", {
                    ref: y,
                    src: A,
                    onTimeUpdate: X,
                    onEnded: () => $(!1),
                    className: "w-full h-full object-contain",
                  })
                : e.jsx("div", { className: "catcut-meta text-slate-500", children: "No source video loaded" }),
              e.jsx("button", {
                type: "button",
                onClick: J,
                className:
                  "absolute inset-0 m-auto w-12 h-12 rounded-full bg-black/60 hover:bg-black/80 border border-white/20 text-white flex items-center justify-center transition-transform hover:scale-110 cursor-pointer shadow-lg",
                children: W
                  ? e.jsx(ns, { className: "w-5 h-5 text-white" })
                  : e.jsx(Ze, { className: "w-5 h-5 text-white translate-x-0.5" }),
              }),
              e.jsxs("div", {
                className:
                  "absolute bottom-2.5 left-2.5 px-2 py-0.5 rounded bg-black/75 border border-white/10 catcut-micro text-slate-300 font-mono",
                children: [K(F), " / ", K(l)],
              }),
              e.jsxs("div", {
                className:
                  "absolute bottom-2.5 right-2.5 flex items-center gap-1.5 p-1 rounded-lg bg-black/75 border border-white/10 backdrop-blur-xs select-none transition-all",
                onMouseLeave: () => se(!1),
                children: [
                  e.jsx("button", {
                    type: "button",
                    onClick: () => {
                      te ? ne() : (se(!0), c && (V(!1), C === 0 && u(1)));
                    },
                    className: "p-1 text-slate-300 hover:text-white transition-colors cursor-pointer rounded",
                    title: c ? "Audio muted (Click to open slider)" : "Audio active (Click to mute)",
                    children:
                      c || C === 0
                        ? e.jsx(Ka, { className: "w-4 h-4 text-slate-400" })
                        : e.jsx(Bt, { className: "w-4 h-4 text-slate-300" }),
                  }),
                  te &&
                    e.jsxs("div", {
                      className: "flex items-center gap-1.5 pl-0.5 pr-1.5 animate-in fade-in duration-150",
                      children: [
                        e.jsx("input", {
                          type: "range",
                          min: 0,
                          max: 1,
                          step: 0.05,
                          value: c ? 0 : C,
                          onChange: (n) => I(parseFloat(n.target.value)),
                          className: "w-16 accent-cyan-400 h-1 bg-[#28282c] rounded-lg cursor-pointer",
                          title: `Volume: ${Math.round((c ? 0 : C) * 100)}%`,
                        }),
                        e.jsx("span", {
                          className: "catcut-micro font-mono text-[10px] text-slate-400 w-7 text-right",
                          children: c ? "Mute" : `${Math.round(C * 100)}%`,
                        }),
                      ],
                    }),
                ],
              }),
            ],
          }),
          e.jsxs("div", {
            className: "px-4 py-2.5 bg-[#17171a] border-b border-[#28282c] text-xs text-slate-300 italic truncate",
            children: ['"', r.text, '"'],
          }),
          e.jsxs("div", {
            className: "p-4 space-y-3 bg-[#1c1c20]",
            children: [
              e.jsxs("div", {
                className: "flex items-center justify-between catcut-meta text-slate-300",
                children: [
                  e.jsx("span", { className: "text-xs font-medium text-slate-400", children: "Timeline Trimmer:" }),
                  e.jsxs("div", {
                    className: "flex items-center gap-2",
                    children: [
                      e.jsxs("span", {
                        className: "font-mono text-cyan-400 text-xs font-bold",
                        children: [(l - j).toFixed(2), "s duration"],
                      }),
                      e.jsx("button", {
                        type: "button",
                        onClick: we,
                        className: "p-1 text-slate-500 hover:text-slate-300 transition-colors",
                        title: "Reset to default detection duration",
                        children: e.jsx(ut, { className: "w-3 h-3" }),
                      }),
                    ],
                  }),
                ],
              }),
              e.jsxs("div", {
                className: "relative select-none pt-1 pb-1",
                children: [
                  e.jsxs("div", {
                    ref: b,
                    onClick: $e,
                    className:
                      "relative h-12 w-full bg-[#121318] border border-[#2b2d3d] rounded-xl overflow-hidden cursor-pointer select-none",
                    children: [
                      e.jsx("div", {
                        className: "absolute inset-0 flex pointer-events-none opacity-65",
                        children: Array.from({ length: 14 }).map((n, w) => {
                          const D = fe + (w / 13) * L,
                            ee = Math.max(0, Math.min(1, D / B)),
                            x = N.length > 0 ? Math.min(N.length - 1, Math.round(ee * (N.length - 1))) : 0,
                            Y = N[x];
                          return e.jsx(
                            "div",
                            {
                              className: "h-full flex-1 border-r border-black/30 overflow-hidden bg-[#16171f]",
                              children: Y
                                ? e.jsx("img", { src: Y, className: "w-full h-full object-cover", alt: "" })
                                : null,
                            },
                            w,
                          );
                        }),
                      }),
                      e.jsx("div", {
                        className:
                          "absolute top-0 bottom-0 left-0 bg-black/75 pointer-events-none border-r border-slate-600/70 z-10",
                        style: { width: `${Z}%` },
                      }),
                      e.jsx("div", {
                        className:
                          "absolute top-0 bottom-0 right-0 bg-black/75 pointer-events-none border-l border-slate-600/70 z-10",
                        style: { width: `${je}%` },
                      }),
                      e.jsxs("div", {
                        onMouseDown: (n) => H("body", n),
                        className:
                          "absolute top-0 bottom-0 bg-cyan-500/15 border-y-2 border-cyan-400 cursor-grab active:cursor-grabbing group/clip z-20 shadow-sm",
                        style: { left: `${Z}%`, right: `${je}%` },
                        children: [
                          e.jsx("div", {
                            className:
                              "w-full h-full opacity-10 bg-[repeating-linear-gradient(45deg,#00c8ff,#00c8ff_10px,transparent_10px,transparent_20px)]",
                          }),
                          e.jsx("div", {
                            onMouseDown: (n) => H("in", n),
                            className:
                              "absolute top-0 bottom-0 left-0 w-3 -translate-x-1.5 bg-cyan-400 hover:bg-cyan-300 cursor-ew-resize rounded-l flex items-center justify-center shadow-lg transition-colors z-30",
                            title: "Drag to trim In-point",
                            children: e.jsx("div", { className: "w-0.5 h-4 bg-black/60 rounded" }),
                          }),
                          e.jsx("div", {
                            onMouseDown: (n) => H("out", n),
                            className:
                              "absolute top-0 bottom-0 right-0 w-3 translate-x-1.5 bg-cyan-400 hover:bg-cyan-300 cursor-ew-resize rounded-r flex items-center justify-center shadow-lg transition-colors z-30",
                            title: "Drag to trim Out-point",
                            children: e.jsx("div", { className: "w-0.5 h-4 bg-black/60 rounded" }),
                          }),
                        ],
                      }),
                      e.jsx("div", {
                        className: "absolute top-0 bottom-0 w-0.5 bg-rose-500 z-40 pointer-events-none",
                        style: { left: `${Q}%` },
                        children: e.jsx("div", {
                          className: "w-2.5 h-2.5 rounded-full bg-rose-500 -translate-x-1 -translate-y-1 shadow",
                        }),
                      }),
                    ],
                  }),
                  e.jsxs("div", {
                    className:
                      "flex items-center justify-between catcut-micro text-slate-500 font-mono text-[10px] mt-1 px-1",
                    children: [
                      e.jsx("span", { children: K(fe) }),
                      e.jsxs("span", { className: "text-cyan-400 font-semibold", children: [K(j), " — ", K(l)] }),
                      e.jsx("span", { children: K(he) }),
                    ],
                  }),
                ],
              }),
              e.jsxs("div", {
                className: "grid grid-cols-2 gap-2 pt-1 border-t border-[#26262a]",
                children: [
                  e.jsxs("div", {
                    className: "flex items-center justify-between bg-[#17171a] p-2 rounded-xl border border-[#26262a]",
                    children: [
                      e.jsx("span", { className: "catcut-micro font-medium text-slate-400", children: "In Point:" }),
                      e.jsxs("div", {
                        className: "flex items-center gap-1",
                        children: [
                          e.jsx("button", {
                            type: "button",
                            onClick: () => ae((n) => Math.max(0, parseFloat((n - 0.5).toFixed(1)))),
                            className:
                              "px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#2a2a30] text-slate-300 catcut-micro border border-[#28282c] cursor-pointer",
                            children: "-0.5s",
                          }),
                          e.jsx("span", {
                            className: "catcut-micro font-mono text-cyan-300 font-bold px-1.5",
                            children: K(j),
                          }),
                          e.jsx("button", {
                            type: "button",
                            onClick: () => ae((n) => Math.min(l - 0.5, parseFloat((n + 0.5).toFixed(1)))),
                            className:
                              "px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#2a2a30] text-slate-300 catcut-micro border border-[#28282c] cursor-pointer",
                            children: "+0.5s",
                          }),
                        ],
                      }),
                    ],
                  }),
                  e.jsxs("div", {
                    className: "flex items-center justify-between bg-[#17171a] p-2 rounded-xl border border-[#26262a]",
                    children: [
                      e.jsx("span", { className: "catcut-micro font-medium text-slate-400", children: "Out Point:" }),
                      e.jsxs("div", {
                        className: "flex items-center gap-1",
                        children: [
                          e.jsx("button", {
                            type: "button",
                            onClick: () => _((n) => Math.max(j + 0.5, parseFloat((n - 0.5).toFixed(1)))),
                            className:
                              "px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#2a2a30] text-slate-300 catcut-micro border border-[#28282c] cursor-pointer",
                            children: "-0.5s",
                          }),
                          e.jsx("span", {
                            className: "catcut-micro font-mono text-cyan-300 font-bold px-1.5",
                            children: K(l),
                          }),
                          e.jsx("button", {
                            type: "button",
                            onClick: () => _((n) => Math.min(B, parseFloat((n + 0.5).toFixed(1)))),
                            className:
                              "px-1.5 py-0.5 rounded bg-[#222226] hover:bg-[#2a2a30] text-slate-300 catcut-micro border border-[#28282c] cursor-pointer",
                            children: "+0.5s",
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
            className: "border-t border-[#28282c] bg-[#161619] px-4 py-3 flex items-center justify-end gap-2 shrink-0",
            children: [
              e.jsx("button", {
                type: "button",
                onClick: S,
                className:
                  "px-3.5 py-1.5 rounded-lg bg-[#222226] hover:bg-[#28282c] text-slate-300 hover:text-white border border-[#28282c] catcut-btn-text transition-colors cursor-pointer",
                children: "Cancel",
              }),
              e.jsx("button", {
                type: "button",
                onClick: () => {
                  (M(r.id, j, l, c ? 0 : C), S());
                },
                className:
                  "px-3.5 py-1.5 rounded-lg bg-[#00c8ff] hover:bg-[#26d0ff] text-white font-medium catcut-btn-text shadow-sm transition-colors cursor-pointer active:scale-95",
                children: "Save Trim",
              }),
            ],
          }),
        ],
      }),
    }),
    document.body,
  );
};
function Vn(r, h) {
  const S = Math.max(1, h);
  if (r <= S) return [parseFloat(r.toFixed(2))];
  const M = Math.max(1, Math.ceil(r / S));
  if (M === 1) return [parseFloat(r.toFixed(2))];
  const d = [0.72, 1, 0.88, 0.95, 0.78, 1, 0.85, 0.92, 0.8, 1],
    y = Array.from({ length: M }, (P, C) => {
      const u = d[C % d.length];
      return Math.min(S, Math.max(2, S * u));
    }),
    b = y.reduce((P, C) => P + C, 0);
  let A = y.map((P) => parseFloat(((P / b) * r).toFixed(1)));
  A = A.map((P) => Math.min(S, Math.max(1.5, P)));
  let T = parseFloat((r - A.reduce((P, C) => P + C, 0)).toFixed(2));
  for (let P = A.length - 1; P >= 0 && Math.abs(T) > 0.05; P--) {
    const C = S - A[P];
    if (T > 0 && C > 0.1) {
      const u = Math.min(C, T);
      ((A[P] = parseFloat((A[P] + u).toFixed(1))), (T = parseFloat((T - u).toFixed(2))));
    } else if (T < 0 && A[P] > 2) {
      const u = Math.min(A[P] - 2, -T);
      ((A[P] = parseFloat((A[P] - u).toFixed(1))), (T = parseFloat((T + u).toFixed(2))));
    }
  }
  return A;
}
const Un = ({
    sentence: r,
    timelineVideos: h,
    safeScenePool: S = [],
    onClose: M,
    onSaveTrim: d,
    cuttingPace: y = "adaptive",
    adaptiveMaxDuration: b = 0,
    customPacingType: A = "fixed",
    customPaceDuration: T = 3,
    customMinDuration: P = 2,
    customMaxDuration: C = 5,
  }) => {
    var ys, js, re, Ye, q;
    const u = h.find((o) => (o.assetId || o.id) === r.matchedAssetId) || h[0],
      c = i.useRef(null),
      V = i.useRef(null),
      te = (u == null ? void 0 : u.proxyUrl) || (u == null ? void 0 : u.url),
      se = r.audioSource === "AI_VOICE",
      ce = typeof r.volume == "number" ? r.volume : se ? 0 : 1,
      [ue, ge] = i.useState(ce),
      [be, j] = i.useState(ce === 0),
      [ae, l] = i.useState(!1),
      W = (() => {
        if (y === "short" || y === "1.0-2.0") return 2;
        if (y === "medium" || y === "1.5-2.5" || y === "2.0-3.5") return 3.5;
        if (y === "long" || y === "2.5-4.0" || y === "3.5-5.0") return 5;
        if (y === "adaptive") {
          if (b === 0 || b === "auto" || b === void 0 || b === null) return 5;
          const f = typeof b == "number" ? b : parseFloat(String(b));
          return Number.isFinite(f) && f >= 0.5 ? f : 5;
        }
        return y === "custom"
          ? A === "range" && typeof C == "number" && C >= 0.5
            ? C
            : typeof T == "number" && T >= 0.3
              ? T
              : 3
          : 5;
      })(),
      $ = typeof r.startSec == "number" ? Math.max(0, r.startSec) : 0,
      F = typeof r.endSec == "number" ? r.endSec : 0;
    typeof r.duration == "number" && r.duration > 0 && r.duration;
    const E =
      r.act === 0 ||
      ((ys = r.id) == null ? void 0 : ys.startsWith("sent_hook")) ||
      ((js = r.text) == null ? void 0 : js.includes("Silent Hook Montage"));
    let B;
    const N = !!(
      ((re = r.id) != null && re.includes("_asmr")) ||
      !r.text ||
      ((Ye = r.id) != null && Ye.startsWith("sent_asmr"))
    );
    if (E) {
      const o = (q = r.id) == null ? void 0 : q.match(/_(\d+)$/),
        f = o ? parseInt(o[1], 10) - 1 : 0,
        G = [3.4, 4.1, 5, 3.3, 3.8, 3.4, 6.6],
        U = G[Math.max(0, f) % G.length] || 3.5;
      typeof r.duration == "number" && r.duration > 0.5 ? (B = r.duration) : F > $ ? (B = F - $) : (B = U);
    } else if (N)
      typeof r.duration == "number" && r.duration > 0.5
        ? (B = r.duration)
        : typeof r.pauseAfterSec == "number" && r.pauseAfterSec > 0
          ? (B = r.pauseAfterSec)
          : F > $
            ? (B = F - $)
            : (B = 14.5);
    else {
      const o = (r.text || "").trim().split(/\s+/).filter(Boolean).length,
        f = o > 0 ? Math.max(3, parseFloat((o / 2.5).toFixed(1))) : 5;
      typeof r.duration == "number" && r.duration > f * 0.7
        ? (B = r.duration)
        : F > $ && F - $ > f * 0.7
          ? (B = F - $)
          : (B = f);
    }
    const k = F > $ ? F : $ + B,
      O = (u == null ? void 0 : u.duration) || Math.max(k + 60, 300),
      oe = Math.max(0.5, F > $ ? F - $ : B),
      fe = (o) => {
        if (!o) return !1;
        if (o.isIntroOutro === !0 || o.hasVisibleText === !0) return !0;
        const f = `${o.action || ""} ${o.description || ""} ${o.subject || ""}`.toLowerCase();
        return /montage|teaser|compilation|highlight reel|quick cuts|fast cuts|cross-dissolve|fade to black|fade to white|transition|intro\b|outro\b/i.test(
          f,
        );
      },
      he = i.useMemo(() => {
        const o = Array.isArray(S) ? S : [],
          f = o.filter((G) => !fe(G));
        return f.length >= 2 ? f : o;
      }, [S]),
      L = i.useMemo(() => {
        if (he.length > 0) {
          if (typeof r.matchedSceneIndex == "number" && r.matchedSceneIndex >= 1 && r.matchedSceneIndex <= he.length)
            return he[r.matchedSceneIndex - 1];
          const o = he.find((f) => {
            const G = f.startSec ?? 0,
              U = f.endSec ?? 99999;
            return $ >= G && $ <= U;
          });
          return o || he[0];
        }
        return null;
      }, [he, r.matchedSceneIndex, $]),
      X = typeof (L == null ? void 0 : L.startSec) == "number" ? L.startSec : Math.max(0, $ - 10),
      J = typeof (L == null ? void 0 : L.endSec) == "number" && L.endSec > X ? L.endSec : X + Math.max(60, oe * 2.5),
      I = Math.max(0, parseFloat(X.toFixed(2))),
      ne = Math.min(O, Math.max(I + 30, parseFloat(J.toFixed(2)))),
      K = Math.max(1, ne - I),
      le = i.useMemo(() => {
        var tt;
        const o = r.cuts;
        if (!(!E && Array.isArray(o) && o.length === 1 && oe > W + 0.3) && Array.isArray(o) && o.length > 0) return o;
        const G = E ? [parseFloat(Math.max(0.5, k - $).toFixed(2))] : Vn(oe, W),
          U = G.length;
        if (U <= 1)
          return [
            {
              id: "cut_0",
              cutIndex: 0,
              startSec: $,
              endSec: k,
              duration: parseFloat(Math.max(0.5, k - $).toFixed(2)),
              shotType: r.shotType || "aerial",
              action: r.groundedAction || r.sceneDescription || "Machinery action",
            },
          ];
        const Ae = [],
          Ce = ["aerial", "medium", "wide", "close_up"],
          et = G.reduce((Ve, st) => Ve + st, 0),
          Qe = Math.max(0, K - et),
          Me = Math.min(K, Math.max(et + 15, Math.min(75, et * 2.8))),
          Pe = Math.min(Qe, Math.max(0, Me - et)),
          Xe = U > 1 ? Pe / (U - 1) : 0;
        let Ne = Math.max(I, Math.min($, ne - Me));
        Ne < I && (Ne = I);
        for (let Ve = 0; Ve < U; Ve++) {
          const st = G[Ve];
          let gt = parseFloat((Ne + Ve * (st + Xe)).toFixed(2)),
            vt = parseFloat((gt + st).toFixed(2));
          vt > ne && ((vt = ne), (gt = Math.max(I, vt - st)));
          const Zs = Ce[Ve % Ce.length],
            ws = (L == null ? void 0 : L.action) || r.groundedAction || r.sceneDescription || `Angle #${Ve + 1}`,
            Je = (h.length > 1 && ((tt = h[Ve % h.length]) == null ? void 0 : tt.id)) || r.matchedAssetId;
          Ae.push({
            id: `cut_${Ve}`,
            cutIndex: Ve,
            startSec: gt,
            endSec: vt,
            duration: parseFloat((vt - gt).toFixed(2)),
            shotType: Zs,
            action: ws,
            subject: (L == null ? void 0 : L.subject) || "",
            assetId: Je,
          });
        }
        return Ae;
      }, [r, E, oe, W, $, k, I, ne, K, L]),
      [z, me] = i.useState(le),
      [H, $e] = i.useState(0),
      Z = z[H] || z[0] || le[0],
      [je, Q] = i.useState(!1),
      [we, n] = i.useState(Z.startSec),
      w = Z.startSec,
      D = Z.endSec,
      [ee, x] = i.useState([]);
    (i.useEffect(() => {
      const o = (u == null ? void 0 : u.proxyUrl) || (u == null ? void 0 : u.url);
      if (!o) return;
      let f = !1;
      const G = Math.max(1, K);
      return (
        Qa(
          o,
          16,
          G,
          (U) => {
            !f && U && U.length > 0 && x(U);
          },
          I,
        ).then((U) => {
          !f && U && U.length > 0 && x(U);
        }),
        () => {
          f = !0;
        }
      );
    }, [u, I, K]),
      i.useEffect(() => {
        c.current && ((c.current.muted = be), (c.current.volume = be ? 0 : ue));
      }, [be, ue]),
      i.useEffect(() => {
        c.current && ((c.current.currentTime = Z.startSec), n(Z.startSec));
      }, [H]));
    const Y = () => {
        if (!c.current) return;
        const o = c.current.currentTime;
        n(o);
        const f = z[H];
        if (f && (o >= f.endSec || o < f.startSec))
          if (je)
            if (H < z.length - 1) {
              const G = H + 1,
                U = z[G];
              ($e(G), (c.current.currentTime = U.startSec), n(U.startSec));
            } else {
              const G = z[0];
              ($e(0), (c.current.currentTime = G.startSec), n(G.startSec));
            }
          else ((c.current.currentTime = f.startSec), n(f.startSec));
      },
      ve = () => {
        c.current &&
          (je
            ? (c.current.pause(), Q(!1))
            : ((c.current.currentTime < w || c.current.currentTime >= D) && ((c.current.currentTime = w), n(w)),
              c.current
                .play()
                .then(() => Q(!0))
                .catch(() => Q(!1))));
      },
      ke = (o) => {
        $e(o);
        const f = z[o];
        f && c.current && ((c.current.currentTime = f.startSec), n(f.startSec));
      },
      Se = i.useRef(null),
      de = i.useRef(0),
      Ee = i.useRef(0),
      ft = i.useRef(0),
      mt = (o, f) => {
        const G = Math.max(I, parseFloat(o.toFixed(2))),
          U = Math.min(ne, Math.max(G + 0.5, parseFloat(f.toFixed(2)))),
          Ae = parseFloat((U - G).toFixed(2));
        me((Ce) => Ce.map((et, Qe) => (Qe === H ? { ...et, startSec: G, endSec: U, duration: Ae } : et)));
      },
      St = (o, f) => {
        (f.preventDefault(),
          f.stopPropagation(),
          (Se.current = o),
          (de.current = f.clientX),
          (Ee.current = w),
          (ft.current = D));
        const G = (Ae) => {
            if (!Se.current || !V.current) return;
            const Ce = V.current.getBoundingClientRect(),
              Qe = ((Ae.clientX - de.current) / Ce.width) * K;
            if (Se.current === "in") {
              const Me = Math.max(I, Math.min(ft.current - 0.5, Ee.current + Qe));
              (mt(Me, ft.current), c.current && ((c.current.currentTime = Me), n(Me)));
            } else if (Se.current === "out") {
              const Me = Math.min(ne, Math.max(Ee.current + 0.5, ft.current + Qe));
              (mt(Ee.current, Me), c.current && ((c.current.currentTime = Me), n(Me)));
            } else if (Se.current === "body") {
              const Me = ft.current - Ee.current;
              let Pe = Ee.current + Qe,
                Xe = ft.current + Qe;
              (Pe < I ? ((Pe = I), (Xe = Pe + Me)) : Xe > ne && ((Xe = ne), (Pe = Xe - Me)),
                mt(Pe, Xe),
                c.current && ((c.current.currentTime = Pe), n(Pe)));
            }
          },
          U = () => {
            ((Se.current = null), window.removeEventListener("mousemove", G), window.removeEventListener("mouseup", U));
          };
        (window.addEventListener("mousemove", G), window.addEventListener("mouseup", U));
      },
      Gt = () => {
        (me(le), $e(0), le[0] && c.current && ((c.current.currentTime = le[0].startSec), n(le[0].startSec)));
      },
      Re = (o) => {
        const f = Math.floor(o / 60),
          G = (o % 60).toFixed(1);
        return `${f.toString().padStart(2, "0")}:${G.padStart(4, "0")}`;
      },
      vs = Math.max(0, Math.min(100, ((we - I) / K) * 100));
    return He.createPortal(
      e.jsx("div", {
        className:
          "fixed inset-0 z-[9999999] bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150",
        onClick: M,
        children: e.jsxs("div", {
          className:
            "w-full max-w-4xl bg-[#161619] border border-[#28282c] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150",
          onClick: (o) => o.stopPropagation(),
          children: [
            e.jsxs("div", {
              className: "flex items-center justify-between px-5 py-3 border-b border-[#28282c] bg-[#1a1a1e]/80",
              children: [
                e.jsxs("div", {
                  className: "flex items-center gap-2",
                  children: [
                    e.jsx("span", {
                      className: "p-1.5 rounded-lg bg-cyan-950/60 border border-cyan-800/60 text-cyan-400",
                      children: e.jsx(Ot, { className: "w-4 h-4" }),
                    }),
                    e.jsx("span", {
                      className: "catcut-meta font-semibold text-slate-200",
                      children: E ? "Preview & Trim Hook Angle" : "Preview & Trim Multi-Angle Footage",
                    }),
                    e.jsx("span", {
                      className:
                        "px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-950/60 border border-emerald-800/60 text-emerald-400",
                      children: "Discovery Engine",
                    }),
                    (u == null ? void 0 : u.proxyUrl) &&
                      e.jsx("span", {
                        className:
                          "catcut-micro px-1.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-800/40 text-emerald-400 font-mono",
                        children: "Proxy HD",
                      }),
                  ],
                }),
                e.jsx("button", {
                  type: "button",
                  onClick: M,
                  className:
                    "p-1.5 text-slate-400 hover:text-slate-200 hover:bg-[#28282c] rounded-lg transition-colors cursor-pointer",
                  children: e.jsx(Ht, { className: "w-5 h-5" }),
                }),
              ],
            }),
            e.jsxs("div", {
              className: "relative bg-black flex items-center justify-center overflow-hidden h-[340px] group",
              children: [
                te
                  ? e.jsx("video", {
                      ref: c,
                      src: te,
                      onTimeUpdate: Y,
                      onEnded: () => Q(!1),
                      className: "max-h-full max-w-full object-contain cursor-pointer",
                      onClick: ve,
                    })
                  : e.jsx("div", { className: "text-slate-500 catcut-meta", children: "Video source not found" }),
                e.jsx("button", {
                  type: "button",
                  onClick: ve,
                  className: `absolute p-4 rounded-full bg-black/60 backdrop-blur-md text-white border border-white/20 transition-all ${je ? "opacity-0 group-hover:opacity-100 scale-95" : "opacity-100 scale-100 shadow-xl"}`,
                  children: je
                    ? e.jsx(ns, { className: "w-6 h-6" })
                    : e.jsx(Ze, { className: "w-6 h-6 fill-white ml-0.5" }),
                }),
                e.jsxs("div", {
                  className:
                    "absolute bottom-3 left-3 px-2 py-1 rounded-lg bg-black/70 backdrop-blur-md catcut-micro font-mono text-slate-300 border border-white/10 flex items-center gap-2",
                  children: [
                    e.jsxs("span", { children: [Re(we), " / ", Re(D)] }),
                    e.jsxs("span", {
                      className: "text-cyan-400 font-bold",
                      children: ["(", Z.duration.toFixed(1), "s)"],
                    }),
                  ],
                }),
                e.jsxs("div", {
                  className: "absolute bottom-3 right-3 flex items-center gap-2",
                  children: [
                    ae &&
                      e.jsx("input", {
                        type: "range",
                        min: "0",
                        max: "1",
                        step: "0.05",
                        value: be ? 0 : ue,
                        onChange: (o) => {
                          const f = parseFloat(o.target.value);
                          (ge(f), j(f === 0));
                        },
                        className: "w-20 accent-cyan-400 h-1.5 bg-black/60 rounded cursor-pointer",
                      }),
                    e.jsx("button", {
                      type: "button",
                      onClick: () => {
                        ae ? j(!be) : l(!0);
                      },
                      className:
                        "p-1.5 rounded-lg bg-black/70 text-slate-300 hover:text-white border border-white/10 transition-colors cursor-pointer",
                      children:
                        be || ue === 0
                          ? e.jsx(Ka, { className: "w-4 h-4 text-red-400" })
                          : e.jsx(Bt, { className: "w-4 h-4" }),
                    }),
                  ],
                }),
              ],
            }),
            e.jsxs("div", {
              className: "px-5 py-2.5 bg-[#1b1b1f] border-b border-[#28282c] flex items-center justify-between gap-3",
              children: [
                e.jsxs("div", {
                  className: "flex items-center gap-2 min-w-0",
                  children: [
                    e.jsxs("span", {
                      className:
                        "catcut-micro font-semibold px-2 py-0.5 rounded bg-cyan-950/80 border border-cyan-800/60 text-cyan-300 shrink-0 uppercase tracking-wider font-mono",
                      children: [Z.shotType || "Angle", " · Cut #", H + 1, " (", Z.duration.toFixed(1), "s)"],
                    }),
                    e.jsxs("p", {
                      className: "text-xs text-slate-300 italic truncate",
                      children: ['"', Z.action || r.groundedAction || r.sceneDescription || "Machinery action", '"'],
                    }),
                  ],
                }),
                e.jsxs("span", {
                  className: "catcut-micro font-mono text-slate-400 shrink-0",
                  children: [Re(Z.startSec), " → ", Re(Z.endSec)],
                }),
              ],
            }),
            e.jsxs("div", {
              className: "p-5 space-y-3 bg-[#161619]",
              children: [
                e.jsxs("div", {
                  className: "flex items-center justify-between gap-2",
                  children: [
                    e.jsxs("div", {
                      className: "flex items-center gap-2",
                      children: [
                        e.jsx("span", {
                          className: "catcut-meta text-slate-300 font-semibold",
                          children: "Timeline Trimmer:",
                        }),
                        e.jsxs("span", {
                          className: "catcut-meta font-bold text-cyan-400 font-mono",
                          children: ["Cut #", H + 1, " (", Z.duration.toFixed(1), "s)"],
                        }),
                        e.jsxs("span", {
                          className: "text-slate-500 catcut-micro",
                          children: ["· Total ", oe.toFixed(1), "s"],
                        }),
                        L &&
                          e.jsxs("span", {
                            className:
                              "text-slate-400 catcut-micro bg-[#222226] px-2 py-0.5 rounded border border-[#28282c] font-mono",
                            children: ["Scene [", Re(I), " - ", Re(ne), "]"],
                          }),
                      ],
                    }),
                    !E &&
                      z.length > 1 &&
                      e.jsxs("div", {
                        className: "flex items-center gap-1.5",
                        children: [
                          e.jsxs("span", {
                            className:
                              "catcut-micro font-medium text-amber-300 bg-amber-950/70 border border-amber-800/60 px-2 py-0.5 rounded flex items-center gap-1",
                            children: ["⚡ ", z.length, " cuts (Max ", W.toFixed(1), "s)"],
                          }),
                          e.jsx("div", {
                            className: "flex items-center gap-1 bg-[#1b1b1e] p-0.5 rounded-xl border border-[#28282c]",
                            children: z.map((o, f) =>
                              e.jsxs(
                                "button",
                                {
                                  type: "button",
                                  onClick: () => ke(f),
                                  className: `px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all flex items-center gap-1 cursor-pointer ${H === f ? "bg-cyan-500 text-slate-950 shadow-sm font-bold" : "text-slate-400 hover:text-slate-200 hover:bg-[#25252a]"}`,
                                  title: `Cut #${f + 1}: ${o.duration.toFixed(1)}s (${o.shotType || "angle"})`,
                                  children: [
                                    e.jsxs("span", { children: ["Cut ", f + 1] }),
                                    e.jsxs("span", {
                                      className: `text-[10px] font-mono ${H === f ? "text-slate-900 font-bold" : "text-cyan-400/80"}`,
                                      children: ["(", o.duration.toFixed(1), "s)"],
                                    }),
                                  ],
                                },
                                f,
                              ),
                            ),
                          }),
                        ],
                      }),
                    e.jsx("button", {
                      type: "button",
                      onClick: Gt,
                      className:
                        "p-1 text-slate-400 hover:text-cyan-400 hover:bg-[#28282c] rounded-lg transition-colors cursor-pointer",
                      title: "Reset cuts to default timing",
                      children: e.jsx(ut, { className: "w-3.5 h-3.5" }),
                    }),
                  ],
                }),
                e.jsxs("div", {
                  ref: V,
                  className:
                    "relative h-18 bg-[#111113] rounded-xl overflow-hidden border border-[#28282c] select-none shadow-inner",
                  children: [
                    e.jsx("div", {
                      className: "absolute inset-0 flex pointer-events-none opacity-40",
                      children:
                        ee.length > 0
                          ? ee.map((o, f) =>
                              e.jsx(
                                "img",
                                { src: o, alt: "", className: "h-full flex-1 object-cover border-r border-black/30" },
                                f,
                              ),
                            )
                          : e.jsx("div", {
                              className: "w-full h-full flex items-center justify-center text-slate-600 text-xs",
                              children: "Generating video filmstrip...",
                            }),
                    }),
                    z.map((o, f) => {
                      const G = H === f,
                        U = Math.max(0, Math.min(100, ((o.startSec - I) / K) * 100)),
                        Ae = Math.max(1.5, Math.min(100 - U, (o.duration / K) * 100));
                      return G
                        ? e.jsxs(
                            "div",
                            {
                              onMouseDown: (Ce) => St("body", Ce),
                              className:
                                "absolute top-0 bottom-0 bg-cyan-500/25 border-y-2 border-cyan-400 cursor-grab active:cursor-grabbing z-20 shadow-lg flex items-center justify-center rounded-sm",
                              style: { left: `${U}%`, width: `${Ae}%` },
                              children: [
                                e.jsx("div", {
                                  className:
                                    "w-full h-full opacity-15 bg-[repeating-linear-gradient(45deg,#00c8ff,#00c8ff_10px,transparent_10px,transparent_20px)]",
                                }),
                                e.jsx("div", {
                                  className:
                                    "absolute inset-0 flex items-center justify-center gap-1 pointer-events-none px-1 overflow-hidden",
                                  children: e.jsxs("span", {
                                    className:
                                      "catcut-micro font-bold text-slate-950 bg-cyan-400 px-1 py-0.5 rounded shadow text-[10px] whitespace-nowrap",
                                    children: ["#", f + 1, " (", o.duration.toFixed(1), "s)"],
                                  }),
                                }),
                                e.jsx("div", {
                                  onMouseDown: (Ce) => St("in", Ce),
                                  className:
                                    "absolute top-0 bottom-0 left-0 w-3 -translate-x-1.5 bg-cyan-400 hover:bg-cyan-300 cursor-ew-resize rounded-l flex items-center justify-center shadow-lg transition-colors z-30",
                                  title: "Drag to trim In-point",
                                  children: e.jsx("div", { className: "w-0.5 h-4 bg-black/70 rounded" }),
                                }),
                                e.jsx("div", {
                                  onMouseDown: (Ce) => St("out", Ce),
                                  className:
                                    "absolute top-0 bottom-0 right-0 w-3 translate-x-1.5 bg-cyan-400 hover:bg-cyan-300 cursor-ew-resize rounded-r flex items-center justify-center shadow-lg transition-colors z-30",
                                  title: "Drag to trim Out-point",
                                  children: e.jsx("div", { className: "w-0.5 h-4 bg-black/70 rounded" }),
                                }),
                              ],
                            },
                            o.id || f,
                          )
                        : e.jsx(
                            "div",
                            {
                              onClick: (Ce) => {
                                (Ce.stopPropagation(), ke(f));
                              },
                              className:
                                "absolute top-1 bottom-1 bg-cyan-950/70 border border-cyan-600/60 hover:bg-cyan-900/80 hover:border-cyan-400 cursor-pointer z-15 rounded transition-all flex items-center justify-center shadow-sm group",
                              style: { left: `${U}%`, width: `${Ae}%` },
                              title: `Click to edit Cut #${f + 1} (${o.duration.toFixed(1)}s)`,
                              children: e.jsxs("span", {
                                className:
                                  "catcut-micro font-medium text-cyan-300 group-hover:text-white px-1 text-[10px] whitespace-nowrap pointer-events-none",
                                children: ["#", f + 1, " (", o.duration.toFixed(1), "s)"],
                              }),
                            },
                            o.id || f,
                          );
                    }),
                    we >= I &&
                      we <= ne &&
                      e.jsx("div", {
                        className: "absolute top-0 bottom-0 w-0.5 bg-rose-500 z-40 pointer-events-none shadow",
                        style: { left: `${vs}%` },
                        children: e.jsx("div", {
                          className:
                            "w-2.5 h-2.5 -translate-x-1 -translate-y-0.5 bg-rose-500 rounded-full border border-white shadow",
                        }),
                      }),
                  ],
                }),
                e.jsxs("div", {
                  className: "flex items-center justify-between catcut-micro font-mono text-slate-400 pt-1",
                  children: [
                    e.jsxs("div", {
                      className: "flex items-center gap-1.5",
                      children: [
                        e.jsx("span", { className: "text-slate-500", children: "In:" }),
                        e.jsx("button", {
                          type: "button",
                          onClick: () => {
                            const o = Math.max(I, parseFloat((w - 0.5).toFixed(2)));
                            mt(o, D);
                          },
                          className:
                            "px-1.5 py-0.5 bg-[#1f1f23] hover:bg-[#28282c] border border-[#2b2b30] rounded text-slate-300 cursor-pointer",
                          children: "-0.5s",
                        }),
                        e.jsx("span", { className: "text-cyan-400 font-bold px-1", children: Re(w) }),
                        e.jsx("button", {
                          type: "button",
                          onClick: () => {
                            const o = Math.min(D - 0.5, parseFloat((w + 0.5).toFixed(2)));
                            mt(o, D);
                          },
                          className:
                            "px-1.5 py-0.5 bg-[#1f1f23] hover:bg-[#28282c] border border-[#2b2b30] rounded text-slate-300 cursor-pointer",
                          children: "+0.5s",
                        }),
                      ],
                    }),
                    e.jsxs("div", {
                      className: "flex items-center gap-1.5",
                      children: [
                        e.jsx("span", { className: "text-slate-500", children: "Out:" }),
                        e.jsx("button", {
                          type: "button",
                          onClick: () => {
                            const o = Math.max(w + 0.5, parseFloat((D - 0.5).toFixed(2)));
                            mt(w, o);
                          },
                          className:
                            "px-1.5 py-0.5 bg-[#1f1f23] hover:bg-[#28282c] border border-[#2b2b30] rounded text-slate-300 cursor-pointer",
                          children: "-0.5s",
                        }),
                        e.jsx("span", { className: "text-cyan-400 font-bold px-1", children: Re(D) }),
                        e.jsx("button", {
                          type: "button",
                          onClick: () => {
                            const o = Math.min(ne, parseFloat((D + 0.5).toFixed(2)));
                            mt(w, o);
                          },
                          className:
                            "px-1.5 py-0.5 bg-[#1f1f23] hover:bg-[#28282c] border border-[#2b2b30] rounded text-slate-300 cursor-pointer",
                          children: "+0.5s",
                        }),
                      ],
                    }),
                  ],
                }),
                e.jsxs("div", {
                  className: "flex items-center justify-end gap-2 pt-3 border-t border-[#28282c]",
                  children: [
                    e.jsx("button", {
                      type: "button",
                      onClick: M,
                      className:
                        "px-4 py-1.5 rounded-lg bg-[#222226] hover:bg-[#2b2b30] text-slate-300 catcut-meta font-medium transition-colors cursor-pointer",
                      children: "Cancel",
                    }),
                    e.jsx("button", {
                      type: "button",
                      onClick: () => {
                        const o = z[0] || Z,
                          f = z[z.length - 1] || Z;
                        (d(r.id, o.startSec, f.endSec, be ? 0 : ue, z), M());
                      },
                      className:
                        "px-5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 catcut-meta font-bold shadow-lg shadow-cyan-500/20 transition-all cursor-pointer",
                      children: "Save Trim",
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      }),
      document.body,
    );
  },
  _n = ({ act: r, availableDialogues: h, recapSentences: S, onClose: M, onSelectQuote: d }) => {
    const y = h.filter((T) => (T.act ? T.act === r : !0)),
      b = new Set(),
      A = y.filter((T) => {
        const P = (T.text || "")
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]/g, ""),
          C = Math.round(T.startSec || 0),
          u = `${P}_${C}`;
        return b.has(u) ? !1 : (b.add(u), !0);
      });
    return He.createPortal(
      e.jsx("div", {
        className:
          "fixed inset-0 z-[9999999] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150",
        onClick: M,
        children: e.jsxs("div", {
          className:
            "w-[520px] max-w-[95vw] bg-[#1c1c20] border border-[#2e2e34] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh] animate-in zoom-in-95 duration-150",
          onClick: (T) => T.stopPropagation(),
          children: [
            e.jsxs("div", {
              className: "h-12 border-b border-[#28282c] bg-[#222226] px-4 flex items-center justify-between shrink-0",
              children: [
                e.jsxs("div", {
                  className: "flex items-center gap-2",
                  children: [
                    e.jsx(Js, { className: "w-4 h-4 text-slate-400" }),
                    e.jsx("h4", {
                      className: "catcut-label font-bold text-white leading-none",
                      children: "Add Original Dialogue",
                    }),
                    e.jsxs("span", {
                      className:
                        "catcut-micro font-medium text-cyan-300 bg-cyan-950/70 border border-cyan-800/60 px-2 py-0.5 rounded",
                      children: ["Act ", r],
                    }),
                  ],
                }),
                e.jsx("button", {
                  type: "button",
                  onClick: M,
                  className:
                    "p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#28282c] transition-colors cursor-pointer",
                  title: "Close",
                  children: e.jsx(Ht, { className: "w-4 h-4 text-slate-400" }),
                }),
              ],
            }),
            e.jsxs("div", {
              className: "px-4 py-2.5 bg-[#17171a] border-b border-[#28282c] text-slate-400 catcut-micro",
              children: ["Select an available spoken quote from footage for Act ", r, ":"],
            }),
            e.jsx("div", {
              className: "p-3.5 space-y-2 overflow-y-auto custom-scrollbar flex-1 min-h-0 bg-[#17171a]/50",
              children:
                A.length === 0
                  ? e.jsxs("div", {
                      className: "py-10 text-center space-y-2",
                      children: [
                        e.jsxs("p", {
                          className: "catcut-meta font-medium text-slate-300",
                          children: ["No footage dialogues available for Act ", r],
                        }),
                        e.jsx("p", {
                          className: "catcut-micro text-slate-500 max-w-sm mx-auto",
                          children:
                            "Footage dialogue extraction did not find additional candidate sound bites for this act.",
                        }),
                      ],
                    })
                  : A.map((T, P) => {
                      const C = S.findIndex(
                          (ce) =>
                            ce.text.trim().toLowerCase() === T.text.trim().toLowerCase() ||
                            (typeof ce.startSec == "number" && Math.abs(ce.startSec - T.startSec) < 0.5),
                        ),
                        u = C !== -1,
                        c = u ? C + 1 : null,
                        V = Math.floor(T.startSec / 60),
                        te = Math.floor(T.startSec % 60),
                        se = T.timecode || `${V.toString().padStart(2, "0")}:${te.toString().padStart(2, "0")}`;
                      return e.jsxs(
                        "div",
                        {
                          onClick: () => d(T, r),
                          className: `p-3 rounded-xl border transition-all cursor-pointer space-y-2 select-none ${u ? "bg-[#1b1b1e]/60 border-[#28282c] opacity-70 hover:opacity-100" : "bg-[#222226] border-[#28282c] hover:border-slate-500 hover:bg-[#28282e]"}`,
                          children: [
                            e.jsxs("div", {
                              className: "flex items-center justify-between gap-2",
                              children: [
                                e.jsxs("div", {
                                  className: "flex items-center gap-1.5 min-w-0 flex-wrap",
                                  children: [
                                    e.jsx("span", {
                                      className:
                                        "catcut-micro font-medium text-slate-300 bg-[#1b1b1e] border border-[#28282c] px-1.5 py-0.5 rounded truncate",
                                      children: T.speaker || "Speaker",
                                    }),
                                    e.jsxs("span", {
                                      className:
                                        "catcut-micro text-slate-400 font-mono bg-[#1b1b1e] border border-[#28282c] px-1.5 py-0.5 rounded shrink-0",
                                      children: ["[", se, "]"],
                                    }),
                                    c !== null &&
                                      e.jsxs("span", {
                                        className:
                                          "catcut-micro text-amber-400 font-medium bg-amber-950/40 border border-amber-800/40 px-1.5 py-0.5 rounded shrink-0",
                                        children: ["Already in row #", c],
                                      }),
                                  ],
                                }),
                                e.jsxs("span", {
                                  className:
                                    "catcut-micro text-slate-400 hover:text-cyan-300 transition-colors shrink-0",
                                  children: ["+ Add to Act ", r],
                                }),
                              ],
                            }),
                            e.jsxs("p", {
                              className: "catcut-meta text-slate-200 italic leading-relaxed",
                              children: ['"', T.text, '"'],
                            }),
                          ],
                        },
                        P,
                      );
                    }),
            }),
            e.jsxs("div", {
              className:
                "border-t border-[#28282c] bg-[#161619] px-4 py-2.5 flex items-center justify-between shrink-0",
              children: [
                e.jsxs("span", {
                  className: "catcut-micro text-slate-500",
                  children: [A.length, " candidate quote(s) found"],
                }),
                e.jsx("button", {
                  type: "button",
                  onClick: M,
                  className:
                    "px-3.5 py-1.5 rounded-lg bg-[#222226] hover:bg-[#28282c] text-slate-300 hover:text-white border border-[#28282c] catcut-btn-text transition-colors cursor-pointer",
                  children: "Close",
                }),
              ],
            }),
          ],
        }),
      }),
      document.body,
    );
  },
  Ln = ({
    recapSentences: r,
    setRecapSentences: h,
    setMasterScript: S,
    isScriptConfirmed: M,
    timelineVideos: d,
    scriptLanguage: y,
    availableDialogues: b,
    forcedNiche: A,
    onOpenTrimModal: T,
    onOpenAddQuoteModal: P,
    onOpenSwapModal: C,
    updateSentenceText: u,
    onInvalidateAudioCache: c,
  }) => {
    const [V, te] = i.useState(null),
      se = i.useRef(null),
      ce = i.useRef({}),
      ue = i.useMemo(() => {
        const j = new Set(),
          ae = (W) => {
            var $, F;
            return (($ = W.id) != null && $.startsWith("sent_hook")) ||
              ((F = W.text) != null && F.includes("Silent Hook Montage"))
              ? 0
              : typeof W.act == "number"
                ? W.act
                : 1;
          };
        r.forEach((W) => j.add(ae(W)));
        const l = Array.from(j).sort((W, $) => W - $);
        l.length === 0 && l.push(1);
        let _ = 0;
        return l.map((W) => {
          const $ = [];
          let F = 0;
          const E = _;
          return (
            r.forEach((B, N) => {
              ae(B) === W && ($.push({ sent: B, actIndex: F, globalIndex: N }), F++, _++);
            }),
            { act: W, startIndex: E, items: $ }
          );
        });
      }, [r]),
      ge = A === "treasure_hunt" && b.length > 0,
      be = (j, ae, l, _) => {
        if (M || j.button !== 0) return;
        (j.preventDefault(), j.stopPropagation());
        const W = j.currentTarget;
        try {
          W.setPointerCapture(j.pointerId);
        } catch {}
        const $ = ce.current[ae];
        if (!$) return;
        const F = Array.from($.children);
        if (F.length < 2) return;
        const E = F.map((X) => {
            const J = X.getBoundingClientRect();
            return { top: J.top, bottom: J.bottom, height: J.height, mid: J.top + J.height / 2 };
          }),
          B = E.length,
          N = [];
        for (let X = 0; X < B - 1; X++) N.push((E[X].mid + E[X + 1].mid) / 2);
        const k = j.clientY,
          O = E[0].top - E[l].top,
          oe = E[B - 1].bottom - E[l].bottom,
          fe = { actNum: ae, fromIndex: l, toIndex: l, draggedSentId: _, cardTops: E.map((X) => X.top), deltaY: 0 };
        ((se.current = fe),
          te(fe),
          (document.body.style.cursor = "grabbing"),
          (document.body.style.userSelect = "none"));
        const he = (X) => {
            const J = X.clientY - k,
              I = Math.max(O - 15, Math.min(oe + 15, J)),
              ne = E[l].mid + I;
            let K = 0;
            for (; K < N.length && ne > N[K]; ) K++;
            ((K = Math.max(0, Math.min(B - 1, K))),
              se.current && ((se.current = { ...se.current, toIndex: K, deltaY: I }), te({ ...se.current })));
          },
          L = (X) => {
            try {
              W.releasePointerCapture(X.pointerId);
            } catch {}
            ((document.body.style.cursor = ""),
              (document.body.style.userSelect = ""),
              window.removeEventListener("pointermove", he),
              window.removeEventListener("pointerup", L),
              window.removeEventListener("pointercancel", L));
            const J = se.current;
            if (((se.current = null), te(null), J && J.actNum === ae && J.fromIndex !== J.toIndex)) {
              const { fromIndex: I, toIndex: ne, draggedSentId: K } = J;
              (h((le) => {
                const z = le.filter((Q) => (Q.act || 1) === ae),
                  me = z.findIndex((Q) => Q.id === K),
                  H = me !== -1 ? me : I;
                if (H < 0 || H >= z.length || ne < 0 || ne >= z.length || H === ne) return le;
                const [$e] = z.splice(H, 1);
                z.splice(ne, 0, $e);
                let Z = 0;
                const je = le.map((Q) => ((typeof Q.act == "number" ? Q.act : 1) === ae ? z[Z++] : Q));
                return (S(je.map((Q) => Q.text).join(" ")), je);
              }),
                c());
            }
          };
        (window.addEventListener("pointermove", he, { passive: !0 }),
          window.addEventListener("pointerup", L),
          window.addEventListener("pointercancel", L));
      };
    return e.jsx("div", {
      className: "space-y-2.5 overflow-y-auto custom-scrollbar pr-1 flex-1 min-h-0 select-none",
      children: ue.map((j) => {
        const ae = V !== null && V.actNum === j.act;
        return e.jsxs(
          "div",
          {
            className:
              "rounded-xl border border-[#28282c] bg-[#161619]/60 p-2.5 space-y-2 transition-colors overflow-hidden",
            children: [
              e.jsxs("div", {
                className: "flex items-center justify-between pb-1 px-0.5 border-b border-[#28282c]/60",
                children: [
                  e.jsx("span", {
                    className: `catcut-meta font-bold ${j.act === 0 ? "text-amber-400 flex items-center gap-1.5" : "text-slate-300"}`,
                    children: j.act === 0 ? "Act 0 — Climax Hook (30.0s)" : `Act ${j.act}`,
                  }),
                  !M &&
                    ge &&
                    e.jsxs("button", {
                      type: "button",
                      onClick: () => P(j.act),
                      className:
                        "catcut-micro px-2 py-0.5 rounded-lg bg-[#1b1b1e] hover:bg-[#252529] border border-[#28282c] hover:border-slate-500 text-slate-400 hover:text-slate-200 flex items-center gap-1 transition-colors cursor-pointer",
                      title: `Add dialogue quote from footage for Act ${j.act}`,
                      children: [
                        e.jsx(Js, { className: "w-3 h-3 text-slate-400" }),
                        e.jsx("span", { children: "Add Quote" }),
                      ],
                    }),
                ],
              }),
              e.jsx("div", {
                ref: (l) => {
                  ce.current[j.act] = l;
                },
                className: "space-y-1.5",
                children: j.items.map(({ sent: l }, _) => {
                  const W = ae && V.draggedSentId === l.id;
                  let $ = 0,
                    F = _,
                    E = !1;
                  if (ae)
                    if (_ === V.fromIndex) (($ = V.deltaY), (F = V.toIndex), (E = !1));
                    else {
                      E = !0;
                      const { fromIndex: N, toIndex: k, cardTops: O } = V;
                      N !== k &&
                        (N < k && _ > N && _ <= k
                          ? (($ = O[_ - 1] - O[_]), (F = _ - 1))
                          : k < N && _ >= k && _ < N && (($ = O[_ + 1] - O[_]), (F = _ + 1)));
                    }
                  const B = j.startIndex + F;
                  return e.jsxs(
                    "div",
                    {
                      style: {
                        transform: $ !== 0 ? `translateY(${$}px)` : void 0,
                        transition: E ? "transform 200ms cubic-bezier(0.2, 0, 0, 1)" : "none",
                      },
                      className: `p-2 rounded-xl space-y-1 border relative select-none ${W ? "z-30 bg-[#25252a] border-slate-500 shadow-2xl" : M ? "z-0 bg-[#1e1e22]/50 border-[#26262a]" : "z-0 bg-[#222226] border-[#28282c] hover:border-slate-500"}`,
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center justify-between gap-1",
                          children: [
                            e.jsxs("div", {
                              className: "flex items-center gap-1.5 min-w-0",
                              children: [
                                !M &&
                                  e.jsx("div", {
                                    onPointerDown: (N) => be(N, j.act, _, l.id),
                                    className:
                                      "w-8 h-8 -ml-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#2c2c32] active:bg-[#383840] transition-colors shrink-0 flex items-center justify-center cursor-grab active:cursor-grabbing select-none touch-none",
                                    children: e.jsx(Cn, { className: "w-4 h-4 pointer-events-none" }),
                                  }),
                                e.jsx("span", {
                                  className: `catcut-micro font-medium px-1.5 py-0.5 rounded border shrink-0 ${j.act === 0 ? "text-amber-400 bg-amber-950/40 border-amber-800/60 font-semibold" : "text-slate-400 bg-[#1b1b1e] border-[#28282c]"}`,
                                  children: j.act === 0 ? `#0.${_ + 1}` : `#${B + 1}`,
                                }),
                                e.jsx("span", {
                                  className: `catcut-micro font-medium px-1.5 py-0.5 rounded border shrink-0 ${j.act === 0 ? "text-amber-300 bg-amber-950/40 border-amber-800/50" : "text-cyan-300 bg-cyan-950/40 border-cyan-800/50"}`,
                                  children: j.act === 0 ? "Act 0" : `Act ${typeof l.act == "number" ? l.act : j.act}`,
                                }),
                                j.act === 0 &&
                                  (() => {
                                    const N = [3.4, 4.1, 5, 3.3, 3.8, 3.4, 6.6],
                                      k =
                                        typeof l.duration == "number" && l.duration > 0
                                          ? l.duration
                                          : typeof l.endSec == "number" &&
                                              typeof l.startSec == "number" &&
                                              l.endSec > l.startSec
                                            ? l.endSec - l.startSec
                                            : N[_ % N.length] || 3.5;
                                    return e.jsxs("span", {
                                      className:
                                        "catcut-micro font-mono font-medium text-amber-300 bg-[#1b1b1e] px-1.5 py-0.5 rounded border border-amber-800/40 shrink-0 flex items-center gap-1",
                                      children: ["⏱️ ", k.toFixed(1), "s"],
                                    });
                                  })(),
                                j.act !== 0 &&
                                  l.audioSource !== "ORIGINAL_VOICE" &&
                                  (() => {
                                    const N = (l.text || "").trim().split(/\s+/).filter(Boolean).length,
                                      k = N > 0 ? Math.max(3, parseFloat((N / 2.5).toFixed(1))) : 5,
                                      O = typeof l.duration == "number" && l.duration > k * 0.7 ? l.duration : k;
                                    return e.jsxs("span", {
                                      className:
                                        "catcut-micro font-medium text-cyan-300 bg-cyan-950/60 px-1.5 py-0.5 rounded border border-cyan-800/40 shrink-0 flex items-center gap-1",
                                      title: "Estimated voiceover duration",
                                      children: ["🎙️ ", O.toFixed(1), "s"],
                                    });
                                  })(),
                                A !== "discovery_process" && typeof l.pauseAfterSec == "number" && l.pauseAfterSec > 0
                                  ? e.jsxs("span", {
                                      className:
                                        "catcut-micro font-medium text-emerald-400 bg-emerald-950/40 px-1.5 py-0.5 rounded border border-emerald-800/50 shrink-0 flex items-center gap-1",
                                      title: "Pause",
                                      children: ["🎵 Pause ", l.pauseAfterSec.toFixed(1), "s"],
                                    })
                                  : null,
                                l.audioSource === "ORIGINAL_VOICE" &&
                                  e.jsxs("button", {
                                    type: "button",
                                    disabled: M,
                                    onClick: () => {
                                      (h((N) => N.map((k) => (k.id === l.id ? { ...k, audioSource: "AI_VOICE" } : k))),
                                        c());
                                    },
                                    className:
                                      "catcut-micro font-medium text-slate-400 hover:text-slate-200 bg-[#1b1b1e] hover:bg-[#252529] px-1.5 py-0.5 rounded border border-[#28282c] shrink-0 flex items-center gap-1 transition-colors cursor-pointer",
                                    title: "Click to switch to AI Voice",
                                    children: [
                                      e.jsx(qa, { className: "w-3 h-3 text-slate-400 shrink-0" }),
                                      " Original Audio",
                                      typeof l.startSec == "number" && l.startSec > 0
                                        ? ` [${Math.floor(l.startSec / 60)
                                            .toString()
                                            .padStart(2, "0")}:${Math.floor(l.startSec % 60)
                                            .toString()
                                            .padStart(2, "0")}]`
                                        : "",
                                    ],
                                  }),
                                l.audioSource === "AI_VOICE" &&
                                  e.jsxs("button", {
                                    type: "button",
                                    disabled: M,
                                    onClick: () => {
                                      (h((N) =>
                                        N.map((k) => (k.id === l.id ? { ...k, audioSource: "ORIGINAL_VOICE" } : k)),
                                      ),
                                        c());
                                    },
                                    className:
                                      "catcut-micro font-medium text-slate-400 hover:text-slate-200 bg-[#1b1b1e] hover:bg-[#252529] px-1.5 py-0.5 rounded border border-[#28282c] shrink-0 flex items-center gap-1 transition-colors cursor-pointer",
                                    title: "Click to switch to Original Audio",
                                    children: [
                                      e.jsx(Mn, { className: "w-3 h-3 text-slate-400 shrink-0" }),
                                      " AI Voice",
                                    ],
                                  }),
                              ],
                            }),
                            e.jsxs("div", {
                              className: "flex items-center gap-1 shrink-0",
                              children: [
                                d.length > 0 &&
                                  typeof l.startSec == "number" &&
                                  (() => {
                                    const N = (l.text || "").trim().split(/\s+/).filter(Boolean).length,
                                      k = N > 0 ? Math.max(3, parseFloat((N / 2.5).toFixed(1))) : 5,
                                      O = typeof l.duration == "number" && l.duration > k * 0.7 ? l.duration : k;
                                    return e.jsx("button", {
                                      type: "button",
                                      onClick: () => T({ ...l, duration: O }),
                                      className:
                                        "p-1 bg-[#1b1b1e] hover:bg-[#28282c] text-slate-400 hover:text-slate-200 border border-[#28282c] rounded-lg catcut-micro transition-colors cursor-pointer shrink-0 flex items-center justify-center",
                                      title: "Preview & trim footage clip",
                                      children: e.jsx(Ze, { className: "w-3 h-3 text-slate-400" }),
                                    });
                                  })(),
                                !M &&
                                  e.jsx("button", {
                                    type: "button",
                                    onClick: () => C(l),
                                    className:
                                      "p-1 bg-[#1b1b1e] hover:bg-cyan-500/20 text-slate-400 hover:text-cyan-300 border border-[#28282c] hover:border-cyan-800/60 rounded-lg catcut-micro transition-colors cursor-pointer shrink-0 flex items-center justify-center",
                                    title:
                                      l.audioSource === "ORIGINAL_VOICE"
                                        ? `Swap original voice quote (Act ${l.act || "?"})`
                                        : y === "vi"
                                          ? `Đổi biến thể lời dẫn AI Voice (Act ${l.act || "?"})`
                                          : `Swap AI Voice Bridge (Act ${l.act || "?"})`,
                                    children: e.jsx(ye, { className: "w-3 h-3 text-slate-400 hover:text-cyan-300" }),
                                  }),
                                !M &&
                                  e.jsx("button", {
                                    type: "button",
                                    onClick: () => {
                                      (h((N) => {
                                        const k = N.filter((O) => O.id !== l.id);
                                        return (S(k.map((O) => O.text).join(" ")), k);
                                      }),
                                        c());
                                    },
                                    className:
                                      "p-1 bg-[#1b1b1e] hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-[#28282c] rounded-lg catcut-micro transition-colors cursor-pointer shrink-0",
                                    title: "Delete sentence",
                                    children: e.jsx(kt, { className: "w-3 h-3 text-slate-400 hover:text-rose-300" }),
                                  }),
                              ],
                            }),
                          ],
                        }),
                        j.act === 0
                          ? e.jsx("input", {
                              type: "text",
                              draggable: !1,
                              onDragStart: (N) => N.stopPropagation(),
                              disabled: M,
                              value: l.sceneDescription || l.groundedAction || l.text || "",
                              onChange: (N) => {
                                const k = N.target.value;
                                h((O) =>
                                  O.map((oe) =>
                                    oe.id === l.id ? { ...oe, sceneDescription: k, groundedAction: k, text: k } : oe,
                                  ),
                                );
                              },
                              placeholder: "Hook shot machinery and process action description...",
                              className: `w-full border rounded-lg px-2 py-1 catcut-meta outline-none transition-colors ${M ? "bg-transparent border-transparent text-slate-400 cursor-not-allowed" : "bg-[#1b1b1e] border-[#28282c] focus:border-amber-600/60 text-amber-200 placeholder-slate-500"}`,
                            })
                          : e.jsx("input", {
                              type: "text",
                              draggable: !1,
                              onDragStart: (N) => N.stopPropagation(),
                              disabled: M,
                              value: l.text,
                              onChange: (N) => u(l.id, N.target.value),
                              placeholder: "Narration script text...",
                              className: `w-full border rounded-lg px-2 py-1 catcut-meta outline-none transition-colors ${M ? "bg-transparent border-transparent text-slate-300 cursor-not-allowed" : "bg-[#1b1b1e] border-[#28282c] focus:border-slate-500 text-slate-200"}`,
                            }),
                        A === "discovery_process" &&
                          j.act !== 0 &&
                          !(j.act === 7 && _ === j.items.length - 1) &&
                          e.jsxs("div", {
                            className:
                              "mt-2 p-2.5 rounded-xl border border-emerald-900/40 bg-[#161619]/95 space-y-1.5 transition-colors",
                            children: [
                              e.jsxs("div", {
                                className: "flex items-center justify-between gap-1",
                                children: [
                                  e.jsxs("div", {
                                    className: "flex items-center gap-1.5 min-w-0",
                                    children: [
                                      e.jsx("span", {
                                        className:
                                          "catcut-micro font-semibold text-emerald-400 bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-800/60 shrink-0",
                                        children: _ === j.items.length - 1 ? `Act ${j.act} Transition` : "ASMR Break",
                                      }),
                                      e.jsxs("span", {
                                        className:
                                          "catcut-micro font-medium text-emerald-300 bg-[#1b1b1e] px-1.5 py-0.5 rounded border border-emerald-800/40 shrink-0 flex items-center gap-1",
                                        children: [
                                          "🎵 ",
                                          (() => {
                                            if (_ === j.items.length - 1) {
                                              const k = [34.5, 38, 31.5, 36.5, 39, 33.5],
                                                O = k[(j.act - 1) % k.length] || 34.5;
                                              return typeof l.pauseAfterSec == "number" && l.pauseAfterSec >= 30
                                                ? l.pauseAfterSec.toFixed(1)
                                                : O.toFixed(1);
                                            }
                                            return typeof l.pauseAfterSec == "number" && l.pauseAfterSec >= 14
                                              ? l.pauseAfterSec.toFixed(1)
                                              : "16.5";
                                          })(),
                                          "s",
                                        ],
                                      }),
                                    ],
                                  }),
                                  e.jsxs("div", {
                                    className: "flex items-center gap-1 shrink-0",
                                    children: [
                                      d.length > 0 &&
                                        typeof l.startSec == "number" &&
                                        e.jsx("button", {
                                          type: "button",
                                          onClick: () => {
                                            const N = (l.text || "").trim().split(/\s+/).filter(Boolean).length,
                                              k =
                                                typeof l.duration == "number" && l.duration > 0
                                                  ? l.duration
                                                  : Math.max(2, parseFloat((N / 2.6).toFixed(1))),
                                              O = _ === j.items.length - 1,
                                              oe = [34.5, 38, 31.5, 36.5, 39, 33.5],
                                              fe = O ? oe[(j.act - 1) % oe.length] || 34.5 : 14.5,
                                              he =
                                                typeof l.pauseAfterSec == "number" && l.pauseAfterSec >= 10
                                                  ? l.pauseAfterSec
                                                  : fe,
                                              L = parseFloat(((l.startSec || 0) + k).toFixed(3));
                                            T({
                                              ...l,
                                              id: `${l.id}_asmr`,
                                              text: l.sceneDescription || `Act ${j.act} ASMR Swell`,
                                              startSec: L,
                                              duration: he,
                                              pauseAfterSec: he,
                                            });
                                          },
                                          className:
                                            "p-1 bg-[#1b1b1e] hover:bg-[#28282c] text-emerald-400 hover:text-emerald-300 border border-[#28282c] rounded-lg catcut-micro transition-colors cursor-pointer shrink-0 flex items-center justify-center",
                                          title: "Preview ASMR transition clip",
                                          children: e.jsx(Ze, { className: "w-3 h-3 text-emerald-400" }),
                                        }),
                                      !M &&
                                        e.jsx("button", {
                                          type: "button",
                                          onClick: () => C(l),
                                          className:
                                            "p-1 bg-[#1b1b1e] hover:bg-emerald-500/20 text-slate-400 hover:text-emerald-300 border border-[#28282c] hover:border-emerald-800/60 rounded-lg catcut-micro transition-colors cursor-pointer shrink-0 flex items-center justify-center",
                                          title: "Swap ASMR transition scene",
                                          children: e.jsx(ye, {
                                            className: "w-3 h-3 text-slate-400 hover:text-emerald-300",
                                          }),
                                        }),
                                    ],
                                  }),
                                ],
                              }),
                              e.jsx("input", {
                                type: "text",
                                draggable: !1,
                                onDragStart: (N) => N.stopPropagation(),
                                disabled: M,
                                value: l.groundedAction || l.sceneDescription || "",
                                onChange: (N) => {
                                  const k = N.target.value;
                                  h((O) =>
                                    O.map((oe) =>
                                      oe.id === l.id ? { ...oe, sceneDescription: k, groundedAction: k } : oe,
                                    ),
                                  );
                                },
                                placeholder: `Stage transition machinery sound swell & ambient footage for Act ${j.act}...`,
                                className: `w-full border rounded-lg px-2 py-1 catcut-meta outline-none transition-colors ${M ? "bg-transparent border-transparent text-slate-400 cursor-not-allowed" : "bg-[#1b1b1e] border-[#28282c] focus:border-emerald-600/60 text-emerald-200 placeholder-slate-500"}`,
                              }),
                            ],
                          }),
                      ],
                    },
                    l.id,
                  );
                }),
              }),
            ],
          },
          `act-group-${j.act}`,
        );
      }),
    });
  },
  bs = ({ label: r, value: h, options: S, onChange: M }) => {
    const [d, y] = i.useState(!1),
      b = i.useRef(null),
      A = i.useRef(null),
      [T, P] = i.useState({ top: 0, left: 0, width: 140, maxHeight: 220 }),
      C = S.find((u) => u.value === h) || S[0];
    return (
      i.useEffect(() => {
        const u = () => {
          if (b.current && d) {
            const c = b.current.getBoundingClientRect(),
              V = c.bottom + 4,
              te = Math.max(100, window.innerHeight - V - 12),
              se = Math.min(220, te);
            P({
              top: V,
              left: Math.max(8, Math.min(c.left, window.innerWidth - Math.max(140, c.width) - 8)),
              width: Math.max(140, c.width),
              maxHeight: se,
            });
          }
        };
        return (
          d && (u(), window.addEventListener("resize", u), window.addEventListener("scroll", u, !0)),
          () => {
            (window.removeEventListener("resize", u), window.removeEventListener("scroll", u, !0));
          }
        );
      }, [d]),
      i.useEffect(() => {
        if (!d) return;
        const u = (c) => {
          const V = c.target;
          b.current && !b.current.contains(V) && A.current && !A.current.contains(V) && y(!1);
        };
        return (
          document.addEventListener("mousedown", u),
          () => {
            document.removeEventListener("mousedown", u);
          }
        );
      }, [d]),
      e.jsxs("div", {
        className: "flex flex-col min-w-0",
        children: [
          r
            ? e.jsx("label", { className: "catcut-micro text-slate-400 block mb-1 font-medium truncate", children: r })
            : null,
          e.jsxs("button", {
            ref: b,
            type: "button",
            onClick: () => y(!d),
            className:
              "w-full bg-[#222226] border border-[#28282c] hover:border-slate-500 rounded-lg px-2.5 py-1.5 catcut-meta text-slate-400 flex items-center justify-between cursor-pointer transition-all text-left truncate",
            children: [
              e.jsx("span", { className: "truncate text-slate-400", children: (C == null ? void 0 : C.label) || h }),
              e.jsx(as, {
                className: `w-3.5 h-3.5 text-slate-400 transition-transform shrink-0 ml-1 ${d ? "rotate-180" : ""}`,
              }),
            ],
          }),
          d &&
            He.createPortal(
              e.jsx("div", {
                ref: A,
                "data-recap-dropdown-portal": !0,
                style: {
                  position: "fixed",
                  top: `${T.top}px`,
                  left: `${T.left}px`,
                  width: `${T.width}px`,
                  maxHeight: `${T.maxHeight}px`,
                  zIndex: 9999999,
                },
                className:
                  "bg-[#222226] border border-[#28282c] rounded-lg shadow-2xl shadow-black/80 overflow-y-auto custom-scrollbar animate-in fade-in slide-in-from-top-1 py-1",
                onClick: (u) => u.stopPropagation(),
                children: S.map((u) => {
                  const c = u.value === h;
                  return e.jsxs(
                    "div",
                    {
                      onClick: () => {
                        (M(u.value), y(!1));
                      },
                      className:
                        "flex items-center justify-between gap-2 px-2.5 py-1.5 cursor-pointer transition-colors text-slate-300 hover:text-white hover:bg-white/5",
                      children: [
                        e.jsx("span", { className: "catcut-meta truncate block", children: u.label }),
                        c && e.jsx(ze, { className: "w-3.5 h-3.5 text-[#00c8ff] shrink-0 stroke-[2.5]" }),
                      ],
                    },
                    u.value,
                  );
                }),
              }),
              document.body,
            ),
        ],
      })
    );
  },
  Bn = [
    { value: "auto", label: "Auto" },
    { value: "discovery_precut", label: "Discovery Pre-cut" },
    { value: "treasure_hunt", label: "Storage Wars & Antiques" },
    { value: "cops_bodycam", label: "Cops & Bodycam" },
    { value: "movie_recap", label: "Movie & Fiction" },
    { value: "universal_recap", label: "Universal Recap" },
  ],
  On = [
    { value: "en-US", label: "United States" },
    { value: "en-GB", label: "United Kingdom" },
    { value: "fr", label: "France" },
    { value: "de", label: "Germany" },
    { value: "ja", label: "Japan" },
    { value: "ko", label: "South Korea" },
    { value: "pt-BR", label: "Brazil" },
    { value: "vi", label: "Vietnamese" },
  ],
  zn = [
    { value: "auto", label: "Auto" },
    { value: "dramatic", label: "Dramatic & Cinematic" },
    { value: "humorous_sarcastic", label: "Humorous & Sarcastic" },
    { value: "standard", label: "Standard / Balanced" },
    { value: "viral", label: "Viral Hook" },
  ],
  Hn = [
    { value: "auto", label: "Auto" },
    { value: "action", label: "Action & Martial Arts" },
    { value: "comedy", label: "Comedy & Rom-Com" },
    { value: "drama", label: "Drama & Family" },
    { value: "crime_mystery", label: "Crime & Mystery" },
    { value: "historical", label: "Historical & War" },
    { value: "horror", label: "Horror & Supernatural" },
  ];
function Gn(r, h = !1) {
  switch ((r || "en").toLowerCase().split("-")[0].split("_")[0]) {
    case "vi":
      return { baseWps: h ? 3.65 : 3.3, avgWordsPerSentence: 11.5 };
    case "fr":
    case "es":
    case "pt":
    case "it":
      return { baseWps: h ? 2.65 : 2.45, avgWordsPerSentence: 14 };
    case "de":
      return { baseWps: h ? 2.25 : 2.05, avgWordsPerSentence: 12.5 };
    case "ja":
    case "ko":
      return { baseWps: h ? 2.2 : 2, avgWordsPerSentence: 12 };
    case "en":
    default:
      return { baseWps: h ? 2.45 : 2.25, avgWordsPerSentence: 13.5 };
  }
}
function Wn(r, h, S = 1, M = "en", d = "fast", y = 250) {
  const b = r.trim().split(/\s+/).filter(Boolean).length;
  if (b === 0) return { words: 0, estSeconds: 0, estFormatted: "0s" };
  const A = d === "fast",
    { baseWps: T } = Gn(M, A),
    P = T * Math.max(0.5, Math.min(2, S)),
    C = A ? 0.065 : d === "default" ? 0.25 : y / 1e3,
    u = Math.max(0, (h - 1) * C),
    c = b / P,
    V = Math.round(c + u),
    te = Math.floor(V / 60),
    se = V % 60,
    ce = te > 0 ? `${te}m ${se.toString().padStart(2, "0")}s` : `${se}s`;
  return { words: b, estSeconds: V, estFormatted: ce };
}
const Ha = [
    { code: "en-US", label: "United States" },
    { code: "en-GB", label: "United Kingdom" },
    { code: "fr", label: "France" },
    { code: "de", label: "Germany" },
    { code: "ja", label: "Japan" },
    { code: "ko", label: "South Korea" },
    { code: "pt-BR", label: "Brazil" },
    { code: "vi", label: "Vietnamese" },
  ],
  Vt = [
    {
      id: "vi-VN-HoaiMyNeural",
      label: "Hoài My",
      gender: "Female",
      lang: "Tiếng Việt",
      previewUrl: "/public/voice-previews/vi-VN-HoaiMyNeural.mp3",
    },
    {
      id: "vi-VN-NamMinhNeural",
      label: "Nam Minh",
      gender: "Male",
      lang: "Tiếng Việt",
      previewUrl: "/public/voice-previews/vi-VN-NamMinhNeural.mp3",
    },
    {
      id: "en-US-AndrewMultilingualNeural",
      label: "Andrew (US)",
      gender: "Male",
      lang: "United States",
      previewUrl: "/public/voice-previews/en-US-AndrewMultilingualNeural.mp3",
    },
    {
      id: "en-US-ChristopherNeural",
      label: "Christopher (US)",
      gender: "Male",
      lang: "United States",
      previewUrl: "/public/voice-previews/en-US-ChristopherNeural.mp3",
    },
    { id: "en-GB-SoniaNeural", label: "Sonia (UK)", gender: "Female", lang: "United Kingdom" },
    {
      id: "en-US-GuyNeural",
      label: "Guy",
      gender: "Male",
      lang: "English",
      previewUrl: "/public/voice-previews/en-US-GuyNeural.mp3",
    },
    {
      id: "en-US-JennyNeural",
      label: "Jenny",
      gender: "Female",
      lang: "English",
      previewUrl: "/public/voice-previews/en-US-JennyNeural.mp3",
    },
    {
      id: "en-US-AvaNeural",
      label: "Ava",
      gender: "Female",
      lang: "English",
      previewUrl: "/public/voice-previews/en-US-AvaNeural.mp3",
    },
    { id: "fr-FR-DeniseNeural", label: "Denise (FR)", gender: "Female", lang: "France" },
    { id: "de-DE-KatjaNeural", label: "Katja (DE)", gender: "Female", lang: "Germany" },
    { id: "ja-JP-NanamiNeural", label: "Nanami (JP)", gender: "Female", lang: "Japan" },
    { id: "ko-KR-SunHiNeural", label: "Sun-Hi (KR)", gender: "Female", lang: "South Korea" },
  ],
  Ut = [
    {
      id: "maichi",
      label: "Mai Chi",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Expressive, warm",
      previewUrl: "/voice-previews/zerotts-maichi.mp3",
    },
    {
      id: "baotrang",
      label: "Bảo Trang",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Northern, gentle",
      previewUrl: "/voice-previews/zerotts-baotrang.mp3",
    },
    {
      id: "kimoanh",
      label: "Kim Oanh",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Northern, clear",
      previewUrl: "/voice-previews/zerotts-kimoanh.mp3",
    },
    {
      id: "hamy",
      label: "Hà My",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Southern, sweet",
      previewUrl: "/voice-previews/zerotts-hamy.mp3",
    },
    {
      id: "quangminh",
      label: "Quang Minh",
      gender: "Male",
      lang: "Vietnamese",
      desc: "News anchor, dignified",
      previewUrl: "/voice-previews/zerotts-quangminh.mp3",
    },
    {
      id: "tiendat",
      label: "Tiến Đạt",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Deep, warm",
      previewUrl: "/voice-previews/zerotts-tiendat.mp3",
    },
    {
      id: "giahuy",
      label: "Gia Huy",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Youthful",
      previewUrl: "/voice-previews/zerotts-giahuy.mp3",
    },
    {
      id: "huuduc",
      label: "Hữu Đức",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Central, emotional",
      previewUrl: "/voice-previews/zerotts-huuduc.mp3",
    },
    {
      id: "idhdiPLznTTvIIzgxAue",
      label: "Ngọc Huyền (Review Phim)",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Northern, storytelling",
      previewUrl: "/voice-previews/zerotts-ngochuyen-review.mp3",
    },
  ],
  _t = [
    {
      id: "Minh Quân",
      label: "Minh Quân",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Northern, natural",
      previewUrl: "/voice-previews/vieneu-minhquan.mp3",
    },
    {
      id: "Trúc Ly",
      label: "Trúc Ly",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Northern, natural",
      previewUrl: "/voice-previews/vieneu-trucly.mp3",
    },
    {
      id: "Mai Anh",
      label: "Mai Anh",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Northern, news anchor",
      previewUrl: "/voice-previews/vieneu-maianh.mp3",
    },
    {
      id: "Minh Đức",
      label: "Minh Đức",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Northern, news anchor",
      previewUrl: "/voice-previews/vieneu-minhduc.mp3",
    },
    {
      id: "Đoan Trang",
      label: "Đoan Trang",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Northern, natural",
      previewUrl: "/voice-previews/vieneu-doantrang.mp3",
    },
    {
      id: "Ngọc Linh",
      label: "Ngọc Linh",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Northern, storytelling",
      previewUrl: "/voice-previews/vieneu-ngoclinh.mp3",
    },
    {
      id: "Quỳnh Anh",
      label: "Quỳnh Anh",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Northern, audiobook",
      previewUrl: "/voice-previews/vieneu-quynhanh.mp3",
    },
    {
      id: "Ngọc Huyền",
      label: "Ngọc Huyền",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Northern, gentle",
      previewUrl: "/voice-previews/vieneu-ngochuyen.mp3",
    },
    {
      id: "Phạm Tuyên",
      label: "Phạm Tuyên",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Northern, natural",
      previewUrl: "/voice-previews/vieneu-phamtuyen.mp3",
    },
    {
      id: "Xuân Vĩnh",
      label: "Xuân Vĩnh",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Northern, natural",
      previewUrl: "/voice-previews/vieneu-xuanvinh.mp3",
    },
    {
      id: "Thanh Bình",
      label: "Thanh Bình",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Northern, storytelling",
      previewUrl: "/voice-previews/vieneu-thanhbinh.mp3",
    },
    {
      id: "Mạnh Dũng",
      label: "Mạnh Dũng",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Northern, natural",
      previewUrl: "/voice-previews/vieneu-manhdung.mp3",
    },
    {
      id: "Anh Khôi",
      label: "Anh Khôi",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Northern, storytelling",
      previewUrl: "/voice-previews/vieneu-anhkhoi.mp3",
    },
    {
      id: "Thái Sơn",
      label: "Thái Sơn",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Southern, storytelling",
      previewUrl: "/voice-previews/vieneu-thaison.mp3",
    },
    {
      id: "Thục Đoan",
      label: "Thục Đoan",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Southern, storytelling",
      previewUrl: "/voice-previews/vieneu-thucdoan.mp3",
    },
    {
      id: "Minh Triết",
      label: "Minh Triết",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Southern, news anchor",
      previewUrl: "/voice-previews/vieneu-minhtriet.mp3",
    },
    {
      id: "Thùy Dung",
      label: "Thùy Dung",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Southern, news anchor",
      previewUrl: "/voice-previews/vieneu-thuydung.mp3",
    },
    {
      id: "Mỹ Duyên",
      label: "Mỹ Duyên",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Southern, audiobook",
      previewUrl: "/voice-previews/vieneu-myduyen.mp3",
    },
    {
      id: "Đức Trí",
      label: "Đức Trí",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Southern, audiobook",
      previewUrl: "/voice-previews/vieneu-ductri.mp3",
    },
    {
      id: "Kim Thanh",
      label: "Kim Thanh",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Southern, audiobook",
      previewUrl: "/voice-previews/vieneu-kimthanh.mp3",
    },
    {
      id: "Adam",
      label: "Adam",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Southern, natural",
      previewUrl: "/voice-previews/vieneu-adam.mp3",
    },
    {
      id: "Quang Sơn",
      label: "Quang Sơn",
      gender: "Male",
      lang: "Vietnamese",
      desc: "Central, natural",
      previewUrl: "/voice-previews/vieneu-quangson.mp3",
    },
    {
      id: "Ngọc Trân",
      label: "Ngọc Trân",
      gender: "Female",
      lang: "Vietnamese",
      desc: "Central, natural",
      previewUrl: "/voice-previews/vieneu-ngoctran.mp3",
    },
  ],
  Lt = [
    {
      id: "Adam_Dark",
      label: "Adam Dark",
      gender: "Male",
      lang: "English (US)",
      desc: "Deep, authoritative documentary",
      previewUrl: "/voice-previews/audio8-adam-dark.mp3",
    },
    {
      id: "Adam_Cinematic",
      label: "Adam Cinematic",
      gender: "Male",
      lang: "English (US)",
      desc: "Dramatic, cinematic pacing",
      previewUrl: "/voice-previews/audio8-adam-cinematic.mp3",
    },
    {
      id: "Adam_Crisp",
      label: "Adam Crisp",
      gender: "Male",
      lang: "English (US)",
      desc: "Punchy, industrial explanation",
      previewUrl: "/voice-previews/audio8-adam-crisp.mp3",
    },
  ],
  Kn = ({ recap: r }) => {
    const {
        timelineVideos: h,
        totalSourceDuration: S,
        formattedSourceDuration: M,
        isRecapTimeline: d = !1,
        handleClearAndCreateNew: y,
        targetDuration: b,
        setTargetDuration: A,
        customDuration: T,
        setCustomDuration: P,
        cuttingPace: C,
        setCuttingPace: u,
        adaptiveMaxDuration: c,
        setAdaptiveMaxDuration: V,
        customPacingType: te,
        setCustomPacingType: se,
        customPaceDuration: ce,
        setCustomPaceDuration: ue,
        customMinDuration: ge,
        setCustomMinDuration: be,
        customMaxDuration: j,
        setCustomMaxDuration: ae,
        sequentialStoryline: l,
        setSequentialStoryline: _,
        storylineHookMode: W,
        setStorylineHookMode: $,
        autoKenBurns: F,
        setAutoKenBurns: E,
        scriptMode: B,
        setScriptMode: N,
        userPrompt: k = "",
        seoMetadata: O,
        setSeoMetadata: oe,
        setUserPrompt: fe,
        isSetupConfirmed: he = !1,
        setIsSetupConfirmed: L,
        masterScript: X,
        setMasterScript: J,
        scriptLanguage: I,
        setScriptLanguage: ne,
        aiTone: K,
        setAiTone: le,
        nicheMode: z,
        setNicheMode: me,
        forcedNiche: H,
        setForcedNiche: $e,
        movieGenre: Z = "auto",
        setMovieGenre: je,
        speechPacing: Q,
        setSpeechPacing: we,
        customGapMs: n,
        setCustomGapMs: w,
        isGeneratingScript: D,
        isTranslatingScript: ee,
        handleGenerateScript: x,
        handleTranslateScript: Y,
        handleAutoTrimScript: ve,
        handleResetScript: ke,
        safeScenePool: Se = [],
        recapSentences: de,
        setRecapSentences: Ee,
        rematchSentence: ft,
        isRematchingSentenceId: mt,
        updateSentenceText: St,
        hasGeneratedRecap: Gt,
        availableDialogues: Re = [],
        swapOriginalVoiceSentence: vs,
        voiceEnabled: ys,
        setVoiceEnabled: js,
        voiceEngine: re,
        setVoiceEngine: Ye,
        voiceName: q,
        setVoiceName: o,
        voiceSpeed: f,
        setVoiceSpeed: G,
        voicePitch: U,
        setVoicePitch: Ae,
        aspectRatio: Ce,
        setAspectRatio: et,
        autoCaptions: Qe,
        setAutoCaptions: Me,
        isExpanded: Pe,
        setIsExpanded: Xe,
        isGenerating: Ne,
        progress: tt,
        statusStep: Ve,
        statusText: st,
        error: gt,
        handleGenerateRecap: vt,
        openVoiceSettings: Zs,
        handleDeepRescan: ws,
        isDeepRescanning: Je = !1,
        clearAllRecapHistory: ea,
        isScriptConfirmed: De,
        setIsScriptConfirmed: ta,
        isRecapLocked: yt,
        setIsRecapLocked: Xa,
        handleNewRecap: Ja,
        audioSourceMode: Fe,
        setAudioSourceMode: Wt,
        previewAudioUrl: xt,
        setPreviewAudioUrl: Ns,
        previewAudioDuration: Ct,
        setPreviewAudioDuration: ks,
        setPreviewAlignedSentences: Ss,
        isPreviewGenerating: ht,
        handlePreviewAudio: rs,
        customAudioUrl: Kt,
        customAudioName: sa,
        customAudioDuration: Cs,
        isUploadingCustomAudio: qn,
        handleUploadCustomAudio: Za,
        handleClearCustomAudio: Yn,
        vieneuCloneAudioUrl: Ue,
        setVieneuCloneAudioUrl: at,
        vieneuCloneAudioName: aa,
        setVieneuCloneAudioName: nt,
        recapHistoryList: Mt = [],
        loadRecapHistory: na,
        restoreRecapHistory: ra,
        deleteRecapHistory: ia,
        isLoadingRecapHistory: ca = !1,
      } = r,
      xe = i.useRef(null),
      [At, Tt] = i.useState(!1),
      [rt, qt] = i.useState(0);
    i.useEffect(() => {
      xe.current && (xe.current.pause(), (xe.current.currentTime = 0), qt(0), Tt(!1), xe.current.load());
    }, [xt, Kt]);
    const Ms = i.useRef(null),
      en = i.useRef(null),
      [Qn, As] = i.useState(!1),
      [_e, oa] = i.useState([]),
      [la, da] = i.useState(!1),
      [tn, is] = i.useState(!1),
      [sn, Ts] = i.useState("explore"),
      [$s, ua] = i.useState(""),
      [Ge, Yt] = i.useState(!1),
      $t = i.useRef(null),
      ma = i.useRef(null),
      [cs, an] = i.useState({ top: 0, left: 0, width: 180, maxHeight: 260 }),
      [Qt, Ds] = i.useState("table"),
      [xa, nn] = i.useState(0),
      [it, ha] = i.useState(null),
      Xt = (t, s) => {
        s && (navigator.clipboard.writeText(s), ha(t), setTimeout(() => ha(null), 2e3));
      },
      [Fs, pa] = i.useState(null),
      [Is, ba] = i.useState(null),
      [rn, Es] = i.useState(null),
      [fa, os] = i.useState(null),
      [ga, Rs] = i.useState(null),
      [Xn, Jn] = i.useState(!1),
      [cn, ls] = i.useState(!1),
      [on, ds] = i.useState(!1),
      [pe, Dt] = i.useState(null),
      [va, Ps] = i.useState(null),
      [Vs, Us] = i.useState(null),
      ln = (t, s) => {
        const v =
            typeof t.endSec == "number" && typeof t.startSec == "number" && t.endSec > t.startSec
              ? t.endSec
              : (t.startSec || 0) + (typeof t.endSec == "number" && t.endSec > 0 ? t.endSec : 2.5),
          a = parseFloat((v - (t.startSec || 0)).toFixed(3)),
          p = h[0],
          g = {
            id: `sent_quote_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
            text: t.text,
            matchedAssetId: (p == null ? void 0 : p.assetId) || (p == null ? void 0 : p.id) || "",
            startSec: t.startSec || 0,
            endSec: v,
            duration: a,
            speaker: t.speaker || "Speaker",
            act: s,
            audioSource: "ORIGINAL_VOICE",
            sceneDescription: `Original Dialogue (${t.speaker || "Speaker"})`,
          };
        (Ee((R) => {
          let ie = -1;
          for (let Le = R.length - 1; Le >= 0; Le--)
            if ((R[Le].act || 1) === s) {
              ie = Le;
              break;
            }
          const Te = [...R];
          return (ie !== -1 ? Te.splice(ie + 1, 0, g) : Te.push(g), J(Te.map((Le) => Le.text).join(" ")), Te);
        }),
          Ns(null),
          Ss([]),
          ks(0),
          Ps(null));
      },
      ya = (t, s, m, v, a) => {
        const p = parseFloat((m - s).toFixed(3));
        (Ee((g) =>
          g.map((ie) =>
            ie.id === t
              ? {
                  ...ie,
                  startSec: s,
                  endSec: m,
                  duration: p > 0 ? p : ie.duration || 2,
                  volume: typeof v == "number" ? v : ie.volume,
                  cuts: Array.isArray(a) && a.length > 0 ? a : ie.cuts,
                }
              : ie,
          ),
        ),
          Ns(null),
          Ss([]),
          ks(0));
      },
      [us, _s] = i.useState(!1),
      Ls = i.useRef(null);
    (i.useEffect(() => {
      z === "forced" && H === "treasure_hunt" && W !== "pure_linear" && $("pure_linear");
    }, [z, H, W, $]),
      i.useEffect(() => {
        function t(s) {
          Ls.current && !Ls.current.contains(s.target) && _s(!1);
        }
        if (us) return (document.addEventListener("mousedown", t), () => document.removeEventListener("mousedown", t));
      }, [us]));
    const Bs = (t) => {
        !t ||
          !Ee ||
          Ee((s) => {
            if (!s || s.length === 0) return s;
            const m = s
              .map((p) => p.text)
              .join(" ")
              .trim();
            if (t.trim() === m) return s;
            const v = s.some((p) => p.act !== void 0 || p.audioSource !== void 0);
            let a = [];
            return (
              v &&
              t.includes(`
`)
                ? (a = t
                    .split(/\n+/)
                    .map((p) => p.trim())
                    .filter(Boolean))
                : (a = t
                    .split(new RegExp("(?<=[.!?;\\n])\\s+"))
                    .map((p) => p.trim())
                    .filter(Boolean)),
              a.length === 0
                ? s
                : a.length === s.length
                  ? s.map((p, g) => ({ ...p, text: a[g] }))
                  : a.map((p, g) => {
                      if (s && s[g]) return { ...s[g], text: p };
                      const R = h.length > 0 ? h : [],
                        ie = R.length > 0 ? R[Math.min(R.length - 1, Math.floor((g / a.length) * R.length))] : void 0;
                      return {
                        id: `sent_custom_${Date.now()}_${g + 1}`,
                        text: p,
                        matchedAssetId: ie == null ? void 0 : ie.id,
                        startSec: 0,
                        sceneDescription: (ie == null ? void 0 : ie.name) || "Recap scene",
                      };
                    })
            );
          });
      },
      [ja, Os] = i.useState(String(T || 60));
    i.useEffect(() => {
      Os(String(T || 60));
    }, [T]);
    const dn = async (t) => {
        if (!(!ra || Fs)) {
          pa(t);
          try {
            await ra(t);
          } finally {
            pa(null);
          }
        }
      },
      un = async (t) => {
        if (!(!ia || Is)) {
          ba(t);
          try {
            (await ia(t), Es(null));
          } finally {
            ba(null);
          }
        }
      },
      zs = h.length > 0,
      [We, wa] = i.useState(null);
    i.useEffect(() => {
      fetch("/api/settings")
        .then((s) => s.json())
        .then((s) => {
          s != null && s.ttsSettings && wa(s.ttsSettings);
        })
        .catch(() => {});
      const t = (s) => {
        var m;
        (m = s == null ? void 0 : s.detail) != null && m.ttsSettings && wa(s.detail.ttsSettings);
      };
      return (
        window.addEventListener("tts-settings-updated", t),
        () => window.removeEventListener("tts-settings-updated", t)
      );
    }, []);
    const Hs = i.useMemo(
        () => [
          { id: "edge_tts", label: "Edge TTS" },
          { id: "vieneu", label: "VieNeu TTS (Offline)" },
          { id: "audio8", label: "Audio8 (Offline 44.1kHz)" },
        ],
        [],
      ),
      pt = i.useMemo(() => {
        const t = Hs.filter((s) =>
          We
            ? s.id === "edge_tts"
              ? We.edgeTtsEnabled !== !1
              : s.id === "zerotts"
                ? We.zeroTtsEnabled !== !1
                : s.id === "vieneu"
                  ? We.vieneuTtsEnabled !== !1
                  : s.id === "audio8"
                    ? We.audio8TtsEnabled !== !1
                    : !0
            : !0,
        );
        return (
          We != null &&
            We.providers &&
            Array.isArray(We.providers) &&
            We.providers.forEach((s) => {
              var m;
              if (s.enabled && (s.hasApiKey || s.savedApiKey || s.apiKey) && (m = s.name) != null && m.trim()) {
                const v = s.name.toLowerCase().includes("eleven"),
                  a = s.name.toLowerCase().includes("minimax");
                t.push({ id: v ? "elevenlabs" : a ? "minimax" : s.id, label: s.name });
              }
            }),
          t.length > 0 ? t : Hs
        );
      }, [We, Hs]);
    (i.useMemo(() => {
      const t = pt.filter((s) => s.id === "vieneu" || s.id === "elevenlabs" || s.id === "audio8");
      return t.length > 0 ? t : [{ id: "audio8", label: "Audio8 (Offline 44.1kHz)" }];
    }, [pt]),
      i.useEffect(() => {
        if (pt.length > 0 && !pt.some((t) => t.id === re)) {
          const t = pt[0].id;
          (Ye(t),
            t === "vieneu"
              ? o("Minh Quân")
              : t === "zerotts"
                ? o("maichi")
                : t === "edge_tts"
                  ? o(I === "vi" ? "vi-VN-HoaiMyNeural" : "en-US-AndrewMultilingualNeural")
                  : t === "audio8" && o("Adam_Dark"));
        }
      }, [pt, re, Ye, o, I]),
      i.useEffect(() => {
        re === "audio8"
          ? Lt.some((t) => t.id === q) || o("Adam_Dark")
          : re === "vieneu"
            ? _t.some((t) => t.id === q) || o("Minh Quân")
            : re === "zerotts"
              ? Ut.some((t) => t.id === q) || o("maichi")
              : re === "edge_tts" &&
                (Vt.some((t) => t.id === q) || o(I === "vi" ? "vi-VN-HoaiMyNeural" : "en-US-AndrewMultilingualNeural"));
      }, [re, q, o, I]));
    const [jt, Ft] = i.useState(() => (re === "audio8" ? Lt : re === "vieneu" ? _t : re === "zerotts" ? Ut : Vt)),
      [Na, wt] = i.useState(!1),
      [ka, Nt] = i.useState(null),
      Sa = i.useCallback((t) => {
        if (t === "audio8") {
          (Ft(Lt), Nt(null), wt(!1));
          return;
        }
        if (t === "vieneu") {
          (Ft(_t), Nt(null), wt(!1));
          return;
        }
        if (t === "zerotts") {
          (Ft(Ut), Nt(null), wt(!1));
          return;
        }
        if (t === "edge_tts") {
          (Ft(Vt), Nt(null), wt(!1));
          return;
        }
        (wt(!0),
          Nt(null),
          fetch(`/api/tts/voices?engine=${encodeURIComponent(t)}`)
            .then((s) => s.json())
            .then((s) => {
              (wt(!1),
                s != null && s.voices && Array.isArray(s.voices) && s.voices.length > 0
                  ? Ft(s.voices)
                  : (Ft([]), s != null && s.error && Nt(s.error)));
            })
            .catch(() => {
              (wt(!1), Nt("Failed to load voices"));
            }));
      }, []);
    i.useEffect(() => {
      Sa(re);
    }, [re, Sa]);
    const [Ke, It] = i.useState(!1),
      [ct, Et] = i.useState(!1),
      [ms, Ca] = i.useState(null),
      Jt = i.useRef(null),
      Rt = i.useRef(null),
      Pt = i.useRef(null),
      Ma = i.useRef(null),
      Aa = i.useRef(null),
      [xs, mn] = i.useState({ top: 0, left: 0, width: 180, maxHeight: 260 }),
      [hs, xn] = i.useState({ top: 0, left: 0, width: 180, maxHeight: 200 }),
      qe = i.useCallback(() => {
        (Jt.current && (Jt.current.pause(), (Jt.current.currentTime = 0), (Jt.current = null)), Ca(null));
      }, []),
      Ta = (t) => {
        if (ms === t) {
          qe();
          return;
        }
        qe();
        const s = _e.find((g) => g.id === t),
          m = s
            ? { previewUrl: s.previewUrl || s.sampleUrl }
            : jt.find((g) => g.id === t) ||
              Vt.find((g) => g.id === t) ||
              Ut.find((g) => g.id === t) ||
              _t.find((g) => g.id === t) ||
              Lt.find((g) => g.id === t),
          v = m ? m.previewUrl : `/voice-previews/${t}.mp3`;
        if (!v) return;
        const a = v.startsWith("http") ? v : `${v}?v=${Date.now()}`,
          p = new Audio(a);
        ((Jt.current = p),
          Ca(t),
          (p.onended = () => {
            qe();
          }),
          (p.onerror = (g) => {
            (console.warn("[togglePlayVoice] Audio load error:", g, a), qe());
          }),
          p.play().catch((g) => {
            (console.warn("[togglePlayVoice] Play failed:", g, a), qe());
          }));
      };
    (i.useEffect(() => {
      !Ke && !Ge && qe();
    }, [Ke, Ge, qe]),
      i.useEffect(() => {
        (It(!1), Et(!1), Yt(!1), qe());
      }, [Pe, qe]),
      i.useEffect(() => {
        const t = () => {
          if (Rt.current && Ke) {
            const s = Rt.current.getBoundingClientRect(),
              m = s.bottom + 4,
              v = Math.max(120, window.innerHeight - m - 12),
              a = Math.min(280, v);
            mn({
              top: m,
              left: Math.max(8, Math.min(s.left, window.innerWidth - Math.max(180, s.width) - 8)),
              width: Math.max(180, s.width),
              maxHeight: a,
            });
          }
        };
        return (
          Ke && (t(), window.addEventListener("resize", t), window.addEventListener("scroll", t, !0)),
          () => {
            (window.removeEventListener("resize", t), window.removeEventListener("scroll", t, !0));
          }
        );
      }, [Ke]),
      i.useEffect(() => {
        const t = () => {
          if (Pt.current && ct) {
            const s = Pt.current.getBoundingClientRect(),
              m = s.bottom + 4,
              v = Math.max(100, window.innerHeight - m - 12),
              a = Math.min(200, v);
            xn({
              top: m,
              left: Math.max(8, Math.min(s.left, window.innerWidth - Math.max(180, s.width) - 8)),
              width: Math.max(180, s.width),
              maxHeight: a,
            });
          }
        };
        return (
          ct && (t(), window.addEventListener("resize", t), window.addEventListener("scroll", t, !0)),
          () => {
            (window.removeEventListener("resize", t), window.removeEventListener("scroll", t, !0));
          }
        );
      }, [ct]),
      i.useEffect(() => {
        const t = () => {
          if ($t.current && Ge) {
            const s = $t.current.getBoundingClientRect(),
              m = s.bottom + 4,
              v = Math.max(100, window.innerHeight - m - 12),
              a = Math.min(260, v);
            an({
              top: m,
              left: Math.max(8, Math.min(s.left, window.innerWidth - Math.max(180, s.width) - 8)),
              width: Math.max(180, s.width),
              maxHeight: a,
            });
          }
        };
        return (
          Ge && (t(), window.addEventListener("resize", t), window.addEventListener("scroll", t, !0)),
          () => {
            (window.removeEventListener("resize", t), window.removeEventListener("scroll", t, !0));
          }
        );
      }, [Ge]),
      i.useEffect(() => {
        const t = (s) => {
          const m = s.composedPath ? s.composedPath() : [],
            v = s.target;
          if (Ke) {
            const a = Ma.current,
              p = a && (a.contains(v) || m.includes(a)),
              g = Rt.current && (Rt.current.contains(v) || m.includes(Rt.current));
            !p && !g && It(!1);
          }
          if (ct) {
            const a = Aa.current,
              p = a && (a.contains(v) || m.includes(a)),
              g = Pt.current && (Pt.current.contains(v) || m.includes(Pt.current));
            !p && !g && Et(!1);
          }
          if (Ge) {
            const a = ma.current,
              p = a && (a.contains(v) || m.includes(a)),
              g = $t.current && ($t.current.contains(v) || m.includes($t.current));
            !p && !g && Yt(!1);
          }
        };
        return (
          (Ke || ct || Ge) && document.addEventListener("mousedown", t),
          () => {
            document.removeEventListener("mousedown", t);
          }
        );
      }, [Ke, ct, Ge]));
    const Gs = i.useCallback(async () => {
      try {
        da(!0);
        const t = await fetch("/api/cloned-voices");
        if (t.ok) {
          const s = await t.json(),
            m = Array.isArray(s.voices) ? s.voices : [];
          if ((oa(m), m.length > 0)) {
            const v = q ? m.find((g) => g.name === q || g.id === q) : null,
              p = (Ue ? m.find((g) => g.sampleUrl === Ue) : null) || v;
            p
              ? (at(p.sampleUrl), nt(p.name), Fe === "clone" && o(p.name))
              : Ue || (at(m[0].sampleUrl), nt(m[0].name), Fe === "clone" && o(m[0].name));
          }
        }
      } catch (t) {
        console.warn("Failed to fetch cloned voices:", t);
      } finally {
        da(!1);
      }
    }, [Fe, q, Ue, at, nt, o]);
    i.useEffect(() => {
      Gs();
    }, [Gs]);
    const hn = async (t, s) => {
        if ((s.stopPropagation(), s.preventDefault(), !!confirm("Bạn có chắc chắn muốn xóa giọng clone này?")))
          try {
            if ((await fetch(`/api/cloned-voices/${t}`, { method: "DELETE" })).ok) {
              const v = _e.filter((a) => a.id !== t);
              (oa(v),
                v.length > 0
                  ? (at(v[0].sampleUrl), nt(v[0].name), o(v[0].name))
                  : (at(null), nt(null), o("Minh Quân")));
            }
          } catch (m) {
            console.error("Failed to delete cloned voice:", m);
          }
      },
      Ws = async (t, s = "audio.mp3") => {
        if (t)
          try {
            const v = await (await fetch(t)).blob(),
              a = URL.createObjectURL(v),
              p = document.createElement("a");
            ((p.href = a),
              (p.download = s),
              document.body.appendChild(p),
              p.click(),
              document.body.removeChild(p),
              URL.revokeObjectURL(a));
          } catch {
            const m = document.createElement("a");
            ((m.href = t),
              (m.download = s),
              (m.target = "_blank"),
              document.body.appendChild(m),
              m.click(),
              document.body.removeChild(m));
          }
      };
    i.useEffect(
      () => () => {
        qe();
      },
      [qe],
    );
    const $a = (t = !1) =>
        t && d
          ? e.jsxs("div", {
              className: "flex items-center justify-between gap-2 p-2 rounded-xl bg-[#222226] border border-[#28282c]",
              children: [
                e.jsxs("span", {
                  className: "flex items-center gap-1.5 catcut-meta text-slate-400 font-medium truncate",
                  children: [
                    e.jsx(zt, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                    e.jsxs("span", {
                      className: "text-slate-400",
                      children: [
                        "Recap Active ",
                        e.jsxs("span", {
                          className: "text-slate-400 font-normal",
                          children: ["(", h.length, " clips • ", M, ")"],
                        }),
                      ],
                    }),
                  ],
                }),
                e.jsx("button", {
                  type: "button",
                  onClick: y,
                  className:
                    "px-2.5 py-1 rounded-lg catcut-meta font-medium text-slate-300 hover:text-white bg-[#28282c] hover:bg-[#34343a] border border-[#38383e] transition-all cursor-pointer shrink-0 active:scale-95 shadow-sm",
                  title: "Clear timeline and return to editor to add new media",
                  children: "+ Create New",
                }),
              ],
            })
          : e.jsx("div", {
              className: "flex items-center gap-2 p-2 rounded-xl bg-[#222226] border border-[#28282c]",
              children: e.jsxs("div", {
                className: "flex items-center justify-between w-full catcut-meta",
                children: [
                  e.jsxs("span", {
                    className: "flex items-center gap-1.5 catcut-meta text-slate-400 font-medium truncate",
                    children: [
                      e.jsx(zt, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                      e.jsx("span", {
                        className: "text-slate-400",
                        children: d
                          ? e.jsxs(e.Fragment, {
                              children: [
                                "Recap Active ",
                                e.jsxs("span", {
                                  className: "text-slate-400 font-normal",
                                  children: ["(", h.length, " clips)"],
                                }),
                              ],
                            })
                          : e.jsxs(e.Fragment, {
                              children: [
                                e.jsx("strong", { className: "text-slate-200 font-semibold", children: h.length }),
                                " Video Timeline",
                              ],
                            }),
                      }),
                    ],
                  }),
                  zs &&
                    e.jsxs("span", {
                      className: "catcut-meta text-slate-400 font-medium flex items-center gap-1 shrink-0",
                      children: [
                        e.jsx(dt, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                        e.jsx("span", { children: M }),
                      ],
                    }),
                ],
              }),
            }),
      pn = () =>
        e.jsxs("div", {
          className: "space-y-1.5",
          children: [
            e.jsxs("div", {
              className: "flex items-center justify-between",
              children: [
                e.jsxs("h5", {
                  className: "catcut-heading-section text-slate-200 tracking-tight flex items-center gap-1.5",
                  children: [
                    e.jsx(dt, { className: "w-3.5 h-3.5 text-slate-300" }),
                    e.jsx("span", { children: "Target Duration" }),
                  ],
                }),
                b === "custom" &&
                  e.jsxs("div", {
                    className: "flex items-center gap-1",
                    children: [
                      e.jsx("input", {
                        type: "text",
                        inputMode: "numeric",
                        pattern: "[0-9]*",
                        value: ja,
                        onChange: (t) => {
                          const s = t.target.value.replace(/[^0-9]/g, "");
                          Os(s);
                          const m = parseInt(s, 10);
                          !isNaN(m) && m > 0 && P(m);
                        },
                        onBlur: () => {
                          const t = parseInt(ja, 10),
                            s = isNaN(t) ? 60 : Math.min(1800, Math.max(10, t));
                          (Os(String(s)), P(s));
                        },
                        onKeyDown: (t) => {
                          t.key === "Enter" && t.target.blur();
                        },
                        className:
                          "w-16 bg-[#1b1b1e] border border-[#28282c] focus:border-cyan-400 rounded px-1.5 py-0.5 catcut-meta text-white text-right outline-none font-mono transition-colors",
                        placeholder: "60",
                      }),
                      e.jsx("span", { className: "catcut-meta text-slate-400", children: "sec" }),
                    ],
                  }),
              ],
            }),
            e.jsx("div", {
              className: "grid grid-cols-5 gap-1.5 select-none",
              children: ["30s", "60s", "3m", "8m", "custom"].map((t) =>
                e.jsx(
                  "button",
                  {
                    type: "button",
                    onClick: () => A(t),
                    className: `py-1.5 px-1 rounded-lg text-center transition-all cursor-pointer border flex flex-col items-center justify-center min-h-[38px] ${b === t ? "bg-[#2a2b34] text-cyan-300 border-cyan-500/50 shadow-sm font-medium" : "bg-[#222226] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200 hover:border-slate-500"}`,
                    children: e.jsx("div", {
                      className: "catcut-meta leading-tight",
                      children: t === "3m" ? "3 Min" : t === "8m" ? "8 Min" : t === "custom" ? "Custom" : t,
                    }),
                  },
                  t,
                ),
              ),
            }),
          ],
        }),
      bn = () =>
        e.jsxs("div", {
          className: "space-y-1.5",
          children: [
            e.jsxs("h5", {
              className: "catcut-heading-section text-slate-200 tracking-tight flex items-center gap-1.5",
              children: [
                e.jsx(dt, { className: "w-3.5 h-3.5 text-slate-300" }),
                e.jsx("span", { children: "Cutting Pace" }),
              ],
            }),
            e.jsx("div", {
              className: "grid grid-cols-5 gap-1.5 select-none",
              children: [
                { id: "adaptive", label: "Adaptive", desc: c === 0 || c === void 0 ? "Auto" : `Max ${c.toFixed(1)}s` },
                { id: "short", label: "Short", desc: "1.0-2.0s" },
                { id: "medium", label: "Medium", desc: "2.0-3.5s" },
                { id: "long", label: "Long", desc: "3.5-5.0s" },
                { id: "custom", label: "Custom", desc: "" },
              ].map((t) => {
                const s =
                  (t.id === "short" && (C === "short" || C === "1.0-2.0")) ||
                  (t.id === "medium" && (C === "medium" || C === "1.5-2.5")) ||
                  (t.id === "long" && (C === "long" || C === "2.5-4.0")) ||
                  (t.id === "adaptive" && C === "adaptive") ||
                  (t.id === "custom" && C === "custom");
                return e.jsxs(
                  "button",
                  {
                    type: "button",
                    onClick: () => u(t.id),
                    className: `py-1.5 px-1 rounded-lg text-center transition-all cursor-pointer border flex flex-col items-center justify-center min-h-[44px] ${s ? "bg-[#2a2b34] text-cyan-300 border-cyan-500/50 shadow-sm font-medium" : "bg-[#222226] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200 hover:border-slate-500"}`,
                    children: [
                      e.jsx("div", { className: "catcut-meta leading-tight", children: t.label }),
                      t.desc
                        ? e.jsx("div", { className: "catcut-micro opacity-70 leading-tight mt-0.5", children: t.desc })
                        : null,
                    ],
                  },
                  t.id,
                );
              }),
            }),
            C === "adaptive" &&
              e.jsxs("div", {
                className:
                  "mt-2 p-2.5 bg-[#222226] border border-[#28282c] rounded-xl animate-in fade-in slide-in-from-top-1 space-y-1.5",
                children: [
                  e.jsxs("div", {
                    className: "flex items-center justify-between",
                    children: [
                      e.jsx("span", {
                        className: "catcut-meta text-slate-200 font-medium",
                        children: "Max Scene Duration",
                      }),
                      e.jsx("span", {
                        className: "catcut-micro text-slate-400",
                        children:
                          c === 0 || c === void 0
                            ? "Auto (1 sentence = 1 scene)"
                            : `Split scenes longer than ${c.toFixed(1)}s`,
                      }),
                    ],
                  }),
                  e.jsxs("div", {
                    className: "grid grid-cols-5 gap-1.5 select-none items-center",
                    children: [
                      e.jsx("button", {
                        type: "button",
                        onClick: () => V(0),
                        className: `h-[22px] px-1 rounded text-center transition-all cursor-pointer border catcut-micro text-[11px] flex items-center justify-center ${c === 0 || c === void 0 ? "bg-[#2a2b34] text-cyan-300 border-cyan-500/50 shadow-sm font-medium" : "bg-[#1b1b1e] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200"}`,
                        children: "Auto",
                      }),
                      [2, 3.5, 5].map((t) =>
                        e.jsxs(
                          "button",
                          {
                            type: "button",
                            onClick: () => V(t),
                            className: `h-[22px] px-1 rounded text-center transition-all cursor-pointer border catcut-micro text-[11px] flex items-center justify-center ${c === t ? "bg-[#2a2b34] text-cyan-300 border-cyan-500/50 shadow-sm font-medium" : "bg-[#1b1b1e] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200"}`,
                            children: [t.toFixed(1), "s"],
                          },
                          t,
                        ),
                      ),
                      e.jsxs("div", {
                        className: `h-[22px] flex items-center justify-center gap-0.5 border rounded px-1 transition-all ${c !== void 0 && c > 0 && ![2, 3.5, 5].includes(c) ? "bg-[#2a2b34] border-cyan-500/50 text-cyan-300 shadow-sm" : "bg-[#1b1b1e] border-[#28282c] hover:border-slate-600 focus-within:border-cyan-500/50"}`,
                        children: [
                          e.jsx("input", {
                            type: "number",
                            min: "1.0",
                            max: "15.0",
                            step: "0.5",
                            placeholder: "Custom",
                            value: c === 0 || c === void 0 ? "" : c,
                            onChange: (t) => {
                              const s = parseFloat(t.target.value);
                              !isNaN(s) && s >= 0.5 && V(s);
                            },
                            className:
                              "w-full bg-transparent text-center font-normal catcut-micro text-[11px] text-slate-200 outline-none placeholder:text-slate-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                          }),
                          c !== 0 &&
                            c !== void 0 &&
                            e.jsx("span", {
                              className: "catcut-micro text-slate-400 text-[10px] shrink-0",
                              children: "s",
                            }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            C === "custom" &&
              e.jsxs("div", {
                className:
                  "mt-2 p-2.5 bg-[#222226] border border-[#28282c] rounded-xl animate-in fade-in slide-in-from-top-1 space-y-2",
                children: [
                  e.jsxs("div", {
                    className: "flex items-center justify-between",
                    children: [
                      e.jsxs("div", {
                        className: "flex flex-col",
                        children: [
                          e.jsx("span", {
                            className: "catcut-meta text-slate-200 font-medium",
                            children: "Custom Scene Duration",
                          }),
                          e.jsx("span", {
                            className: "catcut-micro text-slate-400",
                            children:
                              (te || "fixed") === "range"
                                ? "AI snaps to speech within range"
                                : "AI targets this duration with speech-safe cuts",
                          }),
                        ],
                      }),
                      e.jsxs("div", {
                        className: "flex items-center bg-[#1b1b1e] p-0.5 rounded border border-[#28282c]",
                        children: [
                          e.jsx("button", {
                            type: "button",
                            onClick: () => se("fixed"),
                            className: `px-2 py-0.5 rounded catcut-micro text-[10.5px] leading-none transition-all cursor-pointer ${(te || "fixed") === "fixed" ? "bg-[#2a2b34] text-cyan-300 font-medium shadow-sm" : "text-slate-400 hover:text-slate-200"}`,
                            children: "Fixed",
                          }),
                          e.jsx("button", {
                            type: "button",
                            onClick: () => se("range"),
                            className: `px-2 py-0.5 rounded catcut-micro text-[10.5px] leading-none transition-all cursor-pointer ${te === "range" ? "bg-[#2a2b34] text-cyan-300 font-medium shadow-sm" : "text-slate-400 hover:text-slate-200"}`,
                            children: "Range",
                          }),
                        ],
                      }),
                    ],
                  }),
                  (te || "fixed") === "fixed"
                    ? e.jsxs("div", {
                        className: "flex items-center justify-between pt-1",
                        children: [
                          e.jsx("span", { className: "catcut-micro text-slate-400", children: "Target Duration" }),
                          e.jsxs("div", {
                            className: "flex items-center gap-1.5",
                            children: [
                              e.jsx("input", {
                                type: "number",
                                min: "0.3",
                                max: "15.0",
                                step: "0.1",
                                value: ce || 3,
                                onChange: (t) => {
                                  const s = parseFloat(t.target.value);
                                  isNaN(s) || ue(s);
                                },
                                className:
                                  "h-[22px] w-12 bg-[#1b1b1e] border border-[#28282c] rounded px-1 text-slate-200 text-center font-normal catcut-micro text-[11px] outline-none focus:border-cyan-500/50 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                              }),
                              e.jsx("span", { className: "catcut-micro text-slate-400", children: "sec" }),
                            ],
                          }),
                        ],
                      })
                    : e.jsxs("div", {
                        className: "flex items-center justify-between pt-1 gap-2",
                        children: [
                          e.jsxs("div", {
                            className: "flex items-center gap-1.5",
                            children: [
                              e.jsx("span", { className: "catcut-micro text-slate-400", children: "Min" }),
                              e.jsx("input", {
                                type: "number",
                                min: "0.3",
                                max: "15.0",
                                step: "0.5",
                                value: ge || 2,
                                onChange: (t) => {
                                  const s = parseFloat(t.target.value);
                                  isNaN(s) || be(s);
                                },
                                className:
                                  "h-[22px] w-11 bg-[#1b1b1e] border border-[#28282c] rounded px-1 text-slate-200 text-center font-normal catcut-micro text-[11px] outline-none focus:border-cyan-500/50 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                              }),
                              e.jsx("span", { className: "catcut-micro text-slate-400", children: "s" }),
                            ],
                          }),
                          e.jsx("span", { className: "catcut-micro text-slate-500 font-bold", children: "—" }),
                          e.jsxs("div", {
                            className: "flex items-center gap-1.5",
                            children: [
                              e.jsx("span", { className: "catcut-micro text-slate-400", children: "Max" }),
                              e.jsx("input", {
                                type: "number",
                                min: "0.5",
                                max: "20.0",
                                step: "0.5",
                                value: j || 5,
                                onChange: (t) => {
                                  const s = parseFloat(t.target.value);
                                  isNaN(s) || ae(s);
                                },
                                className:
                                  "h-[22px] w-11 bg-[#1b1b1e] border border-[#28282c] rounded px-1 text-slate-200 text-center font-normal catcut-micro text-[11px] outline-none focus:border-cyan-500/50 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                              }),
                              e.jsx("span", { className: "catcut-micro text-slate-400", children: "s" }),
                            ],
                          }),
                        ],
                      }),
                ],
              }),
          ],
        }),
      fn = () => {
        var t, s, m, v;
        return e.jsx("div", {
          className: "space-y-2 select-none",
          children: e.jsxs("div", {
            className: "grid grid-cols-2 gap-2",
            children: [
              e.jsxs("div", {
                className: "relative",
                children: [
                  e.jsx("label", {
                    className: "catcut-micro text-slate-400 block mb-1 font-medium",
                    children: "TTS Engine",
                  }),
                  e.jsxs("button", {
                    ref: Pt,
                    type: "button",
                    onClick: () => {
                      (Et(!ct), It(!1));
                    },
                    className:
                      "w-full bg-[#222226] border border-[#28282c] hover:border-slate-500 rounded-lg px-2.5 py-1.5 catcut-meta flex items-center justify-between cursor-pointer transition-all text-left",
                    children: [
                      e.jsx("span", {
                        className: "truncate catcut-meta",
                        children: ((t = pt.find((a) => a.id === re)) == null ? void 0 : t.label) || re,
                      }),
                      e.jsx(as, {
                        className: `w-3.5 h-3.5 text-slate-400 transition-transform shrink-0 ml-1 ${ct ? "rotate-180" : ""}`,
                      }),
                    ],
                  }),
                  ct &&
                    He.createPortal(
                      e.jsx("div", {
                        ref: Aa,
                        "data-engine-dropdown-portal": !0,
                        style: {
                          position: "fixed",
                          top: `${hs.top}px`,
                          left: `${hs.left}px`,
                          width: `${hs.width}px`,
                          maxHeight: `${hs.maxHeight}px`,
                          zIndex: 9999999,
                        },
                        className:
                          "bg-[#222226] border border-[#28282c] rounded-lg shadow-2xl shadow-black/80 overflow-y-auto custom-scrollbar animate-in fade-in slide-in-from-top-1 py-1",
                        onMouseDown: (a) => a.stopPropagation(),
                        onClick: (a) => a.stopPropagation(),
                        children: pt.map((a) => {
                          const p = re === a.id;
                          return e.jsxs(
                            "div",
                            {
                              onMouseDown: (g) => {
                                (g.stopPropagation(),
                                  Ye(a.id),
                                  a.id === "audio8"
                                    ? Lt.some((R) => R.id === q) || o("Adam_Dark")
                                    : a.id === "vieneu" && !_t.some((R) => R.id === q)
                                      ? o("Minh Quân")
                                      : a.id === "zerotts" && !Ut.some((R) => R.id === q)
                                        ? o("maichi")
                                        : a.id === "edge_tts" &&
                                          !Vt.some((R) => R.id === q) &&
                                          o(I === "vi" ? "vi-VN-HoaiMyNeural" : "en-US-AndrewMultilingualNeural"),
                                  Et(!1));
                              },
                              onClick: (g) => {
                                (g.stopPropagation(),
                                  Ye(a.id),
                                  a.id === "audio8"
                                    ? Lt.some((R) => R.id === q) || o("Adam_Dark")
                                    : a.id === "vieneu" && !_t.some((R) => R.id === q)
                                      ? o("Minh Quân")
                                      : a.id === "zerotts" && !Ut.some((R) => R.id === q)
                                        ? o("maichi")
                                        : a.id === "edge_tts" &&
                                          !Vt.some((R) => R.id === q) &&
                                          o(I === "vi" ? "vi-VN-HoaiMyNeural" : "en-US-AndrewMultilingualNeural"),
                                  Et(!1));
                              },
                              className:
                                "flex items-center justify-between gap-2 px-2.5 py-1.5 cursor-pointer transition-colors text-slate-300 hover:text-white hover:bg-white/5",
                              children: [
                                e.jsx("span", { className: "catcut-meta font-medium truncate", children: a.label }),
                                p && e.jsx(ze, { className: "w-3.5 h-3.5 text-[#00c8ff] shrink-0 stroke-[2.5]" }),
                              ],
                            },
                            a.id,
                          );
                        }),
                      }),
                      document.body,
                    ),
                ],
              }),
              e.jsxs("div", {
                className: "relative",
                children: [
                  e.jsxs("label", {
                    className: "catcut-micro text-slate-400 block mb-1 font-medium flex items-center justify-between",
                    children: [
                      e.jsx("span", { children: "Voice" }),
                      e.jsxs("div", {
                        className: "flex items-center gap-1.5",
                        children: [
                          ms &&
                            e.jsxs("span", {
                              className: "catcut-micro text-cyan-300 animate-pulse flex items-center gap-1",
                              children: [e.jsx(Bt, { className: "w-3 h-3" }), " Previewing..."],
                            }),
                          e.jsx("button", {
                            type: "button",
                            onClick: () => {
                              (Ts("explore"), is(!0));
                            },
                            className: "catcut-micro text-cyan-400 hover:text-cyan-300 font-medium cursor-pointer",
                            title: "Browse full Voice Studio library",
                            children: "Library",
                          }),
                        ],
                      }),
                    ],
                  }),
                  e.jsxs("button", {
                    ref: Rt,
                    type: "button",
                    onClick: () => {
                      (It(!Ke), Et(!1));
                    },
                    className:
                      "w-full bg-[#222226] border border-[#28282c] hover:border-slate-500 rounded-lg px-2.5 py-1.5 catcut-meta flex items-center justify-between cursor-pointer transition-all text-left",
                    children: [
                      e.jsx("span", {
                        className: "truncate catcut-meta",
                        children: Na
                          ? "Loading voices..."
                          : jt.find((a) => a.id === q)
                            ? `${(s = jt.find((a) => a.id === q)) == null ? void 0 : s.label} (${((m = jt.find((a) => a.id === q)) == null ? void 0 : m.gender) || ((v = jt.find((a) => a.id === q)) == null ? void 0 : v.lang) || "Voice"})`
                            : $s ||
                              q ||
                              (re === "audio8" ? "Adam Dark (Male)" : ka ? "No voices available" : "Select a voice"),
                      }),
                      e.jsx(as, {
                        className: `w-3.5 h-3.5 text-slate-400 transition-transform shrink-0 ml-1 ${Ke ? "rotate-180" : ""}`,
                      }),
                    ],
                  }),
                  Ke &&
                    He.createPortal(
                      e.jsx("div", {
                        ref: Ma,
                        "data-voice-dropdown-portal": !0,
                        style: {
                          position: "fixed",
                          top: `${xs.top}px`,
                          left: `${xs.left}px`,
                          width: `${xs.width}px`,
                          maxHeight: `${xs.maxHeight}px`,
                          zIndex: 9999999,
                        },
                        className:
                          "bg-[#222226] border border-[#28282c] rounded-lg shadow-2xl shadow-black/80 overflow-y-auto custom-scrollbar animate-in fade-in slide-in-from-top-1 py-1",
                        onMouseDown: (a) => a.stopPropagation(),
                        onClick: (a) => a.stopPropagation(),
                        children: Na
                          ? e.jsx("div", {
                              className: "px-3 py-2 catcut-meta text-slate-400 text-center",
                              children: "Loading voices...",
                            })
                          : jt.length === 0
                            ? e.jsxs("div", {
                                className: "px-3 py-2.5 text-center",
                                children: [
                                  e.jsx("div", {
                                    className: "catcut-meta text-amber-400 font-medium",
                                    children: "No voices loaded",
                                  }),
                                  e.jsx("div", {
                                    className: "catcut-micro text-slate-400 mt-0.5",
                                    children: ka || "Please configure API key in Settings > Voice AI",
                                  }),
                                ],
                              })
                            : jt.map((a) => {
                                const p = q === a.id,
                                  g = ms === a.id;
                                return e.jsxs(
                                  "div",
                                  {
                                    onMouseDown: (R) => {
                                      (R.stopPropagation(), o(a.id), It(!1));
                                    },
                                    onClick: (R) => {
                                      (R.stopPropagation(), o(a.id), It(!1));
                                    },
                                    className:
                                      "flex items-center justify-between px-2.5 py-1.5 cursor-pointer transition-colors text-slate-300 hover:text-white hover:bg-white/5",
                                    children: [
                                      e.jsxs("div", {
                                        className: "flex flex-col min-w-0 pr-2",
                                        children: [
                                          e.jsxs("span", {
                                            className: "catcut-meta font-medium truncate",
                                            children: [a.label, " ", a.gender ? `(${a.gender})` : ""],
                                          }),
                                          e.jsx("span", {
                                            className: "catcut-micro text-slate-400 truncate",
                                            children: a.desc || a.lang || "",
                                          }),
                                        ],
                                      }),
                                      e.jsxs("div", {
                                        className: "flex items-center gap-1.5 shrink-0",
                                        children: [
                                          p &&
                                            e.jsx(ze, {
                                              className: "w-3.5 h-3.5 text-[#00c8ff] shrink-0 stroke-[2.5]",
                                            }),
                                          a.previewUrl &&
                                            e.jsx("button", {
                                              type: "button",
                                              onMouseDown: (R) => R.stopPropagation(),
                                              onClick: (R) => {
                                                (R.stopPropagation(), R.preventDefault(), Ta(a.id));
                                              },
                                              className: `w-6 h-6 min-w-[24px] min-h-[24px] rounded-full flex items-center justify-center border transition-all cursor-pointer shrink-0 ${g ? "bg-slate-200 text-slate-900 border-white font-bold" : "bg-[#1b1b1e] text-slate-300 border-[#28282c] hover:bg-[#28282c] hover:text-white hover:border-slate-500"}`,
                                              title: `Preview ${a.label}`,
                                              children: g
                                                ? e.jsx(_a, { className: "w-2.5 h-2.5 fill-current shrink-0" })
                                                : e.jsx(Ze, { className: "w-2.5 h-2.5 fill-current ml-0.5 shrink-0" }),
                                            }),
                                        ],
                                      }),
                                    ],
                                  },
                                  a.id,
                                );
                              }),
                      }),
                      document.body,
                    ),
                ],
              }),
              e.jsxs("div", {
                className: "col-span-2 border-t border-[#28282c] pt-2 mt-0.5 space-y-1.5",
                children: [
                  e.jsxs("div", {
                    className: "flex items-center justify-between",
                    children: [
                      e.jsx("label", {
                        className: "catcut-micro text-slate-400 block font-medium",
                        children: "Speech Pacing",
                      }),
                      Q === "custom" &&
                        e.jsxs("div", {
                          className: "flex items-center gap-1",
                          children: [
                            e.jsx("input", {
                              type: "number",
                              min: 0,
                              max: 1e3,
                              step: 25,
                              value: n,
                              onChange: (a) => w(Math.max(0, parseInt(a.target.value) || 0)),
                              className:
                                "w-14 bg-[#1b1b1e] border border-[#28282c] rounded px-1.5 py-0.5 text-right font-mono catcut-micro text-slate-200 outline-none",
                            }),
                            e.jsx("span", { className: "catcut-meta text-slate-400", children: "ms" }),
                          ],
                        }),
                    ],
                  }),
                  e.jsxs("div", {
                    className: "grid grid-cols-3 gap-1.5",
                    children: [
                      e.jsx("button", {
                        type: "button",
                        onClick: () => we("fast"),
                        className: `px-2 py-1.5 rounded-lg text-center catcut-micro font-medium transition-all cursor-pointer border ${Q === "fast" ? "bg-[#282a35] text-white border-[#3a3d4d] shadow-sm font-medium" : "bg-[#222226] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200"}`,
                        title: "Fast-paced continuous speech (~65ms pause, viral style)",
                        children: "Fast (~65ms)",
                      }),
                      e.jsx("button", {
                        type: "button",
                        onClick: () => we("default"),
                        className: `px-2 py-1.5 rounded-lg text-center catcut-micro font-medium transition-all cursor-pointer border ${Q === "default" ? "bg-[#282a35] text-white border-[#3a3d4d] shadow-sm font-medium" : "bg-[#222226] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200"}`,
                        title: "Natural pause generated by AI TTS",
                        children: "Default (TTS)",
                      }),
                      e.jsx("button", {
                        type: "button",
                        onClick: () => we("custom"),
                        className: `px-2 py-1.5 rounded-lg text-center catcut-micro font-medium transition-all cursor-pointer border ${Q === "custom" ? "bg-[#282a35] text-white border-[#3a3d4d] shadow-sm font-medium" : "bg-[#222226] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200"}`,
                        title: "Custom pause between sentences (default 250ms)",
                        children: "Custom",
                      }),
                    ],
                  }),
                ],
              }),
              e.jsxs("div", {
                className: "col-span-2 border-t border-[#28282c] pt-2 mt-0.5 space-y-1.5",
                children: [
                  e.jsxs("div", {
                    className: "flex items-center justify-between",
                    children: [
                      e.jsx("label", {
                        className: "catcut-micro text-slate-400 block font-medium",
                        children: "Voice Tuning",
                      }),
                      (f !== 1 || U !== 0) &&
                        e.jsxs("button", {
                          type: "button",
                          onClick: () => {
                            (G(1), Ae(0));
                          },
                          className:
                            "catcut-micro text-slate-400 hover:text-slate-200 transition-colors flex items-center gap-1 cursor-pointer",
                          title: "Reset to default (1.0x, 0Hz)",
                          children: [
                            e.jsx(ut, { className: "w-2.5 h-2.5" }),
                            e.jsx("span", { children: "Reset (1.0x, 0Hz)" }),
                          ],
                        }),
                    ],
                  }),
                  e.jsxs("div", {
                    className: "grid grid-cols-2 gap-2 bg-[#1b1b1e] border border-[#28282c] rounded-xl p-2",
                    children: [
                      e.jsxs("div", {
                        className: "space-y-1",
                        children: [
                          e.jsxs("div", {
                            className: "flex items-center justify-between leading-none",
                            children: [
                              e.jsx("span", {
                                className: "catcut-micro text-slate-300 font-medium",
                                children: "Speed",
                              }),
                              e.jsxs("span", {
                                className:
                                  "catcut-micro font-mono text-slate-200 bg-[#222226] px-1 py-0.5 rounded border border-[#28282c] text-[11px] leading-none",
                                children: [f.toFixed(2), "x"],
                              }),
                            ],
                          }),
                          e.jsx("input", {
                            type: "range",
                            min: "0.5",
                            max: "2.0",
                            step: "0.01",
                            value: f,
                            onChange: (a) => G(parseFloat(a.target.value)),
                            className: "w-full h-1 bg-[#28282c] rounded appearance-none cursor-pointer accent-cyan-400",
                          }),
                          e.jsxs("div", {
                            className:
                              "flex items-center justify-between catcut-micro text-[9px] text-slate-400 font-mono leading-none",
                            children: [
                              e.jsx("span", { children: "0.5x" }),
                              e.jsx("span", { className: "text-slate-500 select-none", children: "Rec: 0.8–1.3x" }),
                              e.jsx("span", { children: "2.0x" }),
                            ],
                          }),
                        ],
                      }),
                      e.jsxs("div", {
                        className: "space-y-1",
                        children: [
                          e.jsxs("div", {
                            className: "flex items-center justify-between leading-none",
                            children: [
                              e.jsx("span", {
                                className: "catcut-micro text-slate-300 font-medium",
                                children: "Pitch",
                              }),
                              e.jsx("span", {
                                className:
                                  "catcut-micro font-mono text-slate-200 bg-[#222226] px-1 py-0.5 rounded border border-[#28282c] text-[11px] leading-none",
                                children: U >= 0 ? `+${U}Hz` : `${U}Hz`,
                              }),
                            ],
                          }),
                          e.jsx("input", {
                            type: "range",
                            min: "-50",
                            max: "50",
                            step: "1",
                            value: U,
                            onChange: (a) => Ae(parseInt(a.target.value)),
                            className: "w-full h-1 bg-[#28282c] rounded appearance-none cursor-pointer accent-cyan-400",
                          }),
                          e.jsxs("div", {
                            className:
                              "flex items-center justify-between catcut-micro text-[9px] text-slate-400 font-mono leading-none",
                            children: [
                              e.jsx("span", { children: "-50Hz" }),
                              e.jsx("span", { className: "text-slate-500 select-none", children: "Rec: ±15Hz" }),
                              e.jsx("span", { children: "+50Hz" }),
                            ],
                          }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        });
      },
      gn = () => {
        const t = _e.find((s) => s.sampleUrl === Ue) || _e[0];
        return e.jsxs("div", {
          className: "space-y-2.5 select-none",
          children: [
            e.jsxs("div", {
              className: "grid grid-cols-2 gap-2",
              children: [
                e.jsxs("div", {
                  className: "relative",
                  children: [
                    e.jsx("label", {
                      className: "catcut-micro text-slate-400 block mb-1 font-medium",
                      children: "Cloning Core",
                    }),
                    e.jsx("div", {
                      className:
                        "w-full bg-[#222226] border border-[#28282c] rounded-lg px-2.5 py-1.5 catcut-meta text-slate-300 flex items-center justify-between",
                      children: e.jsx("span", { className: "truncate", children: "Voice Studio Core" }),
                    }),
                  ],
                }),
                e.jsxs("div", {
                  className: "relative",
                  children: [
                    e.jsxs("div", {
                      className: "flex items-center justify-between mb-1",
                      children: [
                        e.jsx("label", {
                          className: "catcut-micro text-slate-400 font-medium",
                          children: "Cloned Voice",
                        }),
                        e.jsxs("div", {
                          className: "flex items-center gap-1.5",
                          children: [
                            e.jsx("button", {
                              type: "button",
                              onClick: () => Gs(),
                              className:
                                "catcut-micro text-slate-400 hover:text-white flex items-center cursor-pointer",
                              title: "Sync cloned voices from Voice Studio",
                              children: e.jsx(ye, { className: `w-3 h-3 ${la ? "animate-spin" : ""}` }),
                            }),
                            e.jsx("button", {
                              type: "button",
                              onClick: () => {
                                (Ts("clone"), is(!0));
                              },
                              className:
                                "catcut-micro text-cyan-400 hover:text-cyan-300 flex items-center gap-0.5 cursor-pointer font-medium",
                              children: e.jsx("span", { children: "Library" }),
                            }),
                          ],
                        }),
                      ],
                    }),
                    e.jsxs("button", {
                      ref: $t,
                      type: "button",
                      onClick: () => {
                        Yt(!Ge);
                      },
                      className:
                        "w-full bg-[#222226] border border-[#28282c] hover:border-slate-500 rounded-lg px-2.5 py-1.5 catcut-meta flex items-center justify-between cursor-pointer transition-all text-left",
                      children: [
                        e.jsx("span", {
                          className: "truncate catcut-meta",
                          children: la
                            ? "Loading cloned voices..."
                            : t
                              ? `${t.name} (${t.gender || "Male"})`
                              : aa ||
                                (_e.length > 0 ? `${_e[0].name} (${_e[0].gender || "Male"})` : "No cloned voices"),
                        }),
                        e.jsx(as, {
                          className: `w-3.5 h-3.5 text-slate-400 transition-transform shrink-0 ml-1 ${Ge ? "rotate-180" : ""}`,
                        }),
                      ],
                    }),
                    Ge &&
                      He.createPortal(
                        e.jsx("div", {
                          ref: ma,
                          style: {
                            position: "fixed",
                            top: `${cs.top}px`,
                            left: `${cs.left}px`,
                            width: `${cs.width}px`,
                            maxHeight: `${cs.maxHeight}px`,
                            zIndex: 9999999,
                          },
                          className:
                            "bg-[#222226] border border-[#28282c] rounded-lg shadow-2xl shadow-black/80 overflow-y-auto custom-scrollbar animate-in fade-in slide-in-from-top-1 py-1",
                          onMouseDown: (s) => s.stopPropagation(),
                          onClick: (s) => s.stopPropagation(),
                          children:
                            _e.length === 0
                              ? e.jsxs("div", {
                                  className: "px-3 py-3 text-center space-y-1",
                                  children: [
                                    e.jsx("div", {
                                      className: "catcut-meta text-slate-300",
                                      children: "No cloned voices yet",
                                    }),
                                    e.jsx("div", {
                                      className: "catcut-micro text-slate-400",
                                      children: "Create new clone voices in Voice Studio → Voice Clone.",
                                    }),
                                  ],
                                })
                              : _e.map((s) => {
                                  const m = (t && t.id === s.id) || Ue === s.sampleUrl,
                                    v = ms === s.id;
                                  return e.jsxs(
                                    "div",
                                    {
                                      onMouseDown: (a) => {
                                        (a.stopPropagation(), at(s.sampleUrl), nt(s.name), o(s.name), Yt(!1));
                                      },
                                      onClick: (a) => {
                                        (a.stopPropagation(), at(s.sampleUrl), nt(s.name), o(s.name), Yt(!1));
                                      },
                                      className:
                                        "flex items-center justify-between px-2.5 py-1.5 cursor-pointer transition-colors text-slate-300 hover:text-white hover:bg-white/5",
                                      children: [
                                        e.jsxs("div", {
                                          className: "flex flex-col min-w-0 pr-2",
                                          children: [
                                            e.jsxs("span", {
                                              className: "catcut-meta font-medium truncate text-slate-200",
                                              children: [s.name, " ", s.gender ? `(${s.gender})` : ""],
                                            }),
                                            e.jsxs("span", {
                                              className:
                                                "catcut-micro text-slate-400 truncate text-[11px] leading-tight",
                                              children: [
                                                s.language || "Vietnamese",
                                                " • ",
                                                s.gender || "Male",
                                                " • ",
                                                s.age || "Middle-Aged",
                                              ],
                                            }),
                                          ],
                                        }),
                                        e.jsxs("div", {
                                          className: "flex items-center gap-1 shrink-0",
                                          children: [
                                            m &&
                                              e.jsx(ze, {
                                                className: "w-3.5 h-3.5 text-[#00c8ff] shrink-0 stroke-[2.5] mr-0.5",
                                              }),
                                            s.previewUrl &&
                                              e.jsx("button", {
                                                type: "button",
                                                onMouseDown: (a) => a.stopPropagation(),
                                                onClick: (a) => {
                                                  (a.stopPropagation(), a.preventDefault(), Ta(s.id));
                                                },
                                                className: `w-6 h-6 rounded-full flex items-center justify-center border transition-all cursor-pointer ${v ? "bg-slate-200 text-slate-900 border-white font-bold" : "bg-[#1b1b1e] text-slate-300 border-[#28282c] hover:bg-[#28282c] hover:text-white"}`,
                                                children: v
                                                  ? e.jsx(_a, { className: "w-2.5 h-2.5 fill-current" })
                                                  : e.jsx(Ze, { className: "w-2.5 h-2.5 fill-current ml-0.5" }),
                                              }),
                                            e.jsx("button", {
                                              type: "button",
                                              onMouseDown: (a) => a.stopPropagation(),
                                              onClick: (a) => hn(s.id, a),
                                              className:
                                                "w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-rose-950/30 transition-colors cursor-pointer",
                                              title: "Delete voice profile",
                                              children: e.jsx(kt, { className: "w-3 h-3" }),
                                            }),
                                          ],
                                        }),
                                      ],
                                    },
                                    s.id,
                                  );
                                }),
                        }),
                        document.body,
                      ),
                  ],
                }),
              ],
            }),
            e.jsxs("div", {
              className:
                "px-2.5 py-1.5 rounded-lg bg-[#222226]/60 border border-[#28282c] flex items-center justify-between gap-2",
              children: [
                e.jsxs("span", {
                  className: "catcut-micro text-slate-400",
                  children: [
                    "Synced with ",
                    e.jsx("span", { className: "text-slate-200 font-medium", children: "Voice Studio → Voice Clone" }),
                  ],
                }),
                e.jsx("button", {
                  type: "button",
                  onClick: () => {
                    (Ts("clone"), is(!0));
                  },
                  className: "catcut-micro text-cyan-400 hover:text-cyan-300 font-medium shrink-0 cursor-pointer",
                  children: "Browse Clones",
                }),
              ],
            }),
            e.jsxs("div", {
              className: "border-t border-[#28282c] pt-2 mt-0.5 space-y-1.5",
              children: [
                e.jsxs("div", {
                  className: "flex items-center justify-between",
                  children: [
                    e.jsx("label", {
                      className: "catcut-micro text-slate-400 block font-medium",
                      children: "Speech Pacing",
                    }),
                    Q === "custom" &&
                      e.jsxs("div", {
                        className: "flex items-center gap-1",
                        children: [
                          e.jsx("input", {
                            type: "number",
                            min: 0,
                            max: 1e3,
                            step: 25,
                            value: n,
                            onChange: (s) => w(Math.max(0, parseInt(s.target.value) || 0)),
                            className:
                              "w-14 bg-[#1b1b1e] border border-[#28282c] rounded px-1.5 py-0.5 text-right font-mono catcut-micro text-slate-200 outline-none",
                          }),
                          e.jsx("span", { className: "catcut-meta text-slate-400", children: "ms" }),
                        ],
                      }),
                  ],
                }),
                e.jsxs("div", {
                  className: "grid grid-cols-3 gap-1.5",
                  children: [
                    e.jsx("button", {
                      type: "button",
                      onClick: () => we("fast"),
                      className: `px-2 py-1.5 rounded-lg text-center catcut-micro font-medium transition-all cursor-pointer border ${Q === "fast" ? "bg-[#282a35] text-white border-[#3a3d4d] shadow-sm font-medium" : "bg-[#222226] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200"}`,
                      title: "Fast-paced continuous speech (~65ms pause, viral style)",
                      children: "Fast (~65ms)",
                    }),
                    e.jsx("button", {
                      type: "button",
                      onClick: () => we("default"),
                      className: `px-2 py-1.5 rounded-lg text-center catcut-micro font-medium transition-all cursor-pointer border ${Q === "default" ? "bg-[#282a35] text-white border-[#3a3d4d] shadow-sm font-medium" : "bg-[#222226] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200"}`,
                      title: "Natural pause generated by AI TTS",
                      children: "Default (TTS)",
                    }),
                    e.jsx("button", {
                      type: "button",
                      onClick: () => we("custom"),
                      className: `px-2 py-1.5 rounded-lg text-center catcut-micro font-medium transition-all cursor-pointer border ${Q === "custom" ? "bg-[#282a35] text-white border-[#3a3d4d] shadow-sm font-medium" : "bg-[#222226] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200"}`,
                      title: "Custom pause between sentences (default 250ms)",
                      children: "Custom",
                    }),
                  ],
                }),
              ],
            }),
            e.jsxs("div", {
              className: "border-t border-[#28282c] pt-2 mt-0.5 space-y-1.5",
              children: [
                e.jsxs("div", {
                  className: "flex items-center justify-between",
                  children: [
                    e.jsx("label", {
                      className: "catcut-micro text-slate-400 block font-medium",
                      children: "Voice Tuning",
                    }),
                    (f !== 1 || U !== 0) &&
                      e.jsxs("button", {
                        type: "button",
                        onClick: () => {
                          (G(1), Ae(0));
                        },
                        className:
                          "catcut-micro text-slate-400 hover:text-slate-200 transition-colors flex items-center gap-1 cursor-pointer",
                        title: "Reset to default (1.0x, 0Hz)",
                        children: [
                          e.jsx(ut, { className: "w-2.5 h-2.5" }),
                          e.jsx("span", { children: "Reset (1.0x, 0Hz)" }),
                        ],
                      }),
                  ],
                }),
                e.jsxs("div", {
                  className: "grid grid-cols-2 gap-2 bg-[#1b1b1e] border border-[#28282c] rounded-xl p-2",
                  children: [
                    e.jsxs("div", {
                      className: "space-y-1",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center justify-between leading-none",
                          children: [
                            e.jsx("span", { className: "catcut-micro text-slate-300 font-medium", children: "Speed" }),
                            e.jsxs("span", {
                              className:
                                "catcut-micro font-mono text-slate-200 bg-[#222226] px-1 py-0.5 rounded border border-[#28282c] text-[11px] leading-none",
                              children: [f.toFixed(2), "x"],
                            }),
                          ],
                        }),
                        e.jsx("input", {
                          type: "range",
                          min: "0.5",
                          max: "2.0",
                          step: "0.01",
                          value: f,
                          onChange: (s) => G(parseFloat(s.target.value)),
                          className: "w-full h-1 bg-[#28282c] rounded appearance-none cursor-pointer accent-cyan-400",
                        }),
                        e.jsxs("div", {
                          className:
                            "flex items-center justify-between catcut-micro text-[9px] text-slate-400 font-mono leading-none",
                          children: [
                            e.jsx("span", { children: "0.5x" }),
                            e.jsx("span", { className: "text-slate-500 select-none", children: "Rec: 0.8–1.3x" }),
                            e.jsx("span", { children: "2.0x" }),
                          ],
                        }),
                      ],
                    }),
                    e.jsxs("div", {
                      className: "space-y-1",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center justify-between leading-none",
                          children: [
                            e.jsx("span", { className: "catcut-micro text-slate-300 font-medium", children: "Pitch" }),
                            e.jsx("span", {
                              className:
                                "catcut-micro font-mono text-slate-200 bg-[#222226] px-1 py-0.5 rounded border border-[#28282c] text-[11px] leading-none",
                              children: U >= 0 ? `+${U}Hz` : `${U}Hz`,
                            }),
                          ],
                        }),
                        e.jsx("input", {
                          type: "range",
                          min: "-50",
                          max: "50",
                          step: "1",
                          value: U,
                          onChange: (s) => Ae(parseInt(s.target.value)),
                          className: "w-full h-1 bg-[#28282c] rounded appearance-none cursor-pointer accent-cyan-400",
                        }),
                        e.jsxs("div", {
                          className:
                            "flex items-center justify-between catcut-micro text-[9px] text-slate-400 font-mono leading-none",
                          children: [
                            e.jsx("span", { children: "-50Hz" }),
                            e.jsx("span", { className: "text-slate-500 select-none", children: "Rec: ±15Hz" }),
                            e.jsx("span", { children: "+50Hz" }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          ],
        });
      },
      vn = () =>
        e.jsxs("div", {
          className: "space-y-2 pt-1 border-t border-[#28282c]",
          children: [
            e.jsxs("div", {
              className: "flex items-center justify-between",
              children: [
                e.jsxs("h5", {
                  className: "catcut-heading-section text-slate-200 tracking-tight flex items-center gap-1.5",
                  children: [
                    e.jsx(Va, { className: "w-3.5 h-3.5 text-slate-300" }),
                    e.jsx("span", { children: "Script Setup" }),
                  ],
                }),
                e.jsxs("div", {
                  className: "flex items-center gap-1 bg-[#1b1b1e] p-0.5 rounded-xl border border-[#28282c]",
                  children: [
                    e.jsx("button", {
                      type: "button",
                      onClick: () => N("ai_generate"),
                      className: `px-2 py-0.5 rounded catcut-micro transition-all cursor-pointer ${B === "ai_generate" ? "bg-[#282a35] text-white font-medium" : "text-slate-400 hover:text-slate-200"}`,
                      children: "AI Generate",
                    }),
                    e.jsx("button", {
                      type: "button",
                      onClick: () => N("master"),
                      className: `px-2 py-0.5 rounded catcut-micro transition-all cursor-pointer ${B === "master" ? "bg-[#282a35] text-white font-medium" : "text-slate-400 hover:text-slate-200"}`,
                      children: "Paste Script",
                    }),
                  ],
                }),
              ],
            }),
            B === "ai_generate"
              ? e.jsxs("div", {
                  className: "space-y-2",
                  children: [
                    e.jsxs("div", {
                      className: "grid grid-cols-3 gap-1.5",
                      children: [
                        e.jsx(bs, {
                          label: "Niche",
                          value: z === "auto" ? "auto" : H,
                          options: Bn,
                          onChange: (t) => {
                            t === "auto"
                              ? me("auto")
                              : (me("forced"), $e(t), t === "treasure_hunt" && $("pure_linear"));
                          },
                        }),
                        e.jsx(bs, { label: "Language", value: I, options: On, onChange: (t) => ne(t) }),
                        e.jsx(bs, { label: "Tone", value: K, options: zn, onChange: (t) => le(t) }),
                      ],
                    }),
                    z === "forced" &&
                      H === "movie_recap" &&
                      e.jsx("div", {
                        className: "animate-in fade-in slide-in-from-top-1 duration-150",
                        children: e.jsx(bs, {
                          label: "Movie Genre",
                          value: Z,
                          options: Hn,
                          onChange: (t) => je && je(t),
                        }),
                      }),
                    (() => {
                      const t = z === "forced" && H === "treasure_hunt";
                      return e.jsxs("div", {
                        className: "space-y-1",
                        children: [
                          e.jsx("span", {
                            className: "catcut-micro text-slate-400 block font-medium",
                            children: "Story Flow",
                          }),
                          e.jsxs("div", {
                            className: `grid grid-cols-2 gap-1.5 p-1 bg-[#161619] rounded-lg border border-[#28282c] ${t ? "opacity-40 select-none cursor-not-allowed" : ""}`,
                            title: t ? "Storage Wars & Antiques is locked to Linear flow" : void 0,
                            children: [
                              e.jsx("button", {
                                type: "button",
                                disabled: t,
                                onClick: () => !t && $("pure_linear"),
                                className: `py-1.5 px-2 rounded-lg catcut-meta font-medium transition-all text-center select-none ${t || W === "pure_linear" ? "bg-[#28282c] text-white shadow-sm" : "text-slate-400 hover:text-slate-200 hover:bg-[#1f1f23]"} ${t ? "cursor-not-allowed" : "cursor-pointer"}`,
                                children: "Linear",
                              }),
                              e.jsx("button", {
                                type: "button",
                                disabled: t,
                                onClick: () => !t && $("viral_climax"),
                                className: `py-1.5 px-2 rounded-lg catcut-meta font-medium transition-all text-center select-none ${!t && W === "viral_climax" ? "bg-[#28282c] text-white shadow-sm" : "text-slate-400 hover:text-slate-200 hover:bg-[#1f1f23]"} ${t ? "cursor-not-allowed" : "cursor-pointer"}`,
                                children: "Climax Hook",
                              }),
                            ],
                          }),
                        ],
                      });
                    })(),
                    e.jsxs("div", {
                      className: "space-y-1",
                      children: [
                        e.jsx("label", {
                          className: "catcut-micro text-slate-400 block font-medium",
                          children: "Prompt & Direction (Optional)",
                        }),
                        e.jsx("textarea", {
                          rows: 3,
                          value: k,
                          onChange: (t) => fe && fe(t.target.value),
                          placeholder: "Optional: Enter custom direction or plot focus (leave blank for auto)...",
                          className:
                            "w-full bg-[#1b1b1e] border border-[#28282c] focus:border-slate-500 rounded-xl p-2 catcut-meta text-slate-200 placeholder-slate-500 outline-none resize-none leading-relaxed custom-scrollbar font-sans",
                        }),
                      ],
                    }),
                  ],
                })
              : e.jsxs("div", {
                  className: "space-y-1",
                  children: [
                    e.jsx("label", {
                      className: "catcut-micro text-slate-400 block font-medium",
                      children: "Paste Narration Script",
                    }),
                    e.jsx("textarea", {
                      rows: 5,
                      value: X,
                      onChange: (t) => {
                        (J(t.target.value), Bs(t.target.value));
                      },
                      placeholder: "Paste your movie recap or narration script here...",
                      className:
                        "w-full bg-[#1b1b1e] border border-[#28282c] focus:border-slate-500 rounded-xl p-2 catcut-meta text-slate-200 placeholder-slate-500 outline-none resize-none leading-relaxed custom-scrollbar font-sans",
                    }),
                  ],
                }),
          ],
        }),
      yn = () => {
        var R, ie, Te, Le, ot;
        const t = O || {
            titles: [
              `Inside America's Massive ${k || "Agricultural"} Industry: What Really Happens After Harvest?`,
              `How Massive Factories Turn ${k || "Raw Harvest"} into High-Value Products`,
              `The Surprising Role of Modern Engineering in America's Massive ${k || "Agricultural"} Industry`,
              `The Hidden World of ${k || "Modern Production"} – How Massive Facilities Really Work`,
            ],
            thumbnail: {
              textOverlay: "5,000,000,000 LBS",
              aiPrompt: `Create a photorealistic YouTube thumbnail for an industrial agriculture documentary about ${k || "modern harvest"}...`,
            },
            description: `Billions of pounds are harvested every year—but what really happens once they leave the fields? Behind this enormous scale lies a massive industry powered by modern technology...

Follow the complete journey through harvesting, optical sorting, deep refinement, and zero-waste byproduct recycling.

Watch till the end to uncover the full story—and don't forget to like, comment, and subscribe!`,
            timestamps: [
              { time: "00:00", chapter: "Agriculture Technology (Cold Open)" },
              { time: "00:31", chapter: "Origin & Macro Scale Setup" },
              { time: "04:20", chapter: "Primary Mechanical Harvesting" },
              { time: "08:50", chapter: "The Critical Conditioning Dilemma" },
              { time: "13:40", chapter: "In-Field Bulk Logistics" },
              { time: "17:15", chapter: "Receiving Pit & Optical Sorting" },
              { time: "21:30", chapter: "Deep Value-Add Refinement & Bottling" },
              { time: "26:45", chapter: "Zero-Waste Circular Economy" },
              { time: "29:30", chapter: "Modern Engineering Legacy & Outro" },
            ],
            hashtags: [
              "#agriculturetechnology",
              "#farmingdocumentary",
              "#heavyequipment",
              "#modernharvest",
              "#factoryprocess",
            ],
            youtubeTags: [
              "agriculture technology",
              "modern farming documentary",
              "heavy machinery in action",
              "how its made",
              "factory processing",
              "farmers agriculture",
            ],
          },
          s = ((ie = t.titles) == null ? void 0 : ie[xa % (((R = t.titles) == null ? void 0 : R.length) || 1)]) || "",
          m = (t.timestamps || []).map((lt) => `${lt.time} - ${lt.chapter}`).join(`
`),
          v = (t.youtubeTags || []).join(", "),
          a = (t.hashtags || []).join(" "),
          p = `${t.description || ""}

______

${m}

______
${a}`,
          g = (I || "").toLowerCase() !== "vi";
        return e.jsxs("div", {
          className: "relative flex-1 min-h-0 flex flex-col space-y-3 overflow-y-auto custom-scrollbar pr-1",
          children: [
            e.jsxs("div", {
              className: "p-3 bg-[#222226] border border-[#28282c] rounded-xl space-y-2",
              children: [
                e.jsxs("div", {
                  className: "flex items-center justify-between",
                  children: [
                    e.jsxs("span", {
                      className:
                        "catcut-micro font-bold text-cyan-400 flex items-center gap-1.5 uppercase tracking-wider",
                      children: [
                        e.jsx(bt, { className: "w-3 h-3 text-cyan-400" }),
                        g ? "YouTube Title (4 Viral Formulas)" : "Tiêu đề YouTube (4 Công thức đối thủ)",
                      ],
                    }),
                    e.jsxs("div", {
                      className: "flex items-center gap-1.5",
                      children: [
                        e.jsxs("button", {
                          type: "button",
                          onClick: () =>
                            nn((lt) => {
                              var Zt;
                              return (lt + 1) % (((Zt = t.titles) == null ? void 0 : Zt.length) || 1);
                            }),
                          className:
                            "px-2 py-0.5 rounded bg-[#28282c] hover:bg-[#34343a] text-slate-300 hover:text-white catcut-micro font-medium flex items-center gap-1 transition-all cursor-pointer border border-[#38383e]",
                          title: g
                            ? "Rotate through 4 viral title formulas"
                            : "Xoay vòng qua 4 công thức tiêu đề triệu view",
                          children: [
                            e.jsx(ye, { className: "w-2.5 h-2.5 text-cyan-400" }),
                            e.jsxs("span", {
                              children: [
                                g ? "Rotate" : "Xoay",
                                " (",
                                (xa % (((Te = t.titles) == null ? void 0 : Te.length) || 1)) + 1,
                                "/4)",
                              ],
                            }),
                          ],
                        }),
                        e.jsxs("button", {
                          type: "button",
                          onClick: () => Xt("title", s),
                          className:
                            "px-2 py-0.5 rounded bg-cyan-950/60 hover:bg-cyan-900/60 text-cyan-300 catcut-micro font-medium flex items-center gap-1 transition-all cursor-pointer border border-cyan-500/30",
                          children: [
                            it === "title"
                              ? e.jsx(ze, { className: "w-2.5 h-2.5 text-emerald-400" })
                              : e.jsx(es, { className: "w-2.5 h-2.5" }),
                            e.jsx("span", {
                              children: it === "title" ? (g ? "Copied!" : "Đã chép!") : g ? "Copy" : "Chép",
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
                e.jsx("div", {
                  className:
                    "p-2 bg-[#1b1b1e] border border-[#28282c] rounded-xl text-slate-200 catcut-meta font-medium leading-snug select-all",
                  children: s,
                }),
              ],
            }),
            e.jsxs("div", {
              className: "p-3 bg-[#222226] border border-[#28282c] rounded-xl space-y-2",
              children: [
                e.jsxs("div", {
                  className: "flex items-center justify-between",
                  children: [
                    e.jsx("span", {
                      className: "catcut-micro font-bold text-amber-400 uppercase tracking-wider",
                      children: g
                        ? "AI Thumbnail Prompt (Midjourney / Flux)"
                        : "Prompt Thumbnail AI (Midjourney / Flux)",
                    }),
                    e.jsxs("button", {
                      type: "button",
                      onClick: () => {
                        var lt;
                        return Xt("thumb", ((lt = t.thumbnail) == null ? void 0 : lt.aiPrompt) || "");
                      },
                      className:
                        "px-2 py-0.5 rounded bg-amber-950/60 hover:bg-amber-900/60 text-amber-300 catcut-micro font-medium flex items-center gap-1 transition-all cursor-pointer border border-amber-500/30",
                      children: [
                        it === "thumb"
                          ? e.jsx(ze, { className: "w-2.5 h-2.5 text-emerald-400" })
                          : e.jsx(es, { className: "w-2.5 h-2.5" }),
                        e.jsx("span", {
                          children:
                            it === "thumb"
                              ? g
                                ? "Copied Prompt!"
                                : "Đã chép Prompt!"
                              : g
                                ? "Copy Prompt"
                                : "Chép Prompt",
                        }),
                      ],
                    }),
                  ],
                }),
                ((Le = t.thumbnail) == null ? void 0 : Le.textOverlay) &&
                  e.jsxs("div", {
                    className: "flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#1b1b1e] border border-[#28282c]",
                    children: [
                      e.jsx("span", {
                        className: "catcut-micro text-slate-400 font-medium",
                        children: g ? "Thumbnail Text Overlay:" : "Chữ trên Thumbnail:",
                      }),
                      e.jsx("span", {
                        className:
                          "px-2 py-0.5 bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded catcut-micro font-bold select-all tracking-wide",
                        children: t.thumbnail.textOverlay,
                      }),
                    ],
                  }),
                e.jsx("textarea", {
                  readOnly: !0,
                  rows: 4,
                  value: ((ot = t.thumbnail) == null ? void 0 : ot.aiPrompt) || "",
                  className:
                    "w-full bg-[#1b1b1e] border border-[#28282c] rounded-xl p-2 text-slate-300 catcut-micro outline-none resize-none leading-relaxed custom-scrollbar font-mono",
                }),
              ],
            }),
            e.jsxs("div", {
              className: "p-3 bg-[#222226] border border-[#28282c] rounded-xl space-y-2",
              children: [
                e.jsxs("div", {
                  className: "flex items-center justify-between",
                  children: [
                    e.jsxs("span", {
                      className:
                        "catcut-micro font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1",
                      children: [
                        e.jsx(dt, { className: "w-3 h-3 text-emerald-400" }),
                        g ? "7-Act Timestamps" : "Dấu thời gian 7 Hồi (Timestamps)",
                      ],
                    }),
                    e.jsxs("button", {
                      type: "button",
                      onClick: () => Xt("timestamps", m),
                      className:
                        "px-2 py-0.5 rounded bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-300 catcut-micro font-medium flex items-center gap-1 transition-all cursor-pointer border border-emerald-500/30",
                      children: [
                        it === "timestamps"
                          ? e.jsx(ze, { className: "w-2.5 h-2.5 text-emerald-400" })
                          : e.jsx(es, { className: "w-2.5 h-2.5" }),
                        e.jsx("span", {
                          children:
                            it === "timestamps"
                              ? g
                                ? "Copied!"
                                : "Đã chép!"
                              : g
                                ? "Copy Timestamps"
                                : "Chép Timestamps",
                        }),
                      ],
                    }),
                  ],
                }),
                e.jsx("div", {
                  className:
                    "p-2 bg-[#1b1b1e] border border-[#28282c] rounded-xl text-slate-300 catcut-micro font-mono max-h-24 overflow-y-auto custom-scrollbar whitespace-pre leading-relaxed",
                  children: m,
                }),
              ],
            }),
            e.jsxs("div", {
              className: "p-3 bg-[#222226] border border-[#28282c] rounded-xl space-y-2",
              children: [
                e.jsxs("div", {
                  className: "flex items-center justify-between",
                  children: [
                    e.jsxs("span", {
                      className:
                        "catcut-micro font-bold text-purple-400 uppercase tracking-wider flex items-center gap-1",
                      children: [
                        e.jsx(Va, { className: "w-3 h-3 text-purple-400" }),
                        g
                          ? "Full YouTube SEO Description (With Timestamps & Tags)"
                          : "Mô tả Full SEO YouTube (Kèm Timestamps & Tags)",
                      ],
                    }),
                    e.jsxs("div", {
                      className: "flex items-center gap-1.5",
                      children: [
                        e.jsxs("button", {
                          type: "button",
                          onClick: () => Xt("tags", v),
                          className:
                            "px-2 py-0.5 rounded bg-[#28282c] hover:bg-[#34343a] text-slate-300 catcut-micro font-medium flex items-center gap-1 transition-all cursor-pointer border border-[#38383e]",
                          title: g ? "Copy 15-18 YouTube Studio Tags" : "Sao chép 15–18 thẻ Tags YouTube Studio",
                          children: [
                            it === "tags"
                              ? e.jsx(ze, { className: "w-2.5 h-2.5 text-emerald-400" })
                              : e.jsx(es, { className: "w-2.5 h-2.5" }),
                            e.jsx("span", { children: "Tags" }),
                          ],
                        }),
                        e.jsxs("button", {
                          type: "button",
                          onClick: () => Xt("desc", p),
                          className:
                            "px-2 py-0.5 rounded bg-purple-950/60 hover:bg-purple-900/60 text-purple-300 catcut-micro font-medium flex items-center gap-1 transition-all cursor-pointer border border-purple-500/30",
                          children: [
                            it === "desc"
                              ? e.jsx(ze, { className: "w-2.5 h-2.5 text-emerald-400" })
                              : e.jsx(es, { className: "w-2.5 h-2.5" }),
                            e.jsx("span", {
                              children:
                                it === "desc"
                                  ? g
                                    ? "Copied Full!"
                                    : "Đã chép Full!"
                                  : g
                                    ? "Copy Description"
                                    : "Chép Mô tả",
                            }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
                e.jsx("textarea", {
                  readOnly: !0,
                  rows: 4,
                  value: p,
                  className:
                    "w-full bg-[#1b1b1e] border border-[#28282c] rounded-xl p-2 text-slate-300 catcut-micro outline-none resize-none leading-relaxed custom-scrollbar font-sans",
                }),
              ],
            }),
          ],
        });
      },
      jn = (t = !0) => {
        const s = de.map((a) => a.text).join(" "),
          m = de.length > 0 ? Wn(s, de.length, f, I, Q, n) : null,
          v = b === "custom" ? `${Math.floor(T / 60)}m ${T % 60}s` : b;
        return e.jsxs(e.Fragment, {
          children: [
            e.jsx("audio", {
              ref: xe,
              src: Fe === "custom" ? Kt || void 0 : xt || void 0,
              preload: "auto",
              onTimeUpdate: () => {
                xe.current && qt(xe.current.currentTime);
              },
              onEnded: () => Tt(!1),
              onPlay: () => Tt(!0),
              onPause: () => Tt(!1),
              onError: (a) => {
                (console.warn("[audioPreviewRef] Audio error:", a), Tt(!1));
              },
            }),
            e.jsx("audio", {
              ref: en,
              src: Ue || void 0,
              onEnded: () => As(!1),
              onPlay: () => As(!0),
              onPause: () => As(!1),
            }),
            e.jsx("input", {
              ref: Ms,
              type: "file",
              accept: "audio/*,.mp3,.wav,.m4a,.flac",
              onChange: (a) => {
                const p = a.target.files;
                p && p.length > 0 && (Za(p[0]), (a.target.value = ""));
              },
              className: "hidden",
            }),
            e.jsxs("div", {
              className: `flex-1 min-w-[340px] border-r border-[#28282c] p-3.5 flex flex-col min-h-0 bg-[#1b1b1e] overflow-hidden transition-opacity duration-300 ${de.length === 0 ? "opacity-60" : "opacity-100"}`,
              children: [
                e.jsxs("div", {
                  className: "flex items-center justify-between pb-2.5 border-b border-[#28282c] shrink-0 mb-3 h-8",
                  children: [
                    e.jsxs("div", {
                      className: "flex items-center gap-2 min-w-0",
                      children: [
                        e.jsx("span", {
                          className:
                            "w-5 h-5 rounded-full bg-[#28282c] border border-[#38383e] text-slate-300 flex items-center justify-center catcut-micro font-bold shrink-0",
                          children: "2",
                        }),
                        e.jsx("span", {
                          className: `catcut-label font-bold ${de.length > 0 ? "text-white" : "text-slate-400"}`,
                          children: "Script & Storyboard",
                        }),
                      ],
                    }),
                    de.length > 0 &&
                      e.jsxs("div", {
                        className: "flex items-center gap-1 bg-[#222226] p-0.5 rounded-xl border border-[#28282c]",
                        children: [
                          e.jsx("button", {
                            type: "button",
                            onClick: () => {
                              (Bs(X), Ds("table"));
                            },
                            className: `px-2 py-0.5 rounded catcut-micro transition-all cursor-pointer ${Qt === "table" ? "bg-[#282a35] text-white font-medium" : "text-slate-400 hover:text-slate-200"}`,
                            children: "Storyboard",
                          }),
                          e.jsx("button", {
                            type: "button",
                            onClick: () => Ds("text"),
                            className: `px-2 py-0.5 rounded catcut-micro transition-all cursor-pointer ${Qt === "text" ? "bg-[#282a35] text-white font-medium" : "text-slate-400 hover:text-slate-200"}`,
                            children: "Plain Text",
                          }),
                          e.jsxs("button", {
                            type: "button",
                            onClick: () => Ds("seo"),
                            className: `px-2 py-0.5 rounded catcut-micro transition-all cursor-pointer flex items-center gap-1 ${Qt === "seo" ? "bg-cyan-950/60 text-cyan-400 border border-cyan-500/30 font-medium" : "text-slate-400 hover:text-slate-200"}`,
                            title: "YouTube SEO & Publishing Kit",
                            children: [e.jsx(bt, { className: "w-2.5 h-2.5" }), e.jsx("span", { children: "SEO" })],
                          }),
                        ],
                      }),
                  ],
                }),
                de.length === 0
                  ? e.jsxs("div", {
                      className: "flex-1 flex flex-col items-center justify-center text-center p-6 space-y-2.5",
                      children: [
                        e.jsx("div", {
                          className:
                            "w-12 h-12 rounded-2xl bg-[#222226] border border-[#28282c] flex items-center justify-center text-slate-500 shadow-inner",
                          children: e.jsx(Ua, { className: "w-6 h-6" }),
                        }),
                        e.jsx("span", { className: "catcut-meta font-medium text-slate-400", children: "Locked" }),
                      ],
                    })
                  : e.jsxs("div", {
                      className: "flex-1 min-h-0 flex flex-col space-y-2 overflow-hidden",
                      children: [
                        m &&
                          (() => {
                            var Zt;
                            const a = b === "custom" ? T : b === "30s" ? 30 : b === "60s" ? 60 : b === "3m" ? 180 : 480,
                              g =
                                H === "discovery_process" || H === "discovery_precut"
                                  ? de.reduce((Be, Ie, Ia) => {
                                      var Ea, Ra, Pa;
                                      if (
                                        ((Ea = Ie.id) == null ? void 0 : Ea.startsWith("sent_hook")) ||
                                        ((Ra = Ie.text) == null ? void 0 : Ra.includes("Silent Hook Montage")) ||
                                        Ia === de.length - 1
                                      )
                                        return Be;
                                      const Sn =
                                        Ie.act && ((Pa = de[Ia + 1]) == null ? void 0 : Pa.act) !== Ie.act
                                          ? typeof Ie.pauseAfterSec == "number" && Ie.pauseAfterSec >= 30
                                            ? Ie.pauseAfterSec
                                            : 34.5
                                          : typeof Ie.pauseAfterSec == "number" && Ie.pauseAfterSec >= 14
                                            ? Ie.pauseAfterSec
                                            : 16.5;
                                      return Be + Sn;
                                    }, 0) + 60
                                  : 0,
                              R = Math.round(m.estSeconds + g),
                              ie = `${Math.floor(R / 60)}m ${(R % 60).toString().padStart(2, "0")}s`,
                              Te = R - a,
                              ot = Math.abs(Te) / Math.max(1, a) <= 0.15,
                              lt = Te > a * 0.15;
                            return e.jsxs("div", {
                              className: "flex flex-col gap-1.5 pt-0.5 shrink-0",
                              children: [
                                e.jsxs("div", {
                                  className: "flex items-center justify-between catcut-meta flex-wrap gap-1",
                                  children: [
                                    e.jsxs("span", {
                                      className:
                                        "catcut-meta text-slate-400 flex items-center gap-1.5 whitespace-nowrap",
                                      children: [
                                        e.jsx("span", { className: "w-1.5 h-1.5 rounded-full bg-slate-500" }),
                                        de.length,
                                        " Sentences (",
                                        m.words,
                                        " words)",
                                      ],
                                    }),
                                    e.jsxs("div", {
                                      className: "relative",
                                      ref: Ls,
                                      children: [
                                        e.jsx("button", {
                                          type: "button",
                                          disabled: Ne || D || ee || De,
                                          onClick: () => _s((Be) => !Be),
                                          className:
                                            "catcut-micro px-2 py-0.5 rounded-lg bg-[#222226] hover:bg-[#2a2a30] border border-[#28282c] hover:border-slate-500 text-slate-300 flex items-center gap-1.5 transition-all cursor-pointer select-none disabled:opacity-50 disabled:cursor-not-allowed",
                                          title: De
                                            ? "Unlock Script to translate"
                                            : "Translate script to another language",
                                          children: ee
                                            ? e.jsxs(e.Fragment, {
                                                children: [
                                                  e.jsx(ye, { className: "w-3 h-3 text-slate-400 animate-spin" }),
                                                  e.jsx("span", { children: "Translating..." }),
                                                ],
                                              })
                                            : e.jsxs(e.Fragment, {
                                                children: [
                                                  e.jsx(An, { className: "w-3 h-3 text-slate-400" }),
                                                  e.jsx("span", {
                                                    children:
                                                      ((Zt = Ha.find((Be) => Be.code === I)) == null
                                                        ? void 0
                                                        : Zt.label) ||
                                                      (I === "en"
                                                        ? "United States"
                                                        : I === "vi"
                                                          ? "Vietnamese"
                                                          : "Translate"),
                                                  }),
                                                  e.jsx(as, {
                                                    className: `w-2.5 h-2.5 text-slate-400 transition-transform ${us ? "rotate-180" : ""}`,
                                                  }),
                                                ],
                                              }),
                                        }),
                                        us &&
                                          e.jsxs("div", {
                                            className:
                                              "absolute right-0 top-full mt-1 w-36 bg-[#1b1b1e] border border-[#28282c] rounded-xl shadow-xl py-1 z-50 animate-in fade-in zoom-in-95",
                                            children: [
                                              e.jsx("div", {
                                                className:
                                                  "px-2.5 py-1 catcut-micro font-bold text-slate-500 uppercase tracking-wider border-b border-[#28282c] mb-0.5",
                                                children: "Translate to",
                                              }),
                                              e.jsx("div", {
                                                className: "max-h-52 overflow-y-auto custom-scrollbar",
                                                children: Ha.map((Be) => {
                                                  const Ie = I === Be.code;
                                                  return e.jsxs(
                                                    "button",
                                                    {
                                                      type: "button",
                                                      disabled: ee || Ie,
                                                      onClick: () => {
                                                        (_s(!1), Y(Be.code));
                                                      },
                                                      className:
                                                        "w-full px-2.5 py-1 text-left catcut-meta flex items-center justify-between transition-colors cursor-pointer text-slate-300 hover:text-white hover:bg-white/5",
                                                      children: [
                                                        e.jsx("span", { children: Be.label }),
                                                        Ie &&
                                                          e.jsx(ze, {
                                                            className: "w-3 h-3 text-[#00c8ff] shrink-0 stroke-[2.5]",
                                                          }),
                                                      ],
                                                    },
                                                    Be.code,
                                                  );
                                                }),
                                              }),
                                            ],
                                          }),
                                      ],
                                    }),
                                  ],
                                }),
                                e.jsxs("div", {
                                  className:
                                    "flex items-center justify-between px-2.5 py-1 rounded-lg bg-[#222226] border border-[#28282c] catcut-micro",
                                  children: [
                                    e.jsxs("span", {
                                      className: "text-slate-400 flex items-center gap-1.5 catcut-micro text-[11px]",
                                      children: [
                                        e.jsx("span", { children: "Est:" }),
                                        e.jsx("span", { className: "text-slate-400 font-normal", children: ie }),
                                        e.jsx("span", { className: "text-slate-500", children: "/" }),
                                        e.jsxs("span", { children: ["Target: ", v] }),
                                      ],
                                    }),
                                    ot
                                      ? e.jsx("span", {
                                          className:
                                            "text-cyan-400 bg-cyan-950/40 border border-cyan-500/30 px-1.5 py-0.5 rounded text-[10px] font-normal flex items-center gap-1",
                                          children: "✓ On Target",
                                        })
                                      : lt
                                        ? e.jsxs("span", {
                                            className:
                                              "text-cyan-400 bg-cyan-950/40 border border-cyan-500/30 px-1.5 py-0.5 rounded text-[10px] font-normal flex items-center gap-1",
                                            title: "Script is longer than target duration",
                                            children: ["+", Te, "s (Too long)"],
                                          })
                                        : e.jsxs("span", {
                                            className:
                                              "text-cyan-400 bg-cyan-950/40 border border-cyan-500/30 px-1.5 py-0.5 rounded text-[10px] font-normal flex items-center gap-1",
                                            title: "Script is shorter than target duration",
                                            children: [Te, "s (Short)"],
                                          }),
                                  ],
                                }),
                              ],
                            });
                          })(),
                        Qt === "table"
                          ? e.jsx(Ln, {
                              recapSentences: de,
                              setRecapSentences: Ee,
                              setMasterScript: J,
                              isScriptConfirmed: De,
                              timelineVideos: h,
                              scriptLanguage: I,
                              availableDialogues: Re,
                              forcedNiche: H,
                              onOpenTrimModal: (a) => Us(a),
                              onOpenAddQuoteModal: (a) => Ps(a),
                              onOpenSwapModal: (a) => Dt(a),
                              updateSentenceText: St,
                              onInvalidateAudioCache: () => {
                                (Ns(null), Ss([]), ks(0));
                              },
                            })
                          : Qt === "text"
                            ? e.jsx("div", {
                                className: "relative flex-1 min-h-0 flex flex-col",
                                children: e.jsx("textarea", {
                                  disabled: De,
                                  rows: void 0,
                                  value: X,
                                  onChange: (a) => J(a.target.value),
                                  onBlur: () => Bs(X),
                                  placeholder: "Script preview...",
                                  className: `w-full bg-[#222226] border border-[#28282c] rounded-xl p-2.5 catcut-meta placeholder-slate-500 outline-none resize-none leading-relaxed custom-scrollbar flex-1 ${De ? "text-slate-400 cursor-not-allowed opacity-80" : "text-slate-200 focus:border-slate-500"}`,
                                }),
                              })
                            : yn(),
                      ],
                    }),
                de.length > 0 &&
                  e.jsxs("div", {
                    className: "pt-2.5 mt-2 flex items-center justify-between gap-2 border-t border-[#28282c] shrink-0",
                    children: [
                      e.jsxs("button", {
                        type: "button",
                        disabled: Ne || D || De,
                        onClick: x,
                        className:
                          "h-[38px] px-3.5 rounded-lg bg-[#282a35] hover:bg-[#343542] border border-[#3c3e4d] hover:border-slate-500 text-slate-300 hover:text-white catcut-btn-text font-medium flex items-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed shrink-0",
                        title: De ? "Unlock Script in Step 2 first to edit" : "Regenerate script",
                        children: [
                          e.jsx(ye, { className: `w-3.5 h-3.5 ${D ? "animate-spin" : ""}` }),
                          e.jsx("span", { children: D ? "Writing..." : "Regenerate Script" }),
                        ],
                      }),
                      De
                        ? e.jsxs("button", {
                            type: "button",
                            onClick: () => {
                              if (yt) {
                                (Rs("Please unlock Box 3 (Unlock to Edit) first."), setTimeout(() => Rs(null), 4e3));
                                return;
                              }
                              (Rs(null), ta(!1));
                            },
                            className:
                              "h-[38px] px-3.5 rounded-lg bg-[#282a35] hover:bg-[#343542] border border-[#3c3e4d] hover:border-slate-500 text-slate-300 hover:text-white catcut-btn-text font-medium flex items-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95 shrink-0",
                            title: yt ? "Unlock Box 3 first to edit" : "Unlock script to edit text",
                            children: [
                              e.jsx(qs, { className: "w-3.5 h-3.5 text-slate-400" }),
                              e.jsx("span", { children: "Unlock Script" }),
                            ],
                          })
                        : e.jsxs("button", {
                            type: "button",
                            onClick: () => ta(!0),
                            className:
                              "h-[38px] px-3.5 rounded-lg bg-[#00c8ff] hover:bg-[#26d0ff] text-white font-medium flex items-center gap-1.5 transition-all cursor-pointer catcut-btn-text shadow-sm active:scale-95 shrink-0",
                            children: [
                              e.jsx("span", { children: "Confirm Script & Next" }),
                              e.jsx(Tn, { className: "w-3.5 h-3.5 stroke-[2.5]" }),
                            ],
                          }),
                    ],
                  }),
                ga &&
                  e.jsx("div", {
                    className:
                      "catcut-micro text-amber-400 font-mono bg-amber-950/40 border border-amber-800/50 px-2 py-1 rounded-lg text-center mt-1.5 animate-in fade-in shrink-0",
                    children: ga,
                  }),
              ],
            }),
            e.jsxs("div", {
              className: `flex-1 min-w-[340px] border-r border-[#28282c] p-3.5 flex flex-col min-h-0 bg-[#1b1b1e] overflow-hidden transition-opacity duration-300 ${De ? "opacity-100" : "opacity-60"}`,
              children: [
                e.jsx("div", {
                  className: "flex items-center justify-between pb-2.5 border-b border-[#28282c] shrink-0 mb-3 h-8",
                  children: e.jsxs("div", {
                    className: "flex items-center gap-2 min-w-0",
                    children: [
                      e.jsx("span", {
                        className:
                          "w-5 h-5 rounded-full bg-[#28282c] border border-[#38383e] text-slate-300 flex items-center justify-center catcut-micro font-bold shrink-0",
                        children: "3",
                      }),
                      e.jsx("span", {
                        className: `catcut-label font-bold ${De ? "text-white" : "text-slate-400"}`,
                        children: "Voiceover & Audio Hub",
                      }),
                    ],
                  }),
                }),
                De
                  ? e.jsxs("div", {
                      className:
                        "flex-1 min-h-0 flex flex-col justify-between overflow-y-auto custom-scrollbar space-y-3 pr-1",
                      children: [
                        e.jsxs("div", {
                          className:
                            "grid grid-cols-3 gap-1 bg-[#1b1b1e] p-1 rounded-lg border border-[#28282c] shrink-0 select-none",
                          children: [
                            e.jsxs("button", {
                              type: "button",
                              onClick: () => Wt("tts"),
                              className: `py-1.5 px-2 rounded-lg catcut-meta font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${Fe === "tts" ? "bg-[#282a35] text-cyan-300 border border-cyan-500/40 shadow-sm" : "text-slate-400 hover:text-slate-200"}`,
                              children: [
                                e.jsx(qa, { className: "w-3.5 h-3.5" }),
                                e.jsx("span", { className: "truncate", children: "AI Voiceover" }),
                              ],
                            }),
                            e.jsxs("button", {
                              type: "button",
                              onClick: () => Wt("custom"),
                              className: `py-1.5 px-2 rounded-lg catcut-meta font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${Fe === "custom" ? "bg-[#282a35] text-cyan-300 border border-cyan-500/40 shadow-sm" : "text-slate-400 hover:text-slate-200"}`,
                              children: [
                                e.jsx(Ys, { className: "w-3.5 h-3.5" }),
                                e.jsx("span", { className: "truncate", children: "Upload Audio" }),
                              ],
                            }),
                            e.jsxs("button", {
                              type: "button",
                              onClick: () => {
                                if ((Wt("clone"), re !== "vieneu" && re !== "audio8" && Ye("audio8"), _e.length > 0)) {
                                  const a = _e.find((p) => p.sampleUrl === Ue || p.name === q) || _e[0];
                                  a && (at(a.sampleUrl), nt(a.name), o(a.name));
                                }
                              },
                              className: `py-1.5 px-2 rounded-lg catcut-meta font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer ${Fe === "clone" ? "bg-[#282a35] text-cyan-300 border border-cyan-500/40 shadow-sm" : "text-slate-400 hover:text-slate-200"}`,
                              children: [
                                e.jsx(Qs, { className: "w-3.5 h-3.5" }),
                                e.jsx("span", { className: "truncate", children: "Voice Cloning" }),
                              ],
                            }),
                          ],
                        }),
                        Fe === "tts" &&
                          e.jsxs("div", {
                            className: "space-y-3 flex-1 flex flex-col justify-between",
                            children: [
                              e.jsx("div", {
                                className: `p-2.5 bg-[#1b1b1e] border border-[#28282c] rounded-xl transition-opacity ${yt ? "pointer-events-none opacity-70 select-none" : ""}`,
                                children: fn(),
                              }),
                              xt
                                ? e.jsxs("div", {
                                    className:
                                      "p-3 bg-cyan-950/20 border border-cyan-500/30 rounded-xl space-y-2 animate-in fade-in",
                                    children: [
                                      e.jsxs("div", {
                                        className: "flex items-center justify-between",
                                        children: [
                                          e.jsxs("span", {
                                            className:
                                              "catcut-micro font-medium text-slate-400 flex items-center gap-1",
                                            children: [
                                              e.jsx(Bt, { className: "w-3 h-3 text-slate-400" }),
                                              "Audio Preview",
                                            ],
                                          }),
                                          e.jsx("button", {
                                            type: "button",
                                            onClick: () => Ws(xt, "recap_voiceover.mp3"),
                                            title: "Download audio",
                                            className:
                                              "p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-[#282a35] transition-colors cursor-pointer",
                                            children: e.jsx(Xs, { className: "w-3.5 h-3.5" }),
                                          }),
                                        ],
                                      }),
                                      e.jsxs("div", {
                                        className: "flex items-center gap-2 pt-1",
                                        children: [
                                          e.jsx("button", {
                                            type: "button",
                                            onClick: () => {
                                              xe.current && (At ? xe.current.pause() : xe.current.play());
                                            },
                                            className:
                                              "w-8 h-8 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer",
                                            children: At
                                              ? e.jsx(ns, { className: "w-4 h-4 fill-current" })
                                              : e.jsx(Ze, { className: "w-4 h-4 fill-current ml-0.5" }),
                                          }),
                                          e.jsxs("div", {
                                            className: "flex-1 flex flex-col justify-center gap-1",
                                            children: [
                                              e.jsx("input", {
                                                type: "range",
                                                min: "0",
                                                max: Ct || 1,
                                                step: "0.1",
                                                value: rt,
                                                onChange: (a) => {
                                                  const p = parseFloat(a.target.value);
                                                  (qt(p), xe.current && (xe.current.currentTime = p));
                                                },
                                                className:
                                                  "w-full accent-cyan-400 h-1 bg-[#28282c] rounded cursor-pointer",
                                              }),
                                              e.jsxs("div", {
                                                className:
                                                  "flex items-center justify-between catcut-micro font-mono text-slate-400",
                                                children: [
                                                  e.jsxs("span", {
                                                    children: [
                                                      Math.floor(rt / 60),
                                                      ":",
                                                      Math.floor(rt % 60)
                                                        .toString()
                                                        .padStart(2, "0"),
                                                    ],
                                                  }),
                                                  e.jsxs("span", {
                                                    children: [
                                                      Math.floor(Ct / 60),
                                                      ":",
                                                      Math.floor(Ct % 60)
                                                        .toString()
                                                        .padStart(2, "0"),
                                                    ],
                                                  }),
                                                ],
                                              }),
                                            ],
                                          }),
                                        ],
                                      }),
                                      e.jsxs("button", {
                                        type: "button",
                                        disabled: ht || yt,
                                        onClick: rs,
                                        className:
                                          "w-full mt-1 py-1 px-2 rounded-lg bg-[#282a35] hover:bg-[#323544] border border-[#3c3e4d] text-slate-300 hover:text-white catcut-micro flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50",
                                        children: [
                                          e.jsx(ye, { className: `w-3 h-3 ${ht ? "animate-spin" : ""}` }),
                                          e.jsx("span", { children: "Re-synthesize Audio" }),
                                        ],
                                      }),
                                    ],
                                  })
                                : e.jsxs("div", {
                                    className: "p-2.5 bg-[#1b1b1e] border border-[#28282c] rounded-xl space-y-2",
                                    children: [
                                      e.jsxs("div", {
                                        className: "flex items-center justify-between",
                                        children: [
                                          e.jsx("span", {
                                            className: "catcut-label text-slate-300 font-medium",
                                            children: "Audio Synthesis",
                                          }),
                                          e.jsx("span", {
                                            className: "catcut-micro text-slate-500",
                                            children: "Auto generated on timeline assemble",
                                          }),
                                        ],
                                      }),
                                      e.jsxs("button", {
                                        type: "button",
                                        disabled: ht,
                                        onClick: rs,
                                        className:
                                          "w-full py-2 px-3 rounded-lg bg-[#2a2b36] hover:bg-[#343544] border border-cyan-500/40 text-cyan-300 font-medium catcut-btn-text flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm active:scale-95 disabled:opacity-50",
                                        children: [
                                          e.jsx(Bt, { className: "w-4 h-4" }),
                                          e.jsx("span", {
                                            children: ht ? "Synthesizing Audio (~20s)..." : "Generate & Preview Audio",
                                          }),
                                        ],
                                      }),
                                    ],
                                  }),
                            ],
                          }),
                        Fe === "custom" &&
                          e.jsx("div", {
                            className: "space-y-3 flex-1",
                            children: Kt
                              ? e.jsxs("div", {
                                  className:
                                    "p-3 bg-cyan-950/20 border border-cyan-500/30 rounded-xl space-y-2 animate-in fade-in",
                                  children: [
                                    e.jsxs("div", {
                                      className: "flex items-center justify-between",
                                      children: [
                                        e.jsxs("span", {
                                          className:
                                            "catcut-micro font-medium text-cyan-300 flex items-center gap-1 truncate max-w-[200px]",
                                          children: [
                                            e.jsx($n, { className: "w-3 h-3 text-cyan-400 shrink-0" }),
                                            e.jsx("span", { className: "truncate", children: sa || "Custom Audio" }),
                                          ],
                                        }),
                                        e.jsx("button", {
                                          type: "button",
                                          onClick: () => Ws(Kt, sa || "custom_audio.mp3"),
                                          title: "Download audio",
                                          className:
                                            "p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-[#282a35] transition-colors cursor-pointer",
                                          children: e.jsx(Xs, { className: "w-3.5 h-3.5" }),
                                        }),
                                      ],
                                    }),
                                    e.jsxs("div", {
                                      className: "flex items-center gap-2 pt-1",
                                      children: [
                                        e.jsx("button", {
                                          type: "button",
                                          onClick: () => {
                                            xe.current && (At ? xe.current.pause() : xe.current.play());
                                          },
                                          className:
                                            "w-8 h-8 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer",
                                          children: At
                                            ? e.jsx(ns, { className: "w-4 h-4 fill-current" })
                                            : e.jsx(Ze, { className: "w-4 h-4 fill-current ml-0.5" }),
                                        }),
                                        e.jsxs("div", {
                                          className: "flex-1 flex flex-col justify-center gap-1",
                                          children: [
                                            e.jsx("input", {
                                              type: "range",
                                              min: "0",
                                              max: Cs || 1,
                                              step: "0.1",
                                              value: rt,
                                              onChange: (a) => {
                                                const p = parseFloat(a.target.value);
                                                (qt(p), xe.current && (xe.current.currentTime = p));
                                              },
                                              className:
                                                "w-full accent-cyan-400 h-1 bg-[#28282c] rounded cursor-pointer",
                                            }),
                                            e.jsxs("div", {
                                              className:
                                                "flex items-center justify-between catcut-micro font-mono text-slate-400",
                                              children: [
                                                e.jsxs("span", {
                                                  children: [
                                                    Math.floor(rt / 60),
                                                    ":",
                                                    Math.floor(rt % 60)
                                                      .toString()
                                                      .padStart(2, "0"),
                                                  ],
                                                }),
                                                e.jsxs("span", {
                                                  children: [
                                                    Math.floor(Cs / 60),
                                                    ":",
                                                    Math.floor(Cs % 60)
                                                      .toString()
                                                      .padStart(2, "0"),
                                                  ],
                                                }),
                                              ],
                                            }),
                                          ],
                                        }),
                                      ],
                                    }),
                                    e.jsxs("button", {
                                      type: "button",
                                      onClick: () => {
                                        var a;
                                        return (a = Ms.current) == null ? void 0 : a.click();
                                      },
                                      className:
                                        "w-full mt-1 py-1 px-2 rounded-lg bg-[#282a35] hover:bg-[#323544] border border-[#3c3e4d] text-slate-300 hover:text-white catcut-micro flex items-center justify-center gap-1.5 transition-colors cursor-pointer",
                                      children: [
                                        e.jsx(Ys, { className: "w-3 h-3" }),
                                        e.jsx("span", { children: "Replace Audio File" }),
                                      ],
                                    }),
                                  ],
                                })
                              : e.jsxs("div", {
                                  onClick: () => {
                                    var a;
                                    return (a = Ms.current) == null ? void 0 : a.click();
                                  },
                                  className:
                                    "p-6 bg-[#1b1b1e] border-2 border-dashed border-[#28282c] hover:border-cyan-500/50 rounded-xl flex flex-col items-center justify-center text-center space-y-2 cursor-pointer transition-colors",
                                  children: [
                                    e.jsx(Ys, { className: "w-8 h-8 text-slate-500" }),
                                    e.jsxs("div", {
                                      className: "space-y-0.5",
                                      children: [
                                        e.jsx("span", {
                                          className: "catcut-meta font-medium text-slate-300",
                                          children: "Click to Upload Voice/Music",
                                        }),
                                        e.jsx("p", {
                                          className: "catcut-micro text-slate-400",
                                          children: "Supports MP3, WAV, M4A, FLAC up to 50MB",
                                        }),
                                      ],
                                    }),
                                  ],
                                }),
                          }),
                        Fe === "clone" &&
                          e.jsxs("div", {
                            className: "space-y-3 flex-1 flex flex-col justify-between",
                            children: [
                              e.jsx("div", {
                                className: `p-2.5 bg-[#1b1b1e] border border-[#28282c] rounded-xl transition-opacity ${yt ? "pointer-events-none opacity-70 select-none" : ""}`,
                                children: gn(),
                              }),
                              xt
                                ? e.jsxs("div", {
                                    className:
                                      "p-3 bg-cyan-950/20 border border-cyan-500/30 rounded-xl space-y-2 animate-in fade-in",
                                    children: [
                                      e.jsxs("div", {
                                        className: "flex items-center justify-between",
                                        children: [
                                          e.jsxs("span", {
                                            className: "catcut-micro font-medium text-cyan-300 flex items-center gap-1",
                                            children: [
                                              e.jsx(Qs, { className: "w-3 h-3 text-cyan-400" }),
                                              "Cloned Audio Preview",
                                            ],
                                          }),
                                          e.jsx("button", {
                                            type: "button",
                                            onClick: () => Ws(xt, "cloned_voiceover.mp3"),
                                            title: "Download audio",
                                            className:
                                              "p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-[#282a35] transition-colors cursor-pointer",
                                            children: e.jsx(Xs, { className: "w-3.5 h-3.5" }),
                                          }),
                                        ],
                                      }),
                                      e.jsxs("div", {
                                        className: "flex items-center gap-2 pt-1",
                                        children: [
                                          e.jsx("button", {
                                            type: "button",
                                            onClick: async () => {
                                              if (xe.current)
                                                if (At) xe.current.pause();
                                                else
                                                  try {
                                                    await xe.current.play();
                                                  } catch (a) {
                                                    (console.warn("[Cloned Audio Preview] Play error:", a), Tt(!1));
                                                  }
                                            },
                                            className:
                                              "w-8 h-8 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer",
                                            children: At
                                              ? e.jsx(ns, { className: "w-4 h-4 fill-current" })
                                              : e.jsx(Ze, { className: "w-4 h-4 fill-current ml-0.5" }),
                                          }),
                                          e.jsxs("div", {
                                            className: "flex-1 flex flex-col justify-center gap-1",
                                            children: [
                                              e.jsx("input", {
                                                type: "range",
                                                min: "0",
                                                max: Ct || 1,
                                                step: "0.1",
                                                value: rt,
                                                onChange: (a) => {
                                                  const p = parseFloat(a.target.value);
                                                  (qt(p), xe.current && (xe.current.currentTime = p));
                                                },
                                                className:
                                                  "w-full accent-cyan-400 h-1 bg-[#28282c] rounded cursor-pointer",
                                              }),
                                              e.jsxs("div", {
                                                className:
                                                  "flex items-center justify-between catcut-micro font-mono text-slate-400",
                                                children: [
                                                  e.jsxs("span", {
                                                    children: [
                                                      Math.floor(rt / 60),
                                                      ":",
                                                      Math.floor(rt % 60)
                                                        .toString()
                                                        .padStart(2, "0"),
                                                    ],
                                                  }),
                                                  e.jsxs("span", {
                                                    children: [
                                                      Math.floor(Ct / 60),
                                                      ":",
                                                      Math.floor(Ct % 60)
                                                        .toString()
                                                        .padStart(2, "0"),
                                                    ],
                                                  }),
                                                ],
                                              }),
                                            ],
                                          }),
                                        ],
                                      }),
                                      e.jsxs("button", {
                                        type: "button",
                                        disabled: ht || yt || !Ue,
                                        onClick: rs,
                                        className:
                                          "w-full mt-1 py-1 px-2 rounded-lg bg-[#282a35] hover:bg-[#323544] border border-[#3c3e4d] text-slate-300 hover:text-white catcut-micro flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50",
                                        children: [
                                          e.jsx(ye, { className: `w-3 h-3 ${ht ? "animate-spin" : ""}` }),
                                          e.jsx("span", { children: "Re-synthesize Cloned Audio" }),
                                        ],
                                      }),
                                    ],
                                  })
                                : e.jsxs("div", {
                                    className: "p-2.5 bg-[#1b1b1e] border border-[#28282c] rounded-xl space-y-2",
                                    children: [
                                      e.jsxs("div", {
                                        className: "flex items-center justify-between",
                                        children: [
                                          e.jsxs("span", {
                                            className:
                                              "catcut-label text-slate-300 font-medium flex items-center gap-1.5",
                                            children: [
                                              e.jsx(Qs, { className: "w-3.5 h-3.5 text-cyan-400" }),
                                              e.jsx("span", { children: "Voice Clone Synthesis" }),
                                            ],
                                          }),
                                          e.jsx("span", {
                                            className: "catcut-micro text-slate-500",
                                            children: Ue ? "Sample Ready" : "Upload sample first",
                                          }),
                                        ],
                                      }),
                                      e.jsxs("button", {
                                        type: "button",
                                        disabled: ht || !Ue,
                                        onClick: rs,
                                        className:
                                          "w-full py-2 px-3 rounded-lg bg-[#2a2b36] hover:bg-[#343544] border border-cyan-500/40 text-cyan-300 font-medium catcut-btn-text flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm active:scale-95 disabled:opacity-50",
                                        children: [
                                          e.jsx(Bt, { className: "w-4 h-4" }),
                                          e.jsx("span", {
                                            children: ht
                                              ? "Synthesizing Cloned Audio (~20s)..."
                                              : "Generate & Preview Cloned Voice",
                                          }),
                                        ],
                                      }),
                                    ],
                                  }),
                            ],
                          }),
                        e.jsxs("div", {
                          className: "pt-2.5 mt-2 border-t border-[#28282c] shrink-0",
                          children: [
                            yt
                              ? e.jsxs("div", {
                                  className: "flex items-center gap-2",
                                  children: [
                                    e.jsxs("button", {
                                      type: "button",
                                      onClick: () => Xa(!1),
                                      className:
                                        "flex-1 h-[38px] px-3.5 rounded-lg bg-[#282a35] hover:bg-[#343542] border border-[#3c3e4d] hover:border-slate-500 text-slate-300 hover:text-white catcut-btn-text font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95 shrink-0",
                                      title: "Unlock to edit voice, script or settings",
                                      children: [
                                        e.jsx(qs, { className: "w-3.5 h-3.5 text-slate-400" }),
                                        e.jsx("span", { children: "Unlock to Edit" }),
                                      ],
                                    }),
                                    e.jsxs("button", {
                                      type: "button",
                                      onClick: Ja,
                                      className:
                                        "h-[38px] px-3.5 rounded-lg bg-[#222226] hover:bg-[#28282c] border border-[#28282c] hover:border-slate-500 text-slate-400 hover:text-slate-200 catcut-btn-text font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95 shrink-0",
                                      title: "Start a new recap from scratch",
                                      children: [
                                        e.jsx(Js, { className: "w-3.5 h-3.5 text-slate-400" }),
                                        e.jsx("span", { children: "New Recap" }),
                                      ],
                                    }),
                                  ],
                                })
                              : (() => {
                                  const p =
                                    Ne ||
                                    D ||
                                    !(
                                      (Fe === "tts" && !!xt) ||
                                      (Fe === "custom" && !!Kt) ||
                                      (Fe === "clone" && (!!xt || !!Ue))
                                    );
                                  return e.jsxs("button", {
                                    type: "button",
                                    disabled: p,
                                    onClick: vt,
                                    className: `w-full h-[38px] px-3.5 rounded-lg font-medium flex items-center justify-center gap-2 transition-all catcut-btn-text shadow-sm ${p ? "bg-[#222226] text-slate-500 border border-[#28282c] cursor-not-allowed opacity-60" : "bg-[#00c8ff] hover:bg-[#26d0ff] text-white cursor-pointer active:scale-95"}`,
                                    children: [
                                      e.jsx(gs, { className: "w-4 h-4 fill-current" }),
                                      e.jsx("span", { children: Ne ? "Assembling..." : "Confirm & Build AI Recap" }),
                                    ],
                                  });
                                })(),
                            Ne &&
                              e.jsxs("div", {
                                className: "mt-2 space-y-1.5 p-2 rounded-xl bg-[#142028] border border-[#00c8ff]/30",
                                children: [
                                  e.jsxs("div", {
                                    className: "flex items-center justify-between catcut-micro",
                                    children: [
                                      e.jsxs("span", {
                                        className: "text-slate-200 font-medium flex items-center gap-1.5",
                                        children: [
                                          e.jsx("span", {
                                            className: "w-2 h-2 rounded-full bg-[#00c8ff] animate-ping",
                                          }),
                                          st || "Assembling timeline...",
                                        ],
                                      }),
                                      e.jsxs("span", {
                                        className: "text-[#00c8ff] font-mono font-bold",
                                        children: [tt, "%"],
                                      }),
                                    ],
                                  }),
                                  e.jsx("div", {
                                    className: "w-full h-1.5 bg-[#1b1b1e] rounded-full overflow-hidden",
                                    children: e.jsx("div", {
                                      className: "h-full bg-[#00c8ff] transition-all duration-300 rounded-full",
                                      style: { width: `${tt}%` },
                                    }),
                                  }),
                                ],
                              }),
                          ],
                        }),
                      ],
                    })
                  : e.jsxs("div", {
                      className: "flex-1 flex flex-col items-center justify-center text-center p-6 space-y-2.5",
                      children: [
                        e.jsx("div", {
                          className:
                            "w-12 h-12 rounded-2xl bg-[#222226] border border-[#28282c] flex items-center justify-center text-slate-500 shadow-inner",
                          children: e.jsx(Ua, { className: "w-6 h-6" }),
                        }),
                        e.jsx("span", { className: "catcut-meta font-medium text-slate-400", children: "Locked" }),
                      ],
                    }),
              ],
            }),
          ],
        });
      },
      wn = () =>
        e.jsxs("div", {
          className: "space-y-2 pt-2 border-t border-[#28282c]",
          children: [
            e.jsxs("label", {
              className: "flex items-center gap-2 catcut-meta text-slate-300 cursor-pointer select-none",
              children: [
                e.jsx("input", {
                  type: "checkbox",
                  checked: Qe,
                  onChange: (t) => Me(t.target.checked),
                  className:
                    "rounded border-[#28282c] text-slate-300 focus:ring-0 focus:ring-offset-0 bg-[#222226] cursor-pointer accent-slate-400",
                }),
                e.jsx("span", { children: "Auto-generate Word-by-Word Kinetic Captions" }),
              ],
            }),
            e.jsxs("label", {
              className: "flex items-center gap-2 catcut-meta text-slate-300 cursor-pointer select-none",
              children: [
                e.jsx("input", {
                  type: "checkbox",
                  checked: F,
                  onChange: (t) => E(t.target.checked),
                  className:
                    "rounded border-[#28282c] text-slate-300 focus:ring-0 focus:ring-offset-0 bg-[#222226] cursor-pointer accent-slate-400",
                }),
                e.jsx("span", { children: "Auto Ken Burns (Cinematic Slow Zoom In)" }),
              ],
            }),
          ],
        }),
      Da = he && de.length > 0,
      Nn = () => {
        const t = !zs || d;
        return e.jsxs("div", {
          className: "space-y-2 pt-1",
          children: [
            gt &&
              e.jsxs("div", {
                className:
                  "p-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 catcut-micro flex items-center gap-2",
                children: [e.jsx(Ks, { className: "w-4 h-4 shrink-0" }), e.jsx("span", { children: gt })],
              }),
            fa &&
              e.jsxs("div", {
                className:
                  "p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 catcut-micro flex items-center gap-2 animate-in fade-in",
                children: [
                  e.jsx(Ks, { className: "w-4 h-4 shrink-0 text-amber-400" }),
                  e.jsx("span", { children: fa }),
                ],
              }),
            Ne &&
              e.jsxs("div", {
                className: "space-y-1.5 p-2.5 rounded-xl bg-[#222226] border border-[#28282c]",
                children: [
                  e.jsxs("div", {
                    className: "flex items-center justify-between catcut-micro",
                    children: [
                      e.jsxs("span", {
                        className: "text-slate-200 font-medium flex items-center gap-1.5",
                        children: [
                          e.jsx("span", { className: "w-2 h-2 rounded-full bg-slate-300 animate-ping" }),
                          st || "Processing...",
                        ],
                      }),
                      e.jsxs("span", { className: "text-slate-300 font-mono font-bold", children: [tt, "%"] }),
                    ],
                  }),
                  e.jsx("div", {
                    className: "w-full h-1.5 bg-[#1b1b1e] rounded-full overflow-hidden",
                    children: e.jsx("div", {
                      className: "h-full bg-slate-300 transition-all duration-300 rounded-full",
                      style: { width: `${tt}%` },
                    }),
                  }),
                ],
              }),
            Da
              ? e.jsxs("button", {
                  type: "button",
                  disabled: Ne || D || Je,
                  onClick: () => {
                    if (De) {
                      (os("Please unlock Script (Step 2) before unlocking Setup (Step 1)."),
                        setTimeout(() => os(null), 4e3));
                      return;
                    }
                    (os(null), L && L(!1));
                  },
                  className:
                    "w-full h-[38px] px-3 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer catcut-btn-text active:scale-95 shadow-sm bg-[#282a35] hover:bg-[#343542] border border-[#3c3e4d] hover:border-slate-500 text-slate-300 hover:text-white disabled:opacity-50",
                  title: De ? "Unlock Script in Step 2 first" : "Unlock setup to adjust settings or prompt",
                  children: [
                    e.jsx(qs, { className: "w-3.5 h-3.5 text-slate-400" }),
                    e.jsx("span", { className: "catcut-btn-text", children: "Unlock Setup" }),
                  ],
                })
              : e.jsxs("button", {
                  type: "button",
                  disabled: Ne || t || D || Je,
                  onClick: () => {
                    t || (os(null), x());
                  },
                  className: `w-full h-[38px] px-3 rounded-lg font-medium flex items-center justify-center gap-1.5 transition-colors active:scale-95 shadow-sm ${t ? "bg-[#1e1e22] text-slate-400 border border-[#28282c] cursor-not-allowed select-none" : "bg-[#00c8ff] hover:bg-[#26d0ff] text-white cursor-pointer catcut-btn-text disabled:opacity-50 disabled:cursor-not-allowed"}`,
                  title: zs
                    ? d
                      ? "Timeline has an active recap. Click '+ Create New' above to clear and add new media."
                      : void 0
                    : "Please drag at least 1 video to the Timeline to generate script.",
                  children: [
                    D || Je
                      ? e.jsx(ye, { className: "w-3.5 h-3.5 animate-spin text-white" })
                      : e.jsx(gs, { className: `w-3.5 h-3.5 fill-current ${t ? "text-slate-400" : "text-white"}` }),
                    e.jsx("span", {
                      className: t ? "catcut-meta font-medium text-slate-400" : "catcut-btn-text",
                      children:
                        D || Je
                          ? "Writing Script & Storyboard..."
                          : de.length === 0
                            ? "Generate Script & Storyline"
                            : "Regenerate Script & Storyline",
                    }),
                  ],
                }),
          ],
        });
      },
      Fa = (t = !1) =>
        e.jsxs("div", {
          className: `space-y-2.5 ${t ? "flex-1 flex flex-col min-h-0" : "pt-2 border-t border-[#28282c]"}`,
          children: [
            e.jsxs("div", {
              className: `flex items-center justify-between shrink-0 ${t ? "pb-2.5 border-b border-[#28282c] mb-3 h-8" : ""}`,
              children: [
                e.jsxs("div", {
                  className: "flex items-center gap-2",
                  children: [
                    e.jsx("div", {
                      className:
                        "w-5 h-5 rounded-full bg-[#28282c] border border-[#38383e] flex items-center justify-center text-slate-300 shrink-0",
                      children: e.jsx(fs, { className: "w-3 h-3 text-slate-300" }),
                    }),
                    e.jsxs("h5", {
                      className: "catcut-label font-bold text-slate-200",
                      children: ["History (", Mt.length, ")"],
                    }),
                  ],
                }),
                e.jsxs("div", {
                  className: "flex items-center gap-1.5",
                  children: [
                    Mt.length > 0 &&
                      e.jsx("button", {
                        type: "button",
                        onClick: () => ds(!0),
                        className:
                          "p-1.5 rounded-lg bg-[#222226] hover:bg-rose-500/20 border border-[#28282c] hover:border-rose-500/30 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer",
                        title: "Clear all history snapshots",
                        children: e.jsx(kt, { className: "w-3.5 h-3.5" }),
                      }),
                    na &&
                      e.jsx("button", {
                        type: "button",
                        onClick: () => na(),
                        disabled: ca,
                        className:
                          "p-1.5 rounded-lg bg-[#222226] hover:bg-[#28282c] border border-[#28282c] text-slate-300 hover:text-white transition-colors cursor-pointer",
                        title: "Refresh history",
                        children: e.jsx(ye, { className: `w-3.5 h-3.5 ${ca ? "animate-spin text-slate-300" : ""}` }),
                      }),
                  ],
                }),
              ],
            }),
            e.jsx("div", {
              className: "space-y-2 overflow-y-auto custom-scrollbar flex-1 min-h-0 pr-1",
              children:
                Mt.length > 0
                  ? Mt.map((s, m) => {
                      const v = rn === s.id;
                      return e.jsxs(
                        "div",
                        {
                          className:
                            "p-2.5 rounded-xl bg-[#222226] border border-[#28282c] hover:border-slate-500 transition-all space-y-2 select-none",
                          children: [
                            e.jsxs("div", {
                              className: "flex items-center justify-between catcut-meta text-slate-400",
                              children: [
                                e.jsxs("div", {
                                  className: "flex items-center gap-2",
                                  children: [
                                    e.jsxs("span", {
                                      className:
                                        "catcut-micro px-1.5 py-0.5 rounded bg-[#1b1b1e] border border-[#28282c] text-slate-400 font-mono",
                                      children: ["#", Mt.length - m],
                                    }),
                                    e.jsx("span", {
                                      className: "catcut-meta text-slate-400",
                                      children: new Date(s.timestamp).toLocaleDateString("vi-VN", {
                                        day: "2-digit",
                                        month: "2-digit",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      }),
                                    }),
                                  ],
                                }),
                                e.jsxs("div", {
                                  className: "flex items-center gap-2 catcut-meta text-slate-400",
                                  children: [
                                    e.jsxs("span", {
                                      className: "flex items-center gap-1",
                                      children: [
                                        e.jsx(Ot, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                                        e.jsxs("span", { children: [s.cutsCount, " cuts"] }),
                                      ],
                                    }),
                                    s.totalDuration
                                      ? e.jsxs("span", {
                                          className: "flex items-center gap-1",
                                          title: `${Number(s.totalDuration).toFixed(1)}s`,
                                          children: [
                                            e.jsx(dt, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                                            e.jsxs("span", { children: [Number(s.totalDuration).toFixed(0), "s"] }),
                                          ],
                                        })
                                      : null,
                                  ],
                                }),
                              ],
                            }),
                            e.jsxs("div", {
                              className: "flex items-center justify-between gap-1.5 pt-2 border-t border-[#28282c]",
                              children: [
                                e.jsxs("div", {
                                  className: "flex items-center gap-1.5 min-w-0",
                                  children: [
                                    e.jsxs("div", {
                                      className:
                                        "px-2 py-0.5 rounded-xl bg-[#1b1b1e] border border-[#28282c] catcut-meta text-slate-400 flex items-center gap-1 shrink-0 whitespace-nowrap",
                                      children: [
                                        e.jsx("span", { children: "Pace:" }),
                                        e.jsx("span", { children: s.pacingMode || "adaptive" }),
                                      ],
                                    }),
                                    s.targetDuration &&
                                      e.jsxs("div", {
                                        className:
                                          "px-2 py-0.5 rounded-xl bg-[#1b1b1e] border border-[#28282c] catcut-meta text-slate-400 flex items-center gap-1 shrink-0 whitespace-nowrap",
                                        children: [
                                          e.jsx("span", { children: "Target:" }),
                                          e.jsxs("span", { children: [s.targetDuration, "s"] }),
                                        ],
                                      }),
                                  ],
                                }),
                                e.jsx("div", {
                                  className: "flex items-center gap-1.5 shrink-0 ml-auto",
                                  children: v
                                    ? e.jsxs("div", {
                                        className: "flex items-center gap-1.5 animate-in fade-in",
                                        children: [
                                          e.jsx("span", {
                                            className: "catcut-meta text-red-400 font-medium",
                                            children: "Delete?",
                                          }),
                                          e.jsx("button", {
                                            type: "button",
                                            disabled: !!Is,
                                            onClick: () => un(s.id),
                                            className:
                                              "px-2 py-1 bg-red-600 hover:bg-red-500 text-white rounded-lg catcut-meta font-medium transition-colors cursor-pointer",
                                            children: Is === s.id ? "..." : "Yes",
                                          }),
                                          e.jsx("button", {
                                            type: "button",
                                            onClick: () => Es(null),
                                            className:
                                              "px-2 py-1 bg-[#1b1b1e] hover:bg-[#28282c] text-slate-300 rounded-lg catcut-meta transition-colors cursor-pointer",
                                            children: "No",
                                          }),
                                        ],
                                      })
                                    : e.jsxs(e.Fragment, {
                                        children: [
                                          e.jsx("button", {
                                            type: "button",
                                            onClick: () => Es(s.id),
                                            className:
                                              "p-1 rounded-lg bg-[#1b1b1e] hover:bg-[#28282c] border border-[#28282c] text-slate-400 hover:text-red-400 transition-colors cursor-pointer",
                                            title: "Delete snapshot",
                                            children: e.jsx(kt, { className: "w-3.5 h-3.5" }),
                                          }),
                                          e.jsx("button", {
                                            type: "button",
                                            disabled: Fs === s.id,
                                            onClick: () => dn(s.id),
                                            className:
                                              "p-1 rounded-lg bg-[#1b1b1e] hover:bg-[#28282c] border border-[#28282c] hover:border-slate-500 text-slate-400 hover:text-white transition-all cursor-pointer shadow-sm disabled:opacity-50",
                                            title: "Restore recap snapshot to timeline",
                                            children: e.jsx(ut, {
                                              className: `w-3.5 h-3.5 ${Fs === s.id ? "animate-spin" : ""}`,
                                            }),
                                          }),
                                        ],
                                      }),
                                }),
                              ],
                            }),
                          ],
                        },
                        s.id,
                      );
                    })
                  : e.jsx("div", {
                      className:
                        "p-4 text-center text-slate-400 catcut-meta bg-[#222226] border border-[#28282c] rounded-xl",
                      children: "No recap snapshots yet. Run AI Recap to save generation history.",
                    }),
            }),
          ],
        }),
      kn = () =>
        Pe
          ? He.createPortal(
              e.jsx("div", {
                className:
                  "fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-3 md:p-4 animate-in fade-in duration-150",
                children: e.jsxs("div", {
                  className:
                    "w-[98vw] max-w-[1780px] h-[93vh] bg-[#1b1b1e] border border-[#28282c] rounded-2xl shadow-2xl flex flex-col overflow-hidden",
                  children: [
                    e.jsxs("div", {
                      className:
                        "h-12 border-b border-[#28282c] bg-[#1b1b1e] px-5 flex items-center justify-between shrink-0",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center gap-2.5",
                          children: [
                            e.jsx("div", {
                              className:
                                "w-7 h-7 rounded-lg bg-[#222226] flex items-center justify-center text-slate-200 border border-[#28282c]",
                              children: e.jsx(gs, { className: "w-4 h-4" }),
                            }),
                            e.jsx("h3", { className: "catcut-label font-bold text-white", children: "AI Recap" }),
                          ],
                        }),
                        e.jsxs("div", {
                          className: "flex items-center gap-2",
                          children: [
                            e.jsxs("button", {
                              type: "button",
                              disabled: !Gt || Ne || D || Je,
                              onClick: () => ls(!0),
                              className: `px-2.5 py-1 rounded-lg catcut-micro font-medium flex items-center gap-1.5 transition-all border select-none ${Gt && !Ne && !D && !Je ? "bg-[#222226] hover:bg-[#28282c] text-slate-400 hover:text-slate-200 border-[#28282c] hover:border-slate-500 cursor-pointer shadow-sm active:scale-95" : "bg-[#1b1b1e] text-slate-600 border-[#28282c] opacity-40 cursor-not-allowed"}`,
                              title: Gt
                                ? "Re-scan source footage & reset project cache"
                                : "Deep re-scan becomes available after initial recap analysis",
                              children: [
                                e.jsx(ye, {
                                  className: `w-3 h-3 ${Je ? "animate-spin text-slate-300" : "text-slate-400"}`,
                                }),
                                e.jsx("span", { children: Je ? "Re-scanning..." : "Deep Re-scan Video" }),
                              ],
                            }),
                            e.jsx("button", {
                              type: "button",
                              onClick: () => Xe(!1),
                              className:
                                "p-1.5 rounded-lg bg-[#222226] hover:bg-[#28282c] text-slate-400 hover:text-white transition-all cursor-pointer border border-[#28282c]",
                              title: "Collapse to sidebar",
                              children: e.jsx(Ya, { className: "w-4 h-4" }),
                            }),
                          ],
                        }),
                      ],
                    }),
                    e.jsxs("div", {
                      className: "flex-1 min-h-0 flex overflow-hidden bg-[#1b1b1e]",
                      children: [
                        e.jsxs("div", {
                          className:
                            "w-[330px] xl:w-[340px] shrink-0 border-r border-[#28282c] flex flex-col min-h-0 bg-[#1b1b1e]",
                          children: [
                            e.jsx("div", {
                              className:
                                "mx-3.5 mt-3.5 pb-2.5 border-b border-[#28282c] shrink-0 mb-3 h-8 flex items-center justify-between",
                              children: e.jsxs("div", {
                                className: "flex items-center gap-2 min-w-0",
                                children: [
                                  e.jsx("span", {
                                    className:
                                      "w-5 h-5 rounded-full bg-[#28282c] border border-[#38383e] text-slate-300 flex items-center justify-center catcut-micro font-bold shrink-0",
                                    children: "1",
                                  }),
                                  e.jsx("span", {
                                    className: "catcut-label font-bold text-slate-200",
                                    children: "Setup & Direction",
                                  }),
                                ],
                              }),
                            }),
                            e.jsx("div", {
                              className:
                                "flex-1 min-h-0 overflow-y-auto custom-scrollbar pl-3.5 pr-1.5 pb-1 space-y-3.5",
                              children: e.jsxs("div", {
                                className: `space-y-3.5 transition-opacity ${Da ? "pointer-events-none opacity-75 select-none" : ""}`,
                                children: [$a(!0), pn(), bn(), vn(), wn()],
                              }),
                            }),
                            e.jsx("div", {
                              className: "p-3.5 pt-2.5 border-t border-[#28282c] shrink-0",
                              children: Nn(),
                            }),
                          ],
                        }),
                        jn(!0),
                        e.jsx("div", {
                          className:
                            "w-[330px] xl:w-[345px] shrink-0 p-3.5 flex flex-col min-h-0 bg-[#1b1b1e] overflow-hidden",
                          children: Fa(!0),
                        }),
                      ],
                    }),
                  ],
                }),
              }),
              document.body,
            )
          : null;
    return e.jsxs("div", {
      className: "space-y-3",
      children: [
        $a(),
        Ne &&
          e.jsxs("div", {
            className: "space-y-1.5 p-2.5 rounded-xl bg-[#222226] border border-[#28282c]",
            children: [
              e.jsxs("div", {
                className: "flex items-center justify-between catcut-micro",
                children: [
                  e.jsxs("span", {
                    className: "text-slate-200 font-medium flex items-center gap-1.5",
                    children: [
                      e.jsx("span", { className: "w-2 h-2 rounded-full bg-cyan-400 animate-ping" }),
                      st || "Processing...",
                    ],
                  }),
                  e.jsxs("span", { className: "text-cyan-300 font-mono font-bold", children: [tt, "%"] }),
                ],
              }),
              e.jsx("div", {
                className: "w-full h-1.5 bg-[#1b1b1e] rounded-full overflow-hidden",
                children: e.jsx("div", {
                  className: "h-full bg-cyan-400 transition-all duration-300 rounded-full",
                  style: { width: `${tt}%` },
                }),
              }),
            ],
          }),
        e.jsxs("button", {
          type: "button",
          onClick: () => Xe(!0),
          className:
            "w-full py-2 px-3 rounded-lg bg-[#00c8ff] hover:bg-[#26d0ff] text-white font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer catcut-btn-text active:scale-95 shadow-sm",
          children: [
            e.jsx(bt, { className: "w-3.5 h-3.5 fill-current text-white" }),
            e.jsx("span", {
              className: "catcut-btn-text text-white",
              children: Ne ? "Open Studio (Processing...)" : "Launch Studio",
            }),
          ],
        }),
        Fa(!1),
        kn(),
        cn &&
          He.createPortal(
            e.jsx("div", {
              className:
                "fixed inset-0 z-[999999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150",
              children: e.jsxs("div", {
                className:
                  "w-[460px] max-w-[95vw] bg-[#1b1b1e] border border-[#2e2e34] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150",
                children: [
                  e.jsxs("div", {
                    className:
                      "h-11 border-b border-[#28282c] bg-[#222226] px-4 flex items-center justify-between shrink-0",
                    children: [
                      e.jsxs("div", {
                        className: "flex items-center gap-2",
                        children: [
                          e.jsx(Ks, { className: "w-4 h-4 text-amber-400" }),
                          e.jsx("h4", {
                            className: "catcut-label font-semibold text-white leading-none",
                            children: "Deep Re-scan Source Video?",
                          }),
                        ],
                      }),
                      e.jsx("button", {
                        type: "button",
                        onClick: () => ls(!1),
                        className:
                          "p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#28282c] transition-colors cursor-pointer",
                        children: e.jsx(Ht, { className: "w-4 h-4" }),
                      }),
                    ],
                  }),
                  e.jsxs("div", {
                    className: "p-4 space-y-3.5 catcut-meta text-slate-300 leading-relaxed",
                    children: [
                      e.jsxs("div", {
                        className: "space-y-1.5",
                        children: [
                          e.jsx("p", {
                            className: "font-medium text-slate-200",
                            children: "This action will completely clear:",
                          }),
                          e.jsxs("ul", {
                            className: "list-disc list-inside text-slate-400 space-y-0.5 text-xs",
                            children: [
                              e.jsx("li", { children: "Cached visual scene metadata & AI video index" }),
                              e.jsx("li", { children: "Current storyboard and narration script" }),
                            ],
                          }),
                        ],
                      }),
                      e.jsxs("div", {
                        className:
                          "p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-200/90 text-xs space-y-1",
                        children: [
                          e.jsx("p", {
                            className: "font-medium text-amber-300 flex items-center gap-1.5",
                            children: e.jsx("span", { children: "⚠️ Important Notice" }),
                          }),
                          e.jsx("p", {
                            children: "• The system will re-upload and re-analyze your source video from scratch.",
                          }),
                          e.jsx("p", {
                            children:
                              "• This operation consumes a significant amount of API video tokens and may take 30–45 seconds.",
                          }),
                        ],
                      }),
                      e.jsx("p", {
                        className: "text-xs text-slate-400",
                        children: "Are you sure you want to proceed?",
                      }),
                    ],
                  }),
                  e.jsxs("div", {
                    className:
                      "border-t border-[#28282c] bg-[#161619] px-4 py-3 flex items-center justify-end gap-2 shrink-0",
                    children: [
                      e.jsx("button", {
                        type: "button",
                        onClick: () => ls(!1),
                        className:
                          "px-3 py-1.5 rounded-lg bg-[#222226] hover:bg-[#28282c] text-slate-300 hover:text-white border border-[#28282c] catcut-btn-text transition-colors cursor-pointer",
                        children: "Cancel",
                      }),
                      e.jsxs("button", {
                        type: "button",
                        onClick: async () => {
                          (ls(!1), await ws());
                        },
                        className:
                          "px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium catcut-btn-text shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95",
                        children: [
                          e.jsx(ye, { className: "w-3.5 h-3.5" }),
                          e.jsx("span", { children: "Clear Cache & Re-scan" }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            }),
            document.body,
          ),
        on &&
          He.createPortal(
            e.jsx("div", {
              className:
                "fixed inset-0 z-[999999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150",
              children: e.jsxs("div", {
                className:
                  "w-[380px] max-w-[95vw] bg-[#1b1b1e] border border-[#2e2e34] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150",
                children: [
                  e.jsxs("div", {
                    className:
                      "h-11 border-b border-[#28282c] bg-[#222226] px-4 flex items-center justify-between shrink-0",
                    children: [
                      e.jsxs("div", {
                        className: "flex items-center gap-2",
                        children: [
                          e.jsx(kt, { className: "w-4 h-4 text-rose-400" }),
                          e.jsx("h4", {
                            className: "catcut-label font-semibold text-white leading-none",
                            children: "Clear All History?",
                          }),
                        ],
                      }),
                      e.jsx("button", {
                        type: "button",
                        onClick: () => ds(!1),
                        className:
                          "p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#28282c] transition-colors cursor-pointer",
                        children: e.jsx(Ht, { className: "w-4 h-4" }),
                      }),
                    ],
                  }),
                  e.jsxs("div", {
                    className: "p-4 catcut-meta text-slate-300 text-xs leading-relaxed",
                    children: [
                      "This will permanently delete all ",
                      Mt.length,
                      " saved recap restore snapshots. Your current timeline clips and visual cache will not be affected.",
                    ],
                  }),
                  e.jsxs("div", {
                    className:
                      "border-t border-[#28282c] bg-[#161619] px-4 py-3 flex items-center justify-end gap-2 shrink-0",
                    children: [
                      e.jsx("button", {
                        type: "button",
                        onClick: () => ds(!1),
                        className:
                          "px-3 py-1.5 rounded-lg bg-[#222226] hover:bg-[#28282c] text-slate-300 hover:text-white border border-[#28282c] catcut-btn-text transition-colors cursor-pointer",
                        children: "Cancel",
                      }),
                      e.jsx("button", {
                        type: "button",
                        onClick: async () => {
                          (ds(!1), ea && (await ea()));
                        },
                        className:
                          "px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium catcut-btn-text shadow-sm transition-colors cursor-pointer active:scale-95",
                        children: "Clear All Snapshots",
                      }),
                    ],
                  }),
                ],
              }),
            }),
            document.body,
          ),
        pe &&
          He.createPortal(
            e.jsx("div", {
              className:
                "fixed inset-0 z-[9999999] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150",
              onClick: () => Dt(null),
              children: e.jsxs("div", {
                className:
                  "w-[520px] max-w-[95vw] bg-[#1c1c20] border border-[#2e2e34] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[82vh] animate-in zoom-in-95 duration-150",
                onClick: (t) => t.stopPropagation(),
                children: [
                  e.jsxs("div", {
                    className:
                      "h-12 border-b border-[#28282c] bg-[#222226] px-4 flex items-center justify-between shrink-0",
                    children: [
                      e.jsxs("div", {
                        className: "flex items-center gap-2",
                        children: [
                          e.jsx(ye, { className: "w-4 h-4 text-cyan-400" }),
                          e.jsx("h4", {
                            className: "catcut-label font-bold text-white leading-none",
                            children: pe.audioSource === "AI_VOICE" ? "Swap AI Voice Bridge" : "Swap Original Dialogue",
                          }),
                          pe.act
                            ? e.jsxs("span", {
                                className:
                                  "catcut-micro font-medium text-cyan-300 bg-cyan-950/70 border border-cyan-800/60 px-2 py-0.5 rounded",
                                children: ["Act ", pe.act],
                              })
                            : null,
                        ],
                      }),
                      e.jsx("button", {
                        type: "button",
                        onClick: () => Dt(null),
                        className:
                          "p-1 rounded-lg text-slate-400 hover:text-white hover:bg-[#28282c] transition-colors cursor-pointer",
                        title: "Close",
                        children: e.jsx(Ht, { className: "w-4 h-4" }),
                      }),
                    ],
                  }),
                  e.jsx("div", {
                    className: "px-4 py-2.5 bg-[#17171a] border-b border-[#28282c] text-slate-400 catcut-micro",
                    children:
                      pe.audioSource === "AI_VOICE"
                        ? "Select an alternate viral hook/bridge variant (pre-aligned with scene transitions):"
                        : `Select an alternate spoken quote from footage matching Act ${pe.act || "candidates"}:`,
                  }),
                  e.jsx("div", {
                    className: "p-3.5 space-y-2 overflow-y-auto custom-scrollbar flex-1 min-h-0 bg-[#17171a]/50",
                    children:
                      pe.audioSource === "AI_VOICE"
                        ? (() => {
                            const t = de.findIndex((m) => m.id === pe.id);
                            return Rn({
                              sentenceIndex: t >= 0 ? t : 0,
                              totalSentences: de.length,
                              act: pe.act,
                              language: I,
                              currentText: pe.text,
                              allSentences: de,
                            }).map((m) => {
                              const v = m.text.trim().toLowerCase() === pe.text.trim().toLowerCase();
                              return e.jsxs(
                                "div",
                                {
                                  onClick: () => {
                                    (St(pe.id, m.text), Dt(null));
                                  },
                                  className: `p-3 rounded-xl border transition-all cursor-pointer space-y-2 select-none ${v ? "bg-cyan-950/40 border-cyan-500/70 shadow-sm ring-1 ring-cyan-500/30" : "bg-[#222226] border-[#28282c] hover:border-slate-500 hover:bg-[#28282e]"}`,
                                  children: [
                                    e.jsxs("div", {
                                      className: "flex items-center justify-between gap-2",
                                      children: [
                                        e.jsx("div", {
                                          className: "flex items-center gap-1.5 min-w-0 flex-wrap",
                                          children: e.jsx("span", {
                                            className:
                                              "catcut-micro font-medium text-slate-300 bg-[#1b1b1e] border border-[#28282c] px-1.5 py-0.5 rounded truncate",
                                            children: m.style,
                                          }),
                                        }),
                                        v
                                          ? e.jsxs("span", {
                                              className:
                                                "catcut-micro font-medium text-cyan-300 bg-cyan-900/60 border border-cyan-700/60 px-2 py-0.5 rounded flex items-center gap-1 shrink-0",
                                              children: [e.jsx(ze, { className: "w-3 h-3 text-cyan-400" }), " Active"],
                                            })
                                          : e.jsx("span", {
                                              className:
                                                "catcut-micro text-slate-500 hover:text-cyan-300 transition-colors shrink-0",
                                              children: "Click to select",
                                            }),
                                      ],
                                    }),
                                    e.jsxs("p", {
                                      className: "catcut-meta text-slate-200 italic leading-relaxed",
                                      children: ['"', m.text, '"'],
                                    }),
                                  ],
                                },
                                m.id,
                              );
                            });
                          })()
                        : (() => {
                            const t = Re.filter((v) => (pe.act ? v.act === pe.act : !0)),
                              s = new Set(),
                              m = t.filter((v) => {
                                const a = (v.text || "")
                                    .trim()
                                    .toLowerCase()
                                    .replace(/[^a-z0-9]/g, ""),
                                  p = Math.round(v.startSec || 0),
                                  g = `${a}_${p}`;
                                return s.has(g) ? !1 : (s.add(g), !0);
                              });
                            return m.length === 0
                              ? e.jsxs("div", {
                                  className: "py-10 text-center space-y-2",
                                  children: [
                                    e.jsx("p", {
                                      className: "catcut-meta font-medium text-slate-300",
                                      children: "No alternate dialogues available for this Act",
                                    }),
                                    e.jsxs("p", {
                                      className: "catcut-micro text-slate-500 max-w-sm mx-auto",
                                      children: [
                                        "Footage dialogue extraction did not find additional candidate sound bites for Act ",
                                        pe.act || "this act",
                                        ".",
                                      ],
                                    }),
                                  ],
                                })
                              : m.map((v, a) => {
                                  const p =
                                      v.text.trim().toLowerCase() === pe.text.trim().toLowerCase() ||
                                      (typeof pe.startSec == "number" && Math.abs(v.startSec - pe.startSec) < 0.5),
                                    g = de.findIndex(
                                      (ot) =>
                                        ot.id !== pe.id &&
                                        (ot.text.trim().toLowerCase() === v.text.trim().toLowerCase() ||
                                          (typeof ot.startSec == "number" && Math.abs(ot.startSec - v.startSec) < 0.5)),
                                    ),
                                    R = g !== -1 ? g + 1 : null,
                                    ie = Math.floor(v.startSec / 60),
                                    Te = Math.floor(v.startSec % 60),
                                    Le =
                                      v.timecode ||
                                      `${ie.toString().padStart(2, "0")}:${Te.toString().padStart(2, "0")}`;
                                  return e.jsxs(
                                    "div",
                                    {
                                      onClick: () => {
                                        (vs(pe.id, v), Dt(null));
                                      },
                                      className: `p-3 rounded-xl border transition-all cursor-pointer space-y-2 select-none ${p ? "bg-cyan-950/40 border-cyan-500/70 shadow-sm ring-1 ring-cyan-500/30" : "bg-[#222226] border-[#28282c] hover:border-slate-500 hover:bg-[#28282e]"}`,
                                      children: [
                                        e.jsxs("div", {
                                          className: "flex items-center justify-between gap-2",
                                          children: [
                                            e.jsxs("div", {
                                              className: "flex items-center gap-1.5 min-w-0 flex-wrap",
                                              children: [
                                                e.jsx("span", {
                                                  className:
                                                    "catcut-micro font-medium text-slate-300 bg-[#1b1b1e] border border-[#28282c] px-1.5 py-0.5 rounded truncate",
                                                  children: v.speaker || "Speaker",
                                                }),
                                                e.jsxs("span", {
                                                  className:
                                                    "catcut-micro text-slate-400 font-mono bg-[#1b1b1e] border border-[#28282c] px-1.5 py-0.5 rounded shrink-0",
                                                  children: ["[", Le, "]"],
                                                }),
                                                R !== null &&
                                                  e.jsxs("span", {
                                                    className:
                                                      "catcut-micro text-amber-400 font-medium bg-amber-950/40 border border-amber-800/40 px-1.5 py-0.5 rounded shrink-0",
                                                    children: ["Used in row #", R],
                                                  }),
                                              ],
                                            }),
                                            p
                                              ? e.jsxs("span", {
                                                  className:
                                                    "catcut-micro font-medium text-cyan-300 bg-cyan-900/60 border border-cyan-700/60 px-2 py-0.5 rounded flex items-center gap-1 shrink-0",
                                                  children: [
                                                    e.jsx(ze, { className: "w-3 h-3 text-cyan-400" }),
                                                    " Active",
                                                  ],
                                                })
                                              : e.jsx("span", {
                                                  className:
                                                    "catcut-micro text-slate-500 hover:text-cyan-300 transition-colors shrink-0",
                                                  children: "Click to select",
                                                }),
                                          ],
                                        }),
                                        e.jsxs("p", {
                                          className: "catcut-meta text-slate-200 italic leading-relaxed",
                                          children: ['"', v.text, '"'],
                                        }),
                                      ],
                                    },
                                    a,
                                  );
                                });
                          })(),
                  }),
                  e.jsx("div", {
                    className:
                      "border-t border-[#28282c] bg-[#161619] px-4 py-3 flex items-center justify-end gap-2 shrink-0",
                    children: e.jsx("button", {
                      type: "button",
                      onClick: () => Dt(null),
                      className:
                        "px-3.5 py-1.5 rounded-lg bg-[#222226] hover:bg-[#28282c] text-slate-300 hover:text-white border border-[#28282c] catcut-btn-text transition-colors cursor-pointer",
                      children: "Cancel",
                    }),
                  }),
                ],
              }),
            }),
            document.body,
          ),
        va !== null &&
          e.jsx(_n, {
            act: va,
            availableDialogues: Re,
            recapSentences: de,
            onClose: () => Ps(null),
            onSelectQuote: (t, s) => ln(t, s),
          }),
        Vs &&
          (H === "discovery_process" || H === "discovery_precut"
            ? e.jsx(Un, {
                sentence: Vs,
                timelineVideos: h,
                safeScenePool: Se,
                onClose: () => Us(null),
                onSaveTrim: ya,
                cuttingPace: C,
                adaptiveMaxDuration: c,
                customPacingType: te,
                customPaceDuration: ce,
                customMinDuration: ge,
                customMaxDuration: j,
              })
            : e.jsx(Pn, { sentence: Vs, timelineVideos: h, onClose: () => Us(null), onSaveTrim: ya })),
        e.jsx(Fn, {
          isOpen: tn,
          onClose: () => is(!1),
          initialTab: sn,
          engineId: re,
          selectedVoice: {
            id: q,
            name: $s || q,
            gender: "Male",
            age: "Young",
            language: I === "vi" ? "Vietnamese" : "English",
            accent: "",
            description: "",
            tags: [],
            avatarLetter: (q || "V").charAt(0).toUpperCase(),
            avatarBg: "bg-cyan-600",
            engineId: re,
          },
          onSelectVoice: (t) => {
            var m;
            t.accent === "Clone" || ((m = t.tags) == null ? void 0 : m.includes("VOICE_CLONE")) || !!t.sampleUrl
              ? (Wt("clone"),
                t.sampleUrl && at(t.sampleUrl),
                nt(t.name),
                o(t.name),
                ua(`${t.name} (${t.gender})`),
                re !== "vieneu" && re !== "audio8" && Ye("audio8"))
              : (Wt("tts"), t.engineId && Ye(t.engineId), o(t.id), ua(`${t.name} (${t.gender})`));
          },
        }),
      ],
    });
  },
  Ga = (r, h) => {
    switch (r) {
      case "adaptive":
      case "flexible":
        return `Adaptive${h != null && h.adaptiveMaxDuration ? ` (Max ${Number(h.adaptiveMaxDuration).toFixed(1)}s)` : ""}`;
      case "short":
      case "fast":
        return "Short (1.0-2.0s)";
      case "medium":
      case "balanced":
        return "Medium (2.0-3.5s)";
      case "long":
        return "Long (3.5-5.0s)";
      case "ultra_fast":
        return "Ultra (1.0-1.5s)";
      case "custom":
        return (h == null ? void 0 : h.customPacingType) === "range" &&
          h != null &&
          h.customMinDuration &&
          h != null &&
          h.customMaxDuration
          ? `Custom (${h.customMinDuration}-${h.customMaxDuration}s)`
          : h != null && h.customPacingDuration
            ? `Custom (${h.customPacingDuration}s)`
            : "Custom";
      default:
        return r ? r.replace("_", " ") : "Short";
    }
  },
  Wa = (r) => (r === "strict_unique" ? "Strict 1-Clip" : "Zero Frame"),
  rr = ({
    overlayClips: r,
    handleAiClipping: h,
    handleReClipping: S,
    isExecutingCommand: M = !1,
    aiLastResult: d = null,
    recap: y,
    clippingHistoryList: b = [],
    loadClippingHistory: A,
    restoreClippingHistory: T,
    deleteClippingHistory: P,
    isLoadingClippingHistory: C = !1,
  }) => {
    const {
        pacing: u,
        adaptiveMaxDuration: c,
        customPacingType: V,
        customPacingDuration: te,
        customMinDuration: se,
        customMaxDuration: ce,
        isAdaptiveVoice: ue,
        contextRatio: ge,
        antiRepeat: be,
        skipIntroOutro: j,
        hook: ae,
        captions: l,
        isModalOpen: _,
        hasAiClipped: W,
      } = In(),
      $ = Oe.setPacing,
      F = Oe.setAdaptiveMaxDuration,
      E = Oe.setCustomPacingType,
      B = Oe.setCustomPacingDuration,
      N = Oe.setCustomMinDuration,
      k = Oe.setCustomMaxDuration,
      O = Oe.setIsAdaptiveVoice,
      oe = Oe.setContextRatio,
      fe = Oe.setAntiRepeat,
      he = Oe.setSkipIntroOutro,
      L = Oe.setHook,
      X = Oe.setCaptions,
      [J, I] = ts.useState("clipping"),
      [ne, K] = ts.useState(!1),
      [le, z] = ts.useState(null),
      [me, H] = ts.useState(null),
      [$e, Z] = ts.useState(null),
      je = async (n) => {
        if (!(!T || le)) {
          z(n);
          try {
            await T(n);
          } finally {
            z(null);
          }
        }
      },
      Q = async (n) => {
        if (!(!P || me)) {
          H(n);
          try {
            (await P(n), Z(null));
          } finally {
            H(null);
          }
        }
      },
      we = () => {
        if (!ne) return null;
        const n = r.filter((x) => x.type === "video" || x.type === "image" || x.isCompound).length,
          w = r.filter((x) => x.type === "audio").length,
          ee =
            !(
              W ||
              r.some((x) => {
                var Y;
                return ((Y = x.id) == null ? void 0 : Y.startsWith("cut_")) || x.isCaption;
              })
            ) ||
            M ||
            _;
        return He.createPortal(
          e.jsx("div", {
            className:
              "fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 animate-in fade-in duration-150",
            children: e.jsxs("div", {
              className:
                "w-[1100px] max-w-[95vw] h-[88vh] bg-[#1b1b1e] border border-[#2e2e34] rounded-2xl shadow-2xl flex flex-col overflow-hidden",
              children: [
                e.jsxs("div", {
                  className:
                    "h-12 border-b border-[#28282c] bg-[#222226] px-5 flex items-center justify-between shrink-0",
                  children: [
                    e.jsxs("div", {
                      className: "flex items-center gap-2.5",
                      children: [
                        e.jsx("div", {
                          className:
                            "w-7 h-7 rounded-lg bg-[#282a35] flex items-center justify-center text-slate-300 border border-[#353744]",
                          children: e.jsx(bt, { className: "w-4 h-4 fill-current text-slate-300" }),
                        }),
                        e.jsx("h3", {
                          className: "catcut-label font-bold text-white leading-none",
                          children: "AI Clipping",
                        }),
                      ],
                    }),
                    e.jsx("button", {
                      type: "button",
                      onClick: () => K(!1),
                      className:
                        "p-1.5 rounded-lg bg-[#282a35] hover:bg-[#323544] text-slate-400 hover:text-white transition-all cursor-pointer",
                      title: "Collapse to sidebar",
                      children: e.jsx(Ya, { className: "w-4 h-4" }),
                    }),
                  ],
                }),
                e.jsxs("div", {
                  className: "flex-1 min-h-0 grid grid-cols-12 overflow-hidden",
                  children: [
                    e.jsxs("div", {
                      className:
                        "col-span-5 border-r border-[#28282c] p-5 overflow-y-auto flex flex-col justify-between custom-scrollbar bg-[#1b1b1e]",
                      children: [
                        e.jsxs("div", {
                          className: "space-y-4",
                          children: [
                            e.jsx("div", {
                              className:
                                "flex items-center gap-2 p-2.5 rounded-xl bg-[#222226] border border-[#28282c]",
                              children: e.jsxs("div", {
                                className: "flex items-center justify-between w-full catcut-meta",
                                children: [
                                  e.jsxs("span", {
                                    className: "flex items-center gap-1.5 catcut-meta text-slate-300 font-medium",
                                    children: [
                                      e.jsx(zt, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                                      e.jsxs("span", {
                                        children: [
                                          e.jsx("strong", { className: "text-slate-200 font-semibold", children: n }),
                                          " Video Timeline",
                                        ],
                                      }),
                                    ],
                                  }),
                                  e.jsxs("span", {
                                    className: "flex items-center gap-1.5 catcut-meta text-slate-300 font-medium",
                                    children: [
                                      e.jsx(Ot, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                                      e.jsxs("span", {
                                        children: [
                                          e.jsx("strong", { className: "text-slate-200 font-semibold", children: w }),
                                          " Audio Timeline",
                                        ],
                                      }),
                                    ],
                                  }),
                                ],
                              }),
                            }),
                            e.jsxs("div", {
                              className: "space-y-1.5",
                              children: [
                                e.jsxs("h5", {
                                  className:
                                    "catcut-heading-section text-slate-200 tracking-tight flex items-center gap-1.5",
                                  children: [
                                    e.jsx(dt, { className: "w-3.5 h-3.5 text-slate-300" }),
                                    e.jsx("span", { children: "Cutting Pace" }),
                                  ],
                                }),
                                e.jsx("div", {
                                  className: "grid grid-cols-5 gap-1.5 select-none",
                                  children: [
                                    { id: "short", label: "Short", desc: "1.0-2.0s" },
                                    { id: "medium", label: "Medium", desc: "2.0-3.5s" },
                                    { id: "long", label: "Long", desc: "3.5-5.0s" },
                                    {
                                      id: "adaptive",
                                      label: "Adaptive",
                                      desc: c === 0 || c === void 0 ? "Auto" : `Max ${c.toFixed(1)}s`,
                                    },
                                    { id: "custom", label: "Custom", desc: "" },
                                  ].map((x) => {
                                    const Y =
                                      (x.id === "short" && (u === "short" || u === "fast")) ||
                                      (x.id === "medium" &&
                                        (u === "medium" || u === "balanced" || u === "ultra_fast")) ||
                                      (x.id === "long" && u === "long") ||
                                      (x.id === "adaptive" && (u === "adaptive" || u === "flexible")) ||
                                      (x.id === "custom" && u === "custom");
                                    return e.jsxs(
                                      "button",
                                      {
                                        type: "button",
                                        onClick: () => $(x.id),
                                        className: `py-1.5 px-1 rounded-lg text-center transition-all cursor-pointer border flex flex-col items-center justify-center min-h-[44px] ${Y ? "bg-[#2a2b34] text-cyan-300 border-cyan-500/50 shadow-sm font-medium" : "bg-[#222226] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200 hover:border-slate-500"}`,
                                        children: [
                                          e.jsx("div", { className: "catcut-meta leading-tight", children: x.label }),
                                          x.desc
                                            ? e.jsx("div", {
                                                className: "catcut-micro opacity-70 leading-tight mt-0.5",
                                                children: x.desc,
                                              })
                                            : null,
                                        ],
                                      },
                                      x.id,
                                    );
                                  }),
                                }),
                                (u === "adaptive" || u === "flexible") &&
                                  e.jsxs("div", {
                                    className:
                                      "mt-2 p-2.5 bg-[#222226] border border-[#28282c] rounded-xl animate-in fade-in slide-in-from-top-1 space-y-1.5",
                                    children: [
                                      e.jsxs("div", {
                                        className: "flex items-center justify-between",
                                        children: [
                                          e.jsx("span", {
                                            className: "catcut-meta text-slate-200 font-medium",
                                            children: "Max Scene Duration",
                                          }),
                                          e.jsx("span", {
                                            className: "catcut-micro text-slate-400",
                                            children:
                                              c === 0 || c === void 0
                                                ? "Auto (1 sentence = 1 scene)"
                                                : `Split scenes longer than ${c.toFixed(1)}s`,
                                          }),
                                        ],
                                      }),
                                      e.jsxs("div", {
                                        className: "grid grid-cols-5 gap-1.5 select-none items-center",
                                        children: [
                                          e.jsx("button", {
                                            type: "button",
                                            onClick: () => (F == null ? void 0 : F(0)),
                                            className: `h-[22px] px-1 rounded text-center transition-all cursor-pointer border catcut-micro text-[11px] flex items-center justify-center ${c === 0 || c === void 0 ? "bg-[#2a2b34] text-cyan-300 border-cyan-500/50 shadow-sm font-medium" : "bg-[#1b1b1e] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200"}`,
                                            children: "Auto",
                                          }),
                                          [2, 3.5, 5].map((x) =>
                                            e.jsxs(
                                              "button",
                                              {
                                                type: "button",
                                                onClick: () => (F == null ? void 0 : F(x)),
                                                className: `h-[22px] px-1 rounded text-center transition-all cursor-pointer border catcut-micro text-[11px] flex items-center justify-center ${c === x ? "bg-[#2a2b34] text-cyan-300 border-cyan-500/50 shadow-sm font-medium" : "bg-[#1b1b1e] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200"}`,
                                                children: [x.toFixed(1), "s"],
                                              },
                                              x,
                                            ),
                                          ),
                                          e.jsxs("div", {
                                            className: `h-[22px] flex items-center justify-center gap-0.5 border rounded px-1 transition-all ${c !== void 0 && c > 0 && ![2, 3.5, 5].includes(c) ? "bg-[#2a2b34] border-cyan-500/50 text-cyan-300 shadow-sm" : "bg-[#1b1b1e] border-[#28282c] hover:border-slate-600 focus-within:border-cyan-500/50"}`,
                                            children: [
                                              e.jsx("input", {
                                                type: "number",
                                                min: "1.0",
                                                max: "15.0",
                                                step: "0.5",
                                                placeholder: "Custom",
                                                value: c === 0 || c === void 0 ? "" : c,
                                                onChange: (x) => {
                                                  const Y = parseFloat(x.target.value);
                                                  !isNaN(Y) && Y >= 0.5 && (F == null || F(Y));
                                                },
                                                className:
                                                  "w-full bg-transparent text-center font-normal catcut-micro text-[11px] text-slate-200 outline-none placeholder:text-slate-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                                              }),
                                              c !== 0 &&
                                                c !== void 0 &&
                                                e.jsx("span", {
                                                  className: "catcut-micro text-slate-400 text-[10px] shrink-0",
                                                  children: "s",
                                                }),
                                            ],
                                          }),
                                        ],
                                      }),
                                    ],
                                  }),
                                u === "custom" &&
                                  e.jsxs("div", {
                                    className:
                                      "mt-2 p-2.5 bg-[#222226] border border-[#28282c] rounded-xl animate-in fade-in slide-in-from-top-1 space-y-2",
                                    children: [
                                      e.jsxs("div", {
                                        className: "flex items-center justify-between",
                                        children: [
                                          e.jsxs("div", {
                                            className: "flex flex-col",
                                            children: [
                                              e.jsx("span", {
                                                className: "catcut-meta text-slate-200 font-medium",
                                                children: "Custom Scene Duration",
                                              }),
                                              e.jsx("span", {
                                                className: "catcut-micro text-slate-400",
                                                children:
                                                  (V || "fixed") === "range"
                                                    ? ue
                                                      ? "AI snaps to speech within range"
                                                      : "AI divides scenes randomly within range"
                                                    : ue
                                                      ? "AI targets this duration with speech-safe cuts"
                                                      : "AI strictly hard-cuts at this exact duration",
                                              }),
                                            ],
                                          }),
                                          e.jsxs("div", {
                                            className:
                                              "flex items-center bg-[#1b1b1e] p-0.5 rounded border border-[#28282c]",
                                            children: [
                                              e.jsx("button", {
                                                type: "button",
                                                onClick: () => (E == null ? void 0 : E("fixed")),
                                                className: `px-2 py-0.5 rounded catcut-micro text-[10.5px] leading-none transition-all cursor-pointer ${(V || "fixed") === "fixed" ? "bg-[#2a2b34] text-cyan-300 font-medium shadow-sm" : "text-slate-400 hover:text-slate-200"}`,
                                                children: "Fixed",
                                              }),
                                              e.jsx("button", {
                                                type: "button",
                                                onClick: () => (E == null ? void 0 : E("range")),
                                                className: `px-2 py-0.5 rounded catcut-micro text-[10.5px] leading-none transition-all cursor-pointer ${V === "range" ? "bg-[#2a2b34] text-cyan-300 font-medium shadow-sm" : "text-slate-400 hover:text-slate-200"}`,
                                                children: "Range",
                                              }),
                                            ],
                                          }),
                                        ],
                                      }),
                                      (V || "fixed") === "fixed"
                                        ? e.jsxs("div", {
                                            className: "flex items-center justify-between pt-1",
                                            children: [
                                              e.jsx("span", {
                                                className: "catcut-micro text-slate-400",
                                                children: "Target Duration",
                                              }),
                                              e.jsxs("div", {
                                                className: "flex items-center gap-1.5",
                                                children: [
                                                  e.jsx("input", {
                                                    type: "number",
                                                    min: "0.3",
                                                    max: "15.0",
                                                    step: "0.1",
                                                    value: te || 3,
                                                    onChange: (x) => {
                                                      const Y = parseFloat(x.target.value);
                                                      isNaN(Y) || B(Y);
                                                    },
                                                    className:
                                                      "h-[22px] w-12 bg-[#1b1b1e] border border-[#28282c] rounded px-1 text-slate-200 text-center font-normal catcut-micro text-[11px] outline-none focus:border-cyan-500/50 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                                                  }),
                                                  e.jsx("span", {
                                                    className: "catcut-micro text-slate-400",
                                                    children: "sec",
                                                  }),
                                                ],
                                              }),
                                            ],
                                          })
                                        : e.jsxs("div", {
                                            className: "flex items-center justify-between pt-1 gap-2",
                                            children: [
                                              e.jsxs("div", {
                                                className: "flex items-center gap-1.5",
                                                children: [
                                                  e.jsx("span", {
                                                    className: "catcut-micro text-slate-400",
                                                    children: "Min",
                                                  }),
                                                  e.jsx("input", {
                                                    type: "number",
                                                    min: "0.3",
                                                    max: "15.0",
                                                    step: "0.5",
                                                    value: se || 2,
                                                    onChange: (x) => {
                                                      const Y = parseFloat(x.target.value);
                                                      isNaN(Y) || N == null || N(Y);
                                                    },
                                                    className:
                                                      "h-[22px] w-11 bg-[#1b1b1e] border border-[#28282c] rounded px-1 text-slate-200 text-center font-normal catcut-micro text-[11px] outline-none focus:border-cyan-500/50 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                                                  }),
                                                  e.jsx("span", {
                                                    className: "catcut-micro text-slate-400",
                                                    children: "s",
                                                  }),
                                                ],
                                              }),
                                              e.jsx("span", {
                                                className: "catcut-micro text-slate-500 font-bold",
                                                children: "—",
                                              }),
                                              e.jsxs("div", {
                                                className: "flex items-center gap-1.5",
                                                children: [
                                                  e.jsx("span", {
                                                    className: "catcut-micro text-slate-400",
                                                    children: "Max",
                                                  }),
                                                  e.jsx("input", {
                                                    type: "number",
                                                    min: "0.5",
                                                    max: "20.0",
                                                    step: "0.5",
                                                    value: ce || 5,
                                                    onChange: (x) => {
                                                      const Y = parseFloat(x.target.value);
                                                      isNaN(Y) || k == null || k(Y);
                                                    },
                                                    className:
                                                      "h-[22px] w-11 bg-[#1b1b1e] border border-[#28282c] rounded px-1 text-slate-200 text-center font-normal catcut-micro text-[11px] outline-none focus:border-cyan-500/50 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                                                  }),
                                                  e.jsx("span", {
                                                    className: "catcut-micro text-slate-400",
                                                    children: "s",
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
                              className: "space-y-1.5",
                              children: [
                                e.jsxs("div", {
                                  className: "flex items-center justify-between",
                                  children: [
                                    e.jsxs("h5", {
                                      className:
                                        "catcut-heading-section text-slate-200 tracking-tight flex items-center gap-1.5",
                                      children: [
                                        e.jsx(La, { className: "w-3.5 h-3.5 text-slate-300" }),
                                        e.jsx("span", { children: "Matching Priority" }),
                                      ],
                                    }),
                                    e.jsxs("span", {
                                      className: "catcut-meta text-slate-300 font-medium",
                                      children: [ge, "% Context / ", 100 - ge, "% Vibe"],
                                    }),
                                  ],
                                }),
                                e.jsxs("div", {
                                  className: "space-y-1.5 p-2.5 bg-[#222226] border border-[#28282c] rounded-xl",
                                  children: [
                                    e.jsx("input", {
                                      type: "range",
                                      min: 15,
                                      max: 100,
                                      step: 5,
                                      value: ge,
                                      onChange: (x) => oe(parseInt(x.target.value)),
                                      className:
                                        "w-full h-1.5 bg-[#1b1b1e] rounded-lg appearance-none cursor-pointer accent-slate-400",
                                    }),
                                    e.jsxs("div", {
                                      className: "flex justify-between catcut-micro text-slate-400",
                                      children: [
                                        e.jsx("span", { children: "Artistic Vibe" }),
                                        e.jsxs("span", { children: ["Balanced (", ge, "%)"] }),
                                        e.jsx("span", { children: "Strict Context" }),
                                      ],
                                    }),
                                  ],
                                }),
                              ],
                            }),
                            e.jsxs("div", {
                              className: "grid grid-cols-2 gap-2 select-none",
                              children: [
                                e.jsxs("button", {
                                  type: "button",
                                  onClick: () => fe((x) => (x === "smart_slice" ? "strict_unique" : "smart_slice")),
                                  className: `p-2.5 rounded-xl border text-left transition-all cursor-pointer ${be === "smart_slice" ? "bg-[#2a2b34] border-slate-500 text-slate-200 shadow-sm" : "bg-[#222226] border-[#28282c] text-slate-400 hover:text-slate-200 hover:border-slate-600"}`,
                                  children: [
                                    e.jsxs("div", {
                                      className: "catcut-micro font-medium text-slate-300 flex items-center gap-1.5",
                                      children: [
                                        e.jsx(Ba, { className: "w-3.5 h-3.5 text-slate-400" }),
                                        e.jsx("span", { children: "Anti-Repeat" }),
                                      ],
                                    }),
                                    e.jsx("div", {
                                      className: "catcut-micro text-slate-400 mt-0.5 leading-tight",
                                      children: be === "smart_slice" ? "Zero Frame Overlap" : "Strict 1-Clip Only",
                                    }),
                                  ],
                                }),
                                e.jsxs("button", {
                                  type: "button",
                                  onClick: () => he((x) => !x),
                                  className: `p-2.5 rounded-xl border text-left transition-all cursor-pointer ${j ? "bg-[#2a2b34] border-slate-500 text-slate-200 shadow-sm" : "bg-[#222226] border-[#28282c] text-slate-400 hover:text-slate-200 hover:border-slate-600"}`,
                                  children: [
                                    e.jsxs("div", {
                                      className: "catcut-micro font-medium text-slate-300 flex items-center gap-1.5",
                                      children: [
                                        e.jsx(Oa, { className: "w-3 h-3 text-slate-400" }),
                                        e.jsx("span", { children: "Peak Action" }),
                                      ],
                                    }),
                                    e.jsx("div", {
                                      className: "catcut-micro text-slate-400 mt-0.5 leading-tight",
                                      children: j ? "Skip filler & idle" : "Full footage",
                                    }),
                                  ],
                                }),
                              ],
                            }),
                            e.jsxs("div", {
                              className: "space-y-2 pt-1",
                              children: [
                                e.jsxs("label", {
                                  className:
                                    "flex items-center gap-2 catcut-meta text-slate-300 cursor-pointer select-none",
                                  children: [
                                    e.jsx("input", {
                                      type: "checkbox",
                                      checked: ue,
                                      onChange: (x) => (O == null ? void 0 : O(x.target.checked)),
                                      className:
                                        "rounded border-[#28282c] text-slate-300 focus:ring-0 focus:ring-offset-0 bg-[#222226] cursor-pointer accent-slate-400",
                                    }),
                                    e.jsx("span", { children: "Adaptive Voice Snapping" }),
                                  ],
                                }),
                                e.jsxs("label", {
                                  className:
                                    "flex items-center gap-2 catcut-meta text-slate-300 cursor-pointer select-none",
                                  children: [
                                    e.jsx("input", {
                                      type: "checkbox",
                                      checked: ae,
                                      onChange: (x) => L(x.target.checked),
                                      className:
                                        "rounded border-[#28282c] text-slate-300 focus:ring-0 focus:ring-offset-0 bg-[#222226] cursor-pointer accent-slate-400",
                                    }),
                                    e.jsx("span", { children: "Prioritize opening hook" }),
                                  ],
                                }),
                                e.jsxs("label", {
                                  className:
                                    "flex items-center gap-2 catcut-meta text-slate-300 cursor-pointer select-none",
                                  children: [
                                    e.jsx("input", {
                                      type: "checkbox",
                                      checked: l,
                                      onChange: (x) => X(x.target.checked),
                                      className:
                                        "rounded border-[#28282c] text-slate-300 focus:ring-0 focus:ring-offset-0 bg-[#222226] cursor-pointer accent-slate-400",
                                    }),
                                    e.jsx("span", { children: "Auto generate subtitles" }),
                                  ],
                                }),
                              ],
                            }),
                          ],
                        }),
                        e.jsxs("div", {
                          className: "pt-4 mt-auto space-y-2",
                          children: [
                            e.jsxs("button", {
                              type: "button",
                              onClick: () => h(),
                              disabled: M || _,
                              className:
                                "w-full py-2 px-3 rounded-lg bg-[#00c8ff] hover:bg-[#26d0ff] text-white font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer catcut-btn-text active:scale-95 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed",
                              children: [
                                e.jsx(bt, { className: "w-3.5 h-3.5 fill-current text-white" }),
                                e.jsx("span", { className: "catcut-btn-text text-white", children: "AI Clipping" }),
                              ],
                            }),
                            e.jsxs("button", {
                              type: "button",
                              onClick: () => S(),
                              disabled: ee,
                              className: `w-full py-2 px-3 font-medium catcut-btn-text rounded-lg transition-all flex items-center justify-center gap-1.5 active:scale-95 border ${ee ? "bg-[#1b1b1e] text-slate-600 border border-[#28282c] opacity-40 cursor-not-allowed" : "bg-[#222226] hover:bg-[#28282c] text-slate-300 hover:text-white border border-[#28282c] hover:border-slate-500 shadow-sm cursor-pointer"}`,
                              children: [
                                e.jsx(ut, { className: "w-3.5 h-3.5" }),
                                e.jsx("span", { className: "catcut-btn-text", children: "Re-Clipping" }),
                              ],
                            }),
                          ],
                        }),
                      ],
                    }),
                    e.jsxs("div", {
                      className: "col-span-7 p-5 flex flex-col bg-[#1b1b1e] overflow-hidden",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center justify-between mb-3 shrink-0",
                          children: [
                            e.jsxs("div", {
                              className: "flex items-center gap-2",
                              children: [
                                e.jsx("div", {
                                  className:
                                    "w-6 h-6 rounded-lg bg-[#222226] flex items-center justify-center text-slate-300 border border-[#28282c]",
                                  children: e.jsx(fs, { className: "w-3.5 h-3.5 text-slate-300" }),
                                }),
                                e.jsxs("h5", {
                                  className: "catcut-heading-section text-slate-200 tracking-tight",
                                  children: ["History(", b.length, ")"],
                                }),
                              ],
                            }),
                            e.jsx("div", {
                              className: "flex items-center gap-2",
                              children:
                                A &&
                                e.jsx("button", {
                                  type: "button",
                                  onClick: () => A(),
                                  disabled: C,
                                  className:
                                    "p-1.5 rounded-lg bg-[#222226] hover:bg-[#28282c] border border-[#28282c] text-slate-300 hover:text-white transition-colors cursor-pointer",
                                  title: "Refresh history",
                                  children: e.jsx(ye, {
                                    className: `w-3.5 h-3.5 ${C ? "animate-spin text-slate-300" : ""}`,
                                  }),
                                }),
                            }),
                          ],
                        }),
                        e.jsx("div", {
                          className: "flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-1",
                          children: C
                            ? e.jsxs("div", {
                                className:
                                  "h-full flex flex-col items-center justify-center text-slate-400 catcut-meta gap-2",
                                children: [
                                  e.jsx(ye, { className: "w-6 h-6 animate-spin text-slate-300" }),
                                  e.jsx("span", { children: "Loading project history..." }),
                                ],
                              })
                            : b.length > 0
                              ? e.jsx("div", {
                                  className: "space-y-3",
                                  children: b.map((x, Y) => {
                                    const ve = le === x.id,
                                      ke = me === x.id,
                                      Se = $e === x.id;
                                    return e.jsxs(
                                      "div",
                                      {
                                        className:
                                          "p-3 bg-[#222226] hover:bg-[#26272c] border border-[#28282c] hover:border-slate-500 rounded-xl space-y-2 transition-all group shadow-sm",
                                        children: [
                                          e.jsxs("div", {
                                            className: "flex items-center justify-between gap-2",
                                            children: [
                                              e.jsxs("div", {
                                                className: "flex items-center gap-1.5 min-w-0",
                                                children: [
                                                  e.jsxs("span", {
                                                    className:
                                                      "text-xs font-medium text-slate-300 bg-[#1b1b1e] px-1.5 py-0.5 rounded border border-[#28282c] catcut-meta shrink-0",
                                                    children: ["#", b.length - Y],
                                                  }),
                                                  e.jsx("span", {
                                                    className: "text-slate-300 font-medium catcut-meta",
                                                    children: x.dateFormatted || new Date(x.timestamp).toLocaleString(),
                                                  }),
                                                ],
                                              }),
                                              e.jsxs("div", {
                                                className:
                                                  "flex items-center gap-2.5 catcut-meta font-medium text-slate-300 shrink-0",
                                                children: [
                                                  e.jsxs("span", {
                                                    className: "flex items-center gap-1",
                                                    children: [
                                                      e.jsx(zt, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                                                      e.jsxs("span", { children: [x.cutsCount, " cuts"] }),
                                                    ],
                                                  }),
                                                  e.jsxs("span", {
                                                    className: "flex items-center gap-1",
                                                    children: [
                                                      e.jsx(Ot, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                                                      e.jsxs("span", { children: [x.uniqueAssetsCount, " videos"] }),
                                                    ],
                                                  }),
                                                  x.totalDuration
                                                    ? e.jsxs("span", {
                                                        className: "flex items-center gap-1",
                                                        children: [
                                                          e.jsx(dt, {
                                                            className: "w-3.5 h-3.5 text-slate-400 shrink-0",
                                                          }),
                                                          e.jsxs("span", {
                                                            children: [x.totalDuration.toFixed(1), "s"],
                                                          }),
                                                        ],
                                                      })
                                                    : null,
                                                ],
                                              }),
                                            ],
                                          }),
                                          e.jsxs("div", {
                                            className:
                                              "flex items-center justify-between gap-2 pt-2 border-t border-[#1c1d22]",
                                            children: [
                                              e.jsxs("div", {
                                                className: "flex items-center gap-2 min-w-0",
                                                children: [
                                                  e.jsxs("div", {
                                                    className:
                                                      "px-2 py-0.5 rounded bg-[#1b1b1e] border border-[#28282c] catcut-meta text-slate-300 font-medium flex items-center gap-1.5",
                                                    children: [
                                                      e.jsx("span", { className: "text-slate-400", children: "Pace:" }),
                                                      e.jsx("span", { children: Ga(x.pacingMode, x) }),
                                                    ],
                                                  }),
                                                  e.jsxs("div", {
                                                    className:
                                                      "px-2 py-0.5 rounded bg-[#1b1b1e] border border-[#28282c] catcut-meta text-slate-300 font-medium flex items-center gap-1.5",
                                                    children: [
                                                      e.jsx("span", {
                                                        className: "text-slate-400",
                                                        children: "Matching:",
                                                      }),
                                                      e.jsxs("span", {
                                                        children: [x.contextMatchRatio ?? 75, "% Context"],
                                                      }),
                                                    ],
                                                  }),
                                                  e.jsxs("div", {
                                                    className:
                                                      "px-2 py-0.5 rounded bg-[#1b1b1e] border border-[#28282c] catcut-meta text-slate-300 font-medium flex items-center gap-1.5",
                                                    children: [
                                                      e.jsx("span", {
                                                        className: "text-slate-400",
                                                        children: "Anti-Repeat:",
                                                      }),
                                                      e.jsx("span", { children: Wa(x.antiRepeatMode) }),
                                                    ],
                                                  }),
                                                ],
                                              }),
                                              e.jsxs("div", {
                                                className: "flex items-center gap-1.5 shrink-0 ml-auto",
                                                children: [
                                                  Se
                                                    ? e.jsxs("div", {
                                                        className: "flex items-center gap-1.5 animate-in fade-in",
                                                        children: [
                                                          e.jsx("span", {
                                                            className: "catcut-meta text-red-400 font-medium",
                                                            children: "Delete?",
                                                          }),
                                                          e.jsx("button", {
                                                            type: "button",
                                                            disabled: ke,
                                                            onClick: () => Q(x.id),
                                                            className:
                                                              "px-2 py-0.5 bg-red-600 hover:bg-red-500 text-white rounded catcut-meta font-medium cursor-pointer",
                                                            children: ke ? "..." : "Yes",
                                                          }),
                                                          e.jsx("button", {
                                                            type: "button",
                                                            onClick: () => Z(null),
                                                            className:
                                                              "px-2 py-0.5 bg-[#222226] text-slate-300 hover:text-white rounded catcut-meta cursor-pointer",
                                                            children: "No",
                                                          }),
                                                        ],
                                                      })
                                                    : e.jsx("button", {
                                                        type: "button",
                                                        disabled: ke,
                                                        onClick: () => Z(x.id),
                                                        className:
                                                          "w-7 h-7 flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all cursor-pointer",
                                                        title: "Delete this snapshot",
                                                        children: e.jsx(kt, { className: "w-3.5 h-3.5" }),
                                                      }),
                                                  e.jsx("button", {
                                                    type: "button",
                                                    disabled: ve || M || _,
                                                    onClick: () => je(x.id),
                                                    className:
                                                      "w-7 h-7 rounded-lg bg-[#2a2b34] hover:bg-[#343542] text-slate-300 hover:text-white border border-[#353642] hover:border-slate-500 flex items-center justify-center transition-all cursor-pointer disabled:opacity-50 shadow-sm",
                                                    title: "Restore this generation to timeline",
                                                    children: e.jsx(ut, {
                                                      className: `w-3.5 h-3.5 text-slate-300 ${ve ? "animate-spin" : ""}`,
                                                    }),
                                                  }),
                                                ],
                                              }),
                                            ],
                                          }),
                                        ],
                                      },
                                      x.id,
                                    );
                                  }),
                                })
                              : e.jsxs("div", {
                                  className:
                                    "h-full flex flex-col items-center justify-center p-8 text-center bg-[#222226] border border-[#28282c] rounded-xl space-y-2",
                                  children: [
                                    e.jsx("div", {
                                      className:
                                        "w-10 h-10 rounded-xl bg-[#1b1b1e] border border-[#28282c] flex items-center justify-center text-slate-300",
                                      children: e.jsx(fs, { className: "w-5 h-5 text-slate-300" }),
                                    }),
                                    e.jsx("div", {
                                      className: "catcut-meta text-slate-400 font-medium",
                                      children: "No history data",
                                    }),
                                  ],
                                }),
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            }),
          }),
          document.body,
        );
      };
    return e.jsxs("div", {
      className: "flex-1 min-h-0 flex flex-col bg-[#1b1b1e] overflow-hidden",
      children: [
        e.jsxs("div", {
          className: "h-[36px] bg-[#222226] px-2.5 shrink-0 select-none flex items-center justify-between",
          children: [
            e.jsxs("div", {
              className: "flex items-center gap-1",
              children: [
                e.jsxs("button", {
                  type: "button",
                  onClick: () => I("clipping"),
                  className: `h-[22px] px-2.5 rounded-[5px] text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer select-none ${J === "clipping" ? "bg-[#282a35] text-white border border-[#3a3d4d] shadow-sm" : "text-slate-400 hover:text-slate-200 hover:bg-[#28282c] border border-transparent"}`,
                  children: [
                    e.jsx(bt, { className: "w-3.5 h-3.5 text-[#00c8ff]" }),
                    e.jsx("span", { children: "AI Clipping" }),
                  ],
                }),
                e.jsxs("button", {
                  type: "button",
                  onClick: () => I("recap"),
                  className: `h-[22px] px-2.5 rounded-[5px] text-xs font-medium flex items-center gap-1.5 transition-all cursor-pointer select-none ${J === "recap" ? "bg-[#282a35] text-white border border-[#3a3d4d] shadow-sm" : "text-slate-400 hover:text-slate-200 hover:bg-[#28282c] border border-transparent"}`,
                  children: [
                    e.jsx(gs, { className: "w-3.5 h-3.5 text-[#00c8ff]" }),
                    e.jsx("span", { children: "AI Recap" }),
                  ],
                }),
              ],
            }),
            e.jsx("button", {
              type: "button",
              onClick: () => {
                J === "clipping" ? K(!0) : y && y.setIsExpanded(!0);
              },
              className:
                "w-[22px] h-[22px] rounded-[5px] flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#28282c] transition-colors cursor-pointer",
              title: "Expand to Full Center Workspace",
              children: e.jsx(Dn, { className: "w-3.5 h-3.5" }),
            }),
          ],
        }),
        e.jsx("div", {
          className: "flex-1 min-h-0 overflow-y-auto p-3 space-y-3 custom-scrollbar bg-[#1b1b1e]",
          children:
            J === "clipping"
              ? e.jsxs(e.Fragment, {
                  children: [
                    e.jsx("div", {
                      className: "flex items-center gap-2 p-2 rounded-xl bg-[#222226] border border-transparent",
                      children: (() => {
                        const n = r.filter((D) => D.type === "video" || D.type === "image" || D.isCompound).length,
                          w = r.filter((D) => D.type === "audio").length;
                        return e.jsxs("div", {
                          className: "flex items-center justify-between w-full catcut-meta",
                          children: [
                            e.jsxs("span", {
                              className: "flex items-center gap-1.5 catcut-meta text-slate-300 font-medium",
                              children: [
                                e.jsx(zt, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                                e.jsxs("span", {
                                  children: [
                                    e.jsx("strong", { className: "text-slate-200 font-semibold", children: n }),
                                    " Video Timeline",
                                  ],
                                }),
                              ],
                            }),
                            e.jsxs("span", {
                              className: "flex items-center gap-1.5 catcut-meta text-slate-300 font-medium",
                              children: [
                                e.jsx(Ot, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                                e.jsxs("span", {
                                  children: [
                                    e.jsx("strong", { className: "text-slate-200 font-semibold", children: w }),
                                    " Audio Timeline",
                                  ],
                                }),
                              ],
                            }),
                          ],
                        });
                      })(),
                    }),
                    e.jsxs("div", {
                      className: "space-y-1.5",
                      children: [
                        e.jsxs("h5", {
                          className: "catcut-heading-section text-slate-200 tracking-tight flex items-center gap-1.5",
                          children: [
                            e.jsx(dt, { className: "w-3.5 h-3.5 text-slate-300" }),
                            e.jsx("span", { children: "Cutting Pace" }),
                          ],
                        }),
                        e.jsx("div", {
                          className: "grid grid-cols-5 gap-1.5 select-none",
                          children: [
                            { id: "short", label: "Short", desc: "1.0-2.0s" },
                            { id: "medium", label: "Medium", desc: "2.0-3.5s" },
                            { id: "long", label: "Long", desc: "3.5-5.0s" },
                            {
                              id: "adaptive",
                              label: "Adaptive",
                              desc: c === 0 || c === void 0 ? "Auto" : `Max ${c.toFixed(1)}s`,
                            },
                            { id: "custom", label: "Custom", desc: "" },
                          ].map((n) => {
                            const w =
                              (n.id === "short" && (u === "short" || u === "fast")) ||
                              (n.id === "medium" && (u === "medium" || u === "balanced" || u === "ultra_fast")) ||
                              (n.id === "long" && u === "long") ||
                              (n.id === "adaptive" && (u === "adaptive" || u === "flexible")) ||
                              (n.id === "custom" && u === "custom");
                            return e.jsxs(
                              "button",
                              {
                                type: "button",
                                onClick: () => $(n.id),
                                className: `py-1.5 px-1 rounded-lg text-center transition-all cursor-pointer border border-transparent flex flex-col items-center justify-center min-h-[44px] ${w ? "bg-[#2a2b34] text-cyan-300 font-medium" : "bg-[#222226] text-slate-400 hover:bg-[#28282c] hover:text-slate-200"}`,
                                children: [
                                  e.jsx("div", { className: "catcut-meta leading-tight", children: n.label }),
                                  n.desc
                                    ? e.jsx("div", {
                                        className: "catcut-micro opacity-70 leading-tight mt-0.5",
                                        children: n.desc,
                                      })
                                    : null,
                                ],
                              },
                              n.id,
                            );
                          }),
                        }),
                        (u === "adaptive" || u === "flexible") &&
                          e.jsxs("div", {
                            className:
                              "mt-2 p-2.5 bg-[#222226] border border-[#28282c] rounded-xl animate-in fade-in slide-in-from-top-1 space-y-1.5",
                            children: [
                              e.jsxs("div", {
                                className: "flex items-center justify-between",
                                children: [
                                  e.jsx("span", {
                                    className: "catcut-meta text-slate-200 font-medium",
                                    children: "Max Scene Duration",
                                  }),
                                  e.jsx("span", {
                                    className: "catcut-micro text-slate-400",
                                    children:
                                      c === 0 || c === void 0
                                        ? "Auto (1 sentence = 1 scene)"
                                        : `Split scenes longer than ${c.toFixed(1)}s`,
                                  }),
                                ],
                              }),
                              e.jsxs("div", {
                                className: "grid grid-cols-5 gap-1.5 select-none items-center",
                                children: [
                                  e.jsx("button", {
                                    type: "button",
                                    onClick: () => (F == null ? void 0 : F(0)),
                                    className: `h-[22px] px-1 rounded text-center transition-all cursor-pointer border catcut-micro text-[11px] flex items-center justify-center ${c === 0 || c === void 0 ? "bg-[#2a2b34] text-cyan-300 border-cyan-500/50 shadow-sm font-medium" : "bg-[#1b1b1e] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200"}`,
                                    children: "Auto",
                                  }),
                                  [2, 3.5, 5].map((n) =>
                                    e.jsxs(
                                      "button",
                                      {
                                        type: "button",
                                        onClick: () => (F == null ? void 0 : F(n)),
                                        className: `h-[22px] px-1 rounded text-center transition-all cursor-pointer border catcut-micro text-[11px] flex items-center justify-center ${c === n ? "bg-[#2a2b34] text-cyan-300 border-cyan-500/50 shadow-sm font-medium" : "bg-[#1b1b1e] text-slate-400 border-[#28282c] hover:bg-[#28282c] hover:text-slate-200"}`,
                                        children: [n.toFixed(1), "s"],
                                      },
                                      n,
                                    ),
                                  ),
                                  e.jsxs("div", {
                                    className: `h-[22px] flex items-center justify-center gap-0.5 border rounded px-1 transition-all ${c !== void 0 && c > 0 && ![2, 3.5, 5].includes(c) ? "bg-[#2a2b34] border-cyan-500/50 text-cyan-300 shadow-sm" : "bg-[#1b1b1e] border-[#28282c] hover:border-slate-600 focus-within:border-cyan-500/50"}`,
                                    children: [
                                      e.jsx("input", {
                                        type: "number",
                                        min: "1.0",
                                        max: "15.0",
                                        step: "0.5",
                                        placeholder: "Custom",
                                        value: c === 0 || c === void 0 ? "" : c,
                                        onChange: (n) => {
                                          const w = parseFloat(n.target.value);
                                          !isNaN(w) && w >= 0.5 && (F == null || F(w));
                                        },
                                        className:
                                          "w-full bg-transparent text-center font-normal catcut-micro text-[11px] text-slate-200 outline-none placeholder:text-slate-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                                      }),
                                      c !== 0 &&
                                        c !== void 0 &&
                                        e.jsx("span", {
                                          className: "catcut-micro text-slate-400 text-[10px] shrink-0",
                                          children: "s",
                                        }),
                                    ],
                                  }),
                                ],
                              }),
                            ],
                          }),
                        u === "custom" &&
                          e.jsxs("div", {
                            className:
                              "mt-2 p-2.5 bg-[#222226] border border-[#28282c] rounded-xl animate-in fade-in slide-in-from-top-1 space-y-2",
                            children: [
                              e.jsxs("div", {
                                className: "flex items-center justify-between",
                                children: [
                                  e.jsxs("div", {
                                    className: "flex flex-col",
                                    children: [
                                      e.jsx("span", {
                                        className: "catcut-meta text-slate-200 font-medium",
                                        children: "Custom Scene Duration",
                                      }),
                                      e.jsx("span", {
                                        className: "catcut-micro text-slate-400",
                                        children:
                                          (V || "fixed") === "range"
                                            ? ue
                                              ? "AI snaps to speech within range"
                                              : "AI divides scenes randomly within range"
                                            : ue
                                              ? "AI targets this duration with speech-safe cuts"
                                              : "AI strictly hard-cuts at this exact duration",
                                      }),
                                    ],
                                  }),
                                  e.jsxs("div", {
                                    className: "flex items-center bg-[#1b1b1e] p-0.5 rounded border border-[#28282c]",
                                    children: [
                                      e.jsx("button", {
                                        type: "button",
                                        onClick: () => (E == null ? void 0 : E("fixed")),
                                        className: `px-2 py-0.5 rounded catcut-micro text-[10.5px] leading-none transition-all cursor-pointer ${(V || "fixed") === "fixed" ? "bg-[#2a2b34] text-cyan-300 font-medium shadow-sm" : "text-slate-400 hover:text-slate-200"}`,
                                        children: "Fixed",
                                      }),
                                      e.jsx("button", {
                                        type: "button",
                                        onClick: () => (E == null ? void 0 : E("range")),
                                        className: `px-2 py-0.5 rounded catcut-micro text-[10.5px] leading-none transition-all cursor-pointer ${V === "range" ? "bg-[#2a2b34] text-cyan-300 font-medium shadow-sm" : "text-slate-400 hover:text-slate-200"}`,
                                        children: "Range",
                                      }),
                                    ],
                                  }),
                                ],
                              }),
                              (V || "fixed") === "fixed"
                                ? e.jsxs("div", {
                                    className: "flex items-center justify-between pt-1",
                                    children: [
                                      e.jsx("span", {
                                        className: "catcut-micro text-slate-400",
                                        children: "Target Duration",
                                      }),
                                      e.jsxs("div", {
                                        className: "flex items-center gap-1.5",
                                        children: [
                                          e.jsx("input", {
                                            type: "number",
                                            min: "0.3",
                                            max: "15.0",
                                            step: "0.1",
                                            value: te || 3,
                                            onChange: (n) => {
                                              const w = parseFloat(n.target.value);
                                              isNaN(w) || B(w);
                                            },
                                            className:
                                              "h-[22px] w-12 bg-[#1b1b1e] border border-[#28282c] rounded px-1 text-slate-200 text-center font-normal catcut-micro text-[11px] outline-none focus:border-cyan-500/50 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                                          }),
                                          e.jsx("span", { className: "catcut-micro text-slate-400", children: "sec" }),
                                        ],
                                      }),
                                    ],
                                  })
                                : e.jsxs("div", {
                                    className: "flex items-center justify-between pt-1 gap-2",
                                    children: [
                                      e.jsxs("div", {
                                        className: "flex items-center gap-1.5",
                                        children: [
                                          e.jsx("span", { className: "catcut-micro text-slate-400", children: "Min" }),
                                          e.jsx("input", {
                                            type: "number",
                                            min: "0.3",
                                            max: "15.0",
                                            step: "0.5",
                                            value: se || 2,
                                            onChange: (n) => {
                                              const w = parseFloat(n.target.value);
                                              isNaN(w) || N == null || N(w);
                                            },
                                            className:
                                              "h-[22px] w-11 bg-[#1b1b1e] border border-[#28282c] rounded px-1 text-slate-200 text-center font-normal catcut-micro text-[11px] outline-none focus:border-cyan-500/50 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                                          }),
                                          e.jsx("span", { className: "catcut-micro text-slate-400", children: "s" }),
                                        ],
                                      }),
                                      e.jsx("span", {
                                        className: "catcut-micro text-slate-500 font-bold",
                                        children: "—",
                                      }),
                                      e.jsxs("div", {
                                        className: "flex items-center gap-1.5",
                                        children: [
                                          e.jsx("span", { className: "catcut-micro text-slate-400", children: "Max" }),
                                          e.jsx("input", {
                                            type: "number",
                                            min: "0.5",
                                            max: "20.0",
                                            step: "0.5",
                                            value: ce || 5,
                                            onChange: (n) => {
                                              const w = parseFloat(n.target.value);
                                              isNaN(w) || k == null || k(w);
                                            },
                                            className:
                                              "h-[22px] w-11 bg-[#1b1b1e] border border-[#28282c] rounded px-1 text-slate-200 text-center font-normal catcut-micro text-[11px] outline-none focus:border-cyan-500/50 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
                                          }),
                                          e.jsx("span", { className: "catcut-micro text-slate-400", children: "s" }),
                                        ],
                                      }),
                                    ],
                                  }),
                            ],
                          }),
                      ],
                    }),
                    e.jsxs("div", {
                      className: "space-y-1.5",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center justify-between",
                          children: [
                            e.jsxs("h5", {
                              className:
                                "catcut-heading-section text-slate-200 tracking-tight flex items-center gap-1.5",
                              children: [
                                e.jsx(La, { className: "w-3.5 h-3.5 text-slate-300" }),
                                e.jsx("span", { children: "Matching Priority" }),
                              ],
                            }),
                            e.jsxs("span", {
                              className: "catcut-meta text-slate-300 font-medium",
                              children: [ge, "% Context / ", 100 - ge, "% Vibe"],
                            }),
                          ],
                        }),
                        e.jsxs("div", {
                          className: "space-y-1.5 p-2 bg-[#222226] border border-[#28282c] rounded-xl",
                          children: [
                            e.jsx("input", {
                              type: "range",
                              min: 15,
                              max: 100,
                              step: 5,
                              value: ge,
                              onChange: (n) => oe(parseInt(n.target.value)),
                              className:
                                "w-full h-1.5 bg-[#1b1b1e] rounded-lg appearance-none cursor-pointer accent-slate-400",
                            }),
                            e.jsxs("div", {
                              className: "flex justify-between catcut-micro text-slate-400",
                              children: [
                                e.jsx("span", { children: "Artistic Vibe" }),
                                e.jsxs("span", { children: ["Balanced (", ge, "%)"] }),
                                e.jsx("span", { children: "Strict Context" }),
                              ],
                            }),
                          ],
                        }),
                      ],
                    }),
                    e.jsxs("div", {
                      className: "grid grid-cols-2 gap-1.5 select-none",
                      children: [
                        e.jsxs("button", {
                          type: "button",
                          onClick: () => fe((n) => (n === "smart_slice" ? "strict_unique" : "smart_slice")),
                          className: `p-2 rounded-lg border border-transparent text-left transition-all cursor-pointer ${be === "smart_slice" ? "bg-[#2a2b34] text-slate-200" : "bg-[#222226] text-slate-400 hover:text-slate-200"}`,
                          children: [
                            e.jsxs("div", {
                              className: "catcut-micro font-medium text-slate-300 flex items-center gap-1.5",
                              children: [
                                e.jsx(Ba, { className: "w-3.5 h-3.5 text-slate-400" }),
                                e.jsx("span", { children: "Anti-Repeat" }),
                              ],
                            }),
                            e.jsx("div", {
                              className: "catcut-micro text-slate-400 mt-0.5 leading-tight",
                              children: be === "smart_slice" ? "Zero Frame Overlap" : "Strict 1-Clip Only",
                            }),
                          ],
                        }),
                        e.jsxs("button", {
                          type: "button",
                          onClick: () => he((n) => !n),
                          className: `p-2 rounded-lg border border-transparent text-left transition-all cursor-pointer ${j ? "bg-[#2a2b34] text-slate-200" : "bg-[#222226] text-slate-400 hover:text-slate-200"}`,
                          children: [
                            e.jsxs("div", {
                              className: "catcut-micro font-medium text-slate-300 flex items-center gap-1.5",
                              children: [
                                e.jsx(Oa, { className: "w-3 h-3 text-slate-400" }),
                                e.jsx("span", { children: "Peak Action" }),
                              ],
                            }),
                            e.jsx("div", {
                              className: "catcut-micro text-slate-400 mt-0.5 leading-tight",
                              children: j ? "Skip filler & idle" : "Full footage",
                            }),
                          ],
                        }),
                      ],
                    }),
                    e.jsxs("div", {
                      className: "space-y-1.5 pt-0.5",
                      children: [
                        e.jsxs("label", {
                          className: "flex items-center gap-2 catcut-meta text-slate-300 cursor-pointer select-none",
                          children: [
                            e.jsx("input", {
                              type: "checkbox",
                              checked: ue,
                              onChange: (n) => (O == null ? void 0 : O(n.target.checked)),
                              className:
                                "rounded border-[#28282c] text-slate-300 focus:ring-0 focus:ring-offset-0 bg-[#222226] cursor-pointer accent-slate-400",
                            }),
                            e.jsx("span", { children: "Adaptive Voice Snapping" }),
                          ],
                        }),
                        e.jsxs("label", {
                          className: "flex items-center gap-2 catcut-meta text-slate-300 cursor-pointer select-none",
                          children: [
                            e.jsx("input", {
                              type: "checkbox",
                              checked: ae,
                              onChange: (n) => L(n.target.checked),
                              className:
                                "rounded border-[#28282c] text-slate-300 focus:ring-0 focus:ring-offset-0 bg-[#222226] cursor-pointer accent-slate-400",
                            }),
                            e.jsx("span", { children: "Prioritize opening hook" }),
                          ],
                        }),
                        e.jsxs("label", {
                          className: "flex items-center gap-2 catcut-meta text-slate-300 cursor-pointer select-none",
                          children: [
                            e.jsx("input", {
                              type: "checkbox",
                              checked: l,
                              onChange: (n) => X(n.target.checked),
                              className:
                                "rounded border-[#28282c] text-slate-300 focus:ring-0 focus:ring-offset-0 bg-[#222226] cursor-pointer accent-slate-400",
                            }),
                            e.jsx("span", { children: "Auto generate subtitles" }),
                          ],
                        }),
                      ],
                    }),
                    e.jsxs("button", {
                      type: "button",
                      onClick: () => h(),
                      disabled: M || _,
                      className:
                        "w-full py-2 px-3 rounded-lg bg-[#00c8ff] hover:bg-[#26d0ff] text-white font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer catcut-btn-text active:scale-95 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed",
                      children: [
                        e.jsx(bt, { className: "w-3.5 h-3.5 fill-current text-white" }),
                        e.jsx("span", { className: "catcut-btn-text text-white", children: "AI Clipping" }),
                      ],
                    }),
                    (() => {
                      const w =
                        !(
                          W ||
                          r.some((D) => {
                            var ee;
                            return ((ee = D.id) == null ? void 0 : ee.startsWith("cut_")) || D.isCaption;
                          })
                        ) ||
                        M ||
                        _;
                      return e.jsxs("button", {
                        type: "button",
                        onClick: () => S(),
                        disabled: w,
                        className: `w-full py-2 px-3 font-medium catcut-btn-text rounded-lg transition-all flex items-center justify-center gap-1.5 active:scale-95 border ${w ? "bg-[#1b1b1e] text-slate-600 border-[#28282c] opacity-40 cursor-not-allowed" : "bg-[#222226] hover:bg-[#28282c] text-slate-300 hover:text-white border-[#28282c] hover:border-slate-500 shadow-sm cursor-pointer"}`,
                        children: [
                          e.jsx(ut, { className: "w-3.5 h-3.5" }),
                          e.jsx("span", { className: "catcut-btn-text", children: "Re-Clipping" }),
                        ],
                      });
                    })(),
                    e.jsxs("div", {
                      className: "pt-2 border-t border-[#28282c] space-y-2",
                      children: [
                        e.jsxs("div", {
                          className: "flex items-center justify-between",
                          children: [
                            e.jsxs("div", {
                              className: "flex items-center gap-1.5",
                              children: [
                                e.jsx("div", {
                                  className:
                                    "w-6 h-6 rounded-lg bg-[#222226] flex items-center justify-center text-slate-300 border border-[#28282c]",
                                  children: e.jsx(fs, { className: "w-3.5 h-3.5 text-slate-300" }),
                                }),
                                e.jsxs("h5", {
                                  className: "catcut-heading-section text-slate-200 tracking-tight",
                                  children: ["History(", b.length, ")"],
                                }),
                              ],
                            }),
                            A &&
                              e.jsx("button", {
                                type: "button",
                                onClick: () => A(),
                                disabled: C,
                                className:
                                  "p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-[#222226] transition-colors cursor-pointer",
                                title: "Refresh history",
                                children: e.jsx(ye, { className: `w-3 h-3 ${C ? "animate-spin text-slate-300" : ""}` }),
                              }),
                          ],
                        }),
                        C
                          ? e.jsxs("div", {
                              className:
                                "py-3 text-center catcut-meta text-slate-400 flex items-center justify-center gap-2",
                              children: [
                                e.jsx(ye, { className: "w-3.5 h-3.5 animate-spin text-slate-300" }),
                                e.jsx("span", { children: "Loading history..." }),
                              ],
                            })
                          : b.length > 0
                            ? e.jsx("div", {
                                className: "space-y-1.5 max-h-[260px] overflow-y-auto custom-scrollbar pr-0.5",
                                children: b.map((n, w) => {
                                  const D = le === n.id,
                                    ee = me === n.id,
                                    x = $e === n.id;
                                  return e.jsxs(
                                    "div",
                                    {
                                      className:
                                        "p-2 bg-[#222226] hover:bg-[#26272c] border border-[#28282c] hover:border-slate-500 rounded-xl transition-all space-y-1 group",
                                      children: [
                                        e.jsxs("div", {
                                          className: "flex items-center justify-between gap-1.5 leading-tight",
                                          children: [
                                            e.jsxs("div", {
                                              className: "flex items-center gap-1.5 min-w-0",
                                              children: [
                                                e.jsxs("span", {
                                                  className:
                                                    "text-xs font-medium text-slate-300 bg-[#1b1b1e] px-1.5 py-0.5 rounded border border-[#28282c] catcut-meta shrink-0",
                                                  children: ["#", b.length - w],
                                                }),
                                                e.jsx("span", {
                                                  className: "text-slate-300 font-medium catcut-meta truncate",
                                                  children: n.dateFormatted || new Date(n.timestamp).toLocaleString(),
                                                }),
                                              ],
                                            }),
                                            e.jsxs("div", {
                                              className:
                                                "flex items-center gap-2 shrink-0 catcut-meta font-medium text-slate-300",
                                              children: [
                                                e.jsxs("span", {
                                                  className: "flex items-center gap-1",
                                                  children: [
                                                    e.jsx(zt, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                                                    e.jsxs("span", { children: [n.cutsCount, " cuts"] }),
                                                  ],
                                                }),
                                                e.jsxs("span", {
                                                  className: "flex items-center gap-1",
                                                  children: [
                                                    e.jsx(Ot, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                                                    e.jsxs("span", { children: [n.uniqueAssetsCount, " videos"] }),
                                                  ],
                                                }),
                                                n.totalDuration
                                                  ? e.jsxs("span", {
                                                      className: "flex items-center gap-1",
                                                      children: [
                                                        e.jsx(dt, { className: "w-3.5 h-3.5 text-slate-400 shrink-0" }),
                                                        e.jsxs("span", { children: [n.totalDuration.toFixed(1), "s"] }),
                                                      ],
                                                    })
                                                  : null,
                                              ],
                                            }),
                                          ],
                                        }),
                                        e.jsxs("div", {
                                          className:
                                            "flex items-center justify-between gap-1.5 pt-1 border-t border-[#1c1d22]",
                                          children: [
                                            e.jsxs("div", {
                                              className: "flex items-center gap-1 min-w-0 flex-1 overflow-hidden",
                                              children: [
                                                e.jsx("span", {
                                                  className:
                                                    "px-1.5 py-0.5 rounded bg-[#1b1b1e] border border-[#28282c] catcut-meta text-slate-300 font-medium truncate",
                                                  children: Ga(n.pacingMode, n),
                                                }),
                                                e.jsxs("span", {
                                                  className:
                                                    "px-1.5 py-0.5 rounded bg-[#1b1b1e] border border-[#28282c] catcut-meta text-slate-300 font-medium shrink-0",
                                                  children: [n.contextMatchRatio ?? 75, "% Context"],
                                                }),
                                                e.jsx("span", {
                                                  className:
                                                    "px-1.5 py-0.5 rounded bg-[#1b1b1e] border border-[#28282c] catcut-meta text-slate-300 font-medium truncate",
                                                  children: Wa(n.antiRepeatMode),
                                                }),
                                              ],
                                            }),
                                            e.jsxs("div", {
                                              className: "flex items-center gap-1 shrink-0 ml-auto",
                                              children: [
                                                x
                                                  ? e.jsxs("div", {
                                                      className: "flex items-center gap-1 animate-in fade-in",
                                                      children: [
                                                        e.jsx("span", {
                                                          className: "catcut-meta text-red-400 font-medium",
                                                          children: "Del?",
                                                        }),
                                                        e.jsx("button", {
                                                          type: "button",
                                                          disabled: ee,
                                                          onClick: () => Q(n.id),
                                                          className:
                                                            "px-1.5 py-0.5 bg-red-600 hover:bg-red-500 text-white rounded catcut-meta font-medium cursor-pointer",
                                                          children: ee ? "..." : "Yes",
                                                        }),
                                                        e.jsx("button", {
                                                          type: "button",
                                                          onClick: () => Z(null),
                                                          className:
                                                            "px-1.5 py-0.5 bg-[#222226] text-slate-300 hover:text-white rounded catcut-meta cursor-pointer",
                                                          children: "No",
                                                        }),
                                                      ],
                                                    })
                                                  : e.jsx("button", {
                                                      type: "button",
                                                      disabled: ee,
                                                      onClick: () => Z(n.id),
                                                      className:
                                                        "w-[22px] h-[22px] flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded transition-all cursor-pointer opacity-70 group-hover:opacity-100",
                                                      title: "Delete snapshot",
                                                      children: e.jsx(kt, { className: "w-3.5 h-3.5" }),
                                                    }),
                                                e.jsx("button", {
                                                  type: "button",
                                                  disabled: D || M || _,
                                                  onClick: () => je(n.id),
                                                  className:
                                                    "w-[22px] h-[22px] rounded bg-[#2a2b34] hover:bg-[#343542] text-slate-300 hover:text-white border border-[#353642] hover:border-slate-500 flex items-center justify-center transition-all cursor-pointer disabled:opacity-50 shadow-sm",
                                                  title: "Restore this generation to timeline",
                                                  children: e.jsx(ut, {
                                                    className: `w-3 h-3 text-slate-300 ${D ? "animate-spin" : ""}`,
                                                  }),
                                                }),
                                              ],
                                            }),
                                          ],
                                        }),
                                      ],
                                    },
                                    n.id,
                                  );
                                }),
                              })
                            : e.jsx("div", {
                                className:
                                  "p-2.5 bg-[#222226] border border-[#28282c] rounded-xl text-center catcut-meta text-slate-400",
                                children: "No history data",
                              }),
                      ],
                    }),
                    d &&
                      e.jsxs("div", {
                        className: "p-3 bg-slate-950/80 border border-amber-500/40 rounded-xl space-y-2",
                        children: [
                          e.jsxs("div", {
                            className: "flex items-center justify-between border-b border-slate-800 pb-1.5",
                            children: [
                              e.jsxs("span", {
                                className: "catcut-micro uppercase font-normal text-amber-400 flex items-center gap-1",
                                children: [
                                  e.jsx(bt, { className: "w-3 h-3 fill-current text-amber-400" }),
                                  "AI Co-Editor Output",
                                ],
                              }),
                              e.jsxs("span", {
                                className: "catcut-micro text-slate-500",
                                children: [r.length, " Clips on Timeline"],
                              }),
                            ],
                          }),
                          d.message &&
                            e.jsxs("p", {
                              className:
                                "catcut-meta text-slate-200 leading-relaxed font-normal bg-slate-900/60 p-2 rounded-xl border border-slate-800",
                              children: ["🤖 ", d.message],
                            }),
                          d.actions &&
                            d.actions.length > 0 &&
                            e.jsxs("div", {
                              className: "space-y-1",
                              children: [
                                e.jsxs("span", {
                                  className: "catcut-micro text-slate-400 font-normal",
                                  children: ["Applied Actions (", d.actions.length, "):"],
                                }),
                                e.jsx("div", {
                                  className: "flex flex-wrap gap-1",
                                  children: d.actions.map((n, w) =>
                                    e.jsxs(
                                      "div",
                                      {
                                        className:
                                          "px-2 py-1 bg-amber-500/10 border border-amber-500/30 rounded-lg catcut-micro text-amber-300 flex items-center gap-1",
                                        children: [
                                          e.jsx("span", { className: "font-semibold", children: n.type }),
                                          n.clipId &&
                                            e.jsxs("span", {
                                              className: "text-slate-400",
                                              children: ["(", n.clipId, ")"],
                                            }),
                                          n.field &&
                                            e.jsxs("span", {
                                              className: "text-cyan-300",
                                              children: [n.field, ": ", String(n.value)],
                                            }),
                                          n.duration !== void 0 &&
                                            e.jsxs("span", {
                                              className: "text-green-300",
                                              children: ["dur: ", n.duration, "s"],
                                            }),
                                          n.splitTime !== void 0 &&
                                            e.jsxs("span", {
                                              className: "text-purple-300",
                                              children: ["at: ", n.splitTime, "s"],
                                            }),
                                        ],
                                      },
                                      w,
                                    ),
                                  ),
                                }),
                              ],
                            }),
                        ],
                      }),
                    we(),
                  ],
                })
              : y
                ? e.jsx(Kn, { recap: y })
                : e.jsx("div", {
                    className:
                      "flex-1 min-h-[300px] flex flex-col items-center justify-center p-6 text-center select-none text-slate-500 text-xs",
                    children: "Loading AI Recap Engine...",
                  }),
        }),
      ],
    });
  };
export { rr as AiClippingPanel, rr as default };
