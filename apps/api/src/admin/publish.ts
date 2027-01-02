import { randomBytes } from 'node:crypto';
import { type Router, raw } from 'express';
import type { Online } from '../pages';
import { mainAddress } from '../resume';
import { deviceOf } from './door';
import { Refused, type Tools } from './tools';

/** What the browser needs to make every page of one version. */
export const parts = (version: string, check: string) => `json_build_object(
  'check', '${/^[\w.-]*$/.test(check) ? check : ''}',
  'rows', ${version}.snapshot,
  'media', (select coalesce(json_agg(m), '[]') from (
     select id, description, width, height, focus_x, focus_y, path, sizes from media
     where state = 'ready' and mime like 'image/%' and ${version}.snapshot::text like '%' || id || '%') m),
  'resume', ${mainAddress},
  'lock', (select json_build_object('ready', site_hash is not null,
     'resume', prefs -> 'resumeOpen' is distinct from 'false'::jsonb) from admin_account),
  'redirects', (select coalesce(json_object_agg(from_path, to_path), '{}') from redirects))`;
export const cardName = /^[0-9a-f]{16}$/;
export const build = (at: string | Date) => new Date(at).getTime().toString(36);

/** What the browser says about the pages it made. */
export type About = Pick<Online, 'closed' | 'locked' | 'searchable' | 'paths' | 'listed'> & {
  cards?: string[];
};
export function goodPages({ paths, listed, cards = [] }: About) {
  const fine = (list: unknown) =>
    Array.isArray(list) && list.every((p) => typeof p === 'string' && p.startsWith('/'));
  const named = Array.isArray(cards) && cards.every((c) => cardName.test(String(c)));
  if (!fine(paths) || !fine(listed) || !named) throw new Refused(400, 'bad_path');
}
/** The names of the link pictures go in front, so new code can use them too. */
export const withCards = (content: string, cards: string[] = []) =>
  `{"cards":${JSON.stringify(cards)},${content.trimStart().slice(1)}`;

/** Shows the pages of the live version to visitors. Doing it twice changes nothing. */
export async function switchOn(tools: Tools, id: string, about: About): Promise<number> {
  const { db, pages } = tools;
  const [row] = await db(
    `select v.number, v.created_at, ${parts('v', tools.check)}::text as content,
       (select coalesce(json_object_agg(from_path, to_path), '{}') from redirects) as redirects
     from versions v where id = $1`,
    [id],
  );
  const online: Online = {
    build: build(row.created_at),
    closed: Boolean(about.closed),
    locked: Boolean(about.locked),
    searchable: Boolean(about.searchable),
    paths: about.paths,
    listed: about.listed,
    redirects: row.redirects,
  };
  await pages.put('content', withCards(row.content, about.cards));
  await pages.put(`online/${tools.code}`, JSON.stringify(online));
  tools.later(tidy(tools).catch((error) => console.error('Old pages were not removed', error)));
  return row.number;
}

