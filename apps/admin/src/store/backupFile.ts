import { dateText, rangeText, schemas } from '@portfolio/content';
import { strFromU8, strToU8, unzip, type Zippable, zip } from 'fflate';
import { titleOf, whatOf } from './names.ts';
import type { Item, Media, Message, State } from './types.ts';

const mark = 'portfolio-backup';
type Inside = {
  is: typeof mark;
  made: string;
  items: Item[];
  notes?: State['notes'];
  media: Media[];
  messages: Message[];
  /** Files that came in later versions of this admin. Older backups don't have them. */
  moved?: State['moved'];
  resumes?: { name: string; fileName: string; main: boolean; path: string }[];
};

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

async function read(path: string, name: string) {
  const answer = await fetch(path);
  if (!answer.ok) throw new Error(`“${name}” could not be read.`);
  const blob = await answer.blob();
  return { type: blob.type, data: new Uint8Array(await blob.arrayBuffer()) };
}
const lettersOf = (messages: Message[]) =>
  messages
    .map((m) =>
      [
        `${m.when.slice(0, 16).replace('T', ' ')} UTC, ${m.name}, ${m.email}`,
        ...m.about.map(([question, answer]) => `${question}: ${answer}`),
        ...m.text,
      ].join('\n'),
    )
    .join('\n\n----\n\n');

/** One .zip with everything. step says how many files are in so far. */
export async function makeFile(
  state: State,
  parts: Parts,
  step: (done: number, all: number) => void = () => {},
): Promise<Blob> {
  const files: Zippable = {};
  // Pictures and PDFs are small already. Making them smaller again only takes time.
  const asIs = (data: Uint8Array): [Uint8Array, { level: 0 }] => [data, { level: 0 }];
  const media: Media[] = [];
  const resumes: Inside['resumes'] = [];
  if (parts.pictures) {
    const names = new Set<string>();
    const jobs = [
      ...state.media.map((m) => async () => {
        const { type, data } = await read(m.path, m.name);
        const path = `files/${m.id}.${ending(type)}`;
        files[path] = asIs(data);
        media.push({ ...m, path, sizes: [] });
      }),
      ...state.resumes.map((r) => {
        // Two versions can have the same file name.
        let name = r.fileName;
        for (let n = 2; names.has(name); n++) name = r.fileName.replace(/\.pdf$/, `-${n}.pdf`);
        names.add(name);
        const path = `resumes/${name}`;
        resumes.push({ name: r.name, fileName: r.fileName, main: r.main, path });
        return async () => {
          const { data } = await read(`/api/admin/resumes/${r.id}/file`, r.name);
          files[path] = asIs(data);
        };
      }),
    ];
    const all = jobs.length;
    let done = 0;
    step(0, all);
    // Six at a time, like a browser does by itself.
    const worker = async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        await job();
        step(++done, all);
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
  }
  const inside: Inside = {
    is: mark,
    made: new Date().toISOString(),
    items: parts.text ? state.draft : [],
    ...(parts.text && { notes: state.notes, moved: state.moved }),
    media,
    resumes,
    messages: parts.messages ? state.messages : [],
  };
  files['content.json'] = strToU8(JSON.stringify(inside, null, 2));
  if (parts.text) files['your-words.txt'] = strToU8(readable(state.draft));
  if (parts.messages) files['your-messages.txt'] = strToU8(lettersOf(state.messages));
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
export async function readFile(file: File): Promise<{
  items: Item[];
  media: Media[];
  notes: State['notes'];
  made: string;
  moved: State['moved'];
  resumes: { name: string; fileName: string; main: boolean; file: File }[];
} | null> {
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
    const resumes = (inside.resumes ?? []).flatMap(({ path, ...r }) => {
      const data = files[path] as Uint8Array<ArrayBuffer> | undefined;
      return data
        ? [{ ...r, file: new File([data], r.fileName, { type: 'application/pdf' }) }]
        : [];
    });
    const { notes = {}, moved = [], made } = inside;
    return { items, media, notes, made, moved, resumes };
  } catch {
    return null;
  }
}
