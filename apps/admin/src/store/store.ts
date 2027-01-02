import {
  type Content,
  type Kind,
  type Link,
  parents,
  pointers,
  review,
  schemas,
  unreadable,
} from '@portfolio/content';
import { useSyncExternalStore } from 'react';
import { ask, nameOf, Refusal } from './api.ts';
import { keepOwn, keepWaiting, type Own, readOwn, readWaiting } from './keep.ts';
import { at, put, same } from './paths.ts';
import { makePlans, type Published, publishAll } from './publish.ts';
import {
  type FileEdit,
  filesOf,
  join,
  type Known,
  type MessageEdit,
  messagesOf,
  onlyHere,
  partsOf,
  readFile,
  readMessage,
  readRow,
  rowsOf,
  type Saved,
  type Content as ServerContent,
  type ServerFile,
  type ServerItem,
  type ServerMessage,
  type ServerResumes,
  type Waiting,
  waitingIn,
} from './sync.ts';
import type { Backup, Item, Media, State, Trashed, Version } from './types.ts';

/** An item that was changed here and somewhere else, in the same field. */
export type Clash = { id: string; mine: Saved | null; theirs: Saved };
type Extra = {
  loading: 'loading' | 'ready' | 'failed' | 'signed-out';
  saving: 'saved' | 'saving' | 'failed';
  /** Why saving failed, when you can do something about it. */
  problem: string;
  clashes: Clash[];
  /** Publishing goes on while you work. done goes from 0 to 100. */
  publishing: { count: number; done: number } | null;
  /** The short name of what stopped the last try. */
  publishFailed: string;
  /** The private preview link, when it is on. */
  link: ServerContent['link'];
  /** When each planned change was kept, and what stands in the way of a plan. */
  planned: Record<string, string>;
  planning: boolean;
  planFailed: string;
  /** What the night found behind the links to other websites. */
  links: ServerContent['links'];
  sitePassword: boolean;
  /** How often visitors downloaded the main resume this month. */
  resumeMonth: number;
  /** After how many months old messages go to the trash. */
  cleanUp: number | null;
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
  problem: '',
  clashes: [],
  publishing: null,
  publishFailed: '',
  link: null,
  planned: {},
  planning: false,
  planFailed: '',
  links: [],
  sitePassword: false,
  resumeMonth: 0,
  cleanUp: null,
  canUndo: false,
  canRedo: false,
};
let whole = { ...state, ...extra };
const listeners = new Set<() => void>();
const tell = () => {
  whole = { ...state, ...extra };
  for (const l of listeners) l();
};
export const getExtra = () => extra;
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

/* Saving ------------------------------------------------------------------ */

/** What the server has, as far as this tab knows. */
let known = new Map<string, Known>();
let knownFiles = new Map<string, FileEdit>();
let knownMoved: State['moved'] = [];
let knownMail = new Map<string, MessageEdit>();
const changedMail = (from: State) =>
  [...messagesOf(from).values()].filter(
    (m) => knownMail.has(m.id) && !same(m, knownMail.get(m.id)),
  );
/** Resumes that are in the trash on the server. */
let knownBin: string[] = [];
/** Just uploaded. An answer that was already on its way may not know these yet. */
const justAdded = new Map<string, ServerFile>();

const channel =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('portfolio-admin');
let timer: ReturnType<typeof setTimeout> | undefined;
let keeper: ReturnType<typeof setTimeout> | undefined;
let busy: Promise<void> | null = null;
let tries = 0;
/** True while an edit is only in the memory of this tab. */
let unkept = false;
let keptIds = new Set<string>();
let keptOwn: Own | null = null;

/** Choices that belong to one device. The others are the same everywhere. */
const deviceOnly = new Set(['look', 'smallMenu', 'noPreview']);
let knownPrefs: State['prefs'] = {};
const changedPrefs = ({ prefs }: Pick<State, 'prefs'>) =>
  Object.fromEntries(
    Object.entries(prefs).filter(([k, v]) => !deviceOnly.has(k) && v !== knownPrefs[k]),
  );

/** The parts that stay on this device. */
const ownOf = (s: State): Own => ({
  prefs: s.prefs,
  trash: s.trash.filter(
    (t) => !t.items && !t.resume && !t.message && !(t.media && knownFiles.has(t.media.id)),
  ),
  media: s.media.filter(onlyHere),
});
const waiting = () => waitingIn(rowsOf(state), known);

