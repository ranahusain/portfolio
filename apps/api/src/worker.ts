import { httpServerHandler } from 'cloudflare:node';
import { env } from 'cloudflare:workers';
import { createApp } from './app';

const PORT = 3000;
createApp({ version: env.APP_VERSION }).listen(PORT);
const api = httpServerHandler({ port: PORT });

const plain = { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' };

/** Files in dist/ are served before this runs. Only the API and unknown addresses get here. */
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      if (!api.fetch) throw new Error('The API handler is missing.');
      return api.fetch(request, env, ctx);
    }

    // The admin is one app. Its own addresses all open the same page.
    if (
      url.pathname.startsWith('/admin/') &&
      request.headers.get('Accept')?.includes('text/html')
    ) {
      return env.ASSETS.fetch(new Request(new URL('/admin/', url), request));
    }

    return new Response('Page not found', { status: 404, headers: plain });
  },
} satisfies ExportedHandler<Env>;
