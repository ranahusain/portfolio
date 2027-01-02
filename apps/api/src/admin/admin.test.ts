import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app';
import { resumeFor } from '../resume';
import { admin } from '.';
import { nightly } from './backups';
import { runDue } from './later';
import { tick } from './timer';
import type { AuthAnswer, Mail, Tools } from './tools';

const folder = fileURLToPath(new URL('../../../../db/migrations/', import.meta.url).href);
const userId = '00000000-0000-4000-8000-0000000000aa';
const site = 'https://example.com';
let db: PGlite;
let password = '';
let answer: AuthAnswer | 'down' | null = null;
const asked: { path: string; body: Record<string, string> }[] = [];
let waiting: Promise<unknown>[] = [];
const kv = new Map<string, string>();

/** What the browser has sent to the storage: the address of each file, and its size. */
const stored = new Map<string, number>();
const texts = new Map<string, string>();
let storageDown = false;
let removed: string[] = [];
let mails: Mail[] = [];
let mailDown = false;

const tools: Tools = {
  storage: {
    link: async (bucket, path, type, bytes) => `${bucket}/${path}|${type}|${bytes}`,
    size: async (bucket, path) => stored.get(`${bucket}/${path}`) ?? null,
    read: async (bucket, path) =>
      stored.has(`${bucket}/${path}`) ? new Response(texts.get(path) ?? `%PDF-${path}`) : null,
    put: async (bucket, path, text) => {
      if (storageDown) throw new Error('The storage is full');
      texts.set(path, text);
      stored.set(`${bucket}/${path}`, Buffer.byteLength(text));
    },
    remove: async (bucket, path) => {
      stored.delete(`${bucket}/${path}`);
      removed.push(`${bucket}/${path}`);
    },
  },
  db: async (sql, values = []) => (await db.query(sql, values)).rows,
  auth: async (path, body) => {
    const said = body as Record<string, string>;
    asked.push({ path, body: said });
    if (answer === 'down') throw new Error('no internet');
    if (answer) return answer;
    if (path === 'sign-in/email') {
      const right = said.email === 'me@example.com' && said.password === password;
      return right
        ? { status: 200, code: '', userId, cookie: 'neon=1' }
        : { status: 401, code: '' };
    }
    if (path === 'reset-password') {
      if (said.token !== 'good') return { status: 400, code: 'INVALID_TOKEN' };
      password = said.newPassword ?? '';
    }
    if (path === 'change-password') password = said.newPassword ?? '';
    return { status: 200, code: '' };
  },
  pages: {
    get: async (key) => kv.get(key) ?? null,
    put: async (key, value) =>
      void kv.set(key, typeof value === 'string' ? value : new TextDecoder().decode(value)),
    list: async ({ prefix }) => ({
      keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })),
      list_complete: true,
    }),
    delete: async (key) => void kv.delete(key),
  },
  visit: async (address) => {
    if (address.includes('quiet')) throw new Error('no answer');
    return Number(/\d{3}/.exec(address)?.[0] ?? 200);
  },
  human: async (given) => ({ person: given === 'person', said: given }),
  mail: async (mail) => {
    if (mailDown) throw new Error('no mail');
    mails.push(mail);
  },
  check: 'key',
  address: site,
  code: 'abc',
  secret: 'only for tests',
  later: (work) => void waiting.push(work),
};
const app = createApp({ version: 'test', code: 'abc', tools });
const from = (path: string, body: object = {}, more: Record<string, string> = {}) =>
  request(app)
    .post(`/api/admin${path}`)
    .set({ Origin: site, 'cf-connecting-ip': '1.1.1.1', ...more })
    .send(body);
const signIn = (word = password, more = {}) =>
  from('/sign-in', { username: 'Gardener', password: word }, more);
async function cookie(more = {}) {
  const res = await signIn(password, more).expect(200);
  return String(res.headers['set-cookie']).split(';')[0] ?? '';
}
const count = async (table: string) =>
  Number((await tools.db(`select count(*) as n from ${table}`))[0].n);

beforeAll(async () => {
  db = new PGlite();
  for (const name of readdirSync(folder).sort()) {
    await db.exec(readFileSync(join(folder, name), 'utf8'));
  }
}, 60_000);
beforeEach(async () => {
  const tables = await tools.db("select tablename from pg_tables where schemaname = 'public'");
  await db.exec('reset role');
  await db.exec(
    `truncate ${tables.map((t) => t.tablename).join(', ')} restart identity cascade;
     insert into admin_account (username, email, auth_user_id)
     values ('gardener', 'me@example.com', '${userId}');
     set role portfolio_app`,
  );
  password = 'a long enough password';
  answer = null;
  asked.length = 0;
  waiting = [];
  kv.clear();
  stored.clear();
  removed = [];
  mails = [];
  mailDown = false;
  storageDown = false;
});

describe('signing in', () => {
  it('no admin address answers without a session', async () => {
    type Layer = { route?: { path: string; methods: Record<string, boolean> } };
    const routes = (admin(tools) as unknown as { stack: Layer[] }).stack.flatMap(({ route }) =>
      route ? Object.keys(route.methods).map((method) => ({ method, path: route.path })) : [],
    );
    const open = ['/sign-in', '/forgot', '/new-password'];
    expect(routes.length).toBeGreaterThan(12);
    for (const { method, path } of routes.filter((r) => !open.includes(r.path))) {
      const res = await request(app)
        [method as 'get'](`/api/admin${path.replace(':id', '1')}`)
        .set({ Origin: site, Cookie: '__Host-admin=made-up' });
      expect([path, res.status, res.body]).toEqual([path, 401, { error: 'signed_out' }]);
    }
  });

  it('gives a cookie that scripts cannot read, and keeps only its hash', async () => {
    const res = await signIn().expect(200);
    const set = String(res.headers['set-cookie']);
    expect(set).toMatch(/^__Host-admin=[\w-]{43};/);
    for (const rule of ['HttpOnly', 'Secure', 'SameSite=Strict', 'Path=/']) {
      expect(set).toContain(rule);
    }
    const code = set.slice(13, 56);
    const [row] = await tools.db('select code_hash from admin_sessions');
    expect(row.code_hash).toBe(createHash('sha256').update(code).digest('hex'));
    await request(app).get('/api/admin/content').set('Cookie', `__Host-admin=${code}`).expect(200);
  });

  it('says the same for a wrong name and a wrong password, after the same steps', async () => {
    const a = await from('/sign-in', { username: 'nobody', password });
    const b = await signIn('something else entirely');
    expect([a.status, a.body]).toEqual([b.status, b.body]);
    expect(a.body).toEqual({ error: 'wrong' });
    expect(asked).toHaveLength(2);
  });

  it('lets a place wait after 5 wrong tries, and nobody else', async () => {
    for (let n = 0; n < 5; n++) await signIn('not the password').expect(401);
    expect((await signIn()).body).toEqual({ error: 'too_many' });
    expect(asked).toHaveLength(5);
    await signIn(password, { 'cf-connecting-ip': '2.2.2.2' }).expect(200);
    await tools.db("update sign_in_attempts set at = now() - interval '16 minutes'");
    await signIn().expect(200);
  });

  it('does not count a try that Neon never looked at', async () => {
    answer = { status: 429, code: '' };
    expect((await signIn()).body).toEqual({ error: 'busy' });
    answer = 'down';
    expect((await signIn()).body).toEqual({ error: 'not_reached' });
    expect(await count('sign_in_attempts')).toBe(0);
  });

  it('refuses another Neon user', async () => {
    answer = { status: 200, code: '', userId: '00000000-0000-4000-8000-0000000000bb' };
    await signIn().expect(401);
  });

  it('refuses requests from other websites', async () => {
    await signIn(password, { Origin: 'https://evil.example' }).expect(403);
    await signIn(password, { 'Sec-Fetch-Site': 'cross-site' }).expect(403);
    await request(app).post('/api/admin/sign-in').send({}).expect(403);
  });

  it('ends after 30 days without use', async () => {
    const mine = await cookie();
    const read = () => request(app).get('/api/admin/account').set('Cookie', mine);
    await tools.db("update admin_sessions set last_used_at = now() - interval '29 days'");
    expect((await read().expect(200)).headers['set-cookie']).toBeDefined();
    expect((await read().expect(200)).headers['set-cookie']).toBeUndefined();
    await tools.db("update admin_sessions set last_used_at = now() - interval '31 days'");
    await read().expect(401);
  });
});

