// "New ... unlocked" (Khen, 2026-12-24): at the end of the run that opened it,
// after the report and the milestones, each new mode (Draft, Duel, the Hollow Door), origin
// (the Nightmare ones) and title gets a screen: its picture, name and one line.
// Corrupted gets one too, right after the Door's breaking story.

import { Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { ORIGINS } from '../../game/data';
import { MODE_NAME, WAND_BY_ID, type Mode } from '../../game/meta';
import { PORTAL } from '../../game/portalMath';
import { MILESTONE_BY_ID } from '../../game/milestones';
import { dayHouse, rivalDay } from '../../game/rival';
import { TITLE_BY_ID, type TitleDef } from '../../game/titles';
import { sfx } from '../../audio/audio';
import { T, artSprite, has } from '../assets';
import { burst, flashAt } from '../fx';
import { C, bodyText, headText } from '../theme';
import { Btn, RunScreen, bgTexture, type Ctx } from './kit';
import { confetti } from './Celebration';
import { doorDisc } from './Portal';
import { TIER_HUE } from './Milestones';
import { facePortrait } from './OriginScene';
import { crest } from './QuizScene';
import { wandIcon } from './WandShop';

/** Something a run opened. */
export type Unlock = { kind: 'mode'; id: Mode } | { kind: 'corrupted' } | { kind: 'origin' | 'title'; id: string };

/** The Diamond hue: titles come from Diamond milestones. */
const ICE = TIER_HUE[3];

/** What each mode is, in one short line. */
const MODE_LINE: Record<Mode, string> = {
  wands: 'New wands to buy with COIN.',
  draft: 'Draft a deck of spells and take on a short run.\nA new one every day.',
  duel: 'Face a house master, card against card.\nA new one every day.',
  door: 'Something sleeps behind it.\nEvery win from now on cracks it.',
};
const MODE_GLOW: Record<Mode, number> = { wands: 0xffd070, draft: 0xffd070, duel: 0xb48cff, door: 0xa070ff };

export class UnlockScene extends RunScreen {
  private onNext: () => void;
  private left = false;

  constructor(ctx: Ctx, what: Unlock, onNext: () => void) {
    super(ctx);
    this.onNext = onNext;
    const { W, H } = this;
    const { tag: over, name: called, line: about, glow, picture: pic } = look(what);
    this.paintBg(bgTexture([what.kind === 'corrupted' ? 'bg_corrupted' : 'bg_victory', 'bg_title']), 0.62);
    this.vignette(220, 260);
    const fx = new Container();
    fx.eventMode = 'none';
    this.bg.addChild(fx);
    this.on('destroyed', confetti(fx, W, H, [glow, 0xf0c23e, 0xffffff, 0xe05a8a, 0x6ad0ff]));

    // the picture, over a slow starburst; everything shrinks together on short screens
    const k = Math.min(1.15, (H - this.top - 110) / 560);
    const cy = this.top + (H - this.top - 90) * 0.42;
    const rays = new Graphics();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const b = a + Math.PI / 18;
      rays.poly([0, 0, Math.cos(a) * 280, Math.sin(a) * 280, Math.cos(b) * 280, Math.sin(b) * 280]).fill({ color: glow, alpha: 0.09 });
    }
    for (let i = 0; i < 20; i++) rays.circle(0, 0, 30 + i * 6).fill({ color: glow, alpha: 0.014 });
    rays.position.set(W / 2, cy);
    rays.scale.set(k);
    fx.addChild(rays);
    gsap.to(rays, { rotation: Math.PI * 2, duration: 40, repeat: -1, ease: 'none' });
    pic.eventMode = 'none';
    pic.position.set(W / 2, cy);
    pic.scale.set(k);
    this.content.addChild(pic);
    gsap.from(pic.scale, { x: 0.2, y: 0.2, duration: 0.6, delay: 0.15, ease: 'back.out(1.8)' });

    const tag = bodyText(over, 18, C.goldLight, { fontWeight: '700', letterSpacing: 3 });
    tag.anchor.set(0.5);
    tag.position.set(W / 2, cy - 178 * k);
    const name = headText(called, 76 * k, { fill: C.goldLight });
    if (name.width > W - 40) name.scale.set((W - 40) / name.width);
    name.position.set(W / 2, cy + 172 * k);
    const line = bodyText(about, 20, C.text, { align: 'center', wordWrap: true, wordWrapWidth: Math.min(W - 60, 340) });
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
      flashAt(sparks, W / 2, cy, glow, 2.4);
      burst(sparks, W / 2, cy, glow, 30, 180);
      sfx('victory');
    });

    const nb = new Btn('Continue', 260, 52, () => this.next(), 'green');
    nb.label = 'unlockNext';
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
function modePicture(mode: Mode): Container {
  if (mode === 'door') return doorDisc(240, PORTAL.hp);
  if (mode === 'wands') return wandTrio();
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

/** Three of the Store's wands, side by side. Centred on (0, 0). */
function wandTrio(): Container {
  const c = new Container();
  // the paintings lie on a diagonal, so stepping across it lines them up
  ['maple', 'sunwood', 'driftwood'].forEach((id, i) => {
    const icon = wandIcon(WAND_BY_ID[id], 200);
    icon.position.set((i - 1) * 52, (i - 1) * 62);
    c.addChild(icon);
  });
  return c;
}

/** A title's milestone painting in a round frame of the Diamond hue, centred on (0, 0). */
function titlePicture(t: TitleDef): Container {
  const r = 116;
  const c = new Container();
  const art = MILESTONE_BY_ID[t.milestone]?.art;
  c.addChild(new Graphics().circle(0, 0, r).fill(ICE.deep));
  if (art) {
    // spell paintings load lazily, so they go through artSprite
    const s = artSprite(art);
    s.anchor.set(0.5);
    s.scale.set((r * 2 + 2) / Math.min(s.texture.width, s.texture.height));
    const m = new Graphics().circle(0, 0, r).fill(0xffffff);
    s.mask = m;
    c.addChild(s, m);
  }
  c.addChild(new Graphics().circle(0, 0, r + 2).stroke({ width: 5, color: ICE.base }).circle(0, 0, r + 5.5).stroke({ width: 1.5, color: 0x120a07 }));
  return c;
}

/** What the screen shows for one unlock. */
function look(u: Unlock): { tag: string; name: string; line: string; glow: number; picture: Container } {
  if (u.kind === 'mode') return { tag: u.id === 'wands' ? 'NEW STORE PAGE UNLOCKED' : 'NEW MODE UNLOCKED', name: MODE_NAME[u.id], line: MODE_LINE[u.id], glow: MODE_GLOW[u.id], picture: modePicture(u.id) };
  if (u.kind === 'corrupted') return { tag: 'NEW MODE UNLOCKED', name: 'Corrupted', line: 'The dream has gone sour.', glow: 0xa070ff, picture: doorDisc(240, 0) };
  if (u.kind === 'origin') {
    const o = ORIGINS[u.id];
    return { tag: 'NEW ORIGIN UNLOCKED', name: o.name, line: o.concept, glow: 0xffd070, picture: facePortrait(o.faces?.[0] ?? `${u.id}_1`, 122, 5) };
  }
  const t = TITLE_BY_ID[u.id];
  return { tag: 'NEW TITLE UNLOCKED', name: t.name, line: t.text, glow: ICE.light, picture: titlePicture(t) };
}