export function publishing(router: Router, tools: Tools) {
  const { db, pages } = tools;
  const content = parts('v', tools.check);
  const started = `json_build_object('version', v.id::text, 'content', ${content})::text as body`;
  /** An old tab would make pages that ask for files that are gone. */
  const sameCode = (code: unknown) => {
    if (code !== tools.code) throw new Refused(409, 'new_code');
  };

  router.post('/publish', async (req, res) => {
    sameCode(req.body?.code);
    const [row] = await db(`select ${started} from publish_these($1::jsonb, $2) v`, [
      JSON.stringify(req.body.changes),
      String(req.body.note ?? '').slice(0, 200),
    ]);
    res.type('json').send(row.body);
  });

  /** The same content, with the resume buttons as they should be now. */
  router.post('/publish-again', async (req, res) => {
    sameCode(req.body?.code);
    const [row] = await db(`select ${started} from publish_again($1) v`, [
      String(req.body.note ?? '').slice(0, 200),
    ]);
    res.type('json').send(row.body);
  });

  router.post('/versions/:id/bring-back', async (req, res) => {
    sameCode(req.body?.code);
    const [row] = await db(`select ${started} from restore_start($1) v`, [req.params.id]);
    res.type('json').send(row.body);
  });

  /** One ready page. Nobody sees it until the last step. */
  router.put('/publish/:id/page', raw({ type: () => true, limit: '5mb' }), async (req, res) => {
    sameCode(req.query.code);
    const path = String(req.query.path ?? '');
    if (path !== '404' && path !== 'lock' && !/^\/[a-z0-9/-]*$/.test(path))
      throw new Refused(400, 'bad_path');
    const [version] = await db(
      "select created_at from versions where id = $1 and state in ('building', 'waiting')",
      [req.params.id],
    );
    if (!version) throw new Refused(409, 'build_not_found');
    const body = req.body as Buffer;
    if (!body?.length) throw new Refused(400, 'empty_page');
    await pages.put(
      `page/${tools.code}/${build(version.created_at)}/${path}`,
      new Uint8Array(body).buffer,
    );
    res.json({ ok: true });
  });

  /** The picture that a shared link shows. Its name says what is on it. */
  router.put('/publish/:id/card', raw({ type: () => true, limit: '2mb' }), async (req, res) => {
    const name = String(req.query.name ?? '');
    const body = req.body as Buffer;
    if (!cardName.test(name) || body?.[0] !== 0xff || body[1] !== 0xd8) {
      throw new Refused(400, 'bad_path');
    }
    await pages.put(`share/${name}.jpg`, new Uint8Array(body).buffer);
    res.json({ ok: true });
  });

  /** The switch. Asking again after a lost answer finishes the work. */
  router.post('/publish/:id/finish', async (req, res) => {
    sameCode(req.body?.code);
    goodPages(req.body);
    const [version] = await db('select state, restored_from from versions where id = $1', [
      req.params.id,
    ]);
    if (version?.state === 'building') {
      await db('select publish_finish($1)', [req.params.id]);
      await db('insert into activity (what, detail, device) values ($1, $2::jsonb, $3)', [
        version.restored_from ? 'brought-back' : 'published',
        JSON.stringify({ version: req.params.id }),
        deviceOf(req.get('user-agent')),
      ]);
    } else if (version?.state !== 'live') {
      throw new Refused(409, 'build_not_found');
    }
    const number = await switchOn(tools, req.params.id, req.body);
    res.json({ number: number });
  });

  router.get('/versions/:id', async (req, res) => {
    const [row] = await db(
      'select snapshot::text as body from versions where id = $1 and number is not null',
      [req.params.id],
    );
    if (!row) throw new Refused(404, 'version_not_found');
    res.type('json').send(row.body);
  });

  /* The private preview */

  router.post('/preview-link', async (req, res) => {
    const code = randomBytes(18).toString('base64url');
    await db('update preview_links set off_at = now() where off_at is null');
    if (!req.body?.on) return void res.json({ link: null });
    const [link] = await db(
      `insert into preview_links (code, expires_at) values ($1, now() + interval '7 days')
       returning code, expires_at as until`,
      [code],
    );
    res.json({ link });
  });
}

/**
 * Keeps the newest 5 builds, and those that wait for their moment. An older Worker, or a page that
 * is still open, can use them.
 */
async function tidy({ db, pages }: Tools) {
  const all = async (prefix: string) => {
    const names: string[] = [];
    for (let cursor: string | undefined; ; ) {
      const found = await pages.list({ prefix, ...(cursor && { cursor }) });
      names.push(...found.keys.map((k) => k.name));
      if (found.list_complete || !found.cursor) return names;
      cursor = found.cursor;
    }
  };
  const rows = await db(
    "select id, created_at, state from versions where state in ('live', 'waiting')",
  );
  const waiting = new Set(rows.filter((v) => v.state === 'waiting').map((v) => String(v.id)));
  const names = await all('page/');
  const buildOf = (name: string) => name.split('/')[2] ?? '';
  const kept = new Set([
    ...[...new Set(names.map(buildOf))].sort().slice(-5),
    ...rows.map((v) => build(v.created_at)),
  ]);
  const plans = [...(await all('later/')), ...(await all('ready/'))];
  // One request may make 50 calls. What is left goes next time.
  const old = [
    ...names.filter((n) => !kept.has(buildOf(n))),
    ...plans.filter((n) => !waiting.has(n.split('/').at(-1) ?? '')),
  ].slice(0, 30);
  await Promise.all(old.map((name) => pages.delete(name)));
}
