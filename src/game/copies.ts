// Each card in the deck has its own uses, evolution and leading rune: two
// Infernos level up separately. run.copies runs alongside run.deck (same
// order). Cards pushed onto the deck get a fresh copy the next time anything
// reads it.

import type { CardCopy, RunState } from './run';

export function newCopy(run: RunState): CardCopy {
  run.copyN = (run.copyN ?? 0) + 1;
  return { n: run.copyN };
}

/**
 * The deck's copies, in deck order. An older save (copies shared uses and
 * evolution by card id) moves over here: every copy keeps the level and uses
 * its card had, so nothing already paid for is lost.
 */
export function copiesOf(run: RunState): CardCopy[] {
  if (!run.copies) {
    const evo = run.evo ?? {};
    const uses = run.uses ?? {};
    const seen = run.evoSeen ?? {};
    run.copies = run.deck.map((id) => {
      const c = newCopy(run);
      if (uses[id]) c.uses = uses[id];
      if (evo[id]) c.evo = { ...evo[id] };
      return c;
    });
    // offers already made carry over to every copy
    const moved: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(seen)) {
      if (k.includes('#')) moved[k] = v;
      else {
        const [id, stage] = k.split('@');
        run.deck.forEach((d, i) => {
          if (d === id) moved[`${id}#${run.copies![i].n}@${stage}`] = v;
        });
      }
    }
    if (run.evoSeen) run.evoSeen = moved;
    delete run.evo;
    delete run.uses;
  }
  const c = run.copies;
  while (c.length < run.deck.length) c.push(newCopy(run));
  if (c.length > run.deck.length) c.length = run.deck.length;
  return c;
}
