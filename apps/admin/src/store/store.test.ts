import { schemas } from '@portfolio/content';
import { beforeEach, expect, test } from 'vitest';
import { sample } from '../../../../packages/content/src/sample.ts';
import { makeFile, readFile } from './backupFile.ts';
import { closest, contrast, enough, unreadable } from './contrast.ts';
import { differencesOf } from './differences.ts';
import { merged, nameFor } from './names.ts';
import {
  add,
  change,
  changesOf,
  copy,
  edit,
  getState,
  itemsOf,
  movePhotos,
  needed,
  order,
  putBack,
  remove,
  restore,
  setItem,
  throwAway,
  undo,
  withInside,
} from './store.ts';
import { themes } from './themes.ts';
import type { Item, Media } from './types.ts';

const start = () => {
  const { rows } = sample();
  const items = rows.map((r) => ({ ...r, data: schemas[r.kind as Item['kind']].parse(r.data) }));
  const theme = {
    id: '00000000-0000-4000-8000-000000008888',
    kind: 'theme',
    parent_id: null,
    slug: null,
    hidden: false,
    position: 1,
    data: schemas.theme.parse({ ...themes[0], inUse: true }),
  };
  return [...items, theme] as unknown as Item[];
};
beforeEach(() => {
  const items = start();
  change({
    draft: items,
    live: items,
    media: [],
    messages: [],
    trash: [],
    versions: [],
    backups: [],
    schedule: {},
    prefs: {},
  });
});
const draft = () => getState().draft;
const first = <K extends Item['kind']>(kind: K) => {
  const [item] = itemsOf(draft(), kind);
  if (!item) throw new Error(`The sample has no ${kind}.`);
  return item;
};
const rename = (name: string) => edit<'project'>(first('project').id, (d) => ({ ...d, name }));

test('an edit is a change that visitors don’t see', () => {
  const { id } = first('project');
  rename('New name');
  const name = (items: Item[]) =>
    itemsOf(items, 'project').find((p) => p.id === id)?.data.name ?? '';
  expect(name(getState().live)).not.toBe('New name');
  expect(changesOf(getState()).map((c) => c.is)).toEqual(['changed']);
});

test('undo and throwing a change away bring the old words back', () => {
  const before = first('project').data.name;
  rename('One');
  undo();
  expect(first('project').data.name).toBe(before);
  rename('Two');
  const [c] = changesOf(getState());
  if (c) throwAway(c);
  expect(first('project').data.name).toBe(before);
  expect(changesOf(getState())).toEqual([]);
});

test('something deleted goes to the trash with everything inside, and comes back whole', () => {
  const page = itemsOf(draft(), 'page').find((p) => withInside(draft(), p.id).length > 1);
  if (!page) throw new Error('The sample has no page with sections.');
  const inside = withInside(draft(), page.id).length;
  const all = draft().length;
  remove([page.id], nameFor(draft()));
  expect(draft()).toHaveLength(all - inside);
  expect(getState().trash[0]?.items).toHaveLength(inside);
  expect(getState().live).toHaveLength(all);
  restore(getState().trash[0]?.id ?? '');
  expect(draft()).toHaveLength(all);
  expect(getState().trash).toEqual([]);
});

test('a new order is one change', () => {
  const ids = itemsOf(draft(), 'project').map((r) => r.id);
  expect(ids.length).toBeGreaterThan(1);
  order([...ids].reverse());
  expect(itemsOf(draft(), 'project').map((r) => r.id)).toEqual([...ids].reverse());
  expect(changesOf(getState()).map((c) => c.is)).toEqual(['order']);
});

test('a change that points to something new asks for both', () => {
  const role = first('role');
  const tool = add('tool', { name: 'New tool' }, { parent_id: first('skill-layer').id });
  edit<'role'>(role.id, (d) => ({ ...d, tools: [...d.tools, { item: tool }] }));
  const mine = changesOf(getState()).filter((c) => c.id === role.id);
  expect(needed(mine, getState()).map((n) => n.other.id)).toEqual([tool]);
  expect(needed(changesOf(getState()), getState())).toEqual([]);
});

