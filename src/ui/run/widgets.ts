// Small shared pieces for the title-screen pages (Store, Library, Bestiary,
// wand pick): a scrolling box, a row of painted tabs, the COIN badge, a
// swipeable carousel and a locked-thing silhouette.

import { Container, FederatedPointerEvent, Graphics, Sprite, Texture } from 'pixi.js';
import gsap from 'gsap';
import { C, bodyText, headText, numText } from '../theme';
import { face, hslice } from '../uiArt';
import { Btn, RunScreen, bgTexture, kill, panel, titleRibbon, vGrad, type Ctx, type Tone } from './kit';
import { onBack } from '../back';
import { T as artT } from '../assets';

/**
 * A box that scrolls its `inner` container up and down by dragging or the
 * mouse wheel. Children go in `inner`; call `setContentHeight` after filling.
 * Tiles should check `dragged()` in their tap handler so a scroll is not a tap.
 */
export class ScrollBox extends Container {
  readonly inner = new Container();
  private maskG = new Graphics();
  private scrollY = 0;
  private maxScroll = 0;
  private drag: { y: number; s: number; moved: boolean } | null = null;
  private moved = false;
  private bar = new Graphics();
  private h: number;
  private w: number;
  constructor(w: number, h: number) {
    super();
    this.w = w;
    this.h = h;
    this.maskG.rect(-20, 0, w + 40, h).fill(0xffffff);
    this.addChild(this.maskG, this.inner, this.bar);
    this.inner.mask = this.maskG;
    this.eventMode = 'static';
    this.hitArea = { contains: (x: number, y: number) => x > -20 && x < w + 20 && y > 0 && y < h };
    this.on('pointerdown', (e: FederatedPointerEvent) => {
      this.drag = { y: e.global.y, s: this.scrollY, moved: false };
      this.moved = false;
    });
    this.on('globalpointermove', (e: FederatedPointerEvent) => {
      if (!this.drag) return;
      const dy = (e.global.y - this.drag.y) / (this.worldTransform.d || 1);
      if (Math.abs(dy) > 8) this.drag.moved = this.moved = true;
      if (this.drag.moved) this.setScroll(this.drag.s - dy);
    });
    const end = (): void => {
      this.drag = null;
    };
    this.on('pointerup', end);
    this.on('pointerupoutside', end);
    this.on('wheel', (e) => this.setScroll(this.scrollY + e.deltaY * 0.6));
  }
  /** True right after a drag, so the tap that ends it is ignored. */
  dragged(): boolean {
    return this.moved;
  }
  setContentHeight(total: number): void {
    this.maxScroll = Math.max(0, total - this.h);
    this.setScroll(this.scrollY);
  }
  /** How far down the content is scrolled. */
  get scroll(): number {
    return this.scrollY;
  }
  scrollTo(y: number): void {
    this.setScroll(y);
  }
  /** Rows added with addLazy that are not built yet: built the first time they come near view. */
  private lazyMake = new Map<Container, () => Container>();
  /**
   * A row (or tile) that is only built once it scrolls near view, so a long list
   * opens at the cost of the rows on screen. `make` draws the row in its own
   * space, 0..h tall; it is placed at (x, y) in the box.
   */
  addLazy(x: number, y: number, h: number, make: () => Container): void {
    const holder = new Container();
    holder.position.set(x, y);
    holder.visible = false;
    this.outOfView.add(holder);
    this.extent.set(holder, { min: 0, max: h });
    this.lazyMake.set(holder, make);
    this.inner.addChild(holder);
  }
  /** Rows this box hid because they were scrolled out of view. */
  private outOfView = new WeakSet<Container>();
  /** Each row's top and bottom in its own space, measured once. */
  private extent = new WeakMap<Container, { min: number; max: number }>();
  /**
   * Rows scrolled well out of view are hidden: they are not drawn, and their
   * paintings (spells, cards) are not loaded until they come into view.
   */
  private cull(): void {
    const top = this.scrollY - 60;
    const bottom = this.scrollY + this.h + 60;
    // lazy rows are built a little further ahead, so a scroll rarely waits on one
    const buildTop = this.scrollY - 160;
    const buildBottom = this.scrollY + this.h + 160;
    for (const ch of [...this.inner.children] as Container[]) {
      const make = this.lazyMake.get(ch);
      if (make) {
        const e = this.extent.get(ch)!;
        if (ch.y + e.max < buildTop || ch.y + e.min > buildBottom) continue;
        this.lazyMake.delete(ch);
        ch.addChild(make());
      }
      // rows the screen hid itself stay hidden
      if (!ch.visible && !this.outOfView.has(ch)) continue;
      let e = this.extent.get(ch);
      if (!e) {
        const b = ch.getLocalBounds();
        e = { min: b.minY, max: b.maxY };
        this.extent.set(ch, e);
      }
      const y0 = ch.y + (e.min - ch.pivot.y) * ch.scale.y;
      const y1 = ch.y + (e.max - ch.pivot.y) * ch.scale.y;
      const show = !(y1 < top || y0 > bottom) || !Number.isFinite(y0 + y1);
      if (show) {
        ch.visible = true;
        this.outOfView.delete(ch);
      } else {
        ch.visible = false;
        this.outOfView.add(ch);
      }
    }
  }
  private setScroll(v: number): void {
    this.scrollY = Math.max(0, Math.min(this.maxScroll, v));
    this.inner.y = -this.scrollY;
    this.cull();
    // a thin gold bar on the right shows where you are
    this.bar.clear();
    if (this.maxScroll <= 0) return;
    const bh = Math.max(30, (this.h * this.h) / (this.h + this.maxScroll));
    const by = (this.scrollY / this.maxScroll) * (this.h - bh);
    this.bar.roundRect(this.w + 6, by, 4, bh, 2).fill({ color: C.gold, alpha: 0.55 });
  }
}

