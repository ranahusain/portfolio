import { schemas } from '@portfolio/content';
import { nameFor } from './names.ts';
import { same } from './paths.ts';
import type { Backup, Item, Media, Message, Resume, State, Trashed, Version } from './types.ts';

/** How the admin's state and the rows of the database become each other. No internet in here. */

/** One item as it is saved, wherever it is: in the draft or in the trash. */
export type Saved = Omit<Item, 'kind' | 'data'> & {
  kind: Item['kind'];
  data: Item['data'];
  note: string;
  deleted: string | null;
};
export type Known = { row: Saved | null; revision: number };
/** An edit that the server doesn't have yet. Without a row, the item is gone for good. */
export type Waiting = { id: string; row: Saved | null; base: Saved | null; revision: number };

export type ServerItem = Saved & {
  revision: number;
  edited: string;
  published: true | Item | null;
};
export type ServerFile = Omit<Media, 'type'> & { mime: string; deleted: string | null };
/** All versions, also the ones in the trash, and the downloads of this month. */
export type ServerResumes = { list: Resume[]; month: number };
export type Content = {
  items: ServerItem[];
  media: ServerFile[];
  moved: State['moved'];
  versions: Version[];
  resumes: ServerResumes;
  messages: { list: ServerMessage[]; months: number | null };
  link: { code: string; until: string } | null;
  backups: Backup[];
  /** What goes live later. fine: every planned version has pages that are still good. */
  plans: { fine: boolean; list: { id: string; at: string; made: string }[] };
  links: { address: string; found: string; at: string }[];
  prefs: State['prefs'] | null;
  /** There is a password for visitors, for while the site is private. */
  sitePassword: boolean | null;
};

const iso = (time: string) => new Date(time).toISOString();

/** Reads a row from the server. Fields that are newer than the row get their normal value. */
export function readRow(from: ServerItem): Saved | null {
  const read = schemas[from.kind]?.safeParse(from.data);
  if (!read?.success) return null;
  const { id, kind, parent_id, slug, position, hidden, note, deleted } = from;
  return {
    id,
    kind,
    parent_id,
    slug,
    position,
    hidden,
    data: read.data as Item['data'],
    note,
    deleted: deleted && iso(deleted),
  };
}

const itemOf = ({ note: _, deleted: __, ...item }: Saved) => item as Item;

export function rowsOf({ draft, trash, notes }: Pick<State, 'draft' | 'trash' | 'notes'>) {
  const rows = new Map<string, Saved>();
  const add = (i: Item, deleted: string | null) =>
    rows.set(i.id, { ...i, note: notes[i.id] ?? '', deleted });
  for (const t of trash) for (const i of t.items ?? []) add(i, t.when);
  for (const i of draft) add(i, null);
  return rows;
}

const alike = (a: Saved | null, b: Saved | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    Boolean(a.deleted) === Boolean(b.deleted) &&
    same({ ...a, deleted: null }, { ...b, deleted: null }));

/** Everything that is different from what the server has. */
export function waitingIn(rows: Map<string, Saved>, known: Map<string, Known>): Waiting[] {
  const list: Waiting[] = [];
  for (const [id, row] of rows) {
    const k = known.get(id);
    if (!alike(row, k?.row ?? null)) {
      list.push({ id, row, base: k?.row ?? null, revision: k?.revision ?? 0 });
    }
  }
  for (const [id, { row, revision }] of known) {
    if (row && !rows.has(id)) list.push({ id, row: null, base: row, revision });
  }
  return list;
}

/** Joins edits from two places when they touch different fields. Null when somebody has to choose. */
export function join(base: Saved | null, mine: Saved | null, theirs: Saved): Saved | null {
  if (!base || !mine) return null;
  const merge = (b: object, m: object, t: object): object | null => {
    const next: Record<string, unknown> = { ...t };
    for (const key of Object.keys(m)) {
      const [was, a, c] = [b, m, t].map((o) => (o as Record<string, unknown>)[key]);
      if (key === 'data' || same(a, was) || same(a, c)) continue;
      if (!same(c, was)) return null;
      next[key] = a;
    }
    return next;
  };
  const row = merge(base, mine, theirs);
  const data = merge(base.data, mine.data, theirs.data);
  return row && data && ({ ...row, data } as Saved);
}

