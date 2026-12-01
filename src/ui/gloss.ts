// Tap any status or keyword icon, anywhere in the game, to read what it does.
// One popup sits above every screen; tapping anywhere closes it.

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';

let layer: Container | null = null;
let size = (): { W: number; H: number; top: number } => ({ W: 390, H: 844, top: 0 });
// set by richText to avoid an import cycle (Tooltip uses richText)
let make: ((key: string, w: number) => Container) | null = null;

export function initGloss(l: Container, s: () => { W: number; H: number; top: number }): void {
  layer = l;
  size = s;
}

export function setGlossMaker(m: (key: string, w: number) => Container): void {
  make = m;
}

/** True while an explanation popup is showing. */
export function glossOpen(): boolean {
  return !!layer && layer.children.some((c) => !c.destroyed && c.alpha > 0.5);
}

export function hideGloss(): void {
  if (!layer) return;
  for (const c of [...layer.children]) {
    gsap.killTweensOf(c);
    gsap.to(c, { alpha: 0, duration: 0.15, onComplete: () => c.destroy({ children: true }) });
  }
}

export function showGloss(key: string): void {
  if (!layer || !make) return;
  for (const c of [...layer.children]) c.destroy({ children: true });
  const { W, H, top } = size();
  const box = new Container();
  // a clear catcher: tap anywhere to close, without the tap reaching the screen below
  const catcher = new Graphics().rect(-400, -200, W + 800, H + 400).fill({ color: 0x000000, alpha: 0.35 });
  catcher.eventMode = 'static';
  box.eventMode = 'static';
  box.on('pointertap', (e) => {
    e.stopPropagation();
    hideGloss();
  });
  box.on('pointerdown', (e) => e.stopPropagation());
  box.on('pointerup', (e) => e.stopPropagation());
  box.addChild(catcher);
  const panel = make(key, W - 24);
  panel.position.set(12, Math.max(top + 12, H * 0.32 - panel.height / 2));
  box.addChild(panel);
  layer.addChild(box);
  gsap.from(box, { alpha: 0, duration: 0.15 });
  gsap.from(panel, { y: panel.y - 10, duration: 0.2, ease: 'power2.out' });
}
