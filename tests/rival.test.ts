// Rival Duel (Khen 2026-12-18): daily master, Spirit shop, tiers, rewards and the master's turn in battle.
import { beforeEach, describe, expect, it } from 'vitest';
import { RIVAL, afterDuel, boostMods, buyBoost, cleanRival, houseRank, buyCard, deckOf, freshRival, removeCard, kindOf, levelId, liveRival, priceOf, tierOpen, upgradeCard, upgradeCost, dayHouse, rivalDay , type RivalState, type OwnedCard } from '../src/game/rival';
import { collection, duelCards, fillShop, shopState, houseCardsOf, masterDeck, masterName, dayShop, runShop } from '../src/game/rivalDecks';
import { cardDef } from '../src/game/data';
import { discover, houseRune, resetSpellbook } from '../src/game/craft';
import { Combat } from '../src/game/engine';
import { duelDays, endRival, meta, resetMeta, rivalActive, rivalBuy, rivalStart, rivalState, rivalUpgrade, updateMeta } from '../src/game/meta';

const DAY = '2026-12-14';

beforeEach(() => {
  resetMeta();
  resetSpellbook();
});

describe('days and rotation', () => {
  it('the Rival day is the local date', () => {
    expect(rivalDay(new Date(2026, 11, 14, 9))).toBe(DAY);
    expect(rivalDay(new Date(2026, 11, 14, 23, 59))).toBe(DAY);
    expect(rivalDay(new Date(2026, 11, 15, 0, 1))).toBe('2026-12-15');
    expect(rivalDay(new Date(2027, 0, 1))).toBe('2027-01-01');
  });
  it('a new master every day, all four houses in turn', () => {
    const houses = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'].map(dayHouse);
    expect(new Set(houses.slice(0, 4)).size).toBe(4);
    expect(houses[4]).toBe(houses[0]);
    expect(houses[0]).toBe(RIVAL.rotation[0]);
    // consecutive days follow the config order, across a month end too
    const i = RIVAL.rotation.indexOf(houses[0]);
    expect(houses[1]).toBe(RIVAL.rotation[(i + 1) % 4]);
    expect(dayHouse('2027-01-01')).toBe(RIVAL.rotation[18 % 4]);
  });
  it('a run carries over midnight; no run shows a fresh one', () => {
    const s = { ...freshRival(DAY), spirit: 33, cleared: 2 };
    expect(liveRival(s, DAY)).toBe(s);
    expect(liveRival(s, '2026-12-15')).toBe(s);
    expect(liveRival(undefined, '2026-12-15')).toEqual(freshRival('2026-12-15'));
    expect(freshRival(DAY).spirit).toBe(10);
  });
});

