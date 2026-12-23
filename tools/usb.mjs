// usb.mjs — 作る側（TetLuna）が使う：渡す相手用の USB を作る（tools/USBを作る.cmd から）
//   USB の中身：
//     セットアップ.cmd            … 相手はこれをダブルクリックするだけ（パソコンへ写す → はじめての準備）
//     はじめに読んでください.txt
//     LUNA/                       … LUNA のプログラム一式＋ data/config.json（アップデートの鍵だけ）
//   使い方：node tools/usb.mjs 〈USB のドライブ 例 E〉 [--鍵なし] [--鍵はそのまま（作り直すとき USB の鍵を使う）]
//   鍵：置き場が公開なら要りません（--鍵なし で作ります）。非公開に戻したときだけ、GitHub の fine-grained の鍵
//       （この置き場だけ・Contents を読むだけ）を画面に出さずに貼ってもらい、置き場を読めるか確かめてから入れます。
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { CODE, DEFAULT_REPO, localVersion, cfg } from "../update.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2), drive = args.find(a => !a.startsWith("--"));
const NO_KEY = args.includes("--鍵なし");
const 置き場 = cfg().repo || DEFAULT_REPO;
const 止まる = s => { console.log("\n止まりました：" + s); process.exit(1); };
if (!drive) 止まる("USB のドライブを付けてください（例：node tools/usb.mjs E）");
const USB = /^[A-Za-z]:?$/.test(drive) ? drive[0].toUpperCase() + ":/" : drive;
if (!fs.existsSync(USB)) 止まる(`${USB} が見つかりません（USB を挿してください）`);

/** 画面に出さずに1行を読む（鍵を人の目にも記録にも残さないため） */
function 隠して聞く(q) {
  return new Promise(ok => {
    process.stdout.write(q);
    const s = process.stdin; let buf = "";
    if (s.isTTY) s.setRawMode(true);
    s.resume(); s.setEncoding("utf8");
    const on = ch => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") { if (s.isTTY) s.setRawMode(false); s.pause(); s.off("data", on); process.stdout.write("\n"); return ok(buf.trim()); }
        if (c === "\u0003") process.exit(1);
        if (c === "\b" || c === "\u007f") { buf = buf.slice(0, -1); continue; }
        buf += c; process.stdout.write("*");
      }
    };
    s.on("data", on);
  });
}

console.log(`=== 渡す相手用の USB を作ります（${USB}・LUNA の版 ${localVersion().version}） ===`);

// 1. アップデートの鍵
let token = "";
if (args.includes("--鍵はそのまま")) {
  try { token = JSON.parse(fs.readFileSync(path.join(USB, "LUNA", "data", "config.json"), "utf8")).update?.token || ""; } catch {}
  if (!token) 止まる("USB に鍵が入っていません。--鍵はそのまま を外して、鍵を貼ってください");
  console.log("USB に入っている鍵を使います");
}
if (!NO_KEY) {
  if (!token) {
    console.log("\nアップデートの鍵を貼ってください（GitHub の fine-grained の鍵。この置き場だけ・Contents を読むだけで作った物）。貼った字は * で出ます。");
    console.log("（端末に貼れないときは、鍵を写した状態で、何も貼らずに Enter。写した物から読みます）");
    token = await 隠して聞く("鍵：");
  }
  if (!token) {
    try { token = execFileSync("powershell", ["-NoProfile", "-Command", "Get-Clipboard -Raw"], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch {}
    if (token) { try { execFileSync("powershell", ["-NoProfile", "-Command", "Set-Clipboard -Value ' '"], { stdio: "ignore" }); } catch {} console.log("写した物から鍵を読みました（写した物は空にしました）"); }
  }
  if (!/^github_pat_/.test(token)) 止まる("fine-grained の鍵（github_pat_ で始まる）ではありません。読むだけの鍵を作って貼ってください（ほかの鍵だと、相手が置き場を書き換えられることがあります）");
  const r = await fetch(`https://api.github.com/repos/${置き場}/releases/latest`, { headers: { Accept: "application/vnd.github+json", "User-Agent": "luna", Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
  if (!r.ok) 止まる(`この鍵では置き場（${置き場}）を読めません（${r.status}）。鍵の「置き場」と「Contents：読むだけ」を確かめてください`);
  console.log(`鍵で置き場を読めました（いちばん新しい版：${(await r.json()).tag_name}）`);
}

// 2. プログラム
const 先 = path.join(USB, "LUNA");
console.log(`\nプログラムを写しています → ${先}`);
for (const c of CODE) {
  const a = path.join(ROOT, c);
  if (!fs.existsSync(a)) continue;
  const b = path.join(先, c);
  fs.rmSync(b, { recursive: true, force: true });
  fs.cpSync(a, b, { recursive: true });
}
fs.mkdirSync(path.join(先, "data"), { recursive: true });
fs.writeFileSync(path.join(先, "data", "config.json"), JSON.stringify(token ? { update: { repo: 置き場, token } } : {}, null, 2));
fs.copyFileSync(path.join(ROOT, "tools", "usb-セットアップ.cmd"), path.join(USB, "セットアップ.cmd"));
fs.writeFileSync(path.join(USB, "はじめに読んでください.txt"), [
  "LUNA ― 会話で仕事をするアプリ",
  "",
  "1. この USB の「セットアップ.cmd」をダブルクリックします。",
  "   「このアプリがデバイスに変更を加えることを許可しますか」と出たら「はい」を押してください。",
  "2. Node.js と Codex が自動で入ります（10分ほど）。途中で ChatGPT のログインの画面が出たら、ご自分のアカウントでログインしてください。",
  "3. 終わると、デスクトップに「LUNA」ができます。それを開くと画面が出ます。",
  "",
  "使い方：画面の下の「作業場」に、仕事をしたいフォルダを足します。LUNA が読み書きできるのは、そのフォルダの中だけです。",
  "新しい版が出ると、画面の上に「新しい版があります」と出ます。「アップデートする」を押すだけで入ります。",
  ...(token ? ["この USB にはアップデート用の鍵が入っています。ほかの人に渡さないでください。"] : []),
  "",
].join("\r\n"));

console.log(`\nできました：${USB}（はじめに読んでください.txt・セットアップ.cmd・LUNA）`);
console.log("相手のPCでは「セットアップ.cmd」をダブルクリックするだけです。");
