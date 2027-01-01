import sharp from 'sharp';
import { expect, test } from 'vitest';
import { hasHidden } from './hidden.ts';

const photo = () =>
  sharp({ create: { width: 64, height: 48, channels: 3, background: '#4a7' } }).withExif({
    IFD0: { Make: 'Phone' },
    IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '24/1 51/1 36/1' },
  });
const plain = () => sharp({ create: { width: 64, height: 48, channels: 3, background: '#4a7' } });

test.each(['jpeg', 'png', 'webp'] as const)('finds the place inside a %s', async (type) => {
  const withPlace = await photo()[type]().toBuffer();
  const without = await plain()[type]().toBuffer();
  expect(await hasHidden(new Blob([new Uint8Array(withPlace)]))).toBe(true);
  expect(await hasHidden(new Blob([new Uint8Array(without)]))).toBe(false);
});

test('something that is not a picture counts as not safe', async () => {
  expect(await hasHidden(new Blob(['hello, this is text']))).toBe(true);
});
