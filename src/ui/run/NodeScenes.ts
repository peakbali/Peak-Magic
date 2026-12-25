// Screens for the non-map nodes: rewards after a fight, rest site, shop,
// events, the end of each year, and the end of the run (graduated or defeated).

import { Container, Graphics, Sprite, type Text } from 'pixi.js';
import { richBody } from '../richText';
import gsap from 'gsap';
import { ENEMIES, FAMILIAR_BY_ID, HOUSES, ORIGINS, RELIC_BY_ID, cardDef } from '../../game/data';
import { familiarBadge, ownedDot } from '../familiarArt';
import { MAT_BY_ID, RUNE_BY_ID, THREAD, canCraftAnything, houseRune, isBorrowed, runRunes, runeCost } from '../../game/craft';
import { MODE_NAME, TIERS, TIER_ORDER, addRunBonusCoin, dailyState, familiarKnown, meta } from '../../game/meta';
import { liveStreak } from '../../game/daily';
import { ads, adsEnabled } from '../../ads';
import {
  ACTS, BONUSES, FINAL_ACT, RELIC_RUNES, actDef, actOf, bonusChoices, buy, buyRemove, canCraftRelic, craftRelic, enemyName, floorsClimbed,
  heldRuneKinds, pickBonus, pickBossRelic, pickCraftedRelic, removePrice, rest, restHealAmount, rowsOf, takeRelic, tierOf, type BonusId, type RunState,
  type ShopItem, beltFull, potionsOf, takeOfferedPotion, uncollected,
} from '../../game/run';
import { formatPlayTime } from '../../game/clock';
import { PORTAL, corruptedName } from '../../game/portalMath';
import { POTION_BY_ID } from '../../game/potions';
import { potionColor, potionIcon } from '../potionArt';
import { C, bodyText, headText, hex, numText } from '../theme';
import { Btn, Ctx, RT, RunBar, relicTex, RunScreen, SCREEN_BG, TopTip, bgTexture, divider, kill, panel, runBg, vGrad } from './kit';
import { pickFromDeck, showDeck } from './overlays';
import { ScrollBox } from './widgets';
import { confirmBox } from '../confirm';
import { icon, matIcon, openSpellbook } from './Spellbook';
import { hasEvolutions, showEvolutions } from './EvolveOverlay';
import { sfx } from '../../audio/audio';
import { familiarShort } from '../../game/familiarText';

/** Display name of a material (House Thread in your house's name). */
function matName(id: string): string {
  return MAT_BY_ID[id]?.name ?? id;
}

/** What a material is for, in a few words. */
function matUse(id: string, run: RunState): string {
  const m = MAT_BY_ID[id];
  if (!m) return '';
  if (id === THREAD) return `For your ${houseRune(run.house)?.name ?? 'house'} rune`;
  if (id === 'moonsilver') return 'For the Time and Void runes';
  return `For the ${RUNE_BY_ID[m.rune]?.name ?? m.rune} rune`;
}

/**
 * A row of material icons with names, popping in one by one. Used on the
 * spoils screen and after an event.
 */
export function matStrip(mats: string[], run: RunState, w: number, delay = 0.2): Container {
  const c = new Container();
  // same materials grouped: "Ember Coal x2"
  const groups: [string, number][] = [];
  for (const m of mats) {
    const g = groups.find(([id]) => id === m);
    if (g) g[1]++;
    else groups.push([m, 1]);
  }
  const step = Math.min(92, w / Math.max(1, groups.length));
  groups.forEach(([m, n], i) => {
    const it = new Container();
    const halo = new Graphics();
    const col = hex(RUNE_BY_ID[MAT_BY_ID[m]?.rune]?.color ?? '#e0b25a');
    for (let k = 4; k >= 1; k--) halo.circle(0, 0, 16 + k * 5).fill({ color: col, alpha: 0.07 });
    it.addChild(halo);
    it.addChild(matIcon(m, 52, run.house));
    if (n > 1) {
      const t = numText(`×${n}`, 20);
      t.position.set(22, 20);
      it.addChild(t);
    }
    const name = bodyText(matName(m), 14, C.text, { align: 'center', wordWrap: true, wordWrapWidth: step - 6, fontWeight: '600' });
    name.anchor.set(0.5, 0);
    name.y = 32;
    it.addChild(name);
    it.position.set(w / 2 + (i - (groups.length - 1) / 2) * step, 30);
    c.addChild(it);
    gsap.from(it, { alpha: 0, y: it.y - 24, duration: 0.35, delay: delay + i * 0.12, ease: 'back.out(2)' });
  });
  return c;
}

