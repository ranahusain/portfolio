import { json, Router } from 'express';
import { backups } from './backups';
import { content } from './content';
import { openDoors, ownSite } from './door';
import { files } from './files';
import { messageTools } from './inbox';
import { later } from './later';
import { links } from './links';
import { numbers } from './numbers';
import { publishing } from './publish';
import { resumes } from './resumes';
import { failed, Refused, type Tools } from './tools';

export type { Tools } from './tools';

/** Everything under /api/admin. The order matters: what comes after the doors needs a session. */
export function admin(tools: Tools) {
  const router = Router();
  router.use((req, _res, next) => {
    if (!ownSite(req, tools.address)) throw new Refused(403, 'other_site');
    next();
  });
  const small = json({ limit: '200kb' });
  // Saving can be larger, and reads its own request.
  router.use((req, res, next) => (req.path === '/save' ? next() : small(req, res, next)));
  openDoors(router, tools);
  content(router, tools);
  files(router, tools);
  links(router, tools);
  resumes(router, tools);
  messageTools(router, tools);
  backups(router, tools);
  numbers(router, tools);
  publishing(router, tools);
  later(router, tools);
  router.use(failed);
  return router;
}
