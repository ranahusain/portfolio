// npm run db -- <command> <test or live>
//   migrate       runs the files in db/migrations that this database hasn't had yet
//   app-password  gives the app role a new password and saves it in apps/api/.dev.vars.<name>
//   load          puts a content file in the database: npm run db -- load test <file>
//   pictures      puts pictures in the media bucket: npm run db -- pictures test <list file>
//   resume        puts the main resume online: npm run db -- resume test <pdf> <file name for visitors>
//   check         tries what must work, and what must be refused. Leaves nothing behind
// Keys come from db/.env.<name> and apps/api/.dev.vars.<name>. They are never shown.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseEnv } from 'node:util';
import { Client } from '@neondatabase/serverless';
import { AwsClient } from 'aws4fetch';
import { load } from './content.mjs';
import { pictures } from './pictures.mjs';

const [command, name, contentFile, fileName] = process.argv.slice(2);
if (
  !['migrate', 'app-password', 'load', 'pictures', 'resume', 'check'].includes(command) ||
  !['test', 'live'].includes(name)
) {
  console.error(
    'Use: npm run db -- <migrate, app-password, load, pictures, resume or check> <test or live>',
  );
  process.exit(1);
}
const root = new URL('../', import.meta.url);
const ownerFile = new URL(`db/.env.${name}`, root);
const appFile = new URL(`apps/api/.dev.vars.${name}`, root);
const read = (file) => (existsSync(file) ? parseEnv(readFileSync(file, 'utf8')) : {});
const owner = read(ownerFile);
// The storage keys may stand in either file.
const app = { ...owner, ...read(appFile) };
const need = (from, key, file) => {
  if (!from[key]) throw new Error(`${key} is missing in ${file.pathname.split('/app/')[1]}`);
  return from[key];
};

async function connected(url, work) {
  const db = new Client(url);
  await db.connect();
  try {
    return await work(db);
  } finally {
    await db.end();
  }
}

async function migrate(db) {
  await db.query(`create schema if not exists history;
    create table if not exists history.migrations (name text primary key, at timestamptz default now())`);
  const done = new Set(
    (await db.query('select name from history.migrations')).rows.map((r) => r.name),
  );
  const folder = new URL('db/migrations/', root);
  for (const file of readdirSync(folder).sort()) {
    if (done.has(file)) continue;
    await db.query('begin');
    try {
      await db.query(readFileSync(new URL(file, folder), 'utf8'));
      await db.query('insert into history.migrations (name) values ($1)', [file]);
      await db.query('commit');
    } catch (error) {
      await db.query('rollback');
      throw new Error(`${file} failed, nothing from it was kept: ${error.message}`);
    }
    console.log(`done  ${file}`);
  }
  console.log('The database is up to date.');
}

async function appPassword(db) {
  const password = randomBytes(32).toString('hex');
  await db.query(`alter role portfolio_app login password '${password}'`);
  const url = new URL(need(owner, 'DATABASE_OWNER_URL', ownerFile));
  url.username = 'portfolio_app';
  url.password = password;
  const line = `DATABASE_URL=${url}`;
  const text = existsSync(appFile) ? readFileSync(appFile, 'utf8') : '';
  writeFileSync(
    appFile,
    /^DATABASE_URL=.*$/m.test(text)
      ? text.replace(/^DATABASE_URL=.*$/m, () => line)
      : `${text}${line}\n`,
  );
  console.log('The app role has a new password. It still has to be sent to Cloudflare.');
}

let wrong = 0;
const say = (ok, text) => {
  if (!ok) wrong++;
  console.log(`${ok ? 'ok   ' : 'WRONG'} ${text}`);
};

async function checkDatabase(db) {
  const me = (await db.query('select current_user as me')).rows[0].me;
  say(me === 'portfolio_app', `signed in as the app role (${me})`);

  await db.query('begin');
  await db.query("insert into items (kind, draft) values ('check', '{}')");
  const build = await db.query(
    "select id from publish_start(array(select id from items where kind = 'check'))",
  );
  const live = await db.query('select publish_finish($1) as n', [build.rows[0].id]);
  await db.query('rollback');
  say(live.rows[0].n >= 1, 'can save and publish (undone again)');

  const refused = {
    'read the sign-in tables': 'select * from neon_auth."user"',
    'read the migration list': 'select * from history.migrations',
    'make a table': 'create table mine (id int)',
    'delete a published version': 'delete from versions where false',
  };
  for (const [what, sql] of Object.entries(refused)) {
    const error = await db.query(sql).then(
      () => null,
      (e) => e,
    );
    say(error?.code === '42501', `can't ${what}`);
  }
}