describe('passwords', () => {
  it('always says the same about a reset email, and sends at most 3 an hour', async () => {
    const right = await from('/forgot', { username: 'gardener' });
    const wrong = await from('/forgot', { username: 'nobody' });
    expect([right.status, right.body]).toEqual([wrong.status, wrong.body]);
    for (let n = 0; n < 4; n++) {
      await from('/forgot', { username: 'gardener' });
      await Promise.all(waiting);
    }
    expect(asked).toHaveLength(3);
    expect(asked[0]?.body.redirectTo).toBe(`${site}/admin/new-password`);
  });

  it('a new password signs out every other device', async () => {
    const old = await cookie();
    await from('/new-password', { token: 'bad', password: 'a brand new password' }).expect(400);
    await from('/new-password', { token: 'good', password: 'short' }).expect(400);
    await from('/new-password', { token: 'good', password: 'a brand new password' }).expect(200);
    await request(app).get('/api/admin/account').set('Cookie', old).expect(401);
    expect(await count('admin_sessions')).toBe(1);
  });

  it('can be changed with the password of now', async () => {
    const mine = await cookie();
    await cookie({ 'cf-connecting-ip': '3.3.3.3' });
    const next = 'a brand new password';
    const ask = (now: string) => from('/change-password', { now, next }, { Cookie: mine });
    expect((await ask('wrong one here')).body).toEqual({ error: 'wrong' });
    await ask('a long enough password').expect(200);
    expect(password).toBe(next);
    expect(await count('admin_sessions')).toBe(1);
  });

  it('signs out one device, all others, or this one', async () => {
    const mine = await cookie();
    await cookie();
    await cookie();
    const more = { Cookie: mine };
    const { body } = await request(app).get('/api/admin/account').set(more);
    expect(body.devices.map((d: { here: boolean }) => d.here)).toEqual([true, false, false]);
    expect((await from('/sign-out-others', { id: body.devices[1].id }, more)).body.count).toBe(1);
    expect((await from('/sign-out-others', {}, more)).body.count).toBe(1);
    await from('/sign-out', {}, more).expect(200);
    await from('/username', { username: 'someone' }, more).expect(401);
  });
});

