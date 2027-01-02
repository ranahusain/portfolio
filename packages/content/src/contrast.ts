import type { Content } from './schemas.ts';

export type Colours = Content<'theme'>['colours'];
export type ColourName = keyof Colours;

export const colourNames: [name: ColourName, text: string, use: string][] = [
  ['paper', 'Paper', 'Page background'],
  ['mist', 'Mist', 'Quiet sections'],
  ['sage-light', 'Sage light', 'Timeline, photo spaces'],
  ['stone', 'Stone', 'Photo spaces'],
  ['sage', 'Sage', 'Shapes and stems'],
  ['moss', 'Moss', 'Small accents'],
  ['forest', 'Forest', 'Buttons, dark sections'],
  ['deep', 'Deep', 'Form fields'],
  ['pollen', 'Pollen', 'One highlight'],
  ['ink', 'Ink', 'Headings'],
  ['body', 'Body', 'Paragraphs'],
];
const nameOf = Object.fromEntries(colourNames.map(([name, text]) => [name, text]));

const parts = (hex: string) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const toHex = (rgb: number[]) =>
  `#${rgb
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`.toUpperCase();

const light = (hex: string) => {
  const [r, g, b] = parts(hex).map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** From 1, the same colour, to 21, black on white. Text needs 4.5. */
export function contrast(a: string, b: string): number {
  const [low = 0, high = 0] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}
export const enough = 4.5;
export const mix = (a: string, b: string, part: number) => {
  const to = parts(b);
  return toHex(parts(a).map((v, i) => v + ((to[i] ?? v) - v) * part));
};

/** The nearest shade of a colour that can be read together with another one. */
export function closest(colour: string, beside: string): string {
  const to = light(beside) > 0.3 ? '#000000' : '#FFFFFF';
  for (let part = 0; part < 1; part += 0.02) {
    const next = mix(colour, to, part);
    if (contrast(next, beside) >= enough) return next;
  }
  return to;
}

const white = '#F4F6EE';
export const isDark = (c: Colours) => light(c.paper) < 0.2;
/** The text on Forest and Deep. It turns dark in a dark theme, where those two are light. */
export const onForest = (c: Colours) => (isDark(c) ? c.paper : white);
export const onPollen = (c: Colours) =>
  contrast(c.ink, c.pollen) >= contrast(c.paper, c.pollen) ? c.ink : c.paper;

export type Unread = {
  /** The colour to change. */
  name: ColourName;
  text: string;
  /** The colour it stands beside. */
  beside: string;
};
/** Pairs of text and background that are too close to each other. */
export function unreadable(c: Colours): Unread[] {
  const pairs: [name: ColourName, beside: string, text: string][] = [
    ['forest', onForest(c), `${isDark(c) ? 'Dark' : 'White'} text on ${nameOf.forest}`],
    ['deep', onForest(c), `${isDark(c) ? 'Dark' : 'White'} text on ${nameOf.deep}`],
    ['ink', c.paper, `${nameOf.ink} text on ${nameOf.paper}`],
    ['body', c.paper, `${nameOf.body} text on ${nameOf.paper}`],
    ['moss', c.paper, `${nameOf.moss} text on ${nameOf.paper}`],
    ['pollen', onPollen(c), `Text on ${nameOf.pollen}`],
  ];
  return pairs.flatMap(([name, beside, text]) =>
    contrast(c[name], beside) < enough ? [{ name, text, beside }] : [],
  );
}

/* Hue, strength and brightness, for the colour picker. */
export function toHsv(hex: string): [h: number, s: number, v: number] {
  const [r, g, b] = parts(hex).map((v) => v / 255) as [number, number, number];
  const high = Math.max(r, g, b);
  const wide = high - Math.min(r, g, b);
  let h = 0;
  if (wide) {
    if (high === r) h = ((g - b) / wide + 6) % 6;
    else if (high === g) h = (b - r) / wide + 2;
    else h = (r - g) / wide + 4;
  }
  return [h * 60, high ? wide / high : 0, high];
}
export function fromHsv(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255;
  };
  return toHex([f(5), f(3), f(1)]);
}
