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
import * as ig from "./insta.mjs";
import * as ln from "./line.mjs";
import * as ob from "./oboe.mjs";
import * as st from "./studio.mjs";
import * as tn from "./teian.mjs";
import * as up from "./update.mjs";
import * as yk from "./yoyaku.mjs";

export const 番号 = Number(process.env.LUNA_PORT || 7800);
export const LINEの番号 = Number(process.env.LUNA_LINE_PORT || 7801);
const ここ = path.dirname(fileURLToPath(import.meta.url));
const 画面の置き場 = path.join(ここ, "public");
const データの置き場 = path.join(ここ, "data");
const 台帳の道 = path.join(データの置き場, "luna.json");
const LINEの道 = path.join(データの置き場, "line.json");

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

// ── LINE のつなぎ（公式LINEから頼み、返事とできた物を受け取る） ──
//   鍵は data/line.json。このパソコンの中だけで、置き場（GitHub）には出ません。
const LINEの初め = { 入: false, シークレット: "", 鍵: "", 許す人たち: [], 作業場: "", 入口: "", 会話id: "" };
export async function LINEを読む() {
  try { return { ...LINEの初め, ...JSON.parse(await fsp.readFile(LINEの道, "utf8")) }; }
  catch { return { ...LINEの初め }; }
}
async function LINEを書く(なおす) {
  const 今 = await LINEを読む();
  const 新 = { ...今, ...(なおす(今) || {}) };
  await fsp.mkdir(データの置き場, { recursive: true });
  const 仮 = LINEの道 + ".tmp";
  await fsp.writeFile(仮, JSON.stringify(新, null, 2), "utf8");
  await fsp.rename(仮, LINEの道);
  return 新;
}
/** 画面へ返す様子（鍵そのものは返しません。入っているかどうかだけ） */
export const LINEの様子 = s => ({
  入: !!s.入, シークレットあり: !!s.シークレット, 鍵あり: !!s.鍵,
  許す人たち: s.許す人たち || [], 作業場: s.作業場 || "", 入口: s.入口 || "",
  待ち口: `http://127.0.0.1:${LINEの番号}/line/webhook`,
});
const 配り棚 = ln.棚を作る();
const 動画棚 = ln.棚を作る();      // インスタに渡す動画の、一回きりの札
let トンネルの子 = null;

/** できあがりを LINE へ押し出す */
async function LINEへ返す(仕事) {
  const s = await LINEを読む();
  if (!s.鍵 || !仕事.LINE?.宛) return;
  const 吹き出し = ln.返事を組む({
    答え: 仕事.答え || 仕事.しくじり || "",
    成果: 仕事.成果 || [],
    入口: s.入口,
    札を配る: 道 => 配り棚.配る(道),
  });
  await ln.吹き出しを送る({ 鍵: s.鍵, 宛: 仕事.LINE.宛, 吹き出し });
}

// ── インスタ（Instagram）とのつなぎ ──
//   数字を読んで知らせ、人が「いいよ」と言ったときだけ投稿します。
const インスタの道 = path.join(データの置き場, "insta.json");
export async function インスタの設定() {
  const 初め = { 入: false, 鍵: "", アカウント: "", ひな形: "{題}", ハッシュタグ: "" };
  try { return { ...初め, ...JSON.parse(await fsp.readFile(インスタの道, "utf8")) }; }
  catch { return 初め; }
}
async function インスタの設定を書く(なおす) {
  const 今 = await インスタの設定();
  const 新 = { ...今, ...(なおす(今) || {}) };
  await fsp.mkdir(データの置き場, { recursive: true });
  await fsp.writeFile(インスタの道, JSON.stringify(新, null, 2), "utf8");
  return 新;
}
const インスタ = async () => {
  const s = await インスタの設定();
  return ig.道具({ 鍵: s.鍵, アカウント: s.アカウント });
};

/** 昨日までの数字を集めて、会話に出せるまとめにする */
export async function インスタのまとめ() {
  const s = await インスタの設定();
  if (!s.入 || !s.鍵 || !s.アカウント) return { ok: false, why: "インスタにまだつないでいません（設定の「インスタ」から）" };
  const d = ig.道具({ 鍵: s.鍵, アカウント: s.アカウント });
  try {
    const 投 = await d.投稿たち(8);
    const 投稿たち = 投?.data || [];
    const 数字たち = {};
    const コメントたち = [];
    for (const m of 投稿たち.slice(0, 5)) {
      try { 数字たち[m.id] = await d.投稿の数字(m.id); } catch {}
      try { コメントたち.push(...((await d.コメントたち(m.id))?.data || [])); } catch {}
    }
    let 国 = [];
    try { 国 = ig.国をほどく(await d.国ぐに()); } catch {}
    let この頃 = {};
    try { この頃 = await d.この頃(1); } catch {}
    const ま = ig.数字をまとめる({ 投稿たち, 数字たち, コメントたち, 国, この頃 });
    return { ok: true, まとめ: ま, 文: ig.まとめの文(ま) };
  } catch (e) { return { ok: false, why: e?.message || String(e) }; }
}

// ── LUNA の方から出す提案（朝いちばん） ──
//   昨日の数字をふりかえり、今日の動画の案を1つ出して「作りますか」と聞きます。
const 提案の道 = path.join(データの置き場, "teian.json");
export async function 提案の設定() {
  try { return { 入: true, 時: "08:00", 最近: [], 出した日: "", 案たち: {}, ...JSON.parse(await fsp.readFile(提案の道, "utf8")) }; }
  catch { return { 入: true, 時: "08:00", 最近: [], 出した日: "", 案たち: {} }; }
}
async function 提案の設定を書く(なおす) {
  const 今 = await 提案の設定();
  const 新 = { ...今, ...(なおす(今) || {}) };
  await fsp.mkdir(データの置き場, { recursive: true });
  await fsp.writeFile(提案の道, JSON.stringify(新, null, 2), "utf8");
  return 新;
}

/** 今日の提案を組み立てて、会話に書く */
export async function 朝のまとめを出す({ 会話id = "" } = {}) {
  const 設定 = await 提案の設定();
  // 昨日のふりかえり（インスタにつないでいないときは、無しのまま進みます）
  let ふりかえり = "", 問い合わせ = [];
  const ま = await インスタのまとめ().catch(() => ({ ok: false }));
  if (ま.ok) { ふりかえり = ま.文; 問い合わせ = ま.まとめ?.問い合わせ || []; }
  // 今日の案（スタジオの型と、うちの子たちから）
  let 案 = null, 案id = "";
  const 支 = await 動画の支度().catch(() => ({ ok: false }));
  if (支.ok) {
    案 = tn.今日の案({ 型たち: 支.型たち, 子たち: 支.子たち, 最近: 設定.最近 || [] });
    if (案) {
      案id = `an${Date.now().toString(36)}`;
      // 案は台帳に残します（LUNA を立て直したあとでも「作る」と言えるように。新しい10件だけ）
      await 提案の設定を書く(s => ({
        最近: [案.型, ...(s.最近 || []).filter(x => x !== 案.型)].slice(0, 20),
        案たち: Object.fromEntries([[案id, 案], ...Object.entries(s.案たち || {})].slice(0, 10)),
      }));
    }
  }
  const text = tn.朝の文({ ふりかえり, 問い合わせ, 案, 案id });
  // 書く先の会話（指でもらった会話か、いちばん新しい会話か、無ければ新しく作る）
  let 先 = 会話id;
  if (!先) {
    const 台 = await 台帳を読む();
    // いちばん最近に動いた会話へ。台帳の会話は 作った・動いた を持っています（いつ は持っていません）
    先 = [...(台.会話たち || [])]
      .sort((a, b) => String(b.動いた || b.作った || "").localeCompare(String(a.動いた || a.作った || "")))[0]?.id || "";
  }
  if (!先) {
    const r = await 台帳を書く(台 => dc.会話を作る(台, { 作業場: 台.いまの作業場, 題: "LUNA からの提案" }));
    先 = r.会話.id;
  }
  await 台帳を書く(台 => dc.言葉を足す(台, 先, { から: "AI", text }));
  await 提案の設定を書く(() => ({ 出した日: tn.今日の日付() }));
  return { ok: true, 会話id: 先, 案id, text };
}

