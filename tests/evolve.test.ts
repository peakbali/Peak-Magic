import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { cardDef } from '../src/game/data';
import {
  RELIC_RUNES, battleDeck, canCraftRelic, craftRelic, evolutionsToOffer, evolve, evolveCost, evolveRuneCost, markEvoOffered, readyEvolutions, fightOver, newRun, pickCraftedRelic,
  copiesOf, evoAt, recordPlays, relicOffers, removeCard, rest, takeRelic, usesAt,
} from '../src/game/run';
import { rng } from '../src/game/engine';
import { RELIC_BY_ID } from '../src/game/data';

describe('evolution', () => {
  it('default rules: stage 2 adds 1 to the main number, 3A adds 2 more, 3B costs 1 less', () => {
    expect(cardDef('sp_inferno@2').text).toBe('Deal 4 damage. Apply 3 Burn.');
    expect(cardDef('sp_inferno@2').name).toBe('Inferno II');
    expect(cardDef('sp_inferno@3a').effects[0].amount).toBe(6);
    expect(cardDef('sp_inferno@3b').cost).toBe(1);
    expect(cardDef('sp_tidal_wall@2').text).toBe('Gain 6 Block. Overflow 2: gain 2 more.');
  });

  it('0-cost spells draw 1 at stage 2; stage 4B gains Rebound, 4A repeats at half strength', () => {
    const s2 = cardDef('sp_swift_thought@2');
    expect(s2.text).toMatch(/Draw 3 cards/);
    expect(cardDef('sp_swift_thought@3b').keywords).not.toContain('vanish');
    expect(cardDef('sp_inferno@4b').keywords).toContain('rebound');
    expect(cardDef('sp_inferno@4a').text).toBe('Deal 6 damage. Apply 3 Burn. Deal 3 damage again.');
  });

  it('starter cards follow their own trees', () => {
    expect(cardDef('000@3b').text).toBe('Deal 1 damage twice.');
    expect(cardDef('001@3b').cost).toBe(0);
    expect(cardDef('002@4a').effects).toEqual([{ op: 'block', amount: 6 }, { op: 'armor', amount: 1 }]);
  });

  it('every spell builds a valid card at every stage', () => {
    for (const id of ['sp_inferno', 'sp_bloom', 'sp_silver_tongue', 'sp_loyal_bond', 'sp_coil', 'gs_sunburst', '101', '201', '301', '401']) {
      for (const t of ['2', '3a', '3b', '4a', '4b']) {
        const d = cardDef(`${id}@${t}`);
        expect(d.effects.length, `${id}@${t}`).toBeGreaterThan(0);
        expect(d.cost).toBeGreaterThanOrEqual(0);
        expect(d.text).not.toMatch(/undefined|NaN/);
      }
    }
  });

  it('uses make a card ready; gold pays 50 / 75 / 100; stage 3 needs a path', () => {
    expect([2, 3, 4].map(evolveCost)).toEqual([50, 75, 100]);
    const run = newRun(1);
    run.deck.push('sp_inferno', 'sp_inferno');
    const at = run.deck.length - 2;
    const copy = copiesOf(run)[at].n;
    run.gold = 0;
    recordPlays(run, { [at]: 4 });
    expect(evoAt(run, at)).toBeUndefined();
    expect(readyEvolutions(run)).toEqual([{ at, copy, id: 'sp_inferno', stage: 2, cost: 50, runes: 0, runeIds: [] }]);
    // too poor: nothing changes, the card stays ready
    expect(evolve(run, at)).toBe(false);
    run.gold = 60;
    expect(evolve(run, at)).toBe(true);
    expect(run.gold).toBe(10);
    expect(evoAt(run, at)?.stage).toBe(2);
    expect(readyEvolutions(run)).toEqual([]);
    recordPlays(run, { [at]: 16 });
    // 20 uses passes both steps, but stages are paid one at a time
    expect(readyEvolutions(run)).toEqual([{ at, copy, id: 'sp_inferno', stage: 3, cost: 75, runes: 0, runeIds: [] }]);
    run.gold = 200;
    expect(evolve(run, at)).toBe(false);
    expect(evolve(run, at, 'b')).toBe(true);
    expect(evoAt(run, at)).toEqual({ stage: 3, branch: 'b' });
    expect(run.gold).toBe(125);
    expect(evolve(run, at)).toBe(true);
    expect(run.gold).toBe(25);
    expect(battleDeck(run)).toContain('sp_inferno@4b');
    expect(evolve(run, at)).toBe(false);
  });

  it('each copy has its own uses and level: copies never share', () => {
    const run = newRun(11);
    run.deck.push('sp_inferno', 'sp_inferno', 'sp_inferno');
    const [a, b, c] = [run.deck.length - 3, run.deck.length - 2, run.deck.length - 1];
    run.gold = 500;
    recordPlays(run, { [a]: 4, [b]: 3 });
    expect(readyEvolutions(run).map((r) => r.at)).toEqual([a]);
    expect(evolve(run, b)).toBe(false);
    expect(evolve(run, a)).toBe(true);
    const deck = battleDeck(run);
    expect([deck[a], deck[b], deck[c]]).toEqual(['sp_inferno@2', 'sp_inferno', 'sp_inferno']);
    recordPlays(run, { [b]: 1, [c]: 4 });
    expect(readyEvolutions(run).map((r) => r.at)).toEqual([b, c]);
    expect(usesAt(run, a)).toBe(4);
    // removing a card keeps every other copy's progress with it
    removeCard(run, a);
    expect(battleDeck(run).slice(-2)).toEqual(['sp_inferno', 'sp_inferno']);
    expect(readyEvolutions(run).map((r) => r.at)).toEqual([a, a + 1]);
    expect(evolve(run, a + 1, undefined)).toBe(true);
    expect(battleDeck(run).slice(-2)).toEqual(['sp_inferno', 'sp_inferno@2']);
  });

  it('battle plays count for the copy that was played', () => {
    const run = newRun(12);
    run.deck = ['sp_inferno', 'sp_inferno', '002', '002', '002'];
    const c = new Combat('jelly_wobbler', { seed: 3, deck: battleDeck(run) });
    c.start();
    c.mana = 10;
    const inf = c.hand.find((h) => h.def.id === 'sp_inferno') ?? c.draw.find((h) => h.def.id === 'sp_inferno')!;
    if (!c.hand.includes(inf)) {
      c.draw.splice(c.draw.indexOf(inf), 1);
      c.hand.push(inf);
    }
    expect(inf.slot === 0 || inf.slot === 1).toBe(true);
    c.play(inf.uid);
    expect(c.slotPlays).toEqual({ [inf.slot!]: 1 });
    run.screen = { kind: 'fight', node: 0 };
    fightOver(run, true, run.hp, c.slotPlays);
    expect(usesAt(run, inf.slot!)).toBe(1);
    expect(usesAt(run, 1 - inf.slot!)).toBe(0);
  });

  it('old saves: every copy keeps the level and uses its card had', () => {
    const run = newRun(13);
    run.deck.push('sp_inferno', 'sp_inferno');
    delete run.copies;
    run.evo = { sp_inferno: { stage: 3, branch: 'a' } };
    run.uses = { sp_inferno: 12 };
    run.evoSeen = { 'sp_inferno@4': false };
    const n = run.deck.length;
    expect(battleDeck(run).slice(-2)).toEqual(['sp_inferno@3a', 'sp_inferno@3a']);
    expect(usesAt(run, n - 1)).toBe(12);
    expect(run.evo).toBeUndefined();
    expect(run.uses).toBeUndefined();
    const ks = Object.keys(run.evoSeen ?? {});
    expect(ks.length).toBe(2);
    expect(ks.every((k) => /^sp_inferno#\d+@4$/.test(k))).toBe(true);
  });

  it('Grand Spells also spend 1 / 2 / 3 runes from their own recipe, any mix', () => {
    expect([2, 3, 4].map((st) => evolveRuneCost('gs_sunburst', st))).toEqual([1, 2, 3]);
    expect(evolveRuneCost('sp_inferno', 2)).toBe(0);
    const run = newRun(5);
    run.deck.push('gs_sunburst');
    const at = run.deck.length - 1;
    run.runes = { water: 5 };
    run.gold = 500;
    recordPlays(run, { [at]: 4 });
    const [r] = readyEvolutions(run);
    expect(r).toMatchObject({ at, id: 'gs_sunburst', stage: 2, cost: 50, runes: 1, runeIds: ['fire', 'air', 'light'] });
    // a rune outside the recipe doesn't count
    expect(evolve(run, at)).toBe(false);
    expect(run.gold).toBe(500);
    run.runes.light = 1;
    expect(evolve(run, at)).toBe(true);
    expect(run.gold).toBe(450);
    expect(run.runes).toEqual({ water: 5 });
    // Lv3 needs 2: one fire and one air will do; gold alone is not enough
    recordPlays(run, { [at]: 6 });
    run.runes.fire = 1;
    expect(evolve(run, at, 'a')).toBe(false);
    expect(evolutionsToOffer(run)[0]).toMatchObject({ stage: 3, runes: 2 });
    markEvoOffered(run, readyEvolutions(run)[0]);
    expect(evolutionsToOffer(run)).toEqual([]);
    run.runes.air = 1;
    // offered again now that it can be paid
    expect(evolutionsToOffer(run).map((x) => x.id)).toEqual(['gs_sunburst']);
    expect(evolve(run, at, 'a')).toBe(true);
    expect(run.runes).toEqual({ water: 5 });
    // Lv4 takes 3, from whichever you hold most of
    recordPlays(run, { [at]: 10 });
    run.runes = { fire: 3, light: 1 };
    expect(evolve(run, at)).toBe(true);
    expect(run.runes).toEqual({ light: 1 });
    expect(run.gold).toBe(450 - 75 - 100);
  });

  it('offers a ready copy once, and again only when gold now covers it', () => {
    const run = newRun(4);
    run.deck.push('sp_inferno');
    const at = run.deck.length - 1;
    run.gold = 20;
    recordPlays(run, { [at]: 4 });
    const [r] = evolutionsToOffer(run);
    expect(r.id).toBe('sp_inferno');
    markEvoOffered(run, r);
    expect(evolutionsToOffer(run)).toEqual([]);
    run.gold = 50;
    expect(evolutionsToOffer(run).map((x) => x.id)).toEqual(['sp_inferno']);
    markEvoOffered(run, r);
    expect(evolutionsToOffer(run)).toEqual([]);
    // a second copy that gets ready is offered on its own
    run.deck.push('sp_inferno');
    recordPlays(run, { [at + 1]: 4 });
    expect(evolutionsToOffer(run).map((x) => x.at)).toEqual([at + 1]);
  });

  it('starter cards need 20 uses; a lost fight counts nothing', () => {
    const run = newRun(2);
    run.deck.push('000');
    const at = run.deck.indexOf('000');
    recordPlays(run, { [at]: 19 });
    expect(readyEvolutions(run)).toEqual([]);
    recordPlays(run, { [at]: 1 });
    expect(readyEvolutions(run).map((r) => r.at)).toEqual([at]);
    const run2 = newRun(3);
    run2.deck.push('001');
    run2.screen = { kind: 'fight', node: 0 };
    const at2 = run2.deck.indexOf('001');
    fightOver(run2, false, 0, { [at2]: 50 });
    expect(usesAt(run2, at2)).toBe(0);
  });

  it('Rebound brings the card back to your hand once per fight', () => {
    const c = new Combat('jelly_wobbler', { seed: 1, deck: ['sp_inferno@4b', '002', '002', '002', '002'] });
    c.start();
    c.mana = 10;
    const card = c.hand.find((h) => h.def.id === 'sp_inferno@4b') ?? c.draw.find((h) => h.def.id === 'sp_inferno@4b')!;
    if (!c.hand.includes(card)) {
      c.draw.splice(c.draw.indexOf(card), 1);
      c.hand.push(card);
    }
    c.play(card.uid);
    expect(c.hand).toContain(card);
    expect(c.plays.sp_inferno).toBe(1);
    c.play(card.uid);
    expect(c.hand).not.toContain(card);
  });
});

describe('relic crafting at the rest site', () => {
  const runAtRest = (): ReturnType<typeof newRun> => {
    const run = newRun(5);
    run.screen = { kind: 'rest', node: 0 };
    run.runes = { fire: 1, water: 1, earth: 1, air: 1, light: 1, life: 2 };
    return run;
  };

  it('6 different runes give 3 linked relics to choose from', () => {
    const run = runAtRest();
    expect(canCraftRelic(run)).toBe(true);
    expect(craftRelic(run, ['fire', 'water', 'earth', 'air', 'light', 'fire'])).toBeNull();
    const offers = craftRelic(run, ['fire', 'water', 'earth', 'air', 'light', 'life'])!;
    expect(offers.length).toBe(3);
    expect(new Set(offers).size).toBe(3);
    expect(run.runes).toEqual({ life: 1 });
    for (const id of offers) expect(RELIC_BY_ID[id].runes!.some((r) => ['fire', 'water', 'earth', 'air', 'light', 'life'].includes(r))).toBe(true);
    expect(pickCraftedRelic(run, offers[1])).toBe(true);
    expect(run.relics).toContain(offers[1]);
    expect(pickCraftedRelic(run, offers[0])).toBe(false);
    // crafting means no rest
    expect(rest(run)).toBe(0);
  });

  it('resting means no relic, and you need 6 kinds', () => {
    const run = runAtRest();
    rest(run);
    expect(canCraftRelic(run)).toBe(false);
    const run2 = runAtRest();
    run2.runes = { fire: 3, water: 3 };
    expect(canCraftRelic(run2)).toBe(false);
    expect(RELIC_RUNES).toBe(6);
  });

  it('offers lean toward relics matching 2 of your runes', () => {
    const run = runAtRest();
    let both = 0;
    for (let s = 0; s < 300; s++) if (relicOffers(run, ['life', 'shadow', 'fire', 'earth', 'water', 'mind'], rng(s)).includes('toxic_thimble')) both++;
    expect(both).toBeGreaterThan(100);
  });
});

describe('new relics', () => {
  const fight = (relics: string[], deck: string[]): Combat => {
    const c = new Combat('jelly_wobbler', { seed: 2, deck, relics });
    c.start();
    c.mana = 10;
    return c;
  };
  const play = (c: Combat, id: string): void => {
    const card = c.hand.find((h) => h.def.id === id) ?? c.draw.find((h) => h.def.id === id)!;
    if (!c.hand.includes(card)) {
      c.draw.splice(c.draw.indexOf(card), 1);
      c.hand.push(card);
    }
    c.play(card.uid);
  };

  it('Ember Charm adds 1 Burn, Gargoyle Bookend 1 armor', () => {
    const c = fight(['ember_charm', 'gargoyle_bookend'], ['sp_inferno', 'sp_bedrock', '002']);
    play(c, 'sp_inferno');
    expect(c.st(c.enemy, 'burn')).toBe(4);
    play(c, 'sp_bedrock');
    expect(c.player.armor).toBe(6);
  });

  it('Honey Jar mends 2 when you gain Bond; Lion\'s Banner starts you with Power', () => {
    const c = fight(['honey_jar', 'lion_s_banner'], ['sp_loyal_bond', '002', '002']);
    expect(c.st(c.player, 'power')).toBe(1);
    play(c, 'sp_loyal_bond');
    expect(c.st(c.player, 'mend')).toBe(2);
  });

  it('a crafted relic is kept', () => {
    const run = newRun(9);
    takeRelic(run, 'mirror_shard');
    expect(run.relics).toEqual(['mirror_shard']);
  });
});
