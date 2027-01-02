import { httpServerHandler } from 'cloudflare:node';
import { env, waitUntil } from 'cloudflare:workers';
import { neon } from '@neondatabase/serverless';
import { tick } from './admin/timer';
import type { AuthAnswer, Tools } from './admin/tools';
import { createApp } from './app';
import { publicPage, safety, soon } from './pages';
import { resumeFor } from './resume';
import { isHuman, sendMail } from './services';
import { readSite } from './site';
import { neonStorage } from './storage';

const PORT = 3000;
// Secrets. They are not in wrangler.jsonc, so the types don't know them.
const {
  DATABASE_URL: database,
  AWS_ACCESS_KEY_ID: storageId,
  AWS_SECRET_ACCESS_KEY: storageKey,
  TURNSTILE_SECRET: turnstile,
  RESEND_API_KEY: resend,
  ALERT_EMAIL: alertEmail,
} = env as unknown as Record<string, string | undefined>;

async function askAuth(path: string, body: object, cookie = ''): Promise<AuthAnswer> {
  const answer = await fetch(`${env.AUTH_URL}/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: env.SITE_URL,
      ...(cookie && { Cookie: cookie }),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const said = (await answer.json().catch(() => ({}))) as {
    code?: string;
    user?: { id?: string };
  };
  return {
    status: answer.status,
    code: said.code ?? '',
    ...(said.user?.id && { userId: said.user.id }),
    cookie: answer.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; '),
  };
}
function makeTools(url: string): Tools {
  const sql = neon(url);
  return {
    db: (text, values = []) => sql.query(text, values),
    auth: askAuth,
    pages: {
      get: (key) => env.PAGES.get(key),
      put: (key, value) => env.PAGES.put(key, value),
      list: async (options) => {
        const found = await env.PAGES.list(options);
        return found.list_complete ? found : { ...found, cursor: found.cursor };
      },
      delete: (key) => env.PAGES.delete(key),
    },
    ...(env.STORAGE_URL &&
      storageId &&
      storageKey && { storage: neonStorage(env.STORAGE_URL, storageId, storageKey) }),
    visit: async (address) => {
      const answer = await fetch(address, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LinkCheck)', Accept: 'text/html,*/*' },
        signal: AbortSignal.timeout(8000),
      });
      await answer.body?.cancel();
      return answer.status;
    },
    ...(turnstile && { human: (answer) => isHuman(answer, turnstile) }),
    ...(resend && { mail: (mail) => sendMail(mail, resend, alertEmail) }),
    check: env.TURNSTILE_KEY,
    address: env.SITE_URL,
    code: env.CODE,
    secret: url,
    later: waitUntil,
  };
}

createApp({
  version: env.APP_VERSION,
  code: env.CODE,
  // Without the key of the database there is no admin.
  ...(database && {
    tools: makeTools(database),
    preview: (code) => readSite(database, env.TURNSTILE_KEY, code),
  }),
  ...(env.APP_VERSION === 'local' && {
    site: async () => {
      const site = await readSite(database, env.TURNSTILE_KEY);
      if (!site) throw new Error('There is no content.');
      return site;
    },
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

/** Files in dist/ are served before this runs, except for the homepage. Everything else gets here. */
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/api' || pathname.startsWith('/api/')) {
      if (!api.fetch) throw new Error('The API handler is missing.');
      // The Node layer cuts this header at its first comma, and then every browser looks like Safari.
      const headers = new Headers(request.headers);
      // Only Cloudflare says from which country a visit comes.
      headers.set('cf-ipcountry', String(request.cf?.country ?? ''));
      headers.set('user-agent', (headers.get('user-agent') ?? '').replaceAll(',', ''));
      return api.fetch(new Request(request, { headers }), env, ctx);
    }
    if (pathname.startsWith('/photos/')) return photo(pathname.slice(8), env.STORAGE_URL);
    if (/^\/share\/[0-9a-f]{16}\.jpg$/.test(pathname)) {
      const picture = await env.PAGES.get(pathname.slice(1), { type: 'stream', cacheTtl: 86400 });
      if (!picture) return notFound();
      return new Response(picture, {
        headers: {
          'Content-Type': 'image/jpeg',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
    if (database && /^\/(resume|r)\//.test(pathname)) {
      const file = await resumeFor(request, makeTools(database)).catch((error) => {
        console.error('The resume could not be read', error);
        return new Response('Please try again in a minute.', { status: 503, headers: plain });
      });
      if (file) return file;
    }
    if (pathname.startsWith('/resume/')) return notFound();

    const live = env.APP_VERSION === 'live';
    // The admin is one app. Its own addresses all open the same page.
    if (pathname.startsWith('/admin/')) {
      if (!request.headers.get('Accept')?.includes('text/html')) return notFound();
      return env.ASSETS.fetch(new Request(new URL('/admin/', url), request));
    }
    // A private preview. The browser draws it, with the draft from the API.
    if (/^\/p\/[\w-]{20,40}(\/|$)/.test(pathname)) {
      const shell = await env.ASSETS.fetch(new Request(new URL('/', url), request));
      return new Response(shell.body, {
        headers: {
          ...safety(false),
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          // The address is the key, so other websites must not see it.
          'Referrer-Policy': 'no-referrer',
        },
      });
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

  /** The timer in wrangler.jsonc. The second time each night is for when the first one failed. */
  /** Every 5 minutes. */
  async scheduled({ scheduledTime }) {
    if (database) await tick(makeTools(database), new Date(scheduledTime));
  },
} satisfies ExportedHandler<Env>;
