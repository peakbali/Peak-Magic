// The Store (title screen): COIN from finished runs buys wands, extra house
// starter cards, origins and Grand Spell recipes. Four tabs.

import { ColorMatrixFilter, Container, Graphics, Sprite } from 'pixi.js';
import { T as artT } from '../assets';
import { CONFIG, HOUSES, GRAND_SPELLS, ORIGINS, ORIGIN_ORDER, RELIC_BY_ID, cardDef } from '../../game/data';
import { RUNE_BY_ID, buyGrandRecipe, clueFor, clueText, grandRecipeState } from '../../game/craft';
import {
  HOUSE_CARDS, ORIGIN_PRICE, ORIGIN_UNLOCK, RECIPE_PRICE, unlockProgress, unlockText, buyHouseCard, buyOrigin, houseCardState, meta, modeLockText, modeOpen, originState, type BuyState,
} from '../../game/meta';
import { cardText, richBody } from '../richText';
import { C, bodyText, headText } from '../theme';
import { CARD_SIZE, Btn, SCREEN_BG, cardSprite, vGrad, type Ctx } from './kit';
import { icon } from './Spellbook';
import { crest } from './QuizScene';
import { inspectCard, close as closeLayer } from './overlays';
import { wandTab } from './WandShop';
import { PageScreen, ScrollBox, coinBadge, padlock, popup, tabRow } from './widgets';
import { facePortrait } from './OriginScene';
import { sfx } from '../../audio/audio';

export type StoreTab = 'wands' | 'origins' | 'cards' | 'recipes';
type Tab = StoreTab;
const TABS: [Tab, string][] = [
  ['wands', 'Wands'],
  ['origins', 'Origins'],
  ['cards', 'House cards'],
  ['recipes', 'Recipes'],
];
const HOUSE_ORDER = ['griffindale', 'ravencrest', 'huffleball', 'slytherwyn'];

export class StoreScene extends PageScreen {
  private tab: Tab = 'wands';
  private wandSel = { id: meta().wand };
  private house: string;
  private recipeScroll = 0;

  /** Lands on the Wands page once it is open (an Easy win), else on Origins. */
  constructor(ctx: Ctx, onExit: () => void, tab: Tab = modeOpen('wands') ? 'wands' : 'origins') {
    super(ctx, SCREEN_BG.store, onExit, 0.55);
    this.tab = tab;
    // the house of your last run first
    const last = meta().history[0]?.house;
    this.house = last && HOUSE_ORDER.includes(last) ? last : HOUSE_ORDER[0];
    this.build();
  }

  /** Redraws the whole page (after a purchase: COIN and price tags change). */
  build(): void {
    this.clear();
    const y = this.header('Store');
    const coin = coinBadge(meta().coin, 22);
    coin.position.set(this.W / 2, y + 14);
    this.body.addChild(coin);
    this.coinAtBuild = meta().coin;
    this.tabsY = y + 34;
    this.y0 = y + 86;
    this.show();
    // the other tabs get built in the background so switching is instant
    this.warmLater([
      ...TABS.map(([t], i): [string, string, (c: Container) => void] => ['tabs', t, (c) => this.tabs(c, i)]),
      ['tab', 'wands', (c) => this.wands(c)],
      ['tab', 'origins', (c) => this.origins(c)],
      ['tab', 'cards', (c) => this.cards(c)],
      ['tab', 'recipes', (c) => this.recipes(c)],
      ...HOUSE_ORDER.map((h): [string, string, (c: Container) => void] => ['house', h, (c) => this.houseCards(c, h)]),
    ]);
  }

  private tabsY = 0;
  private y0 = 0;

  /** Shows the current tab (and house). */
  private show(): void {
    const i = TABS.findIndex(([t]) => t === this.tab);
    this.pane('tabs', this.tab, (c) => this.tabs(c, i));
    const fill: Record<Tab, (c: Container) => void> = {
      wands: (c) => this.wands(c),
      origins: (c) => this.origins(c),
      cards: (c) => this.cards(c),
      recipes: (c) => this.recipes(c),
    };
    this.pane('tab', this.tab, fill[this.tab]);
    if (this.tab === 'cards') this.pane('house', this.house, (c) => this.houseCards(c, this.house));
    else this.pane('house', '', () => {});
  }

