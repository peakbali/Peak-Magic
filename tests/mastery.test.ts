import { beforeEach, describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { cardDef } from '../src/game/data';
import { resetSpellbook } from '../src/game/craft';
import { masteryPlays, newRun } from '../src/game/run';
import { MASTERY, canHaveMastery, masteryChance, masteryCost, masteryId, masteryPassives, masteryProc, masteryText, masteryTotal } from '../src/game/mastery';
import { XP_SCALE, buyMastery, endRun, gainFightXp, masteryLevel, masteryState, masteryXp, meta, migrateMeta, resetMeta } from '../src/game/meta';
import { masteryXpBar, masteryXpNeed, masteryXpPerUse, masteryXpPerWin } from '../src/game/mastery';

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
  const win = (tier: 'easy' | 'normal' | 'hard' | 'nightmare', cards: string[], corrupted = false) =>
    endRun({ floors: 41, fights: 19, elites: 3, recipes: 0, won: true, tier, cards, ...(corrupted ? { corrupted: true } : {}) });

  it('needs a full XP bar and enough COIN, and is permanent', () => {
    const inferno = cardDef('sp_inferno');
    expect(masteryState(inferno)).toBe('xp');
    // a won Normal run gives 40 XP; M1 needs 100
    win('normal', ['sp_inferno']);
    expect(masteryXp('sp_inferno')).toBe(40);
    expect(masteryState(inferno)).toBe('xp');
    win('normal', ['sp_inferno']);
    win('normal', ['sp_inferno']);
    expect(masteryState(inferno)).toBe('buy');
    const before = meta().coin;
    expect(buyMastery(inferno)).toBe(true);
    expect(masteryLevel('sp_inferno')).toBe(1);
    expect(masteryLevel('sp_inferno@2')).toBe(1);
    expect(meta().coin).toBe(before - 150);
    // M2 needs 200 XP in all
    expect(masteryState(inferno)).toBe('xp');
    expect(buyMastery(inferno)).toBe(false);
  });

  it('full bar but too little COIN is poor', () => {
    const m = migrateMeta({ masteryXp: { sp_inferno: 100 }, coin: 10, xpScale: XP_SCALE } as never);
    expect(masteryState(cardDef('sp_inferno'), m)).toBe('poor');
  });

  it('XP per win by difficulty, Corrupted 120, one bar shared by copies, a lost run gives no win bonus', () => {
    expect([masteryXpPerWin('easy'), masteryXpPerWin('normal'), masteryXpPerWin('hard'), masteryXpPerWin('nightmare'), masteryXpPerWin('nightmare', true)]).toEqual([20, 40, 60, 80, 120]);
    win('hard', ['sp_inferno', 'sp_inferno@3a', '002', '002']);
    expect(masteryXp('sp_inferno')).toBe(60);
    expect(masteryXp('002')).toBe(60);
    win('nightmare', ['002'], true);
    expect(masteryXp('002')).toBe(180);
    endRun({ floors: 10, fights: 3, elites: 0, recipes: 0, won: false, tier: 'normal', cards: ['002'] });
    expect(masteryXp('002')).toBe(180);
  });

  it('each play gives a small amount of XP, won or lost, by difficulty', () => {
    expect([masteryXpPerUse('easy'), masteryXpPerUse('normal'), masteryXpPerUse('hard'), masteryXpPerUse('nightmare'), masteryXpPerUse('nightmare', true)]).toEqual([2, 3, 4, 5, 7]);
    gainFightXp({ sp_inferno: 2, '002': 1 }, undefined, false, 'normal');
    expect(masteryXp('sp_inferno')).toBe(6);
    expect(masteryXp('002')).toBe(3);
    gainFightXp({ sp_inferno: 1 }, undefined, true, 'hard', true);
    expect(masteryXp('sp_inferno')).toBe(13);
  });

  it('fight end and event casts credit plays by Mastery id', () => {
    const run = newRun(3, undefined, 'muggle');
    run.deck.push('002');
    const i = run.deck.findIndex((id) => canHaveMastery(cardDef(id)));
    const id = masteryId(run.deck[i]);
    expect(masteryPlays(run, { [i]: 2, 999: 4 })).toEqual({ [id]: 2 });
  });

  it('bar needs 100 XP for M1 rising to 1000 in all for M10', () => {
    expect(masteryXpNeed(0)).toBe(100);
    expect(masteryXpNeed(9)).toBe(1000);
    expect(masteryXpNeed(10)).toBe(Infinity);
    expect(masteryXpBar(150, 1)).toEqual({ have: 150, need: 200, fill: 0.5, full: false });
    expect(masteryXpBar(250, 1).full).toBe(true);
  });

  it('old saves have their small XP numbers scaled up x50 once', () => {
    const m = migrateMeta({ masteryXp: { sp_inferno: 2, '002': 20 } } as never);
    expect(m.masteryXp).toEqual({ sp_inferno: 100, '002': 1000 });
    expect(m.xpScale).toBe(XP_SCALE);
    expect(migrateMeta(m).masteryXp).toEqual({ sp_inferno: 100, '002': 1000 });
  });

  it('keeps levels and XP through a save round trip and drops junk', () => {
    const m = migrateMeta({ mastery: { sp_inferno: 4, junk: 0, big: 99, bad: 'x' } as unknown as Record<string, number>, masteryXp: { sp_inferno: 7, z: 0, bad: 'x' }, xpScale: XP_SCALE } as never);
    expect(m.mastery).toEqual({ sp_inferno: 4, big: 10 });
    expect(m.masteryXp).toEqual({ sp_inferno: 7 });
  });
});
