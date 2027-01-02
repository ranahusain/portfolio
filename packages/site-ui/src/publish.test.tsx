import { buildSite, leafBlock, type Site } from '@portfolio/content';
import { expect, test } from 'vitest';
import { sample } from '../../content/src/sample.ts';
import { cardsOf, LOCK, NOT_FOUND, renderSite, type Wake } from './publish.tsx';

const { rows, media } = sample();
const site = (more: Partial<Site> = {}): Site => ({
  ...buildSite(rows, media, { photos: '/photos/' }),
  ...more,
});
const make = (s = site()) =>
  renderSite(s, { address: 'https://example.com', tags: '<script src="/a.js"></script>' });
const wake = (html = ''): Wake =>
  JSON.parse(html.match(/id="wake">(.*?)<\/script>/s)?.[1] ?? 'null');

test('every address of the site gets a whole page', () => {
  const { pages } = make();
  const paths = ['/', '/projects', '/projects/seed-library', '/gallery', '/gallery/seed-day'];
  expect(Object.keys(pages)).toEqual(expect.arrayContaining([...paths, NOT_FOUND]));
  for (const [path, html] of Object.entries(pages)) {
    expect(html.match(/<h1/g), path).toHaveLength(1);
    expect(html.match(/<title>/g), path).toHaveLength(1);
    expect(html, path).toContain('/a.js');
    expect(wake(html).path).toBe(path);
  }
});

test('a page tells search engines and link previews what it is', () => {
  const s = site();
  const share = s.pages.flatMap((p) => p.sections).find((x) => x.type === 'hero')?.photo ?? null;
  const pages = s.pages.map((p) => ({ ...p, share: p.path === '/' ? share : null }));
  const made = make({ ...s, pages });
  const html = made.pages['/projects/seed-library'] ?? '';
  expect(html).toContain('<link rel="canonical" href="https://example.com/projects/seed-library">');
  expect(html).toMatch(/property="og:title" content="[^"]*Seed Library/);
  expect(html).toContain('property="og:image" content="https://example.com/photos/');
  const facts = html.match(/ld\+json">(.*?)<\/script>/s)?.[1];
  expect(JSON.parse(facts ?? '')['@graph'][0]['@type']).toBe('CreativeWork');
});

test('pages that should stay out of search engines are not listed', () => {
  const s = site();
  const hidden = {
    ...s,
    pages: s.pages.map((p) => ({ ...p, searchable: p.path !== '/projects' })),
  };
  const { listed, pages } = make(hidden);
  expect(listed).not.toContain('/projects');
  expect(listed).not.toContain(NOT_FOUND);
  expect(pages['/projects']).toContain('name="robots" content="noindex"');
  expect(pages[NOT_FOUND]).toContain('noindex');
  expect(make(site({ searchable: false })).listed).toEqual([]);
});

test('text can not break out of the page', () => {
  const evil = '</script><script>alert(1)</script>"';
  const html = make(site({ name: evil })).pages['/'] ?? '';
  expect(html).not.toContain('<script>alert');
  expect(wake(html).site.name).toBe(evil);
});

test('a closed site publishes nothing of its content', () => {
  const { pages, listed } = make(site({ status: 'back-soon' }));
  expect(Object.keys(pages)).toEqual([NOT_FOUND]);
  expect(listed).toEqual([]);
  expect(pages[NOT_FOUND]).not.toContain('Seed Library');
});

test('a private site has a page for the password, and nothing for search engines', () => {
  const s = site({ status: 'private', resume: '/resume/a.pdf' });
  const { pages, listed } = make(s);
  expect(Object.keys(pages)).toEqual([...Object.keys(make(site()).pages), LOCK]);
  expect(listed).toEqual([]);
  expect(pages['/']).toContain('noindex');
  const lock = pages[LOCK] ?? '';
  expect(lock).toContain('This site is private for now');
  expect(lock).toContain('/resume/a.pdf');
  for (const secret of [
    'Seed Library',
    ...s.pages.map((p) => p.path).filter((p) => p.length > 1),
  ]) {
    expect(lock, secret).not.toContain(secret);
  }
  const shut = renderSite(s, { address: 'https://example.com', tags: '', lockResume: false });
  expect(shut.pages[LOCK]).not.toContain('/resume/');
  expect(shut.pages['/']).toContain('/resume/');
});

test('only the photo at the top loads at once', () => {
  const html = make().pages['/'] ?? '';
  expect(html.match(/<img[^>]*loading="eager"/g)).toHaveLength(1);
});

test('the contact form needs the key of its spam check', () => {
  expect(make().pages['/']).not.toContain('<form');
  const ready = buildSite(rows, media, { photos: '/photos/', check: 'key' });
  expect(make(ready).pages['/']).toContain('<form');
});

test('a page without its own picture shows the one that was made for it', () => {
  const s = site();
  const cards = cardsOf(s);
  const card = cards.find((c) => c.heading === 'Seed Library');
  expect(card?.name).toMatch(/^[0-9a-f]{16}$/);
  const options = { address: 'https://example.com', tags: '' };
  const html = renderSite(s, { ...options, cards: cards.map((c) => c.name) }).pages;
  expect(html['/projects/seed-library']).toContain(
    `property="og:image" content="https://example.com/share/${card?.name}.jpg"`,
  );
  // One that could not be drawn is never asked for.
  expect(renderSite(s, options).pages['/projects/seed-library']).not.toContain('/share/');
  // Another colour is another picture, so the old one is not shown from a cache.
  const green = cardsOf({ ...s, theme: ':root{--color-sage-light:#ffffff}' });
  expect(green.map((c) => c.name)).not.toContain(card?.name);
});

test('the browser icon has your letters and your green', () => {
  const html = make(site({ name: 'Omar Haddad', theme: ':root{--color-forest:#102030}' })).pages[
    '/'
  ];
  const icon = decodeURIComponent(html?.match(/rel="icon" href="([^"]*)"/)?.[1] ?? '');
  expect(icon).toContain('>OH<');
  expect(icon).toContain('#102030');
});

test('the browser icon is the logo when the letters are HA', () => {
  const iconOf = (theme: string) =>
    decodeURIComponent(
      make(site({ name: 'Hana Aziz', theme })).pages['/']?.match(
        /rel="icon" href="([^"]*)"/,
      )?.[1] ?? '',
    );
  expect(iconOf('')).toBe('/icon.svg');
  const green = iconOf(':root{--color-forest:#102030}');
  expect(green).toContain(leafBlock);
  expect(green).toContain('fill="#102030"');
  expect(green).not.toContain('<text');
});
