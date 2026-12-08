// The Bestiary (title screen): every monster and boss, by year. A foe's page
// opens once you meet it in a fight, and its battle tip once you beat it.

import { Container, Graphics } from 'pixi.js';
import bestiaryJson from '../../../data/bestiary.json';
import configJson from '../../../data/config.json';
import { ENEMIES, FAMILIARS, FAMILIAR_BY_ID } from '../../game/data';
import { familiarBadge, everyText } from '../familiarArt';
import { meta } from '../../game/meta';
import { T, has } from '../assets';
import { C, bodyText, headText } from '../theme';
import { SCREEN_BG, type Ctx } from './kit';
import { ENEMY_ORDER } from '../GalleryScene';
import { PageScreen, ScrollBox, fitSprite, popup } from './widgets';
import { paintedPanel } from '../uiArt';

const LORE = bestiaryJson as unknown as Record<string, { lore: string; tip: string }>;
/** Year names from config.json's acts list. */
const ACTS = (configJson as unknown as { acts: { act: number; name: string; location: string }[] }).acts;
const TIER: Record<string, string> = { normal: 'Monster', elite: 'Elite', boss: 'Boss' };

export class BestiaryScene extends PageScreen {
  private scrollY = 0;
  constructor(ctx: Ctx, onExit: () => void) {
    super(ctx, SCREEN_BG.bestiary, onExit, 0.6);
    this.build();
  }

  build(): void {
    this.clear();
    const y = this.header('Bestiary');
    const m = meta();
    const seen = new Set(m.seen);
    const beaten = new Set(m.beaten);
    const line = bodyText(`${seen.size} / ${ENEMY_ORDER.length} met · ${beaten.size} beaten`, 15, C.textDim, { fontWeight: '600', letterSpacing: 1 });
    line.anchor.set(0.5);
    line.position.set(this.W / 2, y + 16);
    this.body.addChild(line);
    const ly = y + 32;
    const box = new ScrollBox(this.W - 24, this.H - ly - 8);
    box.position.set(12, ly);
    this.body.addChild(box);
    const cols = 3;
    const gap = 8;
    const w = this.W - 24;
    const tw = (w - gap * (cols - 1)) / cols;
    const th = 138;
    let cy = 0;
    const acts = [...new Set(ENEMY_ORDER.map((id) => ENEMIES[id].act))];
    for (const act of acts) {
      const a = ACTS.find((x) => x.act === act);
      const head = headText(a ? `${a.name} · ${a.location}` : `Year ${act}`, 22);
      head.anchor.set(0, 0.5);
      head.position.set(4, cy + 16);
      if (head.width > w - 8) head.scale.set((w - 8) / head.width);
      box.inner.addChild(head);
      cy += 34;
      const ids = ENEMY_ORDER.filter((id) => ENEMIES[id].act === act);
      ids.forEach((id, i) => {
        const e = ENEMIES[id];
        const met = seen.has(id);
        const won = beaten.has(id);
        const t = new Container();
        const boss = e.tier === 'boss';
        t.addChild(
          paintedPanel(tw, th, boss && met ? 'highlight' : 'dark', 16) ??
            new Graphics().roundRect(0, 0, tw, th, 8).fill(0x1a1410).stroke({ width: 1.5, color: C.gold }),
        );
        if (met && has(`enemy_${id}`)) {
          const s = fitSprite(T(`enemy_${id}`), 74);
          s.position.set(tw / 2, 48);
          t.addChild(s);
        } else {
          const q = headText('?', 54, { fill: 0x5a4a3a });
          q.position.set(tw / 2, 48);
          t.addChild(q);
        }
        const name = bodyText(met ? e.name : '???', 14, met ? 0xfff0d0 : 0x8a7a68, { fontWeight: '600' });
        name.anchor.set(0.5, 0);
        name.position.set(tw / 2, 92);
        // one line, shrunk to fit the frame
        if (name.width > tw - 20) name.scale.set((tw - 20) / name.width);
        t.addChild(name);
        const tag = bodyText(won ? 'BEATEN' : met ? 'MET' : TIER[e.tier].toUpperCase(), 11, won ? 0x9ae07a : met ? C.goldLight : 0x6a5a4a, {
          fontWeight: '600',
          letterSpacing: 1,
        });
        tag.anchor.set(0.5, 0);
        tag.position.set(tw / 2, th - 21);
        t.addChild(tag);
        t.position.set((i % cols) * (tw + gap), cy + Math.floor(i / cols) * (th + gap));
        t.eventMode = 'static';
        t.cursor = 'pointer';
        t.on('pointertap', () => {
          if (box.dragged()) return;
          this.scrollY = -box.inner.y;
          this.detail(id, met, won);
        });
        box.inner.addChild(t);
      });
      cy += Math.ceil(ids.length / cols) * (th + gap) + 6;
    }
    // familiars: found only in a run (Year 1 Familiar Den, shops)
    const taken = new Set(m.familiars);
    const fh = headText(`Familiars · ${taken.size} / ${FAMILIARS.length} taken`, 22);
    fh.anchor.set(0, 0.5);
    fh.position.set(4, cy + 16);
    if (fh.width > w - 8) fh.scale.set((w - 8) / fh.width);
    box.inner.addChild(fh);
    cy += 34;
    FAMILIARS.forEach((f, i) => {
      const t = new Container();
      const had = taken.has(f.id);
      t.addChild(paintedPanel(tw, th, had ? 'highlight' : 'dark', 16) ?? new Graphics().roundRect(0, 0, tw, th, 8).fill(0x1a1410).stroke({ width: 1.5, color: C.gold }));
      const b = familiarBadge(f.id, 70);
      b.position.set(tw / 2, 48);
      t.addChild(b);
      const name = bodyText(f.name, 14, 0xfff0d0, { fontWeight: '600' });
      name.anchor.set(0.5, 0);
      name.position.set(tw / 2, 92);
      if (name.width > tw - 20) name.scale.set((tw - 20) / name.width);
      t.addChild(name);
      const tag = bodyText(had ? 'TAKEN' : 'FAMILIAR', 11, had ? 0x9ae07a : 0x6a5a4a, { fontWeight: '600', letterSpacing: 1 });
      tag.anchor.set(0.5, 0);
      tag.position.set(tw / 2, th - 21);
      t.addChild(tag);
      t.position.set((i % cols) * (tw + gap), cy + Math.floor(i / cols) * (th + gap));
      t.eventMode = 'static';
      t.cursor = 'pointer';
      t.on('pointertap', () => {
        if (box.dragged()) return;
        this.scrollY = -box.inner.y;
        this.familiar(f.id, had);
      });
      box.inner.addChild(t);
    });
    cy += Math.ceil(FAMILIARS.length / cols) * (th + gap) + 6;
    box.setContentHeight(cy);
    box.scrollTo(this.scrollY);
  }

