// The spellbook: craft runes from materials, combine 2 runes into a spell, and
// browse every recipe you have discovered. Opens over any run screen (never in
// battle) from the book button in the run bar.

import { Container, FillGradient, Graphics, Sprite } from 'pixi.js';
import { cardText, richBody } from '../richText';
import gsap from 'gsap';
import { cardDef } from '../../game/data';
import { GRAND_SPELLS } from '../../game/data';
import {
  MAT_BY_ID, MOONSILVER, RARE_MAIN, RUNES, RUNE_BY_ID, SPELL_TOTAL, THREAD, anyRuneReady, book, canCombine, craftAllRunes, canCombine3, canCraftRune, isBorrowed, clueFor, clueText, craftRune, craftSpell, craftTriple, onceBlocked,
  grandFor, houseRune, isDiscovered, knowsRecipe, isKnownDud, materialsOf, reachableGrands, runRunes, runeMaterialCount,
  spareMaterial, spellFor, spellbook, type RuneDef,
} from '../../game/craft';
import { craftGuideText, finishCraftGuide, needsCraftGuide, nextCraftStep } from '../../game/craftGuide';
import type { CardDef } from '../../game/types';
import type { RunState } from '../../game/run';
import { T, artSprite, has } from '../assets';
import { meta } from '../../game/meta';
import { CARD_H, CARD_W } from '../CardView';
import { BattleCoach, type Spot } from '../BattleCoach';
import { burst, flashAt, wait } from '../fx';
import { C, bodyText, headText, hex, numText } from '../theme';
import { Btn, RunScreen, TopTip, cardSprite, kill, panel, vGrad } from './kit';
import { face, hslice, piece, slice } from '../uiArt';
import { inspectCard } from './overlays';
import { onBack } from '../back';
import { ScrollBox } from './widgets';
import { sfx } from '../../audio/audio';
import { buzz } from '../../haptics';

type Tab = 'craft' | 'book' | 'grand';

/** Rune or material icon as a sprite of the given size, centred. */
export function icon(name: string, size: number): Sprite {
  const s = new Sprite(T(name));
  s.anchor.set(0.5);
  s.width = s.height = size;
  return s;
}