const storageClient = () =>
  new AwsClient({
    accessKeyId: need(app, 'AWS_ACCESS_KEY_ID', appFile),
    secretAccessKey: need(app, 'AWS_SECRET_ACCESS_KEY', appFile),
    region: 'eu-central-1',
    service: 's3',
  });

/** Saves a file in the public bucket. */
function publicBucket() {
  const storage = need(owner, 'STORAGE_URL', ownerFile);
  const client = storageClient();
  return async (path, body, type) => {
    const res = await client.fetch(`${storage}/media/${path}`, {
      method: 'PUT',
      body,
      headers: { 'Content-Type': type },
    });
    if (!res.ok) throw new Error(`${path} was not saved (${res.status})`);
  };
}

async function addPictures(db) {
  const list = pathToFileURL(resolve(contentFile));
  await pictures(db, publicBucket(), list, (await import(list)).default);
}

/** The main resume, which everyone may download. Its old version stays in the table, switched off. */
async function addResume(db) {
  const body = readFileSync(resolve(contentFile));
  if (body.subarray(0, 5).toString() !== '%PDF-') throw new Error('That is not a PDF.');
  if (!/^[a-z0-9-]+\.pdf$/.test(fileName ?? '')) {
    throw new Error('Give a name for visitors, such as my-name-resume.pdf');
  }
  const mark = createHash('sha256').update(body).digest('hex').slice(0, 10);
  const path = `resume/${mark}/${fileName}`;
  await publicBucket()(path, body, 'application/pdf');
  await db.query('begin');
  try {
    await db.query('update resumes set is_main = false where is_main');
    await db.query(
      `insert into resumes (name, file_name, path, bytes, is_main) values ('Main resume', $1, $2, $3, true)
       on conflict (path) do update set is_main = true, deleted_at = null`,
      [fileName, path, body.length],
    );
    await db.query('commit');
  } catch (error) {
    await db.query('rollback');
    throw error;
  }
  console.log(`The main resume is ${path}, ${body.length / 1000}kB.`);
}

async function checkBuckets() {
  const storage = need(owner, 'STORAGE_URL', ownerFile);
  const client = storageClient();
  const buckets = JSON.parse(readFileSync(new URL('db/buckets.json', root), 'utf8'));
  await Promise.all(
    Object.entries(buckets).map(async ([bucket, access]) => {
      const url = `${storage}/${bucket}/check-${randomBytes(8).toString('hex')}.txt`;
      const put = await client.fetch(url, { method: 'PUT', body: 'check' });
      try {
        const stranger = await fetch(url);
        const link = await client.sign(`${url}?X-Amz-Expires=60`, { aws: { signQuery: true } });
        const withLink = await fetch(link);
        const upload = await fetch(url, { method: 'PUT', body: 'x' });
        const list = await fetch(`${storage}/${bucket}?list-type=2`);
        const expected = access === 'private' ? stranger.status === 403 : stranger.status === 200;
        say(
          put.ok &&
            expected &&
            withLink.status === 200 &&
            upload.status === 403 &&
            list.status === 403,
          `${bucket} (${access}): stranger ${stranger.status}, with a link ${withLink.status}, stranger's upload ${upload.status}, stranger's list ${list.status}`,
        );
      } finally {
        await client.fetch(url, { method: 'DELETE' });
      }
    }),
  );
}

async function checkSignUp() {
  const auth = need(owner, 'AUTH_URL', ownerFile);
  const reply = await fetch(`${auth}/sign-up/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: need(owner, 'SITE_URL', ownerFile) },
    body: JSON.stringify({
      name: 'Check',
      email: `check-${Date.now()}@example.com`,
      password: randomBytes(16).toString('hex'),
    }),
  });
  const { code = '', message = '' } = await reply.json().catch(() => ({}));
  say(
    /SIGN_?UP/i.test(code) && !reply.ok,
    `nobody can sign up (${reply.status} ${code || message})`,
  );
}

if (command === 'check') {
  await Promise.all([
    connected(need(app, 'DATABASE_URL', appFile), checkDatabase),
    checkBuckets(),
    checkSignUp(),
  ]);
  if (wrong) process.exitCode = 1;
} else {
  if (['load', 'pictures', 'resume'].includes(command) && !contentFile)
    throw new Error('Name the content file');
  const work = {
    migrate,
    'app-password': appPassword,
    pictures: addPictures,
    resume: addResume,
    load: async (db) => load(db, (await import(pathToFileURL(resolve(contentFile)))).default),
  }[command];
  await connected(need(owner, 'DATABASE_OWNER_URL', ownerFile), work);
}
