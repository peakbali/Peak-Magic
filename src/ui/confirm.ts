// A small "are you sure?" window over any screen: one question, Cancel and Yes
// (Khen 2026-12-25: simple and small, no painted panel or big buttons).

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { sfx } from '../audio/audio';
import { onBack } from './back';
import { kill } from './run/kit';
import { C, bodyText } from './theme';

export interface ConfirmOpt {
  /** One short question. */
  text: string;
  onYes: () => void;
  /** Label of the Yes button, for tests (Cancel gets the same + "No"). */
  label: string;
  /** Where the window's bottom edge sits (default: the window is centred). */
  bottom?: number;
}

const BW = 104;
const BH = 44;
const PAD = 14;

function flatButton(text: string, strong: boolean, onTap: () => void): Container {
  const c = new Container();
  c.addChild(new Graphics().roundRect(-BW / 2, -BH / 2, BW, BH, 8).fill(strong ? 0x6a4a22 : 0x2c221a));
  const t = bodyText(text, 19, strong ? C.goldLight : C.text, { fontWeight: '600' });
  t.anchor.set(0.5);
  c.addChild(t);
  c.eventMode = 'static';
  c.cursor = 'pointer';
  c.on('pointertap', (e) => {
    e.stopPropagation();
    sfx('tap');
    onTap();
  });
  return c;
}

/** Cancel, the phone's back and a tap outside all just close it. */
export function confirmBox(host: Container, size: { W: number; H: number; ext: number }, o: ConfirmOpt): Container {
  const { W, H, ext } = size;
  const layer = new Container();
  layer.eventMode = 'static';
  const shade = new Graphics().rect(-ext - 2, -100, W + ext * 2 + 4, H + 200).fill({ color: 0x000000, alpha: 0.4 });
  shade.eventMode = 'static';
  const w = BW * 2 + PAD * 3;
  const h = 48 + BH + PAD;
  const box = new Container();
  box.addChild(new Graphics().roundRect(0, 0, w, h, 12).fill({ color: 0x17110d, alpha: 0.97 }).stroke({ width: 1.5, color: C.gold, alpha: 0.6 }));
  const q = bodyText(o.text, 20, C.text, { fontWeight: '600' });
  q.anchor.set(0.5);
  q.position.set(w / 2, 26);
  if (q.width > w - PAD * 2) q.scale.set((w - PAD * 2) / q.width);
  const shut = (): void => kill(layer);
  const no = flatButton('Cancel', false, shut);
  no.label = `${o.label}No`;
  no.position.set(PAD + BW / 2, 48 + BH / 2);
  const yes = flatButton('Yes', true, () => {
    shut();
    o.onYes();
  });
  yes.label = o.label;
  yes.position.set(w - PAD - BW / 2, 48 + BH / 2);
  box.addChild(q, no, yes);
  box.position.set((W - w) / 2, o.bottom === undefined ? (H - h) / 2 : o.bottom - h);
  box.eventMode = 'static';
  layer.addChild(shade, box);
  onBack(layer, shut);
  shade.on('pointertap', shut);
  host.addChild(layer);
  gsap.from(layer, { alpha: 0, duration: 0.12 });
  return layer;
}
