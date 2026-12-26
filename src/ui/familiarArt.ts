// Familiar pictures. With a painting (src/art/familiars, a cut-out) the familiar
// is shown as the creature alone, no frame. Without one it is a round badge in
// its colour with the icon of the status or keyword it gives
// (data/familiars.json "glyph"), plus a little paw so it reads as a creature.

import { Container, Graphics, Sprite, type Text } from 'pixi.js';
import { FAMILIAR_BY_ID, familiarSerial } from '../game/data';
import gsap from 'gsap';
import { stageColor } from '../game/familiarEvo';
import { T, familiarHasArt, has, loadFamiliarArt } from './assets';
import { bodyText, hex } from './theme';

/** A familiar picture fitting `size` px, centred on 0,0: its painting (at `stage`, Base art until that stage's exists) when it has one, else a badge. */
export function familiarBadge(id: string, size: number, stage = 0): Container {
  const f = FAMILIAR_BY_ID[id];
  const c = new Container();
  if (familiarHasArt(id, stage)) {
    void loadFamiliarArt(id, stage, size).then((t) => {
      if (!t || c.destroyed) return;
      const s = new Sprite(t);
      s.anchor.set(0.5);
      s.scale.set(size / Math.max(t.width, t.height));
      c.addChild(s);
    });
    return c;
  }
  const col = hex(f?.color ?? '#e0b25a');
  const r = size / 2;
  const g = new Graphics();
  g.circle(0, 0, r).fill(0x15100c).stroke({ width: Math.max(2, size * 0.06), color: col });
  g.circle(0, 0, r * 0.84).fill({ color: col, alpha: 0.18 });
  c.addChild(g);
  const glyph = f ? `icon_${f.glyph}` : '';
  if (glyph && has(glyph)) {
    const s = new Sprite(T(glyph));
    s.anchor.set(0.5);
    s.width = s.height = size * 0.6;
    s.y = -size * 0.02;
    c.addChild(s);
  }
  // a small paw on the rim
  const p = new Graphics();
  const k = size / 64;
  p.circle(0, 0, 9 * k).fill(col).stroke({ width: 1.5 * k, color: 0x15100c });
  p.ellipse(0, 1.6 * k, 3.4 * k, 2.6 * k).fill(0x15100c);
  for (const [x, y] of [[-3.6, -2.6], [-1.2, -4.4], [1.2, -4.4], [3.6, -2.6]]) p.circle(x * k, y * k, 1.15 * k).fill(0x15100c);
  p.position.set(r * 0.72, r * 0.72);
  c.addChild(p);
  return c;
}

/** The painted emblem of an evolution stage (gold, blue, red; src/art/ui/evo_<stage>), `size` px, centred on 0,0. Never takes taps. */
export function stageSymbol(stage: number, size: number): Container {
  const c = new Container();
  c.eventMode = 'none';
  const name = `evo_${Math.max(0, Math.min(2, stage))}`;
  if (has(name)) {
    const s = new Sprite(T(name));
    s.anchor.set(0.5);
    s.width = s.height = size;
    c.addChild(s);
  } else {
    c.addChild(new Graphics().circle(0, 0, size * 0.35).fill(stageColor(stage)).stroke({ width: 2, color: 0x120c08 }));
  }
  return c;
}

/** A form's serial number ("F001"), small, thin and light grey (Khen 2026-12-26). Never takes taps. */
export function serialText(id: string, stage = 0): Text {
  const t = bodyText(familiarSerial(id, stage), 10, 0xd6d6d6, { fontWeight: '300', letterSpacing: 0.5 });
  t.eventMode = 'none';
  return t;
}

/**
 * A small dot for offers (Familiar Den, shop): gold if the familiar is already
 * in your Bestiary (picked before), grey if it would be a new one.
 */
export function ownedDot(known: boolean, r = 5): Graphics {
  const g = new Graphics();
  g.circle(0, 0, r + 1.5).fill({ color: 0x0c0806, alpha: 0.85 });
  g.circle(0, 0, r).fill(known ? 0xf2c24a : 0x8a8478);
  if (known) g.circle(-r * 0.3, -r * 0.3, r * 0.35).fill({ color: 0xfff4c8, alpha: 0.9 });
  g.eventMode = 'none';
  return g;
}

