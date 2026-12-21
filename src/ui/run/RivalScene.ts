// Duel page (Khen 2026-12-18), opened from the button under the Hollow Door
// on the title screen. It opens on a start page (today's master, Continue and
// Start new). Inside a run, three tabs: Duel (the four tiers), Shop (boosts,
// Remove card, the 3 basics and the run's cards, bought with Spirit) and Deck (starter + bought;
// upgrade a card one level at a time with Spirit). Beating Nightmare ends the run.

import { Container, Graphics, Sprite } from 'pixi.js';
import { T, has } from '../assets';
import gsap from 'gsap';
import { HOUSES, cardDef } from '../../game/data';
import { RIVAL, BASICS, BOOSTS, deckOf, levelId, priceOf, tierOpen, upgradeCost, dayHouse, rivalDay, type BoostId, type RivalState } from '../../game/rival';
import { masterName, runShop } from '../../game/rivalDecks';
import { duelDays, rivalActive, rivalBoost, rivalBuy, rivalRemove, rivalState, rivalUpgrade } from '../../game/meta';
import { sfx } from '../../audio/audio';
import { C, bodyText, headText, numText } from '../theme';
import { Btn, CARD_SIZE, cardSprite, panel, type Ctx } from './kit';
import { crest } from './QuizScene';
import { inspectCard, close as closeLayer } from './overlays';
import { PageScreen, ScrollBox, padlock, tabRow } from './widgets';
import { streakCalendar } from './calendar';
import { liveStreak, monthGrid } from '../../game/daily';

export type RivalTab = 'start' | 'duel' | 'shop' | 'deck';
type Tab = RivalTab;
const TABS: [Tab, string][] = [
  ['duel', 'Duel'],
  ['shop', 'Shop'],
  ['deck', 'Deck'],
];
const SPIRIT = 0xb48cff;

/** A small violet Spirit flame and the amount, centred on (0, 0). */
const BOOST_NAME: Record<BoostId, string> = { mana: '+1 Mana', draw: '+1 Draw', hand: '+1 Hand' };
const BOOST_TEXT: Record<BoostId, string> = { mana: 'Gain 1 more mana every turn.', draw: 'Draw 1 more card every turn.', hand: 'Hold 1 more card in your hand.' };
const BOOST_ICON: Record<BoostId, string> = { mana: 'hud_mana', draw: 'hud_deck', hand: 'hud_book' };

export function spiritBadge(amount: number | string, size = 22): Container {
  const c = new Container();
  c.eventMode = 'none';
  const r = size * 0.5;
  // Khen's golden Spirit flame (src/art/ui/icon_spirit), else a drawn violet orb
  let g: Container;
  if (has('icon_spirit')) {
    const s = new Sprite(T('icon_spirit'));
    s.anchor.set(0.5);
    s.width = s.height = size * 1.5;
    g = s;
  } else {
    const d = new Graphics();
    for (let i = 3; i >= 0; i--) d.circle(0, 0, r + i * 2.2).fill({ color: SPIRIT, alpha: i === 0 ? 1 : 0.14 });
    d.circle(-r * 0.25, -r * 0.3, r * 0.35).fill({ color: 0xffffff, alpha: 0.55 });
    g = d;
  }
  const n = numText(`${amount}`, size, 0xe6d8ff);
  n.anchor.set(0, 0.5);
  n.position.set(r + 8, 1);
  c.addChild(g, n);
  c.pivot.x = (r + 8 + n.width - r) / 2;
  return c;
}

export interface RivalNav {
  /** Starts a duel against today's master at tier `i`. */
  duel: (tier: number) => void;
  /** Start new: the character pick, which then starts the run. */
  pick: () => void;
}

export class RivalScene extends PageScreen {
  private tab: Tab;
  private nav: RivalNav;
  private day = rivalDay();
  private y0 = 0;
  private tabsY = 0;
  /** The Shop tab shows the deck to pick a card to remove. */
  private removing = false;

  constructor(ctx: Ctx, onExit: () => void, nav: RivalNav, tab: Tab = 'start') {
    super(ctx, [`bg_lesson_${dayHouse(rivalDay())}`, 'bg_lesson_neutral', 'bg_title'], onExit, 0.55);
    this.nav = nav;
    this.tab = tab;
    this.build();
  }

