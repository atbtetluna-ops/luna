// 返事の飾り。Codex の返事にまざる記号（** ` [名](道) - など）を、読みやすい形に直します。
//   外の文字は必ず先に字に逃がす（esc）ので、ここで作った札だけが画面の作りになります。
//   画面でも node のテストでも同じものを使うため、1つのファイルに分けてあります。
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** 1行ぶんの中の記号を直す（すでに字に逃がしたあとの文字に当てる） */
function 行の中(s) {
  return s
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, 名, 道) => `<span class="michi" title="${道}">${名}</span>`);
}

/** スタジオの中の、見てよいファイルの道かどうか */
export const 物の道か = 道 =>
  /^\/(files\/\d+\/[\w.-]+|pets\/[\w-]+\/[\w.-]+|recipes\/[\w-]+\/[\w.-]+)$/.test(String(道 || ""));

/** [[物:動画:/files/…/final.mp4]] を、その場で見られる動画・絵にする */
export function 物の札(種類, 道) {
  if (!物の道か(道)) return "";
  const 先 = `/api/スタジオの物?道=${encodeURIComponent(道)}`;
  return 種類 === "動画"
    ? `<div class="mikata"><video src="${esc(先)}" controls playsinline preload="metadata"></video></div>`
    : `<div class="mikata"><img src="${esc(先)}" alt="できた絵"></div>`;
}

/** [[きく:投稿:〈作品id〉]]・[[きく:作る:〈案id〉]] を、その場で答えられる問いにする */
const 問いの言葉 = {
  投稿: { 文: "インスタに出しますか", はい: "出す", いいえ: "やめておく" },
  作る: { 文: "この案で作りますか", はい: "作る", いいえ: "ほかの案にする" },
};
export function 問いの札(種類, id) {
  const 言 = 問いの言葉[種類];
  if (!言 || !/^[\w-]{1,40}$/.test(String(id || ""))) return "";
  return `<span class="kiku" data-きく="${esc(種類)}" data-id="${esc(id)}">${言.文}
    <button type="button" class="pill strong" data-こたえ="はい">${言.はい}</button>
    <button type="button" class="pill" data-こたえ="いいえ">${言.いいえ}</button></span>`;
}

/** 返事の文を、画面に出せる形にして返す */
export function 文を飾る(文) {
  const 塊 = [];
  let s = String(文 ?? "").replace(/```[^\n]*\n?([\s\S]*?)```/g, (_, 中) => {
    塊.push(中.replace(/\n$/, ""));
    return `\u0000${塊.length - 1}\u0000`;
  });
  const 物たち = [];
  s = s.replace(/\[\[物:(動画|絵):([^\]]+)\]\]/g, (丸, 種, 道) => {
    const 札 = 物の札(種, 道.trim());
    if (!札) return "";
    物たち.push(札);
    return `\u0001${物たち.length - 1}\u0001`;
  });
  s = s.replace(/\[\[きく:([^:\]]+):([^\]]+)\]\]/g, (丸, 種, id) => {
    const 札 = 問いの札(種, id.trim());
    if (!札) return "";
    物たち.push(札);
    return `\u0001${物たち.length - 1}\u0001`;
  });
  s = esc(s);

  const 出 = [];
  let 並び = null;                      // いま箇条書きの途中かどうか
  const 閉じる = () => { if (並び) { 出.push(`</${並び}>`); 並び = null; } };
  for (const 行 of s.split("\n")) {
    const 点 = 行.match(/^\s*[-*・]\s+(.*)$/);
    const 番 = 行.match(/^\s*\d+[.)]\s+(.*)$/);
    const 見 = 行.match(/^#{1,6}\s+(.*)$/);
    if (点 || 番) {
      const 種 = 点 ? "ul" : "ol";
      if (並び !== 種) { 閉じる(); 出.push(`<${種}>`); 並び = 種; }
      出.push(`<li>${行の中((点 || 番)[1])}</li>`);
      continue;
    }
    閉じる();
    if (見) { 出.push(`<b class="midashi">${行の中(見[1])}</b>`); continue; }
    if (!行.trim()) { 出.push("<br>"); continue; }
    出.push(`<div>${行の中(行)}</div>`);
  }
  閉じる();

  return 出.join("")
    .replace(/\u0000(\d+)\u0000/g, (_, i) => `<pre><code>${esc(塊[Number(i)])}</code></pre>`)
    .replace(/\u0001(\d+)\u0001/g, (_, i) => 物たち[Number(i)] || "");
}
