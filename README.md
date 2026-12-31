# portfolio

The website of Hussain Ashraf, with its own admin area.

React and TypeScript in the browser, Express on Cloudflare Workers, Neon for the database and files.

## Run it

Needs Node 24.

| Command             | What it does                                                      |
| ------------------- | ----------------------------------------------------------------- |
| `npm ci`            | Installs everything                                               |
| `npm run dev`       | Builds the pages and runs the whole site on http://localhost:8787 |
| `npm run dev:test`  | The whole website with the test content. Needs the local key file |
| `npm run dev:site`  | Website only, reloads as you type                                 |
| `npm run dev:admin` | Admin only, reloads as you type                                   |
| `npm run check`     | Every check that GitHub runs                                      |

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

All screens are built. For now they are a trial: changes stay in the browser and nothing is sent or published. `/admin/all-screens` lists every screen.

## Versions

A push to `main` runs the checks and updates the test version. The live version is updated by hand, from the Actions tab.