  private tabs(c: Container, active: number): void {
    const row = tabRow(
      TABS.map(([, l]) => l),
      active,
      this.W - 24,
      (i) => {
        this.tab = TABS[i][0];
        this.show();
      },
      TABS.map(([t]) => t === 'wands' && !modeOpen('wands')),
    );
    row.position.set(12, this.tabsY);
    c.addChild(row);
  }

  private wands(c: Container): void {
    if (!modeOpen('wands')) {
      const lock = padlock(3, C.goldLight);
      lock.position.set(this.W / 2, this.y0 + 130);
      const t = headText(modeLockText('wands'), 28, { fill: C.goldLight });
      t.position.set(this.W / 2, this.y0 + 200);
      c.addChild(lock, t);
      return;
    }
    wandTab(this, c, this.y0, this.wandSel, () => {
      // picking a wand only redraws this tab; buying one changes COIN too
      if (meta().coin !== this.coinAtBuild) return this.build();
      this.dropPanes('tab:wands');
      this.show();
    });
  }

  private coinAtBuild = 0;

  // ---------------------------------------------------------------- house cards

  /** The house picker: four crests (the cards themselves are a pane per house). */
  private cards(p: Container): void {
    const { W } = this;
    const y0 = this.y0;
    // house picker: four crests
    const cw = (W - 24) / 4;
    HOUSE_ORDER.forEach((h, i) => {
      const c = new Container();
      const on = h === this.house;
      const g = new Graphics()
        .roundRect(4, 0, cw - 8, 64, 10)
        .fill({ fill: vGrad(on ? [[0, '#3a2a14'], [1, '#1a1006']] : [[0, '#1a1410'], [1, '#0e0a08']]), alpha: 0.95 })
        .stroke({ width: on ? 2.5 : 1.2, color: on ? C.goldLight : 0x4a3a2a });
      c.addChild(g);
      const cr = crest(h, 30);
      cr.position.set(cw / 2, 26);
      if (!on) cr.alpha = 0.6;
      c.addChild(cr);
      const n = bodyText(HOUSES[h].name.toUpperCase(), 11, on ? 0xfff0d0 : C.textDim, { fontWeight: '600', letterSpacing: 1 });
      n.anchor.set(0.5);
      n.position.set(cw / 2, 54);
      if (n.width > cw - 14) n.scale.set((cw - 14) / n.width);
      c.addChild(n);
      c.position.set(12 + i * cw, y0);
      c.eventMode = 'static';
      c.cursor = 'pointer';
      c.on('pointertap', () => {
        if (this.house === h) return;
        this.house = h;
        this.dropPanes('tab:cards');
        this.show();
      });
      p.addChild(c);
    });
    const note = bodyText('Choose which one to bring after the Sorting. Each beats the free card.', 14, C.textDim, {
      align: 'center',
      wordWrap: true,
      wordWrapWidth: W - 40,
    });
    note.anchor.set(0.5, 0);
    note.position.set(W / 2, y0 + 72);
    p.addChild(note);
  }

