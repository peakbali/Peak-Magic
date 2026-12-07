// New run, step one: where your student comes from (origin) and which
// portrait they wear. The wand carousel comes next.

import { Container, Graphics, Rectangle, Sprite, Text, type FederatedPointerEvent } from 'pixi.js';
import gsap from 'gsap';
import { ORIGINS, ORIGIN_ORDER, RELIC_BY_ID } from '../../game/data';
import { faceTex, has as artHas } from '../assets';
import { richBody } from '../richText';
import { C, FONT_STORY, bodyText, headText } from '../theme';
import { paintedPanel } from '../uiArt';
import { Btn, SCREEN_BG, kill, panel, relicTex, type Ctx } from './kit';
import { PageScreen, tabRow } from './widgets';
import { sfx } from '../../audio/audio';

/** A round portrait with a gold ring, centred on (0, 0). */
export function facePortrait(face: string, r: number, ring = 3): Container {
  const c = new Container();
  const glow = new Graphics();
  for (let k = 0; k < 10; k++) glow.circle(0, 0, r + 4 + k * 3).fill({ color: 0xffd880, alpha: 0.03 });
  const m = new Graphics().circle(0, 0, r).fill(0xffffff);
  let s: Container;
  if (artHas(`player_${face}`)) {
    const sp = new Sprite(faceTex(face));
    sp.anchor.set(0.5);
    sp.width = sp.height = r * 2 + 2;
    s = sp;
  } else s = facePlaceholder(face, r);
  s.mask = m;
  const rim = new Graphics().circle(0, 0, r + ring / 2).stroke({ width: ring, color: C.gold }).circle(0, 0, r + ring + 1.5).stroke({ width: 1.5, color: 0x120a07 });
  c.addChild(glow, s, m, rim);
  return c;
}

/** Tints for portraits still waiting on their painting, by origin. */
const ORIGIN_TINT: Record<string, number> = {
  muggle: 0x8a6a3a, pure_blood: 0x5a3a6a, stormborn: 0x3a4a7a, tideborn: 0x2a6a6a,
  emberkin: 0x8a3a1a, gravewatch: 0x3a4a3a, runewright: 0x6a5a3a, starfallen: 0x3a2a6a,
};

/** No painting yet: the origin's colour, a soft silhouette and the portrait's initials. */
function facePlaceholder(face: string, r: number): Container {
  const oid = face.replace(/_\d+$/, '');
  const who = ORIGINS[oid]?.portraits?.[face]?.name ?? '';
  const c = new Container();
  const g = new Graphics().circle(0, 0, r + 1).fill(ORIGIN_TINT[oid] ?? 0x4a3a2a);
  // head and shoulders
  g.circle(0, -r * 0.18, r * 0.34).fill({ color: 0x000000, alpha: 0.28 });
  g.ellipse(0, r * 0.72, r * 0.7, r * 0.5).fill({ color: 0x000000, alpha: 0.28 });
  c.addChild(g);
  const initials = who.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase();
  if (initials && r >= 24) {
    const t = headText(initials, Math.round(r * 0.55), { fill: C.goldLight });
    t.position.set(0, -r * 0.18);
    c.addChild(t);
  }
  return c;
}

/** A portrait's backstory: centred serif italic, light on dark, with a soft
 *  shadow so it reads over the painted background without a panel. */
function storyText(text: string, size: number, width: number): Text {
  const t = new Text({
    text,
    style: {
      fontFamily: FONT_STORY,
      fontStyle: 'italic',
      fontWeight: '600',
      fontSize: size,
      fill: 0xf6e7c8,
      align: 'center',
      wordWrap: true,
      wordWrapWidth: width,
      lineHeight: Math.round(size * 1.2),
      stroke: { color: 0x120a07, width: Math.max(2, size * 0.14), join: 'round' },
      dropShadow: { color: 0x000000, alpha: 0.85, blur: 6, distance: 0, angle: 0 },
    },
  });
  t.anchor.set(0.5, 0);
  return t;
}

export class OriginScene extends PageScreen {
  private originId: string;
  private face: string;
  private dyn = new Container();
  private headY: number;
  private onPick: (origin: string, face: string) => void;

