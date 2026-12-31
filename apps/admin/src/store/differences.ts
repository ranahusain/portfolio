import { dateText, type Link, type When } from '@portfolio/content';
import { linkText, titleOf, whatOf } from './names.ts';
import { at } from './paths.ts';
import { type Change, itemsOf } from './store.ts';
import type { Item, State } from './types.ts';

export type Difference = { label: string; before: string; after: string };
type Known = Pick<State, 'draft' | 'media'>;

const special: Record<string, string> = {
  alt: 'Description',
  searchable: 'Shown in search results',
  mine: 'What I did',
  inUse: 'In use',
  to: 'Goes to',
};
/** "searchTitle" becomes "Search title", and "buttons.0.text" becomes "Buttons 1, text". */
export function labelOf(path: string): string {
  const words = path.split('.').map((key) => {
    if (/^\d+$/.test(key)) return String(Number(key) + 1);
    return (special[key] ?? key)
      .replace(/-/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase();
  });
  const text = words.reduce(
    (all, w) => (/^\d+$/.test(w) ? `${all} ${w}` : all ? `${all}, ${w}` : w),
    '',
  );
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const plain = (text: string) =>
  text.replace(/\*\*|__|\*/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

/** Any saved value, in words. */
function wordsOf(value: unknown, known: Known): string {
  if (value === undefined || value === null || value === '') return 'Empty';
  if (typeof value === 'boolean') return value ? 'On' : 'Off';
  if (typeof value === 'string') return plain(value);
  if (typeof value === 'number') return String(value);
  if (Array.isArray(value)) {
    return value.length ? value.map((v) => wordsOf(v, known)).join(', ') : 'Empty';
  }
  const thing = value as Record<string, unknown>;
  if ('item' in thing)
    return titleOf(
      known.draft.find((i) => i.id === thing.item),
      known.draft,
    );
  if ('media' in thing) return known.media.find((m) => m.id === thing.media)?.name ?? 'A file';
  if ('to' in thing) return linkText(value as Link, known);
  if ('year' in thing) return dateText(value as When);
  const first = Object.values(thing).find((v) => v && typeof v === 'string');
  return first ? plain(String(first)) : 'Set';
}

/** A value that is shown whole, and not field by field. */
const whole = (value: unknown) =>
  typeof value !== 'object' ||
  value === null ||
  ['item', 'media', 'to', 'year'].some((key) => key in value);

function walk(was: unknown, now: unknown, path: string, known: Known, found: Difference[]) {
  if (JSON.stringify(was) === JSON.stringify(now)) return;
  const lists = Array.isArray(was) && Array.isArray(now);
  if (whole(was) || whole(now) || (lists && was.length !== now.length)) {
    found.push({ label: labelOf(path), before: wordsOf(was, known), after: wordsOf(now, known) });
    return;
  }
  for (const key of new Set([...Object.keys(was as object), ...Object.keys(now as object)])) {
    walk(at(was, key), at(now, key), path ? `${path}.${key}` : key, known, found);
  }
}

const listNames = (items: Item[], c: Change) =>
  items
    .filter((i) => i.kind === c.now?.kind && i.parent_id === c.now.parent_id)
    .sort((a, b) => a.position - b.position)
    .map((i) => titleOf(i, items))
    .join(', ');

/** What a change does, as text before and after. */
export function differencesOf(
  c: Change,
  { draft, live, media }: Pick<State, 'draft' | 'live' | 'media'>,
): Difference[] {
  const known = { draft: [...draft, ...live], media };
  if (c.is === 'order') {
    return [{ label: 'Order', before: listNames(live, c), after: listNames(draft, c) }];
  }
  if (!c.now || !c.was) {
    const item = c.now ?? c.was;
    if (!item) return [];
    const { data } = item as Item<'role'>;
    const words = [
      titleOf(item, known.draft),
      'description' in data && plain(String(data.description ?? '')),
    ]
      .filter(Boolean)
      .join('. ');
    return [
      { label: '', before: c.was ? words : 'Not there yet', after: c.now ? words : 'Removed' },
    ];
  }
  const found: Difference[] = [];
  const { was, now } = c;
  if (was.hidden !== now.hidden) {
    const text = (hidden: boolean) => (hidden ? 'Hidden from visitors' : 'Visitors can see it');
    found.push({ label: 'Shown', before: text(was.hidden), after: text(now.hidden) });
  }
  if (was.slug !== now.slug) {
    found.push({ label: 'Address', before: `/${was.slug ?? ''}`, after: `/${now.slug ?? ''}` });
  }
  walk(was.data, now.data, '', known, found);
  return found;
}

const everywhere = [
  'header',
  'footer',
  'social-link',
  'announcement',
  'theme',
  'movement',
  'sharing',
  'settings',
];
/** The place on the website a change belongs to: the page or project it sits in. */
export function placeOfChange(c: Change, items: Item[]): string {
  const item = c.now ?? c.was;
  if (!item || everywhere.includes(item.kind)) return 'Whole site';
  const inside = item.parent_id ? items.find((i) => i.id === item.parent_id) : undefined;
  if (inside) return titleOf(inside, items);
  if (item.kind === 'page' || item.kind === 'project') return titleOf(item, items);
  return item.kind === 'album' ? 'Gallery' : 'Homepage';
}
export const changeName = (c: Change, items: Item[]) =>
  c.is === 'order'
    ? `Order of ${whatOf(c.now?.kind ?? 'page').toLowerCase()}s`
    : titleOf(c.now ?? c.was, items);

export const photosWithoutWords = ({ draft, media }: Pick<State, 'draft' | 'media'>) => {
  const used = JSON.stringify(draft.map((i) => i.data));
  return media.filter((m) => m.type !== 'file' && !m.description && used.includes(m.id));
};
export const countOf = (items: Item[], kind: 'project' | 'role' | 'photo' | 'milestone') =>
  itemsOf(items, kind).length;
