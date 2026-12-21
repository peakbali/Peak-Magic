// A new day (Khen 2026-12-21): the unfinished Draft run and the Duel run from
// an earlier day are thrown away; wins, streaks, calendars and COIN stay.
import { beforeEach, describe, expect, it } from 'vitest';
import { afterDaily, staleDraft } from '../src/game/daily';
import { dailyState, dropOldDuel, duelDays, endRival, meta, resetMeta, rivalActive, rivalStart } from '../src/game/meta';

beforeEach(() => resetMeta());

describe('Draft run on a new day', () => {
  it('a saved Draft run from yesterday is stale, today\'s is kept', () => {
    expect(staleDraft('2026-12-20', '2026-12-21')).toBe(true);
    expect(staleDraft('2026-12-31', '2027-01-01')).toBe(true);
    expect(staleDraft('2026-12-21', '2026-12-21')).toBe(false);
    expect(staleDraft(undefined, '2026-12-21')).toBe(false);
  });
  it('dropping yesterday\'s unfinished run keeps the streak alive for today', () => {
    // won the 19th, started (not finished) the 20th's draft, opened the app on the 21st
    let s = afterDaily(dailyState(), '2026-12-19', true);
    s = afterDaily(s, '2026-12-20', false); // what abandoning the stale run records
    expect(s.streak).toBe(1);
    expect(s.days).toEqual(['2026-12-19']);
  });
});

describe('Duel run on a new day', () => {
  it('a run started yesterday is dropped; COIN and calendar stay', () => {
    rivalStart('2026-12-20', 1);
    endRival(0, true, '2026-12-20');
    const coin = meta().coin;
    expect(coin).toBeGreaterThan(0);
    expect(rivalActive()).toBe(true);
    expect(dropOldDuel('2026-12-21')).toBe(true);
    expect(rivalActive()).toBe(false);
    expect(meta().coin).toBe(coin);
    expect(duelDays().days).toEqual(['2026-12-20']);
  });
  it('today\'s run and no run are left alone', () => {
    expect(dropOldDuel('2026-12-21')).toBe(false);
    rivalStart('2026-12-21', 1);
    expect(dropOldDuel('2026-12-21')).toBe(false);
    expect(rivalActive()).toBe(true);
  });
});
