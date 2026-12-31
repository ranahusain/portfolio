import express from 'express';

export type AppInfo = { version: 'local' | 'test' | 'live' };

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

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  return app;
}