/**
 * 会話に残っている問いの印を、答えた結果の字に置き替えて閉じます。
 *   閉じておかないと、画面を描き直すたびに同じ札が出て、二度押しできてしまいます。
 */
async function 問いを閉じる(会話id, 印, 新しい字) {
  if (!会話id || !印) return { ok: false, why: "どの問いか分かりません" };
  const r = await 台帳を書く(台 => dc.印を置き替える(台, 会話id, 印, 新しい字));
  return r?.ok ? { ok: true } : { ok: false, why: "もう答えました" };
}

/** 案に「はい」と言われたので、その動画を作りはじめる */
export async function 案で作る(案id, 会話id) {
  const 案 = (await 提案の設定()).案たち?.[String(案id || "")];
  if (!案) return { ok: false, why: "その案はもうありません。もう一度、作りたい動画を言ってください" };
  return 動画を頼む({ 会話id, text: 案.text, 型: 案.型, 子たち: 案.子たち });
}

/** 朝の時間になったら、ひとりで提案を出す（5分ごとに見ます） */
let 提案の見張り = null;
let 提案を作っている = false;     // 遅いときに、二重に出さないための掛け金
export async function 提案を見る(今 = new Date()) {
  if (提案を作っている) return;
  const s = await 提案の設定();
  if (!s.入) return;
  if (s.出した日 === tn.今日の日付(今)) return;
  if (!tn.時間が来た(s.時, 今)) return;
  提案を作っている = true;
  try { await 朝のまとめを出す().catch(() => {}); }
  finally { 提案を作っている = false; }
}
export function 提案の見張りを始める() {
  if (提案の見張り) return;
  提案の見張り = setInterval(() => { 提案を見る().catch(() => {}); }, 5 * 60_000);
  提案の見張り.unref?.();
}

/**
 * できあがった動画を、インスタにリールとして出す。
 *   インスタは「外から取りに行ける URL」しか受け取れないので、
 *   cloudflared のトンネルごしに、その動画だけを一回きりの札で渡します。
 */
export async function インスタに出す(作品id, { 説明 = "" } = {}) {
  const s = await インスタの設定();
  if (!s.入 || !s.鍵 || !s.アカウント) return { ok: false, why: "インスタにまだつないでいません（設定の「インスタ」から）" };
  const d = await スタジオ();
  let 作;
  try { 作 = await d.作品(作品id); } catch (e) { return { ok: false, why: `スタジオからその動画が取れませんでした：${e?.message || e}` }; }
  const 名 = (作?.files || []).includes("final.mp4") ? "final.mp4" : (作?.files || []).includes("final_auto.mp4") ? "final_auto.mp4" : "";
  if (!名) return { ok: false, why: "できあがった動画（final.mp4）がまだありません" };
  const 道 = path.join(String(作.root || ""), "data", "projects", String(作品id), 名);
  if (!fs.existsSync(道)) return { ok: false, why: `動画のファイルが見つかりません：${道}` };

  const 立 = await 外の口を立てる();
  if (!立.ok) return 立;
  // 外から取りに来られる道（トンネル）。LINE と同じ口を使い回します
  let 入口 = (await LINEを読む()).入口;
  if (!トンネルの子) {
    const t = await トンネルを掘る();
    if (!t.ok && !入口) return { ok: false, why: `${t.why}。インスタへは、外から取りに来られる道が要ります` };
    if (t.ok) { 入口 = t.入口; await LINEを書く(() => ({ 入口 })); }
  }
  if (!入口) return { ok: false, why: "外から来られる道（トンネル）がまだありません" };

  const 札 = 動画棚.配る(道);
  const 説 = 説明 || ig.説明を作る({ 題: 作?.plan?.title || "", ひな形: s.ひな形, ハッシュタグ: s.ハッシュタグ });
  try {
    const r = await ig.道具({ 鍵: s.鍵, アカウント: s.アカウント }).リールを出す({ 動画の道: `${入口}/insta/video/${札}`, 説明: 説 });
    return { ok: true, id: r.id };
  } catch (e) { return { ok: false, why: e?.message || String(e) }; }
}

// ── どうぶつ動画スタジオ（同じパソコンの別アプリ）とのつなぎ ──
//   話しかけるだけで、台本は LUNA の頭（Codex）が書き、動画はスタジオが作ります。
const スタジオの道 = path.join(データの置き場, "studio.json");
export async function スタジオの設定() {
  try { return { 口: st.既定の口, 入: true, ...JSON.parse(await fsp.readFile(スタジオの道, "utf8")) }; }
  catch { return { 口: st.既定の口, 入: true }; }
}
async function スタジオの設定を書く(なおす) {
  const 今 = await スタジオの設定();
  const 新 = { ...今, ...(なおす(今) || {}) };
  await fsp.mkdir(データの置き場, { recursive: true });
  await fsp.writeFile(スタジオの道, JSON.stringify(新, null, 2), "utf8");
  return 新;
}
const スタジオ = async () => st.道具((await スタジオの設定()).口);
/** いま作っている動画（作品id → { 会話id, 題, 見た }） */
const 動画たち = new Map();

/**
 * 動画の頼みを受ける：スタジオに作品を立て、台本を Codex に書かせる仕事を積む。
 *   できた台本は 終わりを書く → 動画のつづき で取り込み、そのまま動画を作らせます。
 */
