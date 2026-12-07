// Gathering node (v6 design 4.3): a 5-second tapping minigame. Tap the spot to
// fill the bar; sparkles that pop up on it count as 3 taps. Half a bar adds 1
// material, a full bar adds 2 (Year 1 yield: 2 to 4, +1 per later year).

import { Container, Graphics, Point, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { GATHER, MAT_BY_ID, RUNE_BY_ID, gatherYield, spotIn } from '../../game/craft';
import { actOf, finishGather, type RunState } from '../../game/run';
import { sfx } from '../../audio/audio';
import { T, has } from '../assets';
import { hslice } from '../uiArt';
import { burst, flashAt, floatText, wait } from '../fx';
import { C, bodyText, headText, hex, numText } from '../theme';
import { Btn, Ctx, SCREEN_BG, kill, panel, vGrad } from './kit';
import { NodeScreen, matStrip } from './NodeScenes';
import { icon } from './Spellbook';

export class GatherScene extends NodeScreen {
  private onDone: () => void;
  private taps = 0;
  private started = false;
  private over = false;
  private obj!: Sprite;
  private objLayer = new Container();
  private barFill = new Graphics();
  private barH = 22;
  private barW = 0;
  private timerText!: ReturnType<typeof numText>;
  private hint!: ReturnType<typeof bodyText>;
  private yieldText!: ReturnType<typeof headText>;
  private sparkles = new Container();
  private colors: number[] = [];
  private center = { x: 0, y: 0 };
  private timerY = 0;
  /** Where the mouse last was (scene space), so Space can tap there. */
  private mouseAt: { x: number; y: number } | null = null;
  private sparkleHits = new Map<Container, () => void>();
  private onKey = (e: KeyboardEvent): void => {
    if (e.code !== 'Space' && e.key !== ' ') return;
    e.preventDefault();
    // holding Space down does not auto-tap: one press, one tap
    if (e.repeat || this.destroyed || this.over || this.objLayer.eventMode === 'none') return;
    this.keyTap();
  };

  constructor(ctx: Ctx, run: RunState, save: () => void, onDone: () => void) {
    super(ctx, run, save, SCREEN_BG.gather, 0.45);
    this.onDone = onDone;
    const s = run.screen;
    if (s.kind !== 'gather') return;
    const act = actOf(run);
    const spot = spotIn(s.spot, act);
    this.colors = spot.runes.map((r) => hex(RUNE_BY_ID[r].color));
    const y = this.heading(spot.name, `${spot.flavor} ${spot.verb} fast for ${GATHER.seconds} seconds. Sparkles count triple!`);
    // what it yields
    const yields = new Container();
    spot.runes.forEach((r, i) => {
      const ic = icon(`rune_${r}`, 34);
      ic.position.set(i * 118, 0);
      const t = bodyText(`${RUNE_BY_ID[r].name}`, 17, C.text, { fontWeight: '600' });
      t.anchor.set(0, 0.5);
      t.position.set(i * 118 + 22, 0);
      yields.addChild(ic, t);
    });
    yields.position.set(this.W / 2 - 88, y + 16);
    this.content.addChild(yields);

    // the countdown sits under the rune row (never over it), the spot under the countdown
    this.timerY = Math.max(this.H * 0.28, y + 16 + 56);
    const top = this.timerY + 28;
    const bottom = this.H * 0.68 - 18; // the "tap to start" hint and the bar below
    const objSize = Math.max(140, Math.min(260, this.W * 0.66, bottom - top));
    // the spot's art is anchored a little below its middle (0.55)
    const cy = Math.min(Math.max(this.H * 0.5, top + objSize * 0.55), bottom - objSize * 0.45);
    this.center = { x: this.W / 2, y: cy };
    this.content.addChild(this.objLayer, this.sparkles);
    // soft glow in the spot's rune colours behind the object
    const glow = new Graphics();
    this.colors.forEach((c, i) => {
      for (let k = 6; k >= 1; k--) glow.circle(this.center.x + (i ? 30 : -30), this.center.y, 30 + k * 20).fill({ color: c, alpha: 0.045 });
    });
    this.objLayer.addChild(glow);
    // each year reskins the spot; Year 1's look until a year's painting is in
    this.obj = new Sprite(T(has(`gather_${s.spot}_act${act}`) ? `gather_${s.spot}_act${act}` : `gather_${s.spot}_act1`));
    this.obj.anchor.set(0.5, 0.55);
    this.obj.width = this.obj.height = objSize;
    this.obj.position.copyFrom(this.center);
    this.objLayer.addChild(this.obj);

    if (s.done) {
      this.showResult(false);
      return;
    }
    this.buildHud();
    this.objLayer.eventMode = 'static';
    this.objLayer.cursor = 'pointer';
    const r = this.obj.width * 0.62;
    this.objLayer.hitArea = { contains: (x: number, y2: number) => (x - this.center.x) ** 2 + (y2 - this.center.y) ** 2 < r * r };
    this.objLayer.on('pointerdown', (e) => {
      e.stopPropagation();
      this.tap(1, e.global ? this.toLocal(e.global) : this.center);
    });
    // keyboard: Space taps where the mouse is, so you don't wear your mouse out
    this.on('globalpointermove', (e) => {
      this.mouseAt = this.toLocal(e.global);
    });
    window.addEventListener('keydown', this.onKey);
    gsap.to(this.obj.scale, { x: this.obj.scale.x * 1.04, y: this.obj.scale.y * 1.04, duration: 0.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  private hud = new Container();

  private buildHud(): void {
    const W = this.W;
    this.content.addChild(this.hud);
    // countdown above the object
    this.timerText = numText(GATHER.seconds.toFixed(1), 46, 0xfff0c0);
    this.timerText.position.set(W / 2, this.timerY);
    this.hud.addChild(this.timerText);
    // the bar, with marks where the yield goes up
    const by = this.H * 0.76;
    this.barW = W - 70;
    const bx = 35;
    // the painted frame's iron ends are about 20 units long: the fill runs between them
    const art = hslice('bar_frame', this.barW + 40, 34);
    const frame = art ?? panel(this.barW + 12, 34, 17, 0.95);
    frame.position.set(art ? bx - 20 : bx - 6, by - 17);
    this.hud.addChild(frame);
    this.barH = art ? 18 : 22;
    this.barFill.position.set(bx, by - this.barH / 2);
    this.hud.addChild(this.barFill);
    for (const f of [0.5, 1]) {
      const x = bx + this.barW * f - (f === 1 ? 2 : 0);
      const mk = new Graphics().rect(x - 1.5, by - 14, 3, 28).fill({ color: C.goldLight, alpha: 0.8 });
      const t = headText(`+${f === 1 ? 2 : 1}`, 20);
      t.position.set(Math.min(x, W - 24), by - 30);
      this.hud.addChild(mk, t);
    }
    this.yieldText = headText(`Yield: ${gatherYield(0, actOf(this.run))} materials`, 26);
    this.yieldText.position.set(W / 2, by + 38);
    this.hud.addChild(this.yieldText);
    this.hint = bodyText(`Tap the ${spotIn((this.run.screen as { spot: string }).spot, actOf(this.run)).name.toLowerCase()} to start!`, 20, C.goldLight, { fontWeight: '600' });
    this.hint.anchor.set(0.5);
    this.hint.position.set(W / 2, this.H * 0.68);
    this.hud.addChild(this.hint);
    gsap.to(this.hint, { alpha: 0.4, duration: 0.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    this.drawBar();
  }

  private fill(): number {
    return Math.min(1, this.taps / GATHER.taps);
  }

  private drawBar(): void {
    const f = this.fill();
    const g = this.barFill;
    g.clear();
    const bh = this.barH;
    g.roundRect(0, 0, this.barW, bh, bh / 2).fill({ color: 0x0a0706 });
    if (f > 0) {
      const [a, b] = this.colors.map((c) => `#${c.toString(16).padStart(6, '0')}`);
      const fill = has('bar_fill_gold') ? { texture: T('bar_fill_gold'), textureSpace: 'local' as const } : { fill: vGrad([[0, '#fff4c8'], [0.4, a], [1, b]]) };
      g.roundRect(0, 0, Math.max(bh, this.barW * f), bh, bh / 2).fill(fill);
      g.roundRect(4, 3, Math.max(14, this.barW * f - 8), bh * 0.27, 3).fill({ color: 0xffffff, alpha: 0.3 });
    }
    if (this.yieldText) this.yieldText.text = `YIELD: ${gatherYield(f, actOf(this.run))} MATERIALS`;
  }

  private tap(n: number, at: { x: number; y: number }): void {
    if (this.over) return;
    if (!this.started) this.start();
    const before = gatherYield(this.fill(), actOf(this.run));
    this.taps += n;
    this.drawBar();
    sfx(n > 1 ? 'sparkle' : 'gather', this.fill());
    const color = this.colors[Math.floor(Math.random() * this.colors.length)];
    burst(this.content, at.x, at.y, color, n > 1 ? 18 : 6, n > 1 ? 140 : 80, 0.16);
    gsap.killTweensOf(this.objLayer.scale);
    this.objLayer.pivot.set(this.center.x, this.center.y);
    this.objLayer.position.set(this.center.x, this.center.y);
    gsap.fromTo(this.objLayer.scale, { x: 1.06, y: 0.92 }, { x: 1, y: 1, duration: 0.18, ease: 'back.out(3)' });
    const after = gatherYield(this.fill(), actOf(this.run));
    if (after > before) {
      flashAt(this.content, this.W / 2, this.H * 0.76, C.gold, 2.4);
      sfx('coin', 0.5, 0.7);
      floatText(this.overlay, this.W / 2, this.H * 0.7, `+1 MATERIAL`, C.goldLight, 30, 40);
      gsap.fromTo(this.yieldText.scale, { x: 1.4, y: 1.4 }, { x: 1, y: 1, duration: 0.35, ease: 'back.out(2)' });
    }
  }

  /**
   * Space bar: a tap at the mouse. A sparkle under the mouse counts triple;
   * anywhere else taps the spot itself (with no mouse, its middle).
   */
  private keyTap(): void {
    const at = this.mouseAt ?? this.center;
    const g = this.toGlobal(new Point(at.x, at.y));
    for (const [sp, hit] of [...this.sparkleHits].reverse()) {
      if (sp.destroyed) continue;
      const l = sp.toLocal(g);
      if (sp.hitArea?.contains(l.x, l.y)) return hit();
    }
    const l = this.objLayer.toLocal(g);
    const onSpot = !!this.objLayer.hitArea?.contains(l.x, l.y);
    this.tap(1, onSpot ? at : this.center);
  }

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    window.removeEventListener('keydown', this.onKey);
    super.destroy(options);
  }

  private start(): void {
    this.started = true;
    gsap.killTweensOf(this.hint);
    gsap.to(this.hint, { alpha: 0, duration: 0.2 });
    const t0 = performance.now();
    const tick = (): void => {
      if (this.destroyed || this.over) return;
      const left = Math.max(0, GATHER.seconds - (performance.now() - t0) / 1000);
      this.timerText.text = left.toFixed(1);
      this.timerText.style.fill = left < 1.5 ? 0xff7a5a : 0xfff0c0;
      if (left <= 0) void this.end();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    // sparkles pop up on the object now and then; each tap on one counts 3
    const spawn = (): void => {
      if (this.destroyed || this.over) return;
      this.sparkle();
      gsap.delayedCall(0.55 + Math.random() * 0.45, spawn);
    };
    gsap.delayedCall(0.4, spawn);
  }

  private sparkle(): void {
    const s = new Container();
    const g = new Graphics();
    const star = (r1: number, r2: number): number[] => {
      const pts: number[] = [];
      for (let i = 0; i < 8; i++) {
        const r = i % 2 ? r2 : r1;
        const a = -Math.PI / 2 + (i * Math.PI) / 4;
        pts.push(Math.cos(a) * r, Math.sin(a) * r);
      }
      return pts;
    };
    for (let k = 4; k >= 1; k--) g.circle(0, 0, 8 + k * 6).fill({ color: 0xffe08a, alpha: 0.08 });
    g.poly(star(22, 7)).fill(0xfff4c0).stroke({ width: 3, color: C.ink });
    s.addChild(g);
    const ang = Math.random() * Math.PI * 2;
    const rr = Math.random() * this.obj.width * 0.34;
    s.position.set(this.center.x + Math.cos(ang) * rr, this.center.y - 10 + Math.sin(ang) * rr * 0.8);
    s.eventMode = 'static';
    s.cursor = 'pointer';
    s.hitArea = { contains: (x: number, y: number) => x * x + y * y < 34 * 34 };
    let used = false;
    const hit = (): void => {
      if (used || this.over) return;
      used = true;
      this.tap(GATHER.sparkle, s.position);
      floatText(this.overlay, s.x, s.y - 20, '+3', 0xffe08a, 34, 40);
      gsap.killTweensOf(s);
      gsap.killTweensOf(s.scale);
      this.sparkleHits.delete(s);
      kill(s);
    };
    s.on('pointerdown', (e) => {
      e.stopPropagation();
      hit();
    });
    this.sparkleHits.set(s, hit);
    s.on('destroyed', () => this.sparkleHits.delete(s));
    this.sparkles.addChild(s);
    gsap.from(s.scale, { x: 0, y: 0, duration: 0.2, ease: 'back.out(3)' });
    gsap.to(s, { rotation: 1.2, duration: 1.3, ease: 'none' });
    gsap.to(s, { alpha: 0, delay: 1.0, duration: 0.3, onComplete: () => !s.destroyed && kill(s) });
  }

  private async end(): Promise<void> {
    if (this.over) return;
    this.over = true;
    this.timerText.text = '0.0';
    for (const s of [...this.sparkles.children]) kill(s as Container);
    this.sparkleHits.clear();
    window.removeEventListener('keydown', this.onKey);
    sfx('gatherDone');
    const t = headText("Time's up!", 54);
    t.position.set(this.W / 2, this.H * 0.4);
    this.overlay.addChild(t);
    gsap.from(t.scale, { x: 2, y: 2, duration: 0.35, ease: 'back.out(2)' });
    await wait(0.9);
    gsap.to(t, { alpha: 0, duration: 0.25, onComplete: () => kill(t) });
    finishGather(this.run, this.fill());
    this.changed();
    this.showResult(true);
  }

  private showResult(animate: boolean): void {
    const s = this.run.screen;
    if (s.kind !== 'gather' || !s.done) return;
    const { mats, toppedUp, fill } = s.done;
    kill(this.hud);
    this.objLayer.eventMode = 'none';
    gsap.killTweensOf(this.obj.scale);
    gsap.to(this.objLayer, { alpha: 0.35, duration: 0.3 });
    const w = this.W - 32;
    const box = new Container();
    const note = toppedUp ? `A lucky find tops up your ${RUNE_BY_ID[toppedUp].name} rune!` : fill >= 1 ? 'Full bar, best haul!' : fill >= 0.5 ? 'Half a bar: +1 material.' : '';
    const h = 170 + (note ? 24 : 0);
    box.addChild(panel(w, h, 12, 0.94));
    const title = headText(`${mats.length} materials`, 30);
    title.position.set(w / 2, 26);
    box.addChild(title);
    const strip = matStrip(mats, this.run, w - 20, animate ? 0.15 : 0);
    strip.position.set(10, 50);
    box.addChild(strip);
    if (note) {
      const n = bodyText(note, 16, C.goldLight, { fontWeight: '600' });
      n.anchor.set(0.5, 0);
      n.position.set(w / 2, 148);
      box.addChild(n);
    }
    box.position.set(16, this.H * 0.5 - h / 2);
    this.content.addChild(box);
    if (animate) gsap.from(box, { alpha: 0, y: box.y + 20, duration: 0.3 });
    void MAT_BY_ID;
    const go = new Btn('Continue', 240, 56, this.onDone, 'green');
    go.position.set(this.W / 2, this.H - 60);
    this.content.addChild(go);
  }
}
