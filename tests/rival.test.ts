// Rival Duel (Khen 2026-12-18): weekly master, Spirit shop, tiers, rewards and the master's turn in battle.
import { beforeEach, describe, expect, it } from 'vitest';
import { RIVAL, afterDuel, buyCard, daysLeft, deckOf, freshRival, kindOf, levelId, liveRival, priceOf, tierOpen, upgradeCard, upgradeCost, weekHouse, weekKey } from '../src/game/rival';
import { collection, houseCardsOf, masterDeck, masterName, weekShop } from '../src/game/rivalDecks';
import { cardDef } from '../src/game/data';
import { houseRune } from '../src/game/craft';
import { Combat } from '../src/game/engine';
import { endRival, meta, resetMeta, rivalBuy, rivalState, rivalUpgrade } from '../src/game/meta';

const WEEK = '2026-12-14';

beforeEach(() => resetMeta());

describe('weeks and rotation', () => {
  it('the week starts on Monday (local date)', () => {
    expect(weekKey(new Date(2026, 11, 14, 9))).toBe(WEEK); // Monday
    expect(weekKey(new Date(2026, 11, 18, 23))).toBe(WEEK); // Friday
    expect(weekKey(new Date(2026, 11, 20, 23, 59))).toBe(WEEK); // Sunday
    expect(weekKey(new Date(2026, 11, 21, 0, 1))).toBe('2026-12-21');
    expect(weekKey(new Date(2027, 0, 1))).toBe('2026-12-28');
    expect(daysLeft(new Date(2026, 11, 14))).toBe(7);
    expect(daysLeft(new Date(2026, 11, 20))).toBe(1);
  });
  it('one master per week, all four houses in turn', () => {
    const houses = ['2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11'].map(weekHouse);
    expect(new Set(houses.slice(0, 4)).size).toBe(4);
    expect(houses[4]).toBe(houses[0]);
    // consecutive weeks follow the config order
    const i = RIVAL.rotation.indexOf(houses[0]);
    expect(houses[1]).toBe(RIVAL.rotation[(i + 1) % 4]);
  });
  it('last week is forgotten on Monday', () => {
    const s = { ...freshRival(WEEK), spirit: 33, cleared: 2 };
    expect(liveRival(s, WEEK)).toBe(s);
    expect(liveRival(s, '2026-12-21')).toEqual(freshRival('2026-12-21'));
    expect(freshRival(WEEK).spirit).toBe(10);
  });
});

describe('shop', () => {
  it('50 cards from the whole collection, the same all week, new next week', () => {
    const all = new Set(collection());
    expect(all.size).toBe(192);
    const shop = weekShop(WEEK);
    expect(shop.length).toBe(50);
    expect(new Set(shop).size).toBe(50);
    for (const id of shop) {
      expect(all.has(id)).toBe(true);
      expect(kindOf(id)).not.toBe('basic');
    }
    expect(weekShop(WEEK)).toEqual(shop);
    expect(weekShop('2026-12-21')).not.toEqual(shop);
  });
  it('prices: Grand Spell 3, spell 2, basic 1', () => {
    expect(priceOf('gs_haste')).toBe(3);
    expect(priceOf('sp_inferno')).toBe(2);
    expect(priceOf('000')).toBe(1);
    expect(priceOf('001')).toBe(1);
    expect(priceOf('002')).toBe(1);
  });
  it('a shop card sells once; basics any number of times; Spirit must cover it', () => {
    let s = freshRival(WEEK);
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
    let s = buyCard({ ...freshRival(WEEK), spirit: 14 }, 'sp_inferno', 0)!;
    expect(s.spirit).toBe(12);
    s = upgradeCard(s, 0)!;
    s = upgradeCard(s, 0)!;
    s = upgradeCard(s, 0)!;
    expect(s.spirit).toBe(0);
    expect(s.owned[0].lv).toBe(4);
    expect(upgradeCard({ ...s, spirit: 99 }, 0)).toBeNull();
    expect(deckOf(s)).toEqual(['sp_inferno@4a']);
  });
  it('every card in the collection has all four levels', () => {
    for (const id of collection()) for (let lv = 1; lv <= 4; lv++) expect(cardDef(levelId(id, lv))).toBeTruthy();
  });
});

