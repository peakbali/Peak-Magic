import { beforeEach, describe, expect, it } from 'vitest';
import { endRival, endRun, meta, migrateMeta, modeLockText, openModes, resetMeta, type Tier } from '../src/game/meta';

beforeEach(() => resetMeta());

const run = { floors: 41, fights: 19, elites: 3, recipes: 15 } as const;
const rec = (tier: Tier, won = true, extra = {}) => ({ at: 1, won, tier, floors: 41, fights: 19, recipes: 0, coin: 10, relics: [], deck: 6, origin: 'muggle', house: 'griffindale', ...extra });

describe('Draft and Duel are opened by winning (Khen, 2026-12-24)', () => {
  it('a new save has both locked, and Easy or Normal wins open neither', () => {
    expect(openModes()).toEqual([]);
    endRun({ ...run, won: true, tier: 'easy' });
    endRun({ ...run, won: true, tier: 'normal' });
    expect(openModes()).toEqual([]);
  });

  it('a Hard win opens Draft, a Nightmare win opens Duel too', () => {
    endRun({ ...run, won: false, tier: 'hard' });
    expect(openModes()).toEqual([]);
    endRun({ ...run, won: true, tier: 'hard' });
    expect(openModes()).toEqual(['draft']);
    endRun({ ...run, won: false, tier: 'nightmare' });
    expect(openModes()).toEqual(['draft']);
    endRun({ ...run, won: true, tier: 'nightmare' });
    expect(openModes()).toEqual(['draft', 'duel']);
  });

  it('winning a Draft run or a Nightmare duel does not count', () => {
    endRun({ ...run, won: true, daily: '2026-12-24' });
    endRival(3, true);
    expect(meta().coin).toBeGreaterThan(0);
    expect(openModes()).toEqual([]);
  });

  it('wins already on the device count, from any origin and house', () => {
    expect(openModes(migrateMeta({ history: [rec('hard')] }))).toEqual(['draft']);
    expect(openModes(migrateMeta({ history: [rec('nightmare', false)] }))).toEqual([]);
    expect(openModes(migrateMeta({ wins: { 'tideborn:ravencrest': ['nightmare'] } }))).toEqual(['draft', 'duel']);
    expect(openModes(migrateMeta({ cleared: { hard: true } }))).toEqual(['draft']);
  });

  it('lock lines', () => {
    expect(modeLockText('draft')).toBe('Win on Hard to unlock');
    expect(modeLockText('duel')).toBe('Win on Nightmare to unlock');
  });
});