  constructor(ctx: Ctx, onExit: () => void, onPick: (origin: string, face: string) => void, last: { origin: string; face: string } | null) {
    super(ctx, SCREEN_BG.newRun, onExit, 0.35);
    this.onPick = onPick;
    this.originId = last && ORIGINS[last.origin] ? last.origin : ORIGIN_ORDER[0];
    this.face = last && ORIGINS[this.originId].faces.includes(last.face) ? last.face : ORIGINS[this.originId].faces[0];
    this.headY = this.header('Choose your origin');
    this.body.addChild(this.dyn);
    this.build(true);
  }

  private build(animate = false, slide = 0): void {
    for (const ch of this.dyn.removeChildren()) kill(ch as Container);
    const { W, H } = this;
    const o = ORIGINS[this.originId];
    const btnY = H - 48;

    // origins as tabs, 4 to a row (8 origins make two rows on a phone)
    const perRow = 4;
    const tabs = new Container();
    const at = ORIGIN_ORDER.indexOf(this.originId);
    for (let r = 0; r * perRow < ORIGIN_ORDER.length; r++) {
      const ids = ORIGIN_ORDER.slice(r * perRow, r * perRow + perRow);
      const row = tabRow(ids.map((id) => ORIGINS[id].name), at - r * perRow, ((W - 48) * ids.length) / perRow, (i) => {
        this.originId = ids[i];
        this.face = ORIGINS[this.originId].faces[0];
        this.build(true);
      });
      row.position.set(0, r * 44);
      tabs.addChild(row);
    }
    tabs.position.set(24, this.headY + 10);
    this.dyn.addChild(tabs);

    // The info panel and the portrait's story are measured first so the
    // portrait can take the room left. On short phones their text steps
    // down a size or two so the portrait stays big.
    const pw = W - 32;
    const who = o.portraits?.[this.face];
    const top = tabs.y + tabs.height + 10;
    const nameH = 54;
    const wantR = Math.min(132, W * 0.32);
    let info!: Container;
    let ih = 0;
    let story: Text | null = null;
    let storyH = 0;
    for (const [fs, ss] of [[16, 21], [15, 20], [14, 19], [13, 18]]) {
      if (info) kill(info);
      if (story) story.destroy();
      ({ info, ih } = this.infoPanel(o, pw, fs));
      story = who ? storyText(who.story, ss, W - 56) : null;
      storyH = story ? story.height + 14 : 0;
      if ((btnY - 40 - ih - 12 - storyH - top - nameH) / 2 >= wantR) break;
    }
    info.position.set(16, btnY - 40 - ih);
    this.dyn.addChild(info);

    // The chosen portrait, big, with the other two peeking in at its sides.
    // Swipe left or right (or tap a side one) to change.
    const room = info.y - 12 - storyH - top;
    const bigR = Math.max(56, Math.min(wantR, (room - nameH) / 2));
    const cy = top + bigR + 4;
    const faces = o.faces;
    const idx = faces.indexOf(this.face);
    const sideR = Math.round(bigR * 0.62);
    const sideDx = bigR + sideR * 0.55;
    const sides = new Container();
    const pick = (dir: number): void => {
      if (faces.length < 2) return;
      sfx('tap');
      this.face = faces[(idx + dir + faces.length) % faces.length];
      this.build(false, dir);
    };
    if (faces.length > 1) {
      for (const dir of faces.length > 2 ? [-1, 1] : [1]) {
        const f = faces[(idx + dir + faces.length) % faces.length];
        const t = facePortrait(f, sideR, 2);
        t.position.set(W / 2 + dir * sideDx, cy + bigR * 0.08);
        t.alpha = 0.55;
        sides.addChild(t);
      }
    }
    this.dyn.addChild(sides);
    const big = facePortrait(this.face, bigR, 4);
    big.position.set(W / 2, cy);
    this.dyn.addChild(big);
    const name = headText(who?.name ?? o.name, 34);
    name.position.set(W / 2, cy + bigR + 22);
    if (name.width > W - 40) name.scale.set((W - 40) / name.width);
    this.dyn.addChild(name);
    // one dot per portrait, the chosen one lit
    const dots = new Graphics();
    faces.forEach((_, i) => {
      const x = W / 2 + (i - (faces.length - 1) / 2) * 16;
      dots.circle(x, name.y + 24, i === idx ? 4.5 : 3.5).fill({ color: i === idx ? C.gold : 0xffffff, alpha: i === idx ? 1 : 0.35 });
    });
    this.dyn.addChild(dots);
    // the portrait's own story, told straight over the gate, no panel,
    // centred in the gap between the dots and the info panel
    if (story) {
      const gapTop = name.y + 30;
      story.position.set(W / 2, Math.round((gapTop + info.y - story.height) / 2));
      this.dyn.addChild(story);
    }

    // the swipe zone: the whole portrait band, edge to edge
    const zone = new Container();
    zone.eventMode = 'static';
    zone.cursor = 'pointer';
    zone.hitArea = new Rectangle(0, top, W, bigR * 2 + 12);
    let downX: number | null = null;
    zone.on('pointerdown', (e) => { downX = e.global.x; });
    const up = (e: FederatedPointerEvent): void => {
      if (downX === null) return;
      const dx = e.global.x - downX;
      downX = null;
      if (Math.abs(dx) > 30) pick(dx < 0 ? 1 : -1);
      else {
        const lx = zone.toLocal(e.global).x - W / 2;
        if (Math.abs(lx) > bigR) pick(lx > 0 ? 1 : faces.length > 2 ? -1 : 1);
      }
    };
    zone.on('pointerup', up);
    zone.on('pointerupoutside', up);
    this.dyn.addChild(zone);

    const go = new Btn('Next: choose wand', 270, 56, () => this.onPick(this.originId, this.face), 'green');
    go.position.set(W / 2, btnY);
    this.dyn.addChild(go);

    if (animate) {
      gsap.from(big.scale, { x: 0.85, y: 0.85, duration: 0.35, ease: 'back.out(2)' });
      gsap.from([big, sides, name, ...(story ? [story] : []), info], { alpha: 0, duration: 0.3, stagger: 0.05 });
    } else if (slide) {
      gsap.from(big, { x: big.x + slide * sideDx * 0.6, alpha: 0.3, duration: 0.25, ease: 'power2.out' });
      gsap.from(sides, { alpha: 0, duration: 0.25 });
      if (story) gsap.from(story, { alpha: 0, duration: 0.25 });
    } else gsap.from(big, { alpha: 0.4, duration: 0.2 });
  }

