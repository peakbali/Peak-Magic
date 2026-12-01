import { defineConfig } from 'vite';

// base './' keeps every asset path relative, so the same build works on
// GitHub Pages (/Peak-Magic/) and inside a Capacitor Android app.
const build = process.env.BUILD_ID || new Date().toISOString().slice(0, 10);

export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(build) },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/**/*.test.ts'] },
});