export function matIcon(id: string, size: number, house?: string): Sprite {
  // House Thread is drawn in your house colours. Outside a run (the Library) it
  // uses the house of your latest run, or Griffindale before the first one.
  const h = house ?? [...meta().history].reverse().find((r) => r.house)?.house ?? 'griffindale';
  const name = id === THREAD && has(`mat_house_thread_${h}`) ? `mat_house_thread_${h}` : `mat_${id}`;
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

/** A Grand Spell's painting name (src/art/spells/spell_<name>), or null when it has none. */
export function grandArt(id: string): string | null {
  const key = `spell_${id.replace(/^gs_/, '')}`;
  return has(key) ? key : null;
}

/** Dark wash over a Grand row's painting: darkest on the left under the runes and title. */
const GRAND_SHADE = new FillGradient({
  type: 'linear',
  start: { x: 0, y: 0 },
  end: { x: 1, y: 0 },
  textureSpace: 'local',
  colorStops: [
    { offset: 0, color: 'rgba(10,6,2,0.84)' },
    { offset: 0.55, color: 'rgba(10,6,2,0.74)' },
    { offset: 1, color: 'rgba(10,6,2,0.6)' },
  ],
});

/** Height of one row in the Grand Spells list (it scrolls). */
export const GRAND_ROW_H = 74;

export class Spellbook extends Container {
  private s: RunScreen;
  private run: RunState;
  private onChange: () => void;
  private tab: Tab;
  private body = new Container();
  private tip: TopTip;
  private slots: (string | null)[] = [null, null, null];
  private busy = false;
  private tileViews = new Map<string, Container>();
  private slotPos: { x: number; y: number }[] = [];
  private pouchY = 0;
  private picked: string | null = null;
  /** The rune grid's scroll box (it scrolls once borrowed runes add a 5th row) and how far down it sits. */
  private runeBox: ScrollBox | null = null;
  private runeScroll = 0;
  /** The first craft guide (new players only), and what it lights: the Combine button and the Spells tab. */
  private guide: BattleCoach | null = null;
  private guideRune: string | null = null;
  private guideMade = false;
  private tileSize = { w: 0, h: 0 };
  private combineY = 0;
  private closeX = new Container();
  private spellsTab: Spot = { x: 0, y: 0, w: 0, h: 0 };

  constructor(s: RunScreen, run: RunState, onChange: () => void, tab: Tab = 'craft') {
    super();
    this.s = s;
    this.run = run;
    this.onChange = onChange;
    this.tab = tab;
    this.eventMode = 'static';
    const { W, H, ext } = s;
    const bg = new Graphics().rect(-ext - 2, 0, W + ext * 2 + 4, H + s.foot).fill({ fill: vGrad([[0, '#140d0a'], [0.5, '#0d0907'], [1, '#07050a']]) });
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
    // once faded in, the screen underneath (fully covered) stops being drawn
    gsap.from(this, { alpha: 0, duration: 0.2, onComplete: () => this.coverScreen(true) });
    onBack(this, () => this.close());
    if (needsCraftGuide(run, meta())) this.guide = new BattleCoach(W, H, ext, s.top, () => this.endGuide(), () => this.endGuide());
    this.build();
  }

  /** What coverScreen hid, to show again on close. */
  private covered: Container[] = [];

  /** Hides (or shows again) the screen under the spellbook: drawing it twice made every frame slower. */
  private coverScreen(on: boolean): void {
    if (on) {
      if (this.destroyed || this.covered.length || this.eventMode === 'none') return;
      this.covered = [this.s.bg, this.s.content].filter((c) => c.visible);
      for (const c of this.covered) c.visible = false;
    } else {
      for (const c of this.covered) if (!c.destroyed) c.visible = true;
      this.covered = [];
    }
  }

  private close(): void {
    this.eventMode = 'none';
    this.coverScreen(false);
    gsap.to(this, { alpha: 0, duration: 0.15, onComplete: () => kill(this) });
  }

  private build(): void {
    for (const ch of this.body.removeChildren()) kill(ch as Container);
    this.tileViews.clear();
    if (this.runeBox) this.runeScroll = this.runeBox.scroll;
    this.runeBox = null;
    this.tip.hide();
    const { W, top } = this.s;
    const title = headText('Spellbook', 40);
    title.position.set(W / 2, top + 34);
    this.body.addChild(title);
    const x = new Container();
    x.addChild(piece('btn_round', 44, 44) ?? new Graphics().circle(0, 0, 19).fill(0x1a120e).stroke({ width: 2, color: C.gold }));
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
    this.closeX = x;
    // tabs
    const tw = (W - 40) / 3;
    const known = spellbook().filter((id) => id.startsWith('sp_')).length;
    // like Spells, the Grand count is every recipe you know out of all of them
    const grandKnown = GRAND_SPELLS.filter((g) => knowsRecipe(g.id)).length;
    const tabs: [Tab, string][] = [
      ['craft', 'Craft'],
      ['book', `Spells ${known}/${SPELL_TOTAL}`],
      ['grand', `Grand ${grandKnown}/${GRAND_SPELLS.length}`],
    ];
    tabs.forEach(([id, label], i) => {
      const t = new Container();
      const on = this.tab === id;
      const tabArt = hslice(on ? 'tab_on' : 'tab_off', tw - 4, 40);
      if (tabArt) tabArt.position.set(2, -1);
      t.addChild(
        tabArt ??
          new Graphics()
            .roundRect(0, 0, tw, 38, 19)
            .fill({ fill: vGrad(on ? [[0, '#6a4a18'], [1, '#2a1a06']] : [[0, '#1e1712'], [1, '#100b08']]) })
            .stroke({ width: 2, color: on ? C.gold : 0x4a3a2a }),
      );
      const l = headText(label, 20, on ? (tabArt ? { fill: 0x2a1404, stroke: { width: 0, color: 0 }, dropShadow: false } : {}) : { fill: 0x9a8a72 });
      l.position.set(tw / 2, 20);
      // keep the label on the tab's face, inside the scrollwork at its rounded ends (as tabRow)
      const room = tw - (tabArt ? face(on ? 'tab_on' : 'tab_off', 40).cap * 1.4 : 12) - 4;
      if (l.width > room) l.scale.set(room / l.width);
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
      if (id === 'book') this.spellsTab = { x: 20 + (i + 0.5) * tw, y: top + 85, w: tw, h: 46 };
    });
    if (this.tab === 'craft') this.buildCraft(top + 118);
    else if (this.tab === 'book') this.buildBook(top + 118);
    else this.buildGrand(top + 118);
    this.refreshGuide();
  }

  // ================================================================ first craft guide

  /** Points at the next step of the first craft, or hides while something plays out. */
  private refreshGuide(): void {
    const coach = this.guide;
    if (!coach) return;
    coach.clear();
    this.guideRune = null;
    const next = this.busy || this.tab !== 'craft' ? null : nextCraftStep(this.run, this.filled(), this.guideMade);
    if (!next) return;
    // Skip stands in its place
    this.closeX.visible = false;
    this.guideRune = next.rune ?? null;
    const { W, H } = this.s;
    const { w, h } = this.tileSize;
    // the Craft tab on a ready rune's top edge is part of the spot
    const tile = (id: string): Spot => {
      const at = this.toLocal(this.tileViews.get(id)!.getGlobalPosition());
      return { x: at.x + w / 2, y: at.y + h / 2 - 3, w: w + 8, h: h + 16 };
    };
    // the first two Combine slots, lit together
    const [s1, s2] = this.slotPos;
    const slots: Spot = { x: (s1.x + s2.x) / 2, y: s1.y, w: s2.x - s1.x + 76, h: 76, show: true };
    const text = craftGuideText(next.step, { rune: next.rune, known: spellbook().filter((id) => id.startsWith('sp_')).length });
    this.addChild(coach);
    switch (next.step) {
      case 'rune':
        coach.show({ text, spots: [tile(next.rune!), { x: W / 2, y: this.pouchY, w: W - 18, h: 68, show: true }], tap: false });
        break;
      case 'first':
      case 'second': {
        const free = runRunes(this.run).filter((r) => (this.run.runes[r.id] ?? 0) > this.slots.filter((x) => x === r.id).length);
        coach.show({ text, spots: [...free.map((r) => tile(r.id)), slots], tap: false, boxY: Math.min(H - 104, this.combineY + 8) });
        break;
      }
      case 'combine':
        coach.show({ text, spots: [{ x: W / 2, y: this.combineY, w: 230, h: 54 }, slots], tap: false });
        break;
      case 'finish':
        coach.show({ text, spots: [this.spellsTab], tap: true });
    }
  }

  /** Finished or skipped. */
  private endGuide(): void {
    this.guide?.clear();
    this.guide?.destroy({ children: true });
    this.guide = null;
    this.guideRune = null;
    this.closeX.visible = true;
    finishCraftGuide();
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
    const allReady = anyRuneReady(this.run);
    this.sectionLabel('Runes', y0, allReady ? undefined : 'Tap a rune to combine it, or Craft to make one');
    if (allReady) this.craftAllButton(W - 18, y0);
    const gap = 8;
    // a little more room between rows: a ready rune's Craft tab sits on its top edge
    const rowGap = 12;
    const top = y0 + 22;
    const tw = (W - 32 - gap * 2) / 3;
    const rowsN = Math.ceil(runes.length / 3);
    // 4 rows show at once; borrowed house runes past that scroll into view
    const shown = Math.min(rowsN, 4);
    const th = Math.min(104, (H - y0 - 400) / shown);
    this.tileSize = { w: tw, h: th };
    // room above the first row and below the last so glows and Craft tabs aren't clipped
    // (less below, so the next row's glow doesn't peek in under a full grid)
    const pad = 10;
    const padB = 4;
    // a little narrower than the screen so its scroll bar shows on the right edge
    const sb = new ScrollBox(W - 16, shown * (th + rowGap) - rowGap + pad + padB);
    sb.position.set(0, top - pad);
    this.body.addChild(sb);
    this.runeBox = sb;
    runes.forEach((r, i) => {
      const t = this.runeTile(r, tw, th);
      t.position.set(16 + (i % 3) * (tw + gap), pad + Math.floor(i / 3) * (th + rowGap));
      sb.inner.addChild(t);
      this.tileViews.set(r.id, t);
    });
    sb.setContentHeight(rowsN * (th + rowGap) - rowGap + pad + padB);
    sb.scrollTo(this.runeScroll);
    const keep = (): void => {
      this.runeScroll = sb.scroll;
    };
    sb.on('pointerup', keep).on('pointerupoutside', keep).on('wheel', keep);
    const gridBottom = top + shown * (th + rowGap) - 4;
    this.buildCombine(gridBottom + 18);
    // many kinds of material wrap onto a second row, so the pouch moves up a little
    const kinds = Object.values(this.run.mats).filter((n) => n > 0).length;
    this.buildPouch(kinds * 48 > this.s.W - 44 ? H - 100 : H - 86);
  }

  private runeTile(r: RuneDef, w: number, h: number): Container {
    const run = this.run;
    const t = new Container();
    const held = run.runes[r.id] ?? 0;
    const inSlots = this.slots.filter((s) => s === r.id).length;
    const free = held - inSlots;
    const borrowed = isBorrowed(run, r.id);
    const ready = canCraftRune(run, r.id);
    const col = hex(r.color);
    const g = new Graphics();
    // each box is tinted faintly in its rune's colour, so the grid reads at a glance
    const tint = (base: string, amt: number): string => mixHex(base, r.color, amt);
    // a rune you hold sits on the glowing painted tile, ringed in its colour
    const lit = free > 0 ? slice('rune_tile_selected', w, h, 12 / 76) : null;
    if (!lit) g.roundRect(0, 0, w, h, 10).fill({ fill: vGrad(free > 0 ? [[0, tint('#2e2218', 0.1)], [1, tint('#140e0a', 0.05)]] : [[0, tint('#1a1410', 0.1)], [1, tint('#0e0a08', 0.04)]]) });
    else g.roundRect(4, 4, w - 8, h - 8, 8).fill({ color: col, alpha: 0.12 });
    g.roundRect(0, 0, w, h, 10).stroke({ width: 2, color: free > 0 ? col : hex(tint('#3a2e24', 0.18)), alpha: free > 0 ? (lit ? 0.5 : 0.9) : 1 });
    if (free > 0) for (let i = 1; i <= 3; i++) g.roundRect(-i * 2, -i * 2, w + i * 4, h + i * 4, 10 + i * 2).stroke({ width: 2, color: col, alpha: 0.18 / i });
    if (lit) t.addChild(lit);
    t.addChild(g);
    // the rune fills the tile, its name sits over the rune's lower edge, progress
    // pips stand in a column centred on the left, and a ready rune gets a Craft
    // tab on the tile's top edge
    const pipX = lit ? 14 : 12;
    const iconSize = Math.max(28, Math.min(h - 4, w - 2 * (pipX + 12)));
    const ic = icon(`rune_${r.id}`, iconSize);
    ic.position.set(w / 2, h / 2 - 3);
    if (free <= 0) ic.alpha = 0.6;
    t.addChild(ic);
    const name = headText(r.name, 14, free > 0 ? {} : { fill: 0xb8a888 });
    name.position.set(w / 2, h - 10 - (lit ? 3 : 0));
    t.addChild(name);
    if (free > 0) {
      const b = badge(`×${free}`);
      // right side, mirroring the pips on the left
      b.position.set(w - (lit ? 19 : 15), h / 2);
      t.addChild(b);
    }
    if (ready) {
      const btn = new Container();
      btn.addChild(new Graphics().roundRect(-30, -9, 60, 18, 9).fill({ fill: vGrad([[0, '#ffe08a'], [1, '#c8902a']]) }).stroke({ width: 2, color: C.ink }));
      const bt = headText('Craft', 15, { fill: 0x2a1404, stroke: { width: 0, color: 0 } });
      bt.y = 1;
      btn.addChild(bt);
      btn.position.set(w / 2, 1);
      btn.eventMode = 'static';
      btn.cursor = 'pointer';
      btn.hitArea = { contains: (px: number, py: number) => Math.abs(px) < 44 && Math.abs(py) < 18 };
      btn.on('pointertap', (e) => {
        e.stopPropagation();
        if (this.runeBox?.dragged()) return;
        void this.doCraftRune(r);
      });
      t.addChild(btn);
      gsap.to(btn.scale, { x: 1.08, y: 1.08, duration: 0.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    } else {
      // a borrowed rune can't be crafted, so its pips stay dark
      const have = borrowed
        ? 0
        : r.group === 'house'
          ? Math.min(2, run.mats[THREAD] ?? 0) + (spareMaterial(run) ? 1 : 0)
          : r.group === 'rare'
            ? Math.min(2, run.mats[RARE_MAIN[r.id]] ?? 0) + Math.min(1, run.mats[MOONSILVER] ?? 0)
            : Math.min(3, runeMaterialCount(run, r.id));
      for (let i = 0; i < 3; i++) {
        const p = new Graphics().circle(0, 0, 4.5).fill(i < have ? col : 0x2a221c).stroke({ width: 1.5, color: i < have ? 0xffffff : 0x4a3e32, alpha: i < have ? 0.6 : 1 });
        // bottom pip first, so the column fills upward
        p.position.set(pipX, h / 2 + (1 - i) * Math.min(13, (h - 14) / 2));
        t.addChild(p);
      }
    }
    t.eventMode = 'static';
    t.cursor = 'pointer';
    t.on('pointertap', (e) => {
      e.stopPropagation();
      if (this.busy || this.runeBox?.dragged()) return;
      // the guide asks for this rune: a tap anywhere on it crafts it
      if (this.guideRune === r.id) void this.doCraftRune(r);
      else if (free > 0) this.addToSlot(r.id);
      else this.runeTip(r);
    });
    return t;
  }

  private runeTip(r: RuneDef): void {
    const run = this.run;
    if (isBorrowed(run, r.id)) {
      this.tip.show(
        `${r.name} rune · borrowed · ${r.trait}`,
        `Another house's rune, from The Borrowed Crest. You can't craft more of it, but any you hold combine like your own runes. In battle: ${r.battle}.`,
      );
      return;
    }
    if (r.group === 'house') {
      const spare = spareMaterial(run);
      this.tip.show(
        `${r.name} rune · your house rune`,
        `Craft it from 2 House Thread and 1 of any base material. You have ${run.mats[THREAD] ?? 0} House Thread${spare ? `; it would use your ${MAT_BY_ID[spare].name}.` : ' and no base material yet.'} ${r.battle}.`,
      );
      return;
    }
    if (r.group === 'rare') {
      const main = MAT_BY_ID[RARE_MAIN[r.id]];
      this.tip.show(
        `${r.name} rune · rare · ${r.trait}`,
        `Craft it from 2 ${main.name} and 1 Moonsilver. You have ${run.mats[main.id] ?? 0} and ${run.mats[MOONSILVER] ?? 0}. Elites drop rare materials; shops sell them too. In battle: ${r.battle}.`,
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

  /** "Craft all" on the Runes header: shown only while at least one rune is ready. */
  private craftAllButton(right: number, y: number): void {
    const btn = new Container();
    const label = headText('Craft all', 16, { fill: 0x2a1404, stroke: { width: 0, color: 0 } });
    const w = Math.ceil(label.width) + 26;
    btn.addChild(new Graphics().roundRect(-w / 2, -14, w, 28, 14).fill({ fill: vGrad([[0, '#ffe08a'], [1, '#c8902a']]) }).stroke({ width: 2, color: C.ink }));
    label.y = 1;
    btn.addChild(label);
    btn.position.set(right - w / 2, y);
    btn.eventMode = 'static';
    btn.cursor = 'pointer';
    btn.hitArea = { contains: (px: number, py: number) => Math.abs(px) < w / 2 + 8 && Math.abs(py) < 18 };
    btn.on('pointertap', (e) => {
      e.stopPropagation();
      void this.doCraftAll();
    });
    this.body.addChild(btn);
  }

  /** Crafts every rune the pouch allows (craftAllRunes picks the order), then pops each new rune's tile. */
  private async doCraftAll(): Promise<void> {
    if (this.busy) return;
    const made = craftAllRunes(this.run);
    const ids = Object.keys(made);
    if (!ids.length) return;
    this.busy = true;
    this.onChange();
    this.build();
    sfx('rune');
    ids.forEach((id, i) => {
      const tile = this.tileViews.get(id);
      if (!tile) return;
      const col = hex(RUNE_BY_ID[id].color);
      const at = this.toLocal(tile.getGlobalPosition());
      gsap.delayedCall(i * 0.07, () => {
        if (this.destroyed) return;
        flashAt(this, at.x + tile.width / 2, at.y + 36, col, 2);
        burst(this, at.x + tile.width / 2, at.y + 36, col, 14, 100, 0.2);
      });
      gsap.from(tile.scale, { x: 1.15, y: 1.15, duration: 0.35, delay: i * 0.07, ease: 'back.out(3)' });
    });
    const n = Object.values(made).reduce((a, b) => a + b, 0);
    this.s.toast(`Crafted ${n} rune${n === 1 ? '' : 's'}`, C.gold);
    gsap.delayedCall(0.35 + ids.length * 0.07, () => {
      this.busy = false;
    });
  }

  private async doCraftRune(r: RuneDef): Promise<void> {
    if (this.busy) return;
    const used = craftRune(this.run, r.id);
    if (!used) return;
    this.busy = true;
    this.guide?.clear();
    this.onChange();
    const tile = this.tileViews.get(r.id)!;
    // the tile may sit in the scrolled rune box, so aim at where it shows now
    const at = this.toLocal(tile.getGlobalPosition());
    const to = { x: at.x + tile.width / 2, y: at.y + 36 };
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
    sfx('rune');
    burst(this, to.x, to.y, col, 22, 120, 0.22);
    this.busy = false;
    this.build();
    const fresh = this.tileViews.get(r.id);
    if (fresh) gsap.from(fresh.scale, { x: 1.15, y: 1.15, duration: 0.35, ease: 'back.out(3)' });
    this.s.toast(`${r.name} rune crafted`, col);
  }

  private addToSlot(id: string): void {
    const i = this.slots.indexOf(null);
    if (i < 0) this.slots[2] = id;
    else this.slots[i] = id;
    this.build();
  }

  private filled(): string[] {
    return this.slots.filter((x): x is string => !!x);
  }

  private buildCombine(y: number): void {
    const { W } = this.s;
    this.sectionLabel('Combine', y, '2 runes: a spell · 3 runes: a Grand Spell or a dud');
    const cy = y + 92;
    const panelH = 170;
    const p = panel(W - 24, panelH, 12, 0.8);
    p.position.set(12, y + 14);
    this.body.addChild(p);
    const sx = [W * 0.15, W * 0.345, W * 0.54];
    this.slotPos = sx.map((x) => ({ x, y: cy }));
    sx.forEach((x, i) => {
      const id = this.slots[i];
      const slot = new Container();
      const ring = new Graphics();
      const col = id ? hex(RUNE_BY_ID[id].color) : 0x5a4a3a;
      const rad = 30;
      ring.circle(0, 0, rad).fill({ color: 0x0a0706, alpha: i === 2 && !id ? 0.5 : 0.85 });
      ring.circle(0, 0, rad).stroke({ width: 3, color: col, alpha: id ? 1 : i === 2 ? 0.4 : 0.7 });
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        ring.circle(Math.cos(a) * (rad + 5), Math.sin(a) * (rad + 5), 1.6).fill({ color: C.gold, alpha: i === 2 && !id ? 0.25 : 0.5 });
      }
      slot.addChild(ring);
      if (id) {
        const ic = icon(`rune_${id}`, 50);
        slot.addChild(ic);
        gsap.from(ic.scale, { x: ic.scale.x * 1.3, y: ic.scale.y * 1.3, duration: 0.25, ease: 'back.out(3)' });
      } else if (i === 2) {
        const q = bodyText('3rd\n(optional)', 12, 0x7a6a56, { align: 'center' });
        q.anchor.set(0.5);
        slot.addChild(q);
      } else {
        const q = headText('?', 30, { fill: 0x5a4a3a });
        q.y = 2;
        slot.addChild(q);
      }
      slot.position.set(x, cy);
      slot.eventMode = 'static';
      slot.cursor = 'pointer';
      slot.hitArea = { contains: (px: number, py: number) => px * px + py * py < 42 * 42 };
      slot.on('pointertap', (e) => {
        e.stopPropagation();
        if (this.busy) return;
        if (this.slots[i]) {
          this.slots[i] = null;
          this.build();
        } else
          this.tip.show(
            i === 2 ? 'Third rune (optional)' : 'Rune slot',
            i === 2
              ? 'Add a third rune to try for a Grand Spell. Most mixes of 3 are duds: 2 runes are lost and 1 comes back. Clues from events point to the real ones.'
              : 'Tap one of your runes above to put it here.',
          );
      });
      this.body.addChild(slot);
    });
    // the first rune leads: it is the one the card adds to the Rune Trail. Two
    // different runes side by side swap with a tap on the arrows between them.
    [W * 0.2475, W * 0.4425].forEach((px, i) => {
      const [a, b] = [this.slots[i], this.slots[i + 1]];
      if (!a || !b || a === b) {
        const plus = headText('+', 30);
        plus.position.set(px, cy);
        this.body.addChild(plus);
        return;
      }
      const swap = new Container();
      const g = new Graphics().circle(0, 0, 13).fill({ color: 0x2a1a0c }).stroke({ width: 1.5, color: C.gold });
      for (const d of [1, -1]) g.moveTo(-6 * d, -3.5 * d).lineTo(6 * d, -3.5 * d).lineTo(2.5 * d, -7 * d).stroke({ width: 2, color: C.goldLight, cap: 'round', join: 'round' });
      swap.addChild(g);
      swap.position.set(px, cy);
      swap.label = `runeSwap${i}`;
      swap.eventMode = 'static';
      swap.cursor = 'pointer';
      // tall rather than wide, so it stays clear of the rune slots
      swap.hitArea = { contains: (x: number, y: number) => Math.abs(x) < 16 && Math.abs(y) < 30 };
      swap.on('pointertap', (e) => {
        e.stopPropagation();
        if (this.busy) return;
        [this.slots[i], this.slots[i + 1]] = [b, a];
        sfx('intent');
        this.build();
      });
      this.body.addChild(swap);
    });
    const lead = this.slots.findIndex((x) => !!x);
    // the leading slot's rune goes on the Rune Trail in battle
    const tag = headText('Rune Trail', 14, { fill: C.gold });
    tag.position.set(sx[Math.max(0, lead)], cy - 47);
    tag.eventMode = 'none';
    this.body.addChild(tag);
    if (lead >= 0 && this.filled().length > 1) {
      const t = headText('Leads', 14, { fill: C.gold });
      t.position.set(sx[lead], cy + 45);
      t.eventMode = 'none';
      this.body.addChild(t);
    }
    const eq = headText('=', 34);
    eq.position.set(W * 0.66, cy);
    this.body.addChild(eq);
    // result preview
    const f = this.filled();
    const rx = W * 0.82;
    const sc = 124 / CARD_H;
    let label = 'Combine';
    let ok = false;
    const showCard = (spell: CardDef): void => {
      const id = `${spell.id}~${f[0]}`;
      const v = cardSprite(id, sc);
      v.position.set(rx, cy);
      this.body.addChild(v);
      v.eventMode = 'static';
      v.cursor = 'pointer';
      v.on('pointertap', (e) => {
        e.stopPropagation();
        inspectCard(this.s, id);
      });
    };
    if (f.length === 2) {
      const [a, b] = f;
      const spell = spellFor(a, b)!;
      ok = canCombine(this.run, a, b);
      if (isDiscovered(spell.id)) showCard(spell);
      else this.body.addChild(this.mystery(rx, cy, sc, f, 'Unknown\nspell'));
      label = isDiscovered(spell.id) ? 'Craft spell' : 'Discover spell';
    } else if (f.length === 3) {
      ok = canCombine3(this.run, f);
      const g = grandFor(f);
      const blocked = onceBlocked(this.run, g);
      if (g && knowsRecipe(g.id)) {
        showCard(g);
        label = blocked === 'used' ? 'Used this run' : blocked ? 'Already in deck' : 'Craft Grand Spell';
        if (blocked) ok = false;
      } else if (isKnownDud(f)) {
        this.body.addChild(this.dudCard(rx, cy, sc));
        label = 'Known dud';
        ok = false;
      } else {
        this.body.addChild(this.mystery(rx, cy, sc, f, 'Grand Spell\nor dud?'));
        label = 'Try 3 runes';
      }
    } else {
      const g = new Graphics().roundRect(rx - (CARD_W * sc) / 2, cy - 62, CARD_W * sc, 124, 10).stroke({ width: 2, color: 0x4a3a2a });
      this.body.addChild(g);
      const t = bodyText(f.length ? 'Pick one\nmore rune' : 'Pick 2\nrunes', 15, C.textDim, { align: 'center' });
      t.anchor.set(0.5);
      t.position.set(rx, cy);
      this.body.addChild(t);
    }
    const btn = new Btn(label, 220, 44, () => void this.doCombine(), f.length === 3 ? 'gold' : 'green');
    this.combineY = y + 14 + panelH - 2;
    btn.position.set(W / 2, this.combineY);
    btn.setEnabled(ok);
    this.body.addChild(btn);
  }

  /** A crossed-out card for a mix you already know is a dud. */
  private dudCard(x: number, y: number, sc: number): Container {
    const c = new Container();
    const w = CARD_W * sc;
    const h = CARD_H * sc;
    c.addChild(new Graphics().roundRect(-w / 2, -h / 2, w, h, 9).fill({ color: 0x15110e }).stroke({ width: 2.5, color: 0x5a4a3a }));
    c.addChild(new Graphics().moveTo(-w / 3, -h / 5).lineTo(w / 3, h / 5).moveTo(w / 3, -h / 5).lineTo(-w / 3, h / 5).stroke({ width: 5, color: 0x9a4a3a, cap: 'round' }));
    const t = bodyText('Known\ndud', 14, C.textDim, { align: 'center' });
    t.anchor.set(0.5);
    t.y = h / 2 - 22;
    c.addChild(t);
    c.position.set(x, y);
    return c;
  }

  /** Card-shaped silhouette for a recipe you have not found yet. */
  private mystery(x: number, y: number, sc: number, rs: string[], text: string): Container {
    const c = new Container();
    const w = CARD_W * sc;
    const h = CARD_H * sc;
    const g = new Graphics();
    g.roundRect(-w / 2, -h / 2, w, h, 9).fill({ fill: vGrad([[0, '#2a1e3a'], [1, '#0e0a16']]) }).stroke({ width: 2.5, color: C.gold });
    rs.forEach((id, i) => g.circle((i - (rs.length - 1) / 2) * 16, -8, 22).fill({ color: hex(RUNE_BY_ID[id].color), alpha: 0.22 }));
    c.addChild(g);
    const q = headText('?', 54, { fill: C.goldLight });
    q.y = -8;
    c.addChild(q);
    const t = bodyText(text, 13, C.textDim, { align: 'center' });
    t.anchor.set(0.5);
    t.y = 38;
    c.addChild(t);
    c.position.set(x, y);
    gsap.to(q.scale, { x: 1.12, y: 1.12, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    return c;
  }

  private async doCombine(): Promise<void> {
    const f = this.filled();
    if (this.busy || f.length < 2) return;
    let res: { spell: CardDef; isNew: boolean } | null = null;
    let dudBack: string | null = null;
    let refund = false;
    if (f.length === 2) res = craftSpell(this.run, f[0], f[1]);
    else {
      const t = craftTriple(this.run, f);
      if (!t) return;
      if ('dud' in t) {
        dudBack = t.back;
        refund = !!t.refund;
      }
      else res = t;
    }
    if (!res && !dudBack) return;
    this.busy = true;
    this.guide?.clear();
    this.guideMade = !!res;
    this.onChange();
    const slotOf = f.map((id) => this.slotPos[this.slots.indexOf(id)]);
    const { W, H } = this.s;
    const mid = { x: W / 2, y: H * 0.42 };
    // the two runes spin together and flash in both colours
    const layer = new Container();
    layer.eventMode = 'static';
    const dim = new Graphics().rect(-this.s.ext - 2, 0, W + this.s.ext * 2 + 4, H + this.s.foot).fill({ color: 0x05030a, alpha: 0.88 });
    layer.addChild(dim);
    this.addChild(layer);
    gsap.from(dim, { alpha: 0, duration: 0.3 });
    const runes = f.map((id, i) => {
      const s = icon(`rune_${id}`, 70);
      s.position.copyFrom(slotOf[i]);
      layer.addChild(s);
      return s;
    });
    await new Promise<void>((res2) => {
      const tl = gsap.timeline({ onComplete: res2 });
      runes.forEach((s, i) => {
        const off = (i - (f.length - 1) / 2) * 60;
        tl.to(s, { x: mid.x + off, y: mid.y, duration: 0.4, ease: 'power2.out' }, 0);
        tl.to(s, { x: mid.x, rotation: i % 2 ? 6 : -6, duration: 0.45, ease: 'power3.in' }, 0.45);
        tl.to(s.scale, { x: s.scale.x * 0.3, y: s.scale.y * 0.3, duration: 0.45, ease: 'power3.in' }, 0.45);
      });
    });
    for (const s of runes) kill(s);
    if (dudBack) {
      await this.showDud(layer, mid, dudBack, f, refund);
      return;
    }
    if (!res) return;
    for (const id of f) {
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
    const card = cardSprite(`${res.spell.id}~${f[0]}`, sc);
    card.position.copyFrom(mid);
    layer.addChild(card);
    card.scale.set(0.01, sc);
    sfx('spell');
    buzz(res.spell.grand ? 'grand' : 'spell');
    await new Promise<void>((res2) => gsap.to(card.scale, { x: sc, duration: 0.35, ease: 'back.out(2)', onComplete: res2 }));
    const grand = !!res.spell.grand;
    const head = headText(
      res.isNew ? (grand ? 'Grand Spell discovered!' : 'New spell discovered!') : grand ? 'Grand Spell crafted' : 'Spell crafted',
      res.isNew ? 40 : 36,
      res.isNew ? {} : { fill: 0xe8dcc0 },
    );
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
      this.slots = [null, null, null];
      this.busy = false;
      this.build();
    }, 'green');
    btn.position.set(W / 2, Math.min(H - 50, sub.y + sub.height + 44));
    layer.addChild(btn);
    gsap.from(btn, { alpha: 0, duration: 0.25 });
  }

  /** A 3-rune mix that makes nothing: it fizzles, 2 runes are lost and 1 comes back. */
  private async showDud(layer: Container, mid: { x: number; y: number }, back: string, mix: string[], refund = false): Promise<void> {
    const { W, H } = this.s;
    const puff = new Graphics();
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      puff.circle(Math.cos(a) * 26, Math.sin(a) * 18, 22).fill({ color: 0x6a6258, alpha: 0.35 });
    }
    puff.position.copyFrom(mid);
    layer.addChild(puff);
    gsap.from(puff.scale, { x: 0.2, y: 0.2, duration: 0.4, ease: 'back.out(2)' });
    gsap.to(puff, { alpha: 0, y: mid.y - 30, duration: 1.4, delay: 0.3 });
    const head = headText('Fizzle… a dud', 42, { fill: 0xc8b8a0 });
    head.position.set(W / 2, mid.y - 110);
    layer.addChild(head);
    gsap.from(head, { alpha: 0, y: head.y + 14, duration: 0.3 });
    await wait(0.5);
    // the rune(s) that come back bounce out of the smoke
    const backs = refund ? mix : [back];
    backs.forEach((id, i) => {
      const r = icon(`rune_${id}`, 74);
      r.position.set(mid.x + (i - (backs.length - 1) / 2) * 84, mid.y);
      layer.addChild(r);
      gsap.from(r.scale, { x: 0.1, y: 0.1, duration: 0.45, delay: i * 0.08, ease: 'back.out(3)' });
    });
    const lost = mix.slice();
    lost.splice(lost.indexOf(back), 1);
    const sub = bodyText(
      refund
        ? 'These 3 runes make nothing, but your Elm Wand catches the spark: all 3 runes come back this time. The mix is saved in your spellbook, so you will never try it twice.'
        : `These 3 runes make nothing. The ${lost.map((x) => RUNE_BY_ID[x].name).join(' and ')} rune${lost.length > 1 ? 's are' : ' is'} lost, but your ${RUNE_BY_ID[back].name} rune comes back. The mix is saved in your spellbook, so you will never waste it twice.`,
      17,
      C.text,
      { align: 'center', wordWrap: true, wordWrapWidth: W - 60 },
    );
    sub.anchor.set(0.5, 0);
    sub.position.set(W / 2, mid.y + 60);
    layer.addChild(sub);
    await wait(0.3);
    const btn = new Btn('OK', 200, 50, () => {
      gsap.to(layer, { alpha: 0, duration: 0.2, onComplete: () => kill(layer) });
      this.slots = [null, null, null];
      this.busy = false;
      this.build();
    }, 'dark');
    btn.position.set(W / 2, Math.min(H - 50, sub.y + sub.height + 44));
    layer.addChild(btn);
  }

  private buildPouch(y: number): void {
    const { W } = this.s;
    this.pouchY = y + 40;
    const ids = Object.keys(this.run.mats).filter((m) => (this.run.mats[m] ?? 0) > 0);
    const total = ids.reduce((n, m) => n + this.run.mats[m], 0);
    this.sectionLabel('Pouch', y, total ? `${total} material${total === 1 ? '' : 's'}` : '');
    const n0 = Object.keys(this.run.mats).filter((m) => (this.run.mats[m] ?? 0) > 0).length;
    const two = n0 * 48 > W - 44;
    const p = panel(W - 24, two ? 78 : 60, 10, 0.75);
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
      return r === 'house' ? 99 : r === 'rare' ? 100 : runRunes(this.run).findIndex((x) => x.id === r);
    };
    ids.sort((a, b) => order(a) - order(b));
    const perRow = two ? Math.ceil(ids.length / 2) : ids.length;
    const step = Math.min(52, (W - 44) / perRow);
    ids.forEach((m, i) => {
      const c = new Container();
      const ic = matIcon(m, two ? Math.min(34, step + 2) : 40, this.run.house);
      c.addChild(ic);
      const n = numText(String(this.run.mats[m]), two ? 15 : 17);
      n.position.set(two ? 9 : 13, two ? 8 : 13);
      c.addChild(n);
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      c.position.set(22 + step / 2 + col * step, two ? y + 32 + row * 36 : y + 42);
      c.eventMode = 'static';
      c.cursor = 'pointer';
      c.on('pointertap', (e) => {
        e.stopPropagation();
        const md = MAT_BY_ID[m];
        const rune = md.rune === 'house' ? houseRune(this.run.house) : RUNE_BY_ID[md.rune];
        const use = md.id === MOONSILVER ? 'Used for the Time and Void runes.' : rune ? `Used for the ${rune.name} rune.` : '';
        this.tip.show(md.name, `${md.look}. ${use} You have ${this.run.mats[m]}.`);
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
    // only spells made this run keep their colours; recipes known from past runs show grey
    const made = new Set([...(this.run.made ?? []), ...this.run.deck.map((id) => id.split('@')[0])]);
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
    let firstGrey: string | null = null;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= i; j++) {
        const a = runes[i];
        const b = runes[j];
        const sp = spellFor(a.id, b.id);
        if (!sp) continue;
        const x = gx + j * cell;
        const y = gy + i * cell;
        const isKnown = known.has(sp.id);
        const lit = isKnown && made.has(sp.id);
        if (lit) {
          g.roundRect(x + 2, y + 2, cell - 4, cell - 4, 6).fill({ fill: vGrad([[0, a.color], [1, b.color]]) }).stroke({ width: 2, color: C.ink });
          if (!firstKnown) firstKnown = sp.id;
        } else if (isKnown) {
          g.roundRect(x + 2, y + 2, cell - 4, cell - 4, 6).fill({ fill: vGrad([[0, greyHex(a.color, 0.55)], [1, greyHex(b.color, 0.4)]]) }).stroke({ width: 2, color: C.ink });
          if (!firstGrey) firstGrey = sp.id;
        } else g.roundRect(x + 2, y + 2, cell - 4, cell - 4, 6).fill(0x1a1410).stroke({ width: 1.5, color: 0x3a2e24 });
        const hit = new Container();
        hit.position.set(x, y);
        hit.hitArea = { contains: (px: number, py: number) => px >= 0 && py >= 0 && px < cell && py < cell };
        hit.eventMode = 'static';
        hit.cursor = 'pointer';
        if (isKnown) {
          const t = headText(sp.name.slice(0, 1), cell * 0.55, { fill: lit ? 0xffffff : 0xb8b0a8 });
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
    firstKnown ??= firstGrey;
    const cardY = gy + n * cell + 12;
    const other = [...known].filter((id) => id.startsWith('sp_') && !runes.some((r, i) => runes.slice(i).some((r2) => spellFor(r.id, r2.id)?.id === id))).length;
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

  // ================================================================ Grand Spells tab

  private buildGrand(y0: number): void {
    const { W, H } = this.s;
    const reach = new Set(reachableGrands(this.run).map((g) => g.id));
    // this run's reachable spells first, and within each group the ones you know most about
    const rank = (id: string): number => (reach.has(id) ? 0 : 4) + (knowsRecipe(id) ? 0 : clueFor(id) ? 1 : 2);
    // the runes a row shows: all 3 when the recipe is known, the first one from a hint clue
    const shownRunes = (g: (typeof GRAND_SPELLS)[number]): string[] =>
      knowsRecipe(g.id) ? g.runes! : clueFor(g.id) === 'hint' ? [g.runes![0]] : [];
    // rune filter: a spell must show every picked rune (unknown runes never match, so nothing leaks)
    const pick = this.grandRunes;
    const list = [...GRAND_SPELLS]
      .filter((g) => pick.size === 0 || [...pick].every((r) => shownRunes(g).includes(r)))
      .sort((a, b) => rank(a.id) - rank(b.id));
    const duds = book().duds.length;
    this.sectionLabel('Grand Spells', y0, `${reach.size} reachable this run · ${duds} known dud${duds === 1 ? '' : 's'}`);
    const fy = this.grandFilter(y0 + 20);
    // Fixed-height rows in a scroll box: squeezing every row onto one screen broke once
    // there were 60 (rows ~10px tall, overlapping, text flipped by a negative scale).
    const rowH = GRAND_ROW_H;
    const ly = fy;
    const sb = new ScrollBox(W - 32, H - ly - 12);
    sb.position.set(16, ly);
    this.body.addChild(sb);
    // each row is built the first time it scrolls near view (120 rows with text and art)
    const makeRow = (g: (typeof list)[number]): Container => {
      const row = new Container();
      const found = knowsRecipe(g.id);
      const crafted = isDiscovered(g.id);
      const clue = clueFor(g.id);
      const ok = reach.has(g.id);
      const boxW = W - 32;
      const boxH = rowH - 6;
      // a known spell shows its painting behind the row, darkened so the text and runes read
      const art = found ? grandArt(g.id) : null;
      const box = new Graphics();
      if (art) {
        // cover-crop, centred, clipped to the row's rounded box (loads when scrolled into view)
        const pic = artSprite(art);
        const k = Math.max(boxW / pic.texture.width, boxH / pic.texture.height);
        pic.scale.set(k);
        pic.position.set((boxW - pic.texture.width * k) / 2, (boxH - pic.texture.height * k) / 2);
        const clip = new Graphics().roundRect(0, 0, boxW, boxH, 10).fill(0xffffff);
        pic.mask = clip;
        row.addChild(pic, clip);
        box.roundRect(0, 0, boxW, boxH, 10).fill({ fill: GRAND_SHADE });
      } else {
        box
          .roundRect(0, 0, boxW, boxH, 10)
          .fill({ fill: vGrad(found ? [[0, '#3a2a10'], [1, '#1a1006']] : clue ? [[0, '#2a1e3a'], [1, '#120c1a']] : [[0, '#1a1410'], [1, '#0e0a08']]) });
      }
      box.roundRect(0, 0, boxW, boxH, 10).stroke({ width: 1.5, color: found ? C.gold : clue ? 0xb89aff : 0x3a2e24 });
      row.addChild(box);
      // three rune spots: shown when known
      const shown = shownRunes(g);
      for (let k = 0; k < 3; k++) {
        const cx = 24 + k * 30;
        const cy = (rowH - 6) / 2;
        if (shown[k]) {
          const ic = icon(`rune_${shown[k]}`, 28);
          ic.position.set(cx, cy);
          row.addChild(ic);
        } else {
          row.addChild(new Graphics().circle(cx, cy, 12).fill(0x0e0a08).stroke({ width: 1.5, color: 0x4a3e32 }));
          const q = headText('?', 16, { fill: 0x5a4a3a });
          q.position.set(cx, cy + 1);
          row.addChild(q);
        }
      }
      const tw = W - 32 - 128;
      const name = headText(found ? g.name : clue ? 'Unknown Grand Spell' : '???', 20, found ? {} : { fill: clue ? 0xe0d0ff : 0x6a5a4a });
      name.anchor.set(0, 0);
      name.position.set(118, 6);
      if (name.width > tw) name.scale.set(tw / name.width);
      row.addChild(name);
      const line = crafted
        ? cardText(g)
        : found
          ? `Recipe known. ${cardText(g)}`
          : clue
            ? clueText(g.id)
            : ok
              ? 'Guess its 3 runes, buy the recipe in the Store, or find clues in events.'
              : "Needs another house's rune.";
      const t = richBody(line, 14, found ? C.text : C.textDim, { wordWrapWidth: tw });
      t.position.set(118, 30);
      const room = rowH - 6 - 30 - 4;
      if (t.height > room) t.scale.set(room / t.height);
      row.addChild(t);
      if (!ok && !found) row.alpha = 0.55;
      row.eventMode = 'static';
      row.cursor = 'pointer';
      row.on('pointertap', (e) => {
        e.stopPropagation();
        if (sb.dragged()) return;
        if (found) this.tip.show(g.name, `${g.runes!.map((r) => RUNE_BY_ID[r].name).join(' + ')}. Cost ${g.cost}. ${cardText(g)}`);
        else if (clue) this.tip.show(`Clue (${clue})`, `${clueText(g.id)}. Combine the right 3 runes to craft it.`);
        else this.tip.show('Undiscovered Grand Spell', 'Combine the right 3 runes to craft it. The Store on the title screen sells recipes as a shortcut. Events give clues: a hint names 1 rune, a riddle names all 3 traits, a recipe gives the full answer.');
      });
      return row;
    };
    list.forEach((g, i) => sb.addLazy(0, i * rowH, rowH - 6, () => makeRow(g)));
    sb.setContentHeight(list.length * rowH - 6);
    sb.scrollTo(this.grandScroll);
    const keep = (): void => {
      this.grandScroll = sb.scroll;
    };
    sb.on('pointerup', keep).on('pointerupoutside', keep).on('wheel', keep);
  }

  private grandScroll = 0;
  /** Runes picked in the Grand tab's filter (a spell must have all of them). */
  private grandRunes = new Set<string>();

  /** Two rows of rune icons above the Grand list; tap to filter by rune. Returns the y below it. */
  private grandFilter(y: number): number {
    const { W } = this.s;
    const perRow = Math.ceil(RUNES.length / 2);
    const pitch = Math.min(46, (W - 32) / perRow);
    const size = Math.min(34, pitch - 8);
    const rowGap = size + 8;
    const x0 = W / 2 - (pitch * (perRow - 1)) / 2;
    RUNES.forEach((r, i) => {
      const on = this.grandRunes.has(r.id);
      const c = new Container();
      c.position.set(x0 + (i % perRow) * pitch, y + size / 2 + 4 + Math.floor(i / perRow) * rowGap);
      if (on) c.addChild(new Graphics().circle(0, 0, size / 2 + 3).fill({ color: C.gold, alpha: 0.25 }).stroke({ width: 2.5, color: C.goldLight }));
      const ic = icon(`rune_${r.id}`, size);
      ic.alpha = on || this.grandRunes.size === 0 ? 1 : 0.4;
      c.addChild(ic);
      c.eventMode = 'static';
      c.cursor = 'pointer';
      c.hitArea = { contains: (px: number, py: number) => Math.abs(px) < pitch / 2 && Math.abs(py) < rowGap / 2 };
      c.on('pointertap', (e) => {
        e.stopPropagation();
        if (on) this.grandRunes.delete(r.id);
        else this.grandRunes.add(r.id);
        this.grandScroll = 0;
        sfx('tap');
        this.build();
      });
      this.body.addChild(c);
    });
    return y + rowGap * 2 + 4;
  }

  private showRecipe(id: string, y: number): void {
    this.picked = id;
    for (const ch of this.recipeArea.removeChildren()) kill(ch as Container);
    const { W, H } = this.s;
    const def = cardDef(id);
    const avail = H - y - 16;
    const sc = Math.min(avail / CARD_H, 0.36);
    const v = cardSprite(id, sc);
    v.position.set(W * 0.3, y + (CARD_H * sc) / 2);
    v.eventMode = 'static';
    v.cursor = 'pointer';
    v.on('pointertap', (e) => {
      e.stopPropagation();
      inspectCard(this.s, id);
    });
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

/** Blends two '#rrggbb' colours: t = 0 gives a, t = 1 gives b. */
function mixHex(a: string, b: string, t: number): string {
  const x = hex(a);
  const y = hex(b);
  const ch = (sh: number): number => Math.round(((x >> sh) & 255) * (1 - t) + ((y >> sh) & 255) * t);
  return '#' + ((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0');
}

/** A colour turned grey (by luminance) and darkened, for spells not made this run. */
function greyHex(c: string, light: number): string {
  const x = hex(c);
  const l = Math.round((0.299 * ((x >> 16) & 255) + 0.587 * ((x >> 8) & 255) + 0.114 * (x & 255)) * light);
  return '#' + ((l << 16) | (l << 8) | l).toString(16).padStart(6, '0');
}
