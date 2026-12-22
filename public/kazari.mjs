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

/** 返事の文を、画面に出せる形にして返す */
export function 文を飾る(文) {
  const 塊 = [];
  let s = String(文 ?? "").replace(/```[^\n]*\n?([\s\S]*?)```/g, (_, 中) => {
    塊.push(中.replace(/\n$/, ""));
    return `\u0000${塊.length - 1}\u0000`;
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

  return 出.join("").replace(/\u0000(\d+)\u0000/g, (_, i) => `<pre><code>${esc(塊[Number(i)])}</code></pre>`);
}