  private get state(): RivalState {
    return rivalState(this.day);
  }

  /** Back: from the run's tabs to the start page, from there to the title. */
  onBackKey(): void {
    if (this.tab === 'start') this.onExit();
    else this.goStart();
  }

  private goStart(): void {
    sfx('tap');
    this.tab = 'start';
    this.build();
  }

  /** Redraws the page (after a purchase or an upgrade). */
  build(): void {
    this.clear();
    if (this.tab === 'start' || !rivalActive()) {
      this.tab = 'start';
      this.startPage();
      return;
    }
    const y = this.header('Duel', () => this.goStart());
    const sp = spiritBadge(`${this.state.spirit} SPIRIT`, 22);
    sp.position.set(this.W / 2, y + 14);
    this.body.addChild(sp);
    this.tabsY = y + 34;
    this.y0 = y + 86;
    const i = TABS.findIndex(([t]) => t === this.tab);
    const tabs = tabRow(TABS.map(([, l]) => (l === 'Deck' ? `Deck (${this.state.owned.length})` : l)), i, this.W - 24, (k) => {
      sfx('tap');
      this.tab = TABS[k][0];
      this.removing = false;
      this.build();
    });
    tabs.position.set(12, this.tabsY);
    this.body.addChild(tabs);
    const page = new Container();
    this.body.addChild(page);
    if (this.tab === 'duel') this.duelTab(page);
    else if (this.tab === 'shop') (this.removing ? this.removeTab(page) : this.shopTab(page));
    else this.deckTab(page);
  }

  // ---------------------------------------------------------------- start

  /** The first page: today's master, then Continue (a run in progress) and Start new, like the title's Play. */
  private startPage(): void {
    const { W, H } = this;
    const y = this.header('Duel');
    const p = new Container();
    this.body.addChild(p);
    let yy = this.masterCard(p, y + 24);
    // the Duel win-day streak and this month's calendar, like the Draft panel (Khen 2026-12-19)
    const cw = W - 24;
    const cal = streakCalendar(cw, liveStreak(duelDays(), this.day), monthGrid(duelDays(), this.day));
    const calBox = new Container();
    calBox.addChild(panel(cw, cal.h + 30, 12, 0.9), cal.view);
    cal.view.y = 16;
    calBox.position.set(12, yy);
    calBox.label = 'duelCalendar';
    p.addChild(calBox);
    yy += cal.h + 30 + 14;
    const active = rivalActive();
    const bw = Math.min(280, W - 80);
    const mid = Math.max(yy + 40, Math.min(H * 0.7, H - 150));
    if (active) {
      const cont = new Btn('Continue', bw, 70, () => {
        sfx('tap');
        this.tab = 'duel';
        this.build();
      }, 'gold');
      cont.label = 'rivalContinue';
      cont.position.set(W / 2, mid);
      p.addChild(cont);
    }
    const fresh = new Btn('Start new', active ? bw - 40 : bw, active ? 56 : 70, () => void this.startNew(), active ? 'dark' : 'gold');
    fresh.label = 'rivalNew';
    fresh.position.set(W / 2, active ? mid + 84 : mid);
    p.addChild(fresh);
  }

  private async startNew(): Promise<void> {
    sfx('tap');
    if (rivalActive()) {
      const pick = await this.modal('Start new?', 'Your current run is lost.', [{ label: 'Back', tone: 'dark' }, { label: 'Start new', tone: 'gold' }], 0);
      if (pick !== 1) return;
    }
    this.nav.pick();
  }

  // ---------------------------------------------------------------- duel

