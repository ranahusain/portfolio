import type { Router } from 'express';
import { sendAlerts } from '../messages';
import { Refused, type Tools } from './tools';

/** One message, as the admin gets it. */
const message = `json_build_object('id', m.id, 'name', m.name, 'email', m.email, 'body', m.body,
  'answers', m.answers, 'when', m.created_at, 'label', m.label, 'saved', m.starred,
  'spam', m.spam, 'note', m.private_notes, 'read', m.read_at is not null, 'replied', m.replied_at,
  'archived', m.archived_at is not null, 'deleted', m.deleted_at, 'alert', m.alert_error)`;
export const inbox = `(select json_build_object(
  'list', (select coalesce(json_agg(${message} order by m.created_at desc), '[]') from messages m),
  'months', (select message_months from admin_account)))`;

/** What you changed about messages. Used inside the one statement that saves everything. */
export const saveMessages = (list: string) => `update messages m set label = x.label,
    starred = x.saved, spam = x.spam, private_notes = x.note, replied_at = x.replied,
    deleted_at = x.deleted,
    read_at = case when x.read then coalesce(m.read_at, now()) end,
    archived_at = case when x.archived then coalesce(m.archived_at, now()) end
  from jsonb_to_recordset(${list}::jsonb) as x (id uuid, label text, saved boolean, spam boolean,
    note text, replied timestamptz, deleted timestamptz, read boolean, archived boolean)
  where m.id = x.id`;

export function messageTools(router: Router, tools: Tools) {
  const { db } = tools;

  /** Goes the same way as a visitor's message, apart from the spam check. */
  router.post('/messages/test', async (_req, res) => {
    const [{ id }] = await db(
      `insert into messages (name, email, body, answers)
       select 'Test message', email, $1, json_build_object('Message', $1::text) from admin_account
       returning id`,
      ['This is a test, sent from your own admin.'],
    );
    const { sent } = await sendAlerts(tools, [id]);
    const [row] = await db(`select ${message} as body from messages m where id = $1`, [id]);
    res.json({ message: row.body, sent: sent > 0 });
  });

  router.post('/messages/alerts', async (_req, res) => {
    res.json(await sendAlerts(tools));
  });

  router.post('/messages/clean-up', async (req, res) => {
    const months = req.body?.months ?? null;
    if (months !== null && !(Number.isInteger(months) && months >= 1 && months <= 120)) {
      throw new Refused(400, 'bad_months');
    }
    await db('update admin_account set message_months = $1', [months]);
    const [row] = await db('select tidy_messages() as moved');
    res.json(row);
  });
}
