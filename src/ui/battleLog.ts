/**
 * Battle history text: turns the engine's per-round log into short lines for
 * the popup that opens when you tap the enemy. Pure, so it can be unit tested
 * without Pixi.
 */
import type { DmgTally, RoundLog } from '../game/engine';

const LABEL: Record<string, string> = {
  spell: 'Spells',
  attack: 'Attack',
  poison: 'Poison',
  burn: 'Burn',
  bleed: 'Bleed',
  ritual: 'Ritual',
  spirit: 'Hearth Spirit',
  familiar: 'Familiar',
  thorns: 'Thorns',
  potion: 'Potion',
  mastery: 'Mastery',
  trail: 'Rune Trail',
};

/** Order the sources are listed in: direct damage first, then statuses, then costs. */
const ORDER = ['spell', 'attack', 'spirit', 'familiar', 'potion', 'mastery', 'trail', 'thorns', 'poison', 'burn', 'bleed', 'cursed', 'ritual'];

export function dmgLabel(kind: string): string {
  return LABEL[kind] ?? kind.charAt(0).toUpperCase() + kind.slice(1);
}

export function dmgTotal(t: DmgTally): number {
  return Object.values(t).reduce((a, v) => a + v.dmg, 0);
}

/**
 * "14 (3 blocked): Spells 9, Poison 3, Burn 2". Block and Armor soak is shown
 * once for the total; sources with 0 damage are left out. "none" when nothing hit.
 */
export function dmgLine(t: DmgTally): string {
  const kinds = Object.keys(t)
    .filter((k) => t[k].dmg > 0)
    .sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
  if (!kinds.length) return 'none';
  const total = kinds.reduce((a, k) => a + t[k].dmg, 0);
  const blocked = kinds.reduce((a, k) => a + t[k].blocked, 0);
  const head = blocked > 0 ? `${total} (${blocked} blocked)` : `${total}`;
  return `${head}: ${kinds.map((k) => `${dmgLabel(k)} ${t[k].dmg}`).join(', ')}`;
}

/** "Zap, Ward x2, Basic Attack" (repeats folded, first-played order kept), or "nothing". */
export function castLine(r: RoundLog): string {
  const names = [...r.cards, ...r.potions];
  if (!names.length) return 'nothing';
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts].map(([n, k]) => (k > 1 ? `${n} x${k}` : n)).join(', ');
}

/** True when a round has anything worth showing yet. */
export function hasActivity(r: RoundLog): boolean {
  return r.cards.length + r.potions.length + r.enemy.length > 0 || dmgTotal(r.toEnemy) + dmgTotal(r.toPlayer) > 0;
}
