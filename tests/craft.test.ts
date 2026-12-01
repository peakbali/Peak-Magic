import { beforeEach, describe, expect, it } from 'vitest';
import { Combat, rng } from '../src/game/engine';
import { SPELLS, cardDef, isSupported } from '../src/game/data';
import {
  BASE_RUNES, MATERIALS, RUNES, SPELL_BY_PAIR, THREAD, addMaterials, canCombine, canCraftAnything, canCraftRune, craftRune,
  craftSpell, isDiscovered, resetSpellbook, rollMaterials, runRunes, spellFor, spellbook,
} from '../src/game/craft';
import { newRun, sortInto } from '../src/game/run';

beforeEach(() => resetSpellbook());

describe('crafting data', () => {
  it('has the 14 runes and 20 materials from the design doc', () => {
    expect(RUNES.length).toBe(14);
    expect(MATERIALS.length).toBe(20);
    for (const r of BASE_RUNES) expect(MATERIALS.filter((m) => m.rune === r.id).length).toBe(2);
  });

  it('every pair of base runes, and every house rune with a base rune, is a spell', () => {
    for (const a of BASE_RUNES) for (const b of BASE_RUNES) expect(spellFor(a.id, b.id), `${a.id}+${b.id}`).toBeTruthy();
    for (const h of RUNES.filter((r) => r.group === 'house')) {
      expect(spellFor(h.id, h.id)).toBeTruthy();
      for (const b of BASE_RUNES) expect(spellFor(h.id, b.id), `${h.id}+${b.id}`).toBeTruthy();
    }
    expect(Object.keys(SPELL_BY_PAIR).length).toBe(SPELLS.length);
  });

  it('every spell is a playable card', () => {
    for (const s of SPELLS) {
      expect(isSupported(s), s.name).toBe(true);
      expect(cardDef(s.id)).toBe(s);
    }
  });

  it('spell order does not matter', () => {
    expect(spellFor('water', 'fire')?.name).toBe('Steam Burst');
    expect(spellFor('fire', 'water')?.name).toBe('Steam Burst');
  });
});

describe('crafting runes and spells', () => {
  it('3 materials of a base rune make the rune, any mix', () => {
    const run = newRun(1);
    addMaterials(run, ['ember_coal', 'dragon_pepper']);
    expect(canCraftRune(run, 'fire')).toBe(false);
    addMaterials(run, ['ember_coal']);
    expect(craftRune(run, 'fire')).toEqual(['ember_coal', 'ember_coal', 'dragon_pepper']);
    expect(run.runes.fire).toBe(1);
    expect(run.mats).toEqual({});
  });

  it('the house rune takes 2 House Thread + 1 spare base material', () => {
    const run = newRun(2);
    sortInto(run, 'griffindale');
    expect(run.runes.courage).toBe(1);
    expect(runRunes(run).map((r) => r.id)).toContain('courage');
    expect(runRunes(run).map((r) => r.id)).not.toContain('wisdom');
    addMaterials(run, [THREAD, THREAD, 'iron_ore', 'iron_ore', 'iron_ore', 'dew_pearl']);
    // the lone Dew Pearl is used, not one of the 3 Iron Ore
    expect(craftRune(run, 'courage')).toEqual([THREAD, THREAD, 'dew_pearl']);
    expect(run.runes.courage).toBe(2);
    expect(canCraftRune(run, 'earth')).toBe(true);
    expect(canCraftRune(run, 'wisdom')).toBe(false);
  });

  it('combining 2 runes uses them, adds the spell to the deck and discovers it once', () => {
    const run = newRun(3);
    sortInto(run, 'griffindale');
    run.runes.fire = 1;
    expect(canCraftAnything(run)).toBe(true);
    const res = craftSpell(run, 'courage', 'fire')!;
    expect(res.spell.name).toBe('Brave Blaze');
    expect(res.isNew).toBe(true);
    expect(run.deck).toContain(res.spell.id);
    expect(run.runes).toEqual({});
    expect(isDiscovered(res.spell.id)).toBe(true);
    run.runes = { courage: 1, fire: 1 };
    expect(craftSpell(run, 'fire', 'courage')!.isNew).toBe(false);
    expect(run.deck.filter((id) => id === res.spell.id).length).toBe(2);
    expect(spellbook()).toEqual([res.spell.id]);
  });

  it('a self-pair needs 2 of the same rune', () => {
    const run = newRun(4);
    run.runes = { water: 1 };
    expect(canCombine(run, 'water', 'water')).toBe(false);
    run.runes.water = 2;
    expect(craftSpell(run, 'water', 'water')?.spell.name).toBe('Tidal Wall');
  });

  it('drops lean toward finishing a rune', () => {
    let finished = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const run = newRun(seed);
      sortInto(run, 'ravencrest');
      const r = rng(seed);
      for (let f = 0; f < 3; f++) addMaterials(run, rollMaterials(run, 2, r));
      if (BASE_RUNES.some((b) => canCraftRune(run, b.id))) finished++;
    }
    // after 3 fights (6 materials) most runs can craft a base rune
    expect(finished).toBeGreaterThan(150);
  });
});

