// Painted UI pieces (src/art/ui, made by tools/art/import_ui_art.py from the
// project's "UI ART" uploads). Stretchy pieces are drawn as 9-slices: the
// corners keep their shape, the edges and middle stretch. Every helper returns
// null when its art is missing, so callers keep their drawn fallback.

import { Container, NineSliceSprite, Rectangle, Sprite, Texture, TilingSprite } from 'pixi.js';
import { T, has } from './assets';

/** Borders in texture pixels: left, top, right, bottom (texture sizes are in import_ui_art.py). */
const SLICE: Record<string, [number, number, number, number]> = {
  btn_green: [88, 0, 88, 0],
  btn_gold: [98, 0, 98, 0],
  btn_red: [88, 0, 88, 0],
  btn_dark: [92, 0, 92, 0],
  btn_disabled: [96, 0, 96, 0],
  tab_on: [42, 0, 42, 0],
  tab_off: [42, 0, 42, 0],
  bar_frame: [100, 0, 100, 0],
  title_banner: [236, 0, 236, 0],
  panel_dark: [110, 110, 110, 110],
  panel_open: [110, 110, 110, 110],
  panel_highlight: [110, 110, 110, 110],
  panel_parchment: [90, 90, 90, 90],
  panel_choice: [40, 40, 40, 40],
  rune_tile_selected: [76, 76, 76, 76],
  // main menu frame (tools/art/import_menu_frame.py, Khen 2026-12-18)
  nav_tab_on: [56, 56, 56, 56],
  nav_tab_off: [52, 52, 52, 52],
};

/**
 * Where text may go inside a horizontal piece drawn h units tall: the width of
 * each end cap and the vertical centre of the plain face (as a share of h).
 * Measured on the textures (the ribbon's plank sits above its tails).
 */
const FACE: Record<string, { cap: number; cy: number }> = {
  btn_green: { cap: 88, cy: 0.49 },
  btn_gold: { cap: 98, cy: 0.5 },
  btn_red: { cap: 88, cy: 0.49 },
  btn_dark: { cap: 92, cy: 0.5 },
  btn_disabled: { cap: 96, cy: 0.5 },
  tab_on: { cap: 42, cy: 0.5 },
  tab_off: { cap: 42, cy: 0.5 },
  title_banner: { cap: 236, cy: 0.4 },
};

/** Cap width (game units) and face centre (units from the top) of a horizontal piece drawn h tall. */
export function face(name: string, h: number): { cap: number; cy: number } {
  const f = FACE[name];
  if (!f || !has(name)) return { cap: 10, cy: h / 2 };
  return { cap: (f.cap * h) / T(name).height, cy: f.cy * h };
}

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
 * slim choice row for short panels. 'open' is the dark one with a see-through
 * fill. Origin top-left.
 */
export function paintedPanel(w: number, h: number, kind: 'dark' | 'open' | 'highlight' | 'parchment' = 'dark', corner = 30): Container | null {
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

/**
 * A long ornamental line with a boss in the middle (menu_line, menu_rail) drawn
 * w x h, centred on x = 0, top at y = 0. Only the two arms stretch; the middle
 * `mid` share of the texture (the flourish) keeps its shape.
 */
export function centreLine(name: string, w: number, h: number, mid: number): Container | null {
  if (!has(name)) return null;
  const tex = T(name);
  const tw = tex.frame.width;
  const th = tex.frame.height;
  const mw = Math.round(tw * mid);
  const aw = Math.floor((tw - mw) / 2);
  const k = h / th;
  const part = (x: number, pw: number): Sprite => new Sprite(new Texture({ source: tex.source, frame: new Rectangle(tex.frame.x + x, tex.frame.y, pw, th) }));
  const c = new Container();
  const boss = part(aw, mw);
  boss.scale.set(k);
  boss.x = (-mw * k) / 2;
  const arm = Math.max(0, (w - mw * k) / 2) + 1;
  const left = part(0, aw);
  left.width = arm;
  left.height = h;
  left.x = boss.x - arm + 1;
  const right = part(tw - aw, aw);
  right.width = arm;
  right.height = h;
  right.x = boss.x + mw * k - 1;
  c.addChild(left, right, boss);
  return c;
}
