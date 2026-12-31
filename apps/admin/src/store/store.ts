import {
  type Content,
  type Kind,
  type Link,
  parents,
  pointers,
  review,
  type Site,
  schemas,
} from '@portfolio/content';
import { useSyncExternalStore } from 'react';
import { unreadable } from './contrast.ts';
import { exampleMessages, exampleTrash } from './examples.ts';
import { fromSite } from './fromSite.ts';
import { forget, keep, readKept } from './keep.ts';
import { at, put, same } from './paths.ts';
import type { Item, Media, State, Trashed, Version } from './types.ts';

type Extra = {
  loading: 'loading' | 'ready' | 'failed';
  saving: 'saved' | 'saving' | 'failed';
  /** Another tab saved something else. */
  elsewhere: State | null;
  canUndo: boolean;
  canRedo: boolean;
};
const nothing: State = {
  draft: [],
  live: [],
  media: [],
  messages: [],
  trash: [],
  versions: [],
  backups: [],
  resumes: [],
  schedule: {},
  moved: [],
  notes: {},
  edited: {},
  prefs: {},
};

let state: State = nothing;
let extra: Extra = {
  loading: 'loading',
  saving: 'saved',
  elsewhere: null,
  canUndo: false,
  canRedo: false,
};
let whole = { ...state, ...extra };
const listeners = new Set<() => void>();
const tell = () => {
  whole = { ...state, ...extra };
  for (const l of listeners) l();
};
const setExtra = (next: Partial<Extra>) => {
  extra = { ...extra, ...next };
  tell();
};

export const useStore = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => whole,
  );
export const getState = () => whole;

/* Saving in this browser -------------------------------------------------- */

const channel =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('admin-trial');
let timer: ReturnType<typeof setTimeout> | undefined;

async function save() {
  try {
    await keep(state);
    setExtra({ saving: 'saved' });
    channel?.postMessage('saved');
  } catch {
    setExtra({ saving: 'failed' });
  }
}
export const saveNow = () => {
  clearTimeout(timer);
  setExtra({ saving: 'saving' });
  return save();
};
const saveSoon = () => {
  clearTimeout(timer);
  timer = setTimeout(save, 500);
};
channel?.addEventListener('message', async () => {
  const other = await readKept();
  if (other && !same(other, state)) setExtra({ elsewhere: other });
});
/** Two tabs changed things. Keeps one of them. */
export function choose(which: 'this' | 'other') {
  const { elsewhere } = extra;
  extra = { ...extra, elsewhere: null };
  if (which === 'other' && elsewhere) {
    state = elsewhere;
    tell();
  } else {
    saveNow();
  }
}
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => {
    if (extra.saving !== 'saved') e.preventDefault();
  });
}

/* Changing and undo ------------------------------------------------------- */

type Step = Pick<State, 'draft' | 'trash' | 'schedule'>;
let past: Step[] = [];
let future: Step[] = [];
let last = { mark: '', time: 0 };
const step = (): Step => ({ draft: state.draft, trash: state.trash, schedule: state.schedule });

/** One change. Quick changes with the same mark, such as typing, become one step to undo. */
export function change(next: Partial<State>, mark = '') {
  const now = Date.now();
  if (next.draft) {
    if (!mark || mark !== last.mark || now - last.time > 1500) past = [...past.slice(-60), step()];
    last = { mark, time: now };
    future = [];
  }
  state = { ...state, ...next };
  extra = { ...extra, saving: 'saving', canUndo: past.length > 0, canRedo: future.length > 0 };
  tell();
  saveSoon();
}
function goTo(from: Step[], to: Step[]) {
  const back = from.pop();
  if (!back) return;
  to.push(step());
  last = { mark: '', time: 0 };
  state = { ...state, ...back };
  extra = { ...extra, saving: 'saving', canUndo: past.length > 0, canRedo: future.length > 0 };
  tell();
  saveSoon();
}
export const undo = () => goTo(past, future);
export const redo = () => goTo(future, past);

/* Starting ---------------------------------------------------------------- */

