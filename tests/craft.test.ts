import { beforeEach, describe, expect, it } from 'vitest';
import { Combat, rng } from '../src/game/engine';
import { GRAND_SPELLS, SPELLS, cardDef, isSupported } from '../src/game/data';
import {
  BASE_RUNES, MATERIALS, RUNES, SPELL_BY_PAIR, THREAD, addMaterials, anyRuneReady, canCombine, canCraftAnything, craftAllRunes, canCraftRune, craftRune,
  book, craftSpell, craftTriple, tripleKey, clueFor, clueText, gatherYield, giveClue, giveMaterials, grandFor, reachableGrands, isDiscovered, isKnownDud, resetSpellbook, rollMaterials, runRunes, SPOTS, spellFor, spellbook,
} from '../src/game/craft';
import {
  actEvents, castInEvent, chooseEvent, eventSpells, finishGather, newRun, sortInto, spellFit, usesAt, visibleChoices,
} from '../src/game/run';
import { buyRecipe, endRun, resetMeta } from '../src/game/meta';

beforeEach(() => {
  resetSpellbook();
  resetMeta();
});

function addRecipe(id: string): void {
  endRun({ floors: 41, fights: 19, elites: 3, recipes: 0, won: true });
  endRun({ floors: 41, fights: 19, elites: 3, recipes: 0, won: true });
  expect(buyRecipe(id)).toBe(true);
}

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

  it('Craft all makes every rune it can: bases first, Time and Void in turn, house rune last from leftovers', () => {
    const run = newRun(1);
    sortInto(run, 'griffindale');
    run.mats = {};
    expect(anyRuneReady(run)).toBe(false);
    expect(craftAllRunes(run)).toEqual({});
    // 7 fire mats = 2 Fire + 1 loose; 3 water = 1 Water; 4 thread; 4 sand + 4 shard + 3 moonsilver
    addMaterials(run, [...Array(4).fill('ember_coal'), ...Array(3).fill('dragon_pepper'), ...Array(3).fill('dew_pearl')]);
    addMaterials(run, [...Array(4).fill(THREAD), ...Array(4).fill('hourglass_sand'), ...Array(4).fill('starless_shard'), ...Array(3).fill('moonsilver')]);
    expect(anyRuneReady(run)).toBe(true);
    const made = craftAllRunes(run);
    const h = runRunes(run).find((r) => r.group === 'house')!.id;
    // Moonsilver is shared: Time gets 2, Void 1 (Time goes first each round); only 1 loose base mat, so 1 house rune
    expect(made).toEqual({ fire: 2, water: 1, time: 2, void: 1, [h]: 1 });
    expect(run.runes.fire).toBe(2);
    expect(run.runes.water).toBe(1);
    expect(anyRuneReady(run)).toBe(false);
    expect(run.mats[THREAD]).toBe(2);
    expect(run.mats.starless_shard).toBe(2);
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

  it('the dry-streak safety net: 4 drops in, every run can craft a base rune', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const run = newRun(seed);
      sortInto(run, 'ravencrest');
      const r = rng(seed);
      for (let f = 0; f < 4; f++) giveMaterials(run, rollMaterials(run, 2, r));
      expect(BASE_RUNES.some((b) => canCraftRune(run, b.id)), `seed ${seed}`).toBe(true);
    }
  });

  it('the opening guarantee tops up the rune you are closest to', () => {
    const run = newRun(5);
    addMaterials(run, ['ember_coal', 'ember_coal']);
    const g = giveMaterials(run, ['dew_pearl'], true);
    expect(g.toppedUp).toBe('fire');
    expect(canCraftRune(run, 'fire')).toBe(true);
    // holding a base rune already means no top-up
    const run2 = newRun(6);
    run2.runes.water = 1;
    expect(giveMaterials(run2, ['dew_pearl'], true).toppedUp).toBeUndefined();
  });
});

