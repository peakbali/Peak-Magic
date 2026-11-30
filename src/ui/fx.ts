import { Container, Graphics, Sprite, Texture, type Text } from 'pixi.js';
import gsap from 'gsap';
import { numText } from './theme';

let glowTex: Texture | null = null;
let sparkTex: Texture | null = null;

/** Soft round glow, white, for particles and light flashes. */
export function glowTexture(): Texture {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  glowTex = Texture.from(c);
  return glowTex;
}

/** Four-point star spark. */
export function sparkTexture(): Texture {
  if (sparkTex) return sparkTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.beginPath();
  g.moveTo(32, 0);
  g.quadraticCurveTo(36, 28, 64, 32);
  g.quadraticCurveTo(36, 36, 32, 64);
  g.quadraticCurveTo(28, 36, 0, 32);
  g.quadraticCurveTo(28, 28, 32, 0);
  g.fill();
  sparkTex = Texture.from(c);
  return sparkTex;
}

/** Particle burst at (x, y). */
export function burst(layer: Container, x: number, y: number, color: number, count = 18, power = 120, size = 0.22): void {
  for (let i = 0; i < count; i++) {
    const s = new Sprite(i % 3 === 0 ? sparkTexture() : glowTexture());
    s.anchor.set(0.5);
    s.tint = color;
    s.blendMode = 'add';
    s.position.set(x, y);
    const sc = size * (0.4 + Math.random() * 0.9);
    s.scale.set(sc);
    layer.addChild(s);
    const a = Math.random() * Math.PI * 2;
    const d = power * (0.35 + Math.random() * 0.8);
    const dur = 0.45 + Math.random() * 0.4;
    gsap.to(s, { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d + 30, duration: dur, ease: 'power3.out' });
    gsap.to(s, { alpha: 0, duration: dur, ease: 'power1.in' });
    gsap.to(s.scale, { x: 0, y: 0, duration: dur, ease: 'power1.in', onComplete: () => s.destroy() });
  }
}

/** A quick light flash (additive glow) at a point. */
export function flashAt(layer: Container, x: number, y: number, color: number, scale = 2.5): void {
  const s = new Sprite(glowTexture());
  s.anchor.set(0.5);
  s.tint = color;
  s.blendMode = 'add';
  s.position.set(x, y);
  s.scale.set(scale * 0.3);
  layer.addChild(s);
  gsap.to(s.scale, { x: scale, y: scale, duration: 0.35, ease: 'power2.out' });
  gsap.to(s, { alpha: 0, duration: 0.4, ease: 'power2.in', onComplete: () => s.destroy() });
}

/** Comic-style slash marks across a target. */
export function slash(layer: Container, x: number, y: number, color = 0xfff2c0): void {
  for (let i = 0; i < 3; i++) {
    const g = new Graphics();
    const len = 150 + i * 20;
    g.moveTo(-len / 2, 0).lineTo(len / 2, 0).stroke({ width: 10 - i * 2, color, cap: 'round' });
    g.position.set(x + (i - 1) * 24, y + (i - 1) * 18);
    g.rotation = -0.65 + i * 0.08;
    g.blendMode = 'add';
    g.scale.x = 0;
    layer.addChild(g);
    gsap.to(g.scale, { x: 1, duration: 0.1, delay: i * 0.04, ease: 'power3.out' });
    gsap.to(g, { alpha: 0, duration: 0.3, delay: 0.12 + i * 0.04, onComplete: () => g.destroy() });
  }
}

/** Floating number / word that pops and rises. */
export function floatText(layer: Container, x: number, y: number, text: string, color: number, size = 44, rise = 70): Text {
  const t = numText(text, size, color);
  // keep the whole label on screen (the layer's parent is 390 units wide)
  const half = t.width / 2 + 6;
  t.position.set(Math.min(Math.max(x, half), 390 - half), y);
  t.scale.set(0.2);
  layer.addChild(t);
  gsap.to(t.scale, { x: 1, y: 1, duration: 0.35, ease: 'back.out(3)' });
  gsap.to(t, { y: y - rise, duration: 1.1, ease: 'power2.out' });
  gsap.to(t, { alpha: 0, duration: 0.35, delay: 0.8, onComplete: () => t.destroy() });
  return t;
}

