// New run, last step before the map: the difficulty. Easy is open from the
// start; winning a run on a tier opens the next one for that origin and house
// only (meta.wins), so each of the 32 pairings climbs on its own.

import { Container, Graphics } from 'pixi.js';
import gsap from 'gsap';
import { CONFIG, HOUSES, ORIGINS } from '../../game/data';
import { TIERS, TIER_ORDER, meta, tierUnlocked, topTier, winKey, type Tier } from '../../game/meta';
import { chooseTier, originOf, type RunState } from '../../game/run';
import { C, bodyText, headText } from '../theme';
import { paintedPanel } from '../uiArt';
import { Btn, RunScreen, SCREEN_BG, bgTexture, kill, panel, titleRibbon, type Ctx } from './kit';

/** Tier colours: the name and the stripe on its row. */
export const TIER_COLOR: Record<Tier, number> = { easy: 0x8ad07a, normal: 0xf0c46a, hard: 0xf08a4a, nightmare: 0xd05aa0 };

/** "-20%" / "+25%" from a multiplier (Normal shows "base"). */
function pct(k: number): string {
  const p = Math.round((k - 1) * 100);
  return p === 0 ? 'base' : `${p > 0 ? '+' : ''}${p}%`;
}

/** A small padlock, centred on (0, 0). */
export function padlock(size = 1, color = 0xc8b890): Graphics {
  const g = new Graphics()
    .roundRect(-6, -9, 12, 12, 6)
    .stroke({ width: 2.4, color })
    .roundRect(-8, -3, 16, 12, 2)
    .fill(color)
    .stroke({ width: 1.5, color: 0x1a120a })
    .circle(0, 3, 1.8)
    .fill(0x1a120a);
  g.scale.set(size);
  return g;
}

/** 1 to 4 crossed-sword pips for a tier, centred on (0, 0). */
export function tierPips(t: Tier, size: number, lit = true): Container {
  const c = new Container();
  const n = TIER_ORDER.indexOf(t) + 1;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * size * 0.8;
    c.addChild(
      new Graphics()
        .star(x, 0, 5, size * 0.46, size * 0.2)
        .fill(lit ? TIER_COLOR[t] : 0x4a4038)
        .stroke({ width: 1.5, color: 0x120a07 }),
    );
  }
  return c;
}

export class DifficultyScene extends RunScreen {
  private run: RunState;
  private pick: Tier;
  private rows: { t: Tier; c: Container; draw: (on: boolean) => void }[] = [];

