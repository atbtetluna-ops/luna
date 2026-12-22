// スタジオ ― LUNA から「どうぶつ動画スタジオ」に動画を作らせる
//
//   流れ
//     1. LUNA に「犬の動画を作って」と話しかける
//     2. スタジオに作品を立てる（ネタ＝その頼み・うちの子＝登録ずみ・見本のリンクがあれば渡す）
//     3. スタジオから「台本を頼む文」をもらい、LUNA の頭（Codex）に台本を書かせる
//     4. その台本をスタジオに取り込み、動画を作らせる
//     5. 作っている様子は、LUNA の画面の板に出る
//
//   守り
//     ・同じパソコンの中（127.0.0.1）だけ。外へは何も出しません
//     ・スタジオが立っていないときは、何もせず「立っていません」と返します
export const 既定の口 = "http://127.0.0.1:7860";

/** 動画の頼みかどうか（スタジオへ回すかの見分け） */
export function 動画の頼みか(text) {
  const s = String(text || "");
  if (!/動画|ムービー|リール|ショート|映像|クリップ|reel|movie|video/i.test(s)) return false;
  // 「動画の台本だけ書いて」「動画のファイル名を直して」は、スタジオの仕事ではありません
  if (/台本だけ|名前を|名前の|フォルダ|ファイル名|直して|消して|まとめて|の一覧/.test(s)) return false;
  return /作って|作る|つくって|出して|生成|お願い|頼む|ほしい|撮って/.test(s);
}

/** 頼みの文から、見本の動画のリンクを拾う */
export function 見本のリンク(text) {
  const m = String(text || "").match(/https?:\/\/[^\s「」（）()]+/);
  return m ? m[0] : "";
}

/** Codex の答え（前後に文があってもよい）から、台本の JSON だけを取り出す */
export function 台本を取り出す(text) {
  const t = String(text || "");
  const 囲み = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  const 生 = 囲み ? 囲み[1] : t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1);
  if (!生.trim()) return { ok: false, why: "台本（JSON）が見つかりませんでした" };
  let 台本;
  try { 台本 = JSON.parse(生); } catch { return { ok: false, why: "台本の JSON が読めませんでした" }; }
  if (!Array.isArray(台本.shots) || !台本.shots.length) return { ok: false, why: "台本に shots（場面）がありません" };
  return { ok: true, 台本, 文: 生.trim() };
}

/** 進み具合を、画面に出す1行にする */
export function 進みの字(様子) {
  if (!様子) return "";
  if (様子.error) return `つまずきました：${様子.error}`;
  if (様子.done) return "できあがりました";
  const 場 = 様子.total ? `（${Math.min(様子.total, (様子.step || 0) + 1)}／${様子.total}場面）` : "";
  return `${様子.stage || "作っています"}${場}`;
}

/** 画面から渡ってきた道が、スタジオの「見てよいファイル」かどうか */
export function 物の道か(道) {
  return /^\/(files\/\d+\/[\w.-]+|files\/\d+\/sfx\/[\w.-]+|pets\/[\w-]+\/[\w.-]+|recipes\/[\w-]+\/[\w.-]+)$/.test(String(道 || ""));
}

/** data: で始まる絵の文字を、そのままの中身に戻す */
export function 絵をほどく(文) {
  const m = /^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(String(文 || "").trim());
  if (!m) return null;
  const 中 = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
  if (!中.length || 中.length > 12 * 1024 * 1024) return null;
  return { 種類: m[1], 中 };
}

const 繋ぐ = async (口, 道, { やり方 = "GET", 中身 = null, 待つ = 20000, とる = fetch } = {}) => {
  const r = await とる(`${String(口).replace(/\/+$/, "")}${道}`, {
    method: やり方,
    headers: 中身 ? { "Content-Type": "application/json" } : undefined,
    body: 中身 ? JSON.stringify(中身) : undefined,
    signal: AbortSignal.timeout(待つ),
  });
  const 文 = await r.text();
  let j = null;
  try { j = 文 ? JSON.parse(文) : null; } catch {}
  if (!r.ok) throw new Error(j?.error || `スタジオが断りました（${r.status}）`);
  return j;
};

