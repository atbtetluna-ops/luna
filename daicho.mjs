// LUNA ― 台帳（会話と仕事と作業場の覚え）
//
//   このアプリの覚えは、ぜんぶ data/luna.json（このパソコンの中だけ）。
//   ここも計算だけ（読み書きは luna.mjs がやる）。テストは daicho.test.mjs

export const 空の台帳 = () => ({ 版: 1, 作業場たち: [], いまの作業場: "", 会話たち: [] });
export const 会話の上限 = 200;      // これより古い会話は落とす
export const 吹き出しの上限 = 400;  // 1つの会話に残す言葉の数
export const 成果の上限 = 60;       // 1つの返事に添えるファイルの数

const 文 = (v, n = 400) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, n);
const いま = () => new Date().toISOString();
const 印 = () => `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** 読み込んだ中身を、形のそろった台帳にする（壊れていても落ちない） */
export function 台帳を整える(d) {
  const o = d && typeof d === "object" ? d : {};
  const 台 = 空の台帳();
  台.作業場たち = (Array.isArray(o.作業場たち) ? o.作業場たち : []).map(x => ({
    道: 文(x?.道, 300), 名前: 文(x?.名前, 60) || 名づける(文(x?.道, 300)),
  })).filter(x => x.道).slice(0, 50);
  台.いまの作業場 = 文(o.いまの作業場, 300);
  if (台.いまの作業場 && !台.作業場たち.some(x => x.道 === 台.いまの作業場)) 台.いまの作業場 = "";
  if (!台.いまの作業場 && 台.作業場たち[0]) 台.いまの作業場 = 台.作業場たち[0].道;
  台.会話たち = (Array.isArray(o.会話たち) ? o.会話たち : []).map(k => ({
    id: 文(k?.id, 40) || 印(),
    題: 文(k?.題, 80),
    作業場: 文(k?.作業場, 300),
    codexの印: 文(k?.codexの印, 80),
    作った: 文(k?.作った, 40) || いま(),
    動いた: 文(k?.動いた, 40) || 文(k?.作った, 40) || いま(),
    吹き出し: (Array.isArray(k?.吹き出し) ? k.吹き出し : []).map(m => ({
      から: m?.から === "AI" ? "AI" : "人",
      text: 文(m?.text, 8000),
      at: 文(m?.at, 40) || いま(),
      様子: Array.isArray(m?.様子) ? m.様子.slice(-60).map(s => ({ 種類: 文(s?.種類, 20), 文: 文(s?.文, 300) })) : undefined,
      // 成果＝この頼みでできた・変わったファイル（作った物の棚に並ぶ）
      成果: Array.isArray(m?.成果) ? m.成果.slice(0, 成果の上限).map(f => ({
        道: 文(f?.道, 400), 名: 文(f?.名, 120), 大きさ: Number(f?.大きさ) || 0, 時: 文(f?.時, 40),
      })).filter(f => f.道) : undefined,
    })).filter(m => m.text).slice(-吹き出しの上限),
  })).filter(k => k.id).slice(-会話の上限);
  return 台;
}

/** 道の最後のフォルダ名を名前にする */
export function 名づける(道) {
  const s = String(道 ?? "").replace(/[\\/]+$/, "");
  const 最後 = s.split(/[\\/]/).filter(Boolean).pop() || s;
  return 文(最後, 60);
}

/** 作業場を足す（同じ道は足さない）。{ ok, 台帳, why? } */
export function 作業場を足す(台帳, 道, 名前 = "") {
  const 台 = 台帳を整える(台帳);
  const d = 文(道, 300);
  if (!d) return { ok: false, why: "フォルダの道が空です", 台帳: 台 };
  if (台.作業場たち.some(x => x.道 === d)) { 台.いまの作業場 = d; return { ok: true, 台帳: 台 }; }
  if (台.作業場たち.length >= 50) return { ok: false, why: "作業場が多すぎます（50まで）", 台帳: 台 };
  台.作業場たち.push({ 道: d, 名前: 文(名前, 60) || 名づける(d) });
  台.いまの作業場 = d;
  return { ok: true, 台帳: 台 };
}

/** 作業場を外す（フォルダは消さない。一覧から外すだけ） */
export function 作業場を外す(台帳, 道) {
  const 台 = 台帳を整える(台帳);
  const d = 文(道, 300);
  台.作業場たち = 台.作業場たち.filter(x => x.道 !== d);
  if (台.いまの作業場 === d) 台.いまの作業場 = 台.作業場たち[0]?.道 || "";
  return { ok: true, 台帳: 台 };
}

/** いまの作業場を決める */
export function 作業場を選ぶ(台帳, 道) {
  const 台 = 台帳を整える(台帳);
  const d = 文(道, 300);
  if (!台.作業場たち.some(x => x.道 === d)) return { ok: false, why: "その作業場は一覧にありません", 台帳: 台 };
  台.いまの作業場 = d;
  return { ok: true, 台帳: 台 };
}

/** 会話を作る */
export function 会話を作る(台帳, { 作業場 = "", 題 = "" } = {}) {
  const 台 = 台帳を整える(台帳);
  const k = { id: 印(), 題: 文(題, 80), 作業場: 文(作業場, 300) || 台.いまの作業場, codexの印: "", 作った: いま(), 動いた: いま(), 吹き出し: [] };
  台.会話たち.push(k);
  if (台.会話たち.length > 会話の上限) 台.会話たち = 台.会話たち.slice(-会話の上限);
  return { ok: true, 台帳: 台, 会話: k };
}

export const 会話を探す = (台帳, id) => 台帳を整える(台帳).会話たち.find(k => k.id === String(id ?? "")) || null;

/** 会話に言葉を足す。AI の言葉には、そのときの様子も添えられる */
export function 言葉を足す(台帳, id, { から = "人", text = "", 様子 = null, 成果 = null } = {}) {
  const 台 = 台帳を整える(台帳);
  const k = 台.会話たち.find(x => x.id === String(id ?? ""));
  if (!k) return { ok: false, why: "その会話は見つかりません", 台帳: 台 };
  const t = 文(text, 8000);
  if (!t) return { ok: false, why: "中身が空です", 台帳: 台 };
  k.吹き出し.push({
    から: から === "AI" ? "AI" : "人", text: t, at: いま(),
    ...(様子?.length ? { 様子: 様子.slice(-60) } : {}),
    ...(成果?.length ? { 成果: 成果.slice(0, 成果の上限) } : {}),
  });
  if (k.吹き出し.length > 吹き出しの上限) k.吹き出し = k.吹き出し.slice(-吹き出しの上限);
  k.動いた = いま();
  if (!k.題 && から === "人") k.題 = 題を作る(t);
  return { ok: true, 台帳: 台, 会話: k };
}

/** Codex の会話の印（続きを聞くのに要る）を覚える */
export function 印を覚える(台帳, id, codexの印) {
  const 台 = 台帳を整える(台帳);
  const k = 台.会話たち.find(x => x.id === String(id ?? ""));
  if (!k) return { ok: false, why: "その会話は見つかりません", 台帳: 台 };
  k.codexの印 = 文(codexの印, 80);
  return { ok: true, 台帳: 台 };
}

/** 会話を消す */
export function 会話を消す(台帳, id) {
  const 台 = 台帳を整える(台帳);
  const 前 = 台.会話たち.length;
  台.会話たち = 台.会話たち.filter(k => k.id !== String(id ?? ""));
  return { ok: 台.会話たち.length < 前, 台帳: 台 };
}

/** 頼みの1行目から題を作る */
export function 題を作る(text) {
  const 行 = 文(text, 200).split("\n").find(l => l.trim()) || "";
  return 文(行.replace(/^[【\[#\-・\s]+/, ""), 40) || "（題なし）";
}

/** 画面に渡す一覧（中身は出さない・新しい順） */
export function 会話の一覧(台帳) {
  return 台帳を整える(台帳).会話たち
    .map(k => ({ id: k.id, 題: k.題 || "（題なし）", 作業場: k.作業場, 動いた: k.動いた, 件数: k.吹き出し.length }))
    .sort((a, b) => String(b.動いた).localeCompare(String(a.動いた)));
}
