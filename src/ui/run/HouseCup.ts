// House Cup (Khen, 2026-12-11): the four houses side by side, ranked by runs
// won on this device (all origins). Gold, silver and bronze trophies for the
// top three; each column shows the wins per difficulty, the COIN its students
// earned and its fastest win. Opened from the title screen (cup button under
// History) and at the end of every run, after the milestone celebration.

import { Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { HOUSES } from '../../game/data';
import { houseCup, type HouseStanding } from '../../game/houseCup';
import { TIERS, TIER_ORDER, meta } from '../../game/meta';
import { mmss } from '../../game/milestones';
import { T as artT, has } from '../assets';
import { C, bodyText, headText, hex, numText } from '../theme';
import { Btn, type Ctx } from './kit';
import { PageScreen } from './widgets';
import { crest } from './QuizScene';
import { TIER_COLOR } from './DifficultyScene';

/** Trophy metals for 1st, 2nd and 3rd. */
export const CUP_METAL = [
  { base: 0xf0c23e, light: 0xfff0a8, dark: 0x8a6210, art: 'trophy_gold' },
  { base: 0xb8c6d4, light: 0xf4f8fc, dark: 0x5a6878, art: 'trophy_silver' },
  { base: 0xc8783f, light: 0xf8c090, dark: 0x6a3410, art: 'trophy_bronze' },
];

/**
 * A trophy cup, `h` tall, centred on (0, 0): Khen's watercolour cup
 * (src/art/ui/trophy_*.webp, tools/art/import_trophy_art.py), or a drawn one
 * if the painting is missing.
 */
export function trophy(h: number, metal = CUP_METAL[0]): Container {
  const c = new Container();
  c.eventMode = 'none';
  if (has(metal.art)) {
    const s = new Sprite(artT(metal.art));
    s.anchor.set(0.5);
    s.scale.set(h / s.texture.height);
    s.eventMode = 'none';
    c.addChild(s);
    return c;
  }
  const k = h / 100;
  const g = new Graphics();
  const ink = { width: 3 * k, color: 0x120a07 };
  // handles behind the bowl
  g.moveTo(-28 * k, -30 * k).bezierCurveTo(-52 * k, -32 * k, -50 * k, 2 * k, -20 * k, 8 * k).stroke({ width: 9 * k, color: 0x120a07, cap: 'round' });
  g.moveTo(28 * k, -30 * k).bezierCurveTo(52 * k, -32 * k, 50 * k, 2 * k, 20 * k, 8 * k).stroke({ width: 9 * k, color: 0x120a07, cap: 'round' });
  g.moveTo(-28 * k, -30 * k).bezierCurveTo(-52 * k, -32 * k, -50 * k, 2 * k, -20 * k, 8 * k).stroke({ width: 5 * k, color: metal.base, cap: 'round' });
  g.moveTo(28 * k, -30 * k).bezierCurveTo(52 * k, -32 * k, 50 * k, 2 * k, 20 * k, 8 * k).stroke({ width: 5 * k, color: metal.base, cap: 'round' });
  // bowl
  g.moveTo(-34 * k, -42 * k).lineTo(34 * k, -42 * k).bezierCurveTo(34 * k, -2 * k, 18 * k, 14 * k, 0, 16 * k).bezierCurveTo(-18 * k, 14 * k, -34 * k, -2 * k, -34 * k, -42 * k).closePath().fill(metal.base).stroke(ink);
  // rim
  g.roundRect(-38 * k, -48 * k, 76 * k, 9 * k, 4 * k).fill(metal.light).stroke(ink);
  // stem, knot and base
  g.rect(-6 * k, 15 * k, 12 * k, 16 * k).fill(metal.dark).stroke(ink);
  g.roundRect(-12 * k, 26 * k, 24 * k, 7 * k, 3 * k).fill(metal.base).stroke(ink);
  g.roundRect(-26 * k, 33 * k, 52 * k, 10 * k, 3 * k).fill(metal.base).stroke(ink);
  g.roundRect(-32 * k, 42 * k, 64 * k, 8 * k, 3 * k).fill(metal.dark).stroke(ink);
  // shine on the bowl
  g.moveTo(-22 * k, -36 * k).bezierCurveTo(-22 * k, -12 * k, -14 * k, 0, -8 * k, 4 * k).stroke({ width: 5 * k, color: metal.light, alpha: 0.8, cap: 'round' });
  // a star on the bowl
  const r = 9 * k;
  g.poly([0, -r, r * 0.3, -r * 0.3, r, 0, r * 0.3, r * 0.3, 0, r, -r * 0.3, r * 0.3, -r, 0, -r * 0.3, -r * 0.3]).fill(metal.light);
  g.position.y = -16 * k + 4 * k;
  c.addChild(g);
  c.eventMode = 'none';
  return c;
}

/** The round cup button for the title screen. */
export function cupButton(size: number, onTap: () => void): Container {
  const b = new Container();
  b.addChild(new Graphics().circle(0, 0, size / 2).fill({ color: 0x0e0a08, alpha: 0.88 }).stroke({ width: 2, color: C.gold }));
  const t = trophy(size * 0.74);
  t.y = 0;
  b.addChild(t);
  b.eventMode = 'static';
  b.cursor = 'pointer';
  b.hitArea = { contains: (x: number, y: number) => x * x + y * y < (size / 2 + 6) ** 2 };
  b.on('pointerdown', () => gsap.to(b.scale, { x: 0.92, y: 0.92, duration: 0.08 }));
  b.on('pointerup', () => gsap.to(b.scale, { x: 1, y: 1, duration: 0.2, ease: 'back.out(3)' }));
  b.on('pointerupoutside', () => gsap.to(b.scale, { x: 1, y: 1, duration: 0.2 }));
  b.on('pointertap', (e) => {
    e.stopPropagation();
    onTap();
  });
  return b;
}

const PLACE = ['1ST', '2ND', '3RD', '4TH'];
/** The column's natural height; on a tall screen it stretches up to COL_MAX. */
const COL_H = 466;
const COL_MAX = 560;

export interface CupOpts {
  /** The house of the run that just ended: its column is marked "Your house". */
  house?: string;
  /** End of a run: New run and Title screen buttons instead of a back arrow. */
  onNew?: () => void;
  onTitle?: () => void;
}

export class HouseCupScene extends PageScreen {
  private opts: CupOpts;
  constructor(ctx: Ctx, onExit: () => void, opts: CupOpts = {}) {
    super(ctx, ['bg_lesson_neutral', 'bg_title'], onExit, 0.55);
    this.opts = opts;
    this.build(true);
  }

  private build(first = false): void {
    this.clear();
    const end = !!this.opts.onNew;
    let y = end ? this.top + 36 : this.header('House Cup');
    if (end) {
      const t = headText('House Cup', 40, { fill: C.goldLight });
      t.position.set(this.W / 2, y);
      this.body.addChild(t);
      y += 26;
    }
    const sub = bodyText('Wins on this device, every origin together', 15, C.textDim);
    sub.anchor.set(0.5, 0);
    sub.position.set(this.W / 2, y + 4);
    this.body.addChild(sub);
    y += 22;
    // totals cover every difficulty; each column already lists the per-difficulty wins
    // (Khen 2026-12-11: no filter tabs)
    const rows = houseCup(meta());
    // the columns stretch to fill a tall screen and shrink as one block on a short one
    const bottom = end ? this.H - 160 : this.H - 46;
    const gap = 5;
    const colW = (this.W - 16 - gap * 3) / 4;
    const room = bottom - (y + 22) - 40;
    const colH = Math.max(COL_H, Math.min(COL_MAX, room));
    const k = Math.min(1, room / colH);
    // whatever height is left over is split above and below the columns
    y += Math.max(0, room - colH) / 2;
    const grid = new Container();
    grid.scale.set(k);
    grid.position.set((this.W - this.W * k) / 2, y + 22);
    this.body.addChild(grid);
    rows.forEach((r, i) => {
      const col = this.column(r, colW, colH);
      col.position.set(8 + i * (colW + gap), 0);
      grid.addChild(col);
      if (first) gsap.from(col, { alpha: 0, y: 30, duration: 0.45, delay: 0.1 + i * 0.09, ease: 'back.out(1.4)' });
    });
    const empty = rows.every((r) => r.wins === 0);
    const note = bodyText(
      empty ? 'No wins yet: graduate to put your house on the board!' : 'Ties go to the house whose students earned more COIN.',
      14,
      C.textDim,
      { align: 'center', wordWrap: true, wordWrapWidth: this.W - 40 },
    );
    note.anchor.set(0.5, 0);
    note.position.set(this.W / 2, y + 22 + colH * k + 12);
    this.body.addChild(note);
    if (end) {
      const nb = new Btn('New run', 260, 56, () => this.opts.onNew?.(), 'green');
      nb.position.set(this.W / 2, this.H - 124);
      const tb = new Btn('Title screen', 260, 48, () => this.opts.onTitle?.());
      tb.position.set(this.W / 2, this.H - 60);
      this.body.addChild(nb, tb);
    }
  }

  override onBackKey(): void {
    if (this.opts.onTitle) this.opts.onTitle();
    else this.onExit();
  }

  /** One house: trophy, crest, name, wins, the difficulty breakdown, COIN and fastest win. */
  private column(r: HouseStanding, w: number, h: number): Container {
    const c = new Container();
    const house = HOUSES[r.house];
    const color = hex(house.color);
    const medal = r.wins > 0 && r.place <= 3 ? CUP_METAL[r.place - 1] : undefined;
    const mine = this.opts.house === r.house;
    // the column: dark glass tinted with the house colour, a metal rim for the podium
    const g = new Graphics();
    if (medal) for (let i = r.place === 1 ? 5 : 3; i >= 1; i--) g.roundRect(-i * 1.6, -i * 1.6, w + i * 3.2, h + i * 3.2, 10 + i * 1.6).stroke({ width: 2, color: medal.base, alpha: 0.13 });
    g.roundRect(0, 0, w, h, 10).fill({ color: 0x0a0708, alpha: 0.9 });
    // the tint ends just under the house name (the layout below adds 2 pads above it)
    const tintH = 196 + ((h - COL_H) / 6.5) * 2.0;
    g.roundRect(0, 0, w, tintH, 10).fill({ color, alpha: 0.38 });
    g.rect(0, tintH - 10, w, 10).fill({ color, alpha: 0.38 });
    g.roundRect(0, 0, w, h, 10).stroke({ width: medal ? 2.5 : 1.5, color: medal ? medal.base : 0x5a4a3a });
    if (mine) g.roundRect(-4, -4, w + 8, h + 8, 13).stroke({ width: 2, color: 0x9ae07a, alpha: 0.9 });
    c.addChild(g);
    const cx = w / 2;
    // extra height on a tall screen is shared out between the sections
    const pad = (h - COL_H) / 6.5;
    // place and trophy above the crest
    const placeT = headText(PLACE[r.place - 1], 22, { fill: medal ? medal.light : 0x9a8a72 });
    placeT.position.set(cx, 18);
    c.addChild(placeT);
    let y = 34 + pad * 0.6;
    if (medal) {
      const t = trophy(r.place === 1 ? 64 : 52, medal);
      t.position.set(cx, y + 34);
      c.addChild(t);
      if (r.place === 1) gsap.to(t.scale, { x: 1.06, y: 1.06, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' });
    } else {
      const dash = bodyText('no trophy', 12, 0x7a6a58, { letterSpacing: 1 });
      dash.anchor.set(0.5);
      dash.position.set(cx, y + 34);
      c.addChild(dash);
    }
    y += 76 + pad * 0.6;
    const cr = crest(r.house, 46);
    cr.position.set(cx, y + 26);
    c.addChild(cr);
    y += 60;
    const name = headText(house.name, 19, { fill: 0xf2e6cf });
    name.position.set(cx, y + 8);
    if (name.width > w - 8) name.scale.set((w - 8) / name.width);
    c.addChild(name);
    y += 22 + pad * 0.8;
    // wins, big
    const wins = numText(r.wins, 40, medal ? medal.light : 0xf2e6cf);
    wins.anchor.set(0.5, 0);
    wins.position.set(cx, y);
    c.addChild(wins);
    y += wins.height - 4;
    const wl = bodyText(r.wins === 1 ? 'WIN' : 'WINS', 12, C.textDim, { fontWeight: '600', letterSpacing: 1.5 });
    wl.anchor.set(0.5, 0);
    wl.position.set(cx, y);
    if (wl.width > w - 8) wl.scale.set((w - 8) / wl.width);
    c.addChild(wl);
    y += 22 + pad;
    c.addChild(new Graphics().rect(8, y, w - 16, 1).fill({ color: 0xffffff, alpha: 0.18 }));
    y += 6 + pad * 0.3;
    // per difficulty
    for (const t of TIER_ORDER) {
      const l = bodyText(TIERS[t].name, 13, TIER_COLOR[t], { fontWeight: '600' });
      l.position.set(8, y);
      if (l.width > w - 34) l.scale.set((w - 34) / l.width);
      const n = numText(r.tiers[t], 15, r.tiers[t] ? 0xfff0d0 : 0x6a5a4a);
      n.anchor.set(1, 0);
      n.position.set(w - 8, y);
      c.addChild(l, n);
      y += 20 + pad * 0.15;
    }
    y += 4 + pad * 0.3;
    c.addChild(new Graphics().rect(8, y, w - 16, 1).fill({ color: 0xffffff, alpha: 0.18 }));
    y += 8 + pad;
    // COIN earned
    const ic = new Sprite(artT('hud_coin'));
    ic.anchor.set(0.5);
    ic.width = ic.height = 16;
    ic.position.set(16, y + 9);
    const coin = numText(r.coin.toLocaleString('en'), 15, C.goldLight);
    coin.anchor.set(1, 0.5);
    coin.position.set(w - 8, y + 9);
    if (coin.width > w - 34) coin.scale.set((w - 34) / coin.width);
    c.addChild(ic, coin);
    y += 22;
    const cl = bodyText('COIN earned', 11, C.textDim);
    cl.anchor.set(0.5, 0);
    cl.position.set(cx, y);
    c.addChild(cl);
    y += 20 + pad;
    // fastest win
    const best = numText(r.best ? mmss(r.best) : '--', 15, r.best ? 0xbfe4ff : 0x6a5a4a);
    best.anchor.set(0.5, 0);
    best.position.set(cx, y);
    c.addChild(best);
    y += 20;
    const bl = bodyText('fastest win', 11, C.textDim);
    bl.anchor.set(0.5, 0);
    bl.position.set(cx, y);
    c.addChild(bl);
    if (mine) {
      const tag = new Container();
      const tt = bodyText('YOUR HOUSE', 11, 0x0e1a08, { fontWeight: '700', letterSpacing: 1 });
      tt.anchor.set(0.5);
      tag.addChild(new Graphics().roundRect(-tt.width / 2 - 7, -9, tt.width + 14, 18, 9).fill(0x9ae07a), tt);
      tag.position.set(cx, h);
      c.addChild(tag);
    }
    for (const ch of c.children) ch.eventMode = 'none';
    return c;
  }
}
