// A small "are you sure?" panel over any screen: battle, rewards, Settings.

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { onBack } from './back';
import { Btn, kill, panel } from './run/kit';
import { C, bodyText, headText } from './theme';

export interface ConfirmOpt {
  title: string;
  /** One short plain line under the title (names stay words, never icons). */
  body?: string;
  /** The step being checked: a red button. */
  yes: string;
  /** Closes the panel; the phone's back and a tap outside do the same. */
  no: string;
  onYes: () => void;
  onNo?: () => void;
  /** Puts the safe button first and in green, for a warning before something is lost. */
  warn?: boolean;
  /** Label of the yes button, for tests (the no button gets the same + "No"). */
  label: string;
}

export function confirmBox(host: Container, size: { W: number; H: number; ext: number }, o: ConfirmOpt): Container {
  const { W, H, ext } = size;
  const layer = new Container();
  layer.eventMode = 'static';
  const shade = new Graphics().rect(-ext - 2, -100, W + ext * 2 + 4, H + 200).fill({ color: 0x000000, alpha: 0.6 });
  shade.eventMode = 'static';
  const w = W - 60;
  const box = new Container();
  const title = headText(o.title, 30);
  title.position.set(w / 2, 40);
  let y = 100;
  const parts: Container[] = [title];
  if (o.body) {
    const b = bodyText(o.body, 18, C.text, { align: 'center', wordWrap: true, wordWrapWidth: w - 40 });
    b.anchor.set(0.5, 0);
    b.position.set(w / 2, 62);
    parts.push(b);
    y = 62 + b.height + 40;
  }
  const h = y + 100;
  const shut = (then?: () => void): void => {
    kill(layer);
    then?.();
  };
  const no = new Btn(o.no, w - 50, 48, () => shut(o.onNo), o.warn ? 'green' : 'dark');
  no.label = `${o.label}No`;
  const yes = new Btn(o.yes, w - 50, 48, () => shut(o.onYes), 'red');
  yes.label = o.label;
  (o.warn ? [no, yes] : [yes, no]).forEach((b, i) => b.position.set(w / 2, y + i * 58));
  box.addChild(panel(w, h, 12, 0.98), ...parts, yes, no);
  box.position.set(30, (H - h) / 2);
  box.eventMode = 'static';
  layer.addChild(shade, box);
  onBack(layer, () => shut(o.onNo));
  shade.on('pointertap', () => shut(o.onNo));
  host.addChild(layer);
  gsap.from(box.scale, { x: 0.92, y: 0.92, duration: 0.2, ease: 'back.out(2)' });
  return layer;
}
