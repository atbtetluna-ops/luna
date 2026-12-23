// autosetup.mjs — はじめての準備（セットアップ.cmd から呼ばれます）。
//   入れる物：Node.js（セットアップ.cmd が入れます）→ Codex（npm の @openai/codex）→ ChatGPT のログインの案内
//             → デスクトップに「LUNA」のショートカット → data/setup_done.txt
//   何度走らせても平気です（入っている物は飛ばします）。
//   使い方：node autosetup.mjs [--確かめだけ] [--usb 〈USB の LUNA のフォルダ〉]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(ROOT, "data");
fs.mkdirSync(DATA, { recursive: true });
const args = process.argv.slice(2), DRY = args.includes("--確かめだけ");
const iu = args.indexOf("--usb"), USB = iu >= 0 ? args[iu + 1] : "";
const ある = p => { try { return !!p && fs.existsSync(p); } catch { return false; } };
const 設定の道 = path.join(DATA, "config.json");
const 設定を読む = () => { try { return JSON.parse(fs.readFileSync(設定の道, "utf8")); } catch { return {}; } };
const 設定を書く = 足す => fs.writeFileSync(設定の道, JSON.stringify({ ...設定を読む(), ...足す }, null, 2));

let 段 = 0;
const 見出し = s => console.log(`\n[${++段}] ${s}`);
const 言う = s => console.log("    " + s);
const 止まる = s => { console.log(`\n止まりました：${s}`); process.exit(1); };
const 走る = (exe, a, o = {}) => spawnSync(exe, a, { stdio: "inherit", shell: process.platform === "win32", ...o }).status === 0;
// 道具の返事を静かに受け取ります。codex は返事を stderr に書くので、両方そろえて見ます
const 静かに = (exe, a) => {
  try {
    const r = spawnSync(exe, a, { encoding: "utf8", shell: process.platform === "win32" });
    return `${r.stdout || ""}${r.stderr || ""}`;
  } catch { return ""; }
};

console.log(`=== LUNA のはじめての準備${DRY ? "（確かめだけ・何も入れません）" : ""} ===`);
console.log("ネットから落とす物は公式の置き場だけです（Node.js と Codex）。鍵やパスワードはこのアプリには持ちません。");

// USB から入れるとき：アップデートの鍵だけ引き継ぐ
if (USB) {
  if (!ある(USB)) 止まる(`USB の中身が見つかりません（${USB}）。USB を挿したまま、もう一度`);
  言う(`USB から入れます（${USB}）`);
  try {
    const u = JSON.parse(fs.readFileSync(path.join(USB, "data", "config.json"), "utf8"));
    if (u.update && !DRY) { 設定を書く({ update: { ...(設定を読む().update || {}), ...u.update } }); 言う("アップデートの鍵を引き継ぎました"); }
  } catch {}
}

// 1. Node
見出し("Node.js を確かめます");
const nodeVer = Number(process.versions.node.split(".")[0]);
if (nodeVer < 20) 止まる(`Node.js が古いです（${process.versions.node}）。セットアップ.cmd から入れ直してください`);
言う(`Node.js ${process.versions.node}`);

// 2. Codex（LUNA の頭。これが実際に手を動かします）
見出し("Codex を確かめます");
let codex版 = 静かに("codex", ["--version"]).trim();
if (!codex版) {
  if (DRY) 言う("（入れる：npm install -g @openai/codex）");
  else {
    言う("Codex を入れています（npm install -g @openai/codex）…");
    if (!走る("npm", ["install", "-g", "@openai/codex"])) 止まる("Codex を入れられませんでした。ネットにつながっているか見てから、もう一度");
    codex版 = 静かに("codex", ["--version"]).trim();
  }
}
言う(codex版 ? `Codex ${codex版}` : "Codex（確かめだけなので、まだ入れていません）");

// 3. ChatGPT のログイン（ここだけは使う人の手で。鍵はこのアプリに持ちません）
見出し("Codex のログインを確かめます");
const ログイン = 静かに("codex", ["login", "status"]).trim();
if (/Logged in/i.test(ログイン)) 言う("ログイン済みです");
else {
  言う("まだログインしていません。このあと出る画面で ChatGPT にログインしてください。");
  if (!DRY) {
    走る("codex", ["login"]);
    const あと = 静かに("codex", ["login", "status"]).trim();
    言う(/Logged in/i.test(あと) ? "ログインできました" : "まだログインできていません。あとで「codex login」をもう一度動かしてください（ログインしないと LUNA は手を動かせません）");
  }
}

