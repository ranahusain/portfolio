import { afterEach, expect, test, vi } from 'vitest';
import { neonStorage } from './storage';

afterEach(() => vi.unstubAllGlobals());

// Only Cloudflare's own computers change a HEAD that may be cached, so no local run shows the mistake.
test('looking for a file never goes through the cache', async () => {
  const asked = vi.fn(
    async (_: Request) => new Response(null, { headers: { 'content-length': '7' } }),
  );
  vi.stubGlobal('fetch', asked);
  expect(await neonStorage('https://example.com', 'id', 'key').size('media', 'a.webp')).toBe(7);
  expect(asked.mock.calls[0]?.[0]).toMatchObject({ method: 'HEAD', cache: 'no-store' });
});
