import { describe, expect, it } from 'vitest';
import { Combat, HOUSE_SPELLS } from '../src/game/engine';
import { ENEMIES } from '../src/game/data';

// Zap (001) deals 2; Ward (002) gives 3 Block; Basic Attack (000) deals 1 (costs 0)
const zaps = (n: number): string[] => Array(n).fill('001');

describe('Year 2 and 3 enemy gimmicks', () => {
  it('Weeping Book Ghost takes 1 less from each hit', () => {
    const c = new Combat('weeping_book_ghost', { seed: 1, deck: zaps(6) });
    c.start();
    c.play(c.hand[0].uid);
    expect(c.enemy.hp).toBe(9 - 1);
    expect(c.st(c.enemy, 'intangible')).toBe(1);
  });

  it('Animated Armor starts with 4 armor', () => {
    const c = new Combat('animated_armor', { seed: 1, deck: zaps(6) });
    c.start();
    expect(c.enemy.armor).toBe(4);
  });

  it('Grey Lady takes half damage on every other turn', () => {
    const c = new Combat('grey_lady_of_the_stacks', { seed: 1, deck: zaps(12), playerHp: 30, playerMaxHp: 30 });
    c.start();
    expect(c.st(c.enemy, 'ethereal')).toBe(0);
    c.endTurn();
    expect(c.st(c.enemy, 'ethereal')).toBe(1);
    const hp = c.enemy.hp;
    c.play(c.hand[0].uid);
    expect(hp - c.enemy.hp).toBe(1); // 2 halved
    c.endTurn();
    expect(c.st(c.enemy, 'ethereal')).toBe(0);
  });

  it('Prankster Poltergeist steals saved mana', () => {
    const c = new Combat('prankster_poltergeist', { seed: 1, deck: ['002', '002', '002', '002'], playerHp: 99, playerMaxHp: 99 });
    c.start();
    // play through until it uses Pickpocket
    for (let i = 0; i < 12; i++) {
      const next = c.nextAction();
      const before = c.mana;
      const ev = c.endTurn();
      if (next.name === 'Pickpocket') {
        expect(ev.some((e) => e.t === 'mana' && e.amount === -1)).toBe(true);
        expect(c.mana).toBe(before - 1 + 1); // stole 1, then +1 for the new turn
        return;
      }
    }
    throw new Error('never used Pickpocket');
  });

  it('random patterns show the move they will really use', () => {
    const c = new Combat('prankster_poltergeist', { seed: 7, deck: ['002', '002', '002', '002'], playerHp: 99, playerMaxHp: 99 });
    c.start();
    for (let i = 0; i < 8; i++) {
      const shown = c.nextAction().name;
      const ev = c.endTurn();
      const done = ev.find((e) => e.t === 'enemyAction');
      expect(done && done.t === 'enemyAction' && done.action.name).toBe(shown);
    }
  });

  it('Moonhowl Wolf attacks twice while you hold 3 or more cards', () => {
    const c = new Combat('moonhowl_wolf', { seed: 1, deck: ['002', '002', '002', '002', '002'] });
    c.start();
    expect(c.hand.length).toBeGreaterThanOrEqual(3);
    const parts = c.intentParts();
    expect(parts[0]).toMatchObject({ kind: 'attack', times: 2 });
  });

  it('Web lowers your max hand for a turn', () => {
    const c = new Combat('thornqueen_spider', { seed: 1, deck: zaps(10), playerHp: 30, playerMaxHp: 30 });
    c.start();
    expect(c.maxHand()).toBe(6);
    c.endTurn(); // Thorn Fang
    c.endTurn(); // Web Throw
    expect(c.st(c.player, 'web')).toBe(1);
    expect(c.maxHand()).toBe(5);
  });

  it('Thornback Boar announces its charge a turn early', () => {
    const c = new Combat('thornback_boar', { seed: 1, deck: ['002', '002', '002', '002'], playerHp: 30, playerMaxHp: 30 });
    c.start();
    expect(c.upcoming()).toBeNull();
    c.endTurn();
    expect(c.upcoming()?.name).toBe('CHARGE!');
  });

  it('Cake of Many Tiers gains Power as it loses tiers', () => {
    const c = new Combat('cake_of_many_tiers', { seed: 1, deck: zaps(10) });
    c.start();
    c.enemy.hp = 8;
    c.play(c.hand[0].uid); // 13 -> 6 lost: 1 tier
    expect(c.st(c.enemy, 'power')).toBe(1);
  });
});

describe('boss phases', () => {
  it('Bobby panics below half HP and switches to his flurry', () => {
    const c = new Combat('bobby', { seed: 1, deck: zaps(10) });
    c.start();
    c.enemy.hp = 9;
    const ev = c.play(c.hand[0].uid);
    expect(ev.some((e) => e.t === 'phase' && e.name === 'Panicked Bobby')).toBe(true);
    expect(c.nextAction().name).toBe('Flurry of Mops');
  });

  it('Rick falls off his horse and gains Power each turn', () => {
    const c = new Combat('rick', { seed: 1, deck: zaps(10), playerHp: 99, playerMaxHp: 99 });
    c.start();
    c.enemy.hp = 13;
    c.play(c.hand[0].uid);
    expect(c.phase).toBe(1);
    c.endTurn();
    expect(c.st(c.enemy, 'power')).toBeGreaterThanOrEqual(1);
  });

  it('Acro keeps his moves but hatches eggs (Poison each turn)', () => {
    const c = new Combat('acro', { seed: 1, deck: zaps(10), playerHp: 99, playerMaxHp: 99 });
    c.start();
    c.enemy.hp = 17;
    c.play(c.hand[0].uid);
    expect(c.phase).toBe(1);
    expect(c.pattern()).toBe(ENEMIES.acro.pattern);
    c.endTurn();
    expect(c.st(c.player, 'poison')).toBeGreaterThanOrEqual(1);
  });

  it('Cleverdore borrows a spell, goes through 3 phases and casts your house spell', () => {
    const deck = ['000', '001', '002', '002', 'sp_inferno', 'sp_inferno', '001', '001'];
    const c = new Combat('cleverdore', { seed: 3, deck, house: 'slytherwyn', playerHp: 99, playerMaxHp: 99 });
    const ev = c.start();
    expect(ev.some((e) => e.t === 'borrow' && e.card)).toBe(true);
    expect(c.borrowed?.def.runes).toBeTruthy();
    const total = c.draw.length + c.discard.length + c.hand.length;
    expect(total).toBe(deck.length - 1);
    c.enemy.hp = 29;
    c.play(c.hand.find((h) => h.def.cost <= c.mana && h.def.effects.some((o) => o.op === 'damage'))!.uid);
    expect(c.phase).toBe(1);
    const names = c.pattern().map((a) => a.name);
    expect(names).toContain('Your Own Spell');
    // the house spell shows as the real move
    for (let i = 0; i < 3; i++) {
      const a = c.nextAction();
      if (a.name === HOUSE_SPELLS.slytherwyn.name) return;
      c.endTurn();
    }
    throw new Error('house spell never came up');
  });

  it('every enemy can be fought to the end without errors', () => {
    for (const id of Object.keys(ENEMIES)) {
      const c = new Combat(id, { seed: 5, deck: ['000', '001', '002', '002', '001', '000'], house: 'ravencrest' });
      c.start();
      for (let t = 0; t < 60 && !c.over; t++) {
        for (const h of [...c.hand]) if (c.canPlay(h)) c.play(h.uid);
        c.endTurn();
      }
      expect(c.over || c.turn >= 60).toBe(true);
    }
  });
});
