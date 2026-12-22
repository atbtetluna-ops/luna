// LUNA ― 会話で仕事をするアプリ（頭は Codex）
//
//   立ち上げ：start.cmd をダブルクリック（または node luna.mjs）→ http://127.0.0.1:7800
//   会社のポータル（Tetluna Core）とは別立てです。つながっていません。
//
// 守り
//   ・127.0.0.1 だけで待つ（外のパソコンからは開けない）
//   ・Codex が書けるのは、選んだ作業場のフォルダの中だけ
//   ・鍵・パスワードはこのアプリに持たない（Codex 本人のログインをそのまま使う）
//   ・覚えは data/luna.json（このパソコンの中だけ）
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as cx from "./codex-shigoto.mjs";
import * as dc from "./daicho.mjs";
import * as up from "./update.mjs";

export const 番号 = Number(process.env.LUNA_PORT || 7800);
const ここ = path.dirname(fileURLToPath(import.meta.url));
const 画面の置き場 = path.join(ここ, "public");
const データの置き場 = path.join(ここ, "data");
const 台帳の道 = path.join(データの置き場, "luna.json");

// ── 台帳の読み書き（書き込みは1本の列にして、ぶつからないようにする） ──
let 書く列 = Promise.resolve();
async function 台帳を読む() {
  try { return dc.台帳を整える(JSON.parse(await fsp.readFile(台帳の道, "utf8"))); }
  catch { return dc.台帳を整える(null); }
}
function 台帳を書く(なおす) {
  書く列 = 書く列.then(async () => {
    const 台 = await 台帳を読む();
    const r = なおす(台) || {};
    const 新 = dc.台帳を整える(r.台帳 || 台);
    await fsp.mkdir(データの置き場, { recursive: true });
    const 仮 = 台帳の道 + ".tmp";
    await fsp.writeFile(仮, JSON.stringify(新, null, 2), "utf8");
    await fsp.rename(仮, 台帳の道);
    return r;
  }, () => ({ ok: false, why: "台帳を書けませんでした" }));
  return 書く列;
}

// ── 動いている仕事（画面が1秒ごとに様子を見に来る） ──
const 仕事たち = new Map();   // 仕事id → { 会話id, 様子:[], 答え, 済, しくじり, 使った, 子 }
let 仕事の番 = 0;

/** このPCの Codex の在りか（Windows の codex.cmd は Node から直に動かせないので、本体を探す） */
function Codexの道() {
  return cx.Codexの在りか({
    env: process.env, 区切り: path.sep,
    ある: p => { try { return fs.statSync(p).isFile(); } catch { return false; } },
  });
}
/** Codex を動かすときのコマンドと引数（本体が .js なら Node で動かす） */
function 走らせ方(引数) {
  const c = Codexの道();
  if (!c.ok) return null;
  return c.node ? { コマンド: process.execPath, 引数: [c.道, ...引数] } : { コマンド: c.道, 引数 };
}

let 版の覚え = { at: 0, 版: "" };
export function Codexが入っているか() {
  if (Date.now() - 版の覚え.at < 60_000) return 版の覚え.版;
  const 走 = 走らせ方(["--version"]);
  const 版 = 走 ? (x => x.status === 0 ? String(x.stdout || "").trim() : "")(
    spawnSync(走.コマンド, 走.引数, { encoding: "utf8", timeout: 20000, windowsHide: true })) : "";
  版の覚え = { at: Date.now(), 版 };
  return 版;
}