/** スタジオとやり取りする道具（口は data/studio.json で替えられます） */
export function 道具(口 = 既定の口, { とる = fetch } = {}) {
  const 行く = (道, o = {}) => 繋ぐ(口, 道, { ...o, とる });
  return {
    口,
    /** 立っているか・絵と動画のAIが使えるか */
    async 様子() {
      try {
        const s = await 行く("/api/state", { 待つ: 4000 });
        return { ok: true, 立っている: true, 版: s.version || "", comfy: !!s.comfy, llm: !!s.llm, 動いている: s.job || null };
      } catch (e) {
        return { ok: false, 立っている: false, why: e?.name === "TimeoutError" ? "スタジオが返事をしません" : "スタジオが立っていません" };
      }
    },
    うちの子たち: () => 行く("/api/pets"),
    型たち: () => 行く("/api/recipes"),
    作品たち: () => 行く("/api/projects"),
    作品: id => 行く(`/api/projects/${encodeURIComponent(id)}`),
    /** 作品を立てる（台本は LUNA の頭が書くので、スタジオ側では書かせない） */
    作品を立てる: o => 行く("/api/projects", { やり方: "POST", 中身: { ...o, writer: "外", wait: true }, 待つ: 60000 }),
    頼む文: id => 行く(`/api/projects/${encodeURIComponent(id)}/prompt`),
    取り込む: (id, text) => 行く(`/api/projects/${encodeURIComponent(id)}/import`, { やり方: "POST", 中身: { text }, 待つ: 30000 }),
    作る: id => 行く(`/api/projects/${encodeURIComponent(id)}/make`, { やり方: "POST", 中身: {} }),
    止める: () => 行く("/api/stop", { やり方: "POST", 中身: {} }),
    /** 見本の動画（リンク）を読み取らせる。終わるまで待ちます */
    見本を読む: id => 行く(`/api/projects/${encodeURIComponent(id)}/readref`, { やり方: "POST", 中身: {}, 待つ: 30000 }),
    /** 新しい「うちの子」を登録する */
    子を足す: o => 行く("/api/pets", { やり方: "POST", 中身: o, 待つ: 30000 }),
    /** その子に写真を1枚足す（絵のそのままの中身） */
    子に写真: async (id, 種類, 中) => {
      const r = await とる(`${String(口).replace(/\/+$/, "")}/api/pets/${encodeURIComponent(id)}/photo`, {
        method: "POST", headers: { "Content-Type": 種類 }, body: 中, signal: AbortSignal.timeout(30000),
      });
      if (!r.ok) throw new Error(`写真を入れられませんでした（${r.status}）`);
      return { ok: true };
    },
    /** その子の見た目を、写真からAIに書かせる（絵の手本になります） */
    子の見た目: id => 行く(`/api/pets/${encodeURIComponent(id)}/describe`, { やり方: "POST", 中身: {}, 待つ: 120000 }),
    /** スタジオのファイル（動画・絵）をそのまま取る（見ている間ずっと流れるので、時間の区切りは付けません） */
    物: (道, 見出し = {}, 印 = undefined) => とる(`${String(口).replace(/\/+$/, "")}${道}`, { headers: 見出し, signal: 印 }),
  };
}

/** 作品の中のファイルから、いま見せるとよい1枚（できた動画か、いちばん先の場面の絵）を選ぶ */
export function 見せる物(作) {
  const files = (作?.files || []);
  const id = 作?.project?.id || "";
  const 道 = f => `/files/${id}/${f}`;
  if (files.includes("final.mp4")) return { 種類: "動画", 道: 道("final.mp4") };
  if (files.includes("final_auto.mp4")) return { 種類: "動画", 道: 道("final_auto.mp4") };
  const 場面 = files.filter(f => /^s\d+\.mp4$/.test(f)).sort().pop();
  if (場面) return { 種類: "動画", 道: 道(場面) };
  const 絵 = files.filter(f => /^s\d+_start\.png$/.test(f)).sort().pop()
    || files.filter(f => /^s\d+_sheet\.jpg$/.test(f)).sort().pop();
  if (絵) return { 種類: "絵", 道: 道(絵) };
  return null;
}
