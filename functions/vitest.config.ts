import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    // shared/ has no node_modules of its own; resolve its bare imports from this package.
    alias: { zod: fileURLToPath(new URL('./node_modules/zod', import.meta.url)) },
  },
  test: {
    globals: true,
    include: ['test/unit/**/*.test.ts'],
  },
});