/** Keeps everything on this device first. It works without internet. */
async function keepHere() {
  clearTimeout(keeper);
  const list = waiting();
  const ids = new Set(list.map((w) => w.id));
  const own = ownOf(state);
  unkept = false;
  try {
    await keepWaiting(
      list,
      [...keptIds].filter((id) => !ids.has(id)),
    );
    keptIds = ids;
    const before = keptOwn;
    const changed = Object.keys(own).some(
      (k) => !same(own[k as keyof Own], before?.[k as keyof Own]),
    );
    if (changed) await keepOwn(own);
    keptOwn = own;
  } catch {
    // A private window may not keep anything. Saving on the server still works.
    unkept = list.length > 0;
  }
}

async function save() {
  clearTimeout(timer);
  await keepHere();
  const clashing = new Set(extra.clashes.map((c) => c.id));
  const list = waiting().filter((w) => !clashing.has(w.id));
  const files = [...filesOf(state)].filter(
    ([id, f]) => knownFiles.has(id) && !same(f, knownFiles.get(id)),
  );
  const here = filesOf(state);
  const bin = new Set(state.trash.map((t) => t.resume?.id));
  const mail = changedMail(state);
  const hereMail = messagesOf(state);
  const goneMail = [...knownMail.keys()].filter((id) => !hereMail.has(id));
  const goneFiles = [
    ...goneMail,
    ...[...knownFiles.keys()].filter((id) => !here.has(id)),
    ...knownBin.filter((id) => !bin.has(id)),
  ];
  const { moved } = state;
  const newMoved = !same(moved, knownMoved);
  const prefs = extra.loading === 'ready' ? changedPrefs(state) : {};
  const newPrefs = Object.keys(prefs).length > 0;
  if (
    !list.length &&
    !files.length &&
    !mail.length &&
    !goneFiles.length &&
    !newMoved &&
    !newPrefs
  ) {
    setExtra({ saving: 'saved', problem: '' });
    return;
  }
  setExtra({ saving: 'saving' });
  try {
    if (goneFiles.length) {
      await ask('/forget-files', { ids: goneFiles });
      for (const id of goneFiles) {
        knownFiles.delete(id);
        knownMail.delete(id);
        justAdded.delete(id);
      }
      knownBin = knownBin.filter((id) => !goneFiles.includes(id));
    }
    const said = await ask<{ saved: Record<string, number>; conflicts: ServerItem[] }>('/save', {
      items: list.flatMap((w) => (w.row ? [{ ...w.row, revision: w.revision }] : [])),
      gone: list.flatMap((w) => (w.row ? [] : [{ id: w.id, revision: w.revision }])),
      media: files.map(([, f]) => f),
      messages: mail,
      ...(newMoved && { moved }),
      ...(newPrefs && { prefs }),
    });
    for (const w of list) {
      const revision = said.saved[w.id];
      if (!w.row) known.delete(w.id);
      else if (revision) known.set(w.id, { row: w.row, revision });
    }
    for (const [id, f] of files) knownFiles.set(id, f);
    for (const m of mail) knownMail.set(m.id, m);
    knownMoved = moved;
    knownPrefs = { ...knownPrefs, ...prefs };
    tries = 0;
    setExtra({ problem: '' });
    settle(said.conflicts);
    channel?.postMessage('saved');
  } catch (error) {
    const why = nameOf(error);
    if (why === 'signed_out') return setExtra({ saving: 'failed', loading: 'signed-out' });
    const problem =
      why === 'address_taken'
        ? 'Two things have the same address. Change one of them, then this is saved.'
        : why === 'needs_parent'
          ? 'Something sits inside a part that was deleted for good. Move it, then this is saved.'
          : '';
    setExtra({ saving: 'failed', problem });
    // Tries again by itself: after 5 seconds, and then less often.
    timer = setTimeout(saveNow, Math.min(60_000, 5000 * 2 ** tries++));
    return;
  }
  // Something may have been typed while this was on its way.
  if (waiting().some((w) => !extra.clashes.some((c) => c.id === w.id))) saveSoon();
  else setExtra({ saving: 'saved' });
  await keepHere();
}

