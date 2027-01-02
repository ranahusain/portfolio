import type { Site } from '@portfolio/content';
import express from 'express';
import { admin, type Tools } from './admin';
import { messages } from './messages';
import { open } from './open';
import { seen } from './seen';

export type AppInfo = {
  version: 'local' | 'test' | 'live';
  /** The mark of the code that is running. */
  code: string;
  /** The draft of the whole website. Only on your own computer. */
  site?: () => Promise<Site>;
  /** The draft behind a private link, or null when the link is off. */
  preview?: (code: string) => Promise<Site | null>;
  /** Without these there is no admin. */
  tools?: Tools;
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
    res.json({ ok: true, version: info.version, code: info.code });
  });

  const { site, preview, tools } = info;
  if (tools) {
    app.use('/api/admin', admin(tools));
    app.use('/api/messages', messages(tools));
    app.use('/api/seen', seen(tools));
    app.use('/api/open', open(tools));
  }

  if (preview) {
    app.get('/api/preview/:code', async (req, res) => {
      const found = await preview(req.params.code).catch((error) => {
        console.error('The preview could not be read', error);
        return undefined;
      });
      if (found === undefined) return void res.status(503).json({ error: 'Not ready' });
      if (!found) return void res.status(404).json({ error: 'Closed' });
      res.json(found);
    });
  }

  // The website on your own computer reads the saved content here.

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
