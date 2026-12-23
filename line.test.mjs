// LINE のつなぎの確かめ（外へはつなぎません。送りはにせの fetch で確かめます）
import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import * as ln from "./line.mjs";

const 印をつける = (本文, 秘) => crypto.createHmac("sha256", 秘).update(本文).digest("base64");

test("本物の署名だけ通す", () => {
  const 本文 = JSON.stringify({ events: [] });
  assert.equal(ln.署名が合うか(本文, 印をつける(本文, "ひみつ"), "ひみつ"), true);
  assert.equal(ln.署名が合うか(本文, 印をつける(本文, "ちがう"), "ひみつ"), false);
  assert.equal(ln.署名が合うか(本文, 印をつける(本文 + "x", "ひみつ"), "ひみつ"), false);
});

test("署名やシークレットが無いときは通さない", () => {
  assert.equal(ln.署名が合うか("{}", "", "ひみつ"), false);
  assert.equal(ln.署名が合うか("{}", "abc", ""), false);
  assert.equal(ln.署名が合うか("{}", "これは base64 ではない###", "ひみつ"), false);
});

test("文字の頼みだけを取り出す", () => {
  const 本体 = {
    events: [
      { type: "message", message: { type: "text", text: " 見積書を作って " }, source: { type: "user", userId: "U1" }, replyToken: "R1" },
      { type: "message", message: { type: "sticker" }, source: { type: "user", userId: "U1" } },
      { type: "follow", source: { type: "user", userId: "U2" } },
      { type: "message", message: { type: "text", text: "   " }, source: { type: "user", userId: "U1" } },
    ],
  };
  const 出 = ln.頼みを取り出す(本体);
  assert.equal(出.length, 1);
  assert.deepEqual(出[0], { text: "見積書を作って", 誰: "U1", 返しの札: "R1", どこ: "ひとり", 宛: "U1" });
});

test("出来事が無くてもつまずかない", () => {
  assert.deepEqual(ln.頼みを取り出す(null), []);
  assert.deepEqual(ln.頼みを取り出す({}), []);
});

test("許す人を決めていなければ誰でも、決めていればその人だけ", () => {
  assert.equal(ln.通してよいか([], "U1"), true);
  assert.equal(ln.通してよいか(["U1"], "U1"), true);
  assert.equal(ln.通してよいか(["U1"], "U9"), false);
});

test("長い答えは切って、終わりに続きの断りを足す", () => {
  const 長 = "あ".repeat(6000);
  const 出 = ln.字を切る(長);
  assert.ok(出.length <= ln.字の上限);
  assert.ok(出.endsWith("（続きは画面で）"));
  assert.equal(ln.字を切る("  "), "（答えはありませんでした）");
});

test("絵は絵の吹き出し、ほかは取り出す URL の文字で返す", () => {
  const 吹 = ln.返事を組む({
    答え: "できました",
    成果: [
      { 道: "C:/shigoto/zu.png", 名: "zu.png" },
      { 道: "C:/shigoto/mitsumori.pdf", 名: "mitsumori.pdf" },
    ],
    入口: "https://abc.trycloudflare.com/",
    札を配る: 道 => (道.endsWith(".png") ? "ふだ1" : "ふだ2"),
  });
  assert.equal(吹[0].text, "できました");
  assert.equal(吹[1].type, "image");
  assert.equal(吹[1].originalContentUrl, "https://abc.trycloudflare.com/line/file/ふだ1");
  assert.ok(吹[2].text.includes("https://abc.trycloudflare.com/line/file/ふだ2"));
  assert.ok(吹.length <= ln.吹き出しの上限);
});

test("外の口が無いときは、答えだけを返す", () => {
  const 吹 = ln.返事を組む({ 答え: "できました", 成果: [{ 道: "C:/a/b.pdf", 名: "b.pdf" }], 入口: "" });
  assert.equal(吹.length, 1);
});

test("できた物の札は一回ごとに違い、期限が来ると引けない", () => {
  let 今 = 1000;
  const 棚 = ln.棚を作る(() => 今);
  const 札1 = 棚.配る("C:/a/b.pdf");
  const 札2 = 棚.配る("C:/a/b.pdf");
  assert.notEqual(札1, 札2);
  assert.equal(棚.引く(札1), "C:/a/b.pdf");
  assert.equal(棚.引く("でたらめ"), "");
  今 += ln.札のいのち + 1;
  assert.equal(棚.引く(札1), "");
  assert.equal(棚.数, 0);
});

