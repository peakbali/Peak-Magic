import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { CONFIG } from '../src/game/data';
import { migrateMeta } from '../src/game/meta';
import { newRun } from '../src/game/run';
import { TUTORIAL_ENEMY, TUTORIAL_HAND, isTutorialFight, needsTutorial, nextTutorialStep, tutorialText, type TutorialStep } from '../src/game/tutorial';

const HOUSE = CONFIG.house_starters.griffindale;
const fight = (seed: number, deck = [...CONFIG.starting_deck, HOUSE, 'sp_inferno', 'sp_rot']): Combat => {
  const c = new Combat(TUTORIAL_ENEMY, { seed, deck, opening: TUTORIAL_HAND });
  c.start();
  return c;
};
const step = (c: Combat, done: Set<TutorialStep>) => nextTutorialStep(done, { turn: c.turn, playable: c.hand.filter((k) => c.canPlay(k)), trail: c.trail.player });

/** Follows the coach until it has nothing more to teach; returns the steps seen. */
function follow(c: Combat): TutorialStep[] {
  const done = new Set<TutorialStep>();
  const seen: TutorialStep[] = [];
  for (let i = 0; i < 20; i++) {
    const s = step(c, done);
    if (!s) return seen;
    seen.push(s.step);
    done.add(s.step);
    if (s.uid !== undefined) c.play(s.uid);
    else if (s.step === 'end') c.endTurn();
  }
  throw new Error('the coach never finished');
}

describe('first battle tutorial', () => {
  it('always deals the chosen first hand, whatever the seed', () => {
    for (let seed = 1; seed <= 30; seed++) expect(fight(seed).hand.map((c) => c.def.id)).toEqual(TUTORIAL_HAND);
  });

  it('teaches every step in order and the first turn costs no HP', () => {
    const c = fight(3);
    expect(follow(c)).toEqual(['intent', 'attack', 'ward', 'trail', 'match', 'end', 'mana', 'finish']);
    expect(c.turn).toBe(2);
    expect(c.player.hp).toBe(c.player.maxHp);
    expect(c.over).toBe(false);
  });

  it('passes over what the deck cannot show', () => {
    expect(follow(fight(3, ['001', '001', HOUSE, 'sp_inferno']))).toContain('end');
    expect(follow(fight(3, ['000', '002', '001', '001']))).toEqual(expect.arrayContaining(['intent', 'end', 'finish']));
  });

  it('leaves other fights shuffled', () => {
    const hands = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      const c = new Combat(TUTORIAL_ENEMY, { seed, deck: [...CONFIG.starting_deck, HOUSE] });
      c.start();
      hands.add(c.hand.map((k) => k.def.id).join());
    }
    expect(hands.size).toBeGreaterThan(3);
  });

  it('is only for brand new players', () => {
    expect(needsTutorial(migrateMeta({}))).toBe(true);
    expect(needsTutorial(migrateMeta({ tutorialDone: true }))).toBe(false);
    expect(needsTutorial(migrateMeta({ beaten: { chili_imp: 1 } }))).toBe(false);
  });

  it('is only for a normal foe of a normal run', () => {
    const m = migrateMeta({});
    const run = newRun(5);
    const at = (kind: string): number => run.map.find((n) => n.kind === kind)!.id;
    expect(isTutorialFight(run, at('fight'), m)).toBe(true);
    expect(isTutorialFight(run, at('elite'), m)).toBe(false);
    expect(isTutorialFight({ ...run, daily: '2026-12-24' }, at('fight'), m)).toBe(false);
    expect(isTutorialFight({ ...run, corrupted: true }, at('fight'), m)).toBe(false);
  });

  it('keeps its words short', () => {
    for (const s of ['intent', 'attack', 'ward', 'trail', 'match', 'end', 'mana', 'finish'] as TutorialStep[])
      expect(tutorialText(s, { damage: 1, card: 'Basic Attack', cost: 1, foe: 'Grumpy Muffin', double: true }).length).toBeLessThanOrEqual(60);
  });
});