/** "every turn", "every 2nd turn", or "" for familiars that don't act on a turn. */
export function everyText(every: number): string {
  if (every <= 0) return '';
  if (every === 1) return 'every turn';
  return `every ${every === 2 ? '2nd' : every === 3 ? '3rd' : `${every}th`} turn`;
}

// ------------------------------------------------------------------ battle figure

type Shape = 'mammal' | 'bird' | 'reptile' | 'bug' | 'blob' | 'wisp';
type Anim = 'bob' | 'float' | 'breathe' | 'sway' | 'hop' | 'flutter' | 'flicker' | 'wobble' | 'twitch' | 'pulse';

/** Placeholder body shape and idle animation of each familiar (Khen 2026-12-08: a slight, unique movement). */
const LOOK: Record<string, [Shape, Anim]> = {
  teacup_dragon: ['reptile', 'breathe'],
  mist_toad: ['reptile', 'wobble'],
  ribbon_snake: ['reptile', 'sway'],
  hex_newt: ['reptile', 'twitch'],
  star_raven: ['bird', 'bob'],
  ember_fox_kit: ['mammal', 'sway'],
  frost_ferret: ['mammal', 'twitch'],
  thunder_hare: ['mammal', 'hop'],
  static_eel: ['reptile', 'flicker'],
  pebble_golem: ['blob', 'breathe'],
  prickle_hedgehog: ['mammal', 'wobble'],
  lantern_moth: ['bug', 'flutter'],
  glowcap_sprite: ['blob', 'pulse'],
  shell_turtle: ['reptile', 'breathe'],
  mirror_magpie: ['bird', 'twitch'],
  mist_kitten: ['mammal', 'flicker'],
  phoenix_chick: ['bird', 'pulse'],
  dust_bunny: ['mammal', 'hop'],
  griffin_chick: ['bird', 'hop'],
  lion_cub: ['mammal', 'breathe'],
  shield_beetle: ['bug', 'sway'],
  rage_imp: ['blob', 'wobble'],
  hummingbird: ['bird', 'flutter'],
  badger_pup: ['mammal', 'bob'],
  grove_fawn: ['mammal', 'sway'],
  ink_owlet: ['bird', 'sway'],
  dream_sloth: ['mammal', 'float'],
  mana_wisp: ['wisp', 'float'],
  echo_bat: ['bird', 'flutter'],
  moon_tortoise: ['reptile', 'bob'],
  bounce_frog: ['reptile', 'hop'],
  shadow_cat: ['mammal', 'flicker'],
  firefly_swarm: ['bug', 'float'],
  crumb_mouse: ['mammal', 'twitch'],
  blood_bat: ['bird', 'flutter'],
  scrappy_mongoose: ['mammal', 'bob'],
};

/** Mixes a colour toward white (k > 0) or black (k < 0). */
function shade(c: number, k: number): number {
  const ch = (s: number): number => {
    const v = (c >> s) & 255;
    return Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k));
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/**
 * A comic-ink placeholder creature in the familiar's colour, about `size` px
 * tall, its feet on y = 0. Replaced by the painting once one is imported.
 */
