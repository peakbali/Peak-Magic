// XP screen (Khen, 2026-12-22): after the end-of-run report, win or lose, one
// row per familiar and card that got XP this run: its picture, its bar filling
// up and "+XP". Everything fits on one screen, in more columns when there is
// more to show (no scrolling). Buying levels stays in the Library and the Bestiary.

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { CARD_BY_ID, familiarAt } from '../../game/data';
import { familiarXpBar, stageColor } from '../../game/familiarEvo';
import { MASTERY, masteryXpBar } from '../../game/mastery';
import { familiarEvoState, familiarUnlocked, familiarXp, masteryLevel, masteryState, masteryXp } from '../../game/meta';
import type { RunState } from '../../game/run';
import type { FamiliarStage } from '../../game/types';
import { sfx } from '../../audio/audio';
import { ART, cardArt } from '../CardView';
import { familiarBadge, stageSymbol } from '../familiarArt';
import { C, bodyText, headText, numText } from '../theme';
import { upgradeArrow } from '../upgradeArrow';
import { Btn, RunScreen, bgTexture, type Ctx } from './kit';
import { xpGrid } from './xpGrid';

const ROW_H = 68;
const PIC = 48;
const GAP = 6;
const XP_FILL = 0xe8b64a;
const XP_FULL = 0x7fd67a;

export interface XpRow {
  kind: 'familiar' | 'card';
  id: string;
  name: string;
  /** Familiar form shown (0 for cards). */
  stage: FamiliarStage;
  /** Mastery level (0 for familiars). */
  level: number;
  gained: number;
  /** The bar before this run and now. */
  from: { fill: number };
  to: { have: number; need: number; fill: number; full: boolean };
  /** At the last level or form: nothing left to fill. */
  max: boolean;
  /** The next level or form can be bought now. */
  ready: boolean;
}

/** What got XP this run: familiars first, then cards, most XP first. */
export function xpRows(run: RunState): XpRow[] {
  const most = (a: XpRow, b: XpRow): number => b.gained - a.gained || a.name.localeCompare(b.name);
  const familiars: XpRow[] = [];
  for (const [id, gained] of Object.entries(run.xp?.familiars ?? {})) {
    const stage = id === run.familiar ? (run.familiarStage ?? 0) : 0;
    const f = familiarAt(id, stage);
    if (!f || gained <= 0) continue;
    const unlocked = familiarUnlocked(id);
    const xp = familiarXp(id);
    const state = familiarEvoState(id);
    familiars.push({ kind: 'familiar', id, name: f.name, stage, level: 0, gained, from: familiarXpBar(xp - gained, unlocked), to: familiarXpBar(xp, unlocked), max: state === 'max', ready: state === 'buy' });
  }
  const cards: XpRow[] = [];
  for (const [id, gained] of Object.entries(run.xp?.cards ?? {})) {
    const def = CARD_BY_ID[id];
    if (!def || gained <= 0) continue;
    const level = masteryLevel(id);
    const xp = masteryXp(id);
    cards.push({ kind: 'card', id, name: def.name, stage: 0, level, gained, from: masteryXpBar(xp - gained, level), to: masteryXpBar(xp, level), max: level >= MASTERY.max_level, ready: masteryState(def) === 'buy' });
  }
  return [...familiars.sort(most), ...cards.sort(most)];
}

