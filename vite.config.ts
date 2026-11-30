import { defineConfig } from 'vite';

// base './' keeps every asset path relative, so the same build works on
// GitHub Pages (/Peak-Magic/) and inside a Capacitor Android app.
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/**/*.test.ts'] },
});
