// Card text with statuses and keywords drawn as icons: "Apply 2 Burn." shows
// "Apply 2 [fire]." Each icon remembers its key so a screen can make it
// tappable to explain it (see glossary()).

import { CanvasTextMetrics, Container, Rectangle, Sprite, Text, TextStyle, type TextStyleOptions } from 'pixi.js';
import { KEYWORDS, STATUSES } from '../game/data';
import { has, iconFor } from './assets';
import { showGloss } from './gloss';
import { FONT_BODY } from './theme';

export interface IconHit {
  key: string;
  sprite: Sprite;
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
// two-word names ("First Cast") also match with a no-break space, which richText puts in so they stay one token
const RE = new RegExp(
  `\\b(${NAMES.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[ \\u00a0]')).join('|')})\\b`,
  'g',
);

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

type Item = { icon: string } | { word: string };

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

  for (const para of text.replace(RE, (m) => m.replace(/ /g, '\u00a0')).split('\n')) {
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
      tokens.push(tok);
    }
    const tokW = (t: Item[]): number => t.reduce((w, it) => w + ('icon' in it ? iconW : measure(it.word)), 0);

    const lines: Item[][][] = [[]];
    let lw = 0;
    for (const t of tokens) {
      const w = tokW(t);
      const line = lines[lines.length - 1];
      if (line.length && lw + space + w > width) {
        lines.push([t]);
        lw = w;
      } else {
        lw += (line.length ? space : 0) + w;
        line.push(t);
      }
    }

    for (const line of lines) {
      const hasIcon = line.some((t) => t.some((it) => 'icon' in it));
      const h = hasIcon ? Math.max(lh, iconW * 0.95) : lh;
      const lineW = line.reduce((w, t, i) => w + tokW(t) + (i ? space : 0), 0);
      let x = center ? (width - lineW) / 2 : 0;
      let run = '';
      let runX = x;
      const flush = (): void => {
        if (!run) return;
        const t = new Text({ text: run, style: { ...style, wordWrap: false, align: "left" }, resolution });
        t.position.set(runX, y + (h - size * 1.2) / 2);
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
            if (opts.tap !== false) {
              const key = it.icon;
              s.eventMode = 'static';
              s.cursor = 'pointer';
              s.hitArea = new Rectangle(-48, -48, 96, 96);
              s.on('pointertap', (e) => {
                e.stopPropagation();
                showGloss(key);
              });
            }
            box.addChild(s);
            box.icons.push({ key: it.icon, sprite: s });
            x += iconW;
          } else {
            if (!run) runX = x;
            run += it.word;
            x += measure(it.word);
          }
        }
      });
      flush();
      y += h;
    }
  }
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
