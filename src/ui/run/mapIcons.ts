// Ink-stamp icons and the parchment sheet for the map screen, drawn in code.
// Each icon can be swapped for real art: drop map_<kind>.png (or
// map_gather_<spot>.png) into src/art/map/ and it is used instead.

import { CanvasSource, Container, Graphics, Sprite, Text, Texture } from 'pixi.js';
import type { NodeKind } from '../../game/run';
import { T as artT, has as artHas } from '../assets';
import { FONT_HEAD } from '../theme';

/** Ink colours: dark brown for most stamps, a few accent inks like the reference. */
export const INK = {
  base: 0x2b1d14,
  elite: 0x8a1f24,
  rest: 0xa8361a,
  shop: 0x6b4a12,
  gather: 0x2f5a2a,
  familiar: 0x4a2a7a,
  paper: 0xead9b3,
};

export function inkFor(kind: NodeKind): number {
  return kind === 'elite' ? INK.elite : kind === 'rest' ? INK.rest : kind === 'shop' ? INK.shop : kind === 'gather' ? INK.gather : kind === 'familiar' ? INK.familiar : INK.base;
}

/** An icon of `size` px centred on 0,0. Uses src/art/map art when present. */
export function mapIcon(kind: NodeKind, size: number, spot?: string): Container {
  const art = kind === 'gather' && spot && artHas(`map_gather_${spot}`) ? `map_gather_${spot}` : artHas(`map_${kind}`) ? `map_${kind}` : '';
  if (art) {
    const c = new Container();
    const s = new Sprite(artT(art));
    s.anchor.set(0.5);
    // the painted badges spend their edge on a brass rim, so they are drawn a bit bigger than the ink stamps
    s.width = s.height = size * 1.25;
    c.addChild(s);
    return c;
  }
  const c = new Container();
  const g = new Graphics();
  c.addChild(g);
  const k = size / 40; // icons are drawn in a 40 x 40 box
  g.scale.set(k);
  const ink = inkFor(kind);
  switch (kind) {
    case 'fight':
      sword(g, -1, ink);
      sword(g, 1, ink);
      break;
    case 'elite':
      skull(g, ink);
      break;
    case 'event': {
      g.circle(0, 0, 16).fill(0xb89a62).stroke({ width: 2.5, color: ink });
      const q = new Text({ text: '?', style: { fontFamily: FONT_HEAD, fontSize: 26 * k, fill: ink } });
      q.anchor.set(0.5);
      q.y = 1 * k;
      c.addChild(q);
      break;
    }
    case 'rest':
      fire(g, ink);
      break;
    case 'shop':
      pouch(g, ink);
      break;
    case 'gather':
      if (spot === 'ore') crystal(g, ink);
      else if (spot === 'pond') drop(g, ink);
      else if (spot === 'bookshelf') book(g, ink);
      else leaf(g, ink);
      break;
    case 'boss':
      crown(g, INK.base);
      break;
    case 'familiar':
      paw(g, ink);
      break;
  }
  return c;
}

function paw(g: Graphics, ink: number): void {
  // a paw print: a big pad and four toes
  g.moveTo(0, -2).bezierCurveTo(9, -2, 14, 8, 11, 13).bezierCurveTo(8, 18, 3, 15, 0, 15).bezierCurveTo(-3, 15, -8, 18, -11, 13).bezierCurveTo(-14, 8, -9, -2, 0, -2).fill(ink);
  g.ellipse(-13, -6, 4.2, 5.4).fill(ink);
  g.ellipse(-5, -14, 4.4, 5.8).fill(ink);
  g.ellipse(5, -14, 4.4, 5.8).fill(ink);
  g.ellipse(13, -6, 4.2, 5.4).fill(ink);
}