/**
 * A strip that scrolls its `inner` container sideways by dragging (it glides on
 * after a flick) or the mouse wheel. Call `setContentWidth` after filling.
 * Items should check `dragged()` in their tap handler so a scroll is not a tap.
 */
export class HScrollBox extends Container {
  readonly inner = new Container();
  private bar = new Graphics();
  private maxScroll = 0;
  private drag: { x: number; s: number } | null = null;
  private moved = false;
  /** Finger speed (units per ms) and when it last moved, for the glide. */
  private speed = 0;
  private last = { x: 0, t: 0 };
  private pos = { x: 0 };
  private w: number;
  private h: number;
  /** `bleed`: how far past each side the content may still be seen. */
  constructor(w: number, h: number, bleed = 0) {
    super();
    this.w = w;
    this.h = h;
    const maskG = new Graphics().rect(-bleed, -10, w + bleed * 2, h + 10).fill(0xffffff);
    this.addChild(maskG, this.inner, this.bar);
    this.inner.mask = maskG;
    this.bar.eventMode = 'none';
    this.eventMode = 'static';
    this.hitArea = { contains: (x: number, y: number) => x > -bleed && x < w + bleed && y > -10 && y < h };
    this.on('pointerdown', (e: FederatedPointerEvent) => {
      gsap.killTweensOf(this.pos);
      this.drag = { x: e.global.x, s: this.pos.x };
      this.moved = false;
      this.speed = 0;
      this.last = { x: e.global.x, t: performance.now() };
    });
    this.on('globalpointermove', (e: FederatedPointerEvent) => {
      if (!this.drag) return;
      const k = this.worldTransform.a || 1;
      const dx = (e.global.x - this.drag.x) / k;
      if (Math.abs(dx) > 8) this.moved = true;
      if (!this.moved) return;
      const now = performance.now();
      if (now > this.last.t) {
        this.speed = (this.last.x - e.global.x) / k / (now - this.last.t);
        this.last = { x: e.global.x, t: now };
      }
      this.setScroll(this.drag.s - dx);
    });
    const end = (): void => {
      if (!this.drag) return;
      this.drag = null;
      // a finger that rested before lifting does not throw the strip
      if (!this.moved || performance.now() - this.last.t > 80 || Math.abs(this.speed) < 0.1) return;
      const to = Math.max(0, Math.min(this.maxScroll, this.pos.x + this.speed * 220));
      gsap.to(this.pos, { x: to, duration: 0.5, ease: 'power3.out', onUpdate: () => this.setScroll(this.pos.x) });
    };
    this.on('pointerup', end);
    this.on('pointerupoutside', end);
    this.on('pointercancel', end);
    this.on('wheel', (e) => {
      gsap.killTweensOf(this.pos);
      this.setScroll(this.pos.x + (e.deltaX || e.deltaY) * 0.6);
    });
    this.on('destroyed', () => gsap.killTweensOf(this.pos));
  }
  /** True right after a drag, so the tap that ends it is ignored. */
  dragged(): boolean {
    return this.moved;
  }
  setContentWidth(total: number): void {
    this.maxScroll = Math.max(0, total - this.w);
    this.setScroll(this.pos.x);
  }
  private setScroll(v: number): void {
    this.pos.x = Math.max(0, Math.min(this.maxScroll, v));
    this.inner.x = -this.pos.x;
    // a thin gold bar underneath shows there is more to the side
    this.bar.clear();
    if (this.maxScroll <= 0) return;
    const bw = Math.max(30, (this.w * this.w) / (this.w + this.maxScroll));
    this.bar.roundRect((this.pos.x / this.maxScroll) * (this.w - bw), this.h - 4, bw, 4, 2).fill({ color: C.gold, alpha: 0.55 });
  }
}