test('an old backup replaces the draft, keeps today, and leaves the website alone', () => {
  const old = draft();
  rename('Today');
  putBack(old);
  expect(changesOf(getState())).toEqual([]);
  const [saved] = getState().backups;
  expect(itemsOf(saved?.items ?? [], 'project')[0]?.data.name).toBe('Today');
});

test('the review screen says what is different', () => {
  const was = first('project');
  rename('New name');
  setItem(was.id, { hidden: true });
  const [c] = changesOf(getState());
  const said = c && JSON.stringify(differencesOf(c, getState()));
  expect(said).toContain('New name');
  expect(said).toContain(was.data.name);
});

test('a downloaded file can be read again, without the messages', async () => {
  const picture: Media = {
    id: '00000000-0000-4000-8000-000000009999',
    name: 'one.svg',
    type: 'photo',
    description: 'A plain colour',
    width: 1,
    height: 1,
    focus_x: 0.5,
    focus_y: 0.5,
    path: 'data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22/%3E',
    sizes: [],
    bytes: 1,
    added: '',
  };
  const state = { ...getState(), media: [picture] };
  const file = await makeFile(state, { text: true, pictures: false, messages: false });
  const read = await readFile(new File([file], 'backup.zip'));
  expect(read?.items).toEqual(draft());
  expect(read?.media).toEqual([]);
  expect(await readFile(new File(['something else'], 'photo.zip'))).toBeNull();
});

test('colours that are hard to read are found, with a better one close by', () => {
  expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
  const { colours } = first('theme').data;
  expect(unreadable(colours)).toEqual([]);
  expect(unreadable({ ...colours, ink: colours.paper }).length).toBeGreaterThan(0);
  expect(contrast(closest('#b4c4a4', '#fbfaf6'), '#fbfaf6')).toBeGreaterThanOrEqual(enough);
});

test('a merged tool is there once, and keeps its place in the skills', () => {
  const layer = itemsOf(getState().draft, 'skill-layer')[0]?.id ?? '';
  const a = add('tool', { name: 'Node' }, { parent_id: layer });
  const b = add('tool', { name: 'Node.js' });
  const project = add('project', { name: 'X', tools: [{ item: a }, { item: b }] });
  const after = merged(getState().draft, a, b);
  expect(after.some((i) => i.id === a)).toBe(false);
  expect(after.find((i) => i.id === b)?.parent_id).toBe(layer);
  expect(after.find((i) => i.id === project)?.data).toMatchObject({ tools: [{ item: b }] });
});

test('the cover of a copied album is its own photo', () => {
  const album = add('album', { name: 'Day' }, { slug: 'day' });
  const file = { media: '00000000-0000-4000-8000-000000009999' };
  const photo = add('photo', { file }, { parent_id: album });
  edit<'album'>(album, (d) => ({ ...d, cover: { item: photo } }));
  const made = copy(album);
  const [inside] = itemsOf(getState().draft, 'photo', made);
  expect(inside?.id).not.toBe(photo);
  expect(getState().draft.find((i) => i.id === made)?.data).toMatchObject({
    cover: { item: inside?.id },
  });
});

test('photos that move keep their order, and the old album gets another cover', () => {
  const from = add('album', { name: 'A' }, { slug: 'a1' });
  const to = add('album', { name: 'B' }, { slug: 'b1' });
  const file = { media: '00000000-0000-4000-8000-000000009999' };
  const photo = (album: string) => add('photo', { file }, { parent_id: album });
  const [one, two, there] = [photo(from), photo(from), photo(to)] as const;
  edit<'album'>(from, (d) => ({ ...d, cover: { item: two } }));
  movePhotos([two, one], to);
  expect(itemsOf(getState().draft, 'photo', to).map((p) => p.id)).toEqual([there, one, two]);
  expect(getState().draft.find((i) => i.id === from)?.data).toMatchObject({ cover: null });
});
