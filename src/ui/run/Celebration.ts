// Milestone celebration (Khen, 2026-12-11): after the end-of-run report, win
// or lose, the milestone tiers reached since the last celebration pop in one
// by one, each in its tier's hue, over falling confetti. Skipped when none.
// The COIN they pay can be claimed right here (or later in History).

import { Container, Graphics, Ticker } from 'pixi.js';
import gsap from 'gsap';
import { TIER_NAMES, claimAll, markCelebrated, unclaimedCoin, type NewTier } from '../../game/milestones';
import { meta } from '../../game/meta';
import { sfx } from '../../audio/audio';
import { burst, flashAt } from '../fx';
import { C, bodyText, headText, numText } from '../theme';
import { Btn, RunScreen, bgTexture, type Ctx } from './kit';
import { ScrollBox, coinBadge } from './widgets';
import { TIER_HUE } from './Milestones';

const ROW_H = 92;

/** One row per milestone: the tiers it climbed this time, best last. */
interface Climb {
  last: NewTier;
  from: number;
  coin: number;
}
function climbs(list: NewTier[]): Climb[] {
  const out: Climb[] = [];
  for (const n of list) {
    const had = out.find((c) => c.last.def.id === n.def.id);
    if (had) {
      had.coin += n.coin;
      if (n.tier > had.last.tier) had.last = n;
      had.from = Math.min(had.from, n.tier);
    } else out.push({ last: n, from: n.tier, coin: n.coin });
  }
  return out;
}

/** A big faceted gem in a tier's hue, centred on (0, 0). */
function gem(tier: number, s: number): Graphics {
  const h = TIER_HUE[tier];
  const g = new Graphics();
  g.poly([0, -s, s, 0, 0, s, -s, 0]).fill(h.base).stroke({ width: 2.5, color: h.light });
  g.poly([0, -s, s * 0.45, -s * 0.1, 0, 0, -s * 0.45, -s * 0.1]).fill({ color: 0xffffff, alpha: 0.55 });
  g.poly([0, s, s * 0.45, s * 0.1, 0, 0, -s * 0.45, s * 0.1]).fill({ color: 0x000000, alpha: 0.25 });
  return g;
}

/** Confetti falling over the screen until it is destroyed. */
export function confetti(layer: Container, w: number, h: number, colors: number[]): () => void {
  const bits: { g: Graphics; vx: number; vy: number; spin: number; wob: number }[] = [];
  for (let i = 0; i < 70; i++) {
    const g = new Graphics().rect(-4, -2.5, 8, 5).fill(colors[i % colors.length]);
    g.position.set(Math.random() * w, -Math.random() * h);
    g.rotation = Math.random() * Math.PI;
    layer.addChild(g);
    bits.push({ g, vx: (Math.random() - 0.5) * 40, vy: 70 + Math.random() * 90, spin: (Math.random() - 0.5) * 8, wob: Math.random() * 6 });
  }
  let t = 0;
  const tick = (tk: Ticker): void => {
    const dt = Math.min(0.05, tk.deltaMS / 1000);
    t += dt;
    for (const b of bits) {
      b.g.x += (b.vx + Math.sin(t * 3 + b.wob) * 30) * dt;
      b.g.y += b.vy * dt;
      b.g.rotation += b.spin * dt;
      // the flat paper turns over as it falls
      b.g.scale.y = Math.cos(t * 5 + b.wob);
      if (b.g.y > h + 10) {
        b.g.y = -10;
        b.g.x = Math.random() * w;
      }
    }
  };
  Ticker.shared.add(tick);
  return () => Ticker.shared.remove(tick);
}

