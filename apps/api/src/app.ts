import type { Site } from '@portfolio/content';
import express from 'express';

export type AppInfo = {
  version: 'local' | 'test' | 'live';
  /** Reads the whole website from the database. Not given to the live version. */
  site?: () => Promise<Site>;
};

/** The Express app. It gets its settings from outside, so tests can run it in plain Node. */
export function createApp(info: AppInfo) {
  const app = express();
  app.disable('x-powered-by');

  app.use('/api', (_req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, version: info.version });
  });

  // Until pages are published as ready HTML, the test version reads its unpublished content here.
  const { site } = info;
  if (site) {
    app.get('/api/site', async (_req, res) => {
      try {
        res.json(await site());
      } catch (error) {
        console.error('The website could not be read', error);
        res.status(503).json({ error: 'Not ready' });
      }
    });
  }

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  return app;
}
