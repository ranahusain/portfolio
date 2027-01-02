import { type Kind, schemas } from '@portfolio/content';
import type { Router } from 'express';
import { json } from 'express';
import { backupList } from './backups';
import { file, removeFiles } from './files';
import { inbox, saveMessages } from './inbox';
import { plans } from './later';
import { resumeList } from './resumes';
import { Refused, type Tools } from './tools';

/** Everything at once, and already as text: Cloudflare then has nothing to read or write again. */
const everything = `select json_build_object(
  'items', (select coalesce(json_agg(admin_item(i)), '[]') from items i),
  'media', (select coalesce(json_agg(${file}), '[]') from media m where m.state = 'ready'),
  'moved', (select coalesce(json_agg(json_build_object('id', id, 'from', from_path, 'to', to_path)
     order by created_at), '[]') from redirects),
  'versions', (select coalesce(json_agg(v), '[]') from (
     select v.id::text, v.number, v.live_at as "when", v.note, r.number as restored,
       jsonb_array_length(v.changes) as count
     from versions v left join versions r on r.id = v.restored_from
     where v.number is not null order by v.number desc limit 100) v),
  'resumes', ${resumeList},
  'messages', ${inbox},
  'backups', ${backupList},
  'plans', ${plans},
  'links', (select coalesce(json_agg(json_build_object('address', address, 'found', found, 'at', checked_at)),
     '[]') from link_checks where checked_at is not null),
  'prefs', (select prefs from admin_account),
  'sitePassword', (select site_hash is not null from admin_account),
  'link', (select json_build_object('code', code, 'until', expires_at) from preview_links
     where off_at is null and expires_at > now() order by created_at desc limit 1)
)::text as body`;

type Saved = { kind: string; data: unknown };

export function content(router: Router, tools: Tools) {
  const { db } = tools;
  router.get('/content', async (_req, res) => {
    const [row] = await db(everything);
    res.type('json').send(row.body);
    tools.later(
      db('select tidy_messages()').catch((error) => console.error('Messages not tidied', error)),
    );
  });

  router.post('/save', json({ limit: '4mb' }), async (req, res) => {
    const { items = [], gone = [], media = [], messages = [], moved, prefs } = req.body ?? {};
    for (const { kind, data } of items as Saved[]) {
      const rules = Object.hasOwn(schemas, kind) ? schemas[kind as Kind] : null;
      if (!rules?.safeParse(data).success) throw new Refused(400, 'bad_item');
    }
    const short = (v: unknown, most: number) => typeof v === 'string' && v.length <= most;
    for (const m of messages) {
      if (!short(m.note, 5000) || !(m.label === null || short(m.label, 40))) {
        throw new Refused(400, 'bad_item');
      }
    }
    const plain = (v: unknown) => v === null || typeof v === 'boolean' || short(v, 200_000);
    if (prefs && !Object.entries(prefs).every(([k, v]) => k.length <= 80 && plain(v))) {
      throw new Refused(400, 'bad_item');
    }
    // One trip, and so also one transaction: everything is saved, or nothing.
    const [row] = await db(
      `with files as (
         update media m set name = x.name, description = x.description, focus_x = x.focus_x,
           focus_y = x.focus_y, deleted_at = x.deleted
         from jsonb_to_recordset($3::jsonb) as x (id uuid, name text, description text,
           focus_x real, focus_y real, deleted timestamptz)
         where m.id = x.id
       ), mail as (
         ${saveMessages('$5')}
       ), choices as (
         update admin_account set prefs = jsonb_strip_nulls(prefs || $6::jsonb) where $6::jsonb is not null
       ), old as (
         delete from redirects where $4::jsonb is not null
           and id not in (select (r ->> 'id')::uuid from jsonb_array_elements($4::jsonb) r)
       ), new as (
         insert into redirects (id, from_path, to_path)
         select id, "from", "to" from jsonb_to_recordset($4::jsonb) as x (id uuid, "from" text, "to" text)
         on conflict (id) do update set from_path = excluded.from_path, to_path = excluded.to_path
       )
       select save_items($1::jsonb, $2::jsonb)::text as body`,
      [
        JSON.stringify(items),
        JSON.stringify(gone),
        JSON.stringify(media),
        moved ? JSON.stringify(moved) : null,
        JSON.stringify(messages),
        prefs ? JSON.stringify(prefs) : null,
      ],
    );
    res.type('json').send(row.body);
  });

  /** Files that are deleted for good. The files themselves are removed after the answer. */
  router.post('/forget-files', async (req, res) => {
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []) as string[];
    const [row] = await db("select empty_trash(now() + interval '1 second', $1::uuid[]) as done", [
      ids,
    ]);
    tools.later(
      removeFiles(tools).catch((error) => console.error('Files were not removed', error)),
    );
    res.json(row.done);
  });
}