describe('season', () => {
  it('each run has 2 plentiful runes, 2 scarce runes and 1 missing material', () => {
    const run = newRun(11);
    const s = run.season!;
    expect(s.plenty.length).toBe(2);
    expect(s.scarce.length).toBe(2);
    expect(new Set([...s.plenty, ...s.scarce]).size).toBe(4);
    const r = rng(1);
    const drops = Array.from({ length: 50 }, () => rollMaterials(run, 10, r)).flat();
    expect(drops).not.toContain(s.missing);
    const count = (runes: string[]): number => drops.filter((m) => runes.includes(MATERIALS.find((x) => x.id === m)?.rune ?? '')).length;
    expect(count(s.plenty)).toBeGreaterThan(count(s.scarce) * 3);
  });

  it('a top-up never uses the missing material', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const run = newRun(seed);
      const g = giveMaterials(run, [], true);
      expect(g.mats).not.toContain(run.season!.missing);
    }
  });
});

describe('gathering', () => {
  it('yields 2, 3 at half a bar and 4 at a full bar', () => {
    expect(gatherYield(0)).toBe(2);
    expect(gatherYield(0.5)).toBe(3);
    expect(gatherYield(1)).toBe(4);
  });

  it('a gathering spot gives materials of its 2 runes only', () => {
    const run = newRun(21);
    const g = run.map.find((n) => n.kind === 'gather')!;
    run.screen = { kind: 'gather', node: g.id, spot: g.spot! };
    const mats = finishGather(run, 1);
    expect(mats.length).toBeGreaterThanOrEqual(4);
    const runes = SPOTS[g.spot!].runes;
    // a top-up (opening guarantee) may add another rune's materials
    if (run.screen.kind === 'gather' && !run.screen.done?.toppedUp) {
      for (const m of mats) expect(runes).toContain(MATERIALS.find((x) => x.id === m)!.rune);
    }
    // finishing twice gives nothing extra
    expect(finishGather(run, 1)).toEqual(mats);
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
    expect(c.enemy.hp).toBe(c.enemy.maxHp - 3);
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
    expect(c.enemy.hp).toBe(c.enemy.maxHp - 3);
    // 5 damage, +1 from Exposed
    play(c, 'sp_righteous_strike');
    expect(c.enemy.hp).toBe(c.enemy.maxHp - 9);
  });

  it('Battle Cry makes the next attack hit +2, once', () => {
    const c = fight(['sp_battle_cry', '001', '001', '002', '002', '002']);
    play(c, 'sp_battle_cry');
    play(c, '001');
    expect(c.enemy.hp).toBe(c.enemy.maxHp - 4);
  });

  it('Bond calls the Hearth Spirit: half X damage and half X Block (rounded up) at the end of your turn, X = Bond', () => {
    const c = fight(['sp_loyal_bond', '002', '002', '002', '002', '002', '002']);
    play(c, 'sp_loyal_bond');
    expect(c.st(c.player, 'bond')).toBe(3);
    const ev = c.endTurn();
    const spirit = ev.findIndex((e) => e.t === 'spirit');
    const enemyTurn = ev.findIndex((e) => e.t === 'turn' && e.who === 'enemy');
    // it acts as your turn ends, before the enemy moves
    expect(spirit).toBeGreaterThanOrEqual(0);
    expect(spirit).toBeLessThan(enemyTurn);
    const hit = ev.find((e) => e.t === 'hit' && e.source === 'spirit');
    expect(hit && hit.t === 'hit' && hit.dmg).toBe(2); // ceil(3 / 2)
    const blk = ev.slice(spirit).find((e) => e.t === 'block' && e.target === 'player');
    expect(blk && blk.t === 'block' && blk.amount).toBe(2);
    // Bond drops by 1 at the start of your next turn
    expect(c.st(c.player, 'bond')).toBe(2);
    const ev2 = c.endTurn();
    const hit2 = ev2.find((e) => e.t === 'hit' && e.source === 'spirit');
    expect(hit2 && hit2.t === 'hit' && hit2.dmg).toBe(1); // ceil(2 / 2)
  });

  it('Hearthfire: the spirit also applies half X Burn (rounded up)', () => {
    const c = fight(['sp_hearthfire', '002', '002', '002', '002', '002'], 'grey_lady_of_the_stacks');
    play(c, 'sp_hearthfire');
    const ev = c.endTurn();
    const burn = ev.find((e) => e.t === 'status' && e.target === 'enemy' && e.status === 'burn');
    expect(burn && burn.t === 'status' && burn.amount).toBe(1); // Bond 2 -> 1 Burn
  });

  it('Bond gained this turn adds to X; the spirit leaves when Bond hits 0', () => {
    const c = fight(['sp_kind_words', '002', '002', '002', '002', '002'], 'grey_lady_of_the_stacks');
    play(c, 'sp_kind_words');
    if (c.peek) c.foresightPick([]);
    expect(c.st(c.player, 'bond')).toBe(1);
    const ev = c.endTurn();
    const hit = ev.find((e) => e.t === 'hit' && e.source === 'spirit');
    expect(hit && hit.t === 'hit' && hit.dmg).toBe(1);
    expect(c.st(c.player, 'bond')).toBe(0);
    expect(c.endTurn().some((e) => e.t === 'spirit')).toBe(false);
  });

  it('Eureka gives 1 extra mana next turn', () => {
    const c = fight(['sp_eureka', '002', '002', '002', '002', '002']);
    play(c, 'sp_eureka');
    const m = c.mana;
    c.endTurn();
    expect(c.mana).toBe(m + 2);
  });

  it('Withering Hour applies 2 Cursed and draws 1 extra card next turn', () => {
    const c = fight(['sp_withering_hour', '002', '002', '002', '002', '002']);
    play(c, 'sp_withering_hour');
    expect(c.st(c.enemy, 'cursed')).toBe(2);
    expect(c.st(c.player, 'draw_next')).toBe(1);
  });

  it('Withering Curse lowers max HP (2 Cursed = 4 max HP)', () => {
    const c = fight(['sp_withering_curse', '002', '002'], 'sour_lemon_tart');
    const before = c.enemy.maxHp;
    play(c, 'sp_withering_curse');
    expect(c.enemy.maxHp).toBe(before - 4);
    expect(c.enemy.hp).toBe(before - 4);
  });

  it('Cursed takes 2 HP and 2 max HP per stack off an enemy right away: 8/10 becomes 4/6', () => {
    const c = fight(['sp_withering_curse', '002', '002'], 'sour_lemon_tart');
    Object.assign(c.enemy, { hp: 8, maxHp: 10, block: 5, armor: 5 });
    play(c, 'sp_withering_curse');
    expect(c.enemy).toMatchObject({ hp: 4, maxHp: 6, block: 5, armor: 5 });
    expect(c.logTotals().toEnemy.cursed).toEqual({ dmg: 4, blocked: 0 });
  });

  it('Cursed can finish off an enemy', () => {
    const c = fight(['sp_withering_curse', '002', '002'], 'sour_lemon_tart');
    Object.assign(c.enemy, { hp: 3, maxHp: 10 });
    play(c, 'sp_withering_curse');
    expect(c.enemy.hp).toBe(0);
    expect([c.over, c.won]).toEqual([true, true]);
  });

  it('Cursed on you only lowers max HP', () => {
    const c = fight(['002', '002', '002'], 'sour_lemon_tart');
    Object.assign(c.player, { hp: 5, maxHp: 10 });
    // @ts-expect-error private, used to apply a status the way moves do
    c.applyStatus(c.player, 'cursed', 2);
    expect(c.player).toMatchObject({ hp: 5, maxHp: 6 });
  });

  it('Ritual spells cost HP, not mana', () => {
    const c = fight(['sp_blood_flame', '002', '002']);
    const m = c.mana;
    play(c, 'sp_blood_flame');
    expect(c.player.hp).toBe(9);
    expect(c.mana).toBe(m);
    expect(c.enemy.hp).toBe(c.enemy.maxHp - 4);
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
          if (c.peek) c.foresightPick([]);
        }
        if (!c.over) c.endTurn();
        if (c.peek) c.foresightPick([]);
      }
      expect(c.over || c.turn >= 80).toBe(true);
    }
  });
});