/** 仕事を始める（裏で Codex を回し、様子を仕事たちに溜める） */
async function 仕事を始める({ 会話id, 頼み }) {
  const 台 = await 台帳を読む();
  const 会話 = dc.会話を探す(台, 会話id);
  if (!会話) return { ok: false, why: "その会話は見つかりません" };
  const 作業場 = 会話.作業場 || 台.いまの作業場;
  if (!作業場) return { ok: false, why: "作業場が決まっていません。画面で作業場を選んでください" };
  if (!fs.existsSync(作業場)) return { ok: false, why: `作業場のフォルダが見つかりません：${作業場}` };

  const 組 = cx.コマンドを組む({ 頼み, 作業場, 続き: 会話.codexの印 });
  if (!組.ok) return 組;

  await 台帳を書く(台 => dc.言葉を足す(台, 会話id, { から: "人", text: 頼み }));

  const 仕事id = `s${++仕事の番}`;
  const 仕事 = { 会話id, 様子: [], 答え: "", 済: false, しくじり: "", 使った: null, 作業場, 始め: Date.now() };
  仕事たち.set(仕事id, 仕事);

  const 走 = 走らせ方(組.引数);
  if (!走) return { ok: false, why: cx.入っていない知らせ };
  // stdin は閉じて渡す（開けたままだと Codex が「打ち込み待ち」のまま動かない）
  const 子 = spawn(走.コマンド, 走.引数, {
    cwd: 作業場, windowsHide: true, shell: false,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, RUST_LOG: process.env.RUST_LOG || "error" },
  });
  仕事.子 = 子;

  let 残り = "", 記録 = "";
  子.stdout.setEncoding("utf8");
  子.stdout.on("data", かけら => {
    残り += かけら;
    const 行たち = 残り.split("\n");
    残り = 行たち.pop() ?? "";
    for (const 行 of 行たち) {
      const x = cx.出来事を読む(行);
      if (!x) continue;
      仕事.様子.push({ 種類: x.種類, 文: x.文 });
      if (仕事.様子.length > 200) 仕事.様子 = 仕事.様子.slice(-200);
      if (x.答え) 仕事.答え = x.答え;
      if (x.使った) 仕事.使った = x.使った;
      if (x.種類 === "しくじり" && !仕事.しくじり) 仕事.しくじり = x.文;
      if (x.id) 台帳を書く(台 => dc.印を覚える(台, 会話id, x.id));
    }
  });
  子.stderr.setEncoding("utf8");
  子.stderr.on("data", x => { 記録 = (記録 + x).slice(-4000); });
  子.on("error", err => { 仕事.済 = true; 仕事.しくじり = `Codex を動かせませんでした（${err.message}）`; 終わりを書く(仕事); });
  子.on("exit", code => {
    仕事.済 = true;
    if (!仕事.答え && code !== 0) {
      仕事.しくじり = 仕事.しくじり || `Codex が終わりました（${code}）：${記録.trim().split("\n").pop() || "理由なし"}`;
    }
    終わりを書く(仕事);
  });
  return { ok: true, 仕事id };
}

function 終わりを書く(仕事) {
  const text = 仕事.答え || 仕事.しくじり || "（Codex は何も答えませんでした）";
  仕事.成果 = 成果をさがす(仕事.作業場, 仕事.始め);
  台帳を書く(台 => dc.言葉を足す(台, 仕事.会話id, { から: "AI", text, 様子: 仕事.様子, 成果: 仕事.成果 }));
}

// ── 作った物の棚 ──
//   この頼みのあいだに、作業場の中でできた・変わったファイルを拾います（中身は読みません）。
const 見ないフォルダ = new Set(["node_modules", ".git", ".next", "dist", "build", ".venv", "__pycache__", ".cache", "data"]);
export function 成果をさがす(作業場, 始め, { 上限 = dc.成果の上限, 深さ = 4, 見る上限 = 6000 } = {}) {
  if (!作業場 || !始め) return [];
  const 出 = [];
  let 見た = 0;
  const 境 = 始め - 1500;      // 始めた直後に書かれた物も拾う
  const 歩く = (いま, 残り) => {
    let 並び;
    try { 並び = fs.readdirSync(いま, { withFileTypes: true }); } catch { return; }
    for (const e of 並び) {
      if (見た++ > 見る上限 || 出.length >= 上限 * 4) return;
      if (e.name.startsWith(".") && e.isDirectory()) continue;
      const 道 = path.join(いま, e.name);
      if (e.isDirectory()) { if (残り > 0 && !見ないフォルダ.has(e.name)) 歩く(道, 残り - 1); continue; }
      if (!e.isFile()) continue;
      let s; try { s = fs.statSync(道); } catch { continue; }
      if (s.mtimeMs < 境) continue;
      出.push({ 道, 名: path.relative(作業場, 道).split(path.sep).join("/"), 大きさ: s.size, 時: new Date(s.mtimeMs).toISOString() });
    }
  };
  歩く(作業場, 深さ);
  return 出.sort((a, b) => String(b.時).localeCompare(String(a.時))).slice(0, 上限);
}

