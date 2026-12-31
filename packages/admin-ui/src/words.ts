import { readParts, type Word } from '@portfolio/content';

const safe = (text: string) =>
  text.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c,
  );

const html = (words: Word[]): string =>
  words
    .map((w) => {
      if (w.is === 'text') return safe(w.text);
      const inside = html(w.words);
      if (w.is === 'link') return `<a href="${safe(w.href)}">${inside}</a>`;
      return w.is === 'bold' ? `<b>${inside}</b>` : `<i>${inside}</i>`;
    })
    .join('');

/** Saved words, as the editor shows them. */
export const toHtml = (text: string) =>
  readParts(text)
    .map((p) =>
      p.is === 'list'
        ? `<ul>${p.lines.map((l) => `<li>${html(l)}</li>`).join('')}</ul>`
        : p.lines.map((l) => `<div>${html(l) || '<br>'}</div>`).join(''),
    )
    .join('');

const around = (text: string, mark: string) => {
  const [, before = '', middle = '', after = ''] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? [];
  return middle ? before + mark + middle + mark + after : text;
};

/** What the editor shows, as words to save. */
export function toWords(box: Node): string {
  const lines: string[] = [''];
  const add = (text: string) => {
    lines[lines.length - 1] += text;
  };
  const fresh = () => lines.at(-1) !== '' && lines.push('');
  const inline = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    const text = [...node.childNodes].map(inline).join('');
    if (node.nodeName === 'B' || node.nodeName === 'STRONG') return around(text, '**');
    if (node.nodeName === 'I' || node.nodeName === 'EM') return around(text, '*');
    const href = node.nodeName === 'A' && (node as Element).getAttribute('href');
    return href && text ? `[${text}](${href})` : text;
  };
  const visit = (node: Node) => {
    for (const child of node.childNodes) {
      if (child.nodeName === 'BR') lines.push('');
      else if (child.nodeName === 'LI') {
        fresh();
        add(`- ${inline(child)}`);
      } else if (['DIV', 'P', 'UL', 'OL'].includes(child.nodeName)) {
        fresh();
        visit(child);
        fresh();
      } else add(inline(child));
    }
  };
  visit(box);
  return lines
    .join('\n')
    .replace(/\u00a0/g, ' ')
    .trimEnd();
}
