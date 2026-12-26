// The Bestiary (title screen): a landing page with two big buttons, Enemies
// and Familiars, each opening its own list. Enemies: every monster and boss,
// by year; a foe's page opens once you meet it in a fight, and its battle tip
// once you beat it. A boss's page also shows its storyline looks. Familiars: all of them, marked once taken in a run.
// Back from a list returns to the landing page, back from there to the title.

import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import bestiaryJson from '../../../data/bestiary.json';
import configJson from '../../../data/config.json';
import { ENEMIES, FAMILIARS, FAMILIAR_BY_ID, STATUSES, familiarAt } from '../../game/data';
import { enemyTraits } from '../../game/traits';
import type { FamiliarStage } from '../../game/types';
import { chip } from './LibraryScene';
import { familiarBadge, everyText, serialText, stageSymbol } from '../familiarArt';
import { buyFamiliarEvo, familiarEvoState, familiarForm, familiarKnown, setFamiliarForm, setShowcase, showcase, familiarUnlocked, familiarXp, meta, timesPicked } from '../../game/meta';
import { FAMILIAR_MAX_STAGE, STAGE_COLOR, familiarEvoCost, stageColor } from '../../game/familiarEvo';
import { familiarXpBarView } from '../masteryBox';
import { sfx } from '../../audio/audio';
import { T, freeOneOff, has, loadOneOff } from '../assets';
import { enemyLooks } from '../storyArt';
import { C, bodyText, headText } from '../theme';
import { showFamiliarEvolve } from './FamiliarEvolve';
import { SCREEN_BG, type Ctx } from './kit';
import { ENEMY_ORDER } from '../GalleryScene';
import { PageScreen, ScrollBox, fitSprite, popup } from './widgets';
import { paintedPanel } from '../uiArt';
import { upgradeArrow } from '../upgradeArrow';
import { richBody } from '../richText';
import { familiarStageLine } from '../../game/familiarText';

const LORE = bestiaryJson as unknown as Record<string, { lore: string; tip: string }>;
/** Year names from config.json's acts list. */
const ACTS = (configJson as unknown as { acts: { act: number; name: string; location: string }[] }).acts;
const TIER: Record<string, string> = { normal: 'Monster', elite: 'Elite', boss: 'Boss' };

/** The landing page's last pictures, so each visit shows different ones. */
let lastFoe: string | undefined;
let lastPal: string | undefined;

/** A random id from the list, not the last one shown when there is another. */
function pickOther(ids: string[], last?: string): string | undefined {
  const pool = ids.length > 1 ? ids.filter((id) => id !== last) : ids;
  return pool[Math.floor(Math.random() * pool.length)];
}

type View = 'home' | 'enemies' | 'familiars';

export class BestiaryScene extends PageScreen {
  private view: View = 'home';
  /** Scroll position of each list, kept while you look at a foe or go back to the landing page. */
  private scroll: Record<Exclude<View, 'home'>, number> = { enemies: 0, familiars: 0 };
  /** `familiar`: open on the Familiars list with that familiar's page up (a title screen showcase tap). */
  constructor(ctx: Ctx, onExit: () => void, familiar?: string) {
    super(ctx, SCREEN_BG.bestiary, onExit, 0.6);
    if (familiar && FAMILIAR_BY_ID[familiar]) this.view = 'familiars';
    this.build();
    if (familiar && FAMILIAR_BY_ID[familiar]) this.familiar(familiar, familiarKnown(familiar));
  }

  /** Phone back: a list goes back to the landing page, the landing page to the title. */
  override onBackKey(): void {
    if (this.view === 'home') this.onExit();
    else this.open('home');
  }

  private open(view: View): void {
    this.view = view;
    this.build();
  }

  build(): void {
    this.clear();
    if (this.view === 'enemies') this.enemies();
    else if (this.view === 'familiars') this.familiars();
    else this.home();
  }

