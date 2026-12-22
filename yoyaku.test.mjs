// 予約のテスト（node --test）
import test from "node:test";
import assert from "node:assert/strict";
import * as yk from "./yoyaku.mjs";
import * as dc from "./daicho.mjs";

const 日 = (y, m, d, h = 0, mi = 0) => new Date(y, m - 1, d, h, mi, 0, 0);

test("毎日：今日の時刻が過ぎていれば明日", () => {
  const 次 = yk.次の時刻({ 型: "毎日", 時刻: "9:00" }, 日(2026, 12, 22, 13, 0));
  assert.equal(次.getDate(), 23);
  assert.equal(次.getHours(), 9);
});

test("毎日：まだ来ていなければ今日", () => {
  const 次 = yk.次の時刻({ 型: "毎日", 時刻: "18:00" }, 日(2026, 12, 22, 13, 0));
  assert.equal(次.getDate(), 22);
  assert.equal(次.getHours(), 18);
});

test("毎週：次のその曜日", () => {
  // 2026-12-22 は火曜
  const 次 = yk.次の時刻({ 型: "毎週", 曜: 1, 時刻: "9:00" }, 日(2026, 12, 22, 13, 0));
  assert.equal(次.getDay(), 1);
  assert.equal(次.getDate(), 28);
});

test("毎月：その月の25日。過ぎていれば翌月", () => {
  assert.equal(yk.次の時刻({ 型: "毎月", 日: 25, 時刻: "9:00" }, 日(2026, 12, 22)).getDate(), 25);
  const 次 = yk.次の時刻({ 型: "毎月", 日: 25, 時刻: "9:00" }, 日(2026, 12, 26));
  assert.equal(次.getMonth(), 0);
  assert.equal(次.getFullYear(), 2027);
});

test("毎月31日は、31日の無い月では末日に寄せる", () => {
  const 次 = yk.次の時刻({ 型: "毎月", 日: 31, 時刻: "9:00" }, 日(2027, 2, 1));
  assert.equal(次.getMonth(), 1);
  assert.equal(次.getDate(), 28);
});

test("毎月末：その月の最後の日", () => {
  assert.equal(yk.次の時刻({ 型: "毎月末", 時刻: "18:00" }, 日(2026, 12, 5)).getDate(), 31);
  assert.equal(yk.次の時刻({ 型: "毎月末", 時刻: "18:00" }, 日(2027, 2, 5)).getDate(), 28);
});

test("一度だけ：過ぎていたら、もう動かない", () => {
  assert.equal(yk.次の時刻({ 型: "一度だけ", 日付: "2026-12-25", 時刻: "9:00" }, 日(2026, 12, 26)), null);
  assert.ok(yk.次の時刻({ 型: "一度だけ", 日付: "2026-12-25", 時刻: "9:00" }, 日(2026, 12, 24)));
});

test("画面に出す言い方", () => {
  assert.equal(yk.読みやすく({ 型: "毎週", 曜: 1, 時刻: "9:00" }), "毎週 月曜 9:00");
  assert.equal(yk.読みやすく({ 型: "毎月末", 時刻: "18:30" }), "毎月末 18:30");
});

test("時間の来た予約だけを選ぶ", () => {
  const 予約たち = [
    yk.予約を整える({ id: "a", 名: "朝", 頼み: "まとめて", 作業場: "C:/x", いつ: { 型: "毎日", 時刻: "9:00" }, 前回: 日(2026, 12, 22, 9, 0).toISOString() }),
    yk.予約を整える({ id: "b", 名: "夜", 頼み: "まとめて", 作業場: "C:/x", いつ: { 型: "毎日", 時刻: "23:00" }, 前回: 日(2026, 12, 22, 23, 0).toISOString() }),
  ];
  const 来た = yk.来ている予約(予約たち, 日(2026, 12, 23, 10, 0));
  assert.deepEqual(来た.map(x => x.予約.id), ["a"]);
});

test("止めている予約は選ばれない", () => {
  const 予約たち = [yk.予約を整える({ id: "a", 頼み: "やって", いつ: { 型: "毎日", 時刻: "9:00" }, 入: false, 前回: 日(2026, 12, 22, 9, 0).toISOString() })];
  assert.equal(yk.来ている予約(予約たち, 日(2026, 12, 23, 10, 0)).length, 0);
});

test("長く止めていた分は「古い」の印が付く（溜めて一度に流さない）", () => {
  const 予約たち = [yk.予約を整える({ id: "a", 頼み: "やって", いつ: { 型: "毎日", 時刻: "9:00" }, 前回: 日(2026, 12, 1, 9, 0).toISOString() })];
  const 来た = yk.来ている予約(予約たち, 日(2026, 12, 23, 10, 0));
  assert.equal(来た.length, 1);
  assert.equal(来た[0].古い, true);
});

test("台帳に予約を置く・直す・消す", () => {
  let 台 = dc.台帳を整える(null);
  台 = dc.作業場を足す(台, "C:/shigoto").台帳;
  const r = dc.予約を置く(台, { 名: "朝のまとめ", 頼み: "まとめて", いつ: { 型: "毎日", 時刻: "9:00" } });
  assert.equal(r.ok, true);
  assert.equal(r.台帳.予約たち.length, 1);
  assert.equal(r.台帳.予約たち[0].作業場, "C:/shigoto");

  const id = r.予約.id;
  const r2 = dc.予約を置く(r.台帳, { id, 名: "朝のまとめ2", 頼み: "まとめて", 作業場: "C:/shigoto", いつ: { 型: "毎日", 時刻: "8:00" } });
  assert.equal(r2.台帳.予約たち.length, 1);
  assert.equal(r2.台帳.予約たち[0].名, "朝のまとめ2");

  const r3 = dc.予約を切り替える(r2.台帳, id, false);
  assert.equal(r3.台帳.予約たち[0].入, false);

  const r4 = dc.予約を消す(r3.台帳, id);
  assert.equal(r4.ok, true);
  assert.equal(r4.台帳.予約たち.length, 0);
});

test("頼みの無い予約は置けない", () => {
  const 台 = dc.作業場を足す(dc.台帳を整える(null), "C:/shigoto").台帳;
  assert.equal(dc.予約を置く(台, { 名: "からっぽ" }).ok, false);
});

test("予約は台帳を読み書きしても形が崩れない", () => {
  let 台 = dc.作業場を足す(dc.台帳を整える(null), "C:/shigoto").台帳;
  台 = dc.予約を置く(台, { 名: "月末", 頼み: "請求書", いつ: { 型: "毎月末", 時刻: "18:00" } }).台帳;
  const また = dc.台帳を整える(JSON.parse(JSON.stringify(台)));
  assert.equal(また.予約たち.length, 1);
  assert.equal(また.予約たち[0].いつ.型, "毎月末");
  assert.equal(また.予約たち[0].いつ.時刻, "18:00");
});
