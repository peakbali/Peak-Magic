import { beforeEach, describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { cardDef } from '../src/game/data';
import { discover, resetSpellbook } from '../src/game/craft';
import { MASTERY, canHaveMastery, masteryChance, masteryCost, masteryId, masteryPassives, masteryProc, masteryText, masteryTotal } from '../src/game/mastery';
import { buyMastery, endRun, masteryLevel, masteryState, meta, migrateMeta, resetMeta } from '../src/game/meta';

beforeEach(() => {
  resetSpellbook();
  resetMeta();
});

/** A fight where every card in `deck` has Mastery at `level`. */
function fight(deck: string[], level: number, seed = 3): Combat {
  const mastery = Object.fromEntries(deck.map((id) => [masteryId(id), level]));
  const c = new Combat('grumpy_muffin', { seed, deck, playerMaxHp: 99, mastery });
  c.enemy.hp = c.enemy.maxHp = 999;
  return c;
}

describe('Spell Mastery rules', () => {
  it('chance is 5% per level, 50% at M10', () => {
    expect(masteryChance(1)).toBeCloseTo(0.05);
    expect(masteryChance(3)).toBeCloseTo(0.15);
    expect(masteryChance(10)).toBeCloseTo(0.5);
  });

  it('costs 150 to 1,000 per level (4,950 in all), Grand Spells 1.5x (7,425)', () => {
    const sp = cardDef('sp_inferno');
    const gs = cardDef('gs_sunburst');
    expect(masteryCost(sp, 0)).toBe(150);
    expect(masteryCost(sp, 9)).toBe(1000);
    expect(masteryCost(sp, 10)).toBe(Infinity);
    expect(masteryTotal(sp)).toBe(4950);
    expect(masteryCost(gs, 0)).toBe(225);
    expect(masteryTotal(gs)).toBe(7425);
  });

  it('covers spells, Grand Spells, house cards and starters, not old reward cards', () => {
    for (const id of ['sp_inferno', 'gs_sunburst', '000', '001', '002', '101', '201', '301', '401', '151', '455']) expect(canHaveMastery(cardDef(id)), id).toBe(true);
    expect(canHaveMastery(cardDef('005'))).toBe(false);
    expect(canHaveMastery(cardDef('102'))).toBe(false);
  });

  it('evolved copies share the base spell level', () => {
    expect(masteryId('sp_inferno@3a')).toBe('sp_inferno');
    expect(masteryId('001+')).toBe('001');
  });

  it('mixed spells list both runes; a Grand Spell at M10 fires all three (Resonance)', () => {
    const mixed = cardDef('sp_black_flame') ?? cardDef('sp_inferno');
    expect(masteryPassives(mixed).length).toBe(new Set(mixed.runes).size);
    const gs = cardDef('gs_sunburst');
    expect(masteryProc(gs, 9, () => 0).length).toBe(1);
    expect(masteryProc(gs, 10, () => 0).length).toBe(3);
    expect(masteryText(gs, 10)).toContain('all at once');
  });

  it('house cards use their house rune passive', () => {
    expect(masteryPassives(cardDef('101'))[0]).toBe(MASTERY.runes.courage);
    expect(masteryPassives(cardDef('352'))[0]).toBe(MASTERY.runes.loyalty);
  });

  it('effect grows at M6 and M10', () => {
    const inferno = cardDef('sp_inferno');
    expect(masteryText(inferno, 5)).toContain('apply 1 Burn');
    expect(masteryText(inferno, 6)).toContain('apply 2 Burn');
    expect(masteryText(inferno, 10)).toContain('apply 3 Burn');
  });
});

describe('Spell Mastery in battle', () => {
  it('no Mastery: nothing fires', () => {
    const c = fight(['sp_inferno', 'sp_inferno', 'sp_inferno', 'sp_inferno', 'sp_inferno', 'sp_inferno'], 0);
    c.start();
    for (let i = 0; i < 6; i++) c.endTurn();
    expect(c.masteryProcs).toBe(0);
  });

  it('M10 cards in hand fire about half the time and apply their passive', () => {
    const c = fight(['sp_inferno', 'sp_inferno', 'sp_inferno', 'sp_inferno', 'sp_inferno', 'sp_inferno'], 10);
    const ev = c.start();
    let procs = ev.filter((e) => e.t === 'mastery').length;
    let rolls = c.hand.length;
    for (let i = 0; i < 30 && !c.over; i++) {
      c.player.hp = 99;
      const e2 = [...c.endTurn(), ...c.flush()];
      procs += e2.filter((e) => e.t === 'mastery').length;
      rolls += c.hand.length;
    }
    expect(procs).toBe(c.masteryProcs);
    expect(procs / rolls).toBeGreaterThan(0.3);
    expect(procs / rolls).toBeLessThan(0.7);
  });

  it('a proc is not a play: no mana spent and the play limit is untouched', () => {
    const c = fight(['002', '002', '002', '002', '002', '002'], 10, 11);
    c.start();
    expect(c.handPlays).toBe(0);
    expect(c.mana).toBe(2);
  });

  it("a passive's own damage never counts toward the Portal's biggest hit", () => {
    const c = fight(['000', '000', '000', '000', '000', '000'], 10, 5);
    c.start();
    for (let i = 0; i < 10 && !c.over; i++) {
      c.player.hp = 99;
      c.endTurn();
    }
    expect(c.masteryProcs).toBeGreaterThan(0);
    expect(c.logTotals().toEnemy.mastery?.dmg ?? 0).toBeGreaterThan(0);
    expect(c.maxHit).toBe(0);
  });

  it('Void strips enemy Armor', () => {
    const c = fight(['sp_oblivion', 'sp_oblivion', 'sp_oblivion', 'sp_oblivion', 'sp_oblivion', 'sp_oblivion'], 10, 2);
    c.enemy.armor = 50;
    c.start();
    for (let i = 0; i < 5 && !c.over; i++) {
      c.player.hp = 99;
      c.endTurn();
    }
    expect(c.enemy.armor).toBeLessThan(50);
  });
});

describe('Buying Mastery', () => {
  it('needs the spell crafted once and enough COIN, and is permanent', () => {
    const inferno = cardDef('sp_inferno');
    expect(masteryState(inferno, false)).toBe('locked');
    expect(masteryState(inferno, true)).toBe('poor');
    endRun({ floors: 41, fights: 19, elites: 3, recipes: 0, won: true });
    discover('sp_inferno');
    expect(masteryState(inferno, true)).toBe('buy');
    const before = meta().coin;
    expect(buyMastery(inferno, true)).toBe(true);
    expect(masteryLevel('sp_inferno')).toBe(1);
    expect(masteryLevel('sp_inferno@2')).toBe(1);
    expect(meta().coin).toBe(before - 150);
  });

  it('keeps levels through a save round trip and drops junk', () => {
    const m = migrateMeta({ mastery: { sp_inferno: 4, junk: 0, big: 99, bad: 'x' } as unknown as Record<string, number> });
    expect(m.mastery).toEqual({ sp_inferno: 4, big: 10 });
  });
});