/** Screen shake on a container (decaying random offsets). */
export function shake(target: Container, strength = 10, duration = 0.35): void {
  // remember the resting position the first time, so overlapping shakes never drift
  const o = target as Container & { __rest?: { x: number; y: number } };
  o.__rest ??= { x: target.x, y: target.y };
  const ox = o.__rest.x;
  const oy = o.__rest.y;
  gsap.killTweensOf(target, 'x,y');
  const steps = Math.max(4, Math.round(duration / 0.035));
  const tl = gsap.timeline({ onComplete: () => target.position.set(ox, oy) });
  for (let i = 0; i < steps; i++) {
    const k = 1 - i / steps;
    tl.to(target, { x: ox + (Math.random() * 2 - 1) * strength * k, y: oy + (Math.random() * 2 - 1) * strength * k, duration: 0.035, ease: 'none' });
  }
  tl.to(target, { x: ox, y: oy, duration: 0.04 });
}

/** Magic bolt that flies from a to b, with a trail. Resolves on impact. */
export function projectile(layer: Container, from: { x: number; y: number }, to: { x: number; y: number }, color: number, dur = 0.32): Promise<void> {
  return new Promise((resolve) => {
    const head = new Container();
    head.position.set(from.x, from.y);
    const halo = new Sprite(glowTexture());
    halo.anchor.set(0.5);
    halo.tint = color;
    halo.blendMode = 'add';
    halo.scale.set(0.7);
    const core = new Sprite(glowTexture());
    core.anchor.set(0.5);
    core.blendMode = 'add';
    core.scale.set(0.3);
    head.addChild(halo, core);
    layer.addChild(head);
    const mid = { x: (from.x + to.x) / 2 + (Math.random() * 2 - 1) * 70, y: Math.min(from.y, to.y) - 40 };
    const p = { t: 0 };
    let last = 0;
    gsap.to(p, {
      t: 1,
      duration: dur,
      ease: 'power2.in',
      onUpdate: () => {
        const t = p.t;
        const x = (1 - t) * (1 - t) * from.x + 2 * (1 - t) * t * mid.x + t * t * to.x;
        const y = (1 - t) * (1 - t) * from.y + 2 * (1 - t) * t * mid.y + t * t * to.y;
        head.position.set(x, y);
        const now = performance.now();
        if (now - last > 14) {
          last = now;
          const tr = new Sprite(glowTexture());
          tr.anchor.set(0.5);
          tr.tint = color;
          tr.blendMode = 'add';
          tr.position.set(x, y);
          tr.scale.set(0.45);
          layer.addChildAt(tr, 0);
          gsap.to(tr, { alpha: 0, duration: 0.3, onComplete: () => tr.destroy() });
          gsap.to(tr.scale, { x: 0.1, y: 0.1, duration: 0.3 });
        }
      },
      onComplete: () => {
        head.destroy({ children: true });
        resolve();
      },
    });
  });
}

/** Lightning bolt between two points (for Zap-type cards). */
export function lightning(layer: Container, from: { x: number; y: number }, to: { x: number; y: number }, color = 0xbfe4ff): void {
  for (let k = 0; k < 2; k++) {
    const g = new Graphics();
    const segs = 9;
    g.moveTo(from.x, from.y);
    for (let i = 1; i < segs; i++) {
      const t = i / segs;
      g.lineTo(from.x + (to.x - from.x) * t + (Math.random() * 2 - 1) * 26, from.y + (to.y - from.y) * t + (Math.random() * 2 - 1) * 12);
    }
    g.lineTo(to.x, to.y);
    g.stroke({ width: k === 0 ? 10 : 4, color: k === 0 ? color : 0xffffff, alpha: k === 0 ? 0.6 : 1, join: 'round' });
    g.blendMode = 'add';
    layer.addChild(g);
    gsap.to(g, { alpha: 0, duration: 0.25, delay: 0.08, onComplete: () => g.destroy() });
  }
}

export const wait = (s: number): Promise<void> => new Promise((r) => gsap.delayedCall(s, () => r()));
