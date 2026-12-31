import { describe, expect, it } from 'vitest';
import {
  dateOrder,
  dateText,
  kinds,
  link,
  parents,
  pointers,
  rangeText,
  review,
  schemas,
  singles,
} from './index.ts';

const id = '00000000-0000-8000-8000-000000000001';

describe('kinds', () => {
  it('has rules for every kind, and nothing else', () => {
    expect(Object.keys(schemas).sort()).toEqual([...kinds].sort());
    for (const kind of [...singles, ...Object.keys(parents)]) expect(kinds).toContain(kind);
  });

  it('starts every single item empty but valid', () => {
    for (const kind of singles) expect(schemas[kind].safeParse({}).success, kind).toBe(true);
  });

  it('refuses a field it does not know', () => {
    expect(schemas.step.safeParse({ title: 'A', titel: 'B' }).success).toBe(false);
  });
});

describe('links', () => {
  it('knows the six places a link can go', () => {
    for (const good of [
      { to: 'page', page: { item: id } },
      { to: 'section', section: { item: id } },
      { to: 'project', project: { item: id } },
      { to: 'file', file: 'main-resume' },
      { to: 'file', file: { media: id } },
      { to: 'email', address: 'someone@example.com' },
      { to: 'web', address: 'https://example.com/a?b=c' },
    ]) {
      expect(link.safeParse(good).success, JSON.stringify(good)).toBe(true);
    }
  });

  it('refuses addresses that could run code or are not addresses', () => {
    for (const address of [
      'javascript:alert(1)',
      'data:text/html,x',
      '//example.com',
      'nint',
      '',
    ]) {
      expect(link.safeParse({ to: 'web', address }).success, address).toBe(false);
    }
    expect(link.safeParse({ to: 'email', address: 'someone@' }).success).toBe(false);
  });
});

describe('dates', () => {
  it('writes them like the design', () => {
    expect(rangeText({ year: 2025, month: 6 }, { year: 2025, month: 8 })).toBe(
      'June to August 2025',
    );
    expect(rangeText({ year: 2025, month: 11 }, { year: 2026, month: 2 })).toBe(
      'November 2025 to February 2026',
    );
    expect(rangeText({ year: 2026, month: 6 }, 'now')).toBe('June 2026 to now');
    expect(rangeText(null, 'now')).toBe('');
    expect(dateText({ year: 2026, month: 8 }, 'short')).toBe('Aug 2026');
    expect(dateText({ year: 2025, season: 'summer' })).toBe('Summer 2025');
    expect(dateText({ year: 2021 })).toBe('2021');
  });

  it('sorts months, seasons and years together', () => {
    const dates = [
      { year: 2026 },
      { year: 2026, month: 8 },
      { year: 2026, season: 'autumn' as const },
      { year: 2026, month: 10 },
      { year: 2027 },
    ];
    expect([...dates].reverse().sort((a, b) => dateOrder(a) - dateOrder(b))).toEqual(dates);
  });
});

describe('review', () => {
  it('lets long text be saved, and warns with the count', () => {
    const data = schemas.hero.parse({ headline: 'a'.repeat(81) });
    expect(review('hero', data)).toEqual([
      { path: 'headline', problem: 'too-long', stops: false, length: 81, limit: 80 },
    ]);
  });

  it('finds what is missing, and text still in brackets', () => {
    const role = schemas.role.parse({ title: 'Intern', organisation: '[Company]' });
    expect(review('role', role).map((p) => [p.path, p.problem, p.stops])).toEqual([
      ['organisation', 'brackets', true],
      ['start', 'empty', false],
      ['end', 'empty', false],
    ]);
  });

  it('looks inside lists and sections, but not in hidden parts', () => {
    const story = schemas['case-study'].parse({
      blocks: [
        { type: 'text', text: '' },
        { type: 'text', text: '', hidden: true },
        { type: 'code', code: 'list[0]' },
      ],
    });
    expect(review('case-study', story).map((p) => p.path)).toEqual(['blocks.0.text']);
  });

  it('counts an accent or an emoji as one letter', () => {
    const data = schemas.step.parse({ title: '🌿'.repeat(30), text: 'ok' });
    expect(review('step', data)).toEqual([]);
  });

  it('keeps an optional photo optional', () => {
    const section = schemas.section.parse({ type: 'video', title: 'A' });
    expect(review('section', section).map((p) => p.path)).toEqual(['address']);
  });
});

it('finds every item another item points to', () => {
  const project = schemas.project.parse({
    name: 'A',
    type: { item: id },
    tools: [{ item: id }],
    links: [{ name: 'More', link: { to: 'project', project: { item: id } } }],
  });
  expect(pointers('project', project).map((p) => [p.path, ...p.kinds])).toEqual([
    ['type', 'project-type'],
    ['tools.0', 'tool'],
    ['links.0.link.project', 'project'],
  ]);
});
