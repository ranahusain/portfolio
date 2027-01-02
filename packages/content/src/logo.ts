/** The first letters of a name: "Hussain Ashraf" is "HA". */
export const lettersOf = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** The logo, 52 by 52: an H, made by two cuts in the leaf shape of the site. */
export const leafBlock =
  'M18 0h1v17a2 2 0 0 0 2 2h3a9 9 0 0 0 9-9V0h14a5 5 0 0 1 5 5v29a18 18 0 0 1-18 18h-1V35a2 2 0 0 0-2-2h-3a9 9 0 0 0-9 9v10H5a5 5 0 0 1-5-5V18A18 18 0 0 1 18 0Z';

/** The logo belongs to these letters. Every other name shows its own letters. */
export const hasLogo = (name: string) => lettersOf(name) === 'HA';
