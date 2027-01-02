import type { Router } from 'express';
import { removeFiles } from './files';
import { Refused, type Tools } from './tools';

/** The newest first. One that never ended, such as after a crash, counts as failed. */
export const backupList = `(select coalesce(json_agg(json_build_object('id', b.id,
    'when', b.created_at, 'reason', b.reason, 'bytes', b.bytes, 'state',
    case when b.state = 'running' and b.created_at < now() - interval '5 minutes' then 'failed'
      else b.state end) order by b.created_at desc), '[]')
  from (select * from backups order by created_at desc limit 100) b)`;

/**
 * All content with its notes and trash, and all messages. The pictures themselves stay in the
 * storage. Sign-ins and passwords are never part of it.
 * It comes as text, so Cloudflare has nothing to read or write again.
 */
const everything = `select json_build_object(
  'is', 'portfolio-backup', 'made', now(),
  'items', (select coalesce(json_agg(admin_item(i)), '[]') from items i),
  'media', (select coalesce(json_agg(m), '[]') from media m where m.state = 'ready'),
  'messages', (select coalesce(json_agg(m), '[]') from messages m),
  'resumes', (select coalesce(json_agg(r), '[]') from resumes r),
  'resume_links', (select coalesce(json_agg(l), '[]') from resume_links l),
  'named_links', (select coalesce(json_agg(n), '[]') from named_links n),
  'redirects', (select coalesce(json_agg(d), '[]') from redirects d),
  'numbers', (select coalesce(json_agg(s), '[]') from stats_daily s),
  'message_months', (select message_months from admin_account)
)::text as body`;

const reasons = ['daily', 'by-hand', 'before-restore'];
/** Makes one backup. A daily one is only made when the last is older than 20 hours. */
async function backUp({ db, storage }: Tools, reason: string) {
  if (!storage) throw new Error('There is no storage.');
  const [row] = await db(
    `insert into backups (reason, path)
     select $1, to_char(now(), 'YYYY-MM-DD') || '/' || gen_random_uuid() || '.json'
     where case $1
       when 'daily' then not exists (select from backups where reason = 'daily'
         and (state = 'done' and created_at > now() - interval '20 hours'
           or state = 'running' and created_at > now() - interval '5 minutes'))
       else (select count(*) from backups where reason <> 'daily'
         and created_at > now() - interval '1 day') < 50 end
     returning id, path`,
    [reason],
  );
  if (!row) return false;
  try {
    const [{ body }] = await db(everything);
    await storage.put('backups', row.path, body);
    // Only what really arrived, and whole, counts as a backup.
    const bytes = Buffer.byteLength(body);
    if ((await storage.size('backups', row.path)) !== bytes) throw new Error('Not all arrived');
    await db("update backups set state = 'done', bytes = $2 where id = $1", [row.id, bytes]);
  } catch (error) {
    await db("update backups set state = 'failed', error = $2 where id = $1", [
      row.id,
      String(error).slice(0, 300),
    ]);
    throw error;
  }
  return true;
}

/** Backups stay for 30 days. The newest 5 good ones always stay. */
async function removeOld({ db, storage }: Tools) {
  const old = await db(
    `select id, path from backups where created_at < now() - interval '30 days' and id not in (
       select id from backups where state = 'done' order by created_at desc limit 5)
     order by created_at limit 10`,
  );
  await Promise.all(
    old.map(async ({ id, path }) => {
      await storage?.remove('backups', path);
      await db('delete from backups where id = $1', [id]);
    }),
  );
}

/** Every night: first a backup, and only after a good one the old trash is emptied. */
export async function nightly(tools: Tools) {
  // The codes of yesterday's visitors.
  await tools.db('delete from visit_days where day < stats_day()');
  await tools.db('select tidy_messages()');
  if (!(await backUp(tools, 'daily'))) return;
  await tools.db("select empty_trash(now() - interval '30 days')");
  await removeFiles(tools);
  await removeOld(tools);
}

export function backups(router: Router, tools: Tools) {
  const { db, storage } = tools;
  if (!storage) return;
  const list = async () => (await db(`select ${backupList} as body`))[0].body;

  router.post('/backups', async (req, res) => {
    const reason = req.body?.reason;
    if (!reasons.includes(reason)) throw new Refused(400, 'bad_reason');
    try {
      if (reason === 'daily') await nightly(tools);
      else if (!(await backUp(tools, reason))) throw new Refused(429, 'too_many');
    } catch (error) {
      if (error instanceof Refused) throw error;
      console.error('The backup was not made', error);
      throw new Refused(503, 'backup_failed');
    }
    res.json(await list());
  });

  router.get('/backups/:id', async (req, res) => {
    const { id } = req.params;
    const [row] = /^[0-9a-f-]{36}$/.test(id)
      ? await db("select path from backups where id = $1 and state = 'done'", [id])
      : [];
    const file = row && (await storage.read('backups', row.path));
    if (!file) throw new Refused(404, 'backup_not_found');
    res.type('json').send(await file.text());
  });
}
