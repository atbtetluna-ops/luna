// スタジオとのつなぎの確かめ（本物のスタジオにはつなぎません。にせの fetch で確かめます）
import assert from "node:assert/strict";
import test from "node:test";
import * as st from "./studio.mjs";

test("動画を作ってほしい頼みを見分ける", () => {
  assert.equal(st.動画の頼みか("犬の動画を作って"), true);
  assert.equal(st.動画の頼みか("うちの子のリールを1本お願い"), true);
  assert.equal(st.動画の頼みか("この型でショート動画を出してほしい"), true);
  assert.equal(st.動画の頼みか("動画のファイル名をそろえて"), false);
  assert.equal(st.動画の頼みか("表をまとめて"), false);
  assert.equal(st.動画の頼みか(""), false);
});

test("頼みの文から見本のリンクを拾う", () => {
  assert.equal(st.見本のリンク("この動画みたいにして https://www.instagram.com/reel/abc123/ お願い"),
    "https://www.instagram.com/reel/abc123/");
  assert.equal(st.見本のリンク("犬の動画を作って"), "");
});

test("Codex の答えから台本の JSON を取り出す", () => {
  const 台本 = { title: "ドーナツ泥棒", shots: [{ desc_ja: "…", image_en: "a dog", motion_en: "grabs", seconds: 5 }] };
  const 囲み = "台本を書きました。\n```json\n" + JSON.stringify(台本) + "\n```\nどうぞ。";
  const r = st.台本を取り出す(囲み);
  assert.equal(r.ok, true);
  assert.equal(r.台本.title, "ドーナツ泥棒");
  // 囲みが無くても、{ から } までを拾う
  assert.equal(st.台本を取り出す("はい " + JSON.stringify(台本)).ok, true);
});

test("台本が読めないときは、理由を返す", () => {
  assert.equal(st.台本を取り出す("できませんでした").ok, false);
  assert.equal(st.台本を取り出す("```json\n{こわれた\n```").ok, false);
  assert.equal(st.台本を取り出す('{"title":"場面なし","shots":[]}').ok, false);
});

test("進み具合を1行の字にする", () => {
  assert.equal(st.進みの字({ stage: "場面2の動画", total: 4, step: 1 }), "場面2の動画（2／4場面）");
  assert.equal(st.進みの字({ done: true }), "できあがりました");
  assert.equal(st.進みの字({ error: "モデルがありません" }), "つまずきました：モデルがありません");
  assert.equal(st.進みの字(null), "");
});

test("スタジオが立っていないときは、落ちずに「立っていません」と返す", async () => {
  const d = st.道具("http://127.0.0.1:9", { とる: async () => { throw new Error("つながりません"); } });
  const s = await d.様子();
  assert.equal(s.立っている, false);
  assert.ok(s.why);
});

test("立っていれば、版と AI の様子を返す", async () => {
  const にせ = async () => ({ ok: true, text: async () => JSON.stringify({ version: "0.8.1", comfy: true, llm: true, job: null }) });
  const s = await st.道具(st.既定の口, { とる: にせ }).様子();
  assert.deepEqual(s, { ok: true, 立っている: true, 版: "0.8.1", comfy: true, llm: true, 動いている: null });
});

test("作品を立てるときは、台本を LUNA の頭に書かせる形で送る", async () => {
  let 送った = null;
  const にせ = async (先, 形) => { 送った = { 先, 中身: JSON.parse(形.body) }; return { ok: true, text: async () => JSON.stringify({ id: "20261222193000" }) }; };
  const r = await st.道具(st.既定の口, { とる: にせ }).作品を立てる({ idea: "犬がドーナツを盗む", pets: ["p1"] });
  assert.equal(r.id, "20261222193000");
  assert.ok(送った.先.endsWith("/api/projects"));
  assert.equal(送った.中身.writer, "外");     // 台本は外（LUNA の Codex）が書く
  assert.equal(送った.中身.wait, true);       // スタジオ側で勝手に書き始めない
  assert.equal(送った.中身.idea, "犬がドーナツを盗む");
});

test("スタジオが断ったら、その訳をそのまま返す", async () => {
  const にせ = async () => ({ ok: false, status: 409, text: async () => JSON.stringify({ error: "いま別の動画を作っています" }) });
  await assert.rejects(() => st.道具(st.既定の口, { とる: にせ }).作る("1"), /いま別の動画を作っています/);
});

test("スタジオの中で見てよいファイルの道だけを通す", () => {
  assert.equal(st.物の道か("/files/20261222105702/final.mp4"), true);
  assert.equal(st.物の道か("/pets/pet1/photo1.jpg"), true);
  assert.equal(st.物の道か("/recipes/wrong-door/thumb.jpg"), true);
  assert.equal(st.物の道か("/api/state"), false);
  assert.equal(st.物の道か("/files/123/../../etc/passwd"), false);
  assert.equal(st.物の道か("http://よそ/files/1/a.mp4"), false);
  assert.equal(st.物の道か(""), false);
});

test("data: の絵をほどく", () => {
  const 中 = Buffer.from("abc");
  const r = st.絵をほどく(`data:image/jpeg;base64,${中.toString("base64")}`);
  assert.equal(r.種類, "image/jpeg");
  assert.equal(r.中.toString(), "abc");
  assert.equal(st.絵をほどく("data:text/html;base64,YWJj"), null);
  assert.equal(st.絵をほどく("ただの字"), null);
});

test("作品から、いま見せる物を選ぶ（できた動画がいちばん先）", () => {
  const 作 = f => ({ project: { id: "20261222105702" }, files: f });
  assert.deepEqual(st.見せる物(作(["s1_start.png", "s2.mp4", "final.mp4"])),
    { 種類: "動画", 道: "/files/20261222105702/final.mp4" });
  assert.deepEqual(st.見せる物(作(["s1.mp4", "s2.mp4"])),
    { 種類: "動画", 道: "/files/20261222105702/s2.mp4" });
  assert.deepEqual(st.見せる物(作(["s1_start.png", "s2_start.png"])),
    { 種類: "絵", 道: "/files/20261222105702/s2_start.png" });
  assert.equal(st.見せる物(作([])), null);
  assert.equal(st.見せる物(null), null);
});
