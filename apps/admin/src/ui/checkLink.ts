/**
 * A browser can only find out whether a web address answers, not what it says. Finding pages that
 * say "not found" needs the server, which comes with a later step.
 */
export async function answers(address: string): Promise<boolean> {
  try {
    await fetch(address, { mode: 'no-cors', signal: AbortSignal.timeout(8000) });
    return true;
  } catch {
    return false;
  }
}
