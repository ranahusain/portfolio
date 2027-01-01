import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __CODE__: '"test"' },
  test: { include: ['apps/**/*.test.{ts,tsx}', 'packages/**/*.test.{ts,tsx}', 'db/**/*.test.ts'] },
});