  /** Today's master (painting or crest, name, house) at `y`; returns the y below it. */
  private masterCard(p: Container, y: number): number {
    const { W } = this;
    const house = dayHouse(this.day);
    const h = HOUSES[house];
    const card = new Container();
    const cw = W - 24;
    const chH = 118;
    card.addChild(panel(cw, chH, 12, 0.9));
    // Khen's painting of the master (its head and shoulders), else the house crest
    const fig = `enemy_rival_${house}`;
    if (has(fig)) {
      const sp = new Sprite(T(fig));
      sp.anchor.set(0.5, 0.06);
      sp.scale.set(190 / sp.texture.height);
      sp.position.set(58, 8);
      const m = new Graphics().roundRect(10, 4, 96, chH - 8, 10).fill(0xffffff);
      sp.mask = m;
      card.addChild(new Graphics().roundRect(10, 4, 96, chH - 8, 10).fill({ color: 0x000000, alpha: 0.35 }), sp, m);
    } else {
      const cr = crest(house, 70);
      cr.position.set(58, chH / 2);
      card.addChild(cr);
    }
    const who = headText(masterName(house), 24, { fill: C.goldLight });
    who.anchor.set(0, 0.5);
    who.position.set(112, 30);
    if (who.width > cw - 124) who.scale.set((cw - 124) / who.width);
    const line = bodyText(`Head of ${h?.name ?? house}`, 15, C.text);
    line.position.set(112, 52);
    card.addChild(who, line);
    card.position.set(12, y);
    p.addChild(card);
    return y + chH + 14;
  }

  private duelTab(p: Container): void {
    const { W } = this;
    const s = this.state;
    const cw = W - 24;
    let y = this.masterCard(p, this.y0);

    // the four tiers, in order
    RIVAL.tiers.forEach((t, i) => {
      const open = tierOpen(s, i);
      const done = i < s.cleared;
      const row = new Container();
      row.label = `rivalTier${i}`;
      const rh = 74;
      row.addChild(panel(cw, rh, 10, done ? 0.82 : 0.92));
      if (done) row.addChild(new Graphics().roundRect(1, 1, cw - 2, rh - 2, 10).stroke({ width: 2, color: C.gold, alpha: 0.7 }));
      const name = headText(t.name, 26, { fill: open ? C.goldLight : 0x8a7a66 });
      name.anchor.set(0, 0.5);
      name.position.set(16, 24);
      const reward = [t.spirit ? `${t.spirit} Spirit` : '', `${t.coin} COIN`].filter(Boolean).join(' + ');
      const sub = bodyText(reward, 15, open ? C.text : C.textDim);
      sub.position.set(16, 42);
      row.addChild(name, sub);
      if (open) {
        const b = new Btn(done ? 'Again' : 'Duel', 108, 46, () => this.startDuel(i), done ? 'dark' : 'gold');
        b.label = `rivalDuel${i}`;
        b.position.set(cw - 66, rh / 2);
        row.addChild(b);
        if (done) {
          const tick = headText('CLEARED', 14, { fill: C.gold });
          tick.anchor.set(1, 0.5);
          tick.position.set(cw - 128, 24);
          row.addChild(tick);
        }
      } else {
        const lock = padlock(1);
        lock.position.set(cw - 40, rh / 2);
        row.addChild(lock);
      }
      row.position.set(12, y);
      p.addChild(row);
      gsap.from(row, { alpha: 0, x: 30, duration: 0.3, delay: 0.05 * i });
      y += rh + 10;
    });

    if (!s.owned.length) {
      const tip = bodyText('Buy cards in the Shop first', 15, 0xffc070, { align: 'center' });
      tip.anchor.set(0.5, 0);
      tip.position.set(W / 2, y + 4);
      p.addChild(tip);
    }
  }

  private startDuel(i: number): void {
    if (!deckOf(this.state).length) {
      this.toast('Buy cards in the Shop first', 0xffc070);
      return;
    }
    sfx('tap');
    this.nav.duel(i);
  }

  // ---------------------------------------------------------------- shop

