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

const html = { Accept: 'text/html' };
const checks = [
  ['/', html, 200, 'Hussain Ashraf'],
  ['/admin/', html, 200, 'Portfolio admin'],
  ['/admin/any/screen', html, 200, 'Portfolio admin'],
  ['/api/health', {}, 200, '"ok":true'],
  ['/api/nothing', {}, 404, 'Not found'],
  ['/projects/any-name', html, 200, 'Hussain Ashraf'],
  ['/no-such-page', html, 404, 'Hussain Ashraf'],
  ['/no-such-file.js', {}, 404, 'Page not found'],
  ['/photos/no-such-photo.webp', {}, 404, 'Page not found'],
  // The content is only there online: this computer and GitHub have no key for it.
  ['/api/site', {}, given ? 200 : 503, given ? '"pages"' : 'Not ready'],
];

let failed = 0;
for (const [path, headers, status, text] of checks) {
  const res = await fetch(new URL(path, base), { headers, signal: AbortSignal.timeout(15000) });
  const ok = res.status === status && (await res.text()).includes(text);
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${path} ${res.status}`);
}

await worker?.dispose();
process.exit(failed ? 1 : 0);
