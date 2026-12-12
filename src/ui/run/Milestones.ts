// The Milestones tab (History page): 27 goals with Bronze, Silver, Gold and
// Diamond tiers. Each box takes the hue of the best tier reached, shows the
// next goal, "3/8", four tier pips and a glass tube filled toward the next
// tier, with bubbles rising in the liquid. Reached tiers are claimed for COIN.

import { Container, Graphics, Sprite, Texture, Ticker } from 'pixi.js';
import gsap from 'gsap';
import { TIER_COIN, TIER_NAMES, allProgress, claim, claimAll, ctxNow, progressOf, sortedProgress, unclaimedCoin, type Progress } from '../../game/milestones';
import { T, artSprite, freeOneOff, has, loadOneOff } from '../assets';
import { C, bodyText, headText, numText } from '../theme';
import { Btn } from './kit';
import { ScrollBox } from './widgets';

/** Each tier's hue: base (border, liquid), light (text, highlights), deep (box tint). */
export const TIER_HUE = [
  { base: 0xc8783f, light: 0xf4b37c, deep: 0x4a2410 }, // Bronze: copper
  { base: 0x9fb2c6, light: 0xe4eef8, deep: 0x26323e }, // Silver: cool steel
  { base: 0xf0c23e, light: 0xffe592, deep: 0x4a3608 }, // Gold: warm yellow
  { base: 0x7fe6ff, light: 0xf0ffff, deep: 0x0c3a4a }, // Diamond: icy cyan-white
];
const NONE = { base: 0x5a5048, light: 0xb0a490, deep: 0x15100c };

export const BOX_H = 150;

/** Glass tube with liquid filled to `frac`, bubbles and a wavy surface. Call tick(t) each frame. */
export class Tube extends Container {
  private liquid = new Graphics();
  private bubbles = new Graphics();
  private seeds: { x: number; y: number; r: number; v: number; ph: number }[] = [];
  private w: number;
  private h: number;
  private frac: number;
  private shown = 0;
  private color: number;
  private light: number;

  constructor(w: number, h: number, frac: number, color: number, light: number) {
    super();
    this.w = w;
    this.h = h;
    this.frac = Math.max(0, Math.min(1, frac));
    this.color = color;
    this.light = light;
    // the glass: dark inside, a thin rim, end caps
    const r = h / 2;
    const glass = new Graphics()
      .roundRect(0, 0, w, h, r)
      .fill({ color: 0x07050c, alpha: 0.85 })
      .roundRect(0, 0, w, h, r)
      .stroke({ width: 2, color: 0xd8e4f0, alpha: 0.45 });
    const mask = new Graphics().roundRect(2, 2, w - 4, h - 4, r - 2).fill(0xffffff);
    const inside = new Container();
    inside.addChild(this.liquid, this.bubbles);
    inside.mask = mask;
    // the glass shine over the liquid
    const shine = new Graphics()
      .roundRect(r * 0.6, 3, w - r * 1.2, Math.max(2, h * 0.22), h * 0.11)
      .fill({ color: 0xffffff, alpha: 0.28 })
      .roundRect(r * 0.6, h - 4 - h * 0.1, w - r * 1.2, Math.max(1.5, h * 0.08), 1)
      .fill({ color: 0xffffff, alpha: 0.08 });
    // tick marks at a quarter, half and three quarters
    const ticks = new Graphics();
    for (const q of [0.25, 0.5, 0.75]) ticks.rect(w * q - 0.75, h - 6, 1.5, 4).fill({ color: 0xffffff, alpha: 0.3 });
    this.addChild(glass, inside, mask, shine, ticks);
    for (let i = 0; i < 9; i++) this.seeds.push({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.2, v: 0.25 + Math.random() * 0.5, ph: Math.random() * 6 });
    // the liquid pours in when the box first shows
    gsap.to(this, { shown: this.frac, duration: 0.9, ease: 'power2.out', delay: 0.15 });
    this.tick(0);
  }

