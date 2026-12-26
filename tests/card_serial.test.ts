import { describe, expect, test } from 'vitest';
import numbers from '../data/card_numbers.json';
import { CARDS, CARD_BY_ID, CONFIG, GRAND_SPELLS, HOUSE_CARDS, ORIGIN_CARDS, SPELLS, cardDef, cardSerial } from '../src/game/data';

describe('card serial numbers', () => {
  test('run from 1 with no gaps or repeats, each on a real card', () => {
    expect(numbers.cards.map((c) => c.no)).toEqual(numbers.cards.map((_, i) => i + 1));
    expect(new Set(numbers.cards.map((c) => c.id)).size).toBe(numbers.cards.length);
    expect(numbers.cards.filter((c) => !CARD_BY_ID[c.id])).toEqual([]);
  });
  test('every card in the game has one (new cards go at the end of data/card_numbers.json)', () => {
    const ids = [
      ...CONFIG.starting_deck,
      ...Object.values(CONFIG.house_starters),
      ...CARDS.filter((c) => c.type === 'jinx').map((c) => c.id),
      ...[...HOUSE_CARDS, ...ORIGIN_CARDS, ...SPELLS, ...GRAND_SPELLS].map((c) => c.id),
    ];
    expect(ids.filter((id) => !cardSerial(id))).toEqual([]);
  });
  test('a card keeps its number at every level', () => {
    expect(cardSerial('000')).toBe('#001');
    const no = cardSerial('sp_steam_burst');
    for (const id of ['sp_steam_burst@2', 'sp_steam_burst@3a', 'sp_steam_burst@4b~water']) expect(cardSerial(cardDef(id).id)).toBe(no);
    expect(cardSerial(cardDef('001+').id)).toBe(cardSerial('001'));
  });
});
