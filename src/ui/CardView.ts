import { Container, FillGradient, Graphics, Sprite, Text, type DestroyOptions } from 'pixi.js';
import gsap from 'gsap';
import type { CardInst } from '../game/engine';
import { RUNE_BY_ID } from '../game/craft';
import { cardSerial } from '../game/data';
import { trailRune } from '../game/trail';
import type { CardDef } from '../game/types';
import { T, artSprite, cardArtName, has } from './assets';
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

/** Size card paintings are drawn at by cardArt. */
export const ART = { w: 368, h: 308 };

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
 * Where everything goes on a card, in card units (440 x 632). Every frame in
 * src/art/frames is cut to this one layout (tools/art/import_card_frames.py), so
 * moving something here moves it on every card.
 */
const LAYOUT = {
  /** The painting, behind the frame's arch window (same shape as ART). */
  art: { x: 44, y: 27, w: 352 },
  /** The title banner's centre line, usable width and tallest title. */
  title: { y: 343, w: 304, h: 46 },
  /** The parchment, down to the type plate. */
  box: { x: 48, y: 406, w: 344, h: 166 },
  /** The type plate at the bottom. */
  plate: { y: 593, w: 128 },
  /** The serial number, by its right end, in the bottom right corner. */
  serial: { x: 410, y: 614 },
};

/**
 * What the game draws on the frame's top corners (Khen 2026-12-23: the frames have
 * no painted sockets, so these spots are the same on every card).
 */
const SLOTS = {
  /** Mana cost, top left. `scale` is for the cost_orb image. */
  cost: { x: 48, y: 48, scale: 0.95 },
  /** Hand only: the lead rune in its gold ring, under the cost. */
  lead: { x: 48, y: 152, size: 84 },
  /** Everywhere else: the lead rune, top right; the others stack below it. */
  runes: { x: 394, y: 48, size: 68, step: 66 },
};

/** What the frame paintings show around the card's body (ribbon ends, vines, bottom point), in card units. */
const FRAME_PAD = { x: 18, top: 22, bottom: 20 };

/** Basic Attack, Zap and Ward wear the plain basic frame until they evolve. */
const BASIC_CARDS = new Set(['000', '001', '002']);

/** A card's frame: by type and evolution level (1 to 4), with a richer set for Grand Spells. */
export function frameName(d: CardDef): string {
  if (d.type === 'jinx') return 'frame_jinx';
  const level = d.evo?.stage ?? 1;
  if (level === 1 && BASIC_CARDS.has(d.id.replace(/\+$/, ''))) return 'frame_basic';
  const type = d.type === 'ward' || d.type === 'growth' ? d.type : 'spell';
  return `frame_${d.grand ? 'grand_' : ''}${type}_${level}`;
}

/** A card's name colour: light yellow on the Power path (level 3 and 4), light blue on Flow, cream otherwise (Khen 2026-12-23). */
export function nameColor(d: CardDef): number {
  if ((d.evo?.stage ?? 1) < 3) return 0xfff4d8;
  return d.evo?.branch === 'b' ? 0x8fdcff : 0xffe45c;
}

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

    const art = cardArt(d);
    art.scale.set(LAYOUT.art.w / ART.w);
    art.position.set(LAYOUT.art.x, LAYOUT.art.y);
    this.addChild(art);

    const frame = artSprite(frameName(d));
    frame.position.set(-FRAME_PAD.x, -FRAME_PAD.top);
    frame.width = CARD_W + FRAME_PAD.x * 2;
    frame.height = CARD_H + FRAME_PAD.top + FRAME_PAD.bottom;
    this.addChild(frame);

    const title = new Text({
      text: d.name.toUpperCase(),
      style: {
        fontFamily: FONT_HEAD,
        fontSize: 50,
        fill: nameColor(d),
        stroke: { color: 0x1a0806, width: 6, join: 'round' },
        dropShadow: { color: 0x000000, alpha: 0.6, blur: 2, distance: 3, angle: Math.PI / 2 },
        letterSpacing: 1,
      },
      resolution: textRes,
    });
    title.anchor.set(0.5);
    // fit the banner's height, then its width
    title.position.set(CARD_W / 2, LAYOUT.title.y);
    title.scale.set(Math.min(1, LAYOUT.title.h / (title.height * 0.8), LAYOUT.title.w / title.width));
    this.addChild(title);

    // statuses and keywords show as icons (tap them on the big card to read them).
    // The text wraps inside the parchment with a margin; long text steps the font
    // down (re-wrapping each time) before it would ever be squeezed.
    const box = LAYOUT.box;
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

    const label = TYPE_LABEL[d.type] ?? d.type;
    const type = new Text({
      text: (d.grand ? `Grand ${label}` : label).toUpperCase(),
      style: { fontFamily: FONT_HEAD, fontSize: 22, fill: 0xd8d0c4, letterSpacing: 3 },
      resolution: textRes,
    });
    type.anchor.set(0.5);
    type.position.set(CARD_W / 2, LAYOUT.plate.y);
    type.scale.set(Math.min(1, LAYOUT.plate.w / type.width));
    this.addChild(type);

    // serial number, small in the bottom right corner (Khen 2026-12-26)
    const serialText = cardSerial(d.id);
    if (serialText) {
      const serial = new Text({
        text: serialText,
        style: { fontFamily: FONT_HEAD, fontSize: 18, fill: 0xd8d0c4, stroke: { color: 0x120a06, width: 4, join: 'round' }, letterSpacing: 1 },
        resolution: textRes,
      });
      serial.anchor.set(1, 0.5);
      serial.position.set(LAYOUT.serial.x, LAYOUT.serial.y);
      serial.eventMode = 'none';
      this.addChild(serial);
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

    const { cost, lead: leadSlot, runes: runeSlot } = SLOTS;
    if (d.cost >= 0) {
      const orb = new Sprite(T('cost_orb'));
      orb.anchor.set(0.5);
      orb.position.set(cost.x, cost.y);
      orb.scale.set(cost.scale);
      this.addChild(orb);
      this.costText = numText(d.cost, 64);
      this.costText.resolution = textRes;
      this.costText.position.set(cost.x, cost.y + 2);
      this.addChild(this.costText);
    } else {
      this.costText = new Text({ text: '' });
    }

    // In the hand a card shows only the rune it adds to the Rune Trail, gold ringed
    // under its cost: the edge that stays visible in the fan. Everywhere else it
    // shows its whole recipe stacked down the right side; cards without one show the rune they stand for.
    const lead = trailRune(d);
    const rune = (id: string, size: number): Sprite => {
      const s = new Sprite(T(`rune_${id}`));
      s.anchor.set(0.5);
      s.width = s.height = size;
      return s;
    };
    if (inHand && lead) {
      const { size } = leadSlot;
      this.lead = new Container();
      this.lead.eventMode = 'none';
      this.lead.position.set(leadSlot.x, leadSlot.y);
      this.lead.addChild(new Graphics().circle(0, 0, size * 0.53).fill({ color: 0x0a0706, alpha: 0.85 }), rune(lead, size), runeRing(size));
      this.addChild(this.lead);
    } else if (!inHand) {
      const runes = d.runes ?? (lead ? [lead] : []);
      runes.forEach((id, i) => {
        const s = rune(id, runeSlot.size);
        s.position.set(runeSlot.x, runeSlot.y + i * runeSlot.step);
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