  /** A familiar's page: what it does and where to find one. */
  private familiar(id: string, had: boolean): void {
    const f = FAMILIAR_BY_ID[id];
    popup(
      this,
      (box, w) => {
        const b = familiarBadge(id, 140);
        b.position.set(w / 2, 72);
        box.addChild(b);
        let y = 160;
        const n = headText(f.name, 30);
        n.position.set(w / 2, y);
        if (n.width > w) n.scale.set(w / n.width);
        box.addChild(n);
        y += 22;
        const when = everyText(f.every);
        const sub = bodyText(`Familiar${when ? ` · acts ${when}` : ''}${had ? ' · taken' : ''}`, 14, C.gold, { fontWeight: '600', letterSpacing: 1 });
        sub.anchor.set(0.5, 0);
        sub.position.set(w / 2, y);
        box.addChild(sub);
        y += 26;
        const text = `${f.text}\n\n${f.look}.\n\nFound only during a run: the Familiar Den just before the Year 1 elites, or a shop (100 gold). You keep one familiar at a time; a new one replaces it.`;
        const t = bodyText(text, 16, C.text, { wordWrap: true, wordWrapWidth: w, align: 'center', lineHeight: 21 });
        t.anchor.set(0.5, 0);
        t.position.set(w / 2, y);
        box.addChild(t);
        return y + t.height;
      },
      [{ label: 'Close' }],
    );
  }

  private detail(id: string, met: boolean, won: boolean): void {
    const e = ENEMIES[id];
    const lore = LORE[id];
    const a = ACTS.find((x) => x.act === e.act);
    popup(
      this,
      (box, w) => {
        let y = 0;
        if (met && has(`enemy_${id}`)) {
          const s = fitSprite(T(`enemy_${id}`), 150);
          s.position.set(w / 2, 75);
          box.addChild(s);
        } else {
          const q = headText('?', 90, { fill: 0x5a4a3a });
          q.position.set(w / 2, 75);
          box.addChild(q);
        }
        y = 160;
        const n = headText(met ? e.name : 'Unknown foe', 30);
        n.position.set(w / 2, y);
        if (n.width > w) n.scale.set(w / n.width);
        box.addChild(n);
        y += 22;
        const sub = bodyText(`${TIER[e.tier]} · ${a?.name ?? `Year ${e.act}`}${met ? ` · ${e.hp} HP${e.start_armor ? ` + ${e.start_armor} Armor` : ''}` : ''}`, 14, C.gold, { fontWeight: '600', letterSpacing: 1 });
        sub.anchor.set(0.5, 0);
        sub.position.set(w / 2, y);
        box.addChild(sub);
        y += 26;
        const text = met
          ? `${lore?.lore ?? ''}${won && lore?.tip ? `\n\nTip: ${lore.tip}` : '\n\nBeat it once to learn a battle tip.'}`
          : 'You have not met this foe yet. Its page opens the first time you fight it.';
        const b = bodyText(text, 16, C.text, { wordWrap: true, wordWrapWidth: w, align: 'center', lineHeight: 21 });
        b.anchor.set(0.5, 0);
        b.position.set(w / 2, y);
        box.addChild(b);
        return y + b.height;
      },
      [{ label: 'Close' }],
    );
  }
}
