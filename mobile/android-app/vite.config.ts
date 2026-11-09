import { defineConfig } from 'vite';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) },
    dedupe: ['react', 'react-dom', '@tanstack/react-router', '@tanstack/react-query'],
  },
  plugins: [
    tanstackStart({
      spa: { enabled: true, maskPath: '/', prerender: { outputPath: '/index.html' } },
      router: { routesDirectory: './src/routes', generatedRouteTree: './src/routeTree.gen.ts' },
    }),
    react(),
    tailwindcss(),
  ],
});