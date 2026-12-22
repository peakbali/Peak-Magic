import { beforeEach, describe, expect, it } from 'vitest';
import { endRun, familiarXp, masteryXp, resetMeta, winXp } from '../src/game/meta';
import { fightOver, newRun, noteXp, runResult, type RunState } from '../src/game/run';
import { masteryId } from '../src/game/mastery';
import { xpGrid } from '../src/ui/run/xpGrid';

beforeEach(() => resetMeta());

/** A run on the first fight of its map, holding a familiar. */
function fighting(): RunState {
  const run = newRun(7);
  run.deck = ['001', '002', 'sp_inferno'];
  run.familiar = 'star_raven';
  run.screen = { kind: 'fight', node: run.map.find((n) => n.kind === 'fight')!.id };
  return run;
}

describe('XP counted per run', () => {
  it('a won fight and a won run add up to exactly what the save got', () => {
    const run = fighting();
    fightOver(run, true, 20, { 0: 3, 1: 1 });
    const res = runResult(run, true);
    noteXp(run, winXp(res));
    endRun(res);
    expect(Object.keys(run.xp!.cards).length).toBeGreaterThan(0);
    for (const [id, n] of Object.entries(run.xp!.cards)) expect(masteryXp(id)).toBe(n);
    expect(run.xp!.familiars).toEqual({ star_raven: 90 }); // 10 for the fight, 80 for the win
    expect(familiarXp('star_raven')).toBe(90);
  });

  it('a lost run keeps the XP of its plays, with nothing for the familiar or the rest of the deck', () => {
    const run = fighting();
    fightOver(run, false, 0, { 0: 2 });
    const res = runResult(run, false);
    noteXp(run, winXp(res));
    endRun(res);
    expect(run.xp).toEqual({ cards: { [masteryId(run.deck[0])]: 6 }, familiars: {} });
    expect(masteryXp(run.deck[0])).toBe(6);
  });

  it('counts only this run, on top of XP from earlier runs', () => {
    const first = fighting();
    fightOver(first, false, 0, { 0: 2 });
    const second = fighting();
    fightOver(second, false, 0, { 0: 1 });
    expect(second.xp!.cards[masteryId(second.deck[0])]).toBe(3);
    expect(masteryXp(second.deck[0])).toBe(9);
  });
});

describe('XP screen grid', () => {
  it('always fits the space, on short and tall phones', () => {
    for (const viewH of [500, 650])
      for (let n = 1; n <= 80; n++) {
        const { cols, cellH } = xpGrid(n, viewH);
        expect(Math.ceil(n / cols) * cellH).toBeLessThanOrEqual(viewH + 0.001);
      }
  });

  it('uses more columns only as the list grows', () => {
    expect([5, 16, 30].map((n) => xpGrid(n, 500).cols)).toEqual([1, 2, 3]);
  });
});
