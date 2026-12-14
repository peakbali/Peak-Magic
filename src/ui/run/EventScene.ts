// An event: a short story with plain choices, plus your crafted spells sorted
// into very useful (gold), useful (silver) and no effect (grey) for this event
// (design doc section 8). Casting a spell does not use it up.

import { Container, Graphics, Sprite } from 'pixi.js';
import { richBody } from '../richText';
import gsap from 'gsap';
import { RELIC_BY_ID, cardDef } from '../../game/data';
import { RUNE_BY_ID, clueText, spellTraits } from '../../game/craft';
import {
  castInEvent, chooseEvent, eventById, eventSpells, removeCard, visibleChoices, type Pick, type RunState,
} from '../../game/run';
import type { EventChoice, EventDef } from '../../game/types';
import { burst, flashAt, wait } from '../fx';
import { C, bodyText, headText, hex } from '../theme';
import { Btn, Ctx, RunBar, SCREEN_BG, divider, kill, panel, titleRibbon, vGrad } from './kit';
import { T, has } from '../assets';
import { pickFromDeck } from './overlays';
import { ScrollBox } from './widgets';
import { NodeScreen, matStrip, relicSprite } from './NodeScenes';
import { POTION_BY_ID } from '../../game/potions';
import { potionIcon } from '../potionArt';
import { icon } from './Spellbook';
import { hasEvolutions, showEvolutions } from './EvolveOverlay';
import { sfx } from '../../audio/audio';

type Fit = 'very' | 'useful' | 'none';

const FIT_STYLE: Record<Fit, { label: string; color: number; fill: [number, string][] }> = {
  very: { label: 'Very useful', color: 0xffd24a, fill: [[0, '#5a3e10'], [1, '#2a1a04']] },
  useful: { label: 'Useful', color: 0xd8dde8, fill: [[0, '#3a3c44'], [1, '#1a1b20']] },
  none: { label: 'No effect', color: 0x6a6058, fill: [[0, '#1e1a16'], [1, '#100d0a']] },
};

export class EventScene extends NodeScreen {
  private onDone: () => void;
  /** Scrolls the panel when it is taller than the screen (else null). */
  private sb: ScrollBox | null = null;
  private chips = new Map<string, Container>();
  constructor(ctx: Ctx, run: RunState, save: () => void, onDone: () => void) {
    super(ctx, run, save, SCREEN_BG.event, 0.3);
    this.onDone = onDone;
    this.build(true);
    const s = run.screen;
    // a reload in the middle of a pick resumes it
    if (s.kind === 'event' && s.chosen !== undefined && s.pick) void this.resolvePick(s.pick);
    else if (hasEvolutions(run)) void showEvolutions(this, run, () => this.changed());
  }