  /** The day's cards in a scrolling grid: the 3 boosts on the very top (Khen), the 3 basics (always for sale), then the day's random cards. */
  private shopTab(p: Container): void {
    const { W, H } = this;
    const s = this.state;
    const shop = runShop(s.seed, s.wins);
    const top = this.y0 - 6;
    const box = new ScrollBox(W - 24, H - top - 10);
    box.position.set(12, top);
    p.addChild(box);
    const cols = 3;
    const gap = 10;
    const cw = (W - 24 - gap * (cols - 1)) / cols;
    const scale = cw / CARD_SIZE.w;
    const ch = CARD_SIZE.h * scale;
    const rowH = ch + 34;
    // boosts: +1 mana, +1 draw, +1 hand size for every duel this run, once each
    const bh = 112;
    BOOSTS.forEach((id, i) => {
      const x = i * (cw + gap) + cw / 2;
      box.addLazy(x, 0, bh, () => this.boostTile(id, cw, bh - 12, box));
    });
    // Remove card (Khen 2026-12-18): a flat Spirit price, any number of times
    const rmH = 56;
    box.addLazy((W - 24) / 2, bh, rmH, () => this.removeBar(W - 24, rmH - 10, box));
    const top0 = bh + rmH;
    const items: { id: string; slot: number }[] = [...BASICS.map((id) => ({ id, slot: -1 })), ...shop.map((id, slot) => ({ id, slot }))];
    items.forEach((it, k) => {
      const x = (k % cols) * (cw + gap) + cw / 2;
      const y = top0 + Math.floor(k / cols) * rowH;
      box.addLazy(x, y, rowH, () => {
        const c = new Container();
        const sold = it.slot >= 0 && s.bought.includes(it.slot);
        const v = cardSprite(it.id, scale);
        v.position.set(0, ch / 2 + 2);
        if (sold) v.alpha = 0.3;
        c.addChild(v);
        const tag = sold ? headText('SOLD', 18, { fill: 0x8a7a66 }) : spiritBadge(priceOf(it.id), 17);
        tag.position.set(0, ch + 18);
        c.addChild(tag);
        c.eventMode = 'static';
        c.cursor = 'pointer';
        c.label = it.slot < 0 ? `rivalBasic${k}` : `rivalShop${it.slot}`;
        c.on('pointertap', (e) => {
          e.stopPropagation();
          if (box.dragged()) return;
          sfx('tap');
          this.buyDetail(it.id, it.slot);
        });
        return c;
      });
    });
    box.setContentHeight(top0 + Math.ceil(items.length / cols) * rowH + 20);
  }

  /** One shop boost: icon, name, price (or OWNED). Tap to buy after a confirm. */
  private boostTile(id: BoostId, w: number, h: number, box: ScrollBox): Container {
    const s = this.state;
    const owned = s.boosts.includes(id);
    const price = RIVAL.boosts[id];
    const c = new Container();
    const g = new Graphics()
      .roundRect(-w / 2, 0, w, h, 10)
      .fill({ color: owned ? 0x2a3a1a : 0x15100c, alpha: 0.92 })
      .stroke({ width: owned ? 3 : 2, color: owned ? 0x9ad050 : C.gold, alpha: 0.9 });
    c.addChild(g);
    const icon = BOOST_ICON[id];
    if (has(icon)) {
      const ic = new Sprite(T(icon));
      ic.anchor.set(0.5);
      ic.scale.set(36 / Math.max(ic.texture.width, ic.texture.height));
      ic.position.set(0, 24);
      c.addChild(ic);
    }
    const n = headText(BOOST_NAME[id], 18);
    n.position.set(0, 58);
    if (n.width > w - 10) n.scale.set((w - 10) / n.width);
    c.addChild(n);
    const tag = owned ? headText('OWNED', 16, { fill: 0x9ad050 }) : spiritBadge(price, 16);
    tag.position.set(0, 84);
    c.addChild(tag);
    c.label = `rivalBoost_${id}`;
    if (owned) return c;
    c.eventMode = 'static';
    c.cursor = 'pointer';
    c.on('pointertap', async (e) => {
      e.stopPropagation();
      if (box.dragged()) return;
      sfx('tap');
      if (s.spirit < price) {
        this.toast(`You need ${price - s.spirit} more Spirit`, 0xffc070);
        return;
      }
      const pick = await this.modal(BOOST_NAME[id], BOOST_TEXT[id], [{ label: 'Back', tone: 'dark' }, { label: `Buy · ${price} Spirit`, tone: 'gold' }], 0);
      if (pick !== 1 || !rivalBoost(id, this.day)) return;
      sfx('coin');
      this.toast(`${BOOST_NAME[id]} bought`);
      this.build();
    });
    return c;
  }

