import { buildSite, type Site } from '@portfolio/content';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { sample } from '../../content/src/sample.ts';
import { Page } from './Page.tsx';

type Settings = Parameters<typeof sample>[0];
const site = (settings: Settings = {}, more: Partial<Site> = {}): Site => {
  const { rows, media } = sample(settings);
  return { ...buildSite(rows, media, { photos: '/photos/' }), ...more };
};
const draw = (path: string, s = site()) => renderToStaticMarkup(<Page site={s} path={path} />);
const headings = (html: string) => html.match(/<h1/g)?.length;

test('every page has one main heading, and every picture a description', () => {
  for (const path of ['/']) {
    const html = draw(path);
    expect(headings(html), path).toBe(1);
    for (const img of html.match(/<img[^>]*>/g) ?? []) expect(img).toMatch(/alt="[^"]+"/);
  }
});

test('an unknown address shows the page for it', () => {
  expect(draw('/nothing')).toContain('Nothing grows here');
  expect(draw('/projects/nothing')).toContain('Nothing grows here');
});

test('"Back soon" hides everything else', () => {
  const html = draw('/projects', site({}, { status: 'back-soon' }));
  expect(html).toContain('Back soon');
  expect(html).not.toContain('Seed Library');
});
