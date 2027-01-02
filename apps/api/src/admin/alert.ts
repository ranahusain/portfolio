import type { Tools } from './tools';

/**
 * One email to yourself, unless you switched this kind off. Asking again with the same id sends
 * nothing twice.
 */
export async function alertMe(
  { db, mail }: Tools,
  kind: 'mailLink' | 'mailBackup' | 'mailDevice' | null,
  { id, subject, text }: { id: string; subject: string; text: string },
) {
  const [row] = await db('select email, prefs from admin_account');
  if (!row || !mail || (kind && row.prefs[kind] === false)) return;
  await mail({ id, to: row.email, replyTo: '', subject, text });
}
