// The evolution scene (Khen, 2026-12-25): buying a familiar's next form in the
// Bestiary plays it out. The familiar turns white, its shape and the next
// form's swap faster and faster, then a flash and the new form stands there
// with its name. A tap skips to the reveal. The form is already paid for and
// saved before this opens, so leaving early loses nothing.

import { ColorMatrixFilter, Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { familiarAt } from '../../game/data';
import { stageColor } from '../../game/familiarEvo';
import type { FamiliarStage } from '../../game/types';
import { sfx } from '../../audio/audio';
import { buzz } from '../../haptics';
import { loadFamiliarArt } from '../assets';
import { onBack } from '../back';
import { familiarBadge, stageSymbol } from '../familiarArt';
import { burst, flashAt } from '../fx';
import { headText } from '../theme';
import { Btn, kill, type RunScreen } from './kit';

/** How many times the two shapes trade places; odd, so the new form is the last one up. */
const SWAPS = 11;
/**
 * Seconds the swapping lasts, slow at first and quick at the end. With the
 * power1 ease it peaks under 3 full pulses a second, kept there on purpose:
 * faster flicker can hurt photosensitive players.
 */
const SWAP_TIME = 4;

/** A form's picture whose colours can be washed out to a white silhouette. */
function form(id: string, stage: FamiliarStage, size: number): { view: Container; white: ColorMatrixFilter } {
  const view = familiarBadge(id, size, stage);
  const white = new ColorMatrixFilter({ resolution: 'inherit', antialias: 'inherit' });
  white.matrix = [0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0];
  white.alpha = 0;
  view.filters = [white];
  return { view, white };
}

/** Plays `id` evolving into `stage` over the screen, then calls `onDone` once the player continues. */
export async function showFamiliarEvolve(s: RunScreen, id: string, stage: FamiliarStage, onDone: () => void): Promise<void> {
  const { W, H, ext } = s;
  const from = familiarAt(id, (stage - 1) as FamiliarStage)!;
  const to = familiarAt(id, stage)!;
  const hue = stageColor(stage);
  const layer = new Container();
  layer.eventMode = 'static';
  layer.addChild(new Graphics().rect(-ext - 2, 0, W + ext * 2 + 4, H + s.foot).fill({ color: 0x07050f }));
  s.overlay.addChild(layer);
  gsap.from(layer, { alpha: 0, duration: 0.25 });

  let skip = (): void => undefined;
  onBack(layer, () => skip());
  // both paintings first, so the new shape is there for the first swap
  await Promise.all([loadFamiliarArt(id, stage - 1), loadFamiliarArt(id, stage)]);
  if (layer.destroyed) return;

  const size = Math.min(W * 0.72, H * 0.4, 320);
  const cx = W / 2;
  const cy = s.top + (H - s.top) * 0.42;
  const stand = new Container();
  stand.eventMode = 'none';
  stand.position.set(cx, cy);
  layer.addChild(stand);

  // a slow starburst in the new form's colour, seen only at the reveal
  const rays = new Graphics();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const b = a + Math.PI / 18;
    const r = size * 1.05;
    rays.poly([0, 0, Math.cos(a) * r, Math.sin(a) * r, Math.cos(b) * r, Math.sin(b) * r]).fill({ color: hue, alpha: 0.12 });
  }
  for (let i = 0; i < 20; i++) rays.circle(0, 0, size * (0.12 + i * 0.024)).fill({ color: hue, alpha: 0.016 });
  rays.alpha = 0;
  const old = form(id, (stage - 1) as FamiliarStage, size * 0.86);
  const next = form(id, stage, size);
  next.white.alpha = 1;
  next.view.visible = false;
  stand.addChild(rays, old.view, next.view);
  const fx = new Container();
  fx.eventMode = 'none';
  layer.addChild(fx);

  const line = (text: string, px: number, y: number, fill?: number): ReturnType<typeof headText> => {
    const t = headText(text, px, fill === undefined ? {} : { fill });
    if (t.width > W - 32) t.scale.set((W - 32) / t.width);
    t.position.set(cx, y);
    t.eventMode = 'none';
    layer.addChild(t);
    return t;
  };
  const textY = cy + size / 2 + 54;
  const says = line(`${from.name} is evolving!`, 30, textY);
  gsap.from(says, { alpha: 0, duration: 0.3 });

  let done = false;
  const reveal = (): void => {
    if (done || layer.destroyed) return;
    done = true;
    tl.kill();
    kill(says);
    old.view.visible = false;
    next.view.visible = true;
    next.view.scale.set(1);
    sfx('evolved');
    buzz('evolve');
    flashAt(fx, cx, cy, 0xffffff, 6);
    burst(fx, cx, cy, hue, 30, size * 0.8);
    // the white drains out of the new form as it lands
    gsap.to(next.white, { alpha: 0, duration: 0.7, delay: 0.15, ease: 'power1.inOut' });
    gsap.from(next.view.scale, { x: 1.25, y: 1.25, duration: 0.6, ease: 'back.out(2)' });
    gsap.to(rays, { alpha: 1, duration: 0.5 });
    gsap.to(rays, { rotation: Math.PI * 2, duration: 40, repeat: -1, ease: 'none' });
    const a = line(`${from.name} evolved into`, 24, textY - 8);
    const b = line(to.name, 44, textY + 34, hue);
    gsap.from([a, b], { alpha: 0, duration: 0.35, delay: 0.35 });
    // the new form's emblem lands under its name, where the screen has room
    const symTop = textY + 62;
    const symSize = Math.min(84, H - 58 - 34 - symTop);
    if (symSize >= 32) {
      const sym = stageSymbol(stage, symSize);
      sym.position.set(cx, symTop + symSize / 2);
      layer.addChild(sym);
      gsap.from(sym, { alpha: 0, duration: 0.25, delay: 0.55 });
      gsap.from(sym.scale, { x: 2, y: 2, duration: 0.45, delay: 0.55, ease: 'back.out(1.8)' });
    }
    const go = new Btn('Continue', 260, 52, close, 'green');
    go.label = 'evolveNext';
    go.position.set(cx, H - 58);
    layer.addChild(go);
    gsap.from(go, { alpha: 0, duration: 0.3, delay: 0.7 });
    skip = close;
  };
  const close = (): void => {
    if (layer.destroyed || layer.eventMode === 'none') return;
    layer.eventMode = 'none';
    onDone();
    gsap.to(layer, { alpha: 0, duration: 0.2, onComplete: () => kill(layer) });
  };

  // `turn` counts swaps: whole odd numbers show the new shape, even ones the old
  const p = { turn: 0 };
  let beat = 0;
  const swap = (): void => {
    const mix = 0.5 - 0.5 * Math.cos(Math.PI * p.turn);
    old.view.scale.set(1 - 0.8 * mix);
    next.view.scale.set(0.2 + 0.8 * mix);
    old.view.visible = mix < 0.85;
    next.view.visible = mix > 0.15;
    const n = Math.floor(p.turn + 0.5);
    if (n > beat) {
      beat = n;
      sfx('evolvePulse', n / SWAPS);
    }
  };
  const tl = gsap.timeline({ onComplete: reveal });
  tl.to(old.view, { x: 5, duration: 0.07, repeat: 9, yoyo: true, ease: 'sine.inOut' }, 0.9)
    .set(old.view, { x: 0 })
    .to(old.white, { alpha: 1, duration: 0.8, ease: 'power1.in' }, 1)
    .to(p, { turn: SWAPS, duration: SWAP_TIME, ease: 'power1.in', onUpdate: swap }, 1.9);
  // the filter and counter are not display objects, so tearing the screen down would leave them running
  layer.on('destroyed', () => {
    tl.kill();
    gsap.killTweensOf(next.white);
  });
  skip = reveal;
  layer.on('pointertap', () => {
    // the tap that bought it (or a double tap) must not skip the scene
    if (!done && tl.time() > 0.6) reveal();
  });
}