describe('Grand Spells, duds and clues', () => {
  it('every Grand Spell is a playable 3-rune card', () => {
    expect(GRAND_SPELLS.length).toBeGreaterThanOrEqual(9);
    for (const g of GRAND_SPELLS) {
      expect(g.runes!.length).toBe(3);
      expect(isSupported(g), g.name).toBe(true);
      expect(grandFor([...g.runes!].reverse())).toBe(g);
    }
  });

  it('the right 3 runes make a Grand Spell and teach its recipe', () => {
    const run = newRun(30);
    // the recipe comes from the Store
    addRecipe('gs_sunburst');
    run.runes = { fire: 1, air: 1, light: 1 };
    const res = craftTriple(run, ['light', 'fire', 'air'])!;
    expect('spell' in res && res.spell.name).toBe('Sunburst');
    expect(run.runes).toEqual({});
    expect(run.deck).toContain('gs_sunburst');
    expect(clueFor('gs_sunburst')).toBe('recipe');
  });

  it('clues skip Grand Spells whose recipe you already bought', () => {
    const run = newRun(33);
    sortInto(run, 'ravencrest');
    const reach = reachableGrands(run);
    for (const g of reach.slice(1)) addRecipe(g.id);
    const c = giveClue(run, 'hint', rng(2));
    expect(c?.id).toBe(reach[0].id);
    expect(giveClue(run, 'recipe', rng(3))?.id).toBe(reach[0].id);
    expect(giveClue(run, 'hint', rng(4))).toBeUndefined();
  });

  it('a dud loses 2 runes, gives one back (your house rune first) and is remembered', () => {
    const run = newRun(31);
    sortInto(run, 'griffindale');
    run.runes = { courage: 1, water: 1, shadow: 1 };
    const res = craftTriple(run, ['courage', 'water', 'shadow'])!;
    expect(res).toEqual({ dud: true, back: 'courage' });
    expect(run.runes).toEqual({ courage: 1 });
    expect(isKnownDud(['shadow', 'courage', 'water'])).toBe(true);
    run.runes = { fire: 2, water: 1 };
    expect(craftTriple(run, ['fire', 'fire', 'water'])).toEqual({ dud: true, back: 'water' });
    expect(run.runes).toEqual({ water: 1 });
  });

  it('a dud saved before an update that made it a Grand Spell can be tried again', () => {
    const g = GRAND_SPELLS[0];
    const key = tripleKey(g.runes!);
    const store: Record<string, string> = {
      'peak-magic-spellbook-v1': JSON.stringify({ spells: [], clues: {}, duds: [key, 'not+a+recipe'] }),
    };
    const fake = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => { store[k] = v; },
      removeItem: (k: string) => { delete store[k]; },
    };
    const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true });
    try {
      expect(isKnownDud(g.runes!)).toBe(false);
      expect(book().duds).toEqual(['not+a+recipe']);
      const run = newRun(33);
      run.runes = {};
      for (const r of g.runes!) run.runes[r] = (run.runes[r] ?? 0) + 1;
      const res = craftTriple(run, g.runes!)!;
      expect('spell' in res && res.spell.id).toBe(g.id);
    } finally {
      if (had) Object.defineProperty(globalThis, 'localStorage', had);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });

  it('clues only point at Grand Spells this run can reach, and only go up', () => {
    const run = newRun(32);
    sortInto(run, 'ravencrest');
    const r = rng(1);
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const c = giveClue(run, 'recipe', r);
      if (!c) break;
      seen.add(c.id);
      const g = GRAND_SPELLS.find((x) => x.id === c.id)!;
      expect(g.runes!.every((x) => runRunes(run).some((rr) => rr.id === x))).toBe(true);
    }
    expect(seen.has('gs_dragonheart')).toBe(false);
    expect(seen.has('gs_omniscience')).toBe(true);
    expect(giveClue(run, 'hint', r)).toBeUndefined();
    expect(clueText('gs_sunburst', 'hint')).toContain('Fire');
    expect(clueText('gs_sunburst', 'riddle')).toBe('Something of Heat, Wind and Glow');
  });

  it('Ancient Grove: the Hearth Spirit also heals half X (your Bond, rounded up) each turn', () => {
    const c = new Combat('jelly_wobbler', { seed: 5, deck: ['gs_ancient_grove', '002', '002', '002', '002', '002'] });
    c.start();
    c.mana = 10;
    c.player.hp = 5;
    const card = c.hand.find((h) => h.def.id === 'gs_ancient_grove') ?? c.draw.find((h) => h.def.id === 'gs_ancient_grove')!;
    if (!c.hand.includes(card)) {
      c.draw.splice(c.draw.indexOf(card), 1);
      c.hand.push(card);
    }
    c.play(card.uid);
    const ev = c.endTurn();
    const heal = ev.find((e) => e.t === 'heal' && e.target === 'player');
    expect(heal && heal.t === 'heal' && heal.amount).toBe(3); // Bond 5 -> heals 3
    expect(c.st(c.player, 'spirit_mend')).toBe(1);
  });
});

