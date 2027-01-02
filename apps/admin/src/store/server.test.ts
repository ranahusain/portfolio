// The admin and the real server together, with a small database inside the test.
import { readdirSync, readFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { sample } from '../../../../packages/content/src/sample.ts';
import { createApp } from '../../../api/src/app.ts';
import type { Published } from './publish.ts';

// Making the pages needs the built website. Here only the start and the end are used.
vi.mock('./publish.ts', () => ({
  publishAll: async (start: () => Promise<Published>) => {
    const { version } = await start();
    const { ask } = await import('./api.ts');
    const end = { code: __CODE__, closed: false, searchable: true, paths: ['/'], listed: ['/'] };
    return (await ask<{ number: number }>(`/publish/${version}/finish`, end)).number;
  },
}));

const folder = fileURLToPath(new URL('../../../../db/migrations/', import.meta.url).href);
const userId = '00000000-0000-4000-8000-0000000000aa';
const site = 'https://example.com';
let db: PGlite;
let server: Server;
let cookie = '';
const saves = new Map<string, string>();
let online = true;
const real = globalThis.fetch;

beforeAll(async () => {
  db = new PGlite();
  for (const name of readdirSync(folder).sort()) {
    await db.exec(readFileSync(join(folder, name), 'utf8'));
  }
  const app = createApp({
    version: 'test',
    code: __CODE__,
    tools: {
      db: async (sql, values = []) => (await db.query(sql, values)).rows,
      auth: async () => ({ status: 200, code: '', userId }),
      pages: {
        get: async () => null,
        put: async () => {},
        list: async () => ({ keys: [], list_complete: true }),
        delete: async () => {},
      },
      storage: {
        link: async () => '',
        size: async (_, path) => Buffer.byteLength(saves.get(path) ?? ''),
        read: async (_, path) => new Response(saves.get(path)),
        put: async (_, path, text) => void saves.set(path, text),
        remove: async (_, path) => void saves.delete(path),
      },
      visit: async () => 200,
      address: site,
      check: 'key',
      code: __CODE__,
      secret: 'only for tests',
      later: () => {},
    },
  });
  server = app.listen(0);
  const at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  globalThis.fetch = async (path, init) => {
    if (!online) throw new TypeError('no internet');
    const headers = { ...(init?.headers as object), Origin: site, Cookie: cookie };
    const res = await real(at + path, { ...init, headers });
    cookie = res.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return res;
  };
}, 60_000);
afterAll(() => {
  globalThis.fetch = real;
  server.close();
});
beforeEach(async () => {
  online = true;
  const { rows } = await db.query<{ tablename: string }>(
    "select tablename from pg_tables where schemaname = 'public'",
  );
  await db.exec(
    `truncate ${rows.map((t) => t.tablename).join(', ')} restart identity cascade;
     insert into admin_account (username, email, auth_user_id)
     values ('gardener', 'me@example.com', '${userId}')`,
  );
  for (const r of sample().rows) {
    await db.query(
      `insert into items (id, kind, parent_id, slug, position, hidden, draft)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [r.id, r.kind, r.parent_id, r.slug || null, r.position, r.hidden, JSON.stringify(r.data)],
    );
  }
  const { ask } = await import('./api.ts');
  await ask('/sign-in', { username: 'gardener', password: 'anything at all' });
});

/** One open admin. Two of them are two devices. */
async function device() {
  vi.resetModules();
  const store = await import('./store.ts');
  await store.tryAgain();
  await store.saveNow();
  const role = () => {
    const [found] = store.itemsOf(store.getState().draft, 'role');
    if (!found) throw new Error('The sample has no role.');
    return found;
  };
  const edit = (more: object) => store.edit<'role'>(role().id, (d) => ({ ...d, ...more }));
  return { ...store, role, editRole: edit, extra: () => store.getExtra() };
}
const saved = async (id: string) =>
  (
    await db.query<{ data: { title: string; place: string }; revision: number }>(
      'select draft as data, revision from items where id = $1',
      [id],
    )
  ).rows[0];

test('opening the admin changes nothing on the server', async () => {
  const before = await db.query('select id, revision from items order by id');
  const a = await device();
  expect(a.extra()).toMatchObject({ loading: 'ready', saving: 'saved' });
  expect((await db.query('select id, revision from items order by id')).rows).toEqual(before.rows);
});

test('an edit without internet is kept, and saved later', async () => {
  const a = await device();
  const { id } = a.role();
  online = false;
  a.editRole({ title: 'Written on a train' });
  await a.saveNow();
  expect(a.extra().saving).toBe('failed');
  expect(a.role().data.title).toBe('Written on a train');
  online = true;
  await a.saveNow();
  expect(a.extra().saving).toBe('saved');
  expect((await saved(id))?.data.title).toBe('Written on a train');
});

test('two devices can change different fields of the same thing', async () => {
  const a = await device();
  const b = await device();
  const { id } = a.role();
  a.editRole({ title: 'From the computer' });
  await a.saveNow();
  b.editRole({ place: 'From the phone' });
  await b.saveNow();
  await b.saveNow();
  expect(b.extra().clashes).toEqual([]);
  expect((await saved(id))?.data).toMatchObject({
    title: 'From the computer',
    place: 'From the phone',
  });
});

test.each(['mine', 'theirs'] as const)('the same field asks, and %s wins', async (which) => {
  const a = await device();
  const b = await device();
  const { id } = a.role();
  a.editRole({ title: 'First' });
  await a.saveNow();
  b.editRole({ title: 'Second' });
  await b.saveNow();
  expect(b.extra().clashes).toHaveLength(1);
  // Nothing was replaced without asking.
  expect((await saved(id))?.data.title).toBe('First');
  expect(b.role().data.title).toBe('Second');
  b.choose(id, which);
  await b.saveNow();
  const wanted = which === 'mine' ? 'Second' : 'First';
  expect((await saved(id))?.data.title).toBe(wanted);
  expect(b.role().data.title).toBe(wanted);
  expect(b.extra()).toMatchObject({ clashes: [], saving: 'saved' });
});

test('the trash is the same on every device, and things come back whole', async () => {
  const a = await device();
  const page = a
    .itemsOf(a.getState().draft, 'page')
    .find((p) => a.withInside(a.getState().draft, p.id).length > 1);
  const all = a.getState().draft.length;
  const { nameFor } = await import('./names.ts');
  a.remove([page?.id ?? ''], nameFor(a.getState().draft));
  await a.saveNow();
  const b = await device();
  const [gone] = b.getState().trash;
  expect(gone?.id).toBe(page?.id);
  expect(b.getState().draft.length + (gone?.items?.length ?? 0)).toBe(all);
  b.restore(gone?.id ?? '');
  await b.saveNow();
  expect((await device()).getState().draft).toHaveLength(all);
});

test('only the chosen changes go online, and an old version comes back', async () => {
  const a = await device();
  expect(await a.publish(a.changesOf(a.getState()), 'Everything')).toBe(1);
  expect(a.changesOf(a.getState())).toEqual([]);

  a.editRole({ title: 'New title' });
  const project = a.itemsOf(a.getState().draft, 'project')[0];
  a.edit<'project'>(project?.id ?? '', (d) => ({ ...d, name: 'New name' }));
  const role = a.changesOf(a.getState()).filter((c) => c.now?.kind === 'role');
  expect(await a.publish(role, 'One role')).toBe(2);
  expect(a.changesOf(a.getState()).map((c) => c.now?.kind)).toEqual(['project']);
  expect(a.itemsOf(a.getState().live, 'role')[0]?.data.title).toBe('New title');

  const first = a.getState().versions.find((v) => v.number === 1);
  if (!first) throw new Error('The first version is gone.');
  await a.openVersion(first.id);
  expect(a.getState().versions.find((v) => v.number === 1)?.items?.length).toBeGreaterThan(10);
  expect(await a.bringBack(first)).toBe(3);
  expect(a.itemsOf(a.getState().live, 'role')[0]?.data.title).not.toBe('New title');
  // What was published follows the old version. What was still waiting stays.
  expect(a.role().data.title).not.toBe('New title');
  expect(a.itemsOf(a.getState().draft, 'project')[0]?.data.name).toBe('New name');
  expect(a.changesOf(a.getState()).map((c) => c.now?.kind)).toEqual(['project']);
  expect(a.getState().versions[0]).toMatchObject({ number: 3, restored: 1 });
});

test('after being signed out, the edit is still there', async () => {
  const a = await device();
  const { id } = a.role();
  const mine = cookie;
  cookie = '';
  a.editRole({ title: 'Almost lost' });
  await a.saveNow();
  expect(a.extra().loading).toBe('signed-out');
  cookie = mine;
  expect(a.role().data.title).toBe('Almost lost');
  expect((await saved(id))?.data.title).not.toBe('Almost lost');
});

test('undo never deletes a message that is in the trash', async () => {
  await db.query("insert into messages (name, email, body) values ('Sara', 's@example.org', 'Hi')");
  const a = await device();
  a.editRole({ title: 'Something to undo' });
  const [message] = a.getState().messages;
  if (!message) throw new Error('The message did not arrive.');
  const gone = { id: message.id, when: a.today(), name: 'Sara', what: 'Message', message };
  a.change({ messages: [], trash: [gone, ...a.getState().trash] });
  a.undo();
  await a.saveNow();
  expect(a.getState().trash.map((t) => t.message?.name)).toContain('Sara');
  const { rows } = await db.query('select deleted_at is not null as gone from messages');
  expect(rows).toEqual([{ gone: true }]);
});

test('what you do with a message is there on every device', async () => {
  await db.query("insert into messages (name, email, body) values ('Sara', 's@example.org', 'Hi')");
  const a = await device();
  const more = { label: 'Job', note: 'Call her', saved: true, unread: false };
  a.change({ messages: a.getState().messages.map((m) => ({ ...m, ...more, place: 'archive' })) });
  await a.saveNow();
  const b = await device();
  expect(b.getState().messages).toMatchObject([{ ...more, place: 'archive', text: ['Hi'] }]);
  expect(b.extra().saving).toBe('saved');
});

test('a deleted project comes back whole, with a picture that was deleted by itself', async () => {
  const { rows } = await db.query<{ id: string }>(
    `insert into media (name, mime, bytes, width, height, path, state)
     values ('Shot', 'image/webp', 1, 1, 1, 'up/a/1.webp', 'ready') returning id`,
  );
  const picture = rows[0]?.id ?? '';
  const a = await device();
  const { nameFor } = await import('./names.ts');
  const project = a.itemsOf(a.getState().draft, 'project')[0];
  if (!project) throw new Error('The sample has no project.');
  const shot = { file: { media: picture }, illustration: false };
  a.edit<'project'>(project.id, (d) => ({ ...d, screenshot: shot }));
  await a.saveNow();
  const before = a.withInside(a.getState().draft, project.id);
  // The project and its case study.
  expect(before.length).toBeGreaterThan(1);
  a.remove([project.id], nameFor(a.getState().draft));
  const media = a.getState().media.find((m) => m.id === picture);
  if (!media) throw new Error('The picture is not here.');
  const gone = { id: picture, when: a.today(), name: 'Shot', what: 'File', media };
  expect(a.stillNeeded(gone, a.getState())).toBe('in-trash');
  a.change({ media: [], trash: [gone, ...a.getState().trash] });
  await a.saveNow();

  const b = await device();
  b.restore(b.getState().trash.find((t) => t.items)?.id ?? '');
  await b.saveNow();
  const c = (await device()).getState();
  expect(a.withInside(c.draft, project.id)).toEqual(before);
  expect(c.media.map((m) => m.id)).toEqual([picture]);
  expect(c.trash).toEqual([]);
});

test('an old backup comes back, and nothing made since then is lost', async () => {
  const a = await device();
  const { id } = a.role();
  a.editRole({ title: 'Then' });
  await a.makeBackup();
  const old = a.getState().backups[0];
  a.editRole({ title: 'Now' });
  const fresh = a.add('role', { ...a.role().data, title: 'Made later' });
  await a.putBack(await a.openBackup(old?.id ?? ''));
  await a.saveNow();
  const b = await device();
  expect((await saved(id))?.data.title).toBe('Then');
  expect(b.getState().trash.map((t) => t.id)).toEqual([fresh]);
  const [safety] = b.getState().backups;
  expect(safety).toMatchObject({ reason: 'before-restore', state: 'done' });
  const { items } = await b.openBackup(safety?.id ?? '');
  expect(items.find((i) => i.id === id)?.data).toMatchObject({ title: 'Now' });
});