/** A row of painted tabs. `onPick` gets the tapped tab's index. */
/** A small gold padlock, centred on (0, 0), about 16 x 20 at size 1. */
export function padlock(size = 1, color = 0xc8b890): Graphics {
  // the shackle's legs run into the body so it reads as closed
  const g = new Graphics()
    .moveTo(-5, 0)
    .lineTo(-5, -4)
    .arc(0, -4, 5, Math.PI, 0)
    .lineTo(5, 0)
    .stroke({ width: 2.6, color })
    .roundRect(-8, -2, 16, 12, 2)
    .fill(color)
    .circle(0, 4, 1.8)
    .fill(0x1a120a);
  g.scale.set(size);
  return g;
}

/** A row of tabs. Tabs flagged in `locked` get a dimmed label and a padlock (still tappable). */
export function tabRow(labels: string[], active: number, w: number, onPick: (i: number) => void, locked?: boolean[]): Container {
  const row = new Container();
  const tw = w / labels.length;
  labels.forEach((label, i) => {
    const t = new Container();
    const on = i === active;
    const name = on ? 'tab_on' : 'tab_off';
    // narrow tabs (4 in a row) get a little shorter so the two end caps fit
    const cap40 = face(name, 40).cap;
    const th = Math.min(40, (40 * (tw - 14)) / (cap40 * 2));
    const art = hslice(name, tw - 4, th);
    if (art) art.position.set(2, (40 - th) / 2 - 1);
    t.addChild(
      art ??
        new Graphics()
          .roundRect(0, 0, tw, 38, 19)
          .fill({ fill: vGrad(on ? [[0, '#6a4a18'], [1, '#2a1a06']] : [[0, '#1e1712'], [1, '#100b08']]) })
          .stroke({ width: 2, color: on ? C.gold : 0x4a3a2a }),
    );
    const ink = on ? (art ? { fill: 0x2a1404, stroke: { width: 0, color: 0 }, dropShadow: false } : {}) : { fill: 0x9a8a72 };
    let l = headText(label, 20, ink);
    l.position.set(tw / 2, 20);
    // keep the label on the tab's face, inside the scrollwork at its rounded ends
    const lockedTab = !!locked?.[i] && !on;
    // a padlock sits on the right end: a locked label stays centred and keeps clear
    // of both rounded ends, the same on each side, so it never runs under the lock
    const room = tw - (art ? face(name, th).cap * (lockedTab ? 2 : 1.4) : 12) - 4;
    const lx = tw / 2;
    if (l.width > room * 1.25 && label.includes(' ')) {
      // two words that would shrink to a whisper ("HOUSE CARDS") stack on two lines instead
      l = headText(label.replace(' ', '\n'), 15, { ...ink, align: 'center', lineHeight: 14 });
      l.position.set(lx, 20);
    }
    if (l.width > room) l.scale.set(room / l.width);
    t.addChild(l);
    // the chosen tab skips it: the page itself says it is locked
    if (lockedTab) {
      l.alpha = 0.6;
      const lock = padlock(0.62);
      lock.position.set(tw - 12, 9);
      t.addChild(lock);
    }
    t.position.set(i * tw, 0);
    t.eventMode = 'static';
    t.cursor = 'pointer';
    t.on('pointertap', (e) => {
      e.stopPropagation();
      if (!on) onPick(i);
    });
    row.addChild(t);
  });
  return row;
}

