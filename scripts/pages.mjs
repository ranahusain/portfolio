// Makes the ready pages and puts them in KV. Used by publish.mjs and deploy.mjs. The admin does the
// same through the API.
//   content              what is published now, so new code can make the pages again without the database
//   page/<code>/<build>  the pages. Nobody sees them until the next key says so
//   online/<code>        which build visitors get. A Worker only reads the key of its own code
//   later/<build>/<id>   what goes live later, as in "content"
//   ready/<code>/<id>    about its pages. The timer needs it for the switch
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = new URL('../', import.meta.url);
const file = (path) => new URL(path, root);
const config = 'apps/api/wrangler.jsonc';

export function wrangler(...args) {
  return execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', ...args], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
    maxBuffer: 64 * 1024 * 1024,
  });
}

/** The pages store of one version. Every call goes to Cloudflare, not to this computer. */
export function store(name) {
  const at = ['--binding', 'PAGES', '--env', name, '--remote', '--config', config];
  // Long values travel in a file: a command line has a length limit.
  const withFile = (value, work) => {
    const folder = mkdtempSync(join(tmpdir(), 'pages-'));
    try {
      const path = join(folder, 'value.json');
      writeFileSync(path, JSON.stringify(value));
      return work(path);
    } finally {
      rmSync(folder, { recursive: true });
    }
  };
  const keys = (prefix) =>
    JSON.parse(wrangler('kv', 'key', 'list', '--prefix', prefix, ...at)).map((k) => k.name);
  return {
    keys,
    read: (key) =>
      keys(key).includes(key)
        ? JSON.parse(wrangler('kv', 'key', 'get', key, '--text', ...at))
        : null,
    write: (key, value) =>
      withFile(value, (path) => wrangler('kv', 'key', 'put', key, '--path', path, ...at)),
    writeAll: (entries) =>
      withFile(
        Object.entries(entries).map(([key, value]) => ({ key, value })),
        (path) => wrangler('kv', 'bulk', 'put', path, ...at),
      ),
    removeAll: (list) =>
      list.length &&
      withFile(list, (path) => wrangler('kv', 'bulk', 'delete', path, '--force', ...at)),
  };
}

/** What "npm run build" made. */
export async function built() {
  const assets = readdirSync(file('dist/assets')).sort();
  const program = readFileSync(file('dist-pages/publish.js'), 'utf8');
  const html = readFileSync(file('dist/index.html'), 'utf8');
  // The two fonts that every page starts with. The others load when they are needed.
  const fonts = assets
    .filter((a) => /^(hedvig-letters-serif-latin-400|instrument-sans-latin-wght)-normal-/.test(a))
    .map((a) => `<link rel="preload" href="/assets/${a}" as="font" type="font/woff2" crossorigin>`);
  const loads = html.match(
    /<script type="module".*?<\/script>|<link rel="(stylesheet|modulepreload)".*?>/g,
  );
  if (fonts.length !== 2 || !loads) throw new Error('The build looks different than expected.');
  return {
    tags: [...fonts, ...loads].join('\n'),
    // Names of built files change with what is in them, so they say which code this is.
    code: createHash('sha256').update(assets.join()).update(program).digest('hex').slice(0, 12),
  };
}
/**
 * The build, with the program that makes the pages. Its React part keeps a port open, so a script
 * that uses this has to end with process.exit().
 */
export async function builtWithProgram() {
  return { ...(await built()), program: await import(file('dist-pages/publish.js')) };
}

function make(name, content, { tags, program }) {
  const settings = JSON.parse(readFileSync(file(config), 'utf8').replace(/^\s*\/\/.*$/gm, '')).env[
    name
  ].vars;
  return program.makePages(content, {
    address: settings.SITE_URL,
    tags,
    check: settings.TURNSTILE_KEY,
  });
}
const upload = (kv, code, build, pages) =>
  kv.writeAll(
    Object.fromEntries(
      Object.entries(pages).map(([path, html]) => [`page/${code}/${build}/${path}`, html]),
    ),
  );

/** Makes every page from published content, and uploads them. Visitors see nothing new yet. */
export function prepare(kv, name, content, made) {
  const { pages, online: about } = make(name, content, made);
  const build = Date.now().toString(36);
  upload(kv, made.code, build, pages);
  const online = { build, ...about, redirects: content.redirects };
  return { online, switchOn: () => kv.write(`online/${made.code}`, online) };
}

/** The same for a version that goes live later. Its key is later/<build>/<version>. */
export function prepareLater(kv, name, key, made) {
  const [, build, version] = key.split('/');
  const content = kv.read(key);
  const { pages, online } = make(name, content, made);
  upload(kv, made.code, build, pages);
  kv.write(`ready/${made.code}/${version}`, { ...online, cards: content.cards });
}

/** Keeps the newest builds, so an older Worker still works for a while. */
export function tidy(kv, code) {
  const pages = kv.keys('page/');
  const builds = new Map(pages.map((key) => key.split('/')).map(([, c, b]) => [b, c]));
  const waiting = kv.keys('later/').map((key) => key.split('/')[1]);
  const live = kv.read(`online/${code}`)?.build;
  const kept = [...new Set([...[...builds.keys()].sort().slice(-5), ...waiting, live])];
  const codes = new Set([code, ...kept.map((b) => builds.get(b))]);
  kv.removeAll([
    ...pages.filter((key) => !kept.includes(key.split('/')[2])),
    ...kv.keys('online/').filter((key) => !codes.has(key.split('/')[1])),
  ]);
}