export class XpReportScene extends RunScreen {
  private onNext: () => void;
  constructor(ctx: Ctx, rows: XpRow[], onNext: () => void) {
    super(ctx);
    this.onNext = onNext;
    this.paintBg(bgTexture(['bg_lesson_neutral', 'bg_title']), 0.62);
    this.vignette(220, 260);

    const cy = this.top + 52;
    const head = headText('XP earned', 46, { fill: C.goldLight });
    head.position.set(this.W / 2, cy);
    this.content.addChild(head);
    gsap.from(head.scale, { x: 1.8, y: 1.8, duration: 0.45, ease: 'back.out(1.8)' });

    const listTop = cy + 40;
    const viewH = this.H - 98 - listTop;
    const rw = this.W - 24;
    const { cols, cellH } = xpGrid(rows.length, viewH);
    const cellW = (rw + GAP) / cols;
    rows.forEach((r, i) => {
      const x = 12 + (i % cols) * cellW;
      const delay = 0.3 + Math.min(i * 0.04, 0.8);
      const cell = cols === 1 ? this.row(r, rw, delay + 0.25) : this.tile(r, cellW - GAP, cellH - GAP, delay + 0.25);
      cell.position.set(x, listTop + Math.floor(i / cols) * cellH);
      this.content.addChild(cell);
      gsap.fromTo(cell, { alpha: 0, x: x + 30 }, { alpha: 1, x, duration: 0.3, delay, ease: 'power2.out' });
    });
    gsap.delayedCall(0.6, () => !this.destroyed && sfx('coin'));

    const nb = new Btn('Continue', 260, 52, () => this.onNext(), 'green');
    nb.position.set(this.W / 2, this.H - 58);
    this.content.addChild(nb);
  }

  onBackKey(): void {
    this.onNext();
  }

  private row(r: XpRow, w: number, delay: number): Container {
    const c = new Container();
    const h = ROW_H - 8;
    const familiar = r.kind === 'familiar';
    c.addChild(new Graphics().roundRect(0, 0, w, h, 10).fill({ color: 0x0c0806, alpha: 0.88 }).stroke({ width: familiar ? 2 : 1.5, color: C.gold, alpha: familiar ? 1 : 0.5 }));

    const pic = familiar ? familiarBadge(r.id, PIC + 4, r.stage) : cardPic(r.id, PIC);
    pic.position.set(8 + PIC / 2, h / 2);
    c.addChild(pic);
    if (familiar) {
      const sym = stageSymbol(r.stage, 22);
      sym.position.set(8 + PIC - 5, h - 14);
      c.addChild(sym);
    }

    const left = 8 + PIC + 12;
    const right = w - 12;
    const gain = numText(`+${r.gained}`, 18, C.goldLight);
    gain.anchor.set(1, 0.5);
    gain.position.set(right, 20);
    c.addChild(gain);

    // name, then the Mastery level, then the arrow when the next step can be bought
    const name = bodyText(r.name, 19, familiar ? stageColor(r.stage) : 0xfff4dc, { fontWeight: '600' });
    const lv = r.level > 0 ? bodyText(`M${r.level}`, 15, C.gold, { fontWeight: '600' }) : null;
    const room = right - gain.width - 10 - left - (lv ? lv.width + 8 : 0) - (r.ready ? 26 : 0);
    if (name.width > room) name.scale.set(room / name.width);
    name.anchor.set(0, 0.5);
    name.position.set(left, 20);
    c.addChild(name);
    let x = left + name.width + 8;
    if (lv) {
      lv.anchor.set(0, 0.5);
      lv.position.set(x, 20);
      c.addChild(lv);
      x += lv.width + 8;
    }
    if (r.ready) {
      const up = upgradeArrow(20);
      up.position.set(x + 10, 20);
      c.addChild(up);
    }

    const label = bodyText(r.max ? 'MAX' : `${r.to.have} / ${r.to.need}`, 14, r.to.full ? XP_FULL : C.textDim, { fontWeight: '600' });
    label.anchor.set(1, 0.5);
    label.position.set(right, 43);
    c.addChild(label);

    const barH = 10;
    this.xpBar(c, r, left, 43 - barH / 2, right - 84 - left, barH, delay);
    return c;
  }