/** A gold coin and "N COIN", centred on (0, 0). */
export function coinBadge(amount: number, size = 22): Container {
  const c = new Container();
  const r = size * 0.58;
  const ic = new Sprite(artT('hud_coin'));
  ic.anchor.set(0.5);
  ic.width = ic.height = size * 1.15;
  const n = numText(`${amount} COIN`, size, C.goldLight);
  n.anchor.set(0, 0.5);
  n.position.set(r + 7, 1);
  c.addChild(ic, n);
  c.pivot.x = (r + 7 + n.width - r) / 2;
  return c;
}

/** The round back arrow in the top left corner of a page. */
export function backArrow(onTap: () => void): Container {
  const b = new Container();
  b.addChild(new Graphics().circle(0, 0, 20).fill({ color: 0x0e0a08, alpha: 0.85 }).stroke({ width: 2, color: C.gold }));
  b.addChild(new Graphics().moveTo(4, -8).lineTo(-5, 0).lineTo(4, 8).stroke({ width: 3.5, color: C.goldLight, cap: 'round', join: 'round' }));
  b.eventMode = 'static';
  b.cursor = 'pointer';
  b.hitArea = { contains: (x: number, y: number) => x * x + y * y < 30 * 30 };
  b.on('pointertap', (e) => {
    e.stopPropagation();
    onTap();
  });
  return b;
}

/** A sprite fitted inside a size x size box (keeps its shape), centred on (0, 0). */
export function fitSprite(t: Texture, size: number): Sprite {
  const s = new Sprite(t);
  s.anchor.set(0.5);
  const k = size / Math.max(t.width, t.height);
  s.scale.set(k);
  return s;
}

/** Turns a picture into a dark silhouette (locked entries). */
export function silhouette(o: Container): Container {
  const walk = (x: Container): void => {
    if ('tint' in x) (x as Sprite).tint = 0x000000;
    for (const ch of x.children) walk(ch as Container);
  };
  walk(o);
  o.alpha = 0.75;
  return o;
}

/**
 * A row of items you swipe (or tap the arrows) through; the middle one is the
 * pick. `make(i)` builds item i centred on (0, 0). `onChange` fires on every move.
 */
