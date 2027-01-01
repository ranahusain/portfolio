// The whole website on this computer, with the content of the test version: npm run dev:test
import { spawn } from 'node:child_process';
import { built } from './pages.mjs';

const port = process.env.PORT ?? '8787';
const { code } = await built();
const vars = {
  APP_VERSION: 'local',
  SITE_URL: `http://localhost:${port}`,
  CODE: code,
  ...(process.env.AUTH_URL && { AUTH_URL: process.env.AUTH_URL }),
};
const given = Object.entries(vars).flatMap(([key, value]) => ['--var', `${key}:${value}`]);
const at = ['dev', '--config', 'apps/api/wrangler.jsonc', '--env', 'test', '--port', port];
spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', ...at, ...given], {
  cwd: new URL('../', import.meta.url),
  stdio: 'inherit',
}).on('exit', (code) => process.exit(code ?? 0));