export const today = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();

async function begin() {
  setExtra({ loading: 'loading' });
  try {
    const kept = await readKept().catch(() => undefined);
    if (kept) {
      state = { ...nothing, ...kept };
    } else {
      const res = await fetch('/api/site');
      if (!res.ok) throw new Error(`The website answered ${res.status}.`);
      const { items, media } = fromSite((await res.json()) as Site);
      const now = { id: newId(), number: 1, when: today(), note: 'The website today', items };
      state = {
        ...nothing,
        draft: items,
        live: items,
        media,
        messages: exampleMessages,
        trash: exampleTrash(items),
        versions: [now],
      };
    }
    past = [];
    future = [];
    tidy();
    publishDue();
    dailyBackup();
    setExtra({ loading: 'ready' });
  } catch {
    setExtra({ loading: 'failed' });
  }
}
/** Empties old trash, and moves old messages there when you asked for that. */
export function tidy() {
  const before = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const month = before(30);
  const months = Number(state.prefs.cleanUp ?? 0);
  const limit = months ? before(months * 30.4) : '';
  const old = state.messages.filter(
    (m) => (limit && !m.saved && m.when < limit) || (m.place === 'spam' && m.when < month),
  );
  const trash = [
    ...old
      .filter((m) => m.place !== 'spam')
      .map(
        (m): Trashed => ({ id: newId(), when: today(), name: m.name, what: 'Message', message: m }),
      ),
    ...state.trash.filter((t) => t.when > month),
  ];
  if (!old.length && trash.length === state.trash.length) return;
  change({ trash, messages: state.messages.filter((m) => !old.includes(m)) });
}
let started = false;
export function start() {
  if (started) return;
  started = true;
  begin();
  setInterval(publishDue, 30_000);
}
export const tryAgain = begin;
/** Throws the trial away and reads the website again. */
export async function startOver() {
  clearTimeout(timer);
  await forget();
  await begin();
}

/* Backups and versions ---------------------------------------------------- */

export function makeBackup() {
  const made = { id: newId(), when: today(), items: state.draft };
  change({ backups: [made, ...state.backups].slice(0, 30) });
}
/** One backup for each day this admin is opened. */
function dailyBackup() {
  const last = state.backups[0]?.when ?? '';
  if (last.slice(0, 10) < today().slice(0, 10)) makeBackup();
}
/** Puts a backup in the draft. Visitors see it after publishing. */
export function putBack(items: Item[], media: Media[] = []) {
  makeBackup();
  const known = new Set(state.media.map((m) => m.id));
  change({ draft: items, media: [...state.media, ...media.filter((m) => !known.has(m.id))] });
}
/** An old version goes online again. What you were still working on stays in the draft. */
export function bringBack({ number, items }: Version) {
  const { live, draft } = state;
  const old = new Map(items.map((i) => [i.id, i]));
  const online = new Map(live.map((i) => [i.id, i]));
  const mine = new Set(compare(draft, live).map((c) => c.id));
  const kept = draft.flatMap((i) => {
    if (mine.has(i.id)) return [i];
    return old.get(i.id) ?? [];
  });
  const here = new Set(draft.map((i) => i.id));
  const again = items.filter((i) => !here.has(i.id) && !online.has(i.id));
  const next = (state.versions[0]?.number ?? 0) + 1;
  const note = `Version ${number} came back`;
  change({
    live: items,
    draft: [...kept, ...again],
    versions: [{ id: newId(), number: next, when: today(), note, items }, ...state.versions].slice(
      0,
      20,
    ),
  });
}

/* Items ------------------------------------------------------------------- */

const byPlace = (a: Item, b: Item) => a.position - b.position;

export function itemsOf<K extends Kind>(items: Item[], kind: K, parent?: string | null): Item<K>[] {
  return items
    .filter((i) => i.kind === kind && (parent === undefined || i.parent_id === parent))
    .sort(byPlace) as unknown as Item<K>[];
}
export const find = (items: Item[], id: string | null | undefined) =>
  items.find((i) => i.id === id);
