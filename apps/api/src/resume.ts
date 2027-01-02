import type { Tools } from './admin/tools';
import { keyIn } from './pages';
import type { Bucket } from './storage';

/** The first resume was put online by a command, in the public bucket. Uploads are private. */
export const bucketOf = (path: string): Bucket =>
  path.startsWith('resume/') ? 'media' : 'resumes';
/** The address of the main resume. What counts is that there is one, the name is only for people. */
export const mainAddress = `(select '/resume/' || lower(file_name) from resumes
  where is_main and deleted_at is null)`;

export const programs = /bot|crawl|spider|slurp|preview|monitor|curl|wget|python|headless/i;

/**
 * A resume for a visitor: the main one at /resume/..., or another one with its private link at
 * /r/.... Null when there is none. The file is always looked up, so a change works at once.
 */
export async function resumeFor(
  request: Request,
  { db, storage, later }: Pick<Tools, 'db' | 'storage' | 'later'>,
): Promise<Response | null> {
  const { pathname, search } = new URL(request.url);
  const code = /^\/r\/([\w-]{20,60})$/.exec(pathname)?.[1];
  if (!storage || !(code || /^\/resume\/[\w./-]+\.pdf$/.test(pathname))) return null;
  // While the site is private, you can close the resume too. The password opens it.
  const free = `not exists (select from items i, admin_account a where i.kind = 'settings'
    and i.published -> 'data' ->> 'status' = 'private' and a.prefs -> 'resumeOpen' = 'false'::jsonb
    and a.site_key is distinct from $1)`;
  const key = keyIn(request.headers.get('Cookie'));
  const [row] = code
    ? await db(
        `select r.id, r.path, r.file_name, l.id as link from resume_links l
         join resumes r on r.id = l.resume_id
         where l.code = $2 and l.off_at is null and r.deleted_at is null and ${free}`,
        [key, code],
      )
    : await db(
        `select id, path, file_name from resumes
         where is_main and deleted_at is null and ${free}`,
        [key],
      );
  const file = row && (await storage.read(bucketOf(row.path), row.path));
  if (!file) return null;

  const open = Boolean(code) || search === '?open';
  const person =
    request.method === 'GET' &&
    !programs.test(request.headers.get('User-Agent') ?? 'bot') &&
    // Your own visits don't count.
    !request.headers.get('Cookie')?.includes('__Host-admin=');
  if (person && (code || !open)) {
    const counted = code
      ? db('update resume_links set downloads = downloads + 1 where id = $1', [row.link])
      : db(
          `with one as (update resumes set downloads = downloads + 1 where id = $1)
           insert into stats_daily (day, metric, total) values (stats_day(), 'resume-download', 1)
           on conflict on constraint stats_daily_once do update set total = stats_daily.total + 1`,
          [row.id],
        );
    later(counted.catch((error) => console.error('The download was not counted', error)));
  }
  return new Response(file.body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `${open ? 'inline' : 'attachment'}; filename="${row.file_name}"`,
      'Cache-Control': 'private, no-cache',
      'X-Robots-Tag': 'noindex',
      'X-Content-Type-Options': 'nosniff',
      // The address is the key, so other websites must not see it.
      'Referrer-Policy': 'no-referrer',
    },
  });
}
