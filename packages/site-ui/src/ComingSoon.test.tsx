import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ComingSoon } from './ComingSoon';

test('the page can be turned into HTML without a browser', () => {
  const html = renderToString(<ComingSoon />);
  expect(html).toContain('<h1');
  expect(html).toContain('Hussain Ashraf');
});