export const single = <K extends Kind>(items: Item[], kind: K) => itemsOf(items, kind)[0];

export function edit<K extends Kind>(id: string, how: (data: Content<K>) => Content<K>, mark = '') {
  const draft = state.draft.map((i) =>
    i.id === id ? ({ ...i, data: how(i.data as Content<K>) } as Item) : i,
  );
  const edited = { ...state.edited, [id]: today() };
  change({ draft, edited }, mark && `${id}:${mark}`);
}
export const setAt = (id: string, path: string, value: unknown) =>
  edit(id, (data) => put(data, path, value), path);
export const setItem = (id: string, more: Partial<Pick<Item, 'slug' | 'hidden' | 'parent_id'>>) =>
  change(
    { draft: state.draft.map((i) => (i.id === id ? { ...i, ...more } : i)) },
    'slug' in more ? `${id}:slug` : '',
  );

/** Adds an item at the end, or right after another one. */
export function add<K extends Kind>(
  kind: K,
  data: object = {},
  more: Partial<Pick<Item, 'parent_id' | 'slug' | 'hidden'>> & { after?: string | null } = {},
): string {
  const { after, ...rest } = more;
  const parent = rest.parent_id ?? null;
  const beside = itemsOf(state.draft, kind, parent);
  const n = after === null ? -1 : after ? beside.findIndex((i) => i.id === after) : -2;
  const before = n === -2 ? beside.at(-1) : beside[n];
  const next = n === -2 ? undefined : beside[n + 1];
  const position = next
    ? ((before?.position ?? next.position - 2) + next.position) / 2
    : (before?.position ?? 0) + 1;
  const item = {
    id: newId(),
    kind,
    parent_id: null,
    slug: null,
    hidden: false,
    ...rest,
    position,
    data: schemas[kind].parse(data),
  } as unknown as Item;
  change({ draft: [...state.draft, item] });
  return item.id;
}

/** The item and everything inside it. */
export function withInside(items: Item[], id: string): Item[] {
  const me = find(items, id);
  if (!me) return [];
  const inside = items.filter((i) => i.parent_id === id && parents[i.kind]?.needed);
  return [me, ...inside.flatMap((i) => withInside(items, i.id))];
}

export function freeSlug(kind: Kind, wish: string, not?: string): string {
  const taken = new Set(
    state.draft.filter((i) => i.kind === kind && i.id !== not).map((i) => i.slug),
  );
  let slug = wish;
  for (let n = 2; taken.has(slug); n++) slug = `${wish}-${n}`;
  return slug;
}

export function copy(id: string): string | null {
  const all = withInside(state.draft, id);
  const [first] = all;
  if (!first) return null;
  const ids = new Map(all.map((i) => [i.id, newId()]));
  const beside = itemsOf(state.draft, first.kind, first.parent_id);
  const next = beside[beside.findIndex((i) => i.id === id) + 1];
  const position = next ? (first.position + next.position) / 2 : first.position + 1;
  const copies = all.map((i, n) => ({
    ...i,
    id: ids.get(i.id) ?? newId(),
    parent_id: (i.parent_id && ids.get(i.parent_id)) ?? i.parent_id,
    ...(n === 0 && {
      position,
      slug: i.slug === null ? null : freeSlug(i.kind, `${i.slug || 'page'}-copy`),
    }),
  }));
  change({ draft: [...state.draft, ...copies] });
  return copies[0]?.id ?? null;
}

export function remove(ids: string[], name: (item: Item) => { name: string; what: string }) {
  const trash = [...state.trash];
  const gone = new Set<string>();
  for (const id of ids) {
    const items = withInside(state.draft, id);
    const [first] = items;
    if (!first) continue;
    for (const i of items) gone.add(i.id);
    trash.unshift({ id: newId(), when: today(), ...name(first), items });
  }
  change({ draft: state.draft.filter((i) => !gone.has(i.id)), trash });
}
export function restore(id: string) {
  const found = state.trash.find((t) => t.id === id);
  if (!found) return;
  const trash = state.trash.filter((t) => t.id !== id);
  const items = found.items?.map((i) => (i.id === found.items?.[0]?.id ? fresh(i) : i)) ?? [];
  change({
    trash,
    draft: [...state.draft, ...items],
    messages: found.message ? [found.message, ...state.messages] : state.messages,
    media: found.media ? [...state.media, found.media] : state.media,
  });
}
const fresh = (i: Item): Item => ({
  ...i,
  slug: i.slug === null ? null : freeSlug(i.kind, i.slug),
});