  private build(first = false): void {
    for (const ch of this.content.removeChildren()) if (ch !== this.bar) kill(ch as Container);
    this.content.addChild(this.bar);
    this.chips.clear();
    const s = this.run.screen;
    if (s.kind !== 'event') return;
    const ev = eventById(s.event);
    const w = this.W - 24;
    const iw = w - 36;
    const box = new Container();
    const title = headText(ev.name, 34);
    const body = richBody(ev.text, 18, C.text, { wordWrapWidth: iw });
    const parts: Container[] = [];
    if (s.chosen === undefined) {
      if (ev.spells) parts.push(this.spellSection(ev, iw));
      for (const c of visibleChoices(ev, this.run)) parts.push(this.choiceRow(c.choice, c.ready, iw, () => void this.choose(c.index)));
    } else parts.push(this.outcome(ev, iw));
    // the event's painting across the top of the panel, while there is room for it
    const artKey = `event_${ev.id}`;
    let artH = 0;
    if (has(artKey)) {
      let rest = 76 + body.height + 32;
      for (const p of parts) rest += p.height + 10;
      const room = this.H - (this.top + 56 + RunBar.relicRow(this.run)) - (s.chosen !== undefined ? 96 : 16) - rest;
      artH = Math.min(Math.round((w - 20) * 0.48), room);
      if (artH < 90) artH = 0;
    }
    const y0 = artH ? artH + 10 : 0;
    const ribbonGap = has('title_banner') ? 12 : 0;
    let h = y0 + 64 + ribbonGap + body.height + 22;
    for (const p of parts) h += p.height + 10;
    h += 10;
    box.addChild(panel(w, h, 12, 0.95));
    if (artH) {
      const tex = T(artKey);
      const pic = new Sprite(tex);
      const aw = w - 20;
      // cover the window, cropping the painting's sides or top and bottom
      const k = Math.max(aw / tex.width, artH / tex.height);
      pic.scale.set(k);
      pic.anchor.set(0.5);
      pic.position.set(w / 2, 10 + artH / 2);
      const mask = new Graphics().roundRect(10, 10, aw, artH, 8).fill(0xffffff);
      const rim = new Graphics().roundRect(10, 10, aw, artH, 8).stroke({ width: 2, color: C.gold, alpha: 0.7 });
      pic.mask = mask;
      box.addChild(pic, mask, rim);
    }
    title.position.set(w / 2, y0 + 32);
    if (title.width > w - 30) title.scale.set((w - 30) / title.width);
    const ribbon = titleRibbon(title, w - 16);
    if (ribbon) {
      ribbon.position.x += w / 2;
      ribbon.position.y += y0 + 32;
      box.addChild(ribbon);
    }
    // the ribbon's tails hang below the title: the text starts under them
    const ty = ribbon ? 70 : 58;
    body.position.set(18, y0 + ty);
    box.addChild(title, body);
    const d = divider(w - 60);
    d.position.set(w / 2, y0 + ty + body.height + 12);
    box.addChild(d);
    let y = d.y + 14;
    for (const p of parts) {
      p.position.set(18, y);
      box.addChild(p);
      y += p.height + 10;
    }
    const bottomSpace = s.chosen !== undefined ? 96 : 16;
    const top = this.top + 56 + RunBar.relicRow(this.run);
    const room = this.H - bottomSpace - top;
    // many spells make the panel taller than the screen: it scrolls between
    // the run bar and the Continue button instead of running off the bottom
    let shown: Container = box;
    this.sb = null;
    if (h > room) {
      const sb = new ScrollBox(this.W - 16, room);
      sb.position.set(8, top);
      box.position.set(4, 0);
      sb.inner.addChild(box);
      sb.setContentHeight(h + 8);
      // a fade at the bottom edge shows there is more below
      const fade = new Graphics();
      for (let i = 0; i < 10; i++) fade.rect(0, room - 20 + i * 2, this.W - 16, 2).fill({ color: 0x05030a, alpha: (i / 10) * 0.8 });
      fade.eventMode = 'none';
      sb.addChild(fade);
      this.content.addChild(sb);
      this.sb = sb;
      shown = sb;
    } else {
      box.position.set(12, Math.max(top, this.H - bottomSpace - h));
      this.content.addChild(box);
    }
    if (first || s.chosen !== undefined) gsap.from(shown, { alpha: 0, y: shown.y + 20, duration: 0.3 });
    if (s.chosen !== undefined) {
      const go = new Btn('Continue', 240, 56, this.onDone, 'green');
      go.position.set(this.W / 2, this.H - 50);
      this.content.addChild(go);
    }
  }

  // ---------------------------------------------------------------- spells

