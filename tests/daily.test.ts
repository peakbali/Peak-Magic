// Daily Challenge (Khen 2026-12-18): shared seed, draft, short map, streak and COIN.
import { beforeEach, describe, expect, it } from 'vitest';
import { DAILY, afterDaily, dailyCoinMult, dailySeed, dayBefore, dayKey, liveStreak, monthGrid, streakBonusPct, wonOn, NO_DAILY } from '../src/game/daily';
import { dailyCharacter, dailyMapProblems, draftRound, fightOver, generateMap, newDailyRun, nextAct, pickDraft, runResult, type RunState } from '../src/game/run';
import { GRAND_SPELLS, ORIGINS, ORIGIN_ORDER, SPELLS, originCards } from '../src/game/data';
import { discover, resetSpellbook } from '../src/game/craft';
import { coinFor, dailyState, endRun, meta, resetMeta } from '../src/game/meta';

const DAY = '2026-12-18';

beforeEach(() => {
  resetMeta();
  resetSpellbook();
});

const ALL = [...SPELLS, ...GRAND_SPELLS].map((c) => c.id);
/** The whole draft for a player who knows `known` and always takes the first offer. */
const draft = (day: string, known: string[]): string[][] => {
  const all: string[][] = [];
  const taken: string[] = [];
  for (let i = 0; i < DAILY.draft.length; i++) {
    all.push(draftRound(day, i, known, taken, all.flat()));
    taken.push(all[i][0]);
  }
  return all;
};

describe('daily dates and seed', () => {
  it('same date, same seed and offers; a new date changes them', () => {
    expect(dailySeed(DAY)).toBe(dailySeed(DAY));
    expect(dailySeed(DAY)).not.toBe(dailySeed('2026-12-19'));
    expect(draft(DAY, ALL)).toEqual(draft(DAY, ALL));
    expect(draft(DAY, ALL)).not.toEqual(draft('2026-12-19', ALL));
  });
  it('dayBefore crosses months and years', () => {
    expect(dayBefore('2026-12-18')).toBe('2026-12-17');
    expect(dayBefore('2027-01-01')).toBe('2026-12-31');
    expect(dayBefore('2028-03-01')).toBe('2028-02-29');
  });
});