  tick(t: number): void {
    const fill = (this.w - 4) * this.shown;
    const g = this.liquid.clear();
    if (fill > 0.5) {
      // body of the liquid, with a gently waving right-hand surface
      const pts: number[] = [2, 2];
      const n = 8;
      for (let i = 0; i <= n; i++) {
        const y = 2 + ((this.h - 4) * i) / n;
        const wave = this.shown >= 0.999 ? 0 : Math.sin(t * 3 + i * 0.9) * 1.6;
        pts.push(2 + fill + wave, y);
      }
      pts.push(2, this.h - 2);
      g.poly(pts).fill(this.color);
      // lighter top half, darker bottom, like a lit liquid
      g.rect(2, 2, fill + 2, (this.h - 4) * 0.38).fill({ color: this.light, alpha: 0.35 });
      g.rect(2, this.h * 0.68, fill + 2, this.h * 0.32).fill({ color: 0x000000, alpha: 0.18 });
    }
    // bubbles rise and wobble inside the liquid only
    const b = this.bubbles.clear();
    if (fill > 6) {
      for (const s of this.seeds) {
        s.y -= s.v * 0.016;
        if (s.y < -0.1) {
          s.y = 1.1;
          s.x = Math.random();
        }
        const x = 2 + 3 + s.x * Math.max(0, fill - 8) + Math.sin(t * 2.4 + s.ph) * 1.5;
        const y = 2 + s.y * (this.h - 4);
        b.circle(x, y, s.r).stroke({ width: 1, color: 0xffffff, alpha: 0.55 }).circle(x - s.r * 0.35, y - s.r * 0.35, s.r * 0.35).fill({ color: 0xffffff, alpha: 0.6 });
      }
    }
  }
}

/** Four little gems, lit in each tier's colour once reached. */
function pips(reached: number): Container {
  const c = new Container();
  for (let i = 0; i < 4; i++) {
    const g = new Graphics();
    const on = i < reached;
    const s = 6.5;
    g.poly([0, -s, s, 0, 0, s, -s, 0]).fill(on ? TIER_HUE[i].base : 0x1a1410).stroke({ width: 1.5, color: on ? TIER_HUE[i].light : 0x5a5048 });
    if (on) g.poly([0, -s * 0.6, s * 0.35, -s * 0.1, 0, 0, -s * 0.35, -s * 0.1]).fill({ color: 0xffffff, alpha: 0.5 });
    g.position.set(i * 18, 0);
    c.addChild(g);
  }
  return c;
}

/** A four-point sparkle star. */
function star(r: number, color = 0xffffff): Graphics {
  return new Graphics().poly([0, -r, r * 0.22, -r * 0.22, r, 0, r * 0.22, r * 0.22, 0, r, -r * 0.22, r * 0.22, -r, 0, -r * 0.22, -r * 0.22]).fill(color);
}

interface Box extends Container {
  tick?: (t: number) => void;
}

/**
 * A box painting. Spell art is lazy (artSprite loads it while on screen, at
 * thumbnail size when small); enemy and event art is loaded for the box and
 * freed again when the box goes. `fit` places it once its size is known.
 */
function boxArt(name: string, fit: (s: Sprite) => void): Sprite {
  if (!/^(enemy|event)_/.test(name)) {
    const s = artSprite(name);
    fit(s);
    return s;
  }
  const s = new Sprite(Texture.EMPTY);
  void loadOneOff(name).then((ok) => {
    if (!ok || s.destroyed || !has(name)) return;
    s.texture = T(name);
    fit(s);
  });
  s.on('destroyed', () => freeOneOff(name));
  return s;
}

