// The bottom nav bar (Store, Library, Home, Bestiary, History), shared by the
// title screen and the Store, Library and Bestiary pages so it looks the same
// everywhere. The current page's tab glows; it never grows over the line above.

import { Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { C, headText } from '../theme';
import { vGrad } from './kit';
import { T, has } from '../assets';
import { hslice, slice } from '../uiArt';
import { sfx } from '../../audio/audio';
import { unclaimed } from '../../game/milestones';

/** Height of the nav bar. Pages that show it lay out in H - NAV. */
export const NAV = 88;

/** Khen's painted nav frame and tab boxes (tools/art/import_menu_frame.py), else the drawn bar. */
const painted = (): boolean => has('nav_frame') && has('nav_tab_on') && has('nav_tab_off');
/** Inner edge of the painted frame's side border (units), where the tabs may start. */
const FRAME_SIDE = 22;

export type NavKey = 'store' | 'library' | 'home' | 'bestiary' | 'history';
export type NavGo = Record<NavKey, () => void>;

/** Decorative pieces never take taps (a static screen hit-tests every child). */
function deco<T extends Container>(x: T): T {
  x.eventMode = 'none';
  return x;
}

const ICON_LINE = { width: 3.5, color: C.goldLight, cap: 'round', join: 'round' } as const;
const ICON_EDGE = { width: 7, color: 0x120a07, cap: 'round', join: 'round' } as const;

/**
 * The nav bar, its top edge at y = 0, `W` wide plus `ext` either side (the
 * phone's spare width). Tapping the current tab does nothing. History shows
 * the count of milestone tiers waiting to be claimed.
 */
export function navBar(W: number, ext: number, active: NavKey, go: NavGo): Container {
  const row = new Container();
  row.label = 'navBar';
  const x0 = -ext - 2;
  const w = W + ext * 2 + 4;
  const bg = deco(new Graphics());
  bg.rect(x0, 0, w, NAV + 60).fill({ fill: vGrad([[0, '#20160f'], [1, '#0a0705']]) });
  bg.rect(x0, -10, w, 10).fill({ fill: vGrad([[0, '#00000000'], [1, '#00000099']]) });
  const art = painted();
  if (!art) {
    bg.rect(x0, 0, w, 3).fill(C.goldDark);
    bg.rect(x0, 0, w, 1).fill(C.gold);
  }
  row.addChild(bg);
  if (art) {
    // the carved frame spans the play width; its corner scrolls sit on the screen's edges
    const frame = deco(hslice('nav_frame', W + 4, NAV + 2)!);
    frame.position.set(-2, -1);
    row.addChild(frame);
  }
  const claim = unclaimed();
  const tabs: { key: NavKey; label: string; icon: Container; badge?: number }[] = [
    { key: 'store', label: 'Store', icon: artOr('nav_store', 46, () => hudIcon('hud_coin', 34)) },
    { key: 'library', label: 'Library', icon: artOr('nav_library', 46, () => hudIcon('hud_book', 36)) },
    { key: 'home', label: 'Home', icon: artOr('nav_home', 46, () => homeIcon(30)) },
    { key: 'bestiary', label: 'Bestiary', icon: artOr('nav_bestiary', 46, () => clawIcon(30)) },
    { key: 'history', label: 'History', icon: artOr('nav_history', 46, () => hudIcon('hud_map', 34)), badge: claim },
  ];
  const side = art ? FRAME_SIDE : 0;
  const tw = (W - side * 2) / tabs.length;
  tabs.forEach((t, i) => {
    const on = t.key === active;
    const tab = art
      ? paintedTab(t.label, t.icon, tw - 4, NAV - 24, on, on ? undefined : go[t.key])
      : navTab(t.label, t.icon, tw - 6, NAV - 12, on, on ? undefined : go[t.key]);
    tab.label = t.key;
    const cx = side + tw * (i + 0.5);
    tab.position.set(cx, NAV / 2);
    row.addChild(tab);
    if (t.badge) {
      const dot = countBadge(t.badge);
      dot.position.set(cx + 22, art ? 16 : 14);
      row.addChild(dot);
      gsap.to(dot.scale, { x: 1.15, y: 1.15, duration: 0.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    }
  });
  return row;
}

/**
 * One tab on Khen's painted bar: a square bronze box with the icon and its
 * one-word label inside. The current page's box is the polished gold one with
 * a breathing light strip behind its label; same size as the others.
 */
function paintedTab(label: string, icon: Container, w: number, h: number, active: boolean, onTap?: () => void): Container {
  const c = new Container();
  const name = active ? 'nav_tab_on' : 'nav_tab_off';
  const box = deco(slice(name, w, h, 13 / 56)!);
  box.position.set(-w / 2, -h / 2);
  c.addChild(box);
  if (active) {
    const glow = deco(new Sprite(T('menu_glow')));
    glow.anchor.set(0.5);
    glow.width = w * 1.25;
    glow.height = 20;
    glow.y = h / 2 - 11;
    glow.blendMode = 'add';
    glow.alpha = 0.55;
    const halo = deco(new Graphics());
    for (let i = 0; i < 6; i++) halo.circle(0, -7, 6 + i * 3).fill({ color: 0xffc860, alpha: 0.05 });
    c.addChild(halo, glow);
    gsap.to(glow, { alpha: 0.85, duration: 1.3, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    gsap.to(halo, { alpha: 0.5, duration: 1.3, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }
  icon.scale.set(38 / 46);
  icon.y = -7;
  c.addChild(deco(icon));
  const t = deco(headText(label, 12, active ? {} : { fill: 0xcdb88e }));
  t.y = h / 2 - 11;
  if (t.width > w - 10) t.scale.set((w - 10) / t.width);
  c.addChild(t);
  return tappable(c, w, h, onTap);
}

/** One tab of the bottom nav: icon over a one-word label. The current page's tab glows; it keeps the same size, so it never covers the line above. */
function navTab(label: string, icon: Container, w: number, h: number, active: boolean, onTap?: () => void): Container {
  const c = new Container();
  const slot = deco(new Graphics());
  slot.roundRect(-w / 2, -h / 2, w, h, 10)
    .fill({ fill: vGrad(active ? [[0, '#4a3218'], [1, '#1e140b']] : [[0, '#2e2118'], [1, '#160f0b']]) })
    .stroke({ width: active ? 2 : 1.5, color: active ? C.gold : 0x5a3e22 });
  c.addChild(slot);
  if (active) {
    // soft gold glow on the rim and behind the icon, breathing; it stays inside the bar
    const glow = deco(new Graphics());
    for (let i = 1; i <= 4; i++) glow.roundRect(-w / 2 - i, -h / 2 - i, w + i * 2, h + i * 2, 10 + i).stroke({ width: 1.5, color: 0xffc860, alpha: 0.3 - i * 0.06 });
    const halo = deco(new Graphics());
    for (let i = 0; i < 8; i++) halo.circle(0, -8, 8 + i * 3.2).fill({ color: 0xffc860, alpha: 0.05 });
    c.addChild(glow, halo);
    gsap.to([glow, halo], { alpha: 0.4, duration: 1.3, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }
  icon.y = -9;
  c.addChild(deco(icon));
  const t = deco(headText(label, 15, active ? {} : { fill: 0xd8c49a }));
  t.y = h / 2 - 12;
  if (t.width > w - 6) t.scale.set((w - 6) / t.width);
  c.addChild(t);
  return tappable(c, w, h, onTap);
}

/** The tab takes taps over its box (plus a little slack) and gives a small press bounce. */
function tappable(c: Container, w: number, h: number, onTap?: () => void): Container {
  c.eventMode = 'static';
  c.hitArea = { contains: (x: number, y: number) => Math.abs(x) <= w / 2 + 3 && Math.abs(y) <= h / 2 + 6 };
  if (!onTap) return c;
  c.cursor = 'pointer';
  c.on('pointerdown', () => gsap.to(c.scale, { x: 0.94, y: 0.94, duration: 0.08 }));
  c.on('pointerup', () => gsap.to(c.scale, { x: 1, y: 1, duration: 0.2, ease: 'back.out(3)' }));
  c.on('pointerupoutside', () => gsap.to(c.scale, { x: 1, y: 1, duration: 0.2 }));
  c.on('pointertap', (e) => {
    e.stopPropagation();
    sfx('tap');
    onTap();
  });
  return c;
}

/** The painted icon `name` (src/art/ui/<name>.webp, see design/title-menu-art-prompts.md) once it exists, else the drawn placeholder. */
export function artOr(name: string, size: number, placeholder: () => Container): Container {
  return has(name) ? hudIcon(name, size) : placeholder();
}

/** A painted HUD icon (src/art/ui/hud_*) at the given size. */
export function hudIcon(name: string, size: number): Container {
  const s = new Sprite(T(name));
  s.anchor.set(0.5);
  s.width = s.height = size;
  const c = new Container();
  c.addChild(s);
  return c;
}

/** Drawn placeholder: a glowing four-point star (Home). */
function homeIcon(size: number): Container {
  const c = new Container();
  const glow = new Graphics();
  for (let i = 0; i < 6; i++) glow.circle(0, 0, size * 0.3 + i * 3).fill({ color: 0xffd070, alpha: 0.07 });
  const s = new Graphics().star(0, 0, 4, size * 0.55, size * 0.2).fill(0xffe9a8).stroke({ width: 2.5, color: 0x3a2008 });
  c.addChild(glow, s);
  return c;
}

/** Drawn placeholder: three claw slashes (Bestiary). */
function clawIcon(size: number): Container {
  const g = new Graphics();
  const k = size / 30;
  for (const st of [{ ...ICON_EDGE, width: 8 }, { ...ICON_LINE, width: 4.5 }]) {
    for (const dx of [-8, 0, 8]) g.moveTo((dx - 5) * k, -12 * k).quadraticCurveTo((dx + 3) * k, -2 * k, (dx + 2) * k, 13 * k).stroke(st);
  }
  return g;
}

/** Small red count on a button's corner (milestone tiers waiting). Not tappable: taps go to the button. */
function countBadge(n: number): Container {
  const c = new Container();
  c.eventMode = 'none';
  const t = headText(String(n), 15);
  t.anchor.set(0.5);
  t.y = 1;
  const w = Math.max(24, t.width + 12);
  c.addChild(new Graphics().roundRect(-w / 2, -12, w, 24, 12).fill(0xc0282a).stroke({ width: 2.5, color: 0x120806 }));
  c.addChild(t);
  return c;
}
