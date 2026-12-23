import { Container, FillGradient, Graphics, Sprite, Text, type DestroyOptions } from 'pixi.js';
import gsap from 'gsap';
import type { CardInst } from '../game/engine';
import { RUNE_BY_ID } from '../game/craft';
import { trailRune } from '../game/trail';
import type { CardDef } from '../game/types';
import { T, artSprite, cardArtName, has, painted } from './assets';
import { cardText, richText, type IconHit } from './richText';
import { C, FONT_BODY, FONT_HEAD, hex, numText } from './theme';
import { masteryLevel } from '../game/meta';
import { runeRing } from './trailView';
import { masteryBar } from './masteryBar';

/** A card's saved Mastery level (0 when it has none or the save can't be read). */
function savedMastery(id: string): number {
  try {
    return masteryLevel(id);
  } catch {
    return 0;
  }
}

export const ART = { x: 36, y: 36, w: 368, h: 308 };

/** Mixes a #rrggbb colour toward black (k<0) or white (k>0). */
function tone(color: string, k: number): string {
  const n = hex(color);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k));
  return `#${ch.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Any card's art, ART.w x ART.h with its top left at (0, 0): a spell's own, else the card's painting. */
export function cardArt(d: CardDef): Container {
  if (d.runes) return spellArt(d);
  const baseId = d.id.split('@')[0];
  const s = artSprite(cardArtName(has(`card_${baseId}`) || !d.art_id ? baseId : d.art_id, TYPE_LABEL[d.type] ? d.type : 'spell'));
  s.width = ART.w;
  s.height = ART.h;
  const c = new Container();
  c.addChild(s);
  return c;
}

/**
 * Art for a crafted spell: its painting if one is in src/art/spells, else a
 * picture made from its two runes on a glow in their colours.
 */
export function spellArt(d: CardDef): Container {
  const c = new Container();
  // evolved cards ("sp_inferno@3a") keep their spell's painting
  const key = `spell_${d.id.split('@')[0].replace(/^(sp|gs)_/, '')}`;
  if (has(key)) {
    const s = artSprite(key);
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
/** Card text pixels per card unit: sharp at the biggest close-up on a 3x phone. */
export const TEXT_RES = 2.2;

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
  /**
   * Plank right inner edge, on frames whose plank runs under the cost gem: the
   * title stays centred on the card while it fits clear of the gem (titleW is that
   * centred width), and a longer one slides right up to this edge.
   */
  titleRight?: number;
  /** Tallest the title may be (the plank's inner height); default: no limit. */
  titleH?: number;
  box: { x: number; y: number; w: number; h: number };
  plate: { y: number; w: number } | null;
  /** Type label colours where the frame has no dark plate (evolved frames: it sits on the bottom border). */
  plateInk?: { fill: number; stroke: number };
  /** The art window, when it is not the standard arch (ART): the painting covers it. */
  win?: { x: number; y: number; w: number; h: number };
  /** Centre of the socket painted for the cost orb in the top-left corner (default 40, 40: evolved frames have none). */
  gem?: { x: number; y: number };
  /** Centre and size of the last rune in the top-right row, on the frame's own socket or ornament where it has one. */
  runes?: { x: number; y: number; size: number };
  /** Ornament rows painted above the card body (gem, arch), in card units. */
  top?: number;
}
const FRAME: Record<string, FrameLayout> = {
  spell: { gem: { x: 59, y: 47 }, runes: { x: 387, y: 45, size: 64 }, titleY: 343, titleW: 370, box: { x: 52, y: 384, w: 340, h: 170 }, plate: { y: 573, w: 120 } },
  ward: { gem: { x: 57, y: 63 }, titleY: 338, titleW: 300, box: { x: 46, y: 392, w: 350, h: 176 }, plate: null },
  growth: { gem: { x: 57, y: 61 }, runes: { x: 385, y: 54, size: 70 }, titleY: 341, titleW: 330, box: { x: 56, y: 392, w: 330, h: 162 }, plate: { y: 575, w: 130 } },
  jinx: { gem: { x: 53, y: 47 }, titleY: 334, titleW: 340, box: { x: 54, y: 396, w: 334, h: 162 }, plate: { y: 579, w: 84 } },
  grand: { gem: { x: 65, y: 48 }, runes: { x: 392, y: 43, size: 70 }, titleY: 330, titleW: 310, box: { x: 54, y: 390, w: 334, h: 168 }, plate: { y: 586, w: 124 } },
  // evolved spells (tools/art/import_evo_frames.py): the title plank is at the top,
  // the art window is a rectangle and the type label sits on the bottom border.
  // Titles sit right of the cost gem in the top-left corner.
  evo2: {
    titleY: 67, titleW: 236, titleRight: 402, titleH: 40, top: 14,
    win: { x: 35, y: 106, w: 370, h: 261 },
    runes: { x: 368, y: 144, size: 60 },
    box: { x: 45, y: 403, w: 350, h: 178 },
    plate: { y: 607, w: 180 }, plateInk: { fill: 0x24324a, stroke: 0xeef1f6 },
  },
  power: {
    titleY: 28, titleW: 236, titleRight: 362, titleH: 44, top: 17,
    win: { x: 45, y: 63, w: 350, h: 324 },
    runes: { x: 352, y: 112, size: 60 },
    box: { x: 43, y: 428, w: 353, h: 161 },
    plate: { y: 611, w: 170 }, plateInk: { fill: 0xffe7b0, stroke: 0x3a0a10 },
  },
  flow: {
    titleY: 30, titleW: 236, titleRight: 344, titleH: 40, top: 8,
    win: { x: 66, y: 64, w: 308, h: 295 },
    runes: { x: 338, y: 100, size: 60 },
    box: { x: 49, y: 423, w: 341, h: 158 },
    plate: { y: 607, w: 170 }, plateInk: { fill: 0xe4f4ff, stroke: 0x0c1f48 },
  },
};

/** Stage IV glow colour per evolution path (stage IV reuses its path's stage III frame). */
const EVO_GLOW: Record<string, number> = { power: 0xffb347, flow: 0x5fd8ff };

/** The frame an evolved card wears: silver at stage II, then its path's frame. */
function evoFrame(d: CardDef): string | null {
  const e = d.evo;
  if (!e || e.stage < 2 || d.grand) return null;
  const key = e.stage === 2 ? 'evo2' : e.branch === 'b' ? 'flow' : 'power';
  return has(`card_frame_${key}`) ? key : null;
}
/** The plain drawn frames (no painted art): the original layout. */
const DRAWN: FrameLayout = { titleY: 336, titleW: 370, box: { x: 70, y: 380, w: 300, h: 180 }, plate: { y: 589, w: 300 } };

/** A card drawn at 440x632 "card units", pivot in the centre. Scale it to size. */
export class CardView extends Container {
  readonly inst: CardInst;
  readonly glow: Graphics;
  readonly dim: Graphics;
  private costText: Text;
  /** Hand cards: the rune this card adds to the Rune Trail, under its cost. */
  private lead: Container | null = null;
  private pulse: gsap.core.Tween | null = null;
  /** Status and keyword icons in the card text. */
  icons: IconHit[] = [];
  private body: Container | null = null;
  private note = '';
  private drawBody: () => void;
  /** Where the hand layout wants this card (the card tweens toward it). */
  home = { x: 0, y: 0, rot: 0, scale: 0.3 };

  /** iconTaps: tapping a status or keyword icon explains it (off for cards in the hand). */
  /**
   * `textRes`: pixels per card unit for its text. Cards that only ever show small
   * (a grid of 105 in the Library) pass less, so they don't each make text images
   * sized for a full-screen close-up (see cardSprite).
   */
  /**
   * `mastery`: the Spell Mastery level shown as "M1".."M10" centred under the card
   * text (default: the saved level; battles pass the fight's own levels). 0 shows nothing.
   * `note`: a live value on its own line under the card text (see setNote).
   * `inHand`: the battle hand's look, with only the lead rune (under the cost).
   */
  constructor(inst: CardInst, iconTaps = true, textRes = TEXT_RES, mastery = savedMastery(inst.def.id), note = '', inHand = false) {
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

    const evo = evoFrame(d);
    const frameKey = evo ?? (d.grand && has('card_frame_grand') ? 'grand' : kind);
    const L = painted(`card_frame_${frameKey}`) ? FRAME[frameKey] : DRAWN;

    // stage IV: a steady aura in the path's colour behind the card
    if (d.evo?.stage === 4 && evo) {
      const aura = new Graphics();
      for (let i = 0; i < 6; i++) {
        const e = 4 + i * 5;
        aura.roundRect(-e, -e - (L.top ?? 0) / 2, CARD_W + e * 2, CARD_H + e * 2 + (L.top ?? 0) / 2, 28 + e).stroke({ width: 6, color: EVO_GLOW[evo], alpha: 0.55 * (1 - i / 6) ** 1.4 });
      }
      this.addChild(aura);
    }

    const art = cardArt(d);
    if (L.win) {
      // a rectangular window: the painting covers it, centred, and is clipped to it
      const k = Math.max(L.win.w / ART.w, L.win.h / ART.h);
      art.scale.set(k);
      art.position.set(L.win.x + (L.win.w - ART.w * k) / 2, L.win.y + (L.win.h - ART.h * k) / 2);
      const holder = new Container();
      const clip = new Graphics().rect(L.win.x, L.win.y, L.win.w, L.win.h).fill(0xffffff);
      holder.addChild(art, clip);
      holder.mask = clip;
      this.addChild(holder);
    } else {
      art.position.set(ART.x, ART.y);
      this.addChild(art);
    }

    const frame = new Sprite(T(`card_frame_${frameKey}`));
    frame.y = -(L.top ?? 0);
    this.addChild(frame);
    if (d.evo?.stage === 4 && evo) {
      // and a soft sheen on the frame itself
      const sheen = new Sprite(T(`card_frame_${frameKey}`));
      sheen.y = frame.y;
      sheen.tint = EVO_GLOW[evo];
      sheen.alpha = 0.22;
      sheen.blendMode = 'add';
      this.addChild(sheen);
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
      resolution: textRes,
    });
    title.anchor.set(0.5);
    // fit the plank's height, then its width
    const hk = Math.min(1, L.titleH ? L.titleH / (title.height * 0.8) : 1);
    let tx = CARD_W / 2;
    let tk = Math.min(hk, L.titleW / title.width);
    if (L.titleRight && title.width * hk > L.titleW) {
      // too long to centre clear of the cost gem: keep its left edge just past the
      // gem and let it run right along the plank
      const left = CARD_W / 2 - L.titleW / 2;
      tk = Math.min(hk, (L.titleRight - left) / title.width);
      tx = left + (title.width * tk) / 2;
    }
    title.position.set(tx, L.titleY);
    title.scale.set(tk);
    this.addChild(title);

    // statuses and keywords show as icons (tap them on the big card to read them).
    // The text wraps inside the parchment with a margin; long text steps the font
    // down (re-wrapping each time) before it would ever be squeezed.
    const box = L.box;
    const padX = 22;
    const padY = 16;
    const wrapW = box.w - padX * 2;
    // a Mastery bar + label take the bottom of the box, under the text
    // long and thin (Khen 2026-12-17); the art is pre-shrunk to this shape so it stays sharp
    const mbW = Math.min(290, box.w - 30);
    const mbH = 10;
    const mlH = mastery > 0 ? 24 + mbH + 4 : 0;
    const roomH = box.h - padY * 2 - mlH;
    this.note = note;
    this.drawBody = () => {
      let body!: ReturnType<typeof richText>;
      for (const size of [40, 37, 34, 31, 28, 26]) {
        body?.destroy({ children: true });
        body = richText(
          this.note ? `${cardText(d)}\n${this.note}` : cardText(d),
          wrapW,
          { fontFamily: FONT_BODY, fontSize: size, fontWeight: '600', fill: 0x2a1a0c, lineHeight: Math.round(size * 1.1) },
          textRes,
          { tap: iconTaps },
        );
        if (body.height <= roomH) break;
      }
      const bh = body.height;
      body.pivot.set(wrapW / 2, bh / 2);
      body.position.set(box.x + box.w / 2, box.y + (box.h - mlH) / 2);
      if (bh > roomH) body.scale.set(roomH / bh);
      // redrawn text keeps its place under the dim
      if (this.body) {
        this.addChildAt(body, this.getChildIndex(this.body));
        this.body.destroy({ children: true });
      } else this.addChild(body);
      this.body = body;
      this.icons = body.icons;
    };
    this.drawBody();

    const type = new Text({
      text: (d.grand ? 'Grand Spell' : TYPE_LABEL[d.type] ?? d.type).toUpperCase(),
      style: L.plateInk
        ? { fontFamily: FONT_HEAD, fontSize: 22, fill: L.plateInk.fill, letterSpacing: 3, stroke: { color: L.plateInk.stroke, width: 5, join: 'round' } }
        : { fontFamily: FONT_HEAD, fontSize: 22, fill: 0xd8d0c4, letterSpacing: 3 },
      resolution: textRes,
    });
    type.anchor.set(0.5);
    if (L.plate) {
      type.position.set(CARD_W / 2, L.plate.y);
      if (type.width > L.plate.w) type.scale.set(L.plate.w / type.width);
      this.addChild(type);
    }

    // Spell Mastery level (Khen 2026-12-17): "M3" centred under the card text, above
    // the type label, in the type label's font and size (dark ink on the parchment)
    if (mastery > 0) {
      const ml = new Text({
        text: `M${Math.min(10, mastery)}`,
        style: { fontFamily: FONT_HEAD, fontSize: 22, fill: 0x2a1a0c, letterSpacing: 3 },
        resolution: textRes,
      });
      ml.anchor.set(0.5);
      const mlY = box.y + box.h - padY / 2 - 12;
      ml.position.set(box.x + box.w / 2, mlY);
      ml.eventMode = 'none';
      this.addChild(ml);
      // the 10-box Mastery bar right above it (Khen 2026-12-17)
      const bar = masteryBar(mastery, mbW, mbH);
      bar.position.set(box.x + box.w / 2, mlY - 12 - 2 - mbH / 2);
      this.addChild(bar);
    }

    const gem = L.gem ?? { x: 40, y: 40 };
    if (d.cost >= 0) {
      const orb = new Sprite(T('cost_orb'));
      orb.anchor.set(0.5);
      orb.position.set(gem.x, gem.y);
      orb.scale.set(0.95);
      this.addChild(orb);
      this.costText = numText(d.cost, 64);
      this.costText.resolution = textRes;
      this.costText.position.set(gem.x, gem.y + 2);
      this.addChild(this.costText);
    } else {
      this.costText = new Text({ text: '' });
    }

    // In the hand a card shows only the rune it adds to the Rune Trail, gold ringed
    // under its cost: the edge that stays visible in the fan. Everywhere else it
    // shows its whole recipe in the top-right corner (inside the art window on the
    // evolved frames); cards without one show the rune they stand for.
    const lead = trailRune(d);
    const rune = (id: string, size: number): Sprite => {
      const s = new Sprite(T(`rune_${id}`));
      s.anchor.set(0.5);
      s.width = s.height = size;
      return s;
    };
    if (inHand && lead) {
      const size = 84;
      this.lead = new Container();
      this.lead.eventMode = 'none';
      this.lead.position.set(gem.x, gem.y + 104);
      this.lead.addChild(new Graphics().circle(0, 0, size * 0.53).fill({ color: 0x0a0706, alpha: 0.85 }), rune(lead, size), runeRing(size));
      this.addChild(this.lead);
    } else if (!inHand) {
      const runes = d.runes ?? (lead ? [lead] : []);
      const R = L.runes ?? { x: CARD_W - 52, y: 54, size: 70 };
      runes.forEach((id, i) => {
        const s = rune(id, R.size);
        s.position.set(R.x - (runes.length - 1 - i) * R.size * 0.8, R.y);
        this.addChild(s);
      });
    }

    this.dim = new Graphics().roundRect(6, 6, CARD_W - 12, CARD_H - 12, 28).fill({ color: 0x000000, alpha: 0.45 });
    this.dim.visible = false;
    this.addChild(this.dim);
  }

  /** Changes the live line under the card text ("(14 damage)"); empty removes it. */
  setNote(note: string): void {
    if (note === this.note) return;
    this.note = note;
    this.drawBody();
  }

  /** Gently pulses the lead rune: playing this card now completes a Double or Triple. */
  setLeadPulse(on: boolean): void {
    if (!this.lead || on === !!this.pulse) return;
    this.pulse?.kill();
    this.pulse = null;
    this.lead.scale.set(1);
    if (on) this.pulse = gsap.to(this.lead.scale, { x: 1.2, y: 1.2, duration: 0.55, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  override destroy(options?: DestroyOptions): void {
    this.pulse?.kill();
    this.pulse = null;
    super.destroy(options);
  }

  /** Playable cards glow cyan; unaffordable ones are dimmed and their cost turns red. */
  setPlayable(ok: boolean): void {
    this.glow.alpha = ok ? 0.85 : 0;
    this.dim.visible = !ok;
    if (!ok) this.setLeadPulse(false);
    this.costText.style.fill = ok ? 0xffffff : 0xff6a6a;
  }
}

export { C };