  /** One house's free card and the five to buy, in a 3 x 2 grid. */
  private houseCards(p: Container, house: string): void {
    const { W, H } = this;
    const gy = this.y0 + 72 + 18 + 10;

    // the free default and the five to buy, in a 3 x 2 grid
    const ids = [CONFIG.house_starters[house], ...HOUSE_CARDS.filter((c) => c.house === house).map((c) => c.id)];
    const gap = 10;
    const tagH = 26;
    const colW = (W - 24 - gap * 2) / 3;
    const maxRow = (H - gy - 16) / 2;
    const sc = Math.min(colW / CARD_SIZE.w, (maxRow - tagH - 8) / CARD_SIZE.h);
    const rowH = CARD_SIZE.h * sc + tagH + 14;
    const m = meta();
    ids.forEach((id, i) => {
      const st: BuyState = i === 0 ? 'owned' : houseCardState(id, m);
      const t = new Container();
      const v = cardSprite(id, sc);
      v.position.set(0, (CARD_SIZE.h * sc) / 2);
      t.addChild(v);
      const label = i === 0 ? 'FREE' : st === 'owned' ? 'OWNED' : `${priceOf(id)} COIN`;
      const color = i === 0 || st === 'owned' ? 0x9ae07a : st === 'buy' ? C.goldLight : 0x8a7a68;
      const tag = bodyText(label, 14, color, { fontWeight: '600', letterSpacing: 1 });
      tag.anchor.set(0.5, 0);
      tag.position.set(0, CARD_SIZE.h * sc + 4);
      t.addChild(tag);
      if (st === 'poor') v.alpha = 0.8;
      t.position.set(12 + colW / 2 + (i % 3) * (colW + gap), gy + Math.floor(i / 3) * rowH);
      t.eventMode = 'static';
      t.cursor = 'pointer';
      t.on('pointertap', () => this.cardDetail(id, i === 0));
      p.addChild(t);
    });
  }

  private cardDetail(id: string, free: boolean): void {
    const def = HOUSE_CARDS.find((c) => c.id === id);
    const st = free ? 'owned' : houseCardState(id);
    inspectCard(this, id, (layer, bottom) => {
      const why = free ? 'Your house gives you this card for free.' : def?.why ?? '';
      // Back and Buy share the bottom row; the reason it is stronger goes between
      const rowY = this.H - 40;
      const price = priceOf(id);
      const poor = st === 'poor' ? ` You need ${price - meta().coin} more COIN.` : '';
      const room = rowY - 32 - (bottom + 10);
      if (why || poor) {
        const t = richBody(`${why}${poor}`, 16, C.text, { wordWrapWidth: this.W - 48, align: 'center' });
        t.pivot.x = (this.W - 48) / 2;
        if (t.height > room) t.scale.set(room / t.height);
        t.position.set(this.W / 2, bottom + 10);
        layer.addChild(t);
      }
      const back = new Btn('Back', 130, 50, () => closeLayer(layer));
      back.position.set(this.W / 2 - 104, rowY);
      layer.addChild(back);
      const buy = new Btn(st === 'owned' ? (free ? 'Free' : 'Owned') : `Buy · ${price} COIN`, 200, 50, () => {
        if (!buyHouseCard(id)) return;
        closeLayer(layer);
        sfx('coin');
        this.toast(`${cardDef(id).name} unlocked!`);
        this.build();
      }, 'gold');
      buy.setEnabled(st === 'buy');
      buy.position.set(this.W / 2 + 69, rowY);
      layer.addChild(buy);
    });
  }

  // ---------------------------------------------------------------- origins