describe('editing and publishing', () => {
  const id = '00000000-0000-4000-8000-000000000001';
  const role = (title: string, revision = 0) => ({
    id,
    kind: 'role',
    parent_id: null,
    slug: null,
    position: 1.5,
    hidden: false,
    data: { title },
    note: '',
    deleted: null,
    revision,
  });
  const page = (version: string, path: string, mine: string, html: string) =>
    request(app)
      .put(`/api/admin/publish/${version}/page`)
      .query({ path, code: 'abc' })
      .set({ Origin: site, Cookie: mine, 'Content-Type': 'text/html' })
      .send(html);

  it('saves, warns about another device, and refuses broken data', async () => {
    const more = { Cookie: await cookie() };
    await from('/save', { items: [role('One')] }, more).expect(200);
    const late = await from('/save', { items: [role('Two')] }, more).expect(200);
    expect(late.body.conflicts[0].data.title).toBe('One');
    const bad = { ...role('x', 1), data: { title: 7 } };
    expect((await from('/save', { items: [bad] }, more)).body).toEqual({ error: 'bad_item' });
    await from('/save', { items: [{ ...role('x'), kind: 'constructor' }] }, more).expect(400);
    const moved = [{ id, from: '/old', to: '/new' }];
    await from('/save', { moved }, more).expect(200);
    const { body } = await request(app).get('/api/admin/content').set(more);
    expect(body.items).toMatchObject([{ id, revision: 1, position: 1.5, published: null }]);
    expect(body.moved).toEqual(moved);
  });

  it('visitors see nothing new before the last step', async () => {
    const mine = await cookie();
    const more = { Cookie: mine };
    await from('/save', { items: [role('One')] }, more);
    const start = { code: 'abc', changes: [{ id }], note: 'One role' };
    expect((await from('/publish', { ...start, code: 'old' }, more)).body.error).toBe('new_code');
    const { body } = await from('/publish', start, more).expect(200);
    expect(body.content.rows[0].data.title).toBe('One');
    await page(body.version, '/', mine, '<p>new</p>').expect(200);
    await page(body.version, '/../x', mine, 'x').expect(400);
    expect([...kv.keys()].filter((k) => !k.startsWith('page/'))).toEqual([]);

    const end = { code: 'abc', closed: false, searchable: true, paths: ['/'], listed: ['/'] };
    const finish = () => from(`/publish/${body.version}/finish`, end, more).expect(200);
    expect((await finish()).body).toEqual({ number: 1 });
    // The answer got lost, and the admin asks again.
    expect((await finish()).body).toEqual({ number: 1 });
    const online = JSON.parse(kv.get('online/abc') ?? '');
    expect(kv.get(`page/abc/${online.build}//`)).toBe('<p>new</p>');
    expect(JSON.parse(kv.get('content') ?? '').rows).toHaveLength(1);
    await page(body.version, '/', mine, 'late').expect(409);
    expect((await from('/publish', start, more)).body.error).toBe('nothing_to_publish');

    await from('/save', { items: [role('Two', 1)] }, more);
    const next = (await from('/publish', start, more)).body;
    await from(`/publish/${next.version}/finish`, end, more).expect(200);
    const back = await from(`/versions/${body.version}/bring-back`, { code: 'abc' }, more);
    expect(back.body.content.rows[0].data.title).toBe('One');
    const old = await request(app).get(`/api/admin/versions/${body.version}`).set(more);
    expect(old.body[0].data.title).toBe('One');
  });

  it('private notes stay with you', async () => {
    const more = { Cookie: await cookie() };
    const secret = 'ask two friends first';
    const project = { ...role('x'), kind: 'project', slug: 'x', note: secret };
    const data = { name: 'X', summary: 'Y', type: null };
    await from('/save', { items: [{ ...project, data }] }, more).expect(200);
    const start = { code: 'abc', changes: [{ id }], note: '' };
    const sent = await from('/publish', start, more).expect(200);
    const end = { code: 'abc', closed: false, searchable: true, paths: ['/'], listed: ['/'] };
    await from(`/publish/${sent.body.version}/finish`, end, more).expect(200);
    const mine = await request(app).get('/api/admin/content').set(more);
    expect(mine.body.items[0].note).toBe(secret);
    // What the pages are made from, what is stored for visitors, and what every version keeps.
    const versions = await tools.db('select snapshot::text, changes::text from versions');
    const everything = JSON.stringify([sent.body, [...kv.entries()], versions]);
    expect(everything).toContain('"X');
    expect(everything).not.toContain(secret);
    // A word about a private field can't be hidden inside the public data either.
    const sneaky = { ...project, revision: 1, data: { ...data, private_notes: secret } };
    await from('/save', { items: [sneaky] }, more).expect(400);
  });

  it('opens a link and says what visitors find', async () => {
    const more = { Cookie: await cookie() };
    const check = async (address: unknown) => (await from('/check-link', { address }, more)).body;
    expect(await check('https://example.com/404')).toEqual({ found: 'missing' });
    expect(await check('https://example.com/503')).toEqual({ found: 'silent' });
    expect(await check('https://quiet.example.com')).toEqual({ found: 'silent' });
    expect(await check('https://example.com/403')).toEqual({ found: 'unsure' });
    expect(await check('https://example.com/')).toEqual({ found: 'ok' });
    const wrong = [
      '',
      7,
      'ftp://example.com',
      'http://localhost',
      'http://10.0.0.1/',
      'http://[::1]/',
      'https://me:pass@example.com',
      'https://example.com:8080',
    ];
    for (const address of wrong) expect(await check(address)).toEqual({ error: 'bad_address' });
  });

  it('makes one private link at a time', async () => {
    const more = { Cookie: await cookie() };
    const a = (await from('/preview-link', { on: true }, more)).body.link;
    const b = (await from('/preview-link', { on: true }, more)).body.link;
    expect(a.code).toMatch(/^[\w-]{24}$/);
    const on = await tools.db('select code from preview_links where off_at is null');
    expect(on).toEqual([{ code: b.code }]);
    expect((await from('/preview-link', { on: false }, more)).body.link).toBeNull();
  });
});

describe('uploading', () => {
  const picture = {
    name: 'crowd.jpg',
    type: 'webp',
    width: 960,
    height: 640,
    sizes: [
      { width: 360, bytes: 100 },
      { width: 960, bytes: 300 },
    ],
    original: { type: 'webp', bytes: 900 },
  };
  /** Does what the browser does with the links. */
  const send = (links: string[]) => {
    for (const link of links) {
      const [path = '', , bytes] = link.split('|');
      stored.set(path, Number(bytes));
    }
  };
  const upload = async (Cookie: string) => {
    const { body } = await from('/upload', picture, { Cookie }).expect(200);
    send(body.links);
    return (await from(`/upload/${body.id}/done`, {}, { Cookie }).expect(200)).body;
  };
  const mediaNow = async (Cookie: string) =>
    (await request(app).get('/api/admin/content').set({ Origin: site, Cookie })).body.media;

  it('strangers get no links', async () => {
    await from('/upload', picture).expect(401);
    expect(await count('media')).toBe(0);
  });

  it('a photo is in Media only after every file arrived', async () => {
    const Cookie = await cookie();
    const { body } = await from('/upload', picture, { Cookie }).expect(200);
    expect(body.links.map((l: string) => l.split('|').slice(1))).toEqual([
      ['image/webp', '100'],
      ['image/webp', '300'],
      ['image/webp', '900'],
    ]);
    expect(body.links[0]).toMatch(/^media\/up\/[0-9a-f]{32}\/360\.webp/);
    expect(body.links[2]).toMatch(/^originals\/up\/[0-9a-f]{32}\.webp/);
    send(body.links.slice(0, 2));
    const no = await from(`/upload/${body.id}/done`, {}, { Cookie }).expect(409);
    expect(no.body.error).toBe('not_arrived');
    expect(await mediaNow(Cookie)).toEqual([]);

    send(body.links);
    const yes = await from(`/upload/${body.id}/done`, {}, { Cookie }).expect(200);
    expect(yes.body).toMatchObject({ id: body.id, name: 'crowd.jpg', width: 960, stored: 1300 });
    expect(await mediaNow(Cookie)).toEqual([yes.body]);
  });

  it.each([
    ['another type', { type: 'html' }],
    ['a type that is not ours', { type: 'constructor' }],
    ['no name', { name: ' ' }],
    ['no sizes', { sizes: [] }],
    ['sizes in the wrong order', { sizes: [...picture.sizes].reverse() }],
    ['a size that is too large', { sizes: [{ width: 960, bytes: 99_000_000 }] }],
    ['a large copy of another type', { original: { type: 'exe', bytes: 5 } }],
  ])('refuses %s', async (_, more) => {
    const Cookie = await cookie();
    await from('/upload', { ...picture, ...more }, { Cookie }).expect(400);
    expect(await count('media')).toBe(0);
  });

  it('says when the storage is full', async () => {
    const Cookie = await cookie();
    await tools.db(
      "insert into media (name, mime, bytes, path, state) values ('big', 'image/webp', 5200000000, 'big.webp', 'ready')",
    );
    const res = await from('/upload', picture, { Cookie }).expect(409);
    expect(res.body.error).toBe('full');
  });

  it('an upload that was never finished is cleaned up after a day', async () => {
    const Cookie = await cookie();
    const { body } = await from('/upload', picture, { Cookie }).expect(200);
    send(body.links);
    await tools.db("update media set created_at = now() - interval '2 days'");
    await upload(Cookie);
    await Promise.all(waiting);
    expect(removed).toHaveLength(3);
    expect(await count('media')).toBe(1);
  });

  it('deleting for good removes the files too, but not of a photo that is online', async () => {
    const Cookie = await cookie();
    const { id } = await upload(Cookie);
    const other = await upload(Cookie);
    await tools.db('update media set deleted_at = now()');
    await tools.db(
      `insert into items (kind, draft, published) values
       ('photo', '{}', jsonb_build_object('file', jsonb_build_object('media', $1::text)))`,
      [other.id],
    );
    await from('/forget-files', { ids: [id, other.id] }, { Cookie }).expect(200);
    await Promise.all(waiting);
    expect(new Set(removed).size).toBe(3);
    expect(stored.size).toBe(3);
    expect((await tools.db('select state from jobs')).map((j) => j.state)).toEqual(['done']);
    expect((await mediaNow(Cookie)).map((m: { id: string }) => m.id)).toEqual([other.id]);
  });
});

