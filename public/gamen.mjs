// LUNA の画面（渡すアプリ）。頭は Codex で、答えるのも手を動かすのも Codex です。
//   口は luna.mjs（/api/様子・/api/作業場・/api/会話・/api/会話の中身・/api/頼む・/api/仕事・/api/やめる）。
//   この画面は会社のデータにはつながりません。
import { 文を飾る, 物の札, 物の道か } from "/kazari.mjs";
import { 選ぶ言葉, 名前で拾う } from "/kotoba.mjs";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const api = async (道, 中身) => {
  const r = await fetch(道, 中身 ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(中身) } : undefined);
  return r.json().catch(() => ({ ok: false, why: "返事が読めませんでした" }));
};

let 様子 = { 作業場たち: [], いまの作業場: "", 会話たち: [], codex: "", 入っていない知らせ: "" };
let いまの会話 = null;
let 動いている = null;

// ── 時計 ──
const 曜日 = ["日", "月", "火", "水", "木", "金", "土"];
const ふた桁 = n => String(n).padStart(2, "0");
function 時計を進める() {
  const d = new Date();
  $("時計").textContent = `${d.getHours()}:${ふた桁(d.getMinutes())}`;
  $("日付").textContent = `${d.getMonth() + 1}月${d.getDate()}日（${曜日[d.getDay()]}）`;
  // まん中の大きなデジタル時計（秒まで）
  $("計の時計").firstChild.nodeValue = `${ふた桁(d.getHours())}:${ふた桁(d.getMinutes())}`;
  $("計の秒数").textContent = ふた桁(d.getSeconds());
  $("計の日").textContent = `${d.getMonth() + 1}月${d.getDate()}日（${曜日[d.getDay()]}）`;
}
時計を進める(); setInterval(時計を進める, 1000);

// まん中の読み。待っている間は空、頼んでいる間は手を動かしている長さ
let 始まり = 0;
function 計を進める() {
  if (!始まり) { $("計の秒").textContent = ""; return; }
  const 秒 = Math.max(0, Math.floor((Date.now() - 始まり) / 1000));
  $("計の秒").textContent = `${ふた桁(Math.floor(秒 / 60))}:${ふた桁(秒 % 60)}`;
}
計を進める(); setInterval(計を進める, 500);

// ── 外観（黒コンクリート・白） ──
const 色を出す = () => { $("色").title = document.documentElement.dataset.theme === "shiro" ? "黒コンクリートにする" : "白にする"; };
$("色").onclick = () => {
  const 次 = document.documentElement.dataset.theme === "shiro" ? "sumi" : "shiro";
  document.documentElement.dataset.theme = 次;
  try { localStorage.setItem("luna-theme", 次); } catch {}
  色を出す();
};
色を出す();

// ── 計器（細い線でできた輪。ねじれながらゆっくり回り、考えている間だけ速く・明るくなる） ──
const 面 = $("円"), 筆 = 面.getContext("2d");
const 糸面 = $("糸"), 糸筆 = 糸面.getContext("2d");   // 板へ伸びる糸だけの層
let 強さ = 0;          // 0＝待っている・1＝手を動かしている
let 目当て = 0;
let 時 = 0, 前の刻 = 0;
const 色を取る = な => getComputedStyle(document.documentElement).getPropertyValue(な).trim();
let 板の点たち = [];   // 浮かぶ板の、計器に近い側の角（計器から線でつなぎます）

const 周 = Math.PI * 2;

