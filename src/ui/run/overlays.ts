// Full-screen overlays shared by the run screens: deck view, pick a card from
// the deck (remove / upgrade), choose 1 of N new cards, inspect one card.

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { canUpgrade, cardDef, levelsAhead } from '../../game/data';
import { evoDock, evoPanelsEnd, evoStrip } from '../evoStrip';
import { CardView } from '../CardView';
import { showGloss } from '../gloss';
import { glossPanel } from '../hud';
import { cardKeys } from '../richText';
import { masteryBox } from '../masteryBox';
import { masteryLevel } from '../../game/meta';
import { battleDeck, canPayEvo, readyEvolutions, type RunState } from '../../game/run';
import { showEvolutions } from './EvolveOverlay';
import { C, bodyText, headText } from '../theme';
import { Btn, CARD_SIZE, CardGrid, RunScreen, cardSprite, divider, kill } from './kit';
import { onBack } from '../back';

/** What a close-up needs from the screen it opens over (run screens and the battle). */
type CardHost = Pick<RunScreen, 'W' | 'H' | 'top' | 'ext' | 'foot' | 'overlay'>;

function layerFor(s: CardHost, alpha = 0.95): Container {
  const layer = new Container();
  layer.eventMode = 'static';
  const dim = new Graphics().rect(-s.ext - 2, 0, s.W + s.ext * 2 + 4, s.H + s.foot).fill({ color: 0x07050a, alpha });
  dim.eventMode = 'static';
  layer.addChild(dim);
  s.overlay.addChild(layer);
  gsap.from(layer, { alpha: 0, duration: 0.18 });
  return layer;
}

export function close(layer: Container): void {
  layer.eventMode = 'none';
  gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
}

function title(layer: Container, s: RunScreen, text: string, sub?: string): number {
  const t = headText(text, 36);
  t.position.set(s.W / 2, s.top + 44);
  layer.addChild(t);
  let y = s.top + 64;
  if (sub) {
    const st = bodyText(sub, 17, C.textDim, { align: 'center', wordWrap: true, wordWrapWidth: s.W - 40 });
    st.anchor.set(0.5, 0);
    st.position.set(s.W / 2, y);
    layer.addChild(st);
    y += st.height + 6;
  }
  const d = divider(s.W - 80);
  d.position.set(s.W / 2, y + 6);
  layer.addChild(d);
  return y + 18;
}

/**
 * One card shown large, with every status and keyword on it explained above
 * it (tap an icon on the card to bring its explanation forward). Tap anywhere
 * else to close. `ahead` adds the levels the card can still reach along the
 * bottom, as in battle (Khen 2026-12-26).
 */
export function inspectCard(s: CardHost, id: string, extra?: (layer: Container, bottom: number) => void, mastery?: number, ahead = false): Container {
  const layer = layerFor(s, 0.86);
  const def = cardDef(id);
  const panels: Record<string, Container> = {};
  let y = s.top + 10;
  // Spell Mastery: the current level's passive, under the card (nothing at M0)
  const mb = extra ? null : masteryBox(def, mastery ?? masteryLevel(def.id), s.W - 60);
  const hintH = 30;
  const levels = ahead ? levelsAhead(id) : [];
  const dockUnder = 12 + hintH + (mb ? mb.height + 8 : 0);
  let hidden = false;
  for (const k of cardKeys(def).slice(0, 4)) {
    const p = glossPanel(k, s.W - 24, false);
    if (levels.length && y > s.top + 10 && y + p.height > evoPanelsEnd(s.H, dockUnder)) {
      p.destroy({ children: true });
      hidden = true;
      break;
    }
    p.position.set(12, y);
    p.eventMode = 'none';
    layer.addChild(p);
    panels[k] = p;
    y += p.height + 6;
  }
  // room below the card: Mastery box (its real height) + the close hint
  const bottom = extra ? s.H * 0.8 : s.H - hintH - 12 - (mb ? mb.height + 18 : 0);
  const most = Math.min((s.W - 60) / CARD_SIZE.w, (s.H * 0.62) / CARD_SIZE.h);
  const dock = levels.length ? evoDock(s.H, y + 10, dockUnder, most) : null;
  const scale = dock?.scale ?? Math.min(most, (bottom - y - 10) / CARD_SIZE.h);
  const v = new CardView({ uid: -1, def }, false, undefined, mastery);
  v.scale.set(scale);
  v.position.set(s.W / 2, dock?.y ?? Math.max(y + 10 + (CARD_SIZE.h * scale) / 2, Math.min(s.H * 0.44, bottom - (CARD_SIZE.h * scale) / 2)));
  layer.addChild(v);
  gsap.from(v.scale, { x: scale * 0.6, y: scale * 0.6, duration: 0.25, ease: 'back.out(1.8)' });
  for (const { key, sprite } of v.icons) {
    sprite.eventMode = 'static';
    sprite.cursor = 'pointer';
    sprite.on('pointertap', (e) => {
      e.stopPropagation();
      const p = panels[key];
      if (p) gsap.fromTo(p.scale, { x: 1.04, y: 1.04 }, { x: 1, y: 1, duration: 0.3 });
      else showGloss(key);
    });
  }
  if (mb) {
    mb.position.set(s.W / 2, v.y + (CARD_SIZE.h * scale) / 2 + 12);
    layer.addChild(mb);
  }
  if (extra) extra(layer, v.y + (CARD_SIZE.h * scale) / 2);
  else {
    const hint = bodyText(v.icons.length ? `Tap an icon to ${hidden ? 'read it' : 'find it above'}. Tap anywhere to close` : 'Tap anywhere to close', 15, C.textDim);
    hint.anchor.set(0.5);
    // under the Mastery box (never over it), else near the bottom
    const under = mb ? mb.y + mb.height + 4 + hintH / 2 : v.y + (CARD_SIZE.h * scale) / 2 + 20;
    hint.position.set(s.W / 2, dock ? under : mb ? Math.min(s.H - 20, under) : s.H - 40);
    layer.addChild(hint);
    layer.on('pointertap', () => close(layer));
  }
  if (dock) {
    // built once the card has landed, so the zoom stays smooth
    gsap.delayedCall(0.25, () => {
      if (layer.destroyed || layer.eventMode === 'none') return;
      const strip = evoStrip(levels, s.W - 24, dock.cw, (at) => inspectCard(s, at, undefined, mastery), { mastery, center: true });
      strip.position.set(12, dock.stripY);
      layer.addChild(strip);
      gsap.from(strip, { alpha: 0, duration: 0.18 });
    });
  }
  onBack(layer, () => close(layer));
  return layer;
}

