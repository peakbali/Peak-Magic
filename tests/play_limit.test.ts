import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { CONFIG, cardDef } from '../src/game/data';

/** 0-mana cards that draw could loop forever; you may play only so many cards by hand each turn. */
describe('cards per turn limit', () => {
  const studies = (): Combat => {
    const c = new Combat('grumpy_muffin', { seed: 7, deck: ['003', '003', '003'] });
    c.start();
    // a hand full of 0-mana Study, more than the limit
    c.hand = Array.from({ length: 10 }, (_v, i) => ({ uid: 500 + i, def: cardDef('003') }));
    return c;
  };

  it('is 6 by default, from data/config.json', () => {
    expect(CONFIG.max_plays_per_turn).toBe(6);
    expect(new Combat('grumpy_muffin', { seed: 1 }).playLimit()).toBe(6);
  });

  it('blocks the 7th card played by hand, then resets next turn', () => {
    const c = studies();
    for (let i = 0; i < 6; i++) expect(c.play(500 + i).length).toBeGreaterThan(0);
    expect(c.handPlays).toBe(6);
    const next = c.hand.find((h) => h.def.id === '003')!;
    expect(c.limitReached(next)).toBe(true);
    expect(c.canPlay(next)).toBe(false);
    expect(c.play(next.uid)).toEqual([]);
    c.player.block = 99;
    c.enemy.hp = c.enemy.maxHp = 99; // six cards of one rune fire the Rune Trail
    c.endTurn();
    expect(c.handPlays).toBe(0);
    const again = c.hand.find((h) => h.def.id === '003')!;
    expect(c.canPlay(again)).toBe(true);
  });

  it('Fleeting cards do not count and stay playable past the limit', () => {
    const c = studies();
    for (let i = 0; i < 6; i++) c.play(500 + i);
    c.hand.push({ uid: 900, def: cardDef('fam_firefly') });
    const ff = c.hand.find((h) => h.uid === 900)!;
    expect(c.canPlay(ff)).toBe(true);
    c.play(900);
    expect(c.handPlays).toBe(6);
  });

  it('an Echo card counts as one play', () => {
    const c = studies();
    c.hand.push({ uid: 901, def: { ...cardDef('003'), keywords: ['echo'] } });
    c.play(901);
    expect(c.handPlays).toBe(1);
  });
});