describe('resumes', () => {
  const add = async (Cookie: string, name: string, more = {}) => {
    const { body } = await from('/resumes/upload', { bytes: 900 }, { Cookie }).expect(200);
    stored.set(`resumes/${body.path}`, 900);
    const sent = { path: body.path, name, fileName: 'Me-Resume.pdf', pages: 1, ...more };
    return { sent, ...(await from('/resumes', sent, { Cookie }).expect(200)).body };
  };
  const visit = async (path: string, headers: Record<string, string> = {}) => {
    const res = await resumeFor(
      new Request(site + path, { headers: { 'User-Agent': 'Mozilla/5.0', ...headers } }),
      tools,
    );
    await Promise.all(waiting);
    return res;
  };
  type Row = { id: string; name: string; main: boolean; link: { code: string; opened: number } };
  const named = (list: Row[], name: string) => list.find((r) => r.name === name) as Row;

  it('the first one is the main download, and the next ones only have a private link', async () => {
    const Cookie = await cookie();
    expect(await visit('/resume/me-resume.pdf')).toBeNull();
    const first = await add(Cookie, 'Main');
    const { list } = await add(Cookie, 'Internship');
    expect(list.map((r: Row) => [r.name, r.main])).toEqual([
      ['Main', true],
      ['Internship', false],
    ]);
    const res = await visit('/resume/any/old-address.pdf');
    expect(await res?.text()).toBe(`%PDF-${first.sent.path}`);
    expect(res?.headers.get('Content-Disposition')).toBe('attachment; filename="Me-Resume.pdf"');
    const { code } = named(list, 'Internship').link;
    expect(code).toMatch(/^internship-[\w-]{20}$/);
    const other = await visit(`/r/${code}`);
    expect(await other?.text()).not.toBe(`%PDF-${first.sent.path}`);
    expect(other?.headers.get('X-Robots-Tag')).toBe('noindex');
  });

  it('a private link stops when it is off, renewed, or its resume is in the trash', async () => {
    const Cookie = await cookie();
    await add(Cookie, 'Main');
    const { id, list } = await add(Cookie, 'Job');
    const link = `/r/${named(list, 'Job').link.code}`;
    const change = (path: string, body: object) =>
      from(`/resumes/${id}${path}`, body, { Cookie }).expect(200);
    await change('/link', { on: false });
    expect(await visit(link)).toBeNull();
    await change('/link', { on: true });
    expect(await visit(link)).not.toBeNull();
    await change('', { deleted: true });
    expect(await visit(link)).toBeNull();
    await change('', { deleted: false });
    expect(await visit(link)).not.toBeNull();
    const fresh = await change('/link', { fresh: true });
    expect(await visit(link)).toBeNull();
    expect(await visit(`/r/${named(fresh.body.list, 'Job').link.code}`)).not.toBeNull();
  });

  it('counts downloads by people, and nothing else', async () => {
    const Cookie = await cookie();
    await add(Cookie, 'Main');
    const { list } = await add(Cookie, 'Job');
    await visit('/resume/r.pdf');
    await visit('/resume/r.pdf');
    await visit('/resume/r.pdf?open');
    await visit('/resume/r.pdf', { Cookie });
    await visit('/resume/r.pdf', { 'User-Agent': 'Googlebot/2.1' });
    await visit(`/r/${named(list, 'Job').link.code}`);
    const { body } = await request(app).get('/api/admin/content').set({ Cookie }).expect(200);
    expect(body.resumes.month).toBe(2);
    expect(named(body.resumes.list, 'Job').link.opened).toBe(1);
  });

  it('a replacement takes the place, and undo gives it back', async () => {
    const Cookie = await cookie();
    const old = await add(Cookie, 'Main');
    const next = await add(Cookie, 'Main', { instead: old.id });
    expect(await (await visit('/resume/r.pdf'))?.text()).toBe(`%PDF-${next.sent.path}`);
    await from(`/resumes/${old.id}/instead`, { old: next.id }, { Cookie }).expect(200);
    expect(await (await visit('/resume/r.pdf'))?.text()).toBe(`%PDF-${old.sent.path}`);
  });

  it('can change the main one and its file name, and be without one', async () => {
    const Cookie = await cookie();
    const first = await add(Cookie, 'Main');
    const second = await add(Cookie, 'New');
    const change = (id: string, body: object) => from(`/resumes/${id}`, body, { Cookie });
    await change(second.id, { main: true, fileName: 'New-Name.pdf' }).expect(200);
    const res = await visit('/resume/r.pdf');
    expect(await res?.text()).toBe(`%PDF-${second.sent.path}`);
    expect(res?.headers.get('Content-Disposition')).toContain('"New-Name.pdf"');
    await change(second.id, { deleted: true }).expect(200);
    expect(await visit('/resume/r.pdf')).toBeNull();
    await change(first.id, { fileName: 'a"b.pdf' }).expect(400);
    await change('nothing', { main: true }).expect(404);
  });

  it('adds a file once, only when it arrived, and removes it for good', async () => {
    const Cookie = await cookie();
    const { sent, id } = await add(Cookie, 'Main');
    await from('/resumes', sent, { Cookie }).expect(200);
    expect(await count('resumes')).toBe(1);
    const { body } = await from('/resumes/upload', { bytes: 900 }, { Cookie }).expect(200);
    const lost = { ...sent, path: body.path };
    expect((await from('/resumes', lost, { Cookie }).expect(409)).body.error).toBe('not_arrived');
    await from('/resumes/upload', { bytes: 11 * 1024 * 1024 }, { Cookie }).expect(400);
    await from(`/resumes/${id}`, { deleted: true }, { Cookie }).expect(200);
    await from('/forget-files', { ids: [id] }, { Cookie }).expect(200);
    await Promise.all(waiting);
    expect(removed).toEqual([`resumes/${sent.path}`]);
    expect(await count('resumes')).toBe(0);
  });
});

