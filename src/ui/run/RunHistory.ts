// Run history (title screen): every finished run, newest first, with a short
// summary on top. Drag to scroll.

import { Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { HOUSES } from '../../game/data';
import { WAND_BY_ID, meta, type RunRecord } from '../../game/meta';
import { ACTS, enemyName } from '../../game/run';
import { T, faceTex, has } from '../assets';
import { C, bodyText, headText, numText } from '../theme';
import { Btn, RunScreen, kill, panel, relicTex } from './kit';
import { onBack } from '../back';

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
  const sub = r.won ? `${HOUSES[r.house ?? '']?.name ?? ''}`.trim() : `to ${enemyName(r.killedBy) || 'a foe'}`;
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

export function openRunHistory(s: RunScreen): void {
  const { W, H, ext, top } = s;
  const layer = new Container();
  layer.eventMode = 'static';
  layer.addChild(new Graphics().rect(-ext - 2, 0, W + ext * 2 + 4, H).fill({ color: 0x05030a, alpha: 0.985 }));
  s.overlay.addChild(layer);
  gsap.from(layer, { alpha: 0, duration: 0.2 });
  const close = (): void => {
    layer.eventMode = 'none';
    gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
  };
  onBack(layer, close);

  const m = meta();
  const runs = m.history;
  const head = headText('Run history', 40);
  head.position.set(W / 2, top + 40);
  layer.addChild(head);
  const wins = runs.filter((r) => r.won).length;
  const best = runs.reduce((b, r) => Math.max(b, r.floors), 0);
  const summary = runs.length
    ? `${runs.length} run${runs.length === 1 ? '' : 's'} · ${wins} won · best ${best} floors · ${m.coin} COIN to spend`
    : 'No finished runs yet. Your runs show up here when they end.';
  const sum = bodyText(summary, 16, C.textDim, { align: 'center', wordWrap: true, wordWrapWidth: W - 40 });
  sum.anchor.set(0.5, 0);
  sum.position.set(W / 2, top + 66);
  layer.addChild(sum);

  // scrolling list
  const listTop = sum.y + sum.height + 14;
  const listH = H - 80 - listTop;
  const view = new Container();
  view.position.set(0, listTop);
  const mask = new Graphics().rect(0, 0, W, listH).fill(0xffffff);
  view.addChild(mask);
  const list = new Container();
  list.mask = mask;
  view.addChild(list);
  layer.addChild(view);
  runs.forEach((r, i) => {
    const rw = row(r, W - 24);
    rw.position.set(12, i * ROW_H);
    list.addChild(rw);
    if (i < 8) gsap.from(rw, { alpha: 0, y: rw.y + 16, duration: 0.25, delay: i * 0.04 });
  });
  const maxScroll = Math.max(0, runs.length * ROW_H - listH);
  if (maxScroll > 0) {
    const hit = new Graphics().rect(0, 0, W, listH).fill({ color: 0xffffff, alpha: 0.001 });
    view.addChildAt(hit, 0);
    view.eventMode = 'static';
    let drag: { y: number; s: number } | null = null;
    view.on('pointerdown', (e) => (drag = { y: e.global.y, s: list.y }));
    view.on('globalpointermove', (e) => {
      if (drag) list.y = Math.max(-maxScroll, Math.min(0, drag.s + e.global.y - drag.y));
    });
    view.on('pointerup', () => (drag = null));
    view.on('pointerupoutside', () => (drag = null));
    view.on('wheel', (e) => (list.y = Math.max(-maxScroll, Math.min(0, list.y - e.deltaY))));
    // fade at the bottom edge hints that the list scrolls
    const fade = new Graphics();
    for (let i = 0; i < 12; i++) fade.rect(0, listH - 24 + i * 2, W, 2).fill({ color: 0x05030a, alpha: i / 12 });
    view.addChild(fade);
  }
  const back = new Btn('Back', 180, 48, close);
  back.position.set(W / 2, H - 44);
  layer.addChild(back);
}
