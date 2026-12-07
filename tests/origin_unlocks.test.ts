import { beforeEach, describe, expect, it } from 'vitest';
import { ORIGINS, ORIGIN_ORDER } from '../src/game/data';
import { ORIGIN_PRICE, buyOrigin, endRun, meta, migrateMeta, originOpen, originState, resetMeta } from '../src/game/meta';

beforeEach(() => resetMeta());

// a Normal win pays about 200 COIN
const win = { floors: 41, fights: 19, elites: 3, recipes: 15, won: true } as const;

describe('origin unlocks (Khen, 2026-12-07)', () => {
  it('Muggle is free; two cost 100, three 200 and two 250', () => {
    expect(ORIGINS.muggle.price).toBeUndefined();
    const paid = ORIGIN_ORDER.filter((id) => id !== 'muggle').map((id) => ORIGIN_PRICE[id]).sort((a, b) => a - b);
    expect(paid).toEqual([100, 100, 200, 200, 200, 250, 250]);
  });

  it('a new save starts with only Muggle open', () => {
    const m = meta();
    expect(m.origins).toEqual([]);
    expect(ORIGIN_ORDER.filter((id) => originOpen(id, m))).toEqual(['muggle']);
    expect(originState('muggle', m)).toBe('owned');
    expect(originState('tideborn', m)).toBe('poor');
  });

  it('buying an origin spends COIN and opens it for good', () => {
    expect(buyOrigin('tideborn')).toBe(false);
    endRun(win);
    const coin = meta().coin;
    expect(coin).toBeGreaterThanOrEqual(100);
    expect(originState('tideborn')).toBe('buy');
    expect(buyOrigin('tideborn')).toBe(true);
    expect(meta().coin).toBe(coin - 100);
    expect(originOpen('tideborn')).toBe(true);
    expect(originState('tideborn')).toBe('owned');
    // no second purchase, and free or unknown origins cannot be bought
    expect(buyOrigin('tideborn')).toBe(false);
    expect(buyOrigin('muggle')).toBe(false);
    expect(buyOrigin('nope')).toBe(false);
    expect(meta().coin).toBe(coin - 100);
  });

  it('an old save keeps the origins it played or won with, Pure blood, and its COIN', () => {
    const rec = (origin: string, won = false) => ({ at: 1, won, floors: 5, fights: 2, recipes: 0, coin: 10, relics: [], deck: 6, origin, house: 'griffindale' });
    const m = migrateMeta({
      coin: 333,
      history: [rec('stormborn'), rec('muggle', true)],
      wins: { 'gravewatch:ravencrest': ['easy'] },
    } as never);
    expect(m.coin).toBe(333);
    expect([...m.origins].sort()).toEqual(['gravewatch', 'pure_blood', 'stormborn']);
    expect(originOpen('runewright', m)).toBe(false);
  });

  it('an old save with no runs gets nothing extra, and a migrated list is kept as saved', () => {
    expect(migrateMeta({ coin: 50 } as never).origins).toEqual([]);
    // once a save has the field, history no longer adds origins
    const m = migrateMeta({ origins: ['emberkin', 'muggle', 'bogus'], history: [{ at: 1, won: false, floors: 1, fights: 0, recipes: 0, coin: 0, relics: [], deck: 6, origin: 'starfallen' }] } as never);
    expect(m.origins).toEqual(['emberkin']);
  });
});
