// insta.mjs — インスタ（Instagram）とのつなぎ。
//   できること
//     ・つながっているか・フォロワーの数を見る
//     ・投稿ごとの数字（見られた数・いいね・コメント・保存・シェア）を読む
//     ・コメントと、DM 代わりの問い合わせ（コメントの中の質問）を拾う
//     ・見てくれた人の国ぐに・年ごろを読む
//     ・できた動画を、リールとして投稿する（人が「投稿していいよ」と言ったときだけ）
//
//   守り
//     ・鍵（長期のアクセストークン）は、このパソコンの data/insta.json にだけ置きます
//     ・投稿は、必ず人が「いいよ」と言ってから。ひとりでに投稿はしません
//     ・読むだけの呼び出しと、投稿する呼び出しを分けてあります
const 版 = "v21.0";
const 元 = `https://graph.facebook.com/${版}`;

/** 返事の中の鍵を伏せる（記録や画面に出すとき用） */
export function 鍵を伏せる(文) {
  return String(文 || "").replace(/(access_token=)[\w.-]+/g, "$1＊＊＊");
}

/** 鍵の形だけ見る（本物かどうかは、つないでみないと分かりません） */
export const 鍵らしいか = s => /^[A-Za-z0-9_.-]{40,}$/.test(String(s || "").trim());

const 取る = async (道, { とる = fetch, 待つ = 20000, やり方 = "GET", 中身 = null } = {}) => {
  const r = await とる(道, {
    method: やり方,
    body: 中身 || undefined,
    signal: AbortSignal.timeout(待つ),
  });
  const 文 = await r.text();
  let j = null;
  try { j = 文 ? JSON.parse(文) : null; } catch {}
  if (!r.ok || j?.error) throw new Error(鍵を伏せる(j?.error?.message || `インスタが断りました（${r.status}）`));
  return j || {};
};

/** 数字を読みやすい字にする（1234 → 1,234） */
export const 数の字 = n => Number(n || 0).toLocaleString("ja-JP");

/** 昨日の数字から、画面と会話に出すまとめの文を組み立てる */
export function まとめの文(ま) {
  if (!ま) return "";
  const 行 = [];
  行.push(`昨日は ${数の字(ま.見られた)} 人に見てもらいました（フォロワー外 ${数の字(ま.外から)} 人）。`);
  if (ま.いいね || ま.コメント) 行.push(`いいね ${数の字(ま.いいね)}・コメント ${数の字(ま.コメント)}・保存 ${数の字(ま.保存)}。`);
  if (ま.国ぐに?.length) 行.push(`よく見てくれた国：${ま.国ぐに.slice(0, 5).map(x => `${x.名前} ${数の字(x.数)}`).join("・")}。`);
  if (ま.伸びた) 行.push(`いちばん伸びたのは「${ま.伸びた.題}」（${数の字(ま.伸びた.見られた)} 人）。`);
  if (ま.問い合わせ?.length) 行.push(`問い合わせらしいコメントが ${ま.問い合わせ.length} 件ありました。`);
  return 行.join("\n");
}

/** コメントの中から、問い合わせらしいものを拾う */
export function 問い合わせを拾う(コメントたち = []) {
  const しるし = /[?？]|いくら|値段|価格|どこで|買え|購入|依頼|問い合わせ|相談|教えて|how much|where|dm/i;
  return コメントたち.filter(c => しるし.test(String(c.text || "")));
}