describe('draft', () => {
  it('3 spell rounds then 2 Grand Spell rounds, 3 offers each, never a repeat', () => {
    const o = draft(DAY, ALL);
    expect(o.length).toBe(5);
    const spells = new Set(SPELLS.map((c) => c.id));
    const grands = new Set(GRAND_SPELLS.map((c) => c.id));
    o.forEach((round, i) => {
      expect(round.length).toBe(DAILY.offers);
      for (const id of round) expect((DAILY.draft[i] === 'grand' ? grands : spells).has(id)).toBe(true);
    });
    expect(new Set(o.flat()).size).toBe(15);
  });
  it('only offers spells the player knows (Khen 2026-12-29)', () => {
    const known = [...SPELLS.slice(0, 12), ...GRAND_SPELLS.slice(0, 7)].map((c) => c.id);
    for (const day of ['2026-12-18', '2026-12-30', '2027-01-05']) {
      const o = draft(day, known);
      expect(o.flat().every((id) => known.includes(id))).toBe(true);
      expect(new Set(o.flat()).size).toBe(15);
      o.forEach((round, i) => expect(round.every((id) => id.startsWith('gs_') === (DAILY.draft[i] === 'grand'))).toBe(true));
    }
  });
  it('few known: skipped spells come back, Grand rounds fall back to spells, then basics; always 3 different offers', () => {
    const few = [...SPELLS.slice(0, 6).map((c) => c.id), GRAND_SPELLS[0].id];
    const o = draft(DAY, few);
    for (const round of o) {
      expect(round.length).toBe(3);
      expect(new Set(round).size).toBe(3);
      for (const id of round) expect(few).toContain(id);
    }
    expect(o[3][0]).toBe(GRAND_SPELLS[0].id);
    expect(new Set(o.map((r) => r[0])).size).toBe(5); // a drafted spell never comes back
    for (const round of draft(DAY, [])) expect([...round].sort()).toEqual(['000', '001', '002']);
  });
  it('a real run drafts from the spellbook', () => {
    const known = [...SPELLS.slice(0, 9), ...GRAND_SPELLS.slice(0, 6)].map((c) => c.id);
    for (const id of known) discover(id);
    const run = newDailyRun(DAY);
    while (run.screen.kind === 'draft') {
      expect(run.screen.offers.every((id) => known.includes(id))).toBe(true);
      pickDraft(run, run.screen.offers[2]);
    }
    expect(run.offered?.length).toBe(15);
    expect(run.deck.length).toBe(8);
  });
  it('a daily run starts on the draft with a random origin and its 3 cards, then opens the map with 8', () => {
    const run = newDailyRun(DAY);
    expect(run.daily).toBe(DAY);
    expect(run.tier).toBe('normal');
    expect({ origin: run.origin, face: run.face }).toEqual(dailyCharacter(DAY));
    expect(run.house).toBeTruthy();
    expect(run.deck).toEqual(originCards(run.origin).map((c) => c.id));
    expect(run.screen.kind).toBe('draft');
    for (let i = 0; i < 5; i++) {
      const s = run.screen as Extract<RunState['screen'], { kind: 'draft' }>;
      expect(s.round).toBe(i);
      expect(pickDraft(run, 'not_offered')).toBe(false);
      expect(pickDraft(run, s.offers[i % 3])).toBe(true);
    }
    expect(run.screen.kind).toBe('map');
    expect(run.deck.length).toBe(8);
    expect(run.drafted?.length).toBe(5);
    // the same date gives every player the same map
    expect(newDailyRun(DAY).map).toEqual(run.map);
  });
  it('the character is random by date: every origin and portrait comes up', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const { origin, face } = dailyCharacter(dayKey(new Date(2026, 0, 1 + i, 12)));
      expect(ORIGINS[origin].faces).toContain(face);
      seen.add(face);
    }
    expect(seen.size).toBe(ORIGIN_ORDER.length * 3);
  });
});

describe('daily map', () => {
  it('every year: short, no gathering or events, rules hold', () => {
    for (const d of ['2026-12-18', '2026-12-19', '2027-01-05', '2027-02-11', '2027-06-30']) {
      for (const act of [1, 2, 3]) {
        const m = generateMap(dailySeed(d), act, true);
        expect(dailyMapProblems(m, act)).toEqual([]);
        expect(m.some((n) => n.kind === 'gather' || n.kind === 'event')).toBe(false);
        expect(Math.max(...m.map((n) => n.row)) + 1).toBe(DAILY.rows);
      }
    }
  });
  it('the next year keeps the daily map', () => {
    const run = newDailyRun(DAY);
    run.screen = { kind: 'actEnd', node: 0, gold: 0, mats: [], relics: [] };
    nextAct(run);
    expect(run.act).toBe(2);
    expect(dailyMapProblems(run.map, 2)).toEqual([]);
  });
});

