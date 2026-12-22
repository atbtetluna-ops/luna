// 配る仕組み（版・お知らせ・頼みの型・アップデート・作った物の棚）の見張り。
//   2026-12-22：どうぶつ動画スタジオと同じ渡し方を LUNA に入れたときに足した。
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { サーバー, 成果をさがす } from "./luna.mjs";
import { CODE, ASSET, newer, localVersion } from "./update.mjs";

const ここ = path.dirname(fileURLToPath(import.meta.url));

test("版・お知らせ・頼みの型のファイルがそろっている", () => {
  const v = JSON.parse(fs.readFileSync(path.join(ここ, "version.json"), "utf8"));
  assert.match(v.version, /^\d+\.\d+\.\d+$/);
  const news = JSON.parse(fs.readFileSync(path.join(ここ, "news.json"), "utf8"));
  assert.ok(news.length >= 1 && news[0].title && news[0].body, "お知らせが空です");
  const kata = JSON.parse(fs.readFileSync(path.join(ここ, "kata.json"), "utf8"));
  assert.ok(kata.length >= 3, "頼みの型が少なすぎます");
  for (const k of kata) assert.ok(k.id && k.題 && k.説明 && k.頼み, `型が足りません：${JSON.stringify(k)}`);
});

test("配るひとそろいに、要る物が全部入っていて、相手のデータは入らない", () => {
  for (const 要 of ["public", "luna.mjs", "codex-shigoto.mjs", "daicho.mjs", "update.mjs", "version.json", "news.json", "kata.json", "はじめる.cmd", "セットアップ.cmd", "アップデート.cmd"]) {
    assert.ok(CODE.includes(要), `配る物に入っていません：${要}`);
  }
  assert.ok(!CODE.includes("data"), "data（相手の会話・設定）は配ってはいけません");
  for (const c of CODE) assert.ok(fs.existsSync(path.join(ここ, c)), `ファイルがありません：${c}`);
  assert.equal(ASSET, "luna.zip");
});

test("版の比べ：1.2.10 は 1.2.9 より新しい", () => {
  assert.equal(newer("1.2.10", "1.2.9"), true);
  assert.equal(newer("0.1.0", "0.1.0"), false);
  assert.equal(newer("v0.2.0", "0.10.0"), false);
  assert.match(localVersion().version, /^\d+\.\d+\.\d+$/);
});

test("作った物の棚：頼んだあとにできた・変わったファイルだけを拾う", () => {
  const 場 = fs.mkdtempSync(path.join(os.tmpdir(), "luna-tana-"));
  fs.writeFileSync(path.join(場, "前からある.txt"), "ふるい");
  const 古い = Date.now() - 60 * 60 * 1000;
  fs.utimesSync(path.join(場, "前からある.txt"), 古い / 1000, 古い / 1000);
  fs.mkdirSync(path.join(場, "node_modules"), { recursive: true });
  fs.writeFileSync(path.join(場, "node_modules", "みない.txt"), "x");
  const 始め = Date.now();
  fs.mkdirSync(path.join(場, "中"), { recursive: true });
  fs.writeFileSync(path.join(場, "できた.txt"), "あたらしい");
  fs.writeFileSync(path.join(場, "中", "これも.csv"), "a,b");

  const 出 = 成果をさがす(場, 始め);
  const 名たち = new Set(出.map(f => f.名));
  assert.deepEqual(名たち, new Set(["中/これも.csv", "できた.txt"]));
  assert.ok(出.every(f => f.大きさ > 0 && f.時 && f.道.startsWith(場)));
  fs.rmSync(場, { recursive: true, force: true });
});

test("ホームの口が、版とお知らせと型を返す", async t => {
  await new Promise(ok => サーバー.listen(0, "127.0.0.1", ok));
  t.after(() => new Promise(ok => サーバー.close(ok)));
  const 元 = `http://127.0.0.1:${サーバー.address().port}`;
  const r = await (await fetch(元 + "/api/" + encodeURIComponent("ホーム"))).json();
  assert.equal(r.ok, true);
  assert.match(r.版.version, /^\d+\.\d+\.\d+$/);
  assert.ok(r.お知らせ.length >= 1 && r.型.length >= 3);
  // 作業場の外のファイルは開けない
  const d = await (await fetch(元 + "/api/" + encodeURIComponent("場所を開く"), {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ 道: "C:/Windows/system32/calc.exe" }),
  })).json();
  assert.equal(d.ok, false);
});

test("本体が読み込むファイルは、配る一覧に全部入っている", () => {
  const 本体 = fs.readFileSync(path.join(ここ, "luna.mjs"), "utf8");
  const 読む = [...本体.matchAll(/from "\.\/([\w-]+\.mjs)"/g)].map(m => m[1]);
  assert.ok(読む.length >= 5, "読み込みが拾えていません");
  for (const f of 読む) assert.ok(CODE.includes(f), `配る一覧（CODE）に入っていません：${f}`);
});
