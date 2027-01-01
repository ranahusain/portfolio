// Gives the admin the program that makes the pages. Runs after the site and the admin are built.
import { copyFileSync, writeFileSync } from 'node:fs';
import { built } from './pages.mjs';

const { code, tags } = await built();
const folder = new URL('../dist/admin/', import.meta.url);
copyFileSync(
  new URL('../dist-pages/publish.js', import.meta.url),
  new URL(`publish-${code}.js`, folder),
);
writeFileSync(new URL('publish.json', folder), JSON.stringify({ code, tags }));
console.log(`The admin can publish. This code is ${code}.`);
