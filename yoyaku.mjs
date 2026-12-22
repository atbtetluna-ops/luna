// LUNA ― 予約（決まった時間に、ひとりで動く）
//
//   「毎朝9時にインスタの数字をまとめる」「毎月末に請求書を作る」のように、
//   頼みを時間に結びつけて置いておくと、LUNA が自分で仕事の列に積みます。
//
//   LUNA（この画面）が立ち上がっている間に時間が来れば動きます。
//   止まっている間に過ぎた予約は、次に立ち上げたとき「やりますか」と聞きます。
//
// ここは計算だけ（ファイルも時計も外から渡す）。テストは yoyaku.test.mjs

export const 型たち = ["毎日", "毎週", "毎月", "毎月末", "一度だけ"];
export const 曜の字 = ["日", "月", "火", "水", "木", "金", "土"];
export const 予約の上限 = 50;
export const 取りこぼしの幅 = 1000 * 60 * 60 * 24 * 3;   // 3日より前の積み残しは流す

const 文 = (v, n = 200) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, n);
const 印 = () => `y${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** 「9:00」を { 時, 分 } にする（読めないときは 9:00） */
export function 時分を読む(s) {
  const m = /^(\d{1,2})\s*[:：]\s*(\d{1,2})$/.exec(String(s ?? "").trim());
  if (!m) return { 時: 9, 分: 0 };
  const 時 = Math.min(23, Math.max(0, Number(m[1])));
  const 分 = Math.min(59, Math.max(0, Number(m[2])));
  return { 時, 分 };
}

/** 形のそろった予約にする */
export function 予約を整える(x) {
  const o = x && typeof x === "object" ? x : {};
  const 型 = 型たち.includes(o.いつ?.型) ? o.いつ.型 : "毎日";
  const { 時, 分 } = 時分を読む(o.いつ?.時刻);
  return {
    id: 文(o.id, 40) || 印(),
    名: 文(o.名, 60) || "名前のない予約",
    頼み: 文(o.頼み, 4000),
    作業場: 文(o.作業場, 300),
    いつ: {
      型,
      時刻: `${時}:${String(分).padStart(2, "0")}`,
      曜: Math.min(6, Math.max(0, Number(o.いつ?.曜) || 0)),
      日: Math.min(31, Math.max(1, Number(o.いつ?.日) || 1)),
      日付: /^\d{4}-\d{2}-\d{2}$/.test(String(o.いつ?.日付 ?? "")) ? o.いつ.日付 : "",
    },
    入: o.入 !== false,
    前回: 文(o.前回, 40),
    作った: 文(o.作った, 40) || new Date().toISOString(),
  };
}

/**
 * 次に動く時刻を出す（ローカルの時計で）。もう動かないものは null。
 */
export function 次の時刻(いつ = {}, 今 = new Date()) {
  const { 時, 分 } = 時分を読む(いつ.時刻);
  const 作る = (y, m, d) => new Date(y, m, d, 時, 分, 0, 0);
  const 型 = いつ.型;

  if (型 === "一度だけ") {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(いつ.日付 ?? ""));
    if (!m) return null;
    const t = 作る(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return t > 今 ? t : null;
  }
  if (型 === "毎日") {
    const t = 作る(今.getFullYear(), 今.getMonth(), 今.getDate());
    return t > 今 ? t : 作る(今.getFullYear(), 今.getMonth(), 今.getDate() + 1);
  }
  if (型 === "毎週") {
    const 曜 = Math.min(6, Math.max(0, Number(いつ.曜) || 0));
    const きょう = 作る(今.getFullYear(), 今.getMonth(), 今.getDate());
    let 差 = (曜 - きょう.getDay() + 7) % 7;
    if (差 === 0 && きょう <= 今) 差 = 7;
    return 作る(今.getFullYear(), 今.getMonth(), 今.getDate() + 差);
  }
  if (型 === "毎月" || 型 === "毎月末") {
    for (let k = 0; k < 4; k++) {
      const y = 今.getFullYear(), m = 今.getMonth() + k;
      const 末 = new Date(y, m + 1, 0).getDate();
      const d = 型 === "毎月末" ? 末 : Math.min(Math.max(1, Number(いつ.日) || 1), 末);
      const t = 作る(y, m, d);
      if (t > 今) return t;
    }
    return null;
  }
  return null;
}

/** 画面に出す言い方（毎週 月曜 9:00 など） */
export function 読みやすく(いつ = {}) {
  const { 時, 分 } = 時分を読む(いつ.時刻);
  const 刻 = `${時}:${String(分).padStart(2, "0")}`;
  switch (いつ.型) {
    case "毎週": return `毎週 ${曜の字[Math.min(6, Math.max(0, Number(いつ.曜) || 0))]}曜 ${刻}`;
    case "毎月": return `毎月 ${Math.min(31, Math.max(1, Number(いつ.日) || 1))}日 ${刻}`;
    case "毎月末": return `毎月末 ${刻}`;
    case "一度だけ": return `${いつ.日付 || "日付なし"} ${刻}`;
    default: return `毎日 ${刻}`;
  }
}

/**
 * 時間が来た予約を選ぶ。
 *   前回動いた時刻の次の回を出して、それが今より前なら「来ている」。
 *   長く止めていた分（3日より前）は流す（溜まった分を一度に流さない）。
 */
export function 来ている予約(予約たち = [], 今 = new Date()) {
  const 出 = [];
  for (const 生 of 予約たち) {
    const y = 予約を整える(生);
    if (!y.入 || !y.頼み) continue;
    const 元 = y.前回 ? new Date(y.前回) : new Date(y.作った);
    if (Number.isNaN(元.getTime())) continue;
    const 次 = 次の時刻(y.いつ, 元);
    if (!次 || 次 > 今) continue;
    if (今 - 次 > 取りこぼしの幅) { 出.push({ 予約: y, 時: 次, 古い: true }); continue; }
    出.push({ 予約: y, 時: 次, 古い: false });
  }
  return 出;
}