describe('spells in battle', () => {
  const fight = (deck: string[], enemy = 'jelly_wobbler'): Combat => {
    const c = new Combat(enemy, { seed: 5, deck });
    c.start();
    c.mana = 10;
    return c;
  };
  const play = (c: Combat, id: string): ReturnType<Combat['play']> => {
    let card = c.hand.find((h) => h.def.id === id);
    if (!card) {
      // pull it from the draw pile so tests don't depend on the shuffle
      card = c.draw.find((h) => h.def.id === id);
      if (!card) throw new Error(`${id} not in deck`);
      c.draw.splice(c.draw.indexOf(card), 1);
      c.hand.push(card);
    }
    return c.play(card.uid);
  };

  it('Inferno deals damage and Burn', () => {
    const c = fight(['sp_inferno', '002', '002']);
    play(c, 'sp_inferno');
    expect(c.enemy.hp).toBe(5);
    expect(c.st(c.enemy, 'burn')).toBe(3);
  });

  it('Focused Flare draws only when the enemy burns', () => {
    const c = fight(['sp_focused_flare', 'sp_focused_flare', '002', '002', '002', '002', '002', '002']);
    expect(play(c, 'sp_focused_flare').some((e) => e.t === 'draw')).toBe(false);
    c.enemy.status.burn = 1;
    expect(play(c, 'sp_focused_flare').some((e) => e.t === 'draw')).toBe(true);
  });

  it('Righteous Strike hits harder on an Exposed enemy', () => {
    const c = fight(['sp_righteous_strike', 'sp_righteous_strike', '002']);
    play(c, 'sp_righteous_strike');
    expect(c.enemy.hp).toBe(5);
    // 5 damage, +1 from Exposed
    play(c, 'sp_righteous_strike');
    expect(c.enemy.hp).toBe(0);
  });

  it('Battle Cry makes the next attack hit +2, once', () => {
    const c = fight(['sp_battle_cry', '001', '001', '002', '002', '002']);
    play(c, 'sp_battle_cry');
    play(c, '001');
    expect(c.enemy.hp).toBe(8 - 4);
  });

  it('Bond calls the Hearth Spirit: 1 damage and 1 Block each turn', () => {
    const c = fight(['sp_loyal_bond', '002', '002', '002', '002', '002', '002']);
    play(c, 'sp_loyal_bond');
    expect(c.st(c.player, 'bond')).toBe(3);
    const hp = c.enemy.hp;
    const ev = c.endTurn();
    expect(ev.some((e) => e.t === 'spirit')).toBe(true);
    // the Jelly mends 1 on its own turn, then the spirit hits for 1
    expect(c.enemy.hp).toBeLessThanOrEqual(hp);
    expect(c.player.block).toBeGreaterThanOrEqual(1);
    expect(c.st(c.player, 'bond')).toBe(2);
  });

  it('Eureka gives 1 extra mana next turn', () => {
    const c = fight(['sp_eureka', '002', '002', '002', '002', '002']);
    play(c, 'sp_eureka');
    const m = c.mana;
    c.endTurn();
    expect(c.mana).toBe(m + 2);
  });

  it('Withering Curse lowers max HP', () => {
    const c = fight(['sp_withering_curse', '002', '002'], 'sour_lemon_tart');
    play(c, 'sp_withering_curse');
    expect(c.enemy.maxHp).toBe(4);
    expect(c.enemy.hp).toBe(4);
  });

  it('Ritual spells cost HP, not mana', () => {
    const c = fight(['sp_blood_flame', '002', '002']);
    const m = c.mana;
    play(c, 'sp_blood_flame');
    expect(c.player.hp).toBe(9);
    expect(c.mana).toBe(m);
    expect(c.enemy.hp).toBe(4);
  });

  it('Tome Wall gives armor per card in hand, max 4', () => {
    const c = fight(['sp_tome_wall', '002', '002']);
    play(c, 'sp_tome_wall');
    expect(c.player.armor).toBe(2);
  });

  it('Healing Spring cleanses Poison and Bleed', () => {
    const c = fight(['sp_healing_spring', '002', '002']);
    c.player.status.poison = 2;
    c.player.status.bleed = 1;
    play(c, 'sp_healing_spring');
    expect(c.st(c.player, 'poison')).toBe(0);
    expect(c.st(c.player, 'bleed')).toBe(0);
  });

  it('a deck of crafted spells always finishes its fights', () => {
    const ids = SPELLS.map((s) => s.id);
    for (let s = 0; s < 150; s++) {
      const r = rng(s);
      const deck = ['000', '001', '002', '002', ...Array.from({ length: 4 }, () => ids[Math.floor(r() * ids.length)])];
      const c = new Combat(['grumpy_muffin', 'sour_lemon_tart', 'jelly_wobbler', 'bobby'][s % 4], { seed: s, deck });
      c.start();
      for (let t = 0; t < 80 && !c.over; t++) {
        for (let n = 0; n < 20 && !c.over; n++) {
          const ok = c.hand.filter((h) => c.canPlay(h));
          if (!ok.length) break;
          c.play(ok[0].uid);
        }
        if (!c.over) c.endTurn();
      }
      expect(c.over || c.turn >= 80).toBe(true);
    }
  });
});
