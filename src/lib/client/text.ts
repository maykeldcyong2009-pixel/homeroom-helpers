/** Text helpers for rendering replies. */

/**
 * Some models put their scratch work inside <think>...</think> in the answer
 * itself. Split it out so we can show it in a collapsible "Scratch work" box.
 * Works while streaming (an unclosed <think> means "still thinking").
 */
export function splitThinking(content: string): { thinking: string; answer: string } {
  const open = content.indexOf("<think>");
  if (open === -1) return { thinking: "", answer: content };
  const close = content.indexOf("</think>", open);
  if (close === -1) return { thinking: content.slice(open + 7), answer: content.slice(0, open) };
  return {
    thinking: content.slice(open + 7, close),
    answer: content.slice(0, open) + content.slice(close + 8),
  };
}

/**
 * remark-math understands $...$ and $$...$$. Many models write \( \) and \[ \],
 * so convert those (outside code blocks) before rendering.
 */
export function normalizeMath(md: string): string {
  return md
    .split(/(```[\s\S]*?```|`[^`\n]*`)/g)
    .map((part, i) => {
      if (i % 2 === 1) return part; // code: leave alone
      return part
        .replace(/\\\[([\s\S]+?)\\\]/g, (_, m) => `\n$$\n${m.trim()}\n$$\n`)
        .replace(/\\\(([\s\S]+?)\\\)/g, (_, m) => `$${m.trim()}$`);
    })
    .join("");
}
