// The Library (title screen): every material, rune, spell, relic and potion you have
// found in any run, with what it does. Ones not found yet are silhouettes.

import { Container, Graphics, Sprite } from 'pixi.js';
import { CONFIG, GRAND_SPELLS, HOUSES, HOUSE_CARDS, ORIGINS, ORIGIN_ORDER, RELIC_BY_ID, SPELLS, cardDef, originCards } from '../../game/data';
import { MATERIALS, RUNES, RUNE_BY_ID, MAT_BY_ID, knownSpells, spellbook, type RuneDef } from '../../game/craft';
import { findableRelics } from '../../game/milestones';
import { buyMastery, masteryLevel, masteryState, masteryXp, meta, originOpen } from '../../game/meta';
import { masteryXpBarView } from '../masteryBox';
import { MASTERY, MASTERY_BLUE, canHaveMastery, isMasteryHouseCard, masteryCost, masteryNextText, masteryPips, masteryText } from '../../game/mastery';
import type { CardDef } from '../../game/types';
import { sfx } from '../../audio/audio';
import { T as artT } from '../assets';
import { richBody } from '../richText';
import { C, bodyText, headText } from '../theme';
import { CARD_SIZE, SCREEN_BG, cardSprite, relicTex, type Ctx } from './kit';
import { icon, matIcon } from './Spellbook';
import { inspectCard } from './overlays';
import { HScrollBox, PageScreen, ScrollBox, popup, silhouette, tabRow } from './widgets';
import { paintedPanel } from '../uiArt';
import { upgradeArrow } from '../upgradeArrow';
import { POTIONS, POTION_BY_ID } from '../../game/potions';
import { potionIcon } from '../potionArt';
import { iconFor } from '../assets';
import { crest } from './QuizScene';
import { STATUSES } from '../../game/data';
import { HOUSE_ORDER, SORTS, STATUS_FILTERS, emptyFilter, filterCount, filterSpells, type SpellFilter, type SpellSort } from '../../game/spellFilter';

type Tab = 'mats' | 'runes' | 'spells' | 'relics' | 'potions';
const TABS: [Tab, string][] = [
  ['mats', 'Materials'],
  ['runes', 'Runes'],
  ['spells', 'Spells'],
  ['relics', 'Relics'],
  ['potions', 'Potions'],
];

/** What the Library counts as found: what meta saw, every spell you know (same count as the Spellbook), and runes inside crafted spells. */
export function libraryFound(): { mats: Set<string>; runes: Set<string>; spells: Set<string>; relics: Set<string>; potions: Set<string> } {
  const m = meta();
  const spells = new Set(knownSpells());
  const runes = new Set(m.found.runes);
  for (const id of spellbook()) for (const r of cardDef(id)?.runes ?? []) runes.add(r);
  return { mats: new Set(m.found.mats), runes, spells, relics: new Set(m.found.relics), potions: new Set(m.found.potions ?? []) };
}

type SpellKind = 'spells' | 'grand' | 'cards';

/** Cards with Mastery besides spells: the starters, the 4 default house cards and the 20 store house cards. */
const MASTERY_CARDS: string[] = [...new Set([...CONFIG.starting_deck, ...Object.values(CONFIG.house_starters), ...HOUSE_CARDS.map((c) => c.id)])];

/** Origin cards, 3 per origin, in origin order (Khen 2026-12-21: shown under Cards, grouped by origin). */
const ORIGIN_GROUPS: [string, string[]][] = ORIGIN_ORDER.map((o) => [o, originCards(o).map((c) => c.id)] as [string, string[]]).filter(([, ids]) => ids.length > 0);
const ORIGIN_CARD_IDS: string[] = ORIGIN_GROUPS.flatMap(([, ids]) => ids);
const ORIGIN_OF: Record<string, string> = Object.fromEntries(ORIGIN_GROUPS.flatMap(([o, ids]) => ids.map((id) => [id, o])));
/** Cards tab sections, top to bottom (Khen 2026-12-21): one per house (default card + store cards), one per origin, then Basic. */
const HOUSE_GROUPS: [string, string[]][] = HOUSE_ORDER.filter((h) => HOUSES[h]).map((h) => [h, [...new Set([CONFIG.house_starters[h], ...HOUSE_CARDS.filter((c) => c.house === h).map((c) => c.id)].filter(Boolean))]] as [string, string[]]);
const BASIC_IDS: string[] = [...new Set(CONFIG.starting_deck)];
const CARD_SECTIONS: { title: string; ids: string[]; open: boolean | (() => boolean) }[] = [
  ...HOUSE_GROUPS.map(([h, ids]) => ({ title: HOUSES[h].name, ids, open: true })),
  ...ORIGIN_GROUPS.map(([o, ids]) => ({ title: ORIGINS[o]?.name ?? o, ids, open: () => originOpen(o) })),
  { title: 'Basic', ids: BASIC_IDS, open: true },
];

