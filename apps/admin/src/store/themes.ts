import type { Item } from './types.ts';

const theme = (name: string, codes: string) => {
  const names = 'paper mist sage-light stone sage moss forest deep pollen ink body'.split(' ');
  const colours = codes.split(' ').map((c, i) => [names[i], `#${c}`]);
  return { name, colours: Object.fromEntries(colours) as Item<'theme'>['data']['colours'] };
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
