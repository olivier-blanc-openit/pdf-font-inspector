import { defineConfig } from 'vitest/config';

/**
 * The PDF analysis is framework-free TypeScript: its tests run in plain Node
 * (they read optional fixture PDFs from disk). Angular component tests run
 * through `ng test`, which excludes this folder.
 */
export default defineConfig({
  test: {
    include: ['src/app/analysis/**/*.spec.ts'],
    environment: 'node',
  },
});
