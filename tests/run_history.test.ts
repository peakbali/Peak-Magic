import { beforeEach, describe, expect, it } from 'vitest';
import { endRun, meta, resetMeta, slimHistory, statsFromHistory, type RunResult } from '../src/game/meta';
import { filterRuns, runSummary } from '../src/game/history';

beforeEach(() => resetMeta());

const win: RunResult = { floors: 40, fights: 12, elites: 3, recipes: 0, won: true, tier: 'normal', act: 4 };
const loss: RunResult = { floors: 10, fights: 3, elites: 0, recipes: 0, won: false, tier: 'normal', act: 1 };
const houses = ['griffindale', 'huffleball', 'ravencrest', 'slytherwyn'];
const origins = ['muggle', 'stormborn'];
const relics = ['chipped_teacup', 'lucky_charm', 'wing_dust_pouch', 'star_chart', 'grove_seed', 'ember_jar'];

describe('Run history', () => {
  it('keeps every run, with no cap', () => {
    for (let i = 0; i < 120; i++) endRun(i % 3 ? loss : win, { at: i, relics, deck: 10, origin: origins[i % 2], house: houses[i % 4], time: 30 * 60_000 });
    const h = meta().history;
    expect(h.length).toBe(120);
    expect(h[0].at).toBe(119);
    expect(h[119].at).toBe(0);
    // lifetime stats still count every run
    expect(meta().stats.runs).toBe(120);
    expect(meta().stats.wins).toBe(40);
    // the old-save backfill reads the whole history too
    expect(statsFromHistory(meta()).runs).toBe(120);
  });

  it('filters by house and origin, together or alone', () => {
    for (let i = 0; i < 16; i++) endRun(i % 2 ? loss : win, { at: i, relics: [], deck: 8, origin: origins[i % 2], house: houses[i % 4] });
    const all = meta().history;
    expect(filterRuns(all, { house: null, origin: null }).length).toBe(16);
    expect(filterRuns(all, { house: 'ravencrest', origin: null }).every((r) => r.house === 'ravencrest')).toBe(true);
    expect(filterRuns(all, { house: 'ravencrest', origin: null }).length).toBe(4);
    expect(filterRuns(all, { house: null, origin: 'stormborn' }).length).toBe(8);
    // ravencrest runs are i = 2, 6, 10, 14: all even, so all muggle
    expect(filterRuns(all, { house: 'ravencrest', origin: 'muggle' }).length).toBe(4);
    expect(filterRuns(all, { house: 'ravencrest', origin: 'stormborn' }).length).toBe(0);
    expect(runSummary(filterRuns(all, { house: 'ravencrest', origin: 'muggle' }), 16, { house: 'ravencrest', origin: 'muggle' }, 0)).toBe('Muggle Ravencrest: 4 runs · 4 won · best 40 floors');
    expect(runSummary([], 16, { house: 'ravencrest', origin: 'stormborn' }, 0)).toBe('No runs as Stormborn Ravencrest yet.');
    expect(runSummary(all, 16, { house: null, origin: null }, 55)).toBe('16 runs · 8 won · best 40 floors · 55 COIN to spend');
  });

  it('stays small: a thousand runs fit easily in browser storage', () => {
    for (let i = 0; i < 1000; i++) endRun(loss, { at: Date.now(), relics, deck: 14, origin: 'stormborn', house: 'slytherwyn', face: 'stormborn_a', wand: 'willow', killedBy: 'grumpy_muffin', time: 31 * 60_000 });
    const bytes = JSON.stringify(meta().history).length;
    // about 300 bytes a run; localStorage holds about 5 MB
    expect(bytes / 1000).toBeLessThan(400);
    expect(bytes).toBeLessThan(500_000);
    // if storage ever fills, the oldest half drop their relic icons but every run stays
    const slim = slimHistory(meta());
    expect(slim.history.length).toBe(1000);
    expect(slim.history[0].relics.length).toBe(relics.length);
    expect(slim.history[999].relics).toEqual([]);
    expect(JSON.stringify(slim.history).length).toBeLessThan(bytes);
  });
});
