import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/database/**/*.test.ts'],
    environment: 'node',
    // Both database suites intentionally reset the same disposable localhost
    // database in beforeAll. Keep file-level setup serialized to avoid DDL
    // deadlocks while preserving normal test parallelism elsewhere.
    fileParallelism: false,
    testTimeout: 30_000,
  },
});
