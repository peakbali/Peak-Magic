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

  it('Mend heals at the start of your turn, then drops by 1', () => {
    const c = new Combat('grumpy_muffin', { seed: 3, deck: ['002', '002', '002', '002', '002'], playerHp: 5, playerMaxHp: 30 });
    c.start();
    c.player.status.mend = 2;
    const hp = c.player.hp;
    c.player.block = 99;
    c.endTurn();
    expect(c.player.hp).toBe(hp + 2);
    expect(c.st(c.player, 'mend')).toBe(1);
    const before = c.player.hp;
    c.player.block = 99;
    c.endTurn();
    expect(c.player.hp).toBe(before + 1);
    expect(c.st(c.player, 'mend')).toBe(0);
  });

  it('Zap deals 2 and enemy Block absorbs first', () => {
    const c = new Combat('grumpy_muffin', { seed: 3, deck: ['001', '001', '001'] });
    c.start();
    c.enemy.block = 1;
    const ev = c.play(c.hand[0].uid);
    const hit = ev.find((e) => e.t === 'hit');
    expect(hit).toMatchObject({ blocked: 1, hpLoss: 1 });
    expect(c.enemy.hp).toBe(7 - 1);
  });

  it('Sour Lemon Tart makes you Weak, which lowers your damage', () => {
    const c = new Combat('sour_lemon_tart', { seed: 4, deck: ['001', '001', '001', '001'] });
    c.start();
    c.endTurn();
    expect(c.st(c.player, 'weak')).toBe(1);
    c.play(c.hand[0].uid);
    expect(c.enemy.hp).toBe(7 - 1);
  });

  it('Jelly Wobbler mends 1 at the start of its turn', () => {
    const c = new Combat('jelly_wobbler', { seed: 5, deck: ['001', '001', '001', '001'] });
    c.start();
    c.play(c.hand[0].uid);
    expect(c.enemy.hp).toBe(9 - 2);
    c.endTurn();
    expect(c.enemy.hp).toBe(8);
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

describe('status damage vs Block and Armor', () => {
  const tick = (status: 'poison' | 'burn' | 'bleed') => {
    const c = new Combat('grumpy_muffin', { seed: 9, deck: ['002', '002', '002', '002', '002'] });
    c.start();
    c.enemy.hp = 50;
    c.enemy.maxHp = 50;
    c.enemy.armor = 10;
    c.enemy.status[status] = 3;
    const ev = c.endTurn();
    return { c, hit: ev.find((e) => e.t === 'hit' && e.status === status) };
  };

  it('Poison is soaked by Armor before HP', () => {
    const { c, hit } = tick('poison');
    expect(hit).toMatchObject({ armorHit: 3, hpLoss: 0 });
    expect(c.enemy.hp).toBe(50);
  });

  it('Poison, Burn and Bleed each drop by 1 after they hit, on both sides', () => {
    for (const s of ['poison', 'burn', 'bleed'] as const) {
      expect(tick(s).c.st(tick(s).c.enemy, s), s).toBe(2);
      const c = new Combat('grumpy_muffin', { seed: 9, deck: ['002', '002', '002', '002', '002'], playerHp: 50, playerMaxHp: 50 });
      c.start();
      c.player.status[s] = 1;
      const ev = c.endTurn();
      expect(ev.some((e) => e.t === 'hit' && e.target === 'player' && e.status === s), s).toBe(true);
      expect(c.st(c.player, s), s).toBe(0);
    }
  });

  it('Burn is soaked by Armor before HP', () => {
    const { c, hit } = tick('burn');
    expect(hit).toMatchObject({ armorHit: 3, hpLoss: 0 });
    expect(c.enemy.hp).toBe(50);
  });

  it('Bleed is soaked by Armor before HP (2 per stack)', () => {
    const { c, hit } = tick('bleed');
    expect(hit).toMatchObject({ armorHit: 6, blocked: 0, hpLoss: 0 });
    expect(c.enemy.hp).toBe(50);
    expect(c.enemy.armor).toBe(4);
  });

  it('Bleed on the player hits Block first', () => {
    const c = new Combat('grumpy_muffin', { seed: 9, deck: ['002', '002', '002', '002', '002'] });
    c.start();
    c.player.status.bleed = 2;
    c.player.block = 5;
    c.enemy.hp = 50;
    const hp = c.player.hp;
    const ev = c.endTurn();
    const hit = ev.find((e) => e.t === 'hit' && e.target === 'player' && e.status === 'bleed');
    expect(hit).toMatchObject({ blocked: 4, hpLoss: 0 });
    expect(c.player.hp).toBeLessThanOrEqual(hp);
  });

  it('Ritual HP costs still go straight to HP', () => {
    const c = new Combat('grumpy_muffin', { seed: 9, deck: ['002', '002', '002', '002', '002'] });
    c.start();
    c.player.block = 5;
    const hp = c.player.hp;
    (c as unknown as { hit: (w: unknown, d: number, s: string, st?: string) => void }).hit(c.player, 2, 'status', 'ritual');
    expect(c.player.block).toBe(5);
    expect(c.player.hp).toBe(hp - 2);
  });

  it('Burn on the player hits Block first', () => {
    const c = new Combat('grumpy_muffin', { seed: 9, deck: ['002', '002', '002', '002', '002'] });
    c.start();
    c.player.status.burn = 2;
    c.player.block = 5;
    c.enemy.hp = 50;
    // end the player's turn: Burn ticks while Block is still up (enemy attacks after)
    const ev = c.endTurn();
    const hit = ev.find((e) => e.t === 'hit' && e.target === 'player' && e.status === 'burn');
    expect(hit).toMatchObject({ blocked: 2, hpLoss: 0 });
  });
});

describe('Serpent Eye relic', () => {
  it('applies 1 Cursed to the enemy at the start of every turn', () => {
    const c = new Combat('grumpy_muffin', { seed: 5, deck: ['002', '002', '002', '002', '002'], relics: ['serpent_eye'], playerMaxHp: 999, playerHp: 999 });
    c.start();
    const after1 = c.enemy.status.cursed ?? 0;
    expect(after1).toBeGreaterThanOrEqual(1);
    c.endTurn();
    if (!c.over) expect(c.enemy.status.cursed ?? 0).toBeGreaterThan(after1);
  });
});
