// Renders the Android launch splash (title castle art and logo).
// The app icon now comes from tools/art/import_app_icon.py (Khen's spellbook painting).
// Usage: node tools/art/rasterize_icons.mjs   (needs Playwright's Chromium)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const browser = await chromium.launch();
const page = await browser.newPage();

async function shot(w, h, html) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0;background:transparent">${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
}

// --- Launch splash (shown before the game loads) ------------------------------
const titleArt = readFileSync('public/art/backgrounds/bg_title.webp').toString('base64');
const fontUrl = 'data:font/woff2;base64,' + readFileSync(resolve('node_modules/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff2')).toString('base64');
async function splash(w, h) {
  const fs = Math.round(h > w ? w * 0.2 : h * 0.17);
  return shot(w, h, `
    <style>
      @font-face { font-family: 'Bebas'; src: url('${fontUrl}') format('woff2'); }
      .t { font-family: 'Bebas'; font-size: ${fs}px; line-height: 0.86; letter-spacing: ${fs * 0.02}px;
           background: linear-gradient(#fff4c8, #f0c46a 45%, #d49a3a 55%, #8a5e22);
           -webkit-background-clip: text; color: transparent;
           -webkit-text-stroke: ${Math.max(2, fs * 0.05)}px #1a0d06; paint-order: stroke fill;
           filter: drop-shadow(0 ${fs * 0.05}px ${fs * 0.08}px rgba(0,0,0,.8)); text-align: center; }
    </style>
    <div style="position:relative;width:${w}px;height:${h}px;overflow:hidden;background:#07050f url(data:image/webp;base64,${titleArt}) center top / cover no-repeat">
      <div style="position:absolute;left:0;right:0;top:${h > w ? '46%' : '60%'}" class="t">PEAK<br>MAGIC</div>
    </div>`);
}

// Android launch splash (Capacitor project)
const res = 'android/app/src/main/res';
if (existsSync(res)) {
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    // portrait splash is 320x480 at mdpi; landscape is the same turned
    const pw = Math.round(320 * k), ph = Math.round(480 * k);
    const port = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] }[d] ?? [pw, ph];
    writeFileSync(`${res}/drawable-port-${d}/splash.png`, await splash(port[0], port[1]));
    writeFileSync(`${res}/drawable-land-${d}/splash.png`, await splash(port[1], port[0]));
  }
  writeFileSync(`${res}/drawable/splash.png`, await splash(480, 320));
}
await browser.close();
console.log('splash written');
