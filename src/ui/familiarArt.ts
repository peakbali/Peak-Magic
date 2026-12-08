// Familiar badges. Until the familiars have their own paintings, each one is a
// round badge in its colour with the icon of the status or keyword it gives
// (data/familiars.json "glyph"), plus a little paw so it reads as a creature.

import { Container, Graphics, Sprite } from 'pixi.js';
import { FAMILIAR_BY_ID } from '../game/data';
import { T, has } from './assets';
import { hex } from './theme';

/** A familiar badge `size` px across, centred on 0,0. */
export function familiarBadge(id: string, size: number): Container {
  const f = FAMILIAR_BY_ID[id];
  const c = new Container();
  const col = hex(f?.color ?? '#e0b25a');
  const r = size / 2;
  const g = new Graphics();
  g.circle(0, 0, r).fill(0x15100c).stroke({ width: Math.max(2, size * 0.06), color: col });
  g.circle(0, 0, r * 0.84).fill({ color: col, alpha: 0.18 });
  c.addChild(g);
  const glyph = f ? `icon_${f.glyph}` : '';
  if (glyph && has(glyph)) {
    const s = new Sprite(T(glyph));
    s.anchor.set(0.5);
    s.width = s.height = size * 0.6;
    s.y = -size * 0.02;
    c.addChild(s);
  }
  // a small paw on the rim
  const p = new Graphics();
  const k = size / 64;
  p.circle(0, 0, 9 * k).fill(col).stroke({ width: 1.5 * k, color: 0x15100c });
  p.ellipse(0, 1.6 * k, 3.4 * k, 2.6 * k).fill(0x15100c);
  for (const [x, y] of [[-3.6, -2.6], [-1.2, -4.4], [1.2, -4.4], [3.6, -2.6]]) p.circle(x * k, y * k, 1.15 * k).fill(0x15100c);
  p.position.set(r * 0.72, r * 0.72);
  c.addChild(p);
  return c;
}

/** "every turn", "every 2nd turn", or "" for familiars that don't act on a turn. */
export function everyText(every: number): string {
  if (every <= 0) return '';
  if (every === 1) return 'every turn';
  return `every ${every === 2 ? '2nd' : every === 3 ? '3rd' : `${every}th`} turn`;
}