/** Common frame for node screens: background, run bar, heading. */
export class NodeScreen extends RunScreen {
  protected run: RunState;
  protected bar: RunBar;
  protected tip: TopTip;
  protected save: () => void;
  constructor(ctx: Ctx, run: RunState, save: () => void, bg: string[], dim: number) {
    super(ctx);
    this.run = run;
    this.save = save;
    this.paintBg(bgTexture(runBg(bg, run)), dim);
    this.vignette(170, 200);
    this.tip = new TopTip(this.W);
    this.bar = new RunBar(this.W, run, () => showDeck(this, run, () => this.changed()), (t, x, c) => this.tip.show(t, x, c), undefined, () => this.openBook());
    this.bar.y = this.top;
    this.content.addChild(this.bar);
    this.tip.y = this.top + 52 + RunBar.relicRow(run);
    this.overlay.addChild(this.tip);
    this.on('pointertap', () => this.tip.hide());
  }
  protected changed(): void {
    this.save();
    this.bar.refresh();
  }
  /**
   * Takes the potion this screen offers (reward, event, end of year). With a
   * full belt it first asks which potion to swap out. Resolves true once taken.
   */
  async takePotion(): Promise<boolean> {
    const s = this.run.screen;
    if ((s.kind !== 'reward' && s.kind !== 'event' && s.kind !== 'actEnd') || !s.potion || s.potionTaken) return false;
    const id = s.potion;
    let ok = takeOfferedPotion(this.run);
    if (!ok) {
      const slot = await askPotionSwap(this, this.run, id);
      if (slot === null) {
        this.leftPotion = true;
        return false;
      }
      ok = takeOfferedPotion(this.run, slot);
    }
    if (!ok) return false;
    this.changed();
    sfx('uncork');
    this.toast(`${POTION_BY_ID[id].name} on your belt`);
    return true;
  }
  /** The potion the player chose to leave when asked to swap: no second question about it. */
  private leftPotion = false;
  /** Leaves the screen, asking first when a relic or potion is still uncollected (Khen 2026-12-25). */
  protected leaveRewards(onDone: () => void): void {
    const left = uncollected(this.run.screen).filter((r) => r.kind !== 'potion' || !this.leftPotion);
    if (!left.length) return onDone();
    const names = left.map((r) => (r.kind === 'relic' ? RELIC_BY_ID[r.id] : POTION_BY_ID[r.id]).name);
    confirmBox(this.overlay, this, {
      title: left.length > 1 ? 'Leave them behind?' : 'Leave it behind?',
      body: `Not collected: ${names.join(' and ')}`,
      yes: left.length > 1 ? 'Leave them' : 'Leave it',
      no: 'Go back',
      warn: true,
      label: 'leaveRewardsYes',
      onYes: onDone,
    });
  }
  protected openBook(): void {
    this.tip.hide();
    openSpellbook(this, this.run, () => this.changed());
  }
  /** Big gold heading with a subtitle; returns the y below it. */
  protected heading(title: string, sub: string, y = this.top + 92 + RunBar.relicRow(this.run)): number {
    const t = headText(title, 46);
    t.position.set(this.W / 2, y);
    if (t.width > this.W - 40) t.scale.set((this.W - 40) / t.width);
    this.content.addChild(t);
    gsap.from(t, { alpha: 0, y: y - 12, duration: 0.35 });
    // a dark halo keeps the line readable over bright spots in the painted backgrounds
    const s = bodyText(sub, 17, C.textDim, {
      align: 'center',
      wordWrap: true,
      wordWrapWidth: this.W - 50,
      stroke: { color: 0x0c0705, width: 3, join: 'round' },
      dropShadow: { color: 0x000000, alpha: 0.9, blur: 5, distance: 0, angle: 0 },
    });
    s.anchor.set(0.5, 0);
    s.position.set(this.W / 2, y + 28);
    this.content.addChild(s);
    const d = divider(this.W - 90);
    d.position.set(this.W / 2, s.y + s.height + 12);
    this.content.addChild(d);
    return d.y + 16;
  }
}

/** A wide tappable row: icon, title, description and a state on the right. */
class Row extends Container {
  private g = new Graphics();
  private state: ReturnType<typeof headText>;
  done = false;
  constructor(w: number, icon: Sprite | Container, title: string, desc: string, onTap: () => void) {
    super();
    this.addChild(panel(w, 70, 10, 0.92));
    this.addChild(this.g);
    icon.position.set(38, 35);
    this.addChild(icon);
    const t = headText(title, 24);
    t.anchor.set(0, 0.5);
    t.position.set(72, 22);
    this.addChild(t);
    const d = richBody(desc, 15, C.textDim, { wordWrapWidth: w - 150 });
    d.position.set(72, 36);
    this.addChild(d);
    this.state = headText('Take', 20);
    this.state.position.set(w - 40, 35);
    this.addChild(this.state);
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointertap', (e) => {
      e.stopPropagation();
      if (!this.done) onTap();
    });
  }
  setState(text: string, done: boolean): void {
    this.state.text = text.toUpperCase();
    this.done = done;
    this.alpha = done ? 0.6 : 1;
    this.cursor = done ? 'default' : 'pointer';
  }
}

/**
 * Belt full: which potion goes for the new one? Resolves the slot to swap
 * out, or null to leave the new potion behind.
 */
export async function askPotionSwap(screen: RunScreen, run: RunState, id: string): Promise<number | null> {
  const belt = potionsOf(run);
  const d = POTION_BY_ID[id];
  const pick = await screen.modal(
    'Potion belt full',
    // the name is on the last button: in the text a name like "Phoenix" would turn into its status icon
    `New: ${d.short ?? d.text}\nSwap one of yours for it?`,
    [...belt.map((b) => ({ label: `Swap out ${POTION_BY_ID[b]?.name ?? b}` })), { label: `Leave the ${d.name}` }],
  );
  return pick >= 0 && pick < belt.length ? pick : null;
}

/** A reward row for an offered potion. */
function potionRow(screen: NodeScreen, w: number, id: string, taken: boolean, after?: () => void): Row {
  const d = POTION_BY_ID[id];
  const row: Row = new Row(w, potionIcon(id, 50), d.name, d.short ?? d.text, () => {
    void screen.takePotion().then((ok) => {
      if (!ok) return;
      row.setState('✓', true);
      after?.();
    });
  });
  if (taken) row.setState('✓', true);
  return row;
}

export function relicSprite(id: string, size: number): Sprite {
  const s = new Sprite(relicTex(id));
  s.anchor.set(0.5);
  s.width = s.height = size;
  return s;
}

function iconSprite(name: string, size: number): Sprite {
  const s = new Sprite(RT(name));
  s.anchor.set(0.5);
  s.width = s.height = size;
  return s;
}


// ------------------------------------------------------------------ rewards

