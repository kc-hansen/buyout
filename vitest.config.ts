import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/engine/**/*.ts', 'src/bots/**/*.ts'],
      exclude: ['**/*.d.ts'],
      thresholds: {
        // Engine correctness floor per technical-preferences.md
        'src/engine/**/*.ts': {
          statements: 90,
          branches: 90,
        },
      },
    },
  },
});
