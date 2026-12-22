import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { GRAND_SPELLS, STATUSES, KEYWORDS, isSupported } from '../src/game/data';
import { RUNE_BY_ID, clueText, craftTriple, grandFor, tripleKey } from '../src/game/craft';
import { newRun } from '../src/game/run';

const ids = GRAND_SPELLS.map((g) => g.id);
const get = (id: string) => GRAND_SPELLS.find((g) => g.id === id)!;

/** A fight with a tough foe, the spell alone in the deck and plenty of mana. */
function fight(id: string, opts: { hp?: number; deck?: string[]; enemy?: string; familiar?: string } = {}): Combat {
  const c = new Combat(opts.enemy ?? 'grumpy_muffin', { seed: 7, deck: opts.deck ?? [id, id, id, id, id], playerHp: opts.hp ?? 10, playerMaxHp: 10, gold: 50, familiar: opts.familiar });
  c.start();
  c.mana = 10;
  c.enemy.hp = c.enemy.maxHp = 200;
  return c;
}

describe('120 Grand Spells', () => {
  it('there are 120, each with its own ids and 3 runes', () => {
    expect(GRAND_SPELLS.length).toBe(120);
    expect(new Set(ids).size).toBe(120);
    expect(new Set(GRAND_SPELLS.map((g) => tripleKey(g.runes!))).size).toBe(120);
  });

  it('every one is well formed, supported and priced 200 to 400 COIN', () => {
    for (const g of GRAND_SPELLS) {
      expect(g.runes!.length, g.id).toBe(3);
      g.runes!.forEach((r) => expect(RUNE_BY_ID[r], `${g.id} rune ${r}`).toBeTruthy());
      expect(isSupported(g), g.id).toBe(true);
      expect((g as { price?: number }).price, g.id).toBeGreaterThanOrEqual(200);
      expect((g as { price?: number }).price, g.id).toBeLessThanOrEqual(400);
      expect(g.text.length, g.id).toBeGreaterThan(5);
      g.keywords.forEach((k) => expect(KEYWORDS[k], `${g.id} keyword ${k}`).toBeTruthy());
      for (const o of g.effects) if (o.status) expect(STATUSES[o.status], `${g.id} status ${o.status}`).toBeTruthy();
      // a Ritual card costs HP, not mana, and the other way round
      expect(g.keywords.includes('ritual'), g.id).toBe((g.hp_cost ?? 0) > 0);
    }
  });

  it('all 14 runes have a same-rune x3 recipe', () => {
    for (const r of Object.keys(RUNE_BY_ID)) {
      const g = grandFor([r, r, r]);
      expect(g, r).toBeTruthy();
      expect((g as { price?: number }).price).toBe(400);
    }
  });

  it('every Grand Spell can be played without breaking the fight', () => {
    for (const g of GRAND_SPELLS) {
      const c = fight(g.id, { familiar: 'pebble_golem' });
      const card = c.hand[0];
      expect(c.canPlay(card), g.id).toBe(true);
      expect(() => c.play(card.uid), g.id).not.toThrow();
    }
  });

  it('the same-rune riddle clue does not repeat the rune name three times', () => {
    expect(clueText('gs_cataclysm', 'riddle')).toBe('Pure Heat, three times over');
    expect(clueText('gs_cataclysm', 'recipe')).toBe('Fire + Fire + Fire');
  });

  it('a same-rune triple crafts its spell', () => {
    const run = newRun(30);
    run.runes = { fire: 3 };
    const res = craftTriple(run, ['fire', 'fire', 'fire'])!;
    expect('spell' in res && res.spell.id).toBe('gs_cataclysm');
    expect(run.deck).toContain('gs_cataclysm');
    expect(run.runes).toEqual({});
  });
});