/** Puts items of one list in a new order. */
export function order(ids: string[]) {
  const places = ids
    .map((id) => find(state.draft, id)?.position ?? 0)
    .sort((a, b) => a - b)
    // Two items may have the same place after an old copy.
    .map((p, i, all) => (i && p <= (all[i - 1] ?? 0) ? (all[i - 1] ?? 0) + 0.001 * i : p));
  const to = new Map(ids.map((id, i) => [id, places[i] ?? i]));
  change({
    draft: state.draft.map((i) => (to.has(i.id) ? { ...i, position: to.get(i.id) ?? 0 } : i)),
  });
}

/* What is not published yet ----------------------------------------------- */

export type Change = {
  /** The item, or "order:" with the list that was sorted. */
  id: string;
  is: 'new' | 'changed' | 'deleted' | 'order';
  now: Item | undefined;
  was: Item | undefined;
};
const listOf = (i: Item) => `order:${i.kind}:${i.parent_id ?? ''}`;

export function compare(draft: Item[], live: Item[]): Change[] {
  const before = new Map(live.map((i) => [i.id, i]));
  const after = new Map(draft.map((i) => [i.id, i]));
  const changes: Change[] = [];
  const both: Item[] = [];
  for (const now of draft) {
    const was = before.get(now.id);
    if (!was) changes.push({ id: now.id, is: 'new', now, was });
    else {
      both.push(now);
      if (now === was) continue;
      const { position: _, ...a } = now;
      const { position: __, ...b } = was;
      if (!same(a, b)) changes.push({ id: now.id, is: 'changed', now, was });
    }
  }
  for (const was of live) {
    // What was inside a deleted item goes with it.
    if (
      after.has(was.id) ||
      (was.parent_id && before.has(was.parent_id) && !after.has(was.parent_id))
    )
      continue;
    changes.push({ id: was.id, is: 'deleted', now: undefined, was });
  }
  const lists = Map.groupBy(both, listOf);
  for (const [id, items] of lists) {
    const now = [...items].sort(byPlace);
    const was = [...items].sort(
      (a, b) => (before.get(a.id)?.position ?? 0) - (before.get(b.id)?.position ?? 0),
    );
    if (now.some((i, n) => i.id !== was[n]?.id)) {
      changes.push({ id, is: 'order', now: now[0], was: was[0] });
    }
  }
  return changes;
}
let compared: { draft: Item[]; live: Item[]; changes: Change[] } | null = null;
export function changesOf({ draft, live }: Pick<State, 'draft' | 'live'>): Change[] {
  if (compared?.draft !== draft || compared.live !== live) {
    compared = { draft, live, changes: compare(draft, live) };
  }
  return compared.changes;
}
export const useChanges = () => changesOf(useStore());

/** Things that must be fixed before this change can go online. */
export function stopping(c: Change): { path: string; problem: string }[] {
  if (!c.now || c.now.hidden || c.is === 'order') return [];
  if (c.now.kind === 'theme') {
    const theme = (c.now as Item<'theme'>).data;
    if (!theme.inUse) return [];
    return unreadable(theme.colours).map((u) => ({
      path: `colours.${u.name}`,
      problem: 'unreadable',
    }));
  }
  return review(c.now.kind, c.now.data as never).filter((p) => p.stops);
}