describe('messages', () => {
  const field = (name: string, type: string, needed = true) => ({
    name,
    type,
    needed,
    choices: [],
  });
  // Without "show" and "blockSpam", because their normal value is on.
  const form = {
    button: 'Send',
    thanks: 'Thanks',
    failed: 'Failed',
    fields: [
      field('Your name', 'short'),
      field('Email', 'email'),
      field('About', 'short', false),
      field('Message', 'long'),
    ],
  };
  const good = { 'Your name': 'Sara', Email: 'sara@example.org', About: 'A role', Message: 'Hi' };
  const online = (data = {}, draft = {}) =>
    tools.db(
      `insert into items (kind, draft, published)
       values ('form', $1::jsonb, jsonb_build_object('data', $2::jsonb))`,
      [JSON.stringify({ emailAlert: true, ...draft }), JSON.stringify({ ...form, ...data })],
    );
  const write = async (answers: object = good, more = {}, headers = {}) => {
    const res = await request(app)
      .post('/api/messages')
      .set({ Origin: site, 'cf-connecting-ip': '2.2.2.2', ...headers })
      .send({ answers, check: 'person', ...more });
    await Promise.all(waiting);
    return res;
  };
  const inbox = async (Cookie: string) =>
    (await request(app).get('/api/admin/content').set({ Cookie }).expect(200)).body.messages.list;

  it('a message arrives in the inbox and by email, and code in it stays text', async () => {
    await online();
    const code = '<script>alert(1)</script>\nBcc: x@example.com';
    expect((await write({ ...good, 'Your name': 'Sara\nBcc: x', Message: code })).status).toBe(200);
    const [m] = await inbox(await cookie());
    expect(m).toMatchObject({ name: 'Sara Bcc: x', email: 'sara@example.org', body: code });
    expect(m).toMatchObject({ spam: false, read: false, alert: null });
    expect(mails).toHaveLength(1);
    expect(mails[0]).toMatchObject({ to: 'me@example.com', replyTo: 'sara@example.org' });
    expect(mails[0]?.subject).toBe('New message from Sara Bcc: x');
    expect(mails[0]?.text).toContain(code);
  });

  it('a failed email never loses the message, and can be sent again', async () => {
    await online();
    mailDown = true;
    await write();
    const Cookie = await cookie();
    expect((await inbox(Cookie))[0].alert).toBe('failed');
    mailDown = false;
    const again = await from('/messages/alerts', {}, { Cookie }).expect(200);
    expect(again.body).toEqual({ sent: 1, failed: 0 });
    expect((await inbox(Cookie))[0].alert).toBeNull();
    await from('/messages/alerts', {}, { Cookie }).expect(200);
    expect(mails).toHaveLength(1);
  });

  it('keeps spam apart, without an email', async () => {
    await online();
    await write(good, { check: 'robot' });
    await write(good, { extra: 'buy this' });
    expect((await inbox(await cookie())).map((m: { spam: boolean }) => m.spam)).toEqual([
      true,
      true,
    ]);
    expect(mails).toEqual([]);
    expect(await tools.db('select spam_check from messages order by spam_check')).toEqual([
      { spam_check: 'hidden field filled in' },
      { spam_check: 'robot' },
    ]);
  });

  it('sends no email when you turned that off, and checks nothing when that is off', async () => {
    await online({ blockSpam: false }, { emailAlert: false });
    await write(good, { check: '' });
    const [m] = await inbox(await cookie());
    expect([m.spam, m.alert, mails.length]).toEqual([false, null, 0]);
  });

  it.each([
    ['no name', { ...good, 'Your name': ' ' }],
    ['a broken email address', { ...good, Email: 'sara' }],
    ['two email addresses', { ...good, Email: 'a@b.co,c@d.co' }],
    ['something else than text', { ...good, Message: { a: 1 } }],
    ['a very long text', { ...good, Message: 'a'.repeat(5001) }],
    ['nothing', {}],
  ])('refuses %s', async (_, answers) => {
    await online();
    expect((await write(answers)).status).toBe(400);
    expect(await count('messages')).toBe(0);
  });

  it('accepts a page that was opened before the form changed', async () => {
    await online();
    expect((await write({ 'Old question': 'Old answer', Message: 'Hi' })).status).toBe(200);
    expect((await inbox(await cookie()))[0].answers['Old question']).toBe('Old answer');
  });

  it('stops after five in an hour, for one visitor only', async () => {
    await online();
    for (let i = 0; i < 5; i++) expect((await write()).status).toBe(200);
    expect((await write()).status).toBe(429);
    expect((await write(good, {}, { 'cf-connecting-ip': '3.3.3.3' })).status).toBe(200);
    expect(await count('messages')).toBe(6);
  });

  it('is closed for other websites, and when the form is off', async () => {
    await online({ show: false });
    expect((await write()).status).toBe(404);
    expect((await write(good, {}, { Origin: 'https://evil.example' })).status).toBe(403);
  });

  it('saves what you change, and deletes for good', async () => {
    await online();
    await write();
    const Cookie = await cookie();
    const [{ id }] = await inbox(Cookie);
    const edit = { id, label: 'Job', saved: true, spam: false, note: 'Call', read: true };
    const messages = [{ ...edit, archived: true, replied: null, deleted: null }];
    await from('/save', { messages }, { Cookie }).expect(200);
    expect((await inbox(Cookie))[0]).toMatchObject({ ...edit, archived: true });
    const gone = [{ ...messages[0], deleted: new Date().toISOString() }];
    await from('/save', { messages: gone }, { Cookie }).expect(200);
    await from('/forget-files', { ids: [id] }, { Cookie }).expect(200);
    expect(await count('messages')).toBe(0);
  });

  it('cleans up old messages, but not the saved ones', async () => {
    await tools.db(
      `insert into messages (name, starred, spam, created_at, deleted_at) values
       ('old', false, false, now() - interval '4 months', null),
       ('saved', true, false, now() - interval '4 months', null),
       ('new', false, false, now(), null),
       ('spam', false, true, now() - interval '31 days', null),
       ('trash', false, false, now(), now() - interval '31 days')`,
    );
    const Cookie = await cookie();
    const res = await from('/messages/clean-up', { months: 3 }, { Cookie }).expect(200);
    expect(res.body).toEqual({ moved: 1 });
    const left = await inbox(Cookie);
    const now = left.map((m: { name: string; deleted: string }) => [m.name, Boolean(m.deleted)]);
    expect(now.sort()).toEqual([
      ['new', false],
      ['old', true],
      ['saved', false],
    ]);
    await from('/messages/clean-up', { months: 0 }, { Cookie }).expect(400);
  });

  it('sends a test the same way', async () => {
    const Cookie = await cookie();
    const res = await from('/messages/test', {}, { Cookie }).expect(200);
    expect(res.body.sent).toBe(true);
    expect(mails[0]?.text).toContain('This is a test');
  });
});

