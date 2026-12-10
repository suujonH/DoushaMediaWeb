import { defineConfig } from 'vitest/config';

/**
 * Unit tests only cover framework-agnostic modules, so the full Vite app config isn't needed here
 */
export default defineConfig({
  test: {
    include: ['test/**/*.spec.ts'],
    environment: 'node'
  }
});
