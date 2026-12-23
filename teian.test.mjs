import { test } from "node:test";
import assert from "node:assert/strict";
import { 型を選ぶ, 子を選ぶ, 今日の案, 問い合わせの文, 朝の文, 今日の日付, 時間が来た } from "./teian.mjs";

test("1日1回の目印は、年月日の形", () => {
  assert.equal(今日の日付(new Date(2026, 11, 22, 8, 30)), "2026-12-22");
  assert.equal(今日の日付(new Date(2027, 0, 3, 23, 59)), "2027-01-03");
});

test("決めた時刻を過ぎたかどうか", () => {
  assert.equal(時間が来た("08:00", new Date(2026, 11, 22, 7, 59)), false);
  assert.equal(時間が来た("08:00", new Date(2026, 11, 22, 8, 0)), true);
  assert.equal(時間が来た("08:00", new Date(2026, 11, 22, 10, 59)), true);
  // 夜に初めて立ち上げても「おはようございます」とは言わない
  assert.equal(時間が来た("08:00", new Date(2026, 11, 22, 22, 0)), false);
  assert.equal(時間が来た("", new Date()), false);
  assert.equal(時間が来た("25:00", new Date(2026, 11, 22, 23, 59)), false);
});

const 型たち = [
  { id: "nusumi", 題: "乗り物どろぼう", 中身: "うちの子が乗り物に乗って走り去る。" },
  { id: "neoki", 題: "寝起きどっきり", 中身: "寝ている子が驚いて飛び起きる。" },
  { id: "sanpo", 題: "夕日の散歩", 中身: "逆光の中をゆっくり歩く。" },
];
const 子たち = [
  { id: "p1", 名前: "ポメ", 写真: [] },
  { id: "p2", 名前: "ブリー", 写真: ["a.png"] },
  { id: "p3", 名前: "ステラ", 写真: ["b.png"] },
];

test("まだ出していない型から選ぶ", () => {
  assert.equal(型を選ぶ(型たち, ["nusumi"]).id, "neoki");
  assert.equal(型を選ぶ(型たち, []).id, "nusumi");
});

test("全部出したあとは、いちばん昔に出した型へ戻る", () => {
  // 最近 は新しい順。sanpo がいちばん昔
  const k = 型を選ぶ(型たち, ["neoki", "nusumi", "sanpo"]);
  assert.equal(k.id, "sanpo");
});

test("型が1つも無ければ案は作れない", () => {
  assert.equal(型を選ぶ([], []), null);
  assert.equal(今日の案({ 型たち: [], 子たち }), null);
});

test("写真のある子から先に選ぶ", () => {
  const 子 = 子を選ぶ(子たち, 2);
  assert.deepEqual(子.map(p => p.id), ["p2", "p3"]);
});

test("子が1匹もいなくても案は作れる", () => {
  const 案 = 今日の案({ 型たち, 子たち: [] });
  assert.equal(案.型, "nusumi");
  assert.deepEqual(案.子たち, []);
  assert.ok(案.text.includes("乗り物どろぼう"));
});

test("案には、型・子・頼みの文がそろう", () => {
  const 案 = 今日の案({ 型たち, 子たち, 最近: ["nusumi"] });
  assert.equal(案.型, "neoki");
  assert.deepEqual(案.子たち, ["p2", "p3"]);
  assert.ok(案.text.startsWith("ブリーとステラで"));
  assert.ok(案.text.includes("寝起きどっきり"));
});

test("問い合わせの文は3件までで、改行をつぶす", () => {
  const 文 = 問い合わせの文([{ text: "いくら\nですか" }, { text: "どこで買えますか" }, { text: "3" }, { text: "4" }]);
  assert.ok(文.includes("「いくら ですか」"));
  assert.ok(!文.includes("「4」"));
});

test("朝の文には、ふりかえりと案と返事の札が入る", () => {
  const 文 = 朝の文({
    ふりかえり: "昨日は 120 人に見てもらいました。",
    問い合わせ: [{ text: "いくらですか" }],
    案: 今日の案({ 型たち, 子たち }), 案id: "a1",
  });
  assert.ok(文.startsWith("おはようございます。"));
  assert.ok(文.includes("120 人"));
  assert.ok(文.includes("いくらですか"));
  assert.ok(文.includes("今日は「乗り物どろぼう」でいかがですか。"));
  assert.ok(文.includes("[[きく:作る:a1]]"));
});

test("つないでいないときも、朝の文は出る", () => {
  const 文 = 朝の文({});
  assert.ok(文.includes("まだつないでいない"));
  assert.ok(文.includes("今日の案はまだ出せません"));
  assert.ok(!文.includes("[[きく"));
});
