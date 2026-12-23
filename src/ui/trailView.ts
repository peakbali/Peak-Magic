// The Rune Trail on screen: a row of rune sockets that fills as cards are
// played, with what it would do next to it, and the chart of all 14 runes
// (battle: tap the trail; also in How to Play).

import { Container, Graphics, Sprite, Text } from 'pixi.js';
import gsap from 'gsap';
import runesJson from '../../data/runes.json';
import { STATUSES } from '../game/data';
import { TRAIL, trailOps, trailText, type TrailMatch, type TrailSize } from '../game/trail';
import { T } from './assets';
import { burst, flashAt, floatText } from './fx';
import { richBody } from './richText';
import { C, headText, hex } from './theme';

/** What the two match sizes are called on screen. */
const SIZE_NAME: Record<TrailSize, string> = { small: 'Double', big: 'Triple' };

const RUNES = runesJson as unknown as { id: string; name: string; color: string }[];
const runeColor = (id: string): number => hex(RUNES.find((r) => r.id === id)?.color ?? '#ffffff');

/** What a match does, in a few words with status names. */
export function matchText(m: TrailMatch): string {
  return trailText(trailOps(m), (s) => STATUSES[s]?.name ?? s);
}

function runeSprite(id: string, size: number): Sprite {
  const s = new Sprite(T(`rune_${id}`));
  s.anchor.set(0.5);
  s.width = s.height = size;
  return s;
}

/** Khen's gold rune border, sized to go round a rune `size` wide. */
export function runeRing(size: number): Sprite {
  const s = new Sprite(T('rune_ring'));
  s.anchor.set(0.5);
  // the ring's opening is 80% of its width
  s.width = s.height = size * 1.22;
  s.eventMode = 'none';
  return s;
}

function kill(o: Container): void {
  if (o.destroyed) return;
  gsap.killTweensOf(o);
  gsap.killTweensOf(o.scale);
  o.destroy({ children: true });
}

export class TrailView extends Container {
  private sockets = new Graphics();
  private runeLayer = new Container();
  private rings: Sprite[] = [];
  private runes: Sprite[] = [];
  private ids: string[] = [];
  private chip: Container | null = null;

  /** `vertical` stacks the sockets (the Duel master's, at the screen's edge) and leaves the effect text out. */
  constructor(
    private r: number,
    private gap: number,
    private vertical: boolean,
    onTap: () => void,
  ) {
    super();
    this.runeLayer.eventMode = 'none';
    this.sockets.eventMode = 'none';
    this.addChild(this.sockets, this.runeLayer);
    for (let i = 0; i < TRAIL.slots; i++) {
      const ring = runeRing(r * 2);
      ring.position.copyFrom(this.at(i));
      this.rings.push(ring);
      this.addChild(ring);
    }
    this.drawSockets(null);
    this.eventMode = 'static';
    this.cursor = 'pointer';
    const long = (TRAIL.slots * gap) / 2 + 4;
    this.hitArea = { contains: (x: number, y: number) => Math.abs(vertical ? y : x) < long && Math.abs(vertical ? x : y) < r + 6 };
    this.on('pointertap', (e) => {
      e.stopPropagation();
      onTap();
    });
  }

  private at(i: number): { x: number; y: number } {
    const d = (i - (TRAIL.slots - 1) / 2) * this.gap;
    return this.vertical ? { x: 0, y: d } : { x: d, y: 0 };
  }

