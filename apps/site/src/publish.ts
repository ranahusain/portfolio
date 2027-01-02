// The program that makes the ready pages. It is built apart from the browser code, in one file, so
// the scripts on your computer and the admin in your browser use exactly the same one.
import {
  buildSite,
  type Content,
  type Kind,
  type MediaRow,
  type Row,
  review,
  schemas,
  unreadable,
} from '@portfolio/content';
import { cardsOf, LOCK, NOT_FOUND, renderSite } from '@portfolio/site-ui/publish';

/** What is online, or about to be. */
export type Published = {
  rows: Row[];
  media: MediaRow[];
  resume: string | null;
  redirects: Record<string, string>;
  /** The names of the link pictures that are ready. */
  cards?: string[];
  /** While the site is private: is there a password, and may the password page show the resume? */
  lock?: { ready: boolean; resume: boolean };
};
export type Made = {
  pages: Record<string, string>;
  online: {
    closed: boolean;
    locked: boolean;
    searchable: boolean;
    paths: string[];
    listed: string[];
  };
};

/** What still has to be fixed. The website stays as it is until this list is empty. */
export function wrongIn(rows: Row[]): string[] {
  return rows.flatMap(({ kind, slug, data, hidden }) => {
    const rules = Object.hasOwn(schemas, kind) ? schemas[kind as Kind] : undefined;
    const read = rules?.safeParse(data);
    if (!read?.success) return [`${kind} ${slug ?? ''} can’t be read`];
    if (hidden) return [];
    if (kind === 'theme') {
      const theme = read.data as Content<'theme'>;
      return theme.inUse
        ? unreadable(theme.colours).map((u) => `Theme: ${u.text} is hard to read`)
        : [];
    }
    const { title, name } = read.data as { title?: string; name?: string };
    return review(kind as Kind, read.data as never)
      .filter((p) => p.stops)
      .map((p) => `${title || name || slug || kind}: ${p.path} is ${p.problem}`);
  });
}

const siteOf = (content: Published, check = '') =>
  buildSite(content.rows, content.media, { photos: '/photos/', resume: content.resume, check });
/** What the admin has to draw before it makes the pages. */
export const cardsIn = (content: Published) => cardsOf(siteOf(content));

export function makePages(
  content: Published,
  options: { address: string; tags: string; check?: string },
): Made {
  const site = siteOf(content, options.check);
  const locked = site.status === 'private';
  if (locked && !content.lock?.ready) {
    throw new Error('Choose a password for visitors in Settings first.');
  }
  const { pages, listed } = renderSite(site, {
    ...options,
    cards: content.cards ?? [],
    lockResume: content.lock?.resume !== false,
  });
  return {
    pages,
    online: {
      closed: site.status === 'back-soon',
      locked,
      searchable: site.searchable && !locked,
      paths: Object.keys(pages).filter((path) => path !== NOT_FOUND && path !== LOCK),
      listed,
    },
  };
}