export async function 動画を頼む({ 会話id, text, 型 = "", 子たち: 選んだ子 = null, 見本 = "" }) {
  const 設定 = await スタジオの設定();
  if (!設定.入) return { ok: false, why: "スタジオへのつなぎが切ってあります" };
  const d = st.道具(設定.口);
  const 様 = await d.様子();
  if (!様.立っている) return { ok: false, why: `${様.why}。どうぶつ動画スタジオの「はじめる.cmd」を開いてください` };
  if (!様.comfy) return { ok: false, why: "スタジオの絵と動画のAI（ComfyUI）が動いていません" };

  let 子たち = [];
  try { 子たち = await d.うちの子たち(); } catch {}
  const 使う子 = Array.isArray(選んだ子) && 選んだ子.length
    ? 選んだ子.filter(id => 子たち.some(x => x.id === id)).slice(0, 3)
    : 子たち.map(x => x.id).slice(0, 3);
  const 手本 = 見本 || st.見本のリンク(text);
  const 立 = await d.作品を立てる({ idea: text, pets: 使う子, ref: 手本, recipe: 型 || undefined });
  const 作品id = String(立?.id || "");
  if (!作品id) return { ok: false, why: "スタジオが作品を作れませんでした" };

  動画たち.set(作品id, {
    会話id, 題: text.slice(0, 60), 始め: Date.now(),
    進み: 手本 ? "見本の動画を読んでいます…" : "台本を書いています…",
  });

  // 見本のリンクがあるときは、先にスタジオにその動画を読み取らせます（撮り方を似せるため）。
  // 読み取りには何分かかかるので、待つところは裏に回し、画面はすぐ返します。
  const つづける = async () => {
    if (手本) {
      try {
        await d.見本を読む(作品id);
        const 読めた = await 見本を待つ(d, 作品id);
        動画たち.get(作品id) && (動画たち.get(作品id).進み = "台本を書いています…");
        if (!読めた) await 台帳を書く(台 => dc.言葉を足す(台, 会話id, {
          から: "AI",
          text: "見本の動画は読み取れませんでした。ログインの要る投稿か、リンクから動画を読み込む道具（yt-dlp）がまだ入っていないときに起きます。見本なしで台本を書きます。",
        }));
      } catch (e) {
        await 台帳を書く(台 => dc.言葉を足す(台, 会話id, { から: "AI", text: `見本の動画は読めませんでした（${e?.message || e}）。見本なしで台本を書きます。` }));
      }
    }
    const 文 = await d.頼む文(作品id);
    const r = await 仕事を積む({
      会話id, 元: "動画", 動画: { id: 作品id },
      見せる文: text,
      前置き: String(文?.text || ""),
      頼み: "上の決まりのとおりに、この動画の台本を書いてください。答えは ```json で囲んだ JSON だけにして、説明の文は付けないでください。",
    });
    if (!r.ok) {
      動画たち.delete(作品id);
      await 台帳を書く(台 => dc.言葉を足す(台, 会話id, { から: "AI", text: `台本の仕事を積めませんでした（${r.why || ""}）。` }));
    }
  };
  つづける().catch(async e => {
    動画たち.delete(作品id);
    await 台帳を書く(台 => dc.言葉を足す(台, 会話id, { から: "AI", text: `動画のしたくでつまずきました：${e?.message || e}` })).catch(() => {});
  });
  return { ok: true, 作品id, 見本: 手本 };
}

/** 動画のしたく：選べる型と、登録してある子たち（写真つき）を集めます */
export async function 動画の支度() {
  const 設定 = await スタジオの設定();
  if (!設定.入) return { ok: false, why: "スタジオへのつなぎが切ってあります" };
  const d = st.道具(設定.口);
  const 様 = await d.様子();
  if (!様.立っている) return { ok: false, why: `${様.why}。どうぶつ動画スタジオの「はじめる.cmd」を開いてください` };
  let 型たち = [], 子たち = [];
  try { 型たち = await d.型たち(); } catch {}
  try { 子たち = await d.うちの子たち(); } catch {}
  return {
    ok: true, comfy: !!様.comfy,
    型たち: 型たち.map(r => ({
      id: r.id, 題: r.title || r.id, 中身: r.summary || "",
      絵: r.thumb ? `/recipes/${r.id}/${r.thumb}` : "",
      見本: r.sample ? `/recipes/${r.id}/${r.sample}` : "",
    })),
    子たち: 子たち.map(p => ({
      id: p.id, 名前: p.name || p.id, 種類: p.kind || "",
      写真: (p.photos || []).map(f => `/pets/${p.id}/${f}`),
    })),
  };
}

/** 見本の読み取りが終わるまで待つ（いちばん長くて20分） */
async function 見本を待つ(d, 作品id, 待てる = 20 * 60_000) {
  const 終わり = Date.now() + 待てる;
  while (Date.now() < 終わり) {
    await new Promise(r => setTimeout(r, 5000));
    let 作;
    try { 作 = await d.作品(作品id); } catch { continue; }
    if (作?.ref) return true;                       // 読み取れた
    if (!作?.running) return false;                 // 止まった（見本なしで進めます）
  }
  return false;
}

/** 台本ができたら、スタジオに取り込んで動画を作らせる */
async function 動画のつづき(仕事, 答え) {
  const 言う = text => 台帳を書く(台 => dc.言葉を足す(台, 仕事.会話id, { から: "AI", text }));
  const 取 = st.台本を取り出す(答え);
  if (!取.ok) { 動画たち.delete(仕事.動画.id); return 言う(`台本を読み取れませんでした（${取.why}）。もう一度、頼み方を変えて言ってみてください。`); }
  try {
    const d = await スタジオ();
    await d.取り込む(仕事.動画.id, 取.文);
    await d.作る(仕事.動画.id);
    const n = 取.台本.shots.length;
    await 言う(`台本「${取.台本.title || "名なし"}」ができました（${n}場面）。いまスタジオで動画を作っています。${n * 5}秒の動画で、できあがりまで1〜2時間かかります。終わったらここに出します。`);
  } catch (e) {
    動画たち.delete(仕事.動画.id);
    await 言う(`スタジオが動画を作り始められませんでした：${e?.message || e}`);
  }
}

/** 作っている動画を見張り、できあがったら会話に書く（30秒ごと） */
let 動画の見張り = null;
export async function 動画を見る() {
  if (!動画たち.size) return;
  const d = await スタジオ();
  for (const [id, 覚] of [...動画たち]) {
    let 作;
    // スタジオ側で作品が消されていたら、板から下ろします（取れない回数を数えます）
    try { 作 = await d.作品(id); 覚.取れず = 0; }
    catch { if ((覚.取れず = (覚.取れず || 0) + 1) >= 2) 動画たち.delete(id); continue; }
    const s = 作?.status || {};
    覚.進み = st.進みの字(s);
    覚.絵 = st.見せる物(作) || 覚.絵 || null;        // いま見せられる絵・動画（板の中で見ます）
    覚.題名 = 作?.plan?.title || 覚.題名 || "";
    // 止めた・落ちたとき（作っている印が2回続けて無い）は、板から下ろします
    if (!s.done && !s.error && !作?.running) {
      if ((覚.止まり = (覚.止まり || 0) + 1) >= 2) {
        動画たち.delete(id);
        const text = `動画「${作?.plan?.title || 覚.題}」は途中で止まりました。もう一度、同じ頼みを言ってもらえれば作り直します。`;
        await 台帳を書く(台 => dc.言葉を足す(台, 覚.会話id, { から: "AI", text }));
      }
      continue;
    }
    覚.止まり = 0;
    if (s.done || s.error) {
      動画たち.delete(id);
      const 題 = 作?.plan?.title || 覚.題;
      const 物 = st.見せる物(作);
      // つないであれば、こちらから「インスタに出しますか」と聞きます
      const イ = await インスタの設定();
      const 聞く = !s.error && イ.入 && イ.鍵 && イ.アカウント ? `\n\n[[きく:投稿:${id}]]` : "";
      const text = s.error
        ? `動画「${題}」はつまずきました：${s.error}`
        : `動画「${題}」ができあがりました。${物 ? `\n\n[[物:${物.種類}:${物.道}]]` : ""}${聞く}`;
      await 台帳を書く(台 => dc.言葉を足す(台, 覚.会話id, { から: "AI", text }));
    }
  }
}
export function 動画の見張りを始める() {
  if (動画の見張り) return;
  動画の見張り = setInterval(() => { 動画を見る().catch(() => {}); }, 30_000);
  動画の見張り.unref?.();
}

