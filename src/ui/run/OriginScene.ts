// New run, step one: where your student comes from (origin) and which
// portrait they wear. The wand carousel comes next.

import { Container, Graphics, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { ORIGINS, ORIGIN_ORDER, RELIC_BY_ID } from '../../game/data';
import { faceTex, has as artHas } from '../assets';
import { richBody } from '../richText';
import { C, bodyText, headText } from '../theme';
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

  private build(animate = false): void {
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

    // the info panel is measured first so the portrait can take the room left
    const pw = W - 32;
    const info = new Container();
    const concept = bodyText(o.concept, 17, C.goldLight, { fontStyle: 'italic', align: 'center', wordWrap: true, wordWrapWidth: pw - 32 });
    concept.anchor.set(0.5, 0);
    concept.position.set(pw / 2, 14);
    info.addChild(concept);
    let y = concept.y + concept.height + 10;
    const who = o.portraits?.[this.face];
    const line = (label: string, text: string, icon?: Sprite): void => {
      const tag = bodyText(label, 13, C.gold, { fontWeight: '600', letterSpacing: 2 });
      tag.position.set(16, y);
      info.addChild(tag);
      y += tag.height + 1;
      const x = icon ? 54 : 16;
      if (icon) {
        icon.anchor.set(0.5);
        icon.width = icon.height = 32;
        icon.position.set(32, y + 14);
        info.addChild(icon);
      }
      const t = richBody(text, 16, C.text, { wordWrapWidth: pw - x - 16, lineHeight: 20 });
      t.position.set(x, y);
      info.addChild(t);
      y += Math.max(t.height, icon ? 30 : 0) + 8;
    };
    if (who) line(`PORTRAIT · ${who.name.toUpperCase()}`, who.story);
    line('STATS', o.stat_text);
    line('PASSIVE', o.passive_text);
    const relic = RELIC_BY_ID[o.relic];
    if (relic) line(`STARTING RELIC · ${relic.name.toUpperCase()}`, relic.text, new Sprite(relicTex(relic.id)));
    const ih = y + 4;
    const frame = paintedPanel(pw, ih, 'dark', 22) ?? panel(pw, ih, 10, 0.92);
    info.addChildAt(frame, 0);
    info.position.set(16, btnY - 40 - ih);
    this.dyn.addChild(info);

    // big portrait and the three to choose from
    const top = tabs.y + tabs.height + 12;
    const thumbR = 30;
    const room = info.y - 14 - top;
    const name = headText(who?.name ?? o.name, 34);
    const nameH = 40;
    const bigR = Math.max(44, Math.min(112, (room - nameH - thumbR * 2 - 30) / 2));
    const big = facePortrait(this.face, bigR, 4);
    big.position.set(W / 2, top + bigR + 6);
    this.dyn.addChild(big);
    name.position.set(W / 2, big.y + bigR + 26);
    if (name.width > W - 40) name.scale.set((W - 40) / name.width);
    this.dyn.addChild(name);
    const thumbsY = name.y + 22 + thumbR + 6;
    o.faces.forEach((f, i) => {
      const on = f === this.face;
      const t = facePortrait(f, thumbR, on ? 3 : 2);
      t.position.set(W / 2 + (i - (o.faces.length - 1) / 2) * (thumbR * 2 + 22), thumbsY);
      t.alpha = on ? 1 : 0.55;
      if (on) t.scale.set(1.08);
      t.eventMode = 'static';
      t.cursor = 'pointer';
      t.hitArea = { contains: (x: number, yy: number) => x * x + yy * yy <= (thumbR + 6) ** 2 };
      t.on('pointertap', () => {
        if (this.face === f) return;
        sfx('tap');
        this.face = f;
        this.build();
      });
      this.dyn.addChild(t);
    });

    const go = new Btn('Next: choose wand', 270, 56, () => this.onPick(this.originId, this.face), 'green');
    go.position.set(W / 2, btnY);
    this.dyn.addChild(go);

    if (animate) {
      gsap.from(big.scale, { x: 0.85, y: 0.85, duration: 0.35, ease: 'back.out(2)' });
      gsap.from([big, name, info], { alpha: 0, duration: 0.3, stagger: 0.05 });
    } else gsap.from(big, { alpha: 0.4, duration: 0.2 });
  }
}
