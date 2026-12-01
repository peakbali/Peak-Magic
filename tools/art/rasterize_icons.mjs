// Renders public/icons/app_icon.svg to the PNG sizes the web app and Android need.
// Usage: node tools/art/rasterize_icons.mjs   (needs Playwright's Chromium)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

const svg = readFileSync('public/icons/app_icon.svg', 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();

async function render(size, pad = 0, round = false) {
  const inner = size - pad * 2;
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">
    <div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;background:${pad ? '#07050f' : 'transparent'};${round ? 'border-radius:50%;overflow:hidden' : ''}">
    <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg style="width:${inner}px;height:${inner}px" `)}</div></div></body></html>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', await render(192));
writeFileSync('public/icons/icon-512.png', await render(512));
// maskable: the star and peaks already sit inside the 80% safe circle
writeFileSync('public/icons/icon-maskable-512.png', await render(512));
writeFileSync('public/icons/apple-touch-icon.png', await render(180));
writeFileSync('public/favicon.png', await render(64));

// Android launcher icons (Capacitor project)
const res = 'android/app/src/main/res';
if (existsSync(res)) {
  const dens = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
  for (const [d, s] of Object.entries(dens)) {
    writeFileSync(`${res}/mipmap-${d}/ic_launcher.png`, await render(s));
    writeFileSync(`${res}/mipmap-${d}/ic_launcher_round.png`, await render(s, 0, true));
    // adaptive foreground is 108dp with a 72dp safe zone
    const fg = Math.round((s * 108) / 48);
    writeFileSync(`${res}/mipmap-${d}/ic_launcher_foreground.png`, await render(fg, Math.round(fg * 0.17)));
  }
}
await browser.close();
console.log('icons written');
