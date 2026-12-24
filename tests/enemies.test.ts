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
    expect(c.enemy.hp).toBe(17 - 1);
    expect(c.st(c.enemy, 'intangible')).toBe(1);
  });

  it('Animated Armor starts with 23 armor over 9 HP, scaled by tier', () => {
    const c = new Combat('animated_armor', { seed: 1, deck: zaps(6) });
    c.start();
    expect(c.enemy.armor).toBe(23);
    expect(c.enemy.hp).toBe(9);
    expect(new Combat('animated_armor', { seed: 1, deck: zaps(6), tier: 'easy' }).enemy.armor).toBe(18);
    expect(new Combat('animated_armor', { seed: 1, deck: zaps(6), tier: 'nightmare' }).enemy.armor).toBe(46);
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

  it('Moonhowl Wolf makes you Bleed', () => {
    const c = new Combat('moonhowl_wolf', { seed: 1, deck: ['002', '002', '002', '002', '002'], playerHp: 30, playerMaxHp: 30 });
    c.start();
    expect(c.intentParts()).toEqual([
      { kind: 'attack', value: 5, times: 1 },
      { kind: 'debuff', value: 1, status: 'bleed' },
    ]);
    c.endTurn();
    expect(c.st(c.player, 'bleed')).toBe(1);
  });

  it('Thornqueen Spider Poison stops at 6, fades by 1 a turn and starts over once cleansed', () => {
    const c = new Combat('thornqueen_spider', { seed: 1, deck: ['002', '002', '002', '002', '002'], playerHp: 99, playerMaxHp: 99 });
    c.start();
    c.player.status.poison = 5;
    const ev = c.endTurn(); // Thorn Fang: +2, capped at 6, then it hits you for 6 and drops to 5
    expect(ev.find((e) => e.t === 'hit' && e.target === 'player' && e.status === 'poison')).toMatchObject({ dmg: 6 });
    expect(c.st(c.player, 'poison')).toBe(5);
    // Healing Spring cleanses it
    const h = new Combat('thornqueen_spider', { seed: 1, deck: Array(6).fill('sp_healing_spring'), playerHp: 99, playerMaxHp: 99 });
    h.start();
    h.endTurn();
    expect(h.st(h.player, 'poison')).toBe(1); // 2 applied, 1 gone after it hit
    h.play(h.hand[0].uid);
    expect(h.st(h.player, 'poison')).toBe(0);
  });

  it('Head Chef Golem burns you', () => {
    const c = new Combat('head_chef_golem', { seed: 1, deck: zaps(10), playerHp: 30, playerMaxHp: 30 });
    c.start();
    c.endTurn(); // Hot Pan: 2 damage + Burn 2
    expect(c.st(c.player, 'burn')).toBe(2);
  });

  it('Web lowers your max hand for a turn', () => {
    const c = new Combat('thornqueen_spider', { seed: 1, deck: zaps(10), playerHp: 30, playerMaxHp: 30 });
    c.start();
    expect(c.maxHand()).toBe(6);
    c.endTurn(); // Thorn Fang
    c.endTurn(); // Web Throw
    expect(c.st(c.player, 'web')).toBe(2);
    expect(c.maxHand()).toBe(4);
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

  it('Rick hides 1 HP behind 45 Armor and his Rally stops at +4 Power', () => {
    const c = new Combat('rick', { seed: 1, deck: ['002', '002', '002', '002', '002'], playerHp: 999, playerMaxHp: 999 });
    c.start();
    expect(c.enemy.hp).toBe(1);
    expect(c.enemy.armor).toBe(45);
    for (let i = 0; i < 30; i++) c.endTurn();
    expect(c.st(c.enemy, 'power')).toBe(4);
    // at the cap the intent shows no more Power
    while (c.nextAction().name !== 'Rally') c.endTurn();
    expect(c.intentParts()[0]).toMatchObject({ kind: 'buff', value: 0, cap: 4 });
  });

  it('Bleed no longer slips past Rick\'s Armor', () => {
    // Blood Pact (Slytherwyn): 3 damage + 1 Bleed
    const c = new Combat('rick', { seed: 1, deck: Array(6).fill('401'), playerHp: 30, playerMaxHp: 30 });
    c.start();
    const card = c.hand.find((h) => h.def.effects.some((o) => o.op === 'apply'));
    expect(card).toBeTruthy();
    c.play(card!.uid);
    c.endTurn();
    expect(c.won).toBe(false);
    expect(c.enemy.hp).toBe(1);
    expect(c.enemy.armor).toBeLessThan(45);
  });

  it('Sinkhole strips Rick\'s Armor so the next hit wins', () => {
    const c = new Combat('rick', { seed: 1, deck: Array(6).fill('sp_sinkhole'), playerHp: 30, playerMaxHp: 30 });
    c.start();
    c.mana = 10;
    c.play(c.hand[0].uid);
    expect(c.won).toBe(true);
  });

  it('Acro hatches eggs: more Venom Bites and Poison each turn, capped', () => {
    const c = new Combat('acro', { seed: 1, deck: ['002', '002', '002', '002', '002'], playerHp: 999, playerMaxHp: 999 });
    c.start();
    c.enemy.hp = 19;
    c.enemy.armor = 0;
    c.endTurn();
    c.enemy.hp = 19;
    // enter phase 2 by hand
    (c as unknown as { enemyHurt(): void }).enemyHurt();
    expect(c.phase).toBe(1);
    expect(c.pattern().filter((a) => a.name === 'Venom Bite').length).toBe(3);
    for (let i = 0; i < 12; i++) c.endTurn();
    expect(c.st(c.player, 'poison')).toBe(8); // capped at 9, then 1 gone after it hit
  });

  it('Every elite has 3 moves and every boss 4, and all enemy statuses are covered', () => {
    const seen = new Set<string>();
    for (const e of Object.values(ENEMIES)) {
      if (e.tier === 'normal') continue;
      for (const ph of [e.pattern, ...(e.phases ?? []).map((p) => p.pattern ?? [])]) {
        if (!ph.length) continue;
        expect(new Set(ph.map((a) => a.name)).size, e.name).toBe(e.tier === 'elite' ? 3 : 4);
        for (const a of ph) for (const o of a.ops) if (o.status) seen.add(o.status);
      }
    }
    for (const s of ['weak', 'frail', 'exposed', 'poison', 'burn', 'bleed', 'paralyze', 'web', 'cursed', 'power', 'stun']) expect(seen.has(s), s).toBe(true);
  });

  it('Stun on you skips your next draw, warned a turn early', () => {
    const c = new Combat('cleverdore', { seed: 3, deck: Array(12).fill('002'), playerHp: 999, playerMaxHp: 999 });
    c.start();
    while (c.upcoming()?.name !== 'Pop Quiz') c.endTurn();
    c.endTurn(); // Borrow Your Magic, Pop Quiz shows next
    expect(c.nextAction().name).toBe('Pop Quiz');
    expect(c.intentParts()).toEqual([{ kind: 'debuff', value: 1, status: 'stun' }]);
    c.discard.push(...c.hand.splice(0, c.hand.length - 1)); // room to draw
    const hand = c.hand.length;
    const ev = c.endTurn();
    expect(ev.some((e) => e.t === 'status' && e.target === 'player' && e.status === 'stun')).toBe(true);
    expect(ev.some((e) => e.t === 'draw')).toBe(false);
    expect(c.hand.length).toBe(hand);
    expect(c.st(c.player, 'stun')).toBe(0);
    // the turn after draws again
    c.discard.push(...c.hand.splice(0, c.hand.length - 1));
    expect(c.endTurn().some((e) => e.t === 'draw')).toBe(true);
  });

  it('Cleverdore borrows a spell, goes through 3 phases and casts your house spell', () => {
    const deck = ['000', '001', '002', '002', 'sp_inferno', 'sp_inferno', '001', '001'];
    const c = new Combat('cleverdore', { seed: 3, deck, house: 'slytherwyn', playerHp: 99, playerMaxHp: 99 });
    const ev = c.start();
    expect(ev.some((e) => e.t === 'borrow' && e.card)).toBe(true);
    expect(c.borrowed?.def.runes).toBeTruthy();
    const total = c.draw.length + c.discard.length + c.hand.length;
    expect(total).toBe(deck.length - 1);
    c.enemy.hp = 36;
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