// 4. cloudflared（公式LINE と インスタへの自動投稿に要る、外から来られる道を作る道具）
見出し("cloudflared を確かめます");
const 落とし先 = path.join(process.env.LOCALAPPDATA || os.homedir(), "LUNA");
const cf在りか = () => {
  for (const p of [
    path.join(落とし先, "cloudflared.exe"),
    path.join(process.env.LOCALAPPDATA || "", "Microsoft", "WinGet", "Links", "cloudflared.exe"),
    path.join(process.env["ProgramFiles(x86)"] || "", "cloudflared", "cloudflared.exe"),
    path.join(process.env.ProgramFiles || "", "cloudflared", "cloudflared.exe"),
  ]) if (ある(p)) return p;
  return 静かに("cloudflared", ["--version"]).trim() ? "cloudflared" : "";
};
let cf = cf在りか();
if (cf) 言う(`入っています（${cf}）`);
else if (DRY) 言う("（入れる：winget install Cloudflare.cloudflared。だめなら公式の exe を落とします）");
else if (process.platform !== "win32") 言う("この環境では入れられません（cloudflared を手で入れてください）");
else {
  言う("cloudflared を入れています…");
  走る("winget", ["install", "-e", "--id", "Cloudflare.cloudflared", "--accept-source-agreements", "--accept-package-agreements"]);
  cf = cf在りか();
  if (!cf) {
    // winget がだめなときは、Cloudflare の公式の置き場から exe を落とします
    言う("公式の置き場から落としています…");
    const 元 = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe";
    try {
      fs.mkdirSync(落とし先, { recursive: true });
      const 台本 = `$ErrorActionPreference='Stop';[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;Invoke-WebRequest -Uri $env:LUNA_CF_URL -OutFile $env:LUNA_CF_OUT -UseBasicParsing`;
      execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", 台本],
        { stdio: "pipe", env: { ...process.env, LUNA_CF_URL: 元, LUNA_CF_OUT: path.join(落とし先, "cloudflared.exe") } });
      cf = cf在りか();
    } catch { }
  }
  言う(cf ? `入りました（${cf}）` : "入れられませんでした。公式LINE と インスタへの自動投稿だけ使えません（あとでセットアップ.cmd をもう一度開けば入ります）");
}

// 5. デスクトップのショートカット
見出し("デスクトップに LUNA を置きます");
const デスクトップ = path.join(os.homedir(), "Desktop");
const 先 = path.join(デスクトップ, "LUNA.lnk");
if (ある(先)) 言う("もう置いてあります");
else if (DRY) 言う("（置く：デスクトップに LUNA）");
else if (process.platform === "win32" && ある(デスクトップ)) {
  const 本体 = path.join(ROOT, "はじめる.cmd");
  const 台本 = `$s=(New-Object -ComObject WScript.Shell).CreateShortcut($env:LUNA_LNK);$s.TargetPath=$env:LUNA_CMD;$s.WorkingDirectory=$env:LUNA_DIR;$s.Description='LUNA';$s.Save()`;
  try {
    execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", 台本],
      { stdio: "pipe", env: { ...process.env, LUNA_LNK: 先, LUNA_CMD: 本体, LUNA_DIR: ROOT } });
    言う("置きました（デスクトップの「LUNA」をダブルクリックで開きます）");
  } catch { 言う("置けませんでした（はじめる.cmd をダブルクリックでも開けます）"); }
} else 言う("この環境では置けません（はじめる.cmd をダブルクリックで開きます）");

// 6. 済みの印
if (!DRY) {
  fs.writeFileSync(path.join(DATA, "setup_done.txt"), `${new Date().toLocaleString("ja-JP")} 準備ができました\n`);
  console.log("\n準備ができました。はじめる.cmd（またはデスクトップの LUNA）を開いてください。");
} else console.log("\n（確かめだけ）足りない物は上のとおりです。");
