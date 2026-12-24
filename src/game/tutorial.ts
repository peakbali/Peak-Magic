// First battle tutorial (Khen 2026-12-24): the first fight of a new player is
// a real one, against the gentlest foe and with a chosen opening hand, and a
// coach points at one thing at a time. Pure rules and texts; the drawing is in
// src/ui/BattleCoach.ts.

import { trailRune, completesMatch } from './trail';
import type { CardInst } from './engine';
import type { Meta } from './meta';
import type { RunState } from './run';

/** The foe of the tutorial fight: 1 damage on turn 1. */
export const TUTORIAL_ENEMY = 'grumpy_muffin';
/**
 * The first hand, in draw order: Basic Attack (free) and both Wards spend the
 * 2 mana of turn 1 exactly, and the two Wards make a Double on the Rune Trail.
 */
export const TUTORIAL_HAND = ['000', '002', '002'];

export type TutorialStep = 'intent' | 'attack' | 'ward' | 'trail' | 'match' | 'end' | 'mana' | 'finish';

/** What the coach needs to know about the fight. */
export interface TutorialView {
  turn: number;
  /** Cards in hand that can be played right now. */
  playable: CardInst[];
  /** Your Rune Trail. */
  trail: string[];
}

/** The next thing to teach, and the one card it is about. Steps the hand cannot show are passed over; null = all done. */
export function nextTutorialStep(done: ReadonlySet<TutorialStep>, v: TutorialView): { step: TutorialStep; uid?: number } | null {
  if (v.turn <= 1) {
    if (!done.has('intent')) return { step: 'intent' };
    const attack = !done.has('attack') && v.playable.find((c) => c.def.type === 'spell');
    if (attack) return { step: 'attack', uid: attack.uid };
    const ward = !done.has('ward') && v.playable.find((c) => c.def.type === 'ward');
    if (ward) return { step: 'ward', uid: ward.uid };
    const match = !done.has('match') && v.playable.find((c) => completesMatch(v.trail, trailRune(c.def) ?? ''));
    if (match) return done.has('trail') ? { step: 'match', uid: match.uid } : { step: 'trail' };
    return { step: 'end' };
  }
  if (!done.has('mana')) return { step: 'mana' };
  return done.has('finish') ? null : { step: 'finish' };
}

/** A few playful words per step (Khen: keep on-screen text brief). */
export function tutorialText(step: TutorialStep, o: { damage: number; card: string; cost: number; foe: string; double: boolean }): string {
  switch (step) {
    case 'intent':
      return o.damage > 0 ? `Its next move: ${o.damage} damage. Rude!` : 'Its next move shows here.';
    case 'attack':
      return `Drag ${o.card} up to cast it!`;
    case 'ward':
      return `${o.card} costs ${o.cost} mana. Its Block soaks up hits.`;
    case 'trail':
      return 'Each card leaves a rune here. Two alike make a Double!';
    case 'match':
      return `Match the rune. Cast ${o.card} again!`;
    case 'end':
      return o.double ? 'A Double! End your turn to fire it.' : 'All done? End your turn.';
    case 'mana':
      return 'More mana every turn. Leftovers carry over.';
    case 'finish':
      return `Tap a card to read it. Now go beat the ${o.foe}!`;
  }
}

/** A player who has never finished a run, beaten a foe or done (or skipped) the tutorial. */
export function needsTutorial(m: Meta): boolean {
  return !m.tutorialDone && m.history.length === 0 && Object.keys(m.beaten).length === 0;
}

/** Whether this run's fight at `node` is the tutorial: only a normal foe of a normal run's first Year. */
export function isTutorialFight(run: RunState, node: number, m: Meta): boolean {
  return !run.daily && !run.corrupted && (run.act ?? 1) === 1 && run.map[node]?.kind === 'fight' && needsTutorial(m);
}