  /** Every origin, cheapest first: its first portrait, what it does and its price. */
  private origins(p: Container): void {
    const { W, H } = this;
    const y0 = this.y0;
    const note = bodyText('Unlock an origin once and it is yours for every run.', 14, C.textDim, {
      align: 'center',
      wordWrap: true,
      wordWrapWidth: W - 40,
    });
    note.anchor.set(0.5, 0);
    note.position.set(W / 2, y0 - 4);
    p.addChild(note);
    const ly = note.y + note.height + 8;
    const box = new ScrollBox(W - 32, H - ly - 10);
    box.position.set(16, ly);
    p.addChild(box);
    const m = meta();
    // cheapest first, the Nightmare-only ones last
    const rank = (id: string): number => (ORIGIN_UNLOCK[id] ? 1e5 + ORIGIN_UNLOCK[id].count : ORIGIN_PRICE[id] ?? 0);
    const list = [...ORIGIN_ORDER].sort((a, b) => rank(a) - rank(b));
    const w = W - 32;
    const priceW = 70;
    const tx = 84;
    let y = 0;
    for (const id of list) {
      const o = ORIGINS[id];
      const st = originState(id, m);
      const owned = st === 'owned';
      const row = new Container();
      const name = headText(o.name, 22);
      name.anchor.set(0, 0);
      name.position.set(tx, 8);
      const t = richBody(`${o.passive_text} ${o.stat_text}`, 13, C.text, { wordWrapWidth: w - tx - priceW, lineHeight: 16 });
      t.position.set(tx, 36);
      const goal = o.unlock && !owned ? bodyText(unlockText(o.unlock), 13, C.goldLight, { fontWeight: '600' }) : null;
      if (goal) goal.position.set(tx, t.y + t.height + 4);
      const rh = Math.max(84, (goal ?? t).y + (goal ?? t).height + 10);
      row.addChild(
        new Graphics()
          .roundRect(0, 0, w, rh, 10)
          .fill({ fill: vGrad(owned ? [[0, '#3a2a10'], [1, '#1a1006']] : [[0, '#1e1712'], [1, '#0e0a08']]) })
          .stroke({ width: 1.5, color: owned ? C.gold : 0x4a3a2a }),
      );
      const pic = facePortrait(o.faces[0], 30, 2.5);
      pic.position.set(40, rh / 2);
      if (!owned) {
        const grey = new ColorMatrixFilter();
        grey.desaturate();
        grey.brightness(0.75, true);
        pic.filters = [grey];
        const lock = padlock(0.8, C.goldLight);
        lock.position.set(62, rh / 2 + 22);
        row.addChild(pic, lock);
      } else row.addChild(pic);
      row.addChild(name, t, ...(goal ? [goal] : []));
      // Muggle (open from the start) shows no tag; a Nightmare goal shows its progress
      const label = owned ? (o.price || o.unlock ? 'OWNED' : '') : o.unlock ? `${Math.min(unlockProgress(o.unlock, m), o.unlock.count)}/${o.unlock.count}` : `${o.price}\nCOIN`;
      const tag = bodyText(label, 14, owned ? 0x9ae07a : st === 'buy' ? C.goldLight : 0x8a7a68, {
        fontWeight: '600',
        align: 'center',
        letterSpacing: 1,
      });
      tag.anchor.set(0.5);
      tag.position.set(w - priceW / 2 + 2, rh / 2);
      row.addChild(tag);
      row.position.set(0, y);
      row.eventMode = 'static';
      row.cursor = 'pointer';
      row.on('pointertap', () => {
        if (box.dragged()) return;
        this.originScroll = -box.inner.y;
        this.originDetail(id);
      });
      box.inner.addChild(row);
      y += rh + 8;
    }
    box.setContentHeight(y);
    box.scrollTo(this.originScroll);
  }

  private originScroll = 0;