/**
 * The whole deck. Tap a card to see it big. Cards whose uses earned an
 * evolution show "Lv N: X gold" (plus "+N runes" on a Grand Spell) and tapping one offers it (gold pays for it).
 * `onChange` saves the run after an evolution; without it the view is read-only.
 */
export function showDeck(s: RunScreen, run: RunState, onChange?: () => void): void {
  const layer = layerFor(s);
  const ready = onChange ? readyEvolutions(run) : [];
  const y = title(layer, s, `Your deck (${run.deck.length})`, ready.length ? `${ready.length === 1 ? '1 card is' : `${ready.length} cards are`} ready to evolve. Tap one to evolve it with gold (Grand Spells also take runes).` : undefined);
  const gridH = s.H - y - 90;
  const deck = battleDeck(run);
  // each copy has its own level and its own ready tag
  const readyOf = (i: number) => ready.find((r) => r.at === i);
  const grid = new CardGrid(deck, s.W - 32, gridH, (i) => {
    const r = readyOf(i);
    if (!r || !onChange) return void inspectCard(s, deck[i], undefined, undefined, true);
    close(layer);
    void showEvolutions(s, run, onChange, r.at).then(() => showDeck(s, run, onChange));
  });
  grid.views.forEach((v, i) => {
    const r = readyOf(i);
    if (!r) return;
    const tag = new Container();
    const ok = canPayEvo(run, r);
    const txt = headText(`Lv ${r.stage}: ${r.cost} gold${r.runes ? ` +${r.runes} rune${r.runes === 1 ? '' : 's'}` : ''}`, 14, { fill: ok ? C.gold : 0xb0a8a0 });
    const w = txt.width + 14;
    const bg = new Graphics()
      .roundRect(-w / 2, -11, w, 22, 7)
      .fill({ color: ok ? 0x3a2608 : 0x24201c, alpha: 0.96 })
      .stroke({ width: 1.5, color: ok ? C.gold : 0x6a6058 });
    tag.addChild(bg, txt);
    // on the grid beside the card, along its bottom edge
    tag.position.set(v.x, v.y + (CARD_SIZE.h * v.scale.y) / 2 - 14);
    tag.eventMode = 'none';
    v.parent?.addChild(tag);
  });
  grid.position.set(16, y);
  layer.addChild(grid);
  const b = new Btn('Close', 200, 50, () => close(layer));
  b.position.set(s.W / 2, s.H - 45);
  layer.addChild(b);
  onBack(layer, () => close(layer));
}

/**
 * Pick a card from the deck to remove or upgrade. Resolves with its index,
 * or null when the player backs out (only if `cancel` is allowed).
 */
