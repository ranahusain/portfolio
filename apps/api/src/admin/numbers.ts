import { randomInt } from 'node:crypto';
import type { Router } from 'express';
import { Refused, type Tools } from './tools';

const letters = 'abcdefghijkmnpqrstuvwxyz23456789';
const freshCode = () =>
  Array.from({ length: 6 }, () => letters[randomInt(letters.length)]).join('');

/** Visitor numbers, and the links with a name that only you see. */
export function numbers(router: Router, { db }: Tools) {
  const links = async () => (await db('select named_link_list() as list'))[0].list;

  router.get('/numbers/:days', async (req, res) => {
    const days = Number(req.params.days);
    if (![7, 30, 365].includes(days)) throw new Refused(400, 'bad_days');
    const [row] = await db('select numbers($1) as found, named_link_list() as links', [days]);
    res.json({ ...row.found, links: row.links });
  });

  /** Makes a link, or changes the one with this id. */
  router.post('/named-links', async (req, res) => {
    const { id, name, path } = req.body ?? {};
    const fine =
      typeof name === 'string' &&
      name.trim() &&
      name.length <= 50 &&
      typeof path === 'string' &&
      /^\/(?!\/)[a-z0-9/-]{0,120}$/.test(path) &&
      (id === undefined || /^[0-9a-f-]{36}$/.test(id));
    if (!fine) throw new Refused(400, 'bad_link');
    await (id
      ? db('update named_links set name = $2, to_path = $3 where id = $1', [id, name.trim(), path])
      : db('insert into named_links (code, name, to_path) values ($1, $2, $3)', [
          freshCode(),
          name.trim(),
          path,
        ]));
    res.json(await links());
  });

  router.post('/named-links/delete', async (req, res) => {
    const id = String(req.body?.id ?? '');
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new Refused(400, 'bad_link');
    await db('delete from named_links where id = $1', [id]);
    res.json(await links());
  });
}
