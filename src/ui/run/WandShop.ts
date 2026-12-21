// Wands (design doc 10): the wand picture, and the Store's Wands tab where
// COIN from finished runs buys wands. The wand you carry is picked from a
// carousel when a new run starts (WandPickScene).

import { Container, Graphics, Sprite } from 'pixi.js';
import { richBody } from '../richText';
import { WANDS, WAND_BY_ID, buyWand, meta, selectWand, wandState, type WandDef } from '../../game/meta';
import { T, has } from '../assets';
import { C, bodyText, headText, hex } from '../theme';
import { Btn, RunScreen, panel } from './kit';
import { paintedPanel } from '../uiArt';
import { sfx } from '../../audio/audio';

const NEEDS: Record<string, string> = { easy: 'Win a run on Easy to unlock', normal: 'Win a run on Normal to unlock', hard: 'Win a run on Hard to unlock', nightmare: 'Win a run on Nightmare to unlock' };

/** The wand's picture: real art if it is in src/art/wands, else a drawn stick with a glowing tip. */
export function wandIcon(w: WandDef, size: number): Container {
  if (has(`wand_${w.id}`)) {
    const s = new Sprite(T(`wand_${w.id}`));
    s.anchor.set(0.5);
    s.width = s.height = size;
    return s;
  }
  const c = new Container();
  const g = new Graphics();
  const L = size * 0.8;
  const wood = hex(w.wood);
  const glow = hex(w.glow);
  // handle, shaft and tip, drawn upright then tilted
  g.roundRect(-size * 0.05, -L / 2, size * 0.1, L, size * 0.05).fill(wood).stroke({ width: 2.5, color: 0x050302 });
  g.roundRect(-size * 0.075, L * 0.12, size * 0.15, L * 0.36, size * 0.06).fill(wood).stroke({ width: 2.5, color: 0x050302 });
  g.rect(-size * 0.075, L * 0.12, size * 0.15, size * 0.03).fill({ color: 0x000000, alpha: 0.35 });
  g.rect(-size * 0.075, L * 0.3, size * 0.15, size * 0.03).fill({ color: 0x000000, alpha: 0.35 });
  g.moveTo(-size * 0.02, -L * 0.4).lineTo(-size * 0.02, L * 0.1).stroke({ width: 1.5, color: 0xffffff, alpha: 0.25 });
  for (let i = 4; i > 0; i--) g.circle(0, -L / 2, size * 0.05 * i).fill({ color: glow, alpha: 0.12 });
  g.star(0, -L / 2, 4, size * 0.1, size * 0.035).fill(glow).stroke({ width: 1.5, color: 0x050302 });
  g.rotation = 0.6;
  c.addChild(g);
  return c;
}

/**
 * The Store's Wands tab: a 4 x 4 grid of wands and a detail panel for the one
 * you tapped, drawn into `body` from y0 down to the bottom of the screen.
 * `rebuild` redraws the whole store (COIN changes after a purchase).
 */