/** The server had a newer version of these. Different fields are joined, the same field is asked. */
function settle(conflicts: ServerItem[]) {
  const clashes = [...extra.clashes];
  const rows = rowsOf(state);
  let joined = false;
  for (const from of conflicts) {
    const theirs = readRow(from);
    if (!theirs) continue;
    const mine = rows.get(from.id) ?? null;
    const both = join(known.get(from.id)?.row ?? null, mine, theirs);
    if (both) {
      known.set(from.id, { row: theirs, revision: from.revision });
      rows.set(from.id, both);
      joined = true;
    } else if (!clashes.some((c) => c.id === from.id)) {
      known.set(from.id, { row: theirs, revision: from.revision });
      clashes.push({ id: from.id, mine, theirs });
    }
  }
  if (joined) putRows(rows.values());
  if (clashes.length !== extra.clashes.length) setExtra({ clashes });
}
/** Replaces the draft and the trash. Undo starts again, because it knows nothing of this. */
function putRows(rows: Iterable<Saved>) {
  const parts = partsOf(rows);
  const others = state.trash.filter((t) => !t.items);
  state = {
    ...state,
    draft: parts.draft,
    notes: parts.notes,
    trash: [...others, ...parts.trash].sort((a, b) => b.when.localeCompare(a.when)),
  };
  past = [];
  future = [];
  extra = { ...extra, canUndo: false, canRedo: false };
  tell();
}

/** One save at a time. */
export const saveNow = (): Promise<void> => {
  busy = (busy ?? Promise.resolve()).then(save);
  return busy;
};
const saveSoon = () => {
  clearTimeout(timer);
  timer = setTimeout(saveNow, 1000);
};

/** You chose between two versions of one item. */
export function choose(id: string, which: 'mine' | 'theirs') {
  const clash = extra.clashes.find((c) => c.id === id);
  if (!clash) return;
  extra = { ...extra, clashes: extra.clashes.filter((c) => c !== clash) };
  if (which === 'theirs') {
    const rows = rowsOf(state);
    rows.set(id, clash.theirs);
    putRows(rows.values());
  } else tell();
  saveNow();
}

/** Takes what the server has now. Edits that wait here stay as they are. */
export async function refresh() {
  try {
    await busy;
    const content = await ask<ServerContent>('/content');
    // An edit that was made while this was on its way waits too.
    take(content, waiting());
  } catch (error) {
    if (nameOf(error) === 'signed_out') setExtra({ loading: 'signed-out' });
  }
}
let refreshed = Date.now();
if (typeof window !== 'undefined') {
  channel?.addEventListener('message', () => extra.loading === 'ready' && refresh());
  window.addEventListener('online', () => extra.loading === 'ready' && saveNow());
  // Back from another device or tab.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      if (unkept) keepHere();
    } else if (extra.loading === 'ready' && Date.now() - refreshed > 20_000) refresh();
  });
  window.addEventListener('beforeunload', (e) => {
    if (unkept) e.preventDefault();
  });
}

/* Changing and undo ------------------------------------------------------- */

type Step = Pick<State, 'draft' | 'trash'>;
let past: Step[] = [];
let future: Step[] = [];
let last = { mark: '', time: 0 };
const step = (): Step => ({ draft: state.draft, trash: state.trash });

const keepSoon = () => {
  unkept = true;
  clearTimeout(keeper);
  keeper = setTimeout(keepHere, 250);
};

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
  keepSoon();
  saveSoon();
}
function goTo(from: Step[], to: Step[]) {
  const back = from.pop();
  if (!back) return;
  to.push(step());
  last = { mark: '', time: 0 };
  // Steps are about the content. Files, resumes and messages in the trash stay where they are now,
  // because something that is in no list at all is deleted for good.
  const trash = [...state.trash.filter((t) => !t.items), ...back.trash.filter((t) => t.items)];
  trash.sort((a, b) => b.when.localeCompare(a.when));
  state = { ...state, ...back, trash };
  extra = { ...extra, saving: 'saving', canUndo: past.length > 0, canRedo: future.length > 0 };
  tell();
  keepSoon();
  saveSoon();
}
export const undo = () => goTo(past, future);
export const redo = () => goTo(future, past);

/** A file that was uploaded just now. The server has it already. */
export function addFile(file: ServerFile): Media {
  const { media } = readFile(file);
  justAdded.set(file.id, file);
  state = { ...state, media: [...state.media.filter((m) => m.id !== media.id), media] };
  const edit = filesOf({ media: [media], trash: [] }).get(media.id);
  if (edit) knownFiles.set(media.id, edit);
  tell();
  channel?.postMessage('saved');
  return media;
}

/* Messages ---------------------------------------------------------------- */

/** Sends a test through the same way as a visitor. Gives its id, and if the email went out. */
export async function sendTest() {
  const { message, sent } = await ask<{ message: ServerMessage; sent: boolean }>(
    '/messages/test',
    {},
  );
  await refresh();
  channel?.postMessage('saved');
  return { id: message.id, sent };
}
/** Tries the email alerts that didn't arrive again. True when all of them went out. */
export async function alertAgain() {
  const { failed } = await ask<{ failed: number }>('/messages/alerts', {});
  await refresh();
  return failed === 0;
}
/** Gives how many old messages went to the trash. */
export async function setCleanUp(months: number | null) {
  await saveNow();
  const { moved } = await ask<{ moved: number }>('/messages/clean-up', { months });
  await refresh();
  return moved;
}

