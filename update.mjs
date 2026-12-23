// update.mjs — LUNA のオンラインアップデート（プログラムだけを新しくする。data の中＝会話・作業場・設定には触らない）
//   置き場：GitHub のリリース（data/config.json の update.repo、無ければ下の既定）。非公開の置き場なら update.token に読むだけの鍵
//   中身：リリースに付けた luna.zip（作る側は release.mjs）
//   入れ方：zip を data/update に落とす → 広げる → 全部の .mjs を文法だけ確かめる → 今のを data/update/backup-〈版〉 に控える → 上書き
//   使い方：node update.mjs        … 新しい版があれば入れる
//           node update.mjs 確かめる … 新しい版があるかだけ見る
//           node update.mjs 戻す    … 1つ前の版に戻す
//   （どうぶつ動画スタジオで相手のPCまで通した作りに合わせています）
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(ROOT, "data"), WORK = path.join(DATA, "update");
export const DEFAULT_REPO = "atbtetluna-ops/luna";
export const ASSET = "luna.zip";
// アップデートで入れかえる物（data・node_modules には触らない）
export const CODE = ["public", "luna.mjs", "codex-shigoto.mjs", "daicho.mjs", "insta.mjs", "line.mjs", "oboe.mjs",
  "studio.mjs", "teian.mjs", "yoyaku.mjs", "update.mjs", "autosetup.mjs",
  "news.json", "kata.json", "version.json", "README.md", "AIへ.md", "start.cmd", "はじめる.cmd", "セットアップ.cmd", "アップデート.cmd"];

const readJ = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
export const localVersion = () => readJ(path.join(ROOT, "version.json"), { version: "0.0.0" });
export const cfg = () => readJ(path.join(DATA, "config.json"), {}).update || {};
const repo = () => cfg().repo || DEFAULT_REPO;
const API = () => cfg().api || "https://api.github.com";      // 確かめ用に差しかえられる
// zip を広げる・作る tar：Windows に入っている物（Git Bash の tar は zip を扱えない）
const WIN_TAR = path.join(process.env.SystemRoot || "C:/Windows", "System32", "tar.exe");
export const TAR = process.platform === "win32" && fs.existsSync(WIN_TAR) ? WIN_TAR : "tar";
const headers = (accept = "application/vnd.github+json") => ({ Accept: accept, "User-Agent": "luna", ...(cfg().token ? { Authorization: `Bearer ${cfg().token}` } : {}) });
/** 版の比べ：1.2.10 > 1.2.9 */
export const newer = (a, b) => { const x = String(a).replace(/^v/, "").split(".").map(Number), y = String(b).replace(/^v/, "").split(".").map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };

/** 新しい版があるか */
export async function checkUpdate() {
  const cur = localVersion();
  const r = await fetch(`${API()}/repos/${repo()}/releases/latest`, { headers: headers(), signal: AbortSignal.timeout(15000) });
  if (r.status === 404) throw new Error(`アップデートの置き場（${repo()}）が見つかりません${cfg().token ? "" : "（非公開の置き場なら、読むための鍵が要ります）"}`);
  if (!r.ok) throw new Error(`アップデートを確かめられませんでした（${r.status}）`);
  const rel = await r.json();
  const asset = (rel.assets || []).find(a => a.name === ASSET);
  const latest = String(rel.tag_name || "").replace(/^v/, "");
  return { current: cur.version, latest, available: !!asset && newer(latest, cur.version), notes: rel.body || "", date: rel.published_at || "", asset: asset ? { url: asset.url, size: asset.size } : null };
}

const nodeCheck = f => execFileSync(process.execPath, ["--check", f], { stdio: "pipe" });
// 新しい版の zip に入っている物（＝新しい版の CODE）で入れかえる。古い版の一覧だと、新しい版で増えた物が届かない
const itemsOf = src => fs.readdirSync(src).filter(e => e !== "data" && e !== "node_modules");
// ほかのアプリ（セキュリティのソフト・エクスプローラー）に一瞬つかまれていると EBUSY などで失敗するので、少し待ってやり直す
const BUSY = new Set(["EBUSY", "EPERM", "EACCES", "ENOTEMPTY"]);
const sleepSync = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const retry = fn => { for (let k = 0; ; k++) { try { return fn(); } catch (e) { if (k >= 8 || !BUSY.has(e.code)) throw e; sleepSync(250 * (k + 1)); } } };
function copyCode(from, to, items = CODE) {
  for (const c of items) {
    const a = path.join(from, c), b = path.join(to, c);
    if (!fs.existsSync(a)) continue;
    if (fs.statSync(a).isDirectory()) { retry(() => fs.rmSync(b, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })); retry(() => fs.cpSync(a, b, { recursive: true })); }
    else { fs.mkdirSync(path.dirname(b), { recursive: true }); retry(() => fs.copyFileSync(a, b)); }
  }
}

