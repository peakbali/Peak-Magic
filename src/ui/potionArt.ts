// Potion pictures. Real art goes in src/art/potions/potion_<id>.png (square,
// transparent or dark background) and is picked up automatically; until then
// each potion is a drawn flask in its own colour, with bold comic outlines.

import { Container, Graphics, Sprite } from 'pixi.js';
import { POTION_BY_ID } from '../game/potions';
import { T, has } from './assets';
import { C } from './theme';

const INK = 0x120a06;

function hex(c: string | undefined, fallback = 0xe0b25a): number {
  return c ? parseInt(c.replace('#', ''), 16) : fallback;
}

/** Mixes a colour toward white (k > 0) or black (k < 0). */
function shade(c: number, k: number): number {
  const ch = [(c >> 16) & 255, (c >> 8) & 255, c & 255].map((v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)));
  return (ch[0] << 16) | (ch[1] << 8) | ch[2];
}

/** The liquid colour of a potion (splashes, glows). */
export function potionColor(id: string): number {
  return hex(POTION_BY_ID[id]?.color);
}

/** A potion's picture, centred on (0, 0), about `size` across. */
export function potionIcon(id: string, size: number): Container {
  const key = `potion_${id}`;
  if (has(key)) {
    const s = new Sprite(T(key));
    s.anchor.set(0.5);
    s.width = s.height = size;
    return s;
  }
  return drawnFlask(id, size);
}

function drawnFlask(id: string, size: number): Container {
  const def = POTION_BY_ID[id];
  const col = hex(def?.color);
  const u = size / 100;
  const line = Math.max(2, 5 * u);
  const c = new Container();
  const g = new Graphics();
  if (def?.rarity === 'rare') {
    // a soft golden halo for the rare one
    for (let i = 4; i >= 1; i--) g.circle(0, 6 * u, (30 + i * 6) * u).fill({ color: 0xffd060, alpha: 0.08 });
  }
  if (def?.kind === 'throw') {
    // a tall vial: thin neck, long body, rounded bottom
    g.roundRect(-9 * u, -40 * u, 18 * u, 18 * u, 3 * u).fill(shade(col, 0.55)).stroke({ width: line, color: INK });
    g.roundRect(-20 * u, -26 * u, 40 * u, 66 * u, 14 * u).fill(col).stroke({ width: line, color: INK });
    // darker liquid line near the top, and a shadow down the right side
    g.rect(-17 * u, -14 * u, 34 * u, 3 * u).fill({ color: shade(col, -0.35), alpha: 0.9 });
    g.roundRect(6 * u, -10 * u, 10 * u, 46 * u, 5 * u).fill({ color: shade(col, -0.3), alpha: 0.6 });
    g.roundRect(-14 * u, -8 * u, 6 * u, 30 * u, 3 * u).fill({ color: 0xffffff, alpha: 0.6 });
    // cork
    g.roundRect(-11 * u, -50 * u, 22 * u, 13 * u, 3 * u).fill(0xa86a3a).stroke({ width: line * 0.8, color: INK });
    if (id === 'fire_flask') {
      // a lit rag fuse
      g.moveTo(4 * u, -50 * u).quadraticCurveTo(14 * u, -60 * u, 10 * u, -66 * u).stroke({ width: 3 * u, color: 0xf0e0c0 });
      g.circle(10 * u, -68 * u, 6 * u).fill(0xffc030).stroke({ width: line * 0.6, color: INK });
    }
  } else {
    // a round-bottom flask: neck, big round body
    g.roundRect(-11 * u, -40 * u, 22 * u, 26 * u, 3 * u).fill(shade(col, 0.55)).stroke({ width: line, color: INK });
    g.circle(0, 12 * u, 32 * u).fill(col).stroke({ width: line, color: INK });
    // the liquid's surface, a shadow crescent and a white shine
    g.ellipse(0, -6 * u, 24 * u, 5 * u).fill({ color: shade(col, 0.35), alpha: 0.9 });
    g.circle(8 * u, 18 * u, 22 * u).fill({ color: shade(col, -0.3), alpha: 0.45 });
    g.ellipse(-13 * u, 4 * u, 6 * u, 11 * u).fill({ color: 0xffffff, alpha: 0.65 });
    g.circle(-6 * u, 30 * u, 3 * u).fill({ color: 0xffffff, alpha: 0.5 });
    // cork
    g.roundRect(-13 * u, -50 * u, 26 * u, 14 * u, 4 * u).fill(0xa86a3a).stroke({ width: line * 0.8, color: INK });
    if (def?.rarity === 'rare') {
      // a feather inside (Phoenix Tonic)
      g.moveTo(-8 * u, 30 * u).quadraticCurveTo(0, 8 * u, 12 * u, -2 * u).stroke({ width: 3 * u, color: 0xff4a1a });
      g.ellipse(4 * u, 12 * u, 5 * u, 12 * u).fill({ color: 0xff6a1a, alpha: 0.9 });
    }
  }
  c.addChild(g);
  return c;
}

/** An empty or filled belt slot: a dark ring with the potion inside. */
export function potionSlot(id: string | undefined, r: number): Container {
  const s = new Container();
  const ring = new Graphics().circle(0, 0, r).fill({ color: 0x140e0b, alpha: id ? 0.88 : 0.55 }).stroke({ width: 2.5, color: id ? C.gold : 0x6a5440, alpha: id ? 1 : 0.7 });
  s.addChild(ring);
  if (id) {
    const ic = potionIcon(id, r * 1.75);
    ic.y = r * 0.04;
    s.addChild(ic);
  } else {
    // a faint empty-flask outline
    const e = new Graphics();
    e.roundRect(-r * 0.16, -r * 0.55, r * 0.32, r * 0.3, 2).stroke({ width: 1.5, color: 0x6a5440, alpha: 0.7 });
    e.circle(0, r * 0.15, r * 0.42).stroke({ width: 1.5, color: 0x6a5440, alpha: 0.7 });
    s.addChild(e);
  }
  return s;
}
