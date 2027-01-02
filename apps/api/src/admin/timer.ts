import { alertMe } from './alert';
import { nightly } from './backups';
import { runDue } from './later';
import { type Found, foundOf } from './links';
import type { Tools } from './tools';

const isBroken = (found: Found) => found === 'missing' || found === 'silent';

/**
 * Opens a few links to other websites. One request may make 50 calls, and a link can lead on to
 * others, so the rest waits for the next time. You get an email when a link fails two nights in a row.
 */
export async function checkLinks(tools: Tools) {
  const { db, visit } = tools;
  const list = await db(
    `select address from link_checks where checked_at is null or checked_at < now() - interval '20 hours'
     order by checked_at nulls first limit 10`,
  );
  if (!list.length) return;
  const seen = await Promise.all(
    list.map(async ({ address }) => ({
      address,
      found: foundOf(await visit(address).catch(() => 0)),
    })),
  );
  await db(
    `update link_checks l set found = x.found, checked_at = now(),
       broken = case when x.bad then l.broken + 1 else 0 end, told = l.told and x.bad
     from jsonb_to_recordset($1::jsonb) as x (address text, found text, bad boolean)
     where l.address = x.address`,
    [JSON.stringify(seen.map((s) => ({ ...s, bad: isBroken(s.found) })))],
  );
  const bad = await db(
    'select address from link_checks where broken >= 2 and not told order by address',
  );
  if (!bad.length) return;
  await alertMe(tools, 'mailLink', {
    id: `links-${new Date().toISOString().slice(0, 16)}`,
    subject:
      bad.length === 1
        ? 'A link on your website stopped working'
        : 'Links on your website stopped working',
    text: `These links didn't open two nights in a row:\n\n${bad.map((b) => b.address).join('\n')}\n\nChange them in your admin:\n${tools.address}/admin/search-and-sharing?tab=check`,
  });
  await db('update link_checks set told = true where address = any ($1::text[])', [
    bad.map((b) => b.address),
  ]);
}

/**
 * Runs every 5 minutes. Most times it only reads one small value, so the database can sleep.
 * The work of the night is at 3:15 am in Pakistan, and again at 7:15 if that failed.
 */
export async function tick(tools: Tools, now: Date) {
  const next = await tools.pages.get('next');
  if (next && next <= now.toISOString()) {
    await runDue(tools).catch((error) => console.error('A planned change did not go live', error));
  }
  const hour = now.getUTCHours();
  const minute = now.getUTCMinutes();
  if ((hour === 22 || hour === 2) && minute >= 15 && minute < 20) {
    try {
      await nightly(tools);
    } catch (error) {
      console.error('The night did not go well', error);
      if (hour === 2) {
        await alertMe(tools, 'mailBackup', {
          id: `backup-${now.toISOString().slice(0, 10)}`,
          subject: 'The backup of your website failed',
          text: `Tonight's backup was not made. It is tried again tomorrow night, and when you open your admin:\n${tools.address}/admin/backups`,
        });
      }
    }
  }
  if (hour === 22 && minute >= 30) {
    if (minute < 35) await tools.db('select collect_links($1)', [tools.address]);
    await checkLinks(tools);
  }
}