export function pickFromDeck(s: RunScreen, run: RunState, mode: 'remove' | 'upgrade', heading: string, cancel = true): Promise<number | null> {
  return new Promise((resolve) => {
    const layer = layerFor(s);
    const sub = mode === 'remove' ? 'Tap the card to take out of your deck.' : 'Tap a card to see its upgrade.';
    const y = title(layer, s, heading, sub);
    const ok = (i: number): boolean => mode === 'remove' || canUpgrade(run.deck[i]);
    const grid = new CardGrid(
      battleDeck(run),
      s.W - 32,
      s.H - y - (cancel ? 90 : 20),
      (i) => confirm(i),
      (i) => !ok(i),
    );
    grid.position.set(16, y);
    layer.addChild(grid);
    onBack(layer, () => {
      if (!cancel) return;
      close(layer);
      resolve(null);
    });
    if (cancel) {
      const b = new Btn('Cancel', 200, 50, () => {
        close(layer);
        resolve(null);
      });
      b.position.set(s.W / 2, s.H - 45);
      layer.addChild(b);
    }
    const confirm = (i: number): void => {
      const c = layerFor(s, 0.9);
      const id = run.deck[i];
      if (mode === 'upgrade') {
        const sc = Math.min((s.W - 48) / 2 / CARD_SIZE.w, (s.H * 0.42) / CARD_SIZE.h);
        const a = cardSprite(id, sc);
        const b = cardSprite(`${id}+`, sc);
        const cy = s.H * 0.4;
        a.position.set(s.W / 2 - (CARD_SIZE.w * sc) / 2 - 8, cy);
        b.position.set(s.W / 2 + (CARD_SIZE.w * sc) / 2 + 8, cy);
        c.addChild(a, b);
        const arrow = headText('▶', 34);
        arrow.position.set(s.W / 2, cy);
        c.addChild(arrow);
        const t = headText('Upgrade this card?', 30);
        t.position.set(s.W / 2, cy - (CARD_SIZE.h * sc) / 2 - 34);
        c.addChild(t);
        gsap.from(b, { alpha: 0, x: b.x + 30, duration: 0.3, delay: 0.1 });
      } else {
        const sc = Math.min((s.W - 120) / CARD_SIZE.w, (s.H * 0.5) / CARD_SIZE.h);
        const a = cardSprite(id, sc);
        a.position.set(s.W / 2, s.H * 0.4);
        c.addChild(a);
        const t = headText('Remove this card?', 30);
        t.position.set(s.W / 2, a.y - (CARD_SIZE.h * sc) / 2 - 30);
        c.addChild(t);
      }
      const yes = new Btn(mode === 'remove' ? 'Remove' : 'Upgrade', 220, 54, () => {
        close(c);
        close(layer);
        resolve(i);
      }, mode === 'remove' ? 'red' : 'green');
      yes.position.set(s.W / 2, s.H - 120);
      const no = new Btn('Back', 220, 46, () => close(c));
      onBack(c, () => close(c));
      no.position.set(s.W / 2, s.H - 60);
      c.addChild(yes, no);
    };
  });
}

/**
 * Choose 1 of a few new cards: a big preview of the selected card, the
 * options in a row underneath, then Take or Skip.
 */
export function chooseCard(s: RunScreen, ids: string[], heading: string, canSkip = true, intoLayer?: Container): Promise<string | null> {
  return new Promise((resolve) => {
    const layer = intoLayer ?? layerFor(s);
    // a choice: back does nothing here (Skip is a button of its own)
    onBack(layer, () => undefined);
    const y = title(layer, s, heading, 'Tap a card to look at it, then add it to your deck.');
    const rowScale = Math.min(((s.W - 40) / ids.length - 10) / CARD_SIZE.w, 0.26);
    const rowY = s.H - 150 - (CARD_SIZE.h * rowScale) / 2;
    const bigScale = Math.min((s.W - 120) / CARD_SIZE.w, (rowY - (CARD_SIZE.h * rowScale) / 2 - y - 24) / CARD_SIZE.h);
    const bigY = y + 8 + (CARD_SIZE.h * bigScale) / 2;
    let big: Container | null = null;
    let sel = 0;
    const small = ids.map((id, i) => {
      const v = cardSprite(id, rowScale);
      v.position.set(s.W / 2 + (i - (ids.length - 1) / 2) * (CARD_SIZE.w * rowScale + 12), rowY);
      v.eventMode = 'static';
      v.cursor = 'pointer';
      v.on('pointertap', (e) => {
        e.stopPropagation();
        select(i);
      });
      layer.addChild(v);
      return v;
    });
    const select = (i: number): void => {
      sel = i;
      small.forEach((v, k) => {
        gsap.to(v.glow, { alpha: k === i ? 0.9 : 0, duration: 0.2 });
        gsap.to(v, { y: k === i ? rowY - 10 : rowY, duration: 0.2 });
      });
      if (big) kill(big);
      big = cardSprite(ids[i], bigScale);
      big.position.set(s.W / 2, bigY);
      layer.addChildAt(big, 1);
      gsap.from(big, { alpha: 0, duration: 0.15 });
      gsap.from(big.scale, { x: bigScale * 0.92, y: bigScale * 0.92, duration: 0.25, ease: 'back.out(2)' });
    };
    const take = new Btn('Add to deck', canSkip ? 200 : 260, 54, () => {
      close(layer);
      resolve(ids[sel]);
    }, 'green');
    take.position.set(canSkip ? s.W / 2 - 64 : s.W / 2, s.H - 50);
    layer.addChild(take);
    if (canSkip) {
      const skip = new Btn('Skip', 110, 54, () => {
        close(layer);
        resolve(null);
      });
      skip.position.set(s.W / 2 + 112, s.H - 50);
      layer.addChild(skip);
    }
    if (ids.length) select(0);
    else {
      close(layer);
      resolve(null);
    }
  });
}
