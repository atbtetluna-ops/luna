// LUNA ― 会話で仕事をする部品（Codex を回すところ）
//
//   会社のポータル（Tetluna Core）とは別立てのアプリです。人に渡すことを考えて、
//   外の部品（npm）は1つも使わず、Node の標準の機能だけで動きます。
//
// 守り（外さない）
//   ・このPCの中だけ（画面は 127.0.0.1 だけで待つ。外へ開く道は作らない）
//   ・Codex が書けるのは、選んだ作業場のフォルダの中だけ（-s workspace-write）
//   ・鍵・パスワードはこのアプリに置かない（Codex 本人のログインをそのまま使う）
//   ・危ない選択肢（--dangerously-bypass-…）は使わない
//   ・使う人が「作業場」を自分で決める。決めていないフォルダでは動かさない
//
// ここは計算だけ（ファイルもネットも触らない）。テストは codex-shigoto.test.mjs

export const 頼みの上限 = 6000;
export const 既定の守り = "workspace-write";
export const 使える守り = ["read-only", "workspace-write"];

const 文 = (v, n = 200) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, n);

/**
 * このパソコンの Codex の在りかを探す。
 *   Windows の `codex.cmd` は Node から直に動かせない（EINVAL）ので、
 *   npm が置いた本体（codex.js・codex.exe）を見つけて、それを動かす。
 *   { ok:true, 道, node:true/false } か { ok:false }
 *   ※ 入れ場所が違うパソコンでは、環境変数 LUNA_CODEX に道を書けばそれを使う。
 */
export function Codexの在りか({ env = {}, ある = () => false, 区切り = "\\" } = {}) {
  const 道たち = [];
  if (env.LUNA_CODEX) 道たち.push(env.LUNA_CODEX);
  const つなぐ = (...l) => l.filter(Boolean).join(区切り).replace(/[\\/]+/g, 区切り === "\\" ? "\\" : "/");
  const 本体 = 根 => つなぐ(根, "@openai", "codex", "bin", "codex.js");
  if (env.APPDATA) 道たち.push(本体(つなぐ(env.APPDATA, "npm", "node_modules")));
  if (env.ProgramFiles) 道たち.push(本体(つなぐ(env.ProgramFiles, "nodejs", "node_modules")));
  if (env.HOME) {
    道たち.push(本体(つなぐ(env.HOME, ".npm-global", "lib", "node_modules")));
    道たち.push(本体(つなぐ(env.HOME, ".local", "lib", "node_modules")));
  }
  道たち.push(本体("/usr/local/lib/node_modules"), 本体("/usr/lib/node_modules"), 本体("/opt/homebrew/lib/node_modules"));
  for (const d of 道たち) if (d && ある(d)) return { ok: true, 道: d, node: /\.js$/i.test(d) };
  return { ok: false };
}

/**
 * Codex を回すコマンドを組む。
 *   { ok:true, コマンド, 引数 } か { ok:false, why }
 *   続き（前の会話の id）があれば、その会話の続きとして聞く。
 */
export function コマンドを組む({ 頼み = "", 作業場 = "", 続き = "", 守り = 既定の守り, 型 = "", 前置き = "" } = {}) {
  const t = String(頼み ?? "").replace(/\u0000/g, "").trim();
  if (!t) return { ok: false, why: "頼みの文がありません" };
  if (t.length > 頼みの上限) return { ok: false, why: `頼みの文が長すぎます（${頼みの上限}字まで）。要点だけにして、細かい所は作業場のファイルに書いてください` };
  const d = String(作業場 ?? "").trim();
  if (!d) return { ok: false, why: "作業場が決まっていません。画面で作業場を選んでください" };
  if (!使える守り.includes(守り)) return { ok: false, why: `その守り方は使えません（${使える守り.join("・")}）` };
  const id = String(続き ?? "").trim();
  if (id && !/^[A-Za-z0-9_-]{8,80}$/.test(id)) return { ok: false, why: "前の会話の印が読めません" };

  // 続き（resume）は -s と -C を受け取らない（渡すと Codex が断る）ので、守り方は設定（-c）で渡し、
  //   作業場は、動かすときの居場所（cwd）で合わせる。渡さないと「読み取り専用」になって書けない。
  // 覚えの棚の前置き（会話の初めだけ）。頼みの長さの決まりは、人が打った文だけに当てる。
  const 頭 = String(前置き ?? "").trim();
  const 本文 = 頭 ? `${頭}\n\n【頼み】\n${t}` : t;

  const 引数 = id
    ? ["exec", "resume", "--json", "--skip-git-repo-check", "-c", `sandbox_mode="${守り}"`, id, 本文]
    : ["exec", "--json", "--skip-git-repo-check", "-s", 守り, "-C", d, ...(型 ? ["-m", 型] : []), 本文];
  return { ok: true, コマンド: "codex", 引数, 作業場: d };
}

