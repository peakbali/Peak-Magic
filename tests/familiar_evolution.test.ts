import { beforeEach, describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { FAMILIARS, familiarAt } from '../src/game/data';
import { FAMILIAR_EVO, evolveAtYear, familiarEvoCost, familiarXpBar, familiarXpNeed, familiarXpPerFight, familiarXpPerWin } from '../src/game/familiarEvo';
import { buyFamiliarEvo, endRun, familiarEvoState, gainFightXp, familiarUnlocked, familiarXp, meta, migrateMeta, resetMeta, updateMeta } from '../src/game/meta';
import { buy, newRun, nextAct, runResult, setFamiliar, type RunState } from '../src/game/run';
import type { FamiliarStage } from '../src/game/types';

beforeEach(() => resetMeta());

/** A long fight with a familiar at a stage: nobody can die. */
function fight(familiar: string, stage: FamiliarStage, deck: string[] = ['002', '002', '002', '002', '002', '002', '002', '002'], enemy = 'grumpy_muffin'): Combat {
  const c = new Combat(enemy, { seed: 11, deck, playerMaxHp: 999, familiar, familiarStage: stage });
  c.enemy.hp = c.enemy.maxHp = 999;
  return c;
}

/** The run at a Year end, then on to the next Year. */
function yearChange(run: RunState): void {
  run.screen = { kind: 'actEnd', node: 0, gold: 0, mats: [], relics: [] } as never;
  nextAct(run);
}

describe('familiar evolution data', () => {
  it('every familiar has a PRO and a MAX stage with text, and no extra bonus effects', () => {
    for (const f of FAMILIARS) {
      expect(f.pro?.text, f.id).toBeTruthy();
      expect(f.max?.text, f.id).toBeTruthy();
      expect(f.pro!.text).not.toBe(f.text);
      expect(f.max!.text).not.toBe(f.pro!.text);
      // Khen 2026-12-15: MAX is the same effect one step up, not PRO plus a bonus
      expect(f.max?.bonus, f.id).toBeUndefined();
      expect(f.max?.fight_start && !f.pro?.fight_start, f.id).toBeFalsy();
    }
  });

  it('every form has its own name, all 108 different, no "Pro" or "Max" (Khen 2026-12-21)', () => {
    const names = FAMILIARS.flatMap((f) => [0, 1, 2].map((st) => familiarAt(f.id, st as 0 | 1 | 2)!.name));
    expect(new Set(names).size).toBe(FAMILIARS.length * 3);
    for (const n of names) expect(n, n).not.toMatch(/\b(pro|max)\b/i);
    expect(familiarAt('teacup_dragon', 1)!.name).toBe('Teapot Drake');
  });

  it('stages scale the same number: Teacup Dragon Burn 1 / 2 / 3', () => {
    expect(familiarAt('teacup_dragon', 0)!.effects[0].amount).toBe(1);
    expect(familiarAt('teacup_dragon', 1)!.effects[0].amount).toBe(2);
    const max = familiarAt('teacup_dragon', 2)!;
    expect(max.effects).toEqual([{ op: 'apply', status: 'burn', amount: 3 }]);
    expect(max.fight_start ?? null).toBeNull();
    expect(max.stage).toBe(2);
    expect(familiarAt('thunder_hare', 1)!.every).toBe(3);
    expect(familiarAt('thunder_hare', 2)!.every).toBe(2);
    expect(familiarAt('nope', 1)).toBeNull();
  });
});

describe('familiar evolution in battle', () => {
  it('Teacup Dragon applies 1 / 2 / 3 Burn a turn', () => {
    for (const [stage, burn] of [[0, 1], [1, 2], [2, 3]] as const) {
      const c = fight('teacup_dragon', stage, undefined, 'sour_lemon_tart');
      c.start();
      expect(c.enemy.status.burn).toBe(burn);
    }
  });

  it('Firefly Swarm adds 1 / 2 / 3 Fireflies', () => {
    for (const [stage, n] of [[0, 1], [1, 2], [2, 3]] as const) {
      const c = fight('firefly_swarm', stage);
      c.start();
      expect(c.hand.filter((x) => x.def.id === 'fam_firefly').length).toBe(n);
    }
  });

  it('a MAX hook familiar uses its MAX number (Shadow Cat deals 4)', () => {
    expect(familiarAt('shadow_cat', 2)!.vals).toMatchObject({ n: 4 });
    expect(familiarAt('dust_bunny', 2)!.vals).toMatchObject({ n: 3 });
  });
});

describe('unlocking in the Bestiary', () => {
  it('needs a full XP bar, then COIN: PRO 300, MAX 500', () => {
    expect(familiarEvoCost(0)).toBe(300);
    expect(familiarEvoCost(1)).toBe(500);
    expect(familiarEvoCost(2)).toBe(Infinity);
    expect(familiarEvoState('mist_toad')).toBe('xp');
    updateMeta((m) => ({ ...m, coin: 1000, familiarXp: { mist_toad: FAMILIAR_EVO.xp_total[0] } }));
    expect(familiarEvoState('mist_toad')).toBe('buy');
    expect(buyFamiliarEvo('mist_toad')).toBe(true);
    expect(familiarUnlocked('mist_toad')).toBe(1);
    expect(meta().coin).toBe(700);
    // MAX needs the bigger bar
    expect(familiarEvoState('mist_toad')).toBe('xp');
    expect(buyFamiliarEvo('mist_toad')).toBe(false);
    updateMeta((m) => ({ ...m, familiarXp: { mist_toad: familiarXpNeed(1) } }));
    expect(buyFamiliarEvo('mist_toad')).toBe(true);
    expect(familiarUnlocked('mist_toad')).toBe(2);
    expect(meta().coin).toBe(200);
    expect(familiarEvoState('mist_toad')).toBe('max');
  });

  it('not enough COIN is "poor"', () => {
    updateMeta((m) => ({ ...m, coin: 10, familiarXp: { mist_toad: 250 } }));
    expect(familiarEvoState('mist_toad')).toBe('poor');
  });

  it('XP: the familiar you hold gets XP for each fight won and a won run, by difficulty; losses give none', () => {
    expect(familiarXpNeed(0)).toBe(200);
    expect(familiarXpNeed(1)).toBe(1000);
    expect(familiarXpPerWin('easy')).toBe(40);
    expect(familiarXpPerWin('nightmare')).toBe(160);
    expect(familiarXpPerWin('normal', true)).toBe(240);
    expect([familiarXpPerFight('easy'), familiarXpPerFight('normal'), familiarXpPerFight('hard'), familiarXpPerFight('nightmare'), familiarXpPerFight('hard', true)]).toEqual([5, 10, 15, 20, 30]);
    endRun({ floors: 41, fights: 19, elites: 3, recipes: 0, won: true, tier: 'hard', familiar: 'star_raven' });
    expect(familiarXp('star_raven')).toBe(120);
    endRun({ floors: 10, fights: 3, elites: 0, recipes: 0, won: false, tier: 'hard', familiar: 'star_raven' });
    expect(familiarXp('star_raven')).toBe(120);
    gainFightXp({}, 'star_raven', true, 'hard');
    expect(familiarXp('star_raven')).toBe(135);
    gainFightXp({}, 'star_raven', false, 'hard');
    expect(familiarXp('star_raven')).toBe(135);
    const bar = familiarXpBar(300, 1);
    expect(bar.need).toBe(familiarXpNeed(1));
    expect(bar.full).toBe(false);
  });

  it('old saves load with no evolutions; bad values are cleaned', () => {
    const m = migrateMeta({ coin: 5 } as never);
    expect(m.familiarEvo).toEqual({});
    expect(m.familiarXp).toEqual({});
    const m2 = migrateMeta({ coin: 5, familiarEvo: { a: 7, b: 0, c: 'x' }, familiarXp: { a: 3, b: -1 } } as never);
    expect(m2.familiarEvo).toEqual({ a: 2 });
    // old small XP numbers x100 (old PRO 2 / MAX 10 -> 200 / 1000)
    expect(m2.familiarXp).toEqual({ a: 300 });
    expect(migrateMeta(m2).familiarXp).toEqual({ a: 300 });
  });
});

describe('evolving in a run', () => {
  it('one stage per Year change, only up to what is unlocked', () => {
    expect(evolveAtYear(0, 0)).toBe(0);
    expect(evolveAtYear(0, 2)).toBe(1);
    expect(evolveAtYear(1, 2)).toBe(2);
    expect(evolveAtYear(1, 1)).toBe(1);
    expect(evolveAtYear(2, 2)).toBe(2);
  });

  it('a familiar joins as Base and evolves at each new Year if unlocked', () => {
    updateMeta((m) => ({ ...m, familiarEvo: { griffin_chick: 2, mist_toad: 1 } }));
    const run = newRun(5);
    setFamiliar(run, 'griffin_chick');
    expect(run.familiarStage).toBe(0);
    yearChange(run);
    expect(run.familiarStage).toBe(1);
    expect(run.familiarEvolved).toBe(1);
    yearChange(run);
    expect(run.familiarStage).toBe(2);
    // a new familiar (shop) starts Base again
    setFamiliar(run, 'mist_toad');
    expect(run.familiarStage).toBe(0);
    expect(run.familiarEvolved).toBeUndefined();
    yearChange(run);
    expect(run.familiarStage).toBe(1);
    yearChange(run);
    expect(run.familiarStage).toBe(1);
    expect(runResult(run, true).familiar).toBe('mist_toad');
  });

  it('without unlocks it stays Base', () => {
    const run = newRun(6);
    setFamiliar(run, 'lion_cub');
    yearChange(run);
    expect(run.familiarStage).toBe(0);
    expect(run.familiarEvolved).toBeUndefined();
  });

  it('the shop sells Base even when MAX is unlocked', () => {
    updateMeta((m) => ({ ...m, familiarEvo: Object.fromEntries(FAMILIARS.map((f) => [f.id, 2])) }));
    const run = newRun(7);
    setFamiliar(run, 'lion_cub');
    yearChange(run);
    expect(run.familiarStage).toBe(1);
    run.gold = 999;
    run.screen = { kind: 'shop', node: 0, stock: [{ kind: 'familiar', id: 'griffin_chick', price: 100 }] } as never;
    expect(buy(run, 0)).toBe(true);
    expect(run.familiar).toBe('griffin_chick');
    expect(run.familiarStage).toBe(0);
  });
});
