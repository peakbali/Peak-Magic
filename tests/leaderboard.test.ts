import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setCloudBackend, type CloudBackend } from '../src/cloud';
import { addRunBonusCoin, coinFor, endRival, endRun, meta, migrateMeta, pastAdCoin, resetMeta, rivalStart, updateMeta, type Meta, type RunRecord, type RunResult } from '../src/game/meta';
import { boardOpen, openBoard, sendScore, setBoardBackend } from '../src/leaderboard';

const LONG: RunResult = { floors: 41, fights: 19, elites: 3, recipes: 2, won: true, tier: 'normal' };
const rec = (r: RunResult, coin: number): RunRecord => ({ at: 1, relics: [], deck: 8, ...r, coin });

beforeEach(() => resetMeta());

describe('leaderboard score', () => {
  it('grows with run COIN, not with ad COIN, and never drops when spending', () => {
    const coin = endRun(LONG, { at: 1, relics: [], deck: 8 });
    addRunBonusCoin(coin);
    expect(meta().coin).toBe(coin * 2);
    expect(meta().stats.coinRank).toBe(coin);
    updateMeta((m) => ({ ...m, coin: 0 }));
    expect(meta().stats.coinRank).toBe(coin);
  });

  it('counts Draft and Duel COIN', () => {
    const draft = endRun({ ...LONG, daily: '2026-12-28' }, { at: 1, relics: [], deck: 8 });
    rivalStart('2026-12-28', 1);
    const duel = endRival(0, true, '2026-12-28').coin;
    expect(duel).toBeGreaterThan(0);
    expect(meta().stats.coinRank).toBe(draft + duel);
  });

  it('an older save starts with all it earned, without the ads it can recognise', () => {
    const coin = coinFor(LONG);
    const { coinRank: _new, ...stats } = migrateMeta({}).stats;
    // one plain run, one doubled by an ad
    const old = { origins: [], coin: coin * 3, stats: { ...stats, coinEarned: coin * 3 }, history: [rec(LONG, coin * 2), rec(LONG, coin)] } as unknown as Partial<Meta>;
    const m = migrateMeta(old);
    expect(m.stats.coinRank).toBe(coin * 2);
    // and it stays put when read again
    expect(migrateMeta(m).stats.coinRank).toBe(coin * 2);
  });

  it('never mistakes a run played without ads for a doubled one', () => {
    for (const tier of ['easy', 'normal', 'hard', 'nightmare'] as const)
      for (const won of [true, false])
        for (const elites of [0, 1, 3, 6])
          for (let floors = 1; floors <= 42; floors++) {
            const r = { floors, fights: Math.max(elites, Math.floor(floors / 2)), elites, recipes: floors % 4, won, tier };
            expect(pastAdCoin([rec(r, coinFor(r))])).toBe(0);
          }
    const c = { ...LONG, corrupted: true, corruptedLevel: 3 };
    expect(pastAdCoin([rec(c, coinFor(c))])).toBe(0);
    expect(pastAdCoin([rec(c, coinFor(c) * 2)])).toBe(coinFor(c));
  });
});

describe('leaderboard page', () => {
  let signedIn: boolean;
  const submit = vi.fn(async (_o: { id: string; score: number }) => ({ ok: signedIn }));
  const show = vi.fn(async (_o: { id: string }) => ({ ok: signedIn }));
  const signIn = vi.fn(async () => ((signedIn = true), { signedIn }));

  beforeEach(() => {
    vi.clearAllMocks();
    signedIn = true;
    setCloudBackend({ status: async () => ({ signedIn }), signIn, about: async () => ({ text: '' }), trail: async () => ({ text: '' }) } as unknown as CloudBackend);
    setBoardBackend({ submit, show }, 'board');
    endRun(LONG);
  });
  afterEach(() => {
    setBoardBackend(null);
    setCloudBackend(null);
  });

  it('has no button on the web or before the leaderboard exists', () => {
    expect(boardOpen()).toBe(true);
    setBoardBackend({ submit, show }, '');
    expect(boardOpen()).toBe(false);
    setBoardBackend(null, 'board');
    expect(boardOpen()).toBe(false);
  });

  it('sends the score once, and again when it grew', async () => {
    await sendScore();
    await sendScore();
    expect(submit.mock.calls).toEqual([[{ id: 'board', score: meta().stats.coinRank }]]);
    endRun(LONG);
    await sendScore();
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it('tries again later when Google could not be reached', async () => {
    submit.mockRejectedValueOnce(new Error('offline'));
    await sendScore();
    await sendScore();
    expect(submit).toHaveBeenCalledTimes(2);
  });

  it('signs in first when needed, and sends the score before the page opens', async () => {
    signedIn = false;
    expect(await openBoard()).toBe(true);
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(submit).toHaveBeenCalledTimes(2);
    expect(submit.mock.invocationCallOrder[1]).toBeLessThan(show.mock.invocationCallOrder[1]);
  });

  it('says so when signing in fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    signedIn = false;
    signIn.mockImplementationOnce(async () => ({ signedIn: false }));
    expect(await openBoard()).toBe(false);
    vi.restoreAllMocks();
  });
});