  private drawSockets(m: TrailMatch | null): void {
    const g = this.sockets.clear();
    const [a, b] = [this.at(0), this.at(TRAIL.slots - 1)];
    g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 3, color: 0x120a06, alpha: 0.8 });
    for (let i = 0; i < TRAIL.slots; i++) {
      const p = this.at(i);
      const lit = !!m && this.ids[i] === m.rune;
      if (lit) g.circle(p.x, p.y, this.r + 5).stroke({ width: 5, color: runeColor(m.rune), alpha: 0.75 });
      g.circle(p.x, p.y, this.r + 1).fill({ color: 0x0a0706, alpha: 0.72 });
      this.rings[i].alpha = this.ids[i] ? 1 : 0.7;
    }
  }

  /** The trail changed: a new rune flies in from `from` (this view's parent space), or everything fades out. */
  async set(ids: string[], match: TrailMatch | null, from?: { x: number; y: number }): Promise<void> {
    this.ids = [...ids];
    if (!ids.length) {
      for (const s of this.runes.splice(0)) gsap.to(s, { alpha: 0, duration: 0.25, onComplete: () => kill(s) });
      this.showMatch(null);
      return;
    }
    const s = runeSprite(ids[ids.length - 1], this.r * 1.9);
    this.runeLayer.addChild(s);
    this.runes.push(s);
    while (this.runes.length > ids.length) {
      const old = this.runes.shift()!;
      gsap.to(old, { alpha: 0, duration: 0.2, onComplete: () => kill(old) });
    }
    this.runes.forEach((o, i) => {
      if (o !== s) gsap.to(o, { ...this.at(i), duration: 0.2, ease: 'power2.out' });
    });
    const to = this.at(ids.length - 1);
    const k = s.scale.x;
    if (from) s.position.set(from.x - this.x, from.y - this.y);
    else s.position.copyFrom(to);
    await new Promise<void>((done) => {
      gsap.fromTo(s.scale, { x: k * 1.8, y: k * 1.8 }, { x: k, y: k, duration: 0.24, ease: 'power2.in' });
      gsap.to(s, { ...to, duration: 0.24, ease: 'power2.in', onComplete: done });
    });
    this.showMatch(match);
  }

  private showMatch(m: TrailMatch | null): void {
    this.drawSockets(m);
    if (this.chip) kill(this.chip);
    this.chip = null;
    if (!m || this.vertical) return;
    // "3 [Burn]" on a dark plate at the end of the row, narrow enough to stay clear of the relic column
    const body = richBody(matchText(m), 16, C.text, { fontWeight: '600', wordWrapWidth: 66 });
    body.eventMode = 'none';
    // the text box is measured from its widest line, not the wrap width
    const w = body.width + 16;
    const h = body.height + 6;
    const c = new Container();
    c.eventMode = 'none';
    c.addChild(new Graphics().roundRect(0, -h / 2, w, h, 8).fill({ color: 0x0a0706, alpha: 0.82 }).stroke({ width: 1.5, color: runeColor(m.rune), alpha: 0.9 }));
    body.position.set(8, -body.height / 2);
    c.addChild(body);
    c.position.set(this.at(TRAIL.slots - 1).x + this.r + 12, 0);
    this.addChild(c);
    this.chip = c;
    gsap.from(c.scale, { x: 0.5, y: 0.5, duration: 0.25, ease: 'back.out(2.5)' });
  }

  /** The turn ended on a match: its runes flare and its name pops up before the effects play. */
  async fire(m: TrailMatch, fx: Container): Promise<void> {
    const col = runeColor(m.rune);
    floatText(fx, this.x, this.y - (this.vertical ? 0 : this.r + 14), `${SIZE_NAME[m.size].toUpperCase()}!`, 0xffd27a, m.size === 'big' ? 40 : 30, 34);
    this.ids.forEach((id, i) => {
      if (id !== m.rune) return;
      const p = this.at(i);
      flashAt(fx, this.x + p.x, this.y + p.y, col, m.size === 'big' ? 2 : 1.3);
      burst(fx, this.x + p.x, this.y + p.y, col, m.size === 'big' ? 16 : 8, 80, 0.18);
      const s = this.runes[i];
      if (s) gsap.to(s.scale, { x: s.scale.x * 1.4, y: s.scale.y * 1.4, duration: 0.16, yoyo: true, repeat: 1, ease: 'sine.out' });
    });
    await new Promise<void>((done) => gsap.delayedCall(0.4, done));
  }
}

/** Every rune with its Double and Triple effect, `w` wide. (0,0) is the top-left. */
export function trailChart(w: number, size = 15): Container & { chartH: number } {
  const box = new Container() as Container & { chartH: number };
  const x1 = 40;
  const col = (w - x1) / 2;
  const heads = (['small', 'big'] as TrailSize[]).map((k, i): Text => {
    const t = headText(SIZE_NAME[k], 17, { fill: C.gold });
    t.anchor.set(0, 0.5);
    t.position.set(x1 + i * col, 9);
    t.eventMode = 'none';
    return t;
  });
  box.addChild(...heads);
  let y = 22;
  RUNES.forEach((r, n) => {
    const cells = (['small', 'big'] as TrailSize[]).map((k) => richBody(matchText({ rune: r.id, size: k }), size, C.text, { wordWrapWidth: col - 6 }));
    const h = Math.max(30, ...cells.map((c) => c.height + 6));
    if (n % 2 === 0) {
      const bg = new Graphics().roundRect(0, y, w, h, 5).fill({ color: 0xffffff, alpha: 0.05 });
      bg.eventMode = 'none';
      box.addChild(bg);
    }
    const ic = runeSprite(r.id, 25);
    ic.position.set(18, y + h / 2);
    ic.eventMode = 'none';
    box.addChild(ic);
    cells.forEach((c, i) => {
      c.position.set(x1 + i * col, y + (h - c.height) / 2);
      box.addChild(c);
    });
    y += h;
  });
  box.chartH = y;
  return box;
}
