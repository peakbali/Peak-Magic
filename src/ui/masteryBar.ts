// The 10-box Spell Mastery bar on cards (Khen 2026-12-17): his bronze bar art with
// magenta keyed out, one glowing gold box per Mastery level (M3 = 3 lit boxes).
// Art: src/art/ui/bar_mastery.webp (all 10 boxes dark) and bar_mastery_lit.webp
// (one lit box, drawn over each filled slot). Both are pre-shrunk (Lanczos) to the
// card's thin 29:1 shape at 4 px per unit: squashing the original art on the GPU
// made it blurry (mipmaps pick the level for the squashed axis).

import { Container, Sprite } from 'pixi.js';
import { T, has } from './assets';

/** Slot centres as fractions of the bar art's width / height (measured from the art). */
const SLOTS = [0.0711, 0.1662, 0.2614, 0.3566, 0.4517, 0.5469, 0.6421, 0.7373, 0.8324, 0.9276];
const SLOT_CY = 0.4985;
/** The bar art's height / width. */
export const MASTERY_BAR_ASPECT = 40 / 1160;

/**
 * The bar, centred on (0, 0), `width` x `height` units (the art is baked to this
 * thin shape, so it stays sharp), with `level` (0-10) boxes lit.
 * Never takes taps.
 */
export function masteryBar(level: number, width: number, height = width * MASTERY_BAR_ASPECT): Container {
  const c = new Container();
  c.eventMode = 'none';
  c.label = 'mastery-bar';
  if (!has('bar_mastery')) return c;
  const bar = new Sprite(T('bar_mastery'));
  const kx = width / bar.texture.width;
  const ky = height / bar.texture.height;
  bar.anchor.set(0.5);
  bar.scale.set(kx, ky);
  c.addChild(bar);
  const w = width;
  const h = height;
  const n = Math.max(0, Math.min(10, Math.floor(level)));
  if (has('bar_mastery_lit')) {
    for (let i = 0; i < n; i++) {
      const box = new Sprite(T('bar_mastery_lit'));
      box.anchor.set(0.5);
      box.scale.set(kx, ky);
      box.position.set(-w / 2 + SLOTS[i] * w, -h / 2 + SLOT_CY * h);
      c.addChild(box);
    }
  }
  return c;
}