// ── 仕事の列（画面が1秒ごとに様子を見に来る） ──
//   Codex は1本ずつ動かします（同時に何本も回すとパソコンが重くなるため）。
//   後から来た頼みは列に並び、前の仕事が終わると自動で始まります。
const 仕事たち = new Map();   // 仕事id → { 会話id, 頼み, 様子:[], 答え, 済, しくじり, 使った, 子, 待ち }
const 列 = [];                // 待っている仕事id（古い順）
let 走っている = "";          // いま動いている仕事id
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

/**
 * 頼みを列に積む（空いていればすぐ始まり、埋まっていれば順番を待ちます）
 *   前置き：Codex に先に読ませる文（長さの決まりに当たりません）
 *   見せる文：画面と台帳に残す言葉（人が打ったそのままの言葉）
 *   動画：スタジオの作品につながる仕事のとき { id }
 */
async function 仕事を積む({ 会話id, 頼み, 元 = "人", LINE = null, 前置き = "", 見せる文 = "", 動画 = null }) {
  const 台 = await 台帳を読む();
  const 会話 = dc.会話を探す(台, 会話id);
  if (!会話) return { ok: false, why: "その会話は見つかりません" };
  const 作業場 = 会話.作業場 || 台.いまの作業場;
  if (!作業場) return { ok: false, why: "作業場が決まっていません。画面で作業場を選んでください" };
  if (!fs.existsSync(作業場)) return { ok: false, why: `作業場のフォルダが見つかりません：${作業場}` };
  const 見 = cx.コマンドを組む({ 頼み, 作業場 });   // 文の長さなどを先に確かめる
  if (!見.ok) return 見;

  await 台帳を書く(台 => dc.言葉を足す(台, 会話id, { から: "人", text: 見せる文 || 頼み }));

  const 仕事id = `s${++仕事の番}`;
  仕事たち.set(仕事id, {
    会話id, 頼み, 作業場, 元, LINE, 前置き, 動画, 様子: [], 答え: "", 済: false, しくじり: "",
    使った: null, 待ち: true, 積んだ: Date.now(),
  });
  列.push(仕事id);
  列を回す();
  const 仕事 = 仕事たち.get(仕事id);
  return { ok: true, 仕事id, 待ち: !!仕事.待ち, 並び: 列.indexOf(仕事id) + 1 };
}

/** 列の先頭を1本だけ動かす（終わったら次へ） */
function 列を回す() {
  if (走っている) return;
  while (列.length) {
    const id = 列.shift();
    const 仕事 = 仕事たち.get(id);
    if (!仕事 || 仕事.済) continue;
    走っている = id;
    走り出す(id).catch(e => {
      仕事.済 = true; 仕事.待ち = false;
      仕事.しくじり = `始められませんでした（${e?.message || e}）`;
      終わりを書く(仕事);
      走っている = ""; 列を回す();
    });
    return;
  }
}

/** 仕事を始める（裏で Codex を回し、様子を仕事たちに溜める） */
async function 走り出す(仕事id) {
  const 仕事 = 仕事たち.get(仕事id);
  const { 会話id, 頼み, 作業場 } = 仕事;
  const 台 = await 台帳を読む();
  const 会話 = dc.会話を探す(台, 会話id);

  // 会話の初め（まだ Codex の印が無いとき）だけ、覚えの棚を前置きとして渡す。
  //   これで「前に教えたこと」「前に覚えたやり方」が、別の日・別の会話でも効きます。
  let 前置き = 仕事.前置き || "";
  if (!前置き && !会話?.codexの印) {
    ob.棚を整える(作業場);
    const 棚 = ob.棚を読む(作業場);
    前置き = ob.前置きを組む({ ...棚, 作業場 });
  }

  const 組 = cx.コマンドを組む({ 頼み, 作業場, 続き: 会話?.codexの印 || "", 前置き });
  if (!組.ok) throw new Error(組.why);

  仕事.待ち = false;
  仕事.始め = Date.now();

  const 走 = 走らせ方(組.引数);
  if (!走) throw new Error(cx.入っていない知らせ);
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
  const しまい = () => { if (走っている === 仕事id) { 走っている = ""; 列を回す(); } };
  子.on("error", err => {
    仕事.済 = true; 仕事.しくじり = `Codex を動かせませんでした（${err.message}）`;
    終わりを書く(仕事); しまい();
  });
  子.on("exit", code => {
    仕事.済 = true;
    if (!仕事.答え && code !== 0) {
      仕事.しくじり = 仕事.しくじり || `Codex が終わりました（${code}）：${記録.trim().split("\n").pop() || "理由なし"}`;
    }
    終わりを書く(仕事); しまい();
  });
  return { ok: true, 仕事id };
}

function 終わりを書く(仕事) {
  仕事.終い = Date.now();
  const text = 仕事.答え || 仕事.しくじり || "（Codex は何も答えませんでした）";
  仕事.成果 = 成果をさがす(仕事.作業場, 仕事.始め);
  仕事.覚えた = ob.覚えたことをさがす(仕事.作業場, 仕事.始め);
  // 動画の台本は、そのままスタジオに渡して作らせます（台本の JSON は会話に出さず、できたことだけ伝えます）
  if (仕事.動画?.id && !仕事.しくじり) { 動画のつづき(仕事, text).catch(() => {}); return; }
  台帳を書く(台 => dc.言葉を足す(台, 仕事.会話id, { から: "AI", text, 様子: 仕事.様子, 成果: 仕事.成果, 覚えた: 仕事.覚えた }));
  if (仕事.LINE?.宛) LINEへ返す({ ...仕事, 答え: text }).catch(() => {});
}

// ── 作った物の棚 ──
//   この頼みのあいだに、作業場の中でできた・変わったファイルを拾います（中身は読みません）。
const 見ないフォルダ = new Set(["node_modules", ".git", ".next", "dist", "build", ".venv", "__pycache__", ".cache", "data", ob.棚の名]);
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

// ── 予約の見張り（30秒ごとに、時間の来た予約を列へ積む） ──
export async function 予約を流す(予約) {
  const r = await 台帳を書く(台 => dc.会話を作る(台, { 作業場: 予約.作業場, 題: `予約：${予約.名}` }));
  if (!r.ok || !r.会話) return { ok: false, why: "会話を作れませんでした" };
  await 台帳を書く(台 => dc.予約が動いた(台, 予約.id));
  const s = await 仕事を積む({ 会話id: r.会話.id, 頼み: 予約.頼み, 元: "予約" });
  return s.ok ? { ok: true, 会話id: r.会話.id, ...s } : s;
}

