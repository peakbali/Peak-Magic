// Renders public/icons/app_icon.svg to the PNG sizes the web app and Android need,
// plus the Android adaptive icon layers and the launch splash (title castle art).
// Usage: node tools/art/rasterize_icons.mjs   (needs Playwright's Chromium)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

const svg = readFileSync('public/icons/app_icon.svg', 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();

async function shot(w, h, html) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0;background:transparent">${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
}

/** The whole icon (sky, peaks, star) as one square picture. */
async function render(size, pad = 0, round = false) {
  const inner = size - pad * 2;
  return shot(size, size, `
    <div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;background:${pad ? '#07050f' : 'transparent'};${round ? 'border-radius:50%;overflow:hidden' : ''}">
    <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg style="width:${inner}px;height:${inner}px" `)}</div></div>`);
}

// --- Adaptive icon layers (Android 8+) ---------------------------------------
// The icon is split so the launcher can mask it to any shape: the sky is the
// full-bleed background, the star and peaks float on a transparent foreground.
const defs = svg.match(/<defs>.*<\/defs>/)[0];
const stars = (svg.match(/<circle [^>]*fill="#fff"[^>]*\/>/g) ?? []).join('');
const glow = svg.match(/<circle [^>]*url\(#glow\)[^>]*\/>/)[0];
const shapes = (svg.match(/<path d="M(110|230|512|564)[^>]*\/>/g) ?? []).join('');
// Peaks are cut flat at the old ground line so they don't spill under the mask.
const art = `<clipPath id="ground"><rect x="0" y="0" width="1024" height="890"/></clipPath><g clip-path="url(#ground)">${shapes}</g>`;
const layer = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${defs}${body}</svg>`;
const bgSvg = layer(`<rect width="1024" height="1024" fill="url(#sky)"/>${stars}`);
const fgSvg = layer(`${glow}${art}`);
// Themed (monochrome) icon for Android 13+: the same silhouette in one colour.
const monoSvg = layer(art.replace(/fill="[^"]*"/g, 'fill="#fff"').replace(/stroke="[^"]*"/g, 'stroke="#fff"'));

/** A layer is 108dp square; launchers only promise the middle 66dp circle,
 *  so the art (about 820 of 1024 units wide) is drawn at `scale` of the layer. */
async function layerPng(size, s, scale) {
  const inner = Math.round(size * scale);
  return shot(size, size, `<div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center">
    <div style="width:${inner}px;height:${inner}px">${s.replace('<svg ', `<svg style="width:${inner}px;height:${inner}px;display:block" `)}</div></div>`);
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

mkdirSync('public/icons', { recursive: true });
writeFileSync('public/icons/icon-192.png', await render(192));
writeFileSync('public/icons/icon-512.png', await render(512));
// maskable: the star and peaks already sit inside the 80% safe circle
writeFileSync('public/icons/icon-maskable-512.png', await render(512));
writeFileSync('public/icons/apple-touch-icon.png', await render(180));
writeFileSync('public/favicon.png', await render(64));

// Android launcher icons and splash (Capacitor project)
const res = 'android/app/src/main/res';
if (existsSync(res)) {
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(dens)) {
    const s = 48 * k;
    writeFileSync(`${res}/mipmap-${d}/ic_launcher.png`, await render(s));
    writeFileSync(`${res}/mipmap-${d}/ic_launcher_round.png`, await render(s, 0, true));
    const fg = 108 * k;
    writeFileSync(`${res}/mipmap-${d}/ic_launcher_background.png`, await layerPng(fg, bgSvg, 1));
    writeFileSync(`${res}/mipmap-${d}/ic_launcher_foreground.png`, await layerPng(fg, fgSvg, 0.56));
    writeFileSync(`${res}/mipmap-${d}/ic_launcher_monochrome.png`, await layerPng(fg, monoSvg, 0.56));
    // portrait splash is 320x480 at mdpi; landscape is the same turned
    const pw = Math.round(320 * k), ph = Math.round(480 * k);
    const port = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] }[d] ?? [pw, ph];
    writeFileSync(`${res}/drawable-port-${d}/splash.png`, await splash(port[0], port[1]));
    writeFileSync(`${res}/drawable-land-${d}/splash.png`, await splash(port[1], port[0]));
  }
  writeFileSync(`${res}/drawable/splash.png`, await splash(480, 320));
}
await browser.close();
console.log('icons written');
