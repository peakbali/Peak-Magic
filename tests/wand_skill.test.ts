import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { WANDS } from '../src/game/meta';
import { newRun, potionSlots, type RunState } from '../src/game/run';
import { useWandSkill, wandBlocked, wandBuffOps, wandCharged } from '../src/game/wandSkill';

function run(wand: string): RunState {
  const r = newRun(1234, wand, 'muggle');
  r.screen = { kind: 'map' };
  return r;
}

describe('wand active skills', () => {
  it('every wand has one', () => {
    for (const w of WANDS) {
      expect(w.active, w.id).toBeTruthy();
      expect(w.active!.text.length).toBeLessThan(60);
      if (w.active!.kind === 'fight') expect(w.active!.ops?.length, w.id).toBeGreaterThan(0);
    }
  });

  it('one charge per Year, back at the next Year', () => {
    const r = run('maple');
    const g = r.gold;
    expect(useWandSkill(r)?.text).toBe('+40 gold');
    expect(r.gold).toBe(g + 40);
    expect(wandCharged(r)).toBe(false);
    expect(useWandSkill(r)).toBeNull();
    r.act = 2;
    expect(wandCharged(r)).toBe(true);
  });

  it('heals, but not at full HP', () => {
    const r = run('willow');
    expect(wandBlocked(r)).toBe('HP is full');
    r.hp = r.maxHp - 30;
    useWandSkill(r);
    expect(r.hp).toBe(r.maxHp - 20);
  });

  it('Prune removes the picked card', () => {
    const r = run('vine');
    const n = r.deck.length;
    expect(useWandSkill(r)).toBeNull();
    const second = r.deck[1];
    useWandSkill(r, 0);
    expect(r.deck.length).toBe(n - 1);
    expect(r.deck[0]).toBe(second);
  });

  it('Brew needs belt space', () => {
    const r = run('birch');
    r.potions = Array(potionSlots(r)).fill('healing_draught');
    expect(wandBlocked(r)).toBe('Potion belt full');
    r.potions = [];
    useWandSkill(r);
    expect(r.potions.length).toBe(1);
  });

  it('Forage and Carve give materials and a rune', () => {
    const r = run('rowan');
    const before = Object.values(r.mats).reduce((a, b) => a + b, 0);
    useWandSkill(r);
    expect(Object.values(r.mats).reduce((a, b) => a + b, 0)).toBe(before + 3);
    const e = run('elm');
    const runes = Object.values(e.runes).reduce((a, b) => a + b, 0);
    useWandSkill(e);
    expect(Object.values(e.runes).reduce((a, b) => a + b, 0)).toBe(runes + 1);
  });

  it('next-fight skills go into the next battle only', () => {
    const r = run('holly');
    expect(wandBuffOps(r)).toEqual([]);
    useWandSkill(r);
    expect(r.wandBuff).toBe(true);
    const ops = wandBuffOps(r);
    const c = new Combat('grumpy_muffin', { seed: 1, buff: ops });
    c.start();
    expect(c.player.block).toBe(12);
    const plain = new Combat('grumpy_muffin', { seed: 1 });
    plain.start();
    expect(plain.player.block).toBe(0);
  });
});