export class Carousel extends Container {
  private items: Container[] = [];
  private dots = new Container();
  index: number;
  private spacing: number;
  private onChange: (i: number) => void;
  private downX: number | null = null;
  constructor(count: number, start: number, w: number, h: number, make: (i: number) => Container, onChange: (i: number) => void, spacing = w * 0.62) {
    super();
    this.index = Math.max(0, Math.min(count - 1, start));
    this.spacing = spacing;
    this.onChange = onChange;
    for (let i = 0; i < count; i++) {
      // wrapped, so the carousel's own scaling keeps the item's size
      const it = new Container();
      it.addChild(make(i));
      it.eventMode = 'static';
      it.cursor = 'pointer';
      it.on('pointertap', (e) => {
        if (i === this.index) return;
        e.stopPropagation();
        this.go(i);
      });
      this.items.push(it);
      this.addChild(it);
    }
    // arrows either side, when there is more than one
    if (count > 1) {
      for (const dir of [-1, 1]) {
        const a = new Container();
        a.addChild(new Graphics().circle(0, 0, 22).fill({ color: 0x0e0a08, alpha: 0.85 }).stroke({ width: 2, color: C.gold }));
        a.addChild(
          new Graphics()
            .moveTo(-4 * dir, -9)
            .lineTo(5 * dir, 0)
            .lineTo(-4 * dir, 9)
            .stroke({ width: 3.5, color: C.goldLight, cap: 'round', join: 'round' }),
        );
        a.position.set(dir * (w / 2 - 28), 0);
        a.eventMode = 'static';
        a.cursor = 'pointer';
        a.hitArea = { contains: (x: number, y: number) => x * x + y * y < 32 * 32 };
        a.on('pointertap', (e) => {
          e.stopPropagation();
          this.go(this.index + dir);
        });
        this.addChild(a);
      }
      this.dots.position.set(0, h / 2 - 6);
      this.addChild(this.dots);
    }
    // swipe
    this.eventMode = 'static';
    this.hitArea = { contains: (x: number, y: number) => Math.abs(x) < w / 2 && Math.abs(y) < h / 2 };
    this.on('pointerdown', (e: FederatedPointerEvent) => (this.downX = e.global.x / (this.worldTransform.a || 1)));
    const up = (e: FederatedPointerEvent): void => {
      if (this.downX === null) return;
      const dx = e.global.x / (this.worldTransform.a || 1) - this.downX;
      this.downX = null;
      if (Math.abs(dx) > 40) this.go(this.index + (dx < 0 ? 1 : -1));
    };
    this.on('pointerup', up);
    this.on('pointerupoutside', up);
    this.layout(false);
  }
  get count(): number {
    return this.items.length;
  }
  go(i: number): void {
    const n = Math.max(0, Math.min(this.items.length - 1, i));
    if (n === this.index) return;
    this.index = n;
    this.layout(true);
    this.onChange(n);
  }
  private layout(animate: boolean): void {
    this.items.forEach((it, i) => {
      const d = i - this.index;
      const x = d * this.spacing;
      const k = d === 0 ? 1 : 0.72;
      const alpha = Math.abs(d) > 1 ? 0 : d === 0 ? 1 : 0.5;
      it.visible = Math.abs(d) <= 2;
      if (animate) {
        gsap.to(it, { x, alpha, duration: 0.28, ease: 'power2.out' });
        gsap.to(it.scale, { x: k, y: k, duration: 0.28, ease: 'power2.out' });
      } else {
        it.x = x;
        it.alpha = alpha;
        it.scale.set(k);
      }
    });
    // the picked one on top
    const cur = this.items[this.index];
    if (cur) this.setChildIndex(cur, this.items.length - 1);
    for (const ch of this.dots.removeChildren()) kill(ch as Container);
    const n = this.items.length;
    if (n > 1) {
      const gap = Math.min(16, 200 / n);
      for (let i = 0; i < n; i++) {
        const dot = new Graphics().circle(0, 0, i === this.index ? 4.5 : 3).fill(i === this.index ? C.goldLight : 0x6a5a48);
        dot.x = (i - (n - 1) / 2) * gap;
        this.dots.addChild(dot);
      }
    }
  }
}

/** A short "N / M found" line, centred on (0, 0). */
export function countLine(text: string): Container {
  const t = bodyText(text, 15, C.textDim, { fontWeight: '600', letterSpacing: 1 });
  t.anchor.set(0.5);
  return t;
}

/**
 * A title-screen page (Store, Library, Bestiary, wand pick): painting, a back
 * arrow, a ribbon title and a `body` that `build()` redraws. The phone's back
 * button calls `onBackKey` (main.ts) when no popup is open.
 */
export abstract class PageScreen extends RunScreen {
  readonly body = new Container();
  protected onExit: () => void;
  constructor(ctx: Ctx, bg: string[], onExit: () => void, dim = 0.5) {
    super(ctx);
    this.onExit = onExit;
    this.paintBg(bgTexture(bg), dim, 'top');
    this.vignette(200, 200);
    this.content.addChild(this.body);
  }
  onBackKey(): void {
    this.onExit();
  }
  /** Back arrow and ribbon title. Returns the y just below them. */
  protected header(title: string, back: () => void = () => this.onExit()): number {
    const t = headText(title, 34);
    const rib = titleRibbon(t, this.W - 120, 54);
    const y = this.top + 36;
    if (rib) {
      rib.position.x += this.W / 2;
      rib.position.y += y;
      this.body.addChild(rib);
    }
    t.position.set(this.W / 2, y);
    this.body.addChild(t);
    const b = backArrow(back);
    b.position.set(30, y);
    this.body.addChild(b);
    return y + 30;
  }
  protected clear(): void {
    this.panes.clear();
    for (const ch of this.body.removeChildren()) kill(ch as Container);
  }

