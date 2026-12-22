// 覚えの棚のテスト（node --test）
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as ob from "./oboe.mjs";
import * as cx from "./codex-shigoto.mjs";

const 仮の場 = () => fs.mkdtempSync(path.join(os.tmpdir(), "luna-oboe-"));

test("手順書の頭から、名前と使いどころを読む", () => {
  const h = ob.見出しを読む("---\nid: seikyusho\n名: 請求書を作る\nいつ: 「請求書」と言われたとき\n---\n\n# 手順\n1. …", "別名");
  assert.equal(h.id, "seikyusho");
  assert.equal(h.名, "請求書を作る");
  assert.equal(h.いつ, "「請求書」と言われたとき");
});

test("頭の覚え書きが無ければ、見出しとファイル名から拾う", () => {
  const h = ob.見出しを読む("# 見積書を作る\n\nやり方…", "mitsumori");
  assert.equal(h.id, "mitsumori");
  assert.equal(h.名, "見積書を作る");
});

test("前置きに、覚え・できること・道具と、棚の決まりが入る", () => {
  const 文 = ob.前置きを組む({
    おぼえ: "会社は株式会社テスト。締め日は月末。",
    できること: [{ id: "seikyusho", 名: "請求書を作る", いつ: "月末" }],
    道具: ["pdf.mjs"],
    作業場: "C:/shigoto",
  });
  assert.match(文, /株式会社テスト/);
  assert.match(文, /seikyusho：請求書を作る（月末）/);
  assert.match(文, /pdf\.mjs/);
  assert.match(文, /LUNA\/できること/);
  assert.match(文, /C:\/shigoto/);
});

test("覚えが空でも前置きは作れて、書き足すよう促す", () => {
  const 文 = ob.前置きを組む({});
  assert.match(文, /まだ何も覚えていません/);
  assert.match(文, /まだありません/);
});

test("長すぎる覚えは切って、続きの在りかを書く", () => {
  const 文 = ob.前置きを組む({ おぼえ: "あ".repeat(ob.おぼえの上限 + 500) });
  assert.ok(文.length < ob.おぼえの上限 + 2000);
  assert.match(文, /続きは LUNA\/おぼえ\.md にあります/);
});

test("棚を整えると、フォルダとおぼえ.md ができる", () => {
  const 場 = 仮の場();
  ob.棚を整える(場);
  assert.ok(fs.existsSync(path.join(場, "LUNA", "おぼえ.md")));
  assert.ok(fs.existsSync(path.join(場, "LUNA", "できること")));
  assert.ok(fs.existsSync(path.join(場, "LUNA", "道具")));
  const 棚 = ob.棚を読む(場);
  assert.equal(棚.ある, true);
  assert.equal(棚.できること.length, 0);
  fs.rmSync(場, { recursive: true, force: true });
});

test("棚を読むと、手順書と道具が一覧になる", () => {
  const 場 = 仮の場();
  ob.棚を整える(場);
  fs.writeFileSync(path.join(場, "LUNA", "できること", "seikyusho.md"), "---\n名: 請求書を作る\n---\n# 手順\n");
  fs.writeFileSync(path.join(場, "LUNA", "道具", "pdf.mjs"), "// 道具\n");
  const 棚 = ob.棚を読む(場);
  assert.equal(棚.できること.length, 1);
  assert.equal(棚.できること[0].id, "seikyusho");
  assert.equal(棚.できること[0].名, "請求書を作る");
  assert.deepEqual(棚.道具, ["pdf.mjs"]);
  fs.rmSync(場, { recursive: true, force: true });
});

test("棚が無い作業場では、空の棚が返る（落ちない）", () => {
  const 場 = 仮の場();
  const 棚 = ob.棚を読む(場);
  assert.equal(棚.ある, false);
  assert.equal(棚.できること.length, 0);
  fs.rmSync(場, { recursive: true, force: true });
});

test("この頼みで書き足した覚えだけを拾う", () => {
  const 場 = 仮の場();
  ob.棚を整える(場);
  const 古い = path.join(場, "LUNA", "できること", "furui.md");
  fs.writeFileSync(古い, "# 古い\n");
  fs.utimesSync(古い, new Date(Date.now() - 600000), new Date(Date.now() - 600000));
  const 始め = Date.now();
  const 新しい = path.join(場, "LUNA", "できること", "atarashii.md");
  fs.writeFileSync(新しい, "# 新しい\n");
  const 覚えた = ob.覚えたことをさがす(場, 始め);
  const 名たち = new Set(覚えた.map(x => x.名));
  assert.ok(名たち.has("atarashii.md"));
  assert.ok(!名たち.has("furui.md"));
  fs.rmSync(場, { recursive: true, force: true });
});

test("前置きは頼みの頭に付き、字数の決まりは人が打った文だけに当たる", () => {
  const 長い前置き = "あ".repeat(5000);
  const r = cx.コマンドを組む({ 頼み: "請求書を作って", 作業場: "C:/shigoto", 前置き: 長い前置き });
  assert.equal(r.ok, true);
  const 本文 = r.引数[r.引数.length - 1];
  assert.ok(本文.startsWith("あああ"));
  assert.match(本文, /【頼み】\n請求書を作って$/);
});

test("前置きが無いときは、これまでどおり頼みだけを渡す", () => {
  const r = cx.コマンドを組む({ 頼み: "こんにちは", 作業場: "C:/shigoto" });
  assert.equal(r.引数[r.引数.length - 1], "こんにちは");
});
