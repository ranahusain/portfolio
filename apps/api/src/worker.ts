import { httpServerHandler } from 'cloudflare:node';
import { env } from 'cloudflare:workers';
import { createApp } from './app';
import { publicPage, safety, soon } from './pages';
import { readSite } from './site';

const PORT = 3000;
createApp({
  version: env.APP_VERSION,
  code: env.CODE,
  ...(env.APP_VERSION !== 'live' && {
    site: () => readSite((env as { DATABASE_URL?: string }).DATABASE_URL),
  }),
}).listen(PORT);
const api = httpServerHandler({ port: PORT });

const plain = { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' };
const notFound = () => new Response('Page not found', { status: 404, headers: plain });

/** Photos come from the public bucket, through our own address, and stay at Cloudflare. */
async function photo(path: string, storage: string) {
  if (!storage || !/^[a-z0-9][a-z0-9/-]*\.(webp|jpg|png|svg)$/.test(path)) return notFound();
  const found = await fetch(`${storage}/media/${path}`, {
    cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 31536000, '400-599': 0 } },
  });
  if (!found.ok) return notFound();
  // A changed photo gets a new name, so this one can be kept forever.
  return new Response(found.body, {
    headers: {
      'Content-Type': found.headers.get('Content-Type') ?? 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/** The main resume, from the same bucket. Its name for the visitor is the last part of the address. */
async function resume(path: string, storage: string) {
  if (!storage || !/^\/resume\/[a-f0-9]{10}\/[a-z0-9-]+\.pdf$/.test(path)) return notFound();
  const found = await fetch(`${storage}/media${path}`);
  if (!found.ok) return notFound();
  return new Response(found.body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'attachment',
      // Short, because a resume that was replaced should disappear soon.
      'Cache-Control': 'public, max-age=300',
      'X-Robots-Tag': 'noindex',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/** Files in dist/ are served before this runs, except for the homepage. Everything else gets here. */
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      if (!api.fetch) throw new Error('The API handler is missing.');
      return api.fetch(request, env, ctx);
    }
    if (pathname.startsWith('/photos/')) return photo(pathname.slice(8), env.STORAGE_URL);
    if (pathname.startsWith('/resume/')) return resume(pathname, env.STORAGE_URL);

    const live = env.APP_VERSION === 'live';
    // The admin is one app. Its own addresses all open the same page. The live version has none yet.
    if (pathname.startsWith('/admin/') && !live) {
      if (!request.headers.get('Accept')?.includes('text/html')) return notFound();
      return env.ASSETS.fetch(new Request(new URL('/admin/', url), request));
    }
    const page = await publicPage(request, {
      store: env.PAGES,
      code: env.CODE,
      address: env.SITE_URL,
      live,
    });
    if (page) return page;
    if (live) return soon(live);

    // Nothing is published on your own computer. The browser draws the saved content instead.
    if (/\.[a-z0-9]+$/i.test(pathname)) return notFound();
    const shell = await env.ASSETS.fetch(new Request(new URL('/', url), request));
    return new Response(shell.body, {
      status: shell.status,
      headers: { ...safety(live), 'Content-Type': 'text/html; charset=utf-8' },
    });
  },
} satisfies ExportedHandler<Env>;