/** Puts rows back in the draft and the trash. What was deleted together comes back together. */
export function partsOf(rows: Iterable<Saved>) {
  const draft: Item[] = [];
  const notes: State['notes'] = {};
  const gone = new Map<string, Saved>();
  for (const row of rows) {
    if (row.note) notes[row.id] = row.note;
    if (row.deleted) gone.set(row.id, row);
    else draft.push(itemOf(row));
  }
  const all = [...draft, ...[...gone.values()].map(itemOf)];
  const inside = (id: string, when: string | null): Saved[] =>
    [...gone.values()]
      .filter((r) => r.parent_id === id && r.deleted === when)
      .flatMap((r) => [r, ...inside(r.id, when)]);
  const trash = [...gone.values()]
    .filter((r) => !r.parent_id || gone.get(r.parent_id)?.deleted !== r.deleted)
    .map(
      (r): Trashed => ({
        id: r.id,
        when: r.deleted ?? '',
        ...nameFor(all)(itemOf(r)),
        items: [r, ...inside(r.id, r.deleted)].map(itemOf),
      }),
    );
  return { draft, notes, trash };
}

/* Files ------------------------------------------------------------------- */

export type FileEdit = Pick<Media, 'id' | 'name' | 'description' | 'focus_x' | 'focus_y'> & {
  deleted: string | null;
};
/** Files that were only added on this device have their picture inside their address. */
export const onlyHere = (m: Media) => /^(data|blob):/.test(m.path);

export function readFile({ mime, deleted, ...file }: ServerFile): {
  media: Media;
  deleted: string;
} {
  const at = (path: string) => `/photos/${path}`;
  const type = !mime.startsWith('image/')
    ? 'file'
    : // Files you uploaded have their own folder. The first pictures have names I chose.
      (file.path.startsWith('up/') && !/screen/i.test(file.name)) ||
        /portrait|photo|list|certificate/i.test(file.name)
      ? 'photo'
      : 'screenshot';
  const sizes = file.sizes.map((s) => ({ width: s.width, path: at(s.path) }));
  return {
    media: { ...file, type, sizes, path: at(file.path) },
    deleted: deleted ? iso(deleted) : '',
  };
}
export function filesOf({ media, trash }: Pick<State, 'media' | 'trash'>) {
  const files = new Map<string, FileEdit>();
  const add = (m: Media, deleted: string | null) =>
    files.set(m.id, {
      id: m.id,
      name: m.name,
      description: m.description,
      focus_x: m.focus_x,
      focus_y: m.focus_y,
      deleted,
    });
  for (const t of trash) if (t.media) add(t.media, t.when);
  for (const m of media) add(m, null);
  return files;
}

/* Messages ---------------------------------------------------------------- */

export type MessageEdit = Pick<Message, 'id' | 'label' | 'saved' | 'note'> & {
  spam: boolean;
  read: boolean;
  archived: boolean;
  replied: string | null;
  deleted: string | null;
};
export type ServerMessage = Omit<MessageEdit, 'label'> & {
  label: string | null;
  name: string;
  email: string;
  body: string;
  answers: Record<string, string>;
  when: string;
  alert: string | null;
};
export function readMessage(from: ServerMessage): Message {
  const { id, name, email, body, saved, note, alert } = from;
  const text = body.split(/\n{2,}/).filter((p) => p.trim());
  const used = new Set([name, email, body, ...text]);
  return {
    id,
    name,
    email,
    text,
    about: Object.entries(from.answers).filter(
      ([, a]) => a && !used.has(a) && !body.includes(a) && !name.includes(a),
    ),
    when: iso(from.when),
    label: from.label ?? 'Other',
    unread: !from.read,
    saved,
    replied: Boolean(from.replied),
    ...(from.replied && { repliedOn: iso(from.replied) }),
    place: from.spam ? 'spam' : from.archived ? 'archive' : 'inbox',
    note,
    alert,
  };
}
export function messagesOf({ messages, trash }: Pick<State, 'messages' | 'trash'>) {
  const edits = new Map<string, MessageEdit>();
  const add = (m: Message, deleted: string | null) =>
    edits.set(m.id, {
      id: m.id,
      label: m.label,
      saved: m.saved,
      note: m.note,
      spam: m.place === 'spam',
      archived: m.place === 'archive',
      read: !m.unread,
      replied: m.replied ? (m.repliedOn ?? m.when) : null,
      deleted,
    });
  for (const t of trash) if (t.message) add(t.message, t.when);
  for (const m of messages) add(m, null);
  return edits;
}
