// Streak + month calendar shared by the Draft panel (title screen) and the
// Duel start page (Khen 2026-12-19): "Streak: X days" beside the Burn flame,
// the month name, then a dot per day (gold = a win that day, date inside).

import { Container, Graphics, Sprite } from 'pixi.js';
import { C, bodyText, headText } from '../theme';
import { T, has, iconFor } from '../assets';
import type { monthGrid } from '../../game/daily';

export type Month = ReturnType<typeof monthGrid>;

/** The game's Burn flame with a number on it (the streak), no box. */
export function streakFlame(streak: number, size = 34): Container {
  const f = new Container();
  // the flame cut out of the Burn tile (tools/art/cut_burn_flame.py)
  const fl = new Sprite(has('fx_flame') ? T('fx_flame') : iconFor('burn'));
  fl.anchor.set(0.5);
  fl.width = fl.height = size;
  const t = headText(String(streak), size * 0.44, { fill: 0xffffff, stroke: { color: 0x2a1a0e, width: 3 } });
  t.position.set(size * 0.09, size * 0.2);
  f.addChild(fl, t);
  return f;
}

/**
 * The streak line and the month's calendar, centred in width `w` from y 0.
 * Returns the view and its height.
 */
export function streakCalendar(w: number, streak: number, month: Month): { view: Container; h: number } {
  const c = new Container();
  const cell = Math.min(40, (w - 40) / 7);
  const rows = Math.ceil((month.lead + month.days.length) / 7);
  // the streak on its flame, then the words
  const sk = headText(`Streak: ${streak} day${streak === 1 ? '' : 's'}`, 26, { fill: streak ? 0xffc050 : C.goldLight });
  const fl = streakFlame(streak, 40);
  const gap = 8;
  const lw = fl.width + gap + sk.width;
  fl.position.set(w / 2 - lw / 2 + fl.width / 2, 16);
  sk.position.set(w / 2 - lw / 2 + fl.width + gap + sk.width / 2, 18);
  const mn = bodyText(month.name.toUpperCase(), 15, C.textDim, { fontWeight: '700', letterSpacing: 2 });
  mn.anchor.set(0.5);
  mn.position.set(w / 2, 52);
  c.addChild(fl, sk, mn);
  const gridTop = 94;
  const x0 = (w - cell * 7) / 2 + cell / 2;
  'MTWTFSS'.split('').forEach((d, i) => {
    const t = bodyText(d, 12, 0x8a7a68, { fontWeight: '700' });
    t.anchor.set(0.5);
    t.position.set(x0 + i * cell, gridTop - 18);
    c.addChild(t);
  });
  const dots = new Graphics();
  const nums: Container[] = [];
  const r = cell * 0.3;
  month.days.forEach((d, i) => {
    const k = month.lead + i;
    const x = x0 + (k % 7) * cell;
    const y = gridTop + Math.floor(k / 7) * cell + cell / 2 - 4;
    // a win is a gold dot; a loss or a missed day stays an empty black one
    if (d.won) dots.circle(x, y, r).fill(0xffc94a).stroke({ width: 2, color: 0x8a5a10 });
    else dots.circle(x, y, r).fill(0x0b0806).stroke({ width: 1.5, color: 0x4a3a2a });
    if (d.today) dots.circle(x, y, r + 5).stroke({ width: 2, color: 0xfff0c0, alpha: 0.9 });
    // the date, small, inside its dot (dark on gold, dim on black)
    const n = bodyText(String(d.day), Math.round(r * 0.95), d.won ? 0x3a2408 : 0x9a8a78, { fontWeight: '700' });
    n.anchor.set(0.5);
    n.position.set(x, y + 0.5);
    nums.push(n);
  });
  c.addChild(dots, ...nums);
  return { view: c, h: gridTop + rows * cell };
}
