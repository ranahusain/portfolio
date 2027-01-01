import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

const folder = new URL('./migrations/', import.meta.url);
const migrations = readdirSync(folder)
  .sort()
  .map((name) => readFileSync(new URL(name, folder), 'utf8'));

let db: PGlite;
// biome-ignore lint/suspicious/noExplicitAny: rows of any shape
type Row = any;
const all = async (sql: string, values: unknown[] = []): Promise<Row[]> =>
  (await db.query(sql, values)).rows as Row[];
const one = async (sql: string, values: unknown[] = []): Promise<Row> =>
  (await all(sql, values))[0];

async function add(kind: string, slug: string | null, data: object = {}, parent?: string) {
  const row = await one(
    'insert into items (kind, slug, draft, parent_id) values ($1, $2, $3, $4) returning id',
    [kind, slug, data, parent ?? null],
  );
  return row.id as string;
}
async function publish(ids: string[] | null = null): Promise<number> {
  const build = await one('select id from publish_start($1)', [ids]);
  return (await one('select publish_finish($1) as n', [build.id])).n;
}
const item = (id: string) => one('select * from items where id = $1', [id]);
const trash = (...ids: string[]) => one('select trash_items($1) as n', [ids]);
const live = async () =>
  (await one("select snapshot from versions where state = 'live'")).snapshot as Row[];

beforeAll(async () => {
  db = new PGlite();
  for (const sql of migrations) await db.exec(sql);
}, 60_000);

// One database for all tests, emptied each time, because starting one takes seconds.
beforeEach(async () => {
  await db.exec('reset role');
  const tables = await all("select tablename as name from pg_tables where schemaname = 'public'");
  await db.exec(`truncate ${tables.map((t) => t.name).join(', ')} restart identity cascade`);
});

describe('publish', () => {
  it('changes the site only when the last step is done', async () => {
    const id = await add('role', 'intern', { title: 'Intern' });
    const build = await one('select id, state, changes from publish_start()');
    expect(build).toMatchObject({
      state: 'building',
      changes: [{ name: 'Intern', change: 'added' }],
    });
    expect((await item(id)).published).toBeNull();
    expect((await one('select publish_finish($1) as n', [build.id])).n).toBe(1);
    expect((await item(id)).published.data).toEqual({ title: 'Intern' });
    expect(await all('select * from item_changes')).toEqual([]);
  });

  it('keeps an edit made while the pages were building as unpublished', async () => {
    const id = await add('role', null, { title: 'One' });
    const build = await one('select id from publish_start()');
    await db.query('update items set draft = $1 where id = $2', [{ title: 'Two' }, id]);
    await db.query('select publish_finish($1)', [build.id]);
    expect((await item(id)).published.data.title).toBe('One');
    expect(await one('select change from item_changes')).toEqual({ change: 'changed' });
  });

  it('publishes only the chosen items', async () => {
    const a = await add('role', 'a');
    const b = await add('role', 'b');
    await publish([a]);
    expect((await live()).map((i) => i.id)).toEqual([a]);
    expect((await item(b)).published).toBeNull();
  });

  it('refuses an item inside something that is not on the site', async () => {
    const page = await add('page', 'work');
    const section = await add('section', null, {}, page);
    await expect(publish([section])).rejects.toThrow('needs_parent');
    expect(await publish([page, section])).toBe(1);
  });

  it('refuses two items with one address, and an empty publish', async () => {
    const a = await add('project', 'app');
    await publish();
    await expect(publish()).rejects.toThrow('nothing_to_publish');
    await db.query("update items set slug = 'old-app' where id = $1", [a]);
    const b = await add('project', 'app');
    await expect(publish([b])).rejects.toThrow('address_taken');
    expect(await publish()).toBe(2);
  });

  it('gives up an older build and never finishes it', async () => {
    await add('role', 'a');
    const first = await one('select id from publish_start()');
    const second = await one('select id from publish_start()');
    await expect(db.query('select publish_finish($1)', [first.id])).rejects.toThrow(
      'build_not_found',
    );
    expect((await one('select publish_finish($1) as n', [second.id])).n).toBe(1);
    expect(await all('select state from versions order by id')).toEqual([
      { state: 'failed' },
      { state: 'live' },
    ]);
  });

  it('never includes private notes', async () => {
    const id = await add('project', 'app', { title: 'App' });
    await db.query("update items set private_notes = 'secret words' where id = $1", [id]);
    await publish();
    expect(JSON.stringify(await all('select * from versions'))).not.toContain('secret words');
    expect(JSON.stringify((await item(id)).published)).not.toContain('secret words');
  });
});