describe('backups', () => {
  const list = async (Cookie: string) =>
    (await request(app).get('/api/admin/content').set({ Cookie }).expect(200)).body.backups;
  const old = (days: number) =>
    tools.db(`update backups set created_at = now() - interval '${days} days'`);

  it('has all content and messages, and only you can read it', async () => {
    await tools.db(
      `insert into items (kind, draft, private_notes) values ('role', '{"title":"Gardener"}', 'Mine')`,
    );
    await tools.db("insert into messages (name, body) values ('Sara', 'Hello')");
    const Cookie = await cookie();
    const made = await from('/backups', { reason: 'by-hand' }, { Cookie }).expect(200);
    expect(made.body).toMatchObject([{ reason: 'by-hand', state: 'done' }]);
    const path = `/api/admin/backups/${made.body[0].id}`;
    const { body, text } = await request(app).get(path).set({ Cookie }).expect(200);
    expect(body.items[0]).toMatchObject({ data: { title: 'Gardener' }, note: 'Mine' });
    expect(body.messages[0]).toMatchObject({ name: 'Sara', body: 'Hello' });
    expect(made.body[0].bytes).toBe(Buffer.byteLength(text));
    for (const secret of ['me@example.com', userId, 'token_hash']) {
      expect(text).not.toContain(secret);
    }
    await request(app).get(path).expect(401);
    await from('/backups', { reason: 'by-hand' }).expect(401);
    await from('/backups', { reason: 'other' }, { Cookie }).expect(400);
  });

  it('makes one a night, and tries again when it failed', async () => {
    const Cookie = await cookie();
    storageDown = true;
    await expect(nightly(tools)).rejects.toThrow();
    expect(await list(Cookie)).toMatchObject([{ state: 'failed' }]);
    await from('/backups', { reason: 'daily' }, { Cookie }).expect(503);
    storageDown = false;
    await nightly(tools);
    await nightly(tools);
    const states = (await list(Cookie)).map((b: { state: string }) => b.state);
    expect(states).toEqual(['done', 'failed', 'failed']);
  });

  it('keeps 30 days, and always the newest five', async () => {
    const Cookie = await cookie();
    for (let i = 0; i < 7; i++) await from('/backups', { reason: 'by-hand' }, { Cookie });
    await old(31);
    await nightly(tools);
    const left = await list(Cookie);
    expect(left).toHaveLength(5);
    expect(left[0].reason).toBe('daily');
    expect(removed.filter((r) => r.startsWith('backups/'))).toHaveLength(3);
  });

  it('empties old trash only after a good backup, and never a picture that is still needed', async () => {
    const [kept, loose] = await tools.db(
      `insert into media (name, mime, bytes, path, state, deleted_at) values
       ('kept', 'image/webp', 1, 'up/a/1.webp', 'ready', now() - interval '40 days'),
       ('loose', 'image/webp', 1, 'up/b/1.webp', 'ready', now() - interval '40 days') returning id`,
    );
    await tools.db(
      `insert into items (kind, draft, deleted_at) values
       ('project', jsonb_build_object('name', 'New', 'file', jsonb_build_object('media', $1::text)),
         now() - interval '5 days'), ('role', '{"title":"Old"}', now() - interval '31 days')`,
      [kept.id],
    );
    storageDown = true;
    await expect(nightly(tools)).rejects.toThrow();
    expect([await count('items'), await count('media')]).toEqual([2, 2]);
    storageDown = false;
    await nightly(tools);
    expect(await tools.db('select draft from items')).toMatchObject([{ draft: { name: 'New' } }]);
    expect(await tools.db('select id from media')).toEqual([{ id: kept.id }]);
    expect(removed).toContain('media/up/b/1.webp');
    expect(loose.id).not.toBe(kept.id);
  });
});

describe('visitor numbers', () => {
  const chrome = 'Mozilla/5.0 (Windows NT 10.0) Chrome/130';
  const visit = (body: object, more: Record<string, string> = {}) =>
    request(app)
      .post('/api/seen')
      .set({
        Origin: site,
        'cf-connecting-ip': '1.1.1.1',
        'cf-ipcountry': 'PK',
        'User-Agent': chrome,
        ...more,
      })
      .send({ what: 'view', path: '/', from: '', ...body });
  const numbers = async () => {
    await Promise.all(waiting);
    const Cookie = await cookie();
    return (await request(app).get('/api/admin/numbers/30').set({ Cookie }).expect(200)).body;
  };
  const totals = (parts: { metric: string; name: string; total: number }[]) =>
    Object.fromEntries(parts.map((p) => [`${p.metric} ${p.name}`.trim(), p.total]));

  it('counts a person once a day, and every page they open', async () => {
    await visit({ from: 'www.linkedin.com' }).expect(200);
    await visit({ path: '/projects' }).expect(200);
    await visit({ what: 'code' }).expect(200);
    await visit({}, { 'cf-connecting-ip': '2.2.2.2', 'User-Agent': `${chrome} Mobile` });
    const found = await numbers();
    expect(found.days).toEqual([[found.today, 2]]);
    expect(totals(found.parts)).toEqual({
      'country PK': 2,
      'source LinkedIn': 1,
      'source Direct': 1,
      'device computer': 1,
      'device phone': 1,
      'view /': 2,
      'view /projects': 1,
      'code-open': 1,
    });
  });

  it('leaves out yourself, programs, other websites and made-up addresses', async () => {
    await visit({}, { Cookie: await cookie() }).expect(200);
    await visit({}, { 'User-Agent': 'Googlebot/2.1' }).expect(200);
    await visit({}, { Origin: 'https://other.com' }).expect(403);
    await visit({ path: '/<script>' }).expect(400);
    await visit({ what: 'visitor' }).expect(400);
    const found = await numbers();
    expect([found.since, found.days, found.parts]).toEqual([null, [], []]);
  });

  it('keeps nothing about one visitor after the day', async () => {
    await visit({});
    await Promise.all(waiting);
    const [row] = await tools.db('select code from visitors_today');
    expect(row.code).toMatch(/^[0-9a-f]{64}$/);
    await tools.db('update visit_days set day = day - 1');
    await nightly(tools);
    expect([await count('visitors_today'), await count('visit_days')]).toEqual([0, 0]);
    // The same person has another code the next day.
    await visit({});
    await Promise.all(waiting);
    expect((await tools.db('select code from visitors_today'))[0].code).not.toBe(row.code);
  });

  it('stops counting a program that reloads all day', async () => {
    await visit({});
    await Promise.all(waiting);
    await tools.db('update visitors_today set seen = 200');
    await visit({});
    expect(totals((await numbers()).parts)['view /']).toBe(1);
  });

  it('counts a named link, and its name is never in the address', async () => {
    const Cookie = await cookie();
    const made = await from('/named-links', { name: 'Company', path: '/projects' }, { Cookie });
    const [link] = made.body;
    expect(link).toMatchObject({ name: 'Company', path: '/projects', opened: 0, last: null });
    expect(link.code).toMatch(/^[a-z2-9]{6}$/);
    await visit({ path: '/projects', link: link.code });
    await visit({ path: '/projects', link: 'wrong' });
    expect((await numbers()).links[0]).toMatchObject({ opened: 1 });
    await from('/named-links', { name: 'x', path: '//evil.com' }, { Cookie }).expect(400);
    await from('/named-links', { name: 'x', path: '/' }).expect(401);
    const left = await from('/named-links/delete', { id: link.id }, { Cookie }).expect(200);
    expect(left.body).toEqual([]);
  });
});

