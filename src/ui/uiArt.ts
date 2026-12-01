// Painted UI pieces (src/art/ui, made by tools/art/import_ui_art.py from the
// project's "UI ART" uploads). Stretchy pieces are drawn as 9-slices: the
// corners keep their shape, the edges and middle stretch. Every helper returns
// null when its art is missing, so callers keep their drawn fallback.

import { Container, NineSliceSprite, Sprite, TilingSprite } from 'pixi.js';
import { T, has } from './assets';

/** Borders in texture pixels: left, top, right, bottom (texture sizes are in import_ui_art.py). */
const SLICE: Record<string, [number, number, number, number]> = {
  btn_green: [72, 0, 72, 0],
  btn_gold: [76, 0, 76, 0],
  btn_red: [80, 0, 80, 0],
  btn_dark: [64, 0, 64, 0],
  btn_disabled: [72, 0, 72, 0],
  tab_on: [44, 0, 44, 0],
  tab_off: [44, 0, 44, 0],
  bar_frame: [44, 0, 44, 0],
  title_banner: [180, 0, 180, 0],
  panel_dark: [110, 110, 110, 110],
  panel_highlight: [110, 110, 110, 110],
  panel_parchment: [90, 90, 90, 90],
  panel_choice: [40, 40, 40, 40],
  rune_tile_selected: [80, 80, 80, 80],
};

export function hasUi(name: string): boolean {
  return has(name);
}

/**
 * A 9-slice piece covering w x h game units, its texture scaled by k
 * (so a corner of c texture pixels is c * k units). Origin top-left.
 */
export function slice(name: string, w: number, h: number, k: number): Container | null {
  if (!has(name)) return null;
  const [l, t, r, b] = SLICE[name];
  const tex = T(name);
  const s = new NineSliceSprite({
    texture: tex,
    leftWidth: l,
    topHeight: t,
    rightWidth: r,
    bottomHeight: b,
    width: Math.max(l + r + 2, w / k),
    height: t + b > 0 ? Math.max(t + b + 2, h / k) : tex.height,
  });
  s.scale.set(k, t + b > 0 ? k : h / tex.height);
  return s;
}

/** A horizontal piece (button, tab, bar frame, ribbon) whose full height is h. Origin top-left. */
export function hslice(name: string, w: number, h: number): Container | null {
  if (!has(name)) return null;
  return slice(name, w, h, h / T(name).height);
}

/**
 * Framed panel: the dark painted panel (corners about `corner` units), or the
 * slim choice row for short panels. Origin top-left.
 */
export function paintedPanel(w: number, h: number, kind: 'dark' | 'highlight' | 'parchment' = 'dark', corner = 30): Container | null {
  if (h < 84 && kind === 'dark') {
    // slim row: the choice-row frame, scaled to the row's height
    return slice('panel_choice', w, h, Math.min(h, 64) / 192);
  }
  const name = `panel_${kind}`;
  return slice(name, w, h, corner / SLICE[name][0]);
}

/** A texture repeated left to right over w x h (bar fills, the top bar). */
export function strip(name: string, w: number, h: number): Container | null {
  if (!has(name)) return null;
  const tex = T(name);
  const s = new TilingSprite({ texture: tex, width: w, height: h });
  s.tileScale.set(h / tex.height);
  return s;
}

/** A fixed piece scaled to w x h, centred. */
export function piece(name: string, w: number, h: number): Sprite | null {
  if (!has(name)) return null;
  const s = new Sprite(T(name));
  s.anchor.set(0.5);
  s.width = w;
  s.height = h;
  return s;
}