describe('shop', () => {
  it('25 cards in all: the 3 basics plus 22 from the whole collection, the same all day, new the next day', () => {
    const all = new Set(collection());
    expect(all.size).toBe(246);
    const shop = dayShop(DAY);
    expect(shop.length).toBe(22);
    expect(new Set(shop).size).toBe(22);
    for (const id of shop) {
      expect(all.has(id)).toBe(true);
      expect(kindOf(id)).not.toBe('basic');
    }
    expect(dayShop(DAY)).toEqual(shop);
    expect(dayShop('2026-12-15')).not.toEqual(shop);
  });
  it('prices: Grand Spell 3, spell 2, basic 1', () => {
    expect(priceOf('gs_haste')).toBe(3);
    expect(priceOf('sp_inferno')).toBe(2);
    expect(priceOf('000')).toBe(1);
    expect(priceOf('001')).toBe(1);
    expect(priceOf('002')).toBe(1);
  });
  it('a shop card sells once; basics any number of times; Spirit must cover it', () => {
    let s: RivalState = { ...freshRival(DAY), owned: [] };
    s = buyCard(s, 'gs_haste', 3)!;
    expect(s.spirit).toBe(7);
    expect(buyCard(s, 'gs_haste', 3)).toBeNull();
    s = buyCard(s, '000', -1)!;
    s = buyCard(s, '000', -1)!;
    expect(s.spirit).toBe(5);
    expect(buyCard(s, 'sp_inferno', -1)).toBeNull();
    expect(deckOf(s)).toEqual(['gs_haste', '000', '000']);
    s = { ...s, spirit: 1 };
    expect(buyCard(s, 'sp_inferno', 5)).toBeNull();
  });
  it('upgrades one step at a time: Lv2 2, Lv3 4, Lv4 6 Spirit, using the evolution forms', () => {
    expect([1, 2, 3, 4].map(upgradeCost)).toEqual([2, 4, 6, null]);
    expect([1, 2, 3, 4].map((l) => levelId('sp_inferno', l))).toEqual(['sp_inferno', 'sp_inferno@2', 'sp_inferno@3a', 'sp_inferno@4a']);
    let s = buyCard({ ...freshRival(DAY), owned: [] as OwnedCard[], spirit: 14 }, 'sp_inferno', 0)!;
    expect(s.spirit).toBe(12);
    s = upgradeCard(s, 0)!;
    s = upgradeCard(s, 0)!;
    s = upgradeCard(s, 0)!;
    expect(s.spirit).toBe(0);
    expect(s.owned[0].lv).toBe(4);
    expect(upgradeCard({ ...s, spirit: 99 }, 0)).toBeNull();
    expect(deckOf(s)).toEqual(['sp_inferno@4a']);
  });
  it('a run starts with Basic Attack, Zap and Ward at Lv1', () => {
    expect(deckOf(freshRival(DAY))).toEqual(['000', '001', '002']);
  });
  it('Remove card: 5 Spirit flat, any card, any number of times, never the last card', () => {
    let s = { ...freshRival(DAY), spirit: 15 };
    s = removeCard(s, 1)!;
    expect(deckOf(s)).toEqual(['000', '002']);
    expect(s.spirit).toBe(10);
    s = removeCard(s, 0)!;
    expect(deckOf(s)).toEqual(['002']);
    expect(s.spirit).toBe(5);
    expect(removeCard({ ...s, spirit: 99 }, 0)).toBeNull();
    expect(removeCard({ ...freshRival(DAY), spirit: 4 }, 0)).toBeNull();
    expect(removeCard({ ...freshRival(DAY), spirit: 9 }, 9)).toBeNull();
  });
  it('the shop gets 5 more cards after each win, keeping the earlier ones', () => {
    const a = runShop(42, 0);
    const b = runShop(42, 2);
    expect(a.length).toBe(22);
    expect(b.length).toBe(32);
    expect(b.slice(0, 22)).toEqual(a);
    expect(new Set(b).size).toBe(32);
  });
  it('every card in the collection has all four levels', () => {
    for (const id of collection()) for (let lv = 1; lv <= 4; lv++) expect(cardDef(levelId(id, lv))).toBeTruthy();
  });
});

