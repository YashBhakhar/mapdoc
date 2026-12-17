import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __MAPDOC_VERSION__: JSON.stringify('0.0.0-test') },
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 30000,
  },
});
