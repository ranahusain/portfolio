import { neon } from '@neondatabase/serverless';
import { buildSite, type MediaRow, type Row, type Site } from '@portfolio/content';

/** The website as it is saved now, with everything private left out. */
export async function readSite(databaseUrl: string | undefined): Promise<Site> {
  if (!databaseUrl) throw new Error('DATABASE_URL is missing.');
  const sql = neon(databaseUrl);
  const [items, media, resumes] = await sql.transaction(
    [
      sql`select id, kind, parent_id, slug, position, hidden, draft as data
          from items where deleted_at is null`,
      sql`select id, description, width, height, focus_x, focus_y, path, sizes
          from media where deleted_at is null and state = 'ready' and mime like 'image/%'`,
      sql`select path from resumes where is_main and deleted_at is null`,
    ],
    { readOnly: true },
  );
  const main = resumes?.[0] as { path: string } | undefined;
  return buildSite(items as Row[], media as MediaRow[], {
    photos: '/photos/',
    resume: main ? `/${main.path}` : null,
  });
}
