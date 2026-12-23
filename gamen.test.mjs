// 画面（LUNA の形）が、ちゃんと出てくるかの見張り。
//   2026-12-21：画面を LUNA の形に替えたとき、CSS と台本を置き忘れても気づけるように足した。
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { サーバー } from "./luna.mjs";
import { 文を飾る } from "./public/kazari.mjs";

const ここ = path.dirname(fileURLToPath(import.meta.url));
const 画面 = p => fs.readFileSync(path.join(ここ, "public", p), "utf8");

test("画面の3つのファイルがそろっている", () => {
  for (const f of ["index.html", "gamen.css", "gamen.mjs", "kazari.mjs"]) {
    assert.ok(fs.existsSync(path.join(ここ, "public", f)), `public/${f} がありません`);
  }
});

test("地の写真（DAYTONE の形で使う2枚）が置いてある", () => {
  for (const f of ["concrete.webp", "graphite.webp"]) {
    assert.ok(fs.existsSync(path.join(ここ, "public", f)), `public/${f} がありません（見た目が崩れます）`);
  }
});

test("index.html が LUNA の見た目と台本を読んでいる", () => {
  const h = 画面("index.html");
  assert.match(h, /<title>LUNA<\/title>/);
  assert.match(h, /href="\/gamen\.css"/);
  assert.match(h, /src="\/gamen\.mjs"/);
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u{2190}-\u{21FF}\u{2600}-\u{27BF}]/u.test(h), "画面に絵文字を使わない決まりです");
});

test("台本は Codex の口だけを呼ぶ（会社のポータルにはつながらない）", () => {
  const m = 画面("gamen.mjs");
  for (const 道 of ["/api/様子", "/api/作業場", "/api/会話", "/api/頼む", "/api/仕事", "/api/やめる"]) {
    assert.ok(m.includes(道), `${道} を呼んでいません`);
  }
  assert.ok(!/localhost:7777|\/api\/kaiwa|\/api\/hyou|\/api\/bunsho/.test(m), "会社のポータルの口を呼んでいます");
});

test("返事の飾り：太字・コード・箇条書き・道の名前を読みやすく直す", () => {
  assert.match(文を飾る("**大事**です"), /<strong>大事<\/strong>/);
  assert.match(文を飾る("`npm test` を走らせました"), /<code>npm test<\/code>/);
  const 並 = 文を飾る("- ひとつ\n- ふたつ");
  assert.match(並, /<ul><li>ひとつ<\/li><li>ふたつ<\/li><\/ul>/);
  assert.match(文を飾る("1. はじめ\n2. つぎ"), /<ol><li>はじめ<\/li>/);
  assert.match(文を飾る("[お知らせ.txt](C:/apps/luna/お知らせ.txt) を作りました"),
    /<span class="michi" title="C:\/apps\/luna\/お知らせ\.txt">お知らせ\.txt<\/span>/);
  assert.match(文を飾る("```\nconst a = 1;\n```"), /<pre><code>const a = 1;<\/code><\/pre>/);
  assert.match(文を飾る("## 見出し"), /<b class="midashi">見出し<\/b>/);
});

test("返事の飾り：外から来た作りは字に逃がす", () => {
  const 出 = 文を飾る('<img src=x onerror="alert(1)"> **ここは太字**');
  assert.ok(!出.includes("<img"), "作りがそのまま残っています");
  assert.match(出, /&lt;img/);
  assert.match(出, /<strong>ここは太字<\/strong>/);
});

test("サーバーが画面・見た目・台本を返す", async t => {
  await new Promise(ok => サーバー.listen(0, "127.0.0.1", ok));
  t.after(() => new Promise(ok => サーバー.close(ok)));
  const 元 = `http://127.0.0.1:${サーバー.address().port}`;
  for (const [道, 種類] of [["/", "text/html"], ["/gamen.css", "text/css"], ["/gamen.mjs", "text/javascript"]]) {
    const r = await fetch(元 + 道);
    assert.equal(r.status, 200, 道);
    assert.ok(r.headers.get("content-type").startsWith(種類), `${道} の種類が ${r.headers.get("content-type")}`);
  }
  const 無 = await fetch(元 + "/ありません.css");
  assert.equal(無.status, 404);
});

test("できた動画の印は、その場で見られる形になる", () => {
  const h = 文を飾る("動画「盗んだ先に、先輩」ができあがりました。\n\n[[物:動画:/files/20261222105702/final.mp4]]");
  assert.match(h, /<video src="\/api\/スタジオの物\?道=%2Ffiles%2F20261222105702%2Ffinal\.mp4" controls/);
  assert.match(h, /盗んだ先に、先輩/);
});

test("あやしい道の印は、何も出さない", () => {
  const h = 文を飾る("[[物:動画:/api/state]] [[物:絵:http://よそ/a.png]]");
  assert.doesNotMatch(h, /<video|<img/);
});

test("LUNA からの問いは、押して答えられる札になる", () => {
  const h = 文を飾る("できました。\n\n[[きく:投稿:20261222105702]]");
  assert.match(h, /data-きく="投稿"/);
  assert.match(h, /data-こたえ="はい"/);
  assert.doesNotMatch(h, /\[\[きく/);
  const g = 文を飾る("今日はこれでいかがですか。\n\n[[きく:作る:anmxyofetg]]");
  assert.match(g, /data-きく="作る"[^>]*data-id="anmxyofetg"/);
  assert.match(g, /この案で作りますか/);
});

test("知らない問いの印は、何も出さない", () => {
  const h = 文を飾る("[[きく:消す:abc]] [[きく:投稿:../ほか]]");
  assert.doesNotMatch(h, /data-きく/);
});
