// インスタとのつなぎの確かめ（本物のインスタにはつなぎません。にせの fetch で確かめます）
import assert from "node:assert/strict";
import test from "node:test";
import * as ig from "./insta.mjs";

const にせ = 表 => async (道) => {
  const u = new URL(道);
  const 先 = u.pathname.replace(/^\/v\d+\.\d+\//, "") + (u.searchParams.get("fields") ? "" : "");
  const 中 = 表[先] ?? 表[u.pathname.split("/").slice(2).join("/")];
  if (中 === undefined) return new Response(JSON.stringify({ error: { message: "ありません" } }), { status: 400 });
  return new Response(JSON.stringify(中), { status: 200 });
};

test("鍵は記録にそのまま出さない", () => {
  assert.equal(ig.鍵を伏せる("https://x/y?access_token=ABCdef123.456&a=1"), "https://x/y?access_token=＊＊＊&a=1");
});

test("鍵らしい形を見分ける", () => {
  assert.equal(ig.鍵らしいか("A".repeat(60)), true);
  assert.equal(ig.鍵らしいか("みじかい"), false);
  assert.equal(ig.鍵らしいか(""), false);
});

test("鍵が無いときは、つながっていないと返す", async () => {
  const d = ig.道具({});
  const s = await d.様子();
  assert.equal(s.立っている, false);
  assert.match(s.why, /鍵/);
});

test("つながると、名前とフォロワーの数が返る", async () => {
  const d = ig.道具({ 鍵: "k".repeat(50), アカウント: "1784", とる: にせ({ "1784": { username: "tetluna", followers_count: 1200, media_count: 34 } }) });
  const s = await d.様子();
  assert.equal(s.立っている, true);
  assert.equal(s.名前, "tetluna");
  assert.equal(s.フォロワー, 1200);
});

test("インスタが断ったら、その訳を鍵抜きで返す", async () => {
  const d = ig.道具({ 鍵: "k".repeat(50), アカウント: "x", とる: async () => new Response(JSON.stringify({ error: { message: "鍵が切れています access_token=SECRET1234" } }), { status: 400 }) });
  const s = await d.様子();
  assert.equal(s.立っている, false);
  assert.doesNotMatch(s.why, /SECRET/);
});

test("問い合わせらしいコメントだけ拾う", () => {
  const 出 = ig.問い合わせを拾う([
    { text: "かわいい！" }, { text: "これいくらですか？" }, { text: "どこで買えますか" }, { text: "😍" }, { text: "How much?" },
  ]);
  assert.equal(出.length, 3);
});

test("国ぐにの返事をほどく", () => {
  const j = { data: [{ total_value: { breakdowns: [{ results: [{ dimension_values: ["JP"], value: 820 }, { dimension_values: ["US"], value: 95 }] }] } }] };
  assert.deepEqual(ig.国をほどく(j), [{ 名前: "JP", 数: 820 }, { 名前: "US", 数: 95 }]);
});

test("数字をまとめて、いちばん伸びた投稿を選ぶ", () => {
  const ま = ig.数字をまとめる({
    投稿たち: [{ id: "a", caption: "ドーナツ泥棒\n#犬", like_count: 30, comments_count: 4 }, { id: "b", caption: "お昼寝", like_count: 10, comments_count: 1 }],
    数字たち: {
      a: { data: [{ name: "reach", values: [{ value: 5000 }] }, { name: "saved", values: [{ value: 40 }] }] },
      b: { data: [{ name: "reach", values: [{ value: 900 }] }, { name: "saved", values: [{ value: 3 }] }] },
    },
    コメントたち: [{ text: "いくら？" }],
    国: [{ 名前: "JP", 数: 800 }],
  });
  assert.equal(ま.伸びた.題, "ドーナツ泥棒");
  assert.equal(ま.伸びた.見られた, 5000);
  assert.equal(ま.保存, 43);
  assert.equal(ま.問い合わせ.length, 1);
});

test("まとめの文は日本語で読める形になる", () => {
  const 文 = ig.まとめの文({ 見られた: 5900, 外から: 5900, いいね: 40, コメント: 5, 保存: 43, 国ぐに: [{ 名前: "JP", 数: 800 }], 伸びた: { 題: "ドーナツ泥棒", 見られた: 5000 }, 問い合わせ: [{ text: "いくら？" }] });
  assert.match(文, /5,900 人/);
  assert.match(文, /ドーナツ泥棒/);
  assert.match(文, /問い合わせらしいコメントが 1 件/);
});

test("投稿の文は、ひな形の {題} に動画の題名が入る", () => {
  assert.equal(ig.説明を作る({ 題: "そっくりさん", ひな形: "今日の1本：{題}" }), "今日の1本：そっくりさん");
  assert.equal(ig.説明を作る({ 題: "そっくりさん" }), "そっくりさん");
});

test("ハッシュタグは # を付けて後ろに並べる", () => {
  const s = ig.説明を作る({ 題: "あ", ひな形: "{題}", ハッシュタグ: "犬 #猫　うちの子" });
  assert.equal(s, "あ\n\n#犬 #猫 #うちの子");
});

test("投稿の文は 2200 字で切る", () => {
  const s = ig.説明を作る({ 題: "あ".repeat(3000) });
  assert.equal(s.length, 2200);
});

test("題もひな形も無ければ、空のまま", () => {
  assert.equal(ig.説明を作る({}), "");
});

test("動画を読み込み終わらないうちは、投稿を出さない", async () => {
  const 呼んだ = [];
  const とる = async 道 => {
    呼んだ.push(String(道).split("?")[0]);
    const 本 = 道.includes("media_publish") ? { id: "出た" }
      : 道.includes("fields=status_code") ? { status_code: "IN_PROGRESS" }
        : { id: "入れ物1" };
    return { ok: true, status: 200, text: async () => JSON.stringify(本) };
  };
  const d = ig.道具({ 鍵: "k".repeat(40), アカウント: "1784140", とる });
  await assert.rejects(
    () => d.リールを出す({ 動画の道: "https://x/y.mp4", 説明: "あ", 待てる: 6000 }),
    /読み込み終わりませんでした/,
  );
  assert.ok(!呼んだ.some(x => x.includes("media_publish")), "できていないのに出そうとしています");
});

test("できあがったら、そのまま投稿を出す", async () => {
  const とる = async 道 => {
    const 本 = 道.includes("media_publish") ? { id: "出た" }
      : 道.includes("fields=status_code") ? { status_code: "FINISHED" }
        : { id: "入れ物1" };
    return { ok: true, status: 200, text: async () => JSON.stringify(本) };
  };
  const d = ig.道具({ 鍵: "k".repeat(40), アカウント: "1784140", とる });
  const r = await d.リールを出す({ 動画の道: "https://x/y.mp4", 待てる: 30000 });
  assert.deepEqual(r, { ok: true, id: "出た" });
});