  /** Your spells in three rows, each row headed by the traits it wants and what it gives. */
  private spellSection(ev: EventDef, w: number): Container {
    const c = new Container();
    const sp = ev.spells!;
    const rows = eventSpells(this.run, ev);
    const any = rows.very.length + rows.useful.length + rows.none.length > 0;
    let y = 0;
    const head = headText('Cast a spell', 22, { fill: 0xcfa560 });
    head.anchor.set(0, 0);
    c.addChild(head);
    const note = bodyText('It is not used up', 14, C.textDim);
    note.anchor.set(1, 0);
    note.position.set(w, 6);
    c.addChild(note);
    y = 30;
    const fits: [Fit, string, EventChoice | null][] = [
      ['very', sp.very, sp.best],
      ['useful', sp.useful.join(', '), sp.good],
      ['none', '', null],
    ];
    for (const [fit, traits, out] of fits) {
      const ids = rows[fit];
      if (fit === 'none' && !ids.length) continue;
      const st = FIT_STYLE[fit];
      const label = headText(`${st.label}${traits ? ` · ${traits}` : ''}`, 18, { fill: st.color });
      label.anchor.set(0, 0);
      label.position.set(0, y);
      c.addChild(label);
      y += 24;
      if (out) {
        const r = richBody(out.result, 14, fit === 'very' ? C.gold : 0xc8ccd6, { wordWrapWidth: w });
        r.position.set(0, y);
        c.addChild(r);
        y += r.height + 4;
      }
      if (fit === 'none') {
        // spells with no effect are listed by name only, to keep the screen short
        const t = bodyText(ids.map((id) => cardDef(id).name).join(' · '), 15, 0x8a7e70, { wordWrap: true, wordWrapWidth: w });
        t.position.set(0, y);
        t.eventMode = 'static';
        t.on('pointertap', (e) => {
          e.stopPropagation();
          if (this.sb?.dragged()) return;
          this.tip.show('No effect here', 'Each spell carries the traits of its runes. This event wants the traits named above.');
        });
        c.addChild(t);
        y += t.height + 2;
      } else if (ids.length) {
        const cw = (w - 8) / 2;
        ids.forEach((id, i) => {
          const chip = this.chip(id, fit, cw);
          chip.position.set((i % 2) * (cw + 8), y + Math.floor(i / 2) * 46);
          c.addChild(chip);
          this.chips.set(id, chip);
        });
        y += Math.ceil(ids.length / 2) * 46;
      } else {
        const t = bodyText(any ? 'None of your spells.' : `Craft a spell with ${fit === 'very' ? 'this trait' : 'one of these traits'} to use it here.`, 14, C.textDim);
        t.position.set(0, y);
        c.addChild(t);
        y += t.height + 2;
      }
      y += 6;
    }
    const d = divider(w - 40);
    d.position.set(w / 2, y + 4);
    c.addChild(d);
    const or = bodyText('or choose', 14, C.textDim);
    or.anchor.set(0.5);
    or.position.set(w / 2, y + 4);
    const orBg = new Graphics().rect(-or.width / 2 - 8, -9, or.width + 16, 18).fill({ color: 0x140e0a });
    orBg.position.copyFrom(or.position);
    c.addChild(orBg, or);
    // keep the box's height honest (Graphics bounds ignore trailing space)
    c.addChild(new Graphics().rect(0, y + 10, 1, 1).fill({ color: 0, alpha: 0 }));
    return c;
  }

  private chip(id: string, fit: Fit, w: number): Container {
    const def = cardDef(id);
    const st = FIT_STYLE[fit];
    const c = new Container();
    const g = new Graphics();
    if (fit === 'very') for (let i = 1; i <= 3; i++) g.roundRect(-i * 2, -i * 2, w + i * 4, 40 + i * 4, 20 + i * 2).stroke({ width: 2, color: st.color, alpha: 0.22 / i });
    g.roundRect(0, 0, w, 40, 20).fill({ fill: vGrad(st.fill) }).stroke({ width: 2, color: st.color, alpha: fit === 'none' ? 0.6 : 1 });
    c.addChild(g);
    const rs = def.runes ?? [];
    rs.slice(0, 3).forEach((r, i) => {
      const ic = icon(`rune_${r}`, 26);
      ic.position.set(20 + i * 15, 20);
      c.addChild(ic);
    });
    const ink = fit === 'none' ? 0x8a7e70 : 0xfff4dc;
    let name = bodyText(def.name, 16, ink, { fontWeight: '600' });
    const nx = 20 + Math.min(3, rs.length) * 15 + 8;
    const room = w - nx - 10;
    if (name.width > room * 1.15 && def.name.includes(' ')) {
      // a long name ("Fountain of Youth III") takes two lines rather than shrinking to a whisper
      const mid = def.name.length / 2;
      const cut = [...def.name.matchAll(/ /g)].map((m) => m.index!).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0];
      name = bodyText(`${def.name.slice(0, cut)}\n${def.name.slice(cut + 1)}`, 14, ink, { fontWeight: '600', lineHeight: 15 });
    }
    name.anchor.set(0, 0.5);
    name.position.set(nx, 21);
    if (name.width > room) name.scale.set(room / name.width);
    c.addChild(name);
    if (fit === 'none') c.alpha = 0.7;
    c.eventMode = 'static';
    c.cursor = 'pointer';
    c.on('pointerdown', () => fit !== 'none' && gsap.to(c, { alpha: 0.75, duration: 0.08 }));
    c.on('pointerupoutside', () => gsap.to(c, { alpha: fit === 'none' ? 0.7 : 1, duration: 0.1 }));
    c.on('pointertap', (e) => {
      e.stopPropagation();
      if (this.sb?.dragged()) {
        gsap.to(c, { alpha: fit === 'none' ? 0.7 : 1, duration: 0.1 });
        return;
      }
      sfx(fit === 'none' ? 'deny' : 'tap');
      if (fit === 'none') {
        const traits = spellTraits(def).join(' and ');
        this.tip.show(def.name, `No effect here. Its runes give it ${traits}, and this event wants something else.`);
        return;
      }
      void this.cast(id, c);
    });
    if (fit === 'very') gsap.to(g, { alpha: 0.8, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    return c;
  }

  private async cast(id: string, chip: Container): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const at = chip.getGlobalPosition();
    const p = this.toLocal(at);
    const cx = p.x + chip.width / 2;
    const cy = p.y + 20;
    for (const r of cardDef(id).runes ?? []) {
      const col = hex(RUNE_BY_ID[r]?.color ?? '#ffe08a');
      flashAt(this.overlay, cx, cy, col, 2.4);
      burst(this.overlay, cx, cy, col, 16, 140, 0.22);
    }
    await new Promise<void>((res) => gsap.to(chip.scale, { x: 1.08, y: 1.08, duration: 0.14, yoyo: true, repeat: 1, onComplete: res }));
    const pick = castInEvent(this.run, id);
    this.changed();
    this.busy = false;
    this.build();
    if (pick) await this.resolvePick(pick);
    await this.potionIfFull();
    if (hasEvolutions(this.run)) {
      await wait(0.6);
      await showEvolutions(this, this.run, () => this.changed());
    }
  }