/* Resumes ----------------------------------------------------------------- */

function readResumes({ list }: ServerResumes) {
  const gone = list.filter((r) => r.deleted);
  knownBin = gone.map((r) => r.id);
  return {
    list: list.filter((r) => !r.deleted),
    trash: gone.map(
      (r): Trashed => ({
        id: r.id,
        when: new Date(r.deleted ?? '').toISOString(),
        name: r.name,
        what: 'Resume',
        resume: r,
      }),
    ),
  };
}
export const hasResume = ({ resumes }: Pick<State, 'resumes'>) => resumes.some((r) => r.main);

/**
 * Changes something about the resumes. Visitors get it at once. Only when the first main resume
 * comes, or the last one goes, the pages are made again: their buttons come or go with it.
 * Gives false when that last part didn't work.
 */
export async function changeResumes(path: string, body: object): Promise<boolean> {
  const had = hasResume(state);
  const said = await ask<ServerResumes>(`/resumes${path}`, body);
  const { list, trash } = readResumes(said);
  state = {
    ...state,
    resumes: list,
    trash: [...state.trash.filter((t) => !t.resume), ...trash].sort((a, b) =>
      b.when.localeCompare(a.when),
    ),
  };
  setExtra({ resumeMonth: said.month });
  channel?.postMessage('saved');
  const has = hasResume(state);
  if (had === has || !state.versions.length) return true;
  const note = has ? 'Resume buttons are back' : 'Resume buttons are gone';
  return (await goOnline(1, () => ask('/publish-again', { code: __CODE__, note }))) > 0;
}

/** The resume, for people without the password while the site is private. */
export async function openResumes(on: boolean) {
  change({ prefs: { ...state.prefs, resumeOpen: on } });
  if (single(state.live, 'settings')?.data.status !== 'private') return;
  await saveNow();
  // The password page shows it, or not.
  const note = on ? 'The resume is open' : 'The resume needs the password';
  await goOnline(1, () => ask('/publish-again', { code: __CODE__, note }));
}

/* Starting ---------------------------------------------------------------- */

export const today = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();