function 月を描く(刻) {
  const 倍 = Math.min(window.devicePixelRatio || 1, 2);
  const 幅 = 面.clientWidth || 240, 高 = 面.clientHeight || 240;
  if (面.width !== 幅 * 倍 || 面.height !== 高 * 倍) { 面.width = 幅 * 倍; 面.height = 高 * 倍; }
  筆.setTransform(倍, 0, 0, 倍, 0, 0);
  筆.clearRect(0, 0, 幅, 高);

  強さ += (目当て - 強さ) * 0.045;
  時 += Math.min(前の刻 ? 刻 - 前の刻 : 16, 100) * (1 + 強さ * 2.2);
  前の刻 = 刻;

  const 芯 = 色を取る("--ring") || "205,224,236";
  const 明 = 色を取る("--orb-hi") || "255,255,255";
  const 間 = 時 * 0.00013;
  const 伏 = 0.37 + 0.06 * Math.sin(間 * 0.39);
  const 振 = -0.75 + 0.08 * Math.sin(間 * 0.28);
  const 横 = Math.cos(振), 縦 = Math.sin(振);
  // 息（待っている間もゆっくり膨らんで縮む。手を動かすと少し大きく張る）
  const 息 = 1 + 0.018 * Math.sin(時 * 0.00055) + 強さ * 0.025;
  const 尺 = Math.min(幅, 高) * 0.44 * 息;
  const 掃 = (時 * 0.00042) % 周;          // 目盛りをなでる光の向き
  const 走 = (時 * 0.0011) % 周;           // 輪の上を走る光の向き
  const 脈 = (時 % 1900) / 1900;           // 鼓動（手を動かしている間だけ見える）

  筆.save();
  筆.translate(幅 / 2, 高 / 2);
  筆.scale(尺, 尺);

  // 1. うしろの光
  const 後光 = 筆.createRadialGradient(0, 0, 0.54, 0, 0, 1.10);
  後光.addColorStop(0, `rgba(${芯},0)`);
  後光.addColorStop(0.82, `rgba(${芯},${(0.07 + 強さ * 0.10).toFixed(3)})`);
  後光.addColorStop(1, `rgba(${芯},0)`);
  筆.fillStyle = 後光;
  筆.fillRect(-1.12, -1.12, 2.24, 2.24);

  // 2. 内側の目盛り。光がぐるりと一周なでていき、手を動かしている間は明るい方が増える
  const 灯 = Math.round(60 * 強さ);
  for (let i = 0; i < 60; i++) {
    const a = -Math.PI / 2 + 周 * i / 60;
    let 差 = Math.abs(((周 * i / 60) - 掃 + 周 * 1.5) % 周 - Math.PI);   // 掃いている向きとの近さ
    差 = Math.PI - 差;
    const なで = Math.exp(-(差 * 差) / 0.05);                            // 近い目盛りだけ光る
    const 伸 = i % 5 === 0 ? 0.567 : 0.588;
    const 内 = 伸 - なで * 0.022;
    筆.lineWidth = (i % 5 === 0 ? 0.008 : 0.004) * (1 + なで * 0.9);
    const 濃 = (i < 灯 ? 0.74 : 0.24) + なで * 0.55;
    筆.strokeStyle = `rgba(${i < 灯 || なで > 0.3 ? 明 : 芯},${Math.min(1, 濃).toFixed(3)})`;
    筆.beginPath();
    筆.moveTo(内 * Math.cos(a), 内 * Math.sin(a));
    筆.lineTo(0.616 * Math.cos(a), 0.616 * Math.sin(a));
    筆.stroke();
  }

  // 2-2. 外まわりの細い弧（それぞれ別の速さで回る。計器らしい動き）
  const 弧たち = [
    { r: 1.055, 速: 0.00019, 長: 1.05, 濃: 0.26, 太: 0.005 },
    { r: 1.085, 速: -0.00012, 長: 0.42, 濃: 0.18, 太: 0.0035 },
    { r: 1.022, 速: 0.00031, 長: 0.22, 濃: 0.30, 太: 0.0035 },
  ];
  for (const 弧 of 弧たち) {
    const 始 = 時 * 弧.速;
    筆.lineWidth = 弧.太;
    筆.lineCap = "round";
    筆.strokeStyle = `rgba(${芯},${(弧.濃 * (0.55 + 強さ * 0.65)).toFixed(3)})`;
    筆.beginPath(); 筆.arc(0, 0, 弧.r, 始, 始 + 弧.長); 筆.stroke();
  }

  // 2-3. 鼓動（手を動かしている間、内がわから波が広がる）
  if (強さ > 0.05) {
    const 大 = 0.55 + 脈 * 0.62;
    筆.lineWidth = 0.006 * (1 - 脈);
    筆.strokeStyle = `rgba(${明},${(0.22 * 強さ * (1 - 脈) * (1 - 脈)).toFixed(3)})`;
    筆.beginPath(); 筆.arc(0, 0, 大, 0, 周); 筆.stroke();
  }

  // 3. 輪の内がわ（月の気配。手を動かしている間だけ濃くなる）
  const 気配 = 筆.createRadialGradient(-0.12, -0.14, 0.02, 0, 0, 0.60);
  気配.addColorStop(0, `rgba(${明},${(0.10 + 強さ * 0.14).toFixed(3)})`);
  気配.addColorStop(0.55, `rgba(${芯},${(0.05 + 強さ * 0.07).toFixed(3)})`);
  気配.addColorStop(1, `rgba(${芯},0)`);
  筆.fillStyle = 気配;
  筆.beginPath(); 筆.arc(0, 0, 0.60, 0, 周); 筆.fill();

  // 3-2. 電子の波（輪の中でいつもうねっている塊。話しかけると速く・大きくなる）
  //      ちがう速さの波を3つ重ねて、同じ形に戻らないようにしています
  const うねり = (a, t, k) =>
    Math.sin(a * k + t) + 0.52 * Math.sin(a * (k * 2.3) - t * 1.37) + 0.31 * Math.sin(a * (k * 3.7) + t * 0.71);
  const 波の数 = 6;
  for (let 番 = 0; 番 < 波の数; 番++) {
    const 基 = 0.555 + 番 * 0.036;
    const t = 時 * (0.00052 + 番 * 0.00011) + 番 * 1.7;
    const 揺 = (0.013 + 番 * 0.0062) * (1 + 強さ * 1.9);
    筆.beginPath();
    for (let i = 0; i <= 150; i++) {
      const a = 周 * i / 150;
      const r = 基 + 揺 * うねり(a, t, 3 + 番 * 0.7);
      const x = r * Math.cos(a), y = r * Math.sin(a) * (0.72 + 0.1 * Math.sin(間));
      if (i) 筆.lineTo(x, y); else 筆.moveTo(x, y);
    }
    筆.closePath();
    筆.lineWidth = 0.0034 + 0.0020 * 強さ;
    const 濃さ = 0.26 + 0.30 * 強さ + 0.10 * Math.sin(時 * 0.0009 + 番 * 1.1);
    筆.strokeStyle = `rgba(${番 % 2 ? 明 : 芯},${Math.max(0, 濃さ).toFixed(3)})`;
    筆.stroke();
  }
  // 3-3. 声の波形（まん中を横切る線。手を動かしている間だけはっきり出る）
  for (let 本 = 0; 本 < 2; 本++) {
    const t = 時 * (0.0013 + 本 * 0.0004);
    const 高さ = (0.030 + 0.055 * 強さ) * (本 ? 0.6 : 1);
    筆.beginPath();
    for (let i = 0; i <= 120; i++) {
      const x = -0.52 + 1.04 * i / 120;
      const 減 = Math.cos(x * 3.02);                        // 両端ほど小さく
      const y = 高さ * 減 * 減 * うねり(x * 6.2, t, 1.4 + 本);
      if (i) 筆.lineTo(x, y); else 筆.moveTo(x, y);
    }
    筆.lineWidth = 0.0032;
    筆.strokeStyle = `rgba(${明},${(0.20 + 0.45 * 強さ).toFixed(3)})`;
    筆.stroke();
  }

  // 3-4. まん中の針時計（細い線の文字盤と、3本の針）
  const 刻いま = new Date();
  const 秒針 = 刻いま.getSeconds() + 刻いま.getMilliseconds() / 1000;
  const 分針 = 刻いま.getMinutes() + 秒針 / 60;
  const 時針 = (刻いま.getHours() % 12) + 分針 / 60;
  const 盤 = 0.455;
  筆.lineCap = "round";
  // 文字盤の縁（細い輪）
  筆.lineWidth = 0.0030;
  筆.strokeStyle = `rgba(${芯},.30)`;
  筆.beginPath(); 筆.arc(0, 0, 盤 * 1.03, 0, 周); 筆.stroke();
  // 目盛り（5分ごとに長く・太く）
  for (let i = 0; i < 60; i++) {
    const a = -Math.PI / 2 + 周 * i / 60;
    const 長 = i % 5 === 0 ? 0.072 : 0.030;
    筆.lineWidth = i % 5 === 0 ? 0.0105 : 0.0042;
    筆.strokeStyle = `rgba(${i % 5 === 0 ? 明 : 芯},${i % 5 === 0 ? 0.80 : 0.42})`;
    筆.beginPath();
    筆.moveTo((盤 - 長) * Math.cos(a), (盤 - 長) * Math.sin(a));
    筆.lineTo(盤 * Math.cos(a), 盤 * Math.sin(a));
    筆.stroke();
  }
  // 針（短い・長い・秒）
  const 針を引く = (まわり, 長, 太, 色, 濃, 尻 = 0.035) => {
    const a = -Math.PI / 2 + 周 * まわり;
    筆.lineWidth = 太;
    筆.strokeStyle = `rgba(${色},${濃})`;
    筆.beginPath();
    筆.moveTo(-尻 * Math.cos(a), -尻 * Math.sin(a));
    筆.lineTo(長 * Math.cos(a), 長 * Math.sin(a));
    筆.stroke();
  };
  針を引く(時針 / 12, 盤 * 0.55, 0.0150, 明, 0.95, 0.055);
  針を引く(分針 / 60, 盤 * 0.84, 0.0098, 明, 0.90, 0.055);
  針を引く(秒針 / 60, 盤 * 0.92, 0.0036, 芯, 0.72 + 0.25 * 強さ, 0.075);
  // 真ん中の軸
  筆.fillStyle = `rgba(${明},.95)`;
  筆.beginPath(); 筆.arc(0, 0, 0.014, 0, 周); 筆.fill();
  筆.fillStyle = `rgba(${明},.25)`;
  筆.beginPath(); 筆.arc(0, 0, 0.026, 0, 周); 筆.fill();

  // 4. ねじれた輪の面。u＝まわり・v＝太さの向き。奥（z<0）は薄く、手前は濃く描く
  const 面の点 = (u, v) => {
    const ね = v + 0.9 * Math.sin(2 * u + 間);
    const r = 0.934 + 0.115 * Math.cos(ね);
    const x = r * Math.cos(u);
    const y = r * Math.sin(u) * Math.cos(伏) - 0.20 * Math.sin(ね) * Math.sin(伏);
    const z = r * Math.sin(u) * Math.sin(伏) + 0.20 * Math.sin(ね) * Math.cos(伏);
    return [x * 横 - y * 縦, x * 縦 + y * 横, z];
  };
  /** 奥（0）〜手前（1） */
  const 遠近 = (u, v) => Math.min(1, Math.max(0, 面の点(u, v)[2] / 2.1 + 0.5));
  const なぞる = (u0, u1, v0, v1, 刻み) => {
    筆.beginPath();
    for (let k = 0; k <= 刻み; k++) {
      const f = k / 刻み;
      const [x, y] = 面の点(u0 + (u1 - u0) * f, v0 + (v1 - v0) * f);
      if (k) 筆.lineTo(x, y); else 筆.moveTo(x, y);
    }
    筆.stroke();
  };

  // 奥から手前の順に並べてから描くので、線が重なっても奥行きが崩れません
  const 線たち = [];
  for (let 帯 = 0; 帯 < 24; 帯++) {
    const v = 周 * 帯 / 24;
    for (let 節 = 0; 節 < 12; 節++) {
      const u = 周 * 節 / 12;
      線たち.push({ 種: "帯", u, v, 太: 帯 % 6 === 0 ? 0.008 : 0.004, 深: 遠近(u + 周 / 24, v) });
    }
  }
  for (let 筋 = 0; 筋 < 80; 筋++) {
    const u = 周 * 筋 / 80;
    線たち.push({ 種: "筋", u, v: 0, 太: 0.0033, 深: 遠近(u, 0) });
  }
  線たち.sort((a, b) => a.深 - b.深);
  for (const 線 of 線たち) {
    const 寄 = 0.30 + 0.70 * 線.深;                                  // 手前ほどはっきり
    筆.lineWidth = 線.太 * (0.6 + 0.6 * 線.深);
    if (線.種 === "帯") {
      let 当 = 0.26 + (0.42 + 強さ * 0.24) * Math.pow(Math.abs(Math.cos(線.u - 間 * 0.28 + 線.v * 0.3)), 5);
      // 輪の上を光が走る（手を動かしている間はもっと強く、速く）
      let 隔 = Math.abs(((線.u - 走 + 周 * 1.5) % 周) - Math.PI);
      隔 = Math.PI - 隔;
      当 += (0.22 + 強さ * 0.45) * Math.exp(-(隔 * 隔) / 0.12);
      筆.strokeStyle = `rgba(${明},${Math.min(1, 当 * 寄).toFixed(3)})`;
      なぞる(線.u, 線.u + 周 / 12, 線.v, 線.v, 7);
    } else {
      筆.strokeStyle = `rgba(${芯},${(0.46 * 寄).toFixed(3)})`;
      なぞる(線.u, 線.u, 0, 周, 24);
    }
  }
  // きめ（粒）を面に沿って撒くと、金属の肌に見える。奥の粒は薄く
  for (let i = 0; i < 900; i++) {
    const u = 周 * i / 900, v = i * 2.39996323;
    const [x, y, z] = 面の点(u, v);
    const 深 = Math.min(1, Math.max(0, z / 2.1 + 0.5));
    筆.fillStyle = `rgba(${芯},${(0.18 + 0.52 * 深).toFixed(3)})`;
    筆.fillRect(x, y, 0.006, 0.006);
  }
  // 面の上をすべる光
  for (let j = 0; j < 2; j++) {
    const [x, y] = 面の点(間 * 0.19 + j * Math.PI + 0.55, 0.3);
    const 大 = 0.042 + 強さ * 0.022;
    const 照 = 筆.createRadialGradient(x, y, 0, x, y, 大);
    照.addColorStop(0, `rgba(${明},.95)`);
    照.addColorStop(0.18, `rgba(${明},.55)`);
    照.addColorStop(1, `rgba(${明},0)`);
    筆.fillStyle = 照;
    筆.fillRect(x - 大, y - 大, 大 * 2, 大 * 2);
  }
  筆.restore();

  // 5. 浮かぶ板へ伸びる糸（計器から、いましている仕事の板へ。会話の上を通る別の層に描きます）
  if (糸面.width !== 面.width || 糸面.height !== 面.height) { 糸面.width = 面.width; 糸面.height = 面.height; }
  糸筆.setTransform(倍, 0, 0, 倍, 0, 0);
  糸筆.clearRect(0, 0, 幅, 高);
  if (板の点たち.length) {
    const 筆 = 糸筆;                       // この節の中だけ、糸の筆に持ち替える
    const 芯x = 幅 / 2, 芯y = 高 / 2;
    for (const [i, 点] of 板の点たち.entries()) {
      const 流 = (時 * 0.0004 + i * 0.37) % 1;
      const 糸 = 筆.createLinearGradient(芯x, 芯y, 点.x, 点.y);
      糸.addColorStop(0, `rgba(${芯},0)`);
      糸.addColorStop(Math.max(0.05, 流 * 0.7), `rgba(${明},${(0.30 + 0.25 * 強さ).toFixed(3)})`);
      糸.addColorStop(1, `rgba(${明},${(0.80 + 0.2 * 強さ).toFixed(3)})`);
      筆.strokeStyle = 糸;
      筆.lineWidth = 1.2;
      筆.beginPath(); 筆.moveTo(芯x, 芯y); 筆.lineTo(点.x, 点.y); 筆.stroke();
      筆.fillStyle = `rgba(${明},.9)`;
      筆.beginPath(); 筆.arc(点.x, 点.y, 2.6, 0, 周); 筆.fill();
    }
  }
  requestAnimationFrame(月を描く);
}
requestAnimationFrame(月を描く);

