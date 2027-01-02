import type { Router } from 'express';
import { alertMe } from './alert';
import { type About, build, goodPages, parts, switchOn, withCards } from './publish';
import { Refused, type Tools } from './tools';

/** What waits, and if its pages are still good. */
export const plans = `(select json_build_object('fine', schedules_fine(),
  'list', (select coalesce(json_agg(json_build_object('id', change_id, 'at', run_at, 'made', created_at) order by run_at), '[]')
    from schedules)))`;

/**
 * The timer reads this small value, and wakes the database only when something is due. A plan whose
 * moment has passed is left out: the admin puts that one online when it opens.
 */
async function writeNext({ db, pages }: Tools) {
  const [{ next }] = await db('select min(run_at) as next from schedules where run_at > now()');
  await pages.put('next', next ? new Date(next).toISOString() : '');
}

/** Puts everything online that is due. Gives how many versions went live. */
export async function runDue(tools: Tools): Promise<number> {
  const { db, pages } = tools;
  const aboutOf = async (id: string) => {
    const text = await pages.get(`ready/${tools.code}/${id}`);
    return text === null ? null : (JSON.parse(text) as About);
  };
  const due = await db(
    `select distinct s.run_at, v.id from schedules s
     left join versions v on v.state = 'waiting' and v.run_at = s.run_at
     where s.run_at <= now() order by s.run_at`,
  );
  let done = 0;
  for (const { id, run_at } of due) {
    const about = id && (await aboutOf(id));
    try {
      if (!about) throw new Error('plan_too_old');
      await db('select schedule_finish($1)', [id]);
    } catch (error) {
      const why = (error as Error).message;
      // Somebody is publishing right now. The next time is in 5 minutes.
      if (why === 'busy_publishing') return done;
      if (why !== 'plan_too_old') throw error;
      await alertMe(tools, null, {
        id: `plan-${new Date(run_at).getTime()}`,
        subject: 'A planned change is not online yet',
        text: `A change that you planned could not go live by itself, because its pages were too old. Open your admin once, and it goes live:\n${tools.address}/admin/publish`,
      });
      break;
    }
    await db("insert into activity (what, detail) values ('published', $1::jsonb)", [
      JSON.stringify({ version: id, planned: true }),
    ]);
    await switchOn(tools, id, about);
    done++;
  }
  if (!due.length) {
    // The last time, the version may have gone live without its pages.
    const [live] = await db("select id, created_at from versions where state = 'live'");
    const online = JSON.parse((await pages.get(`online/${tools.code}`)) ?? 'null');
    const about = live && online?.build !== build(live.created_at) && (await aboutOf(live.id));
    if (about) await switchOn(tools, live.id, about);
  }
  await writeNext(tools);
  return done;
}

export function later(router: Router, tools: Tools) {
  const { db, pages } = tools;
  const sameCode = (code: unknown) => {
    if (code !== tools.code) throw new Refused(409, 'new_code');
  };

  /** Keeps the changes as they are now, for the moment you chose. */
  router.post('/schedules', async (req, res) => {
    const at = new Date(req.body?.at);
    const changes = req.body?.changes;
    if (!(at.getTime() > Date.now()) || !Array.isArray(changes) || !changes.length) {
      throw new Refused(400, 'bad_moment');
    }
    await db('select schedule_these($1::jsonb, $2)', [JSON.stringify(changes), at.toISOString()]);
    await writeNext(tools);
    res.json({ ok: true });
  });

  router.post('/schedules/drop', async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
    await db('select unschedule($1::text[])', [ids]);
    await writeNext(tools);
    res.json({ ok: true });
  });

  /** The first planned moment after the one you name, with what its pages are made of. */
  router.post('/schedules/build', async (req, res) => {
    sameCode(req.body?.code);
    const [next] = await db(
      `select min(run_at)::text as at from schedules
       where $1::text is null or run_at > $1::timestamptz`,
      [req.body?.after ?? null],
    );
    if (!next.at) return void res.json({ at: null });
    const [row] = await db(
      `select json_build_object('at', $1::text, 'version', v.id::text, 'content',
         ${parts('v', tools.check)})::text as body from schedule_build($1::timestamptz) v`,
      [next.at],
    );
    if (!row) return void res.json({ at: next.at, version: null });
    res.type('json').send(row.body);
  });

  /** All pages of one planned version are here. */
  router.post('/schedules/:id/ready', async (req, res) => {
    sameCode(req.body?.code);
    goodPages(req.body);
    const { closed, locked, searchable, paths, listed, cards = [] } = req.body as About;
    const [row] = await db(
      `select v.created_at, ${parts('v', tools.check)}::text as content
       from versions v where id = $1 and state = 'waiting'`,
      [req.params.id],
    );
    if (!row) throw new Refused(409, 'build_not_found');
    const made = build(row.created_at);
    // New code makes the pages again from this. The timer reads the other one.
    await pages.put(`later/${made}/${req.params.id}`, withCards(row.content, cards));
    await pages.put(
      `ready/${tools.code}/${req.params.id}`,
      JSON.stringify({ closed, locked, searchable, paths, listed, cards }),
    );
    await db('update versions set ready = true where id = $1', [req.params.id]);
    await writeNext(tools);
    res.json({ ok: true });
  });

  /** For a plan that the timer could not do. */
  router.post('/schedules/run', async (_req, res) => {
    res.json({ done: await runDue(tools) });
  });
}
