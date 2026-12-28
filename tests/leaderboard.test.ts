import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setCloudBackend, type CloudBackend } from '../src/cloud';
import { WAND_BY_ID, addRunBonusCoin, endRival, endRun, meta, migrateMeta, playerLevel, resetMeta, rivalStart, updateMeta, type Meta, type RunResult } from '../src/game/meta';
import { boardOpen, openBoard, sendScore, setBoardBackend } from '../src/leaderboard';

const LONG: RunResult = { floors: 41, fights: 19, elites: 3, recipes: 2, won: true, tier: 'normal' };

beforeEach(() => resetMeta());

describe('leaderboard score', () => {
  it('grows with run and ad COIN, and never drops when spending', () => {
    const coin = endRun(LONG, { at: 1, relics: [], deck: 8 });
    addRunBonusCoin(coin);
    expect(meta().stats.coinTotal).toBe(coin * 2);
    updateMeta((m) => ({ ...m, coin: 0 }));
    expect(meta().stats.coinTotal).toBe(coin * 2);
  });

  it('counts Draft and Duel COIN', () => {
    const draft = endRun({ ...LONG, daily: '2026-12-28' }, { at: 1, relics: [], deck: 8 });
    rivalStart('2026-12-28', 1);
    const duel = endRival(0, true, '2026-12-28').coin;
    expect(duel).toBeGreaterThan(0);
    expect(meta().stats.coinTotal).toBe(draft + duel);
  });

  it('an older save starts with all it holds and spent, also one from 0.1.31', () => {
    const { coinTotal: _new, ...stats } = migrateMeta({}).stats;
    const old = { origins: [], coin: 700, wands: ['willow', 'ash'], stats: { ...stats, coinEarned: 600, coinRank: 500 }, history: [] } as unknown as Partial<Meta>;
    const m = migrateMeta(old);
    expect(m.stats.coinTotal).toBe(700 + WAND_BY_ID.ash.price);
    // and it stays put when read again after spending
    expect(migrateMeta({ ...m, coin: 0 }).stats.coinTotal).toBe(700 + WAND_BY_ID.ash.price);
  });
});

describe('player level', () => {
  it('starts at 1 and grows every 1000 COIN earned, ads included, whatever is spent', () => {
    const at = (coinTotal: number): number => (updateMeta((m) => ({ ...m, coin: 0, stats: { ...m.stats, coinTotal } })), playerLevel());
    expect(playerLevel()).toBe(1);
    expect([at(999), at(1000), at(11_999), at(123_000)]).toEqual([1, 2, 12, 124]);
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
    expect(submit.mock.calls).toEqual([[{ id: 'board', score: meta().stats.coinTotal }]]);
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