describe('only unlocked cards (Khen 2026-12-29)', () => {
  it('the shop sells only what the player has, and fills up as spells are found', () => {
    rivalStart(DAY, 42);
    const first = shopState(DAY).shop!;
    expect([...first].sort()).toEqual(['101', '201', '301', '401']);
    updateMeta((m) => ({ ...m, houseCards: ['151'] }));
    discover('sp_inferno');
    discover('gs_haste');
    const more = shopState(DAY).shop!;
    expect(more.slice(0, 4)).toEqual(first);
    expect(more.slice(4).sort()).toEqual(['151', 'gs_haste', 'sp_inferno']);
    expect(rivalState(DAY).shop).toEqual(more);
  });
  it('with everything known: 22 cards, 5 more per win, earlier slots stay', () => {
    const all = new Set(collection());
    const a = fillShop(freshRival(DAY, 9), all);
    expect(new Set(a.shop).size).toBe(22);
    expect(fillShop(a, all)).toBe(a);
    const b = fillShop({ ...a, wins: 1 }, all);
    expect(b.shop!.slice(0, 22)).toEqual(a.shop);
    expect(new Set(b.shop).size).toBe(27);
    expect(cleanRival(JSON.parse(JSON.stringify(b)))!.shop).toEqual(b.shop);
  });
  it('a run saved before this keeps its known cards and what was sold', () => {
    const old = { ...freshRival(DAY, 42), bought: [1, 3] };
    const was = runShop(42);
    const known = new Set([was[0], was[3], was[5]]);
    const s = fillShop(old, known);
    expect(s.shop).toEqual([was[0], was[3], was[5]]);
    expect(s.bought).toEqual([1]);
  });
  it('the master never plays a spell the player has not found; still 7 cards', () => {
    for (const day of ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'])
      for (let t = 0; t < 4; t++) {
        const none = masterDeck(day, t, duelCards());
        expect(none.length).toBe(7);
        expect(none.some((id) => ['grand', 'spell'].includes(kindOf(id)))).toBe(false);
        const full = masterDeck(day, t);
        expect(masterDeck(day, t, new Set(collection()))).toEqual(full);
        const spell = full.find((id) => kindOf(id) === 'spell')!;
        expect(masterDeck(day, t, new Set([spell.split('@')[0]]))).toContain(spell);
      }
  });
});

describe('tiers and rewards', () => {
  it('tiers open in order; every win pays, replays too; a loss pays nothing', () => {
    let s = freshRival(DAY);
    expect([0, 1, 2, 3].map((i) => tierOpen(s, i))).toEqual([true, false, false, false]);
    expect(afterDuel(s, 1, true).coin).toBe(0);
    let r = afterDuel(s, 0, false);
    expect(r.coin).toBe(0);
    expect(r.state.cleared).toBe(0);
    r = afterDuel(s, 0, true);
    expect([r.spirit, r.coin]).toEqual([6, 25]);
    s = r.state;
    expect(s.spirit).toBe(16);
    expect(tierOpen(s, 1)).toBe(true);
    r = afterDuel(s, 0, true); // replay pays again
    expect([r.spirit, r.coin, r.state.cleared]).toEqual([6, 25, 1]);
    s = afterDuel(s, 1, true).state;
    s = afterDuel(s, 2, true).state;
    r = afterDuel(s, 3, true);
    expect([r.spirit, r.coin, r.state.cleared, r.done]).toEqual([0, 100, 4, true]);
    expect(RIVAL.tiers.map((t) => [t.spirit, t.coin])).toEqual([[6, 25], [9, 50], [12, 75], [0, 100]]);
  });
  it('meta keeps the run, pays COIN and leaves history alone', () => {
    expect(rivalActive()).toBe(false);
    rivalStart(DAY, 42);
    expect(rivalActive()).toBe(true);
    expect(rivalBuy('000', -1, DAY)).toBe(true);
    expect(rivalUpgrade(0, DAY)).toBe(true);
    expect(rivalState(DAY).spirit).toBe(7);
    const coin = meta().coin;
    expect(endRival(0, true, DAY)).toEqual({ coin: 25, spirit: 6, done: false });
    expect(meta().coin).toBe(coin + 25);
    expect(rivalState(DAY).spirit).toBe(13);
    expect(rivalState(DAY).cleared).toBe(1);
    expect(meta().history.length).toBe(0);
    // the run carries over midnight (only the master changes)
    expect(rivalState('2026-12-15').spirit).toBe(13);
    // Start new wipes it
    rivalStart(DAY, 7);
    expect(rivalState(DAY).spirit).toBe(10);
    expect(deckOf(rivalState(DAY))).toEqual(['000', '001', '002']);
  });
  it('beating Nightmare closes the run, so the next visit starts new', () => {
    rivalStart(DAY, 1);
    endRival(0, true, DAY);
    endRival(1, true, DAY);
    endRival(2, true, DAY);
    const coin = meta().coin;
    expect(endRival(3, true, DAY)).toEqual({ coin: 100, spirit: 0, done: true });
    expect(meta().coin).toBe(coin + 100);
    expect(rivalActive()).toBe(false);
    expect(rivalState(DAY).cleared).toBe(0);
    // an old save with every tier beaten is dropped
    expect(cleanRival({ ...freshRival(DAY), cleared: 4 })).toBeUndefined();
  });
  it('a Duel win marks the day for the calendar and streak (losses do not)', () => {
    rivalStart(DAY, 3);
    endRival(0, false, DAY);
    expect(duelDays().days ?? []).toEqual([]);
    endRival(0, true, DAY);
    endRival(1, true, DAY);
    expect(duelDays()).toMatchObject({ days: [DAY], streak: 1, wins: 1 });
    endRival(1, true, '2026-12-15');
    expect(duelDays()).toMatchObject({ days: [DAY, '2026-12-15'], streak: 2, wins: 2 });
    // a Nightmare win that closes the run still counts
    endRival(2, true, '2026-12-16');
    endRival(3, true, '2026-12-16');
    expect(rivalActive()).toBe(false);
    expect(duelDays().streak).toBe(3);
  });
  it('each run has its own shop; old saves keep the day\'s shop', () => {
    expect(runShop(1)).not.toEqual(runShop(2));
    const { seed: _s, ...old } = freshRival(DAY, 5);
    expect(runShop(cleanRival(old)!.seed)).toEqual(dayShop(DAY));
  });
});

describe('shop boosts', () => {
  it('+1 mana, +1 draw, +1 hand for 10 Spirit each, once a day, saved and fed to the duel', () => {
    expect(RIVAL.boosts).toEqual({ mana: 10, draw: 10, hand: 10 });
    const s = freshRival(DAY);
    const a = buyBoost(s, 'mana')!;
    expect(a.spirit).toBe(0);
    expect(buyBoost(a, 'mana')).toBeNull();
    expect(buyBoost(a, 'draw')).toBeNull(); // no Spirit left
    const b = buyBoost(buyBoost({ ...a, spirit: 20 }, 'draw')!, 'hand')!;
    expect(boostMods(b)).toEqual({ extra_mana: 1, extra_draw: 1, max_hand: 1 });
    expect(cleanRival(JSON.parse(JSON.stringify(b)))!.boosts).toEqual(['mana', 'draw', 'hand']);
    expect(cleanRival({ ...b, boosts: ['bogus'] })!.boosts).toEqual([]);
    const c = new Combat('rival_griffindale', { seed: 1, deck: ['000', '001', '002'], playerHp: RIVAL.hp, playerMaxHp: RIVAL.hp, mastery: {}, mods: boostMods(b), duel: { house: 'griffindale', name: 'M', deck: masterDeck(DAY, 0) } });
    expect(c.manaPerTurn()).toBe(RIVAL.mana_per_turn + 1);
    expect(c.drawPerTurn()).toBe(RIVAL.draw_per_turn + 1);
    expect(c.maxHand()).toBe(RIVAL.max_hand + 1);
  });
});

describe('master deck', () => {
  it('7 cards: 2 house cards, a Grand Spell and a spell with the house rune, 3 basics, at the tier level', () => {
    const house = dayHouse(DAY);
    const rune = houseRune(house)!.id;
    expect(masterName(house)).toMatch(/^Professor /);
    for (let t = 0; t < 4; t++) {
      const deck = masterDeck(DAY, t);
      expect(deck.length).toBe(7);
      const base = deck.map((id) => id.split('@')[0]);
      expect(base.filter((id) => houseCardsOf(house).includes(id)).length).toBe(2);
      const grand = base.filter((id) => kindOf(id) === 'grand');
      const spell = base.filter((id) => kindOf(id) === 'spell');
      expect(grand.length).toBe(1);
      expect(spell.length).toBe(1);
      expect(cardDef(grand[0]).runes).toContain(rune);
      expect(cardDef(spell[0]).runes).toContain(rune);
      expect(base.filter((id) => kindOf(id) === 'basic').length).toBe(3);
      const lv = RIVAL.tiers[t].level;
      for (const id of deck) expect(id).toBe(levelId(id, lv));
      expect(masterDeck(DAY, t)).toEqual(deck);
    }
  });
  it('every house ranks its 6 house cards 1-6, and each tier draws 2 different ones from its range', () => {
    expect(RIVAL.tiers.map((t) => t.house_ranks)).toEqual([[1, 3], [2, 4], [3, 5], [4, 6]]);
    for (const house of RIVAL.rotation) {
      expect([...RIVAL.house_rank[house]].sort()).toEqual([...houseCardsOf(house)].sort());
      expect(houseCardsOf(house).map(houseRank).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    }
    expect(houseRank('155@2')).toBe(6);
    expect(houseRank('000')).toBe(0);
    for (let d = 14; d < 42; d++) {
      const day = `2026-12-${String(d).padStart(2, '0')}`.replace(/2026-12-(3[2-9]|4\d)/, (m) => `2027-01-${String(Number(m.slice(-2)) - 31).padStart(2, '0')}`);
      for (let t = 0; t < 4; t++) {
        const [lo, hi] = RIVAL.tiers[t].house_ranks;
        const ranks = masterDeck(day, t).map(houseRank).filter((n) => n > 0);
        expect(ranks.length).toBe(2);
        expect(new Set(ranks).size).toBe(2);
        for (const n of ranks) expect(n >= lo && n <= hi).toBe(true);
      }
    }
  });
});

/** Plays the best card it can until it can't, then ends the turn (a plain test bot). */
function playerTurn(c: Combat): void {
  for (let g = 0; g < 20 && !c.over; g++) {
    const card = c.hand.find((h) => c.canPlay(h));
    if (!card) break;
    c.play(card.uid);
    if (c.peek) c.foresightPick([]);
  }
}

describe('duel battle', () => {
  const duel = (tier: number, deck: string[], seed = 1) =>
    new Combat('rival_' + dayHouse(DAY), { seed, deck, playerHp: RIVAL.hp, playerMaxHp: RIVAL.hp, mastery: {}, duel: { house: dayHouse(DAY), name: masterName(dayHouse(DAY)), deck: masterDeck(DAY, tier) } });

  it('both sides 30 HP; you go first with 2 mana, then +2 a turn; hand of 3', () => {
    const c = duel(0, ['000', '000', '001', '002', '002']);
    c.start();
    expect(c.player.hp).toBe(30);
    expect(c.enemy.hp).toBe(30);
    expect(c.mana).toBe(2);
    expect(c.hand.length).toBe(3);
    expect(c.master.hand.length).toBe(3);
    expect(c.playLimit()).toBe(6);
    expect(c.maxHand()).toBe(6);
    c.endTurn();
    // the master took its first turn: drew 3, played what it could
    expect(c.master.draw.length + c.master.hand.length + c.master.discard.length + c.master.vanished.length).toBe(7);
    expect(c.mana).toBe(4);
    expect(c.turn).toBe(2);
  });

  it('shows its next move: the planned cards are the intent, and it plays them', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const c = duel(3, ['002'], seed);
      c.start();
      const plan = c.master.plan.map((k) => k.def.id);
      const names = c.master.plan.map((k) => k.def.name).join(' + ');
      expect(c.nextAction().name).toBe(!plan.length ? 'Pass' : names.length > 40 ? `${plan.length} cards` : names);
      if (plan.some((id) => cardDef(id).effects.some((o) => o.op === 'damage'))) expect(c.intentParts().some((p) => p.kind === 'attack')).toBe(true);
      const events = c.endTurn();
      const played = events.filter((e) => e.t === 'masterPlay').map((e) => (e as { id: string }).id);
      expect(played.slice(0, plan.length)).toEqual(plan);
      // next turn's hand is already in, with a fresh plan
      expect(c.master.hand.length).toBeGreaterThan(0);
    }
  });

  it('the master plays its cards and hurts you', () => {
    const c = duel(3, ['002'], 7);
    c.start();
    for (let i = 0; i < 6 && !c.over; i++) c.endTurn();
    expect(c.player.hp).toBeLessThan(30);
    expect(c.log.some((r) => r.enemy.length > 0)).toBe(true);
  });

  it('duels always end, both ways, without stalling', () => {
    let wins = 0;
    let losses = 0;
    const decks = [
      ['000', '000', '001', '002', '002'],
      ['sp_inferno@4a', 'gs_haste', '000', '001', '002', '002', 'sp_inferno'],
      ['101', '151', '152', '000', '001', '002'],
    ];
    for (let t = 0; t < 4; t++)
      for (const [k, deck] of decks.entries())
        for (let seed = 1; seed <= 4; seed++) {
          const c = duel(t, deck, seed * 13 + k);
          c.start();
          for (let turn = 0; turn < 60 && !c.over; turn++) {
            playerTurn(c);
            if (!c.over) c.endTurn();
          }
          expect(c.over).toBe(true);
          if (c.won) wins++;
          else losses++;
        }
    expect(wins).toBeGreaterThan(0);
    expect(losses).toBeGreaterThan(0);
  });
});