  /** The Remove card bar under the boosts: tap to pick a deck card. */
  private removeBar(w: number, h: number, box: ScrollBox): Container {
    const c = new Container();
    c.addChild(
      new Graphics()
        .roundRect(-w / 2, 0, w, h, 10)
        .fill({ color: 0x15100c, alpha: 0.92 })
        .stroke({ width: 2, color: C.gold, alpha: 0.9 }),
    );
    const n = headText('Remove card', 20);
    n.anchor.set(0, 0.5);
    n.position.set(-w / 2 + 16, h / 2);
    const tag = spiritBadge(RIVAL.remove, 17);
    tag.position.set(w / 2 - 40, h / 2);
    c.addChild(n, tag);
    c.label = 'rivalRemove';
    c.eventMode = 'static';
    c.cursor = 'pointer';
    c.on('pointertap', (e) => {
      e.stopPropagation();
      if (box.dragged()) return;
      sfx('tap');
      const s = this.state;
      if (s.spirit < RIVAL.remove) {
        this.toast(`You need ${RIVAL.remove - s.spirit} more Spirit`, 0xffc070);
        return;
      }
      if (s.owned.length <= 1) {
        this.toast('Your last card', 0xffc070);
        return;
      }
      this.removing = true;
      this.build();
    });
    return c;
  }

  /** Pick a deck card to remove (Shop > Remove card). */
  private removeTab(p: Container): void {
    const { W, H } = this;
    const s = this.state;
    const head = headText('Remove card', 22, { fill: C.goldLight });
    head.anchor.set(0, 0.5);
    head.position.set(16, this.y0 + 14);
    const back = new Btn('Back', 100, 40, () => {
      sfx('tap');
      this.removing = false;
      this.build();
    }, 'dark');
    back.label = 'rivalRemoveBack';
    back.position.set(W - 66, this.y0 + 14);
    p.addChild(head, back);
    const top = this.y0 + 44;
    const box = new ScrollBox(W - 24, H - top - 10);
    box.position.set(12, top);
    p.addChild(box);
    const cols = 3;
    const gap = 10;
    const cw = (W - 24 - gap * (cols - 1)) / cols;
    const scale = cw / CARD_SIZE.w;
    const ch = CARD_SIZE.h * scale;
    const rowH = ch + 16;
    s.owned.forEach((o, k) => {
      const x = (k % cols) * (cw + gap) + cw / 2;
      const y = Math.floor(k / cols) * rowH;
      box.addLazy(x, y, rowH, () => {
        const c = new Container();
        const v = cardSprite(levelId(o.id, o.lv), scale);
        v.position.set(0, ch / 2 + 2);
        c.addChild(v);
        c.eventMode = 'static';
        c.cursor = 'pointer';
        c.label = `rivalRemove${k}`;
        c.on('pointertap', async (e) => {
          e.stopPropagation();
          if (box.dragged()) return;
          sfx('tap');
          const name = cardDef(o.id).name;
          const pick = await this.modal(`Remove ${name}?`, '', [{ label: 'Back', tone: 'dark' }, { label: `Remove · ${RIVAL.remove} Spirit`, tone: 'gold' }], 0);
          if (pick !== 1 || !rivalRemove(k, this.day)) return;
          sfx('coin');
          this.toast(`${name} removed`);
          this.removing = false;
          this.build();
        });
        return c;
      });
    });
    box.setContentHeight(Math.ceil(s.owned.length / cols) * rowH + 20);
  }

  private buyDetail(id: string, slot: number): void {
    const s = this.state;
    const price = priceOf(id);
    const sold = slot >= 0 && s.bought.includes(slot);
    inspectCard(this, id, (layer, bottom) => {
      const rowY = this.H - 40;
      const msg = sold ? 'Sold' : s.spirit < price ? `Need ${price - s.spirit} more Spirit` : '';
      const t = bodyText(msg, 16, C.text, { align: 'center', wordWrap: true, wordWrapWidth: this.W - 48 });
      t.anchor.set(0.5, 0);
      t.position.set(this.W / 2, Math.min(bottom + 10, rowY - 60));
      layer.addChild(t);
      const back = new Btn('Back', 130, 50, () => closeLayer(layer));
      back.position.set(this.W / 2 - 104, rowY);
      layer.addChild(back);
      const buy = new Btn(sold ? 'Sold' : `Buy · ${price} Spirit`, 200, 50, () => {
        if (!rivalBuy(id, slot, this.day)) return;
        closeLayer(layer);
        sfx('coin');
        this.toast(`${cardDef(id).name} added to your deck`);
        this.build();
      }, 'gold');
      buy.label = 'rivalBuy';
      buy.setEnabled(!sold && s.spirit >= price);
      buy.position.set(this.W / 2 + 69, rowY);
      layer.addChild(buy);
    });
  }

  // ---------------------------------------------------------------- deck

