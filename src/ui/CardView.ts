import { Container, FillGradient, Graphics, Sprite, Text } from 'pixi.js';
import type { CardInst } from '../game/engine';
import { RUNE_BY_ID } from '../game/craft';
import type { CardDef } from '../game/types';
import { T, cardArt, has, painted } from './assets';
import { richText, type IconHit } from './richText';
import { C, FONT_BODY, FONT_HEAD, hex, numText } from './theme';

const ART = { x: 36, y: 36, w: 368, h: 308 };

/** Mixes a #rrggbb colour toward black (k<0) or white (k>0). */
function tone(color: string, k: number): string {
  const n = hex(color);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Art for a crafted spell: its painting if one is in src/art/spells, else a
 * picture made from its two runes on a glow in their colours.
 */
export function spellArt(d: CardDef): Container {
  const c = new Container();
  const key = `spell_${d.id.replace(/^(sp|gs)_/, '')}`;
  if (has(key)) {
    const s = new Sprite(T(key));
    s.width = ART.w;
    s.height = ART.h;
    c.addChild(s);
    return c;
  }
  const [a, b, third] = (d.runes ?? []).map((r) => RUNE_BY_ID[r]);
  if (!a || !b) return c;
  const g = new Graphics();
  g.rect(0, 0, ART.w, ART.h).fill(
    new FillGradient({
      type: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 1, y: 1 },
      colorStops: [
        { offset: 0, color: tone(a.color, -0.62) },
        { offset: 1, color: tone(b.color, -0.7) },
      ],
    }),
  );
  // soft light behind the runes, in both colours
  const glow = (x: number, y: number, color: string, r: number): void => {
    for (let i = 8; i >= 1; i--) g.circle(x, y, (r * i) / 8).fill({ color: hex(color), alpha: 0.07 });
  };
  const same = a.id === b.id;
  if (third) {
    glow(ART.w * 0.28, ART.h * 0.6, a.color, 120);
    glow(ART.w * 0.5, ART.h * 0.38, b.color, 120);
    glow(ART.w * 0.72, ART.h * 0.6, third.color, 120);
  } else if (same) glow(ART.w / 2, ART.h / 2, a.color, 160);
  else {
    glow(ART.w * 0.36, ART.h * 0.52, a.color, 140);
    glow(ART.w * 0.64, ART.h * 0.48, b.color, 140);
  }
  // fine sparkle dust, seeded by the spell so it never changes
  let seed = [...d.id].reduce((n, ch) => n * 31 + ch.charCodeAt(0), 7) >>> 0;
  const rnd = (): number => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 26; i++) g.circle(rnd() * ART.w, rnd() * ART.h, 1 + rnd() * 2.4).fill({ color: 0xffffff, alpha: 0.15 + rnd() * 0.4 });
  c.addChild(g);
  const rune = (id: string, x: number, y: number, size: number, rot: number): void => {
    const s = new Sprite(T(`rune_${id}`));
    s.anchor.set(0.5);
    s.width = s.height = size;
    s.position.set(x, y);
    s.rotation = rot;
    c.addChild(s);
  };
  if (third) {
    // Grand Spell: three runes in a triangle
    rune(b.id, ART.w * 0.5, ART.h * 0.4, 140, 0);
    rune(a.id, ART.w * 0.28, ART.h * 0.62, 140, -0.14);
    rune(third.id, ART.w * 0.72, ART.h * 0.62, 140, 0.14);
  } else if (same) {
    rune(a.id, ART.w / 2 - 34, ART.h / 2 + 14, 150, -0.12);
    rune(a.id, ART.w / 2 + 40, ART.h / 2 - 12, 170, 0.1);
  } else {
    rune(a.id, ART.w * 0.36, ART.h * 0.54, 175, -0.12);
    rune(b.id, ART.w * 0.64, ART.h * 0.47, 175, 0.12);
  }
  const mask = new Graphics().rect(0, 0, ART.w, ART.h).fill(0xffffff);
  c.addChild(mask);
  c.mask = mask;
  return c;
}

export const CARD_W = 440;
export const CARD_H = 632;
const TEXT_RES = 2.2;

const TYPE_LABEL: Record<string, string> = { spell: 'Spell', ward: 'Ward', growth: 'Growth', jinx: 'Jinx' };

/**
 * Where text goes on each card frame, in card units (440 x 632), measured on the
 * painted frames in src/art/ui: the title plank's centre line and usable width,
 * the parchment box, and the type plate at the bottom (null: the frame has an
 * emblem there instead, so no type label).
 */
interface FrameLayout {
  titleY: number;
  titleW: number;
  box: { x: number; y: number; w: number; h: number };
  plate: { y: number; w: number } | null;
}
const FRAME: Record<string, FrameLayout> = {
  spell: { titleY: 343, titleW: 370, box: { x: 52, y: 384, w: 340, h: 170 }, plate: { y: 573, w: 120 } },
  ward: { titleY: 338, titleW: 300, box: { x: 46, y: 392, w: 350, h: 176 }, plate: null },
  growth: { titleY: 341, titleW: 330, box: { x: 56, y: 392, w: 330, h: 162 }, plate: { y: 575, w: 130 } },
  jinx: { titleY: 334, titleW: 340, box: { x: 54, y: 396, w: 334, h: 162 }, plate: { y: 579, w: 84 } },
  grand: { titleY: 330, titleW: 310, box: { x: 54, y: 390, w: 334, h: 168 }, plate: { y: 586, w: 124 } },
};
/** The plain drawn frames (no painted art): the original layout. */
const DRAWN: FrameLayout = { titleY: 336, titleW: 370, box: { x: 70, y: 380, w: 300, h: 180 }, plate: { y: 589, w: 300 } };