/** Shows what the server sent, with the edits that still wait on top. */
function take(content: ServerContent, edits: Waiting[]) {
  refreshed = Date.now();
  for (const { id } of content.media) justAdded.delete(id);
  content.media = [...content.media, ...justAdded.values()];
  const rows = new Map<string, Saved>();
  const live: Item[] = [];
  const edited: State['edited'] = {};
  known = new Map();
  for (const from of content.items) {
    const row = readRow(from);
    if (!row) continue;
    rows.set(row.id, row);
    known.set(row.id, { row, revision: from.revision });
    edited[row.id] = from.edited;
  }
  for (const edit of edits) {
    const now = known.get(edit.id);
    if (
      now &&
      !waitingIn(new Map(edit.row && [[edit.id, edit.row]]), new Map([[edit.id, now]])).length
    )
      continue;
    if (now) known.set(edit.id, { row: edit.base, revision: edit.revision });
    if (edit.row) rows.set(edit.id, edit.row);
    else if (now) rows.delete(edit.id);
  }
  const parts = partsOf(rows.values());
  const drafts = new Map(parts.draft.map((i) => [i.id, i]));
  for (const { id, published } of content.items) {
    const before = known.get(id)?.row;
    const draft = drafts.get(id);
    const mine = edits.some((e) => e.id === id);
    if (published === true && draft && !mine) live.push(draft);
    else if (published) {
      const from = published === true ? content.items.find((i) => i.id === id) : published;
      const data = from && schemas[from.kind]?.safeParse(from.data);
      if (from && data?.success) {
        const { kind, parent_id, slug, position, hidden } = from;
        live.push({ id, kind, parent_id, slug, position, hidden, data: data.data } as Item);
      }
    } else if (before) continue;
  }

  const files = content.media.map(readFile);
  const own = ownOf(state);
  const media = files.filter((f) => !f.deleted).map((f) => f.media);
  const resumes = readResumes(content.resumes);
  const mailEdits = new Map(changedMail(state).map((m) => [m.id, m]));
  const goneNow = new Set([...knownMail.keys()].filter((id) => !messagesOf(state).has(id)));
  // Something you changed a moment ago wins from what the server still has.
  const mail = content.messages.list
    .filter((m) => !goneNow.has(m.id))
    .map((m) => ({ ...m, ...mailEdits.get(m.id) }));
  const mailTrash = mail
    .filter((m) => m.deleted)
    .map(
      (m): Trashed => ({
        id: m.id,
        when: new Date(m.deleted ?? '').toISOString(),
        name: m.name,
        what: 'Message',
        message: readMessage(m),
      }),
    );
  const fileTrash = files
    .filter((f) => f.deleted)
    .map(({ media: m, deleted }) => ({
      id: m.id,
      when: deleted,
      name: m.name,
      what: 'File',
      media: m,
    }));
  const snapshots = new Map(state.versions.map((v) => [v.id, v.items]));
  const before = state;
  const prefsHere = extra.loading === 'ready' ? changedPrefs(state) : {};
  knownPrefs = content.prefs ?? {};
  state = {
    ...state,
    schedule: Object.fromEntries(
      content.plans.list.map((p) => [p.id, new Date(p.at).toISOString()]),
    ),
    prefs: { ...state.prefs, ...knownPrefs, ...prefsHere },
    draft: parts.draft,
    notes: parts.notes,
    live,
    edited,
    media: [...media, ...own.media],
    resumes: resumes.list,
    backups: content.backups,
    messages: mail.filter((m) => !m.deleted).map(readMessage),
    trash: [...own.trash, ...mailTrash, ...fileTrash, ...resumes.trash, ...parts.trash].sort(
      (a, b) => b.when.localeCompare(a.when),
    ),
    moved: same(state.moved, knownMoved) ? content.moved : state.moved,
    versions: content.versions.map((v) => {
      const items = snapshots.get(v.id);
      return items ? { ...v, items } : v;
    }),
  };
  knownMoved = content.moved;
  knownMail = new Map(
    content.messages.list.map((m) => {
      const message = readMessage(m);
      const deleted = m.deleted && new Date(m.deleted).toISOString();
      const one = deleted
        ? { messages: [], trash: [{ id: m.id, when: deleted, name: '', what: '', message }] }
        : { messages: [message], trash: [] };
      return [m.id, messagesOf(one).get(m.id) as MessageEdit];
    }),
  );
  const edits2 = [...filesOf(before)].filter(
    ([id, f]) => knownFiles.has(id) && !same(f, knownFiles.get(id)),
  );
  knownFiles = new Map(
    [...filesOf(state)].filter(([id]) => content.media.some((m) => m.id === id)),
  );
  // Words for a photo that were typed a moment ago.
  for (const [id, { name, description, focus_x, focus_y }] of edits2) {
    state.media = state.media.map((m) =>
      m.id === id ? { ...m, name, description, focus_x, focus_y } : m,
    );
  }
  if (!same(before.draft, state.draft) || !same(before.trash, state.trash)) {
    past = [];
    future = [];
    extra = { ...extra, canUndo: false, canRedo: false };
  }
  extra = {
    ...extra,
    link: content.link,
    links: content.links,
    sitePassword: Boolean(content.sitePassword),
    planned: Object.fromEntries(
      content.plans.list.map((p) => [p.id, new Date(p.made).toISOString()]),
    ),
    resumeMonth: content.resumes.month,
    cleanUp: content.messages.months,
  };
  tell();
  tendPlans(content.plans);
}

async function begin() {
  setExtra({ loading: 'loading' });
  try {
    // Edits from before you were signed out.
    if (unkept) await keepHere();
    const own = await readOwn().catch(() => undefined);
    if (own) {
      // Backups were kept here before they moved to the server.
      const { prefs, trash, media } = own;
      state = { ...state, prefs, trash, media };
    }
    keptOwn = own ?? null;
    tell();
    const [content, edits] = await Promise.all([
      ask<ServerContent>('/content'),
      readWaiting().catch(() => []),
    ]);
    keptIds = new Set(edits.map((e) => e.id));
    take(content, edits);
    setExtra({ loading: 'ready' });
    saveNow().then(dailyBackup);
  } catch (error) {
    const out = error instanceof Refusal && error.status === 401;
    setExtra({ loading: out ? 'signed-out' : 'failed' });
  }
}
let started = false;
/** Runs once, when the admin opens. */
export function start() {
  if (started) return;
  started = true;
  begin();
  // The timer of the server puts planned changes online, also while this page is open.
  setInterval(() => {
    const now = today();
    if (Object.values(state.schedule).some((at) => at <= now) && !extra.planFailed) refresh();
  }, 60_000);
}
/** After signing in. The first time, the admin starts by itself. */
export const signedIn = () => void (started && begin());
/** Saves what it can, and then forgets this device on the server. Unsaved edits stay here. */
export async function signOut() {
  await saveNow();
  await ask('/sign-out', {});
  setExtra({ loading: 'signed-out' });
}
export const tryAgain = begin;
/* Backups and versions ---------------------------------------------------- */

