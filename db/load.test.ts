import { readdirSync, readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
// @ts-expect-error a plain script
import { idFor, load, prepare } from '../scripts/content.mjs';

// biome-ignore lint/suspicious/noExplicitAny: rows of any shape
type Row = any;
let pg: PGlite;
const db = {
  async query(sql: string, values?: unknown[]) {
    const done = await pg.query(sql, values);
    return { rows: done.rows as Row[], rowCount: done.affectedRows };
  },
};
const row = async (key: string) =>
  (await db.query('select * from items where id = $1', [idFor(key)])).rows[0];
const make =
  (title: string, more: object[] = []) =>
  () => [
    { key: 'group', kind: 'award-group', data: { name: 'Awards' } },
    {
      key: 'a',
      kind: 'award',
      parent: 'group',
      data: { title },
      missing: [{ field: 'date', need: 'x' }],
    },
    ...more,
  ];

beforeAll(async () => {
  pg = new PGlite();
  await pg.exec('create schema history');
  const folder = new URL('./migrations/', import.meta.url);
  for (const name of readdirSync(folder).sort()) {
    await pg.exec(readFileSync(new URL(name, folder), 'utf8'));
  }
  vi.spyOn(console, 'log').mockImplementation(() => {});
}, 60_000);
beforeEach(async () => {
  await pg.exec('truncate items, versions cascade; drop table if exists history.loaded');
});

it('changes what is there instead of doubling it', async () => {
  await load(db, make('One'));
  await load(db, make('Two'));
  expect((await db.query('select id from items')).rows).toHaveLength(2);
  expect((await row('a')).draft.title).toBe('Two');
});

it('leaves an item alone after it was edited by hand', async () => {
  await load(db, make('One'));
  await db.query(`update items set draft = jsonb_set(draft, '{title}', '"Mine"') where id = $1`, [
    idFor('a'),
  ]);
  await load(db, make('Two'));
  await load(db, make('Three'));
  expect((await row('a')).draft.title).toBe('Mine');
});

it('moves an item that left the file to the trash', async () => {
  await load(db, make('One', [{ key: 'b', kind: 'language', data: { name: 'SQL' } }]));
  await load(db, make('One'));
  expect((await row('b')).deleted_at).not.toBeNull();
  expect((await row('a')).deleted_at).toBeNull();
});

it('saves nothing when one item is wrong', async () => {
  const wrong = make('One', [{ key: 'b', kind: 'language', data: { nme: 'SQL' } }]);
  await expect(load(db, wrong)).rejects.toThrow('b:');
  expect((await db.query('select id from items')).rows).toHaveLength(0);
});

it('refuses links to nothing, and a second single item', () => {
  const link = { to: 'project', project: { item: idFor('gone') } };
  expect(() => prepare([{ key: 's', kind: 'social-link', data: { name: 'A', link } }])).toThrow(
    'is not a project',
  );
  expect(() =>
    prepare([
      { key: 'x', kind: 'hero' },
      { key: 'y', kind: 'hero' },
    ]),
  ).toThrow('only one');
});

it('keeps missing facts out of a published version', async () => {
  await load(db, make('One'));
  await db.query('select publish_finish((select id from publish_start()))');
  const { rows } = await db.query('select snapshot from versions');
  expect(rows[0].snapshot).toHaveLength(2);
  expect(JSON.stringify(rows)).not.toContain('missing');
  expect((await row('a')).missing).toHaveLength(1);
});