  private originDetail(id: string): void {
    const o = ORIGINS[id];
    const st = originState(id);
    const price = o.price ?? 0;
    const relic = RELIC_BY_ID[o.relic];
    popup(
      this,
      (box, w) => {
        const pic = facePortrait(o.faces[0], 46, 3);
        pic.position.set(50, 50);
        box.addChild(pic);
        const n = headText(o.name, 28);
        n.anchor.set(0, 0.5);
        n.position.set(112, 34);
        if (n.width > w - 112) n.scale.set((w - 112) / n.width);
        box.addChild(n);
        const sub = bodyText(o.concept, 14, C.textDim, { wordWrap: true, wordWrapWidth: w - 112 });
        sub.position.set(112, 54);
        box.addChild(sub);
        let y = Math.max(108, sub.y + sub.height + 10);
        const line = (label: string, text: string): void => {
          const tag = bodyText(label, 12, C.gold, { fontWeight: '600', letterSpacing: 2 });
          tag.position.set(0, y);
          box.addChild(tag);
          y += tag.height + 1;
          const tt = richBody(text, 15, C.text, { wordWrapWidth: w, lineHeight: 19 });
          tt.position.set(0, y);
          box.addChild(tt);
          y += tt.height + 8;
        };
        line('STATS', o.stat_text);
        line('PASSIVE', o.passive_text);
        if (relic) line(`STARTING RELIC · ${relic.name.toUpperCase()}`, relic.text);
        const end =
          st === 'owned'
            ? 'Unlocked.'
            : o.unlock
              ? `${unlockText(o.unlock)} (${Math.min(unlockProgress(o.unlock), o.unlock.count)}/${o.unlock.count}).`
              : st === 'poor'
                ? `You need ${price - meta().coin} more COIN.`
                : '';
        const e = bodyText(end, 14, st === 'owned' ? 0x9ae07a : C.textDim, { wordWrap: true, wordWrapWidth: w });
        e.position.set(0, y);
        box.addChild(e);
        return e.y + e.height;
      },
      st === 'owned' || o.unlock
        ? [{ label: 'Close' }]
        : [
            {
              label: `Unlock for ${price} COIN`,
              tone: 'gold',
              enabled: st === 'buy',
              onTap: () => {
                if (!buyOrigin(id)) return;
                sfx('coin');
                this.toast(`${o.name} unlocked!`);
                this.build();
              },
            },
            { label: 'Close' },
          ],
    );
  }

  // ---------------------------------------------------------------- Grand Spell recipes

  private recipes(p: Container): void {
    const { W, H } = this;
    const y0 = this.y0;
    const note = bodyText('A Grand Spell is crafted from 3 runes. A recipe tells you which 3, so you skip the duds. Recipes you know are yours forever.', 14, C.textDim, {
      align: 'center',
      wordWrap: true,
      wordWrapWidth: W - 40,
    });
    note.anchor.set(0.5, 0);
    note.position.set(W / 2, y0 - 4);
    p.addChild(note);
    const ly = note.y + note.height + 8;
    const box = new ScrollBox(W - 32, H - ly - 10);
    box.position.set(16, ly);
    p.addChild(box);
    const m = meta();
    const list = [...GRAND_SPELLS].sort((a, b) => (RECIPE_PRICE[a.id] ?? 0) - (RECIPE_PRICE[b.id] ?? 0));
    const rowH = 74;
    list.forEach((g, i) => {
      const st = grandRecipeState(g.id, m);
      const owned = st === 'owned';
      const clue = clueFor(g.id);
      const row = new Container();
      const w = W - 32;
      row.addChild(
        new Graphics()
          .roundRect(0, 0, w, rowH - 6, 10)
          .fill({ fill: vGrad(owned ? [[0, '#3a2a10'], [1, '#1a1006']] : [[0, '#1e1712'], [1, '#0e0a08']]) })
          .stroke({ width: 1.5, color: owned ? C.gold : 0x4a3a2a }),
      );
      // rune spots: shown once the recipe is known or a clue gave some away
      const shown = owned ? g.runes! : clue === 'hint' ? [g.runes![0]] : [];
      for (let k = 0; k < 3; k++) {
        const cx = 22 + k * 28;
        const cy = (rowH - 6) / 2;
        if (shown[k]) {
          const ic = icon(`rune_${shown[k]}`, 26);
          ic.position.set(cx, cy);
          row.addChild(ic);
        } else {
          row.addChild(new Graphics().circle(cx, cy, 11).fill(0x0e0a08).stroke({ width: 1.5, color: 0x4a3e32 }));
          const q = headText('?', 15, { fill: 0x5a4a3a });
          q.position.set(cx, cy + 1);
          row.addChild(q);
        }
      }
      const tx = 108;
      const priceW = 74;
      // the name and what it does stay hidden until the recipe is yours
      const name = headText(owned ? g.name : 'Unknown Grand Spell', 20, owned ? {} : { fill: 0xb8a890 });
      name.anchor.set(0, 0);
      name.position.set(tx, 7);
      if (name.width > w - tx - priceW) name.scale.set((w - tx - priceW) / name.width);
      row.addChild(name);
      const t = richBody(owned ? cardText(g) : clue ? clueText(g.id) : 'Buy the recipe to learn it.', 13, owned ? C.text : C.textDim, { wordWrapWidth: w - tx - priceW });
      t.position.set(tx, 31);
      if (t.height > rowH - 38) t.scale.set((rowH - 38) / t.height);
      row.addChild(t);
      const tag = bodyText(owned ? 'KNOWN' : `${RECIPE_PRICE[g.id]}\nCOIN`, 14, owned ? 0x9ae07a : st === 'buy' ? C.goldLight : 0x8a7a68, {
        fontWeight: '600',
        align: 'center',
        letterSpacing: 1,
      });
      tag.anchor.set(0.5);
      tag.position.set(w - priceW / 2 + 2, (rowH - 6) / 2);
      row.addChild(tag);
      row.position.set(0, i * rowH);
      row.eventMode = 'static';
      row.cursor = 'pointer';
      row.on('pointertap', () => {
        if (box.dragged()) return;
        this.recipeScroll = -box.inner.y;
        this.recipeDetail(g.id);
      });
      box.inner.addChild(row);
    });
    box.setContentHeight(list.length * rowH);
    box.scrollTo(this.recipeScroll);
  }