// ── 窓（確かめ） ──
let 窓の返事 = null;
function 確かめる(題, 中身) {
  $("窓の題").textContent = 題; $("窓の中身").textContent = 中身;
  $("窓").showModal();
  return new Promise(ok => { 窓の返事 = ok; });
}
const 窓を閉じる = 答え => { $("窓").close(); 窓の返事?.(答え); 窓の返事 = null; };
$("窓はい").onclick = () => 窓を閉じる(true);
$("窓やめ").onclick = () => 窓を閉じる(false);
$("窓を閉じる").onclick = () => 窓を閉じる(false);
$("窓").addEventListener("cancel", e => { e.preventDefault(); 窓を閉じる(false); });

// ── 読み直す ──
async function 読み直す() {
  様子 = await api("/api/様子");
  const 入っている = !!様子.codex;
  $("印").className = "dot" + (入っている ? "" : " bad");
  $("様子の字").textContent = 入っている ? `Codex ${様子.codex}` : "Codex が入っていません";
  $("様子の字").title = 入っている ? "" : (様子.入っていない知らせ || "");
  $("作業場の字").textContent = 様子.いまの作業場 || "作業場がまだ決まっていません";

  $("作業場たち").innerHTML = (様子.作業場たち || []).map(b => `
    <li><button type="button" class="item" data-場="${esc(b.道)}" title="${esc(b.道)}" aria-current="${b.道 === 様子.いまの作業場}"><span>${esc(b.名前)}</span></button>
      <button type="button" class="x" data-外す="${esc(b.道)}" aria-label="この作業場を一覧から外す">外す</button></li>`).join("")
    || `<li class="empty">フォルダの道を上の欄に貼って「足す」を押すか、フォルダをこの枠へ落としてください。<br>（エクスプローラーでフォルダを Shift を押しながら右クリック →「パスのコピー」）</li>`;

  $("会話たち").innerHTML = (様子.会話たち || []).map(k => `
    <li><button type="button" class="item" data-会話="${esc(k.id)}" aria-current="${k.id === いまの会話?.id}"><span>${esc(k.題)}</span></button>
      <button type="button" class="x" data-消す="${esc(k.id)}" aria-label="この会話を消す">消す</button></li>`).join("")
    || `<li class="empty">ここに、これまでの会話が新しい順に並びます。</li>`;

  // 作業場が決まっていないうちは送れないので、先に分かるようにしておく
  const 場なし = !様子.いまの作業場;
  $("送る").disabled = 場なし;   // 動いている間でも、次の頼みを列に積めます
  $("打つ").placeholder = 場なし
    ? "左上の LUNA でフォルダを決めてください"
    : "話しかけてください";
  $("作業場の字").textContent = 様子.いまの作業場 || "作業場がまだ決まっていません（左上の LUNA を押してフォルダを足してください）";
  await 棚を読む();
  await 予約を読む();
  // 入口の札に件数を出す
  const 数 = { 作業場: (様子.作業場たち || []).length, 会話: (様子.会話たち || []).length, 予約: 予約たち.length, 覚え: 棚.できること?.length || 0 };
  for (const b of document.querySelectorAll(".room")) {
    const n = 数[b.dataset.部屋] || 0;
    let s = b.querySelector(".num");
    if (!s) { s = document.createElement("span"); s.className = "num"; b.append(s); }
    s.textContent = n ? String(n) : "";
  }
  if (いまの部屋 === "覚え") 覚えを描く();
}

// ── ホーム（版・お知らせ・頼みの型）と、覚えの棚 ──
let ホーム = { 版: { version: "" }, お知らせ: [], 型: [] };
let 棚 = { ある: false, おぼえ: "", できること: [], 道具: [] };
async function 棚を読む() {
  try { const r = await api("/api/棚"); if (r.ok) 棚 = r; } catch {}
}
const 大きさの字 = n => n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : n >= 1024 ? `${Math.round(n / 1024)}KB` : `${n}B`;

/** 会話の枠を、いちばん下へ送る */
function 下へ送る() {
  const l = $("巻物");
  l.scrollTop = l.scrollHeight;
}

// ── 会話を描く ──
function 描く() {
  const 中 = $("中");
  // 会話が始まったら、後ろの月の輪を薄くして字を読みやすくする
  document.body.classList.toggle("hanashi", !!いまの会話);
  if (!いまの会話) {
    // 何も置かない画面。Codex が入っていないときだけ、その断りを出す
    中.innerHTML = 様子.codex ? "" : `<p class="warn">${esc(様子.入っていない知らせ || "")}</p>`;
    return;
  }
  中.innerHTML = [...(いまの会話.吹き出し || []), ...仮の吹き出し].map((m, i) => `
    <div class="msg ${m.から === "AI" ? "ai" : "me"}">
      <div class="who">${m.から === "AI" ? "LUNA" : "あなた"}</div>
      <div class="say">${m.から === "AI" ? 文を飾る(m.text) : esc(m.text)}</div>
      ${m.成果?.length ? `<div class="shelf"><div class="shelfhead">できた物（${m.成果.length}）</div>
        ${m.成果.map(f => `<button type="button" class="file" data-場所="${esc(f.道)}" title="${esc(f.道)}">
            <span class="fname">${esc(f.名 || f.道)}</span><span class="fsize">${esc(大きさの字(f.大きさ))}</span></button>`).join("")}
        <div class="shelfnote">押すと、そのファイルの場所が開きます</div></div>` : ""}
      ${m.覚えた?.length ? `<div class="shelf oboe"><div class="shelfhead">覚えました（${m.覚えた.length}）</div>
        ${m.覚えた.map(f => `<button type="button" class="file" data-場所="${esc(f.道)}" title="${esc(f.道)}">
            <span class="fname">${esc(f.名)}</span><span class="fsize">${esc(f.種類)}</span></button>`).join("")}
        <div class="shelfnote">次からは、これを読んでから始めます</div></div>` : ""}
      ${m.様子?.length ? `<button type="button" class="fold" data-様子="${i}">はたらいた筋道（${m.様子.length}）</button>
        <div class="steps" id="様子${i}" hidden>${m.様子.map(s => `<div class="${s.種類 === "しくじり" ? "bad" : ""}">${esc(s.文)}</div>`).join("")}</div>` : ""}
    </div>`).join("");
  if (動いている) 中.insertAdjacentHTML("beforeend", `
    <div class="msg ai"><div class="who">LUNA</div>
      <div class="steps" id="いまの様子">${動いている.様子.map(s => `<div class="${s.種類 === "しくじり" ? "bad" : ""}">${esc(s.文)}</div>`).join("") || "<div>Codex を起こしています…</div>"}</div>
    </div>`);
  下へ送る();
}

async function 会話を開く(id) {
  const r = await api(`/api/会話の中身?id=${encodeURIComponent(id)}`);
  いまの会話 = r.ok ? r.会話 : null;
  await 読み直す(); 描く();
}

// ── 左の操作 ──
$("作業場を足す").onclick = async () => {
  const 道 = $("新しい作業場").value.trim();
  if (!道) return;
  const r = await api("/api/作業場", { する: "足す", 道 });
  if (!r.ok) return 確かめる("足せませんでした", r.why);
  $("新しい作業場").value = "";
  await 読み直す();
};
$("新しい作業場").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); $("作業場を足す").click(); } };

// フォルダを枠へ落として足す（道の文字が取れたときだけ。取れない時は貼ってもらう）
const 作業場の枠 = document.querySelector('.pane[data-中="作業場"]');
作業場の枠.addEventListener("dragover", e => { e.preventDefault(); 作業場の枠.classList.add("drop"); });
作業場の枠.addEventListener("dragleave", () => 作業場の枠.classList.remove("drop"));
作業場の枠.addEventListener("drop", e => {
  e.preventDefault(); 作業場の枠.classList.remove("drop");
  const 道 = (e.dataTransfer?.getData("text/plain") || "").trim().replace(/^"|"$/g, "");
  if (!道) return 確かめる("フォルダの場所が取れませんでした", "この落とし方では場所が分かりません。フォルダの道を文字で貼ってください。");
  $("新しい作業場").value = 道;
  $("作業場を足す").click();
});

// ── 右の入口と引き出し ──
let いまの部屋 = "";
function 部屋を開く(名) {
  const 同じ = いまの部屋 === 名;
  いまの部屋 = 同じ ? "" : 名;
  $("引き出し").hidden = !いまの部屋;
  document.body.classList.toggle("hikidashi", !!いまの部屋);
  if (いまの部屋) {
    $("引き出しの題").textContent = いまの部屋;
    for (const p of document.querySelectorAll(".pane")) p.hidden = p.dataset.中 !== いまの部屋;
    if (いまの部屋 === "覚え") 覚えを描く();
    if (いまの部屋 === "LINE") LINEを読む().catch(() => {});
    if (いまの部屋 === "スタジオ") { スタジオを読む().catch(() => {}); 作った動画たちを読む().catch(() => {}); }
    if (いまの部屋 === "インスタ") { インスタを読む().catch(() => {}); 提案を読む().catch(() => {}); }
  }
  for (const b of document.querySelectorAll(".room")) b.setAttribute("aria-current", String(b.dataset.部屋 === いまの部屋));
}
// 画面には入口の札を並べない。左上の「LUNA」を押すと引き出しが出る
$("しるし").onclick = () => 部屋を開く(いまの部屋 || "作業場");