// ── 画面へ返すところ ──
const 種類の表 = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };
const 返す = (res, code, 中身, 種類 = "application/json; charset=utf-8") => {
  res.writeHead(code, { "Content-Type": 種類, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(typeof 中身 === "string" || Buffer.isBuffer(中身) ? 中身 : JSON.stringify(中身));
};
const 中身を読む = req => new Promise((決まり, だめ) => {
  let s = "";
  req.on("data", x => { s += x; if (s.length > 200_000) { だめ(new Error("送られた中身が大きすぎます")); req.destroy(); } });
  req.on("end", () => { try { 決まり(s ? JSON.parse(s) : {}); } catch { だめ(new Error("中身の形が読めません")); } });
  req.on("error", だめ);
});

async function 置いてある物を返す(res, 道) {
  const 名 = 道 === "/" ? "/index.html" : 道;
  const 先 = path.join(画面の置き場, path.normalize(名).replace(/^[\\/]+/, ""));
  if (!先.startsWith(画面の置き場)) return 返す(res, 403, { why: "だめです" });
  try {
    const 中 = await fsp.readFile(先);
    返す(res, 200, 中, 種類の表[path.extname(先).toLowerCase()] || "application/octet-stream");
  } catch { 返す(res, 404, { why: "ありません" }); }
}

export const サーバー = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://127.0.0.1");
    // 道に日本語を使っているので、ブラウザが符号にした分を戻す（戻さないと口に届かない）
    let p = u.pathname;
    try { p = decodeURIComponent(p); } catch {}

    if (req.method === "GET" && !p.startsWith("/api/")) return 置いてある物を返す(res, p);

    if (req.method === "GET" && p === "/api/様子") {
      const 台 = await 台帳を読む();
      return 返す(res, 200, {
        ok: true, codex: Codexが入っているか(), 入っていない知らせ: cx.入っていない知らせ,
        作業場たち: 台.作業場たち, いまの作業場: 台.いまの作業場, 会話たち: dc.会話の一覧(台),
      });
    }

    // ホーム：この版・お知らせ（新しくなったこと）・頼みの型
    if (req.method === "GET" && p === "/api/ホーム") {
      const よむ = (名, 既定) => { try { return JSON.parse(fs.readFileSync(path.join(ここ, 名), "utf8")); } catch { return 既定; } };
      return 返す(res, 200, { ok: true, 版: よむ("version.json", { version: "0.0.0" }), お知らせ: よむ("news.json", []), 型: よむ("kata.json", []) });
    }

    // アップデート（新しい版が出ているか・入れる・戻す）
    if (req.method === "GET" && p === "/api/新しい版") {
      try { return 返す(res, 200, { ok: true, ...(await up.checkUpdate()) }); }
      catch (e) { return 返す(res, 200, { ok: false, why: e.message || "確かめられませんでした", current: up.localVersion().version }); }
    }
    if (req.method === "POST" && p === "/api/アップデート") {
      const b = await 中身を読む(req);
      const 記録 = [];
      try {
        if (b.する === "戻す") { up.rollback(m => 記録.push(m)); return 返す(res, 200, { ok: true, 記録 }); }
        const r = await up.applyUpdate(m => 記録.push(m), { live: true });
        return 返す(res, 200, { ok: true, 入れた: r.updated, 版: r.latest, 記録 });
      } catch (e) { return 返す(res, 200, { ok: false, why: e.message || "入れられませんでした", 記録 }); }
    }
    // 新しい版を入れたあと、画面から立ち上げ直す（はじめる.cmd が終わりの印 3 を見て開き直します）
    if (req.method === "POST" && p === "/api/立ち上げ直す") {
      返す(res, 200, { ok: true });
      setTimeout(() => process.exit(3), 300);
      return;
    }

    // 作った物の棚：ファイルのある場所をエクスプローラーで開く（作業場の中だけ）
    if (req.method === "POST" && p === "/api/場所を開く") {
      const b = await 中身を読む(req);
      const 道 = path.resolve(String(b.道 ?? ""));
      const 台 = await 台帳を読む();
      if (!台.作業場たち.some(x => 道.startsWith(path.resolve(x.道)))) return 返す(res, 400, { ok: false, why: "作業場の外は開けません" });
      if (!fs.existsSync(道)) return 返す(res, 400, { ok: false, why: "そのファイルはもうありません" });
      if (process.platform === "win32") spawn("explorer.exe", ["/select,", 道], { windowsHide: true, detached: true }).unref();
      return 返す(res, 200, { ok: true });
    }

    if (req.method === "POST" && p === "/api/作業場") {
      const b = await 中身を読む(req);
      const 道 = String(b.道 ?? "").trim();
      if (b.する === "足す") {
        if (!道) return 返す(res, 400, { ok: false, why: "フォルダの道を入れてください" });
        const 本当 = path.resolve(道);
        if (!fs.existsSync(本当) || !fs.statSync(本当).isDirectory()) return 返す(res, 400, { ok: false, why: `そのフォルダはありません：${本当}` });
        const r = await 台帳を書く(台 => dc.作業場を足す(台, 本当, b.名前));
        return 返す(res, r.ok ? 200 : 400, r.ok ? { ok: true } : { ok: false, why: r.why });
      }
      if (b.する === "外す") { await 台帳を書く(台 => dc.作業場を外す(台, 道)); return 返す(res, 200, { ok: true }); }
      if (b.する === "選ぶ") { const r = await 台帳を書く(台 => dc.作業場を選ぶ(台, 道)); return 返す(res, r.ok ? 200 : 400, r.ok ? { ok: true } : { ok: false, why: r.why }); }
      return 返す(res, 400, { ok: false, why: "何をするか分かりません" });
    }

    if (req.method === "POST" && p === "/api/会話") {
      const b = await 中身を読む(req);
      if (b.する === "作る") {
        const 台 = await 台帳を読む();
        const r = await 台帳を書く(台 => dc.会話を作る(台, { 作業場: b.作業場 || 台.いまの作業場 }));
        return 返す(res, 200, { ok: true, 会話: r.会話 });
      }
      if (b.する === "消す") { await 台帳を書く(台 => dc.会話を消す(台, b.id)); return 返す(res, 200, { ok: true }); }
      return 返す(res, 400, { ok: false, why: "何をするか分かりません" });
    }

    if (req.method === "GET" && p === "/api/会話の中身") {
      const 台 = await 台帳を読む();
      const k = dc.会話を探す(台, u.searchParams.get("id") || "");
      return k ? 返す(res, 200, { ok: true, 会話: k }) : 返す(res, 404, { ok: false, why: "その会話は見つかりません" });
    }

    if (req.method === "POST" && p === "/api/頼む") {
      const b = await 中身を読む(req);
      if (!Codexが入っているか()) return 返す(res, 400, { ok: false, why: cx.入っていない知らせ });
      const r = await 仕事を始める({ 会話id: b.id, 頼み: b.text });
      return 返す(res, r.ok ? 200 : 400, r);
    }

    if (req.method === "GET" && p === "/api/仕事") {
      const s = 仕事たち.get(u.searchParams.get("id") || "");
      if (!s) return 返す(res, 404, { ok: false, why: "その仕事は見つかりません" });
      return 返す(res, 200, { ok: true, 様子: s.様子, 答え: s.答え, 済: s.済, しくじり: s.しくじり, 使った: s.使った });
    }

    if (req.method === "POST" && p === "/api/やめる") {
      const b = await 中身を読む(req);
      const s = 仕事たち.get(String(b.id ?? ""));
      if (!s || s.済) return 返す(res, 200, { ok: true });
      try { s.子?.kill(); } catch {}
      s.済 = true; s.しくじり = s.しくじり || "途中でやめました";
      return 返す(res, 200, { ok: true });
    }

    返す(res, 404, { ok: false, why: "その道はありません" });
  } catch (e) {
    返す(res, 400, { ok: false, why: e.message || "つまずきました" });
  }
});

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  サーバー.listen(番号, "127.0.0.1", () => {
    const 版 = Codexが入っているか();
    console.log(`LUNA ― 会話で仕事をする\n  画面： http://127.0.0.1:${番号}\n  Codex：${版 || "まだ入っていません"}\n  止めるときは Ctrl+C`);
  });
}