  private recipeDetail(id: string): void {
    const g = GRAND_SPELLS.find((x) => x.id === id)!;
    const st = grandRecipeState(id);
    const price = RECIPE_PRICE[id];
    const clue = clueFor(id);
    popup(
      this,
      (box, w) => {
        const sc = Math.min(0.42, (w * 0.46) / CARD_SIZE.w);
        const owned = st === 'owned';
        // an unbought recipe shows a card back: its name and effect stay a secret
        let v: Container;
        if (owned) v = cardSprite(id, sc);
        else {
          v = new Container();
          const back = new Sprite(artT('card_back'));
          back.anchor.set(0.5);
          back.width = CARD_SIZE.w * sc;
          back.height = CARD_SIZE.h * sc;
          v.addChild(back);
          const q = headText('?', 60, { fill: C.goldLight });
          v.addChild(q);
        }
        v.position.set((CARD_SIZE.w * sc) / 2, (CARD_SIZE.h * sc) / 2);
        box.addChild(v);
        const x = CARD_SIZE.w * sc + 14;
        const tw = w - x;
        const n = headText(owned ? g.name : 'Unknown Grand Spell', 26);
        n.anchor.set(0, 0);
        n.position.set(x, 0);
        if (n.width > tw) n.scale.set(tw / n.width);
        box.addChild(n);
        const runes =
          st === 'owned'
            ? g.runes!.map((r) => RUNE_BY_ID[r].name).join(' + ')
            : clue
              ? `Clue: ${clueText(id)}`
              : 'Its name, effect and three runes are revealed when you buy it.';
        const t = bodyText(
          `${runes}\n\n${st === 'owned' ? 'You know this recipe. Combine its 3 runes in the spellbook during a run.' : st === 'poor' ? `You need ${price - meta().coin} more COIN.` : 'Craftable in every run once bought.'}`,
          15,
          C.text,
          { wordWrap: true, wordWrapWidth: tw, lineHeight: 20 },
        );
        t.position.set(x, 38);
        box.addChild(t);
        return Math.max(CARD_SIZE.h * sc, t.y + t.height);
      },
      st === 'owned'
        ? [{ label: 'Close' }]
        : [
            {
              label: `Buy for ${price} COIN`,
              tone: 'gold',
              enabled: st === 'buy',
              onTap: () => {
                if (!buyGrandRecipe(id)) return;
                sfx('coin');
                this.toast(`Recipe learned: ${g.name}!`);
                this.build();
              },
            },
            { label: 'Close' },
          ],
    );
  }
}

function priceOf(id: string): number {
  return HOUSE_CARDS.find((c) => c.id === id)?.price ?? 0;
}

