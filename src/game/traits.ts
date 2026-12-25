// Enemy status traits (Khen 2026-12-17): a Resist (half) and a Prone (double)
// status on every normal foe, a Resist on elites, a Resist and a Prone on the
// Year bosses, and Cleverdore's Prone Cursed plus Fast Recovery. The engine and every screen read them from here.

import { STATUSES } from './data';

/** Statuses an enemy can Resist (half) or be Prone to (double). */
export const RESISTABLE = new Set(['burn', 'poison', 'bleed', 'weak', 'exposed', 'paralyze', 'cursed']);
/** Statuses Fast Recovery shrinks each turn. */
export const FAST_RECOVERY = ['burn', 'poison', 'bleed'];

interface TraitDef {
  resist?: string;
  prone?: string;
  fast_recovery?: boolean;
}

/** Stacks that land after a Resist (half, rounded up) or Prone (double). Bleed stacks never change. */
export function resistStacks(def: TraitDef, s: string, n: number): number {
  if (s === 'bleed' || !RESISTABLE.has(s)) return n;
  if (def.resist === s) return Math.ceil(n / 2);
  if (def.prone === s) return n * 2;
  return n;
}

/** Bleed damage per stack: 2, or 1 when resisted, 4 when prone. */
export function bleedPerStack(def?: TraitDef): number {
  if (def?.resist === 'bleed') return 1;
  if (def?.prone === 'bleed') return 4;
  return 2;
}

/** Fast Recovery: what a Burn, Poison or Bleed stack becomes at the end of the turn: it loses a third, rounded up (6 -> 4, 5 -> 3, 1 -> 0). */
export function fastRecover(n: number): number {
  return Math.max(0, n - Math.ceil(n / 3));
}

export interface EnemyTrait {
  kind: 'resist' | 'prone' | 'fast';
  /** The status icon to show. */
  icon: string;
  /** Short label for chips and lists. */
  label: string;
  /** Tooltip title and text. */
  title: string;
  text: string;
}

const nameOf = (s: string): string => STATUSES[s]?.name ?? s;

/** The enemy's traits, in display order: Resist, Prone, Fast Recovery. */
export function enemyTraits(def: TraitDef): EnemyTrait[] {
  const out: EnemyTrait[] = [];
  if (def.resist) {
    const n = nameOf(def.resist);
    out.push({
      kind: 'resist',
      icon: def.resist,
      label: `Resist ${n}`,
      title: `Resist ${n}`,
      text:
        def.resist === 'bleed'
          ? 'Resist = half damage. Bleed on it deals 1 per stack instead of 2.'
          : `Resist = half damage. ${n} lands on it at half the stacks, rounded up.`,
    });
  }
  if (def.prone) {
    const n = nameOf(def.prone);
    out.push({
      kind: 'prone',
      icon: def.prone,
      label: `Prone ${n}`,
      title: `Prone ${n}`,
      text:
        def.prone === 'bleed'
          ? 'Prone = twice damage. Bleed on it deals 4 per stack instead of 2.'
          : def.prone === 'cursed'
            ? 'Prone = twice damage. Cursed lands on him at double the stacks: 4 HP and max HP per Cursed instead of 2.'
            : `Prone = twice damage. ${n} lands on it at double the stacks.`,
    });
  }
  if (def.fast_recovery)
    out.push({
      kind: 'fast',
      icon: 'mend',
      label: 'Fast Recovery',
      title: 'Fast Recovery',
      text: 'Burn, Poison and Bleed on him lose a third of their stacks at the end of each of his turns, rounded up (Poison 6 becomes 4, 5 becomes 3). A stack of 1 drops to 0.',
    });
  return out;
}
