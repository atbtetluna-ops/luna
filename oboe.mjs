// LUNA ― 覚えの棚
//
//   作業場の中に「LUNA」というフォルダを1つ作り、そこを LUNA の頭の中にします。
//     LUNA/おぼえ.md          … 持ち主と仕事のこと（長く役に立つ事実だけ）
//     LUNA/できること/〈名〉.md … 一度やり遂げた仕事のやり方（次から同じ出来になる）
//     LUNA/道具/              … 足りない道具は自分で書いて、ここに置いて使い回す
//     LUNA/記録/〈年-月〉.md   … その日やったことを1行ずつ
//
//   会話の初めに、この棚の中身を前置きとして Codex に渡します。
//   だから「前に教えたこと」「前に覚えたやり方」が、別の日・別の会話でも効きます。
//
//   足りない所を自分でどうにかする、の中身がこれです。
//     ・やり方が無い → やってみて、できたら「できること」に手順を残す
//     ・道具が無い   → 自分で小さなプログラムを書いて「道具」に置く
//
// 計算だけの所（見出しを読む・前置きを組む）はテストで確かめています：oboe.test.mjs
import fs from "node:fs";
import path from "node:path";

export const 棚の名 = "LUNA";
export const おぼえの名 = "おぼえ.md";
export const できることの名 = "できること";
export const 道具の名 = "道具";
export const 記録の名 = "記録";

export const おぼえの上限 = 5000;   // 前置きに載せる字数（これより長い分は切る）
export const 手順の上限 = 60;        // 一覧に載せる手順書の数
export const 道具の上限 = 40;

const 文 = (v, n = 120) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/**
 * 手順書の頭にある覚え書き（--- で囲んだ所）から、名前と使いどころを読む。
 *   --- で囲んでいなくても、1行目の「# 見出し」を名前として拾う。
 *   { id, 名, いつ }
 */
