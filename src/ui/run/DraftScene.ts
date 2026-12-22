// Daily Challenge draft (Khen 2026-12-18): before the map, 5 rounds of
// "pick 1 of 3 spells" (rounds 1-3 spells, 4-5 Grand Spells). The offers come
// from the date, so every player sees the same ones that day. The day's random
// character (origin + portrait) and its 3 starting cards sit on top.

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { HOUSES, ORIGINS, originCards } from '../../game/data';
import { DAILY } from '../../game/daily';
import { type RunState } from '../../game/run';
import { C, bodyText, headText } from '../theme';
import { Btn, CARD_SIZE, RunScreen, SCREEN_BG, bgTexture, cardSprite, divider, kill, titleRibbon, type Ctx } from './kit';
import { facePortrait } from './OriginScene';
import { inspectCard } from './overlays';

export class DraftScene extends RunScreen {
  constructor(ctx: Ctx, run: RunState, onPick: (id: string) => void) {
    super(ctx);
    const s = run.screen;
    if (s.kind !== 'draft') return;
    this.paintBg(bgTexture(SCREEN_BG.quiz), 0.5, 'top');
    this.vignette(220, 260);
    const { W, H } = this;
    const rounds = DAILY.draft.length;
    const grand = DAILY.draft[s.round] === 'grand';

    const t = headText('Draft', 34);
    const y = this.top + 36;
    const rib = titleRibbon(t, W - 60, 54);
    if (rib) {
      rib.position.x += W / 2;
      rib.position.y += y;
      this.content.addChild(rib);
    }
    t.position.set(W / 2, y);
    this.content.addChild(t);

    // round pips: gold = drafted, bright = this round, purple rim = a Grand Spell round
    const pips = new Container();
    pips.eventMode = 'none';
    for (let i = 0; i < rounds; i++) {
      const g = DAILY.draft[i] === 'grand';
      const x = (i - (rounds - 1) / 2) * 30;
      const p = new Graphics().circle(x, 0, i === s.round ? 10 : 8);
      p.fill(i < s.round ? C.gold : i === s.round ? 0xfff0c0 : 0x2a2018).stroke({ width: 2.5, color: g ? 0xb48cff : C.gold });
      pips.addChild(p);
    }
    pips.position.set(W / 2, y + 44);
    this.content.addChild(pips);

    // the day's character: portrait, name, origin and house on the left, the origin's 3 cards on the right
    const o = ORIGINS[run.origin ?? ''];
    const own = originCards(run.origin).map((c) => c.id).filter((id) => run.deck.includes(id));
    const who = new Container();
    who.label = 'draftWho';
    const rowH = 84;
    const pw = Math.min(W - 32, 420);
    const cs = (rowH - 4) / CARD_SIZE.h;
    const step = CARD_SIZE.w * cs + 6;
    const cardsW = own.length * step;
    if (run.face) {
      const pic = facePortrait(run.face, 30, 3);
      pic.eventMode = 'none';
      pic.position.set(34, rowH / 2);
      who.addChild(pic);
    }
    const names = new Container();
    names.eventMode = 'none';
    const nameW = pw - 74 - cardsW - 6;
    const name = bodyText(o?.portraits?.[run.face ?? '']?.name ?? '', 17, C.goldLight, { fontWeight: '700', wordWrap: true, wordWrapWidth: nameW, lineHeight: 19 });
    const from = bodyText([o?.name, run.house ? HOUSES[run.house]?.name : ''].filter(Boolean).join('\n'), 14, C.textDim, { lineHeight: 17 });
    from.y = name.height + 1;
    names.addChild(name, from);
    names.position.set(74, (rowH - names.height) / 2);
    who.addChild(names);
    own.forEach((id, i) => {
      const v = cardSprite(id, cs);
      v.label = `draftOwn${i}`;
      for (const ic of v.icons) ic.sprite.eventMode = 'none';
      v.position.set(pw - cardsW + step * (i + 0.5), rowH / 2);
      v.eventMode = 'static';
      v.cursor = 'pointer';
      v.on('pointertap', (e) => {
        e.stopPropagation();
        inspectCard(this, id);
      });
      who.addChild(v);
    });
    who.position.set((W - pw) / 2, y + 62);
    this.content.addChild(who);
    const d = divider(W - 80);
    d.position.set(W / 2, who.y + rowH + 10);
    this.content.addChild(d);

    // the 3 offers in a row under one big card; tap a small one to look, the big one for the full close-up
    const ids = s.offers;
    const btnY = H - 50;
    const deckLine = bodyText(`Deck: ${run.deck.length} of ${run.deck.length + rounds - s.round}`, 14, C.textDim);
    deckLine.anchor.set(0.5);
    deckLine.position.set(W / 2, btnY - 44);
    this.content.addChild(deckLine);
    const rowScale = Math.min(((W - 40) / ids.length - 12) / CARD_SIZE.w, 0.26);
    const rowY = deckLine.y - 18 - (CARD_SIZE.h * rowScale) / 2;
    const topY = d.y + 14;
    const bigScale = Math.min((W - 120) / CARD_SIZE.w, (rowY - (CARD_SIZE.h * rowScale) / 2 - topY - 20) / CARD_SIZE.h);
    const bigY = topY + (CARD_SIZE.h * bigScale) / 2;
    let big: Container | null = null;
    let sel = 0;
    const small = ids.map((id, i) => {
      const v = cardSprite(id, rowScale);
      v.label = `draftOffer${i}`;
      v.position.set(W / 2 + (i - (ids.length - 1) / 2) * (CARD_SIZE.w * rowScale + 14), rowY);
      v.eventMode = 'static';
      v.cursor = 'pointer';
      v.on('pointertap', (e) => {
        e.stopPropagation();
        select(i);
      });
      this.content.addChild(v);
      gsap.from(v, { alpha: 0, y: rowY + 30, duration: 0.35, delay: 0.1 + i * 0.08 });
      return v;
    });
    const select = (i: number): void => {
      sel = i;
      small.forEach((v, k) => {
        gsap.to(v.glow, { alpha: k === i ? 0.9 : 0, duration: 0.2 });
        gsap.to(v, { y: k === i ? rowY - 10 : rowY, duration: 0.2 });
      });
      if (big) kill(big);
      const b = cardSprite(ids[i], bigScale);
      b.label = 'draftBig';
      b.position.set(W / 2, bigY);
      b.eventMode = 'static';
      b.cursor = 'pointer';
      b.on('pointertap', (e) => {
        e.stopPropagation();
        inspectCard(this, ids[i]);
      });
      this.content.addChild(b);
      big = b;
      gsap.from(b, { alpha: 0, duration: 0.15 });
      gsap.from(b.scale, { x: bigScale * 0.92, y: bigScale * 0.92, duration: 0.25, ease: 'back.out(2)' });
    };
    let done = false;
    const take = new Btn(grand ? 'Take Grand Spell' : 'Take spell', 260, 56, () => {
      if (done) return;
      done = true;
      onPick(ids[sel]);
    }, 'green');
    take.label = 'draftTake';
    take.position.set(W / 2, btnY);
    this.content.addChild(take);
    if (ids.length) select(0);
  }
}
