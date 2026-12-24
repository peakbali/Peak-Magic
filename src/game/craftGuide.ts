// First craft guide (Khen 2026-12-24): the first time a new player's materials
// can become a spell, a coach walks them from the map's book button through the
// Spellbook: make a rune, pick two, combine. Pure rules and texts; the drawing
// is src/ui/BattleCoach.ts, shown by MapScene and Spellbook.

import { RUNE_BY_ID, SPELL_TOTAL, canCombine, canCraftRune, craftAllRunes, practicing, runRunes, spellbook } from './craft';
import { updateMeta, type Meta } from './meta';
import type { RunState } from './run';

export type CraftGuideStep = 'open' | 'rune' | 'first' | 'second' | 'combine' | 'finish';

/** A player who has never crafted a spell nor finished (or skipped) the guide. The Daily has no gathering, so it never teaches there. */
export function needsCraftGuide(run: RunState, m: Meta): boolean {
  return !run.daily && !run.corrupted && (practicing() || !m.craftGuideDone) && !spellbook().some((id) => id.startsWith('sp_'));
}

/** Finished or skipped: it never shows again (the ?craft test page saves nothing). */
export function finishCraftGuide(): void {
  if (!practicing()) updateMeta((m) => ({ ...m, craftGuideDone: true }));
}

const held = (run: RunState): number => Object.values(run.runes).reduce((n, k) => n + k, 0);

/** Two runes in hand, counting the ones the pouch can make now: enough for a first spell. */
export function canMakeFirstSpell(run: RunState): boolean {
  if (held(run) >= 2) return true;
  const trial = structuredClone(run);
  craftAllRunes(trial);
  return held(trial) >= 2;
}

/** The next thing to teach in the open Spellbook. `slots` = runes already in the Combine slots. null = nothing to show now. */
export function nextCraftStep(run: RunState, slots: string[], made: boolean): { step: CraftGuideStep; rune?: string } | null {
  if (made) return { step: 'finish' };
  if (slots.length === 2) return canCombine(run, slots[0], slots[1]) ? { step: 'combine' } : null;
  if (slots.length > 2 || !canMakeFirstSpell(run)) return null;
  if (held(run) >= 2) return { step: slots.length ? 'second' : 'first' };
  const rune = runRunes(run).find((r) => canCraftRune(run, r.id));
  return rune ? { step: 'rune', rune: rune.id } : null;
}

/** A few playful words per step (Khen: keep on-screen text brief). */
export function craftGuideText(step: CraftGuideStep, o: { rune?: string; known?: number } = {}): string {
  switch (step) {
    case 'open':
      return 'You can make a spell!\nOpen your Spellbook.';
    case 'rune':
      return `Turn materials into a rune.\nTap ${RUNE_BY_ID[o.rune ?? '']?.name ?? 'it'}!`;
    case 'first':
      return 'Two runes make a spell.\nPick one!';
    case 'second':
      return 'Now add another.';
    case 'combine':
      return 'What will it be? Find out!';
    case 'finish':
      return `It's in your deck!\n${SPELL_TOTAL - (o.known ?? 1)} more to discover.`;
  }
}
