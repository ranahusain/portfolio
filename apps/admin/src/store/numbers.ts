import { useCallback, useEffect, useState } from 'react';
import { ask } from './api.ts';
import { itemsOf } from './store.ts';
import type { Item } from './types.ts';

export type Named = {
  id: string;
  code: string;
  name: string;
  path: string;
  opened: number;
  last: string | null;
};
export type Counted = {
  today: string;
  /** The first day with a visitor. */
  since: string | null;
  days: [day: string, visitors: number][];
  /** Visitors in the same time before this. */
  before: number;
  parts: { metric: string; name: string; total: number }[];
  links: Named[];
};
export type Period = 7 | 30 | 365;
export type Point = { day: string; count: number };
export type Bar = readonly [name: string, count: number];

/** The numbers of the last days. They are read again each time the screen opens. */
export function useNumbers(period: Period) {
  const [found, setFound] = useState<Counted | 'waiting' | 'failed'>('waiting');
  const load = useCallback(async () => {
    setFound('waiting');
    setFound(await ask<Counted>(`/numbers/${period}`).catch(() => 'failed' as const));
  }, [period]);
  useEffect(() => void load(), [load]);
  return { found, load, setFound };
}

const dayMs = 86_400_000;
const inWords = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' });
const dayText = inWords({ day: 'numeric', month: 'short' });
const monthText = inWords({ month: 'short' });
export const shortDay = (day: string) => dayText.format(new Date(day));

/** Every day has a point, also the quiet ones. A year has a point for each month. */
export function pointsOf(
  { days, today }: Pick<Counted, 'days' | 'today'>,
  period: Period,
): Point[] {
  const end = Date.parse(today);
  if (period !== 365) {
    const counts = new Map(days);
    return Array.from({ length: period }, (_, i) => {
      const day = new Date(end - (period - 1 - i) * dayMs).toISOString().slice(0, 10);
      return { day: shortDay(day), count: counts.get(day) ?? 0 };
    });
  }
  const now = new Date(end);
  return Array.from({ length: 12 }, (_, i) => {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1));
    const key = month.toISOString().slice(0, 7);
    const count = days.reduce((sum, [day, n]) => (day.startsWith(key) ? sum + n : sum), 0);
    return { day: monthText.format(month), count };
  });
}
export const totalOf = (points: Point[]) => points.reduce((sum, p) => sum + p.count, 0);

/** The biggest few, and the rest together. */
export function top(list: Bar[], most: number, rest: string): Bar[] {
  const sorted = [...list].sort((a, b) => b[1] - a[1]);
  const left = sorted.slice(most).reduce((sum, [, n]) => sum + n, 0);
  return left ? [...sorted.slice(0, most), [rest, left]] : sorted;
}
export const partsOf = ({ parts }: Pick<Counted, 'parts'>, metric: string): Bar[] =>
  parts.filter((p) => p.metric === metric).map((p) => [p.name, p.total]);

const regions = new Intl.DisplayNames('en', { type: 'region' });
/** XX and T1 mean that Cloudflare doesn't know it, such as with Tor. */
export const countryName = (code: string) =>
  /^[A-Z]{2}$/.test(code) && code !== 'XX' ? (regions.of(code) ?? 'Not known') : 'Not known';

/** The name of what is at an address now. A page that is gone keeps its address. */
export function placeName(path: string, draft: Item[]) {
  const slug = path.split('/').pop() ?? '';
  if (path.startsWith('/projects/'))
    return itemsOf(draft, 'project').find((p) => p.slug === slug)?.data.name || path;
  if (path.startsWith('/gallery/'))
    return itemsOf(draft, 'album').find((a) => a.slug === slug)?.data.name || path;
  const page = itemsOf(draft, 'page').find((p) =>
    path === '/' ? p.data.use === 'home' : p.slug === slug,
  );
  return page?.data.name || path;
}
