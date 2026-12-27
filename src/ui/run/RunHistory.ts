// Run history (title screen): every finished run, newest first (no limit),
// with house and origin filters and a short summary on top (drag to scroll),
// and an Achievements tab: which difficulty each origin and house pairing has won.

import { Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { HOUSES, ORIGINS, ORIGIN_ORDER } from '../../game/data';
import { TIERS, TIER_ORDER, WAND_BY_ID, meta, originOpen, winKey, type Meta, type RunRecord } from '../../game/meta';
import { ACTS, enemyName } from '../../game/run';
import { filterRuns, runSummary, type RunFilter } from '../../game/history';
import { T, faceTex, has } from '../assets';
import { C, bodyText, headText, numText } from '../theme';
import { Btn, RunScreen, kill, panel, relicTex } from './kit';
import { onBack } from '../back';
import { ScrollBox, padlock, tabRow } from './widgets';
import { crest } from './QuizScene';
import { TIER_COLOR } from './DifficultyScene';
import { facePortrait } from './OriginScene';
import { milestonesPane } from './Milestones';

const ROW_H = 104;

function when(at: number): string {
  const d = new Date(at);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function row(r: RunRecord, w: number): Container {
  const c = new Container();
  c.addChild(panel(w, ROW_H - 8, 10, 0.92));
  // result stripe
  c.addChild(new Graphics().roundRect(4, 4, 5, ROW_H - 16, 2).fill(r.won ? 0x6ad06a : 0xd05a4a));
  // portrait with the house crest on its shoulder
  const face = new Sprite(faceTex(r.face));
  face.anchor.set(0.5);
  face.width = face.height = 58;
  const m = new Graphics().circle(0, 0, 27).fill(0xffffff);
  face.mask = m;
  const ring = new Graphics().circle(0, 0, 28).stroke({ width: 2.5, color: C.gold });
  const fc = new Container();
  fc.addChild(face, m, ring);
  fc.position.set(44, 40);
  c.addChild(fc);
  if (r.house && has(`crest_${r.house}`)) {
    const cr = new Sprite(T(`crest_${r.house}`));
    cr.anchor.set(0.5);
    cr.width = cr.height = 30;
    cr.position.set(66, 62);
    c.addChild(cr);
  }
  // headline
  const title = r.won ? (r.act ? 'Graduated!' : 'Year 1 complete') : `Lost in ${ACTS[r.act ?? 1]?.name ?? 'Year 1'}`;
  const t = headText(title, 23, r.won ? { fill: 0x9ae07a } : {});
  t.anchor.set(0, 0.5);
  t.position.set(88, 20);
  c.addChild(t);
  // difficulty tag at the top right
  const tier = TIERS[r.tier ?? 'normal'];
  const tag = bodyText(tier.name.toUpperCase(), 13, TIER_COLOR[tier.id], { fontWeight: '600', letterSpacing: 2 });
  tag.anchor.set(1, 0.5);
  tag.position.set(w - 12, 20);
  c.addChild(tag);
  const who = [ORIGINS[r.origin ?? '']?.name, HOUSES[r.house ?? '']?.name].filter(Boolean).join(' ');
  const sub = r.won ? who : `to ${enemyName(r.killedBy) || 'a foe'}`;
  const st = bodyText(`${sub}${sub ? ' · ' : ''}${when(r.at)}`, 14, C.textDim);
  st.position.set(88, 32);
  c.addChild(st);
  // stats line
  const wand = WAND_BY_ID[r.wand ?? '']?.name.replace(' Wand', '') ?? 'Willow';
  const stats = bodyText(`${r.floors} floors · ${r.fights} fights · ${r.recipes} new recipes · ${wand} wand`, 14, C.text);
  stats.position.set(88, 52);
  c.addChild(stats);
  // relics and COIN
  r.relics.slice(0, 7).forEach((id, i) => {
    const s = new Sprite(relicTex(id));
    s.anchor.set(0.5);
    s.width = s.height = 22;
    s.position.set(100 + i * 24, 82);
    c.addChild(s);
  });
  const coin = numText(`+${r.coin} COIN`, 17, C.goldLight);
  coin.anchor.set(1, 0.5);
  coin.position.set(w - 12, 82);
  c.addChild(coin);
  return c;
}

/**
 * The History page (Runs, Achievements, Milestones) over screen `s`. `bottom`
 * is where its content ends (above the title's nav bar); returns its close.
 */
export function openRunHistory(s: RunScreen, onClose?: () => void, tab = 0, bottom = s.H): () => void {
  const { W, ext, top } = s;
  const H = bottom;
  const layer = new Container();
  layer.eventMode = 'static';
  layer.addChild(new Graphics().rect(-ext - 2, 0, W + ext * 2 + 4, s.H + s.foot).fill({ color: 0x05030a, alpha: 0.985 }));
  s.overlay.addChild(layer);
  gsap.from(layer, { alpha: 0, duration: 0.2 });
  const close = (): void => {
    layer.eventMode = 'none';
    gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
    onClose?.();
  };
  onBack(layer, close);

  const m = meta();
  const head = headText('Run history', 40);
  head.position.set(W / 2, top + 40);
  layer.addChild(head);
  const runsPane = new Container();
  const achPane = new Container();
  const milePane = new Container();
  layer.addChild(runsPane, achPane, milePane);
  const paneTop = top + 124;
  let built = false;
  let builtMiles = false;
  const show = (i: number): void => {
    runsPane.visible = i === 0;
    achPane.visible = i === 1;
    milePane.visible = i === 2;
    if (i === 1 && !built) {
      built = true;
      achievements(achPane, m, W, paneTop, H - 80 - paneTop);
    }
    if (i === 2 && !builtMiles) {
      builtMiles = true;
      milestonesPane(milePane, W, paneTop, H - 80 - paneTop, (coin) => s.toast(`+${coin} COIN`), {
        x: W - 12 - 50,
        y: H - 44,
      });
    }
    tabs.removeChildren().forEach((ch) => ch.destroy({ children: true }));
    tabs.addChild(tabRow(['Runs', 'Achievements', 'Milestones'], i, W - 48, show));
  };
  const tabs = new Container();
  tabs.position.set(24, top + 70);
  layer.addChild(tabs);
  runList(runsPane, m, W, paneTop, H - 80 - paneTop);
  show(tab);

  // 150 wide so the Milestones tab's Claim all fits beside it on a phone
  const back = new Btn('Back', 150, 48, close);
  back.position.set(W / 2, H - 44);
  layer.addChild(back);
  return close;
}

const CHIP_H = 40;

/**
 * One row of filter chips: "All" then one picture chip per choice. A choice
 * with no runs is dimmed but can still be picked.
 */
function chipRow(ids: string[], pick: string | null, w: number, art: (id: string, r: number) => Container, count: (id: string) => number, onPick: (id: string | null) => void): Container {
  const row = new Container();
  const n = ids.length + 1;
  const gap = 4;
  const cw = (w - gap * (n - 1)) / n;
  const r = Math.min(15, cw / 2 - 3);
  [null, ...ids].forEach((id, i) => {
    const c = new Container();
    const on = id === pick;
    c.addChild(
      new Graphics()
        .roundRect(0, 0, cw, CHIP_H, 10)
        .fill({ color: on ? 0x5a3e14 : 0x171009, alpha: 0.95 })
        .stroke({ width: on ? 2.5 : 1.5, color: on ? C.gold : 0x4a3a2a }),
    );
    if (id === null) {
      const l = headText('All', 18, on ? {} : { fill: 0x9a8a72 });
      l.position.set(cw / 2, CHIP_H / 2);
      if (l.width > cw - 6) l.scale.set((cw - 6) / l.width);
      c.addChild(l);
    } else {
      const a = art(id, r);
      a.position.set(cw / 2, CHIP_H / 2);
      a.alpha = on ? 1 : count(id) ? 0.8 : 0.3;
      c.addChild(a);
    }
    for (const ch of c.children) ch.eventMode = 'none';
    c.position.set(i * (cw + gap), 0);
    c.eventMode = 'static';
    c.cursor = 'pointer';
    c.hitArea = { contains: (x: number, y: number) => x >= 0 && x <= cw && y >= 0 && y <= CHIP_H };
    c.on('pointertap', (e) => {
      e.stopPropagation();
      if (!on) onPick(id);
    });
    row.addChild(c);
  });
  return row;
}

/** The Runs tab: house and origin filters, a summary line and the scrolling list. */
function runList(layer: Container, m: Meta, W: number, y0: number, height: number): void {
  const all = m.history;
  const f: RunFilter = { house: null, origin: null };
  const houses = Object.keys(HOUSES);
  const filters = new Container();
  filters.position.set(12, y0);
  layer.addChild(filters);
  const body = new Container();
  layer.addChild(body);
  // the picture on an origin chip: its first portrait
  const originArt = (id: string, r: number): Container => facePortrait(ORIGINS[id].faces[0], r - 1, 1.5);
  const houseArt = (id: string, r: number): Container => crest(id, r * 1.5);

  const draw = (): void => {
    for (const ch of filters.removeChildren()) ch.destroy({ children: true });
    for (const ch of body.removeChildren()) ch.destroy({ children: true });
    // nothing to sort through until there are runs
    let y = y0;
    if (all.length) {
      // counts within the other filter, so a dimmed chip means "no runs with this pair"
      const hRow = chipRow(houses, f.house, W - 24, houseArt, (h) => all.filter((r) => r.house === h && (!f.origin || r.origin === f.origin)).length, (h) => {
        f.house = h;
        draw();
      });
      const oRow = chipRow(ORIGIN_ORDER, f.origin, W - 24, originArt, (o) => all.filter((r) => r.origin === o && (!f.house || r.house === f.house)).length, (o) => {
        f.origin = o;
        draw();
      });
      oRow.y = CHIP_H + 6;
      filters.addChild(hRow, oRow);
      y += CHIP_H * 2 + 14;
    }
    const runs = filterRuns(all, f);
    const sum = bodyText(runSummary(runs, all.length, f, m.coin), 16, C.textDim, { align: 'center', wordWrap: true, wordWrapWidth: W - 40 });
    sum.anchor.set(0.5, 0);
    sum.position.set(W / 2, y);
    body.addChild(sum);

    // the list: rows are only built as they scroll near view, so any number of runs opens fast
    const listTop = sum.y + sum.height + 12;
    const box = new ScrollBox(W, y0 + height - listTop);
    box.position.set(0, listTop);
    body.addChild(box);
    runs.forEach((r, i) => {
      if (i < 6) {
        const rw = row(r, W - 24);
        rw.position.set(12, i * ROW_H);
        box.inner.addChild(rw);
        gsap.from(rw, { alpha: 0, y: rw.y + 16, duration: 0.25, delay: i * 0.04 });
      } else box.addLazy(12, i * ROW_H, ROW_H, () => row(r, W - 24));
    });
    box.setContentHeight(runs.length * ROW_H);
  };
  draw();
}

/**
 * The Achievements tab: for each origin, its four houses, with a tick for
 * every difficulty a run with that pairing has won.
 */
function achievements(layer: Container, m: Meta, W: number, y0: number, height: number): void {
  const houses = Object.keys(HOUSES);
  const total = ORIGIN_ORDER.length * houses.length * TIER_ORDER.length;
  let got = 0;
  for (const o of ORIGIN_ORDER) for (const h of houses) got += (m.wins[winKey(o, h)] ?? []).length;
  const best = [...TIER_ORDER].reverse().find((t) => m.cleared[t]);
  const sum = bodyText(
    `${got} of ${total} won${best ? ` · hardest win: ${TIERS[best].name}` : ''}\nWin a run to tick its origin, house and difficulty.\nEach pairing unlocks its next difficulty on its own.`,
    16,
    C.textDim,
    { align: 'center', wordWrap: true, wordWrapWidth: W - 40, lineHeight: 20 },
  );
  sum.anchor.set(0.5, 0);
  sum.position.set(W / 2, y0);
  layer.addChild(sum);

  const gap = 6;
  const tw = (W - 24 - gap * (houses.length - 1)) / houses.length;
  const headH = 40;
  // 8 origins x 4 houses: a fixed tile size in a list you drag to scroll
  const boxTop = sum.y + sum.height + 12;
  const box = new ScrollBox(W, y0 + height - boxTop);
  box.position.set(0, boxTop);
  layer.addChild(box);
  const inner = box.inner;
  let y = 0;
  const th = 136;
  const k = Math.min(1, th / 160);
  ORIGIN_ORDER.forEach((oid, oi) => {
    const o = ORIGINS[oid];
    // a locked origin still shows, dimmed, with a padlock by its name
    const open = originOpen(oid, m);
    const dim = open ? 1 : 0.45;
    // origin heading with its first portrait
    const pic = facePortrait(o.faces[0], 15, 2);
    pic.position.set(28, y + headH / 2);
    pic.alpha = dim;
    inner.addChild(pic);
    const name = headText(o.name, 28);
    name.anchor.set(0, 0.5);
    name.position.set(52, y + headH / 2 + 1);
    name.alpha = dim;
    inner.addChild(name);
    let lineX = name.x + name.width + 12;
    if (!open) {
      const lock = padlock(0.85);
      lock.position.set(lineX + 6, y + headH / 2);
      inner.addChild(lock);
      lineX += 24;
    }
    const line = new Graphics().rect(lineX, y + headH / 2, W - 12 - lineX, 1.5).fill({ color: C.gold, alpha: 0.4 * dim });
    inner.addChild(line);
    y += headH;
    houses.forEach((hid, hi) => {
      const won = m.wins[winKey(oid, hid)] ?? [];
      const c = new Container();
      c.position.set(12 + hi * (tw + gap), y);
      c.addChild(panel(tw, th, 10, 0.92));
      if (won.length) c.addChild(new Graphics().roundRect(1, 1, tw - 2, th - 2, 10).stroke({ width: 2, color: C.gold, alpha: 0.9 }));
      const cr = crest(hid, 34 * k);
      cr.position.set(tw / 2, 28 * k);
      if (!won.length) cr.alpha = 0.55;
      c.addChild(cr);
      const hn = bodyText(HOUSES[hid].name, 14 * k, won.length ? C.goldLight : C.textDim, { fontWeight: '600' });
      hn.anchor.set(0.5, 0);
      hn.position.set(tw / 2, 54 * k);
      if (hn.width > tw - 8) hn.scale.set((tw - 8) / hn.width);
      c.addChild(hn);
      // one line per difficulty: a tick and the name, lit when won
      const lh = (th - 76 * k - 16) / TIER_ORDER.length;
      TIER_ORDER.forEach((t, ti) => {
        const has = won.includes(t);
        const ly = 76 * k + ti * lh + lh / 2;
        const dot = new Graphics();
        if (has) dot.circle(0, 0, 6.5).fill(TIER_COLOR[t]).moveTo(-3, 0).lineTo(-1, 2.6).lineTo(3.2, -2.6).stroke({ width: 1.8, color: 0x120a07 });
        else dot.circle(0, 0, 5.5).stroke({ width: 1.5, color: 0x5a5048 });
        dot.position.set(16, ly);
        c.addChild(dot);
        const tn = bodyText(TIERS[t].name, 13 * Math.max(0.85, k), has ? TIER_COLOR[t] : 0x6a5e52, { fontWeight: '600' });
        tn.anchor.set(0, 0.5);
        tn.position.set(26, ly);
        if (tn.width > tw - 38) tn.scale.set((tw - 38) / tn.width);
        c.addChild(tn);
      });
      inner.addChild(c);
      c.alpha = dim;
      gsap.from(c, { alpha: 0, y: c.y + 12, duration: 0.25, delay: Math.min(0.5, 0.03 * (oi * houses.length + hi)) });
    });
    y += th + 10;
  });
  box.setContentHeight(y);
}