/** New items that a change points to, and that would not be online yet. */
export function needed(chosen: Change[], { draft, live }: Pick<State, 'draft' | 'live'>) {
  const online = new Set(live.map((i) => i.id));
  const going = new Set(chosen.map((c) => c.id));
  return chosen.flatMap((c) =>
    c.now && c.is !== 'order'
      ? pointers(c.now.kind, c.now.data)
          .filter((p) => !online.has(p.id) && !going.has(p.id))
          .flatMap((p) => {
            const other = find(draft, p.id);
            return other ? [{ change: c, path: p.path, other }] : [];
          })
      : [],
  );
}

/** The same item with one link taken out, as small as the rules allow. */
export function without(item: Item, path: string): Item {
  const schema = schemas[item.kind];
  const keys = path.split('.');
  while (keys.length) {
    const here = keys.join('.');
    const data = put(item.data, here, null);
    if (schema.safeParse(data).success) return { ...item, data } as Item;
    const list = at(item.data, keys.slice(0, -1).join('.'));
    if (Array.isArray(list)) {
      const rest = list.filter((_, i) => i !== Number(keys.at(-1)));
      const shorter = put(item.data, keys.slice(0, -1).join('.'), rest);
      if (schema.safeParse(shorter).success) return { ...item, data: shorter } as Item;
    }
    keys.pop();
  }
  return item;
}

/** Puts the chosen changes online. In the trial, that is only the "Now" of the previews. */
export function publish(chosen: Change[], note: string, swap: Map<string, Item> = new Map()) {
  let live = state.live;
  for (const c of chosen) {
    if (c.is === 'order') {
      const places = new Map(
        state.draft.filter((i) => listOf(i) === c.id).map((i) => [i.id, i.position]),
      );
      live = live.map((i) => ({ ...i, position: places.get(i.id) ?? i.position }));
    } else if (c.is === 'deleted') {
      const gone = new Set(withInside(live, c.id).map((i) => i.id));
      live = live.filter((i) => !gone.has(i.id));
    } else if (c.now) {
      const now = swap.get(c.id) ?? c.now;
      live = c.was
        ? live.map((i) => (i.id === c.id ? { ...now, position: i.position } : i))
        : [...live, now];
    }
  }
  const number = (state.versions[0]?.number ?? 0) + 1;
  const version = { id: newId(), number, when: today(), note, items: live };
  const schedule = { ...state.schedule };
  for (const c of chosen) delete schedule[c.id];
  change({ live, schedule, versions: [version, ...state.versions].slice(0, 20) });
}
function publishDue() {
  const now = today();
  const due = new Set(
    Object.entries(state.schedule).flatMap(([id, when]) => (when <= now ? [id] : [])),
  );
  if (!due.size) return;
  const ready = changesOf(state).filter((c) => due.has(c.id) && !stopping(c).length);
  if (ready.length) publish(ready, 'Published at the time you chose');
}

/** Takes back one change, so the item is again what visitors see. */
export function throwAway(c: Change) {
  if (c.is === 'order') {
    const places = new Map(state.live.map((i) => [i.id, i.position]));
    change({
      draft: state.draft.map((i) =>
        listOf(i) === c.id ? { ...i, position: places.get(i.id) ?? i.position } : i,
      ),
    });
  } else if (c.is === 'new') {
    const gone = new Set(withInside(state.draft, c.id).map((i) => i.id));
    change({ draft: state.draft.filter((i) => !gone.has(i.id)) });
  } else if (c.is === 'deleted') {
    change({
      draft: [...state.draft, ...withInside(state.live, c.id)],
      trash: state.trash.filter((t) => t.items?.[0]?.id !== c.id),
    });
  } else {
    change({ draft: state.draft.map((i) => (i.id === c.id && c.was ? c.was : i)) });
  }
}

/** Where something is used: items that point to it, and links to it. */
export const usesOf = (items: Item[], id: string) =>
  items.filter((i) => i.id !== id && pointers(i.kind, i.data).some((p) => p.id === id));
/** Items that show a file. */
export const usesOfFile = (items: Item[], media: string) =>
  items.filter((i) => JSON.stringify(i.data).includes(`"media":"${media}"`));
export type { Link };