describe('restore', () => {
  const restore = async (number: number) => {
    const old = await one('select id from versions where number = $1', [number]);
    const build = await one('select id from restore_start($1)', [old.id]);
    return (await one('select publish_finish($1) as n', [build.id])).n;
  };

  it('brings back texts, removed items and removes newer ones', async () => {
    const a = await add('role', 'a', { title: 'Old' });
    const b = await add('role', 'b', { title: 'Gone' });
    await publish();
    await db.query('update items set draft = $1 where id = $2', [{ title: 'New' }, a]);
    await trash(b);
    const c = await add('role', 'c');
    await publish();
    expect(await restore(1)).toBe(3);
    expect((await live()).map((i) => i.data.title).sort()).toEqual(['Gone', 'Old']);
    expect(await item(a)).toMatchObject({ draft: { title: 'Old' } });
    expect((await item(b)).deleted_at).toBeNull();
    // The newer item is off the site, but still there as a draft.
    expect(await item(c)).toMatchObject({ published: null, deleted_at: null });
  });

  it('never overwrites an unpublished edit', async () => {
    const a = await add('role', 'a', { title: 'Old' });
    await publish();
    await db.query('update items set draft = $1 where id = $2', [{ title: 'New' }, a]);
    await publish();
    await db.query('update items set draft = $1 where id = $2', [{ title: 'Typing' }, a]);
    await restore(1);
    const row = await item(a);
    expect([row.draft.title, row.published.data.title]).toEqual(['Typing', 'Old']);
  });

  it('brings back items that were deleted forever, with what was inside', async () => {
    const album = await add('album', 'trip');
    const photo = await add('photo', null, { title: 'Sea' }, album);
    await publish();
    await add('role', 'x');
    await trash(album);
    await publish();
    await db.query("select empty_trash(now() + interval '1 day')");
    expect(await item(photo)).toBeUndefined();
    await restore(1);
    expect(await item(photo)).toMatchObject({ parent_id: album, draft: { title: 'Sea' } });
  });

  it('gives a new address when a newer item uses the old one', async () => {
    const a = await add('project', 'app', { title: 'First' });
    await publish();
    await trash(a);
    await publish();
    await db.query("select empty_trash(now() + interval '1 day')");
    const b = await add('project', 'app', { title: 'Second' });
    await restore(1);
    expect((await item(b)).slug).toBe('app');
    expect((await item(a)).slug).toBe(`app-${a.slice(0, 8)}`);
    expect((await item(a)).published.slug).toBe('app');
  });
});

describe('reorder', () => {
  it('saves the order, and refuses an old list', async () => {
    const ids = [await add('role', 'a'), await add('role', 'b'), await add('role', 'c')];
    const turned = [...ids].reverse();
    await db.query('select reorder_items($1, null, $2)', ['role', turned]);
    const rows = await all('select id from items order by position');
    expect(rows.map((r) => r.id)).toEqual(turned);
    await add('role', 'd');
    await expect(db.query('select reorder_items($1, null, $2)', ['role', ids])).rejects.toThrow(
      'list_changed',
    );
  });
});

