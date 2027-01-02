import type { Card } from '@portfolio/site-ui/publish';
import { ask, Refusal } from './api.ts';
import { drawCard } from './card.ts';
import type { Item } from './types.ts';

/** What the server gives to make the pages of one version. */
export type Published = {
  version: string;
  content: {
    rows: Item[];
    media: unknown[];
    resume: string | null;
    redirects: Record<string, string>;
    check: string;
    cards?: string[];
  };
};
type Program = {
  cardsIn: (content: Published['content']) => Card[];
  wrongIn: (rows: Item[]) => string[];
  makePages: (
    content: Published['content'],
    options: { address: string; tags: string; check: string },
  ) => { pages: Record<string, string>; online: object };
};

/** A short break in the internet should not stop everything. */
async function stubborn<T>(work: () => Promise<T>): Promise<T> {
  for (let left = 3; ; left--) {
    try {
      return await work();
    } catch (error) {
      const again = error instanceof Refusal && (error.status === 0 || error.status >= 500);
      if (!again || left <= 1) throw error;
      await new Promise((done) => setTimeout(done, 1500));
    }
  }
}

/**
 * The browser makes the pages and sends them up. Visitors see the old website until the very last
 * step, so stopping halfway changes nothing for them.
 */
export async function publishAll(start: () => Promise<Published>, say: (done: number) => void) {
  const made = await fetch('/admin/publish.json', { cache: 'no-store' })
    .then((res) => res.json() as Promise<{ code: string; tags: string }>)
    .catch(() => {
      throw new Refusal(0, 'offline');
    });
  // This tab was opened before the newest code went online.
  if (made.code !== __CODE__) throw new Refusal(409, 'new_code');
  const program: Program = await import(/* @vite-ignore */ `/admin/publish-${made.code}.js`);
  say(10);
  const { version, content } = await start();
  const [wrong] = program.wrongIn(content.rows);
  if (wrong) throw new Error(wrong);
  say(25);
  // A link picture that can't be made never stops publishing.
  const drawn = await Promise.all(
    program.cardsIn(content).map(async (card) => {
      try {
        const picture = await drawCard(card);
        await stubborn(() => ask(`/publish/${version}/card?name=${card.name}`, picture, 'PUT'));
        return [card.name];
      } catch (error) {
        console.warn('A link picture was not made', error);
        return [];
      }
    }),
  );
  const cards = drawn.flat();
  const { pages, online } = program.makePages(
    { ...content, cards },
    {
      address: location.origin,
      tags: made.tags,
      check: content.check,
    },
  );
  const list = Object.entries(pages);
  let sent = 0;
  const next = async (): Promise<void> => {
    const one = list.pop();
    if (!one) return;
    const where = new URLSearchParams({ path: one[0], code: made.code });
    await stubborn(() => ask(`/publish/${version}/page?${where}`, one[1], 'PUT'));
    sent++;
    say(25 + Math.round((65 * sent) / Object.keys(pages).length));
    return next();
  };
  await Promise.all([next(), next(), next(), next()]);
  const end = { ...online, code: made.code, cards };
  const { number } = await stubborn(() =>
    ask<{ number: number }>(`/publish/${version}/finish`, end),
  );
  return number;
}
