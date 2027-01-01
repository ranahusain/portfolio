// Publishes the saved content: npm run publish -- <test or live>
// The admin will do this later. Until then it runs on the computer that has the keys.
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { Client } from '@neondatabase/serverless';
import { built, prepare, store, tidy } from './pages.mjs';

const name = process.argv[2];
if (!['test', 'live'].includes(name)) {
  console.error('Use: npm run publish -- <test or live>');
  process.exit(1);
}
const keys = parseEnv(
  readFileSync(new URL(`../apps/api/.dev.vars.${name}`, import.meta.url), 'utf8'),
);
const kv = store(name);
const build = await built();
if (kv.read('code') !== build.code) {
  throw new Error(
    'This computer has other code than the website. Get the newest code, or put yours online first.',
  );
}

const db = new Client(keys.DATABASE_URL);
await db.connect();
try {
  // Everything that is saved. Nothing changes for visitors until the switch.
  const start = await db.query('select * from publish_start()').catch((error) => {
    if (error.message !== 'nothing_to_publish') throw error;
    return null;
  });
  const version =
    start?.rows[0] ?? (await db.query("select * from versions where state = 'live'")).rows[0];
  if (!version) throw new Error('There is nothing to publish yet.');
  if (!start) console.log('No changes in the content. The pages are made again.');

  const wrong = version.snapshot.flatMap(({ kind, slug, data, hidden }) => {
    const { review, schemas } = build.program;
    const read = schemas[kind]?.safeParse(data);
    if (!read?.success) return [`${kind} ${slug ?? ''}: can't be read`];
    if (hidden) return [];
    return review(kind, read.data)
      .filter((p) => p.stops)
      .map((p) => `${kind} ${slug ?? read.data.name ?? ''}: ${p.path} is ${p.problem}`);
  });
  if (wrong.length) throw new Error(`Nothing was published.\n${wrong.join('\n')}`);

  const media = await db.query(
    `select id, description, width, height, focus_x, focus_y, path, sizes
     from media where deleted_at is null and state = 'ready' and mime like 'image/%'`,
  );
  const resume = await db.query('select path from resumes where is_main and deleted_at is null');
  const moved = await db.query('select from_path, to_path from redirects');
  const used = JSON.stringify(version.snapshot);
  const content = {
    rows: version.snapshot,
    media: media.rows.filter((m) => used.includes(m.id)),
    resume: resume.rows[0] ? `/${resume.rows[0].path}` : null,
    redirects: Object.fromEntries(moved.rows.map((r) => [r.from_path, r.to_path])),
  };

  const { online, switchOn } = prepare(kv, name, content, build);
  const number = start
    ? (await db.query('select publish_finish($1) as n', [version.id])).rows[0].n
    : version.number;
  // If one of these fails, running this command again finishes the work.
  kv.write('content', content);
  switchOn();
  console.log(`Version ${number} is online with ${online.paths.length} pages:`);
  console.log(online.closed ? 'every address says "Back soon"' : online.paths.join('\n'));
  tidy(kv, build.code);
} finally {
  await db.end();
}
