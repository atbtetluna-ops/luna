import assert from "node:assert/strict";
import test from "node:test";
import * as cx from "./codex-shigoto.mjs";

test("コマンドを組む：ふつうの頼み", () => {
  const r = cx.コマンドを組む({ 頼み: "資料をまとめて", 作業場: "C:/apps/luna" });
  assert.equal(r.ok, true);
  assert.equal(r.コマンド, "codex");
  assert.deepEqual(r.引数, ["exec", "--json", "--skip-git-repo-check", "-s", "workspace-write", "-C", "C:/apps/luna", "資料をまとめて"]);
});

test("コマンドを組む：続きは resume で聞く", () => {
  const r = cx.コマンドを組む({ 頼み: "合計も足して", 作業場: "C:/apps/luna", 続き: "01a29787-f9b8-7f22-b7ee-0ed4004447c5" });
  assert.deepEqual(r.引数, ["exec", "resume", "--json", "--skip-git-repo-check", "-c", 'sandbox_mode="workspace-write"', "01a29787-f9b8-7f22-b7ee-0ed4004447c5", "合計も足して"]);
  // 続きには -s と -C を渡さない（Codex が断る）。守り方は設定で渡す（渡さないと読み取り専用になって書けない）
  assert.ok(!r.引数.includes("-s") && !r.引数.includes("-C"), "続きに -s か -C が混ざっています");
});

test("コマンドを組む：空・長すぎ・作業場なしは断る", () => {
  assert.equal(cx.コマンドを組む({ 頼み: "  ", 作業場: "C:/apps/luna" }).ok, false);
  assert.equal(cx.コマンドを組む({ 頼み: "あ".repeat(cx.頼みの上限 + 1), 作業場: "C:/apps/luna" }).ok, false);
  assert.equal(cx.コマンドを組む({ 頼み: "やって", 作業場: "" }).ok, false);
});

test("コマンドを組む：危ない守り方は通さない", () => {
  const r = cx.コマンドを組む({ 頼み: "やって", 作業場: "C:/apps/luna", 守り: "danger-full-access" });
  assert.equal(r.ok, false);
  for (const 引数 of [cx.コマンドを組む({ 頼み: "やって", 作業場: "C:/x" }).引数 || []]) {
    assert.ok(!引数.some(a => String(a).includes("dangerously")), "危ない選択肢が混ざっています");
  }
});

test("コマンドを組む：おかしい印は断る", () => {
  assert.equal(cx.コマンドを組む({ 頼み: "やって", 作業場: "C:/x", 続き: "a b; rm -rf /" }).ok, false);
});

test("出来事を読む：はじめ・ことば・おわり", () => {
  const 始 = cx.出来事を読む('{"type":"thread.started","thread_id":"abc12345"}');
  assert.equal(始.種類, "はじめ");
  assert.equal(始.id, "abc12345");

  const 言 = cx.出来事を読む('{"type":"item.completed","item":{"type":"agent_message","text":"できました"}}');
  assert.equal(言.答え, "できました");

  const 終 = cx.出来事を読む('{"type":"turn.completed","usage":{"input_tokens":10,"output_tokens":3}}');
  assert.deepEqual(終.使った, { 読んだ: 10, 書いた: 3 });
});

test("出来事を読む：コマンドは成否で分ける", () => {
  const 良 = cx.出来事を読む('{"type":"item.completed","item":{"type":"command_execution","command":"dir","exit_code":0}}');
  assert.equal(良.種類, "できた");
  const 悪 = cx.出来事を読む('{"type":"item.completed","item":{"type":"command_execution","command":"dir","exit_code":1}}');
  assert.equal(悪.種類, "しくじり");
});

test("出来事を読む：読めない行・考えごとは出さない", () => {
  assert.equal(cx.出来事を読む("これは JSON ではない"), null);
  assert.equal(cx.出来事を読む('{"type":"item.completed","item":{"type":"reasoning","text":"…"}}'), null);
  assert.equal(cx.出来事を読む(""), null);
});

test("一行にする：長い字は縮める", () => {
  assert.equal(cx.一行にする("あ\n  い\tう"), "あ い う");
  assert.ok(cx.一行にする("あ".repeat(500)).length <= 161);
});

test("仕事の姿：答えと印と様子がそろう", () => {
  const 姿 = cx.仕事の姿([
    cx.出来事を読む('{"type":"thread.started","thread_id":"id1"}'),
    cx.出来事を読む('{"type":"item.completed","item":{"type":"command_execution","command":"dir","exit_code":0}}'),
    cx.出来事を読む('{"type":"item.completed","item":{"type":"agent_message","text":"終わりました"}}'),
  ]);
  assert.equal(姿.id, "id1");
  assert.equal(姿.答え, "終わりました");
  assert.equal(姿.様子.length, 3);
  assert.equal(姿.しくじり, "");
});

test("Codexの在りか：LUNA_CODEX が最優先", () => {
  const r = cx.Codexの在りか({ env: { LUNA_CODEX: "D:/codex/bin/codex.js", APPDATA: "C:/u/AppData" }, ある: p => true, 区切り: "/" });
  assert.equal(r.ok, true);
  assert.equal(r.道, "D:/codex/bin/codex.js");
  assert.equal(r.node, true);
});

test("Codexの在りか：npm の置き場から探す", () => {
  const 本物 = "C:/u/AppData/npm/node_modules/@openai/codex/bin/codex.js";
  const r = cx.Codexの在りか({ env: { APPDATA: "C:/u/AppData" }, ある: p => p === 本物, 区切り: "/" });
  assert.equal(r.道, 本物);
  assert.equal(r.node, true);
});

test("Codexの在りか：どこにも無ければ ok は false", () => {
  assert.equal(cx.Codexの在りか({ env: {}, ある: () => false, 区切り: "/" }).ok, false);
});
