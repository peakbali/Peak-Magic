// The Year 1 familiar event (Khen 2026-12-08): five familiars, two ways to pay.
// Pick a familiar, then pay with one of the two prices on offer (max HP, two
// runes, your house rune or a Grand Spell). A new familiar replaces the old one.

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { FAMILIAR_BY_ID, cardDef } from '../../game/data';
import { RUNE_BY_ID } from '../../game/craft';
import { canPay, takeFamiliar, type FamiliarCost, type RunState } from '../../game/run';
import { richBody } from '../richText';
import { C, bodyText, headText } from '../theme';
import { familiarBadge, everyText, ownedDot, serialText } from '../familiarArt';
import { familiarStageLine } from '../../game/familiarText';
import { familiarKnown } from '../../game/meta';
import { Btn, SCREEN_BG, kill, panel, type Ctx } from './kit';
import { NodeScreen } from './NodeScenes';
import { ScrollBox } from './widgets';
import { sfx } from '../../audio/audio';

/** The price as a button label and a line under it. */
export function costLabel(run: RunState, c: FamiliarCost): { label: string; sub: string } {
  const rune = (id: string): string => RUNE_BY_ID[id]?.name ?? id;
  switch (c.kind) {
    case 'max_hp':
      return { label: `Pay ${c.amount} max HP`, sub: `Max HP ${run.maxHp} → ${run.maxHp - c.amount}` };
    case 'runes':
      return { label: 'Give 2 runes', sub: c.runes.map(rune).join(' + ') };
    case 'house_rune':
      return { label: `Give your ${rune(c.rune)} rune`, sub: 'Your house rune' };
    case 'grand':
      return { label: 'Give up a Grand Spell', sub: cardDef(c.card)?.name ?? c.card };
  }
}

export class FamiliarScene extends NodeScreen {
  private onDone: () => void;
  private picked: string | null = null;
  private scrolled = 0;
  constructor(ctx: Ctx, run: RunState, save: () => void, onDone: () => void) {
    super(ctx, run, save, SCREEN_BG.event, 0.5);
    this.onDone = onDone;
    this.build(true);
  }

