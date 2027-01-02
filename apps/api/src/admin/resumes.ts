import { randomBytes } from 'node:crypto';
import type { Request, Router } from 'express';
import { bucketOf } from '../resume';
import { Refused, type Tools } from './tools';

/** All versions, with the main one first, and the downloads of this month. */
export const resumeList = `(select json_build_object(
  'list', (select coalesce(json_agg(json_build_object('id', r.id, 'name', r.name,
     'fileName', r.file_name, 'bytes', r.bytes, 'pages', r.pages, 'main', r.is_main,
     'added', r.created_at, 'deleted', r.deleted_at, 'link', (
       select json_build_object('code', l.code, 'on', l.off_at is null, 'opened', l.downloads)
       from resume_links l where l.resume_id = r.id order by l.created_at desc limit 1))
     order by r.is_main desc, r.created_at desc), '[]') from resumes r),
  'month', (select coalesce(sum(total), 0) from stats_daily
     where metric = 'resume-download' and day >= date_trunc('month', current_date))))`;

const most = 10 * 1024 * 1024;
const named = (v: unknown) => typeof v === 'string' && v.trim().length > 0 && v.length <= 60;
const fileNamed = (v: unknown) =>
  typeof v === 'string' && v.length <= 80 && /^[A-Za-z0-9][A-Za-z0-9._-]*\.pdf$/.test(v);
const idOf = ({ params, body }: Request, from: 'id' | 'old' = 'id') => {
  const id = String(from === 'id' ? params.id : body?.old);
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new Refused(404, 'resume_not_found');
  return id;
};
/** Random, with the name of the version in front so you recognise it. */
const newCode = (name: string) => {
  const words = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 30);
  return `${words || 'resume'}-${randomBytes(15).toString('base64url')}`;
};

export function resumes(router: Router, { db, storage }: Tools) {
  if (!storage) return;
  const list = async () => (await db(`select ${resumeList} as body`))[0].body;

  /** A link to send one PDF to the private bucket. If it is never added, a job removes it. */
  router.post('/resumes/upload', async (req, res) => {
    const { bytes } = req.body ?? {};
    if (!Number.isInteger(bytes) || bytes <= 0 || bytes > most) throw new Refused(400, 'bad_file');
    const path = `up/${crypto.randomUUID().replaceAll('-', '')}.pdf`;
    await db(
      `insert into jobs (kind, payload, run_at)
       values ('delete-files', $1::jsonb, now() + interval '1 day')`,
      [JSON.stringify({ upload: path, bytes, resumes: [path] })],
    );
    res.json({ path, link: await storage.link('resumes', path, 'application/pdf', bytes) });
  });

  router.post('/resumes', async (req, res) => {
    const { path, name, fileName, pages = null, instead = null } = req.body ?? {};
    const fine =
      /^up\/[0-9a-f]{32}\.pdf$/.test(path) &&
      named(name) &&
      fileNamed(fileName) &&
      (pages === null || (Number.isInteger(pages) && pages > 0 && pages < 1000)) &&
      (instead === null || /^[0-9a-f-]{36}$/.test(instead));
    if (!fine) throw new Refused(400, 'bad_file');
    const [job] = await db(
      `select (payload ->> 'bytes')::int as bytes from jobs
       where kind = 'delete-files' and state = 'waiting' and payload ->> 'upload' = $1`,
      [path],
    );
    if (job && (await storage.size('resumes', path)) !== job.bytes) {
      throw new Refused(409, 'not_arrived');
    }
    const [{ id }] = await db('select add_resume($1, $2, $3, $4, $5) as id', [
      path,
      name.trim(),
      fileName,
      pages,
      instead,
    ]);
    // Every other version can be shared at once.
    await db(
      `insert into resume_links (resume_id, code) select id, $2 from resumes r where id = $1
         and not is_main and not exists (select from resume_links where resume_id = r.id)`,
      [id, newCode(name)],
    );
    res.json({ ...(await list()), id });
  });

  /** A new name, the main download, or to and from the trash. */
  router.post('/resumes/:id', async (req, res) => {
    const id = idOf(req);
    const { name, fileName, main, deleted } = req.body ?? {};
    if ((name !== undefined && !named(name)) || (fileName !== undefined && !fileNamed(fileName))) {
      throw new Refused(400, 'bad_name');
    }
    if (main === true) await db('select main_resume($1)', [id]);
    const [row] = await db(
      `update resumes set name = coalesce($2, name), file_name = coalesce($3, file_name),
         is_main = is_main and not coalesce($4, false),
         deleted_at = case when $4::boolean is null then deleted_at when $4 then now() end
       where id = $1 returning id`,
      [id, name?.trim() ?? null, fileName ?? null, typeof deleted === 'boolean' ? deleted : null],
    );
    if (!row) throw new Refused(404, 'resume_not_found');
    res.json(await list());
  });

  /** Undoes a replacement: this one comes back in the place of "old". */
  router.post('/resumes/:id/instead', async (req, res) => {
    await db('select swap_resume($1, $2)', [idOf(req, 'old'), idOf(req)]);
    res.json(await list());
  });

  /** Turns the private link on or off. "fresh" gives it another address, and the old one stops. */
  router.post('/resumes/:id/link', async (req, res) => {
    const id = idOf(req);
    const [row] = await db(
      `select name, (select l.id from resume_links l where l.resume_id = r.id
         order by l.created_at desc limit 1) as link from resumes r where id = $1`,
      [id],
    );
    if (!row) throw new Refused(404, 'resume_not_found');
    const { on, fresh } = req.body ?? {};
    if (fresh && row.link) await db('delete from resume_links where resume_id = $1', [id]);
    if (fresh || (on && !row.link)) {
      await db('insert into resume_links (resume_id, code) values ($1, $2)', [
        id,
        newCode(row.name),
      ]);
    } else if (row.link) {
      await db(
        'update resume_links set off_at = case when $2::boolean then null else now() end where id = $1',
        [row.link, Boolean(on)],
      );
    }
    res.json(await list());
  });

  /** Any version, for you. */
  router.get('/resumes/:id/file', async (req, res) => {
    const [row] = await db('select path, file_name from resumes where id = $1', [idOf(req)]);
    const file = row && (await storage.read(bucketOf(row.path), row.path));
    if (!file) throw new Refused(404, 'resume_not_found');
    res
      .set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${row.file_name}"`,
      })
      .send(Buffer.from(await file.arrayBuffer()));
  });
}