describe('later', () => {
  const a = '00000000-0000-4000-8000-0000000000a1';
  const b = '00000000-0000-4000-8000-0000000000b1';
  const role = (id: string, title: string, revision = 0) => ({
    id,
    kind: 'role',
    parent_id: null,
    slug: null,
    position: 1,
    hidden: false,
    data: { title },
    note: '',
    deleted: null,
    revision,
  });
  const about = { code: 'abc', closed: false, searchable: true, paths: ['/'], listed: ['/'] };
  const send = (version: string, html: string, more: { Cookie: string }) =>
    request(app)
      .put(`/api/admin/publish/${version}/page`)
      .query({ path: '/', code: 'abc' })
      .set({ Origin: site, ...more, 'Content-Type': 'text/html' })
      .send(html)
      .expect(200);
  async function publish(ids: string[], more: { Cookie: string }) {
    const changes = ids.map((id) => ({ id }));
    const { body } = await from('/publish', { code: 'abc', changes, note: '' }, more).expect(200);
    await send(body.version, 'now', more);
    await from(`/publish/${body.version}/finish`, about, more).expect(200);
  }
  /** What the admin does in the browser. Gives the titles of each planned version. */
  async function build(more: { Cookie: string }) {
    const made: string[][] = [];
    for (let after: string | null = null; ; ) {
      const { body } = await from('/schedules/build', { code: 'abc', after }, more);
      if (!body.at) return made;
      if (body.version) {
        made.push(body.content.rows.map((i: { data: { title: string } }) => i.data.title).sort());
        await send(body.version, `plan ${made.length}`, more);
        await from(`/schedules/${body.version}/ready`, about, more).expect(200);
      }
      after = body.at;
    }
  }
  const plan = (id: string, minutes: number, more: { Cookie: string }) =>
    from(
      '/schedules',
      { at: new Date(Date.now() + minutes * 60_000), changes: [{ id }] },
      more,
    ).expect(200);
  const plans = async (more: { Cookie: string }) =>
    (await request(app).get('/api/admin/content').set(more)).body.plans;
  /** Moves everything closer, as if time passed. */
  async function pass(minutes: number) {
    await db.exec('reset role');
    await db.exec(`update schedules set run_at = run_at - interval '${minutes} minutes';
      update versions set run_at = run_at - interval '${minutes} minutes' where state = 'waiting'`);
    await db.exec('set role portfolio_app');
  }
  const shown = () => {
    const { build: code } = JSON.parse(kv.get('online/abc') ?? '{}');
    return kv.get(`page/abc/${code}//`);
  };
  const online = async () =>
    (await tools.db("select snapshot from versions where state = 'live'"))[0]?.snapshot.map(
      (i: { data: { title: string } }) => i.data.title,
    );

  it('goes live by itself, as it was when you planned it', async () => {
    const more = { Cookie: await cookie() };
    await from('/save', { items: [role(a, 'One')] }, more).expect(200);
    await plan(a, 60, more);
    expect((await plans(more)).fine).toBe(false);
    expect(await build(more)).toEqual([['One']]);
    expect(await plans(more)).toMatchObject({ fine: true, list: [{ id: a }] });
    await from('/save', { items: [role(a, 'Two', 1)] }, more).expect(200);

    // Too early: the timer doesn't even wake the database.
    const asked = tools.db;
    tools.db = () => Promise.reject(new Error('not needed'));
    await tick(tools, new Date('2027-01-02T12:00:00Z'));
    tools.db = asked;
    expect(shown()).toBeUndefined();

    await pass(61);
    await tick(tools, new Date(Date.now() + 61 * 60_000));
    expect(shown()).toBe('plan 1');
    expect(await online()).toEqual(['One']);
    expect((await plans(more)).list).toEqual([]);
    expect(kv.get('next')).toBe('');
    const { body } = await request(app).get('/api/admin/content').set(more);
    expect(body.items[0].data.title).toBe('Two');
    expect(body.items[0].published.data.title).toBe('One');
  });

  it('never takes back what was published in between', async () => {
    const more = { Cookie: await cookie() };
    await from('/save', { items: [role(a, 'Later'), role(b, 'Now')] }, more).expect(200);
    await plan(a, 60, more);
    await build(more);
    await publish([b], more);
    expect((await plans(more)).fine).toBe(false);
    // The admin was closed before it could make the pages again. You get an email, and no harm is done.
    await pass(61);
    expect(await runDue(tools)).toBe(0);
    expect(await online()).toEqual(['Now']);
    expect(mails).toHaveLength(1);
    expect(kv.get('next')).toBe('');
    // Opening the admin puts it right.
    expect(await build(more)).toEqual([['Later', 'Now']]);
    await from('/schedules/run', {}, more).expect(200);
    expect((await online()).sort()).toEqual(['Later', 'Now']);
    expect(shown()).toBe('plan 1');
  });

  it('two plans follow each other, and one can be taken back', async () => {
    const more = { Cookie: await cookie() };
    await from('/save', { items: [role(a, 'First'), role(b, 'Second')] }, more).expect(200);
    await plan(b, 120, more);
    await plan(a, 60, more);
    expect(await build(more)).toEqual([['First'], ['First', 'Second']]);
    await from('/schedules/drop', { ids: [a] }, more).expect(200);
    expect((await plans(more)).fine).toBe(false);
    expect(await build(more)).toEqual([['Second']]);
    await plan(a, 60, more);
    await build(more);
    await pass(130);
    expect(await runDue(tools)).toBe(2);
    expect(shown()).toBe('plan 2');
    expect((await online()).sort()).toEqual(['First', 'Second']);
    // What is online already leaves nothing to do.
    await from('/save', { items: [role(a, 'Third', 1)] }, more).expect(200);
    await plan(a, 60, more);
    await publish([a], more);
    expect(await build(more)).toEqual([]);
    expect((await plans(more)).list).toEqual([]);
  });

  it('finishes a switch that stopped halfway', async () => {
    const more = { Cookie: await cookie() };
    await from('/save', { items: [role(a, 'One')] }, more).expect(200);
    await plan(a, 60, more);
    await build(more);
    await pass(61);
    const { put } = tools.pages;
    tools.pages.put = () => Promise.reject(new Error('no internet'));
    await expect(runDue(tools)).rejects.toThrow('no internet');
    tools.pages.put = put;
    expect(shown()).toBeUndefined();
    await runDue(tools);
    expect(shown()).toBe('plan 1');
  });

  it('refuses a moment that has passed', async () => {
    const more = { Cookie: await cookie() };
    await from('/schedules', { at: '2020-01-01', changes: [{ id: a }] }, more).expect(400);
    await from('/schedules', { at: 'x', changes: [{ id: a }] }, more).expect(400);
  });
});