test("cloudflared の文字から外の口の URL を拾う", () => {
  const 文 = "INF |  https://cool-moon-1234.trycloudflare.com  |";
  assert.equal(ln.外の口をみつける(文), "https://cool-moon-1234.trycloudflare.com");
  assert.equal(ln.外の口をみつける("まだ何も"), "");
});

test("返しの札があれば reply、無ければ push へ送る", async () => {
  const 跡 = [];
  const にせ = async (先, 形) => { 跡.push({ 先, 中身: JSON.parse(形.body), 鍵: 形.headers.Authorization }); return { ok: true }; };
  await ln.吹き出しを送る({ 鍵: "かぎ", 宛: "U1", 返しの札: "R1", 吹き出し: [{ type: "text", text: "はい" }], とる: にせ });
  await ln.吹き出しを送る({ 鍵: "かぎ", 宛: "U1", 吹き出し: [{ type: "text", text: "できました" }], とる: にせ });
  assert.ok(跡[0].先.endsWith("/reply"));
  assert.equal(跡[0].中身.replyToken, "R1");
  assert.equal(跡[0].鍵, "Bearer かぎ");
  assert.ok(跡[1].先.endsWith("/push"));
  assert.equal(跡[1].中身.to, "U1");
});

test("鍵が無いとき・LINE が断ったときは、理由を返す", async () => {
  assert.equal((await ln.吹き出しを送る({ 鍵: "", 宛: "U1", 吹き出し: [] })).ok, false);
  const だめ = async () => ({ ok: false, status: 401, text: async () => "Invalid token" });
  const r = await ln.吹き出しを送る({ 鍵: "かぎ", 宛: "U1", 吹き出し: [], とる: だめ });
  assert.equal(r.ok, false);
  assert.ok(r.why.includes("401"));
});

test("cloudflared は、よくある置き場から探す", () => {
  const env = { LOCALAPPDATA: "C:\\u", "ProgramFiles(x86)": "C:\\PF86", ProgramFiles: "C:\\PF" };
  // どこにも無いときは PATH に任せる
  assert.equal(ln.cloudflaredの在りか({ env, ある: () => false }), "cloudflared");
  // Program Files (x86) にあるとき
  const 道 = "C:\\PF86\\cloudflared\\cloudflared.exe";
  assert.equal(ln.cloudflaredの在りか({ env, ある: p => p === 道 }), 道);
  // LUNA が自分で落とした物を、いちばん先に使う
  const 自前 = "C:\\u\\LUNA\\cloudflared.exe";
  assert.equal(ln.cloudflaredの在りか({ env, ある: p => p === 道 || p === 自前 }), 自前);
});

test("環境の変数が空でも落ちない", () => {
  assert.equal(ln.cloudflaredの在りか({ env: {}, ある: () => true }), "cloudflared");
});

test("Range の読み取り：まともな指しかた", () => {
  assert.deepEqual(ln.範囲を決める("bytes=0-99", 1000), { a: 0, b: 99 });
  assert.deepEqual(ln.範囲を決める("bytes=500-", 1000), { a: 500, b: 999 });
  assert.deepEqual(ln.範囲を決める("bytes=-200", 1000), { a: 800, b: 999 });
  assert.deepEqual(ln.範囲を決める("bytes=0-99999", 1000), { a: 0, b: 999 });
});

test("Range の読み取り：おかしな指しかたは断る（本体を落とさない）", () => {
  assert.equal(ln.範囲を決める("bytes=200-100", 1000), null);   // 終わりが始まりより前
  assert.equal(ln.範囲を決める("bytes=5000-", 1000), null);     // ファイルの外
  assert.equal(ln.範囲を決める("bytes=-0", 1000), null);
  assert.equal(ln.範囲を決める("bytes=-", 1000), null);
  assert.equal(ln.範囲を決める("", 1000), null);
  assert.equal(ln.範囲を決める("bytes=0-10", 0), null);
});
