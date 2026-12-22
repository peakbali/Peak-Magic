// Card text with statuses and keywords drawn as icons: "Apply 2 Burn." shows
// "Apply 2 [fire]." Each icon remembers its key so a screen can make it
// tappable to explain it (see glossary()).

import { CanvasTextMetrics, Color, Container, Rectangle, Sprite, Text, TextStyle, type ColorSource, type TextStyleOptions } from 'pixi.js';
import { KEYWORDS, STATUSES } from '../game/data';
import { has, iconFor } from './assets';
import { showGloss } from './gloss';
import { FONT_BODY } from './theme';

export interface IconHit {
  key: string;
  sprite: Sprite;
}

/** An icon's drawn square in the text box: centre, half size, and the line band it sits in. */
export interface IconBox {
  cx: number;
  cy: number;
  half: number;
  line: number;
  top: number;
  bottom: number;
}

/**
 * Tap boxes (in the text box's space) for icons laid out in lines: each is its
 * icon plus a margin, cut at the midpoint to a neighbour on the same line and
 * kept inside its own line band, so no two boxes ever overlap.
 */
export function iconHitRects(icons: IconBox[], pad: number): { x: number; y: number; w: number; h: number }[] {
  return icons.map((b, i) => {
    let left = b.cx - b.half - pad;
    let right = b.cx + b.half + pad;
    const prev = icons[i - 1];
    const next = icons[i + 1];
    if (prev && prev.line === b.line) left = Math.max(left, (prev.cx + prev.half + b.cx - b.half) / 2);
    if (next && next.line === b.line) right = Math.min(right, (b.cx + b.half + next.cx - next.half) / 2);
    const top = Math.max(b.cy - b.half - pad, b.top);
    const bottom = Math.min(b.cy + b.half + pad, b.bottom);
    return { x: left, y: top, w: right - left, h: bottom - top };
  });
}

/** Name shown on cards -> status or keyword id ("Foresight" -> foresight). */
const BY_NAME: Record<string, string> = {};
for (const [k, v] of Object.entries(KEYWORDS)) BY_NAME[v.name.toLowerCase()] = k;
for (const [k, v] of Object.entries(STATUSES)) BY_NAME[v.name.toLowerCase()] = k;
// Names match as written ("Burn", not "burn" in "burn, melt"); armor and block
// also match in lower case, as card texts write them that way.
const NAMES = [
  ...Object.values(KEYWORDS).map((v) => v.name),
  ...Object.values(STATUSES).map((v) => v.name),
  'armor',
  'block',
].sort((a, b) => b.length - a.length);
const NAME_ALT = NAMES.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[ \\u00a0]')).join('|');
// two-word names ("First Cast") also match with a no-break space, which richText puts in so they stay one token
const RE = new RegExp(
  `\\b(${NAME_ALT})\\b`,
  'g',
);

// "Mend 2." -> "2 Mend.": a status or keyword followed by its amount. Not when
// another name follows the number ("Vanish 1 Jinx" is a count of cards).
const AFTER = new RegExp(`\\b(${NAME_ALT})[ \\u00a0]+(\\d+)\\b(?![ \\u00a0]+(?:${NAME_ALT})\\b)`, 'g');

/** Puts each amount before its status or keyword ("Thorns 1." -> "1 Thorns."), so the number always sits in front of its icon. */
export function numbersFirst(text: string, hasIcon: (name: string) => boolean = (n) => !!iconKey(n)): string {
  return text.replace(AFTER, (m, name: string, n: string) => (hasIcon(name) ? `${n} ${name}` : m));
}

/** A card's text as shown: a Ritual card's HP cost sits before its Ritual icon ("Ritual. Deal 9 damage." -> "3 Ritual. Deal 9 damage."). */
export function cardText(def: { text: string; hp_cost?: number }): string {
  return def.hp_cost ? def.text.replace(/^Ritual\b/, `${def.hp_cost} Ritual`) : def.text;
}

/** Has a drawn icon (the rest stay as words). */
function iconKey(name: string): string | null {
  const k = BY_NAME[name.toLowerCase().replace(/\u00a0/g, ' ')];
  return k && has(`icon_${k}`) ? k : null;
}

/** Title and description for a status or keyword id. */
export function glossary(key: string): { name: string; text: string; kind: 'buff' | 'debuff' | 'keyword' } {
  const s = STATUSES[key];
  if (s) return { name: s.name, text: s.text, kind: s.kind === 'debuff' ? 'debuff' : 'buff' };
  const k = KEYWORDS[key];
  return { name: k?.name ?? key, text: k?.text ?? '', kind: 'keyword' };
}

