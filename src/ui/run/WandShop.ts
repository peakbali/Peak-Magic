// The wand workshop (design doc 10): spend COIN from finished runs on wands
// and pick the one you carry into the next run. A 4 x 4 grid of wands, and a
// detail panel for the one you tapped. Opened from the title screen.

import { Container, Graphics, Sprite } from 'pixi.js';
import { richBody } from '../richText';
import gsap from 'gsap';
import { WANDS, WAND_BY_ID, buyWand, meta, selectWand, wandState, type WandDef } from '../../game/meta';
import { T, has } from '../assets';
import { C, bodyText, headText, hex, numText } from '../theme';
import { Btn, RunScreen, kill, panel } from './kit';
import { paintedPanel } from '../uiArt';
import { onBack } from '../back';

const NEEDS: Record<string, string> = { normal: 'Beat Year 1 to unlock', hard: 'Clear Hard to unlock (coming later)', extreme: 'Clear Extreme to unlock (coming later)' };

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

export async function openWandShop(s: RunScreen, onClose: () => void): Promise<void> {
  const { W, H, ext, top } = s;
  const layer = new Container();
  layer.eventMode = 'static';
  layer.addChild(new Graphics().rect(-ext - 2, 0, W + ext * 2 + 4, H).fill({ color: 0x05030a, alpha: 0.985 }));
  s.overlay.addChild(layer);
  gsap.from(layer, { alpha: 0, duration: 0.2 });
  const body = new Container();
  layer.addChild(body);
  let sel = meta().wand;
  onBack(layer, () => {
    layer.eventMode = 'none';
    gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
    onClose();
  });

  const build = (): void => {
    for (const ch of body.removeChildren()) kill(ch as Container);
    const m = meta();
    const head = headText('Wand workshop', 40);
    head.position.set(W / 2, top + 40);
    body.addChild(head);
    const coin = new Container();
    const ic = new Graphics().circle(0, 0, 11).fill(0xf0c040).stroke({ width: 2.5, color: 0x050302 });
    ic.circle(0, 0, 6).stroke({ width: 1.5, color: 0x8a6010 });
    const n = numText(`${m.coin} COIN`, 22, C.goldLight);
    n.anchor.set(0, 0.5);
    n.position.set(18, 1);
    coin.addChild(ic, n);
    coin.position.set(W / 2 - (18 + n.width) / 2, top + 76);
    body.addChild(coin);
    const sub = bodyText('Carry one wand into each run. Earn COIN by climbing floors, finding recipes and beating Year 1.', 15, C.textDim, {
      align: 'center',
      wordWrap: true,
      wordWrapWidth: W - 50,
    });
    sub.anchor.set(0.5, 0);
    sub.position.set(W / 2, top + 94);
    body.addChild(sub);

    // grid
    const cols = 4;
    const gap = 6;
    const tw = (W - 24 - gap * (cols - 1)) / cols;
    const th = 96;
    const gy = sub.y + sub.height + 12;
    WANDS.forEach((w, i) => {
      const st = wandState(w.id, m);
      const t = new Container();
      const picked = w.id === sel;
      const art = paintedPanel(tw, th, picked ? 'highlight' : 'dark', 16);
      if (art) t.addChild(art);
      else {
        const g = new Graphics();
        g.roundRect(0, 0, tw, th, 8).fill({ color: picked ? 0x3a2a14 : 0x1a1410, alpha: 0.95 }).stroke({ width: 2.5, color: 0x050302 });
        g.roundRect(2.5, 2.5, tw - 5, th - 5, 6).stroke({ width: picked ? 2.5 : 1.2, color: picked ? C.goldLight : C.gold, alpha: picked ? 1 : 0.5 });
        t.addChild(g);
      }
      // picture, name and tag kept inside the frame's inner edge (about 12 units)
      const pic = wandIcon(w, 46);
      pic.position.set(tw / 2, 32);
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
      name.position.set(tw / 2, 52);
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
      tg.position.set(tw / 2, 69);
      t.addChild(tg);
      t.position.set(12 + (i % cols) * (tw + gap), gy + Math.floor(i / cols) * (th + gap));
      t.eventMode = 'static';
      t.cursor = 'pointer';
      t.on('pointertap', () => {
        sel = w.id;
        build();
      });
      body.addChild(t);
    });

    // detail of the selected wand
    const w = WAND_BY_ID[sel];
    const st = wandState(sel, m);
    const dy = gy + Math.ceil(WANDS.length / cols) * (th + gap) + 4;
    const pw = W - 24;
    const ph = 122;
    const box = new Container();
    box.addChild(panel(pw, ph, 10, 0.95));
    const big = wandIcon(w, 74);
    big.position.set(44, ph / 2);
    box.addChild(big);
    const nm = headText(w.name, 26);
    nm.anchor.set(0, 0.5);
    nm.position.set(86, 30);
    box.addChild(nm);
    const tx = richBody(w.text, 16, C.text, { wordWrapWidth: pw - 100 });
    tx.position.set(86, 48);
    box.addChild(tx);
    const why =
      st === 'soon' ? w.soon ?? 'Coming in a later update.' : st === 'locked' ? NEEDS[w.needs ?? 'normal'] : st === 'poor' ? `You need ${w.price - m.coin} more COIN.` : '';
    if (why) {
      const wy = bodyText(why, 14, 0xc8a070, { wordWrap: true, wordWrapWidth: pw - 100 });
      wy.position.set(86, tx.y + tx.height + 4);
      box.addChild(wy);
    }
    box.position.set(12, dy);
    body.addChild(box);

    const by = Math.min(H - 96, dy + ph + 38);
    let action: Btn;
    if (st === 'owned') {
      action = new Btn(m.wand === sel ? 'Carrying it' : 'Carry this wand', 230, 50, () => {
        selectWand(sel);
        s.toast(`${w.name} ready`);
        build();
      }, 'green');
      action.setEnabled(m.wand !== sel);
    } else {
      action = new Btn(`Buy for ${w.price} COIN`, 230, 50, () => {
        if (!buyWand(sel)) return;
        s.toast(`${w.name} unlocked!`);
        build();
      }, 'gold');
      action.setEnabled(st === 'buy');
    }
    action.position.set(W / 2, by);
    body.addChild(action);
    const close = new Btn('Back', 160, 44, () => {
      gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
      onClose();
    });
    close.position.set(W / 2, Math.min(H - 34, by + 54));
    body.addChild(close);
  };
  build();
}