  private build(first = false): void {
    for (const ch of this.content.removeChildren()) if (ch !== this.bar) kill(ch as Container);
    this.content.addChild(this.bar);
    const run = this.run;
    const s = run.screen;
    if (s.kind !== 'familiar') return;
    if (s.took) return this.joined(s.took);
    const old = run.familiar ? FAMILIAR_BY_ID[run.familiar] : undefined;
    const y = this.heading(
      'The Familiar Den',
      `Five familiars want to come with you. Pick one, then choose how to pay.${old ? ` Your ${old.name} leaves if you take a new one.` : ''}`,
    );
    const w = this.W - 32;
    // buttons at the bottom: the two prices and Walk away
    const btnH = 62;
    const bottom = this.H - 20;
    const leaveY = bottom - 28;
    const payY = [leaveY - 64 - btnH - 8, leaveY - 64];
    const boxTop = y - 4;
    const box = new ScrollBox(this.W, payY[0] - btnH / 2 - 26 - boxTop);
    box.position.set(0, boxTop);
    this.content.addChild(box);
    const rowH = 84;
    s.offers.forEach((id, i) => {
      const f = FAMILIAR_BY_ID[id];
      if (!f) return;
      const on = this.picked === id;
      const row = new Container();
      row.addChild(panel(w, rowH, 12, 0.92));
      const ring = new Graphics().roundRect(0, 0, w, rowH, 12).stroke({ width: on ? 3 : 1.5, color: on ? 0x9ad050 : C.gold, alpha: on ? 1 : 0.4 });
      row.addChild(ring);
      const b = familiarBadge(id, 62);
      b.position.set(42, rowH / 2);
      row.addChild(b);
      // gold: already in your Bestiary, grey: a new one
      const dot = ownedDot(familiarKnown(id));
      dot.position.set(11, 11);
      row.addChild(dot);
      const name = headText(f.name, 24);
      name.anchor.set(0, 0.5);
      name.position.set(84, 20);
      row.addChild(name);
      const when = everyText(f.every);
      if (when) {
        const tag = bodyText(when.toUpperCase(), 11, C.goldLight, { fontWeight: '600', letterSpacing: 1 });
        tag.anchor.set(1, 0.5);
        tag.position.set(w - 12, 20);
        row.addChild(tag);
      }
      const t = richBody(familiarStageLine(f.text, f.every, f.every), 15, C.text, { wordWrapWidth: w - 100 });
      t.position.set(84, 36);
      row.addChild(t);
      const no = serialText(id);
      no.anchor.set(1, 1);
      no.position.set(w - 20, rowH - 13);
      row.addChild(no);
      row.position.set(16, 4 + i * (rowH + 8));
      row.eventMode = 'static';
      row.cursor = 'pointer';
      row.on('pointertap', (e) => {
        e.stopPropagation();
        if (box.dragged()) return;
        this.picked = id;
        this.scrolled = box.scroll;
        sfx('intent');
        this.build();
      });
      box.inner.addChild(row);
      if (first) gsap.from(row, { alpha: 0, x: row.x + 30, duration: 0.3, delay: 0.06 * i });
    });
    box.setContentHeight(4 + s.offers.length * (rowH + 8));
    box.scrollTo(this.scrolled);
    s.costs.forEach((c, i) => {
      const { label, sub } = costLabel(run, c);
      const ok = canPay(run, c);
      const btn = new Btn(label, w - 20, btnH, () => void this.pay(i), 'green', ok ? sub : `${sub} · you don't have it`);
      btn.position.set(this.W / 2, payY[i]);
      btn.setEnabled(ok && !!this.picked);
      this.content.addChild(btn);
    });
    if (!this.picked) {
      const hint = bodyText('Tap a familiar to choose it', 14, C.textDim, { fontStyle: 'italic' });
      hint.anchor.set(0.5);
      hint.position.set(this.W / 2, payY[0] - btnH / 2 - 13);
      this.content.addChild(hint);
    }
    const leave = new Btn('Walk away', 220, 48, this.onDone, 'dark');
    leave.position.set(this.W / 2, leaveY);
    this.content.addChild(leave);
  }

  private async pay(i: number): Promise<void> {
    const run = this.run;
    const s = run.screen;
    if (s.kind !== 'familiar' || !this.picked) return;
    const f = FAMILIAR_BY_ID[this.picked];
    const c = s.costs[i];
    const { label, sub } = costLabel(run, c);
    const old = run.familiar && run.familiar !== f.id ? FAMILIAR_BY_ID[run.familiar] : undefined;
    const pick = await this.modal(
      `Take ${f.name}?`,
      `${f.text}\n\nPrice: ${label} (${sub}).${old ? `\nYour ${old.name} will leave.` : ''}`,
      [{ label: 'Take it', tone: 'green' }, { label: 'Not now' }],
    );
    if (pick !== 0) return;
    if (!takeFamiliar(run, f.id, i)) return;
    this.changed();
    sfx('coin');
    this.build();
  }

  /** After taking one: the familiar, big, and Continue. */
  private joined(id: string): void {
    const f = FAMILIAR_BY_ID[id];
    const y = this.heading(`${f.name} joins you!`, 'It acts at the start of your turn, costs no mana and can\'t be hit.');
    const b = familiarBadge(id, 150);
    b.position.set(this.W / 2, y + 100);
    this.content.addChild(b);
    gsap.from(b.scale, { x: 0.4, y: 0.4, duration: 0.5, ease: 'back.out(2)' });
    // richBody centres its lines inside the wrap width, so place it by that, not by t.width
    const textW = this.W - 60;
    const t = richBody(f.text, 18, C.text, { wordWrapWidth: textW, align: 'center' });
    t.position.set((this.W - textW) / 2, y + 192);
    this.content.addChild(t);
    const go = new Btn('Continue', 240, 56, this.onDone, 'green');
    go.position.set(this.W / 2, this.H - 60);
    this.content.addChild(go);
  }
}