function drawCritter(shape: Shape, color: number, size: number): Graphics {
  const g = new Graphics();
  const k = size / 100;
  g.scale.set(k);
  const ink = { width: 4, color: 0x120c08 };
  const body = color;
  const light = shade(color, 0.45);
  const dark = shade(color, -0.35);
  // soft ground shadow
  g.ellipse(0, -2, 30, 6).fill({ color: 0x000000, alpha: 0.35 });
  const eyes = (y: number, dx: number, r: number): void => {
    for (const s of [-1, 1]) {
      g.circle(s * dx, y, r).fill(0xffffff).stroke({ width: 2.5, color: 0x120c08 });
      g.circle(s * dx + 1.5, y + 1, r * 0.5).fill(0x120c08);
      g.circle(s * dx + 2.5, y - 1, r * 0.18).fill(0xffffff);
    }
  };
  switch (shape) {
    case 'mammal':
      g.moveTo(22, -14).bezierCurveTo(46, -18, 44, -46, 30, -50).bezierCurveTo(36, -36, 30, -24, 18, -22).fill(dark).stroke(ink); // tail
      g.poly([-26, -62, -30, -92, -8, -72]).fill(body).stroke(ink); // ears
      g.poly([26, -62, 30, -92, 8, -72]).fill(body).stroke(ink);
      g.ellipse(0, -36, 30, 34).fill(body).stroke(ink);
      g.ellipse(0, -26, 18, 18).fill(light);
      g.circle(0, -66, 26).fill(body).stroke(ink);
      eyes(-68, 10, 7);
      g.ellipse(0, -56, 4, 3).fill(0x120c08);
      break;
    case 'bird':
      g.moveTo(-26, -40).bezierCurveTo(-52, -44, -50, -14, -30, -18).fill(dark).stroke(ink); // wings
      g.moveTo(26, -40).bezierCurveTo(52, -44, 50, -14, 30, -18).fill(dark).stroke(ink);
      g.ellipse(0, -40, 30, 38).fill(body).stroke(ink);
      g.ellipse(0, -28, 18, 20).fill(light);
      g.poly([-8, -80, 0, -98, 8, -80]).fill(body).stroke(ink); // crest
      eyes(-56, 11, 8);
      g.poly([-7, -46, 7, -46, 0, -34]).fill(0xf0b030).stroke({ width: 2.5, color: 0x120c08 }); // beak
      break;
    case 'reptile':
      g.moveTo(24, -10).bezierCurveTo(52, -6, 54, -30, 44, -40).bezierCurveTo(44, -24, 34, -18, 22, -20).fill(dark).stroke(ink); // tail
      g.ellipse(0, -28, 34, 26).fill(body).stroke(ink);
      g.ellipse(-4, -20, 22, 12).fill(light);
      for (const [x, y] of [[-14, -42], [4, -46], [18, -38]]) g.circle(x, y, 4).fill(dark);
      g.ellipse(-16, -56, 24, 18).fill(body).stroke(ink);
      eyes(-64, 9, 7);
      g.moveTo(-28, -50).quadraticCurveTo(-16, -44, -6, -50).stroke({ width: 2.5, color: 0x120c08 });
      break;
    case 'bug':
      g.moveTo(-6, -70).quadraticCurveTo(-16, -92, -24, -94).stroke(ink); // antennae
      g.moveTo(6, -70).quadraticCurveTo(16, -92, 24, -94).stroke(ink);
      g.circle(-24, -94, 4).fill(light).stroke({ width: 2, color: 0x120c08 });
      g.circle(24, -94, 4).fill(light).stroke({ width: 2, color: 0x120c08 });
      g.ellipse(-24, -44, 22, 28).fill({ color: light, alpha: 0.85 }).stroke(ink); // wings
      g.ellipse(24, -44, 22, 28).fill({ color: light, alpha: 0.85 }).stroke(ink);
      g.ellipse(0, -34, 18, 30).fill(body).stroke(ink);
      g.circle(0, -66, 18).fill(body).stroke(ink);
      eyes(-68, 8, 6);
      break;
    case 'blob':
      g.moveTo(-36, -4).bezierCurveTo(-44, -60, -20, -84, 0, -84).bezierCurveTo(20, -84, 44, -60, 36, -4).closePath().fill(body).stroke(ink);
      g.ellipse(-12, -60, 8, 12).fill({ color: light, alpha: 0.8 });
      eyes(-46, 12, 9);
      g.moveTo(-10, -26).quadraticCurveTo(0, -18, 10, -26).stroke({ width: 3, color: 0x120c08 });
      break;
    case 'wisp':
      g.moveTo(0, -96).bezierCurveTo(14, -70, 38, -52, 30, -22).bezierCurveTo(24, -2, -24, -2, -30, -22).bezierCurveTo(-38, -52, -10, -60, 0, -96).fill(body).stroke(ink);
      g.moveTo(0, -60).bezierCurveTo(10, -44, 16, -30, 10, -18).bezierCurveTo(4, -10, -4, -10, -10, -18).bezierCurveTo(-16, -30, -8, -42, 0, -60).fill(light);
      eyes(-34, 10, 7);
      break;
  }
  return g;
}