/**
 * Codex が流してくる1行（JSONL）を、画面に出す形にする。
 *   読めない行・出さなくてよい行は null。
 *   { 種類, 文, id?, 答え?, 使った? }
 */
export function 出来事を読む(行) {
  let e;
  try { e = JSON.parse(String(行)); } catch { return null; }
  if (!e || typeof e !== "object") return null;

  if (e.type === "thread.started") return { 種類: "はじめ", 文: "Codex が仕事を始めました", id: String(e.thread_id || "") };
  if (e.type === "turn.started") return null;
  if (e.type === "turn.failed" || e.type === "error") {
    return { 種類: "しくじり", 文: `つまずきました：${文(e.error?.message || e.message || "理由が分かりません", 300)}` };
  }
  if (e.type === "turn.completed") {
    const u = e.usage || {};
    const 入 = Number(u.input_tokens || 0), 出 = Number(u.output_tokens || 0);
    return { 種類: "おわり", 文: "仕事が終わりました", 使った: { 読んだ: 入, 書いた: 出 } };
  }

  const it = e.item;
  if (!it || (e.type !== "item.started" && e.type !== "item.completed")) return null;
  const 済 = e.type === "item.completed";

  if (it.type === "agent_message") {
    const t = 文(it.text, 4000);
    return 済 && t ? { 種類: "ことば", 文: t, 答え: t } : null;
  }
  if (it.type === "reasoning") return null;
  if (it.type === "command_execution") {
    const c = 一行にする(it.command);
    if (!済) return { 種類: "手を動かす", 文: `コマンドを動かしています：${c}` };
    const 番 = Number(it.exit_code);
    return { 種類: 番 === 0 ? "できた" : "しくじり", 文: 番 === 0 ? `動かしました：${c}` : `うまくいきませんでした（${番}）：${c}` };
  }
  if (it.type === "file_change" || it.type === "patch_apply") {
    const 道 = 触ったファイル(it);
    return 済 ? { 種類: "書いた", 文: 道.length ? `ファイルを直しました：${道.join("・")}` : "ファイルを直しました" } : null;
  }
  if (it.type === "mcp_tool_call") return 済 ? { 種類: "道具", 文: `道具を使いました：${文(it.server || "", 40)} ${文(it.tool || "", 60)}`.trim() } : null;
  if (it.type === "web_search") return 済 ? { 種類: "調べた", 文: `調べました：${文(it.query, 120)}` } : null;
  if (it.type === "todo_list") return null;
  return null;
}

/** コマンドの字を1行に縮める（画面に長い字を流さない） */
export function 一行にする(v, n = 160) {
  const s = String(v ?? "").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n) + "…" : s;
}

/** 直したファイルの道を拾う（形がいくつかあるので、あるものだけ） */
export function 触ったファイル(it) {
  const 出 = [];
  const 足す = v => { const s = 文(v, 160); if (s && !出.includes(s)) 出.push(s); };
  if (Array.isArray(it?.changes)) for (const c of it.changes) 足す(c?.path || c?.file || c);
  if (it?.changes && !Array.isArray(it.changes) && typeof it.changes === "object") for (const k of Object.keys(it.changes)) 足す(k);
  足す(it?.path);
  return 出.slice(0, 20);
}

/**
 * 流れてきた出来事から、画面に出す1件の仕事の姿を作る。
 *   { id, 答え, 様子:[…], 使った, しくじり }
 */
export function 仕事の姿(出来事たち = []) {
  const 姿 = { id: "", 答え: "", 様子: [], 使った: null, しくじり: "" };
  for (const x of 出来事たち) {
    if (!x) continue;
    if (x.id) 姿.id = x.id;
    if (x.答え) 姿.答え = x.答え;
    if (x.使った) 姿.使った = x.使った;
    if (x.種類 === "しくじり" && !姿.しくじり) 姿.しくじり = x.文;
    姿.様子.push({ 種類: x.種類, 文: x.文 });
  }
  return 姿;
}

/** Codex が入っていないときの知らせ（人に渡すので、直し方まで書く） */
export const 入っていない知らせ =
  "このパソコンに Codex が入っていません。\n" +
  "① コマンドの画面で「npm install -g @openai/codex」を打つ\n" +
  "② 「codex」と打って、画面の案内どおりに OpenAI のアカウントでログインする\n" +
  "この2つが済めば、LUNA から仕事を頼めるようになります。";