export class CelebrationScene extends RunScreen {
  private onNext: () => void;
  constructor(ctx: Ctx, list: NewTier[], onNext: () => void) {
    super(ctx);
    this.onNext = onNext;
    markCelebrated();
    this.paintBg(bgTexture(['bg_victory', 'bg_title']), 0.62);
    this.vignette(220, 260);
    const fx = new Container();
    fx.eventMode = 'none';
    const sparks = new Container();
    sparks.eventMode = 'none';
    this.bg.addChild(fx);
    const best = Math.max(...list.map((n) => n.tier));
    const stop = confetti(fx, this.W, this.H, [...new Set([TIER_HUE[best].base, TIER_HUE[best].light, 0xf0c23e, 0xffffff, 0xe05a8a, 0x6ad0ff])]);
    this.on('destroyed', stop);

    // heading: a starburst of rays behind it
    const cy = this.top + 62;
    const rays = new Graphics();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const b = a + Math.PI / 22;
      rays.poly([0, 0, Math.cos(a) * 230, Math.sin(a) * 230, Math.cos(b) * 230, Math.sin(b) * 230]).fill({ color: TIER_HUE[best].light, alpha: 0.07 });
    }
    rays.position.set(this.W / 2, cy);
    rays.eventMode = 'none';
    this.bg.addChild(rays);
    gsap.to(rays, { rotation: Math.PI * 2, duration: 40, repeat: -1, ease: 'none' });
    const head = headText(list.length === 1 ? 'Milestone reached!' : 'Milestones reached!', 46, { fill: C.goldLight });
    head.position.set(this.W / 2, cy);
    if (head.width > this.W - 30) head.scale.set((this.W - 30) / head.width);
    this.content.addChild(head);
    gsap.from(head.scale, { x: head.scale.x * 2.2, y: head.scale.y * 2.2, duration: 0.55, ease: 'back.out(1.8)' });
    const coin = list.reduce((n, x) => n + x.coin, 0);
    const sub = bodyText(`${list.length} new tier${list.length === 1 ? '' : 's'} this run, worth ${coin} COIN`, 18, C.text);
    sub.anchor.set(0.5, 0);
    sub.position.set(this.W / 2, cy + 30);
    this.content.addChild(sub);

    // the tiers, one row each (scrolls when there are many)
    const listTop = cy + 66;
    const waiting = unclaimedCoin();
    const btnTop = this.H - (waiting ? 150 : 90);
    const rw = this.W - 32;
    const viewH = btnTop - listTop - 12;
    const box = new ScrollBox(rw + 16, viewH);
    box.position.set(8, listTop);
    this.content.addChild(box);
    const rowsOf = climbs(list);
    rowsOf.forEach((cl, i) => {
      const n = cl.last;
      const row = this.row(cl, rw);
      row.position.set(8, 6 + i * ROW_H);
      box.inner.addChild(row);
      const d = 0.55 + i * 0.28;
      row.alpha = 0;
      gsap.fromTo(row, { alpha: 0, x: 8 + 60 }, { alpha: 1, x: 8, duration: 0.35, delay: d, ease: 'back.out(1.6)' });
      // the first screenful each get a burst and a ping as they land
      if (6 + (i + 1) * ROW_H <= viewH)
        gsap.delayedCall(d + 0.2, () => {
          if (this.destroyed) return;
          const p = box.toGlobal({ x: 8 + 40, y: 6 + i * ROW_H + ROW_H / 2 - 4 });
          const q = this.toLocal(p);
          flashAt(sparks, q.x, q.y, TIER_HUE[n.tier].light, 1.6);
          burst(sparks, q.x, q.y, TIER_HUE[n.tier].base, n.tier === 3 ? 28 : 16, n.tier === 3 ? 150 : 100);
          sfx(n.tier === 3 ? 'relic' : 'coin');
        });
    });
    box.setContentHeight(12 + rowsOf.length * ROW_H);
    this.overlay.addChild(sparks);
    gsap.delayedCall(0.2, () => !this.destroyed && sfx('victory'));

