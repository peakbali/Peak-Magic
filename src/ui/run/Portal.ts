// The Portal on the title screen (the Hollow Door, see game/portal.ts): a
// round picture of the Door as it is now, with its HP bar under it. Tapping it
// opens a panel with the big picture, the HP and one story line (no rules,
// numbers or formula: Khen 2026-12-14).

import { Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { meta } from '../../game/meta';
import { PORTAL, cellsCleared, cellsTotal, corruptedOpen, doorArt } from '../../game/portal';
import { T, has, loadBackgrounds } from '../assets';
import { onBack } from '../back';
import { DOOR_TRACK, playMusic, sfx, wantedTrack } from '../../audio/audio';
import { C, bodyText, headText, numText } from '../theme';
import { Btn, kill, panel, type RunScreen } from './kit';

const PURPLE = 0xa070ff;
/** The title-screen button is gold, like the rest of the menu (Khen 2026-12-15). */
const GOLD = 0xe8b04a;

/** "9,820" */
const n = (x: number): string => Math.round(x).toLocaleString('en-US');

/** An HP bar (purple fill on a dark track), `w` wide. */
export function portalBar(w: number, h: number, hp: number, tone: number = PURPLE, rim = 0xd6b8ff): Container {
  const c = new Container();
  c.eventMode = 'none';
  const k = Math.max(0, Math.min(1, hp / PORTAL.hp));
  c.addChild(new Graphics().roundRect(-w / 2, -h / 2, w, h, h / 2).fill({ color: 0x0a0612, alpha: 0.92 }).stroke({ width: 1.5, color: 0x050302 }));
  if (k > 0) c.addChild(new Graphics().roundRect(-w / 2 + 2, -h / 2 + 2, Math.max(h - 4, (w - 4) * k), h - 4, (h - 4) / 2).fill({ color: tone }));
  c.addChild(new Graphics().roundRect(-w / 2, -h / 2, w, h, h / 2).stroke({ width: 1.2, color: rim, alpha: 0.6 }));
  return c;
}

/** The Door as it looks now, in a circle (small 256 px copy). */
function doorDisc(size: number, hp: number, tone: number = PURPLE, rim = true): Container {
  const c = new Container();
  const name = `portal_door_${doorArt(hp)}_s`;
  c.addChild(new Graphics().circle(0, 0, size / 2 + 2).fill({ color: 0x0b0612 }));
  if (has(name)) {
    const s = new Sprite(T(name));
    s.anchor.set(0.5);
    s.scale.set(size / (s.texture.width || 1));
    const mask = new Graphics().circle(0, 0, size / 2).fill(0xffffff);
    s.mask = mask;
    c.addChild(s, mask);
  } else {
    const q = headText('?', size * 0.6, { fill: tone });
    q.anchor.set(0.5);
    c.addChild(q);
  }
  if (rim) c.addChild(new Graphics().circle(0, 0, size / 2 + 1).stroke({ width: 2.5, color: tone }));
  return c;
}

/** Title-screen button (gold, to match the menu): the Door in a ring that is its HP bar, the number inside. */
export function portalButton(size: number, onTap: () => void): Container {
  const hp = meta().portal.hp;
  const b = new Container();
  b.label = 'portal';
  const glow = new Graphics();
  for (let i = 0; i < 10; i++) glow.circle(0, 0, size / 2 + 2 + i * 2.2).fill({ color: GOLD, alpha: 0.05 });
  b.addChild(glow);
  gsap.to(glow, { alpha: 0.35, duration: 1.8, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  b.addChild(doorDisc(size, hp, GOLD, false));
  // HP as a ring around the Door (Khen 2026-12-15): dark track, gold arc from the top, clockwise
  // (thin, Khen 2026-12-15; drawn as a polyline: Pixi's arc() after a circle() left a stray line)
  const r = size / 2 + 2.5;
  const k = Math.max(0, Math.min(1, hp / PORTAL.hp));
  const ring = new Graphics();
  ring.circle(0, 0, r).stroke({ width: 3.5, color: 0x0a0612, alpha: 0.95 });
  if (k > 0) {
    const steps = Math.max(2, Math.ceil(96 * k));
    const a0 = -Math.PI / 2;
    const pts: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (Math.PI * 2 * k * i) / steps;
      pts.push(Math.cos(a) * r, Math.sin(a) * r);
    }
    const arc = new Graphics().poly(pts, false).stroke({ width: 2.5, color: GOLD, cap: 'round', join: 'round' });
    ring.addChild(arc);
  }
  ring.eventMode = 'none';
  b.addChild(ring);
  // the number sits inside the circle, on a dark band so it reads over the painting
  const t = numText(hp > 0 ? n(hp) : 'BROKEN', hp > 0 ? 13 : 10, C.goldLight);
  t.anchor.set(0.5);
  t.position.set(0, size * 0.22);
  if (t.width > size - 6) t.scale.set((size - 6) / t.width);
  const band = new Graphics().roundRect(-t.width / 2 - 5, size * 0.22 - 9, t.width + 10, 18, 9).fill({ color: 0x050302, alpha: 0.72 });
  band.eventMode = 'none';
  t.eventMode = 'none';
  b.addChild(band, t);
  b.eventMode = 'static';
  b.cursor = 'pointer';
  b.hitArea = { contains: (x: number, y: number) => x * x + y * y <= (r + 12) * (r + 12) };
  b.on('pointerdown', () => gsap.to(b.scale, { x: 0.94, y: 0.94, duration: 0.08 }));
  b.on('pointerup', () => gsap.to(b.scale, { x: 1, y: 1, duration: 0.2, ease: 'back.out(3)' }));
  b.on('pointerupoutside', () => gsap.to(b.scale, { x: 1, y: 1, duration: 0.2 }));
  b.on('pointertap', (e) => {
    e.stopPropagation();
    sfx('tap');
    onTap();
  });
  return b;
}

/** The text under the big picture: what the Portal is and what is left to do. */
function portalText(): string {
  const m = meta();
  const p = m.portal;
  if (p.hp > 0) {
    if (!m.history.some((r) => r.won)) return "Something sleeps under Everpeak's oldest tower, behind a sealed door.";
    return 'Far below the oldest tower, the Hollow Door is cracking.';
  }
  const cells = cellsCleared(m);
  const total = cellsTotal();
  if (!corruptedOpen(m)) return `The Hollow Door is broken, and Everpeak is starting to dream.\n\nCorrupted mode opens once every Achievements cell is cleared: ${cells} / ${total}.`;
  const end = p.ending === 'seal' ? ' Last time, you sealed the Door.' : p.ending === 'wake' ? ' Last time, you let him wake.' : '';
  return `The Hollow Door is broken. Corrupted mode is open: tap Corrupted left of the Play button.${end}${p.corruptedWins ? `\nCorrupted wins: ${p.corruptedWins}.` : ''}`;
}

/** The Portal panel: big Door picture (the 768 px one once loaded), HP bar and text. Tap Close or Back. */
export function openPortal(s: RunScreen): void {
  const hp = meta().portal.hp;
  // the Hollow Door's own tune while the panel is open
  const before = wantedTrack();
  playMusic(DOOR_TRACK);
  const layer = new Container();
  layer.label = 'portalPanel';
  layer.eventMode = 'static';
  const dim = new Graphics().rect(-s.ext - 2, 0, s.W + s.ext * 2 + 4, s.H).fill({ color: 0x07030f, alpha: 0.82 });
  dim.eventMode = 'static';
  layer.addChild(dim);
  const pw = s.W - 32;
  const body = bodyText(portalText(), 17, C.text, { align: 'center', wordWrap: true, wordWrapWidth: pw - 40, lineHeight: 22 });
  body.anchor.set(0.5, 0);
  const pic = Math.min(pw - 40, s.H - 330 - body.height);
  const ph = 60 + pic + 64 + body.height + 90;
  const box = new Container();
  box.position.set(16, Math.max(s.top + 10, (s.H - ph) / 2));
  box.addChild(panel(pw, ph, 14, 0.97));
  const t = headText('THE HOLLOW DOOR', 30, { fill: 0xe2c8ff });
  t.position.set(pw / 2, 34);
  box.addChild(t);
  // picture: the small copy at once, the big one when it arrives
  const frame = new Container();
  frame.position.set(pw / 2, 60 + pic / 2);
  const small = `portal_door_${doorArt(hp)}_s`;
  const big = `portal_door_${doorArt(hp)}`;
  const put = (name: string): void => {
    if (!has(name) || frame.destroyed) return;
    for (const ch of frame.removeChildren()) ch.destroy();
    const sp = new Sprite(T(name));
    sp.anchor.set(0.5);
    sp.scale.set(pic / (sp.texture.width || 1));
    const mask = new Graphics().roundRect(-pic / 2, -pic / 2, pic, pic, 12).fill(0xffffff);
    sp.mask = mask;
    frame.addChild(new Graphics().roundRect(-pic / 2 - 4, -pic / 2 - 4, pic + 8, pic + 8, 14).fill(0x050302).stroke({ width: 2, color: PURPLE }), sp, mask);
  };
  put(small);
  void loadBackgrounds([big]).then(() => put(big));
  box.addChild(frame);
  let y = 60 + pic + 22;
  const bar = portalBar(pw - 60, 16, hp);
  bar.position.set(pw / 2, y);
  box.addChild(bar);
  const hpT = bodyText(hp > 0 ? `${n(hp)} / ${n(PORTAL.hp)} HP` : `0 / ${n(PORTAL.hp)} HP · BROKEN`, 17, 0xe2c8ff, { fontWeight: '600' });
  hpT.anchor.set(0.5, 0);
  hpT.position.set(pw / 2, y + 14);
  box.addChild(hpT);
  y += 46;
  body.position.set(pw / 2, y);
  box.addChild(body);
  const closeIt = (): void => {
    if (layer.eventMode === 'none') return;
    playMusic(before ?? 'menu');
    layer.eventMode = 'none';
    gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
  };
  const btn = new Btn('Close', 200, 50, closeIt, 'dark');
  btn.position.set(pw / 2, ph - 40);
  box.addChild(btn);
  layer.addChild(box);
  onBack(layer, closeIt);
  dim.on('pointertap', closeIt);
  s.overlay.addChild(layer);
  gsap.from(layer, { alpha: 0, duration: 0.18 });
}
