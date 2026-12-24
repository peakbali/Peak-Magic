// The coach of the first battle and the first craft: dims the screen except for the one thing it
// talks about, with a speech box and a bouncing arrow. The rules and texts are
// in src/game/tutorial.ts and src/game/craftGuide.ts.

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { sfx } from '../audio/audio';
import { panel } from './hud';
import { C, bodyText } from './theme';

/** A lit spot: a rounded box around (x, y). */
export interface Spot {
  x: number;
  y: number;
  w: number;
  h: number;
  rot?: number;
  /** Lit to look at only: taps on it do nothing. */
  show?: boolean;
}

export interface CoachStep {
  text: string;
  /** What is lit. The arrow points at the first one. */
  spots: Spot[];
  /** True: a tap anywhere goes on. False: only the lit spots can be touched. */
  tap: boolean;
  /** The arrow slides up from the spot (drag this card) instead of pointing down at it. */
  drag?: boolean;
  /** Top of the speech box, for when it would cover what is lit. The arrow then points down at the spot. */
  boxY?: number;
}

function killTree(o: Container): void {
  gsap.killTweensOf(o);
  for (const ch of o.children) killTree(ch as Container);
}

export class BattleCoach extends Container {
  private box = new Container();

  constructor(
    private W: number,
    private H: number,
    private ext: number,
    private top: number,
    private onTap: () => void,
    private onSkip: () => void,
  ) {
    super();
    this.label = 'coach';
    this.addChild(this.box);
  }

  clear(): void {
    killTree(this.box);
    for (const ch of this.box.removeChildren()) ch.destroy({ children: true });
  }

  show(s: CoachStep): void {
    this.clear();
    const dim = new Graphics().rect(-this.ext - 10, -100, this.W + this.ext * 2 + 20, this.H + 200).fill({ color: 0x05030a, alpha: 0.6 });
    const rims = new Graphics();
    for (const p of s.spots) {
      // drawn as points, so a tilted card gets a tilted hole
      const cos = Math.cos(p.rot ?? 0);
      const sin = Math.sin(p.rot ?? 0);
      const pts: number[] = [];
      const r = Math.min(14, p.w / 2, p.h / 2);
      for (const [cx, cy, a0] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]]) {
        for (let k = 0; k <= 6; k++) {
          const a = ((a0 + k * 15) * Math.PI) / 180;
          const x = cx * (p.w / 2 - r) + Math.cos(a) * r;
          const y = cy * (p.h / 2 - r) + Math.sin(a) * r;
          pts.push(p.x + x * cos - y * sin, p.y + x * sin + y * cos);
        }
      }
      dim.poly(pts).cut();
      rims.poly(pts).stroke({ width: 3, color: C.goldLight });
    }
    const lit = (x: number, y: number): boolean => s.spots.some((p) => !p.show && Math.abs(x - p.x) < p.w / 2 && Math.abs(y - p.y) < p.h / 2);
    dim.eventMode = 'static';
    dim.hitArea = { contains: (x: number, y: number) => s.tap || !lit(x, y) };
    dim.on('pointertap', (e) => {
      e.stopPropagation();
      if (!s.tap) return;
      sfx('tap');
      this.onTap();
    });
    rims.eventMode = 'none';
    this.box.addChild(dim, rims);

    // speech box: under a spot in the upper half, else over it, with room for the arrow between
    const first = s.spots[0];
    const upper = s.boxY === undefined && first.y < this.H * 0.45;
    const edge = upper ? first.y + first.h / 2 : Math.min(...s.spots.map((p) => p.y - p.h / 2));
    const gap = 56;
    const w = Math.min(320, this.W - 40);
    const talk = new Container();
    talk.eventMode = 'none';
    const text = bodyText(s.text, 23, C.text, { align: 'center', wordWrap: true, wordWrapWidth: w - 44, fontWeight: '600' });
    // one height for one or two lines, so the box always gets the same frame art
    const room = Math.max(56, text.height);
    text.anchor.set(0.5);
    text.position.set(w / 2, 18 + room / 2);
    let h = room + 36;
    talk.addChild(text);
    if (s.tap) {
      const more = bodyText('Tap', 15, C.gold, { fontWeight: '600' });
      more.anchor.set(0.5, 0);
      more.position.set(w / 2, h - 14);
      gsap.to(more, { alpha: 0.35, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      talk.addChild(more);
      h += 14;
    }
    talk.addChildAt(panel(w, h, 12, 0.98), 0);
    const ty = s.boxY ?? (upper ? edge + gap : edge - gap - h);
    talk.position.set((this.W - w) / 2, ty);
    this.box.addChild(talk);
    gsap.from(talk, { alpha: 0, y: ty + 14, duration: 0.25, ease: 'power2.out' });

    // comic arrow with a bold outline, pointing down (y grows towards its tip at 0,0)
    const arrow = new Graphics()
      .poly([0, 0, -17, -20, -7, -20, -7, -38, 7, -38, 7, -20, 17, -20])
      .fill(C.gold)
      .stroke({ width: 3, color: 0x120a07, join: 'round' });
    arrow.eventMode = 'none';
    this.box.addChild(arrow);
    if (s.drag) {
      arrow.rotation = Math.PI;
      const y = first.y - first.h / 2 + 30;
      arrow.position.set(first.x, y);
      gsap.fromTo(arrow, { y: y + 30 }, { y: y - 74, duration: 0.95, repeat: -1, repeatDelay: 0.25, ease: 'power2.out' });
    } else {
      if (upper) arrow.rotation = Math.PI;
      const y = upper ? edge + 5 : first.y - first.h / 2 - 5;
      arrow.position.set(first.x, y);
      gsap.to(arrow, { y: y + (upper ? 9 : -9), duration: 0.45, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    }

    // skip, over the dimmed settings cog
    const skip = bodyText('Skip', 19, C.text, { fontWeight: '600' });
    skip.anchor.set(1, 0.5);
    skip.position.set(this.W - 16, this.top + 20);
    skip.label = 'coachSkip';
    skip.eventMode = 'static';
    skip.cursor = 'pointer';
    skip.hitArea = { contains: (x: number, y: number) => x > -70 && x < 20 && Math.abs(y) < 26 };
    skip.on('pointertap', (e) => {
      e.stopPropagation();
      sfx('tap');
      this.onSkip();
    });
    const plate = new Graphics().roundRect(this.W - 16 - skip.width - 10, this.top + 4, skip.width + 20, 32, 8).fill(0x120a07).stroke({ width: 1.5, color: C.goldDark });
    plate.eventMode = 'none';
    this.box.addChild(plate, skip);
  }
}
