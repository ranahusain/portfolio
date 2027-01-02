# portfolio

The website of Hussain Ashraf, with its own admin area.

React and TypeScript in the browser, Express on Cloudflare Workers, Neon for the database and files.

## Run it

Needs Node 24.

| Command                   | What it does                                                      |
| ------------------------- | ----------------------------------------------------------------- |
| `npm ci`                  | Installs everything                                               |
| `npm run dev`             | Builds the pages and runs the whole site on http://localhost:8787 |
| `npm run dev:test`        | The whole website with the test content. Needs the local key file |
| `npm run dev:site`        | Website only, reloads as you type                                 |
| `npm run dev:admin`       | Admin only, reloads as you type                                   |
| `npm run check`           | Every check that GitHub runs                                      |
| `npm run publish -- test` | Puts the saved content on the website. Needs the local key file   |

## Folders

| Folder              | What is in it                                         |
| ------------------- | ----------------------------------------------------- |
| `apps/site`         | The public website                                    |
| `apps/admin`        | The admin area                                        |
| `apps/api`          | The Express API and the Worker that serves everything |
| `packages/content`  | What each kind of content looks like                  |
| `packages/site-ui`  | Website components                                    |
| `packages/admin-ui` | Admin components                                      |
| `db`                | Database migrations                                   |
| `scripts`           | Small tools                                           |

## Admin

At `/admin/`. One account signs in with a username and password. Neon Auth keeps the password.

- Typing saves a draft in the database. Without internet it waits in the browser and is sent later. If two devices change the same field, the admin asks which one to keep.
- Publishing takes a snapshot, and the browser makes the pages and uploads them. The website switches to them only when every page has arrived.
- Photos are made smaller in the browser, which also removes where they were taken. The browser then sends them straight to the storage, with links that work for 10 minutes and only for that exact type and size.
- History keeps every published version, and can bring one back.
- A private link (`/p/...`) shows the draft for 7 days. It can be turned off.

Backups are made every night (`apps/api/src/admin/backups.ts`). Visitors are counted without cookies, as totals only (`apps/api/src/seen.ts`). One timer runs every 5 minutes (`apps/api/src/admin/timer.ts`): it puts planned changes online (`later.ts`), makes the nightly backup and checks links. It reads the KV key `next` first, so the database can sleep. While the site is private, `pages.ts` shows only the password page, and `open.ts` looks at the password. `/admin/all-screens` lists every screen and `/admin/parts` every part.

## Versions

A push to `main` runs the checks and updates the test version. The live version is updated by hand, from the Actions tab.

## Publishing

Visitors get ready HTML from Cloudflare KV, made by the same React components as everywhere else. The database is only needed to publish.

1. `npm run publish -- <test or live>` takes a snapshot of the content, makes every page and uploads them. Then one key switches the website to the new pages.
2. Pages belong to the code they were made for. New code makes its own pages from the last published content before it goes online, so `npm run deploy:test` never leaves a page that asks for old files.

The parts: `packages/site-ui/src/publish.tsx` makes the pages, `apps/api/src/pages.ts` serves them, and `scripts/pages.mjs` uploads them.