/** Every status and keyword a card uses: named in its text, its keywords, and the statuses its effects give. */
export function cardKeys(def: { text: string; keywords: string[]; effects: { op: string; status?: string }[] }): string[] {
  const keys = textKeys(def.text);
  for (const k of def.keywords) if (KEYWORDS[k] && has(`icon_${k}`) && !keys.includes(k)) keys.push(k);
  for (const o of def.effects) {
    const k = o.op === 'apply' || o.op === 'gain' ? o.status : o.op === 'block' || o.op === 'armor' || o.op === 'foresight' ? o.op : undefined;
    if (k && (STATUSES[k] || KEYWORDS[k]) && has(`icon_${k}`) && !keys.includes(k)) keys.push(k);
  }
  return keys;
}

/** Status and keyword ids a card text mentions, in order (each once). */
export function textKeys(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(RE)) {
    const k = iconKey(m[1]);
    if (k && !out.includes(k)) out.push(k);
  }
  return out;
}

type Item = { icon: string } | { word: string; red?: boolean } | { gap: number };

/** The HP number in front of a Ritual icon: a deep red on parchment, a lighter one on dark panels. */
const RITUAL_RED = { onLight: 0xc8141c, onDark: 0xff5a50 };

export interface RichOpts {
  align?: 'left' | 'center';
  /** Icons open their explanation when tapped (default true). */
  tap?: boolean;
}

/**
 * Lays out text in lines of at most `width` (centred unless align is left), with
 * icons in place of status and keyword names. The container's (0,0) is its
 * top-left; read `.icons` for the icon sprites. Tapping an icon explains it.
 */
