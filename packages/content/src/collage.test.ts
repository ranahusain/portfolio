import { expect, test } from 'vitest';
import { collageRows } from './collage.ts';

test('every photo of a collage has one place', () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7, 9, 10]) {
    const places = collageRows(n).flat();
    expect(places.map((p) => p.at)).toEqual(Array.from({ length: n }, (_, i) => i));
  }
});