/** Saves everything, and then the server puts a copy of it in the private storage. */
export async function makeBackup(reason: Backup['reason'] = 'by-hand') {
  await saveNow();
  if (extra.saving === 'failed') throw new Refusal(0, 'not_saved');
  try {
    const backups = await ask<Backup[]>('/backups', { reason });
    state = { ...state, backups };
    tell();
  } catch (error) {
    // The list then says that it failed.
    await refresh();
    throw error;
  }
}
const day = 86_400_000;
/** The last good backup, and if the newest try after it failed. */
export function backupNow({ backups }: Pick<State, 'backups'>) {
  const good = backups.find((b) => b.state === 'done');
  return { good, failed: backups[0]?.state === 'failed' };
}
/** The server makes one each night. When that didn't work, opening the admin does it. */
function dailyBackup() {
  const { good } = backupNow(state);
  if (good && Date.now() - Date.parse(good.when) < 1.1 * day) return;
  if (extra.loading === 'ready' && state.draft.length) makeBackup('daily').catch(() => {});
}

export type Inside = {
  made: string;
  items: Item[];
  notes: State['notes'];
  moved?: State['moved'];
  media?: Media[];
  resumes?: { name: string; fileName: string; main: boolean; file: File }[];
};
/** Reads one backup from the server: the draft as it was then. */
export async function openBackup(id: string): Promise<Inside> {
  const { made, items } = await ask<{ made: string; items: ServerItem[] }>(`/backups/${id}`);
  const { draft, notes } = partsOf(items.flatMap((i) => readRow(i) ?? []));
  if (!draft.length) throw new Refusal(0, 'empty');
  return { made, items: draft, notes };
}
/** Pictures in these items that are gone for good. */
export const lostPictures = (items: Item[], more: Media[] = []) => {
  const here = new Set(
    [...state.media, ...more, ...state.trash.flatMap((t) => t.media ?? [])].map((m) => m.id),
  );
  const used = [...JSON.stringify(items).matchAll(/"media":"([^"]+)"/g)].map((m) => m[1] ?? '');
  return new Set(used.filter((id) => !here.has(id))).size;
};
/**
 * Puts a backup in the draft. Visitors see it after publishing. Today's draft is backed up first,
 * and what the backup doesn't have goes to the trash, not away.
 */
