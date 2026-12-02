// The sorting quiz at the start of a run: one question, four obvious answers
// (one per house). The answer picks your house and adds its starter card.

import { Container, Graphics, Sprite } from 'pixi.js';
import { richBody } from '../richText';
import { T, has } from '../assets';
import gsap from 'gsap';
import { CONFIG, HOUSES, QUIZ } from '../../game/data';
import { chooseStarter, sortInto, starterOf, type RunState } from '../../game/run';
import { ownedHouseCards } from '../../game/meta';
import { Carousel } from './widgets';
import { C, bodyText, headText, hex } from '../theme';
import { Btn, CARD_SIZE, Ctx, RunScreen, SCREEN_BG, bgTexture, cardSprite, divider, kill, panel, vGrad } from './kit';
import { sfx } from '../../audio/audio';

/** A simple heraldic shield split in the house's two colours. */
export function crest(house: string, size: number): Container {
  const h = HOUSES[house];
  const c = new Container();
  // the painted crest from src/art/crests when it is there
  if (has(`crest_${house}`)) {
    const s = new Sprite(T(`crest_${house}`));
    s.anchor.set(0.5);
    s.width = s.height = size * 1.3;
    c.addChild(s);
    return c;
  }
  const w = size;
  const ht = size * 1.15;
  const shape = (g: Graphics): Graphics =>
    g.moveTo(-w / 2, -ht / 2).lineTo(w / 2, -ht / 2).lineTo(w / 2, ht * 0.05).quadraticCurveTo(w / 2, ht * 0.35, 0, ht / 2).quadraticCurveTo(-w / 2, ht * 0.35, -w / 2, ht * 0.05).closePath();
  const base = shape(new Graphics()).fill(hex(h.color)).stroke({ width: size * 0.06, color: 0x120a07 });
  const half = new Graphics().rect(0, -ht / 2, w / 2, ht).fill(hex(h.color2));
  const m = shape(new Graphics()).fill(0xffffff);
  half.mask = m;
  const rim = shape(new Graphics()).stroke({ width: size * 0.035, color: C.gold });
  rim.scale.set(0.86);
  const letter = headText(h.name[0], size * 0.62, { fill: 0xfff4d8 });
  letter.y = -size * 0.02;
  c.addChild(base, half, m, rim, letter);
  return c;
}

export class QuizScene extends RunScreen {
  private run: RunState;
  private save: () => void;
  private onDone: () => void;
  constructor(ctx: Ctx, run: RunState, save: () => void, onDone: () => void) {
    super(ctx);
    this.run = run;
    this.save = save;
    this.onDone = onDone;
    this.paintBg(bgTexture(SCREEN_BG.quiz), 0.4, 'top');
    this.vignette(220, 260);
    if (run.house) this.reveal(run.house, false);
    else this.ask();
  }

  private ask(): void {
    const s = this.run.screen;
    if (s.kind !== 'quiz') return;
    const q = QUIZ[s.q];
    const t = headText('The Sorting', 50);
    t.position.set(this.W / 2, this.top + 60);
    this.content.addChild(t);
    const sub = bodyText('Before Year 1 begins, one question decides your house.', 17, C.textDim, { align: 'center', wordWrap: true, wordWrapWidth: this.W - 50 });
    sub.anchor.set(0.5, 0);
    sub.position.set(this.W / 2, this.top + 90);
    this.content.addChild(sub);
    const d = divider(this.W - 90);
    d.position.set(this.W / 2, sub.y + sub.height + 14);
    this.content.addChild(d);
    const qt = bodyText(q.q, 26, 0xfff0d0, { align: 'center', wordWrap: true, wordWrapWidth: this.W - 50, fontWeight: '600' });
    qt.anchor.set(0.5, 0);
    qt.position.set(this.W / 2, d.y + 22);
    this.content.addChild(qt);
    gsap.from(qt, { alpha: 0, y: qt.y + 10, duration: 0.4, delay: 0.1 });

    const w = this.W - 32;
    const rowH = 76;
    const startY = Math.max(qt.y + qt.height + 26, this.H - 40 - s.order.length * (rowH + 12));
    s.order.forEach((house, i) => {
      const h = HOUSES[house];
      const row = new Container();
      const g = new Graphics();
      g.roundRect(0, 0, w, rowH, 10).fill({ fill: vGrad([[0, '#2a2018'], [1, '#100b08']]) }).stroke({ width: 3, color: 0x050302 });
      g.roundRect(3, 3, w - 6, rowH - 6, 8).stroke({ width: 1.5, color: hex(h.color2 === '#1a1a1a' ? h.color : h.color2), alpha: 0.9 });
      g.roundRect(8, 10, 8, rowH - 20, 4).fill(hex(h.color));
      row.addChild(g);
      const cr = crest(house, 34);
      cr.position.set(44, rowH / 2);
      row.addChild(cr);
      const a = bodyText(q.a[house], 20, 0xfff0d0, { wordWrap: true, wordWrapWidth: w - 90, fontWeight: '600' });
      // long answers wrap to two lines: shrink them to stay clear of the house name
      if (a.height > rowH - 40) a.style.fontSize = 20 * Math.sqrt((rowH - 40) / a.height);
      a.position.set(74, 10);
      const hn = bodyText(h.name.toUpperCase(), 13, hex(h.color === '#1a1a1a' ? h.color2 : h.color), { letterSpacing: 2, fontWeight: '600' });
      hn.position.set(74, rowH - 26);
      row.addChild(a, hn);
      row.position.set(16, startY + i * (rowH + 12));
      row.eventMode = 'static';
      row.cursor = 'pointer';
      row.on('pointerdown', () => gsap.to(row.scale, { x: 0.97, y: 0.97, duration: 0.08 }));
      row.on('pointerupoutside', () => gsap.to(row.scale, { x: 1, y: 1, duration: 0.15 }));
      row.on('pointertap', () => {
        sfx('tap');
        this.pick(house);
      });
      this.content.addChild(row);
      gsap.from(row, { alpha: 0, x: row.x + 30, duration: 0.35, delay: 0.25 + i * 0.08 });
    });
  }

