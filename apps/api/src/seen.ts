import { createHmac } from 'node:crypto';
import { json, type Request, Router } from 'express';
import { ownSite } from './admin/door';
import { failed, Refused, type Tools } from './admin/tools';
import { programs } from './resume';

const sources = [
  ['LinkedIn', /(^|\.)(linkedin\.com|lnkd\.in|com\.linkedin\.android)$/],
  ['GitHub', /(^|\.)(github\.com|github\.io)$/],
  ['Google', /(^|\.)google\.[a-z.]+$|googlequicksearchbox$/],
] as const;
/** Only a few names, and never the whole address a visitor came from. */
export function sourceOf(host: string) {
  if (!host) return 'Direct';
  return sources.find(([, names]) => names.test(host))?.[0] ?? 'Other';
}
const short = (value: unknown, most: number) =>
  typeof value === 'string' && value.length <= most ? value : '';

/** The same browser in the same home. The database mixes it with a secret that is gone tomorrow. */
function whoOf(req: Request, secret: string) {
  const ip = req.get('cf-connecting-ip') ?? req.ip ?? '';
  return createHmac('sha256', secret)
    .update(`${ip} ${req.get('user-agent')}`)
    .digest('hex');
}

/** The browser of a visitor says here that a page was opened: POST /api/seen. */
export function seen({ db, address, secret, later }: Tools): Router {
  const routes = Router();
  routes.post('/', json({ limit: '2kb' }), (req, res) => {
    if (!ownSite(req, address)) throw new Refused(403, 'other_site');
    const { what, path, from, link } = req.body ?? {};
    const agent = req.get('user-agent') ?? 'bot';
    const page = short(path, 120);
    const fine = ['view', 'demo', 'code'].includes(what) && /^\/[a-z0-9/-]*$/.test(page);
    if (!fine) throw new Refused(400, 'bad_visit');
    // Your own visits don't count, and programs are not visitors.
    const count = !req.headers.cookie?.includes('__Host-admin=') && !programs.test(agent);
    if (count) {
      const country = /^[A-Z]{2}$/.exec(req.get('cf-ipcountry') ?? '')?.[0] ?? '';
      const device = /Mobi|Android|iPhone|iPad/.test(agent) ? 'phone' : 'computer';
      later(
        db('select count_visit($1, $2, $3, $4, $5, $6, $7)', [
          what,
          whoOf(req, secret),
          page,
          country,
          sourceOf(short(from, 200)),
          device,
          short(link, 40),
        ]).catch((error) => console.error('A visit was not counted', error)),
      );
    }
    res.json({ ok: true });
  });
  routes.use(failed);
  return routes;
}