describe('trash', () => {
  it('takes what is inside along, and brings back only that', async () => {
    const album = await add('album', 'trip');
    const early = await add('photo', null, {}, album);
    const late = await add('photo', null, {}, album);
    await trash(early);
    expect((await trash(album)).n).toBe(2);
    await expect(db.query('select untrash_items($1)', [[late]])).rejects.toThrow('parent_in_trash');
    expect((await one('select untrash_items($1) as n', [[album]])).n).toBe(2);
    expect((await item(late)).deleted_at).toBeNull();
    expect((await item(early)).deleted_at).not.toBeNull();
  });

  it('waits with things visitors still see, and with things that are too new', async () => {
    const seen = await add('role', 'seen');
    await publish();
    await trash(seen, await add('role', 'new'));
    const early = await one("select empty_trash(now() - interval '30 days') as r");
    expect(early.r).toEqual({ deleted: 0, waiting: 0 });
    const now = await one("select empty_trash(now() + interval '1 day') as r");
    expect(now.r).toEqual({ deleted: 1, waiting: 1 });
    expect(await item(seen)).toBeDefined();
  });

  it('saves a job for every file it deletes', async () => {
    await db.query(
      `insert into media (name, mime, bytes, path, sizes, original_path, state, deleted_at)
       values ('sea', 'image/webp', 9, 'sea/2400.webp', '[{"width": 480, "path": "sea/480.webp"}]',
               'sea.webp', 'ready', now())`,
    );
    await db.query("select empty_trash(now() + interval '1 day')");
    expect((await one('select payload from jobs')).payload).toEqual({
      media: ['sea/2400.webp', 'sea/480.webp'],
      originals: ['sea.webp'],
      resumes: [],
    });
  });
});

describe('small rules', () => {
  it('knows where a file is used, also deep inside', async () => {
    const file = await one(
      "insert into media (name, mime, bytes, path) values ('a', 'image/webp', 1, 'a') returning id",
    );
    const id = await add('hero', null, {
      blocks: [{ photo: { media: file.id } }, { media: 'wrong' }],
    });
    await publish();
    const uses = await all('select item_id, place from media_uses order by place');
    expect(uses).toEqual([
      { item_id: id, place: 'draft' },
      { item_id: id, place: 'published' },
    ]);
    await db.query("update items set draft = '{}' where id = $1", [id]);
    expect(await all('select place from media_uses')).toEqual([{ place: 'published' }]);
  });

  it('counts edits, so an old tab can be noticed', async () => {
    const id = await add('role', 'a');
    await db.query('update items set hidden = true where id = $1', [id]);
    await db.query('update items set position = 4 where id = $1', [id]);
    expect((await item(id)).revision).toBe(3);
  });

  it('allows one address once, one main resume and one admin', async () => {
    await add('project', 'app');
    await expect(add('project', 'app')).rejects.toThrow('items_slug_taken');
    const resume =
      "insert into resumes (name, file_name, path, bytes, is_main) values ('a', 'a', $1, 1, true)";
    await db.query(resume, ['one']);
    await expect(db.query(resume, ['two'])).rejects.toThrow('resumes_one_main');
    const admin =
      "insert into admin_account (username, email, auth_user_id) values ('someone', 'a@example.com', gen_random_uuid())";
    await db.query(admin);
    await expect(db.query(admin)).rejects.toThrow('admin_account_pkey');
  });
});

describe('app role', () => {
  it('can do its work, and nothing else', async () => {
    await db.exec(`create schema neon_auth; create table neon_auth."user" (id int);
      set role portfolio_app`);
    await add('role', 'a');
    expect(await publish()).toBe(1);
    await db.query('select empty_trash(now())');
    for (const sql of [
      'select * from neon_auth."user"',
      'create table mine (id int)',
      'drop table items',
      'delete from versions',
      "update activity set what = 'x'",
      'alter table items disable trigger all',
    ]) {
      await expect(db.query(sql), sql).rejects.toThrow(/permission denied|must be owner/);
    }
  });

  it('is the only one, next to the owner, who can read the tables', async () => {
    await db.exec('create role stranger; set role stranger');
    await expect(db.query('select * from messages')).rejects.toThrow('permission denied');
    await expect(db.query('select publish_start()')).rejects.toThrow('permission denied');
  });
});