  /** The landing page: two big buttons, each with a cut-out and its count. */
  private home(): void {
    const y = this.header('Bestiary');
    const m = meta();
    const ly = y + 24;
    const gap = 16;
    const w = Math.min(this.W - 40, 420);
    const h = Math.min(260, (this.H - ly - 24 - gap) / 2);
    // the enemy shown: a random foe met that has a painting, else the first foe with one
    const seen = new Set(m.seen);
    const withArt = ENEMY_ORDER.filter((id) => has(`enemy_${id}`));
    const foe = (lastFoe = pickOther(withArt.filter((id) => seen.has(id)), lastFoe)) ?? withArt[0];
    // a random familiar you have picked, in the form chosen on its page; '?' until then
    const pal = (lastPal = pickOther(FAMILIARS.map((f) => f.id).filter((id) => familiarKnown(id, m)), lastPal));
    const entries: { label: string; sub: string; art: (size: number) => Container; go: View }[] = [
      {
        label: 'Enemies',
        sub: `${seen.size} / ${ENEMY_ORDER.length} met · ${Object.keys(m.beaten).length} beaten`,
        art: (size) => (foe ? fitSprite(T(`enemy_${foe}`), size) : headText('?', size * 0.6)),
        go: 'enemies',
      },
      {
        label: 'Familiars',
        sub: `${FAMILIARS.filter((f) => familiarKnown(f.id, m)).length} / ${FAMILIARS.length} taken`,
        art: (size) => (pal ? familiarBadge(pal, size, familiarForm(pal, m)) : headText('?', size * 0.6)),
        go: 'familiars',
      },
    ];
    entries.forEach((e, i) => {
      const t = new Container();
      t.addChild(paintedPanel(w, h, 'open', 18) ?? new Graphics().roundRect(0, 0, w, h, 10).fill({ color: 0x0a070c, alpha: 0.6 }).stroke({ width: 2, color: C.gold }));
      const size = Math.min(h - 70, w * 0.6);
      const art = e.art(size);
      art.eventMode = 'none';
      art.position.set(w / 2, 14 + size / 2);
      t.addChild(art);
      const name = headText(e.label, 32);
      name.position.set(w / 2, h - 46);
      t.addChild(name);
      const sub = bodyText(e.sub, 14, C.goldLight, { fontWeight: '600', letterSpacing: 1 });
      sub.anchor.set(0.5, 0);
      sub.position.set(w / 2, h - 30);
      t.addChild(sub);
      t.position.set((this.W - w) / 2, ly + i * (h + gap));
      t.eventMode = 'static';
      t.cursor = 'pointer';
      t.on('pointertap', () => this.open(e.go));
      this.body.addChild(t);
    });
  }

  /** A list page: header with its own back (to the landing page), a count line and a scroll box. */
  private list(title: string, count: string): ScrollBox {
    const y = this.header(title, () => this.open('home'));
    const line = bodyText(count, 15, C.textDim, { fontWeight: '600', letterSpacing: 1 });
    line.anchor.set(0.5);
    line.position.set(this.W / 2, y + 16);
    this.body.addChild(line);
    const ly = y + 32;
    const box = new ScrollBox(this.W - 24, this.H - ly - 8);
    box.position.set(12, ly);
    this.body.addChild(box);
    return box;
  }

