// teian.mjs ── LUNA の方から朝いちばんに出す提案（パーソナルAIのように、こちらから声をかけます）
//   昨日の数字（インスタ）を読み、今日はどの型でどの子の動画を作るかを決めて、言葉にします。
//   外の部品は使いません。日付とデータだけで決まるので、テストで確かめられます。

/** まだ出していない型を選びます（最近出した物ほど後回し。全部出していたら、いちばん昔の物） */
export function 型を選ぶ(型たち, 最近 = []) {
  const 並 = (型たち || []).filter(k => k && k.id);
  if (!並.length) return null;
  const 後ろ = 最近.map(String);
  const まだ = 並.filter(k => !後ろ.includes(String(k.id)));
  if (まだ.length) return まだ[0];
  // 全部出したあとは、いちばん昔に出した型へ戻ります
  let 選 = 並[0], 遠さ = -1;
  for (const k of 並) {
    const i = 後ろ.indexOf(String(k.id));
    const d = i < 0 ? Infinity : i;
    if (d > 遠さ) { 遠さ = d; 選 = k; }
  }
  return 選;
}

/** 写真のある子を先に、何匹か選びます */
export function 子を選ぶ(子たち, 何匹 = 2) {
  const 並 = (子たち || []).filter(p => p && p.id);
  const 写真あり = 並.filter(p => (p.写真 || []).length);
  const 順 = [...写真あり, ...並.filter(p => !(p.写真 || []).length)];
  return 順.slice(0, Math.max(1, 何匹));
}

/** 今日の案を1つ組み立てます（型・子・頼みの文） */
export function 今日の案({ 型たち = [], 子たち = [], 最近 = [], 何匹 = 2 } = {}) {
  const 型 = 型を選ぶ(型たち, 最近);
  if (!型) return null;
  const 子 = 子を選ぶ(子たち, 何匹);
  const 名 = 子.map(p => p.名前 || p.id);
  const 頭 = 名.length ? `${名.join("と")}で` : "";
  return {
    型: 型.id,
    型の題: 型.題 || 型.id,
    子たち: 子.map(p => p.id),
    名前たち: 名,
    text: `${頭}「${型.題 || 型.id}」の型の動画を作ってください。${型.中身 || ""}`.trim(),
  };
}

/** 今日の日付（2026-12-22 の形。1日1回だけ出すための目印） */
export function 今日の日付(今 = new Date()) {
  const n = x => String(x).padStart(2, "0");
  return `${今.getFullYear()}-${n(今.getMonth() + 1)}-${n(今.getDate())}`;
}

/**
 * 決めた時刻（08:00 の形）を過ぎているか。
 *   夜に初めて立ち上げたときに「おはようございます」と言わないよう、
 *   決めた時刻から 幅（はじめは3時間）の間だけ「来た」とします。
 */
export function 時間が来た(時 = "08:00", 今 = new Date(), 幅 = 180) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(時).trim());
  if (!m) return false;
  const 分 = Number(m[1]) * 60 + Number(m[2]);
  if (分 > 23 * 60 + 59) return false;
  const いま = 今.getHours() * 60 + 今.getMinutes();
  return いま >= 分 && いま < 分 + 幅;
}

/** 問い合わせらしいコメントを、読める形で並べます */
export function 問い合わせの文(たち = []) {
  if (!たち.length) return "";
  const 文 = たち.slice(0, 3).map(c => `「${String(c.text || c).replace(/\s+/g, " ").slice(0, 40)}」`);
  return `問い合わせらしいコメント：${文.join("、")}`;
}

/** 朝いちばんに出す文（昨日のふりかえり＋今日の案＋返事の札） */
export function 朝の文({ ふりかえり = "", 問い合わせ = [], 案 = null, 案id = "" } = {}) {
  const 行 = ["おはようございます。"];
  行.push(ふりかえり || "インスタはまだつないでいないので、昨日の数字はありません。");
  const と = 問い合わせの文(問い合わせ);
  if (と) 行.push(と);
  if (!案) {
    行.push("今日の案はまだ出せません（どうぶつ動画スタジオにつながっていないか、型がありません）。");
    return 行.join("\n");
  }
  行.push(`今日は「${案.型の題}」でいかがですか。${案.名前たち.length ? `${案.名前たち.join("と")}で作ります。` : ""}`);
  if (案id) 行.push(`\n[[きく:作る:${案id}]]`);
  return 行.join("\n");
}