/** A card drawn at 440x632 "card units", pivot in the centre. Scale it to size. */
export class CardView extends Container {
  readonly inst: CardInst;
  readonly glow: Graphics;
  readonly dim: Graphics;
  private costText: Text;
  /** Status and keyword icons in the card text. */
  readonly icons: IconHit[];
  /** Where the hand layout wants this card (the card tweens toward it). */
  home = { x: 0, y: 0, rot: 0, scale: 0.3 };

  /** iconTaps: tapping a status or keyword icon explains it (off for cards in the hand). */
  constructor(inst: CardInst, iconTaps = true) {
    super();
    this.inst = inst;
    const d = inst.def;
    const kind = TYPE_LABEL[d.type] ? d.type : 'spell';
    this.pivot.set(CARD_W / 2, CARD_H / 2);

    // soft outer glow made of stacked strokes (cheaper and crisper than a blur filter)
    this.glow = new Graphics();
    for (let i = 0; i < 7; i++) {
      const e = 2 + i * 6;
      this.glow.roundRect(-e, -e, CARD_W + e * 2, CARD_H + e * 2, 30 + e).stroke({ width: 7, color: 0xffffff, alpha: 0.5 * (1 - i / 7) ** 1.5 });
    }
    this.glow.tint = 0x7af6ff;
    this.glow.alpha = 0;
    this.addChild(this.glow);

    if (d.runes) {
      const art = spellArt(d);
      art.position.set(ART.x, ART.y);
      this.addChild(art);
    } else {
      const art = new Sprite(cardArt(has(`card_${d.id}`) || !d.art_id ? d.id : d.art_id, kind));
      art.position.set(ART.x, ART.y);
      art.width = ART.w;
      art.height = ART.h;
      this.addChild(art);
    }

    const frameKey = d.grand && has('card_frame_grand') ? 'grand' : kind;
    this.addChild(new Sprite(T(`card_frame_${frameKey}`)));
    const L = painted(`card_frame_${frameKey}`) ? FRAME[frameKey] : DRAWN;

    // crafted spells show their two runes in the top-right corner
    if (d.runes) {
      d.runes.forEach((r, i) => {
        const s = new Sprite(T(`rune_${r}`));
        s.anchor.set(0.5);
        s.width = s.height = 70;
        s.position.set(CARD_W - 52 - (d.runes!.length - 1 - i) * 56, 54);
        this.addChild(s);
      });
    }

    const title = new Text({
      text: d.name.toUpperCase(),
      style: {
        fontFamily: FONT_HEAD,
        fontSize: 50,
        fill: 0xfff4d8,
        stroke: { color: 0x1a0806, width: 6, join: 'round' },
        dropShadow: { color: 0x000000, alpha: 0.6, blur: 2, distance: 3, angle: Math.PI / 2 },
        letterSpacing: 1,
      },
      resolution: TEXT_RES,
    });
    title.anchor.set(0.5);
    title.position.set(CARD_W / 2, L.titleY);
    if (title.width > L.titleW) title.scale.set(L.titleW / title.width);
    this.addChild(title);

    // statuses and keywords show as icons (tap them on the big card to read them).
    // The text wraps inside the parchment with a margin; long text steps the font
    // down (re-wrapping each time) before it would ever be squeezed.
    const box = L.box;
    const padX = 22;
    const padY = 16;
    const wrapW = box.w - padX * 2;
    const roomH = box.h - padY * 2;
    let body!: ReturnType<typeof richText>;
    for (const size of [40, 37, 34, 31, 28, 26]) {
      body = richText(
        d.text,
        wrapW,
        { fontFamily: FONT_BODY, fontSize: size, fontWeight: '600', fill: 0x2a1a0c, lineHeight: Math.round(size * 1.1) },
        TEXT_RES,
        { tap: iconTaps },
      );
      if (body.height <= roomH) break;
    }
    const bh = body.height;
    body.pivot.set(wrapW / 2, bh / 2);
    body.position.set(box.x + box.w / 2, box.y + box.h / 2);
    if (bh > roomH) body.scale.set(roomH / bh);
    this.addChild(body);
    this.icons = body.icons;

    const type = new Text({
      text: (d.grand ? 'Grand Spell' : TYPE_LABEL[d.type] ?? d.type).toUpperCase(),
      style: { fontFamily: FONT_HEAD, fontSize: 22, fill: 0xd8d0c4, letterSpacing: 3 },
      resolution: TEXT_RES,
    });
    type.anchor.set(0.5);
    if (L.plate) {
      type.position.set(CARD_W / 2, L.plate.y);
      if (type.width > L.plate.w) type.scale.set(L.plate.w / type.width);
      this.addChild(type);
    }

    if (d.cost >= 0) {
      const orb = new Sprite(T('cost_orb'));
      orb.anchor.set(0.5);
      orb.position.set(40, 40);
      orb.scale.set(0.95);
      this.addChild(orb);
      this.costText = numText(d.cost, 64);
      this.costText.resolution = TEXT_RES;
      this.costText.position.set(40, 42);
      this.addChild(this.costText);
    } else {
      this.costText = new Text({ text: '' });
    }

    this.dim = new Graphics().roundRect(6, 6, CARD_W - 12, CARD_H - 12, 28).fill({ color: 0x000000, alpha: 0.45 });
    this.dim.visible = false;
    this.addChild(this.dim);
  }

  /** Playable cards glow cyan; unaffordable ones are dimmed and their cost turns red. */
  setPlayable(ok: boolean): void {
    this.glow.alpha = ok ? 0.85 : 0;
    this.dim.visible = !ok;
    this.costText.style.fill = ok ? 0xffffff : 0xff6a6a;
  }
}

export { C };
