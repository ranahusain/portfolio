import { type Kind, schemas } from '@portfolio/content';
import type { Router } from 'express';
import { json } from 'express';
import { removeFiles } from './files';
import { inbox, saveMessages } from './inbox';
import { resumeList } from './resumes';
import { Refused, type Tools } from './tools';

/** One picture or file, as the admin gets it. */
export const file = `jsonb_build_object('id', m.id, 'name', m.name, 'description', m.description,
  'mime', m.mime, 'bytes', m.bytes, 'width', m.width, 'height', m.height, 'focus_x', m.focus_x,
  'focus_y', m.focus_y, 'path', m.path, 'sizes', m.sizes, 'added', m.created_at,
  'deleted', m.deleted_at, 'stored', (select coalesce(sum((z ->> 'bytes')::bigint), 0)
    from jsonb_array_elements(m.sizes) z) + case when m.original_path is null then 0 else m.bytes end)`;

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
    const { items = [], gone = [], media = [], messages = [], moved } = req.body ?? {};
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
