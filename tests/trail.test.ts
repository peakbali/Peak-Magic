import { describe, expect, it } from 'vitest';
import runesJson from '../data/runes.json';
import { Combat } from '../src/game/engine';
import { CARD_BY_ID, ORIGIN_CARDS, STATUSES, cardDef } from '../src/game/data';
import { canCombine, craftSpell, craftTriple } from '../src/game/craft';
import { battleDeck, copiesOf, newRun, removeCard } from '../src/game/run';
import { masteryId } from '../src/game/mastery';
import { TRAIL, completesMatch, pushRune, trailFires, trailMatch, trailOps, trailRune, trailText } from '../src/game/trail';

const RUNES = (runesJson as { id: string }[]).map((r) => r.id);

/** A fight on turn 1 with these card ids in hand (uids 500+), plenty of mana and a sturdy foe. */
function fight(hand: string[], opts: ConstructorParameters<typeof Combat>[1] = {}): Combat {
  const c = new Combat('grumpy_muffin', { seed: 7, deck: Array(14).fill('002'), playerHp: 50, playerMaxHp: 60, ...opts });
  c.start();
  c.hand = hand.map((id, i) => ({ uid: 500 + i, def: cardDef(id) }));
  c.mana = 50;
  c.enemy.hp = c.enemy.maxHp = 200;
  c.player.block = 0;
  return c;
}
const playAll = (c: Combat, n: number): void => {
  for (let i = 0; i < n; i++) {
    c.play(500 + i);
    if (c.peek) c.foresightPick([]);
  }
};

describe('trail rules', () => {
  it('keeps the latest 3 runes', () => {
    let t: string[] = [];
    for (const r of ['fire', 'water', 'air', 'light']) t = pushRune(t, r);
    expect(t).toEqual(['water', 'air', 'light']);
  });

  it('spots the rune that would complete a Double or Triple', () => {
    expect(completesMatch([], 'fire')).toBe(false);
    expect(completesMatch(['fire'], 'fire')).toBe(true);
    expect(completesMatch(['fire'], 'water')).toBe(false);
    expect(completesMatch(['fire', 'fire'], 'fire')).toBe(true);
    expect(completesMatch(['fire', 'fire'], 'water')).toBe(false);
    // the oldest rune drops off first
    expect(completesMatch(['fire', 'water', 'air'], 'fire')).toBe(false);
    expect(completesMatch(['fire', 'water', 'air'], 'water')).toBe(true);
    // already there: nothing new
    expect(completesMatch(['fire', 'fire', 'fire'], 'fire')).toBe(false);
  });

  it('three of a kind is big, any pair small, no match nothing; the pair decides', () => {
    expect(trailMatch(['fire', 'fire', 'fire'])).toEqual({ rune: 'fire', size: 'big' });
    expect(trailMatch(['water', 'fire', 'fire'])).toEqual({ rune: 'fire', size: 'small' });
    expect(trailMatch(['fire', 'water', 'fire'])).toEqual({ rune: 'fire', size: 'small' });
    expect(trailMatch(['fire', 'fire'])).toEqual({ rune: 'fire', size: 'small' });
    expect(trailMatch(['fire', 'water', 'air'])).toBeNull();
    expect(trailMatch(['fire'])).toBeNull();
    expect(trailMatch([])).toBeNull();
  });

  it('every rune has a small and a big effect with a text', () => {
    for (const rune of RUNES)
      for (const size of ['small', 'big'] as const) {
        const ops = trailOps({ rune, size });
        expect(ops.length, `${rune} ${size}`).toBeGreaterThan(0);
        for (const o of ops) if (o.status) expect(STATUSES[o.status], o.status).toBeDefined();
        expect(trailText(ops, (s) => STATUSES[s].name)).not.toMatch(/undefined|NaN/);
      }
  });

  it('Time stuns once per fight, then its small effect fires', () => {
    expect(trailFires(['time', 'time', 'time'], new Set())).toEqual({ rune: 'time', size: 'big' });
    expect(trailFires(['time', 'time', 'time'], new Set(['time']))).toEqual({ rune: 'time', size: 'small' });
    expect(trailFires(['fire', 'fire', 'fire'], new Set(['fire']))).toEqual({ rune: 'fire', size: 'big' });
  });

  it('every playable card has a rune: its left one, or its origin, house or basic one', () => {
    for (const d of Object.values(CARD_BY_ID)) {
      if (d.type === 'jinx' || d.keywords.includes('jinx') || d.id.startsWith('fam_')) expect(trailRune(d), d.id).toBeUndefined();
      else expect(RUNES, d.id).toContain(trailRune(d));
    }
    expect(trailRune(cardDef('sp_shed_skin'))).toBe('ambition');
    expect(trailRune(cardDef('101'))).toBe('courage');
    expect(trailRune(cardDef('355@3a'))).toBe('loyalty');
    expect(trailRune(cardDef('001@4b'))).toBe(TRAIL.cards['001']);
    for (const d of ORIGIN_CARDS) expect(trailRune(d)).toBe(TRAIL.origins[d.origin!]);
  });
});

