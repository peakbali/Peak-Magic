import { FillGradient, Text, TextStyle, type TextStyleOptions } from 'pixi.js';

export const FONT_HEAD = 'Bebas Neue';
export const FONT_BODY = 'Barlow Condensed';
/** Serif italic for story lines told over the art (portrait backstories). */
export const FONT_STORY = 'Cormorant Garamond';
/** Script hand for Khen's signature on the How to play page. */
export const FONT_SIGN = 'Great Vibes';

export const C = {
  ink: 0x120a07,
  gold: 0xe0b25a,
  goldLight: 0xfff0b8,
  goldDark: 0x8a5e22,
  panel: 0x140e0b,
  panel2: 0x1f1611,
  parchment: 0xe9d6ad,
  text: 0xf3e6c8,
  textDim: 0xb9a88a,
  red: 0xd0262c,
  redDark: 0x5a0a0c,
  hpGhost: 0xffc27a,
  block: 0x5aa0ff,
  armor: 0xb8c0cc,
  heal: 0x6ee07a,
  mana: 0x6ab4ff,
  poison: 0x7bd64a,
};

/** Status colours from data/statuses.json, as numbers. */
export function hex(s: string): number {
  return parseInt(s.replace('#', ''), 16);
}

let goldFill: FillGradient | null = null;
function gold(): FillGradient {
  if (!goldFill) {
    goldFill = new FillGradient({
      type: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      textureSpace: 'local',
      colorStops: [
        { offset: 0, color: '#fff4c8' },
        { offset: 0.45, color: '#f0c46a' },
        { offset: 0.55, color: '#d49a3a' },
        { offset: 1, color: '#9a6420' },
      ],
    });
  }
  return goldFill;
}

/** Condensed gold uppercase heading, the main title look. */
export function headText(text: string, size: number, opts: Partial<TextStyleOptions> = {}): Text {
  const style = new TextStyle({
    fontFamily: FONT_HEAD,
    fontSize: size,
    fill: gold(),
    stroke: { color: 0x1a0d06, width: Math.max(2, size * 0.12), join: 'round' },
    dropShadow: { color: 0x000000, alpha: 0.75, blur: size * 0.12, distance: size * 0.06, angle: Math.PI / 2 },
    letterSpacing: size * 0.02,
    ...opts,
  });
  const t = new Text({ text: text.toUpperCase(), style });
  t.anchor.set(0.5);
  return t;
}

/** Big number (HP, mana, damage). */
export function numText(text: string | number, size: number, color: number = 0xffffff, stroke = 0x120a07): Text {
  const t = new Text({
    text: String(text),
    style: {
      fontFamily: FONT_HEAD,
      fontSize: size,
      fill: color,
      stroke: { color: stroke, width: Math.max(3, size * 0.16), join: 'round' },
      dropShadow: { color: 0x000000, alpha: 0.6, blur: 2, distance: size * 0.05, angle: Math.PI / 2 },
    },
  });
  t.anchor.set(0.5);
  return t;
}

export function bodyText(text: string, size: number, color: number = C.text, opts: Partial<TextStyleOptions> = {}): Text {
  const t = new Text({
    text,
    style: { fontFamily: FONT_BODY, fontSize: size, fill: color, fontWeight: '500', lineHeight: size * 1.15, ...opts },
  });
  return t;
}
