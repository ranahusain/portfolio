// Puts new code online: npm run deploy:test or npm run deploy:live, which build it first.
// The published pages are made again for the new code before it starts. The old code keeps its own
// pages, so there is no moment when a page asks for files that are gone.
import { builtWithProgram, prepare, prepareLater, store, tidy, wrangler } from './pages.mjs';

const name = process.argv[2];
if (!['test', 'live'].includes(name))
  throw new Error('Use: node scripts/deploy.mjs <test or live>');
const kv = store(name);
const build = await builtWithProgram();
const content = kv.read('content');
if (content) {
  const { online, switchOn } = prepare(kv, name, content, build);
  switchOn();
  // What waits for its moment needs pages for the new code too.
  for (const key of kv.keys('later/')) prepareLater(kv, name, key, build);
  console.log(`${online.paths.length} pages are ready for the new code.`);
} else {
  console.log('Nothing is published yet.');
}
console.log(
  wrangler(
    'deploy',
    '--config',
    'apps/api/wrangler.jsonc',
    '--env',
    name,
    '--var',
    `CODE:${build.code}`,
  ),
);
kv.write('code', build.code);
tidy(kv, build.code);
// See builtWithProgram.
process.exit();
