import { beforeEach, describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { RUNES, RUNE_BY_ID, addClue, buyGrandRecipe, craftRune, craftTriple, discover, grandRecipeState, knownSpells, knowsRecipe, resetSpellbook, runRunes, canCraftRune } from '../src/game/craft';
import {
  HOUSE_CARDS, RECIPE_PRICE, WANDS, WAND_BY_ID, buyHouseCard, buyRecipe, buyWand, coinFor, endRun, meta, migrateMeta, noteEnemy, noteFound, ownedHouseCards, resetMeta, selectWand, wandState, updateMeta,
} from '../src/game/meta';
import { castInEvent, chooseStarter, enter, evoSteps, newRun, relicOffers, removePrice, runResult, sortInto, spellFit, starterOf } from '../src/game/run';
import { EVENTS, GRAND_SPELLS, SPELLS, cardDef, isSupported } from '../src/game/data';
import { rng } from '../src/game/engine';

beforeEach(() => {
  resetMeta();
  resetSpellbook();
});

// a full run: 3 years of 13 floors, Graduation's 2, about 19 fights
const win = { floors: 41, fights: 19, elites: 3, recipes: 15, won: true } as const;

function fight(deck: string[], wand?: string, enemy = 'bobby'): Combat {
  const c = new Combat(enemy, { seed: 7, deck, relics: wand ? [wand] : [] });
  c.start();
  return c;
}

describe('all 14 runes and 105 spells', () => {
  it('has 14 runes and 105 two-rune spells', () => {
    expect(RUNES.length).toBe(14);
    expect(SPELLS.length).toBe(105);
  });

  it('crafts a rare rune from 2 of its material and 1 Moonsilver', () => {
    const run = newRun(1);
    expect(runRunes(run).map((r) => r.id)).toEqual(expect.arrayContaining(['time', 'void']));
    run.mats = { hourglass_sand: 2 };
    expect(canCraftRune(run, 'time')).toBe(false);
    run.mats.moonsilver = 1;
    expect(craftRune(run, 'time')).not.toBeNull();
    expect(run.runes.time).toBe(1);
    expect(run.mats).toEqual({});
    expect(RUNE_BY_ID.time.group).toBe('rare');
  });

  it('pierce ignores Block and strip removes it', () => {
    const c = fight(['sp_oblivion', 'sp_vacuum']);
    c.mana = 10;
    c.enemy.block = 20;
    const hp = c.enemy.hp;
    c.play(c.hand.find((x) => x.def.id === 'sp_oblivion')!.uid);
    expect(c.enemy.hp).toBe(hp - 7);
    c.play(c.hand.find((x) => x.def.id === 'sp_vacuum')!.uid);
    expect(c.enemy.block).toBe(0);
  });

  it('Paradox plays your last spell again', () => {
    const c = fight(['sp_oblivion', 'sp_paradox']);
    c.mana = 10;
    const hp = c.enemy.hp;
    c.play(c.hand.find((x) => x.def.id === 'sp_oblivion')!.uid);
    c.play(c.hand.find((x) => x.def.id === 'sp_paradox')!.uid);
    expect(c.enemy.hp).toBe(hp - 14);
  });
});

describe('wands and COIN', () => {
  it('starts with the free Willow Wand and no COIN', () => {
    expect(meta()).toMatchObject({ coin: 0, wands: ['willow'], wand: 'willow' });
    expect(WANDS.length).toBe(16);
  });

  const loss = (floors: number) => ({ floors, fights: 2, elites: 0, recipes: 3, won: false });

  it('pays about 200 COIN for a Normal win and more on higher difficulty', () => {
    expect(coinFor(win)).toBeGreaterThanOrEqual(180);
    expect(coinFor(win)).toBeLessThanOrEqual(220);
    expect(coinFor(loss(6))).toBeLessThan(80);
    expect(coinFor({ ...win, tier: 'hard' })).toBeGreaterThan(coinFor(win));
    expect(coinFor({ ...win, tier: 'nightmare' })).toBeGreaterThan(coinFor({ ...win, tier: 'hard' }));
  });

  it('earns COIN at the end of a run and buys a wand with it', () => {
    expect(wandState('holly')).toBe('locked');
    const got = endRun(loss(13));
    expect(meta().coin).toBe(got);
    expect(meta().cleared.normal).toBeUndefined();
    endRun(win);
    expect(meta().cleared.normal).toBe(true);
    const before = meta().coin;
    expect(buyWand('holly')).toBe(true);
    expect(meta().wand).toBe('holly');
    expect(meta().coin).toBe(before - WAND_BY_ID.holly.price);
    expect(buyWand('holly')).toBe(false);
    expect(selectWand('willow')).toBe(true);
    expect(selectWand('pine')).toBe(false);
  });

  it('keeps the Wands page locked until an Easy win, then every wand is for sale (Khen, 2026-12-25)', () => {
    endRun(loss(13));
    endRun(loss(13));
    endRun(loss(13));
    const others = WANDS.filter((w) => w.id !== 'willow');
    for (const w of others) expect(wandState(w.id)).toBe('locked');
    expect(wandState('willow')).toBe('owned');
    updateMeta((m) => ({ ...m, coin: 1000 }));
    expect(buyWand('pine')).toBe(false);
    endRun({ ...win, tier: 'easy' }, { at: 1, origin: 'muggle', house: 'huffleball', relics: [], deck: 5 });
    for (const w of others) expect(wandState(w.id)).toBe('buy');
    expect(buyWand('ebony')).toBe(true);
  });

  it('a harder win opens the Wands page too, and wands already owned stay owned', () => {
    updateMeta((m) => ({ ...m, wands: ['willow', 'pine'] }));
    expect(wandState('pine')).toBe('owned');
    endRun({ ...win, tier: 'normal' });
    expect(wandState('ebony')).not.toBe('locked');
  });

  it('counts elites beaten but not an elite that ended the run', () => {
    const run = newRun(3);
    const elite = run.map.find((n) => n.kind === 'elite')!;
    run.path = [0, elite.id];
    expect(runResult(run, false).elites).toBe(0);
    run.path = [elite.id, 0];
    expect(runResult(run, false).elites).toBe(1);
  });

  it('Holly gives 3 Block, Sunwood 1 mana and Pine 1 card at the start of a fight', () => {
    const deck = Array(10).fill('000');
    const base = fight(deck);
    expect(fight(deck, 'holly').player.block).toBe(base.player.block + 3);
    expect(fight(deck, 'sunwood').mana).toBe(base.mana + 1);
    expect(fight(deck, 'pine').hand.length).toBe(base.hand.length + 1);
    expect(fight(deck, 'driftwood').maxHand()).toBe(base.maxHand() + 1);
  });

  it('Maple makes the shop cheaper', () => {
    const total = (wand?: string): number => {
      const run = newRun(5, wand);
      const shop = run.map.find((n) => n.kind === 'shop')!;
      const from = run.map.find((n) => n.next.includes(shop.id))!;
      run.path = [from.id];
      enter(run, shop.id);
      expect(run.screen.kind).toBe('shop');
      return run.screen.kind === 'shop' ? run.screen.stock.filter((i) => i.kind !== 'familiar').reduce((t, i) => t + i.price, 0) : 0;
    };
    expect(total('maple')).toBeLessThan(total() * 0.85);
    expect(removePrice(newRun(5, 'maple'))).toBeLessThan(removePrice(newRun(5)));
  });

  it('Ash starts you with 3 materials and Ebony with a base rune', () => {
    const ash = newRun(9, 'ash');
    expect(Object.values(ash.mats).reduce((a, b) => a + b, 0)).toBe(3);
    const ebony = newRun(9, 'ebony');
    expect(Object.keys(ebony.runes)).toHaveLength(1);
    expect(RUNE_BY_ID[Object.keys(ebony.runes)[0]].group).toBe('base');
    expect(newRun(9).mats).toEqual({});
  });

  it('Cherry cuts evolution steps by 20%', () => {
    const run = newRun(3, 'cherry');
    expect(evoSteps('sp_inferno')).toEqual([4, 10, 20]);
    expect(evoSteps('sp_inferno', run)).toEqual([4, 8, 16]);
  });

  it('Oak shows 4 relic choices', () => {
    const r = rng(4);
    const all = RUNES.filter((x) => x.group === 'base').map((x) => x.id);
    expect(relicOffers(newRun(1), all, r).length).toBe(3);
    expect(relicOffers(newRun(1, 'oak'), all, rng(4)).length).toBe(4);
  });

  it('Elm gives every rune back on the first dud only', () => {
    const run = newRun(2, 'elm');
    run.runes = { fire: 2, water: 2, earth: 2 };
    const t = craftTriple(run, ['fire', 'water', 'earth']);
    expect(t && 'dud' in t && t.refund).toBe(true);
    expect(run.runes).toEqual({ fire: 2, water: 2, earth: 2 });
    const t2 = craftTriple(run, ['fire', 'water', 'earth']);
    expect(t2 && 'dud' in t2 && !t2.refund).toBe(true);
    expect(Object.values(run.runes).reduce((a, b) => a + b, 0)).toBe(4);
  });

  it('Glass turns a useful spell into the best outcome', () => {
    let found = false;
    for (const ev of EVENTS) {
      if (!ev.spells || JSON.stringify(ev.spells.best) === JSON.stringify(ev.spells.good)) continue;
      const sp = SPELLS.find((x) => spellFit(ev, x.id) === 'useful');
      if (!sp) continue;
      const out = (wand: string): string => {
        const run = newRun(8, wand);
        run.screen = { kind: 'event', node: 0, event: ev.id };
        run.deck.push(sp.id);
        castInEvent(run, sp.id);
        const { wand: _w, ...rest } = run;
        void _w;
        return JSON.stringify(rest);
      };
      const best = (): string => {
        const run = newRun(8, 'willow');
        run.screen = { kind: 'event', node: 0, event: ev.id };
        run.deck.push(sp.id);
        // what a very useful spell would have given
        ev.spells!.overrides = { ...(ev.spells!.overrides ?? {}), [sp.id]: 'very' };
        castInEvent(run, sp.id);
        delete ev.spells!.overrides![sp.id];
        run.screen = { ...run.screen, cast: { spell: sp.id, fit: 'useful' } } as typeof run.screen;
        const { wand: _w, ...rest } = run;
        void _w;
        return JSON.stringify(rest);
      };
      expect(out('glass')).not.toBe(out('willow'));
      expect(out('glass')).toBe(best());
      found = true;
      break;
    }
    expect(found).toBe(true);
  });

  it('Hazel heals 1 after a fight', async () => {
    const { fightOver } = await import('../src/game/run');
    const run = newRun(6, 'hazel');
    run.screen = { kind: 'fight', node: run.map.find((n) => n.kind === 'fight')!.id };
    fightOver(run, true, 5);
    expect(run.hp).toBe(6);
  });
});

describe('store, bestiary and library', () => {
  it('older saves keep their COIN and wands and gain the new fields', () => {
    const m = migrateMeta({ coin: 120, wands: ['willow', 'pine'], wand: 'pine', history: [{ at: 1, won: false, floors: 5, fights: 2, recipes: 1, coin: 20, relics: ['chipped_teacup'], deck: 6, killedBy: 'grumpy_muffin' }] } as never);
    expect(m).toMatchObject({ coin: 120, wands: ['willow', 'pine'], wand: 'pine', houseCards: [], recipes: [] });
    expect(m.seen).toEqual(['grumpy_muffin']);
    expect(m.found.relics).toEqual(['chipped_teacup']);
    expect(m.beaten).toEqual({});
  });

  it('turns an old beaten list into counts of 1 and keeps newer counts', () => {
    expect(migrateMeta({ coin: 0, beaten: ['bobby', 'grumpy_muffin'] } as never).beaten).toEqual({ bobby: 1, grumpy_muffin: 1 });
    expect(migrateMeta({ coin: 0, beaten: { bobby: 7, spider: 0, x: 'bad' } } as never).beaten).toEqual({ bobby: 7 });
  });

  it('sells 5 stronger house cards per house for 200 to 400 COIN', () => {
    for (const h of ['griffindale', 'ravencrest', 'huffleball', 'slytherwyn']) {
      const cs = HOUSE_CARDS.filter((c) => c.house === h);
      expect(cs.length).toBe(5);
      for (const c of cs) {
        expect(c.price).toBeGreaterThanOrEqual(200);
        expect(c.price).toBeLessThanOrEqual(400);
        expect(isSupported(cardDef(c.id)), c.name).toBe(true);
      }
    }
  });

  it('a bought house card can replace the default after the Sorting', () => {
    const card = HOUSE_CARDS.find((c) => c.house === 'griffindale')!;
    const run = newRun(5);
    sortInto(run, 'griffindale');
    expect(chooseStarter(run, card.id)).toBe(false);
    endRun(win);
    endRun(win);
    expect(buyHouseCard(card.id)).toBe(true);
    expect(ownedHouseCards('griffindale').map((c) => c.id)).toEqual([card.id]);
    expect(chooseStarter(run, card.id)).toBe(true);
    expect(starterOf(run)).toBe(card.id);
    expect(run.deck).not.toContain('101');
    expect(chooseStarter(run, '101')).toBe(true);
    expect(run.deck.filter((c) => c === '101').length).toBe(1);
    expect(evoSteps(card.id)).toEqual(evoSteps('101'));
  });

  it('the right 3 runes craft a Grand Spell even without buying its recipe', () => {
    const run = newRun(6);
    run.runes = { fire: 1, air: 1, light: 1 };
    const t = craftTriple(run, ['fire', 'air', 'light']);
    expect(t && 'spell' in t && t.spell.id).toBe('gs_sunburst');
    expect(run.runes).toEqual({});
    expect(meta().recipes).toEqual([]);
  });

  it('a recipe you already know is shown as Known and never sold', () => {
    endRun(win);
    endRun(win);
    const coin = meta().coin;
    expect(grandRecipeState('gs_sunburst')).toBe('buy');
    // crafted it by guessing the runes
    const run = newRun(7);
    run.runes = { fire: 1, air: 1, light: 1 };
    craftTriple(run, ['fire', 'air', 'light']);
    expect(grandRecipeState('gs_sunburst')).toBe('owned');
    expect(buyGrandRecipe('gs_sunburst')).toBe(false);
    // given the full answer by an event clue
    const other = GRAND_SPELLS.find((g) => g.id !== 'gs_sunburst')!;
    addClue(other.id, 'riddle');
    expect(grandRecipeState(other.id)).toBe('buy');
    addClue(other.id, 'recipe');
    expect(grandRecipeState(other.id)).toBe('owned');
    expect(buyGrandRecipe(other.id)).toBe(false);
    expect(meta().coin).toBe(coin);
    expect(meta().recipes).toEqual([]);
    // an unknown one is still for sale, once
    const third = GRAND_SPELLS.find((g) => g.id !== 'gs_sunburst' && g.id !== other.id)!;
    expect(buyGrandRecipe(third.id)).toBe(true);
    expect(meta().coin).toBe(coin - RECIPE_PRICE[third.id]);
    expect(buyGrandRecipe(third.id)).toBe(false);
    expect(buyRecipe(third.id)).toBe(false);
  });

  it('knows a Grand Spell that was crafted, bought or given in full by a clue (Library and Spellbook agree)', () => {
    const [crafted, bought, told, hinted] = GRAND_SPELLS;
    expect(knownSpells()).toEqual([]);
    discover(SPELLS[0].id);
    discover(crafted.id);
    addClue(crafted.id, 'recipe');
    endRun({ floors: 41, fights: 19, elites: 3, recipes: 0, won: true });
    endRun({ floors: 41, fights: 19, elites: 3, recipes: 0, won: true });
    expect(buyGrandRecipe(bought.id)).toBe(true);
    addClue(told.id, 'recipe');
    addClue(hinted.id, 'riddle');
    expect(knownSpells().sort()).toEqual([SPELLS[0].id, crafted.id, bought.id, told.id].sort());
    expect(GRAND_SPELLS.filter((g) => knowsRecipe(g.id)).length).toBe(3);
  });

  it('remembers foes met and beaten, and things found', () => {
    noteEnemy('bobby');
    noteEnemy('grumpy_muffin', true);
    expect(meta().seen).toEqual(['bobby', 'grumpy_muffin']);
    expect(meta().beaten).toEqual({ grumpy_muffin: 1 });
    noteEnemy('grumpy_muffin', true);
    noteEnemy('salt_and_pepper', true);
    expect(meta().beaten).toEqual({ grumpy_muffin: 2, salt_and_pepper: 1 });
    expect(meta().seen).toEqual(['bobby', 'grumpy_muffin', 'salt_and_pepper']);
    noteFound(['ember_coal'], ['fire'], []);
    noteFound(['ember_coal', 'dew_pearl'], [], ['chipped_teacup']);
    expect(meta().found).toEqual({ mats: ['ember_coal', 'dew_pearl'], runes: ['fire'], relics: ['chipped_teacup'], potions: [] });
  });

  it('Brave cards hit harder at half HP or less', () => {
    const hit = (hp: number): number => {
      const c = new Combat('jelly_wobbler', { seed: 7, deck: Array(6).fill('153') });
      c.start();
      c.mana = 10;
      c.player.hp = hp;
      const before = c.enemy.hp + c.enemy.block + c.enemy.armor;
      c.play(c.hand[0].uid);
      return before - (c.enemy.hp + c.enemy.block + c.enemy.armor);
    };
    expect(cardDef('153').name).toBe('Daring Lunge');
    expect(hit(5) - hit(10)).toBe(3);
  });
});
