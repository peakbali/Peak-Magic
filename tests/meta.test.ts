import { beforeEach, describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { RUNES, RUNE_BY_ID, craftRune, craftTriple, resetSpellbook, runRunes, canCraftRune } from '../src/game/craft';
import { WANDS, WAND_BY_ID, buyWand, coinFor, endRun, meta, resetMeta, selectWand, wandState } from '../src/game/meta';
import { castInEvent, enter, evoSteps, newRun, relicOffers, removePrice, spellFit } from '../src/game/run';
import { EVENTS, SPELLS } from '../src/game/data';
import { rng } from '../src/game/engine';

beforeEach(() => {
  resetMeta();
  resetSpellbook();
});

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

  it('earns COIN at the end of a run and buys a wand with it', () => {
    expect(coinFor(10, 2, false)).toBe(26);
    expect(wandState('holly')).toBe('poor');
    endRun(13, 5, true);
    expect(meta().coin).toBe(13 * 2 + 15 + 25);
    expect(meta().cleared.normal).toBe(true);
    // one full win is not enough for a wand; two are
    expect(wandState('holly')).toBe('poor');
    endRun(13, 5, true);
    expect(buyWand('holly')).toBe(true);
    expect(meta().wand).toBe('holly');
    expect(meta().coin).toBe(132 - WAND_BY_ID.holly.price);
    expect(buyWand('holly')).toBe(false);
    expect(selectWand('willow')).toBe(true);
    expect(selectWand('pine')).toBe(false);
  });

  it('keeps strong wands locked until a difficulty is cleared, and potions wands for later', () => {
    endRun(200, 0, false);
    expect(wandState('oak')).toBe('locked');
    expect(wandState('sunwood')).toBe('locked');
    expect(wandState('birch')).toBe('soon');
    endRun(1, 0, true);
    expect(wandState('oak')).toBe('buy');
    expect(wandState('sunwood')).toBe('locked');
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
      return run.screen.kind === 'shop' ? run.screen.stock.reduce((t, i) => t + i.price, 0) : 0;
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
