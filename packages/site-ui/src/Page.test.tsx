import { buildSite, type Site } from '@portfolio/content';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { sample } from '../../content/src/sample.ts';
import { Page, PrivatePage } from './Page.tsx';
import { yearGroups } from './Timeline.tsx';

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
    '/garden-notes',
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
    // 40 need four lines. Nothing scrolls sideways.
    expect(html.match(/class="line"/g)).toHaveLength(Math.ceil(milestones / 12));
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

test('a private site shows only the password page', () => {
  const locked = site({}, { status: 'private', resume: '/resume.pdf' });
  const html = draw('/projects', locked);
  expect(headings(html)).toBe(1);
  expect(html).toContain('Type the password Sara gave you.');
  expect(html).toContain('Download resume');
  expect(html).not.toContain('Seed Library');
  expect(draw('/', { ...locked, resume: null })).not.toContain('Download resume');
  const stopped = renderToStaticMarkup(<PrivatePage site={locked} trouble="too-many" />);
  expect(stopped).toContain('Wait 15 minutes');
  expect(stopped).toMatch(/<button[^>]*disabled/);
});

test('all 12 added sections are drawn, in every layout', () => {
  for (const layout of [0, 1, 2] as const) {
    const s = site({ layout });
    const page = s.pages.find((p) => p.path === '/garden-notes');
    expect(page?.sections).toHaveLength(12);
    const html = draw('/garden-notes', s);
    expect(html.match(/<section/g)).toHaveLength(12);
    expect(html).not.toMatch(/undefined|null|\[object/);
    // Nothing comes from the video service before someone asks for it.
    expect(html).not.toContain('<iframe');
  }
  const bare = site({ pictures: false }).pages.find((p) => p.path === '/garden-notes');
  expect(bare?.sections.map((x) => x.type)).not.toContain('photo-row');
});

test('the timeline by year has five groups at most', () => {
  const years = (list: number[]) =>
    yearGroups(list.map((year) => ({ year }))).map((g) => [g.from, g.to, g.items.length]);
  expect(years([2021, 2023, 2024, 2025, 2025, 2026, 2027, 2028, 2029])).toEqual([
    [2021, 2025, 5],
    [2026, 2026, 1],
    [2027, 2027, 1],
    [2028, 2028, 1],
    [2029, 2029, 1],
  ]);
  expect(years([2026])).toEqual([[2026, 2026, 1]]);
  const html = draw('/', site({ section: { timeline: { display: 'by-year' } } }));
  expect(html).toContain('Open to see them');
  expect(html.match(/<details open/g)).toHaveLength(1);
});

test('roles can be grouped by type', () => {
  const html = draw('/', site({ section: { experience: { grouped: true } } }));
  expect(html).toContain('class="role-groups"');
  expect(html).not.toContain('Show all roles');
});

test('a long menu keeps six items and puts the rest under More', () => {
  const s = site();
  const menu = Array.from({ length: 8 }, (_, i) => ({ text: `Item ${i + 1}`, href: `/${i}` }));
  const html = draw('/', { ...s, header: { ...s.header, menu } });
  expect(html).toContain('<summary>More</summary>');
  expect(draw('/', s)).not.toContain('<summary>More</summary>');
});

test('the announcement comes and goes on its days', () => {
  const bar = { text: 'Talk on Friday', href: '/projects', from: null, until: null };
  const on = (more: object) =>
    draw('/projects', site({}, { today: '2027-03-05', announcement: { ...bar, ...more } }));
  expect(on({})).toContain('Talk on Friday');
  expect(on({ from: '2027-03-05', until: '2027-03-05' })).toContain('Talk on Friday');
  expect(on({ from: '2027-03-06' })).not.toContain('Talk on Friday');
  expect(on({ until: '2027-03-04' })).not.toContain('Talk on Friday');
});