// ── 会話の窓（右）をたたむ・出す ──
const 窓を決める = 出す => {
  document.body.classList.toggle("madoneshi", !出す);
  $("窓を出す").hidden = 出す;
  try { localStorage.setItem("luna-mado", 出す ? "出す" : "たたむ"); } catch {}
  板の点を測る();
};
$("設定を開く").onclick = () => { if (いまの部屋 !== "LINE") 部屋を開く("LINE"); else 部屋を開く(いまの部屋); };
$("窓をたたむ").onclick = () => 窓を決める(false);
$("窓を出す").onclick = () => { 窓を決める(true); $("打つ").focus(); };
try { if (localStorage.getItem("luna-mado") === "たたむ") 窓を決める(false); } catch {}
$("引き出しを閉じる").onclick = () => 部屋を開く(いまの部屋);
document.addEventListener("keydown", e => { if (e.key === "Escape" && いまの部屋 && !document.querySelector("dialog[open]")) 部屋を開く(いまの部屋); });

function 覚えを描く() {
  $("覚えの中").innerHTML = !棚.ある
    ? `<p class="hint2">まだ覚えの棚がありません。ひとつ頼むと、作業場の中に「LUNA」フォルダを作って、そこに覚えていきます。</p>`
    : `<div class="oboebox">
        <div class="oboehead">おぼえ（${棚.おぼえ ? `${棚.おぼえ.length}字` : "まだ空"}）</div>
        <pre class="oboetext">${esc((棚.おぼえ || "").slice(0, 2000) || "（まだ何も書かれていません）")}</pre>
        <button type="button" class="pill" data-場所="${esc(棚.おぼえの道 || "")}">ファイルの場所を開く</button>
       </div>
       <div class="oboehead">覚えたやり方（${棚.できること.length}）</div>
       <ul class="list">${棚.できること.map(k => `
         <li><button type="button" class="item" data-場所="${esc(k.道)}"><span>${esc(k.名 || k.id)}</span></button></li>`).join("")
         || `<li class="empty">まだありません。ひとつ仕事をやり遂げると、やり方がここに残ります。</li>`}</ul>
       <div class="oboehead">自分で作った道具（${棚.道具.length}）</div>
       <ul class="list">${棚.道具.map(n => `<li><button type="button" class="item"><span>${esc(n)}</span></button></li>`).join("")
         || `<li class="empty">まだありません。道具が足りないと思ったとき、LUNA が自分で作ります。</li>`}</ul>`;
}

$("引き出し").onclick = async e => {
  const 部 = e.target.closest("[data-部屋]");
  if (部) { if (部.dataset.部屋 !== いまの部屋) 部屋を開く(部.dataset.部屋); return; }
  const 所 = e.target.closest("[data-場所]");
  if (所?.dataset.場所) { await api("/api/場所を開く", { 道: 所.dataset.場所 }); return; }
  const 外 = e.target.closest("[data-外す]"), 消 = e.target.closest("[data-消す]");
  if (外) {
    if (await 確かめる("作業場を外す", "この作業場を一覧から外します。フォルダと中のファイルは消えません。")) {
      await api("/api/作業場", { する: "外す", 道: 外.dataset.外す }); await 読み直す();
    }
    return;
  }
  if (消) {
    if (await 確かめる("会話を消す", "この会話を消します。元に戻せません。")) {
      await api("/api/会話", { する: "消す", id: 消.dataset.消す });
      if (いまの会話?.id === 消.dataset.消す) いまの会話 = null;
      await 読み直す(); 描く();
    }
    return;
  }
  const 場 = e.target.closest("[data-場]");
  if (場) { await api("/api/作業場", { する: "選ぶ", 道: 場.dataset.場 }); await 読み直す(); return; }
  const 会 = e.target.closest("[data-会話]");
  if (会) { 会話を開く(会.dataset.会話); return; }

  // 予約
  const 予消 = e.target.closest("[data-予約を消す]");
  if (予消) {
    if (await 確かめる("予約を消す", "この予約を消します。元に戻せません。")) {
      await api("/api/予約", { する: "消す", id: 予消.dataset.予約を消す }); await 予約を読む();
    }
    return;
  }
  const 予切 = e.target.closest("[data-予約を切り替え]");
  if (予切) { await api("/api/予約", { する: "切り替え", id: 予切.dataset.予約を切り替え }); await 予約を読む(); return; }
  const 予今 = e.target.closest("[data-予約をいますぐ]");
  if (予今) {
    const r = await api("/api/予約", { する: "いますぐ", id: 予今.dataset.予約をいますぐ });
    if (!r.ok) return 確かめる("動かせませんでした", r.why);
    await 読み直す();
    if (r.会話id) await 会話を開く(r.会話id);
    if (r.仕事id) { 自分の列.push({ 仕事id: r.仕事id, 会話id: r.会話id }); 列を見張る(); }
    return;
  }
  const 予直 = e.target.closest("[data-予約を直す]");
  if (予直) { 予約の窓を開く(予約たち.find(y => y.id === 予直.dataset.予約を直す)); return; }
};

