// The Portal blow (Khen 2026-12-14): after the end report of a winning run, a
// screen shows the Hollow Door being struck. Lightning hits it, the ground
// shakes, cracks spread over the picture, the damage number pops and the HP
// bar drains from the old value to the new. When the blow breaks the Door it
// is struck a second time and swings open. Tap to skip to the end; Continue
// goes on (main.ts plays the Door's story hint, then the milestones and the
// House Cup). Plain strokes and flashes only, no ember/glow particles.

import { Container, Graphics, Sprite, type Text } from 'pixi.js';
import gsap from 'gsap';
import { PORTAL, doorArt, type PortalStrike } from '../../game/portal';
import { T, has } from '../assets';
import { sfx } from '../../audio/audio';
import { C, bodyText, headText, numText } from '../theme';
import { Btn, RunScreen, bgTexture, type Ctx } from './kit';

const PURPLE = 0xa070ff;
const LILAC = 0xe2c8ff;

/** "9,820" */
const n = (x: number): string => Math.round(x).toLocaleString('en-US');

/** Door picture names for an HP: the big painting, or its small copy if that's all there is. */
function doorTex(hp: number): string | undefined {
  const d = doorArt(hp);
  return [`portal_door_${d}`, `portal_door_${d}_s`].find((x) => has(x));
}

/** Big paintings the screen wants loaded first (main.ts passes these to showWithBg). */
export function portalStrikeArt(s: PortalStrike): string[] {
  return [...new Set([s.before, s.after].map((hp) => `portal_door_${doorArt(hp)}`))];
}

/** A jagged line from a to b (midpoint displacement), as a flat point list. */
function jag(a: { x: number; y: number }, b: { x: number; y: number }, rough: number, depth = 5): number[] {
  let pts = [a, b];
  let r = rough;
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1];
      const q = pts[i];
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const off = (Math.random() * 2 - 1) * r;
      next.push({ x: (p.x + q.x) / 2 + (-(q.y - p.y) / len) * off, y: (p.y + q.y) / 2 + ((q.x - p.x) / len) * off }, q);
    }
    pts = next;
    r *= 0.55;
  }
  return pts.flatMap((p) => [p.x, p.y]);
}

/** A lightning bolt from the top of the screen down to (x, y), with a couple of side forks. */
function bolt(x0: number, x: number, y: number, big: boolean): Graphics {
  const g = new Graphics();
  g.eventMode = 'none';
  const main = jag({ x: x0, y: -20 }, { x, y }, big ? 70 : 50);
  const forks: number[][] = [];
  for (let i = 0; i < (big ? 4 : 2); i++) {
    const k = 0.3 + Math.random() * 0.45;
    const at = Math.floor((main.length / 2) * k) * 2;
    const sx = main[at];
    const sy = main[at + 1];
    const side = Math.random() < 0.5 ? -1 : 1;
    forks.push(jag({ x: sx, y: sy }, { x: sx + side * (60 + Math.random() * 80), y: sy + 80 + Math.random() * 90 }, 25, 4));
  }
  const line = (pts: number[], w: number, color: number, alpha: number): void => {
    g.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.stroke({ width: w, color, alpha, join: 'round', cap: 'round' });
  };
  for (const f of forks) line(f, big ? 7 : 5, PURPLE, 0.55);
  for (const f of forks) line(f, 2, 0xffffff, 0.9);
  line(main, big ? 18 : 13, PURPLE, 0.5);
  line(main, big ? 7 : 5, LILAC, 0.9);
  line(main, big ? 3 : 2.2, 0xffffff, 1);
  return g;
}