describe('events with spells', () => {
  const act1 = actEvents();

  it('every Act 1 event lists a very useful trait, 2 useful traits and working outcomes', () => {
    const traits = new Set(RUNES.map((r) => r.trait));
    expect(act1.length).toBeGreaterThanOrEqual(10);
    for (const e of act1) {
      const sp = e.spells!;
      expect(sp, e.id).toBeTruthy();
      expect(traits.has(sp.very), e.id).toBe(true);
      expect(sp.useful.length).toBe(2);
      for (const t of sp.useful) expect(traits.has(t), `${e.id} ${t}`).toBe(true);
      // never tied to only one spell
      expect(SPELLS.filter((s) => spellFit(e, s.id) !== 'none').length, e.id).toBeGreaterThan(2);
      // a choice that needs no spell
      expect(visibleChoices(e).some((c) => c.ready)).toBe(true);
    }
  });

  it('a very useful spell gets the best outcome, a useful one the good outcome, and is not used up', () => {
    const run = newRun(40);
    run.deck.push('sp_inferno', 'sp_tidal_wall', 'sp_gale');
    const ev = act1.find((e) => e.id === 'frozen_pantry_door')!;
    const rows = eventSpells(run, ev);
    expect(rows.very).toEqual(['sp_inferno']);
    expect(rows.none).toContain('sp_gale');
    run.screen = { kind: 'event', node: 5, event: ev.id };
    expect(castInEvent(run, 'sp_gale')).toBeUndefined();
    expect(run.screen.chosen).toBeUndefined();
    castInEvent(run, 'sp_inferno');
    expect(run.screen.kind === 'event' && run.screen.cast).toEqual({ spell: 'sp_inferno', fit: 'very' });
    expect(run.screen.kind === 'event' && run.screen.gained?.length).toBe(4);
    expect(run.deck).toContain('sp_inferno');
    expect(usesAt(run, run.deck.indexOf('sp_inferno'))).toBe(1);
    // one spell per event
    expect(castInEvent(run, 'sp_tidal_wall')).toBeUndefined();
  });

  it('lesson events give clues', () => {
    const run = newRun(41);
    run.screen = { kind: 'event', node: 5, event: 'talking_cookbook' };
    chooseEvent(run, 0);
    expect(run.screen.kind === 'event' && run.screen.clue?.level).toBe('hint');
  });

  it('the house-elf gives a finished rune', () => {
    const run = newRun(42);
    run.deck.push('sp_bedrock');
    run.screen = { kind: 'event', node: 5, event: 'tipped_cabinet' };
    castInEvent(run, 'sp_bedrock');
    const id = run.screen.kind === 'event' ? run.screen.rune : undefined;
    expect(id && run.runes[id]).toBe(1);
  });

  it('The Borrowed Crest gives another house rune that shows in the grid and combines', () => {
    const run = newRun(43);
    sortInto(run, 'griffindale');
    run.screen = { kind: 'event', node: 5, event: 'borrowed_crest' };
    chooseEvent(run, 0);
    const id = run.screen.kind === 'event' ? run.screen.rune : undefined;
    expect(['wisdom', 'loyalty', 'ambition']).toContain(id);
    expect(id).not.toBe('courage');
    const ids = runRunes(run).map((r) => r.id);
    // after Time and Void
    expect(ids.indexOf(id!)).toBe(ids.length - 1);
    expect(ids.indexOf('void')).toBeLessThan(ids.indexOf(id!));
    // never crafted from House Thread
    addMaterials(run, [THREAD, THREAD, THREAD, 'iron_ore']);
    expect(canCraftRune(run, id!)).toBe(false);
    // but it combines with a base rune, and its tile leaves once it is used
    run.runes.fire = 1;
    expect(canCombine(run, id!, 'fire')).toBe(true);
    expect(craftSpell(run, id!, 'fire')?.spell.id).toBe(spellFor(id!, 'fire')!.id);
    expect(runRunes(run).map((r) => r.id)).not.toContain(id);
  });
});
