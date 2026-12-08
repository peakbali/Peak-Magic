import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

// base './' keeps every asset path relative, so the same build works on
// GitHub Pages (/Peak-Magic/) and inside a Capacitor Android app.
const build = process.env.BUILD_ID || new Date().toISOString().slice(0, 10);

/** Stamps the build id into dist/sw.js, so each build's service worker is new and drops the old cache. */
const stampServiceWorker = (): Plugin => {
  let outDir = 'dist';
  return {
    name: 'stamp-sw',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const f = resolve(outDir, 'sw.js');
      if (!existsSync(f)) return;
      const stamp = `${build}-${Date.now().toString(36)}`.replace(/[^\w.-]/g, '');
      writeFileSync(f, readFileSync(f, 'utf8').replace('__SW_BUILD__', stamp));
    },
  };
};

export default defineConfig({
  base: './',
  plugins: [stampServiceWorker()],
  define: { __BUILD__: JSON.stringify(build) },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/**/*.test.ts'] },
});