export class RewardScene extends NodeScreen {
  constructor(ctx: Ctx, run: RunState, save: () => void, onDone: () => void) {
    const s = run.screen;
    const node = s.kind === 'reward' ? run.map[s.node] : undefined;
    super(ctx, run, save, node?.kind === 'boss' ? SCREEN_BG.rewardBoss : SCREEN_BG.reward, 0.55);
    if (s.kind !== 'reward') return;
    gsap.delayedCall(0.45, () => sfx('coin'));
    // Daily Challenge: foes drop no materials (Khen 2026-12-18), so no materials panel
    const noMats = !!run.daily;
    const y = this.heading('Spoils', noMats ? `${enemyName(node?.enemy)} is beaten.` : `${enemyName(node?.enemy)} is beaten. Monsters drop materials: craft them into runes and spells.`);
    const w = this.W - 32;
    // materials panel
    const mp = new Container();
    const ph = 150;
    mp.addChild(panel(w, ph, 12, 0.92));
    const mt = headText(`${s.mats.length} materials`, 26);
    mt.position.set(w / 2, 24);
    mp.addChild(mt);
    const strip = matStrip(s.mats, run, w - 20);
    strip.position.set(10, 46);
    mp.addChild(strip);
    const rows: Container[] = noMats ? [] : [mp];
    // set below when the rows have to scroll: a drag must not take the relic
    let sb: ScrollBox | null = null;
    const gold = new Row(w, iconSprite('hud_coin', 40), `${s.gold} gold`, 'Added to your purse.', () => {});
    gold.setState('✓', true);
    gold.alpha = 1;
    rows.push(gold);
    if (s.relic) {
      const r = RELIC_BY_ID[s.relic];
      const row = new Row(w, relicSprite(s.relic, 42), r.name, r.text, () => {
        if (sb?.dragged()) return;
        takeRelic(run, s.relic!);
        row.setState('✓', true);
        this.changed();
        sfx('relic');
        this.toast(`${r.name} found!`);
      });
      if (s.relicTaken) row.setState('✓', true);
      rows.push(row);
    }
    if (s.potion && POTION_BY_ID[s.potion]) rows.push(potionRow(this, w, s.potion, !!s.potionTaken));
    const crafty = canCraftAnything(run);
    // the rows sit between the heading and the buttons. On a short screen the
    // two buttons go side by side and the rows close up; if they still don't
    // fit, they scroll. Nothing ever sits under a button.
    const rowsH = (gap: number): number => rows.reduce((n, r) => n + (r === mp ? ph : 70) + gap, 0);
    const stackedTop = this.H - (crafty ? 128 + 30 : 60 + 30) - 8;
    const sideBySide = crafty && rowsH(12) > stackedTop - (y + 6);
    const btnTop = sideBySide ? this.H - 60 - 30 - 8 : stackedTop;
    const gap = rowsH(12) > btnTop - (y + 6) ? 6 : 12;
    const block = new Container();
    let ry = 0;
    rows.forEach((r, i) => {
      r.position.set(16, ry);
      ry += (r === mp ? ph : 70) + gap;
      block.addChild(r);
      gsap.from(r, { alpha: 0, x: r.x + 30, duration: 0.3, delay: 0.1 + i * 0.1 });
    });
    sb = fitAbove(this, block, ry, y + 6, btnTop);
    const half = (this.W - 40) / 2;
    if (crafty) {
      const craft = sideBySide
        ? new Btn('Spellbook', half, 56, () => this.openBook(), 'gold', 'Craft now')
        : new Btn('Open spellbook', 260, 54, () => this.openBook(), 'gold', 'You can craft something now');
      craft.position.set(sideBySide ? 16 + half / 2 : this.W / 2, sideBySide ? this.H - 60 : this.H - 128);
      this.content.addChild(craft);
      gsap.to(craft.scale, { x: 1.04, y: 1.04, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    }
    const go = new Btn('Continue', sideBySide ? half : 240, 56, () => this.leaveRewards(onDone), 'green');
    go.position.set(sideBySide ? this.W - 16 - half / 2 : this.W / 2, this.H - 60);
    this.content.addChild(go);
    // spells that evolved in this fight glow up on top of the spoils
    if (hasEvolutions(run)) gsap.delayedCall(0.7, () => void showEvolutions(this, run, () => this.changed()));
  }
}

// ------------------------------------------------------------------ rest

export class RestScene extends NodeScreen {
  private onDone: () => void;
  private picked = new Set<string>();
  private firstBuild = true;
  private sb: ScrollBox | null = null;
  private scroll = 0;
  /** True when the tap that just ended was really a scroll. */
  private dragged(): boolean {
    return !!this.sb?.dragged();
  }
  constructor(ctx: Ctx, run: RunState, save: () => void, onDone: () => void) {
    super(ctx, run, save, SCREEN_BG.rest, 0.3);
    this.onDone = onDone;
    // warm firelight from below
    const glow = new Graphics().rect(-this.ext - 2, this.H * 0.45, this.W + this.ext * 2 + 4, this.H * 0.55).fill({ fill: vGrad([[0, '#ff7a2000'], [1, '#ff7a2030']]) });
    this.bg.addChild(glow);
    const kinds = heldRuneKinds(run);
    if (kinds.length === RELIC_RUNES) kinds.forEach((k) => this.picked.add(k));
    this.build();
  }

  private build(): void {
    for (const ch of this.content.removeChildren()) if (ch !== this.bar) kill(ch as Container);
    this.content.addChild(this.bar);
    const run = this.run;
    const s = run.screen;
    if (s.kind !== 'rest') return;
    const first = this.firstBuild;
    this.firstBuild = false;
    const top = this.heading('Common room', 'Rest by the fire, or craft a relic from 6 different runes. Pick one.');
    const w = this.W - 32;
    // Continue sits inside the scroll, below the craft panel, so it never covers it
    const sb = new ScrollBox(this.W - 16, this.H - 8 - top);
    sb.position.set(8, top);
    this.content.addChild(sb);
    this.sb = sb;
    const body = new Container();
    body.x = -8;
    sb.inner.addChild(body);
    const y = 0;
    const heal = restHealAmount(run);
    const restBtn = new Btn('Rest', w, 74, () => {
      if (sb.dragged()) return;
      const got = rest(run);
      this.changed();
      sfx('heal');
      this.toast(`+${got} HP`, 0x8af08a);
      this.build();
    }, 'gold', `Heal ${heal} HP (${run.hp} → ${Math.min(run.maxHp, run.hp + heal)} of ${run.maxHp})`);
    restBtn.position.set(this.W / 2, y + 44);
    if (s.healed) restBtn.setSub(`Rested`);
    else if (s.offers) restBtn.setSub('You chose to craft a relic');
    else if (run.hp >= run.maxHp) restBtn.setSub('Already at full HP');
    restBtn.setEnabled(!s.healed && !s.offers && run.hp < run.maxHp);
    body.addChild(restBtn);
    const or = bodyText('or', 18, C.textDim);
    or.anchor.set(0.5);
    or.position.set(this.W / 2, y + 100);
    body.addChild(or);
    const box = s.offers ? this.offersPanel(w) : this.craftPanel(w);
    box.position.set(16, y + 118);
    body.addChild(box);
    const go = new Btn('Continue', 240, 56, () => {
      if (sb.dragged()) return;
      this.onDone();
    }, 'green');
    go.position.set(this.W / 2, box.y + box.height + 48);
    body.addChild(go);
    sb.setContentHeight(go.y + 44);
    sb.scrollTo(this.scroll);
    const keep = (): void => {
      this.scroll = sb.scroll;
    };
    sb.on('pointerup', keep).on('pointerupoutside', keep).on('wheel', keep);
    if (first) gsap.from(box, { alpha: 0, y: box.y + 20, duration: 0.3 });
  }

  /** Pick 6 different runes, then craft. */
  private craftPanel(w: number): Container {
    const run = this.run;
    const s = run.screen;
    const c = new Container();
    const kinds = runRunes(run).map((r) => r.id).filter((id) => (run.runes[id] ?? 0) > 0);
    const blocked = s.kind === 'rest' && !!s.healed;
    const all = runRunes(run);
    const perRow = 5;
    const rowsN = Math.ceil(all.length / perRow);
    const step = Math.min(60, (w - 20) / perRow);
    const h = 150 + rowsN * step + 40;
    c.addChild(panel(w, h, 12, 0.92));
    const t = headText('Craft a relic', 28);
    t.position.set(w / 2, 26);
    c.addChild(t);
    const sub = bodyText(
      blocked
        ? 'You rested instead this time.'
        : kinds.length < RELIC_RUNES
          ? `Needs 6 different runes. You hold ${kinds.length}. Craft runes in your spellbook, then come back.`
          : `Pick 6 different runes (${this.picked.size} of 6). You choose 1 of 3 relics linked to them.`,
      15,
      C.textDim,
      { align: 'center', wordWrap: true, wordWrapWidth: w - 30 },
    );
    sub.anchor.set(0.5, 0);
    sub.position.set(w / 2, 46);
    c.addChild(sub);
    // every rune of this run, lit if you hold it
    all.forEach((r, i) => {
      const held = kinds.includes(r.id);
      const on = this.picked.has(r.id);
      const it = new Container();
      if (on) it.addChild(new Graphics().circle(0, 0, step / 2 - 2).fill({ color: hex(r.color), alpha: 0.35 }).stroke({ width: 2.5, color: hex(r.color) }));
      const ic = icon(`rune_${r.id}`, step - 10);
      if (!held) ic.alpha = 0.25;
      it.addChild(ic);
      const row = Math.floor(i / perRow);
      const inRow = Math.min(perRow, all.length - row * perRow);
      it.position.set(w / 2 + (i % perRow - (inRow - 1) / 2) * step, 100 + step / 2 + row * step);
      if (held && !blocked) {
        it.eventMode = 'static';
        it.cursor = 'pointer';
        it.on('pointertap', (e) => {
          e.stopPropagation();
          if (this.dragged()) return;
          if (on) this.picked.delete(r.id);
          else if (this.picked.size < RELIC_RUNES) this.picked.add(r.id);
          this.build();
        });
      }
      c.addChild(it);
    });
    const ok = !blocked && this.picked.size === RELIC_RUNES && canCraftRelic(run);
    const btn = new Btn('Craft relic', 220, 50, () => {
      if (this.dragged()) return;
      const offers = craftRelic(run, [...this.picked]);
      if (!offers) return;
      this.changed();
      this.build();
    }, 'gold', ok ? 'Uses the 6 runes' : undefined);
    btn.position.set(w / 2, h - 44);
    btn.setEnabled(ok);
    c.addChild(btn);
    if (blocked) c.alpha = 0.6;
    return c;
  }

  /** The 3 relics on offer, or the one you took. */
  private offersPanel(w: number): Container {
    const run = this.run;
    const s = run.screen;
    const c = new Container();
    if (s.kind !== 'rest' || !s.offers) return c;
    const t = headText(s.crafted ? 'Relic crafted' : 'Choose a relic', 28);
    t.position.set(w / 2, 14);
    c.addChild(t);
    let y = 36;
    if (!s.offers.length) {
      const n = bodyText('No relic fits those runes. Your runes are gone, sorry.', 16, C.textDim);
      n.position.set(0, y);
      c.addChild(n);
    }
    s.offers.forEach((id, i) => {
      const d = RELIC_BY_ID[id];
      const tags = new Container();
      tags.addChild(relicSprite(id, 42));
      (d.runes ?? []).forEach((r, k) => {
        const ic = icon(`rune_${r}`, 20);
        ic.position.set(-14 + k * 18, 22);
        tags.addChild(ic);
      });
      const row = new Row(w, tags, d.name, d.text, () => {
        if (this.dragged()) return;
        if (!pickCraftedRelic(run, id)) return;
        this.changed();
        sfx('relic');
        this.toast(`${d.name} crafted!`);
        this.build();
      });
      if (s.crafted) row.setState(s.crafted === id ? '✓' : '', true);
      if (s.crafted && s.crafted !== id) row.alpha = 0.35;
      row.position.set(0, y);
      c.addChild(row);
      gsap.from(row, { alpha: 0, x: 30, duration: 0.3, delay: 0.08 * i });
      y += 80;
    });
    return c;
  }
}

// ------------------------------------------------------------------ shop

export class ShopScene extends NodeScreen {
  private onDone: () => void;
  /** Kept across rebuilds (after a purchase) so the list does not jump back to the top. */
  private scrolled = 0;
  constructor(ctx: Ctx, run: RunState, save: () => void, onDone: () => void) {
    super(ctx, run, save, SCREEN_BG.shop, 0.35);
    this.onDone = onDone;
    this.build();
  }
  private build(): void {
    for (const ch of this.content.removeChildren()) if (ch !== this.bar) kill(ch as Container);
    this.content.addChild(this.bar);
    const run = this.run;
    const s = run.screen;
    if (s.kind !== 'shop') return;
    const y = this.heading('Supply cupboard', 'Materials for your runes, potions for your belt and a familiar or two. Tap an item to buy it.', this.top + 88 + RunBar.relicRow(this.run));
    const cols = 3;
    const gap = 10;
    const cw = (this.W - 32 - gap * (cols - 1)) / cols;
    const ch = 138;
    // the stock and the Remove button scroll in a box that ends above Leave shop,
    // so nothing ever hides behind it
    const boxTop = y - 6;
    const box = new ScrollBox(this.W, this.H - 96 - boxTop);
    box.position.set(0, boxTop);
    this.content.addChild(box);
    const inner = box.inner;
    s.stock.forEach((item, i) => {
      const c = new Container();
      const afford = run.gold >= item.price;
      c.addChild(panel(cw, ch, 10, 0.92));
      const isRune = item.kind === 'rune';
      const isPotion = item.kind === 'potion';
      const fam = item.kind === 'familiar' ? FAMILIAR_BY_ID[item.id] : undefined;
      const col = fam ? hex(fam.color) : isPotion ? potionColor(item.id) : hex(isRune ? RUNE_BY_ID[item.id].color : RUNE_BY_ID[MAT_BY_ID[item.id]?.rune]?.color ?? '#e0b25a');
      const halo = new Graphics();
      for (let k = 4; k >= 1; k--) halo.circle(cw / 2, 46, 18 + k * 5).fill({ color: col, alpha: 0.07 });
      c.addChild(halo);
      const ic = fam ? familiarBadge(fam.id, 62) : isPotion ? potionIcon(item.id, 64) : isRune ? icon(`rune_${item.id}`, 62) : matIcon(item.id, 58, run.house);
      ic.position.set(cw / 2, 46);
      c.addChild(ic);
      if (fam) {
        // gold: already in your Bestiary, grey: a new one
        const dot = ownedDot(familiarKnown(fam.id));
        dot.position.set(cw - 11, 11);
        c.addChild(dot);
      }
      const name = bodyText(fam ? fam.name : isPotion ? POTION_BY_ID[item.id].name : isRune ? `${RUNE_BY_ID[item.id].name} rune` : matName(item.id), 16, C.text, { fontWeight: '600', align: 'center', wordWrap: true, wordWrapWidth: cw - 10 });
      name.anchor.set(0.5, 0);
      name.position.set(cw / 2, 82);
      c.addChild(name);
      const tag = new Container();
      const tg = new Graphics().roundRect(-34, -12, 68, 24, 12).fill(0x140e0b).stroke({ width: 1.5, color: afford ? C.gold : 0x6a5a4a });
      const coin = iconSprite('hud_coin', 18);
      coin.x = -18;
      const pt = numText(item.price, 18, afford ? 0xffe08a : 0xb07a6a);
      pt.x = 8;
      tag.addChild(tg, coin, pt);
      tag.position.set(cw / 2, ch - 16);
      c.addChild(tag);
      if (item.sold) {
        for (const ch2 of c.children.slice(1)) ch2.alpha = 0.25;
        tag.visible = false;
        const sold = headText('Sold', 30, { fill: 0xd0c0a0 });
        sold.position.set(cw / 2, ch / 2);
        sold.rotation = -0.2;
        c.addChild(sold);
      } else {
        c.eventMode = 'static';
        c.cursor = 'pointer';
        c.on('pointertap', (e) => {
          e.stopPropagation();
          if (box.dragged()) return;
          this.scrolled = box.scroll;
          void this.offer(i, item);
        });
      }
      c.position.set(16 + (i % cols) * (cw + gap), 6 + Math.floor(i / cols) * (ch + gap));
      inner.addChild(c);
      gsap.from(c, { alpha: 0, y: c.y + 16, duration: 0.3, delay: i * 0.05 });
    });
    const rowsH = Math.ceil(s.stock.length / cols) * (ch + gap);
    const by = 6 + rowsH + 38;
    const rp = removePrice(run);
    const rem = new Btn('Remove a card', 260, 64, async () => {
      if (box.dragged()) return;
      this.scrolled = box.scroll;
      const i = await pickFromDeck(this, run, 'remove', 'Remove a card');
      if (i === null) return;
      const name = cardDef(run.deck[i]).name;
      if (buyRemove(run, i)) {
        this.changed();
        this.toast(`${name} removed`);
        this.build();
      }
    }, 'dark', `Thin your deck · ${rp} gold`);
    rem.position.set(this.W / 2, by);
    rem.setEnabled(run.gold >= rp && run.deck.length > 1);
    inner.addChild(rem);
    box.setContentHeight(by + 40);
    box.scrollTo(this.scrolled);
    const go = new Btn('Leave shop', 240, 56, this.onDone, 'green');
    go.position.set(this.W / 2, this.H - 60);
    this.content.addChild(go);
  }
  private async offer(i: number, item: ShopItem): Promise<void> {
    const run = this.run;
    const isRune = item.kind === 'rune';
    const isPotion = item.kind === 'potion';
    const fam = item.kind === 'familiar' ? FAMILIAR_BY_ID[item.id] : undefined;
    const old = fam && run.familiar && run.familiar !== fam.id ? FAMILIAR_BY_ID[run.familiar] : undefined;
    const name = fam ? `${fam.name} (familiar)` : isPotion ? POTION_BY_ID[item.id].name : isRune ? `${RUNE_BY_ID[item.id].name} rune` : matName(item.id);
    const what = fam
      ? `${familiarShort(fam.text)} A familiar acts at the start of your turn, costs no mana and can't be hit. You keep one at a time.${old ? ` Your ${old.name} will leave.` : ''}`
      : isPotion
      ? `${POTION_BY_ID[item.id].text} A potion: free to use in battle, one use, this run only.`
      : isRune && isBorrowed(run, item.id)
        ? `${HOUSES[RUNE_BY_ID[item.id].house ?? '']?.name ?? 'Another house'}'s rune, ${RUNE_BY_ID[item.id].trait.toLowerCase()} magic. Combine it with your own runes to cast that house's spells. Used up like any rune, and it can't be crafted from materials.`
        : isRune ? `A ready-made rune, ${RUNE_BY_ID[item.id].trait.toLowerCase()} magic. Saves you ${runeCost(run)} materials.` : `${MAT_BY_ID[item.id].look}. ${matUse(item.id, run)}.`;
    if (run.gold < item.price) {
      this.tip.show(name, `${what} You need ${item.price} gold (you have ${run.gold}).`);
      return;
    }
    const pick = await this.modal(name, `${what}\nBuy it for ${item.price} gold?`, [{ label: `Buy · ${item.price} gold`, tone: 'green' }, { label: 'Not now' }]);
    if (pick !== 0) return;
    // a full belt: pick a potion to swap out first (nothing is paid if you change your mind)
    let slot: number | undefined;
    if (isPotion && beltFull(run)) {
      const sw = await askPotionSwap(this, run, item.id);
      if (sw === null) return;
      slot = sw;
    }
    if (!buy(run, i, slot)) return;
    this.changed();
    sfx('coin');
    if (isPotion) sfx('uncork');
    this.toast(`${name} bought`);
    this.build();
  }
}

// ------------------------------------------------------------------ end of a year

/**
 * After a year's boss (design doc 7): the boss's spoils, one bonus pick
 * (+1 mana, +1 draw or +1 hand size, each at most twice) and 1 of 3 relics.
 * Then a full heal and on to the next year.
 */
export class ActEndScene extends NodeScreen {
  private onNext: () => void;
  /** Kept across rebuilds so taking a blessing or relic doesn't jump to the top. */
  private scroll = 0;
  constructor(ctx: Ctx, run: RunState, save: () => void, onNext: () => void) {
    super(ctx, run, save, SCREEN_BG.rewardBoss, 0.55);
    this.onNext = onNext;
    this.build(true);
  }

  private build(first = false): void {
    for (const ch of this.content.removeChildren()) if (ch !== this.bar) kill(ch as Container);
    this.content.addChild(this.bar);
    const run = this.run;
    const s = run.screen;
    if (s.kind !== 'actEnd') return;
    const A = actDef(run);
    const next = ACTS[actOf(run) + 1];
    const boss = ENEMIES[A.boss];
    const top = this.heading(`${A.name} complete!`, `${boss?.name} is beaten.`);
    const w = this.W - 32;
    // Everything between the heading and the Continue button scrolls, so the
    // button stays on screen however tall the spoils, blessings and relics get.
    const btnTop = this.H - 96;
    const box = new ScrollBox(this.W - 16, btnTop - top);
    box.position.set(8, top);
    this.content.addChild(box);
    const body = new Container();
    body.x = -8;
    box.inner.addChild(body);
    let y = 0;
    const anim = (c: Container, i: number): void => {
      if (first) gsap.from(c, { alpha: 0, y: c.y + 16, duration: 0.3, delay: 0.1 + i * 0.08 });
    };
    // spoils: materials and gold in one panel
    const sp = new Container();
    // Daily Challenge: no materials, just the gold line
    const sh = run.daily ? 40 : 118;
    sp.addChild(panel(w, sh, 12, 0.92));
    if (first) gsap.delayedCall(0.45, () => sfx('coin'));
    const st = headText(`Spoils · +${s.gold} gold`, 22);
    st.position.set(w / 2, 18);
    sp.addChild(st);
    if (!run.daily) {
      const strip = matStrip(s.mats, run, w - 20, first ? 0.2 : 0);
      strip.scale.set(0.86);
      strip.position.set(10 + ((w - 20) * 0.14) / 2, 34);
      sp.addChild(strip);
    } else st.y = sh / 2;
    sp.position.set(16, y);
    body.addChild(sp);
    anim(sp, 0);
    y += sh + 14;
    if (s.potion && POTION_BY_ID[s.potion]) {
      const row = potionRow(this, w, s.potion, !!s.potionTaken, () => this.build());
      row.position.set(16, y);
      body.addChild(row);
      anim(row, 1);
      y += 70 + 14;
    }

    // bonus pick
    const options = s.bonus ? [s.bonus] : bonusChoices(run);
    if (options.length) {
      const bt = headText(s.bonus ? 'Blessing taken' : 'Choose a blessing', 22);
      bt.position.set(this.W / 2, y + 10);
      body.addChild(bt);
      y += 26;
      const tw = (w - 16) / 3;
      const all = Object.keys(BONUSES) as BonusId[];
      all.forEach((id, i) => {
        const b = BONUSES[id];
        const can = options.includes(id);
        const taken = s.bonus === id;
        const tile = new Container();
        const g = new Graphics().roundRect(0, 0, tw, 92, 10).fill({ color: taken ? 0x2a3a1a : 0x15100c, alpha: 0.92 }).stroke({ width: taken ? 3 : 2, color: taken ? 0x9ad050 : C.gold, alpha: can ? 0.9 : 0.3 });
        tile.addChild(g);
        const ic = iconSprite(id === 'mana' ? 'hud_mana' : id === 'draw' ? 'hud_deck' : 'hud_book', 34);
        ic.position.set(tw / 2, 24);
        tile.addChild(ic);
        const n = headText(b.name, 19, can ? {} : { fill: 0x8a7a60 });
        n.position.set(tw / 2, 54);
        if (n.width > tw - 8) n.scale.set((tw - 8) / n.width);
        tile.addChild(n);
        const have = run.bonus?.[id] ?? 0;
        // after a pick only the taken tile stays live, but the others aren't maxed out
        const maxed = !bonusChoices(run).includes(id) && !taken;
        const d = bodyText(maxed ? 'Maxed out' : `${have} of 2 taken`, 13, C.textDim);
        d.anchor.set(0.5, 0);
        d.position.set(tw / 2, 68);
        tile.addChild(d);
        tile.position.set(16 + i * (tw + 8), y);
        tile.alpha = can || taken ? 1 : 0.5;
        if (can && !s.bonus) {
          tile.eventMode = 'static';
          tile.cursor = 'pointer';
          tile.on('pointertap', (e) => {
            e.stopPropagation();
            if (box.dragged()) return;
            void this.takeBonus(id);
          });
        }
        body.addChild(tile);
        anim(tile, 1 + i);
      });
      y += 92 + 14;
    }

    // relic pick
    if (s.relics.length) {
      const rt = headText(s.relic ? 'Relic taken' : 'Choose a relic', 22);
      rt.position.set(this.W / 2, y + 10);
      body.addChild(rt);
      y += 26;
      for (const [i, id] of s.relics.entries()) {
        const d = RELIC_BY_ID[id];
        if (!d) continue;
        const row = new Row(w, relicSprite(id, 42), d.name, d.text, () => {
          if (box.dragged()) return;
          if (!pickBossRelic(run, id)) return;
          this.changed();
          sfx('relic');
          this.toast(`${d.name} found!`);
          this.build();
        });
        if (s.relic) row.setState(s.relic === id ? '✓' : '', true);
        if (s.relic && s.relic !== id) row.alpha = 0.35;
        row.position.set(16, y);
        body.addChild(row);
        anim(row, 4 + i);
        y += 70 + 8;
      }
    }

    const ready = (!!s.bonus || !bonusChoices(run).length) && (!!s.relic || !s.relics.length);
    const label = next ? (next.act >= FINAL_ACT ? 'On to Graduation' : `Begin ${next.name}`) : 'Continue';
    const go = new Btn(label, 260, 56, () => {
      if (ready) this.leaveRewards(this.onNext);
      else this.toast(s.bonus ? 'Choose a relic first' : 'Choose a blessing first');
    }, ready ? 'green' : 'dark', ready ? 'Full heal over the summer' : undefined);
    go.position.set(this.W / 2, this.H - 56);
    this.content.addChild(go);
    box.setContentHeight(y + 8);
    box.scrollTo(this.scroll);
    box.on('pointerup', () => (this.scroll = box.scroll));
    box.on('pointerupoutside', () => (this.scroll = box.scroll));
    box.on('wheel', () => (this.scroll = box.scroll));
    if (ready && first) gsap.from(go, { alpha: 0, duration: 0.3, delay: 0.4 });
  }

  private async takeBonus(id: BonusId): Promise<void> {
    const b = BONUSES[id];
    const pick = await this.modal(b.name, `${b.text}\nFor the rest of this run.`, [{ label: 'Take it', tone: 'green' }, { label: 'Not this one' }]);
    if (pick !== 0 || !pickBonus(this.run, id)) return;
    this.changed();
    this.toast(`${b.name} for the rest of the run`);
    this.build();
  }
}

// ------------------------------------------------------------------ end of run

/**
 * Puts `block` (height h) between `top` and `bottom`: centred when it fits
 * (moved down by up to `lift` to keep a roomy layout), else in a ScrollBox so
 * nothing ever slides under the buttons below.
 */
function fitAbove(s: RunScreen, block: Container, h: number, top: number, bottom: number, lift = Infinity): ScrollBox | null {
  const room = bottom - top;
  if (h <= room) {
    block.y = top + Math.min(lift, (room - h) / 2);
    s.content.addChild(block);
    return null;
  }
  const box = new ScrollBox(s.W - 16, room);
  box.position.set(8, top);
  block.x = -8;
  box.inner.addChild(block);
  box.setContentHeight(h);
  // a fade at the bottom edge shows there is more below
  const fade = new Graphics();
  for (let i = 0; i < 10; i++) fade.rect(0, room - 20 + i * 2, s.W - 16, 2).fill({ color: 0x05030a, alpha: (i / 10) * 0.8 });
  fade.eventMode = 'none';
  box.addChild(fade);
  s.content.addChild(box);
  return box;
}

export class EndScene extends RunScreen {
  private onNext: () => void;
  /** `onNext`: on to the milestone celebration and the House Cup (main.ts). */
  constructor(ctx: Ctx, run: RunState, onNext: () => void) {
    super(ctx);
    this.onNext = onNext;
    const won = run.screen.kind === 'won';
    this.paintBg(bgTexture(runBg(won ? SCREEN_BG.won : SCREEN_BG.lost, run)), 0.3);
    this.vignette(200, 300);
    if (!won) this.bg.addChild(new Graphics().rect(-this.ext - 2, 0, this.W + this.ext * 2 + 4, this.H).fill({ color: 0x3a0000, alpha: 0.25 }));
    // the heading, story and stats sit in a block above the two buttons; on a
    // short screen the block scrolls rather than slide under them
    const block = new Container();
    const cy = 44;
    const t = headText(won ? 'You graduated!' : 'Run over', won ? 58 : 70, won ? {} : { fill: 0xff5a4a });
    t.position.set(this.W / 2, cy);
    if (t.width > this.W - 30) t.scale.set((this.W - 30) / t.width);
    block.addChild(t);
    gsap.from(t.scale, { x: t.scale.x * 2, y: t.scale.y * 2, duration: 0.5, ease: 'back.out(1.6)' });
    const lostAt = run.screen.kind === 'lost' ? run.map[run.screen.node] : undefined;
    let story = won
      ? run.corrupted
        ? 'The dream is over. Everpeak is yours.'
        : 'Everpeak is safe, and you graduate!'
      : `${enemyName(lostAt?.enemy) || 'A foe'} got the better of you in ${actDef(run).name}, on floor ${run.path.length} of ${rowsOf(run)}.`;
    // a win opens the next difficulty
    const tier = tierOf(run);
    const next = TIER_ORDER[TIER_ORDER.indexOf(tier) + 1];
    if (won && next && !run.corrupted && !run.daily) story += `\n${TIERS[next].name} difficulty is now open.`;
    // Daily Challenge: won for today, or try again (a loss keeps the streak)
    const dailyStreak = run.daily ? liveStreak(dailyState(), run.daily) : 0;
    if (run.daily) story += won ? `\nToday's Draft is won!` : `\nToday's Draft stays open: try again.`;
    const strike = won ? run.portal : undefined;
    if (strike && strike.after <= 0 && strike.before > 0) story += '\nThe Hollow Door is broken.';
    for (const id of run.newOrigins ?? []) story += `\n${ORIGINS[id]?.name ?? id} unlocked!`;
    for (const x of run.newModes ?? []) story += `\n${MODE_NAME[x]} unlocked!`;
    const sub = bodyText(story, 19, C.text, { align: 'center', wordWrap: true, wordWrapWidth: this.W - 50 });
    sub.anchor.set(0.5, 0);
    sub.position.set(this.W / 2, cy + 46);
    block.addChild(sub);
    // stats
    const coinLine = (): string => `+${run.coin ?? 0}${run.coinDoubled ? ' (x2)' : ''}  (${meta().coin} total)`;
    let coinValue: Text | null = null;
    const stats: [string, string][] = [
      ['Difficulty', run.daily ? 'Draft (Normal)' : run.corrupted ? corruptedName(run.corruptedLevel) : TIERS[tierOf(run)].name],
      ...(run.daily ? [['Draft streak', `${dailyStreak} day${dailyStreak === 1 ? '' : 's'}`] as [string, string]] : []),
      ['Reached', won ? 'Graduation, cleared' : `${actDef(run).name} · ${actDef(run).location}`],
      ['Run time', formatPlayTime(run.time ?? 0)],
      ['Floors climbed', String(floorsClimbed(run))],
      ['Fights won', String(run.fights)],
      ['Gold', String(run.gold)],
      ['Deck', `${run.deck.length} cards`],
      ['Relics', run.relics.length ? run.relics.map((r) => RELIC_BY_ID[r]?.name ?? r).join(', ') : 'none'],
      ['New recipes', String(run.discovered?.length ?? 0)],
      ['COIN earned', coinLine()],
    ];
    // the Portal: this win's blow (biggest hit x difficulty) and what is left
    if (strike) {
      const x = (k: number): string => `x${k}`;
      stats.push(
        ['Biggest hit', String(strike.hit)],
        ['Portal damage', `${strike.dmg.toLocaleString('en-US')}  (${strike.hit} ${x(strike.tierMult)} diff.)`],
        ['Portal', strike.after > 0 ? `${strike.after.toLocaleString('en-US')} / ${PORTAL.hp.toLocaleString('en-US')} HP` : 'BROKEN'],
      );
    }
    if (run.coin) gsap.delayedCall(0.8, () => sfx('coin'));
    const pw = this.W - 48;
    const p = new Container();
    const rowH = 30;
    p.addChild(panel(pw, stats.length * rowH + 32, 10, 0.9));
    stats.forEach(([k, v], i) => {
      // the headline rows (difficulty and COIN earned) stand out in gold
      const hl = k === 'Difficulty' || k === 'COIN earned';
      const a = bodyText(k, 18, hl ? C.gold : C.textDim);
      a.position.set(22, 16 + i * rowH);
      const vc = hl ? C.gold : 0xfff0d0;
      // one line per row: a long value (the relic list) shrinks, or becomes a count
      const room = pw - 44 - a.width - 14;
      let b = bodyText(v, 18, vc, { fontWeight: '600' });
      if (b.width > room && k === 'Relics' && b.width * 0.75 > room) {
        b.destroy();
        b = bodyText(`${run.relics.length} relics`, 18, vc, { fontWeight: '600' });
      }
      if (b.width > room) b.scale.set(room / b.width);
      b.anchor.set(1, 0);
      b.position.set(pw - 22, 16 + i * rowH + (18 - b.height) / 2);
      p.addChild(a, b);
      if (k === 'COIN earned') coinValue = b;
    });
    p.position.set(24, sub.y + sub.height + 26);
    block.addChild(p);
    gsap.from(p, { alpha: 0, y: p.y + 20, duration: 0.4, delay: 0.3 });
    const blockH = p.y + p.height + 12;
    // rewarded ad: double this run's COIN (Android app only, shown once an ad is loaded)
    const offerAd = adsEnabled() && (run.coin ?? 0) > 0 && !run.coinDoubled;
    const adGap = offerAd ? 66 : 0;
    const btnTop = this.H - 124 - 28 - 12 - adGap;
    fitAbove(this, block, blockH, this.top + 12, btnTop, this.H * 0.26 - cy);
    if (offerAd) {
      ads().preload('double_coin');
      let busy = false;
      const ab = new Btn(`Watch ad: double COIN (+${run.coin})`, 300, 50, () => void watch(), 'gold');
      ab.label = 'adDoubleCoin';
      ab.position.set(this.W / 2, this.H - 124 - adGap);
      this.content.addChild(ab);
      const sync = (): void => {
        ab.visible = !busy && !run.coinDoubled && ads().ready('double_coin');
      };
      sync();
      const off = ads().onChange(sync);
      this.on('destroyed', off);
      const watch = async (): Promise<void> => {
        if (busy || run.coinDoubled || !ads().ready('double_coin')) return;
        busy = true;
        sync();
        const earned = await ads().show('double_coin');
        if (this.destroyed) return;
        busy = false;
        if (earned && !run.coinDoubled) {
          run.coinDoubled = true;
          const add = addRunBonusCoin(run.coin ?? 0);
          run.coin = (run.coin ?? 0) + add;
          if (coinValue) {
            coinValue.text = coinLine();
            coinValue.scale.set(1);
            gsap.fromTo(coinValue.scale, { x: 1.4, y: 1.4 }, { x: 1, y: 1, duration: 0.5, ease: 'back.out(2)' });
          }
          sfx('coin');
          off();
          ab.visible = false;
          const msg = bodyText(`COIN doubled! +${add}`, 20, 0xffd870, { fontWeight: '600' });
          msg.anchor.set(0.5);
          msg.position.copyFrom(ab.position);
          this.content.addChild(msg);
          gsap.from(msg.scale, { x: 1.6, y: 1.6, duration: 0.4, ease: 'back.out(2)' });
        } else {
          sync();
          const msg = bodyText('No reward: the ad was not finished.', 16, 0xff8a7a);
          msg.anchor.set(0.5);
          msg.position.set(this.W / 2, ab.y - 36);
          this.content.addChild(msg);
          gsap.to(msg, { alpha: 0, delay: 2.2, duration: 0.4, onComplete: () => msg.destroy() });
        }
      };
    }
    const nb = new Btn('Continue', 260, 56, onNext, 'green');
    nb.position.set(this.W / 2, this.H - 92);
    this.content.addChild(nb);
  }

  onBackKey(): void {
    this.onNext();
  }
}
