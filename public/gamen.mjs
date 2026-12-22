// LUNA の画面（渡すアプリ）。頭は Codex で、答えるのも手を動かすのも Codex です。
//   口は luna.mjs（/api/様子・/api/作業場・/api/会話・/api/会話の中身・/api/頼む・/api/仕事・/api/やめる）。
//   この画面は会社のデータにはつながりません。
import { 文を飾る } from "/kazari.mjs";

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
function 時計を進める() {
  const d = new Date();
  $("時計").textContent = `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
  $("日付").textContent = `${d.getMonth() + 1}月${d.getDate()}日（${曜日[d.getDay()]}）`;
}
時計を進める(); setInterval(時計を進める, 20000);

// 輪の中の読み。待っている間は「待機 --:--」、頼んでいる間は手を動かしている長さ
let 始まり = 0;
function 計を進める() {
  if (!始まり) { $("計の秒").textContent = "--:--"; return; }
  const 秒 = Math.max(0, Math.floor((Date.now() - 始まり) / 1000));
  $("計の秒").textContent = `${String(Math.floor(秒 / 60)).padStart(2, "0")}:${String(秒 % 60).padStart(2, "0")}`;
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
let 強さ = 0;          // 0＝待っている・1＝手を動かしている
let 目当て = 0;
let 時 = 0, 前の刻 = 0;
const 色を取る = な => getComputedStyle(document.documentElement).getPropertyValue(な).trim();

const 周 = Math.PI * 2;

// ── 板の下を流れる波（軽くするため、2こまに1回・粗い目で描きます） ──
const 波面 = $("波"), 波筆 = 波面.getContext("2d");
let こま = 0;
const 波たち = [
  { 高: 0.22, 振: 0.060, 波数: 1.5, 速: 0.000085, 濃: 0.42, 細: 1.6 },
  { 高: 0.40, 振: 0.080, 波数: 1.1, 速: -0.000062, 濃: 0.34, 細: 1.2 },
  { 高: 0.58, 振: 0.070, 波数: 2.1, 速: 0.000110, 濃: 0.28, 細: 1.0 },
  { 高: 0.74, 振: 0.095, 波数: 0.8, 速: -0.000048, 濃: 0.24, 細: 1.8 },
  { 高: 0.90, 振: 0.055, 波数: 2.8, 速: 0.000135, 濃: 0.20, 細: 1.0 },
];
function 波を描く(芯) {
  const 幅 = 波面.clientWidth || 1, 高 = 波面.clientHeight || 1;
  if (波面.width !== 幅 || 波面.height !== 高) { 波面.width = 幅; 波面.height = 高; }
  波筆.clearRect(0, 0, 幅, 高);
  const うねり = 1 + 強さ * 0.9;
  for (let i = 0; i < 波たち.length; i++) {
    const w = 波たち[i];
    波筆.beginPath();
    for (let x = 0; x <= 幅; x += 10) {
      const f = x / 幅;
      const y = 高 * w.高
        + 高 * w.振 * うねり * Math.sin(f * 周 * w.波数 + 時 * w.速 * 周 + i)
        + 高 * w.振 * 0.45 * うねり * Math.sin(f * 周 * (w.波数 * 2.3) - 時 * w.速 * 1.7 * 周);
      if (x) 波筆.lineTo(x, y); else 波筆.moveTo(x, y);
    }
    const 帯 = 波筆.createLinearGradient(0, 0, 幅, 0);
    const 濃 = (w.濃 * (0.5 + 強さ * 0.8)).toFixed(3);
    帯.addColorStop(0, `rgba(${芯},0)`);
    帯.addColorStop(0.35, `rgba(${芯},${濃})`);
    帯.addColorStop(0.72, `rgba(${芯},${濃})`);
    帯.addColorStop(1, `rgba(${芯},0)`);
    波筆.strokeStyle = 帯;
    波筆.lineWidth = w.細;
    波筆.stroke();
  }
}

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
  if ((こま++ & 1) === 0) 波を描く(芯);     // 波は2こまに1回（PCを重くしないため）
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
    ? "先に下の「作業場」でフォルダを決めてください"
    : "やってほしいことを書いてください（Ctrl+Enter で送る）";
  $("作業場の字").textContent = 様子.いまの作業場 || "作業場がまだ決まっていません（下の「作業場」でフォルダを足してください）";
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

/** いちばん下へ送る（広い窓は会話の枠の中を、狭い窓はページごと） */
function 下へ送る() {
  const l = $("巻物");
  if (l.scrollHeight > l.clientHeight + 4) l.scrollTop = l.scrollHeight;
  else window.scrollTo({ top: document.documentElement.scrollHeight });
}

// ── 会話を描く ──
function 描く() {
  const 中 = $("中");
  if (!いまの会話) {
    const 知 = ホーム.お知らせ[0];
    中.innerHTML = `
      ${様子.codex ? "" : `<p class="warn">${esc(様子.入っていない知らせ || "")}</p>`}
      <div class="hello"><b>やってほしいことを、話しかけるように書いてください。</b>
        <div>LUNA が、選んだ作業場のフォルダで実際に手を動かします。</div>
        ${知 ? `<div class="oshirase"><b>${esc(知.title)}</b><span>${esc(知.body)}</span>
          <small>版 ${esc(知.version)}・${esc(知.date)}</small></div>` : ""}
        ${棚.できること?.length ? `
          <div class="katahead">覚えたやり方（押すと、その仕事を頼みます）</div>
          <div class="ex kata">${棚.できること.map(k => `
            <button type="button" data-例="${esc(k.名 || k.id)}をやってください。LUNA/できること/${esc(k.id)}.md の手順どおりに進めてください。" title="${esc(k.いつ || k.id)}">
              <b>${esc(k.名 || k.id)}</b><span>${esc(k.いつ || "覚えた手順があります")}</span></button>`).join("")}</div>` : ""}
        <div class="katahead">頼みの型（押すと、その頼みが入ります）</div>
        <div class="ex kata">${(ホーム.型 || []).map(k => `
          <button type="button" data-例="${esc(k.頼み)}" title="${esc(k.頼み)}">
            <b>${esc(k.題)}</b><span>${esc(k.説明)}</span></button>`).join("")}</div>
        ${棚.ある ? `<div class="oboebar">
          <span>LUNA は、この作業場の「LUNA」フォルダに覚えていきます（覚え${棚.おぼえ ? `・${棚.おぼえ.length}字` : "はまだ空"}／やり方 ${棚.できること.length}／道具 ${棚.道具.length}）</span>
          <button type="button" class="link" data-場所="${esc(棚.おぼえの道 || "")}">覚えを開く</button></div>` : ""}
      </div>`;
    return;
  }
  中.innerHTML = (いまの会話.吹き出し || []).map((m, i) => `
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
  }
  for (const b of document.querySelectorAll(".room")) b.setAttribute("aria-current", String(b.dataset.部屋 === いまの部屋));
}
document.querySelector(".rooms").onclick = e => {
  const b = e.target.closest("[data-部屋]");
  if (b) 部屋を開く(b.dataset.部屋);
};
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
  const 例 = e.target.closest("[data-例]");
  if (例) { $("打つ").value = 例.dataset.例; 伸ばす(); $("打つ").focus(); }
};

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

$("送る形").onsubmit = async e => {
  e.preventDefault();
  const text = $("打つ").value.trim();
  if (!text) return;
  if (!いまの会話) { const r = await api("/api/会話", { する: "作る" }); if (!r.ok) return 確かめる("始められませんでした", r.why); いまの会話 = r.会話; }

  const r = await api("/api/頼む", { id: いまの会話.id, text });
  if (!r.ok) return 確かめる("頼めませんでした", r.why);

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
