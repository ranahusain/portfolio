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

type Tool = { made: { code: string; tags: string }; program: Program };
/** The program that makes the pages, for the code that is online now. */
async function getTool(): Promise<Tool> {
  const made = await fetch('/admin/publish.json', { cache: 'no-store' })
    .then((res) => res.json() as Promise<Tool['made']>)
    .catch(() => {
      throw new Refusal(0, 'offline');
    });
  // This tab was opened before the newest code went online.
  if (made.code !== __CODE__) throw new Refusal(409, 'new_code');
  return { made, program: await import(/* @vite-ignore */ `/admin/publish-${made.code}.js`) };
}

/** Makes all pages of one version and sends them up. Gives what the server must know about them. */
async function sendPages(
  { made, program }: Tool,
  { version, content }: Published,
  say: (part: number) => void,
) {
  const [wrong] = program.wrongIn(content.rows);
  if (wrong) throw new Error(wrong);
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
    { address: location.origin, tags: made.tags, check: content.check },
  );
  const list = Object.entries(pages);
  let sent = 0;
  const next = async (): Promise<void> => {
    const one = list.pop();
    if (!one) return;
    const where = new URLSearchParams({ path: one[0], code: made.code });
    await stubborn(() => ask(`/publish/${version}/page?${where}`, one[1], 'PUT'));
    sent++;
    say(sent / Object.keys(pages).length);
    return next();
  };
  await Promise.all([next(), next(), next(), next()]);
  return { ...online, code: made.code, cards };
}

/**
 * The browser makes the pages and sends them up. Visitors see the old website until the very last
 * step, so stopping halfway changes nothing for them.
 */
export async function publishAll(start: () => Promise<Published>, say: (done: number) => void) {
  const tool = await getTool();
  say(10);
  const begun = await start();
  say(25);
  const end = await sendPages(tool, begun, (part) => say(25 + Math.round(65 * part)));
  const { number } = await stubborn(() =>
    ask<{ number: number }>(`/publish/${begun.version}/finish`, end),
  );
  return number;
}

/**
 * Makes the pages for everything that goes live later, each on top of the one before. After this
 * the server can make the switch alone.
 */
export async function makePlans() {
  const tool = await getTool();
  type Plan = { at: string | null; version: string | null; content: Published['content'] };
  for (let after: string | null = null; ; ) {
    const plan: Plan = await stubborn(() =>
      ask<Plan>('/schedules/build', { code: tool.made.code, after }),
    );
    if (!plan.at) return;
    const { version, content } = plan;
    if (version) {
      const end = await sendPages(tool, { version, content }, () => {});
      await stubborn(() => ask(`/schedules/${version}/ready`, end));
    }
    after = plan.at;
  }
}