  private deckTab(p: Container): void {
    const { W, H } = this;
    const s = this.state;
    if (!s.owned.length) {
      const t = bodyText('No cards yet', 17, C.textDim, { align: 'center', wordWrap: true, wordWrapWidth: W - 60 });
      t.anchor.set(0.5, 0);
      t.position.set(W / 2, this.y0 + 30);
      p.addChild(t);
      return;
    }
    const top = this.y0 - 6;
    const box = new ScrollBox(W - 24, H - top - 10);
    box.position.set(12, top);
    p.addChild(box);
    const cols = 3;
    const gap = 10;
    const cw = (W - 24 - gap * (cols - 1)) / cols;
    const scale = cw / CARD_SIZE.w;
    const ch = CARD_SIZE.h * scale;
    const rowH = ch + 34;
    s.owned.forEach((o, k) => {
      const x = (k % cols) * (cw + gap) + cw / 2;
      const y = Math.floor(k / cols) * rowH;
      box.addLazy(x, y, rowH, () => {
        const c = new Container();
        const v = cardSprite(levelId(o.id, o.lv), scale);
        v.position.set(0, ch / 2 + 2);
        c.addChild(v);
        const cost = upgradeCost(o.lv);
        const tag = headText(cost === null ? `LV${o.lv} · MAX` : `LV${o.lv} · UP ${cost}`, 16, { fill: cost !== null && s.spirit >= cost ? 0xe6d8ff : C.textDim });
        tag.position.set(0, ch + 18);
        c.addChild(tag);
        c.eventMode = 'static';
        c.cursor = 'pointer';
        c.label = `rivalDeck${k}`;
        c.on('pointertap', (e) => {
          e.stopPropagation();
          if (box.dragged()) return;
          sfx('tap');
          this.upgradeDetail(k);
        });
        return c;
      });
    });
    box.setContentHeight(Math.ceil(s.owned.length / cols) * rowH + 20);
  }

  /** The card at its level; Upgrade shows the next level's form first. */
  private upgradeDetail(i: number): void {
    const s = this.state;
    const o = s.owned[i];
    if (!o) return;
    const cost = upgradeCost(o.lv);
    inspectCard(this, levelId(o.id, o.lv), (layer, bottom) => {
      const rowY = this.H - 40;
      const next = cost === null ? null : cardDef(levelId(o.id, o.lv + 1));
      const msg = cost === null ? 'Max level' : `Lv${o.lv + 1}: ${next?.text ?? ''}`;
      const t = bodyText(msg, 16, cost === null ? C.textDim : 0xe6d8ff, { align: 'center', wordWrap: true, wordWrapWidth: this.W - 48 });
      t.anchor.set(0.5, 0);
      t.position.set(this.W / 2, Math.min(bottom + 10, rowY - 34 - t.height));
      layer.addChild(t);
      const back = new Btn('Back', 130, 50, () => closeLayer(layer));
      back.position.set(this.W / 2 - 104, rowY);
      layer.addChild(back);
      const up = new Btn(cost === null ? 'Max level' : `Lv${o.lv + 1} · ${cost} Spirit`, 200, 50, () => {
        if (!rivalUpgrade(i, this.day)) return;
        closeLayer(layer);
        sfx('coin');
        this.toast(`${cardDef(o.id).name} is now Lv${o.lv + 1}`);
        this.build();
      }, 'gold');
      up.label = 'rivalUpgrade';
      up.setEnabled(cost !== null && s.spirit >= cost);
      up.position.set(this.W / 2 + 69, rowY);
      layer.addChild(up);
    });
  }

  /** After a duel: what it paid (shown over the Duel tab, or the start page when the run is over). */
  showResult(won: boolean, tier: number, coin: number, spirit: number, done = false): void {
    const t = RIVAL.tiers[tier];
    const pay = [spirit ? `+${spirit} Spirit` : '', coin ? `+${coin} COIN` : ''].filter(Boolean).join('   ');
    if (done) {
      void this.modal('Duel complete!', pay, [{ label: 'OK', tone: 'gold' }]);
      return;
    }
    void this.modal(won ? 'Victory!' : 'Defeated', won ? `${t.name} cleared\n${pay}` : 'Try again', [{ label: 'OK', tone: won ? 'gold' : 'dark' }]);
  }
}