  private pick(house: string): void {
    sortInto(this.run, house);
    this.save();
    gsap.to(this.content, {
      alpha: 0,
      duration: 0.25,
      onComplete: () => {
        for (const ch of this.content.removeChildren()) kill(ch as Container);
        this.content.alpha = 1;
        this.reveal(house, true);
      },
    });
  }

  private reveal(house: string, animate: boolean): void {
    const h = HOUSES[house];
    const color = hex(h.color);
    // house-coloured light behind the crest
    const glow = new Graphics();
    for (let i = 0; i < 26; i++) glow.circle(0, 0, 30 + i * 7).fill({ color, alpha: 0.03 });
    glow.position.set(this.W / 2, this.top + 120);
    this.content.addChild(glow);
    gsap.to(glow.scale, { x: 1.1, y: 1.1, duration: 2, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    const cr = crest(house, 96);
    cr.position.set(this.W / 2, this.top + 120);
    this.content.addChild(cr);
    const you = bodyText('YOU BELONG IN', 16, C.textDim, { letterSpacing: 3, fontWeight: '600' });
    you.anchor.set(0.5);
    you.position.set(this.W / 2, this.top + 200);
    const name = headText(h.name, 58);
    name.position.set(this.W / 2, this.top + 236);
    if (name.width > this.W - 40) name.scale.set((this.W - 40) / name.width);
    const motto = bodyText(`“${h.motto ?? ''}”`, 18, C.goldLight, { fontStyle: 'italic' });
    motto.anchor.set(0.5);
    motto.position.set(this.W / 2, this.top + 272);
    this.content.addChild(you, name, motto);

    const pw = this.W - 32;
    const info = new Container();
    const lines = richBody(`House power: ${h.mechanic ?? ''}\nHead of house: ${h.head ?? ''}`, 16, C.text, { wordWrapWidth: pw - 28, lineHeight: 21 });
    info.addChild(panel(pw, lines.height + 22, 10, 0.9));
    lines.position.set(14, 11);
    info.addChild(lines);
    info.position.set(16, this.top + 294);
    this.content.addChild(info);

    const starter = CONFIG.house_starters[house];
    // the free house card plus any bought in the Store: swipe to choose
    const options = [starter, ...ownedHouseCards(house).map((c) => c.id)].filter(Boolean);
    const btnY = this.H - 50;
    const top = info.y + info.height + 30;
    const choose = options.length > 1;
    const label = bodyText(choose ? 'CHOOSE YOUR HOUSE CARD' : 'HOUSE CARD ADDED TO YOUR DECK', 14, C.textDim, { letterSpacing: 2, fontWeight: '600' });
    label.anchor.set(0.5);
    label.position.set(this.W / 2, top - 10);
    this.content.addChild(label);
    if (starter) {
      const room = btnY - 40 - top - (choose ? 16 : 22);
      const sc = Math.min(choose ? 0.4 : 0.42, room / CARD_SIZE.h);
      const ch = CARD_SIZE.h * sc;
      if (choose) {
        const cur = Math.max(0, options.indexOf(starterOf(this.run) ?? starter));
        const car = new Carousel(options.length, cur, this.W, ch + 24, (i) => cardSprite(options[i], sc), (i) => {
          chooseStarter(this.run, options[i]);
          this.save();
        }, CARD_SIZE.w * sc + 18);
        car.position.set(this.W / 2, top + ch / 2 + 2);
        this.content.addChild(car);
        if (animate) gsap.from(car, { alpha: 0, y: car.y + 40, duration: 0.5, delay: 0.6, ease: 'back.out(1.4)' });
      } else {
        const card = cardSprite(starter, sc);
        card.position.set(this.W / 2, top + ch / 2);
        this.content.addChild(card);
        if (animate) gsap.from(card, { alpha: 0, y: card.y + 40, duration: 0.5, delay: 0.6, ease: 'back.out(1.4)' });
        const more = bodyText('Stronger house cards are sold in the Store', 13, C.textDim, { fontStyle: 'italic' });
        more.anchor.set(0.5, 0);
        more.position.set(this.W / 2, top + ch + 4);
        this.content.addChild(more);
      }
    }
    const go = new Btn('Next: difficulty', 260, 56, this.onDone, 'green');
    go.position.set(this.W / 2, btnY);
    this.content.addChild(go);
    if (animate) {
      gsap.from(cr.scale, { x: 0.2, y: 0.2, duration: 0.7, ease: 'back.out(1.8)' });
      gsap.from([you, name, motto, info], { alpha: 0, y: '+=14', duration: 0.4, stagger: 0.1, delay: 0.3 });
      gsap.from(go, { alpha: 0, duration: 0.4, delay: 1 });
      for (let i = 0; i < 24; i++) {
        const sp = new Graphics().star(0, 0, 4, 4, 1.5).fill(i % 2 ? hex(h.color2) : 0xfff0c0);
        sp.position.set(this.W / 2, this.top + 120);
        this.content.addChild(sp);
        const a = Math.random() * Math.PI * 2;
        const r = 80 + Math.random() * 120;
        gsap.to(sp, { x: sp.x + Math.cos(a) * r, y: sp.y + Math.sin(a) * r, alpha: 0, rotation: 3, duration: 1 + Math.random() * 0.6, ease: 'power2.out', onComplete: () => kill(sp) });
      }
    }
  }
}
