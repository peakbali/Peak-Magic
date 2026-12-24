// "New mode unlocked" (Khen, 2026-12-24): shown once, after the run whose win
// opened Draft or Duel (meta.ts MODE_UNLOCK): its picture, name and one line.

import { Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { MODE_NAME, type Mode } from '../../game/meta';
import { dayHouse, rivalDay } from '../../game/rival';
import { sfx } from '../../audio/audio';
import { T, has } from '../assets';
import { burst, flashAt } from '../fx';
import { C, bodyText, headText } from '../theme';
import { Btn, RunScreen, bgTexture, type Ctx } from './kit';
import { confetti } from './Celebration';
import { crest } from './QuizScene';

/** What each mode is, in one short line. */
const MODE_LINE: Record<Mode, string> = {
  draft: 'Draft a deck of spells and take on a short run.\nA new one every day.',
  duel: 'Face a house master, card against card.\nA new one every day.',
};
const GLOW: Record<Mode, number> = { draft: 0xffd070, duel: 0xb48cff };

export class ModeUnlockScene extends RunScreen {
  private onNext: () => void;
  private left = false;

  constructor(ctx: Ctx, mode: Mode, onNext: () => void) {
    super(ctx);
    this.onNext = onNext;
    const { W, H } = this;
    this.paintBg(bgTexture(['bg_victory', 'bg_title']), 0.62);
    this.vignette(220, 260);
    const fx = new Container();
    fx.eventMode = 'none';
    this.bg.addChild(fx);
    this.on('destroyed', confetti(fx, W, H, [GLOW[mode], 0xf0c23e, 0xffffff, 0xe05a8a, 0x6ad0ff]));

    // the picture, over a slow starburst; everything shrinks together on short screens
    const k = Math.min(1.15, (H - this.top - 110) / 560);
    const cy = this.top + (H - this.top - 90) * 0.42;
    const rays = new Graphics();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const b = a + Math.PI / 18;
      rays.poly([0, 0, Math.cos(a) * 280, Math.sin(a) * 280, Math.cos(b) * 280, Math.sin(b) * 280]).fill({ color: GLOW[mode], alpha: 0.09 });
    }
    for (let i = 0; i < 20; i++) rays.circle(0, 0, 30 + i * 6).fill({ color: GLOW[mode], alpha: 0.014 });
    rays.position.set(W / 2, cy);
    rays.scale.set(k);
    fx.addChild(rays);
    gsap.to(rays, { rotation: Math.PI * 2, duration: 40, repeat: -1, ease: 'none' });
    const pic = picture(mode);
    pic.eventMode = 'none';
    pic.position.set(W / 2, cy);
    pic.scale.set(k);
    this.content.addChild(pic);
    gsap.from(pic.scale, { x: 0.2, y: 0.2, duration: 0.6, delay: 0.15, ease: 'back.out(1.8)' });

    const tag = bodyText('NEW MODE UNLOCKED', 18, C.goldLight, { fontWeight: '700', letterSpacing: 3 });
    tag.anchor.set(0.5);
    tag.position.set(W / 2, cy - 178 * k);
    const name = headText(MODE_NAME[mode], 76 * k, { fill: C.goldLight });
    name.position.set(W / 2, cy + 172 * k);
    const line = bodyText(MODE_LINE[mode], 20, C.text, { align: 'center', wordWrap: true, wordWrapWidth: Math.min(W - 60, 340) });
    line.anchor.set(0.5, 0);
    line.position.set(W / 2, cy + 214 * k);
    this.content.addChild(tag, name, line);
    gsap.from([tag, line], { alpha: 0, duration: 0.4, delay: 0.6 });
    gsap.from(name, { alpha: 0, y: name.y + 24, duration: 0.45, delay: 0.4, ease: 'back.out(1.6)' });

    const sparks = new Container();
    sparks.eventMode = 'none';
    this.overlay.addChild(sparks);
    gsap.delayedCall(0.35, () => {
      if (this.destroyed) return;
      flashAt(sparks, W / 2, cy, GLOW[mode], 2.4);
      burst(sparks, W / 2, cy, GLOW[mode], 30, 180);
      sfx('victory');
    });

    const nb = new Btn('Continue', 260, 52, () => this.next(), 'green');
    nb.label = 'modeUnlockNext';
    nb.position.set(W / 2, H - 58);
    this.content.addChild(nb);
  }

  /** Once only: a double tap must not skip the screen after this one. */
  private next(): void {
    if (this.left) return;
    this.left = true;
    this.onNext();
  }

  onBackKey(): void {
    this.next();
  }
}

/** Draft: the painted calendar of its title button. Duel: today's house master (their crest until the art is in). Centred on (0, 0). */
function picture(mode: Mode): Container {
  const c = new Container();
  const art = mode === 'draft' ? 'side_daily' : `enemy_rival_${dayHouse(rivalDay())}`;
  if (has(art)) {
    const s = new Sprite(T(art));
    s.anchor.set(0.5);
    s.scale.set((mode === 'draft' ? 190 : 290) / Math.max(s.texture.width, s.texture.height));
    c.addChild(s);
  } else if (mode === 'duel') c.addChild(crest(dayHouse(rivalDay()), 90));
  return c;
}
