// Wand active skills (Khen 2026-12-21): every wand keeps its passive and also
// has one active skill, used from the map. One charge per Year: it comes back
// when the next Year (or Graduation) starts. "Next fight" skills wait in
// run.wandBuff and go into the next battle's fight-start effects.

import { BASE_RUNES, addMaterials, rollMaterials } from './craft';
import { rng } from './engine';
import type { Op } from './types';
import { WAND_BY_ID, type WandActive } from './meta';
import { rollPotion } from './potions';
import { actOf, addPotion, beltFull, removeCard, type RunState } from './run';

export function wandActive(run: RunState): WandActive | undefined {
  return WAND_BY_ID[run.wand ?? '']?.active;
}

/** The skill can be used this Year (not used yet since the Year started). */
export function wandCharged(run: RunState): boolean {
  return !!wandActive(run) && run.wandUsed !== actOf(run);
}

/** Why it can't be used right now ('' = it can). */
export function wandBlocked(run: RunState): string {
  const a = wandActive(run);
  if (!a) return 'No skill';
  if (!wandCharged(run)) return 'Used this Year';
  if (a.kind === 'fight' && run.wandBuff) return 'Already ready';
  if (a.kind === 'potion' && beltFull(run)) return 'Potion belt full';
  if (a.kind === 'remove' && run.deck.length <= 1) return 'Deck too small';
  if ((a.kind === 'heal' || a.kind === 'heal_pct') && run.hp >= run.maxHp) return 'HP is full';
  return '';
}

/** What the skill did, for a short toast. */
export interface WandResult {
  text: string;
}

/**
 * Uses the skill. `removeIndex` is the deck card to take out (Prune).
 * Returns null when it can't be used.
 */
export function useWandSkill(run: RunState, removeIndex?: number): WandResult | null {
  const a = wandActive(run);
  if (!a || wandBlocked(run)) return null;
  const r = rng((run.seed ^ (actOf(run) * 7919) ^ (run.path.length * 131)) >>> 0);
  let text = '';
  switch (a.kind) {
    case 'heal':
    case 'heal_pct': {
      const amount = a.kind === 'heal' ? a.amount ?? 0 : Math.ceil((run.maxHp * (a.amount ?? 0)) / 100);
      const before = run.hp;
      run.hp = Math.min(run.maxHp, run.hp + amount);
      text = `+${run.hp - before} HP`;
      break;
    }
    case 'gold':
      run.gold += a.amount ?? 0;
      text = `+${a.amount} gold`;
      break;
    case 'potion':
      if (!addPotion(run, rollPotion(r))) return null;
      text = 'Potion added';
      break;
    case 'mats': {
      const mats = rollMaterials(run, a.amount ?? 1, r);
      addMaterials(run, mats);
      text = `+${mats.length} materials`;
      break;
    }
    case 'remove':
      if (removeIndex === undefined || removeIndex < 0 || removeIndex >= run.deck.length) return null;
      removeCard(run, removeIndex);
      text = 'Card removed';
      break;
    case 'rune': {
      const rune = BASE_RUNES[Math.floor(r() * BASE_RUNES.length)];
      run.runes[rune.id] = (run.runes[rune.id] ?? 0) + 1;
      text = `${rune.name} rune crafted`;
      break;
    }
    case 'fight':
      run.wandBuff = true;
      text = 'Ready for the next fight';
      break;
  }
  run.wandUsed = actOf(run);
  return { text };
}

/** Fight-start effects the next battle gets from a "next fight" skill. */
export function wandBuffOps(run: RunState): Op[] {
  const a = wandActive(run);
  return run.wandBuff && a?.kind === 'fight' ? a.ops ?? [] : [];
}