/** Starts the familiar's own idle loop on `c` (its feet on y = 0). Returns the tweens to kill. */
function idle(c: Container, anim: Anim, seed: number): gsap.core.Animation[] {
  const d = 0.85 + (seed % 7) * 0.05;
  const t: gsap.core.Animation[] = [];
  const loop = (vars: gsap.TweenVars): void => {
    t.push(gsap.to(c, { yoyo: true, repeat: -1, ease: 'sine.inOut', ...vars }));
  };
  switch (anim) {
    case 'bob':
      loop({ y: -4, duration: 1.3 * d });
      break;
    case 'float':
      loop({ y: -8, duration: 2.1 * d });
      loop({ rotation: 0.05, duration: 3.1 * d });
      break;
    case 'breathe':
      t.push(gsap.to(c.scale, { x: 0.97, y: 1.05, duration: 1.6 * d, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
      break;
    case 'sway':
      c.rotation = -0.05;
      loop({ rotation: 0.05, duration: 1.8 * d });
      break;
    case 'hop': {
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.6 * d });
      tl.to(c, { y: -12, duration: 0.18, ease: 'power2.out' }).to(c, { y: 0, duration: 0.2, ease: 'bounce.out' });
      tl.to(c.scale, { x: 1.06, y: 0.94, duration: 0.08, yoyo: true, repeat: 1 }, '>-0.05');
      t.push(tl);
      break;
    }
    case 'flutter':
      loop({ y: -6, duration: 0.45 * d });
      loop({ x: 4, duration: 1.3 * d });
      break;
    case 'flicker':
      loop({ alpha: 0.7, duration: 0.9 * d });
      loop({ y: -3, duration: 2 * d });
      break;
    case 'wobble':
      t.push(gsap.to(c.scale, { x: 1.05, y: 0.95, duration: 0.7 * d, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
      break;
    case 'twitch': {
      const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.8 * d });
      tl.to(c, { rotation: 0.08, duration: 0.07 }).to(c, { rotation: -0.06, duration: 0.09 }).to(c, { rotation: 0, duration: 0.1 });
      t.push(tl);
      break;
    }
    case 'pulse':
      t.push(gsap.to(c.scale, { x: 1.06, y: 1.06, duration: 1.1 * d, yoyo: true, repeat: -1, ease: 'sine.inOut' }));
      loop({ y: -3, duration: 1.7 * d });
      break;
  }
  return t;
}

// ------------------------------------------------------------------ title screen showcase

/**
 * One looping, yoyo-ing channel of a showcase idle: y/x in px (y < 0 is up),
 * r rotation (swings -r..r), s/sx/sy scale, a alpha; d seconds per half swing.
 * hop and twitch are timed moves that repeat after a rest.
 */
type Move =
  | { y?: number; x?: number; r?: number; s?: number; sx?: number; sy?: number; a?: number; d: number }
  | { hop: number; rest: number }
  | { twitch: number; rest: number };

/**
 * Slow, unique idle of each familiar on the title screen (Khen 2026-12-08):
 * every creature has its own mix of channels and timings, none alike.
 */
const SHOW: Record<string, Move[]> = {
  teacup_dragon: [{ sx: 1.04, sy: 1.06, d: 2.6 }, { r: 0.03, d: 3.8 }],
  mist_toad: [{ sx: 1.07, sy: 0.94, d: 1.9 }, { y: -2, d: 3.3 }],
  ribbon_snake: [{ r: 0.07, d: 2.4 }, { x: 5, d: 3.6 }],
  hex_newt: [{ twitch: 0.06, rest: 2.8 }, { y: -2, d: 2.2 }],
  star_raven: [{ y: -5, d: 2.2 }, { r: 0.04, d: 3.1 }],
  ember_fox_kit: [{ r: 0.05, d: 2.8 }, { sy: 1.03, d: 1.7 }],
  frost_ferret: [{ twitch: 0.09, rest: 1.9 }, { x: 3, d: 2.6 }],
  thunder_hare: [{ hop: 10, rest: 2.6 }],
  static_eel: [{ a: 0.75, d: 1.3 }, { x: 4, d: 2.1 }, { y: -3, d: 3.2 }],
  pebble_golem: [{ s: 1.03, d: 3.6 }, { r: 0.015, d: 5 }],
  prickle_hedgehog: [{ sx: 1.06, sy: 0.95, d: 1.5 }],
  lantern_moth: [{ y: -9, d: 1.7 }, { x: 6, d: 2.9 }, { sx: 0.94, d: 0.5 }],
  glowcap_sprite: [{ s: 1.07, d: 2 }, { a: 0.85, d: 1.4 }],
  shell_turtle: [{ x: 3, d: 4.2 }, { sy: 1.03, d: 2.8 }],
  mirror_magpie: [{ twitch: 0.07, rest: 2.2 }, { y: -3, d: 1.9 }],
  mist_kitten: [{ a: 0.6, d: 2.4 }, { y: -4, d: 3.4 }],
  phoenix_chick: [{ s: 1.05, d: 1.6 }, { y: -6, d: 2.6 }, { r: 0.03, d: 2 }],
  dust_bunny: [{ hop: 6, rest: 1.6 }, { r: 0.03, d: 1.3 }],
  griffin_chick: [{ sx: 1.06, d: 0.7 }, { y: -5, d: 2.3 }],
  lion_cub: [{ sx: 1.03, sy: 1.05, d: 2.2 }, { r: 0.03, d: 3 }],
  shield_beetle: [{ x: 4, d: 2.6 }, { r: 0.02, d: 1.3 }],
  rage_imp: [{ sx: 1.06, sy: 0.95, d: 0.9 }, { x: 2, d: 0.6 }],
  hummingbird: [{ y: -8, d: 0.9 }, { x: 7, d: 2.1 }, { r: 0.06, d: 1.5 }],
  badger_pup: [{ y: -3, d: 1.4 }, { x: 3, d: 2.4 }],
  grove_fawn: [{ r: 0.04, d: 3.4 }, { sy: 1.02, d: 2.4 }],
  ink_owlet: [{ r: 0.09, d: 3 }],
  dream_sloth: [{ y: -6, d: 4.6 }, { r: 0.04, d: 5.5 }],
  mana_wisp: [{ y: -12, d: 2.8 }, { a: 0.75, d: 1.9 }, { s: 1.05, d: 2.2 }],
  echo_bat: [{ y: -7, d: 1.2 }, { sx: 0.9, d: 0.4 }],
  moon_tortoise: [{ y: -2, d: 4.8 }, { r: 0.02, d: 6 }],
  bounce_frog: [{ hop: 16, rest: 2.2 }],
  shadow_cat: [{ a: 0.55, d: 3 }, { x: -5, d: 3.8 }],
  firefly_swarm: [{ y: -7, d: 1.9 }, { x: -6, d: 2.7 }, { a: 0.8, d: 1.1 }],
  crumb_mouse: [{ twitch: 0.05, rest: 1.4 }, { sx: 1.03, d: 0.8 }],
  blood_bat: [{ y: -6, d: 1.6 }, { sx: 0.92, d: 0.55 }, { r: 0.04, d: 2.4 }],
  scrappy_mongoose: [{ y: -4, d: 1.1 }, { r: 0.04, d: 1.9 }],
};

/** The showcase moves of a familiar (a slow bob for any not listed). */
export function showMoves(id: string): Move[] {
  return SHOW[id] ?? [{ y: -4, d: 2.4 }];
}

/** Starts the slow title-screen idle on `c` (its feet on y = 0). Returns the tweens to kill. */
function showIdle(c: Container, id: string, seed: number): gsap.core.Animation[] {
  const t: gsap.core.Animation[] = [];
  const ease = 'sine.inOut';
  // a little offset so two familiars never start in step
  const delay = (seed % 9) * 0.11;
  for (const m of showMoves(id)) {
    if ('hop' in m) {
      const tl = gsap.timeline({ repeat: -1, repeatDelay: m.rest, delay });
      tl.to(c.scale, { x: 1.05, y: 0.93, duration: 0.25, ease })
        .to(c.scale, { x: 1, y: 1, duration: 0.2, ease })
        .to(c, { y: -m.hop, duration: 0.45, ease: 'power2.out' }, '<')
        .to(c, { y: 0, duration: 0.5, ease: 'power2.in' })
        .to(c.scale, { x: 1.04, y: 0.95, duration: 0.14, yoyo: true, repeat: 1, ease });
      t.push(tl);
    } else if ('twitch' in m) {
      const tl = gsap.timeline({ repeat: -1, repeatDelay: m.rest, delay });
      tl.to(c, { rotation: m.twitch, duration: 0.18, ease })
        .to(c, { rotation: -m.twitch * 0.7, duration: 0.24, ease })
        .to(c, { rotation: 0, duration: 0.3, ease });
      t.push(tl);
    } else {
      const v = { repeat: -1, yoyo: true, ease, duration: m.d, delay };
      if (m.y !== undefined) t.push(gsap.to(c, { ...v, y: m.y }));
      if (m.x !== undefined) {
        c.x = -m.x / 2;
        t.push(gsap.to(c, { ...v, x: m.x / 2 }));
      }
      if (m.r !== undefined) {
        c.rotation = -m.r;
        t.push(gsap.to(c, { ...v, rotation: m.r }));
      }
      if (m.a !== undefined) t.push(gsap.to(c, { ...v, alpha: m.a }));
      if (m.s !== undefined) t.push(gsap.to(c.scale, { ...v, x: m.s, y: m.s }));
      if (m.sx !== undefined) t.push(gsap.to(c.scale, { ...v, x: m.sx }));
      if (m.sy !== undefined) t.push(gsap.to(c.scale, { ...v, y: m.sy }));
    }
  }
  return t;
}

/**
 * The familiar on the battle screen: borderless (no frame, box or ring), the
 * creature only, about `size` px tall with its feet on y = 0, moving in its
 * own small idle loop. Uses its painting once imported, else a drawn
 * placeholder creature. Nothing inside takes taps (the caller adds a hit area).
 * `slow`: the title screen's slower showcase idle (SHOW) instead of the battle one.
 */
export function familiarFigure(id: string, size: number, slow = false, stage = 0): Container {
  const f = FAMILIAR_BY_ID[id];
  const [shape, anim] = LOOK[id] ?? ['blob', 'bob'];
  const holder = new Container();
  holder.eventMode = 'none';
  const mover = new Container();
  mover.eventMode = 'none';
  holder.addChild(mover);
  // the drawn placeholder only for familiars without a painting (no flash of it while the painting loads)
  const critter = familiarHasArt(id, stage) ? null : drawCritter(shape, hex(f?.color ?? '#e0b25a'), size);
  if (critter) {
    critter.eventMode = 'none';
    mover.addChild(critter);
  }
  // the painting, when there is one, replaces the drawn creature
  void loadFamiliarArt(id, stage).then((t) => {
    if (!t || mover.destroyed) return;
    const s = new Sprite(t);
    s.anchor.set(0.5, 1);
    const k = size / Math.max(t.width, t.height);
    s.scale.set(k);
    s.eventMode = 'none';
    critter?.destroy();
    mover.addChild(s);
  });
  let seed = 0;
  for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const tweens = slow ? showIdle(mover, id, seed) : idle(mover, anim, seed);
  holder.on('destroyed', () => {
    for (const t of tweens) t.kill();
    gsap.killTweensOf(mover);
    gsap.killTweensOf(mover.scale);
  });
  return holder;
}
