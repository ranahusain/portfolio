/**
 * Text is saved as plain words with a few marks: **bold**, *italic*, [text](address) and lines
 * that start with "- ". Nothing else is possible, so there is no HTML to clean.
 */

export type Word =
  | { is: 'text'; text: string }
  | { is: 'bold'; words: Word[] }
  | { is: 'italic'; words: Word[] }
  | { is: 'link'; words: Word[]; href: string };
export type Part = { is: 'text' | 'list'; lines: Word[][] };

const mark =
  /\*\*(?<bold>.+?)\*\*|\*(?<italic>[^\s*][^*]*?)\*|\[(?<text>[^\]]+)\]\((?<href>(?:https?:\/\/|mailto:|\/)[^\s)]*)\)/;

export function readWords(line: string): Word[] {
  const found = mark.exec(line);
  if (!found?.groups) return line ? [{ is: 'text', text: line }] : [];
  const { bold, italic, text, href } = found.groups;
  const before = line.slice(0, found.index);
  const inside: Word = bold
    ? { is: 'bold', words: readWords(bold) }
    : italic
      ? { is: 'italic', words: readWords(italic) }
      : { is: 'link', words: readWords(text ?? ''), href: href ?? '' };
  return [
    ...(before ? [{ is: 'text', text: before } as const] : []),
    inside,
    ...readWords(line.slice(found.index + found[0].length)),
  ];
}

export function readParts(text: string): Part[] {
  const parts: Part[] = [];
  for (const line of text.split('\n')) {
    const is = line.startsWith('- ') ? 'list' : 'text';
    const words = readWords(is === 'list' ? line.slice(2) : line);
    const last = parts.at(-1);
    if (last?.is === is) last.lines.push(words);
    else parts.push({ is, lines: [words] });
  }
  return parts;
}