  // Tabs and their contents are built once and then only shown or hidden, so
  // switching tabs is instant (building dozens of texts and cards took up to
  // a second on a phone). A purchase drops the panes it changed.
  private panes = new Map<string, Container>();

  /** Shows the pane `key` of group `group` (building it the first time) and hides the group's others. */
  protected pane(group: string, key: string, make: (c: Container) => void): void {
    for (const [k, c] of this.panes) if (k.startsWith(`${group}:`)) c.visible = k === `${group}:${key}`;
    if (!this.panes.has(`${group}:${key}`)) this.panes.set(`${group}:${key}`, this.makePane(make));
  }

  /** Builds a pane now but keeps it hidden, so its first showing is instant too. */
  protected warm(group: string, key: string, make: (c: Container) => void): void {
    if (this.destroyed || this.panes.has(`${group}:${key}`)) return;
    const c = this.makePane(make);
    c.visible = false;
    this.panes.set(`${group}:${key}`, c);
  }

  /** Builds the given panes one per frame after the page is up. */
  protected warmLater(list: [string, string, (c: Container) => void][]): void {
    let i = 0;
    const next = (): void => {
      if (this.destroyed || i >= list.length) return;
      const [g, k, make] = list[i++];
      this.warm(g, k, make);
      requestAnimationFrame(next);
    };
    setTimeout(() => requestAnimationFrame(next), 350);
  }

  /** Forgets panes (all, one group, or one "group:key") so they are built again with fresh data. */
  protected dropPanes(group?: string): void {
    for (const [k, c] of [...this.panes]) {
      if (group && k !== group && !k.startsWith(`${group}:`)) continue;
      kill(c);
      this.panes.delete(k);
    }
  }

  private makePane(make: (c: Container) => void): Container {
    const c = new Container();
    make(c);
    this.body.addChild(c);
    return c;
  }
}

/**
 * A centred popup panel: `fill(box, w)` draws the content into a box `w` wide
 * and returns its height; the buttons go under it. Back or a tap outside closes it.
 */
export function popup(
  s: RunScreen,
  fill: (box: Container, w: number) => number,
  buttons: { label: string; tone?: Tone; enabled?: boolean; onTap?: () => void }[] = [],
  onClose?: () => void,
): () => void {
  const layer = new Container();
  layer.eventMode = 'static';
  const dim = new Graphics().rect(-s.ext - 2, 0, s.W + s.ext * 2 + 4, s.H + s.foot).fill({ color: 0x05030a, alpha: 0.8 });
  dim.eventMode = 'static';
  layer.addChild(dim);
  const pw = s.W - 32;
  const inner = new Container();
  const h = fill(inner, pw - 36);
  const ph = h + 36 + buttons.length * 60 + (buttons.length ? 6 : 0);
  const box = new Container();
  box.addChild(panel(pw, ph, 12, 0.97));
  inner.position.set(18, 20);
  box.addChild(inner);
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    onClose?.();
    layer.eventMode = 'none';
    gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
  };
  buttons.forEach((b, i) => {
    const btn = new Btn(b.label, Math.min(260, pw - 60), 50, () => {
      close();
      b.onTap?.();
    }, b.tone ?? 'dark');
    btn.setEnabled(b.enabled ?? true);
    btn.position.set(pw / 2, 20 + h + 34 + i * 60);
    box.addChild(btn);
  });
  // taller than a short screen: shrink the whole box so its buttons stay reachable
  const fit = Math.min(1, (s.H - s.top - 16) / ph);
  box.scale.set(fit);
  box.position.set((s.W - pw * fit) / 2, Math.max(s.top + 10, (s.H - ph * fit) / 2));
  box.eventMode = 'static';
  layer.addChild(box);
  dim.on('pointertap', close);
  s.overlay.addChild(layer);
  gsap.from(layer, { alpha: 0, duration: 0.18 });
  gsap.from(box.scale, { x: fit * 0.94, y: fit * 0.94, duration: 0.22, ease: 'back.out(2)' });
  onBack(layer, close);
  return close;
}
