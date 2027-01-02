import { ask } from '../store/api.ts';

export type Found = 'ok' | 'missing' | 'silent' | 'unsure';

/** What visitors find at a web address. The server opens it, because a browser may not read it. */
export async function checkLink(address: string): Promise<Found> {
  if (address.startsWith(`${location.origin}/`)) {
    const own = await fetch(address).catch(() => null);
    return own?.ok ? 'ok' : own?.status === 404 ? 'missing' : 'silent';
  }
  return (await ask<{ found: Found }>('/check-link', { address })).found;
}
export const isBroken = (found: Found) => found === 'missing' || found === 'silent';