  private busy = false;

  // ---------------------------------------------------------------- plain choices and outcome

  private choiceRow(choice: EventChoice, ready: boolean, tw: number, onTap: () => void): Container {
    const row = new Container();
    const t = richBody(choice.text, 19, ready ? 0xfff0d0 : 0x8a7a6a, { wordWrapWidth: tw - 24, fontWeight: '600' });
    const r = richBody(ready ? choice.result : `${choice.result} (coming soon)`, 15, ready ? C.gold : 0x7a6a5a, { wordWrapWidth: tw - 24 });
    const h = t.height + r.height + 20;
    const g = new Graphics().roundRect(0, 0, tw, h, 8).fill({ fill: vGrad(ready ? [[0, '#2e2218'], [1, '#160f0a']] : [[0, '#1e1a16'], [1, '#100d0a']]) }).stroke({ width: 1.5, color: ready ? C.gold : 0x4a4038 });
    t.position.set(12, 8);
    r.position.set(12, 10 + t.height);
    row.addChild(g, t, r);
    if (ready) {
      row.eventMode = 'static';
      row.cursor = 'pointer';
      row.on('pointerdown', () => gsap.to(row, { alpha: 0.75, duration: 0.08 }));
      row.on('pointerupoutside', () => gsap.to(row, { alpha: 1, duration: 0.1 }));
      row.on('pointertap', (e) => {
        e.stopPropagation();
        if (this.sb?.dragged()) {
          gsap.to(row, { alpha: 1, duration: 0.1 });
          return;
        }
        sfx('tap');
        onTap();
      });
    }
    return row;
  }

