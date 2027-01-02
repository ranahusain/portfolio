/** Serves the published pages. They are ready HTML in KV, so the database is not needed. */

/** What is online, for one version of the code. Writing this is the switch that publishes. */
export type Online = {
  build: string;
  /** Closed means every address shows the same page, such as "Back soon". */
  closed: boolean;
  /** Private: only a browser that has the key of the password gets the pages. */
  locked?: boolean;
  searchable: boolean;
  paths: string[];
  listed: string[];
  /** Old addresses, and where they lead now. */
  redirects: Record<string, string>;
};

export type Store = {
  get(key: string, options: { type: 'json'; cacheTtl: number }): Promise<unknown>;
  get(key: string, options: { type: 'text'; cacheTtl: number }): Promise<string | null>;
};

type Settings = {
  store: Store;
  /** The mark of this version of the code. Pages made for other code would ask for files that are gone. */
  code: string;
  /** Where the site is, such as "https://example.com". */
  address: string;
  /** Only the live site may be found in search engines. */
  live: boolean;
};

const policy = [
  "default-src 'self'",
  // Cloudflare Turnstile, the spam check of the contact form.
  "script-src 'self' https://challenges.cloudflare.com",
  "img-src 'self' data:",
  // React writes sizes and colours in style attributes.
  "style-src 'self' 'unsafe-inline'",
  'frame-src https://challenges.cloudflare.com https://www.youtube-nocookie.com https://player.vimeo.com',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

export const safety = (live: boolean) => ({
  'Content-Security-Policy': policy,
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  ...(!live && { 'X-Robots-Tag': 'noindex' }),
});

const text = (body: string, type: string, headers: Record<string, string>, status = 200) =>
  new Response(body, {
    status,
    headers: { ...headers, 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-cache' },
  });

/** The cookie that a browser gets for the right password. */
export const siteCookie = '__Host-site';
export const keyIn = (cookies: string | null | undefined) =>
  cookies
    ?.split('; ')
    .find((c) => c.startsWith(`${siteCookie}=`))
    ?.slice(siteCookie.length + 1) ?? '';

/** KV only holds a hash of the key. A new password changes it, and then every browser asks again. */
async function hasKey(request: Request, store: Store) {
  const key = keyIn(request.headers.get('Cookie'));
  if (!key) return false;
  const lock = await store.get('lock', { type: 'text', cacheTtl: 60 });
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key));
  return lock === [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The answer for a public address, or null when nothing is published for this code. */
export async function publicPage(request: Request, settings: Settings): Promise<Response | null> {
  const { store, code, address, live } = settings;
  const { pathname, search } = new URL(request.url);
  const online = (await store.get(`online/${code}`, {
    type: 'json',
    cacheTtl: 60,
  })) as Online | null;
  if (!online) return null;
  const headers = safety(live);

  const open = live && online.searchable && !online.closed;
  if (pathname === '/robots.txt') {
    // Pages that should stay out say so themselves, so search engines must be able to read them.
    const map = open ? `\nSitemap: ${address}/sitemap.xml\n` : '';
    return text(`User-agent: *\nDisallow: /api/\n${map}`, 'text/plain', headers);
  }
  if (pathname === '/sitemap.xml' && open) {
    const urls = online.listed.map((path) => `<url><loc>${address}${path}</loc></url>`).join('\n');
    return text(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      'application/xml',
      headers,
    );
  }

  const go = (to: string) =>
    new Response(null, {
      status: 301,
      headers: { ...headers, Location: to, 'Cache-Control': 'public, max-age=3600' },
    });
  if (online.locked && !(await hasKey(request, store))) {
    if (/\.[a-z0-9]+$/i.test(pathname) && pathname !== '/index.html') {
      return text('Page not found', 'text/plain', headers, 404);
    }
    const html = await store.get(`page/${code}/${online.build}/lock`, {
      type: 'text',
      cacheTtl: 86400,
    });
    if (html === null) return soon(live);
    const page = text(html, 'text/html', { ...headers, 'X-Robots-Tag': 'noindex' });
    page.headers.set('Cache-Control', 'no-store');
    return page;
  }
  const path = pathname === '/index.html' ? '/' : pathname.replace(/(?<=.)\/+$/, '');
  const exists = !online.closed && online.paths.includes(path);
  if (!online.closed && !exists) {
    const to = Object.hasOwn(online.redirects, path) ? online.redirects[path] : undefined;
    if (to) return go(to);
    // A missing picture or script needs no whole page.
    if (/\.[a-z0-9]+$/i.test(path)) return text('Page not found', 'text/plain', headers, 404);
  }
  // One address for each page. "//name" would lead to another website, so it is never passed on.
  if (exists && path !== pathname && !path.startsWith('//')) return go(path + search);

  const tag = `"${code}-${online.build}"`;
  if (exists && request.headers.get('If-None-Match')?.includes(tag)) {
    return new Response(null, { status: 304, headers: { ...headers, ETag: tag } });
  }
  const html = await store.get(`page/${code}/${online.build}/${exists ? path : '404'}`, {
    type: 'text',
    cacheTtl: 86400,
  });
  if (html === null) return soon(live);
  const status = online.closed ? 503 : exists ? 200 : 404;
  const page = text(html, 'text/html', headers, status);
  if (exists) page.headers.set('ETag', tag);
  if (online.locked) {
    page.headers.set('Cache-Control', 'private, no-cache');
    page.headers.set('X-Robots-Tag', 'noindex');
  }
  if (online.closed) page.headers.set('Retry-After', '3600');
  return page;
}

/** Before the first time something is published. */
export const soon = (live: boolean) => {
  const page = text(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Back soon</title><body style="font:18px/1.6 system-ui;margin:20vh auto;padding:0 20px;max-width:32em;color:#17251D;background:#FBFAF6"><h1>Back soon</h1><p>This website is not ready yet. Please try again in a few minutes.</p>',
    'text/html',
    safety(live),
    503,
  );
  page.headers.set('Retry-After', '300');
  return page;
};