    // claim the COIN here, then carry on
    if (waiting) {
      const cb = new Btn(`Claim ${waiting} COIN`, 260, 52, () => {
        const got = claimAll();
        cb.visible = false;
        const badge = coinBadge(got, 26);
        badge.position.set(this.W / 2, cb.y);
        this.content.addChild(badge);
        gsap.from(badge.scale, { x: 1.8, y: 1.8, duration: 0.45, ease: 'back.out(2)' });
        const total = bodyText(`${meta().coin} COIN in your purse`, 14, C.textDim);
        total.anchor.set(0.5, 0);
        total.position.set(this.W / 2, cb.y + 20);
        this.content.addChild(total);
        burst(sparks, this.W / 2, cb.y, 0xf0c23e, 26, 140);
        sfx('coin');
      }, 'gold', 'All milestone rewards waiting');
      cb.position.set(this.W / 2, this.H - 124);
      this.content.addChild(cb);
    }
    const nb = new Btn('Continue', 260, 52, () => this.onNext(), 'green');
    nb.position.set(this.W / 2, this.H - 58);
    this.content.addChild(nb);
  }

  onBackKey(): void {
    this.onNext();
  }

  private row(cl: Climb, w: number): Container {
    const n = cl.last;
    const c = new Container();
    const hue = TIER_HUE[n.tier];
    const h = ROW_H - 10;
    const g = new Graphics();
    for (let i = 3; i >= 1; i--) g.roundRect(-i * 1.5, -i * 1.5, w + i * 3, h + i * 3, 12 + i * 1.5).stroke({ width: 2, color: hue.base, alpha: 0.12 });
    g.roundRect(0, 0, w, h, 12).fill({ color: 0x07050a, alpha: 0.88 });
    g.roundRect(0, 0, w, h, 12).fill({ color: hue.deep, alpha: 0.55 });
    g.roundRect(0, 0, w, h, 12).stroke({ width: 2.5, color: hue.base });
    c.addChild(g);
    const gm = gem(n.tier, 22);
    gm.position.set(40, h / 2);
    c.addChild(gm);
    // the lower tiers climbed on the way, as small gems under the big one
    for (let t = cl.from; t < n.tier; t++) {
      const sg = gem(t, 6);
      sg.position.set(40 + (t - cl.from - (n.tier - cl.from - 1) / 2) * 14, h - 9);
      c.addChild(sg);
    }
    const climbed = cl.from < n.tier ? `${TIER_NAMES[cl.from].toUpperCase()} TO ${TIER_NAMES[n.tier].toUpperCase()}` : `${TIER_NAMES[n.tier].toUpperCase()} REACHED`;
    const tag = bodyText(climbed, 13, hue.light, { fontWeight: '700', letterSpacing: 2 });
    tag.position.set(74, 10);
    c.addChild(tag);
    const name = headText(n.def.name, 26, { fill: 0xfff4dc });
    name.anchor.set(0, 0.5);
    name.position.set(74, 42);
    c.addChild(name);
    const goal = bodyText(n.title ? `Title unlocked: ${n.title.name}` : n.def.goal(n.def.goals[n.tier]), 14, n.title ? hue.light : C.textDim, { fontWeight: n.title ? '700' : '400' });
    goal.position.set(74, 58);
    c.addChild(goal);
    const coin = numText(`+${cl.coin}`, 22, C.goldLight);
    coin.anchor.set(1, 0.5);
    coin.position.set(w - 14, 30);
    const cw = bodyText('COIN', 12, C.goldLight, { fontWeight: '600', letterSpacing: 1.5 });
    cw.anchor.set(1, 0);
    cw.position.set(w - 14, 44);
    c.addChild(coin, cw);
    const room = w - 74 - 70;
    if (name.width > room) name.scale.set(room / name.width);
    if (goal.width > w - 74 - 14) goal.scale.set((w - 88) / goal.width);
    if (tag.width > room) tag.scale.set(room / tag.width);
    for (const ch of c.children) ch.eventMode = 'none';
    return c;
  }
}