  /** The small box used in 2 or more columns: picture, name and level, "+XP" and "40/100" (XP so far / needed for the next level), the bar along the bottom. */
  private tile(r: XpRow, w: number, h: number, delay: number): Container {
    const c = new Container();
    const familiar = r.kind === 'familiar';
    c.addChild(new Graphics().roundRect(0, 0, w, h, 8).fill({ color: 0x0c0806, alpha: 0.88 }).stroke({ width: familiar ? 2 : 1.5, color: C.gold, alpha: familiar ? 1 : 0.5 }));
    const size = Math.min(h - 8, w * 0.34, 46);
    const pic = familiar ? familiarBadge(r.id, size, r.stage) : cardPic(r.id, size);
    pic.position.set(5 + size / 2, h / 2);
    c.addChild(pic);
    if (familiar) {
      const sym = stageSymbol(r.stage, Math.max(12, size * 0.42));
      sym.position.set(5 + size * 0.86, h / 2 + size * 0.34);
      c.addChild(sym);
    }

    const left = 5 + size + 6;
    const right = w - 7;
    const font = Math.max(10, Math.min(16, h * 0.29));
    // name and level from the left, the arrow at the right edge
    const topY = h * 0.23;
    let room = right - left;
    if (r.ready) {
      const up = upgradeArrow(font);
      up.position.set(right - font / 2, topY);
      c.addChild(up);
      room -= font + 3;
    }
    const lv = r.level > 0 ? bodyText(`M${r.level}`, font * 0.8, C.gold, { fontWeight: '600' }) : null;
    if (lv) room -= lv.width + 4;
    const name = bodyText(r.name, font, familiar ? stageColor(r.stage) : 0xfff4dc, { fontWeight: '600' });
    name.anchor.set(0, 0.5);
    name.position.set(left, topY);
    if (name.width > room) name.scale.set(room / name.width);
    c.addChild(name);
    if (lv) {
      lv.anchor.set(0, 0.5);
      lv.position.set(left + name.width + 4, topY);
      c.addChild(lv);
    }

    const midY = h * 0.56;
    const small = font * 0.8;
    const gain = numText(`+${r.gained}`, small, C.goldLight);
    gain.anchor.set(0, 0.5);
    gain.position.set(left, midY);
    const total = bodyText(r.max ? 'MAX' : `${r.to.have}/${r.to.need}`, small, r.to.full ? XP_FULL : C.textDim, { fontWeight: '600' });
    total.anchor.set(1, 0.5);
    total.position.set(right, midY);
    if (total.width > right - left - gain.width - 4) total.scale.set((right - left - gain.width - 4) / total.width);
    c.addChild(gain, total);
    const barH = Math.max(5, h * 0.13);
    this.xpBar(c, r, left, h * 0.84 - barH / 2, right - left, barH, delay);
    c.eventMode = 'none';
    return c;
  }

  /** The XP bar: it fills from where it stood before the run. */
  private xpBar(c: Container, r: XpRow, left: number, top: number, w: number, h: number, delay: number): void {
    c.addChild(new Graphics().roundRect(left, top, w, h, h / 2).fill({ color: 0x000000, alpha: 0.6 }).stroke({ width: 1.5, color: C.gold, alpha: 0.6 }));
    const fill = new Graphics();
    c.addChild(fill);
    const draw = (k: number): void => {
      if (fill.destroyed) return;
      fill.clear();
      if (k > 0) fill.roundRect(left, top, Math.max(h, w * k), h, h / 2).fill(k >= 1 ? XP_FULL : XP_FILL);
    };
    const at = { k: r.from.fill };
    draw(at.k);
    const tw = gsap.to(at, { k: r.to.fill, duration: 0.7, delay, ease: 'power2.out', onUpdate: () => draw(at.k) });
    c.on('destroyed', () => tw.kill());
    c.eventMode = 'none';
  }
}

/** A card's painting cropped to a small rounded square, centred on (0, 0). */
function cardPic(id: string, size: number): Container {
  const c = new Container();
  const art = cardArt(CARD_BY_ID[id]);
  const k = size / Math.min(ART.w, ART.h);
  art.scale.set(k);
  art.position.set((-ART.w * k) / 2, (-ART.h * k) / 2);
  const mask = new Graphics().roundRect(-size / 2, -size / 2, size, size, 8).fill(0xffffff);
  art.mask = mask;
  c.addChild(art, mask, new Graphics().roundRect(-size / 2, -size / 2, size, size, 8).stroke({ width: 1.5, color: C.gold, alpha: 0.8 }));
  return c;
}