let 見張り = null;
export async function 予約を見る(今 = new Date()) {
  const 台 = await 台帳を読む();
  for (const { 予約, 古い } of yk.来ている予約(台.予約たち, 今)) {
    if (!fs.existsSync(予約.作業場)) { await 台帳を書く(台 => dc.予約が動いた(台, 予約.id, 今)); continue; }
    // 長く止めていた分（3日より前）は、溜めずに時刻だけ進める
    if (古い) { await 台帳を書く(台 => dc.予約が動いた(台, 予約.id, 今)); continue; }
    await 予約を流す(予約);
  }
}
export function 見張りを始める() {
  if (見張り) return;
  見張り = setInterval(() => { 予約を見る().catch(() => {}); }, 30_000);
  見張り.unref?.();
  予約を見る().catch(() => {});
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

/** 写真つきの頼みなど、大きめの中身を読む（いちばん 40MB まで） */
const 大きい中身を読む = req => new Promise((決まり, だめ) => {
  let s = "";
  req.on("data", x => { s += x; if (s.length > 40_000_000) { だめ(new Error("送られた中身が大きすぎます")); req.destroy(); } });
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

// ── 外の口（LINE だけがたたく小さなサーバー。トンネルごしに外から届きます） ──
//   署名の合わない知らせは、中身を見ずに断ります。
const 生で読む = req => new Promise((決まり, だめ) => {
  let s = "";
  req.on("data", x => { s += x; if (s.length > 200_000) { だめ(new Error("送られた中身が大きすぎます")); req.destroy(); } });
  req.on("end", () => 決まり(s));
  req.on("error", だめ);
});

/** LINE から来た文字を、会話に積む（返事は、できあがってから押し出します） */
export async function LINEの頼みを受ける(生) {
  let 本体;
  try { 本体 = JSON.parse(生); } catch { return { ok: false, why: "形が読めません" }; }
  let s = await LINEを読む();
  const 出 = [];
  for (const 頼 of ln.頼みを取り出す(本体)) {
    // 許す人を決めていないときは、初めに話しかけた人を覚えます（よその人に使われないため）
    if (!(s.許す人たち || []).length && 頼.誰) {
      s = await LINEを書く(() => ({ 許す人たち: [頼.誰] }));
    }
    if (!ln.通してよいか(s.許す人たち, 頼.誰)) {
      await ln.吹き出しを送る({
        鍵: s.鍵, 宛: 頼.宛, 返しの札: 頼.返しの札,
        吹き出し: [{ type: "text", text: "この LINE からは頼めません。パソコンの LUNA の画面で、この人を許してください。" }],
      });
      continue;
    }

    // LINE 用の会話は1本を使い回します（前の話の続きとして進められるように）
    let 台 = await 台帳を読む();
    let 会話id = s.会話id;
    if (!会話id || !dc.会話を探す(台, 会話id)) {
      const r = await 台帳を書く(台 => dc.会話を作る(台, { 作業場: s.作業場 || 台.いまの作業場, 題: "LINE" }));
      会話id = r.会話?.id || "";
      s = await LINEを書く(() => ({ 会話id }));
    }

    const r = 会話id
      ? await 仕事を積む({ 会話id, 頼み: 頼.text, 元: "LINE", LINE: { 宛: 頼.宛 } })
      : { ok: false, why: "会話を作れませんでした" };
    出.push(r);

    const 文 = !r.ok ? `できませんでした：${r.why}`
      : r.待ち ? `わかりました。いま別の仕事をしているので、${r.並び}番目で始めます。`
        : "わかりました。やってみます。できたら、またここへ送ります。";
    await ln.吹き出しを送る({ 鍵: s.鍵, 宛: 頼.宛, 返しの札: 頼.返しの札, 吹き出し: [{ type: "text", text: 文 }] });
  }
  return { ok: true, 数: 出.length };
}

/** ファイルを流す（途中で読めなくなっても、本体ごと落ちないように） */
function 流す(読み, res) {
  読み.on("error", () => { try { res.destroy(); } catch {} });
  res.on("close", () => { try { 読み.destroy(); } catch {} });
  読み.pipe(res);
}

export const 外の口サーバー = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, "http://127.0.0.1");
    const p = u.pathname;

    if (req.method === "POST" && p === "/line/webhook") {
      const s = await LINEを読む();
      const 生 = await 生で読む(req);
      if (!s.入 || !s.シークレット) return 返す(res, 503, { ok: false });
      if (!ln.署名が合うか(生, req.headers["x-line-signature"], s.シークレット)) return 返す(res, 401, { ok: false });
      返す(res, 200, { ok: true });                 // LINE には先に返事をして、仕事は裏で進めます
      LINEの頼みを受ける(生).catch(() => {});
      return;
    }

    // できた物の受け取り（一回きりの札。作業場の中のファイルだけ）
    if (req.method === "GET" && p.startsWith("/line/file/")) {
      const 道 = 配り棚.引く(decodeURIComponent(p.slice("/line/file/".length)));
      const 台 = await 台帳を読む();
      if (!道 || !fs.existsSync(道)) return 返す(res, 404, { ok: false, why: "ありません" });
      if (!台.作業場たち.some(x => path.resolve(道).startsWith(path.resolve(x.道)))) return 返す(res, 403, { ok: false, why: "だめです" });
      const 種 = 種類の表[path.extname(道).toLowerCase()] || "application/octet-stream";
      res.writeHead(200, {
        "Content-Type": 種, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(path.basename(道))}`,
      });
      流す(fs.createReadStream(道), res);
      return;
    }

    // インスタに渡す動画（一回きりの札。スタジオが作った mp4 だけ）
    if (req.method === "GET" && p.startsWith("/insta/video/")) {
      const 道 = 動画棚.引く(decodeURIComponent(p.slice("/insta/video/".length)));
      if (!道 || !fs.existsSync(道) || path.extname(道).toLowerCase() !== ".mp4") return 返す(res, 404, { ok: false });
      const 大きさ = fs.statSync(道).size;
      const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
      if (m && (m[1] || m[2])) {
        const 範 = ln.範囲を決める(req.headers.range, 大きさ);
        // おかしな Range（終わりが始まりより前・ファイルの外）は、素直に断ります
        if (!範) {
          res.writeHead(416, { "Content-Range": `bytes */${大きさ}` });
          return res.end();
        }
        const { a, b } = 範;
        res.writeHead(206, { "Content-Type": "video/mp4", "Content-Length": b - a + 1, "Content-Range": `bytes ${a}-${b}/${大きさ}`, "Accept-Ranges": "bytes" });
        return 流す(fs.createReadStream(道, { start: a, end: b }), res);
      }
      res.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": 大きさ, "Accept-Ranges": "bytes" });
      流す(fs.createReadStream(道), res);
      return;
    }

    返す(res, 404, { ok: false });
  } catch { try { 返す(res, 400, { ok: false }); } catch {} }
});

let 外の口が立っている = false;
export function 外の口を立てる() {
  if (外の口が立っている) return Promise.resolve({ ok: true });
  return new Promise(決まり => {
    外の口サーバー.once("error", e => 決まり({ ok: false, why: `外の口を立てられませんでした（${e.message}）` }));
    外の口サーバー.listen(LINEの番号, "127.0.0.1", () => { 外の口が立っている = true; 決まり({ ok: true }); });
  });
}
export function 外の口を畳む() {
  if (!外の口が立っている) return;
  外の口が立っている = false;
  try { 外の口サーバー.close(); } catch {}
}

/** cloudflared でトンネルを掘り、外から来られる URL を取る（入っていなければ、そう返します） */
export function トンネルを掘る({ 待つ = 25000 } = {}) {
  if (トンネルの子) return Promise.resolve({ ok: false, why: "もう掘ってあります" });
  return new Promise(決まり => {
    let 子;
    try {
      const 道 = ln.cloudflaredの在りか({ env: process.env, ある: f => { try { return fs.existsSync(f); } catch { return false; } }, 区切り: path.sep });
      子 = spawn(道, ["tunnel", "--url", `http://127.0.0.1:${LINEの番号}`, "--no-autoupdate"], { windowsHide: true });
    } catch { return 決まり({ ok: false, why: "cloudflared が入っていません" }); }
    let 決まった = false;
    const 終い = r => { if (!決まった) { 決まった = true; 決まり(r); } };
    const 見る = x => { const url = ln.外の口をみつける(String(x)); if (url) { トンネルの子 = 子; 終い({ ok: true, 入口: url }); } };
    子.stdout?.on("data", 見る);
    子.stderr?.on("data", 見る);
    子.on("error", () => 終い({ ok: false, why: "cloudflared が入っていません。セットアップ.cmd をもう一度開くと入れられます" }));
    子.on("exit", () => { if (トンネルの子 === 子) トンネルの子 = null; 終い({ ok: false, why: "cloudflared が終わってしまいました" }); });
    setTimeout(() => { if (!決まった) { try { 子.kill(); } catch {} 終い({ ok: false, why: "外の口の URL が取れませんでした" }); } }, 待つ);
  });
}
export function トンネルを埋める() {
  try { トンネルの子?.kill(); } catch {}
  トンネルの子 = null;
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

    // 覚えの棚（いまの作業場の LUNA フォルダ）
    if (req.method === "GET" && p === "/api/棚") {
      const 台 = await 台帳を読む();
      const 作業場 = u.searchParams.get("作業場") || 台.いまの作業場;
      if (!作業場) return 返す(res, 200, { ok: true, ある: false, おぼえ: "", できること: [], 道具: [] });
      if (!台.作業場たち.some(x => path.resolve(x.道) === path.resolve(作業場))) {
        return 返す(res, 400, { ok: false, why: "その作業場は一覧にありません" });
      }
      const 棚 = ob.棚を読む(作業場);
      return 返す(res, 200, {
        ok: true, ある: 棚.ある, 作業場,
        おぼえ: String(棚.おぼえ || "").slice(0, 20000),
        おぼえの道: 棚.道?.おぼえ || "",
        できること: 棚.できること.map(x => ({ id: x.id, 名: x.名, いつ: x.いつ, 道: x.道 })),
        道具: 棚.道具,
      });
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
      // 道の書き方（/ と \）が違っても同じフォルダとして選べるように、本当の道に直してから当てます
      if (b.する === "選ぶ") {
        const r = await 台帳を書く(台 => {
          const 当 = dc.作業場を選ぶ(台, 道);
          return 当.ok ? 当 : dc.作業場を選ぶ(台, path.resolve(道));
        });
        return 返す(res, r.ok ? 200 : 400, r.ok ? { ok: true } : { ok: false, why: r.why });
      }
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
      // 動画を作ってほしい頼みは、すぐには作らず「型と、使う子」を選んでもらいます
      if (st.動画の頼みか(b.text) && (await スタジオの設定()).入 && !b.そのまま) {
        const 支 = await 動画の支度();
        if (支.ok) return 返す(res, 200, { ok: true, 支度: { ...支, 頼み: b.text, 見本: st.見本のリンク(b.text) } });
        return 返す(res, 400, 支);
      }
      const r = await 仕事を積む({ 会話id: b.id, 頼み: b.text });
      return 返す(res, r.ok ? 200 : 400, r);
    }

    // ── どうぶつ動画スタジオ ──
    if (req.method === "GET" && p === "/api/スタジオ") {
      const 設定 = await スタジオの設定();
      const 様 = 設定.入 ? await st.道具(設定.口).様子() : { 立っている: false, why: "つなぎを切ってあります" };
      return 返す(res, 200, {
        ok: true, 口: 設定.口, 入: !!設定.入, ...様,
        作っている: [...動画たち].map(([id, x]) => ({ id, 題: x.題, 進み: x.進み || "はじめています…" })),
      });
    }
    if (req.method === "POST" && p === "/api/スタジオ") {
      const b = await 中身を読む(req);
      if (b.する === "しまう") {
        const 直し = {};
        if (typeof b.口 === "string" && b.口.trim()) 直し.口 = b.口.trim().replace(/\/+$/, "");
        if (typeof b.入 === "boolean") 直し.入 = b.入;
        const s = await スタジオの設定を書く(() => 直し);
        const 様 = s.入 ? await st.道具(s.口).様子() : { 立っている: false, why: "つなぎを切ってあります" };
        return 返す(res, 200, { ok: true, 口: s.口, 入: !!s.入, ...様 });
      }
      return 返す(res, 400, { ok: false, why: "何をするか分かりません" });
    }

    // ── インスタ ──
    if (req.method === "GET" && p === "/api/インスタ") {
      const s = await インスタの設定();
      const 様 = s.入 && s.鍵 && s.アカウント ? await ig.道具({ 鍵: s.鍵, アカウント: s.アカウント }).様子()
        : { 立っている: false, why: s.入 ? "鍵とアカウントIDを入れてください" : "つなぎを切ってあります" };
      return 返す(res, 200, { ok: true, 入: !!s.入, アカウント: s.アカウント, 鍵あり: !!s.鍵, ひな形: s.ひな形, ハッシュタグ: s.ハッシュタグ, ...様 });
    }
    if (req.method === "POST" && p === "/api/インスタ") {
      const b = await 中身を読む(req);
      if (b.する === "しまう") {
        const 直し = {};
        if (typeof b.鍵 === "string" && b.鍵.trim()) 直し.鍵 = b.鍵.trim();
        if (typeof b.アカウント === "string") 直し.アカウント = b.アカウント.trim();
        if (typeof b.入 === "boolean") 直し.入 = b.入;
        if (typeof b.ひな形 === "string") 直し.ひな形 = b.ひな形.slice(0, 1000);
        if (typeof b.ハッシュタグ === "string") 直し.ハッシュタグ = b.ハッシュタグ.slice(0, 500);
        const s = await インスタの設定を書く(() => 直し);
        const 様 = s.入 && s.鍵 && s.アカウント ? await ig.道具({ 鍵: s.鍵, アカウント: s.アカウント }).様子()
          : { 立っている: false, why: s.入 ? "鍵とアカウントIDを入れてください" : "つなぎを切ってあります" };
        return 返す(res, 200, { ok: true, 入: !!s.入, アカウント: s.アカウント, 鍵あり: !!s.鍵, ひな形: s.ひな形, ハッシュタグ: s.ハッシュタグ, ...様 });
      }
      if (b.する === "まとめ") return 返す(res, 200, await インスタのまとめ());
      if (b.する === "投稿") {
        const 作品id = String(b.作品id || ""), 会話id = String(b.会話id || "");
        // 先に印を外します。同じ札を二度押しても、二度は出ません
        const 外せた = await 問いを閉じる(会話id, `[[きく:投稿:${作品id}]]`, "（インスタに出しています…）");
        if (!外せた.ok && 外せた.why === "もう答えました") return 返す(res, 400, { ok: false, why: "その動画は、もう答えが済んでいます" });
        const r = await インスタに出す(作品id, { 説明: String(b.説明 || "") });
        await 問いを閉じる(会話id, "（インスタに出しています…）",
          r.ok ? "（インスタに出しました）" : `（インスタに出せませんでした：${r.why || ""}）`);
        if (r.ok) await 台帳を書く(台 => dc.言葉を足す(台, 会話id, { から: "AI", text: "インスタに出しました。数字がたまったら、見てもらえた数をお知らせします。" }));
        return 返す(res, r.ok ? 200 : 400, r);
      }
      if (b.する === "出さない") {
        await 問いを閉じる(String(b.会話id || ""), `[[きく:投稿:${String(b.作品id || "")}]]`, "（出さないことにしました）");
        return 返す(res, 200, { ok: true });
      }
      return 返す(res, 400, { ok: false, why: "何をするか分かりません" });
    }

    // ── LUNA の方からの提案（朝のまとめと、今日の案） ──
    if (req.method === "GET" && p === "/api/提案") {
      const s = await 提案の設定();
      return 返す(res, 200, { ok: true, 入: !!s.入, 時: s.時, 出した日: s.出した日 });
    }
    if (req.method === "POST" && p === "/api/提案") {
      const b = await 中身を読む(req);
      if (b.する === "しまう") {
        const 直し = {};
        if (typeof b.入 === "boolean") 直し.入 = b.入;
        if (typeof b.時 === "string" && /^\d{1,2}:\d{2}$/.test(b.時.trim())) 直し.時 = b.時.trim();
        const s = await 提案の設定を書く(() => 直し);
        return 返す(res, 200, { ok: true, 入: !!s.入, 時: s.時, 出した日: s.出した日 });
      }
      if (b.する === "いま出す") return 返す(res, 200, await 朝のまとめを出す({ 会話id: String(b.会話id || "") }));
      if (b.する === "作る") {
        const 案id = String(b.案id || ""), 会話id = String(b.会話id || "");
        const 外せた = await 問いを閉じる(会話id, `[[きく:作る:${案id}]]`, "（この案で作りはじめました）");
        if (!外せた.ok && 外せた.why === "もう答えました") return 返す(res, 400, { ok: false, why: "その案は、もう答えが済んでいます" });
        const r = await 案で作る(案id, 会話id);
        if (!r.ok) await 問いを閉じる(会話id, "（この案で作りはじめました）", `（作れませんでした：${r.why || ""}）`);
        return 返す(res, r.ok ? 200 : 400, r);
      }
      if (b.する === "作らない") {
        await 問いを閉じる(String(b.会話id || ""), `[[きく:作る:${String(b.案id || "")}]]`, "（ほかの案にします）");
        return 返す(res, 200, { ok: true });
      }
      return 返す(res, 400, { ok: false, why: "何をするか分かりません" });
    }

    // これまでに作った動画（LUNA の中で見ます）
    if (req.method === "GET" && p === "/api/スタジオの作品たち") {
      const 設定 = await スタジオの設定();
      if (!設定.入) return 返す(res, 400, { ok: false, why: "スタジオへのつなぎが切ってあります" });
      try {
        const 一覧 = await st.道具(設定.口).作品たち();
        return 返す(res, 200, {
          ok: true,
          作品たち: (一覧 || []).slice(0, 24).map(x => ({
            id: x.id, 題: x.title || x.idea || x.id, 様: x.error ? "つまずきました" : x.done ? "できあがり" : x.running ? "作っています" : (x.stage || ""),
            絵: x.thumb ? `/files/${x.id}/${x.thumb}` : "",
            動画: x.final ? `/files/${x.id}/final.mp4` : "",
          })),
        });
      } catch (e) { return 返す(res, 502, { ok: false, why: `スタジオから取れませんでした：${e?.message || e}` }); }
    }

    // 動画のしたく（型と、使う子たち）
    if (req.method === "GET" && p === "/api/動画の支度") {
      const r = await 動画の支度();
      return 返す(res, r.ok ? 200 : 400, r);
    }

    // 型と子を選んだあと、ほんとうに作り始める
    if (req.method === "POST" && p === "/api/動画をはじめる") {
      const b = await 中身を読む(req);
      if (!Codexが入っているか()) return 返す(res, 400, { ok: false, why: cx.入っていない知らせ });
      const v = await 動画を頼む({
        会話id: b.id, text: String(b.text || ""),
        型: String(b.型 || ""), 子たち: Array.isArray(b.子たち) ? b.子たち : null,
        見本: String(b.見本 || ""),
      });
      return 返す(res, v.ok ? 200 : 400, v);
    }

    // スタジオのファイル（動画・絵）を、LUNA の中で見せるための中継
    if (req.method === "GET" && p === "/api/スタジオの物") {
      const 道 = u.searchParams.get("道") || "";
      if (!st.物の道か(道)) return 返す(res, 400, { ok: false, why: "その道は見られません" });
      const 設定 = await スタジオの設定();
      try {
        const 見出し = {};
        if (req.headers.range) 見出し.Range = req.headers.range;
        // 画面が見るのをやめたら（早送り・閉じる）、スタジオからの取り込みも止めます
        const 切る = new AbortController();
        res.on("close", () => { try { 切る.abort(); } catch {} });
        const r = await st.道具(設定.口).物(道, 見出し, 切る.signal);
        const 頭 = {
          "Content-Type": r.headers.get("content-type") || "application/octet-stream",
          "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
          "Accept-Ranges": r.headers.get("accept-ranges") || "bytes",
        };
        for (const k of ["content-length", "content-range"]) if (r.headers.get(k)) 頭[k === "content-length" ? "Content-Length" : "Content-Range"] = r.headers.get(k);
        res.writeHead(r.status, 頭);
        if (!r.body) return res.end();
        const { Readable, pipeline } = await import("node:stream");
        pipeline(Readable.fromWeb(r.body), res, () => {});   // 途中で切れても、画面の裏ごと落ちないように
      } catch (e) { 返す(res, 502, { ok: false, why: `スタジオから取れませんでした：${e?.message || e}` }); }
      return;
    }

    // 新しい「うちの子」を、写真つきで登録する（この子たちを使ってください）
    if (req.method === "POST" && p === "/api/スタジオの子") {
      const b = await 大きい中身を読む(req);
      const 設定 = await スタジオの設定();
      if (!設定.入) return 返す(res, 400, { ok: false, why: "スタジオへのつなぎが切ってあります" });
      const d = st.道具(設定.口);
      try {
        const 子 = await d.子を足す({ id: b.id || undefined, name: String(b.名前 || "").slice(0, 40), kind: String(b.種類 || "").slice(0, 40) });
        const id = 子?.id;
        if (!id) return 返す(res, 502, { ok: false, why: "スタジオが子を登録できませんでした" });
        for (const 文 of (Array.isArray(b.写真たち) ? b.写真たち : []).slice(0, 3)) {
          const 絵 = st.絵をほどく(文);
          if (絵) await d.子に写真(id, 絵.種類, 絵.中);
        }
        d.子の見た目(id).catch(() => {});    // 見た目の書き起こしは、裏でゆっくり
        return 返す(res, 200, { ok: true, id });
      } catch (e) { return 返す(res, 502, { ok: false, why: `登録できませんでした：${e?.message || e}` }); }
    }

    if (req.method === "GET" && p === "/api/仕事") {
      const id = u.searchParams.get("id") || "";
      const s = 仕事たち.get(id);
      if (!s) return 返す(res, 404, { ok: false, why: "その仕事は見つかりません" });
      return 返す(res, 200, {
        ok: true, 様子: s.様子, 答え: s.答え, 済: s.済, しくじり: s.しくじり, 使った: s.使った,
        待ち: !!s.待ち, 並び: s.待ち ? 列.indexOf(id) + 1 : 0, 列の数: 列.length,
      });
    }

    // いま抱えている仕事の一覧（画面の、浮かぶ板に出します）
    if (req.method === "GET" && p === "/api/仕事たち") {
      const 今 = Date.now();
      const 出 = [...仕事たち.entries()]
        .filter(([, s]) => !s.済 || 今 - (s.終い || s.始め || s.積んだ || 0) < 90_000)
        .slice(-6)
        .map(([id, s]) => ({
          id, 会話id: s.会話id, 元: s.元,
          頼み: String(s.頼み || "").slice(0, 160),
          様: s.しくじり ? "しくじり" : s.済 ? "済" : s.待ち ? "待ち" : "動いている",
          一手: (s.様子[s.様子.length - 1]?.文 || "").slice(0, 120),
          手数: s.様子.length,
          秒: Math.max(0, Math.floor((((s.済 && s.終い) || 今) - (s.始め || s.積んだ || 今)) / 1000)),
          並び: s.待ち ? 列.indexOf(id) + 1 : 0,
          成果の数: (s.成果 || []).length,
        }));
      // スタジオで作っている動画も、同じ板に並べます（1〜2時間かかるので、ずっと浮かびます）
      const 動 = [...動画たち].map(([id, x]) => ({
        id: `v${id}`, 会話id: x.会話id, 元: "動画", 頼み: x.題名 ? `${x.題名}（${x.題}）` : x.題, 様: "動いている",
        一手: x.進み || "はじめています…", 手数: 0, 秒: Math.max(0, Math.floor((今 - (x.始め || 今)) / 1000)), 並び: 0, 成果の数: 0,
        物: x.絵 || null,
      }));
      return 返す(res, 200, { ok: true, 仕事たち: [...出, ...動], 列の数: 列.length, 動いている: !!走っている });
    }

    if (req.method === "POST" && p === "/api/やめる") {
      const b = await 中身を読む(req);
      const id = String(b.id ?? "");
      const s = 仕事たち.get(id);
      if (!s || s.済) return 返す(res, 200, { ok: true });
      const i = 列.indexOf(id);
      if (i >= 0) 列.splice(i, 1);                       // まだ順番待ちなら、列から外すだけ
      try { s.子?.kill(); } catch {}
      s.済 = true; s.待ち = false;
      s.しくじり = s.しくじり || (i >= 0 ? "順番待ちをやめました" : "途中でやめました");
      終わりを書く(s);
      if (走っている === id) { 走っている = ""; 列を回す(); }
      return 返す(res, 200, { ok: true });
    }

    // ── 予約（決まった時間に、ひとりで動く） ──
    if (req.method === "GET" && p === "/api/予約") {
      const 台 = await 台帳を読む();
      const 今 = new Date();
      return 返す(res, 200, {
        ok: true,
        予約たち: 台.予約たち.map(y => ({
          ...y, 言い方: yk.読みやすく(y.いつ),
          次: y.入 ? (yk.次の時刻(y.いつ, 今)?.toISOString() || "") : "",
        })),
        列の数: 列.length, 動いている: !!走っている,
      });
    }
    if (req.method === "POST" && p === "/api/予約") {
      const b = await 中身を読む(req);
      if (b.する === "置く") {
        const r = await 台帳を書く(台 => dc.予約を置く(台, b.予約 || {}));
        return 返す(res, r.ok ? 200 : 400, r.ok ? { ok: true, 予約: r.予約 } : { ok: false, why: r.why });
      }
      if (b.する === "消す") { await 台帳を書く(台 => dc.予約を消す(台, b.id)); return 返す(res, 200, { ok: true }); }
      if (b.する === "切り替え") {
        const r = await 台帳を書く(台 => dc.予約を切り替える(台, b.id, b.入));
        return 返す(res, r.ok ? 200 : 400, r.ok ? { ok: true, 予約: r.予約 } : { ok: false, why: r.why });
      }
      if (b.する === "いますぐ") {
        const 台 = await 台帳を読む();
        const y = 台.予約たち.find(x => x.id === String(b.id ?? ""));
        if (!y) return 返す(res, 400, { ok: false, why: "その予約は見つかりません" });
        const r = await 予約を流す(y);
        return 返す(res, r.ok ? 200 : 400, r);
      }
      return 返す(res, 400, { ok: false, why: "何をするか分かりません" });
    }

    // ── 公式LINE（スマホから頼んで、返事とできた物を受け取る） ──
    if (req.method === "GET" && p === "/api/LINE") {
      const s = await LINEを読む();
      return 返す(res, 200, { ok: true, ...LINEの様子(s), 立っている: 外の口が立っている, トンネル: !!トンネルの子 });
    }
    if (req.method === "POST" && p === "/api/LINE") {
      const b = await 中身を読む(req);

      if (b.する === "しまう") {
        const 直し = {};
        if (typeof b.シークレット === "string") 直し.シークレット = b.シークレット.trim();
        if (typeof b.鍵 === "string") 直し.鍵 = b.鍵.trim();
        if (typeof b.作業場 === "string") 直し.作業場 = b.作業場.trim();
        if (typeof b.入口 === "string") 直し.入口 = b.入口.trim().replace(/\/+$/, "");
        if (Array.isArray(b.許す人たち)) 直し.許す人たち = b.許す人たち.map(x => String(x).trim()).filter(Boolean).slice(0, 20);
        const s = await LINEを書く(() => 直し);
        return 返す(res, 200, { ok: true, ...LINEの様子(s) });
      }

      if (b.する === "つなぐ") {
        let s = await LINEを読む();
        if (!s.シークレット || !s.鍵) return 返す(res, 400, { ok: false, why: "チャネルシークレットとアクセストークンを先に入れてください" });
        const 立 = await 外の口を立てる();
        if (!立.ok) return 返す(res, 400, 立);
        let 入口 = s.入口;
        if (b.トンネル !== false) {
          const t = await トンネルを掘る();
          if (!t.ok && !入口) { 外の口を畳む(); return 返す(res, 400, t); }
          if (t.ok) 入口 = t.入口;
        }
        s = await LINEを書く(() => ({ 入: true, 入口 }));
        return 返す(res, 200, { ok: true, ...LINEの様子(s), 待ち受け: `${入口}/line/webhook`, 立っている: true, トンネル: !!トンネルの子 });
      }

      if (b.する === "止める") {
        トンネルを埋める();
        外の口を畳む();
        const s = await LINEを書く(() => ({ 入: false }));
        return 返す(res, 200, { ok: true, ...LINEの様子(s), 立っている: false, トンネル: false });
      }

      if (b.する === "ためす") {
        const s = await LINEを読む();
        const 宛 = String(b.宛 || (s.許す人たち || [])[0] || "");
        if (!s.鍵) return 返す(res, 400, { ok: false, why: "アクセストークンが入っていません" });
        if (!宛) return 返す(res, 400, { ok: false, why: "送る先がまだ分かりません。公式LINE から一度、何か送ってください" });
        const r = await ln.吹き出しを送る({ 鍵: s.鍵, 宛, 吹き出し: [{ type: "text", text: "LUNA です。つながりました。" }] });
        return 返す(res, r.ok ? 200 : 400, r);
      }

      return 返す(res, 400, { ok: false, why: "何をするか分かりません" });
    }

    返す(res, 404, { ok: false, why: "その道はありません" });
  } catch (e) {
    返す(res, 400, { ok: false, why: e.message || "つまずきました" });
  }
});

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  サーバー.listen(番号, "127.0.0.1", async () => {
    見張りを始める();
    動画の見張りを始める();
    提案の見張りを始める();
    // 前に LINE をつないであったら、外の口だけ立て直します
    //（外から来る URL は立ち上げ直すたびに変わるので、画面の「つなぐ」で取り直してください）
    try { if ((await LINEを読む()).入) await 外の口を立てる(); } catch {}
    const 版 = Codexが入っているか();
    console.log(`LUNA ― 会話で仕事をする\n  画面： http://127.0.0.1:${番号}\n  Codex：${版 || "まだ入っていません"}\n  止めるときは Ctrl+C`);
  });
}