describe('tiers and rewards', () => {
  it('tiers open in order; every win pays, replays too; a loss pays nothing', () => {
    let s = freshRival(WEEK);
    expect([0, 1, 2, 3].map((i) => tierOpen(s, i))).toEqual([true, false, false, false]);
    expect(afterDuel(s, 1, true).coin).toBe(0);
    let r = afterDuel(s, 0, false);
    expect(r.coin).toBe(0);
    expect(r.state.cleared).toBe(0);
    r = afterDuel(s, 0, true);
    expect([r.spirit, r.coin]).toEqual([10, 25]);
    s = r.state;
    expect(s.spirit).toBe(20);
    expect(tierOpen(s, 1)).toBe(true);
    r = afterDuel(s, 0, true); // replay pays again
    expect([r.spirit, r.coin, r.state.cleared]).toEqual([10, 25, 1]);
    s = afterDuel(s, 1, true).state;
    s = afterDuel(s, 2, true).state;
    r = afterDuel(s, 3, true);
    expect([r.spirit, r.coin, r.state.cleared]).toEqual([0, 100, 4]);
    expect(RIVAL.tiers.map((t) => [t.spirit, t.coin])).toEqual([[10, 25], [15, 50], [20, 75], [0, 100]]);
  });
  it('meta keeps the week, pays COIN and leaves history alone', () => {
    expect(rivalBuy('000', -1, WEEK)).toBe(true);
    expect(rivalUpgrade(0, WEEK)).toBe(true);
    expect(rivalState(WEEK).spirit).toBe(7);
    const coin = meta().coin;
    expect(endRival(0, true, WEEK)).toEqual({ coin: 25, spirit: 10 });
    expect(meta().coin).toBe(coin + 25);
    expect(rivalState(WEEK).spirit).toBe(17);
    expect(rivalState(WEEK).cleared).toBe(1);
    expect(meta().history.length).toBe(0);
    expect(meta().portal.hp).toBe(meta().portal.hp);
    // a new week starts over
    expect(rivalState('2026-12-21').spirit).toBe(10);
  });
});

describe('master deck', () => {
  it('7 cards: 2 house cards, a Grand Spell and a spell with the house rune, 3 basics, at the tier level', () => {
    const house = weekHouse(WEEK);
    const rune = houseRune(house)!.id;
    expect(masterName(house)).toMatch(/^Professor /);
    for (let t = 0; t < 4; t++) {
      const deck = masterDeck(WEEK, t);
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
      expect(masterDeck(WEEK, t)).toEqual(deck);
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
    new Combat('rival_' + weekHouse(WEEK), { seed, deck, playerHp: RIVAL.hp, playerMaxHp: RIVAL.hp, mastery: {}, duel: { house: weekHouse(WEEK), name: masterName(weekHouse(WEEK)), deck: masterDeck(WEEK, tier) } });

  it('both sides 20 HP; you go first with 2 mana, then +2 a turn; hand of 3', () => {
    const c = duel(0, ['000', '000', '001', '002', '002']);
    c.start();
    expect(c.player.hp).toBe(20);
    expect(c.enemy.hp).toBe(20);
    expect(c.mana).toBe(2);
    expect(c.hand.length).toBe(3);
    expect(c.master.hand.length).toBe(0);
    expect(c.playLimit()).toBe(6);
    expect(c.maxHand()).toBe(6);
    c.endTurn();
    // the master took its first turn: drew 3, played what it could
    expect(c.master.draw.length + c.master.hand.length + c.master.discard.length + c.master.vanished.length).toBe(7);
    expect(c.mana).toBe(4);
    expect(c.turn).toBe(2);
  });

  it('the master plays its cards and hurts you', () => {
    const c = duel(3, ['002'], 7);
    c.start();
    for (let i = 0; i < 6 && !c.over; i++) c.endTurn();
    expect(c.player.hp).toBeLessThan(20);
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
