import { hasLogo, leafBlock, lettersOf, type Site } from '@portfolio/content';
import { renderToString } from 'react-dom/server';
import { cardOf, cardSize } from './cards.ts';
import { find, Page, wholeTitle } from './Page.tsx';

export { type Card, cardsOf } from './cards.ts';

/** What the browser needs to wake up a ready page. */
export type Wake = { site: Site; path: string };

export type Ready = {
  /** Ready HTML for each address. NOT_FOUND has the page for every other address. */
  pages: Record<string, string>;
  /** The addresses that search engines may list. */
  listed: string[];
};
export const NOT_FOUND = '404';
/** The page that asks for the password, while the site is private. */
export const LOCK = 'lock';

type Options = {
  /** Where the site is, such as "https://example.com". */
  address: string;
  /** The tags that load the styles and the browser code, as the build made them. */
  tags: string;
  /** The link pictures that were drawn. The others show the one of the homepage. */
  cards?: string[];
  /** Off leaves the resume buttons out of the password page. */
  lockResume?: boolean;
};

const escapes: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const safe = (text: string) => text.replace(/[&<>"]/g, (c) => escapes[c] ?? c);
/** JSON inside a page. A "<" could otherwise end the script early. */
const json = (value: unknown) => JSON.stringify(value).replace(/</g, '\\u003c');

/** Only what one page shows. The rest would make every page heavier. */
function only(site: Site, path: string): Site {
  const pages = site.pages.filter((p) => p.path === path && p.use !== 'not-found');
  const shows = (type: string) => pages.some((p) => p.sections.some((s) => s.type === type));
  const at = site.albums.findIndex((a) => a.path === path);
  const next = site.albums[(at + 1) % site.albums.length];
  const albums = at < 0 ? [] : site.albums.filter((_, i) => i === at).concat(next ?? []);
  return {
    ...site,
    pages,
    projects: shows('all-projects') ? site.projects : [],
    stories: site.stories.filter((s) => s.path === path),
    albums: shows('albums') ? site.albums : [...new Set(albums)],
  };
}

/** While the site is closed, nothing of it may be in the page, not even out of sight. */
const closed = (site: Site): Site => ({
  ...site,
  header: { ...site.header, menu: [], button: null },
  pages: [],
  projects: [],
  stories: [],
  albums: [],
  announcement: null,
  profiles: [],
  footer: { left: '', right: '', year: false, links: [] },
});

/** Tells search engines who this is about. */
function facts(site: Site, path: string, url: string, address: string, picture: string | null) {
  const person = {
    '@type': 'Person',
    '@id': `${address}/#person`,
    name: site.name,
    url: `${address}/`,
    ...(site.profiles.length && { sameAs: site.profiles }),
  };
  if (path === '/') {
    return [
      { ...person, ...(picture && { image: picture }) },
      { '@type': 'WebSite', name: site.name, url, publisher: { '@id': person['@id'] } },
    ];
  }
  const story = site.stories.find((s) => s.path === path);
  if (!story) return [];
  const work = {
    '@type': 'CreativeWork',
    name: story.name,
    description: story.description,
    url,
    creator: person,
    ...(picture && { image: picture }),
  };
  return [work];
}

/** The logo or the first letters, in the colours of the theme. The file is the original look. */
function lettersIcon(site: Site) {
  const green = site.theme.match(/--color-forest:([^;}]+)/)?.[1];
  const logo = hasLogo(site.name);
  if (logo && !green) return '/icon.svg';
  const text = site.theme.match(/--color-on-dark:([^;}]+)/)?.[1] ?? '#F4F6EE';
  // The logo has no ground of its own, so a dark browser gets a light one.
  const shape = logo
    ? `<style>@media(prefers-color-scheme:dark){path{fill:#DDE5D1}}</style><path d="${leafBlock}" fill="${green}"/>`
    : `<path d="M18 0h29a5 5 0 0 1 5 5v29a18 18 0 0 1-18 18H5a5 5 0 0 1-5-5V18A18 18 0 0 1 18 0Z" fill="${green ?? '#1F4431'}"/><text x="26" y="34" font-family="Georgia, serif" font-size="23" text-anchor="middle" fill="${text}">${safe(lettersOf(site.name))}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 52 52">${shape}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Turns the content into ready pages. They can be read before, and without, any browser code. */
export function renderSite(site: Site, options: Options): Ready {
  const { address, tags, cards = [] } = options;
  const open = site.status === 'online';
  const home = site.pages.find((p) => p.path === '/');
  const listed: string[] = [];

  const draw = (path: string) => {
    const shown = open
      ? only(site, path)
      : path === LOCK && options.lockResume === false
        ? { ...closed(site), resume: null }
        : closed(site);
    const missing = path === NOT_FOUND;
    const { title, description } = open ? find(shown, path) : { title: site.name, description: '' };
    const source = [...site.pages, ...site.stories].find((p) => p.path === path);
    const list = open && !missing && site.searchable && source?.searchable !== false;
    if (list) listed.push(path);

    const url = address + path;
    const whole = open ? wholeTitle(site, title) : title;
    const card = cardOf(site, path);
    const drawn = card &&
      cards.includes(card.name) && {
        ...cardSize,
        src: `/share/${card.name}.jpg`,
        alt: card.heading,
      };
    const share = source?.share ?? (drawn || home?.share);
    const picture = share ? new URL(share.src, address).href : null;
    const about = list ? facts(site, path, url, address, picture) : [];
    const meta = (name: string, content: string | number | null | undefined) =>
      content
        ? `<meta ${name.startsWith('og:') ? 'property' : 'name'}="${name}" content="${safe(`${content}`)}">`
        : '';
    // Another font pair needs none of the two fonts that are asked for early.
    const loads =
      site.fonts === 'hedvig-instrument'
        ? tags
        : tags.replace(/<link rel="preload"[^>]*as="font"[^>]*>\n?/g, '');
    const head = [
      '<meta charset="utf-8">',
      '<meta name="viewport" content="width=device-width, initial-scale=1">',
      `<title>${safe(whole)}</title>`,
      meta('description', description),
      list ? `<link rel="canonical" href="${safe(url)}">` : meta('robots', 'noindex'),
      ...(open && !missing
        ? [
            meta('og:type', 'website'),
            meta('og:site_name', site.name),
            meta('og:title', whole),
            meta('og:description', description),
            meta('og:url', url),
            meta('og:image', picture),
            meta('og:image:width', share?.width),
            meta('og:image:height', share?.height),
            meta('og:image:alt', share?.alt),
            meta('twitter:card', picture && 'summary_large_image'),
          ]
        : []),
      `<link rel="icon" href="${safe(site.icon ?? lettersIcon(site))}">`,
      loads,
      about.length
        ? `<script type="application/ld+json">${json({ '@context': 'https://schema.org', '@graph': about })}</script>`
        : '',
    ];
    const wake: Wake = { site: shown, path };
    const body = renderToString(<Page site={shown} path={path} />);
    return `<!doctype html>
<html lang="en" data-year="${new Date().getFullYear()}">
<head>
${head.filter(Boolean).join('\n')}
</head>
<body>
<div id="root">${body}</div>
<script type="application/json" id="wake">${json(wake)}</script>
</body>
</html>
`;
  };

  if (site.status === 'private') {
    // Who knows the password gets the whole site. Search engines never do.
    const { pages } = renderSite({ ...site, status: 'online', searchable: false }, options);
    return { pages: { ...pages, [LOCK]: draw(LOCK) }, listed: [] };
  }
  const paths = open
    ? [...site.pages.map((p) => p.path), ...site.stories, ...site.albums]
        .map((p) => (typeof p === 'string' ? p : p.path))
        .filter(Boolean)
    : [];
  const pages = Object.fromEntries([...paths, NOT_FOUND].map((path) => [path, draw(path)]));
  return { pages, listed };
}
