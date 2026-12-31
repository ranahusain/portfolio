import { schemas } from '@portfolio/content';
import { beforeEach, expect, test } from 'vitest';
import { sample } from '../../../../packages/content/src/sample.ts';
import { makeFile, readFile } from './backupFile.ts';
import { closest, contrast, enough, unreadable } from './contrast.ts';
import { differencesOf } from './differences.ts';
import { themes } from './fromSite.ts';
import { nameFor } from './names.ts';
import {
  add,
  bringBack,
  change,
  changesOf,
  edit,
  getState,
  itemsOf,
  needed,
  order,
  publish,
  putBack,
  remove,
  restore,
  setItem,
  throwAway,
  undo,
  withInside,
} from './store.ts';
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

test('visitors see an edit only after it is published', () => {
  const { id } = first('project');
  rename('New name');
  const name = (items: Item[]) =>
    itemsOf(items, 'project').find((p) => p.id === id)?.data.name ?? '';
  expect(name(getState().live)).not.toBe('New name');
  const changes = changesOf(getState());
  expect(changes.map((c) => c.is)).toEqual(['changed']);
  publish(changes, 'A new name');
  expect(name(getState().live)).toBe('New name');
  expect(changesOf(getState())).toEqual([]);
  expect(getState().versions[0]).toMatchObject({ number: 1, note: 'A new name' });
});

test('only the chosen changes are published', () => {
  rename('New name');
  edit<'role'>(first('role').id, (d) => ({ ...d, title: 'New title' }));
  const changes = changesOf(getState());
  expect(changes).toHaveLength(2);
  publish(
    changes.filter((c) => c.now?.kind === 'role'),
    'One role',
  );
  expect(changesOf(getState()).map((c) => c.now?.kind)).toEqual(['project']);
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

test('an old version can be brought back', () => {
  rename('One');
  publish(changesOf(getState()), 'One');
  rename('Two');
  publish(changesOf(getState()), 'Two');
  const one = getState().versions.find((v) => v.note === 'One');
  if (one) bringBack(one);
  const { live } = getState();
  expect(itemsOf(live, 'project').some((p) => p.data.name === 'One')).toBe(true);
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