describe('streak and COIN', () => {
  it('wins in a row grow the streak; a loss keeps it, only a day with no win resets it', () => {
    let s = afterDaily(NO_DAILY, '2026-12-16', true);
    expect(s.streak).toBe(1);
    s = afterDaily(s, '2026-12-17', true);
    expect(s.streak).toBe(2);
    expect(liveStreak(s, '2026-12-18')).toBe(2);
    expect(liveStreak(s, '2026-12-19')).toBe(0);
    expect(wonOn(s, '2026-12-17')).toBe(true);
    const lost = afterDaily(s, '2026-12-18', false);
    expect(lost.streak).toBe(2);
    expect(liveStreak(afterDaily(lost, '2026-12-18', false), '2026-12-18')).toBe(2);
    expect(wonOn(lost, '2026-12-18')).toBe(false);
    expect(afterDaily(lost, '2026-12-18', true).streak).toBe(3);
    expect(liveStreak(lost, '2026-12-19')).toBe(0);
    expect(afterDaily(s, '2026-12-20', true).streak).toBe(1);
    expect(s.best).toBe(2);
  });
  it('a win pays double plus the streak bonus, capped; a loss pays plain Normal', () => {
    expect(dailyCoinMult(false, 5)).toBe(1);
    expect(dailyCoinMult(true, 1)).toBeCloseTo(DAILY.coin_mult * (1 + DAILY.streak_pct / 100));
    expect(streakBonusPct(999)).toBe(DAILY.streak_max_pct);
  });
  it('endRun on a daily win: COIN x2 with streak, record flagged, no Achievements or win counters', () => {
    const run = newDailyRun(DAY);
    run.screen = { kind: 'won' };
    const r = runResult(run, true);
    expect(r.daily).toBe(DAY);
    const before = meta();
    const coin = endRun(r, { at: 0, house: run.house, origin: run.origin, relics: [], deck: run.deck.length, act: 4 });
    const plain = coinFor({ ...r, daily: undefined, tier: 'normal' });
    expect(coin).toBeGreaterThan(0);
    expect(Math.abs(coin - plain * DAILY.coin_mult * (1 + DAILY.streak_pct / 100))).toBeLessThanOrEqual(1);
    const m = meta();
    expect(m.coin).toBe(before.coin + coin);
    expect(dailyState(m)).toMatchObject({ last: DAY, streak: 1, wins: 1 });
    expect(m.history[0]).toMatchObject({ daily: DAY, won: true, streak: 1 });
    expect(m.wins).toEqual(before.wins);
    expect(m.stats.wins).toBe(before.stats.wins);
    expect(m.cleared).toEqual(before.cleared);
  });
  it('fightOver still works on a daily run (draft deck goes to battle)', () => {
    const run = newDailyRun(DAY);
    for (let i = 0; i < 5; i++) pickDraft(run, (run.screen as { offers: string[] }).offers[0]);
    run.path = [run.map.find((n) => n.row === 0)!.id];
    run.screen = { kind: 'fight', node: run.path[0] };
    const gold = run.gold;
    fightOver(run, true, run.hp);
    expect(run.screen.kind).toBe('reward');
    // no material drops in a daily run; gold still comes
    expect((run.screen as unknown as { mats: string[] }).mats).toEqual([]);
    expect(Object.keys(run.mats)).toEqual([]);
    expect(run.gold).toBeGreaterThan(gold);
  });
  it('a daily boss gives no materials but keeps gold and relic picks', () => {
    const run = newDailyRun(DAY);
    for (let i = 0; i < 5; i++) pickDraft(run, (run.screen as { offers: string[] }).offers[0]);
    const boss = run.map.find((n) => n.kind === 'boss')!;
    run.path = [boss.id];
    run.screen = { kind: 'fight', node: boss.id };
    fightOver(run, true, run.hp);
    const s = run.screen as unknown as { kind: string; mats: string[]; relics: string[]; gold: number };
    expect(s.kind).toBe('actEnd');
    expect(s.mats).toEqual([]);
    expect(Object.keys(run.mats)).toEqual([]);
    expect(s.gold).toBeGreaterThan(0);
    expect(s.relics.length).toBe(3);
  });
});

describe('daily calendar', () => {
  it('marks this month\'s daily wins gold, Monday-first', () => {
    let s = afterDaily(NO_DAILY, '2026-12-01', true);
    s = afterDaily(s, '2026-12-02', false);
    s = afterDaily(s, '2026-12-18', true);
    const g = monthGrid(s, '2026-12-18');
    expect(g.days.length).toBe(31);
    expect(g.lead).toBe(1); // 1 Dec 2026 is a Tuesday
    expect(g.days.filter((d) => d.won).map((d) => d.day)).toEqual([1, 18]);
    expect(g.days.find((d) => d.today)?.day).toBe(18);
  });
});
