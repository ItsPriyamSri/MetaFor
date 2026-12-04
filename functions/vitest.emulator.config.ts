import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config';

// Tests that need the Firestore emulator; run via `npm run test:emulator`.
export default mergeConfig(
  base,
  defineConfig({
    test: {
      include: ['test/emulator/**/*.test.ts'],
      fileParallelism: false,
      testTimeout: 20_000,
    },
  }),
);
