import { expect, test } from 'vitest';
import { dayName } from './dates.ts';
import { sample } from './sample.ts';
import { schemas } from './schemas.ts';
import { buildSite, openResume, type Row } from './site.ts';

const options = { photos: '/photos/' };
const make = (change: (rows: Row[]) => void = () => {}) => {
  const { rows, media } = sample();
  change(rows);
  return buildSite(rows, media, options);
};
const sections = (site = make()) => site.pages[0]?.sections ?? [];

test('the sample follows the content rules', () => {
  for (const row of sample().rows) {
    const read = schemas[row.kind as keyof typeof schemas].safeParse(row.data);
    expect(read.error, row.kind).toBeUndefined();
  }
});

test('links become addresses', () => {
  const site = make();
  expect(site.header.menu).toEqual([{ text: 'About', href: '/#about' }]);
  expect(site.stories[0]?.path).toBe('/projects/seed-library');
  expect(site.projects.map((p) => p.story)).toEqual(['/projects/seed-library', null]);
  expect(site.email).toBe('mailto:sara@example.com');
});

test('the resume can be opened as well as downloaded', () => {
  expect(openResume('/r.pdf')).toBe('/r.pdf?open');
});

test('without a resume its button is gone', () => {
  expect(make().header.button).toBeNull();
  const { rows, media } = sample();
  expect(buildSite(rows, media, { ...options, resume: '/r.pdf' }).header.button?.href).toBe(
    '/r.pdf',
  );
});

test('hidden items leave nothing behind', () => {
  const hide = (kind: string) => (rows: Row[]) => {
    for (const row of rows) if (row.kind === kind) row.hidden = true;
  };
  const site = make(hide('project'));
  expect(JSON.stringify(site)).not.toContain('Seed Library');
  expect(sections(site).some((s) => s.type === 'project' || s.type === 'project-pair')).toBe(false);
  expect(sections(make(hide('milestone'))).some((s) => s.type === 'timeline')).toBe(false);
});

test('missing facts are left out, and kept for a preview', () => {
  const { rows } = sample({ pictures: false });
  const plain = buildSite(rows, [], options);
  const preview = buildSite(rows, [], { ...options, preview: true });
  expect(plain.albums).toHaveLength(0);
  expect(preview.albums).toHaveLength(1);
  expect(JSON.stringify(plain)).not.toContain('Empty group');
  expect(JSON.stringify(preview)).not.toContain('Empty group');
});

test('hero, about and contact show what was chosen, and nothing that is hidden', () => {
  const { rows, media } = sample();
  const edit = (kind: string, more: object) => {
    const row = rows.find((r) => r.kind === kind);
    if (row) row.data = { ...(row.data as object), ...more };
  };
  const of = <T extends string>(type: T) => {
    const found = buildSite(rows, media, options).pages[0]?.sections.find((s) => s.type === type);
    return found as Extract<NonNullable<typeof found>, { type: T }>;
  };
  const photo = { media: media[0]?.id };
  edit('about', { photo });
  expect(of('about').photo?.src).toMatch(/^\/photos\//);
  edit('about', { photo: null });
  expect(of('about').photo).toBeNull();

  const text = 'Open to work from June 2027';
  const availability = { show: true, state: 'from-date', from: '2027-06-01', text };
  edit('hero', { availability });
  expect(of('hero')).toMatchObject({ availability: text, opens: '2027-06-01' });
  edit('hero', { availability: { ...availability, state: 'open' } });
  expect(of('hero').opens).toBeNull();

  edit('contact', { phone: { number: '+92 345 6781234', show: false } });
  expect(JSON.stringify(buildSite(rows, media, options))).not.toContain('6781234');
  edit('contact', { phone: { number: '+92 345 6781234', show: true } });
  expect(of('contact').links.at(-1)).toMatchObject({
    name: '+92 345 6781234',
    href: 'tel:+923456781234',
  });
});

test('a day in words', () => {
  expect([dayName('2027-06-01'), dayName('2027-06-15')]).toEqual(['June 2027', '15 June 2027']);
});
