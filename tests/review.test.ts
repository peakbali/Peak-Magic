import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { REVIEW_GAP_DAYS, askForReview, reviewDue, setReviewAsker, setupReview } from '../src/review';

const DAY = 86_400_000;
const store = new Map<string, string>();
const ask = vi.fn(async () => {});

/** One win: opens the House Cup and lets the short wait pass. */
const win = async (stillThere = true): Promise<void> => {
  const p = askForReview(() => stillThere);
  await vi.runAllTimersAsync();
  await p;
};

beforeEach(() => {
  store.clear();
  ask.mockReset().mockResolvedValue(undefined);
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-27T12:00:00Z'));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  setReviewAsker(ask);
});
afterEach(() => {
  setReviewAsker(null);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Google rating card', () => {
  it('is asked for after a win, then not again until the gap has passed', async () => {
    await win();
    await win();
    expect(ask).toHaveBeenCalledTimes(1);
    vi.setSystemTime(Date.now() + REVIEW_GAP_DAYS * DAY);
    await win();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('stays away when the player already left the screen, and the next win still asks', async () => {
    await win(false);
    expect(ask).not.toHaveBeenCalled();
    await win();
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('a failure (offline, not from Play) is silent and the next win tries again', async () => {
    ask.mockRejectedValueOnce(new Error('Request review failed'));
    await win();
    expect(reviewDue()).toBe(true);
    await win();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('is never asked for on the web', async () => {
    setReviewAsker(null);
    setupReview(false);
    await win();
    expect(store.size).toBe(0);
  });
});