describe('Duel character pick', () => {
  it('a picked character starts with its origin cards, kept through a save', () => {
    const s = freshRival('2026-12-21', 7, { origin: 'muggle', face: 'muggle_2', starter: ['or_pocket_torch', 'or_patch_job', 'or_lucky_penny'] });
    expect(s.owned.map((c) => c.id)).toEqual(['or_pocket_torch', 'or_patch_job', 'or_lucky_penny']);
    expect(deckOf(s)).not.toContain('basic_attack');
    const back = cleanRival(JSON.parse(JSON.stringify(s)))!;
    expect(back.origin).toBe('muggle');
    expect(back.face).toBe('muggle_2');
  });
  it('without a character the config starter deck stays', () => {
    expect(freshRival('2026-12-21', 7).owned.map((c) => c.id)).toEqual(RIVAL.starter_deck);
  });
});

describe('rivalStart with a character', () => {
  it('deals the origin\'s 3 cards and saves the portrait', () => {
    const s = rivalStart('2026-12-21', 5, { origin: 'stormborn', face: 'stormborn_1' });
    expect(s.owned.map((c) => c.id).sort()).toEqual(['or_chain_lightning', 'or_storm_charge', 'or_thunderclap']);
    expect(meta().rival?.face).toBe('stormborn_1');
    for (const id of deckOf(s)) expect(cardDef(id)).toBeTruthy();
  });
});
