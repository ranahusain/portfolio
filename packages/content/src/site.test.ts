import { expect, test } from 'vitest';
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
