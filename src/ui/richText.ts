// Card text with statuses and keywords drawn as icons: "Apply 2 Burn." shows
// "Apply 2 [fire]." Each icon remembers its key so a screen can make it
// tappable to explain it (see glossary()).

import { CanvasTextMetrics, Container, Sprite, Text, TextStyle, type TextStyleOptions } from 'pixi.js';
import { KEYWORDS, STATUSES } from '../game/data';
import { has, iconFor } from './assets';

export interface IconHit {
  key: string;
  sprite: Sprite;
}

/** Name shown on cards -> status or keyword id ("Foresight" -> foresight). */
const BY_NAME: Record<string, string> = {};
for (const [k, v] of Object.entries(KEYWORDS)) BY_NAME[v.name.toLowerCase()] = k;
for (const [k, v] of Object.entries(STATUSES)) BY_NAME[v.name.toLowerCase()] = k;
const NAMES = Object.keys(BY_NAME).sort((a, b) => b.length - a.length);
const RE = new RegExp(`\\b(${NAMES.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'gi');

/** Has a drawn icon (the rest stay as words). */
function iconKey(name: string): string | null {
  const k = BY_NAME[name.toLowerCase()];
  return k && has(`icon_${k}`) ? k : null;
}

/** Title and description for a status or keyword id. */
export function glossary(key: string): { name: string; text: string; kind: 'buff' | 'debuff' | 'keyword' } {
  const s = STATUSES[key];
  if (s) return { name: s.name, text: s.text, kind: s.kind === 'debuff' ? 'debuff' : 'buff' };
  const k = KEYWORDS[key];
  return { name: k?.name ?? key, text: k?.text ?? '', kind: 'keyword' };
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

/**
 * Lays out text centred in lines of at most `width`, with icons in place of
 * status and keyword names. The container's (0,0) is its top-left; read
 * `.icons` for the icon sprites.
 */
export function richText(text: string, width: number, style: TextStyleOptions, resolution = 2): Container & { icons: IconHit[] } {
  const box = new Container() as Container & { icons: IconHit[] };
  box.icons = [];
  const st = new TextStyle({ ...style, wordWrap: false, align: 'left' });
  const size = Number(style.fontSize ?? 26);
  const lh = Number(style.lineHeight ?? size * 1.15);
  const iconW = size * 1.45;
  const space = CanvasTextMetrics.measureText(' ', st).width;
  const measure = (s: string): number => CanvasTextMetrics.measureText(s, st).width;

  // words and icons; punctuation right after a name sticks to its icon
  const items: Item[] = [];
  for (const part of text.split(/\s+/).filter(Boolean)) {
    let last = 0;
    for (const m of part.matchAll(RE)) {
      const k = iconKey(m[1]);
      if (!k) continue;
      if (m.index! > last) items.push({ word: part.slice(last, m.index) });
      items.push({ icon: k });
      last = m.index! + m[1].length;
    }
    if (last < part.length) items.push({ word: part.slice(last) });
    items.push({ word: ' ' });
  }
  items.pop();

  // group into tokens that must stay together (no break between icon and its "." )
  const tokens: Item[][] = [[]];
  for (const it of items) {
    if ('word' in it && it.word === ' ') tokens.push([]);
    else tokens[tokens.length - 1].push(it);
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

  lines.forEach((line, li) => {
    const lineW = line.reduce((w, t, i) => w + tokW(t) + (i ? space : 0), 0);
    let x = (width - lineW) / 2;
    const y = li * lh;
    let run = '';
    let runX = x;
    const flush = (): void => {
      if (!run) return;
      const t = new Text({ text: run, style: st, resolution });
      t.position.set(runX, y + (lh - size * 1.2) / 2);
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
          s.position.set(x + iconW / 2, y + lh / 2);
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
  });
  return box;
}