function sword(g: Graphics, side: 1 | -1, ink: number): void {
  // a blade from bottom-left to top-right (mirrored for the other side)
  const p = (x: number, y: number): [number, number] => {
    const a = (side * Math.PI) / 4;
    return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
  };
  const poly = (pts: [number, number][]): void => {
    g.poly(pts.flatMap(([x, y]) => p(x, y))).fill(ink);
  };
  poly([[-2.6, 8], [-2.6, -12], [0, -17], [2.6, -12], [2.6, 8]]); // blade
  poly([[-7, 8], [7, 8], [7, 11], [-7, 11]]); // guard
  poly([[-1.8, 11], [1.8, 11], [1.8, 17], [-1.8, 17]]); // grip
  const [px, py] = p(0, 19);
  g.circle(px, py, 2.6).fill(ink);
  // a pale edge line on the blade so the two read apart
  const [ax, ay] = p(0, 6);
  const [bx, by] = p(0, -13);
  g.moveTo(ax, ay).lineTo(bx, by).stroke({ width: 1, color: INK.paper, alpha: 0.7 });
}

function skull(g: Graphics, ink: number): void {
  // horns
  g.moveTo(-9, -8).bezierCurveTo(-20, -10, -21, -20, -16, -21).bezierCurveTo(-15, -15, -11, -13, -5, -13).fill(ink);
  g.moveTo(9, -8).bezierCurveTo(20, -10, 21, -20, 16, -21).bezierCurveTo(15, -15, 11, -13, 5, -13).fill(ink);
  g.circle(0, -2, 13).fill(ink);
  g.roundRect(-8, 6, 16, 11, 3).fill(ink);
  g.ellipse(-5, -2, 4, 4.5).fill(INK.paper);
  g.ellipse(5, -2, 4, 4.5).fill(INK.paper);
  g.poly([0, 3, -2, 7, 2, 7]).fill(INK.paper);
  for (const x of [-4, 0, 4]) g.rect(x - 0.8, 11, 1.6, 6).fill(INK.paper);
}

function fire(g: Graphics, ink: number): void {
  // logs
  g.roundRect(-15, 10, 30, 5, 2.5).fill(INK.base);
  g.roundRect(-13, 13, 26, 5, 2.5).fill(INK.base);
  // flames
  g.moveTo(0, -19).bezierCurveTo(10, -8, 13, 0, 9, 7).bezierCurveTo(6, 11, -6, 11, -9, 7).bezierCurveTo(-13, 0, -6, -6, -4, -12).bezierCurveTo(-2, -6, 0, -6, 0, -19).fill(ink);
  g.moveTo(1, -5).bezierCurveTo(6, 0, 6, 5, 3, 8).bezierCurveTo(1, 9, -3, 9, -4, 7).bezierCurveTo(-6, 3, -2, 0, 1, -5).fill(INK.paper);
}

function pouch(g: Graphics, ink: number): void {
  g.moveTo(-6, -10).bezierCurveTo(-18, -2, -17, 17, 0, 17).bezierCurveTo(17, 17, 18, -2, 6, -10).fill(ink);
  g.poly([-6, -11, -10, -18, -3, -15, 0, -19, 3, -15, 10, -18, 6, -11]).fill(ink);
  g.roundRect(-8, -12, 16, 3, 1.5).fill(INK.paper);
  g.circle(0, 4, 6).stroke({ width: 2, color: INK.paper });
  g.rect(-0.9, 0, 1.8, 8).fill(INK.paper);
}

function leaf(g: Graphics, ink: number): void {
  g.moveTo(-12, 14).bezierCurveTo(-16, -6, 0, -18, 15, -16).bezierCurveTo(16, 2, 4, 16, -12, 14).fill(ink);
  g.moveTo(-14, 18).lineTo(-9, 11).bezierCurveTo(-2, 2, 4, -4, 10, -11).stroke({ width: 1.8, color: INK.paper, cap: 'round' });
}

function crystal(g: Graphics, ink: number): void {
  g.poly([-4, 16, -13, 4, -9, -12, -2, -18, 6, -12, 12, 3, 5, 16]).fill(ink);
  g.moveTo(-2, -18).lineTo(-1, 16).stroke({ width: 1.4, color: INK.paper, alpha: 0.8 });
  g.moveTo(-9, -12).lineTo(-1, -4).lineTo(6, -12).stroke({ width: 1.4, color: INK.paper, alpha: 0.8 });
}

