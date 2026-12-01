// The spellbook: craft runes from materials, combine 2 runes into a spell, and
// browse every recipe you have discovered. Opens over any run screen (never in
// battle) from the book button in the run bar.

import { Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { cardDef } from '../../game/data';
import {
  MAT_BY_ID, RUNE_BY_ID, SPELL_TOTAL, THREAD, canCombine, craftRune, craftSpell, houseRune, isDiscovered, materialsOf,
  runRunes, runeMaterialCount, runeMissing, spareMaterial, spellFor, spellbook, type RuneDef,
} from '../../game/craft';
import type { RunState } from '../../game/run';
import { T } from '../assets';
import { CARD_H, CARD_W } from '../CardView';
import { burst, flashAt, wait } from '../fx';
import { C, bodyText, headText, hex, numText } from '../theme';
import { Btn, RunScreen, TopTip, cardSprite, kill, panel, vGrad } from './kit';

type Tab = 'craft' | 'book';

/** Rune or material icon as a sprite of the given size, centred. */
export function icon(name: string, size: number): Sprite {
  const s = new Sprite(T(name));
  s.anchor.set(0.5);
  s.width = s.height = size;
  return s;
}

export function matIcon(id: string, size: number, house?: string): Sprite {
  // House Thread is drawn in your house colours when that art exists
  const name = id === THREAD && house ? `mat_house_thread_${house}` : `mat_${id}`;
  return icon(name, size);
}

/** Small round count badge. */
function badge(n: number | string, color = C.gold): Container {
  const c = new Container();
  const t = numText(String(n), 16, 0x1a0e04, 0xfff4d8);
  t.style.stroke = { color: 0xfff4d8, width: 0 };
  const w = Math.max(24, t.width + 12);
  c.addChild(new Graphics().roundRect(-w / 2, -12, w, 24, 12).fill(color).stroke({ width: 2.5, color: C.ink }));
  t.anchor.set(0.5);
  t.y = 1;
  c.addChild(t);
  return c;
}

export class Spellbook extends Container {
  private s: RunScreen;
  private run: RunState;
  private onChange: () => void;
  private tab: Tab;
  private body = new Container();
  private tip: TopTip;
  private slots: (string | null)[] = [null, null];
  private busy = false;
  private tileViews = new Map<string, Container>();
  private slotPos: { x: number; y: number }[] = [];
  private pouchY = 0;
  private picked: string | null = null;

  constructor(s: RunScreen, run: RunState, onChange: () => void, tab: Tab = 'craft') {
    super();
    this.s = s;
    this.run = run;
    this.onChange = onChange;
    this.tab = tab;
    this.eventMode = 'static';
    const { W, H, ext } = s;
    const bg = new Graphics().rect(-ext - 2, 0, W + ext * 2 + 4, H).fill({ fill: vGrad([[0, '#140d0a'], [0.5, '#0d0907'], [1, '#07050a']]) });
    bg.eventMode = 'static';
    this.addChild(bg);
    // faint arcane rings behind everything
    const rings = new Graphics();
    for (let i = 0; i < 5; i++) rings.circle(W / 2, H * 0.55, 90 + i * 46).stroke({ width: 1.2, color: C.gold, alpha: 0.05 + 0.015 * (5 - i) });
    this.addChild(rings);
    this.addChild(this.body);
    this.tip = new TopTip(W);
    this.tip.y = s.top + 6;
    this.addChild(this.tip);
    bg.on('pointertap', () => this.tip.hide());
    s.overlay.addChild(this);
    gsap.from(this, { alpha: 0, duration: 0.2 });
    this.build();
  }

  private close(): void {
    this.eventMode = 'none';
    gsap.to(this, { alpha: 0, duration: 0.15, onComplete: () => kill(this) });
  }

  private build(): void {
    for (const ch of this.body.removeChildren()) kill(ch as Container);
    this.tileViews.clear();
    this.tip.hide();
    const { W, top } = this.s;
    const title = headText('Spellbook', 40);
    title.position.set(W / 2, top + 34);
    this.body.addChild(title);
    const x = new Container();
    x.addChild(new Graphics().circle(0, 0, 19).fill(0x1a120e).stroke({ width: 2, color: C.gold }));
    x.addChild(new Graphics().moveTo(-7, -7).lineTo(7, 7).moveTo(7, -7).lineTo(-7, 7).stroke({ width: 3.5, color: C.goldLight, cap: 'round' }));
    x.position.set(W - 30, top + 34);
    x.eventMode = 'static';
    x.cursor = 'pointer';
    x.hitArea = { contains: (px: number, py: number) => px * px + py * py < 30 * 30 };
    x.on('pointertap', (e) => {
      e.stopPropagation();
      this.close();
    });
    this.body.addChild(x);
    // tabs
    const tw = (W - 40) / 2;
    const known = spellbook().length;
    const tabs: [Tab, string][] = [
      ['craft', 'Craft'],
      ['book', `Recipes ${known}/${SPELL_TOTAL}`],
    ];
    tabs.forEach(([id, label], i) => {
      const t = new Container();
      const on = this.tab === id;
      t.addChild(
        new Graphics()
          .roundRect(0, 0, tw, 38, 19)
          .fill({ fill: vGrad(on ? [[0, '#6a4a18'], [1, '#2a1a06']] : [[0, '#1e1712'], [1, '#100b08']]) })
          .stroke({ width: 2, color: on ? C.gold : 0x4a3a2a }),
      );
      const l = headText(label, 22, on ? {} : { fill: 0x9a8a72 });
      l.position.set(tw / 2, 20);
      t.addChild(l);
      t.position.set(20 + i * tw, top + 66);
      t.eventMode = 'static';
      t.cursor = 'pointer';
      t.on('pointertap', (e) => {
        e.stopPropagation();
        if (this.busy || this.tab === id) return;
        this.tab = id;
        this.build();
      });
      this.body.addChild(t);
    });
    if (this.tab === 'craft') this.buildCraft(top + 118);
    else this.buildBook(top + 118);
  }

  // ================================================================ craft tab

  private sectionLabel(text: string, y: number, right?: string): void {
    const t = headText(text, 20, { fill: 0xcfa560 });
    t.anchor.set(0, 0.5);
    t.position.set(18, y);
    this.body.addChild(t);
    if (right) {
      const r = bodyText(right, 15, C.textDim);
      r.anchor.set(1, 0.5);
      r.position.set(this.s.W - 18, y);
      this.body.addChild(r);
    }
  }

  private buildCraft(y0: number): void {
    const { W, H } = this.s;
    const runes = runRunes(this.run);
    this.sectionLabel('Runes', y0, 'Tap a rune to combine it, or Craft to make one');
    const gap = 8;
    const tw = (W - 32 - gap * 2) / 3;
    const th = Math.min(104, (H - y0 - 400) / 3);
    runes.forEach((r, i) => {
      const t = this.runeTile(r, tw, th);
      t.position.set(16 + (i % 3) * (tw + gap), y0 + 16 + Math.floor(i / 3) * (th + gap));
      this.body.addChild(t);
      this.tileViews.set(r.id, t);
    });
    const gridBottom = y0 + 16 + Math.ceil(runes.length / 3) * (th + gap);
    this.buildCombine(gridBottom + 18);
    this.buildPouch(H - 86);
  }

  private runeTile(r: RuneDef, w: number, h: number): Container {
    const run = this.run;
    const t = new Container();
    const held = run.runes[r.id] ?? 0;
    const inSlots = this.slots.filter((s) => s === r.id).length;
    const free = held - inSlots;
    const ready = runeMissing(run, r.id) === 0;
    const col = hex(r.color);
    const g = new Graphics();
    g.roundRect(0, 0, w, h, 10).fill({ fill: vGrad(free > 0 ? [[0, '#2e2218'], [1, '#140e0a']] : [[0, '#1a1410'], [1, '#0e0a08']]) });
    g.roundRect(0, 0, w, h, 10).stroke({ width: 2, color: free > 0 ? col : 0x3a2e24, alpha: free > 0 ? 0.9 : 1 });
    if (free > 0) for (let i = 1; i <= 3; i++) g.roundRect(-i * 2, -i * 2, w + i * 4, h + i * 4, 10 + i * 2).stroke({ width: 2, color: col, alpha: 0.18 / i });
    t.addChild(g);
    const iconSize = Math.min(56, h * 0.52);
    const ic = icon(`rune_${r.id}`, iconSize);
    ic.position.set(w / 2, 8 + iconSize / 2);
    if (free <= 0) ic.alpha = 0.55;
    t.addChild(ic);
    const name = headText(r.name, 18, free > 0 ? {} : { fill: 0xa89878 });
    name.position.set(w / 2, 14 + iconSize + 2);
    t.addChild(name);
    if (free > 0) {
      const b = badge(`×${free}`);
      b.position.set(w - 16, 14);
      t.addChild(b);
    }
    // bottom strip: progress pips, or a Craft button
    const by = h - 13;
    if (ready) {
      const btn = new Container();
      btn.addChild(new Graphics().roundRect(-34, -11, 68, 22, 11).fill({ fill: vGrad([[0, '#ffe08a'], [1, '#c8902a']]) }).stroke({ width: 2, color: C.ink }));
      const bt = headText('Craft', 17, { fill: 0x2a1404, stroke: { width: 0, color: 0 } });
      bt.y = 1;
      btn.addChild(bt);
      btn.position.set(w / 2, by);
      btn.eventMode = 'static';
      btn.cursor = 'pointer';
      btn.hitArea = { contains: (px: number, py: number) => Math.abs(px) < 44 && Math.abs(py) < 18 };
      btn.on('pointertap', (e) => {
        e.stopPropagation();
        void this.doCraftRune(r);
      });
      t.addChild(btn);
      gsap.to(btn.scale, { x: 1.08, y: 1.08, duration: 0.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    } else {
      const have = r.group === 'house' ? Math.min(2, run.mats[THREAD] ?? 0) + (spareMaterial(run) ? 1 : 0) : Math.min(3, runeMaterialCount(run, r.id));
      for (let i = 0; i < 3; i++) {
        const p = new Graphics().circle(0, 0, 5).fill(i < have ? col : 0x2a221c).stroke({ width: 1.5, color: i < have ? 0xffffff : 0x4a3e32, alpha: i < have ? 0.6 : 1 });
        p.position.set(w / 2 + (i - 1) * 15, by);
        t.addChild(p);
      }
    }
    t.eventMode = 'static';
    t.cursor = 'pointer';
    t.on('pointertap', (e) => {
      e.stopPropagation();
      if (this.busy) return;
      if (free > 0) this.addToSlot(r.id);
      else this.runeTip(r);
    });
    return t;
  }

  private runeTip(r: RuneDef): void {
    const run = this.run;
    if (r.group === 'house') {
      const spare = spareMaterial(run);
      this.tip.show(
        `${r.name} rune · your house rune`,
        `Craft it from 2 House Thread and 1 of any base material. You have ${run.mats[THREAD] ?? 0} House Thread${spare ? `; it would use your ${MAT_BY_ID[spare].name}.` : ' and no base material yet.'} ${r.battle}.`,
      );
      return;
    }
    const [a, b] = materialsOf(r.id);
    const n = runeMaterialCount(run, r.id);
    this.tip.show(
      `${r.name} rune · ${r.trait}`,
      `Craft it from 3 of ${a.name} or ${b.name}, any mix. You have ${n}. In battle: ${r.battle}. In events: ${r.event}.`,
    );
  }

  private async doCraftRune(r: RuneDef): Promise<void> {
    if (this.busy) return;
    const used = craftRune(this.run, r.id);
    if (!used) return;
    this.busy = true;
    this.onChange();
    const tile = this.tileViews.get(r.id)!;
    const to = { x: tile.x + tile.width / 2, y: tile.y + 36 };
    // the used materials fly up from the pouch into the rune
    const flyers = used.map((m, i) => {
      const s = matIcon(m, 34, this.run.house);
      s.position.set(this.s.W / 2 + (i - 1) * 44, this.pouchY);
      this.addChild(s);
      return s;
    });
    await Promise.all(
      flyers.map(
        (s, i) =>
          new Promise<void>((res) =>
            gsap.to(s, { x: to.x, y: to.y, duration: 0.42, delay: i * 0.08, ease: 'power2.in', onComplete: () => (kill(s), res()) }),
          ),
      ),
    );
    const col = hex(r.color);
    flashAt(this, to.x, to.y, col, 2.6);
    burst(this, to.x, to.y, col, 22, 120, 0.22);
    this.busy = false;
    this.build();
    const fresh = this.tileViews.get(r.id);
    if (fresh) gsap.from(fresh.scale, { x: 1.15, y: 1.15, duration: 0.35, ease: 'back.out(3)' });
    this.s.toast(`${r.name} rune crafted`, col);
  }

  private addToSlot(id: string): void {
    const i = this.slots.indexOf(null);
    if (i < 0) {
      this.slots[1] = id;
    } else this.slots[i] = id;
    this.build();
  }

  private buildCombine(y: number): void {
    const { W } = this.s;
    this.sectionLabel('Combine', y, '2 runes make a spell card');
    const cy = y + 92;
    const panelH = 170;
    const p = panel(W - 24, panelH, 12, 0.8);
    p.position.set(12, y + 14);
    this.body.addChild(p);
    const sx = [W * 0.17, W * 0.43];
    this.slotPos = sx.map((x) => ({ x, y: cy }));
    sx.forEach((x, i) => {
      const id = this.slots[i];
      const slot = new Container();
      const ring = new Graphics();
      const col = id ? hex(RUNE_BY_ID[id].color) : 0x5a4a3a;
      ring.circle(0, 0, 40).fill({ color: 0x0a0706, alpha: 0.85 });
      ring.circle(0, 0, 40).stroke({ width: 3, color: col, alpha: id ? 1 : 0.7 });
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        ring.circle(Math.cos(a) * 47, Math.sin(a) * 47, 1.8).fill({ color: C.gold, alpha: 0.5 });
      }
      slot.addChild(ring);
      if (id) {
        const ic = icon(`rune_${id}`, 66);
        slot.addChild(ic);
        gsap.from(ic.scale, { x: ic.scale.x * 1.3, y: ic.scale.y * 1.3, duration: 0.25, ease: 'back.out(3)' });
      } else {
        const q = headText('?', 34, { fill: 0x5a4a3a });
        q.y = 2;
        slot.addChild(q);
      }
      slot.position.set(x, cy);
      slot.eventMode = 'static';
      slot.cursor = 'pointer';
      slot.hitArea = { contains: (px: number, py: number) => px * px + py * py < 48 * 48 };
      slot.on('pointertap', (e) => {
        e.stopPropagation();
        if (this.busy) return;
        if (this.slots[i]) {
          this.slots[i] = null;
          this.build();
        } else this.tip.show('Rune slot', 'Tap one of your runes above to put it here.');
      });
      this.body.addChild(slot);
    });
    const plus = headText('+', 40);
    plus.position.set(W * 0.3, cy);
    const eq = headText('=', 40);
    eq.position.set(W * 0.56, cy);
    this.body.addChild(plus, eq);
    // result preview
    const [a, b] = this.slots;
    const rx = W * 0.79;
    const sc = 128 / CARD_H;
    if (a && b) {
      const spell = spellFor(a, b)!;
      if (isDiscovered(spell.id)) {
        const v = cardSprite(spell.id, sc);
        v.position.set(rx, cy);
        this.body.addChild(v);
        v.eventMode = 'static';
        v.on('pointertap', (e) => {
          e.stopPropagation();
          this.tip.show(spell.name, spell.text);
        });
      } else this.body.addChild(this.mystery(rx, cy, sc, a, b));
    } else {
      const g = new Graphics().roundRect(rx - (CARD_W * sc) / 2, cy - 64, CARD_W * sc, 128, 10).stroke({ width: 2, color: 0x4a3a2a });
      this.body.addChild(g);
      const t = bodyText(a || b ? 'Pick one\nmore rune' : 'Pick 2\nrunes', 15, C.textDim, { align: 'center' });
      t.anchor.set(0.5);
      t.position.set(rx, cy);
      this.body.addChild(t);
    }
    const ok = !!a && !!b && canCombine(this.run, a, b);
    const btn = new Btn(ok ? (isDiscovered(spellFor(a!, b!)!.id) ? 'Craft spell' : 'Discover spell') : 'Combine', 200, 44, () => void this.doCombine(), 'green');
    btn.position.set(W / 2, y + 14 + panelH - 2);
    btn.setEnabled(ok);
    this.body.addChild(btn);
  }

  /** Card-shaped silhouette for a recipe you have not found yet. */
  private mystery(x: number, y: number, sc: number, a: string, b: string): Container {
    const c = new Container();
    const w = CARD_W * sc;
    const h = CARD_H * sc;
    const g = new Graphics();
    g.roundRect(-w / 2, -h / 2, w, h, 9).fill({ fill: vGrad([[0, '#2a1e3a'], [1, '#0e0a16']]) }).stroke({ width: 2.5, color: C.gold });
    for (const [id, dx] of [[a, -12], [b, 12]] as [string, number][]) g.circle(dx, -8, 22).fill({ color: hex(RUNE_BY_ID[id].color), alpha: 0.22 });
    c.addChild(g);
    const q = headText('?', 54, { fill: C.goldLight });
    q.y = -8;
    c.addChild(q);
    const t = bodyText('Unknown\nspell', 13, C.textDim, { align: 'center' });
    t.anchor.set(0.5);
    t.y = 38;
    c.addChild(t);
    c.position.set(x, y);
    gsap.to(q.scale, { x: 1.12, y: 1.12, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    return c;
  }

  private async doCombine(): Promise<void> {
    const [a, b] = this.slots;
    if (this.busy || !a || !b) return;
    const res = craftSpell(this.run, a, b);
    if (!res) return;
    this.busy = true;
    this.onChange();
    const { W, H } = this.s;
    const mid = { x: W / 2, y: H * 0.42 };
    // the two runes spin together and flash in both colours
    const layer = new Container();
    layer.eventMode = 'static';
    const dim = new Graphics().rect(-this.s.ext - 2, 0, W + this.s.ext * 2 + 4, H).fill({ color: 0x05030a, alpha: 0.88 });
    layer.addChild(dim);
    this.addChild(layer);
    gsap.from(dim, { alpha: 0, duration: 0.3 });
    const runes = [a, b].map((id, i) => {
      const s = icon(`rune_${id}`, 70);
      s.position.copyFrom(this.slotPos[i]);
      layer.addChild(s);
      return s;
    });
    await new Promise<void>((res2) => {
      const tl = gsap.timeline({ onComplete: res2 });
      runes.forEach((s, i) => {
        tl.to(s, { x: mid.x + (i ? 40 : -40), y: mid.y, duration: 0.4, ease: 'power2.out' }, 0);
        tl.to(s, { x: mid.x, rotation: i ? 6 : -6, duration: 0.45, ease: 'power3.in' }, 0.45);
        tl.to(s.scale, { x: s.scale.x * 0.3, y: s.scale.y * 0.3, duration: 0.45, ease: 'power3.in' }, 0.45);
      });
    });
    for (const s of runes) kill(s);
    for (const id of [a, b]) {
      const col = hex(RUNE_BY_ID[id].color);
      flashAt(layer, mid.x, mid.y, col, 4);
      burst(layer, mid.x, mid.y, col, 26, 200, 0.26);
    }
    // a light ray ring
    const rays = new Graphics();
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      rays.moveTo(0, 0).lineTo(Math.cos(ang - 0.06) * 260, Math.sin(ang - 0.06) * 260).lineTo(Math.cos(ang + 0.06) * 260, Math.sin(ang + 0.06) * 260).fill({ color: 0xfff0b8, alpha: 0.07 });
    }
    rays.position.copyFrom(mid);
    layer.addChild(rays);
    gsap.to(rays, { rotation: Math.PI * 2, duration: 30, repeat: -1, ease: 'none' });
    gsap.from(rays.scale, { x: 0.2, y: 0.2, duration: 0.5, ease: 'back.out(2)' });
    const sc = Math.min((W - 110) / CARD_W, (H * 0.5) / CARD_H);
    const card = cardSprite(res.spell.id, sc);
    card.position.copyFrom(mid);
    layer.addChild(card);
    card.scale.set(0.01, sc);
    await new Promise<void>((res2) => gsap.to(card.scale, { x: sc, duration: 0.35, ease: 'back.out(2)', onComplete: res2 }));
    const head = headText(res.isNew ? 'New spell discovered!' : 'Spell crafted', res.isNew ? 40 : 36, res.isNew ? {} : { fill: 0xe8dcc0 });
    head.position.set(W / 2, mid.y - (CARD_H * sc) / 2 - 36);
    if (head.width > W - 30) head.scale.set((W - 30) / head.width);
    layer.addChild(head);
    gsap.from(head, { alpha: 0, y: head.y + 14, duration: 0.3 });
    const sub = bodyText(
      res.isNew ? `${res.spell.name} is now in your spellbook forever, and in your deck for this run.` : `Another ${res.spell.name} joins your deck.`,
      17,
      C.text,
      { align: 'center', wordWrap: true, wordWrapWidth: W - 60 },
    );
    sub.anchor.set(0.5, 0);
    sub.position.set(W / 2, mid.y + (CARD_H * sc) / 2 + 18);
    layer.addChild(sub);
    await wait(0.3);
    const btn = new Btn('Nice!', 200, 50, () => {
      gsap.to(layer, { alpha: 0, duration: 0.2, onComplete: () => kill(layer) });
      this.slots = [null, null];
      this.busy = false;
      this.build();
    }, 'green');
    btn.position.set(W / 2, Math.min(H - 50, sub.y + sub.height + 44));
    layer.addChild(btn);
    gsap.from(btn, { alpha: 0, duration: 0.25 });
  }

  private buildPouch(y: number): void {
    const { W } = this.s;
    this.pouchY = y + 40;
    const ids = Object.keys(this.run.mats).filter((m) => (this.run.mats[m] ?? 0) > 0);
    const total = ids.reduce((n, m) => n + this.run.mats[m], 0);
    this.sectionLabel('Pouch', y, total ? `${total} material${total === 1 ? '' : 's'}` : '');
    const p = panel(W - 24, 60, 10, 0.75);
    p.position.set(12, y + 12);
    this.body.addChild(p);
    if (!ids.length) {
      const t = bodyText('Empty. Fights, events and the shop give materials.', 16, C.textDim);
      t.anchor.set(0.5);
      t.position.set(W / 2, y + 42);
      this.body.addChild(t);
      return;
    }
    // sorted by rune so pairs sit together
    const order = (m: string): number => {
      const r = MAT_BY_ID[m]?.rune;
      return r === 'house' ? 99 : runRunes(this.run).findIndex((x) => x.id === r);
    };
    ids.sort((a, b) => order(a) - order(b));
    const step = Math.min(52, (W - 44) / ids.length);
    ids.forEach((m, i) => {
      const c = new Container();
      const ic = matIcon(m, 40, this.run.house);
      c.addChild(ic);
      const n = numText(String(this.run.mats[m]), 17);
      n.position.set(13, 13);
      c.addChild(n);
      c.position.set(22 + step / 2 + i * step, y + 42);
      c.eventMode = 'static';
      c.cursor = 'pointer';
      c.on('pointertap', (e) => {
        e.stopPropagation();
        const md = MAT_BY_ID[m];
        const rune = md.rune === 'house' ? houseRune(this.run.house) : RUNE_BY_ID[md.rune];
        this.tip.show(md.name, `${md.look}. ${rune ? `Used for the ${rune.name} rune.` : ''} You have ${this.run.mats[m]}.`);
      });
      this.body.addChild(c);
    });
  }

  // ================================================================ recipes tab

  private buildBook(y0: number): void {
    const { W, H } = this.s;
    const runes = runRunes(this.run);
    const n = runes.length;
    const head = 40;
    const cell = Math.min(36, (W - 32 - head) / n);
    const gx = (W - (head + cell * n)) / 2 + head;
    const known = new Set(spellbook());
    const total = runes.reduce((acc, r, i) => acc + runes.slice(i).filter((r2) => spellFor(r.id, r2.id)).length, 0);
    const found = runes.reduce((acc, r, i) => acc + runes.slice(i).filter((r2) => known.has(spellFor(r.id, r2.id)?.id ?? '')).length, 0);
    this.sectionLabel('Your runes', y0, `${found} of the ${total} spells your runes can make`);
    const gy = y0 + 22 + head;
    // rune headers along the top and the left
    runes.forEach((r, i) => {
      const top = icon(`rune_${r.id}`, cell - 4);
      top.position.set(gx + i * cell + cell / 2, gy - head / 2);
      const left = icon(`rune_${r.id}`, cell - 4);
      left.position.set(gx - head / 2, gy + i * cell + cell / 2);
      this.body.addChild(top, left);
    });
    const g = new Graphics();
    this.body.addChild(g);
    let firstKnown: string | null = null;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= i; j++) {
        const a = runes[i];
        const b = runes[j];
        const sp = spellFor(a.id, b.id);
        if (!sp) continue;
        const x = gx + j * cell;
        const y = gy + i * cell;
        const isKnown = known.has(sp.id);
        if (isKnown) {
          g.roundRect(x + 2, y + 2, cell - 4, cell - 4, 6).fill({ fill: vGrad([[0, a.color], [1, b.color]]) }).stroke({ width: 2, color: C.ink });
          if (!firstKnown) firstKnown = sp.id;
        } else g.roundRect(x + 2, y + 2, cell - 4, cell - 4, 6).fill(0x1a1410).stroke({ width: 1.5, color: 0x3a2e24 });
        const hit = new Container();
        hit.position.set(x, y);
        hit.hitArea = { contains: (px: number, py: number) => px >= 0 && py >= 0 && px < cell && py < cell };
        hit.eventMode = 'static';
        hit.cursor = 'pointer';
        if (isKnown) {
          const t = headText(sp.name.slice(0, 1), cell * 0.55, { fill: 0xffffff });
          t.position.set(cell / 2, cell / 2 + 1);
          hit.addChild(t);
        } else {
          const q = headText('?', cell * 0.5, { fill: 0x5a4a3a });
          q.position.set(cell / 2, cell / 2 + 1);
          hit.addChild(q);
        }
        hit.on('pointertap', (e) => {
          e.stopPropagation();
          if (isKnown) this.showRecipe(sp.id, cardY);
          else this.tip.show('Undiscovered', `Combine a ${a.name} rune and a ${b.name} rune to find out what it makes.`);
        });
        this.body.addChild(hit);
      }
    }
    const cardY = gy + n * cell + 12;
    const other = [...known].filter((id) => !runes.some((r, i) => runes.slice(i).some((r2) => spellFor(r.id, r2.id)?.id === id))).length;
    if (other) {
      const t = bodyText(`+ ${other} more from other houses' runs`, 14, C.textDim);
      t.anchor.set(0.5, 0);
      t.position.set(W / 2, cardY - 4);
      this.body.addChild(t);
    }
    this.recipeArea = new Container();
    this.body.addChild(this.recipeArea);
    if (this.picked || firstKnown) this.showRecipe(this.picked ?? firstKnown!, cardY + (other ? 14 : 0));
    else {
      const t = bodyText('No recipes yet. Combine two runes in the Craft tab to discover your first spell.', 17, C.textDim, {
        align: 'center',
        wordWrap: true,
        wordWrapWidth: W - 60,
      });
      t.anchor.set(0.5, 0);
      t.position.set(W / 2, cardY + 20);
      this.recipeArea.addChild(t);
    }
    void H;
  }

  private recipeArea = new Container();

  private showRecipe(id: string, y: number): void {
    this.picked = id;
    for (const ch of this.recipeArea.removeChildren()) kill(ch as Container);
    const { W, H } = this.s;
    const def = cardDef(id);
    const avail = H - y - 16;
    const sc = Math.min(avail / CARD_H, 0.36);
    const v = cardSprite(id, sc);
    v.position.set(W * 0.3, y + (CARD_H * sc) / 2);
    this.recipeArea.addChild(v);
    gsap.from(v, { alpha: 0, duration: 0.2 });
    const tx = W * 0.3 + (CARD_W * sc) / 2 + 14;
    const tw = W - tx - 14;
    const name = headText(def.name, 26);
    name.anchor.set(0, 0);
    name.position.set(tx, y + 6);
    if (name.width > tw) name.scale.set(tw / name.width);
    this.recipeArea.addChild(name);
    const rs = def.runes ?? [];
    rs.forEach((r, i) => {
      const ic = icon(`rune_${r}`, 30);
      ic.position.set(tx + 15 + i * 58, y + 52);
      const l = bodyText(i === 0 && rs.length > 1 ? '+' : '', 20, C.gold);
      l.position.set(tx + 34 + i * 58, y + 40);
      this.recipeArea.addChild(ic, l);
    });
    const traits = rs.map((r) => RUNE_BY_ID[r]?.trait).filter((t, i, a) => a.indexOf(t) === i);
    const body = bodyText(
      `${rs.map((r) => RUNE_BY_ID[r]?.name).join(' + ')}\nCost ${def.hp_cost ? `${def.hp_cost} HP` : `${def.cost} mana`}\nEvent traits: ${traits.join(', ')}${rs[0] === rs[1] ? ' (strong)' : ''}`,
      16,
      C.text,
      { wordWrap: true, wordWrapWidth: tw, lineHeight: 21 },
    );
    body.position.set(tx, y + 74);
    this.recipeArea.addChild(body);
  }
}

/** Opens the spellbook over a run screen. */
export function openSpellbook(s: RunScreen, run: RunState, onChange: () => void, tab: Tab = 'craft'): Spellbook {
  return new Spellbook(s, run, onChange, tab);
}
