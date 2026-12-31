# Database

- `migrations/` holds the tables, the database functions and the rights of the app role. They run in order, once. Never change a file that already ran online: add a new one.
- A new table needs its own `grant ... to portfolio_app`, or the website can't use it.
- `buckets.json` lists the storage buckets and who can read them. They are made in Neon.
- `database.test.ts` runs the migrations in a database inside the test, with the same Postgres version as Neon. No keys needed.

| Command                              | What it does                                                                                       |
| ------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `npm run db -- migrate test`         | Runs the new migrations                                                                            |
| `npm run db -- app-password test`    | Gives the app role a new password and saves it in `apps/api/.dev.vars.test`                        |
| `npm run db -- load test <file>`     | Checks a content file and puts it in the database. Items edited since the last load are left alone |
| `npm run db -- pictures test <file>` | Puts pictures in the media bucket, in the sizes the website needs                                  |
| `npm run db -- check test`           | Tries what must work and what must be refused                                                      |

Keys stay on this computer. `db/.env.test` has the owner key, only for these commands. The website gets the app role's key, which can't change tables or read the sign-in data.
