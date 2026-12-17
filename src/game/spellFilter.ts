// Library spell filters and sorting (pure, so it can be tested without Pixi).

import type { CardDef } from './types';

export type SpellSort = 'found' | 'name' | 'cost' | 'house' | 'mastery';
// M Level is the default (Khen 2026-12-17), so it comes first in the cycle
export const SORTS: [SpellSort, string][] = [
  ['mastery', 'M Level'],
  ['found', 'Found'],
  ['name', 'Name'],
  ['cost', 'Cost'],
  ['house', 'House'],
];

export interface SpellFilter {
  /** Any of these houses ('neutral' included). Empty = all. */
  houses: string[];
  /** Spells that use EVERY rune picked. Empty = all. */
  runes: string[];
  /** Any of these statuses. Empty = all. */
  statuses: string[];
}

export const HOUSE_ORDER = ['griffindale', 'ravencrest', 'huffleball', 'slytherwyn', 'neutral'];

/** The statuses offered as filters: debuffs on the enemy first, then your own buffs. */
export const STATUS_FILTERS = ['burn', 'poison', 'bleed', 'weak', 'exposed', 'frail', 'stun', 'paralyze', 'cursed', 'block', 'armor', 'mend', 'power', 'focus', 'bond'];

export function emptyFilter(): SpellFilter {
  return { houses: [], runes: [], statuses: [] };
}

export function filterCount(f: SpellFilter): number {
  return f.houses.length + f.runes.length + f.statuses.length;
}

/** Every status a spell applies or gives (Block and Armor count too), nested ops included. */
export function spellStatuses(def: CardDef): Set<string> {
  const out = new Set<string>();
  const walk = (x: unknown): void => {
    if (Array.isArray(x)) {
      for (const y of x) walk(y);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    if (o.op === 'block') out.add('block');
    if (o.op === 'armor') out.add('armor');
    if ((o.op === 'apply' || o.op === 'gain') && typeof o.status === 'string') out.add(o.status);
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v);
  };
  walk(def.effects);
  return out;
}

export function matchSpell(def: CardDef, f: SpellFilter): boolean {
  if (f.houses.length && !f.houses.includes(def.house)) return false;
  const runes = def.runes ?? [];
  if (f.runes.some((r) => !runes.includes(r))) return false;
  if (f.statuses.length) {
    const st = spellStatuses(def);
    if (!f.statuses.some((s) => st.has(s))) return false;
  }
  return true;
}

/**
 * The ids to show, in order. Found spells come first, sorted; unknown ones keep
 * their usual order at the end. While any filter is on, unknown spells are left
 * out, so a filter never gives away what an undiscovered spell is.
 */
export function filterSpells(ids: string[], found: Set<string>, f: SpellFilter, sort: SpellSort, def: (id: string) => CardDef | undefined, level: (id: string) => number = () => 0, xp: (id: string) => number = () => 0): string[] {
  const on = filterCount(f) > 0;
  const known = ids.filter((id) => found.has(id) && (!on || (def(id) && matchSpell(def(id)!, f))));
  const name = (id: string): string => def(id)?.name ?? id;
  const byName = (a: string, b: string): number => name(a).localeCompare(name(b));
  const house = (id: string): number => {
    const i = HOUSE_ORDER.indexOf(def(id)?.house ?? 'neutral');
    return i < 0 ? HOUSE_ORDER.length : i;
  };
  if (sort === 'name') known.sort(byName);
  else if (sort === 'cost') known.sort((a, b) => (def(a)?.cost ?? 0) - (def(b)?.cost ?? 0) || byName(a, b));
  else if (sort === 'house') known.sort((a, b) => house(a) - house(b) || byName(a, b));
  // Mastery level, highest first (M10 down to M0), then most XP, then name
  else if (sort === 'mastery') known.sort((a, b) => level(b) - level(a) || xp(b) - xp(a) || byName(a, b));
  if (on) return known;
  return [...known, ...ids.filter((id) => !found.has(id))];
}
