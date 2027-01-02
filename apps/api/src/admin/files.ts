import type { Router } from 'express';
import { bucketOf } from '../resume';
import { Refused, type Tools } from './tools';

/** One picture or file, as the admin gets it. */
export const file = `jsonb_build_object('id', m.id, 'name', m.name, 'description', m.description,
  'mime', m.mime, 'bytes', m.bytes, 'width', m.width, 'height', m.height, 'focus_x', m.focus_x,
  'focus_y', m.focus_y, 'path', m.path, 'sizes', m.sizes, 'added', m.created_at,
  'deleted', m.deleted_at, 'stored', (select coalesce(sum((z ->> 'bytes')::bigint), 0)
    from jsonb_array_elements(m.sizes) z) + case when m.original_path is null then 0 else m.bytes end)`;

const types: Record<string, string> = {
  webp: 'image/webp',
  jpg: 'image/jpeg',
  png: 'image/png',
  svg: 'image/svg+xml',
};
const MB = 1024 * 1024;
/** What the free plan gives, with a little room left for backups. */
const room = 4.8 * 1024 * MB;

const whole = (v: unknown, most: number) =>
  Number.isInteger(v) && (v as number) > 0 && (v as number) <= most;
const typed = (v: unknown) => typeof v === 'string' && Object.hasOwn(types, v);
type Size = { width: number; bytes: number };
type Row = {
  id: string;
  mime: string;
  bytes: string;
  sizes: { path: string; bytes: number }[];
  original_path: string | null;
};

/** All files of one row, with how large each should be. */
const partsOf = (row: Row) => [
  ...row.sizes.map((s) => ({ bucket: 'media' as const, path: s.path, bytes: s.bytes })),
  ...(row.original_path
    ? [{ bucket: 'originals' as const, path: row.original_path, bytes: Number(row.bytes) }]
    : []),
];

/**
 * Adding a photo takes two calls. The first gives links, and the browser sends the files straight
 * to the storage. The second looks if everything arrived. Until then nobody sees the photo.
 */
export function files(router: Router, { db, storage, later }: Tools) {
  if (!storage) return;

  /** Removes what was never finished, such as after closing the page halfway. */
  async function tidy() {
    const old = (await db(
      `select id, mime, bytes, sizes, original_path from media
       where state = 'uploading' and created_at < now() - interval '1 day' limit 5`,
    )) as Row[];
    for (const row of old) {
      await Promise.all(partsOf(row).map((p) => storage?.remove(p.bucket, p.path)));
      await db("delete from media where id = $1 and state = 'uploading'", [row.id]);
    }
  }

  router.post('/upload', async (req, res) => {
    const { id = null, name, description = '', width, height, type } = req.body ?? {};
    const { sizes, original } = req.body ?? {};
    const list = (Array.isArray(sizes) ? sizes : []) as Size[];
    const good =
      (id === null || /^[0-9a-f-]{36}$/.test(id)) &&
      typeof name === 'string' &&
      name.trim() &&
      name.length <= 200 &&
      typeof description === 'string' &&
      description.length <= 1000 &&
      whole(width, 20_000) &&
      whole(height, 20_000) &&
      typed(type) &&
      list.length > 0 &&
      list.length <= 6 &&
      list.every((s, i) => whole(s.width, 1920) && s.width > (list[i - 1]?.width ?? 0)) &&
      list.every((s) => whole(s.bytes, 15 * MB)) &&
      (!original || (typed(original.type) && whole(original.bytes, 50 * MB)));
    if (!good) throw new Refused(400, 'bad_file');

    // Long and random, because the address is all you need to open a public picture.
    const mark = crypto.randomUUID().replaceAll('-', '');
    const ready = list.map((s) => ({
      width: s.width,
      bytes: s.bytes,
      path: `up/${mark}/${s.width}.${type}`,
    }));
    const last = ready.at(-1);
    const [row] = await db(
      `insert into media (name, description, mime, bytes, width, height, path, sizes, original_path, id)
       select $1, $2, $3, $4, $5, $6, $7, $8, $9, coalesce($11::uuid, gen_random_uuid())
       where (select coalesce(sum(m.bytes + (select coalesce(sum((z ->> 'bytes')::bigint), 0)
         from jsonb_array_elements(m.sizes) z)), 0) from media m) < $10
       -- A backup brings its pictures back with the same id. An earlier try may have stopped.
       on conflict (id) do update set mime = excluded.mime, bytes = excluded.bytes,
         width = excluded.width, height = excluded.height, path = excluded.path,
         sizes = excluded.sizes, original_path = excluded.original_path
         where media.state = 'uploading'
       returning id, mime, bytes, sizes, original_path`,
      [
        name.trim(),
        description,
        types[type],
        original ? original.bytes : last?.bytes,
        width,
        height,
        last?.path,
        JSON.stringify(ready),
        original ? `up/${mark}.${original.type}` : null,
        room,
        id,
      ],
    );
    if (!row) throw new Refused(409, 'full');
    const links = await Promise.all(
      partsOf(row).map((p) =>
        storage.link(p.bucket, p.path, types[p.path.split('.').at(-1) ?? ''] ?? row.mime, p.bytes),
      ),
    );
    later(tidy().catch((error) => console.error('Old uploads were not removed', error)));
    res.json({ id: row.id, links });
  });

  router.post('/upload/:id/done', async (req, res) => {
    if (!/^[0-9a-f-]{36}$/.test(req.params.id)) throw new Refused(404, 'not_found');
    const [row] = (await db(
      'select id, mime, bytes, sizes, original_path from media where id = $1',
      [req.params.id],
    )) as Row[];
    if (!row) throw new Refused(404, 'not_found');
    const there = await Promise.all(
      partsOf(row).map(async (p) => (await storage.size(p.bucket, p.path)) === p.bytes),
    );
    if (there.includes(false)) throw new Refused(409, 'not_arrived');
    const [done] = await db(
      `update media m set state = 'ready' where id = $1 returning ${file} as file`,
      [row.id],
    );
    res.json(done.file);
  });
}

/** Removes the files of photos that were deleted for good. What fails is tried again next time. */
export async function removeFiles({ db, storage }: Tools) {
  if (!storage) return;
  const jobs = await db(
    `select id, payload from jobs where kind = 'delete-files' and state = 'waiting' and run_at <= now()
     order by run_at limit 3`,
  );
  for (const { id, payload } of jobs) {
    const gone = [
      ...(payload.media ?? []).map((path: string) => ['media', path] as const),
      ...(payload.originals ?? []).map((path: string) => ['originals', path] as const),
      ...(payload.resumes ?? []).map((path: string) => [bucketOf(path), path] as const),
    ];
    // Cloudflare allows 50 calls for each request.
    const now = [...new Map(gone.map((g) => [g.join('/'), g])).values()].slice(0, 14);
    await Promise.all(now.map(([bucket, path]) => storage.remove(bucket, path)));
    const left = (list: string) =>
      (payload[list] ?? []).filter((path: string) => !now.some(([, p]) => p === path));
    const rest = { media: left('media'), originals: left('originals'), resumes: left('resumes') };
    if (rest.media.length + rest.originals.length + rest.resumes.length) {
      await db('update jobs set payload = $2, tries = tries + 1 where id = $1', [
        id,
        JSON.stringify(rest),
      ]);
    } else await db("update jobs set state = 'done' where id = $1", [id]);
  }
}