/** Cards you own: starters and default house cards always, store house cards once bought, origin cards once their origin is open. */
function ownedCards(): Set<string> {
  const m = meta();
  const own = MASTERY_CARDS.filter((id) => !isMasteryHouseCard(id) || Object.values(CONFIG.house_starters).includes(id) || m.houseCards.includes(id));
  return new Set([...own, ...ORIGIN_CARD_IDS.filter((id) => originOpen(ORIGIN_OF[id], m))]);
}

// kept between visits to the Library (for this session)
const spellView: { kind: SpellKind; filter: SpellFilter; sort: SpellSort } = { kind: 'spells', filter: emptyFilter(), sort: 'mastery' };

/** A small rounded toggle button. `set(on)` repaints it. */
export function chip(w: number, h: number, on: boolean, label?: string, pic?: Container, labelSize = 15): Container & { set: (on: boolean) => void } {
  const c = new Container() as Container & { set: (on: boolean) => void };
  const g = new Graphics();
  c.addChild(g);
  let t: ReturnType<typeof bodyText> | null = null;
  if (pic) c.addChild(pic);
  if (label) {
    t = bodyText(label, labelSize, 0xfff0d0, { fontWeight: '700', align: 'center' });
    t.anchor.set(0.5);
    t.position.set(w / 2, pic ? h - labelSize * 0.62 - 3 : h / 2);
    if (t.width > w - 8) t.scale.set((w - 8) / t.width);
    c.addChild(t);
  }
  c.set = (v: boolean): void => {
    g.clear()
      .roundRect(0, 0, w, h, Math.min(10, h / 2))
      .fill({ color: v ? 0x6a4a18 : 0x15100c, alpha: 0.94 })
      .stroke({ width: v ? 2.5 : 1.5, color: v ? C.gold : 0x5a4a38 });
    if (t) t.style.fill = v ? 0xffe9a8 : 0xc8b8a0;
    if (pic) pic.alpha = v ? 1 : 0.6;
  };
  c.set(on);
  c.eventMode = 'static';
  c.cursor = 'pointer';
  return c;
}

export class LibraryScene extends PageScreen {
  private tab: Tab = 'spells'; // Khen 2026-12-15: Library opens on the Spells tab

  constructor(ctx: Ctx, onExit: () => void) {
    super(ctx, SCREEN_BG.library, onExit, 0.6);
    this.build();
  }

  private headY = 0;
  /** Upgrade-ready chevrons on spell cards, by card id, so a purchase can refresh them all. */
  private arrows: [string, Container][] = [];

  build(): void {
    this.clear();
    this.headY = this.header('Library');
    this.show();
    // the other tabs are built in the background so switching is instant
    this.warmLater([
      ...TABS.flatMap(([t], i): [string, string, (c: Container) => void][] => [
        ['tabs', t, (c) => this.tabs(c, i)],
        ['tab', this.key(t), (c) => this.tabBody(c, t)],
      ]),
      ['tab', 'spells-grand', (c) => this.tabBody(c, 'spells', 'grand')],
      ['tab', 'spells-spells', (c) => this.tabBody(c, 'spells', 'spells')],
      ['tab', 'spells-cards', (c) => this.tabBody(c, 'spells', 'cards')],
    ]);
  }

  /** Pane key: the spells tab has one pane per kind (Spells / Grand Spells). */
  private key(t: Tab, kind = spellView.kind): string {
    return t === 'spells' ? `spells-${kind}` : t;
  }

