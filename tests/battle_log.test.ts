import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { castLine, dmgLine } from '../src/ui/battleLog';

function fight(deck: string[]): Combat {
  const c = new Combat('grumpy_muffin', { seed: 7, deck, playerMaxHp: 99 });
  c.enemy.hp = c.enemy.maxHp = 999;
  c.start();
  return c;
}

describe('battle history log', () => {
  it('opens one round per player turn and records cards and the enemy move', () => {
    const c = fight(['001', '001', '001', '001', '001', '001']);
    expect(c.log.length).toBe(1);
    expect(c.log[0].turn).toBe(1);
    c.play(c.hand[0].uid);
    c.play(c.hand[0].uid);
    expect(c.log[0].cards).toEqual(['Zap', 'Zap']);
    expect(c.log[0].toEnemy.spell.dmg).toBe(4);
    c.endTurn();
    expect(c.log.length).toBe(2);
    expect(c.log[0].enemy.length).toBe(1);
    expect(c.log[0].enemy[0]).toBeTruthy();
    expect(castLine(c.log[0])).toBe('Zap x2');
    // the enemy's move lands in the round it followed
    expect(Object.keys(c.log[0].toPlayer).every((k) => k === 'attack')).toBe(true);
  });

  it('splits damage by source: Ritual cost, Bleed, Poison and Burn ticks', () => {
    const c = fight(['401', '401', '401', '401', '401', '401']);
    c.enemy.status.poison = 3;
    c.enemy.status.burn = 2;
    c.player.status.burn = 1;
    c.play(c.hand[0].uid); // Blood Pact: costs 1 HP, deals damage, 1 Bleed
    const r = c.log[0];
    expect(r.toPlayer.ritual).toEqual({ dmg: 1, blocked: 0 });
    expect(r.toEnemy.spell.dmg).toBeGreaterThan(0);
    c.endTurn();
    // the enemy's turn: Poison at its start, Burn and Bleed (2 per stack) at its end
    expect(r.toEnemy.poison.dmg).toBe(3);
    expect(r.toEnemy.burn.dmg).toBe(2);
    expect(r.toEnemy.bleed.dmg).toBe(2);
    // your Burn ticks at the end of your turn
    expect(r.toPlayer.burn.dmg).toBe(1);
    const line = dmgLine(r.toEnemy);
    expect(line).toMatch(/^\d+: Spells \d+, Poison 3, Burn 2, Bleed 2$/);
  });

  it('counts Block soak and sums the whole fight', () => {
    const c = fight(['001', '001', '001', '001', '001', '001']);
    c.enemy.block = 1;
    c.play(c.hand[0].uid);
    expect(c.log[0].toEnemy.spell).toEqual({ dmg: 2, blocked: 1 });
    expect(dmgLine(c.log[0].toEnemy)).toBe('2 (1 blocked): Spells 2');
    c.endTurn();
    c.play(c.hand[0].uid);
    expect(c.logTotals().toEnemy.spell).toEqual({ dmg: 4, blocked: 1 });
  });

  it('records potions and empty rounds read as nothing', () => {
    const c = fight(['002', '002', '002', '002', '002']);
    expect(castLine(c.log[0])).toBe('nothing');
    expect(dmgLine(c.log[0].toEnemy)).toBe('none');
    c.usePotion('healing_draught');
    expect(castLine(c.log[0])).toBe('Healing Draught');
  });
});
