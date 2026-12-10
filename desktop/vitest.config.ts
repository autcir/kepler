import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'src/server/**/*.test.ts',
      'src/renderer/src/command-center/**/*.test.ts',
    ],
    environment: 'node',
    testTimeout: 15000,
  },
});
