// LINE ― 公式LINEから LUNA に頼み、返事とできた物を受け取る
//
//   仕組み
//     1. スマホの公式LINEに文字を送る
//     2. LINE のサーバーが、外の口（トンネル）を通って このPCの LUNA をたたく
//     3. LUNA がすぐ「わかりました」と返し、裏で Codex が手を動かす
//     4. できたら、答えと「できた物」を LINE に押し出す（push）
//
//   守り
//     ・LINE から来た知らせは、チャネルシークレットの署名が合うものだけ受ける
//     ・話しかけてよい人（ユーザーID）を決めておける。決めていない間は、初めの一人だけを覚える
//     ・できた物は、一回きりの札が付いた URL でしか取れない（30分で切れる）
//     ・鍵は data/line.json（このパソコンの中だけ。置き場には出ません）
import crypto from "node:crypto";

export const 送り口 = "https://api.line.me/v2/bot/message";
export const 札のいのち = 30 * 60 * 1000;      // できた物の URL が生きている長さ
export const 字の上限 = 4800;                  // LINE の吹き出しは5000字まで
export const 吹き出しの上限 = 5;               // 一度に送れる吹き出しの数

/** LINE から来た知らせが本物か（チャネルシークレットで署名を確かめる） */
export function 署名が合うか(本文, 署名, シークレット) {
  if (!シークレット || !署名) return false;
  const 正 = crypto.createHmac("sha256", String(シークレット)).update(本文).digest();
  let 来;
  try { 来 = Buffer.from(String(署名), "base64"); } catch { return false; }
  return 来.length === 正.length && crypto.timingSafeEqual(来, 正);
}

/** 知らせの中から、文字の頼みだけを取り出す（スタンプや画像は今は受けません） */
export function 頼みを取り出す(本体) {
  const 出 = [];
  for (const e of (本体?.events || [])) {
    if (e?.type !== "message" || e?.message?.type !== "text") continue;
    const text = String(e.message.text || "").trim();
    if (!text) continue;
    出.push({
      text,
      誰: String(e.source?.userId || ""),
      返しの札: String(e.replyToken || ""),
      どこ: e.source?.type === "user" ? "ひとり" : "みんな",
      宛: String(e.source?.groupId || e.source?.roomId || e.source?.userId || ""),
    });
  }
  return 出;
}

/** 話しかけてよい人か（許す人を決めていなければ、誰でも通します） */
export function 通してよいか(許す人たち, 誰) {
  const 並び = (許す人たち || []).filter(Boolean);
  return 並び.length === 0 || 並び.includes(誰);
}

const 絵の形 = new Set([".png", ".jpg", ".jpeg"]);
const 下の名 = 道 => String(道 || "").split(/[\\/]/).pop() || "";
const 拡張子 = 道 => { const n = 下の名(道); const i = n.lastIndexOf("."); return i < 0 ? "" : n.slice(i).toLowerCase(); };

/** 長い答えは、LINE の吹き出しに入る長さで切る */
export function 字を切る(text, 上限 = 字の上限) {
  const s = String(text || "").trim() || "（答えはありませんでした）";
  return s.length <= 上限 ? s : s.slice(0, 上限 - 20) + "\n…（続きは画面で）";
}

/**
 * 答えと、できた物を LINE の吹き出しに組む。
 * LINE は PDF や Excel をそのまま送れないので、絵は絵として、ほかは取り出す URL を文字で送ります。
 */
export function 返事を組む({ 答え = "", 成果 = [], 入口 = "", 札を配る = () => "" } = {}) {
  const 吹き出し = [{ type: "text", text: 字を切る(答え) }];
  const 物たち = (成果 || []).slice(0, 4);
  if (!物たち.length || !入口) return 吹き出し;

  const 行 = [];
  for (const f of 物たち) {
    const 札 = 札を配る(f.道);
    if (!札) continue;
    const url = `${String(入口).replace(/\/+$/, "")}/line/file/${札}`;
    if (絵の形.has(拡張子(f.道)) && 吹き出し.length < 吹き出しの上限 - 1) {
      吹き出し.push({ type: "image", originalContentUrl: url, previewImageUrl: url });
    } else {
      行.push(`・${f.名 || 下の名(f.道)}\n${url}`);
    }
  }
  if (行.length && 吹き出し.length < 吹き出しの上限) {
    吹き出し.push({ type: "text", text: 字を切る(`できた物（30分だけ開けます）\n${行.join("\n")}`) });
  }
  return 吹き出し.slice(0, 吹き出しの上限);
}