/** One milestone box. `onClaim` claims its next tier and rebuilds it. */
export function milestoneBox(p: Progress, w: number, onClaim: () => void): Box {
  const box: Box = new Container();
  const h = BOX_H;
  const hue = p.reached ? TIER_HUE[p.reached - 1] : NONE;
  const done = p.reached >= 4;
  const toward = TIER_HUE[Math.min(3, p.reached)];
  // background: the milestone's own painting (plus a cut-out emblem), darkened so the text reads
  const bg = new Container();
  bg.addChild(boxArt(p.def.art, (s) => {
    // fill the box; portraits show their face (top), paintings their middle
    s.scale.set(Math.max(w / s.texture.width, h / s.texture.height) * 1.02);
    s.anchor.set(0.5);
    s.position.set(w / 2, /^player_/.test(p.def.art) ? s.height / 2 - 10 : h / 2);
  }));
  if (p.def.emblem) {
    const name = p.def.emblem;
    bg.addChild(boxArt(name, (s) => {
      // whole cut-outs (trophy, enemies) fit the box height; square icons have a margin, so a bit bigger
      s.scale.set((h * (/^(trophy|enemy)_/.test(name) ? 0.92 : 1.0)) / s.texture.height);
      s.anchor.set(0.5);
      s.position.set(w - Math.max(70, s.width / 2 + 6), h / 2 + 4);
    }));
  }
  bg.addChild(new Graphics().rect(0, 0, w, h).fill({ color: 0x05030a, alpha: 0.6 }));
  // left-to-right shade so the words on the left sit on dark
  for (let i = 0; i < 10; i++) bg.addChild(new Graphics().rect((w * i) / 10, 0, w / 10 + 1, h).fill({ color: 0x05030a, alpha: 0.32 * (1 - i / 10) }));
  // the tier's tone over everything
  bg.addChild(new Graphics().rect(0, 0, w, h).fill({ color: hue.deep, alpha: p.reached ? 0.45 : 0.2 }));
  const bgMask = new Graphics().roundRect(0, 0, w, h, 12).fill(0xffffff);
  bg.mask = bgMask;
  box.addChild(bg, bgMask);
  // the border and a soft glow outside it (stronger when complete)
  const glow = new Graphics();
  const rings = done ? 6 : p.reached ? 4 : 0;
  for (let i = rings; i >= 1; i--) glow.roundRect(-i * 1.6, -i * 1.6, w + i * 3.2, h + i * 3.2, 12 + i * 1.6).stroke({ width: 2, color: hue.base, alpha: 0.11 });
  box.addChild(glow);
  box.addChild(
    new Graphics()
      .roundRect(0, 0, w, h, 12)
      .stroke({ width: p.reached ? 2.5 : 1.5, color: hue.base, alpha: p.reached ? 1 : 0.6 })
      .roundRect(3, 3, w - 6, h - 6, 10)
      .stroke({ width: 1, color: hue.light, alpha: p.reached ? 0.25 : 0.08 }),
  );
  // name, and the tier reached at the top right with the four pips
  const name = headText(p.def.name, 26, { fill: p.reached ? hue.light : 0xf2e6cf });
  name.anchor.set(0, 0.5);
  name.position.set(14, 22);
  if (name.width > w - 120) name.scale.set((w - 120) / name.width);
  box.addChild(name);
  const pp = pips(p.reached);
  pp.position.set(w - 14 - 3 * 18, 20);
  box.addChild(pp);
  const tierTag = bodyText(p.reached ? TIER_NAMES[p.reached - 1].toUpperCase() : 'NOT YET', 12, p.reached ? hue.light : 0x8a7e70, { fontWeight: '600', letterSpacing: 2 });
  tierTag.anchor.set(1, 0.5);
  tierTag.position.set(w - 14 - 3 * 18 - 14, 21);
  box.addChild(tierTag);
  // the next goal
  // a finished box still says what the milestone is: its Diamond goal
  const goal = done ? `Diamond: ${p.def.goal(p.def.goals[3])}` : `${TIER_NAMES[p.reached]}: ${p.def.goal(p.next)}`;
  const gt = bodyText(goal, 15, done ? hue.light : C.text, { fontWeight: '600' });
  gt.position.set(14, 40);
  if (gt.width > w - 28) gt.scale.set((w - 28) / gt.width);
  box.addChild(gt);
  // "3/8" (or the best time) above the tube's right end
  const fmt = (v: number): string => (p.def.show ? p.def.show(v) : v.toLocaleString('en'));
  const prog = numText(done ? fmt(p.value) : p.def.lower ? `${fmt(p.value)} / ${fmt(p.next)}` : `${fmt(Math.min(p.value, p.next))}/${fmt(p.next)}`, 17, done ? hue.light : toward.light);
  prog.anchor.set(1, 0.5);
  prog.position.set(w - 14, 70);
  box.addChild(prog);
  const pctT = bodyText(done ? 'COMPLETE! EVERY TIER REACHED' : `${Math.floor(p.frac * 100)}% TO ${TIER_NAMES[p.reached].toUpperCase()}`, 12, done ? hue.light : toward.light, { fontWeight: '600', letterSpacing: 1.5 });
  pctT.anchor.set(0, 0.5);
  pctT.position.set(14, 70);
  box.addChild(pctT);
  // the tube, filled toward the next tier in that tier's colour
  const tube = new Tube(w - 28, 20, p.frac, toward.base, toward.light);
  tube.position.set(14, 82);
  box.addChild(tube);
  // reward line, and a Claim button for a reached tier not claimed yet
  const canClaim = p.claimed < p.reached;
  const reward = p.title
    ? `Diamond grants the title ${p.title.name}: ${p.title.text}`
    : canClaim
      ? p.reached - p.claimed > 1
        ? `${p.reached - p.claimed} tiers to claim, ${TIER_NAMES[p.claimed]} first.`
        : `${TIER_NAMES[p.claimed]} reached! Claim its COIN.`
      : done
        ? 'All 100 COIN claimed.'
        : `${TIER_NAMES[p.reached]} pays ${TIER_COIN[p.reached]} COIN.`;
  const rt = bodyText(reward, 13, p.title && done ? hue.light : C.textDim, { wordWrap: true, wordWrapWidth: canClaim ? w - 28 - 130 : w - 28, lineHeight: 15 });
  rt.position.set(14, 110);
  if (rt.height > 34) rt.scale.set(34 / rt.height);
  box.addChild(rt);
  if (canClaim) {
    const btn = new Btn(`Claim +${TIER_COIN[p.claimed]}`, 120, 36, onClaim, 'green');
    btn.position.set(w - 14 - 60, 126);
    box.addChild(btn);
    gsap.to(btn.scale, { x: 1.05, y: 1.05, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }
  // finished boxes twinkle a little
  const stars: Graphics[] = [];
  if (done) {
    for (const [x, y, r] of [[10, 8, 7], [w - 8, h - 10, 8], [w * 0.55, 6, 5], [24, h - 6, 5], [w - 30, 8, 5]] as [number, number, number][]) {
      const s = star(r, 0xffffff);
      s.position.set(x, y);
      s.eventMode = 'none';
      stars.push(s);
      box.addChild(s);
    }
  }
  const ph = Math.random() * 6;
  box.tick = (t: number): void => {
    tube.tick(t);
    if (rings) glow.alpha = 0.75 + 0.25 * Math.sin(t * 1.6 + ph);
    stars.forEach((s, i) => {
      s.alpha = 0.35 + 0.65 * Math.max(0, Math.sin(t * 1.8 + i * 1.7 + ph));
      s.rotation = t * 0.4 + i;
    });
  };
  // nothing in the art layers takes taps (only the Claim button)
  for (const ch of box.children) if (!(ch instanceof Btn)) ch.eventMode = 'none';
  return box;
}

/**
 * The Milestones tab: a summary line, then a scrolling list sorted by
 * progress (Completionist pinned first, then highest tier, then closest to
 * the next tier). The order is fixed while the tab is open, so claiming never
 * makes boxes jump. `onCoin` is told when a claim adds COIN. `claimAt` centres
 * a small (100 wide) Claim all button, shown only while COIN waits.
 */
export function milestonesPane(layer: Container, W: number, y0: number, height: number, onCoin?: (coin: number) => void, claimAt?: { x: number; y: number }): void {
  const sum = bodyText('', 16, C.textDim, { align: 'center', wordWrap: true, wordWrapWidth: W - 40, lineHeight: 20 });
  sum.anchor.set(0.5, 0);
  sum.position.set(W / 2, y0);
  layer.addChild(sum);
  let claimBtn: Btn | null = null;
  const summary = (): void => {
    const all = allProgress();
    const reached = all.reduce((n, p) => n + p.reached, 0);
    const waiting = unclaimedCoin();
    sum.text = `${reached} of ${all.length * 4} tiers reached${waiting ? ` · ${waiting} COIN to claim` : ''}\nEach tier pays COIN. Some grant a title at Diamond.`;
    if (claimBtn) {
      claimBtn.visible = waiting > 0;
      claimBtn.setSub(`+${waiting} COIN`);
    }
  };
  const boxTop = y0 + 50;
  const box = new ScrollBox(W, y0 + height - boxTop);
  box.position.set(0, boxTop);
  layer.addChild(box);
  const inner = box.inner;
  const bw = W - 24;
  const boxes: Box[] = [];
  const make = (pr: Progress, at: number): Box => {
    const b = milestoneBox(pr, bw, () => {
      if (box.dragged()) return;
      const coin = claim(pr.def.id);
      if (!coin) return;
      onCoin?.(coin);
      rebuild(b, pr.def, at);
      summary();
    });
    b.position.set(12, at);
    return b;
  };
  /** Swaps a box for a fresh one showing the milestone's current state. */
  const rebuild = (b: Box, def: Progress['def'], at: number): Box => {
    const nb = make(progressOf(def), at);
    boxes[boxes.indexOf(b)] = nb;
    inner.addChildAt(nb, inner.getChildIndex(b));
    gsap.killTweensOf(b);
    b.destroy({ children: true });
    gsap.from(nb.scale, { x: 1.03, y: 1.03, duration: 0.3, ease: 'back.out(2)' });
    return nb;
  };
  const defs: Progress['def'][] = [];
  let y = 0;
  sortedProgress(ctxNow()).forEach((p, i) => {
    const b = make(p, y);
    boxes.push(b);
    defs.push(p.def);
    inner.addChild(b);
    if (i < 6) gsap.from(b, { alpha: 0, duration: 0.25, delay: i * 0.04 });
    y += BOX_H + 12;
  });
  box.setContentHeight(y);
  if (claimAt) {
    claimBtn = new Btn('Claim all', 100, 46, () => {
      const before = boxes.map((b, i) => {
        const p = progressOf(defs[i]);
        return { b, def: defs[i], at: b.y, can: p.claimed < p.reached };
      });
      const coin = claimAll();
      if (!coin) return;
      onCoin?.(coin);
      for (const e of before) if (e.can) rebuild(e.b, e.def, e.at);
      summary();
    }, 'green', ' ');
    claimBtn.position.set(claimAt.x, claimAt.y);
    layer.addChild(claimBtn);
  }
  summary();
  // one ticker for every tube; only boxes in view are animated
  let t = 0;
  const tick = (tk: Ticker): void => {
    if (layer.destroyed) {
      Ticker.shared.remove(tick);
      return;
    }
    if (!layer.visible || !layer.parent?.visible) return;
    t += tk.deltaMS / 1000;
    const top = box.scroll - BOX_H;
    const bottom = box.scroll + height;
    for (const b of boxes) if (!b.destroyed && b.y > top && b.y < bottom) b.tick?.(t);
  };
  Ticker.shared.add(tick);
  layer.on('destroyed', () => Ticker.shared.remove(tick));
}
