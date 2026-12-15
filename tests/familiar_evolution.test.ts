import { beforeEach, describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { FAMILIARS, familiarAt } from '../src/game/data';
import { FAMILIAR_EVO, evolveAtYear, familiarEvoCost, familiarXpBar, familiarXpNeed, familiarXpPerWin } from '../src/game/familiarEvo';
import { buyFamiliarEvo, endRun, familiarEvoState, familiarUnlocked, familiarXp, meta, migrateMeta, resetMeta, updateMeta } from '../src/game/meta';
import { buy, newRun, nextAct, runResult, setFamiliar, type RunState } from '../src/game/run';
import type { FamiliarStage } from '../src/game/types';

beforeEach(() => resetMeta());

/** A long fight with a familiar at a stage: nobody can die. */
function fight(familiar: string, stage: FamiliarStage, deck: string[] = ['002', '002', '002', '002', '002', '002', '002', '002']): Combat {
  const c = new Combat('grumpy_muffin', { seed: 11, deck, playerMaxHp: 999, familiar, familiarStage: stage });
  c.enemy.hp = c.enemy.maxHp = 999;
  return c;
}

/** The run at a Year end, then on to the next Year. */
function yearChange(run: RunState): void {
  run.screen = { kind: 'actEnd', node: 0, gold: 0, mats: [], relics: [] } as never;
  nextAct(run);
}

describe('familiar evolution data', () => {
  it('every familiar has a PRO and a MAX stage with text, and MAX names its bonus', () => {
    for (const f of FAMILIARS) {
      expect(f.pro?.text, f.id).toBeTruthy();
      expect(f.max?.text, f.id).toBeTruthy();
      expect(f.max?.bonus, f.id).toBeTruthy();
      expect(f.pro!.text).not.toBe(f.text);
      expect(f.max!.text).not.toBe(f.pro!.text);
    }
  });

  it('stages merge: MAX keeps PRO numbers it does not change', () => {
    expect(familiarAt('teacup_dragon', 0)!.effects[0].amount).toBe(1);
    expect(familiarAt('teacup_dragon', 1)!.effects[0].amount).toBe(2);
    const max = familiarAt('teacup_dragon', 2)!;
    expect(max.effects[0].amount).toBe(2);
    expect(max.fight_start?.[0]).toMatchObject({ op: 'apply', status: 'burn', amount: 3 });
    expect(max.stage).toBe(2);
    expect(familiarAt('thunder_hare', 2)!.every).toBe(3);
    expect(familiarAt('nope', 1)).toBeNull();
  });
});

describe('familiar evolution in battle', () => {
  it('PRO Teacup Dragon applies 2 Burn a turn, MAX also 3 at fight start', () => {
    const base = fight('teacup_dragon', 0);
    base.start();
    expect(base.enemy.status.burn).toBe(1);
    const pro = fight('teacup_dragon', 1);
    pro.start();
    expect(pro.enemy.status.burn).toBe(2);
    const max = fight('teacup_dragon', 2);
    max.start();
    expect(max.enemy.status.burn).toBe(5);
  });

  it('Firefly Swarm: PRO adds 2 Fireflies, MAX also applies Burn', () => {
    const ff = fight('firefly_swarm', 1);
    ff.start();
    expect(ff.hand.filter((c) => c.def.id === 'fam_firefly').length).toBe(2);
    const ffMax = fight('firefly_swarm', 2);
    ffMax.start();
    expect(ffMax.enemy.status.burn).toBe(1);
  });

  it('a MAX hook familiar runs its bonus too (Dust Bunny heals)', () => {
    const c = fight('dust_bunny', 2);
    c.player.hp = 500;
    c.start();
    expect(c.player.hp).toBe(501);
  });

  it('Static Eel MAX damage counts as the familiar', () => {
    const c = fight('static_eel', 2);
    c.start();
    const hp = c.enemy.hp;
    c.player.block = 999;
    c.endTurn();
    expect(c.enemy.hp).toBeLessThan(hp);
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
    updateMeta((m) => ({ ...m, coin: 10, familiarXp: { mist_toad: 99 } }));
    expect(familiarEvoState('mist_toad')).toBe('poor');
  });

  it('XP: the familiar you hold gets XP for a won run, by difficulty; losses give none', () => {
    expect(familiarXpPerWin('easy')).toBe(1);
    expect(familiarXpPerWin('nightmare')).toBe(4);
    expect(familiarXpPerWin('normal', true)).toBe(6);
    endRun({ floors: 41, fights: 19, elites: 3, recipes: 0, won: true, tier: 'hard', familiar: 'star_raven' });
    expect(familiarXp('star_raven')).toBe(3);
    endRun({ floors: 10, fights: 3, elites: 0, recipes: 0, won: false, tier: 'hard', familiar: 'star_raven' });
    expect(familiarXp('star_raven')).toBe(3);
    const bar = familiarXpBar(3, 1);
    expect(bar.need).toBe(familiarXpNeed(1));
    expect(bar.full).toBe(false);
  });

  it('old saves load with no evolutions; bad values are cleaned', () => {
    const m = migrateMeta({ coin: 5 } as never);
    expect(m.familiarEvo).toEqual({});
    expect(m.familiarXp).toEqual({});
    const m2 = migrateMeta({ coin: 5, familiarEvo: { a: 7, b: 0, c: 'x' }, familiarXp: { a: 3, b: -1 } } as never);
    expect(m2.familiarEvo).toEqual({ a: 2 });
    expect(m2.familiarXp).toEqual({ a: 3 });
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