export function wandTab(s: RunScreen, body: Container, y0: number, sel: { id: string }, rebuild: () => void): void {
  const { W, H } = s;
  const m = meta();
  const cols = 4;
  const gap = 6;
  const tw = (W - 24 - gap * (cols - 1)) / cols;
  const rows = Math.ceil(WANDS.length / cols);
  const ph = 150;
  // tiles shrink a little on short screens so the detail and button still fit
  const th = Math.max(80, Math.min(96, (H - y0 - ph - 84) / rows - gap));
  const gy = y0;
  WANDS.forEach((w, i) => {
    const st = wandState(w.id, m);
    const t = new Container();
    const picked = w.id === sel.id;
    const art = paintedPanel(tw, th, picked ? 'highlight' : 'dark', 16);
    if (art) t.addChild(art);
    else {
      const g = new Graphics();
      g.roundRect(0, 0, tw, th, 8).fill({ color: picked ? 0x3a2a14 : 0x1a1410, alpha: 0.95 }).stroke({ width: 2.5, color: 0x050302 });
      g.roundRect(2.5, 2.5, tw - 5, th - 5, 6).stroke({ width: picked ? 2.5 : 1.2, color: picked ? C.goldLight : C.gold, alpha: picked ? 1 : 0.5 });
      t.addChild(g);
    }
    // picture, name and tag kept inside the frame's inner edge (about 12 units)
    const k = th / 96;
    const pic = wandIcon(w, 46 * k);
    pic.position.set(tw / 2, 32 * k);
    // locked wands stay clearly visible (a faint picture read as art that failed
    // to load): darkened a little, with a padlock in the corner
    if (st === 'locked' || st === 'soon') {
      for (const o of [pic, ...pic.children]) if ('tint' in o) (o as Sprite).tint = 0x9a9088;
      pic.alpha = 0.8;
    }
    t.addChild(pic);
    if (st === 'locked' || st === 'soon') {
      const lock = new Graphics()
        .roundRect(-6, -9, 12, 12, 6)
        .stroke({ width: 2.4, color: 0xc8b890 })
        .roundRect(-8, -3, 16, 12, 2)
        .fill(0xc8b890)
        .stroke({ width: 1.5, color: 0x1a120a })
        .circle(0, 3, 1.8)
        .fill(0x1a120a);
      lock.position.set(tw - 18, 20);
      t.addChild(lock);
    }
    const name = bodyText(w.name.replace(' Wand', ''), 15, 0xfff0d0, { fontWeight: '600' });
    name.anchor.set(0.5, 0);
    name.position.set(tw / 2, th - 44);
    if (name.width > tw - 20) name.scale.set((tw - 20) / name.width);
    t.addChild(name);
    const tag =
      st === 'owned'
        ? m.wand === w.id
          ? ['CARRYING', 0x9ae07a]
          : ['OWNED', C.textDim]
        : st === 'buy' || st === 'poor'
          ? [`${w.price} COIN`, st === 'buy' ? C.goldLight : 0x8a7a68]
          : [st === 'soon' ? 'SOON' : 'LOCKED', 0x8a7a68];
    const tg = bodyText(tag[0] as string, 12, tag[1] as number, { fontWeight: '600', letterSpacing: 1 });
    tg.anchor.set(0.5, 0);
    tg.position.set(tw / 2, th - 27);
    t.addChild(tg);
    t.position.set(12 + (i % cols) * (tw + gap), gy + Math.floor(i / cols) * (th + gap));
    t.eventMode = 'static';
    t.cursor = 'pointer';
    t.on('pointertap', () => {
      sel.id = w.id;
      rebuild();
    });
    body.addChild(t);
  });

  // detail of the selected wand
  const w = WAND_BY_ID[sel.id];
  const st = wandState(sel.id, m);
  const dy = gy + rows * (th + gap) + 2;
  const pw = W - 24;
  const box = new Container();
  box.addChild(panel(pw, ph, 10, 0.95));
  const big = wandIcon(w, 74);
  big.position.set(44, ph / 2);
  box.addChild(big);
  const nm = headText(w.name, 26);
  nm.anchor.set(0, 0.5);
  nm.position.set(86, 30);
  if (nm.width > pw - 100) nm.scale.set((pw - 100) / nm.width);
  box.addChild(nm);
  const tx = richBody(w.text, 16, C.text, { wordWrapWidth: pw - 104 });
  tx.position.set(86, 48);
  box.addChild(tx);
  let ty = tx.y + tx.height;
  if (w.active) {
    const ac = richBody(`${w.active.name}: ${w.active.text}`, 14, C.goldLight, { wordWrapWidth: pw - 104 });
    ac.position.set(86, ty + 4);
    box.addChild(ac);
    ty = ac.y + ac.height;
  }
  const why =
    st === 'soon' ? w.soon ?? 'Coming in a later update.' : st === 'locked' ? NEEDS[w.needs ?? 'normal'] : st === 'poor' ? `You need ${w.price - m.coin} more COIN.` : '';
  if (why) {
    const wy = bodyText(why, 14, 0xc8a070, { wordWrap: true, wordWrapWidth: pw - 104 });
    wy.position.set(86, ty + 4);
    box.addChild(wy);
  }
  box.position.set(12, dy);
  body.addChild(box);

  const by = Math.min(H - 34, dy + ph + 34);
  let action: Btn;
  if (st === 'owned') {
    action = new Btn(m.wand === sel.id ? 'Carrying it' : 'Carry this wand', 230, 50, () => {
      selectWand(sel.id);
      s.toast(`${w.name} ready`);
      rebuild();
    }, 'green');
    action.setEnabled(m.wand !== sel.id);
  } else {
    action = new Btn(`Buy for ${w.price} COIN`, 230, 50, () => {
      if (!buyWand(sel.id)) return;
      sfx('coin');
      s.toast(`${w.name} unlocked!`);
      rebuild();
    }, 'gold');
    action.setEnabled(st === 'buy');
  }
  action.position.set(W / 2, by);
  body.addChild(action);
}
