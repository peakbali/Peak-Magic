import { beforeEach, describe, expect, it } from 'vitest';
import { resetSpellbook } from '../src/game/craft';
import { addRunBonusCoin, endRun, meta, migrateMeta, resetMeta, updateMeta, type Meta, type RunRecord, type RunResult } from '../src/game/meta';
import { houseCup } from '../src/game/houseCup';
import { allProgress, ctxNow, initCelebrated, markCelebrated, newTiers } from '../src/game/milestones';

beforeEach(() => {
  resetMeta();
  resetSpellbook();
});

const win = (tier: RunResult['tier']): RunResult => ({ floors: 40, fights: 12, elites: 3, recipes: 0, won: true, tier, act: 4 });
const loss: RunResult = { floors: 10, fights: 3, elites: 0, recipes: 0, won: false, tier: 'normal', act: 1 };
const end = (r: RunResult, house: string, time = 40 * 60_000): number => endRun(r, { at: 1, relics: [], deck: 8, origin: 'muggle', house, time });

describe('House Cup standings', () => {
  it('ranks houses by wins, with the per-difficulty breakdown, COIN and fastest win', () => {
    end(win('normal'), 'ravencrest', 50 * 60_000);
    end(win('hard'), 'ravencrest', 35 * 60_000);
    end(win('easy'), 'griffindale');
    const lostCoin = end(loss, 'slytherwyn');
    const rows = houseCup();
    expect(rows.map((r) => r.house).slice(0, 2)).toEqual(['ravencrest', 'griffindale']);
    const rc = rows[0];
    expect(rc.wins).toBe(2);
    expect(rc.tiers).toEqual({ easy: 0, normal: 1, hard: 1, nightmare: 0 });
    expect(rc.best).toBe(35 * 60_000);
    expect(rc.place).toBe(1);
    // a lost run still earns its house COIN, which breaks the 0-win tie
    const sl = rows.find((r) => r.house === 'slytherwyn')!;
    expect(sl.coin).toBe(lostCoin);
    expect(rows[2].house).toBe('slytherwyn');
    expect(rows[3]).toMatchObject({ house: 'huffleball', wins: 0, coin: 0, place: 4 });
  });

  it('breaks ties on wins with COIN, and can rank by one difficulty', () => {
    end(win('normal'), 'huffleball');
    end(win('hard'), 'slytherwyn');
    const rows = houseCup();
    // Hard pays more COIN, so Slytherwyn leads on the same win count
    expect(rows[0].house).toBe('slytherwyn');
    expect(rows[1].house).toBe('huffleball');
    expect(houseCup(meta(), 'normal')[0].house).toBe('huffleball');
    expect(houseCup(meta(), 'normal')[0].wins).toBe(1);
  });

  it('houses with nothing share a place', () => {
    expect(houseCup().map((r) => r.place)).toEqual([1, 1, 1, 1]);
  });

  it('the ad bonus adds to the house COIN too', () => {
    const c = end(win('normal'), 'griffindale');
    addRunBonusCoin(c);
    expect(houseCup().find((r) => r.house === 'griffindale')!.coin).toBe(c * 2);
  });

  it('old saves fill the cup from the run history and the wins grid', () => {
    const rec = (r: Partial<RunRecord>): RunRecord => ({ at: 1, won: false, floors: 10, fights: 3, recipes: 0, coin: 20, relics: [], deck: 6, ...r });
    const { houseTierWins: _a, houseCoin: _b, houseBestTime: _c, ...old } = migrateMeta({}).stats;
    const m = migrateMeta({
      stats: { ...old, houseWins: { ravencrest: 3 } },
      history: [rec({ won: true, tier: 'hard', house: 'ravencrest', origin: 'muggle', coin: 300, time: 30 * 60_000 }), rec({ house: 'ravencrest', coin: 40 })],
      wins: { 'muggle:ravencrest': ['hard'], 'tideborn:ravencrest': ['normal', 'hard'] },
    } as unknown as Partial<Meta>);
    const rc = houseCup(m).find((r) => r.house === 'ravencrest')!;
    expect(rc.tiers.hard).toBe(2);
    expect(rc.tiers.normal).toBe(1);
    expect(rc.wins).toBe(3);
    expect(rc.coin).toBe(340);
    expect(rc.best).toBe(30 * 60_000);
  });
});

describe('end-of-run milestone celebration', () => {
  it('shows each tier reached since the last celebration once', () => {
    initCelebrated();
    expect(newTiers()).toEqual([]);
    end(win('normal'), 'ravencrest');
    const got = newTiers();
    expect(got.length).toBeGreaterThan(0);
    // one win can climb several tiers of a milestone (a fast win: Swift Mage); each is listed
    expect(got.every((n) => n.coin === [10, 20, 30, 40][n.tier])).toBe(true);
    expect(got.some((n) => n.def.id === 'victor' && n.tier === 0)).toBe(true);
    markCelebrated();
    expect(newTiers()).toEqual([]);
  });

  it('an old save does not celebrate everything it already had', () => {
    end(win('normal'), 'ravencrest');
    updateMeta((m) => {
      const { celebrated: _x, ...rest } = m;
      return rest;
    });
    const reached = allProgress(ctxNow()).filter((p) => p.reached).length;
    expect(reached).toBeGreaterThan(0);
    initCelebrated();
    expect(newTiers()).toEqual([]);
    // and it survives a reload
    expect(migrateMeta(JSON.parse(JSON.stringify(meta()))).celebrated).toEqual(meta().celebrated);
  });
});