/** インスタとやり取りする道具 */
export function 道具({ 鍵 = "", アカウント = "", とる = fetch } = {}) {
  const 問 = (道, 追加 = "") => `${元}/${道}?access_token=${encodeURIComponent(鍵)}${追加}`;
  const 行く = (道, 追加) => 取る(問(道, 追加), { とる });
  return {
    アカウント,
    /** つながっているか・だれのアカウントか */
    async 様子() {
      if (!鍵 || !アカウント) return { ok: false, 立っている: false, why: "鍵とアカウントIDがまだ入っていません" };
      try {
        const j = await 行く(アカウント, "&fields=username,followers_count,media_count,profile_picture_url");
        return { ok: true, 立っている: true, 名前: j.username || "", フォロワー: j.followers_count || 0, 投稿の数: j.media_count || 0, 顔: j.profile_picture_url || "" };
      } catch (e) { return { ok: false, 立っている: false, why: e?.message || String(e) }; }
    },
    /** 最近の投稿（新しい順） */
    投稿たち: (数 = 12) => 行く(`${アカウント}/media`, `&limit=${数}&fields=id,caption,media_type,permalink,timestamp,like_count,comments_count,thumbnail_url,media_url`),
    /** その投稿の数字 */
    投稿の数字: id => 行く(`${id}/insights`, "&metric=reach,likes,comments,saved,shares,total_interactions"),
    /** その投稿のコメント */
    コメントたち: id => 行く(`${id}/comments`, "&fields=text,username,timestamp,like_count&limit=50"),
    /** 見てくれた人の国ぐに */
    国ぐに: () => 行く(`${アカウント}/insights`, "&metric=follower_demographics&period=lifetime&metric_type=total_value&breakdown=country"),
    /** アカウント全体の、ここ何日かの数字 */
    この頃: (日 = 1) => 行く(`${アカウント}/insights`, `&metric=reach,profile_views,accounts_engaged&period=day&metric_type=total_value&since=${Math.floor(Date.now() / 1000) - 日 * 86400}&until=${Math.floor(Date.now() / 1000)}`),
    /** リールとして投稿する（1）置き場を作る → （2）できるまで待つ → （3）出す */
    async リールを出す({ 動画の道, 説明 = "", 待てる = 10 * 60_000 }) {
      const 立 = await 取る(問(`${アカウント}/media`, `&media_type=REELS&video_url=${encodeURIComponent(動画の道)}&caption=${encodeURIComponent(説明)}`), { とる, やり方: "POST", 待つ: 60000 });
      const 入れ物 = 立?.id;
      if (!入れ物) throw new Error("インスタが入れ物を作れませんでした");
      const 終わり = Date.now() + 待てる;
      let できた = false;
      while (Date.now() < 終わり) {
        await new Promise(r => setTimeout(r, 5000));
        const s = await 行く(入れ物, "&fields=status_code,status");
        if (s.status_code === "FINISHED") { できた = true; break; }
        if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error(`インスタが動画を受け取れませんでした（${s.status || s.status_code}）`);
      }
      // 待ち切れなかったときに、まだできていない物を出そうとしない
      if (!できた) throw new Error(`インスタが動画を読み込み終わりませんでした（${Math.round(待てる / 60000)}分待ちました）。もう一度ためしてください`);
      const 出 = await 取る(問(`${アカウント}/media_publish`, `&creation_id=${encodeURIComponent(入れ物)}`), { とる, やり方: "POST", 待つ: 60000 });
      if (!出?.id) throw new Error("インスタが投稿を出せませんでした");
      return { ok: true, id: 出.id };
    },
  };
}

/** 投稿たち・コメント・国ぐにから、まとめに使う数字を組み立てる */
export function 数字をまとめる({ 投稿たち = [], 数字たち = {}, コメントたち = [], 国 = [], この頃 = {} } = {}) {
  const 値 = (id, 名) => (数字たち[id]?.data || []).find(x => x.name === 名)?.values?.[0]?.value || 0;
  let 見られた = 0, いいね = 0, コメント = 0, 保存 = 0, 伸びた = null;
  for (const m of 投稿たち) {
    const r = 値(m.id, "reach");
    見られた += r;
    いいね += 値(m.id, "likes") || m.like_count || 0;
    コメント += 値(m.id, "comments") || m.comments_count || 0;
    保存 += 値(m.id, "saved");
    if (!伸びた || r > 伸びた.見られた) 伸びた = { 題: String(m.caption || "").split("\n")[0].slice(0, 30) || "名なし", 見られた: r, 道: m.permalink || "" };
  }
  const 全体 = (この頃?.data || []).find(x => x.name === "reach")?.total_value?.value;
  return {
    見られた: 全体 ?? 見られた,
    外から: Math.max(0, (全体 ?? 見られた) - いいね * 0),   // フォロワー外の数は、取れないときは見られた数のまま
    いいね, コメント, 保存, 伸びた,
    国ぐに: 国.map(x => ({ 名前: x.名前 || x.name || "", 数: x.数 ?? x.value ?? 0 })).sort((a, b) => b.数 - a.数),
    問い合わせ: 問い合わせを拾う(コメントたち),
  };
}

/** 国ぐにの生の返事から、名前と数の並びにする */
export function 国をほどく(j) {
  const 中 = j?.data?.[0]?.total_value?.breakdowns?.[0]?.results || [];
  return 中.map(x => ({ 名前: x.dimension_values?.[0] || "", 数: x.value || 0 })).filter(x => x.名前);
}

/**
 * 投稿の文（キャプション）を組み立てる。
 *   ひな形の {題} のところに、動画の題名が入ります。ハッシュタグは後ろに付けます。
 *   インスタの上限は 2200 字なので、そこで切ります。
 */
export function 説明を作る({ 題 = "", ひな形 = "", ハッシュタグ = "" } = {}) {
  const 題名 = String(題 || "").trim();
  const 本文 = String(ひな形 || "{題}").replace(/\{題\}/g, 題名).trim();
  const 札 = String(ハッシュタグ || "")
    .split(/[\s　]+/).map(s => s.trim()).filter(Boolean)
    .map(s => (s.startsWith("#") ? s : `#${s}`));
  return [本文, 札.join(" ")].filter(Boolean).join("\n\n").slice(0, 2200);
}
