import type { Site } from '@portfolio/content';

/** The picture a shared link shows, when the page has no picture of its own. The admin draws it. */
export type Card = {
  /** Made from everything that is on it, so a new picture gets a new address. */
  name: string;
  heading: string;
  site: string;
  portrait: string | null;
  colours: { back: string; text: string };
  font: string;
};
export const cardSize = { width: 1200, height: 630 };

/** A short mark for a text. Equal texts give equal marks. */
function mark(text: string) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return [a, b].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}

/** The card of one address, or null when the page has its own picture. */
export function cardOf(site: Site, path: string): Card | null {
  const page = site.pages.find((p) => p.path === path && p.use !== 'not-found');
  const story = site.stories.find((s) => s.path === path);
  const found = page ?? story;
  if (!found || found.share) return null;
  const hero = site.pages.find((p) => p.path === '/')?.sections.find((s) => s.type === 'hero');
  const own = (name: string, normal: string) =>
    site.theme.match(new RegExp(`--${name}:([^;}]+)`))?.[1] ?? normal;
  const card = {
    heading: (path === '/' && hero?.headline) || found.name,
    site: site.name,
    portrait: hero?.photo?.src ?? null,
    colours: { back: own('color-sage-light', '#DDE5D1'), text: own('color-ink', '#17251D') },
    font: own('font-heading', '"Hedvig Letters Serif",Georgia,serif'),
  };
  return { ...card, name: mark(JSON.stringify(card)) };
}
/** Every card this website needs, once. */
export function cardsOf(site: Site): Card[] {
  const all = [...site.pages, ...site.stories].flatMap((p) => cardOf(site, p.path) ?? []);
  return [...new Map(all.map((c) => [c.name, c])).values()];
}
