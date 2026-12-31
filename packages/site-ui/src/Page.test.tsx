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
  for (const path of [
    '/',
    '/projects',
    '/projects/seed-library',
    '/gallery',
    '/gallery/seed-day',
  ]) {
    const html = draw(path);
    expect(headings(html), path).toBe(1);
    for (const img of html.match(/<img[^>]*>/g) ?? []) expect(img).toMatch(/alt="[^"]+"/);
  }
});

test('an unknown address shows the page for it', () => {
  expect(draw('/nothing')).toContain('Nothing grows here');
  expect(draw('/projects/nothing')).toContain('Nothing grows here');
  expect(draw('/projects/')).toContain('All projects');
});

test('the timeline takes 5, 11 and 40 milestones', () => {
  for (const milestones of [5, 11, 40]) {
    const html = draw('/', site({ milestones }));
    expect(html.match(/Milestone \d+</g)).toHaveLength(milestones);
    expect(html.includes('scrolls sideways')).toBe(milestones > 11);
  }
});

test('no photos and long names still make a page', () => {
  const html = draw('/', site({ pictures: false, long: true }));
  expect(html).not.toContain('/photos/');
  expect(html).toContain('Nachbarschaftsbüchereien');
  expect(html).not.toMatch(/undefined|null|\[object/);
});

test('"Back soon" hides everything else', () => {
  const html = draw('/projects', site({}, { status: 'back-soon' }));
  expect(html).toContain('Back soon');
  expect(html).not.toContain('Seed Library');
});
