import { ColorMatrixFilter, Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { sfx } from '../audio/audio';
import { buzz } from '../haptics';
import { T } from './assets';

/** The blade's path: rising to the right. */
const ANGLE = -0.42;
/** Seconds: the reversed impact frame ends, the body comes apart, the page clears. */
const IMPACT = 0.2;
const SPLIT = 1.0;
const CLEAR = 2.15;

/** How much of the white wash lies over the black and white battle screen. */
const WASH = 0.66;

/** Where the enemy stands on the battle screen: the middle of its picture, and its scale. */
export interface Spot {
  x: number;
  y: number;
  scale: number;
}

/**
 * How elites and bosses fall. The battle screen (UI too) goes black and white under a pale wash, and the
 * enemy turns to ink where it stands (Khen 2026-12-27). A blade passes, and
 * after a held breath the two halves slide apart. A tap hurries it along.
 * `painting` is the enemy picture showing (public/art/ink/ink_<painting>.webp,
 * made by tools/art/make_ink_fatality.py), `scene` the whole battle, `parent` its top layer. `inked` runs once the
 * ink enemy is up, to hide the real one. Resolves when the colours are back.
 */
export function playFatality(scene: Container, parent: Container, painting: string, spot: Spot, W: number, H: number, ext: number, inked: () => void): Promise<void> {
  return new Promise((resolve) => {
    const fullW = W + ext * 2;
    const layer = new Container();
    layer.eventMode = 'static';
    layer.hitArea = { contains: () => true };

    const paper = new Sprite(T('ink_paper'));
    paper.anchor.set(0.5);
    paper.position.set(W / 2, H / 2);
    paper.setSize(fullW + 60, H + 260);
    paper.alpha = WASH;
    layer.addChild(paper);

    // everything painted sits around the middle of the cut
    const art = new Container();
    art.position.set(spot.x, spot.y);
    layer.addChild(art);
    const back = new Container();
    const body = new Container();
    const front = new Container();
    art.addChild(back, body, front);

    const cos = Math.cos(ANGLE);
    const sin = Math.sin(ANGLE);

    /** Brush piece: `at` along the blade's path and `off` below it, `size` wide. */
    const ink = (to: Container, name: string, at: number, off: number, size: number, rotation: number, ax = 0.5): { s: Sprite; k: number } => {
      const s = new Sprite(T(name));
      s.anchor.set(ax, 0.5);
      s.position.set(at * cos - off * sin, at * sin + off * cos);
      s.rotation = rotation;
      const k = size / s.texture.width;
      s.scale.set(k);
      to.addChild(s);
      return { s, k };
    };

    const tex = T(`ink_${painting}`);
    /** Everything is sized by the enemy on screen; `u` keeps the brush wide behind tall, narrow ones. */
    const w = tex.width * spot.scale;
    const h = tex.height * spot.scale;
    const u = Math.max(w, h * 0.85);

    // behind: one wide sweep of the brush, and blots
    const sweep = ink(back, 'ink_stroke', -u * 0.62, -6, u * 1.4, ANGLE, 0);
    const blots = [ink(back, 'ink_splat_1', u * 0.36, -h * 0.3, u * 0.8, 0.4), ink(back, 'ink_splat_2', -u * 0.3, h * 0.42, u * 0.55, 2.1)];

    // the ink that leaves the wound: thrown out behind the body, so the cut stays easy to read
    const sprays = [
      ink(back, 'ink_spray', u * 0.12, 0, u, ANGLE - 0.12, 0.2),
      ink(back, 'ink_spray', -u * 0.1, 0, u * 0.9, ANGLE + Math.PI - 0.14, 0.2),
      ink(back, 'ink_splat_2', 0, -h * 0.04, u * 0.95, 1),
    ];

    // the enemy, twice: each copy shows only its side of the cut
    const halves = [-1, 1].map((side) => {
      const half = new Container();
      const s = new Sprite(tex);
      s.anchor.set(0.5);
      s.scale.set(spot.scale);
      const mask = new Graphics().rect(-1000, side < 0 ? -1000 : 0, 2000, 1000).fill(0xffffff);
      mask.rotation = ANGLE;
      half.addChild(s, mask);
      s.mask = mask;
      body.addChild(half);
      return half;
    });

    // in front: the blade's own mark, and ink running down from the cut
    const cut = ink(front, 'ink_cut', -u * 0.85, 0, u * 1.7, ANGLE, 0);
    // light left in the gap, so the cut shows on dark bodies too
    const gleam = new Graphics().moveTo(-u * 0.62, 0).quadraticCurveTo(0, -3.2, u * 0.66, 0).quadraticCurveTo(0, 3.2, -u * 0.62, 0).fill(0xffffff);
    gleam.rotation = ANGLE;
    gleam.visible = false;
    front.addChild(gleam);
    const runs = [-0.27, -0.16, -0.03, 0.07, 0.19, 0.3].map((at, i) => {
      const t = 1.4 + ((i * 7) % 4) * 0.6;
      const len = 60 + ((i * 53) % 90);
      const g = new Graphics()
        .moveTo(-t * 2.6, -3)
        .quadraticCurveTo(-t, 4, -t, 16)
        .lineTo(-t * 0.8, len)
        .quadraticCurveTo(0, len + t * 3, t * 0.8, len)
        .lineTo(t, 16)
        .quadraticCurveTo(t, 4, t * 2.6, -3)
        .fill(0x000000);
      g.position.set(at * w * 0.9 * cos, at * w * 0.9 * sin);
      g.scale.y = 0;
      halves[1].addChild(g);
      return g;
    });

    for (const p of [...blots, ...sprays]) p.s.visible = false;
    sweep.s.scale.x = 0;

    // the whole battle loses its colour; the first instant is reversed, white on black
    const mono = new ColorMatrixFilter({ resolution: 'inherit', antialias: 'inherit' });
    mono.desaturate();
    mono.brightness(1.08, true);
    mono.negative(true);
    scene.filters = [mono];

    parent.addChild(layer);
    inked();
    sfx('inkCut');

    const pop = (tl: gsap.core.Timeline, p: { s: Sprite; k: number }, at: number, dur = 0.16): void => {
      tl.set(p.s, { visible: true }, at).fromTo(p.s.scale, { x: p.k * 0.25, y: p.k * 0.25 }, { x: p.k, y: p.k, duration: dur, ease: 'power4.out' }, at);
    };

    const tl = gsap.timeline({
      onComplete: () => {
        scene.filters = [];
        layer.destroy({ children: true });
        resolve();
      },
    });
    tl.fromTo(art.scale, { x: 1.15, y: 1.15 }, { x: 1, y: 1, duration: IMPACT, ease: 'power3.out' }, 0)
      .fromTo(cut.s.scale, { x: 0 }, { x: cut.k, duration: 0.1, ease: 'power2.in' }, 0)
      .call(
        () => {
          mono.reset();
          mono.desaturate();
          mono.brightness(1.08, true);
        },
        undefined,
        IMPACT,
      )
      // the blade's mark thins away while the brush sweeps in behind
      .to(cut.s.scale, { y: 0, duration: 0.3, ease: 'power2.in' }, IMPACT + 0.06)
      .to(sweep.s.scale, { x: sweep.k, duration: 0.24, ease: 'power3.out' }, IMPACT);
    pop(tl, blots[0], IMPACT + 0.05);
    pop(tl, blots[1], IMPACT + 0.13);
    // held breath: the picture creeps closer
    tl.to(art.scale, { x: 1.05, y: 1.05, duration: SPLIT - IMPACT, ease: 'none' }, IMPACT);

    tl.call(
      () => {
        sfx('inkSplit');
        buzz('hit');
      },
      undefined,
      SPLIT,
    );
    for (const [i, side] of [-1, 1].entries()) {
      const slide = -side * u * 0.075;
      const gap = side * 13;
      // a sharp slip along the cut, then each half sinks away on its own
      tl.to(halves[i], { x: slide * cos - gap * sin, y: slide * sin + gap * cos, duration: 0.22, ease: 'power4.out' }, SPLIT)
        .to(halves[i], { x: `+=${slide * 1.5}`, y: `+=${side < 0 ? 10 : 70}`, rotation: -side * 0.07, duration: CLEAR - SPLIT - 0.1, ease: 'power2.in' }, SPLIT + 0.22);
    }
    tl.set(gleam, { visible: true }, SPLIT)
      .fromTo(gleam.scale, { x: 0.2 }, { x: 1, duration: 0.14, ease: 'power3.out' }, SPLIT)
      .to(gleam.scale, { y: 0.25, duration: 0.8, ease: 'power1.in' }, SPLIT + 0.25);
    sprays.forEach((p, i) => pop(tl, p, SPLIT + i * 0.03, 0.2));
    runs.forEach((g, i) => tl.to(g.scale, { y: 1, duration: 0.8, ease: 'power1.out' }, SPLIT + 0.1 + i * 0.04));
    const jolt = 9;
    for (let i = 0; i < 7; i++) {
      const k = i === 6 ? 0 : jolt * (1 - i / 6);
      tl.to(layer, { x: (i % 2 ? 1 : -1) * k, y: (i % 3 ? 0.6 : -0.6) * k, duration: 0.035, ease: 'none' }, SPLIT + i * 0.035);
    }
    tl.to(layer, { alpha: 0, duration: 0.4, ease: 'power1.in' }, CLEAR).to(mono, { alpha: 0, duration: 0.4, ease: 'power1.in' }, CLEAR);

    layer.on('pointertap', (e) => {
      e.stopPropagation();
      if (tl.time() > 0.3) tl.timeScale(5);
    });
    layer.once('destroyed', () => tl.kill());
  });
}
