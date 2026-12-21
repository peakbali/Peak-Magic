import { beforeEach, describe, expect, it } from 'vitest';
import { ORIGINS, ORIGIN_ORDER } from '../src/game/data';
import { ORIGIN_PRICE, ORIGIN_UNLOCK, buyOrigin, endRun, meta, migrateMeta, openOrigins, originOpen, originState, resetMeta, unlockProgress, updateMeta } from '../src/game/meta';

beforeEach(() => resetMeta());

// a Normal win pays about 200 COIN
const win = { floors: 41, fights: 19, elites: 3, recipes: 15, won: true } as const;

describe('origin unlocks (Khen, 2026-12-07)', () => {
  it('prices (Khen, 2026-12-21): Muggle open, Pure blood 100, Tideborn/Stormborn 300, Gravewatch/Emberkin 600', () => {
    expect(ORIGINS.muggle.price).toBeUndefined();
    expect(ORIGINS.muggle.unlock).toBeUndefined();
    const p = Object.fromEntries(ORIGIN_ORDER.map((id) => [id, ORIGIN_PRICE[id]]));
    expect(p).toMatchObject({ muggle: 0, pure_blood: 100, tideborn: 300, stormborn: 300, gravewatch: 600, emberkin: 600, runewright: 0, starfallen: 0 });
    expect(ORIGIN_UNLOCK).toEqual({ runewright: { kind: 'nightmare_origins', count: 2 }, starfallen: { kind: 'nightmare_houses', count: 4 } });
  });

  it('a new save starts with only Muggle open', () => {
    const m = meta();
    expect(m.origins).toEqual([]);
    expect(ORIGIN_ORDER.filter((id) => originOpen(id, m))).toEqual(['muggle']);
    expect(originState('muggle', m)).toBe('owned');
    expect(originState('tideborn', m)).toBe('poor');
    expect(originState('runewright', m)).toBe('poor');
  });

  it('buying an origin spends COIN and opens it for good', () => {
    expect(buyOrigin('pure_blood')).toBe(false);
    endRun(win);
    const coin = meta().coin;
    expect(coin).toBeGreaterThanOrEqual(100);
    expect(originState('pure_blood')).toBe('buy');
    expect(buyOrigin('pure_blood')).toBe(true);
    expect(meta().coin).toBe(coin - 100);
    expect(originOpen('pure_blood')).toBe(true);
    expect(originState('pure_blood')).toBe('owned');
    // no second purchase, and free or unknown origins cannot be bought
    expect(buyOrigin('pure_blood')).toBe(false);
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

  it('Nightmare-only origins cannot be bought, even with plenty of COIN', () => {
    updateMeta((x) => ({ ...x, coin: 99999 }));
    expect(originState('runewright')).toBe('poor');
    expect(buyOrigin('runewright')).toBe(false);
    expect(buyOrigin('starfallen')).toBe(false);
    expect(meta().coin).toBe(99999);
  });

  it('Runewright opens after Nightmare wins with 2 different origins', () => {
    updateMeta((x) => ({ ...x, wins: { 'muggle:griffindale': ['easy', 'normal', 'hard', 'nightmare'], 'muggle:ravencrest': ['nightmare'] } }));
    expect(unlockProgress(ORIGIN_UNLOCK.runewright)).toBe(1);
    expect(originOpen('runewright')).toBe(false);
    updateMeta((x) => ({ ...x, wins: { ...x.wins, 'tideborn:huffleball': ['hard'] } }));
    expect(originOpen('runewright')).toBe(false);
    updateMeta((x) => ({ ...x, wins: { ...x.wins, 'tideborn:huffleball': ['hard', 'nightmare'] } }));
    expect(originOpen('runewright')).toBe(true);
    expect(originState('runewright')).toBe('owned');
  });

  it('Starfallen opens after Nightmare wins in all 4 houses, any origins', () => {
    const nm = ['nightmare'] as const;
    updateMeta((x) => ({ ...x, wins: { 'muggle:griffindale': [...nm], 'muggle:ravencrest': [...nm], 'pure_blood:huffleball': [...nm] } }));
    expect(originOpen('starfallen')).toBe(false);
    expect(openOrigins()).toContain('runewright');
    updateMeta((x) => ({ ...x, wins: { ...x.wins, 'tideborn:slytherwyn': [...nm] } }));
    expect(originOpen('starfallen')).toBe(true);
  });

  it('a Nightmare win that meets the goal opens the origin at the run end', () => {
    updateMeta((x) => ({ ...x, wins: { 'muggle:griffindale': ['nightmare'] } }));
    const before = openOrigins();
    endRun({ ...win, tier: 'nightmare' }, { at: 1, origin: 'pure_blood', house: 'ravencrest', relics: [], deck: 10 } as never);
    expect(openOrigins().filter((id) => !before.includes(id))).toEqual(['runewright']);
  });

  it('origins already bought stay open, the Nightmare-only ones too', () => {
    const m = migrateMeta({ origins: ['runewright', 'starfallen', 'gravewatch'] } as never);
    expect([...m.origins].sort()).toEqual(['gravewatch', 'runewright', 'starfallen']);
    expect(['runewright', 'starfallen', 'gravewatch'].every((id) => originOpen(id, m))).toBe(true);
  });
});
