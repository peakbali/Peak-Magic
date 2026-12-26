import { ColorMatrixFilter, Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { sfx } from '../audio/audio';
import { buzz } from '../haptics';
import { T } from './assets';

/**
 * Enemies that fall with the black and white ink fatality (Khen 2026-12-26: a
 * trial on one enemy). To add one: run tools/art/make_ink_fatality.py <id>,
 * then put its id here.
 */
const FATALITY = new Set(['moonhowl_wolf']);

export const hasFatality = (enemyId: string): boolean => FATALITY.has(enemyId);

/** The blade's path: rising to the right. */
const ANGLE = -0.42;
/** Seconds: the reversed impact frame ends, the body comes apart, the page clears. */
const IMPACT = 0.2;
const SPLIT = 1.0;
const CLEAR = 2.15;

/**
 * The screen turns into an ink painting of the enemy, a blade passes, and after
 * a held breath the two halves slide apart. A tap hurries it along.
 * `covered` runs once the page hides the fight. Resolves when the page is gone.
 */
export function playFatality(parent: Container, enemyId: string, W: number, H: number, ext: number, covered: () => void): Promise<void> {
  return new Promise((resolve) => {
    const fullW = W + ext * 2;
    const layer = new Container();
    layer.eventMode = 'static';
    layer.hitArea = { contains: () => true };

    const paper = new Sprite(T('ink_paper'));
    paper.anchor.set(0.5);
    paper.position.set(W / 2, H / 2);
    paper.setSize(fullW + 60, H + 260);
    layer.addChild(paper);

    // everything painted sits around the middle of the cut
    const art = new Container();
    art.position.set(W / 2, H * 0.45);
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

    // behind: one wide sweep of the brush, and blots
    const sweep = ink(back, 'ink_stroke', -W * 0.66, -10, W * 1.5, ANGLE, 0);
    const blots = [ink(back, 'ink_splat_1', W * 0.42, -H * 0.13, W * 1.05, 0.4), ink(back, 'ink_splat_2', -W * 0.36, H * 0.2, W * 0.8, 2.1)];

    // the ink that leaves the wound: thrown out behind the body, so the cut stays easy to read
    const sprays = [
      ink(back, 'ink_spray', W * 0.12, 0, W * 1.1, ANGLE - 0.12, 0.2),
      ink(back, 'ink_spray', -W * 0.1, 0, W * 1.0, ANGLE + Math.PI - 0.14, 0.2),
      ink(back, 'ink_splat_2', W * 0.02, -H * 0.02, W * 1.15, 1),
    ];

    // the enemy, twice: each copy shows only its side of the cut
    const tex = T(`ink_${enemyId}`);
    const fit = Math.min((W * 1.04) / tex.width, (H * 0.56) / tex.height);
    const halves = [-1, 1].map((side) => {
      const half = new Container();
      const s = new Sprite(tex);
      s.anchor.set(0.5);
      s.scale.set(fit);
      const mask = new Graphics().rect(-1000, side < 0 ? -1000 : 0, 2000, 1000).fill(0xffffff);
      mask.rotation = ANGLE;
      half.addChild(s, mask);
      s.mask = mask;
      body.addChild(half);
      return half;
    });

    // in front: the blade's own mark, and ink running down from the cut
    const cut = ink(front, 'ink_cut', -W * 0.85, 0, W * 1.7, ANGLE, 0);
    const runs = [-0.27, -0.16, -0.03, 0.07, 0.19, 0.3].map((at, i) => {
      const w = 1.4 + ((i * 7) % 4) * 0.6;
      const len = 60 + ((i * 53) % 90);
      const g = new Graphics()
        .moveTo(-w * 2.6, -3)
        .quadraticCurveTo(-w, 4, -w, 16)
        .lineTo(-w * 0.8, len)
        .quadraticCurveTo(0, len + w * 3, w * 0.8, len)
        .lineTo(w, 16)
        .quadraticCurveTo(w, 4, w * 2.6, -3)
        .fill(0x000000);
      g.position.set(at * W * cos, at * W * sin);
      g.scale.y = 0;
      halves[1].addChild(g);
      return g;
    });

    for (const p of [...blots, ...sprays]) p.s.visible = false;
    sweep.s.scale.x = 0;

    // the first instant is the same picture in reverse: white on black
    const reverse = new ColorMatrixFilter({ resolution: 'inherit', antialias: 'inherit' });
    reverse.negative(false);
    layer.filters = [reverse];

    parent.addChild(layer);
    covered();
    sfx('inkCut');

    const pop = (tl: gsap.core.Timeline, p: { s: Sprite; k: number }, at: number, dur = 0.16): void => {
      tl.set(p.s, { visible: true }, at).fromTo(p.s.scale, { x: p.k * 0.25, y: p.k * 0.25 }, { x: p.k, y: p.k, duration: dur, ease: 'power4.out' }, at);
    };

    const tl = gsap.timeline({
      onComplete: () => {
        layer.destroy({ children: true });
        resolve();
      },
    });
    tl.fromTo(art.scale, { x: 1.35, y: 1.35 }, { x: 1, y: 1, duration: IMPACT, ease: 'power3.out' }, 0)
      .fromTo(cut.s.scale, { x: 0 }, { x: cut.k, duration: 0.1, ease: 'power2.in' }, 0)
      .call(() => (layer.filters = []), undefined, IMPACT)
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
      const slide = -side * W * 0.075;
      const gap = side * 13;
      // a sharp slip along the cut, then each half sinks away on its own
      tl.to(halves[i], { x: slide * cos - gap * sin, y: slide * sin + gap * cos, duration: 0.22, ease: 'power4.out' }, SPLIT)
        .to(halves[i], { x: `+=${slide * 1.5}`, y: `+=${side < 0 ? 10 : 70}`, rotation: -side * 0.07, duration: CLEAR - SPLIT - 0.1, ease: 'power2.in' }, SPLIT + 0.22);
    }
    sprays.forEach((p, i) => pop(tl, p, SPLIT + i * 0.03, 0.2));
    runs.forEach((g, i) => tl.to(g.scale, { y: 1, duration: 0.8, ease: 'power1.out' }, SPLIT + 0.1 + i * 0.04));
    const jolt = 9;
    for (let i = 0; i < 7; i++) {
      const k = i === 6 ? 0 : jolt * (1 - i / 6);
      tl.to(layer, { x: (i % 2 ? 1 : -1) * k, y: (i % 3 ? 0.6 : -0.6) * k, duration: 0.035, ease: 'none' }, SPLIT + i * 0.035);
    }
    tl.to(layer, { alpha: 0, duration: 0.4, ease: 'power1.in' }, CLEAR);

    layer.on('pointertap', (e) => {
      e.stopPropagation();
      if (tl.time() > 0.3) tl.timeScale(5);
    });
    layer.once('destroyed', () => tl.kill());
  });
}