// ── 予約 ──
let 予約たち = [];
const 日時の字 = s => { const d = new Date(s); return Number.isNaN(d.getTime()) ? "" : `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };

async function 予約を読む() {
  const r = await api("/api/予約").catch(() => null);
  予約たち = r?.ok ? r.予約たち : [];
  $("予約たち").innerHTML = 予約たち.map(y => `
    <li class="yoyaku${y.入 ? "" : " off"}">
      <button type="button" class="item" data-予約を直す="${esc(y.id)}" title="${esc(y.頼み)}">
        <span>${esc(y.名)}</span>
        <small>${esc(y.言い方)}${y.入 && y.次 ? ` ・ 次は ${esc(日時の字(y.次))}` : y.入 ? "" : " ・ 止めています"}</small>
      </button>
      <button type="button" class="x" data-予約をいますぐ="${esc(y.id)}" aria-label="いますぐ動かす">いますぐ</button>
      <button type="button" class="x" data-予約を切り替え="${esc(y.id)}" aria-label="${y.入 ? "止める" : "動かす"}">${y.入 ? "止める" : "動かす"}</button>
      <button type="button" class="x" data-予約を消す="${esc(y.id)}" aria-label="この予約を消す">消す</button>
    </li>`).join("")
    || `<li class="empty">「足す」で、決まった時間にやってほしいことを置けます（毎朝のまとめ・毎月末の請求書など）。</li>`;
}

let 直している = "";
function 予約の窓を開く(y) {
  直している = y?.id || "";
  $("予約の名").value = y?.名 || "";
  $("予約の頼み").value = y?.頼み || "";
  $("予約の型").value = y?.いつ?.型 || "毎日";
  $("予約の曜").value = String(y?.いつ?.曜 ?? 1);
  $("予約の日").value = String(y?.いつ?.日 ?? 1);
  $("予約の日付").value = y?.いつ?.日付 || "";
  $("予約の時刻").value = y?.いつ?.時刻 ? y.いつ.時刻.replace(/^(\d):/, "0$1:") : "09:00";
  型で出し入れ();
  $("予約の窓").showModal();
}
function 型で出し入れ() {
  const t = $("予約の型").value;
  $("予約の曜の枠").hidden = t !== "毎週";
  $("予約の日の枠").hidden = t !== "毎月";
  $("予約の日付の枠").hidden = t !== "一度だけ";
}
$("予約の型").onchange = 型で出し入れ;
$("予約を足す").onclick = () => 予約の窓を開く(null);
$("予約の窓を閉じる").onclick = () => $("予約の窓").close();
$("予約やめ").onclick = () => $("予約の窓").close();
$("予約を置く").onclick = async () => {
  const 予約 = {
    ...(直している ? { id: 直している } : {}),
    名: $("予約の名").value.trim(),
    頼み: $("予約の頼み").value.trim(),
    いつ: {
      型: $("予約の型").value, 時刻: $("予約の時刻").value || "9:00",
      曜: Number($("予約の曜").value), 日: Number($("予約の日").value), 日付: $("予約の日付").value,
    },
  };
  if (!予約.頼み) return 確かめる("置けません", "やってほしいことを書いてください。");
  const r = await api("/api/予約", { する: "置く", 予約 });
  if (!r.ok) return 確かめる("置けませんでした", r.why);
  $("予約の窓").close();
  await 予約を読む();
};

$("新しい会話").onclick = async () => {
  const r = await api("/api/会話", { する: "作る" });
  if (r.ok) { いまの会話 = r.会話; await 読み直す(); 描く(); $("打つ").focus(); }
};

$("中").onclick = async e => {
  const 場所 = e.target.closest("[data-場所]");
  if (場所) {
    const r = await api("/api/場所を開く", { 道: 場所.dataset.場所 });
    if (!r.ok) 確かめる("開けませんでした", r.why || "");
    return;
  }
  const b = e.target.closest("[data-様子]");
  if (b) {
    const d = $("様子" + b.dataset.様子);
    d.hidden = !d.hidden;
    b.textContent = d.hidden ? `はたらいた筋道（${d.children.length}）` : "筋道を畳む";
    return;
  }
  // LUNA からの問い（インスタに出しますか）に、その場で答える
  const 答 = e.target.closest("[data-こたえ]");
  if (答) { 問いに答える(答.closest("[data-きく]"), 答.dataset.こたえ === "はい"); return; }
  const 例 = e.target.closest("[data-例]");
  if (例) { $("打つ").value = 例.dataset.例; 伸ばす(); $("打つ").focus(); }
};

/** LUNA からの問いに答える（押しても、言葉で「出して」と言っても、ここに来ます） */
async function 問いに答える(札, はい) {
  if (!札) return;
  const id = 札.dataset.id;
  const 種 = 札.dataset.きく;
  const 会話id = いまの会話?.id;
  if (札.classList.contains("sunda")) return;      // 二度押し・二重投稿を止めます
  札.classList.add("sunda");
  const 直す = async () => { if (会話id) await 会話を開く(会話id); };
  if (種 === "作る") {
    札.textContent = はい ? "作りはじめます…" : "では、作りたい動画を言ってください。";
    const r = await api("/api/提案", { する: はい ? "作る" : "作らない", 案id: id, 会話id })
      .catch(() => ({ ok: false, why: "つながりませんでした" }));
    if (はい) 札.textContent = r.ok ? "作りはじめました。できあがったらここに出します。" : `作れませんでした（${r.why || ""}）。`;
    return 直す();
  }
  札.textContent = はい ? "インスタに出しています…（動画を渡すので、何分かかかります）" : "やめておきます。";
  const r = await api("/api/インスタ", { する: はい ? "投稿" : "出さない", 作品id: id, 会話id })
    .catch(() => ({ ok: false, why: "つながりませんでした" }));
  if (はい) 札.textContent = r.ok ? "インスタに出しました。" : `出せませんでした（${r.why || ""}）。`;
  return 直す();
}
/**
 * いま答えを待っている問いを探します。
 *   いちばん下の吹き出しの中にある、まだ答えていない札だけ。
 *   そうしないと、何日も前の札が、あとの「いいよ」を全部食べてしまいます。
 */
function 待っている問い() {
  const 最後 = [...document.querySelectorAll("#中 .msg")].pop();
  if (!最後) return null;
  return [...最後.querySelectorAll("[data-きく]:not(.sunda)")].pop() || null;
}

// ── 送る ──
// 打つ欄は中身に合わせて伸びる。いっぱいになるまでは巻物の帯を出さない
const 伸ばす = () => {
  const t = $("打つ");
  t.style.height = "auto";
  t.style.height = Math.min(t.scrollHeight, 180) + "px";
  t.style.overflowY = t.scrollHeight > 180 ? "auto" : "hidden";
};
$("打つ").oninput = 伸ばす;
$("打つ").onkeydown = e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $("送る形").requestSubmit(); } };
$("やめる").onclick = async () => { if (動いている) await api("/api/やめる", { id: 動いている.id }); };

// ── 声で話しかける（打たなくてよいように） ──
//   ブラウザの聞き取りを使います。話し終わって少し黙ると、そのまま送ります。
const 聞き取り器 = window.SpeechRecognition || window.webkitSpeechRecognition;
let 聞き手 = null, 聞いている = false;
if (!聞き取り器) $("こえ").hidden = true;
else {
  聞き手 = new 聞き取り器();
  聞き手.lang = "ja-JP";
  聞き手.continuous = false;
  聞き手.interimResults = true;
  let 固まった = "";
  聞き手.onstart = () => { 聞いている = true; 固まった = ""; $("こえ").classList.add("kiiteru"); $("添え").textContent = "聞いています…（もう一度押すと止めます）"; };
  聞き手.onresult = e => {
    let 途中 = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const 文 = e.results[i][0].transcript;
      if (e.results[i].isFinal) 固まった += 文; else 途中 += 文;
    }
    $("打つ").value = (固まった + 途中).trim();
    伸ばす();
  };
  聞き手.onerror = e => {
    $("添え").textContent = e.error === "not-allowed"
      ? "マイクが使えません。ブラウザの設定でマイクを許してください。"
      : e.error === "no-speech" ? "声が聞き取れませんでした。" : `聞き取りでつまずきました（${e.error}）`;
  };
  聞き手.onend = () => {
    聞いている = false;
    $("こえ").classList.remove("kiiteru");
    if ($("添え").textContent === "聞いています…（もう一度押すと止めます）") $("添え").textContent = "";
    if ($("打つ").value.trim()) $("送る形").requestSubmit();     // 話し終わったら、そのまま送ります
  };
  $("こえ").onclick = () => {
    if (聞いている) return 聞き手.stop();
    $("打つ").value = ""; 伸ばす();
    try { 聞き手.start(); } catch {}
  };
}

$("送る形").onsubmit = async e => {
  e.preventDefault();
  const text = $("打つ").value.trim();
  if (!text) return;
  // LUNA が「インスタに出しますか」と聞いているときは、その返事として受け取ります
  const 問 = 待っている問い();
  if (問 && !えらび) {
    const r = 選ぶ言葉(text, 0);
    if (r.する === "決める" || r.する === "やめる") {
      $("打つ").value = ""; 伸ばす();
      return 問いに答える(問, r.する === "決める");
    }
  }
  // 動画の型・出る子を選んでいる途中は、言葉をそのまま「選び」として受け取ります
  if (えらび) {
    $("打つ").value = ""; 伸ばす();
    if (えらび.段 === "名前") return 名前をもらう(text);
    return 選びの言葉(text);
  }
  if (!いまの会話) { const r = await api("/api/会話", { する: "作る" }); if (!r.ok) return 確かめる("始められませんでした", r.why); いまの会話 = r.会話; }

  const r = await api("/api/頼む", { id: いまの会話.id, text });
  if (!r.ok) return 確かめる("頼めませんでした", r.why);
  // 動画の頼みのときは、まず「型」と「使う子」を選んでもらいます
  if (r.支度) { $("打つ").value = ""; 伸ばす(); return 選ぶ板を出す(r.支度); }

  $("打つ").value = ""; 伸ばす();
  いまの会話.吹き出し = [...(いまの会話.吹き出し || []), { から: "人", text }];
  描く();
  読み直す();   // 始めた会話を、終わるのを待たずに左の一覧へ出す
  自分の列.push({ 仕事id: r.仕事id, 会話id: いまの会話.id });
  列を見張る();   // 動いている間に送った分は、順番に見ていきます
  $("打つ").focus();
};

// ── 送った頼みを、順に見張る（動いている間でも、次の頼みを積めます） ──
const 自分の列 = [];
let 見張り中 = false;
async function 列を見張る() {
  if (見張り中) return;
  見張り中 = true;
  $("やめる").hidden = false;
  document.body.classList.add("hataraki");
  let 最後の会話 = "";
  while (自分の列.length) {
    const { 仕事id, 会話id } = 自分の列.shift();
    最後の会話 = 会話id;
    await 見張る(仕事id);
    if (自分の列.length) await 会話を開く(会話id);
  }
  見張り中 = false;
  動いている = null; 目当て = 0;
  $("やめる").hidden = true;
  $("円の字").textContent = "話しかけてください"; $("仕事の字").textContent = "";
  $("計の字").textContent = "待機"; 始まり = 0; 計を進める();
  document.body.classList.remove("hataraki");
  if (最後の会話) await 会話を開く(最後の会話);
  予約を読む();
  $("打つ").focus();
}

/** 1つの仕事を、終わるまで見張る（順番待ちの間も、ここで待ちます） */
async function 見張る(仕事id) {
  動いている = { id: 仕事id, 様子: [] };
  目当て = 1;
  $("円の字").textContent = "手を動かしています";
  始まり = Date.now(); $("計の字").textContent = "作業中"; 計を進める();
  document.body.classList.add("hataraki");
  const 待ちの字 = () => (自分の列.length ? `（このあと ${自分の列.length} 件）` : "");
  $("添え").textContent = `Codex が手を動かしています…${待ちの字()}`;

  let 待っていた = false;
  while (true) {
    await new Promise(ok => setTimeout(ok, 1000));
    const s = await api(`/api/仕事?id=${encodeURIComponent(仕事id)}`).catch(() => ({ ok: false }));
    if (!s.ok) break;
    if (s.待ち) {
      // まだ順番待ち（前の仕事が動いています）
      待っていた = true;
      目当て = 0; 始まり = 0;
      $("円の字").textContent = `順番待ち（${s.並び}番目）`;
      $("計の字").textContent = "順番待ち"; 計を進める();
      $("添え").textContent = `前の仕事が終わるのを待っています（${s.並び}番目）${待ちの字()}`;
      $("仕事の字").textContent = "";
      continue;
    }
    if (待っていた) {
      待っていた = false; 目当て = 1; 始まり = Date.now();
      $("円の字").textContent = "手を動かしています";
      $("計の字").textContent = "作業中"; 計を進める();
      $("添え").textContent = `Codex が手を動かしています…${待ちの字()}`;
    }
    動いている.様子 = s.様子 || [];
    const d = $("いまの様子");
    if (d) {
      // 増えた行だけを足す（全部書き直すとちらつくので）。新しい行は下からすっと出る
      if (d.dataset.はじめ !== "済") { d.innerHTML = ""; d.dataset.はじめ = "済"; }
      for (let i = d.children.length; i < 動いている.様子.length; i++) {
        const x = 動いている.様子[i];
        const 行 = document.createElement("div");
        if (x.種類 === "しくじり") 行.className = "bad";
        行.textContent = x.文;
        d.append(行);
      }
      下へ送る();
    }
    $("仕事の字").textContent = 動いている.様子.at(-1)?.文 || "";   // 月の下に、いま何をしているかを1行
    if (s.済) { $("添え").textContent = s.使った ? `終わりました（読んだ ${s.使った.読んだ}・書いた ${s.使った.書いた}）` : "終わりました"; break; }
  }
}

// ── 公式LINE（スマホから頼んで、返事とできた物を受け取る） ──
function LINEを出す(s) {
  if (!s || s.ok === false) { $("LINEの様子").textContent = s?.why || "読めませんでした"; return; }
  $("LINEの作業場").value = s.作業場 || "";
  $("LINEの人たち").value = (s.許す人たち || []).join("\n");
  $("LINEのシークレット").placeholder = s.シークレットあり ? "入っています（直すときだけ打ち替え）" : "LINE Developers のチャネル基本設定";
  $("LINEの鍵").placeholder = s.鍵あり ? "入っています（直すときだけ打ち替え）" : "長期のアクセストークン";
  const 行 = [];
  行.push(s.立っている ? "いま、外からの頼みを受けています。" : "いまは止まっています。");
  const 待ち受け = s.入口 ? `${s.入口}/line/webhook` : "";
  $("LINEのURLを写す").hidden = !待ち受け;
  $("LINEのURLを写す").dataset.url = 待ち受け;
  if (待ち受け) 行.push(`LINE Developers の Webhook URL に、これを貼ってください：<br><b>${esc(待ち受け)}</b>`);
  if (s.トンネル) 行.push("トンネル（cloudflared）が開いています。LUNA を閉じると URL は変わるので、そのときは貼り直してください。");
  $("LINEの様子").innerHTML = 行.join("<br>");
}
async function LINEを読む() { LINEを出す(await api("/api/LINE").catch(() => ({ ok: false, why: "つながりませんでした" }))); }
const LINEへ = async 中身 => {
  $("LINEの様子").textContent = "…";
  const r = await api("/api/LINE", 中身).catch(() => ({ ok: false, why: "つながりませんでした" }));
  if (!r.ok) { $("LINEの様子").textContent = r.why || "できませんでした"; return r; }
  LINEを出す(r);
  return r;
};
$("LINEのURLを写す").onclick = async e => {
  const u = e.currentTarget.dataset.url || "";
  if (!u) return;
  try { await navigator.clipboard.writeText(u); e.currentTarget.textContent = "写しました"; }
  catch { e.currentTarget.textContent = "写せませんでした"; }
  setTimeout(() => { e.currentTarget.textContent = "Webhook URL を写す"; }, 2000);
};
$("LINEをしまう").onclick = async () => {
  const 中身 = {
    する: "しまう",
    作業場: $("LINEの作業場").value,
    許す人たち: $("LINEの人たち").value.split("\n"),
  };
  if ($("LINEのシークレット").value.trim()) 中身.シークレット = $("LINEのシークレット").value;
  if ($("LINEの鍵").value.trim()) 中身.鍵 = $("LINEの鍵").value;
  await LINEへ(中身);
  $("LINEのシークレット").value = ""; $("LINEの鍵").value = "";
};
$("LINEをつなぐ").onclick = () => LINEへ({ する: "つなぐ" });
$("LINEを止める").onclick = () => LINEへ({ する: "止める" });
$("LINEをためす").onclick = async () => {
  const r = await api("/api/LINE", { する: "ためす" }).catch(() => ({ ok: false, why: "つながりませんでした" }));
  $("LINEの様子").textContent = r.ok ? "送りました。スマホの LINE を見てください。" : (r.why || "送れませんでした");
};

// ── どうぶつ動画スタジオ（話しかけると、台本を書いて動画まで作ります） ──
let スタジオの口 = "http://127.0.0.1:7860";
function スタジオを出す(s) {
  if (!s || s.ok === false) { $("スタジオの様子").textContent = s?.why || "読めませんでした"; return; }
  スタジオの口 = s.口 || スタジオの口;
  if (document.activeElement !== $("スタジオの口")) $("スタジオの口").value = s.口 || "";
  const 行 = [];
  行.push(!s.入 ? "つなぎを切ってあります。"
    : s.立っている ? `つながっています（スタジオ ${esc(s.版 || "")}）。` : `${esc(s.why || "つながりません")}。`);
  if (s.入 && s.立っている && !s.comfy) 行.push("絵と動画のAI（ComfyUI）が動いていません。スタジオの画面で確かめてください。");
  $("スタジオの様子").innerHTML = 行.join("<br>");
  $("作っている動画").innerHTML = (s.作っている || []).map(x => `
    <li><button type="button" class="item" disabled><span>${esc(x.題)}</span></button>
      <span class="x" style="pointer-events:none">${esc(x.進み)}</span></li>`).join("")
    || `<li class="empty">いま作っている動画はありません。</li>`;
}
async function スタジオを読む() { スタジオを出す(await api("/api/スタジオ").catch(() => ({ ok: false, why: "つながりませんでした" }))); }
$("スタジオをつなぐ").onclick = async () => {
  $("スタジオの様子").textContent = "…";
  スタジオを出す(await api("/api/スタジオ", { する: "しまう", 入: true, 口: $("スタジオの口").value }).catch(() => ({ ok: false, why: "つながりませんでした" })));
};
$("スタジオを切る").onclick = async () => {
  スタジオを出す(await api("/api/スタジオ", { する: "しまう", 入: false }).catch(() => ({ ok: false, why: "つながりませんでした" })));
};

// これまでに作った動画を、この引き出しの中で見ます（スタジオの画面へは行きません）
let 開いた作品 = "";
async function 作った動画たちを読む() {
  const 枠 = $("作った動画たち");
  const r = await api("/api/スタジオの作品たち").catch(() => ({ ok: false, why: "つながりませんでした" }));
  if (!r.ok) { 枠.innerHTML = `<p class="hint2">${esc(r.why || "読めませんでした")}</p>`; return; }
  枠.innerHTML = (r.作品たち || []).map(x => `
    <div class="saku">
      <button type="button" class="sakub" data-作品="${esc(x.id)}">
        ${x.絵 ? `<img src="${esc(物の先(x.絵))}" alt="">` : `<span class="sakue"></span>`}
        <span class="sakut">${esc(x.題)}</span><span class="sakus">${esc(x.様)}</span></button>
      ${開いた作品 === x.id && x.動画 ? 物の札("動画", x.動画) : ""}
      ${開いた作品 === x.id && !x.動画 ? `<p class="hint2">まだ動画はできていません。</p>` : ""}
    </div>`).join("") || `<p class="hint2">まだ作った動画はありません。</p>`;
  枠.querySelectorAll("[data-作品]").forEach(b => b.onclick = () => {
    開いた作品 = 開いた作品 === b.dataset.作品 ? "" : b.dataset.作品;
    作った動画たちを読む();
  });
}

// ── インスタ（数字を読んで、人が「いいよ」と言ったら投稿します） ──
function インスタを出す(s) {
  if (!s || s.ok === false) { $("インスタの様子").textContent = s?.why || "読めませんでした"; return; }
  if (document.activeElement !== $("インスタのID")) $("インスタのID").value = s.アカウント || "";
  if (s.鍵あり && document.activeElement !== $("インスタの鍵")) $("インスタの鍵").placeholder = "鍵は入っています（替えるときだけ貼ってください）";
  if (document.activeElement !== $("インスタのひな形")) $("インスタのひな形").value = s.ひな形 ?? "";
  if (document.activeElement !== $("インスタのタグ")) $("インスタのタグ").value = s.ハッシュタグ ?? "";
  $("インスタの様子").textContent = !s.入 ? "つなぎを切ってあります。"
    : s.立っている ? `つながっています（@${s.名前}・フォロワー ${s.フォロワー}人・投稿 ${s.投稿の数}件）。` : `${s.why || "つながりません"}。`;
  つなぎ.インスタ = !!(s.入 && s.立っている);
  つなぎの印を描く();
}
async function インスタを読む() { インスタを出す(await api("/api/インスタ").catch(() => ({ ok: false, why: "つながりませんでした" }))); }
$("インスタをつなぐ").onclick = async () => {
  $("インスタの様子").textContent = "…";
  インスタを出す(await api("/api/インスタ", {
    する: "しまう", 入: true, アカウント: $("インスタのID").value, 鍵: $("インスタの鍵").value,
    ひな形: $("インスタのひな形").value, ハッシュタグ: $("インスタのタグ").value,
  })
    .catch(() => ({ ok: false, why: "つながりませんでした" })));
  $("インスタの鍵").value = "";
};
$("インスタを切る").onclick = async () => {
  インスタを出す(await api("/api/インスタ", { する: "しまう", 入: false }).catch(() => ({ ok: false, why: "つながりませんでした" })));
};
// LUNA の方からの提案（朝いちばん）
function 提案を出す(s) {
  if (!s || s.ok === false) { $("提案の様子").textContent = s?.why || "読めませんでした"; return; }
  if (document.activeElement !== $("提案の時")) $("提案の時").value = s.時 || "08:00";
  $("提案の様子").textContent = s.入
    ? `毎朝 ${s.時} に声をかけます。${s.出した日 ? `（今日の分は出しました）` : ""}`
    : "こちらからは声をかけません。";
}
async function 提案を読む() { 提案を出す(await api("/api/提案").catch(() => ({ ok: false, why: "つながりませんでした" }))); }
$("提案をしまう").onclick = async () => {
  提案を出す(await api("/api/提案", { する: "しまう", 入: true, 時: $("提案の時").value }).catch(() => ({ ok: false, why: "つながりませんでした" })));
};
$("提案を切る").onclick = async () => {
  提案を出す(await api("/api/提案", { する: "しまう", 入: false }).catch(() => ({ ok: false, why: "つながりませんでした" })));
};
$("提案をいま出す").onclick = async () => {
  $("提案の様子").textContent = "数字を読んで、今日の案を考えています…";
  const r = await api("/api/提案", { する: "いま出す", 会話id: いまの会話?.id || "" }).catch(() => ({ ok: false, why: "つながりませんでした" }));
  $("提案の様子").textContent = r.ok ? "会話に出しました。" : (r.why || "出せませんでした");
  if (r.ok) { 部屋を開く(いまの部屋); if (r.会話id) 会話を開く(r.会話id); }
};

$("インスタのまとめ").onclick = async () => {
  const 枠 = $("インスタの数字"); 枠.hidden = false; 枠.textContent = "数えています…";
  const r = await api("/api/インスタ", { する: "まとめ" }).catch(() => ({ ok: false, why: "つながりませんでした" }));
  枠.textContent = r.ok ? r.文 : (r.why || "読めませんでした");
};

// 計器の下に出す、つなぎの印（スタジオ・LINE・インスタ）
const つなぎ = { スタジオ: false, LINE: false, インスタ: false };
function つなぎの印を描く() {
  $("つなぎの印").innerHTML = Object.entries(つなぎ).map(([名, 入]) =>
    `<span class="${入 ? "tsunagatta" : ""}"><i aria-hidden="true"></i>${esc(名)}</span>`).join("");
}
async function つなぎを数える() {
  const [s1, s2, s3] = await Promise.all([
    api("/api/スタジオ").catch(() => ({})), api("/api/LINE").catch(() => ({})), api("/api/インスタ").catch(() => ({})),
  ]);
  つなぎ.スタジオ = !!(s1.入 && s1.立っている);
  つなぎ.LINE = !!(s2.入 && s2.立っている);
  つなぎ.インスタ = !!(s3.入 && s3.立っている);
  つなぎの印を描く();
}

// ── 動画の型と、使う子を選ぶ板 ──
//   「動画を作って」と言われたら、すぐには作らず、型と出る子を見せて決めてもらいます。
let えらび = null;                        // { 頼み, 見本, 型たち, 子たち, 型, 子たち選び:Set }
const 物の先 = 道 => `/api/スタジオの物?道=${encodeURIComponent(道)}`;

function 選ぶ板を出す(支) {
  えらび = {
    ...支, 段: "型", 型: "",
    選んだ子: new Set((支.子たち || []).map(p => p.id).slice(0, 3)),
  };
  言い足す("AI", えらび.見本
    ? `「${支.頼み}」ですね。見本の動画も読んで、それに似せます。\nまず、どの型でいきますか。番号でも「左のやつ」でも、「おまかせ」でもいいです。`
    : `「${支.頼み}」ですね。まず、どの型でいきますか。番号でも「左のやつ」でも、「おまかせ」でもいいです。`);
  選ぶ板を描く();
}
function 選ぶ板を閉じる() {
  えらび = null;
  $("えらぶ").hidden = true; $("えらぶ").innerHTML = "";
  document.body.classList.remove("erabuari");
  仮を消す();
  添えを戻す();
}
/** 画面だけの吹き出し（台帳には残しません。選び終わると消えます） */
let 仮の吹き出し = [];
function 言い足す(から, text) { 仮の吹き出し.push({ から, text, 仮: true }); 描く(); }
function 仮を消す() { 仮の吹き出し = []; 描く(); }
const 添えを戻す = () => { $("添え").textContent = ""; };

/** いま並んでいるものの数と名前（言葉で選ぶときの当て先） */
function 並び() {
  if (!えらび) return { 数: 0, 名前たち: [] };
  if (えらび.段 === "型") return { 数: (えらび.型たち || []).length, 名前たち: (えらび.型たち || []).map(r => r.題) };
  return { 数: (えらび.子たち || []).length, 名前たち: (えらび.子たち || []).map(p => p.名前) };
}

function 選ぶ板を描く() {
  const 枠 = $("えらぶ");
  if (!えらび) return 選ぶ板を閉じる();
  if (えらび.段 === "名前") { 枠.hidden = true; return; }
  枠.hidden = false;
  document.body.classList.add("erabuari");
  const 型 = えらび.段 === "型";
  枠.innerHTML = 型
    ? `<div class="narabi">${(えらび.型たち || []).map((r, i) => `
        <button type="button" class="fuda${えらび.型 === r.id ? " eranda" : ""}" data-型="${esc(r.id)}" title="${esc(r.中身)}">
          <span class="ban">${i + 1}</span>
          ${r.絵 ? `<img class="fudae" src="${esc(物の先(r.絵))}" alt="">` : `<span class="fudae"></span>`}
          <span class="fudat">${esc(r.題)}</span></button>`).join("")}
        <button type="button" class="fuda omakase" data-型=""><span class="fudae">おまかせ</span>
          <span class="fudat">型を決めない</span></button></div>`
    : `<div class="narabi">${(えらび.子たち || []).map((p, i) => `
        <button type="button" class="fuda ko${えらび.選んだ子.has(p.id) ? " eranda" : ""}" data-子="${esc(p.id)}">
          <span class="ban">${i + 1}</span>
          ${p.写真?.[0] ? `<img class="fudae" src="${esc(物の先(p.写真[0]))}" alt="">` : `<span class="fudae"></span>`}
          <span class="fudat">${esc(p.名前)}</span></button>`).join("")
        || `<p class="hint2">まだ子が登録されていません。「写真を入れる」から足してください。</p>`}
        <label class="fuda irete"><span class="fudae">＋</span><span class="fudat">写真を入れる</span>
          <input id="新しい子の写真" type="file" accept="image/*" multiple hidden></label></div>`;

  枠.querySelectorAll("[data-型]").forEach(b => b.onclick = () => 型を決める(b.dataset.型));
  枠.querySelectorAll("[data-子]").forEach(b => b.onclick = () => {
    const id = b.dataset.子;
    えらび.選んだ子.has(id) ? えらび.選んだ子.delete(id) : えらび.選んだ子.add(id);
    選ぶ板を描く();
  });
  const 入 = $("新しい子の写真");
  if (入) 入.onchange = () => 写真から子を足す([...(入.files || [])]);
  $("添え").textContent = 型
    ? "型を選んでください（「3番」「左のやつ」「おまかせ」）"
    : "この子たちでいいですか（「いいよ」「2番はいらない」「左の子だけ」）";
  下へ送る();
}

function 型を決める(id) {
  えらび.型 = id;
  const 題 = (えらび.型たち || []).find(r => r.id === id)?.題 || "おまかせ";
  言い足す("AI", `${題} でいきます。\nこの子たちでいいですか。「いいよ」でそのまま、「2番はいらない」「左の子だけ」でも変えられます。`);
  えらび.段 = "子";
  選ぶ板を描く();
}

/** 選ぶ待ちのときに話しかけられた言葉を、選び・決め・やめ として受け取る */
async function 選びの言葉(text) {
  const { 数, 名前たち } = 並び();
  const r = 選ぶ言葉(text, 数);
  const 名 = r.する === "分からない" ? 名前で拾う(text, 名前たち) : [];
  const 番号たち = r.番号たち.length ? r.番号たち : 名;

  if (r.する === "やめる") { 言い足す("人", text); 言い足す("AI", "やめておきます。"); setTimeout(選ぶ板を閉じる, 1600); return; }
  if (r.する === "見本") { えらび.見本 = r.url; 言い足す("人", text); 言い足す("AI", "その動画を見本にします。"); return; }

  言い足す("人", text);
  if (えらび.段 === "型") {
    if (r.する === "おまかせ" || r.する === "決める") return 型を決める("");
    if (番号たち.length) return 型を決める(えらび.型たち[番号たち[0] - 1]?.id || "");
    return 言い足す("AI", "どの型か分かりませんでした。「3番」「左のやつ」「おまかせ」のように言ってください。");
  }
  // 出る子
  const 子 = えらび.子たち || [];
  if (r.する === "全部") { えらび.選んだ子 = new Set(子.map(p => p.id)); 選ぶ板を描く(); return 言い足す("AI", "全員で作ります。「いいよ」で始めます。"); }
  if (r.する === "外す") {
    for (const n of 番号たち) えらび.選んだ子.delete(子[n - 1]?.id);
    選ぶ板を描く();
    return 言い足す("AI", `外しました（残り${えらび.選んだ子.size}匹）。「いいよ」で始めます。`);
  }
  if (番号たち.length) {
    えらび.選んだ子 = new Set(番号たち.map(n => 子[n - 1]?.id).filter(Boolean));
    選ぶ板を描く();
    const 名前 = [...えらび.選んだ子].map(id => 子.find(p => p.id === id)?.名前).join("・");
    return 言い足す("AI", `${名前} で作ります。「いいよ」で始めます。`);
  }
  if (r.する === "決める" || r.する === "おまかせ") return これで作る();
  return 言い足す("AI", "分かりませんでした。「いいよ」「2番はいらない」「左の子だけ」のように言ってください。");
}

const 絵を読む = f => new Promise((ok, だめ) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result || ""));
  r.onerror = () => だめ(new Error("写真が読めませんでした"));
  r.readAsDataURL(f);
});

/** 写真を選んだら、名前だけ聞いて、その子を足します */
async function 写真から子を足す(ファイル) {
  if (!ファイル.length || !えらび) return;
  えらび.待ちの写真 = ファイル.slice(0, 3);
  えらび.段 = "名前";
  言い足す("AI", `写真を${えらび.待ちの写真.length}枚もらいました。この子の名前は何ですか。（「ココ・ポメラニアン」のように種類も言えます）`);
  $("添え").textContent = "この子の名前を言ってください";
}

/** 名前を言われたら、スタジオに登録して一覧に足します */
async function 名前をもらう(text) {
  言い足す("人", text);
  const [名前, 種類 = ""] = text.split(/[・,、\s]+/);
  言い足す("AI", `${名前} を入れています…`);
  try {
    const 写真たち = [];
    for (const f of えらび.待ちの写真) 写真たち.push(await 絵を読む(f));
    const r = await api("/api/スタジオの子", { 名前, 種類, 写真たち });
    if (!r.ok) { えらび.段 = "子"; 選ぶ板を描く(); return 言い足す("AI", `足せませんでした（${r.why || ""}）。`); }
    const 支 = await api("/api/動画の支度");
    if (支.ok) { えらび.子たち = 支.子たち; えらび.型たち = 支.型たち; えらび.選んだ子.add(r.id); }
    えらび.待ちの写真 = null;
    えらび.段 = "子";
    選ぶ板を描く();
    言い足す("AI", `${名前} を足しました。この子たちでいいですか。`);
  } catch (e) {
    えらび.段 = "子"; 選ぶ板を描く();
    言い足す("AI", `足せませんでした（${String(e?.message || e)}）。`);
  }
}

async function これで作る() {
  const text = String(えらび?.頼み || "").trim();
  if (!text) return 言い足す("AI", "どんな動画にするかが分かりませんでした。もう一度言ってください。");
  言い足す("AI", "はじめています…");
  const 送り = { id: いまの会話?.id, text, 型: えらび.型 || "", 子たち: [...えらび.選んだ子], 見本: えらび.見本 || "" };
  const r = await api("/api/動画をはじめる", 送り);
  if (!r.ok) return 言い足す("AI", `はじめられませんでした（${r.why || ""}）。`);
  選ぶ板を閉じる();
  いまの会話.吹き出し = [...(いまの会話.吹き出し || []), { から: "人", text }];
  描く(); 読み直す();
  板を描く().catch(() => {});
}

// ── 浮かぶ板（いま何をしているかが、計器のまわりに浮かびます） ──
//   押すと、その仕事のはたらいた筋道が板の中に開きます。
let 開いている板 = "";
let 開いた筋道 = [];
export const 仕事の名 = 文 => {
  const s = String(文 || "");
  if (/動画|映像|リール|ショート|編集|mp4/i.test(s)) return "動画";
  if (/見積/.test(s)) return "見積書";
  if (/請求|入金/.test(s)) return "請求書";
  if (/画像|絵|サムネ|ロゴ|写真/.test(s)) return "画像";
  if (/調べ|検索|まとめ|要点|分析/.test(s)) return "調べ物";
  if (/投稿|インスタ|SNS|コメント/i.test(s)) return "SNS";
  if (/直|作っ|作り|書き|作る|直す|コード|アプリ|画面/.test(s)) return "手を動かす";
  return "仕事";
};
const 時間の字 = 秒 => `${String(Math.floor((秒 || 0) / 60)).padStart(2, "0")}:${String((秒 || 0) % 60).padStart(2, "0")}`;
const 札の組 = { 待ち: "matsu", 済: "sunda", しくじり: "bad", "動いている": "" };

function 板の点を測る() {
  const わく = 面.getBoundingClientRect();
  const 芯x = わく.width / 2, 芯y = わく.height / 2;
  板の点たち = [...document.querySelectorAll(".ita")].map(e => {
    const b = e.getBoundingClientRect();
    const x = (b.left + b.width / 2 - わく.left) < 芯x ? b.right - わく.left : b.left - わく.left;
    const y = (b.top + b.height / 2 - わく.top) < 芯y ? b.bottom - わく.top : b.top - わく.top;
    return { x, y };
  });
}

// 板は作り直さず、中の字だけ書き替えます（作り直すと、浮かび上がる動きが毎回かかって点滅します）
const 板の札 = new Map();          // 仕事id → その板の作り

function 板を作る() {
  const b = document.createElement("button");
  b.type = "button"; b.className = "ita";
  b.innerHTML = `<span class="itatop"><i class="led" aria-hidden="true"></i><span class="itakind"></span><b></b></span>
    <span class="itaname"></span><span class="itanow"></span>
    <span class="itamiru" hidden><i class="sankaku" aria-hidden="true"></i>押すと見られます</span>
    <span class="itamikata" hidden></span>
    <span class="itasteps" hidden></span>`;
  return b;
}
const 字を入れる = (e, 文) => { if (e.textContent !== 文) e.textContent = 文; };

function 板に中身(b, s, 所) {
  const 組 = ["ita", 所, 札の組[s.様] || "", s.id === 開いている板 ? "hiraku" : ""].filter(Boolean).join(" ");
  if (b.className !== 組) b.className = 組;
  if (b.dataset.仕事 !== s.id) b.dataset.仕事 = s.id;
  b.dataset.会話 = s.会話id || "";
  字を入れる(b.querySelector(".itakind"), `${仕事の名(s.頼み)}${s.様 === "待ち" ? `・順番待ち${s.並び}` : s.様 === "済" ? "・終わりました" : s.様 === "しくじり" ? "・つまずきました" : ""}`);
  字を入れる(b.querySelector(".itatop b"), 時間の字(s.秒));
  字を入れる(b.querySelector(".itaname"), s.頼み);
  字を入れる(b.querySelector(".itanow"), s.一手 || "はじめています…");

  // 動画の板を開いたら、いまできている絵（またはできあがった動画）をここで見ます
  const 見られる = !!(s.物 && 物の道か(s.物.道));
  const 見える印 = b.querySelector(".itamiru");
  見える印.hidden = !(見られる && s.id !== 開いている板);
  const 見 = b.querySelector(".itamikata");
  const 出す = s.id === 開いている板 && 見られる;
  見.hidden = !出す;
  const 印 = 出す ? `${s.物.種類}:${s.物.道}` : "";
  if (見.dataset.物 !== 印) { 見.dataset.物 = 印; 見.innerHTML = 出す ? 物の札(s.物.種類, s.物.道) : ""; }

  const 筋 = b.querySelector(".itasteps");
  const 筋を出す = s.id === 開いている板 && !s.id.startsWith("v");
  筋.hidden = !筋を出す;
  if (筋を出す) {
    const 文 = (開いた筋道.length ? 開いた筋道 : [{ 文: "まだ何も残っていません" }])
      .slice(-40).map(x => `<span class="${x.種類 === "しくじり" ? "bad" : ""}">${esc(x.文)}</span>`).join("");
    if (筋.dataset.文 !== 文) { 筋.dataset.文 = 文; 筋.innerHTML = 文; }
  }
}

async function 板を描く() {
  const 枠 = $("板たち");
  const r = await api("/api/仕事たち").catch(() => ({ ok: false }));
  const 並び = (r.ok ? r.仕事たち : []).slice(-4);
  document.body.classList.toggle("itaari", 並び.length > 0);
  if (開いている板 && !並び.some(s => s.id === 開いている板)) { 開いている板 = ""; 開いた筋道 = []; }

  const 所 = ["p1", "p2", "p3", "p4"];
  const 残す = new Set(並び.map(s => s.id));
  for (const [id, e] of [...板の札]) if (!残す.has(id)) { e.remove(); 板の札.delete(id); }
  並び.forEach((s, i) => {
    let b = 板の札.get(s.id);
    if (!b) { b = 板を作る(); 板の札.set(s.id, b); 枠.append(b); }
    板に中身(b, s, 所[i]);
  });
  板の点を測る();
}

$("板たち").onclick = async e => {
  const b = e.target.closest("[data-仕事]");
  if (!b || e.target.closest("video, audio")) return;      // 動画の操作は、板を閉じません
  const id = b.dataset.仕事;
  開いている板 = 開いている板 === id ? "" : id;
  開いた筋道 = [];
  if (開いている板 && !id.startsWith("v")) {
    const s = await api(`/api/仕事?id=${encodeURIComponent(id)}`).catch(() => ({ ok: false }));
    if (s.ok) 開いた筋道 = s.様子 || [];
  }
  await 板を描く();
};
setInterval(() => {
  板を描く().catch(() => {});
  if (開いている板) api(`/api/仕事?id=${encodeURIComponent(開いている板)}`)
    .then(s => { if (s.ok) 開いた筋道 = s.様子 || []; }).catch(() => {});
  if (いまの部屋 === "スタジオ") スタジオを読む().catch(() => {});
}, 1400);
板を描く().catch(() => {});
addEventListener("resize", () => 板の点を測る());

// ── アップデート（新しい版が出たら、上に帯で知らせる） ──
async function 新しい版を見る() {
  const r = await api("/api/新しい版");
  if (!r.ok || !r.available) return;
  $("知らせの字").innerHTML = `新しい版 <b>${esc(r.latest)}</b> があります（いまは ${esc(r.current)}）${r.notes ? "　" + esc(String(r.notes).split("\n")[0]) : ""}`;
  $("知らせの帯").hidden = false;
}
$("あとで").onclick = () => { $("知らせの帯").hidden = true; };
$("アップデートする").onclick = async () => {
  const b = $("アップデートする");
  b.disabled = true; $("知らせの字").textContent = "新しい版を入れています…";
  const r = await api("/api/アップデート", { する: "入れる" });
  b.disabled = false;
  if (!r.ok) { $("知らせの字").textContent = "入れられませんでした"; return 確かめる("アップデートできませんでした", `${r.why || ""}\n\n${(r.記録 || []).join("\n")}`); }
  if (!r.入れた) { $("知らせの帯").hidden = true; return; }
  if (await 確かめる("新しい版にしました", `版 ${r.版} にしました。画面を立ち上げ直すと新しい版になります。いま立ち上げ直しますか。`)) {
    await api("/api/立ち上げ直す", {});
    $("知らせの字").textContent = "立ち上げ直しています…";
    setTimeout(() => location.reload(), 2500);
  }
};

await 読み直す();
ホーム = await api("/api/ホーム").then(r => (r.ok ? r : ホーム)).catch(() => ホーム);
const 最初 = 様子.会話たち?.[0];
if (最初) await 会話を開く(最初.id); else 描く();
新しい版を見る();                       // 開いたときと、1時間ごとに
setInterval(新しい版を見る, 60 * 60 * 1000);
つなぎを数える().catch(() => {});        // 計器の下の、つなぎの印
setInterval(() => つなぎを数える().catch(() => {}), 60 * 1000);
