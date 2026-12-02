// The Library (title screen): every material, rune, spell, relic and potion you have
// found in any run, with what it does. Ones not found yet are silhouettes.

import { Container, Graphics, Sprite } from 'pixi.js';
import { GRAND_SPELLS, RELIC_BY_ID, SPELLS, cardDef } from '../../game/data';
import { MATERIALS, RUNES, RUNE_BY_ID, MAT_BY_ID, spellbook, type RuneDef } from '../../game/craft';
import { SPELL_STEPS } from '../../game/evolve';
import { SUPPORTED_RELICS } from '../../game/run';
import { meta } from '../../game/meta';
import { T as artT } from '../assets';
import { richBody } from '../richText';
import { C, bodyText, headText } from '../theme';
import { CARD_SIZE, SCREEN_BG, cardSprite, relicTex, type Ctx } from './kit';
import { icon, matIcon } from './Spellbook';
import { inspectCard } from './overlays';
import { PageScreen, ScrollBox, popup, silhouette, tabRow } from './widgets';
import { paintedPanel } from '../uiArt';
import { POTIONS, POTION_BY_ID } from '../../game/potions';
import { potionIcon } from '../potionArt';

type Tab = 'mats' | 'runes' | 'spells' | 'relics' | 'potions';
const TABS: [Tab, string][] = [
  ['mats', 'Materials'],
  ['runes', 'Runes'],
  ['spells', 'Spells'],
  ['relics', 'Relics'],
  ['potions', 'Potions'],
];

/** What the Library counts as found: what meta saw, plus runes inside known spells. */
export function libraryFound(): { mats: Set<string>; runes: Set<string>; spells: Set<string>; relics: Set<string>; potions: Set<string> } {
  const m = meta();
  const spells = new Set(spellbook());
  const runes = new Set(m.found.runes);
  for (const id of spells) for (const r of cardDef(id)?.runes ?? []) runes.add(r);
  return { mats: new Set(m.found.mats), runes, spells, relics: new Set(m.found.relics), potions: new Set(m.found.potions ?? []) };
}

export class LibraryScene extends PageScreen {
  private tab: Tab = 'mats';

  constructor(ctx: Ctx, onExit: () => void) {
    super(ctx, SCREEN_BG.library, onExit, 0.6);
    this.build();
  }

  private headY = 0;

  build(): void {
    this.clear();
    this.headY = this.header('Library');
    this.show();
    // the other tabs are built in the background so switching is instant
    this.warmLater(
      TABS.flatMap(([t], i): [string, string, (c: Container) => void][] => [
        ['tabs', t, (c) => this.tabs(c, i)],
        ['tab', t, (c) => this.tabBody(c, t)],
      ]),
    );
  }

  private show(): void {
    this.pane('tabs', this.tab, (c) => this.tabs(c, TABS.findIndex(([t]) => t === this.tab)));
    this.pane('tab', this.tab, (c) => this.tabBody(c, this.tab));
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

  private tabBody(c: Container, tab: Tab): void {
    const y = this.headY;
    const f = libraryFound();
    const lists: Record<Tab, string[]> = {
      mats: MATERIALS.map((m) => m.id),
      runes: RUNES.map((r) => r.id),
      spells: [...SPELLS, ...GRAND_SPELLS].map((s) => s.id),
      relics: [...new Set([...SUPPORTED_RELICS, ...f.relics])].filter((id) => RELIC_BY_ID[id]),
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
    const total = tab === 'spells' ? this.spellGrid(box, sorted, have.spells) : this.iconGrid(box, sorted, have[tab], tab);
    box.setContentHeight(total);
  }

  /** Materials, runes and relics: 4 framed tiles per row. */
  private iconGrid(box: ScrollBox, ids: string[], have: Set<string>, tab: Tab): number {
    const cols = 4;
    const gap = 6;
    const w = this.W - 24;
    const tw = (w - gap * (cols - 1)) / cols;
    const th = 100;
    ids.forEach((id, i) => {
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
      t.position.set((i % cols) * (tw + gap), Math.floor(i / cols) * (th + gap));
      t.eventMode = 'static';
      t.cursor = 'pointer';
      t.on('pointertap', () => {
        if (!box.dragged()) this.detail(id, found, tab);
      });
      box.inner.addChild(t);
    });
    return Math.ceil(ids.length / cols) * (th + gap);
  }

  /** Spells: small cards, or a card back for ones not found. */
  private spellGrid(box: ScrollBox, ids: string[], have: Set<string>): number {
    const cols = 4;
    const gap = 8;
    const w = this.W - 24;
    const cw = (w - gap * (cols - 1)) / cols;
    const sc = cw / CARD_SIZE.w;
    const ch = CARD_SIZE.h * sc;
    ids.forEach((id, i) => {
      const found = have.has(id);
      let v: Container;
      if (found) v = cardSprite(id, sc);
      else {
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
      v.position.set((i % cols) * (cw + gap) + cw / 2, Math.floor(i / cols) * (ch + gap) + ch / 2);
      v.eventMode = 'static';
      v.cursor = 'pointer';
      v.on('pointertap', () => {
        if (box.dragged()) return;
        if (found) this.spellDetail(id);
        else popup(this, (b, bw) => this.textBlock(b, bw, 'Unknown spell', 'Combine two runes in the spellbook during a run to discover it. Grand Spells need three runes and their recipe from the Store.'), [{ label: 'Close' }]);
      });
      box.inner.addChild(v);
    });
    return Math.ceil(ids.length / cols) * (ch + gap);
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
        const sc = Math.min(0.3, (w * 0.4) / CARD_SIZE.w);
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
        const top = bodyText(`${rs}\n${def.grand ? 'Grand Spell' : 'Spell'} · tap the card for details`, 14, C.textDim, {
          wordWrap: true,
          wordWrapWidth: w - x,
          lineHeight: 19,
        });
        top.position.set(x, 34);
        box.addChild(top);
        // evolutions
        let y = CARD_SIZE.h * sc + 12;
        const h = headText('Upgrades', 22);
        h.anchor.set(0, 0);
        h.position.set(0, y);
        box.addChild(h);
        y += 28;
        const stages: [string, string][] = [
          ['2', `After ${SPELL_STEPS[0]} uses`],
          ['3a', `After ${SPELL_STEPS[1]} uses, pick a path`],
          ['3b', ''],
          ['4a', `After ${SPELL_STEPS[2]} uses`],
          ['4b', ''],
        ];
        for (const [tag, when] of stages) {
          const d = cardDef(`${id}@${tag}`);
          if (!d) continue;
          if (when) {
            const wt = bodyText(when.toUpperCase(), 12, C.gold, { fontWeight: '600', letterSpacing: 1 });
            wt.position.set(0, y);
            box.addChild(wt);
            y += 16;
          }
          const line = richBody(`${d.name}: ${d.text}`, 14, C.text, { wordWrapWidth: w, lineHeight: 18 });
          line.position.set(0, y);
          box.addChild(line);
          y += line.height + 6;
        }
        return y;
      },
      [{ label: 'Close' }],
    );
  }
}

function runeText(r: RuneDef): string {
  const kind = r.group === 'house' ? 'House rune' : r.group === 'rare' ? 'Rare rune' : 'Base rune';
  return `${kind} · ${r.trait}\nIn battle: ${r.battle}\nIn events: ${r.event}`;
}