/** Crack paths spreading from (cx, cy) over a picture `size` wide; drawn bit by bit. */
interface Crack {
  pts: { x: number; y: number }[];
  /** where along the main crack (0..1) it starts (branches start partway) */
  from: number;
}
function makeCracks(cx: number, cy: number, size: number, count: number): Crack[] {
  const out: Crack[] = [];
  const walk = (x: number, y: number, ang: number, len: number, segs: number): { x: number; y: number }[] => {
    const pts = [{ x, y }];
    for (let i = 0; i < segs; i++) {
      ang += (Math.random() * 2 - 1) * 0.55;
      x += Math.cos(ang) * (len / segs);
      y += Math.sin(ang) * (len / segs);
      pts.push({ x, y });
    }
    return pts;
  };
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + Math.random() * 0.6;
    const len = size * (0.22 + Math.random() * 0.24);
    const pts = walk(cx, cy, ang, len, 7);
    out.push({ pts, from: 0 });
    // a side branch off the middle of each crack
    const at = 2 + Math.floor(Math.random() * 3);
    out.push({ pts: walk(pts[at].x, pts[at].y, ang + (Math.random() < 0.5 ? -0.9 : 0.9), len * 0.4, 4), from: at / 7 });
  }
  return out;
}
function drawCracks(g: Graphics, cracks: Crack[], p: number): void {
  g.clear();
  for (const layer of [0, 1]) {
    for (const c of cracks) {
      const k = Math.max(0, Math.min(1, (p - c.from) / (1 - c.from)));
      if (k <= 0) continue;
      const segs = c.pts.length - 1;
      const upto = k * segs;
      g.moveTo(c.pts[0].x, c.pts[0].y);
      for (let i = 1; i <= Math.ceil(upto); i++) {
        const a = c.pts[i - 1];
        const b = c.pts[i];
        const t = Math.min(1, upto - (i - 1));
        g.lineTo(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
      }
      const main = c.from === 0;
      if (layer === 0) g.stroke({ width: main ? 5 : 3, color: 0x0a0410, alpha: 0.95, join: 'round', cap: 'round' });
      else g.stroke({ width: main ? 1.6 : 1, color: 0xd9b6ff, alpha: 0.95, join: 'round', cap: 'round' });
    }
  }
}

/** One line under the HP: how the Door looks now. No numbers (Khen). */
function doorLine(hp: number): string {
  if (hp <= 0) return 'Something on the other side is waking.';
  const d = doorArt(hp);
  if (d === 'sealed') return 'The seal holds, but it felt that.';
  if (d === 'cracked') return 'The cracks are spreading.';
  return 'The Door is close to breaking.';
}

export class PortalStrikeScene extends RunScreen {
  private tl: gsap.core.Timeline;
  private done = false;
  private left = false;
  private finishAll: () => void;
  private readonly onNext: () => void;

  constructor(ctx: Ctx, s: PortalStrike, onNext: () => void) {
    super(ctx);
    this.onNext = onNext;
    const breaks = s.after <= 0;
    const bgS = this.paintBg(bgTexture(['bg_title']), 0.72);
    // a little extra size so the quake never shows the edges
    bgS.scale.set(bgS.scale.x * 1.06);
    bgS.position.set(this.W / 2 - bgS.width / 2, this.H / 2 - bgS.height / 2);
    this.vignette(200, 260);

    // the heading, picture and HP sit in one block, centred above the button
    const pic = Math.min(this.W - 40, this.H - this.top - 360);
    const blockH = 104 + pic + 110;
    const y0 = this.top + Math.max(0, (this.H - 100 - this.top - blockH) / 2);
    const head = headText('The Hollow Door', 40, { fill: LILAC });
    head.position.set(this.W / 2, y0 + 44);
    if (head.width > this.W - 30) head.scale.set((this.W - 30) / head.width);
    this.content.addChild(head);
    const sub = bodyText('Your win strikes the Door', 17, C.textDim, { fontWeight: '600' });
    sub.anchor.set(0.5, 0);
    sub.position.set(this.W / 2, y0 + 70);
    this.content.addChild(sub);

    // the picture (both states stacked: the new one fades in on impact)
    const pcx = this.W / 2;
    const pcy = y0 + 104 + pic / 2;
    const frame = new Container();
    frame.position.set(pcx, pcy);
    frame.eventMode = 'none';
    frame.addChild(new Graphics().roundRect(-pic / 2 - 4, -pic / 2 - 4, pic + 8, pic + 8, 14).fill(0x050302).stroke({ width: 2.5, color: PURPLE }));
    const art = new Container();
    const mask = new Graphics().roundRect(-pic / 2, -pic / 2, pic, pic, 12).fill(0xffffff);
    art.mask = mask;
    frame.addChild(art, mask);
    const sprite = (hp: number): Sprite | undefined => {
      const name = doorTex(hp);
      if (!name) return undefined;
      const sp = new Sprite(T(name));
      sp.anchor.set(0.5);
      sp.scale.set(pic / (sp.texture.width || 1));
      art.addChild(sp);
      return sp;
    };
    sprite(s.before);
    const swaps = doorArt(s.after) !== doorArt(s.before);
    const afterSp = swaps ? sprite(s.after) : undefined;
    if (afterSp) afterSp.alpha = 0;
    const cracksG = new Graphics();
    art.addChild(cracksG);
    // the picture darkens a little before the strike, and flashes on it
    const shade = new Graphics().rect(-pic / 2, -pic / 2, pic, pic).fill(0x000000);
    shade.alpha = 0;
    const hitFlash = new Graphics().rect(-pic / 2, -pic / 2, pic, pic).fill(0xffffff);
    hitFlash.alpha = 0;
    art.addChild(shade, hitFlash);
    this.content.addChild(frame);
    const share = Math.min(1, s.dmg / PORTAL.hp);
    const cracks = makeCracks((Math.random() - 0.5) * pic * 0.1, pic * 0.05, pic, Math.max(3, Math.min(9, Math.round(3 + share * 40))));
    const crackP = { p: 0 };

    // the damage number, over the picture
    const dmgT = numText(`-${n(s.dmg)}`, 68, 0xffd6f0, 0x2a0838);
    dmgT.position.set(pcx, pcy - pic * 0.3);
    dmgT.alpha = 0;
    dmgT.eventMode = 'none';
    this.content.addChild(dmgT);
    const dmgLabel = bodyText('DAMAGE', 15, LILAC, { fontWeight: '700', letterSpacing: 3, stroke: { color: 0x1a0828, width: 4, join: 'round' } });
    dmgLabel.anchor.set(0.5, 0);
    dmgLabel.position.set(pcx, dmgT.y + 34);
    dmgLabel.alpha = 0;
    dmgLabel.eventMode = 'none';
    this.content.addChild(dmgLabel);

    // HP bar: a pale "lost" part that lags behind the purple fill
    const bw = this.W - 60;
    const bh = 18;
    const by = pcy + pic / 2 + 34;
    const bar = new Container();
    bar.eventMode = 'none';
    bar.position.set(this.W / 2, by);
    bar.addChild(new Graphics().roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2).fill({ color: 0x0a0612, alpha: 0.92 }).stroke({ width: 1.5, color: 0x050302 }));
    const lag = new Graphics();
    const fill = new Graphics();
    bar.addChild(lag, fill, new Graphics().roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2).stroke({ width: 1.2, color: 0xd6b8ff, alpha: 0.6 }));
    this.content.addChild(bar);
    const seg = (g: Graphics, hp: number, color: number): void => {
      g.clear();
      const k = Math.max(0, Math.min(1, hp / PORTAL.hp));
      if (k > 0) g.roundRect(-bw / 2 + 2, -bh / 2 + 2, Math.max(bh - 4, (bw - 4) * k), bh - 4, (bh - 4) / 2).fill({ color });
    };
    const hp = { v: s.before, lag: s.before };
    const hpT = bodyText('', 19, LILAC, { fontWeight: '600' });
    hpT.anchor.set(0.5, 0);
    hpT.position.set(this.W / 2, by + 16);
    hpT.eventMode = 'none';
    this.content.addChild(hpT);
    const paintHp = (): void => {
      seg(lag, hp.lag, 0xfff0ff);
      seg(fill, hp.v, PURPLE);
      hpT.text = hp.v > 0 ? `${n(hp.v)} / ${n(PORTAL.hp)} HP` : `0 / ${n(PORTAL.hp)} HP`;
    };
    paintHp();

    const line = bodyText(doorLine(s.after), 18, C.text, { align: 'center', wordWrap: true, wordWrapWidth: this.W - 60, fontStyle: 'italic' });
    line.anchor.set(0.5, 0);
    line.position.set(this.W / 2, by + 46);
    line.alpha = 0;
    line.eventMode = 'none';
    this.content.addChild(line);
    let broken: Text | undefined;
    // its resting scale (the pop-in tween starts it bigger)
    let bs = 1;
    if (breaks) {
      broken = headText('The Door is broken!', 38, { fill: 0xffd6f0 });
      broken.position.set(pcx, pcy + pic * 0.32);
      if (broken.width > pic - 10) broken.scale.set((pic - 10) / broken.width);
      broken.alpha = 0;
      broken.eventMode = 'none';
      bs = broken.scale.x;
      this.content.addChild(broken);
    }

    // full-screen flash and the bolts sit over everything
    const sky = new Graphics().rect(-this.ext - 2, 0, this.W + this.ext * 2 + 4, this.H + this.foot).fill(0xf2e8ff);
    sky.alpha = 0;
    sky.eventMode = 'none';
    const bolts = new Container();
    bolts.eventMode = 'none';
    this.overlay.addChild(sky, bolts);

    const skip = bodyText('Tap to skip', 14, C.textDim);
    skip.anchor.set(0.5);
    skip.position.set(this.W / 2, this.H - 40);
    skip.eventMode = 'none';
    this.content.addChild(skip);
    const nb = new Btn('Continue', 260, 56, () => this.leave(), 'green');
    nb.position.set(this.W / 2, this.H - 58);
    nb.visible = false;
    this.content.addChild(nb);

    // the earthquake moves the background and everything on it (not the button)
    const shakeOn = [this.bg, frame, dmgT, dmgLabel, bar, hpT, line, head, sub, ...(broken ? [broken] : [])];
    const rest = shakeOn.map((o) => ({ x: o.x, y: o.y }));
    const quakeP = { q: 0 };
    const applyQuake = (): void => {
      const q = quakeP.q;
      const dx = (Math.random() * 2 - 1) * 16 * q;
      const dy = (Math.random() * 2 - 1) * 10 * q;
      shakeOn.forEach((o, i) => o.position.set(rest[i].x + dx, rest[i].y + dy));
    };
    const strikeBolt = (big: boolean): void => {
      const g = bolt(pcx + (Math.random() * 2 - 1) * 70, pcx + (Math.random() - 0.5) * pic * 0.1, pcy + pic * 0.05, big);
      bolts.addChild(g);
      gsap.timeline({ onComplete: () => g.destroy() })
        .to(g, { alpha: 0.25, duration: 0.05 })
        .to(g, { alpha: 1, duration: 0.04 })
        .to(g, { alpha: 0.4, duration: 0.06 })
        .to(g, { alpha: 1, duration: 0.04 })
        .to(g, { alpha: 0, duration: 0.3, delay: 0.08 });
    };

    // the timeline: calm, darken, strike, quake + cracks, number, drain
    const hit = 0.9;
    const tl = gsap.timeline();
    tl.to(shade, { alpha: 0.35, duration: 0.6, ease: 'sine.in' }, 0.2);
    tl.call(() => { strikeBolt(false); sfx('thunder'); }, undefined, hit - 0.08);
    tl.fromTo(sky, { alpha: 0 }, { alpha: 0.85, duration: 0.05 }, hit - 0.04);
    tl.to(sky, { alpha: 0, duration: 0.45, ease: 'power2.out' }, hit + 0.04);
    tl.fromTo(hitFlash, { alpha: 0 }, { alpha: 0.9, duration: 0.04 }, hit);
    tl.to(hitFlash, { alpha: 0, duration: 0.5 }, hit + 0.05);
    tl.to(shade, { alpha: 0, duration: 0.5 }, hit + 0.05);
    tl.call(() => sfx('quake'), undefined, hit + 0.05);
    tl.fromTo(quakeP, { q: 1 }, { q: 0, duration: 1.5, ease: 'power1.out', onUpdate: applyQuake }, hit);
    tl.to(crackP, { p: 1, duration: 0.9, ease: 'power2.out', onUpdate: () => drawCracks(cracksG, cracks, crackP.p) }, hit);
    if (afterSp && !breaks) tl.to(afterSp, { alpha: 1, duration: 0.6 }, hit + 0.15);
    tl.fromTo(dmgT, { alpha: 0 }, { alpha: 1, duration: 0.1 }, hit + 0.15);
    tl.fromTo(dmgT.scale, { x: 2.6, y: 2.6 }, { x: 1, y: 1, duration: 0.5, ease: 'back.out(2.2)' }, hit + 0.15);
    tl.to(dmgLabel, { alpha: 1, duration: 0.3 }, hit + 0.45);
    tl.to(hp, { v: s.after, duration: 1.3, ease: 'power2.inOut', onUpdate: paintHp }, hit + 0.35);
    tl.to(hp, { lag: s.after, duration: 0.6, ease: 'power1.in', onUpdate: paintHp }, hit + 1.65);
    let end = hit + 2.3;
    if (breaks) {
      // the Door gives way: a second, bigger strike, and it swings open
      const hit2 = end;
      tl.to(shade, { alpha: 0.45, duration: 0.4 }, hit2 - 0.4);
      tl.call(() => { strikeBolt(true); strikeBolt(true); sfx('thunder'); }, undefined, hit2 - 0.08);
      tl.fromTo(sky, { alpha: 0 }, { alpha: 1, duration: 0.05 }, hit2 - 0.04);
      tl.to(sky, { alpha: 0, duration: 0.7, ease: 'power2.out' }, hit2 + 0.06);
      tl.to(shade, { alpha: 0, duration: 0.6 }, hit2 + 0.05);
      tl.call(() => sfx('quake'), undefined, hit2 + 0.05);
      tl.fromTo(quakeP, { q: 1.3 }, { q: 0, duration: 2, ease: 'power1.out', onUpdate: applyQuake }, hit2);
      if (afterSp) tl.to(afterSp, { alpha: 1, duration: 0.8 }, hit2 + 0.1);
      tl.to(cracksG, { alpha: 0, duration: 0.6 }, hit2 + 0.1);
      tl.to(dmgT, { alpha: 0, duration: 0.3 }, hit2);
      tl.to(dmgLabel, { alpha: 0, duration: 0.3 }, hit2);
      if (broken) {
        tl.to(broken, { alpha: 1, duration: 0.2 }, hit2 + 0.5);
        tl.fromTo(broken.scale, { x: broken.scale.x * 2, y: broken.scale.y * 2 }, { x: broken.scale.x, y: broken.scale.y, duration: 0.5, ease: 'back.out(1.8)' }, hit2 + 0.5);
      }
      end = hit2 + 1.6;
    }
    tl.to(line, { alpha: 1, duration: 0.4 }, end - 0.3);
    tl.call(() => this.finishAll(), undefined, end);
    this.tl = tl;

    // skipping jumps every part to how it ends
    this.finishAll = (): void => {
      if (this.done || this.destroyed) return;
      this.done = true;
      tl.kill();
      quakeP.q = 0;
      shakeOn.forEach((o, i) => o.position.set(rest[i].x, rest[i].y));
      sky.alpha = 0;
      shade.alpha = 0;
      hitFlash.alpha = 0;
      for (const b of bolts.removeChildren()) {
        gsap.killTweensOf(b);
        b.destroy();
      }
      crackP.p = 1;
      drawCracks(cracksG, cracks, 1);
      if (afterSp) afterSp.alpha = 1;
      cracksG.alpha = breaks ? 0 : 1;
      dmgT.scale.set(1);
      dmgT.alpha = breaks ? 0 : 1;
      dmgLabel.alpha = breaks ? 0 : 1;
      if (broken) {
        gsap.killTweensOf(broken.scale);
        broken.scale.set(bs);
        broken.alpha = 1;
      }
      hp.v = s.after;
      hp.lag = s.after;
      paintHp();
      line.alpha = 1;
      skip.visible = false;
      nb.visible = true;
      gsap.from(nb, { alpha: 0, duration: 0.25 });
    };
    this.on('pointertap', () => this.finishAll());
  }

  /** Fades everything but the backdrop away, so the Door's story plays on an empty stage. */
  clearStage(): Promise<void> {
    return new Promise((resolve) => {
      this.overlay.visible = false;
      this.content.eventMode = 'none';
      gsap.to(this.content, {
        alpha: 0,
        duration: 0.3,
        onComplete: () => {
          this.content.visible = false;
          resolve();
        },
      });
      // never wait on a stuck animation
      setTimeout(resolve, 600);
    });
  }

  private leave(): void {
    if (this.left) return;
    this.left = true;
    this.onNext();
  }

  onBackKey(): void {
    if (!this.done) this.finishAll();
    else this.leave();
  }

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    this.tl?.kill();
    super.destroy(options);
  }
}
