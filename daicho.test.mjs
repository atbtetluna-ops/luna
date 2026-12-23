import assert from "node:assert/strict";
import test from "node:test";
import * as dc from "./daicho.mjs";

test("台帳を整える：壊れていても落ちない", () => {
  for (const x of [null, undefined, 0, "あ", [], { 会話たち: "こわれ" }]) {
    const d = dc.台帳を整える(x);
    assert.ok(Array.isArray(d.会話たち));
    assert.ok(Array.isArray(d.作業場たち));
  }
});

test("作業場：足す・選ぶ・外す", () => {
  let d = dc.空の台帳();
  d = dc.作業場を足す(d, "C:/apps/luna/shigotoba").台帳;
  assert.equal(d.作業場たち.length, 1);
  assert.equal(d.作業場たち[0].名前, "shigotoba");
  assert.equal(d.いまの作業場, "C:/apps/luna/shigotoba");

  d = dc.作業場を足す(d, "C:/apps/luna/shigotoba").台帳;   // 同じ道は増えない
  assert.equal(d.作業場たち.length, 1);

  d = dc.作業場を足す(d, "C:/apps/luna").台帳;
  assert.equal(dc.作業場を選ぶ(d, "C:/ない").ok, false);
  d = dc.作業場を選ぶ(d, "C:/apps/luna/shigotoba").台帳;
  assert.equal(d.いまの作業場, "C:/apps/luna/shigotoba");

  d = dc.作業場を外す(d, "C:/apps/luna/shigotoba").台帳;
  assert.equal(d.作業場たち.length, 1);
  assert.equal(d.いまの作業場, "C:/apps/luna");
});

test("会話：作る・言葉を足す・題が付く", () => {
  let d = dc.作業場を足す(dc.空の台帳(), "C:/apps/luna").台帳;
  const 作 = dc.会話を作る(d);
  d = 作.台帳;
  const id = 作.会話.id;
  assert.equal(作.会話.作業場, "C:/apps/luna");

  d = dc.言葉を足す(d, id, { から: "人", text: "資料をまとめて\n細かいことは後で" }).台帳;
  assert.equal(dc.会話を探す(d, id).題, "資料をまとめて");

  d = dc.言葉を足す(d, id, { から: "AI", text: "まとめました", 様子: [{ 種類: "できた", 文: "動かしました：dir" }] }).台帳;
  const k = dc.会話を探す(d, id);
  assert.equal(k.吹き出し.length, 2);
  assert.equal(k.吹き出し[1].から, "AI");
  assert.equal(k.吹き出し[1].様子.length, 1);
});

test("会話：空の言葉と知らない会話は断る", () => {
  let d = dc.会話を作る(dc.空の台帳()).台帳;
  const id = d.会話たち[0].id;
  assert.equal(dc.言葉を足す(d, id, { text: "   " }).ok, false);
  assert.equal(dc.言葉を足す(d, "ないid", { text: "あ" }).ok, false);
});

test("Codex の印を覚える", () => {
  let d = dc.会話を作る(dc.空の台帳()).台帳;
  const id = d.会話たち[0].id;
  d = dc.印を覚える(d, id, "01a29787-f9b8").台帳;
  assert.equal(dc.会話を探す(d, id).codexの印, "01a29787-f9b8");
});

test("会話を消す", () => {
  let d = dc.会話を作る(dc.空の台帳()).台帳;
  const id = d.会話たち[0].id;
  const r = dc.会話を消す(d, id);
  assert.equal(r.ok, true);
  assert.equal(r.台帳.会話たち.length, 0);
  assert.equal(dc.会話を消す(r.台帳, id).ok, false);
});

test("会話の一覧：新しい順・中身は出さない", () => {
  let d = dc.空の台帳();
  d = dc.会話を作る(d, { 題: "ふるい" }).台帳;
  d.会話たち[0].動いた = "2026-01-01T00:00:00.000Z";
  d = dc.会話を作る(d, { 題: "あたらしい" }).台帳;
  const 一覧 = dc.会話の一覧(d);
  assert.equal(一覧[0].題, "あたらしい");
  assert.ok(!("吹き出し" in 一覧[0]), "一覧に中身が混ざっています");
});

test("吹き出しは上限で古いものから落ちる", () => {
  let d = dc.会話を作る(dc.空の台帳()).台帳;
  const id = d.会話たち[0].id;
  for (let i = 0; i < dc.吹き出しの上限 + 10; i++) d = dc.言葉を足す(d, id, { text: `${i}` }).台帳;
  const k = dc.会話を探す(d, id);
  assert.equal(k.吹き出し.length, dc.吹き出しの上限);
  assert.equal(k.吹き出し.at(-1).text, String(dc.吹き出しの上限 + 9));
});

test("名づける：道の最後のフォルダ名", () => {
  assert.equal(dc.名づける("C:/apps/luna/"), "luna");
  assert.equal(dc.名づける("C:\\apps\\luna\\shigotoba"), "shigotoba");
});

test("答えた問いの印は、結果の字に置き替わる（二度押しできない）", () => {
  let 台 = dc.台帳を整える({});
  台 = dc.会話を作る(台, { 作業場: "C:/x" }).台帳;
  const id = 台.会話たち[0].id;
  台 = dc.言葉を足す(台, id, { から: "AI", text: "動画ができました。\n\n[[きく:投稿:2026]]" }).台帳;
  const r = dc.印を置き替える(台, id, "[[きく:投稿:2026]]", "（インスタに出しました）");
  assert.equal(r.ok, true);
  const t = r.台帳.会話たち[0].吹き出し.at(-1).text;
  assert.ok(!t.includes("[[きく"));
  assert.ok(t.includes("（インスタに出しました）"));
});

test("無い印を置き替えようとしても、台帳は壊れない", () => {
  let 台 = dc.台帳を整える({});
  台 = dc.会話を作る(台, { 作業場: "C:/x" }).台帳;
  const id = 台.会話たち[0].id;
  台 = dc.言葉を足す(台, id, { から: "AI", text: "ふつうの返事" }).台帳;
  const r = dc.印を置き替える(台, id, "[[きく:投稿:9999]]", "（出しました）");
  assert.equal(r.ok, false);
  assert.equal(r.台帳.会話たち[0].吹き出し.at(-1).text, "ふつうの返事");
});
