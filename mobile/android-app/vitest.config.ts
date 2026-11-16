import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Same shared-source alias as the app build, so tests exercise the website's narration helpers.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) } },
  test: { environment: 'node', include: ['test/**/*.test.ts'] },
});