describe('the admin', () => {
  const save = async (rows: object[], gone: object[] = []) =>
    (
      await one('select save_items($1, $2) as r', [
        JSON.stringify(
          rows.map((r) => ({
            kind: 'role',
            parent_id: null,
            slug: null,
            position: 1,
            hidden: false,
            data: {},
            note: '',
            deleted: null,
            revision: 0,
            ...r,
          })),
        ),
        JSON.stringify(gone),
      ])
    ).r;
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  const these = async (changes: object[]) => {
    const build = await one('select * from publish_these($1, $2)', [
      JSON.stringify(changes),
      'A note',
    ]);
    await db.query('select publish_finish($1)', [build.id]);
    return build;
  };

  it('saves new items and edits, and keeps an edit from another device', async () => {
    expect((await save([{ id: id(1), data: { title: 'One' } }])).saved).toEqual({ [id(1)]: 1 });
    expect((await save([{ id: id(1), data: { title: 'Two' }, revision: 1 }])).saved).toEqual({
      [id(1)]: 2,
    });
    const late = await save([{ id: id(1), data: { title: 'Three' }, revision: 1 }]);
    expect(late.saved).toEqual({});
    expect(late.conflicts[0]).toMatchObject({ revision: 2, data: { title: 'Two' } });
    // The same thing sent twice is not a clash.
    expect((await save([{ id: id(1), data: { title: 'Two' }, revision: 1 }])).conflicts).toEqual(
      [],
    );
  });

  it('takes items in any order, and lets two of them swap addresses', async () => {
    await save([
      { id: id(1), kind: 'section', parent_id: id(2) },
      { id: id(2), kind: 'page', slug: 'a' },
      { id: id(3), kind: 'page', slug: 'b' },
    ]);
    await save([
      { id: id(2), kind: 'page', slug: 'b', revision: 1 },
      { id: id(3), kind: 'page', slug: 'a', revision: 1 },
    ]);
    expect((await item(id(2))).slug).toBe('b');
    await expect(save([{ id: id(4), kind: 'page', slug: 'a' }])).rejects.toThrow(
      'items_slug_taken',
    );
  });

  it('forgets a thing for good only when nothing else needs it', async () => {
    await save([{ id: id(1), kind: 'skill-layer' }, { id: id(2) }, { id: id(3) }]);
    await save([{ id: id(4), kind: 'tool', parent_id: id(1) }]);
    await these([{ id: id(3) }]);
    await save(
      [],
      [1, 2, 3].map((n) => ({ id: id(n), revision: 1 })),
    );
    expect(await item(id(2))).toBeUndefined();
    expect((await item(id(1))).deleted_at).not.toBeNull();
    expect((await item(id(3))).deleted_at).not.toBeNull();
    expect((await item(id(4))).deleted_at).toBeNull();
  });

  it('publishes only the chosen changes, and a new order on its own', async () => {
    await save([
      { id: id(1), position: 1, data: { title: 'One' } },
      { id: id(2), position: 2, data: { title: 'Two' } },
    ]);
    expect((await these([{ id: id(1) }, { id: id(2) }])).note).toBe('A note');
    await save([
      { id: id(1), position: 3, data: { title: 'One, new' }, revision: 1 },
      { id: id(2), position: 2, data: { title: 'Two, new' }, revision: 1 },
      { id: id(3), position: 2.5, data: { title: 'Between' } },
    ]);
    const titles = async () => (await live()).map((i) => i.data.title);
    await these([{ id: 'order:role:' }]);
    expect(await titles()).toEqual(['Two', 'One']);
    await these([{ id: id(3) }, { id: id(1), data: { title: 'Without a link' } }]);
    expect(await titles()).toEqual(['Two', 'Between', 'Without a link']);
    expect((await item(id(1))).draft.title).toBe('One, new');
  });

  it('publishes a removal together with what was inside', async () => {
    await save([
      { id: id(1), kind: 'page', slug: 'a' },
      { id: id(2), kind: 'section', parent_id: id(1) },
      { id: id(3) },
    ]);
    await these([1, 2, 3].map((n) => ({ id: id(n) })));
    await trash(id(1));
    await these([{ id: id(1) }]);
    expect((await live()).map((i) => i.id)).toEqual([id(3)]);
  });
});