// 更新の記録：何が起きたかを data/update/記録.txt に残す（止まったとき、これを見れば訳がわかる。鍵は書かない）
const LOGF = () => path.join(WORK, "記録.txt");
const note = m => { try { fs.mkdirSync(WORK, { recursive: true }); fs.appendFileSync(LOGF(), `${new Date().toLocaleString("ja-JP")} ${m}\n`); } catch {} };

// 落とす：Node で3回 → だめなら Windows の PowerShell で（通り道が違うので、片方だけ止められていても届く）
const TEST = String(process.env.LUNA_UPD_TEST || "");
const ps = (script, env) => execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script], { stdio: "pipe", env: { ...process.env, ...env }, timeout: 15 * 60 * 1000 });
async function download(url, file, size) {
  let last;
  for (let k = 1; k <= 3; k++) {
    try {
      if (TEST.includes("nofetch")) throw new Error("確かめ：Node で落とさない");
      const r = await fetch(url, { headers: headers("application/octet-stream"), redirect: "follow", signal: AbortSignal.timeout(10 * 60 * 1000) });
      if (!r.ok) throw new Error(`置き場の返事が ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (size && buf.length !== size) throw new Error(`途中で切れました（${buf.length}／${size}バイト）`);
      fs.writeFileSync(file, buf); return;
    } catch (e) { last = e; note(`落とす（${k}回目）：失敗 ${e.cause?.code || e.code || ""} ${e.message}`); await new Promise(ok => setTimeout(ok, 2000 * k)); }
  }
  if (process.platform === "win32") {
    try {
      note("PowerShell で落とします");
      // 鍵はコマンドの文字に書かず、環境変数で渡す
      ps("$ProgressPreference='SilentlyContinue';[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12;$h=@{Accept='application/octet-stream';'User-Agent'='luna'};if($env:LUNA_TOKEN){$h.Authorization='Bearer '+$env:LUNA_TOKEN};Invoke-WebRequest -UseBasicParsing -Uri $env:LUNA_URL -Headers $h -OutFile $env:LUNA_OUT", { LUNA_URL: url, LUNA_OUT: file, LUNA_TOKEN: cfg().token || "" });
      if (!size || fs.statSync(file).size === size) return;
      throw new Error(`途中で切れました（${fs.statSync(file).size}／${size}バイト）`);
    } catch (e) { note(`PowerShell で落とす：失敗 ${String(e.stderr || e.message).slice(0, 300)}`); }
  }
  throw new Error(`新しい版を落とせませんでした（${last?.cause?.code || last?.message || "わからない"}）。ネットにつながっているか、セキュリティのソフトが止めていないかを見てから、もう一度`);
}
// 広げる：Windows の tar → だめなら PowerShell の Expand-Archive
function unzip(zip, dir) {
  try { if (TEST.includes("notar")) throw new Error("確かめ：tar を使わない"); execFileSync(TAR, ["-xf", zip, "-C", dir], { stdio: "pipe" }); return; }
  catch (e) { note(`tar で広げる：失敗 ${String(e.stderr || e.message).slice(0, 300)}`); }
  if (process.platform !== "win32") throw new Error("落とした版を広げられませんでした");
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  try { ps("Expand-Archive -LiteralPath $env:LUNA_ZIP -DestinationPath $env:LUNA_DIR -Force", { LUNA_ZIP: zip, LUNA_DIR: dir }); }
  catch (e) { note(`PowerShell で広げる：失敗 ${String(e.stderr || e.message).slice(0, 300)}`); throw new Error("落とした版を広げられませんでした（セキュリティのソフトが止めていないかを見てから、もう一度）"); }
}
const allMjs = d => fs.readdirSync(d, { recursive: true }).map(String).filter(f => f.endsWith(".mjs") && !f.includes("node_modules")).map(f => path.join(d, f));

/** 新しい版を入れる。log は様子の1行ずつ。live＝画面から入れるとき（動いている はじめる.cmd は書き換えず .next に置く） */
export async function applyUpdate(log = console.log, opts = {}) {
  const say = m => { note(m); log(m); };
  try { return await applyInner(say, opts); }
  catch (e) { note(`止まりました：${e.message || e}`); throw e; }
}
async function applyInner(log, { live = false } = {}) {
  const u = await checkUpdate();
  if (!u.available) { log(`いまの版（${u.current}）がいちばん新しいです`); return { updated: false, ...u }; }
  log(`新しい版 ${u.latest} を落としています（${Math.round(u.asset.size / 1024)}KB・いまは ${u.current}）`);
  retry(() => fs.rmSync(path.join(WORK, "new"), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
  fs.mkdirSync(path.join(WORK, "new"), { recursive: true });
  const zip = path.join(WORK, ASSET);
  await download(u.asset.url, zip, u.asset.size);
  unzip(zip, path.join(WORK, "new"));
  const src = path.join(WORK, "new");
  const v = readJ(path.join(src, "version.json"), null);
  if (!v || !fs.existsSync(path.join(src, "luna.mjs")) || !fs.existsSync(path.join(src, "public", "index.html"))) throw new Error("落とした中身が足りません（入れずにやめました）");
  for (const f of allMjs(src)) { try { nodeCheck(f); } catch { throw new Error(`新しい版のプログラムに誤りがあります（${path.relative(src, f)}）。入れずにやめました`); } }
  const bk = path.join(WORK, `backup-${localVersion().version}`);
  fs.rmSync(bk, { recursive: true, force: true }); fs.mkdirSync(bk, { recursive: true });
  const items = [...new Set([...itemsOf(src), ...CODE])];
  copyCode(ROOT, bk, items);
  log(`今の版を控えました（data/update/${path.basename(bk)}）`);
  // 入れる：途中で失敗したら控えから全部戻す（半分だけ新しい状態にしない）
  try {
    let it = itemsOf(src);
    if (live && it.includes("はじめる.cmd")) {
      const a = path.join(src, "はじめる.cmd"), b = path.join(ROOT, "はじめる.cmd");
      if (!fs.existsSync(b) || !fs.readFileSync(a).equals(fs.readFileSync(b))) fs.copyFileSync(a, path.join(ROOT, "はじめる.cmd.next"));
      it = it.filter(x => x !== "はじめる.cmd");
    }
    copyCode(src, ROOT, it);
  } catch (e) {
    try { copyCode(bk, ROOT, items); } catch {}
    throw new Error(`新しい版を入れられませんでした（${e.code || e.message}）。前の版のままです。ほかのウインドウを閉じてから、もう一度`);
  }
  fs.writeFileSync(path.join(WORK, "last.json"), JSON.stringify({ from: path.basename(bk).replace("backup-", ""), to: v.version, at: new Date().toISOString() }, null, 2));
  try { fs.rmSync(src, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); fs.rmSync(zip, { force: true }); } catch (e) { note(`片付け：あとで消します（${e.code || e.message}）`); }
  log(`版 ${v.version} にしました。${v.notes || ""}`);
  return { updated: true, ...u, latest: v.version };
}

/** 1つ前の版に戻す */
export function rollback(log = console.log) {
  const last = readJ(path.join(WORK, "last.json"), null), bk = last && path.join(WORK, `backup-${last.from}`);
  if (!bk || !fs.existsSync(bk)) throw new Error("戻せる前の版がありません");
  copyCode(bk, ROOT, itemsOf(bk));
  fs.rmSync(path.join(WORK, "last.json"), { force: true });
  log(`版 ${last.from} に戻しました`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const c = process.argv[2];
  try {
    if (c === "確かめる") { const u = await checkUpdate(); console.log(u.available ? `新しい版 ${u.latest} があります（いまは ${u.current}）\n${u.notes}` : `いまの版（${u.current}）がいちばん新しいです`); }
    else if (c === "戻す") rollback();
    else { const r = await applyUpdate(); if (r.updated) console.log("画面を開いていたら、はじめる.cmd を開き直してください"); }
  } catch (e) { console.error(e.message || e); process.exit(1); }
}