export function 見出しを読む(中身, id = "") {
  const s = String(中身 ?? "").replace(/\r\n?/g, "\n");
  const 出 = { id: String(id || "").trim(), 名: "", いつ: "" };
  const m = s.match(/^---\n([\s\S]*?)\n---/);
  if (m) {
    for (const 行 of m[1].split("\n")) {
      const kv = 行.match(/^\s*([A-Za-z\u3040-\u30ff\u4e00-\u9fff]+)\s*[:：]\s*(.+)$/);
      if (!kv) continue;
      const 鍵 = kv[1].trim(), 値 = 文(kv[2], 160);
      if (鍵 === "id") 出.id = 文(値, 60).replace(/\s+/g, "-");
      else if (鍵 === "名" || 鍵 === "name" || 鍵 === "title") 出.名 = 値;
      else if (鍵 === "いつ" || 鍵 === "when") 出.いつ = 値;
    }
  }
  if (!出.名) {
    const h = s.replace(/^---\n[\s\S]*?\n---\n?/, "").match(/^\s*#+\s*(.+)$/m);
    出.名 = h ? 文(h[1], 160) : 出.id;
  }
  return 出;
}

/**
 * 会話の初めに Codex へ渡す前置きを組む。
 *   棚の中身（覚え・できること・道具）と、棚の使い方の決まりを書いた文を返す。
 */
export function 前置きを組む({ おぼえ = "", できること = [], 道具 = [], 作業場 = "" } = {}) {
  const 行 = [];
  行.push("【あなたのこと】");
  行.push("あなたは、この作業場の持ち主の相棒「LUNA」です。返事はかならず日本語で、短く書きます。");
  行.push("頼まれた仕事は、途中で聞き返さず、最後までやり切ってから、できた物とひと言のまとめを返します。");
  行.push("分からない事実（金額・宛名・日付など）は、勝手に作らず、作業場のファイルから探します。どうしても無ければ、そこだけ聞きます。");
  行.push("");
  行.push(`【覚えの棚】この作業場の「${棚の名}」フォルダが、あなたの頭の中です。仕事のあとに必ず書き足します。`);
  行.push(`・${棚の名}/${おぼえの名} … 持ち主と仕事のこと。長く役に立つ事実を知ったら、1行で足す（憶測・その場限りの話は書かない）`);
  行.push(`・${棚の名}/${できることの名}/〈名前〉.md … やり遂げた仕事のやり方。次に同じ頼みが来たとき、同じ出来になるように手順と決まりを残す`);
  行.push(`  頭に --- で囲んで id・名・いつ を書く。例： id: seikyusho ／ 名: 請求書を作る ／ いつ: 「請求書」と言われたとき`);
  行.push(`・${棚の名}/${道具の名}/ … 道具が足りないと思ったら、自分で小さなプログラム（.mjs・.py など）を書いてここに置き、次からはそれを使う`);
  行.push(`・${棚の名}/${記録の名}/〈年-月〉.md … その日やったことを1行`);
  行.push("同じ頼みに手順書があるときは、まずそれを読んでから始めます。手順書が今回合わなかったら、終わったあとに直します。");
  if (作業場) 行.push(`作業場：${作業場}`);

  const お = String(おぼえ ?? "").trim();
  行.push("", "【いまの覚え】");
  行.push(お ? (お.length > おぼえの上限 ? お.slice(0, おぼえの上限) + "\n…（続きは " + 棚の名 + "/" + おぼえの名 + " にあります）" : お)
             : "（まだ何も覚えていません。持ち主のこと・仕事のことを知ったら書き足してください）");

  行.push("", "【できること（覚えた手順）】");
  const k = できること.slice(0, 手順の上限);
  行.push(k.length ? k.map(x => `・${x.id}：${x.名 || x.id}${x.いつ ? `（${x.いつ}）` : ""}`).join("\n")
                   : "（まだありません。やり遂げたら手順を残してください）");

  const d = 道具.slice(0, 道具の上限);
  if (d.length) { 行.push("", "【自分で作った道具】"); 行.push(d.map(x => `・${x}`).join("\n")); }

  return 行.join("\n");
}

/** 棚のフォルダの道をまとめて返す */
export function 棚の道(作業場) {
  const 根 = path.join(作業場, 棚の名);
  return {
    根,
    おぼえ: path.join(根, おぼえの名),
    できること: path.join(根, できることの名),
    道具: path.join(根, 道具の名),
    記録: path.join(根, 記録の名),
  };
}

/** 棚が無ければ作る（初めてその作業場で頼んだとき） */
export function 棚を整える(作業場) {
  if (!作業場) return null;
  const 道 = 棚の道(作業場);
  try {
    fs.mkdirSync(道.できること, { recursive: true });
    fs.mkdirSync(道.道具, { recursive: true });
    fs.mkdirSync(道.記録, { recursive: true });
    if (!fs.existsSync(道.おぼえ)) {
      fs.writeFileSync(道.おぼえ,
        "# おぼえ\n\n" +
        "LUNA が覚えておくことを、ここに短く書きます。\n" +
        "（例：会社の名前と住所／よく出す書類の形／取引先と呼び方／締め日／やってはいけないこと）\n\n", "utf8");
    }
  } catch { /* 作れなくても仕事は進める */ }
  return 道;
}

/**
 * この頼みのあいだに、棚のどこを書き足したかを拾う（画面に「覚えたこと」として出す）。
 *   [{ 種類, 名, 道 }]
 */
export function 覚えたことをさがす(作業場, 始め) {
  if (!作業場 || !始め) return [];
  const 道 = 棚の道(作業場);
  const 境 = 始め - 1500;
  const 出 = [];
  const 見る = (全, 種類, 名) => {
    let s; try { s = fs.statSync(全); } catch { return; }
    if (!s.isFile() || s.mtimeMs < 境) return;
    出.push({ 種類, 名, 道: 全 });
  };
  見る(道.おぼえ, "おぼえ", おぼえの名);
  for (const [場, 種類] of [[道.できること, "できること"], [道.道具, "道具"], [道.記録, "記録"]]) {
    let 並び = []; try { 並び = fs.readdirSync(場); } catch { continue; }
    for (const 名 of 並び.slice(0, 200)) 見る(path.join(場, 名), 種類, 名);
  }
  return 出.slice(0, 20);
}

/** 棚の中身を読む（前置きと画面に使う） */
export function 棚を読む(作業場) {
  const 空 = { ある: false, おぼえ: "", できること: [], 道具: [], 道: null };
  if (!作業場) return 空;
  const 道 = 棚の道(作業場);
  if (!fs.existsSync(道.根)) return { ...空, 道 };
  let おぼえ = "";
  try { おぼえ = fs.readFileSync(道.おぼえ, "utf8"); } catch {}
  const できること = [];
  try {
    for (const 名 of fs.readdirSync(道.できること)) {
      if (!/\.md$/i.test(名)) continue;
      const 全 = path.join(道.できること, 名);
      let 中 = ""; try { 中 = fs.readFileSync(全, "utf8"); } catch {}
      const h = 見出しを読む(中, 名.replace(/\.md$/i, ""));
      できること.push({ ...h, 道: 全 });
      if (できること.length >= 手順の上限 * 2) break;
    }
  } catch {}
  const 道具 = [];
  try { for (const 名 of fs.readdirSync(道.道具)) { if (!名.startsWith(".")) 道具.push(名); if (道具.length >= 道具の上限) break; } } catch {}
  できること.sort((a, b) => String(a.名).localeCompare(String(b.名), "ja"));
  return { ある: true, おぼえ, できること, 道具, 道 };
}
