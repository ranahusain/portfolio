import { dateText, rangeText, schemas } from '@portfolio/content';
import { strFromU8, strToU8, unzip, zip } from 'fflate';
import { titleOf, whatOf } from './names.ts';
import type { Item, Media, Message, State } from './types.ts';

const mark = 'portfolio-backup';
type Inside = { is: typeof mark; made: string; items: Item[]; media: Media[]; messages: Message[] };

const words = (value: unknown): string[] => {
  if (typeof value === 'string')
    return value.length > 1 && !/^#|^[0-9a-f-]{36}$/i.test(value) ? [value] : [];
  if (!value || typeof value !== 'object') return [];
  return Object.values(value).flatMap(words);
};
/** Your words in a plain page, so the file is useful without this admin. */
function readable(items: Item[]): string {
  const lines = items
    .filter((i) => !['theme', 'movement', 'section', 'settings', 'sharing'].includes(i.kind))
    .map((i) => {
      const { data } = i as Item<'role'>;
      const when =
        i.kind === 'role'
          ? rangeText(data.start, data.end)
          : i.kind === 'milestone' && (i as Item<'milestone'>).data.date
            ? dateText((i as Item<'milestone'>).data.date as never)
            : '';
      const name = titleOf(i, items);
      const rest = words(i.data).filter((w) => w !== name && w.includes(' '));
      return [`${whatOf(i.kind)}: ${name}`, when, ...rest].filter(Boolean).join('\n');
    });
  return lines.join('\n\n');
}

export type Parts = { text: boolean; pictures: boolean; messages: boolean };
const ending = (type: string) =>
  ({
    'image/webp': 'webp',
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/svg+xml': 'svg',
    'application/pdf': 'pdf',
  })[type.split(';')[0] ?? ''] ?? 'bin';

export async function makeFile(state: State, parts: Parts): Promise<Blob> {
  const files: Record<string, Uint8Array> = {};
  const media: Media[] = [];
  if (parts.pictures) {
    for (const m of state.media) {
      const answer = await fetch(m.path);
      if (!answer.ok) throw new Error(`“${m.name}” could not be read.`);
      const blob = await answer.blob();
      const path = `files/${m.id}.${ending(blob.type)}`;
      files[path] = new Uint8Array(await blob.arrayBuffer());
      media.push({ ...m, path, sizes: [] });
    }
  }
  const inside: Inside = {
    is: mark,
    made: new Date().toISOString(),
    items: parts.text ? state.draft : [],
    media,
    messages: parts.messages ? state.messages : [],
  };
  files['content.json'] = strToU8(JSON.stringify(inside, null, 2));
  if (parts.text) files['your-words.txt'] = strToU8(readable(state.draft));
  const done = await new Promise<Uint8Array<ArrayBuffer>>((ok, no) =>
    zip(files, { level: 6 }, (e, data) => (e ? no(e) : ok(data as Uint8Array<ArrayBuffer>))),
  );
  return new Blob([done], { type: 'application/zip' });
}

const types: Record<string, string> = {
  webp: 'image/webp',
  png: 'image/png',
  jpg: 'image/jpeg',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
};
const asAddress = (data: Uint8Array, type: string) =>
  new Promise<string>((ok, no) => {
    const reader = new FileReader();
    reader.onload = () => ok(String(reader.result));
    reader.onerror = () => no(reader.error);
    reader.readAsDataURL(new Blob([data as Uint8Array<ArrayBuffer>], { type }));
  });

/** Reads a file made by "Download everything". Null when it is something else. */
export async function readFile(
  file: File,
): Promise<{ items: Item[]; media: Media[]; made: string } | null> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const files = await new Promise<Record<string, Uint8Array>>((ok, no) =>
      unzip(bytes, (e, data) => (e ? no(e) : ok(data))),
    );
    const content = files['content.json'];
    if (!content) return null;
    const inside = JSON.parse(strFromU8(content)) as Inside;
    if (inside.is !== mark || !Array.isArray(inside.items) || !inside.items.length) return null;
    // Every item must still follow the rules of its kind.
    const items = inside.items.map((i) => {
      const data = schemas[i.kind].parse(i.data);
      return { ...i, data } as Item;
    });
    const media: Media[] = [];
    for (const m of inside.media) {
      const data = files[m.path];
      const type = types[m.path.split('.').at(-1) ?? ''];
      if (data && type) media.push({ ...m, path: await asAddress(data, type) });
    }
    return { items, media, made: inside.made };
  } catch {
    return null;
  }
}
