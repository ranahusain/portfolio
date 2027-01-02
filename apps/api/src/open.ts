import { json, Router } from 'express';
import { ownSite } from './admin/door';
import { failed, Refused, type Tools } from './admin/tools';
import { siteCookie } from './pages';
import { placeOf } from './place';

/** The password of a private website: POST /api/open. At most 5 tries in 15 minutes. */
export function open(tools: Tools): Router {
  const { db } = tools;
  const routes = Router();
  routes.post('/', json({ limit: '2kb' }), async (req, res) => {
    if (!ownSite(req, tools.address)) throw new Refused(403, 'other_site');
    const password = req.body?.password;
    if (typeof password !== 'string' || password.length > 128) throw new Refused(401, 'wrong');
    const place = placeOf(req, tools.secret);
    // The try is counted before anyone looks at the password.
    const [tried] = await db(
      `with old as (delete from sign_in_attempts where at < now() - interval '1 day')
       insert into sign_in_attempts (door, place_hash) select 'private-site', $1
       where (select count(*) from sign_in_attempts where door = 'private-site' and place_hash = $1
         and at > now() - interval '15 minutes') < 5
       returning id`,
      [place],
    );
    if (!tried) throw new Refused(429, 'too_many');
    const [right] = await db(
      `select site_key from admin_account
       where site_hash is not null and site_hash = slow_hash($1, site_salt)`,
      [password.trim()],
    );
    if (!right) throw new Refused(401, 'wrong');
    await db("delete from sign_in_attempts where door = 'private-site' and place_hash = $1", [
      place,
    ]);
    res.cookie(siteCookie, right.site_key, {
      httpOnly: true,
      secure: true,
      // Lax, so a link in an email opens the site too.
      sameSite: 'lax',
      path: '/',
      maxAge: 30 * 86_400_000,
    });
    res.json({ ok: true });
  });
  routes.use(failed);
  return routes;
}