  private outcome(ev: EventDef, w: number): Container {
    const s = this.run.screen;
    const c = new Container();
    if (s.kind !== 'event') return c;
    let what: string;
    let result: string;
    if (s.cast && ev.spells) {
      const out = s.cast.fit === 'very' ? ev.spells.best : ev.spells.good;
      what = `You cast ${cardDef(s.cast.spell).name}: ${out.text.toLowerCase()}.`;
      result = out.result;
      const tag = headText(FIT_STYLE[s.cast.fit].label, 18, { fill: FIT_STYLE[s.cast.fit].color });
      tag.anchor.set(0, 0);
      c.addChild(tag);
    } else {
      const ch = ev.choices[s.chosen!];
      what = `You chose: ${ch.text}`;
      result = ch.result;
    }
    let y = c.height ? 26 : 0;
    const you = richBody(what, 18, 0xfff0d0, { wordWrapWidth: w, fontWeight: '600' });
    you.y = y;
    y += you.height + 6;
    const res = richBody(result, 18, C.gold, { wordWrapWidth: w });
    res.y = y;
    y += res.height + 6;
    c.addChild(you, res);
    if (s.rune) {
      const r = RUNE_BY_ID[s.rune];
      const row = new Container();
      row.addChild(icon(`rune_${s.rune}`, 56));
      const t = headText(`${r.name} rune`, 24);
      t.anchor.set(0, 0.5);
      t.x = 38;
      row.addChild(t);
      row.position.set(w / 2 - (38 + t.width) / 2 + 28, y + 34);
      c.addChild(row);
      gsap.from(row.scale, { x: 0.4, y: 0.4, duration: 0.4, ease: 'back.out(2.5)' });
      y += 72;
    }
    if (s.potion && POTION_BY_ID[s.potion]) {
      const d = POTION_BY_ID[s.potion];
      const row = new Container();
      row.addChild(potionIcon(s.potion, 56));
      const t = headText(d.name, 24);
      t.anchor.set(0, 0.5);
      t.position.set(38, -10);
      row.addChild(t);
      // under the name: what it does, or (belt full) how to swap it in
      const note = bodyText(s.potionTaken ? 'On your potion belt.' : 'Belt full: tap to swap one for it.', 14, s.potionTaken ? C.textDim : 0xffb08a);
      note.anchor.set(0, 0.5);
      note.position.set(38, 12);
      row.addChild(note);
      const rw = 38 + Math.max(t.width, note.width);
      row.position.set(w / 2 - rw / 2 + 28, y + 32);
      if (!s.potionTaken) {
        row.eventMode = 'static';
        row.cursor = 'pointer';
        row.on('pointertap', (e) => {
          e.stopPropagation();
          if (this.sb?.dragged()) return;
          void this.takePotion().then((ok) => ok && this.build());
        });
      }
      c.addChild(row);
      gsap.from(row.scale, { x: 0.4, y: 0.4, duration: 0.4, ease: 'back.out(2.5)' });
      y += 68;
    }
    if (s.relic && RELIC_BY_ID[s.relic]) {
      const d = RELIC_BY_ID[s.relic];
      const row = new Container();
      row.addChild(relicSprite(s.relic, 52));
      const t = headText(d.name, 24);
      t.anchor.set(0, 0.5);
      t.x = 38;
      row.addChild(t);
      row.position.set(w / 2 - (38 + t.width) / 2 + 28, y + 32);
      c.addChild(row);
      gsap.from(row.scale, { x: 0.4, y: 0.4, duration: 0.4, ease: 'back.out(2.5)' });
      y += 68;
    }
    if (s.clue) {
      const g = cardDef(s.clue.id);
      const p = new Container();
      const ph = 70;
      p.addChild(new Graphics().roundRect(0, 0, w, ph, 10).fill({ fill: vGrad([[0, '#2a1e3a'], [1, '#120c1a']]) }).stroke({ width: 2, color: 0xb89aff }));
      const k = headText(s.clue.level === 'recipe' ? `Grand Spell recipe: ${g.name}` : `Grand Spell ${s.clue.level}`, 20, { fill: 0xe0d0ff });
      k.anchor.set(0, 0);
      k.position.set(12, 8);
      const t = richBody(clueText(s.clue.id, s.clue.level), 16, C.text, { wordWrapWidth: w - 24 });
      t.position.set(12, 36);
      p.addChild(k, t);
      p.y = y;
      c.addChild(p);
      gsap.from(p, { alpha: 0, duration: 0.4, delay: 0.2 });
      y += ph + 8;
    }
    if (s.gained?.length) {
      const strip = matStrip(s.gained, this.run, w, 0.35);
      strip.y = y;
      c.addChild(strip);
      c.addChild(new Graphics().rect(0, y, 1, 96).fill({ color: 0, alpha: 0 }));
    }
    return c;
  }

  private async choose(i: number): Promise<void> {
    if (this.busy) return;
    const pick = chooseEvent(this.run, i);
    this.changed();
    this.build();
    if (pick) await this.resolvePick(pick);
    await this.potionIfFull();
  }

  /** An event potion with a full belt: ask right away what to swap (it can be left behind). */
  private async potionIfFull(): Promise<void> {
    const s = this.run.screen;
    if (s.kind !== 'event' || !s.potion) return;
    if (s.potionTaken) {
      sfx('uncork');
      return;
    }
    if (await this.takePotion()) this.build();
  }

  private async resolvePick(pick: Pick): Promise<void> {
    const s = this.run.screen;
    if (s.kind !== 'event') return;
    if (pick.what === 'remove') {
      const i = await pickFromDeck(this, this.run, 'remove', 'Remove a card', false);
      if (i !== null) {
        this.toast(`${cardDef(this.run.deck[i]).name} removed`);
        removeCard(this.run, i);
      }
    }
    s.pick = undefined;
    this.changed();
  }
}