  constructor(ctx: Ctx, run: RunState, onDone: () => void) {
    super(ctx);
    this.run = run;
    this.paintBg(bgTexture(SCREEN_BG.quiz), 0.5, 'top');
    this.vignette(220, 260);
    const m = meta();
    const origin = originOf(run);
    const house = run.house;
    this.pick = topTier(origin, house, m);
    const won = origin && house ? m.wins[winKey(origin, house)] ?? [] : [];
    const combo = [origin && ORIGINS[origin]?.name, house && HOUSES[house]?.name].filter(Boolean).join(' ');
    const { W, H } = this;

    const t = headText('Choose difficulty', 34);
    const y = this.top + 36;
    const rib = titleRibbon(t, W - 60, 54);
    if (rib) {
      rib.position.x += W / 2;
      rib.position.y += y;
      this.content.addChild(rib);
    }
    t.position.set(W / 2, y);
    this.content.addChild(t);
    const sub = bodyText(
      `Harder years pay more COIN. Win a run on a difficulty to open the next one${combo ? ` for ${combo}` : ''}.`,
      16, C.textDim, {
      align: 'center',
      wordWrap: true,
      wordWrapWidth: W - 60,
    });
    sub.anchor.set(0.5, 0);
    sub.position.set(W / 2, y + 36);
    this.content.addChild(sub);

    const btnY = H - 50;
    const listTop = sub.y + sub.height + 16;
    const gap = 10;
    const rowH = Math.min(128, (btnY - 44 - listTop - gap * 3) / 4);
    const rw = W - 32;
    TIER_ORDER.forEach((tier, i) => {
      const def = TIERS[tier];
      const open = tierUnlocked(tier, origin, house, m);
      const c = new Container();
      c.position.set(16, listTop + i * (rowH + gap));
      const back = new Container();
      c.addChild(back);
      const draw = (on: boolean): void => {
        for (const ch of back.removeChildren()) kill(ch as Container);
        const art = paintedPanel(rw, rowH, on ? 'highlight' : 'dark', 22);
        back.addChild(art ?? panel(rw, rowH, 10, 0.92));
        // the picked tier gets a bright gold edge and a tick
        if (on) {
          back.addChild(new Graphics().roundRect(-2, -2, rw + 4, rowH + 4, 14).stroke({ width: 3, color: 0xffe08a, alpha: 0.95 }));
          back.addChild(new Graphics().circle(rw - 4, 4, 13).fill(0x3a8a3a).stroke({ width: 2, color: 0xffe08a }).moveTo(rw - 10, 4).lineTo(rw - 6, 9).lineTo(rw + 2, -1).stroke({ width: 3, color: 0xffffff }));
        }
        back.addChild(new Graphics().roundRect(10, 12, 5, rowH - 24, 2).fill(open ? TIER_COLOR[tier] : 0x4a4038));
      };
      draw(tier === this.pick);
      const s = Math.min(1, rowH / 100);
      const name = headText(def.name, 32 * s, open ? { fill: TIER_COLOR[tier] } : { fill: 0x7a6e62 });
      name.anchor.set(0, 0.5);
      name.position.set(28, rowH * 0.3);
      c.addChild(name);
      const pips = tierPips(tier, 22 * s, open);
      pips.position.set(rw - 22 - (TIER_ORDER.indexOf(tier) * 22 * s * 0.8) / 2 - 11 * s, rowH * 0.3);
      c.addChild(pips);
      if (open) {
        const blurb = bodyText(def.blurb, 16 * Math.max(0.9, s), C.text);
        blurb.position.set(28, rowH * 0.3 + 16 * s);
        if (blurb.width > rw - 44) blurb.scale.set((rw - 44) / blurb.width);
        c.addChild(blurb);
        const stats = bodyText(`Enemy HP ${pct(def.hp)} · damage ${tier === 'nightmare' && CONFIG.nightmare_hard_dmg_from !== undefined ? `${pct(TIERS.hard.dmg)}-` : ''}${pct(def.dmg)} · COIN ×${def.coin}`, 14 * Math.max(0.9, s), C.goldLight, { fontWeight: '600' });
        stats.position.set(28, rowH - 12 - stats.height);
        if (stats.width > rw - 44) stats.scale.set((rw - 44) / stats.width);
        c.addChild(stats);
        if (won.includes(tier)) {
          const tag = bodyText('WON', 12, 0x9ae07a, { fontWeight: '600', letterSpacing: 2 });
          tag.anchor.set(1, 0.5);
          tag.position.set(rw - 16, rowH - 18);
          c.addChild(tag);
        }
      } else {
        const lock = padlock(1.3);
        lock.position.set(rw - 30, rowH * 0.66);
        c.addChild(lock);
        const prev = TIERS[TIER_ORDER[i - 1]].name;
        const why = bodyText(`Win a run on ${prev}${combo ? ` as ${combo}` : ''} to unlock`, 16 * Math.max(0.9, s), 0x9a8a72, { fontStyle: 'italic' });
        why.position.set(28, rowH * 0.3 + 18 * s);
        if (why.width > rw - 72) why.scale.set((rw - 72) / why.width);
        c.addChild(why);
      }
      c.eventMode = 'static';
      c.cursor = open ? 'pointer' : 'default';
      c.on('pointertap', () => {
        if (!open) {
          this.toast('Locked', 0xc8b890);
          return;
        }
        if (this.pick === tier) return;
        this.pick = tier;
        for (const r of this.rows) r.draw(r.t === tier);
        gsap.fromTo(c.scale, { x: 0.97, y: 0.97 }, { x: 1, y: 1, duration: 0.25, ease: 'back.out(3)' });
      });
      this.rows.push({ t: tier, c, draw });
      this.content.addChild(c);
      gsap.from(c, { alpha: 0, x: c.x + 30, duration: 0.3, delay: 0.05 * i });
    });

    const go = new Btn('Begin Year 1', 260, 56, () => {
      if (chooseTier(this.run, this.pick)) onDone();
    }, 'green');
    go.position.set(W / 2, btnY);
    this.content.addChild(go);
  }
}
