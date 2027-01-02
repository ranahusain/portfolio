import { neon } from '@neondatabase/serverless';
import { buildSite, type MediaRow, type Row } from '@portfolio/content';

/**
 * The website as it is saved now, with everything private left out. With the code of a private
 * link, it is null when that link is off or too old.
 */
export async function readSite(databaseUrl: string | undefined, check: string, code?: string) {
  if (!databaseUrl) throw new Error('DATABASE_URL is missing.');
  const sql = neon(databaseUrl);
  const [items, media, resumes, links] = await sql.transaction(
    [
      sql`select id, kind, parent_id, slug, position, hidden, draft as data
          from items where deleted_at is null`,
      sql`select id, description, width, height, focus_x, focus_y, path, sizes
          from media where deleted_at is null and state = 'ready' and mime like 'image/%'`,
      sql`select '/resume/' || lower(file_name) as address from resumes where is_main and deleted_at is null`,
      sql`select id from preview_links
          where code = ${code ?? ''} and off_at is null and expires_at > now()`,
    ],
    { readOnly: true },
  );
  if (code !== undefined && !links?.length) return null;
  const main = resumes?.[0] as { address: string } | undefined;
  return buildSite(items as Row[], media as MediaRow[], {
    photos: '/photos/',
    resume: main?.address ?? null,
    check,
  });
}
