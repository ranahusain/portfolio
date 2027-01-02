import { createHash, randomBytes } from 'node:crypto';
import type { Request, Response, Router } from 'express';
import { placeOf } from '../place';
import { alertMe } from './alert';
import { Refused, type Tools } from './tools';

/** The browser only accepts this name over https, for this exact address, and for every path. */
const name = '__Host-admin';
const days = 30;
const hash = (text: string) => createHash('sha256').update(text).digest('hex');

function codeOf(req: Request) {
  const found = req.headers.cookie?.split('; ').find((c) => c.startsWith(`${name}=`));
  return found?.slice(name.length + 1) ?? '';
}
function remember(res: Response, code: string) {
  res.cookie(name, code, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: '/',
    maxAge: code ? days * 86_400_000 : 0,
  });
}

/** "Windows computer, Chrome". Only to recognise your own devices. */
export function deviceOf(agent = '') {
  const system = /iPhone/.test(agent)
    ? 'iPhone'
    : /iPad/.test(agent)
      ? 'iPad'
      : /Android/.test(agent)
        ? 'Android'
        : /Windows/.test(agent)
          ? 'Windows computer'
          : /Mac/.test(agent)
            ? 'Mac computer'
            : 'Computer';
  const browser = /Edg/.test(agent)
    ? 'Edge'
    : /Firefox|FxiOS/.test(agent)
      ? 'Firefox'
      : /Chrome|CriOS/.test(agent)
        ? 'Chrome'
        : 'Safari';
  return `${system}, ${browser}`;
}

const text = (value: unknown, most = 200) =>
  typeof value === 'string' && value.length <= most ? value : '';
function goodPassword(value: unknown) {
  const password = text(value, 128);
  if (password.length < 12) throw new Refused(400, 'short');
  return password;
}

/** Only requests from our own pages may change something. */
export function ownSite(req: Request, address: string) {
  if (req.method === 'GET' || req.method === 'HEAD') return true;
  // Browsers fill this in themselves. No page can fake it.
  const from = req.get('sec-fetch-site');
  return from ? from === 'same-origin' : req.get('origin') === address;
}

