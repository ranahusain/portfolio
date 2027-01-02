import type { Router } from 'express';
import { Refused, type Tools } from './tools';

/** What a visitor finds at an address. "unsure": the site answers, but not to programs. */
export type Found = 'ok' | 'missing' | 'silent' | 'unsure';

export const foundOf = (status: number): Found =>
  status === 404 || status === 410
    ? 'missing'
    : status === 0 || (status >= 500 && status !== 999)
      ? 'silent'
      : status >= 400
        ? 'unsure'
        : 'ok';

export function links(router: Router, { visit }: Tools) {
  router.post('/check-link', async (req, res) => {
    const typed = String(req.body?.address ?? '');
    const address = URL.canParse(typed) ? new URL(typed) : null;
    // Only public websites: a name with a dot, and no login inside the address.
    const fine =
      address &&
      /^https?:$/.test(address.protocol) &&
      /\.[a-z][a-z0-9-]+$/i.test(address.hostname) &&
      !address.username &&
      !address.port;
    if (!fine) throw new Refused(400, 'bad_address');
    const status = await visit(address.href).catch(() => 0);
    res.json({ found: foundOf(status) });
  });
}
