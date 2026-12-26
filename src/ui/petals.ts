// Poppy petals blowing slowly over the Oneiroi's paintings (Khen 2026-12-26).
// The painted petals were lifted off the art (tools/art/oneiros_petals.py) and
// these are the same ones, moving: most rise out of the glowing hand and are
// carried off to the right, the rest cross the whole picture on the wind.

import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import gsap from 'gsap';
import { T, has } from './assets';

/** The sprite strip: CELLS petals in square cells. */
export const PETAL_ART = 'portal_petals';
const CELLS = 8;

/** Where the glowing hand is on each painting (0..1), and the petals' size (1 = as painted). */
const HAND: Record<string, { x: number; y: number; size: number }> = {
  portal_oneiros: { x: 0.462, y: 0.45, size: 0.89 },
  portal_oneiros_tall: { x: 0.6, y: 0.42, size: 0.78 },
};

const FROM_HAND = 24;
const ON_WIND = 22;
const TAU = Math.PI * 2;

interface Petal {
  sprite: Sprite;
  hand: boolean;
  /** seconds for one trip, and how far along it starts (0..1) */
  trip: number;
  at: number;
  /** random numbers that shape its path */
  a: number;
  b: number;
  scale: number;
  spin: number;
  flip: number;
  swayT: number;
}

export function hasPetals(picture: string): boolean {
  return picture in HAND && has(PETAL_ART);
}

/** The petals for `picture`, in its own pixels (`w` x `h`): add it on top of the painting's sprite. */
export class Petals extends Container {
  private petals: Petal[] = [];
  private cells: Texture[] = [];
  private clock = { t: 0 };
  private run: gsap.core.Tween;
  private hand: { x: number; y: number; size: number };

  constructor(picture: string, private w: number, private h: number) {
    super();
    this.eventMode = 'none';
    this.hand = HAND[picture];
    const strip = T(PETAL_ART);
    const cell = strip.width / CELLS;
    for (let i = 0; i < CELLS; i++) this.cells.push(new Texture({ source: strip.source, frame: new Rectangle(i * cell, 0, cell, cell) }));
    const rnd = Math.random;
    for (let i = 0; i < FROM_HAND + ON_WIND; i++) {
      const hand = i < FROM_HAND;
      const sprite = new Sprite(this.cells[i % CELLS]);
      sprite.anchor.set(0.5);
      this.addChild(sprite);
      this.petals.push({
        sprite,
        hand,
        trip: hand ? 11 + rnd() * 7 : 38 + rnd() * 22,
        // spread evenly, so the air is already full when the picture opens
        at: hand ? (i + rnd()) / FROM_HAND : (i - FROM_HAND + rnd()) / ON_WIND,
        a: rnd(),
        b: rnd(),
        // a few on the wind are close to us, so bigger
        scale: this.hand.size * (hand ? 0.65 + rnd() * 0.5 : i % 5 === 0 ? 1.5 + rnd() * 0.5 : 0.5 + rnd() * 0.6),
        spin: (rnd() < 0.5 ? -1 : 1) * (0.25 + rnd() * 0.45),
        flip: 0.5 + rnd() * 0.7,
        swayT: 4 + rnd() * 3,
      });
    }
    this.place();
    const hour = 3600;
    this.run = gsap.to(this.clock, { t: hour, duration: hour, ease: 'none', repeat: -1, onUpdate: () => this.place() });
  }

  private place(): void {
    const { t } = this.clock;
    const { w, h, hand } = this;
    // the wind breathes: everything leans a little further in a gust
    const gust = Math.sin(t * 0.45) * 0.012;
    for (const p of this.petals) {
      const u = (p.at + t / p.trip) % 1;
      const sway = Math.sin((t / p.swayT + p.b) * TAU);
      const s = p.sprite;
      let x: number;
      let y: number;
      if (p.hand) {
        // up out of the palm first, then more and more along the wind (in picture heights)
        const along = 0.05 * u + (0.3 + p.a * 0.45) * u * u;
        const up = (0.3 + p.b * 0.3) * (1 - (1 - u) * (1 - u));
        x = hand.x * w + ((p.a - 0.5) * 0.05 + along + sway * 0.022 * u + gust * u) * h;
        y = (hand.y - up + Math.cos((t / p.swayT + p.a) * TAU) * 0.012 * u) * h;
        s.alpha = Math.min(1, u / 0.08, (1 - u) / 0.15);
      } else {
        x = (-0.06 + u * 1.12) * w + (sway * 0.02 + gust) * h;
        y = (0.04 + p.a * 0.86 - 0.1 * Math.sin(u * Math.PI) * p.b) * h + sway * 0.018 * h;
        s.alpha = 1;
      }
      s.position.set(x, y);
      s.rotation = p.a * TAU + t * p.spin + sway * 0.35;
      // tumbling: it turns its edge to us and back
      s.scale.set(p.scale * (0.62 + 0.38 * Math.cos(t * p.flip + p.b * TAU)), p.scale);
    }
  }

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    this.run.kill();
    super.destroy(options);
    // only the cut-outs: the strip itself belongs to the art loader
    for (const c of this.cells) c.destroy(false);
  }
}