describe('the night', () => {
  const night = (time: string) => tick(tools, new Date(`2027-01-02T${time}Z`));
  const link = (address: string) => ({ url: '', link: { to: 'web', address } });
  async function put(...addresses: string[]) {
    await tools.db('delete from items');
    for (const address of addresses) {
      const data = { links: [link(address)] };
      await tools.db(
        `insert into items (kind, draft, published) values ('about', $1::jsonb,
           jsonb_build_object('hidden', false, 'data', $1::jsonb))`,
        [JSON.stringify(data)],
      );
    }
  }
  const nextNight = () =>
    tools.db("update link_checks set checked_at = checked_at - interval '1 day'");

  it('tells you once about a link that fails two nights', async () => {
    await put('https://a.com/404', 'https://b.com/200', `${site}/own`);
    await night('22:30:00');
    expect(mails).toEqual([]);
    expect(await count('link_checks')).toBe(2);
    await nextNight();
    await night('22:30:00');
    await night('22:35:00');
    expect(mails.map((m) => m.text)).toEqual([expect.stringContaining('https://a.com/404')]);
    expect(mails[0]?.text).not.toContain('b.com');
    await nextNight();
    await night('22:30:00');
    expect(mails).toHaveLength(1);
    await put('https://b.com/200');
    await night('22:30:00');
    expect(await count('link_checks')).toBe(1);
  });

  it('makes a backup, and writes when that failed twice', async () => {
    storageDown = true;
    await night('22:15:00');
    expect(mails).toEqual([]);
    await night('02:15:00');
    expect(mails).toHaveLength(1);
    await tools.db('update admin_account set prefs = \'{"mailBackup": false}\'');
    await night('02:15:00');
    expect(mails).toHaveLength(1);
    storageDown = false;
    await night('22:15:00');
    expect((await tools.db("select state from backups where state = 'done'")).length).toBe(1);
  });
});

describe('choices and devices', () => {
  it('keeps your choices for every device', async () => {
    const more = { Cookie: await cookie() };
    await from('/save', { prefs: { mailLink: false, template: 'x' } }, more).expect(200);
    await from('/save', { prefs: { template: null } }, more).expect(200);
    const { body } = await request(app).get('/api/admin/content').set(more);
    expect(body.prefs).toEqual({ mailLink: false });
    await from('/save', { prefs: { a: { b: 1 } } }, more).expect(400);
  });

  it('writes about a sign-in on a device it does not know', async () => {
    await cookie();
    await cookie();
    await Promise.all(waiting);
    expect(mails).toEqual([]);
    await cookie({ 'User-Agent': 'Mozilla/5.0 (iPhone) Safari' });
    await Promise.all(waiting);
    expect(mails.map((m) => m.text)).toEqual([expect.stringContaining('iPhone, Safari')]);
  });
});

describe('the private site', () => {
  const open = (password: string, more = {}) =>
    request(app)
      .post('/api/open')
      .set({ Origin: site, ...more })
      .send({ password });

  it('opens with the password only, and a new one asks everybody again', async () => {
    const more = { Cookie: await cookie() };
    await open('').expect(401);
    await open('anything').expect(401);
    await from('/site-password', { password: 'short' }, more).expect(400);
    await request(app)
      .post('/api/admin/site-password')
      .set('Origin', site)
      .send({ password: 'seeds and soil' })
      .expect(401);
    await from('/site-password', { password: 'seeds and soil' }, more).expect(200);
    const [row] = await tools.db('select * from admin_account');
    expect(JSON.stringify(row)).not.toContain('seeds and soil');
    await open('Seeds and soil').expect(401);
    const { headers } = await open(' seeds and soil ').expect(200);
    const said = String(headers['set-cookie']);
    expect(said).toMatch(/^__Host-site=[\w-]{43}; .*HttpOnly; Secure; SameSite=Lax/);
    const hash = (key: string) => createHash('sha256').update(key).digest('hex');
    expect(kv.get('lock')).toBe(hash(said.slice(12, 55)));
    await from('/site-password', { password: 'another one' }, more).expect(200);
    expect(kv.get('lock')).not.toBe(hash(said.slice(12, 55)));
    await open('seeds and soil').expect(401);
  });

  it('refuses the sixth try, and other websites', async () => {
    const more = { Cookie: await cookie() };
    await from('/site-password', { password: 'seeds and soil' }, more).expect(200);
    await open('seeds and soil', { Origin: 'https://evil.example' }).expect(403);
    for (let i = 0; i < 5; i++) await open('wrong').expect(401);
    await open('seeds and soil').expect(429);
  });
});

it('a picture from a backup keeps its id, and never replaces another', async () => {
  const more = { Cookie: await cookie() };
  const id = '00000000-0000-4000-8000-00000000f001';
  const picture = {
    id,
    name: 'a.webp',
    type: 'webp',
    width: 100,
    height: 100,
    sizes: [{ width: 100, bytes: 5 }],
  };
  const first = await from('/upload', picture, more).expect(200);
  expect(first.body.id).toBe(id);
  await from('/upload', picture, more).expect(200);
  await tools.db("update media set state = 'ready'");
  await from('/upload', picture, more).expect(409);
  await from('/upload', { ...picture, id: 'x' }, more).expect(400);
});