function drop(g: Graphics, ink: number): void {
  g.moveTo(0, -18).bezierCurveTo(6, -8, 13, -1, 13, 6).bezierCurveTo(13, 13, 7, 17, 0, 17).bezierCurveTo(-7, 17, -13, 13, -13, 6).bezierCurveTo(-13, -1, -6, -8, 0, -18).fill(ink);
  g.moveTo(-7, 5).bezierCurveTo(-7, 10, -4, 12, -1, 12).stroke({ width: 2, color: INK.paper, cap: 'round' });
}

function book(g: Graphics, ink: number): void {
  g.moveTo(0, -10).bezierCurveTo(-6, -15, -13, -15, -17, -13).lineTo(-17, 13).bezierCurveTo(-12, 11, -5, 11, 0, 15).fill(ink);
  g.moveTo(0, -10).bezierCurveTo(6, -15, 13, -15, 17, -13).lineTo(17, 13).bezierCurveTo(12, 11, 5, 11, 0, 15).fill(ink);
  g.moveTo(0, -9).lineTo(0, 14).stroke({ width: 1.6, color: INK.paper });
  for (const y of [-5, 0, 5]) {
    g.moveTo(-13, y - 2).lineTo(-4, y).stroke({ width: 1.2, color: INK.paper, alpha: 0.75 });
    g.moveTo(13, y - 2).lineTo(4, y).stroke({ width: 1.2, color: INK.paper, alpha: 0.75 });
  }
}

function crown(g: Graphics, ink: number): void {
  g.poly([-17, 12, -19, -10, -9, 0, 0, -16, 9, 0, 19, -10, 17, 12]).fill(ink);
  g.rect(-17, 13, 34, 5).fill(ink);
  for (const x of [-19, 0, 19]) g.circle(x, x === 0 ? -17 : -11, 2.6).fill(ink);
  g.circle(0, 5, 3).fill(INK.paper);
}

/**
 * A hand-drawn ink ring (the "visited" mark). `t` from 0 to 1 draws it
 * progressively; the stroke overshoots its start a little like a real pen.
 */
export function drawInkRing(g: Graphics, r: number, t: number, seed: number, color = INK.base, width = 2.6): void {
  g.clear();
  if (t <= 0) return;
  const turns = 1.12;
  const steps = 48;
  const start = (seed % 628) / 100;
  const end = Math.max(2, Math.floor(steps * t));
  for (let i = 0; i <= end; i++) {
    const f = i / steps;
    const a = start + f * Math.PI * 2 * turns;
    const wob = 1 + 0.07 * Math.sin(f * 9 + seed) + 0.05 * f;
    const x = Math.cos(a) * r * wob;
    const y = Math.sin(a) * r * wob * 0.92;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke({ width, color, alpha: 0.85, cap: 'round', join: 'round' });
}

/** Little seeded random for drawing (stable per map). */
export function drawRng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

/** How strongly the paper-toned wash fades a storyline's map painting, so paths and icons stand out (Khen 2026-12-26: was 0.22). */
const MAP_WASH = 0.4;

/** Cover-fits a painting on the sheet, from the top, then lightens it a little. */
function drawPaint(x: CanvasRenderingContext2D, paint: Texture, cw: number, ch: number): void {
  const img = paint.source.resource as CanvasImageSource | undefined;
  if (!img) return;
  const k = Math.max(cw / paint.source.pixelWidth, ch / paint.source.pixelHeight);
  const w = paint.source.pixelWidth * k;
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, (cw - w) / 2, 0, w, paint.source.pixelHeight * k);
  // the wash is the painting's own paper tone, read from its top edge
  const px = x.getImageData(Math.round(cw / 2), 4, 1, 1).data;
  x.globalAlpha = MAP_WASH;
  x.fillStyle = `rgb(${px[0]},${px[1]},${px[2]})`;
  x.fillRect(0, 0, cw, ch);
  x.globalAlpha = 1;
}

