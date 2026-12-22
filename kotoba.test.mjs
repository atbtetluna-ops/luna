// 会話の言葉から「どれを選んだか」を読み取れるかの確かめ
import assert from "node:assert/strict";
import test from "node:test";
import { 選ぶ言葉, 番号を拾う, 名前で拾う, 数にする } from "./public/kotoba.mjs";

test("数の言い方をそろえる", () => {
  assert.equal(数にする("3"), 3);
  assert.equal(数にする("三"), 3);
  assert.equal(数にする("③"), 3);
  assert.equal(数にする("みっつ"), 3);
  assert.equal(数にする("あ"), 0);
});

test("左・右・まん中", () => {
  assert.deepEqual(番号を拾う("左のやつ", 4), [1]);
  assert.deepEqual(番号を拾う("右のやつにして", 4), [4]);
  assert.deepEqual(番号を拾う("まん中でいい", 5), [3]);
  assert.deepEqual(番号を拾う("左から2番目", 6), [2]);
  assert.deepEqual(番号を拾う("右から3つ目", 6), [4]);
});

test("番号の言い方", () => {
  assert.deepEqual(番号を拾う("3番目のやつ", 10), [3]);
  assert.deepEqual(番号を拾う("5番で", 10), [5]);
  assert.deepEqual(番号を拾う("②", 10), [2]);
  assert.deepEqual(番号を拾う("2と4", 10), [2, 4]);
  assert.deepEqual(番号を拾う("1、3", 10), [1, 3]);
});

test("並んでいる数より多い番号は拾わない", () => {
  assert.deepEqual(番号を拾う("8番目", 3), []);
  assert.deepEqual(番号を拾う("右から5つ目", 3), []);
});

test("決める・やめる・おまかせ・全部", () => {
  assert.equal(選ぶ言葉("それでいいよ", 4).する, "決める");
  assert.equal(選ぶ言葉("うん", 4).する, "決める");
  assert.equal(選ぶ言葉("OK", 4).する, "決める");
  assert.equal(選ぶ言葉("作って", 4).する, "決める");
  assert.equal(選ぶ言葉("やめて", 4).する, "やめる");
  assert.equal(選ぶ言葉("やっぱりいい", 4).する, "やめる");
  assert.equal(選ぶ言葉("おまかせで", 4).する, "おまかせ");
  assert.equal(選ぶ言葉("全部使って", 4).する, "全部");
});

test("選んだときは、決めるより先に番号が出る", () => {
  const r = 選ぶ言葉("左のやつでいいよ", 3);
  assert.equal(r.する, "選ぶ");
  assert.deepEqual(r.番号たち, [1]);
});

test("見本のリンクを言われたら見本として受ける", () => {
  const r = 選ぶ言葉("この動画みたいに https://www.instagram.com/reel/abc/ お願い", 4);
  assert.equal(r.する, "見本");
  assert.equal(r.url, "https://www.instagram.com/reel/abc/");
});

test("分からない言葉は、分からないと返す", () => {
  assert.equal(選ぶ言葉("あしたの天気は", 4).する, "分からない");
  assert.equal(選ぶ言葉("", 4).する, "分からない");
});

test("名前でも選べる", () => {
  assert.deepEqual(名前で拾う("乗り物どろぼうがいい", ["乗り物どろぼう", "子犬の紹介シネマ"]), [1]);
  assert.deepEqual(名前で拾う("ブリーとポメで", ["テストのブリー", "テストのポメ"]), []);
  assert.deepEqual(名前で拾う("テストのポメだけ", ["テストのブリー", "テストのポメ"]), [2]);
});

test("番号つきで「いらない」と言われたら、その番号を外す", () => {
  const r = 選ぶ言葉("2番はいらない", 4);
  assert.equal(r.する, "外す");
  assert.deepEqual(r.番号たち, [2]);
  assert.equal(選ぶ言葉("右のは外して", 3).する, "外す");
  assert.deepEqual(選ぶ言葉("右のは外して", 3).番号たち, [3]);
  assert.equal(選ぶ言葉("いらない", 4).する, "やめる");   // 番号が無ければ、丸ごとやめる
});
