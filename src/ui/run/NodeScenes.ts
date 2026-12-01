// Screens for the non-map nodes: rewards after a fight, rest site, shop,
// events, and the end of the run (Act 1 cleared or defeated).

import { Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { RELIC_BY_ID, cardDef } from '../../game/data';
import {
  ROWS, buy, buyRemove, buyUpgrade, chooseEvent, enemyName, eventById, removeCard, removePrice, rest, restHealAmount,
  takeCard, takeRelic, upgradable, upgradeCard, upgradePrice, visibleChoices, type Pick, type RunState,
} from '../../game/run';
import { C, bodyText, headText, numText } from '../theme';
import { Btn, CARD_SIZE, Ctx, RT, RunBar, RunScreen, TopTip, bgTexture, cardSprite, divider, kill, panel, vGrad } from './kit';
import { chooseCard, inspectCard, pickFromDeck, showDeck } from './overlays';

/** Common frame for node screens: background, run bar, heading. */
class NodeScreen extends RunScreen {
  protected run: RunState;
  protected bar: RunBar;
  protected tip: TopTip;
  protected save: () => void;
  constructor(ctx: Ctx, run: RunState, save: () => void, bg: string[], dim: number) {
    super(ctx);
    this.run = run;
    this.save = save;
    this.paintBg(bgTexture(bg), dim);
    this.vignette(170, 200);
    this.tip = new TopTip(this.W);
    this.bar = new RunBar(this.W, run, () => showDeck(this, run), (t, x) => this.tip.show(t, x));
    this.bar.y = this.top;
    this.content.addChild(this.bar);
    this.tip.y = this.top + 52;
    this.overlay.addChild(this.tip);
    this.on('pointertap', () => this.tip.hide());
  }
  protected changed(): void {
    this.save();
    this.bar.refresh();
  }
  /** Big gold heading with a subtitle; returns the y below it. */
  protected heading(title: string, sub: string, y = this.top + 92): number {
    const t = headText(title, 46);
    t.position.set(this.W / 2, y);
    this.content.addChild(t);
    gsap.from(t, { alpha: 0, y: y - 12, duration: 0.35 });
    const s = bodyText(sub, 17, C.textDim, { align: 'center', wordWrap: true, wordWrapWidth: this.W - 50 });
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
    const d = bodyText(desc, 15, C.textDim, { wordWrap: true, wordWrapWidth: w - 150 });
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

function iconSprite(name: string, size: number): Sprite {
  const s = new Sprite(RT(name));
  s.anchor.set(0.5);
  s.width = s.height = size;
  return s;
}

/** Rising embers (rest site fire, victory sparkle). */
function embers(layer: Container, W: number, H: number, color: number, n = 26): void {
  for (let i = 0; i < n; i++) {
    const e = new Graphics().circle(0, 0, 1.5 + Math.random() * 2).fill({ color, alpha: 0.9 });
    layer.addChild(e);
    const loop = (): void => {
      if (e.destroyed) return; // the screen was closed
      e.position.set(Math.random() * W, H + 10);
      e.alpha = 0;
      gsap.to(e, { alpha: 0.9, duration: 0.6 });
      gsap.to(e, { y: H * (0.25 + Math.random() * 0.4), x: e.x + (Math.random() - 0.5) * 80, duration: 4 + Math.random() * 4, ease: 'none', onComplete: loop });
      gsap.to(e, { alpha: 0, duration: 1, delay: 3 + Math.random() * 2 });
    };
    gsap.delayedCall(Math.random() * 5, loop);
  }
}

// ------------------------------------------------------------------ rewards

export class RewardScene extends NodeScreen {
  constructor(ctx: Ctx, run: RunState, save: () => void, onDone: () => void) {
    const s = run.screen;
    const node = s.kind === 'reward' ? run.map[s.node] : undefined;
    super(ctx, run, save, node?.kind === 'boss' ? ['bg_boss_act1'] : ['bg_act1'], 0.55);
    if (s.kind !== 'reward') return;
    const y = this.heading('Spoils', `${enemyName(node?.enemy)} is beaten. Take what you want, then head back to the map.`);
    const w = this.W - 32;
    const rows: Row[] = [];
    const gold = new Row(w, iconSprite('icon_gold', 40), `${s.gold} gold`, 'Added to your purse.', () => {});
    gold.setState('✓', true);
    gold.alpha = 1;
    rows.push(gold);
    if (s.relic) {
      const r = RELIC_BY_ID[s.relic];
      const row = new Row(w, iconSprite('icon_relic', 42), r.name, r.text, () => {
        takeRelic(run, s.relic!);
        row.setState('✓', true);
        this.changed();
        this.toast(`${r.name} found!`);
      });
      if (s.relicTaken) row.setState('✓', true);
      rows.push(row);
    }
    if (s.cards.length) {
      const ic = cardSprite(s.cards[0], 0.1);
      const row = new Row(w, ic, 'Add a card', 'Choose 1 of 3 new cards, or skip.', async () => {
        const id = await chooseCard(this, s.cards, 'Choose a card');
        if (id) {
          takeCard(run, id);
          row.setState('✓', true);
          this.changed();
          this.toast(`${cardDef(id).name} added`);
        }
      });
      if (s.cardTaken) row.setState('✓', true);
      rows.push(row);
    }
    const y0 = Math.max(y + 6, (y + this.H - 100) / 2 - (rows.length * 82) / 2);
    rows.forEach((r, i) => {
      r.position.set(16, y0 + i * 82);
      this.content.addChild(r);
      gsap.from(r, { alpha: 0, x: r.x + 30, duration: 0.3, delay: 0.15 + i * 0.1 });
    });
    const go = new Btn('Continue', 240, 56, onDone, 'green');
    go.position.set(this.W / 2, this.H - 60);
    this.content.addChild(go);
    embers(this.bg, this.W, this.H, 0xffd070, 18);
  }
}

// ------------------------------------------------------------------ rest

export class RestScene extends NodeScreen {
  constructor(ctx: Ctx, run: RunState, save: () => void, onDone: () => void) {
    super(ctx, run, save, ['bg_rest', 'bg_act1'], 0.55);
    const s = run.screen;
    if (s.kind !== 'rest') return;
    // warm firelight from below
    const glow = new Graphics().rect(-this.ext - 2, this.H * 0.45, this.W + this.ext * 2 + 4, this.H * 0.55).fill({ fill: vGrad([[0, '#ff7a2000'], [1, '#ff7a2055']]) });
    this.bg.addChild(glow);
    gsap.to(glow, { alpha: 0.6, duration: 1.1, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    embers(this.bg, this.W, this.H, 0xffa040, 30);
    const y = this.heading('Common room', 'A crackling fire and a soft armchair. You can do both, for free.');
    const w = this.W - 32;
    const heal = restHealAmount(run);
    const oy = Math.max(y, (y + this.H - 100) / 2 - 100);
    const restBtn = new Btn('Rest', w, 78, () => {
      const got = rest(run);
      restBtn.setEnabled(false);
      restBtn.setSub(`Healed ${got} HP`);
      this.changed();
      this.toast(`+${got} HP`, 0x8af08a);
    }, 'gold', `Heal ${heal} HP (${run.hp} → ${Math.min(run.maxHp, run.hp + heal)} of ${run.maxHp})`);
    restBtn.position.set(this.W / 2, oy + 50);
    if (s.healed || run.hp >= run.maxHp) {
      restBtn.setEnabled(false);
      if (s.healed) restBtn.setSub('Done');
      else restBtn.setSub('Already at full HP');
    }
    const study = new Btn('Study', w, 78, async () => {
      const i = await pickFromDeck(this, run, 'upgrade', 'Upgrade a card');
      if (i === null) return;
      const name = cardDef(run.deck[i]).name;
      upgradeCard(run, i);
      s.upgraded = true;
      study.setEnabled(false);
      study.setSub(`${name} upgraded`);
      this.changed();
      this.toast(`${name} upgraded`);
    }, 'gold', 'Upgrade 1 card in your deck');
    study.position.set(this.W / 2, oy + 142);
    if (s.upgraded || upgradable(run).length === 0) {
      study.setEnabled(false);
      study.setSub(s.upgraded ? 'Done' : 'Nothing left to upgrade');
    }
    this.content.addChild(restBtn, study);
    const go = new Btn('Continue', 240, 56, onDone, 'green');
    go.position.set(this.W / 2, this.H - 60);
    this.content.addChild(go);
  }
}

// ------------------------------------------------------------------ shop

export class ShopScene extends NodeScreen {
  private onDone: () => void;
  constructor(ctx: Ctx, run: RunState, save: () => void, onDone: () => void) {
    super(ctx, run, save, ['bg_shop', 'bg_act1'], 0.6);
    this.onDone = onDone;
    this.build();
  }
  private build(): void {
    for (const ch of this.content.removeChildren()) if (ch !== this.bar) kill(ch as Container);
    this.content.addChild(this.bar);
    const run = this.run;
    const s = run.screen;
    if (s.kind !== 'shop') return;
    const y = this.heading('Supply cupboard', 'Spend your gold. Prices are per item.', this.top + 88);
    const cols = 3;
    const gap = 12;
    const cw = (this.W - 32 - gap * (cols - 1)) / cols;
    const sc = cw / CARD_SIZE.w;
    const ch = CARD_SIZE.h * sc;
    s.stock.forEach((item, i) => {
      const c = new Container();
      const v = cardSprite(item.card, sc);
      v.position.set(cw / 2, ch / 2);
      c.addChild(v);
      const tag = new Container();
      const tg = new Graphics().roundRect(-36, -13, 72, 26, 13).fill(0x140e0b).stroke({ width: 1.5, color: run.gold >= item.price ? C.gold : 0x6a5a4a });
      const coin = iconSprite('icon_gold', 20);
      coin.x = -20;
      const pt = numText(item.price, 19, run.gold >= item.price ? 0xffe08a : 0xb07a6a);
      pt.x = 8;
      tag.addChild(tg, coin, pt);
      tag.position.set(cw / 2, ch + 16);
      c.addChild(tag);
      if (item.sold) {
        v.alpha = 0.25;
        tag.visible = false;
        const sold = headText('Sold', 28, { fill: 0xd0c0a0 });
        sold.position.set(cw / 2, ch / 2);
        sold.rotation = -0.2;
        c.addChild(sold);
      } else {
        c.eventMode = 'static';
        c.cursor = 'pointer';
        c.on('pointertap', (e) => {
          e.stopPropagation();
          this.offer(i);
        });
      }
      c.position.set(16 + (i % cols) * (cw + gap), y + Math.floor(i / cols) * (ch + 40));
      this.content.addChild(c);
    });
    const rowsH = Math.ceil(s.stock.length / cols) * (ch + 40);
    const by = Math.min(y + rowsH + 40, this.H - 160);
    const half = (this.W - 44) / 2;
    const rp = removePrice(run);
    const up = upgradePrice(run);
    const rem = new Btn('Remove a card', half, 64, async () => {
      const i = await pickFromDeck(this, run, 'remove', 'Remove a card');
      if (i === null) return;
      const name = cardDef(run.deck[i]).name;
      if (buyRemove(run, i)) {
        this.changed();
        this.toast(`${name} removed`);
        this.build();
      }
    }, 'dark', s.removed ? 'Sold out' : `${rp} gold`);
    rem.position.set(16 + half / 2, by);
    rem.setEnabled(!s.removed && run.gold >= rp && run.deck.length > 1);
    const upg = new Btn('Upgrade a card', half, 64, async () => {
      const i = await pickFromDeck(this, run, 'upgrade', 'Upgrade a card');
      if (i === null) return;
      const name = cardDef(run.deck[i]).name;
      if (buyUpgrade(run, i)) {
        this.changed();
        this.toast(`${name} upgraded`);
        this.build();
      }
    }, 'dark', s.upgraded ? 'Sold out' : `${up} gold`);
    upg.position.set(this.W - 16 - half / 2, by);
    upg.setEnabled(!s.upgraded && run.gold >= up && upgradable(run).length > 0);
    this.content.addChild(rem, upg);
    const go = new Btn('Leave shop', 240, 56, this.onDone, 'green');
    go.position.set(this.W / 2, this.H - 60);
    this.content.addChild(go);
  }
  private offer(i: number): void {
    const s = this.run.screen;
    if (s.kind !== 'shop') return;
    const item = s.stock[i];
    const afford = this.run.gold >= item.price;
    const layer = inspectCard(this, item.card, (l, bottom) => {
      const b = new Btn(afford ? `Buy for ${item.price} gold` : `Need ${item.price} gold`, 260, 54, () => {
        if (buy(this.run, i)) {
          this.changed();
          this.toast(`${cardDef(item.card).name} added`);
          kill(l);
          this.build();
        }
      }, 'green');
      b.setEnabled(afford);
      b.position.set(this.W / 2, Math.min(bottom + 44, this.H - 110));
      const back = new Btn('Back', 260, 46, () => kill(l));
      back.position.set(this.W / 2, b.y + 60);
      l.addChild(b, back);
    });
    void layer;
  }
}

// ------------------------------------------------------------------ events

export class EventScene extends NodeScreen {
  private onDone: () => void;
  constructor(ctx: Ctx, run: RunState, save: () => void, onDone: () => void) {
    super(ctx, run, save, ['bg_event', 'bg_act1'], 0.3);
    this.onDone = onDone;
    this.build();
    const s = run.screen;
    // a reload in the middle of a pick resumes it
    if (s.kind === 'event' && s.chosen !== undefined && s.pick) void this.resolvePick(s.pick);
  }
  private build(): void {
    for (const ch of this.content.removeChildren()) if (ch !== this.bar) kill(ch as Container);
    this.content.addChild(this.bar);
    const s = this.run.screen;
    if (s.kind !== 'event') return;
    const ev = eventById(s.event);
    const w = this.W - 24;
    const box = new Container();
    const title = headText(ev.name, 34);
    const body = bodyText(ev.text, 18, C.text, { wordWrap: true, wordWrapWidth: w - 36 });
    const parts: Container[] = [];
    if (s.chosen === undefined) {
      for (const c of visibleChoices(ev)) {
        const row = new Container();
        const tw = w - 36;
        const t = bodyText(c.choice.text, 19, c.ready ? 0xfff0d0 : 0x8a7a6a, { wordWrap: true, wordWrapWidth: tw - 24, fontWeight: '600' });
        const r = bodyText(c.ready ? c.choice.result : `${c.choice.result} (coming soon: potions)`, 15, c.ready ? C.gold : 0x7a6a5a, { wordWrap: true, wordWrapWidth: tw - 24 });
        const h = t.height + r.height + 20;
        const g = new Graphics().roundRect(0, 0, tw, h, 8).fill({ fill: vGrad(c.ready ? [[0, '#2e2218'], [1, '#160f0a']] : [[0, '#1e1a16'], [1, '#100d0a']]) }).stroke({ width: 1.5, color: c.ready ? C.gold : 0x4a4038 });
        t.position.set(12, 8);
        r.position.set(12, 10 + t.height);
        row.addChild(g, t, r);
        if (c.ready) {
          row.eventMode = 'static';
          row.cursor = 'pointer';
          row.on('pointerdown', () => gsap.to(row, { alpha: 0.75, duration: 0.08 }));
          row.on('pointerupoutside', () => gsap.to(row, { alpha: 1, duration: 0.1 }));
          row.on('pointertap', (e) => {
            e.stopPropagation();
            this.choose(c.index);
          });
        }
        parts.push(row);
      }
    } else {
      const ch = ev.choices[s.chosen];
      const you = bodyText(`You chose: ${ch.text}`, 18, 0xfff0d0, { wordWrap: true, wordWrapWidth: w - 36, fontWeight: '600' });
      const res = bodyText(ch.result, 18, C.gold, { wordWrap: true, wordWrapWidth: w - 36 });
      res.y = you.height + 6;
      const c = new Container();
      c.addChild(you, res);
      parts.push(c);
    }
    let h = 64 + body.height + 22;
    for (const p of parts) h += p.height + 10;
    h += 10;
    box.addChild(panel(w, h, 12, 0.95));
    title.position.set(w / 2, 32);
    if (title.width > w - 30) title.scale.set((w - 30) / title.width);
    body.position.set(18, 58);
    box.addChild(title, body);
    const d = divider(w - 60);
    d.position.set(w / 2, 58 + body.height + 12);
    box.addChild(d);
    let y = d.y + 14;
    for (const p of parts) {
      p.position.set(18, y);
      box.addChild(p);
      y += p.height + 10;
    }
    const bottomSpace = s.chosen !== undefined ? 96 : 24;
    box.position.set(12, Math.max(this.top + 60, this.H - bottomSpace - h));
    this.content.addChild(box);
    gsap.from(box, { alpha: 0, y: box.y + 20, duration: 0.3 });
    if (s.chosen !== undefined) {
      const go = new Btn('Continue', 240, 56, this.onDone, 'green');
      go.position.set(this.W / 2, this.H - 50);
      this.content.addChild(go);
    }
  }
  private async choose(i: number): Promise<void> {
    const pick = chooseEvent(this.run, i);
    this.changed();
    this.build();
    if (pick) await this.resolvePick(pick);
  }
  private async resolvePick(pick: Pick): Promise<void> {
    const s = this.run.screen;
    if (s.kind !== 'event') return;
    if (pick.what === 'add') {
      const id = await chooseCard(this, pick.cards, 'Choose a card');
      if (id) {
        takeCard(this.run, id);
        this.toast(`${cardDef(id).name} added`);
      }
    } else if (pick.what === 'remove') {
      const i = await pickFromDeck(this, this.run, 'remove', 'Remove a card', false);
      if (i !== null) {
        this.toast(`${cardDef(this.run.deck[i]).name} removed`);
        removeCard(this.run, i);
      }
    } else {
      const i = await pickFromDeck(this, this.run, 'upgrade', 'Upgrade a card', false);
      if (i !== null) {
        this.toast(`${cardDef(this.run.deck[i]).name} upgraded`);
        upgradeCard(this.run, i);
      }
    }
    s.pick = undefined;
    this.changed();
  }
}

// ------------------------------------------------------------------ end of run

export class EndScene extends RunScreen {
  constructor(ctx: Ctx, run: RunState, onTitle: () => void, onNew: () => void) {
    super(ctx);
    const won = run.screen.kind === 'won';
    this.paintBg(bgTexture(won ? ['bg_boss_act1', 'bg_act1'] : ['bg_act1']), won ? 0.5 : 0.7);
    this.vignette(200, 300);
    if (!won) this.bg.addChild(new Graphics().rect(-this.ext - 2, 0, this.W + this.ext * 2 + 4, this.H).fill({ color: 0x3a0000, alpha: 0.25 }));
    const cy = this.H * 0.26;
    const t = headText(won ? 'Year 1 complete' : 'Run over', won ? 58 : 70, won ? {} : { fill: 0xff5a4a });
    t.position.set(this.W / 2, cy);
    if (t.width > this.W - 30) t.scale.set((this.W - 30) / t.width);
    this.content.addChild(t);
    gsap.from(t.scale, { x: t.scale.x * 2, y: t.scale.y * 2, duration: 0.5, ease: 'back.out(1.6)' });
    const lostAt = run.screen.kind === 'lost' ? run.map[run.screen.node] : undefined;
    const story = won
      ? 'Bobby drops his mop, sniffs, and slips you a crumpled note: "The Forbidden Wing is not as empty as they say." Act 2 is still being built.'
      : `${enemyName(lostAt?.enemy) || 'A foe'} got the better of you on floor ${run.path.length} of ${ROWS}.`;
    const sub = bodyText(story, 19, C.text, { align: 'center', wordWrap: true, wordWrapWidth: this.W - 50 });
    sub.anchor.set(0.5, 0);
    sub.position.set(this.W / 2, cy + 46);
    this.content.addChild(sub);
    // stats
    const stats: [string, string][] = [
      ['Floors climbed', `${run.path.length} / ${ROWS}`],
      ['Fights won', String(run.fights)],
      ['Gold', String(run.gold)],
      ['Deck', `${run.deck.length} cards`],
      ['Relics', run.relics.length ? run.relics.map((r) => RELIC_BY_ID[r]?.name ?? r).join(', ') : 'none'],
    ];
    const pw = this.W - 48;
    const p = new Container();
    const rowH = 30;
    p.addChild(panel(pw, stats.length * rowH + 24, 10, 0.9));
    stats.forEach(([k, v], i) => {
      const a = bodyText(k, 18, C.textDim);
      a.position.set(16, 12 + i * rowH);
      const b = bodyText(v, 18, 0xfff0d0, { fontWeight: '600', wordWrap: true, wordWrapWidth: pw - 150, align: 'right' });
      b.anchor.set(1, 0);
      b.position.set(pw - 16, 12 + i * rowH);
      p.addChild(a, b);
    });
    p.position.set(24, sub.y + sub.height + 26);
    this.content.addChild(p);
    gsap.from(p, { alpha: 0, y: p.y + 20, duration: 0.4, delay: 0.3 });
    const nb = new Btn('New run', 260, 56, onNew, 'green');
    nb.position.set(this.W / 2, this.H - 124);
    const tb = new Btn('Title screen', 260, 48, onTitle);
    tb.position.set(this.W / 2, this.H - 60);
    this.content.addChild(nb, tb);
    if (won) embers(this.bg, this.W, this.H, 0xffd070, 40);
  }
}
