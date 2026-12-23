// Rune Trail (Khen 2026-12-22): every card you play adds its left rune to a
// short trail (the latest 3 stay). When your turn ends the trail fires and
// empties: a pair gives that rune's small effect, three of a kind the big one.
// Pure rules and texts; the numbers are in data/rune_trail.json.

import trailJson from '../../data/rune_trail.json';
import runesJson from '../../data/runes.json';
import type { CardDef, Op } from './types';

export type TrailSize = 'small' | 'big';

interface TrailEffect {
  small: Op[];
  big: Op[];
  /** This size works once a fight; after that the other one fires instead. */
  once_per_fight?: TrailSize;
}

interface TrailConfig {
  slots: number;
  effects: Record<string, TrailEffect>;
  cards: Record<string, string>;
  origins: Record<string, string>;
  types: Record<string, string>;
}

export const TRAIL = trailJson as unknown as TrailConfig;

const HOUSE_RUNE: Record<string, string> = Object.fromEntries(
  (runesJson as unknown as { id: string; house: string | null }[]).filter((r) => r.house).map((r) => [r.house as string, r.id]),
);

/** The rune a card adds to the trail: its left rune, or the one its card, origin, house or type stands for. Jinxes and tokens add none. */
export function trailRune(def: CardDef): string | undefined {
  if (def.runes?.length) return def.runes[0];
  if (def.type === 'jinx' || def.keywords.includes('jinx') || def.id.startsWith('fam_')) return undefined;
  const id = def.id.split('@')[0].replace(/\+$/, '');
  return TRAIL.cards[id] ?? TRAIL.origins[def.origin ?? ''] ?? HOUSE_RUNE[def.house] ?? TRAIL.types[def.type];
}

/** The trail after one more rune: the oldest drops off past the last slot. */
export function pushRune(trail: string[], rune: string): string[] {
  return [...trail, rune].slice(-TRAIL.slots);
}

export interface TrailMatch {
  rune: string;
  size: TrailSize;
}

/** What the trail would fire now: three of a kind is big, any pair small, otherwise nothing. */
export function trailMatch(trail: string[]): TrailMatch | null {
  let best: { rune: string; n: number } | null = null;
  for (const rune of new Set(trail)) {
    const n = trail.filter((r) => r === rune).length;
    if (n >= 2 && (!best || n > best.n)) best = { rune, n };
  }
  return best && { rune: best.rune, size: best.n >= 3 ? 'big' : 'small' };
}

/** True when `rune` played next would make a new match: a pair, or a pair into three. */
export function completesMatch(trail: string[], rune: string): boolean {
  const now = trailMatch(trail);
  const next = trailMatch(pushRune(trail, rune));
  return next?.rune === rune && (now?.rune !== rune || now.size !== next.size);
}

/** The match that really fires, once a used-up once-per-fight effect steps down (Time's Stun). */
export function trailFires(trail: string[], used: ReadonlySet<string>): TrailMatch | null {
  const m = trailMatch(trail);
  if (m && used.has(m.rune) && TRAIL.effects[m.rune]?.once_per_fight === m.size) return { ...m, size: m.size === 'big' ? 'small' : 'big' };
  return m;
}

export function trailOps(m: TrailMatch): Op[] {
  return TRAIL.effects[m.rune]?.[m.size] ?? [];
}

const plural = (n: number, w: string): string => `${n} ${w}${n === 1 ? '' : 's'}`;

/** An effect in a few words, made from its ops ("3 Burn", "10 damage, 3 Paralyze"). `name` turns a status id into its display name. */
export function trailText(ops: Op[], name: (status: string) => string): string {
  return ops
    .map((o) => {
      const n = Number(o.amount ?? 0);
      switch (o.op) {
        case 'block':
          return `${n} Block`;
        case 'armor':
          return `${n} Armor`;
        case 'heal':
          return `Heal ${n}`;
        case 'hit':
          return `${n} damage`;
        case 'draw':
          return `Draw ${n}`;
      }
      switch (o.status) {
        case 'draw_next':
          return `Next turn: draw ${plural(n, 'card')}`;
        case 'mana_next':
          return `Next turn: ${n} mana`;
        case 'discount_next':
          return `Next turn: first card costs ${n} less`;
        case 'fury_next':
          return `Next turn: ${n} ${name('fury')}`;
        case 'stun':
          return name('stun');
      }
      return `${n} ${name(o.status ?? o.op)}`;
    })
    .join(', ');
}
