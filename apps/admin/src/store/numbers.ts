/** Example numbers for the design of "Visitor numbers". Nothing here was measured. */
const counts = [
  4, 6, 5, 9, 7, 8, 6, 10, 12, 9, 11, 8, 13, 15, 10, 12, 9, 14, 11, 16, 13, 12, 18, 15, 14, 19, 16,
  17, 21, 18,
];
const day = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const from = (daysAgo: number) => day.format(new Date(Date.now() - daysAgo * 86_400_000));

export const visitors = counts.map((count, i) => ({
  day: from(counts.length - 1 - i),
  count,
}));
const month = new Intl.DateTimeFormat('en-GB', { month: 'short' });
export const visitorsByMonth = [40, 62, 58, 95, 110, 120, 154, 180, 205, 238, 290, 358].map(
  (count, i) => {
    const d = new Date();
    return { day: month.format(new Date(d.getFullYear(), d.getMonth() - 11 + i, 1)), count };
  },
);
export const sources = [
  ['LinkedIn', 152],
  ['Direct', 88],
  ['GitHub', 61],
  ['Google', 45],
  ['Other', 12],
] as const;
export const views = [
  ['Jawab Aya?', 134],
  ['ScholarMap', 87],
  ['Spotify Clone', 42],
  ['Skills', 31],
] as const;
export const countries = [
  ['Pakistan', 141],
  ['United States', 72],
  ['Germany', 48],
  ['United Kingdom', 39],
  ['Other countries', 58],
] as const;
export const actions = [
  ['Resume downloads', 18],
  ['Messages sent', 5],
  ['Demo links opened', 46],
  ['Code links opened', 33],
] as const;
