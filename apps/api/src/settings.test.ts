import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

// One storage key works for both versions. So only the addresses keep test files out of the live one.
test('only the live version has the live addresses', () => {
  const text = readFileSync(
    fileURLToPath(new URL('../wrangler.jsonc', import.meta.url).href),
    'utf8',
  );
  const { env, vars = {} } = JSON.parse(
    text.replace(/^\s*\/\/.*$/gm, '').replace(/,(\s*[}\]])/g, '$1'),
  );
  const live = /br-holy-star-bhnlcdim|ep-.*live/;
  expect(env.live.vars.STORAGE_URL).toMatch(live);
  expect(JSON.stringify([vars, env.test])).not.toMatch(live);
});
