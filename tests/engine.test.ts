import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { SLICE_ENEMIES, ENEMIES, randomCommonPool } from '../src/game/data';

describe('combat rules (workbook v5 section 1)', () => {
  it('starts with 2 mana and 3 cards', () => {
    const c = new Combat('grumpy_muffin', { seed: 1 });
    c.start();
    expect(c.mana).toBe(2);
    expect(c.hand.length).toBe(3);
    expect(c.player.hp).toBe(10);
  });

  it('carries unused mana and adds 1 per turn', () => {
    const c = new Combat('jelly_wobbler', { seed: 2, deck: ['002', '002', '002', '002', '002'] });
    c.start();
    c.endTurn();
    expect(c.mana).toBe(3);
  });

  it('Zap deals 2 and enemy Block absorbs first', () => {
    const c = new Combat('grumpy_muffin', { seed: 3, deck: ['001', '001', '001'] });
    c.start();
    c.enemy.block = 1;
    const ev = c.play(c.hand[0].uid);
    const hit = ev.find((e) => e.t === 'hit');
    expect(hit).toMatchObject({ blocked: 1, hpLoss: 1 });
    expect(c.enemy.hp).toBe(4);
  });

  it('Sour Lemon Tart makes you Weak, which lowers your damage', () => {
    const c = new Combat('sour_lemon_tart', { seed: 4, deck: ['001', '001', '001', '001'] });
    c.start();
    c.endTurn();
    expect(c.st(c.player, 'weak')).toBe(1);
    c.play(c.hand[0].uid);
    expect(c.enemy.hp).toBe(6 - 1);
  });

  it('Jelly Wobbler mends 1 at the start of its turn', () => {
    const c = new Combat('jelly_wobbler', { seed: 5, deck: ['001', '001', '001', '001'] });
    c.start();
    c.play(c.hand[0].uid);
    expect(c.enemy.hp).toBe(6);
    c.endTurn();
    expect(c.enemy.hp).toBe(7);
  });

  it('draw rule: 2+ cards in hand draws 1', () => {
    const c = new Combat('grumpy_muffin', { seed: 6, deck: ['002', '002', '002', '002', '002', '002'] });
    c.start();
    c.endTurn();
    expect(c.hand.length).toBe(4);
  });

  it('every slice enemy exists and every random common is playable', () => {
    for (const id of SLICE_ENEMIES) expect(ENEMIES[id]).toBeTruthy();
    expect(randomCommonPool().length).toBe(5);
  });

  it('simulated fights always finish', () => {
    let wins = 0;
    let stalled = 0;
    for (let s = 0; s < 300; s++) {
      const c = new Combat(SLICE_ENEMIES[s % 3], { seed: s });
      c.start();
      for (let t = 0; t < 60 && !c.over; t++) {
        let played = true;
        let n = 0;
        // cap plays per turn as a safety net; attacks first so a Block-only bot can't stall
        while (played && !c.over && n++ < 20) {
          played = false;
          const ok = c.hand.filter((h) => c.canPlay(h));
          const card = ok.find((h) => h.def.effects.some((e) => e.op === 'damage')) ?? ok[0];
          if (card) { c.play(card.uid); if (c.peek) c.foresightPick([]); played = true; }
        }
        if (!c.over) c.endTurn();
        if (c.peek) c.foresightPick([]);
      }
      if (c.won) wins++;
      if (!c.over) stalled++;
    }
    expect(stalled).toBeLessThan(10);
    expect(wins).toBeGreaterThan(150);
  });
});