export async function putBack({ items, notes, moved = [] }: Inside) {
  await makeBackup('before-restore');
  const when = today();
  const rows = rowsOf(state);
  for (const row of rows.values()) if (!row.deleted) rows.set(row.id, { ...row, deleted: when });
  const allNotes = { ...notes, ...state.notes };
  for (const i of items) rows.set(i.id, { ...i, note: allNotes[i.id] ?? '', deleted: null });
  const parts = partsOf(rows.values());
  const known = new Set(state.moved.map((m) => m.from));
  const back = takeFiles(items, state.trash);
  change({
    draft: parts.draft,
    notes: allNotes,
    trash: [...back.trash.filter((t) => !t.items), ...parts.trash].sort((a, b) =>
      b.when.localeCompare(a.when),
    ),
    media: [...state.media, ...back.media],
    moved: [...state.moved, ...moved.filter((m) => !known.has(m.from))],
  });
}
/** Takes the files that these items show out of the trash. */
function takeFiles(items: Item[], from: Trashed[]) {
  const text = JSON.stringify(items);
  const shown = (t: Trashed) => Boolean(t.media && text.includes(`"media":"${t.media.id}"`));
  return {
    trash: from.filter((t) => !shown(t)),
    media: from.filter(shown).flatMap((t) => t.media ?? []),
  };
}
/** Reads what was online in an old version. */
export async function openVersion(id: string) {
  const [now] = state.versions;
  if (state.versions.find((v) => v.id === id)?.items) return;
  const items =
    now?.id === id
      ? state.live
      : (await ask<Item[]>(`/versions/${id}`)).flatMap((i) => {
          const read = schemas[i.kind]?.safeParse(i.data);
          return read?.success ? [{ ...i, data: read.data } as Item] : [];
        });
  state = { ...state, versions: state.versions.map((v) => (v.id === id ? { ...v, items } : v)) };
  tell();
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
export function setAt(id: string, path: string, value: unknown) {
  const item = find(state.draft, id);
  // A milestone that repeats a job, a project or an award keeps the same words and date.
  const repeats = ['title', 'name', 'start', 'date'].includes(path);
  const followers =
    item && repeats && ['role', 'project', 'award'].includes(item.kind)
      ? itemsOf(state.draft, 'milestone').filter((m) => m.data.from?.item === id)
      : [];
  if (!followers.length) return edit(id, (data) => put(data, path, value), path);
  const was = at(item?.data, path);
  const to = path === 'name' ? 'title' : path === 'start' ? 'date' : path;
  const draft = state.draft.map((i) => {
    if (i.id === id) return { ...i, data: put(i.data, path, value) } as Item;
    const mine = followers.find((m) => m.id === i.id)?.data;
    return mine && same(mine[to as 'title' | 'date'], was)
      ? ({ ...i, data: { ...mine, [to]: value } } as Item)
      : i;
  });
  const now = Object.fromEntries([id, ...followers.map((m) => m.id)].map((i) => [i, today()]));
  change({ draft, edited: { ...state.edited, ...now } }, `${id}:${path}`);
}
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
  // Inside a copy, such as the cover of an album, the copies point at each other.
  const own = (data: Item['data']) => {
    let text = JSON.stringify(data);
    for (const [was, now] of ids) text = text.replaceAll(was, now);
    return JSON.parse(text);
  };
  const copies = all.map((i, n) => ({
    ...i,
    data: own(i.data),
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
  if (found.resume) {
    changeResumes(`/${id}`, { deleted: false }).catch(() => setExtra({ saving: 'failed' }));
    return;
  }
  // A photo needs its album, so that comes back first.
  const parent = found.items?.[0]?.parent_id;
  if (parent && !find(state.draft, parent)) {
    const holder = state.trash.find((t) => t !== found && t.items?.some((i) => i.id === parent));
    if (holder) restore(holder.id);
  }
  // Pictures that were deleted by themselves come back with the things that show them.
  const files = takeFiles(found.items ?? [], state.trash);
  const trash = files.trash.filter((t) => t.id !== id);
  const items = found.items?.map((i) => (i.id === found.items?.[0]?.id ? fresh(i) : i)) ?? [];
  change({
    trash,
    draft: [...state.draft, ...items],
    messages: found.message ? [found.message, ...state.messages] : state.messages,
    media: [...state.media, ...(found.media ? [found.media] : files.media)],
  });
}
/** Visitors still see this, or something else in the trash still shows it. */
export function stillNeeded(t: Trashed, from: State): 'online' | 'in-trash' | null {
  const ids = new Set(t.items?.map((i) => i.id));
  const file = t.media?.id;
  if (from.live.some((i) => ids.has(i.id))) return 'online';
  if (!file) return null;
  if (usesOfFile(from.live, file).length) return 'online';
  return usesOfFile([...from.trash.flatMap((x) => x.items ?? []), ...from.draft], file).length
    ? 'in-trash'
    : null;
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

/** Puts photos at the end of another album, in the order they had. */
export function movePhotos(ids: string[], album: string) {
  const chosen = new Set(ids);
  const moving = itemsOf(state.draft, 'photo').filter(
    (p) => chosen.has(p.id) && p.parent_id !== album,
  );
  const last = itemsOf(state.draft, 'photo', album).at(-1)?.position ?? 0;
  const to = new Map(moving.map((p, n) => [p.id, last + n + 1]));
  change({
    draft: state.draft.map((i) => {
      const position = to.get(i.id);
      if (position !== undefined) return { ...i, parent_id: album, position };
      // The old album needs another cover.
      if (i.kind === 'album' && to.has((i as unknown as Item<'album'>).data.cover?.item ?? '')) {
        return { ...i, data: { ...i.data, cover: null } } as Item;
      }
      return i;
    }),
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
  const local = state.media.filter(
    (m) => onlyHere(m) && JSON.stringify(c.now?.data).includes(m.id),
  );
  return [
    ...review(c.now.kind, c.now.data as never).filter((p) => p.stops),
    ...local.map((m) => ({ path: m.name, problem: 'only-here' })),
  ];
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

/** Runs one publish from start to end. Gives the number of the new version, or 0. */
async function goOnline(
  count: number,
  start: () => Promise<Published>,
  after: () => Promise<unknown> = async () => {},
) {
  if (extra.publishing) return 0;
  setExtra({ publishing: { count, done: 4 }, publishFailed: '' });
  try {
    // Only what is saved can go online.
    await saveNow();
    if (extra.saving !== 'saved' || extra.clashes.length) throw new Refusal(0, 'not_saved');
    const number = await publishAll(start, (done) => setExtra({ publishing: { count, done } }));
    await after();
    await refresh();
    channel?.postMessage('published');
    return number;
  } catch (error) {
    const why = error instanceof Error ? error.message : 'failed';
    if (why === 'signed_out') setExtra({ loading: 'signed-out' });
    setExtra({ publishFailed: why || 'failed' });
    return 0;
  } finally {
    setExtra({ publishing: null });
  }
}
export const forgetFailure = () => setExtra({ publishFailed: '' });

/** Puts the chosen changes online. swap has items that go online without one of their links. */
export async function publish(chosen: Change[], note: string, swap: Map<string, Item> = new Map()) {
  const changes = chosen.map(({ id }) => ({
    id,
    ...(swap.has(id) && { data: swap.get(id)?.data }),
  }));
  // What is online now doesn't have to go live later.
  const ids = chosen.map((c) => c.id).filter((id) => state.schedule[id]);
  return goOnline(
    chosen.length,
    () => ask('/publish', { code: __CODE__, changes, note }),
    async () => ids.length && ask('/schedules/drop', { ids }),
  );
}
/** An old version goes online again. Edits that are not published yet stay as they are. */
export const bringBack = (version: Version) =>
  goOnline(1, () => ask(`/versions/${version.id}/bring-back`, { code: __CODE__ }));

export async function setLink(on: boolean) {
  const { link } = await ask<{ link: ServerContent['link'] }>('/preview-link', { on });
  setExtra({ link });
  return link;
}

/* Later ------------------------------------------------------------------- */

/** Adds everything the chosen changes link to, or sit in, that is not online yet. */
export function withNeeded(chosen: Change[]): Change[] {
  const all = changesOf(state);
  const online = new Set(state.live.map((i) => i.id));
  const found = new Map(chosen.map((c) => [c.id, c]));
  for (let size = -1; size !== found.size; ) {
    size = found.size;
    const list = [...found.values()];
    const wanted = [
      ...needed(list, state).map((n) => n.other.id),
      ...list.flatMap((c) => c.now?.parent_id ?? []),
    ];
    for (const id of wanted) {
      const other = all.find((c) => c.id === id);
      if (other && !online.has(id)) found.set(id, other);
    }
  }
  return [...found.values()];
}

/** The plans that were tried last. The same ones are not tried again and again. */
let tried = '';
let tending: Promise<void> | null = null;
const planProblems: Record<string, string> = {
  needs_parent: 'it sits inside something that is not online by then',
  address_taken: 'two things would have the same address',
  offline: 'the internet stopped halfway',
  new_code: 'the admin was updated. Reload this page',
};
/** Makes the pages of planned changes when they are missing or too old. */
function tendPlans({ fine, list }: ServerContent['plans']) {
  const now = today();
  const late = list.some((p) => new Date(p.at).toISOString() <= now);
  const mark = JSON.stringify([list, state.versions[0]?.id, fine]);
  if (!list.length) {
    if (extra.planFailed) setExtra({ planFailed: '' });
    return;
  }
  if ((fine && !late) || tending || extra.publishing || mark === tried) return;
  tried = mark;
  const work = async () => {
    setExtra({ planning: true, planFailed: '' });
    try {
      if (!fine) await makePlans();
      // The timer could not do this one.
      if (late) await ask('/schedules/run', {});
    } catch (error) {
      const why = error instanceof Error ? error.message : 'failed';
      setExtra({ planFailed: planProblems[why] ?? (why.includes(' ') ? why : 'something failed') });
    }
    tending = null;
    setExtra({ planning: false });
    await refresh();
  };
  tending = work();
}
/** Tries the plans again after something went wrong. */
export function tryPlans() {
  tried = '';
  return refresh();
}

/** These changes go live at that moment, as they are now. The server does it, also without you. */
export async function planLater(
  chosen: Change[],
  at: string,
  swap: Map<string, Item> = new Map(),
): Promise<boolean> {
  await saveNow();
  if (extra.saving !== 'saved' || extra.clashes.length) throw new Refusal(0, 'not_saved');
  await tending;
  const changes = chosen.map(({ id }) => ({
    id,
    ...(swap.has(id) && { data: swap.get(id)?.data }),
  }));
  await ask('/schedules', { at, changes });
  await tryPlans();
  await tending;
  return !extra.planFailed;
}
/** They stay in your draft. */
export async function dropPlans(ids: string[]) {
  await tending;
  const inside = ids.flatMap((id) => [id, ...withInside(state.draft, id).map((i) => i.id)]);
  await ask('/schedules/drop', { ids: [...new Set(inside)] });
  await tryPlans();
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