export function richText(text: string, width: number, style: TextStyleOptions, resolution = 2, opts: RichOpts = {}): Container & { icons: IconHit[] } {
  const box = new Container() as Container & { icons: IconHit[] };
  box.icons = [];
  // an undefined key (fontStyle: undefined) would make the canvas font string invalid
  style = Object.fromEntries(Object.entries(style).filter(([, v]) => v !== undefined)) as TextStyleOptions;
  const st = new TextStyle({ ...style, wordWrap: false, align: 'left' });
  const size = Number(style.fontSize ?? 26);
  const lh = Number(style.lineHeight ?? size * 1.15);
  const iconW = size * 1.45;
  const center = (opts.align ?? 'center') === 'center';
  const space = CanvasTextMetrics.measureText(' ', st).width;
  const measure = (s: string): number => CanvasTextMetrics.measureText(s, st).width;
  let y = 0;

  // the amount sits right in front of its icon and never wraps away from it
  const glue = size * 0.12;
  const boxes: IconBox[] = [];
  const sprites: Sprite[] = [];
  let lineNo = 0;
  // dark text means a light background
  const ink = new Color((style.fill as ColorSource | undefined) ?? 0);
  const red = (ink.red + ink.green + ink.blue) / 3 < 0.4 ? RITUAL_RED.onLight : RITUAL_RED.onDark;
  for (const para of numbersFirst(text).replace(RE, (m) => m.replace(/ /g, '\u00a0')).split('\n')) {
    // words and icons; punctuation right after a name sticks to its icon
    const tokens: Item[][] = [];
    for (const part of para.split(/[ \t]+/).filter(Boolean)) {
      const tok: Item[] = [];
      let last = 0;
      for (const m of part.matchAll(RE)) {
        const k = iconKey(m[1]);
        if (!k) continue;
        if (m.index! > last) tok.push({ word: part.slice(last, m.index) });
        tok.push({ icon: k });
        last = m.index! + m[1].length;
      }
      if (last < part.length) tok.push({ word: part.slice(last) });
      // "3" then "[Block]." -> one token "3 [Block]."
      const prev = tokens[tokens.length - 1];
      if (prev && prev.length === 1 && 'word' in prev[0] && /^[+-]?\d+$/.test(prev[0].word) && 'icon' in tok[0]) {
        if (tok[0].icon === 'ritual') prev[0].red = true;
        prev.push({ gap: glue }, ...tok);
      } else tokens.push(tok);
    }
    // "Apply" then "3 [Burn]." -> one token, so a line never ends on the verb with
    // its amount and icon starting the next line ("Apply / 3 [Burn].")
    for (let i = tokens.length - 1; i > 0; i--) {
      const t = tokens[i];
      const prev = tokens[i - 1];
      const amountIcon = t.length > 2 && 'word' in t[0] && /^[+-]?\d+$/.test(t[0].word) && 'gap' in t[1];
      if (amountIcon && prev.length === 1 && 'word' in prev[0] && /^[A-Za-z]+$/.test(prev[0].word)) {
        tokens.splice(i - 1, 2, [...prev, { gap: space }, ...t]);
      }
    }
    const tokW = (t: Item[]): number => t.reduce((w, it) => w + ('icon' in it ? iconW : 'gap' in it ? it.gap : measure(it.word)), 0);

    const wrap = (maxW: number): Item[][][] => {
      const out: Item[][][] = [[]];
      let lw = 0;
      for (const t of tokens) {
        const w = tokW(t);
        const line = out[out.length - 1];
        if (line.length && lw + space + w > maxW) {
          out.push([t]);
          lw = w;
        } else {
          lw += (line.length ? space : 0) + w;
          line.push(t);
        }
      }
      return out;
    };
    const lineW = (l: Item[][]): number => l.reduce((w, t, i) => w + tokW(t) + (i ? space : 0), 0);
    let lines = wrap(width);
    if (center && lines.length > 1 && lineW(lines[lines.length - 1]) < 0.4 * Math.max(...lines.map(lineW))) {
      // centred text ending on a lone word or two: take the narrowest width that
      // still needs as many lines, so the lines come out even
      let lo = width * 0.4;
      let hi = width;
      for (let i = 0; i < 12; i++) {
        const mid = (lo + hi) / 2;
        if (wrap(mid).length > lines.length) lo = mid;
        else hi = mid;
      }
      lines = wrap(hi);
    }

    for (const line of lines) {
      const hasIcon = line.some((t) => t.some((it) => 'icon' in it));
      const h = hasIcon ? Math.max(lh, iconW * 0.95) : lh;
      let x = center ? (width - lineW(line)) / 2 : 0;
      let run = '';
      let runX = x;
      const flush = (fill = style.fill): void => {
        if (!run) return;
        const t = new Text({ text: run, style: { ...style, fill, wordWrap: false, align: 'left' }, resolution });
        t.position.set(runX, y + (h - size * 1.2) / 2);
        // inside a tappable screen Pixi hit-tests every child: a word drawn after an
        // icon would otherwise swallow taps on the icon's edge
        t.eventMode = 'none';
        box.addChild(t);
        run = '';
      };
      line.forEach((tok, ti) => {
        if (ti) {
          if (!run) runX = x;
          run += ' ';
          x += space;
        }
        for (const it of tok) {
          if ('icon' in it) {
            flush();
            const s = new Sprite(iconFor(it.icon));
            s.anchor.set(0.5);
            s.width = s.height = iconW;
            s.position.set(x + iconW / 2, y + h / 2);
            boxes.push({ cx: x + iconW / 2, cy: y + h / 2, half: iconW / 2, line: lineNo, top: y, bottom: y + h });
            sprites.push(s);
            if (opts.tap !== false) {
              const key = it.icon;
              s.eventMode = 'static';
              s.cursor = 'pointer';
              s.on('pointertap', (e) => {
                e.stopPropagation();
                showGloss(key);
              });
            }
            box.addChild(s);
            box.icons.push({ key: it.icon, sprite: s });
            x += iconW;
          } else if ('gap' in it) {
            flush();
            x += it.gap;
          } else {
            if (it.red) flush();
            if (!run) runX = x;
            run += it.word;
            x += measure(it.word);
            if (it.red) flush(red);
          }
        }
      });
      flush();
      y += h;
      lineNo++;
    }
  }
  // each icon's tap box is its own (in the sprite's scaled space); screens that
  // make icons tappable later keep these boxes
  iconHitRects(boxes, iconW * 0.25).forEach((r, i) => {
    const s = sprites[i];
    const b = boxes[i];
    const kx = s.scale.x || 1;
    const ky = s.scale.y || 1;
    s.hitArea = new Rectangle((r.x - b.cx) / kx, (r.y - b.cy) / ky, r.w / kx, r.h / ky);
  });
  return box;
}

/** Like bodyText, but statuses and keywords are tappable icons. (0,0) is the top-left. */
export function richBody(
  text: string,
  size: number,
  color: number,
  opts: { wordWrapWidth?: number; align?: 'left' | 'center'; fontWeight?: TextStyleOptions['fontWeight']; fontStyle?: TextStyleOptions['fontStyle']; lineHeight?: number } = {},
): Container & { icons: IconHit[] } {
  return richText(
    text,
    opts.wordWrapWidth ?? 2000,
    { fontFamily: FONT_BODY, fontSize: size, fill: color, fontWeight: opts.fontWeight ?? '500', fontStyle: opts.fontStyle, lineHeight: opts.lineHeight ?? size * 1.15 },
    2,
    { align: opts.align ?? 'left' },
  );
}
