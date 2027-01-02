import { type Colours, isDark, mix, onForest, onPollen } from './contrast.ts';
import type { Content } from './schemas.ts';

const theme = (name: string, codes: string) => {
  const names = 'paper mist sage-light stone sage moss forest deep pollen ink body'.split(' ');
  const colours = codes.split(' ').map((c, i) => [names[i], `#${c}`]);
  return { name, colours: Object.fromEntries(colours) as Colours };
};
/** The four starting points of the Theme screen. */
export const themes = [
  theme(
    'Natural Modern',
    'FBFAF6 EEF1E8 DDE5D1 E9E2D3 B4C4A4 4F6E4B 1F4431 15301F E9C25A 17251D 46544A',
  ),
  theme('River', 'F7FAFA E6EFF0 D3E3E4 E6E3DA A3C1C5 3F6E78 173F4A 0F2C34 E8A66B 14262B 43555A'),
  theme('Clay', 'FBF8F4 F4EAE2 EBD9CB E6DCCB D2AE96 9A5B41 4A2A20 331C15 7D8F6A 2A1A14 5B4840'),
  theme(
    'Night garden',
    '121C16 18251D 1E2E24 2A3328 3F5A45 7FA27A DDE5D1 C9D6BC E9C25A F4F6EE C6D3BE',
  ),
] as const;

/** The styles of the website already have this look, so it needs no extra lines. */
const isOriginal = (t: Content<'theme'>) =>
  Object.entries(t.colours).every(
    ([name, code]) => themes[0].colours[name as keyof Colours] === code,
  ) &&
  t.fonts === 'hedvig-instrument' &&
  t.size === 'normal' &&
  t.corners === 'leaf' &&
  t.cornerStrength === 'medium' &&
  t.shadow === 'soft' &&
  t.space === 'normal';

const corners = {
  leaf: null,
  soft: { button: '14px', field: '10px', card: '20px' },
  square: { button: '2px', field: '2px', card: '2px' },
};
const strength = { small: 0.6, medium: 1, large: 1.5 };
const shadows = {
  flat: 'none',
  soft: null,
  stronger: '0 4px 8px rgb(31 68 49 / 0.1), 0 28px 70px rgb(31 68 49 / 0.32)',
};
const sizes = { smaller: '94%', normal: '100%', larger: '108%' };

const fonts = {
  'hedvig-instrument': null,
  'fraunces-figtree': ['Fraunces Variable', 'Figtree Variable'],
  'newsreader-public': ['Newsreader Variable', 'Public Sans Variable'],
};

/** The chosen theme, as the website would read it. */
export function themeCss(theme: Content<'theme'> | undefined): string {
  if (!theme || isOriginal(theme)) return '';
  const lines = Object.entries(theme.colours).map(([name, code]) => `--color-${name}:${code}`);
  const { colours } = theme;
  const pair = fonts[theme.fonts];
  if (pair)
    lines.push(`--font-heading:"${pair[0]}",Georgia,serif`, `--font-text:"${pair[1]}",sans-serif`);
  // A dark theme turns the light and dark sections around, so their text and lines turn too.
  if (isDark(colours)) {
    const text = onForest(colours);
    lines.push(
      `--color-on-dark:${text}`,
      `--color-on-dark-soft:${mix(text, colours.forest, 0.18)}`,
      `--color-line-dark:${mix(text, colours.forest, 0.65)}`,
      `--color-line-soft:${mix(colours.paper, colours.ink, 0.25)}`,
      `--color-white:${mix(colours.paper, colours.ink, 0.1)}`,
    );
  }
  const highlight = onPollen(colours);
  const shape = corners[theme.corners];
  const s = strength[theme.cornerStrength];
  const leaf = { button: [24, 6], field: [16, 6], card: [40, 8] };
  for (const name of ['button', 'field', 'card'] as const) {
    const [big = 0, small = 0] = leaf[name];
    if (shape) lines.push(`--leaf-${name}:${shape[name]}`);
    else if (s !== 1) lines.push(`--leaf-${name}:${big * s}px ${small}px`);
  }
  const shadow = shadows[theme.shadow];
  if (shadow) lines.push(`--shadow:${shadow}`);
  const space = { tighter: 0.7, normal: 1, wider: 1.3 }[theme.space];
  if (space !== 1) lines.push(`--spread:${space}`);
  const pollen =
    highlight === colours.ink
      ? ''
      : `[data-tone="pollen"]{--color-ink:${highlight};--soft:${highlight};--accent:${highlight};color:${highlight}}`;
  return `:root{${lines.join(';')}}html{font-size:${sizes[theme.size]}}${pollen}`;
}