  private show(): void {
    this.pane('tabs', this.tab, (c) => this.tabs(c, TABS.findIndex(([t]) => t === this.tab)));
    this.pane('tab', this.key(this.tab), (c) => this.tabBody(c, this.tab));
  }

  /** Rebuilds the spell panes after a filter or sort change. */
  private refreshSpells(): void {
    this.dropPanes('tab:spells-spells');
    this.dropPanes('tab:spells-grand');
    this.dropPanes('tab:spells-cards');
    this.show();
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
    );
    row.position.set(12, this.headY + 6);
    c.addChild(row);
  }

  private tabBody(c: Container, tab: Tab, kind = spellView.kind): void {
    if (tab === 'spells') return this.spellsBody(c, kind);
    const y = this.headY;
    const f = libraryFound();
    const lists: Record<Tab, string[]> = {
      mats: MATERIALS.map((m) => m.id),
      runes: RUNES.map((r) => r.id),
      spells: [],
      // same list as the Relic Hunter milestone: reward pool plus every origin's starting relic
      relics: [...new Set([...findableRelics(), ...f.relics])].filter((id) => RELIC_BY_ID[id]),
      potions: POTIONS.map((p) => p.id),
    };
    const have: Record<Tab, Set<string>> = { mats: f.mats, runes: f.runes, spells: f.spells, relics: f.relics, potions: f.potions };
    const ids = lists[tab];
    const got = ids.filter((id) => have[tab].has(id)).length;
    const line = bodyText(`${got} / ${ids.length} found`, 15, C.textDim, { fontWeight: '600', letterSpacing: 1 });
    line.anchor.set(0.5);
    line.position.set(this.W / 2, y + 62);
    c.addChild(line);
    const ly = y + 76;
    const box = new ScrollBox(this.W - 24, this.H - ly - 8);
    box.position.set(12, ly);
    c.addChild(box);
    // found first, then the rest in their usual order
    const sorted = [...ids.filter((id) => have[tab].has(id)), ...ids.filter((id) => !have[tab].has(id))];
    box.setContentHeight(this.iconGrid(box, sorted, have[tab], tab));
  }

  /** Spells tab: Spells / Grand Spells toggle, Filter and Sort, then the cards. */
  private spellsBody(c: Container, kind: SpellKind): void {
    const y = this.headY + 52;
    const w = this.W - 24;
    const { filter, sort } = spellView;
    const found = kind === 'cards' ? ownedCards() : libraryFound().spells;
    const all = kind === 'cards' ? [...MASTERY_CARDS, ...ORIGIN_CARD_IDS] : (kind === 'grand' ? GRAND_SPELLS : SPELLS).map((s) => s.id);
    const got = all.filter((id) => found.has(id)).length;

    // controls: kind toggle on the left, Filter and Sort on the right
    const kw = Math.round(w * 0.46);
    const KINDS: SpellKind[] = ['spells', 'grand', 'cards'];
    const kinds = tabRow(['Spells', 'Grand', 'Cards'], KINDS.indexOf(kind), kw, (i) => {
      spellView.kind = KINDS[i];
      this.show();
    });
    kinds.position.set(12, y);
    c.addChild(kinds);
    const bw = (w - kw - 12) / 2;
    const n = filterCount(filter);
    const fb = chip(bw, 34, n > 0, n ? `Filter · ${n}` : 'Filter', undefined, 16);
    fb.position.set(12 + kw + 6, y + 3);
    fb.on('pointertap', (e) => {
      e.stopPropagation();
      this.filterPopup();
    });
    c.addChild(fb);
    const sb = chip(bw, 34, sort !== SORTS[0][0], `Sort: ${SORTS.find(([s]) => s === sort)![1]}`, undefined, 16);
    sb.position.set(12 + kw + 6 + bw + 6, y + 3);
    sb.on('pointertap', (e) => {
      e.stopPropagation();
      const i = SORTS.findIndex(([s]) => s === spellView.sort);
      spellView.sort = SORTS[(i + 1) % SORTS.length][0];
      this.refreshSpells();
    });
    c.addChild(sb);

    const ids = filterSpells(all, found, filter, sort, cardDef, (id) => masteryLevel(id), (id) => masteryXp(id));
    const word = kind === 'cards' ? 'owned' : 'found';
    const label = n ? `Showing ${ids.length} · ${got} / ${all.length} ${word}` : `${got} / ${all.length} ${word}`;
    const line = bodyText(label, 15, C.textDim, { fontWeight: '600', letterSpacing: 1 });
    line.anchor.set(0.5);
    line.position.set(this.W / 2, y + 54);
    c.addChild(line);
    const ly = y + 68;
    const box = new ScrollBox(w, this.H - ly - 8);
    box.position.set(12, ly);
    c.addChild(box);
    if (!ids.length) {
      const none = bodyText(n ? 'No spell you have found matches.\nTap Filter to change it.' : 'None found yet.', 17, C.textDim, { align: 'center', lineHeight: 23 });
      none.anchor.set(0.5, 0);
      none.position.set(w / 2, 30);
      box.inner.addChild(none);
      box.setContentHeight(100);
      return;
    }
    if (kind !== 'cards') {
      box.setContentHeight(this.spellGrid(box, ids, found));
      return;
    }
    // Cards: one labelled section per house, then per origin, then Basic; filter and sort apply inside each
    let h = 0;
    const placed = new Set<string>();
    for (const sec of CARD_SECTIONS) {
      const shown = ids.filter((id) => sec.ids.includes(id) && !placed.has(id));
      if (!shown.length) continue;
      shown.forEach((id) => placed.add(id));
      const open = typeof sec.open === 'function' ? sec.open() : sec.open;
      const t = headText(sec.title, 20, { fill: open ? C.gold : 0x8a7a68 });
      t.anchor.set(0, 0);
      t.position.set(2, h + 6);
      box.inner.addChild(t);
      h += 38;
      h += this.spellGrid(box, shown, found, h);
    }
    const rest = ids.filter((id) => !placed.has(id));
    if (rest.length) h += this.spellGrid(box, rest, found, h);
    box.setContentHeight(h);
  }

  /** Filter popup: house, runes used, statuses. Applies when it closes. */
  private filterPopup(): void {
    const f = spellView.filter;
    const before = JSON.stringify(f);
    const toggle = (list: string[], id: string): boolean => {
      const i = list.indexOf(id);
      if (i >= 0) list.splice(i, 1);
      else list.push(id);
      return i < 0;
    };
    const chips: (Container & { set: (on: boolean) => void })[] = [];
    const heading = (box: Container, text: string, y: number, note?: string): number => {
      const h = headText(text, 22);
      h.anchor.set(0, 0);
      h.position.set(0, y);
      box.addChild(h);
      if (note) {
        const t = bodyText(note, 13, C.textDim, { fontWeight: '600' });
        t.anchor.set(0, 0);
        t.position.set(h.width + 10, y + 6);
        box.addChild(t);
      }
      return y + 28;
    };
    const grid = (box: Container, ids: string[], list: string[], cols: number, ch: number, y: number, w: number, make: (id: string, cw: number) => [string | undefined, Container | undefined]): number => {
      const gap = 6;
      const cw = (w - gap * (cols - 1)) / cols;
      ids.forEach((id, i) => {
        const [label, pic] = make(id, cw);
        const k = chip(cw, ch, list.includes(id), label, pic, 12);
        k.position.set((i % cols) * (cw + gap), y + Math.floor(i / cols) * (ch + gap));
        k.on('pointertap', (e) => {
          e.stopPropagation();
          k.set(toggle(list, id));
        });
        chips.push(k);
        box.addChild(k);
      });
      return y + Math.ceil(ids.length / cols) * (ch + gap);
    };
    popup(
      this,
      (box, w) => {
        let y = heading(box, 'House', 0);
        y = grid(box, HOUSE_ORDER, f.houses, 5, 50, y, w, (h, cw) => {
          if (h === 'neutral') {
            const g = new Graphics().circle(0, 0, 11).fill(0x6a6058).stroke({ width: 2, color: 0x120a07 });
            g.position.set(cw / 2, 18);
            return ['Neutral', g];
          }
          const cr = crest(h, 22);
          cr.position.set(cw / 2, 18);
          return [h[0].toUpperCase() + h.slice(1), cr];
        });
        y = heading(box, 'Runes used', y + 6, 'has every rune picked');
        y = grid(box, RUNES.map((r) => r.id), f.runes, 7, 50, y, w, (r, cw) => {
          const ic = icon(`rune_${r}`, 30);
          ic.position.set(cw / 2, 19);
          return [RUNE_BY_ID[r]?.name ?? r, ic];
        });
        y = heading(box, 'Statuses', y + 6, 'applies or gives any picked');
        y = grid(box, STATUS_FILTERS, f.statuses, 5, 44, y, w, (st, cw) => {
          const s = new Sprite(iconFor(st));
          s.anchor.set(0.5);
          s.width = s.height = 22;
          s.position.set(cw / 2, 15);
          return [STATUSES[st]?.name ?? st, s];
        });
        return y;
      },
      [
        {
          label: 'Clear all',
          onTap: () => {
            f.houses.length = f.runes.length = f.statuses.length = 0;
            this.refreshSpells();
          },
        },
        { label: 'Done', tone: 'gold' },
      ],
      () => {
        if (JSON.stringify(f) !== before) requestAnimationFrame(() => !this.destroyed && this.refreshSpells());
      },
    );
  }

  /** Materials, runes and relics: 4 framed tiles per row. */
  private iconGrid(box: ScrollBox, ids: string[], have: Set<string>, tab: Tab): number {
    const cols = 4;
    const gap = 6;
    const w = this.W - 24;
    const tw = (w - gap * (cols - 1)) / cols;
    const th = 100;
    const tile = (id: string): Container => {
      const found = have.has(id);
      const t = new Container();
      t.addChild(paintedPanel(tw, th, 'dark', 16) ?? new Graphics().roundRect(0, 0, tw, th, 8).fill(0x1a1410).stroke({ width: 1.5, color: C.gold }));
      const pic = this.pic(id, 50, tab);
      pic.position.set(tw / 2, 40);
      if (!found) silhouette(pic);
      t.addChild(pic);
      const name = bodyText(found ? this.nameOf(id, tab) : '???', 14, found ? 0xfff0d0 : 0x8a7a68, {
        fontWeight: '600',
        align: 'center',
        wordWrap: true,
        wordWrapWidth: tw - 18,
        lineHeight: 15,
      });
      name.anchor.set(0.5, 0);
      name.position.set(tw / 2, 70);
      if (name.height > 26) name.scale.set(26 / name.height);
      t.addChild(name);
      t.eventMode = 'static';
      t.cursor = 'pointer';
      t.on('pointertap', () => {
        if (!box.dragged()) this.detail(id, found, tab);
      });
      return t;
    };
    // each row of tiles is built the first time it scrolls near view
    for (let r = 0; r * cols < ids.length; r++) {
      box.addLazy(0, r * (th + gap), th, () => {
        const row = new Container();
        ids.slice(r * cols, r * cols + cols).forEach((id, k) => {
          const t = tile(id);
          t.x = k * (tw + gap);
          row.addChild(t);
        });
        return row;
      });
    }
    return Math.ceil(ids.length / cols) * (th + gap);
  }

  /** Spells: small cards, or a card back for ones not found. */
  private spellGrid(box: ScrollBox, ids: string[], have: Set<string>, y0 = 0): number {
    const cols = 4;
    const gap = 8;
    const w = this.W - 24;
    const cw = (w - gap * (cols - 1)) / cols;
    const sc = cw / CARD_SIZE.w;
    const ch = CARD_SIZE.h * sc;
    const card = (id: string): Container => {
      const found = have.has(id);
      let v: Container;
      if (found) v = cardSprite(id, sc);
      else if (isMasteryHouseCard(id) || ORIGIN_OF[id]) {
        v = cardSprite(id, sc);
        v.alpha = 0.4;
      } else {
        v = new Container();
        const back = new Sprite(artT('card_back'));
        back.anchor.set(0.5);
        back.width = cw;
        back.height = ch;
        back.alpha = 0.55;
        v.addChild(back);
        const q = headText('?', 30, { fill: 0x8a7a68 });
        v.addChild(q);
      }
      // gold chevron on the bottom right corner (Khen 2026-12-16): the next Mastery level can be bought now
      // (on a wrapper: the card sprite itself is scaled and pivoted)
      if (found) {
        const o = new Container();
        o.addChild(v);
        const a = upgradeArrow(Math.round(cw * 0.32));
        a.position.set(cw / 2 - cw * 0.12, ch / 2 - cw * 0.12);
        a.visible = this.canUpgrade(id);
        o.addChild(a);
        this.arrows.push([id, a]);
        v = o;
      }
      v.eventMode = 'static';
      v.cursor = 'pointer';
      v.on('pointertap', () => {
        if (box.dragged()) return;
        if (found) this.spellDetail(id);
        else if (isMasteryHouseCard(id)) popup(this, (b, bw) => this.textBlock(b, bw, cardDef(id)?.name ?? 'House card', 'Buy this house card in the Store to use it and to master it.'), [{ label: 'Close' }]);
        else if (ORIGIN_OF[id]) popup(this, (b, bw) => this.textBlock(b, bw, cardDef(id)?.name ?? 'Origin card', `Unlock ${ORIGINS[ORIGIN_OF[id]]?.name ?? 'this origin'} in the Store.`), [{ label: 'Close' }]);
        else popup(this, (b, bw) => this.textBlock(b, bw, 'Unknown spell', 'Combine two runes in the spellbook during a run to discover it. Grand Spells need three runes and their recipe from the Store.'), [{ label: 'Close' }]);
      });
      return v;
    };
    // a row of cards is built the first time it scrolls near view: opening the tab
    // costs only the rows on screen, not all 105 (or 60) cards
    for (let r = 0; r * cols < ids.length; r++) {
      box.addLazy(0, y0 + r * (ch + gap), ch, () => {
        const row = new Container();
        ids.slice(r * cols, r * cols + cols).forEach((id, k) => {
          const v = card(id);
          v.position.set(k * (cw + gap) + cw / 2, ch / 2);
          row.addChild(v);
        });
        return row;
      });
    }
    return Math.ceil(ids.length / cols) * (ch + gap);
  }

  /** Whether a found card's next Mastery level has its XP and the COIN for it. */
  private canUpgrade(id: string): boolean {
    const def = cardDef(id);
    return !!def && canHaveMastery(def) && masteryState(def) === 'buy';
  }

  /** After a purchase (COIN went down, a level went up): show or hide every chevron again. */
  private refreshArrows(): void {
    this.arrows = this.arrows.filter(([, a]) => !a.destroyed);
    for (const [id, a] of this.arrows) a.visible = this.canUpgrade(id);
  }

  private pic(id: string, size: number, tab: Tab = this.tab): Container {
    if (tab === 'mats') return matIcon(id, size);
    if (tab === 'runes') return icon(`rune_${id}`, size);
    if (tab === 'potions') return potionIcon(id, size * 1.1);
    const s = new Sprite(relicTex(id));
    s.anchor.set(0.5);
    s.width = s.height = size;
    return s;
  }

  private nameOf(id: string, tab: Tab = this.tab): string {
    if (tab === 'mats') return MAT_BY_ID[id]?.name ?? id;
    if (tab === 'runes') return RUNE_BY_ID[id]?.name ?? id;
    if (tab === 'potions') return POTION_BY_ID[id]?.name ?? id;
    return RELIC_BY_ID[id]?.name ?? id;
  }

  /** A title and a paragraph in a popup box. Returns its height. */
  private textBlock(box: Container, w: number, title: string, text: string, pic?: Container): number {
    let y = 0;
    if (pic) {
      pic.position.set(w / 2, 38);
      box.addChild(pic);
      y = 84;
    }
    const t = headText(title, 30);
    t.position.set(w / 2, y + 16);
    if (t.width > w) t.scale.set(w / t.width);
    box.addChild(t);
    const b = richBody(text, 16, C.text, { wordWrapWidth: w, align: 'center', lineHeight: 21 });
    b.pivot.x = w / 2;
    b.position.set(w / 2, y + 40);
    box.addChild(b);
    return b.y + b.height;
  }

  private detail(id: string, found: boolean, tab: Tab = this.tab): void {
    const pic = this.pic(id, 72, tab);
    if (!found) {
      silhouette(pic);
      const how =
        tab === 'mats'
          ? 'Gather it at a gathering spot or win it in a fight to add it here.'
          : tab === 'runes'
            ? 'Craft it from materials in the spellbook during a run to add it here.'
            : tab === 'potions'
              ? 'Get it from an elite, a boss, a shop or an event during a run to add it here.'
              : 'Win it from an elite or boss, or craft it at a rest site, to add it here.';
      popup(this, (b, w) => this.textBlock(b, w, 'Not found yet', how, pic), [{ label: 'Close' }]);
      return;
    }
    let text = '';
    if (tab === 'mats') {
      const m = MAT_BY_ID[id];
      const r = RUNE_BY_ID[m.rune];
      text = `${m.look}.\n${r ? `Crafts the ${r.name} rune.` : id === 'house_thread' ? 'Two of it and any base material craft your house rune.' : id === 'moonsilver' ? 'Needed for the rare Time and Void runes.' : ''}`;
    } else if (tab === 'runes') text = runeText(RUNE_BY_ID[id]);
    else if (tab === 'potions') {
      const p = POTION_BY_ID[id];
      text = `${p.text}\n\n${p.rarity[0].toUpperCase()}${p.rarity.slice(1)} potion · ${p.kind === 'throw' ? 'thrown at the enemy' : 'drunk'} · free, one use`;
    } else {
      const r = RELIC_BY_ID[id];
      text = `${r.text}\n\n${r.rarity[0].toUpperCase()}${r.rarity.slice(1)} relic`;
    }
    popup(this, (b, w) => this.textBlock(b, w, this.nameOf(id, tab), text, pic), [{ label: 'Close' }]);
  }

  /** A spell with its evolutions (the spell upgrades it earns by being used). */
  private spellDetail(id: string): void {
    const def = cardDef(id);
    popup(
      this,
      (box, w) => {
        // a smaller card on short screens, so Mastery and the upgrades fit with the buttons
        const sc = Math.min(this.H < 760 && canHaveMastery(def) ? 0.22 : 0.3, (w * 0.4) / CARD_SIZE.w);
        const v = cardSprite(id, sc);
        v.position.set((CARD_SIZE.w * sc) / 2, (CARD_SIZE.h * sc) / 2);
        v.eventMode = 'static';
        v.cursor = 'pointer';
        v.on('pointertap', (e) => {
          e.stopPropagation();
          inspectCard(this, id);
        });
        box.addChild(v);
        const x = CARD_SIZE.w * sc + 12;
        const n = headText(def.name, 26);
        n.anchor.set(0, 0);
        n.position.set(x, 0);
        if (n.width > w - x) n.scale.set((w - x) / n.width);
        box.addChild(n);
        const rs = (def.runes ?? []).map((r) => RUNE_BY_ID[r]?.name).join(' + ');
        const kindLine = def.runes?.length ? `${rs}\n${def.grand ? 'Grand Spell' : 'Spell'}` : ORIGIN_OF[id] ? `${ORIGINS[ORIGIN_OF[id]]?.name ?? ''} card` : MASTERY_CARDS.includes(id) && !isMasteryHouseCard(id) ? 'Starter card' : 'House card';
        const top = bodyText(`${kindLine} · tap the card for details`, 14, C.textDim, {
          wordWrap: true,
          wordWrapWidth: w - x,
          lineHeight: 19,
        });
        top.position.set(x, 34);
        box.addChild(top);
        let y = CARD_SIZE.h * sc + 12;
        // evolutions first: the real cards side by side, Power path then Flow path
        y = this.upgradeStrip(box, w, id, y);
        y = this.masteryBlock(box, w, def, y + 10);
        return y;
      },
      this.masteryButtons(def),
    );
  }

  /** The card at every upgrade level, in a strip that scrolls sideways (Khen 2026-12-23). Tap one to see it big. */
  private upgradeStrip(box: Container, w: number, id: string, y: number): number {
    const stages = [
      ['2', 'Lv II'],
      ['3a', 'Lv III Power'],
      ['4a', 'Lv IV Power'],
      ['3b', 'Lv III Flow'],
      ['4b', 'Lv IV Flow'],
    ].filter(([tag]) => cardDef(`${id}@${tag}`));
    if (!stages.length) return y;
    const h = headText('Upgrades', 22);
    h.anchor.set(0, 0);
    h.position.set(0, y);
    box.addChild(h);
    y += 32;
    // about two and a half cards across, so the cut one shows there is more to the side
    const gap = 12;
    const cw = Math.min(this.H < 640 ? 100 : this.H < 760 ? 118 : 136, (w - gap * 2) / 2.4);
    const sc = cw / CARD_SIZE.w;
    const ch = CARD_SIZE.h * sc;
    const stripH = ch + 36;
    const strip = new HScrollBox(w, stripH, 8);
    strip.position.set(0, y);
    stages.forEach(([tag, label], i) => {
      const v = cardSprite(`${id}@${tag}`, sc);
      v.position.set(i * (cw + gap) + cw / 2, ch / 2);
      v.eventMode = 'static';
      v.cursor = 'pointer';
      v.on('pointertap', (e) => {
        e.stopPropagation();
        if (!strip.dragged()) inspectCard(this, `${id}@${tag}`);
      });
      const t = bodyText(label, 14, C.gold, { fontWeight: '600' });
      t.anchor.set(0.5, 0);
      t.position.set(v.x, ch + 6);
      strip.inner.addChild(v, t);
    });
    strip.setContentWidth(stages.length * (cw + gap) - gap);
    box.addChild(strip);
    return y + stripH;
  }

  /** Spell Mastery in the detail popup: level, pips, passive now, and what the next level gives. */
  private masteryBlock(box: Container, w: number, def: CardDef, y: number): number {
    if (!canHaveMastery(def)) return y;
    const lv = masteryLevel(def.id);
    const h = headText(`Mastery M${lv}`, 22);
    h.anchor.set(0, 0);
    h.position.set(0, y);
    box.addChild(h);
    const pips = bodyText(masteryPips(lv), 16, C.gold, { letterSpacing: 2 });
    pips.position.set(h.width + 12, y + 4);
    box.addChild(pips);
    y += 30;
    if (lv < MASTERY.max_level) {
      const bar = masteryXpBarView(masteryXp(def.id), lv, Math.min(w, 360));
      bar.position.set(Math.min(w, 360) / 2, y);
      box.addChild(bar);
      y += bar.height + 10;
    }
    const add = (label: string, text: string, color: number, textColor: number = C.text): void => {
      if (label) {
        const lt = bodyText(label.toUpperCase(), 12, color, { fontWeight: '600', letterSpacing: 1 });
        lt.position.set(0, y);
        box.addChild(lt);
        y += 16;
      }
      const line = richBody(text, 14, textColor, { wordWrapWidth: w, lineHeight: 18 });
      line.position.set(0, y);
      box.addChild(line);
      y += line.height + 6;
    };
    if (lv > 0) add('Now', masteryText(def, lv), C.gold);
    if (lv < MASTERY.max_level) {
      add('', masteryNextText(def, lv + 1), MASTERY_BLUE, MASTERY_BLUE);
    }
    return y + 8;
  }

  /** The popup's buttons: Master (next level for COIN) when the card can have Mastery, then Close. */
  private masteryButtons(def: CardDef): { label: string; tone?: 'gold' | 'dark'; enabled?: boolean; onTap?: () => void }[] {
    if (!canHaveMastery(def)) return [{ label: 'Close' }];
    const st = masteryState(def);
    if (st === 'max') return [{ label: 'Close' }];
    const cost = masteryCost(def, masteryLevel(def.id));
    return [
      {
        label: st === 'xp' ? 'Master (needs XP)' : `Master · ${cost} COIN`,
        tone: 'gold',
        enabled: st === 'buy',
        onTap: () => {
          if (buyMastery(def)) {
            sfx('coin');
            this.refreshArrows();
            this.spellDetail(def.id);
          }
        },
      },
      { label: 'Close' },
    ];
  }
}

function runeText(r: RuneDef): string {
  const kind = r.group === 'house' ? 'House rune' : r.group === 'rare' ? 'Rare rune' : 'Base rune';
  return `${kind} · ${r.trait}\nIn battle: ${r.battle}\nIn events: ${r.event}`;
}
