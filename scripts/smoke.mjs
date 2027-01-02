// Checks a running site. With an address it checks that one: npm run smoke -- https://example.com
// Without one, it starts the Worker on this computer first.
import { unstable_startWorker } from 'wrangler';

const given = process.argv[2];
const worker = given
  ? null
  : await unstable_startWorker({
      config: 'apps/api/wrangler.jsonc',
      dev: { server: { port: 0 }, inspector: false, watch: false },
    });
const base = given ?? (await worker.url).href;

// An address can fail for a moment, mostly right after new code went online.
async function get(path) {
  for (let tries = given ? 8 : 1; ; tries--) {
    try {
      return await fetch(new URL(path, base), {
        headers: { Accept: 'text/html' },
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
      });
    } catch (error) {
      if (tries <= 1) throw error;
      await new Promise((done) => setTimeout(done, 1500));
    }
  }
}

const health = await (await get('/api/health')).json();
const live = health.version === 'live';
const ready = '<div id="root"><';
const home = await (await get('/')).text();
const checks = [
  // Opening it is not counted as a download.
  home.includes('href="/resume/')
    ? ['/resume/resume.pdf?open', 200, '%PDF-']
    : ['/resume/resume.pdf?open', 404, 'Page not found'],
  ['/api/health', 200, '"ok":true'],
  ['/api/nothing', 404, 'Not found'],
  ['/no-such-file.js', 404, 'Page not found'],
  ['/photos/no-such-photo.webp', 404, 'Page not found'],
  ['/icon.svg', 200, '<svg'],
  ['/admin/any/screen', 200, 'Portfolio admin'],
  // The draft is only for you. This computer and GitHub have no key for it.
  ['/api/site', given ? 404 : 503, given ? 'Not found' : 'Not ready'],
  ['/api/admin/content', given ? 401 : 404, given ? 'signed_out' : 'Not found'],
  ['/api/preview/no-such-preview-link', 404, given ? 'Closed' : 'Not found'],
  // Online, the pages are published. Here they are drawn in the browser.
  ['/', 200, given ? ready : 'Hussain Ashraf'],
  ...(given
    ? [
        ['/projects', 200, ready],
        ['/projects/', 301, ''],
        ['/no-such-page', 404, ready],
        ['/r/no-such-private-link-here', 404, ready],
        ['/robots.txt', 200, live ? 'Sitemap' : 'User-agent'],
        ['/sitemap.xml', live ? 200 : 404, live ? '<loc>' : 'Page not found'],
      ]
    : []),
];

let failed = 0;
for (const [path, status, text] of checks) {
  const res = await get(path);
  const ok = res.status === status && (await res.text()).includes(text);
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${path} ${res.status}`);
}

// The files that the homepage asks for.
const page = await (await get('/')).text();
for (const [, path] of page.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
  const { status } = await get(path);
  if (status !== 200) failed++;
  console.log(`${status === 200 ? 'ok  ' : 'FAIL'} ${path} ${status}`);
}

await worker?.dispose();
process.exit(failed ? 1 : 0);
