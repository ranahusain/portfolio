import request from 'supertest';
import { expect, test } from 'vitest';
import { createApp } from './app';

const app = createApp({ version: 'local', code: 'abc' });

test('health says the API is running', async () => {
  const res = await request(app).get('/api/health').expect(200);
  expect(res.body).toEqual({ ok: true, version: 'local', code: 'abc' });
  expect(res.headers['cache-control']).toBe('no-store');
  expect(res.headers['x-powered-by']).toBeUndefined();
});

test('an unknown API address gives a 404 in JSON', async () => {
  const res = await request(app).get('/api/nothing').expect(404);
  expect(res.body).toEqual({ error: 'Not found' });
});
