import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { ENEMIES } from '../src/game/data';
import { RESISTABLE, bleedPerStack, enemyTraits, fastRecover, resistStacks } from '../src/game/traits';

const DECK = ['002', '002', '002', '002', '002', '002', '002', '002'];

/** A fight whose enemy can't hurt or die, so statuses can be read turn by turn. */
function fight(enemy: string): Combat {
  const c = new Combat(enemy, { seed: 5, deck: DECK, playerMaxHp: 999 });
  c.start();
  c.enemy.hp = c.enemy.maxHp = 999;
  return c;
}

describe('enemy Resist / Prone (Khen 2026-12-17)', () => {
  it('every normal has one Resist and one Prone; elites Resist only; bosses get Khen\'s Prones', () => {
    for (const [id, e] of Object.entries(ENEMIES)) {
      if (e.tier === 'normal') {
        expect(RESISTABLE.has(e.resist ?? ''), id).toBe(true);
        expect(RESISTABLE.has(e.prone ?? ''), id).toBe(true);
        expect(e.resist, id).not.toBe(e.prone);
      } else if (e.tier === 'elite') expect(e.prone, id).toBeUndefined();
    }
    expect([ENEMIES.bobby.prone, ENEMIES.rick.prone, ENEMIES.acro.prone, ENEMIES.cleverdore.prone]).toEqual(['exposed', 'weak', 'burn', 'cursed']);
    expect(ENEMIES.bobby.resist).toBe('burn');
    expect(ENEMIES.rick.resist).toBe('bleed');
    expect(ENEMIES.animated_armor.resist).toBe('bleed');
    for (const spider of ['acro', 'thornqueen_spider', 'spiderling_brood']) expect(ENEMIES[spider].resist).toBe('poison');
    expect(ENEMIES.cleverdore.fast_recovery).toBe(true);
  });

  it('Resist halves stacks (rounded up), Prone doubles them; Bleed stacks never change', () => {
    expect(resistStacks({ resist: 'burn' }, 'burn', 3)).toBe(2);
    expect(resistStacks({ resist: 'burn' }, 'burn', 1)).toBe(1);
    expect(resistStacks({ prone: 'poison' }, 'poison', 3)).toBe(6);
    expect(resistStacks({ resist: 'bleed' }, 'bleed', 3)).toBe(3);
    expect(resistStacks({ resist: 'burn' }, 'poison', 3)).toBe(3);
    expect(bleedPerStack({ resist: 'bleed' })).toBe(1);
    expect(bleedPerStack({ prone: 'bleed' })).toBe(4);
    expect(bleedPerStack({})).toBe(2);
  });

  it('in battle: Chili Imp (Resist Burn) takes 2 of 3 Burn, Grumpy Muffin (Prone Burn) takes 6', () => {
    for (const [id, want] of [['chili_imp', 2], ['grumpy_muffin', 6]] as const) {
      const c = fight(id);
      // @ts-expect-error private, used to apply a status the way cards do
      c.applyStatus(c.enemy, 'burn', 3);
      expect(c.st(c.enemy, 'burn')).toBe(want);
    }
  });

  it('Cleverdore is Prone to Cursed: 2 Cursed lands as 4, so -8 max HP', () => {
    const c = fight('cleverdore');
    const max = c.enemy.maxHp;
    // @ts-expect-error private, used to apply a status the way cards do
    c.applyStatus(c.enemy, 'cursed', 2);
    expect(c.st(c.enemy, 'cursed')).toBe(4);
    expect(c.enemy.maxHp).toBe(max - 8);
  });

  it('Bleed on a resisting foe deals 1 per stack, on a prone foe 4', () => {
    for (const [id, per] of [['jelly_wobbler', 1], ['runaway_roast', 4], ['cake_of_many_tiers', 2]] as const) {
      const c = fight(id);
      c.enemy.status.bleed = 3;
      const ev = c.endTurn();
      const hit = ev.find((e) => e.t === 'hit' && e.target === 'enemy' && e.status === 'bleed');
      expect(hit, id).toBeDefined();
      expect(c.enemy.hp, id).toBe(999 - 3 * per);
    }
  });

  it('Fast Recovery: Cleverdore\'s Burn, Poison and Bleed lose a third each turn (rounded up)', () => {
    expect([6, 5, 4, 3, 2, 1].map(fastRecover)).toEqual([4, 3, 2, 2, 1, 0]);
    const c = fight('cleverdore');
    Object.assign(c.enemy.status, { poison: 6, burn: 5, bleed: 1, weak: 3 });
    c.endTurn();
    expect(c.st(c.enemy, 'poison')).toBe(4);
    expect(c.st(c.enemy, 'burn')).toBe(3);
    expect(c.st(c.enemy, 'bleed')).toBe(0);
    // other statuses wear off as usual
    expect(c.st(c.enemy, 'weak')).toBe(2);
  });

  it('traits read as tags with tap text', () => {
    const t = enemyTraits(ENEMIES.runaway_roast);
    expect(t.map((x) => x.label)).toEqual(['Resist Burn', 'Prone Bleed']);
    expect(t[0].text).toMatch(/^Resist = half damage/);
    expect(t[1].text).toMatch(/^Prone = twice damage.*4 per stack/);
    expect(enemyTraits(ENEMIES.cleverdore).map((x) => x.title)).toEqual(['Prone Cursed', 'Fast Recovery']);
  });
});
