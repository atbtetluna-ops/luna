// release.mjs — 作る側（TetLuna）だけが使う：版を上げて zip を作り、GitHub のリリースに出す。
//   受け取った人の画面に「新しい版があります」と出て、ボタンひとつで新しくなります。
//   使い方：node release.mjs 〈版 例 0.1.1〉 "〈直したこと（日本語・相手に見える）〉" [--出さない]
//   出す前に：zip を広げて全部の .mjs の文法を確かめ、data（相手の会話・設定）が入っていないことを見ます。
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { ROOT, CODE, ASSET, DEFAULT_REPO, TAR, localVersion, newer, cfg } from "./update.mjs";

const [ver, notes, flag] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+$/.test(ver || "") || !notes) {
  console.log('使い方：node release.mjs 0.1.1 "直したこと（相手のホームのお知らせに出る）" [--出さない]');
  process.exit(1);
}
if (!newer(ver, localVersion().version) && flag !== "--出さない") {
  console.log(`版 ${ver} は今の版（${localVersion().version}）より新しくありません`);
  process.exit(1);
}
const repo = cfg().repo || DEFAULT_REPO;

fs.writeFileSync(path.join(ROOT, "version.json"), JSON.stringify({ version: ver, date: new Date().toISOString().slice(0, 10), notes }, null, 2) + "\n");
// お知らせ（ホームに出る）：この版の行がまだ無ければ、頭に足す
{
  const nf = path.join(ROOT, "news.json");
  let news = []; try { news = JSON.parse(fs.readFileSync(nf, "utf8")); } catch {}
  if (!news.some(x => x.version === ver)) {
    news.unshift({ version: ver, date: new Date().toISOString().slice(0, 10), title: notes.split(/[／。（(]/)[0].trim(), body: notes });
    fs.writeFileSync(nf, JSON.stringify(news, null, 2) + "\n");
  }
}
const out = path.join(ROOT, "release");
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const zip = path.join(out, ASSET);
const items = CODE.filter(c => fs.existsSync(path.join(ROOT, c)));
execFileSync(TAR, ["-a", "-c", "-f", zip, ...items], { cwd: ROOT, stdio: "pipe" });
// 確かめ：広げて、要る物がそろい、プログラムに文法の誤りが無いか
const chk = path.join(out, "check"); fs.mkdirSync(chk);
execFileSync(TAR, ["-xf", zip, "-C", chk], { stdio: "pipe" });
for (const need of ["luna.mjs", "codex-shigoto.mjs", "daicho.mjs", "update.mjs", "version.json", "public/index.html"]) {
  if (!fs.existsSync(path.join(chk, need))) throw new Error("zip に入っていません：" + need);
}
if (fs.existsSync(path.join(chk, "data"))) throw new Error("zip に data が入っています（相手の会話・設定を外に出さない）");
for (const f of fs.readdirSync(chk, { recursive: true }).map(String).filter(f => f.endsWith(".mjs"))) execFileSync(process.execPath, ["--check", path.join(chk, f)], { stdio: "pipe" });
fs.rmSync(chk, { recursive: true, force: true });
console.log(`zip を作りました：${zip}（${Math.round(fs.statSync(zip).size / 1024)}KB）`);
if (flag === "--出さない") process.exit(0);
// 出す：コードを送ってから、その版の札を付けたリリースに zip を付ける
execFileSync("git", ["add", "-A"], { cwd: ROOT, stdio: "inherit" });
try { execFileSync("git", ["commit", "-m", `版 ${ver}：${notes}`], { cwd: ROOT, stdio: "inherit" }); } catch { /* 変わった所が無い */ }
execFileSync("git", ["push"], { cwd: ROOT, stdio: "inherit" });
execFileSync("gh", ["release", "create", `v${ver}`, zip, "--repo", repo, "--title", `版 ${ver}`, "--notes", notes], { cwd: ROOT, stdio: "inherit" });
console.log(`出しました：${repo} の v${ver}。相手の画面に「新しい版があります」と出ます`);
