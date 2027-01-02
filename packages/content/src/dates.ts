import { z } from 'zod';

const seasons = ['spring', 'summer', 'autumn', 'winter'] as const;

/** A date as exact as it is known: a month, a season, or only a year. */
export const when = z
  .strictObject({
    year: z.int().min(1950).max(2100),
    month: z.int().min(1).max(12).optional(),
    season: z.enum(seasons).optional(),
  })
  .refine((d) => !(d.month && d.season), 'Choose a month or a season, not both');
export type When = z.infer<typeof when>;

const months =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
const shortMonths = 'Jan Feb March April May June July Aug Sept Oct Nov Dec'.split(' ');

export function dateText(d: When, length: 'long' | 'short' = 'long'): string {
  if (d.month) return `${(length === 'long' ? months : shortMonths)[d.month - 1]} ${d.year}`;
  if (d.season) return `${d.season[0]?.toUpperCase()}${d.season.slice(1)} ${d.year}`;
  return String(d.year);
}

/** "15 June 2027", or "June 2027" for the first day of a month. */
export function dayName(day: string): string {
  const [year = 0, month = 1, date = 1] = day.split('-').map(Number);
  return `${date === 1 ? '' : `${date} `}${months[month - 1]} ${year}`;
}

/** "June to August 2025", "June 2026 to now". Empty when the start is not known. */
export function rangeText(start: When | null, end: When | 'now' | null): string {
  if (!start) return '';
  if (end === 'now') return `${dateText(start)} to now`;
  if (!end || dateText(end) === dateText(start)) return dateText(start);
  const sameYear = start.year === end.year && start.month && end.month;
  return `${sameYear ? months[(start.month ?? 1) - 1] : dateText(start)} to ${dateText(end)}`;
}

/** The day it is now in a time zone, such as "2027-06-01". */
export const dayIn = (timeZone: string) => new Date().toLocaleDateString('en-CA', { timeZone });
/** The same for months, to compare with dateOrder. */
export const monthOrder = (day: string) => Number(day.slice(0, 4)) * 100 + Number(day.slice(5, 7));

/** For sorting. A year alone comes first in its year. */
export function dateOrder(d: When): number {
  const month = d.month ?? (d.season ? seasons.indexOf(d.season) * 3 + 3 : 0);
  return d.year * 100 + month;
}
