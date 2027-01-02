import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { type Online, publicPage } from './pages';

const address = 'https://example.com';
const online: Online = {
  build: 'b1',
  closed: false,
  searchable: true,
  paths: ['/', '/projects', '/projects/seed-library'],
  listed: ['/', '/projects'],
  redirects: { '/work': '/projects', '/seeds.html': '/projects/seed-library' },
};
const ask = async (path: string, more: Partial<Online> = {}, live = true, init?: RequestInit) => {
  const saved: Record<string, unknown> = {
    'online/c1': { ...online, ...more },
    'page/c1/b1//': 'home',
    'page/c1/b1//projects': 'projects',
    'page/c1/b1/404': 'other',
  };
  const store = { get: async (key: string) => (saved[key] ?? null) as never };
  const settings = { store, code: 'c1', address, live };
  const res = await publicPage(new Request(address + path, init), settings);
  if (!res) throw new Error('Nothing is published.');
  return res;
};

test('a published page comes as ready HTML, with safety headers', async () => {
  const res = await ask('/');
  expect([res.status, await res.text()]).toEqual([200, 'home']);
  expect(res.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
  expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
  expect(res.headers.get('X-Robots-Tag')).toBeNull();
  const again = await ask('/', {}, true, { headers: { 'If-None-Match': 'W/"c1-b1"' } });
  expect(again.status).toBe(304);
});

test('other addresses give the page for them, and missing files a short answer', async () => {
  const res = await ask('/nothing');
  expect([res.status, await res.text()]).toEqual([404, 'other']);
  expect(await (await ask('/nothing.js')).text()).toBe('Page not found');
  expect((await ask('/constructor')).status).toBe(404);
});

test('old addresses lead to the new ones, and a page has one address', async () => {
  const to = async (path: string) => {
    const res = await ask(path);
    return [res.status, res.headers.get('Location')];
  };
  expect(await to('/work')).toEqual([301, '/projects']);
  expect(await to('/work/')).toEqual([301, '/projects']);
  expect(await to('/seeds.html')).toEqual([301, '/projects/seed-library']);
  expect(await to('/projects/?from=mail')).toEqual([301, '/projects?from=mail']);
  expect(await to('//evil.example/')).toEqual([404, null]);
});

test('a closed site says so everywhere, and search engines should come back later', async () => {
  for (const path of ['/', '/projects', '/work']) {
    const res = await ask(path, { closed: true, paths: [] });
    expect([res.status, await res.text()], path).toEqual([503, 'other']);
    expect(res.headers.get('Retry-After')).toBe('3600');
  }
});

test('only the live site is for search engines', async () => {
  const map = await (await ask('/sitemap.xml')).text();
  expect(map.match(/<loc>/g)).toHaveLength(2);
  expect(await (await ask('/robots.txt')).text()).toContain(`Sitemap: ${address}/sitemap.xml`);
  expect((await ask('/sitemap.xml', {}, false)).status).toBe(404);
  expect((await ask('/', {}, false)).headers.get('X-Robots-Tag')).toBe('noindex');
  expect((await ask('/sitemap.xml', { searchable: false })).status).toBe(404);
});

test('code without its own pages gets nothing', async () => {
  const store = { get: async () => null as never };
  const settings = { store, code: 'c2', address, live: true };
  expect(await publicPage(new Request(address), settings)).toBeNull();
});

test('a private site shows only the password page, until the browser has the key', async () => {
  const key = 'the key';
  const hash = createHash('sha256').update(key).digest('hex');
  const look = (path: string, cookie = '', lock = hash) => {
    const saved: Record<string, unknown> = {
      'online/c1': { ...online, locked: true, searchable: false },
      'page/c1/b1//': 'home',
      'page/c1/b1/lock': 'password page',
      'page/c1/b1/404': 'other',
      lock,
    };
    const store = { get: async (k: string) => (saved[k] ?? null) as never };
    const headers = { Cookie: cookie, 'If-None-Match': '"c1-b0"' };
    return publicPage(new Request(address + path, { headers }), {
      store,
      code: 'c1',
      address,
      live: true,
    });
  };
  for (const path of ['/', '/projects', '/work', '/nothing', '/index.html', '/sitemap.xml/']) {
    const res = await look(path, 'a=b; __Host-site=wrong');
    expect(await res?.text(), path).toBe('password page');
    expect(res?.headers.get('Cache-Control')).toBe('no-store');
    expect(res?.headers.get('ETag')).toBeNull();
  }
  expect((await look('/sitemap.xml'))?.status).toBe(404);
  const open = await look('/', 'a=b; __Host-site=the key');
  expect(await open?.text()).toBe('home');
  expect(open?.headers.get('Cache-Control')).toBe('private, no-cache');
  expect(open?.headers.get('X-Robots-Tag')).toBe('noindex');
  // After a new password.
  expect(await (await look('/', '__Host-site=the key', 'other'))?.text()).toBe('password page');
});