describe('trail in battle', () => {
  it('fires as the turn ends, then empties', () => {
    const c = fight(['sp_inferno', 'sp_inferno', 'sp_inferno']);
    playAll(c, 3);
    expect(c.trail.player).toEqual(['fire', 'fire', 'fire']);
    c.flush();
    const ev = c.endTurn();
    const at = ev.findIndex((e) => e.t === 'trailFire');
    expect(ev[at]).toMatchObject({ who: 'player', match: { rune: 'fire', size: 'big' } });
    expect(ev[at + 1]).toMatchObject({ t: 'status', target: 'enemy', status: 'burn' });
    expect(c.trail.player).toEqual([]);
  });

  it('two cards are enough for a pair, and no match does nothing', () => {
    const c = fight(['sp_tidal_wall', 'sp_inferno']);
    playAll(c, 2);
    expect(c.endTurn().some((e) => e.t === 'trailFire')).toBe(false);
    expect(c.trail.player).toEqual([]);
  });

  it('water Block guards the enemy turn that follows', () => {
    const c = fight([]);
    c.trail.player = ['water', 'water', 'water'];
    const ev = c.endTurn();
    const block = ev.findIndex((e) => e.t === 'block' && e.target === 'player' && e.amount === 8);
    expect(block).toBeGreaterThanOrEqual(0);
    expect(block).toBeLessThan(ev.findIndex((e) => e.t === 'enemyAction'));
  });

  it('Fury, mana, cards and the discount arrive next turn', () => {
    const base = fight([]);
    base.endTurn();
    const after = (rune: string): Combat => {
      const c = fight([]);
      c.trail.player = [rune, rune, rune];
      c.endTurn();
      return c;
    };
    expect(after('courage').player.status.fury).toBe(3);
    expect(after('wisdom').mana).toBe(base.mana + 3);
    expect(after('air').hand.length).toBe(base.hand.length + 3);
    const c = fight([]);
    c.trail.player = ['time', 'time'];
    c.endTurn();
    expect(c.player.status.discount).toBe(1);
    expect(c.player.status.discount_next).toBeUndefined();
  });

  it('Time stuns the enemy: it skips its move', () => {
    const c = fight([]);
    c.trail.player = ['time', 'time', 'time'];
    expect(c.endTurn().some((e) => e.t === 'enemyAction' && e.action.name === 'Stunned')).toBe(true);
    c.trail.player = ['time', 'time', 'time'];
    expect(c.trailNow()).toEqual({ rune: 'time', size: 'small' });
  });

  it('Bond it gives wakes the Hearth Spirit the same turn', () => {
    const c = fight([]);
    c.trail.player = ['loyalty', 'loyalty'];
    expect(c.endTurn().some((e) => e.t === 'spirit')).toBe(true);
  });

  it('Void can win the fight, and nothing runs after that', () => {
    const c = fight([]);
    c.enemy.hp = 10;
    c.trail.player = ['void', 'void', 'void'];
    const ev = c.endTurn();
    expect(c.won).toBe(true);
    expect(ev[ev.length - 1].t === 'end' || ev.some((e) => e.t === 'end')).toBe(true);
    expect(ev.some((e) => e.t === 'enemyAction')).toBe(false);
    expect(c.log[c.log.length - 1].toEnemy.trail.dmg).toBe(10);
  });

  it('an Echo card adds its rune once', () => {
    const echo = Object.values(CARD_BY_ID).find((d) => d.keywords.includes('echo') && !!trailRune(d))!;
    const c = fight([echo.id]);
    playAll(c, 1);
    expect(c.trail.player).toHaveLength(1);
  });

  it('the Duel master has its own trail', () => {
    const c = new Combat('grumpy_muffin', { seed: 3, deck: ['002'], duel: { house: 'griffindale', name: 'Master', deck: ['101', '101', '101', '101', '101', '101', '101'] } });
    c.start();
    c.player.hp = c.player.maxHp = 500;
    let fired = false;
    for (let i = 0; i < 4 && !c.over; i++) fired ||= c.endTurn().some((e) => e.t === 'trailFire' && e.who === 'enemy' && e.match.rune === 'courage');
    expect(fired).toBe(true);
    expect(c.trail.enemy).toEqual([]);
  });
});

describe('the leading rune', () => {
  const run = () => {
    const r = newRun(5);
    r.deck = ['000', '001'];
    r.runes = { fire: 3, water: 3, air: 3 };
    return r;
  };

  it('is the rune put first when crafting, kept per copy', () => {
    const r = run();
    const n = r.deck.length;
    expect(canCombine(r, 'water', 'fire')).toBe(true);
    craftSpell(r, 'water', 'fire');
    craftSpell(r, 'fire', 'water');
    const deck = battleDeck(r).map((id) => trailRune(cardDef(id)));
    expect(deck.slice(n)).toEqual(['water', 'fire']);
    // it follows its copy when the deck shifts and when it evolves
    removeCard(r, 0);
    copiesOf(r)[n - 1].evo = { stage: 3, branch: 'a' };
    const d = cardDef(battleDeck(r)[n - 1]);
    expect(d.runes).toEqual(['water', 'fire']);
    expect(d.id).toBe('sp_steam_burst@3a');
    expect(masteryId(battleDeck(r)[n - 1])).toBe('sp_steam_burst');
  });

  it('works for Grand Spells too', () => {
    const r = run();
    expect(craftTriple(r, ['air', 'water', 'fire'])).toMatchObject({ isNew: expect.any(Boolean) });
    expect(cardDef(battleDeck(r)[r.deck.length - 1]).runes![0]).toBe('air');
    expect(cardDef('gs_thunderstorm').runes![0]).toBe('fire');
  });
});