/** 一回きりの札を作る */
export const 札を作る = () => crypto.randomBytes(18).toString("base64url");

/** LINE へ送る（返しの札があるうちは reply、無ければ push） */
export async function 吹き出しを送る({ 鍵, 宛, 返しの札 = "", 吹き出し, とる = fetch }) {
  if (!鍵) return { ok: false, why: "チャネルアクセストークンが入っていません" };
  const 先 = 返しの札 ? `${送り口}/reply` : `${送り口}/push`;
  const 中身 = 返しの札 ? { replyToken: 返しの札, messages: 吹き出し } : { to: 宛, messages: 吹き出し };
  try {
    const r = await とる(先, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${鍵}` },
      body: JSON.stringify(中身),
    });
    if (!r.ok) {
      let 訳 = "";
      try { 訳 = (await r.text()).slice(0, 300); } catch {}
      return { ok: false, why: `LINE が受け取りませんでした（${r.status}）${訳 ? "：" + 訳 : ""}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, why: `LINE へ送れませんでした（${e?.message || e}）` };
  }
}

/** cloudflared が出した外の口の URL を、立ち上がりの文字から拾う */
export function 外の口をみつける(文) {
  const m = String(文 || "").match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
  return m ? m[0] : "";
}

/** できた物を配る札の棚（期限が来た札は、ひとりでに消えます） */
export function 棚を作る(いま = () => Date.now()) {
  const 中 = new Map();
  const 掃く = () => { const t = いま(); for (const [k, v] of 中) if (v.まで < t) 中.delete(k); };
  return {
    配る(道) {
      掃く();
      if (!道) return "";
      const 札 = 札を作る();
      中.set(札, { 道, まで: いま() + 札のいのち });
      return 札;
    },
    引く(札) {
      掃く();
      return 中.get(String(札 || ""))?.道 || "";
    },
    get 数() { 掃く(); return 中.size; },
  };
}

/**
 * cloudflared（外から来られる道を作る道具）の在りかを探します。
 *   PATH に無くても、よくある置き場と、LUNA が自分で落とした物を見ます。
 *   見つからなければ "cloudflared" を返します（PATH に任せます）。
 */
export function cloudflaredの在りか({ env = {}, ある = () => false, 区切り = "\\" } = {}) {
  const つなぐ = (根, ...a) => (根 ? [根, ...a].join(区切り) : "");
  const 候補 = [
    つなぐ(env.LOCALAPPDATA, "LUNA", "cloudflared.exe"),              // LUNA が自分で落とした物
    つなぐ(env.LOCALAPPDATA, "Microsoft", "WinGet", "Links", "cloudflared.exe"),
    つなぐ(env["ProgramFiles(x86)"], "cloudflared", "cloudflared.exe"),
    つなぐ(env.ProgramFiles, "cloudflared", "cloudflared.exe"),
    つなぐ(env.USERPROFILE, "cloudflared", "cloudflared.exe"),
  ].filter(Boolean);
  for (const p of 候補) if (ある(p)) return p;
  return "cloudflared";
}

/**
 * Range の見出し（bytes=100-200 など）から、読む始めと終わりを決めます。
 *   おかしな指しかた（終わりが始まりより前・ファイルの外・数でない）は null を返します。
 *   null のときは 416 で断ってください（そのまま読もうとすると、本体が落ちます）。
 */
export function 範囲を決める(見出し, 大きさ) {
  const 全 = Number(大きさ);
  if (!Number.isFinite(全) || 全 <= 0) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(見出し || "").trim());
  if (!m || (!m[1] && !m[2])) return null;
  let a, b;
  if (m[1]) {
    a = Number(m[1]);
    b = m[2] ? Number(m[2]) : 全 - 1;
  } else {
    // bytes=-500 … 後ろから 500 バイト
    const 後ろ = Number(m[2]);
    if (後ろ <= 0) return null;
    a = Math.max(0, 全 - 後ろ);
    b = 全 - 1;
  }
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  b = Math.min(b, 全 - 1);
  if (a > b || a < 0 || a >= 全) return null;
  return { a, b };
}