  /** Stats, passive and starting relic on a dark panel. */
  private infoPanel(o: (typeof ORIGINS)[string], pw: number, fs: number): { info: Container; ih: number } {
    const info = new Container();
    let y = 16;
    const gap = fs >= 16 ? 8 : 5;
    const line = (label: string, text: string, icon?: Sprite): void => {
      const tag = bodyText(label, fs - 3, C.gold, { fontWeight: '600', letterSpacing: 2 });
      tag.position.set(16, y);
      info.addChild(tag);
      y += tag.height + 1;
      const x = icon ? 54 : 16;
      if (icon) {
        icon.anchor.set(0.5);
        icon.width = icon.height = 30;
        icon.position.set(32, y + 13);
        info.addChild(icon);
      }
      const t = richBody(text, fs, C.text, { wordWrapWidth: pw - x - 16, lineHeight: Math.round(fs * 1.25) });
      t.position.set(x, y);
      info.addChild(t);
      y += Math.max(t.height, icon ? 28 : 0) + gap;
    };
    line('STATS', o.stat_text);
    line('PASSIVE', o.passive_text);
    const relic = RELIC_BY_ID[o.relic];
    if (relic) line(`STARTING RELIC · ${relic.name.toUpperCase()}`, relic.text, new Sprite(relicTex(relic.id)));
    const ih = y + 4;
    const frame = paintedPanel(pw, ih, 'dark', 22) ?? panel(pw, ih, 10, 0.92);
    info.addChildAt(frame, 0);
    return { info, ih };
  }
}
