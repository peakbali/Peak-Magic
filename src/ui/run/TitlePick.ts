// Titles on the title screen: the held title shows above Continue as a small
// diamond-hued plate. Tapping it opens the list of titles: earned ones can be
// held (one at a time, or none), the rest show which milestone grants them.

import { BlurFilter, Container, Graphics, Rectangle, Text } from 'pixi.js';
import gsap from 'gsap';
import { MILESTONE_BY_ID, heldTitle, holdTitle, unlockedTitles } from '../../game/milestones';
import { TITLES, type TitleDef } from '../../game/titles';
import { C, FONT_SIGN, bodyText, headText } from '../theme';
import { Btn, RunScreen, kill, panel } from './kit';
import { onBack } from '../back';
import { ScrollBox, padlock } from './widgets';
import { TIER_HUE } from './Milestones';

const ICE = TIER_HUE[3];

/** Above Continue: a small white "TITLE" label over the held title's name in
 *  glowing blue calligraphy (no box), or a plain prompt to pick one. */
export function titlePill(t: TitleDef | undefined, w: number, onTap: () => void): Container {
  const c = new Container();
  const h = 44;
  const tag = bodyText(t ? 'TITLE' : 'NO TITLE HELD', 11, t ? 0xffffff : C.textDim, { fontWeight: '600', letterSpacing: 2 });
  tag.anchor.set(0.5, 0);
  tag.position.set(0, -h / 2 + 1);
  c.addChild(tag);
  if (t) {
    const style = {
      fontFamily: FONT_SIGN,
      fontSize: 34,
      fill: 0xeafaff,
      padding: 16,
      dropShadow: { color: ICE.base, alpha: 1, blur: 6, distance: 0, angle: 0 },
    };
    // a soft blurred copy behind the name breathes in and out as the glow
    const halo = new Text({ text: t.name, style: { ...style, fill: 0x3fb8ff, stroke: { color: 0x3fb8ff, width: 4 }, dropShadow: undefined } });
    halo.anchor.set(0.5);
    halo.position.set(0, 10);
    halo.filters = [new BlurFilter({ strength: 8, quality: 3 })];
    halo.alpha = 0.9;
    c.addChild(halo);
    gsap.to(halo, { alpha: 0.45, duration: 1.4, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    const name = new Text({ text: t.name, style });
    name.anchor.set(0.5);
    name.position.set(0, 10);
    c.addChild(name);
    const fit = (w - 20) / name.width;
    if (fit < 1) for (const x of [name, halo]) x.scale.set(fit);
  } else {
    const name = bodyText('Tap to pick a title', 17, 0xffffff, { fontWeight: '600' });
    name.anchor.set(0.5);
    name.position.set(0, 7);
    c.addChild(name);
  }
  for (const ch of c.children) ch.eventMode = 'none';
  c.eventMode = 'static';
  c.cursor = 'pointer';
  c.hitArea = { contains: (x: number, y: number) => Math.abs(x) < w / 2 && Math.abs(y) < h / 2 };
  c.on('pointertap', onTap);
  return c;
}

/** The list of titles: tap an earned one to hold it. `onDone` runs after a change. */
export function openTitlePicker(s: RunScreen, onDone: () => void): void {
  const { W, H, ext, top } = s;
  const layer = new Container();
  layer.eventMode = 'static';
  layer.addChild(new Graphics().rect(-ext - 2, 0, W + ext * 2 + 4, H).fill({ color: 0x05030a, alpha: 0.97 }));
  s.overlay.addChild(layer);
  gsap.from(layer, { alpha: 0, duration: 0.2 });
  const close = (): void => {
    layer.eventMode = 'none';
    gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
  };
  onBack(layer, close);
  const head = headText('Titles', 40);
  head.position.set(W / 2, top + 40);
  layer.addChild(head);
  const sub = bodyText('Hold one title at a time. Its small passive works in every run you start while you hold it. Titles come from Diamond milestones.', 15, C.textDim, {
    align: 'center',
    wordWrap: true,
    wordWrapWidth: W - 48,
    lineHeight: 19,
  });
  sub.anchor.set(0.5, 0);
  sub.position.set(W / 2, top + 66);
  layer.addChild(sub);
  const earned = unlockedTitles();
  const held = heldTitle();
  const listTop = sub.y + sub.height + 14;
  const box = new ScrollBox(W, H - 80 - listTop);
  box.position.set(0, listTop);
  layer.addChild(box);
  const rw = W - 24;
  const rh = 84;
  let y = 0;
  const pick = (id: string | undefined): void => {
    if (box.dragged()) return;
    holdTitle(id);
    onDone();
    close();
  };
  const row = (t: TitleDef | undefined, open: boolean): void => {
    const c = new Container();
    c.position.set(12, y);
    const on = t ? held?.id === t.id : !held;
    c.addChild(panel(rw, rh - 8, 10, 0.92));
    if (on) c.addChild(new Graphics().roundRect(0, 0, rw, rh - 8, 10).stroke({ width: 2.5, color: ICE.base }));
    const name = headText(t ? t.name : 'No title', 24, { fill: open ? (on ? ICE.light : 0xf2e6cf) : 0x8a7e70 });
    name.anchor.set(0, 0.5);
    name.position.set(14, 20);
    c.addChild(name);
    const from = t ? MILESTONE_BY_ID[t.milestone]?.name ?? '' : '';
    const tag = bodyText(on ? 'HELD' : open ? (t ? `FROM ${from.toUpperCase()}` : '') : `DIAMOND IN ${from.toUpperCase()}`, 12, on ? ICE.light : C.textDim, {
      fontWeight: '600',
      letterSpacing: 1.5,
    });
    tag.anchor.set(1, 0.5);
    tag.position.set(rw - 14, 20);
    c.addChild(tag);
    if (!open) {
      const lock = padlock(0.75);
      lock.position.set(name.x + name.width + 14, 20);
      c.addChild(lock);
    }
    const text = bodyText(t ? t.text : 'Play without a title passive.', 15, open ? C.text : 0x7a6e60, { wordWrap: true, wordWrapWidth: rw - 28, lineHeight: 18 });
    text.position.set(14, 38);
    c.addChild(text);
    for (const ch of c.children) ch.eventMode = 'none';
    if (open && !on) {
      c.eventMode = 'static';
      c.cursor = 'pointer';
      // its children take no taps, so the row needs its own hit area
      c.hitArea = new Rectangle(0, 0, rw, rh - 8);
      c.on('pointertap', () => pick(t?.id));
    }
    box.inner.addChild(c);
    y += rh;
  };
  row(undefined, true);
  // earned titles first, then the ones still to win
  for (const t of [...TITLES].sort((x, y) => Number(earned.includes(y)) - Number(earned.includes(x)))) row(t, earned.includes(t));
  box.setContentHeight(y);
  const back = new Btn('Back', 180, 48, close);
  back.position.set(W / 2, H - 44);
  layer.addChild(back);
}
