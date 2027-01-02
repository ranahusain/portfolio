import { schemas } from '@portfolio/content';
import { json, Router } from 'express';
import { ownSite } from './admin/door';
import { failed, Refused, type Tools } from './admin/tools';
import { placeOf } from './place';

type Field = { name: string; type: string; needed: boolean; choices: string[] };
const goodEmail = /^[^\s@<>,;:?&"()]+@[^\s@<>,;:?&"()]+\.[^\s@<>,;:?&"()]+$/;

/**
 * Reads the answers. The form may have changed since the visitor opened the page, so an unknown
 * question is kept, and a question the page didn't have is not missed.
 */
export function readAnswers(given: unknown, fields: Field[]) {
  const list = Object.entries(given && typeof given === 'object' ? given : {});
  const fine = ([name, value]: [string, unknown]) =>
    name.length <= 40 && typeof value === 'string' && value.length <= 5000;
  if (!list.length || list.length > 12 || !list.every(fine)) throw new Refused(400, 'bad_answers');
  const answers = Object.fromEntries(
    // The database can't hold this one character.
    list.map(([name, value]) => [name, (value as string).replaceAll('\u0000', '').trim()]),
  );
  const has = (f: Field) => Object.hasOwn(answers, f.name);
  for (const f of fields.filter(has)) {
    const value = answers[f.name] ?? '';
    const wrong =
      (f.needed && !value) ||
      (f.type === 'email' && value && (value.length > 254 || !goodEmail.test(value)));
    if (wrong) throw new Refused(400, 'bad_answers');
  }
  const of = (type: string) => fields.filter((f) => f.type === type).map((f) => answers[f.name]);
  const email = of('email').find(Boolean) ?? '';
  const name = (of('short').find(Boolean) ?? '').replace(/\s+/g, ' ').slice(0, 200);
  const all = Object.values(answers).filter(Boolean);
  const body =
    of('long').filter(Boolean).join('\n\n') ||
    all.filter((a) => a !== email && a !== name).join('\n\n');
  if (!all.length) throw new Refused(400, 'bad_answers');
  return { answers, name: name || email || 'Somebody', email, body };
}

/** Sends the email alerts that still have to go out. The messages themselves are safe already. */
export async function sendAlerts({ db, mail, address }: Tools, ids: string[] | null = null) {
  const rows = await db(
    `select m.id, m.name, m.email, m.answers, a.email as owner
     from messages m cross join admin_account a
     where m.alerted_at is null and not m.spam and m.deleted_at is null
       and ($1::uuid[] is null and m.alert_error is not null or m.id = any ($1::uuid[]))
     order by m.created_at limit 10`,
    [ids],
  );
  let sent = 0;
  for (const m of rows) {
    const answers = Object.entries(m.answers as Record<string, string>).filter(([, a]) => a);
    const problem = mail
      ? await mail({
          id: m.id,
          to: m.owner,
          replyTo: m.email,
          subject: `New message from ${m.name}`.replace(/[\r\n]+/g, ' ').slice(0, 150),
          // Plain text, so code in a message stays text.
          text: [
            ...answers.map(([question, answer]) => `${question}:\n${answer}`),
            `Read it in your admin:\n${address}/admin/messages/${m.id}`,
          ].join('\n\n'),
        }).then(
          () => '',
          (error) => {
            console.error('The email alert was not sent', error);
            return 'failed';
          },
        )
      : 'not_set_up';
    await db(
      `update messages set alert_error = nullif($2, ''),
         alerted_at = case when $2 = '' then now() end where id = $1`,
      [m.id, problem],
    );
    if (!problem) sent++;
  }
  return { sent, failed: rows.length - sent };
}

/** Where the contact form sends its answers: POST /api/messages. */
export function messages(tools: Tools): Router {
  const { db, human, later } = tools;
  const routes = Router();
  routes.post('/', json({ limit: '100kb' }), async (req, res) => {
    if (!ownSite(req, tools.address)) throw new Refused(403, 'other_site');
    const [form] = await db(
      `select published -> 'data' as data, coalesce((draft ->> 'emailAlert')::boolean, true) as alert
       from items where kind = 'form' and published is not null and deleted_at is null limit 1`,
    );
    // What was never changed is not in the saved data, so the normal values are filled in.
    const rules = schemas.form.safeParse(form?.data);
    if (!rules.success || !rules.data.show) throw new Refused(404, 'form_off');
    const { answers, check, extra } = req.body ?? {};
    const { name, email, body, answers: all } = readAnswers(answers, rules.data.fields);

    let spam = false;
    let said = '';
    if (rules.data.blockSpam) {
      // People don't see this field, so only a program fills it in.
      spam = Boolean(extra);
      if (spam) said = 'hidden field filled in';
      // When Cloudflare itself doesn't answer, a real message must not get lost.
      if (!spam && human) {
        const checked = await human(String(check ?? '').slice(0, 2048));
        spam = !checked.person;
        said = checked.said;
      }
    }
    const [saved] = await db(
      `with old as (delete from sign_in_attempts where at < now() - interval '1 day'),
       allowed as (
         insert into sign_in_attempts (door, place_hash) select 'contact', $1
         where (select count(*) from sign_in_attempts where door = 'contact' and place_hash = $1
             and at > now() - interval '1 hour') < 5
           and (select count(*) from messages where created_at > now() - interval '1 day') < 300
         returning id)
       insert into messages (name, email, body, answers, spam, spam_check)
       select $2, $3, $4, $5::jsonb, $6, nullif($7, '') where exists (select from allowed) returning id`,
      [placeOf(req, tools.secret), name, email, body, JSON.stringify(all), spam, said],
    );
    if (!saved) throw new Refused(429, 'too_many');
    const after = async () => {
      if (!spam) await db("select add_one('message')");
      if (!spam && form.alert) await sendAlerts(tools, [saved.id]);
      await db('select tidy_messages()');
    };
    later(after().catch((error) => console.error('Work after a message failed', error)));
    res.json({ ok: true });
  });
  routes.use(failed);
  return routes;
}