describe('new Grand Spell effects', () => {
  it('Spirit Storm: the Hearth Spirit acts right now (half of Bond 4 = 2 damage and 2 Block)', () => {
    const c = fight('gs_spirit_storm');
    const hp = c.enemy.hp;
    c.play(c.hand[0].uid);
    expect(c.st(c.player, 'bond')).toBe(4);
    expect(c.enemy.hp).toBe(hp - 2);
    expect(c.player.block).toBe(2);
  });

  it('Singularity: Overflow 2 deals the second 5 only with 2 mana left', () => {
    const rich = fight('gs_singularity');
    rich.mana = 4; // 2 left after paying
    let hp = rich.enemy.hp;
    rich.play(rich.hand[0].uid);
    expect(rich.enemy.hp).toBe(hp - 10);
    const poor = fight('gs_singularity');
    poor.mana = 3; // 1 left
    hp = poor.enemy.hp;
    poor.play(poor.hand[0].uid);
    expect(poor.enemy.hp).toBe(hp - 5);
  });

  it('Last Stand: Brave adds 5 damage and heals 3', () => {
    const hurt = fight('gs_last_stand', { hp: 5 });
    let hp = hurt.enemy.hp;
    hurt.play(hurt.hand[0].uid);
    expect(hurt.enemy.hp).toBeLessThan(hp - 9);
    expect(hurt.player.hp).toBe(8);
    const fine = fight('gs_last_stand', { hp: 10 });
    hp = fine.enemy.hp;
    fine.play(fine.hand[0].uid);
    expect(fine.enemy.hp).toBe(hp - 5);
    expect(fine.player.hp).toBe(10);
  });

  it('Silver Mirror gives Block and Mirror; Shatterpoint strips Block and Armor', () => {
    const m = fight('gs_silver_mirror');
    m.play(m.hand[0].uid);
    expect(m.player.block).toBe(5);
    expect(m.st(m.player, 'thorns')).toBe(6);
    const s = fight('gs_shatterpoint', { enemy: 'thornback_boar' });
    s.enemy.block = 9;
    s.enemy.armor = 9;
    s.play(s.hand[0].uid);
    expect(s.enemy.block).toBe(0);
    expect(s.enemy.armor).toBe(0);
    expect(s.st(s.enemy, 'frail')).toBe(3);
    expect(s.st(s.enemy, 'exposed')).toBe(2);
  });

  it('Phoenix Rite sets a revive and Eternal Hour stuns and banks mana and draw', () => {
    const p = fight('gs_phoenix_rite', { enemy: 'thornback_boar' });
    p.play(p.hand[0].uid);
    expect(p.st(p.player, 'phoenix')).toBe(5);
    expect(p.st(p.enemy, 'burn')).toBe(3);
    const e = fight('gs_eternal_hour');
    e.play(e.hand[0].uid);
    expect(e.st(e.enemy, 'stun')).toBe(1);
    expect(e.st(e.player, 'mana_next')).toBe(2);
    expect(e.st(e.player, 'draw_next')).toBe(2);
  });

  it('Plague Wind plays twice (Echo): 4 Poison, 2 Weak', () => {
    const c = fight('gs_plague_wind');
    c.play(c.hand[0].uid);
    expect(c.st(c.enemy, 'poison')).toBe(4);
    expect(c.st(c.enemy, 'weak')).toBe(2);
  });

  it('Event Horizon ignores Block; Crown of Thorns costs 4 HP and gives 2 mana', () => {
    const h = fight('gs_event_horizon');
    h.enemy.block = 50;
    const hp = h.enemy.hp;
    h.play(h.hand[0].uid);
    expect(h.enemy.hp).toBe(hp - 12);
    const t = fight('gs_crown_of_thorns');
    const mana = t.mana;
    t.play(t.hand[0].uid);
    expect(t.player.hp).toBe(6);
    expect(t.mana).toBe(mana + 2);
    expect(t.st(t.player, 'power')).toBe(2);
  });

  it('Fortress of Facts gives armor per card in hand, max 4', () => {
    const c = fight('gs_fortress_of_facts');
    c.play(c.hand[0].uid);
    c.foresightPick([]); // Foresight pauses the card until you choose
    expect(c.player.armor).toBeGreaterThan(0);
    expect(c.player.armor).toBeLessThanOrEqual(4);
  });
});

describe('house ownership', () => {
  it('house Grand Spells carry their house, neutral ones none', () => {
    expect(get('gs_paragon').house).toBe('griffindale');
    expect(get('gs_oracles_codex').house).toBe('ravencrest');
    expect(get('gs_unbreakable_bond').house).toBe('huffleball');
    expect(get('gs_crown_of_thorns').house).toBe('slytherwyn');
    expect(get('gs_cataclysm').house).toBe('neutral');
  });
});