/**
 * A tall parchment sheet with stains, fibres and darker torn edges, painted on
 * a canvas once per map screen.
 */
export function parchmentTexture(
  w: number,
  h: number,
  seed: number,
  res = 1.5,
  tint?: { color: string; strength: number } | null,
  /** A storyline's own map, drawn over the paper tone (its colours replace the parchment's). */
  paint?: Texture | null,
): Texture {
  const cw = Math.round(w * res);
  const ch = Math.round(h * res);
  const cv = document.createElement('canvas');
  cv.width = cw;
  cv.height = ch;
  const x = cv.getContext('2d')!;
  const r = drawRng(seed);
  // torn outline
  const edge = (len: number, amp: number): number[] => Array.from({ length: Math.ceil(len / 18) + 1 }, () => (r() - 0.5) * amp);
  const left = edge(ch, 7 * res);
  const right = edge(ch, 7 * res);
  const pad = 6 * res;
  x.beginPath();
  x.moveTo(pad + left[0], 0);
  left.forEach((d, i) => x.lineTo(pad + d, Math.min(ch, (i * 18 * res))));
  x.lineTo(cw - pad + right[right.length - 1], ch);
  for (let i = right.length - 1; i >= 0; i--) x.lineTo(cw - pad + right[i], Math.min(ch, i * 18 * res));
  x.closePath();
  x.save();
  x.clip();
  // base tone
  const base = x.createLinearGradient(0, 0, 0, ch);
  base.addColorStop(0, '#d9c49a');
  base.addColorStop(0.5, '#e6d4ad');
  base.addColorStop(1, '#ddc79c');
  x.fillStyle = base;
  x.fillRect(0, 0, cw, ch);
  if (paint) drawPaint(x, paint, cw, ch);
  // soft stains
  for (let i = 0; i < (cw * ch) / 9000; i++) {
    const px = r() * cw;
    const py = r() * ch;
    const rad = (20 + r() * 90) * res;
    const dark = r() < 0.6;
    const g = x.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, dark ? `rgba(120,88,50,${0.05 + r() * 0.07})` : `rgba(255,246,220,${0.06 + r() * 0.08})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  // fibres
  x.lineWidth = 0.6 * res;
  for (let i = 0; i < (cw * ch) / 2500; i++) {
    const px = r() * cw;
    const py = r() * ch;
    const a = (r() - 0.5) * 0.8;
    const l = (6 + r() * 18) * res;
    x.strokeStyle = `rgba(90,60,30,${0.05 + r() * 0.08})`;
    x.beginPath();
    x.moveTo(px, py);
    x.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
    x.stroke();
  }
  // darker, burnt-looking side edges
  for (const side of [0, 1]) {
    const g = x.createLinearGradient(side ? cw : 0, 0, side ? cw - 40 * res : 40 * res, 0);
    g.addColorStop(0, 'rgba(92,58,26,0.55)');
    g.addColorStop(1, 'rgba(92,58,26,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, cw, ch);
  }
  // storyline hue (storyTint.ts): recolours the sheet but keeps its stains and fibres
  if (tint && tint.strength > 0) {
    x.globalCompositeOperation = 'color';
    x.globalAlpha = Math.min(1, tint.strength);
    x.fillStyle = tint.color;
    x.fillRect(0, 0, cw, ch);
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = 1;
  }
  x.restore();
  // ink-brown outline on the torn edge
  x.strokeStyle = 'rgba(70,44,20,0.65)';
  x.lineWidth = 2 * res;
  x.beginPath();
  left.forEach((d, i) => (i ? x.lineTo(pad + d, i * 18 * res) : x.moveTo(pad + d, 0)));
  x.stroke();
  x.beginPath();
  right.forEach((d, i) => (i ? x.lineTo(cw - pad + d, i * 18 * res) : x.moveTo(cw - pad + d, 0)));
  x.stroke();
  return new Texture({ source: new CanvasSource({ resource: cv, resolution: res }) });
}