  private enemies(): void {
    const m = meta();
    const seen = new Set(m.seen);
    const box = this.list('Enemies', `${seen.size} / ${ENEMY_ORDER.length} met · ${Object.keys(m.beaten).length} beaten`);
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
        const wins = m.beaten[id] ?? 0;
        const won = wins > 0;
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
        const tag = bodyText(won ? `BEATEN x${wins}` : met ? 'MET' : TIER[e.tier].toUpperCase(), 11, won ? 0x9ae07a : met ? C.goldLight : 0x6a5a4a, {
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
          this.scroll.enemies = -box.inner.y;
          this.detail(id, met, wins);
        });
        box.inner.addChild(t);
      });
      cy += Math.ceil(ids.length / cols) * (th + gap) + 6;
    }
    box.setContentHeight(cy);
    box.scrollTo(this.scroll.enemies);
  }

  /** Familiars: found only in a run (Year 1 Familiar Den, shops). */
  private familiars(): void {
    const m = meta();
    const known = FAMILIARS.filter((f) => familiarKnown(f.id, m)).length;
    const box = this.list('Familiars', `${known} / ${FAMILIARS.length} taken · found only in a run`);
    const cols = 3;
    const gap = 8;
    const w = this.W - 24;
    const tw = (w - gap * (cols - 1)) / cols;
    const th = 138;
    const top = 4;
    const home = showcase(m);
    // one evolution line per row (Khen 2026-12-26): first, second and third form
    FAMILIARS.forEach((f, i) => {
      const had = familiarKnown(f.id, m);
      const evo = familiarUnlocked(f.id, m);
      const ready = had && familiarEvoState(f.id, m) === 'buy';
      const picks = timesPicked(f.id, m);
      box.addLazy(0, top + i * (th + gap), th, () => {
        const row = new Container();
        for (const st of [0, 1, 2] as const) {
          const t = this.formTile(f.id, st, tw, th, {
            open: had && st <= evo,
            ready: ready && st === evo + 1,
            home: home.some((x) => x.id === f.id && x.stage === st),
            tag: st > 0 || !had ? '' : picks ? `PICKED x${picks}` : 'TAKEN',
          });
          t.x = st * (tw + gap);
          t.on('pointertap', () => {
            if (box.dragged()) return;
            this.scroll.familiars = -box.inner.y;
            this.familiar(f.id, had, !had || st <= evo ? st : undefined);
          });
          row.addChild(t);
        }
        return row;
      });
    });
    box.setContentHeight(top + FAMILIARS.length * (th + gap) + 6);
    box.scrollTo(this.scroll.familiars);
  }

  /**
   * One form in the Familiars list. `open`: unlocked; else its black silhouette
   * with a small '?'. `ready`: it can be bought now (gold chevron). `home`: it
   * stands on the home screen (gold star).
   */
  private formTile(id: string, st: FamiliarStage, tw: number, th: number, o: { open: boolean; ready: boolean; home: boolean; tag: string }): Container {
    const t = new Container();
    t.label = `form-${id}-${st}`;
    t.eventMode = 'static';
    t.cursor = 'pointer';
    t.addChild(paintedPanel(tw, th, o.open ? 'highlight' : 'dark', 16) ?? new Graphics().roundRect(0, 0, tw, th, 8).fill(0x1a1410).stroke({ width: 1.5, color: C.gold }));
    const pic = familiarBadge(id, 70, st);
    pic.position.set(tw / 2, 48);
    if (!o.open) pic.tint = 0x000000;
    t.addChild(pic);
    if (o.open) {
      const sym = stageSymbol(st, 30);
      sym.position.set(20, 20);
      t.addChild(sym);
    } else {
      const q = headText('?', 26, { fill: 0xb8a890 });
      q.position.set(tw / 2, 50);
      t.addChild(q);
    }
    // never both: only a locked form can be bought, only an unlocked one is on the home screen
    if (o.ready) {
      const a = upgradeArrow(30);
      a.position.set(tw - 15, 15);
      t.addChild(a);
    } else if (o.home) {
      const star = bodyText('★', 18, C.gold, { fontWeight: '700' });
      star.anchor.set(0.5);
      star.position.set(tw - 17, 18);
      t.addChild(star);
    }
    const name = bodyText(o.open ? familiarAt(id, st)!.name : '???', 14, o.open ? stageColor(st) : 0x8a7a68, { fontWeight: '700' });
    name.anchor.set(0.5, 0);
    name.position.set(tw / 2, 88);
    if (name.width > tw - 20) name.scale.set((tw - 20) / name.width);
    t.addChild(name);
    const no = serialText(id, st);
    no.anchor.set(1, 0);
    no.position.set(tw - 15, th - 26);
    t.addChild(no);
    if (o.tag) {
      const tag = bodyText(o.tag, 11, 0x9ae07a, { fontWeight: '600', letterSpacing: 1 });
      const room = tw - 30 - no.width - 4;
      if (tag.width > room) tag.scale.set(room / tag.width);
      tag.position.set(15, th - 26);
      t.addChild(tag);
    }
    return t;
  }

  /** A familiar's page: what it does at each evolution stage, its XP bar and Evolve button, and where to find one. `look`: the form pictured at first (default: the chosen one). */
  private familiar(id: string, had: boolean, look: FamiliarStage = familiarForm(id)): void {
    const f = FAMILIAR_BY_ID[id];
    const evo = familiarUnlocked(id);
    popup(
      this,
      (box, w) => {
        // the picture, emblem and name of the form shown; redrawn when another is tapped below
        const top = new Container();
        top.eventMode = 'none';
        box.addChild(top);
        const drawTop = (): void => {
          for (const c of top.removeChildren()) c.destroy({ children: true });
          const form = look;
          const b = familiarBadge(id, 140, form);
          b.position.set(w / 2, 72);
          top.addChild(b);
          if (!had) {
            // never picked: a black silhouette with a '?', as in the list
            b.tint = 0x000000;
            const q = headText('?', 48, { fill: 0xb8a890 });
            q.position.set(w / 2, 76);
            top.addChild(q);
          }
          const n = headText(had ? familiarAt(id, form)!.name : 'Unknown familiar', 30, had ? { fill: stageColor(form) } : {});
          n.position.set(w / 2, 160);
          const symW = had ? 40 : 0;
          if (n.width > w - symW) n.scale.set((w - symW) / n.width);
          top.addChild(n);
          if (had) {
            // the form's emblem, then its name, centred together
            n.x += symW / 2;
            const sym = stageSymbol(form, 36);
            sym.position.set(n.x - n.width / 2 - 22, 160);
            top.addChild(sym);
          }
        };
        drawTop();
        let y = 160;
        y += 22;
        const when = had ? everyText(f.every) : '';
        const sub = bodyText(`Familiar${when ? ` · acts ${when}` : ''}${timesPicked(id) ? ` · picked x${timesPicked(id)}` : had ? ' · taken' : ''}`, 14, C.gold, { fontWeight: '600', letterSpacing: 1 });
        sub.anchor.set(0.5, 0);
        sub.position.set(w / 2, y);
        box.addChild(sub);
        y += 26;
        if (!had) {
          const t = bodyText(
            'You have not picked this familiar yet. Its page opens the first time one joins you.\n\nFound only during a run: the Familiar Den just before the Year 1 elites, or a shop (100 gold). You keep one familiar at a time; a new one replaces it.',
            16,
            C.text,
            { wordWrap: true, wordWrapWidth: w, align: 'center', lineHeight: 21 },
          );
          t.anchor.set(0.5, 0);
          t.position.set(w / 2, y);
          box.addChild(t);
          return y + t.height;
        }
        // the three forms, each under its own name (locked ones dimmed)
        // each with its own painting on the left; locked stages show that painting
        // as a solid black silhouette (Khen 2026-12-16), using the Base painting
        // while a PRO/MAX painting is still missing
        const TH = 58;
        const tx = TH + 10;
        for (const st of [0, 1, 2] as const) {
          const d = familiarAt(id, st)!;
          const open = st <= evo;
          const col = open ? STAGE_COLOR[st] : 0x7a6a58;
          const rowY = y;
          const pic = familiarBadge(id, TH, st);
          pic.eventMode = 'none';
          // tint multiplies colour, so black keeps only the outline (alpha); Pixi 8 passes it to the async sprite
          if (!open) pic.tint = 0x000000;
          pic.position.set(TH / 2, rowY + TH / 2);
          box.addChild(pic);
          const sym = stageSymbol(st, 24);
          sym.alpha = open ? 1 : 0.5;
          sym.position.set(TH - 8, rowY + TH - 9);
          box.addChild(sym);
          const head = bodyText(`${d.name.toUpperCase()}${open ? '' : st === evo + 1 ? ' · NEXT' : ' · LOCKED'}`, 12, col, { fontWeight: '700', letterSpacing: 1 });
          head.position.set(tx, y);
          box.addChild(head);
          const no = serialText(id, st);
          no.anchor.set(1, 0);
          no.position.set(w, y);
          box.addChild(no);
          y += 16;
          // short line with tappable status/keyword icons (Khen 2026-12-16): "Apply 2 [Cursed]";
          // the cadence is in the subtitle, so it is only written when a stage acts on another one
          const line = richBody(familiarStageLine(d.text, d.every, f.every), 15, open ? C.text : 0x9a8a78, { wordWrapWidth: w - tx, lineHeight: 19 });
          if (!open) for (const ic of line.icons) ic.sprite.alpha = 0.6;
          line.position.set(tx, y);
          box.addChild(line);
          y = Math.max(y + line.height, rowY + TH) + 8;
        }
        // XP bar toward the next stage
        if (evo < FAMILIAR_MAX_STAGE) {
          const bar = familiarXpBarView(familiarXp(id), evo, Math.min(w, 360));
          bar.position.set(w / 2, y + 2);
          box.addChild(bar);
          y += bar.height + 12;
        }
        // Showcase toggle, and the form it is shown in
        const sc = this.showcaseRow(id, evo, w, () => {
          look = familiarForm(id);
          drawTop();
        });
        sc.position.set(0, y);
        box.addChild(sc);
        return y + sc.height;
      },
      this.evolveButtons(id, had),
      // the list's forms and Showcase stars follow what was chosen on the page
      () => {
        if (this.view === 'familiars' && !this.destroyed) this.build();
      },
    );
  }

  /**
   * The Showcase row on a familiar's page: an on/off toggle for the title
   * screen and, beside it, which form the familiar is shown in, here, in the
   * list and on the title screen (only forms unlocked; `onForm` after a pick).
   * Redraws itself in place on every tap.
   */
  private showcaseRow(id: string, evo: number, w: number, onForm: () => void): Container {
    const row = new Container();
    row.eventMode = 'passive';
    const H = 38;
    const draw = (): void => {
      for (const c of row.removeChildren()) c.destroy({ children: true });
      const slot = showcase().find((s) => s.id === id);
      const on = !!slot;
      const sw = 150;
      const cw = 62;
      const gap = 8;
      const total = sw + (gap + cw) * 3;
      const k = Math.min(1, w / total);
      const strip = new Container();
      strip.eventMode = 'passive';
      strip.scale.set(k);
      strip.position.set((w - total * k) / 2, 0);
      row.addChild(strip);
      const toggle = chip(sw, H, on, on ? '★ ON HOME SCREEN' : '☆ SHOWCASE', undefined, 14);
      toggle.label = 'showcase-toggle';
      toggle.on('pointertap', () => {
        sfx('tap');
        setShowcase(id, slot ? null : familiarForm(id));
        draw();
      });
      strip.addChild(toggle);
      for (const st of [0, 1, 2] as const) {
        const open = st <= evo;
        const sym = stageSymbol(st, 30);
        sym.position.set(cw / 2, H / 2);
        const c = chip(cw, H, familiarForm(id) === st, undefined, sym);
        c.label = `showcase-stage-${st}`;
        c.x = sw + gap + st * (cw + gap);
        if (!open) {
          c.alpha = 0.35;
          c.eventMode = 'none';
        } else {
          c.on('pointertap', () => {
            sfx('tap');
            setFamiliarForm(id, st);
            draw();
            onForm();
          });
        }
        strip.addChild(c);
      }
    };
    draw();
    return row;
  }

  /** Evolve (next stage for COIN once the XP bar is full), then Close. */
  private evolveButtons(id: string, had: boolean): { label: string; tone?: 'gold' | 'dark'; enabled?: boolean; onTap?: () => void }[] {
    if (!had) return [{ label: 'Close' }];
    const st = familiarEvoState(id);
    if (st === 'max') return [{ label: 'Close' }];
    const next = familiarUnlocked(id) + 1;
    return [
      {
        label: st === 'xp' ? `${familiarAt(id, next as FamiliarStage)!.name} (needs XP)` : `Evolve: ${familiarAt(id, next as FamiliarStage)!.name} · ${familiarEvoCost(next - 1)} COIN`,
        tone: 'gold',
        enabled: st === 'buy',
        onTap: () => {
          if (buyFamiliarEvo(id)) {
            sfx('coin');
            this.build();
            void showFamiliarEvolve(this, id, next as FamiliarStage, () => this.familiar(id, true));
          }
        },
      },
      { label: 'Close' },
    ];
  }

  /**
   * Small pictures of all a foe's paintings (storyline versions, angry faces);
   * a tap puts one in the big picture. They are loaded for this page only.
   */
  private looksRow(looks: { art: string; story?: string }[], pic: Sprite, w: number): Container {
    const row = new Container();
    const gap = 6;
    const cols = looks.length <= 5 ? looks.length : Math.ceil(looks.length / 2);
    const size = Math.min(56, (w - gap * (cols - 1)) / cols);
    const caption = bodyText('', 14, C.goldLight, { fontWeight: '600', letterSpacing: 1 });
    caption.anchor.set(0.5, 0);
    caption.x = w / 2;
    const frames: Graphics[] = [];
    let picked = 0;
    const draw = (): void => {
      frames.forEach((f, i) => {
        const on = i === picked;
        f.clear().roundRect(0, 0, size, size, 8).fill(0x1a1410).stroke({ width: on ? 3 : 1.5, color: on ? C.gold : 0x5a4a3a });
      });
      caption.text = looks[picked].story ?? 'Original';
      const name = `enemy_${looks[picked].art}`;
      if (!has(name)) return; // still loading: shown when it arrives
      pic.texture = T(name);
      pic.scale.set(150 / Math.max(pic.texture.width, pic.texture.height));
    };
    looks.forEach(({ art }, i) => {
      const name = `enemy_${art}`;
      const line = Math.floor(i / cols);
      const inLine = Math.min(cols, looks.length - line * cols);
      const t = new Container();
      t.label = `look-${art}`;
      t.position.set((w - inLine * size - (inLine - 1) * gap) / 2 + (i % cols) * (size + gap), line * (size + gap));
      const frame = new Graphics();
      frames.push(frame);
      const s = new Sprite(Texture.EMPTY);
      s.anchor.set(0.5);
      s.position.set(size / 2, size / 2);
      t.addChild(frame, s);
      void loadOneOff(name).then((ok) => {
        if (!ok || s.destroyed || !has(name)) return;
        s.texture = T(name);
        s.scale.set((size - 8) / Math.max(s.texture.width, s.texture.height));
        if (i === picked) draw();
      });
      s.on('destroyed', () => freeOneOff(name));
      t.eventMode = 'static';
      t.cursor = 'pointer';
      t.on('pointertap', () => {
        sfx('tap');
        picked = i;
        draw();
      });
      row.addChild(t);
    });
    caption.y = Math.ceil(looks.length / cols) * (size + gap);
    row.addChild(caption);
    draw();
    return row;
  }

  private detail(id: string, met: boolean, wins: number): void {
    const won = wins > 0;
    const e = ENEMIES[id];
    const lore = LORE[id];
    const a = ACTS.find((x) => x.act === e.act);
    popup(
      this,
      (box, w) => {
        let y = 0;
        let pic: Sprite | undefined;
        if (met && has(`enemy_${id}`)) {
          pic = fitSprite(T(`enemy_${id}`), 150);
          pic.position.set(w / 2, 75);
          box.addChild(pic);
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
        const sub = bodyText(`${TIER[e.tier]} · ${a?.name ?? `Year ${e.act}`}${met ? ` · ${e.hp} HP${e.start_armor ? ` + ${e.start_armor} Armor` : ''}` : ''}${won ? ` · Beaten x${wins}` : ''}`, 14, C.gold, { fontWeight: '600', letterSpacing: 1 });
        sub.anchor.set(0.5, 0);
        sub.position.set(w / 2, y);
        if (sub.width > w) sub.scale.set(w / sub.width);
        box.addChild(sub);
        y += 26;
        const looks = pic ? enemyLooks(id) : [];
        if (pic && looks.length > 1) {
          const row = this.looksRow(looks, pic, w);
          row.position.set(0, y);
          box.addChild(row);
          y += row.height + 12;
        }
        // Resist / Prone / Fast Recovery, with the status icons inline
        const traits = met ? enemyTraits(e) : [];
        if (traits.length) {
          const line = traits.map((t) => (t.kind === 'fast' ? 'Fast Recovery: Burn, Poison and Bleed lose a third each turn' : `${t.kind === 'resist' ? 'Resist' : 'Prone'} ${STATUSES[t.icon]?.name ?? t.icon} (${t.kind === 'resist' ? 'half' : 'double'})`)).join(' · ');
          const r = richBody(line, 15, 0xf0d890, { wordWrapWidth: w, align: 'center', fontWeight: '600' });
          r.pivot.x = w / 2;
          r.position.set(w / 2, y);
          box.addChild(r);
          y += r.height + 10;
        }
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