/** Sign-in, before there is a session. */
export function openDoors(router: Router, tools: Tools) {
  const { db, auth } = tools;

  /** Counts a try before the password is looked at. The sixth try in 15 minutes is refused. */
  async function countTry(place: string, most: number, minutes: number) {
    const rows = await db(
      `with old as (delete from sign_in_attempts where at < now() - interval '1 day')
       insert into sign_in_attempts (door, place_hash)
       select 'admin', $1 where (
         select count(*) from sign_in_attempts
         where door = 'admin' and place_hash = $1 and at > now() - make_interval(mins => $3)
       ) < $2 returning id`,
      [place, most, minutes],
    );
    return rows[0]?.id as string | undefined;
  }
  const uncount = (id: string) => db('delete from sign_in_attempts where id = $1', [id]);

  async function startSession(req: Request, res: Response, place: string) {
    const code = randomBytes(32).toString('base64url');
    const device = deviceOf(req.get('user-agent'));
    const [session] = await db(
      `with tries as (delete from sign_in_attempts where door = 'admin' and place_hash = $3),
         old as (delete from admin_sessions where last_used_at < now() - interval '${days} days'),
         said as (insert into activity (what, device) values ('signed-in', $2))
       insert into admin_sessions (code_hash, device) values ($1, $2)
       returning id, exists (select from activity where what = 'signed-in') and not exists (
         select from activity where what = 'signed-in' and device = $2) as new`,
      [hash(code), device, place],
    );
    if (session.new) {
      const told = alertMe(tools, 'mailDevice', {
        id: `device-${session.id}`,
        subject: 'New sign-in to your admin',
        text: `Someone signed in with your password on a device that was not used before: ${device}.\n\nIf this was you, there is nothing to do. If not, open your admin. There you can sign it out and choose a new password:\n${tools.address}/admin/settings?state=new-device`,
      });
      tools.later(told.catch((error) => console.error('The sign-in email was not sent', error)));
    }
    remember(res, code);
    res.json({ ok: true });
  }

  /** Asks Neon about a password, and says what the answer means. */
  async function check(tryId: string, email: string, password: string) {
    const answer = await auth('sign-in/email', { email, password }).catch(() => null);
    if (!answer || answer.status >= 500) {
      await uncount(tryId);
      throw new Refused(503, 'not_reached');
    }
    if (answer.status === 429) {
      // Neon takes a short break after a few quick tries, also when the password is right.
      await uncount(tryId);
      throw new Refused(429, 'busy');
    }
    return answer;
  }

  router.post('/sign-in', async (req, res) => {
    const username = text(req.body?.username).trim();
    const password = text(req.body?.password, 128);
    const place = placeOf(req, tools.secret);
    const tryId = await countTry(place, 5, 15);
    if (!tryId) throw new Refused(429, 'too_many');
    const [account] = await db(
      'select email, auth_user_id from admin_account where lower(username) = lower($1)',
      [username],
    );
    // An unknown username takes the same way, so the time it takes gives nothing away.
    const answer = await check(tryId, account?.email ?? 'nobody@example.com', password || ' ');
    if (!account || answer.status !== 200 || answer.userId !== account.auth_user_id) {
      throw new Refused(401, 'wrong');
    }
    await startSession(req, res, place);
  });

  router.post('/forgot', async (req, res) => {
    const username = text(req.body?.username).trim();
    const send = async () => {
      const [account] = await db(
        'select email from admin_account where lower(username) = lower($1)',
        [username],
      );
      if (!account || !(await countTry('reset-email', 3, 60))) return;
      const answer = await auth('request-password-reset', {
        email: account.email,
        redirectTo: `${tools.address}/admin/new-password`,
      });
      if (answer.status !== 200) throw new Error(`Neon said ${answer.status} ${answer.code}`);
    };
    // The answer is always the same, and does not wait for the email.
    tools.later(send().catch((error) => console.error('The reset email was not sent', error)));
    res.json({ ok: true });
  });

  router.post('/new-password', async (req, res) => {
    const password = goodPassword(req.body?.password);
    const place = placeOf(req, tools.secret);
    const tryId = await countTry(place, 5, 15);
    if (!tryId) throw new Refused(429, 'too_many');
    const reset = await auth('reset-password', {
      token: text(req.body?.token),
      newPassword: password,
    }).catch(() => null);
    if (reset?.status === 400) throw new Refused(400, 'expired');
    if (reset?.status !== 200) {
      await uncount(tryId);
      throw new Refused(503, 'not_reached');
    }
    const [account] = await db('select email, auth_user_id from admin_account');
    if (!account) throw new Refused(401, 'wrong');
    await db('delete from admin_sessions');
    const answer = await check(tryId, account.email, password);
    if (answer.status !== 200 || answer.userId !== account.auth_user_id) {
      throw new Refused(401, 'wrong');
    }
    await startSession(req, res, place);
  });

  /** Everything after this needs a session. */
  router.use(async (req, res, next) => {
    const code = codeOf(req);
    const [session] = code
      ? await db(
          `with mine as (
             select id, last_used_at from admin_sessions
             where code_hash = $1 and last_used_at > now() - interval '${days} days'
           ), used as (
             update admin_sessions s set last_used_at = now() from mine
             where s.id = mine.id and mine.last_used_at < now() - interval '1 hour'
             returning s.id
           )
           select mine.id, exists (select from used) as renewed from mine`,
          [hash(code)],
        )
      : [];
    if (!session) throw new Refused(401, 'signed_out');
    if (session.renewed) remember(res, code);
    res.locals.session = session.id;
    next();
  });

  /* Your account */

  router.get('/account', async (_req, res) => {
    const [row] = await db(
      `select (select username from admin_account) as username,
         (select json_agg(json_build_object('id', id, 'device', device, 'used', last_used_at,
            'here', id = $1) order by id = $1 desc, last_used_at desc)
          from admin_sessions where last_used_at > now() - interval '${days} days') as devices,
         (select coalesce(json_agg(a), '[]') from (
            select id, what, detail, device, at from activity order by at desc limit 30) a) as activity`,
      [res.locals.session],
    );
    res.json(row);
  });

  router.post('/username', async (req, res) => {
    const username = text(req.body?.username, 40).trim();
    if (!/^\S{3,40}$/.test(username)) throw new Refused(400, 'bad_username');
    await db('update admin_account set username = $1', [username]);
    res.json({ ok: true });
  });

  router.post('/change-password', async (req, res) => {
    const next = goodPassword(req.body?.next);
    const place = placeOf(req, tools.secret);
    const tryId = await countTry(place, 5, 15);
    if (!tryId) throw new Refused(429, 'too_many');
    const [account] = await db('select email from admin_account');
    const now = text(req.body?.now, 128);
    const answer = await check(tryId, account?.email ?? 'nobody@example.com', now || ' ');
    // Not 401: this device is still signed in.
    if (answer.status !== 200) throw new Refused(400, 'wrong');
    const changed = await auth(
      'change-password',
      { currentPassword: now, newPassword: next, revokeOtherSessions: true },
      answer.cookie,
    ).catch(() => null);
    if (changed?.status !== 200) throw new Refused(503, 'not_reached');
    await db(
      `with tries as (delete from sign_in_attempts where door = 'admin' and place_hash = $2),
         said as (insert into activity (what, device) values ('new-password', $3))
       delete from admin_sessions where id <> $1`,
      [res.locals.session, place, deviceOf(req.get('user-agent'))],
    );
    res.json({ ok: true });
  });

  /** The password that visitors need while the site is private. A new one asks everybody again. */
  router.post('/site-password', async (req, res) => {
    const password = text(req.body?.password, 128).trim();
    if (password.length < 8) throw new Refused(400, 'short');
    const key = randomBytes(32).toString('base64url');
    await db(
      'update admin_account set site_salt = $2, site_hash = slow_hash($1, $2), site_key = $3',
      [password, randomBytes(16).toString('hex'), key],
    );
    await tools.pages.put('lock', hash(key));
    res.json({ ok: true });
  });

  /** One other device, or all of them. */
  router.post('/sign-out-others', async (req, res) => {
    const gone = await db(
      `delete from admin_sessions where id <> $1 and ($2::text = '' or id::text = $2) returning id`,
      [res.locals.session, text(req.body?.id)],
    );
    res.json({ count: gone.length });
  });

  router.post('/sign-out', async (_req, res) => {
    await db('delete from admin_sessions where id = $1', [res.locals.session]);
    remember(res, '');
    res.json({ ok: true });
  });
}
