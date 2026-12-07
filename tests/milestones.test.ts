import { beforeEach, describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { RUNES, craftRune, resetSpellbook } from '../src/game/craft';
import { CONFIG, GRAND_SPELLS } from '../src/game/data';
import { WAND_BY_ID, endRun, freshTally, meta, migrateMeta, noteRun, resetMeta, tallyOf, updateMeta, type Meta, type RunRecord } from '../src/game/meta';
import { MILESTONES, MILESTONE_BY_ID, TIER_COIN, allProgress, claim, ctxNow, heldTitle, holdTitle, progressOf, unclaimed, unlockedTitles } from '../src/game/milestones';
import { finishGather, fightOver, newRun, type RunState } from '../src/game/run';
import { TITLES } from '../src/game/titles';

beforeEach(() => {
  resetMeta();
  resetSpellbook();
});

const rec = (r: Partial<RunRecord>): RunRecord => ({ at: 1, won: false, floors: 10, fights: 3, recipes: 0, coin: 20, relics: [], deck: 6, ...r });
const progress = (id: string) => progressOf(MILESTONE_BY_ID[id], ctxNow());
const setStats = (s: Partial<Meta['stats']>): void => void updateMeta((m) => ({ ...m, stats: { ...m.stats, ...s } }));

describe('the milestone list', () => {
  it('has 27 milestones with 4 rising tiers, Completionist first, and none of the dropped ones', () => {
    expect(MILESTONES.length).toBe(27);
    expect(MILESTONES[0].id).toBe('completionist');
    for (const d of MILESTONES) {
      const g = d.goals;
      for (let i = 1; i < 4; i++) expect(d.lower ? g[i] < g[i - 1] : g[i] > g[i - 1]).toBe(true);
    }
    for (const gone of ['close_call', 'bestiary', 'big_hit']) expect(MILESTONE_BY_ID[gone]).toBeUndefined();
    // 100 COIN per milestone, 2700 in all
    expect(TIER_COIN.reduce((a, b) => a + b, 0) * MILESTONES.length).toBe(2700);
  });

  it('9 titles, each tied to an existing milestone', () => {
    expect(TITLES.length).toBe(9);
    for (const t of TITLES) expect(MILESTONE_BY_ID[t.milestone]).toBeDefined();
  });

  it('collection goals follow the real counts (Grand Spells, Completionist grid)', () => {
    expect(MILESTONE_BY_ID.grand_archivist.goals[3]).toBe(GRAND_SPELLS.length);
    expect(MILESTONE_BY_ID.completionist.goals[3]).toBe(128);
    expect(MILESTONE_BY_ID.spellbook_scholar.goals[3]).toBe(105);
  });
});

describe('old saves start with real progress', () => {
  it('fills stats from the run history, the wins grid and Store buys', () => {
    const history = [
      rec({ won: true, tier: 'hard', origin: 'muggle', house: 'griffindale', act: 4, time: 40 * 60_000, coin: 300 }),
      rec({ won: true, tier: 'normal', origin: 'muggle', house: 'griffindale', act: 4, coin: 200 }),
      rec({ won: false, tier: 'normal', act: 3, coin: 80 }),
      rec({ won: false, tier: 'easy', act: 1, coin: 10 }),
    ]; // newest first
    const m = migrateMeta({ coin: 50, wands: ['willow', 'ash'], history, found: { mats: [], runes: ['fire', 'water'], relics: [], potions: [] } } as Partial<Meta>);
    const s = m.stats;
    expect(s.runs).toBe(4);
    expect(s.wins).toBe(2);
    expect(s.tierWins).toEqual({ hard: 1, normal: 1 });
    expect(s.originWins.muggle).toBe(2);
    expect(s.houseWins.griffindale).toBe(2);
    // lost Normal, then won Normal and Hard (Easy is ignored either way)
    expect(s.streak).toBe(2);
    expect(s.bestStreak).toBe(2);
    expect(s.bestTime).toBe(40 * 60_000);
    // 4 + 4 bosses from the wins, 2 from the Year 3 loss
    expect(s.bosses).toBe(10);
    // the history's COIN, or what is held plus what the Store took (Ash Wand) if more
    expect(s.coinEarned).toBe(Math.max(590, 50 + WAND_BY_ID.ash.price));
    expect(s.runeKinds).toEqual(['fire', 'water']);
    expect(m.claimed).toEqual({});
  });

  it('keeps saved stats and claims as they are', () => {
    const m1 = migrateMeta({ stats: { ...migrateMeta({}).stats, wins: 7, runeKinds: ['fire'] }, claimed: { victor: 2 }, title: 'archmage' } as Partial<Meta>);
    expect(m1.stats.wins).toBe(7);
    expect(m1.claimed.victor).toBe(2);
    expect(m1.title).toBe('archmage');
  });
});

describe('counting', () => {
  it('a finished run adds wins per tier, origin and house, the streak and the best time', () => {
    const r = { floors: 41, fights: 19, elites: 3, recipes: 2, won: true, tier: 'hard' as const };
    endRun(r, { at: 1, relics: [], deck: 8, origin: 'tideborn', house: 'ravencrest', time: 30 * 60_000 });
    endRun({ ...r, tier: 'easy', won: false }, { at: 2, relics: [], deck: 8 });
    endRun({ ...r, tier: 'normal' }, { at: 3, relics: [], deck: 8, origin: 'tideborn', house: 'ravencrest', time: 50 * 60_000 });
    const s = meta().stats;
    expect(s.runs).toBe(3);
    expect(s.wins).toBe(2);
    expect(s.tierWins).toEqual({ hard: 1, normal: 1 });
    expect(s.originWins.tideborn).toBe(2);
    expect(s.streak).toBe(2);
    expect(s.bestTime).toBe(30 * 60_000);
    expect(s.coinEarned).toBe(meta().coin);
    endRun({ ...r, tier: 'normal', won: false }, { at: 4, relics: [], deck: 8 });
    expect(meta().stats.streak).toBe(0);
    expect(meta().stats.bestStreak).toBe(2);
  });

  it('elites, bosses, flawless bosses, Bond and Grand combos come from fights', () => {
    const run = newRun(5);
    const fightAt = (kind: 'elite' | 'boss', hpTaken: number, maxBond = 0, grands = 0): void => {
      const node = run.map.find((n) => n.kind === kind)!;
      run.screen = { kind: 'fight', node: node.id };
      fightOver(run, true, run.hp, {}, false, { hpTaken, maxBond, grands });
    };
    fightAt('elite', 3, 7, 2);
    fightAt('boss', 0);
    fightAt('boss', 2, 4, 3);
    run.sent = noteRun(tallyOf(run), run.sent);
    const s = meta().stats;
    expect([s.elites, s.bosses, s.flawless, s.bestBond, s.bestCombo]).toEqual([1, 2, 1, 7, 3]);
    // saving again adds nothing twice
    run.sent = noteRun(tallyOf(run), run.sent);
    expect(meta().stats.bosses).toBe(2);
  });

  it('a full gathering bar is perfect; crafted runes count with their kind', () => {
    const run = newRun(9);
    const g = run.map.find((n) => n.kind === 'gather')!;
    run.path = [g.id];
    run.screen = { kind: 'gather', node: g.id, spot: g.spot ?? 'tree' };
    finishGather(run, 1);
    run.mats = { ember_coal: 3, dragon_pepper: 3 };
    craftRune(run, 'fire');
    noteRun(tallyOf(run));
    expect(meta().stats.perfect).toBe(1);
    expect(meta().stats.runes).toBe(1);
    expect(meta().stats.runeKinds).toContain('fire');
  });

  it('noteRun with no sent tally adds the whole tally once', () => {
    const t = { ...freshTally(), elites: 2 };
    const sent = noteRun(t);
    noteRun(t, sent);
    expect(meta().stats.elites).toBe(2);
  });
});

describe('tiers and claims', () => {
  it('reaches tiers by the goals and fills the tube toward the next', () => {
    setStats({ wins: 0 });
    expect(progress('victor')).toMatchObject({ reached: 0, frac: 0, next: 1 });
    setStats({ wins: 10 });
    const p = progress('victor');
    expect(p.reached).toBe(2);
    expect(p.next).toBe(15);
    expect(p.frac).toBeCloseTo(10 / 15);
    setStats({ wins: 99 });
    expect(progress('victor')).toMatchObject({ reached: 4, frac: 1 });
  });

  it('Swift Mage: a faster win is better, and no win is no tier', () => {
    expect(progress('swift_mage').reached).toBe(0);
    setStats({ bestTime: 40 * 60_000 });
    expect(progress('swift_mage').reached).toBe(2);
    setStats({ bestTime: 20 * 60_000 });
    expect(progress('swift_mage').reached).toBe(4);
  });

  it('Rune Savant Diamond also needs all 14 kinds', () => {
    setStats({ runes: 700, runeKinds: ['fire'] });
    expect(progress('rune_savant').reached).toBe(3);
    setStats({ runeKinds: RUNES.map((r) => r.id) });
    expect(progress('rune_savant').reached).toBe(4);
  });

  it('Completionist and Origin Perfected read the Achievements grid', () => {
    updateMeta((m) => ({ ...m, wins: { 'muggle:griffindale': ['easy', 'normal', 'hard', 'nightmare'], 'muggle:ravencrest': ['easy'], 'tideborn:huffleball': ['easy'] } }));
    expect(progress('completionist').value).toBe(6);
    expect(progress('origin_perfected').value).toBe(5);
    expect(progress('many_faces').value).toBe(2);
    expect(progress('grand_tour').value).toBe(1);
  });

  it('claims one tier at a time for its COIN, never more than reached', () => {
    setStats({ wins: 5 });
    const before = meta().coin;
    expect(unclaimed()).toBeGreaterThanOrEqual(2);
    expect(claim('victor')).toBe(10);
    expect(claim('victor')).toBe(20);
    expect(claim('victor')).toBe(0);
    expect(meta().coin).toBe(before + 30);
    expect(meta().claimed.victor).toBe(2);
    // claimed COIN is not "earned from runs"
    expect(meta().stats.coinEarned).toBe(0);
    expect(allProgress().find((p) => p.def.id === 'victor')!.claimed).toBe(2);
  });
});

describe('titles', () => {
  it('unlock at Diamond, and only an earned title can be held', () => {
    expect(unlockedTitles()).toEqual([]);
    expect(holdTitle('nightwalker')).toBe(false);
    setStats({ tierWins: { nightmare: 12 } });
    expect(unlockedTitles().map((t) => t.id)).toEqual(['nightwalker']);
    expect(holdTitle('nightwalker')).toBe(true);
    expect(heldTitle()?.id).toBe('nightwalker');
    expect(holdTitle(undefined)).toBe(true);
    expect(heldTitle()).toBeUndefined();
  });

  it('run-start passives: The Devoted, Wanderer, Runesmith', () => {
    const base = newRun(3);
    const devoted = newRun(3, undefined, undefined, undefined, 'devoted');
    expect(devoted.maxHp).toBe(base.maxHp + 2);
    expect(devoted.hp).toBe(devoted.maxHp);
    expect(newRun(3, undefined, undefined, undefined, 'wanderer').gold).toBe(base.gold + 20);
    const smith = newRun(3, undefined, undefined, undefined, 'runesmith');
    const count = (r: RunState): number => Object.values(r.runes).reduce((a, b) => a + b, 0);
    expect(count(smith)).toBe(count(base) + 1);
    expect(smith.title).toBe('runesmith');
  });

  it('Polymath gives 1 more material at every gathering spot', () => {
    const go = (title?: string): number => {
      const run = newRun(11, undefined, undefined, undefined, title);
      const g = run.map.find((n) => n.kind === 'gather' && n.row > 2)!;
      run.path = [g.id];
      run.screen = { kind: 'gather', node: g.id, spot: g.spot ?? 'tree' };
      return finishGather(run, 0.6).length;
    };
    expect(go('polymath')).toBe(go() + 1);
  });

  it('battle passives: Archmage, Scholar, Nightwalker, Spiritbound, Archivist', () => {
    const deck = [...CONFIG.starting_deck];
    const start = (title?: string, d = deck): Combat => {
      const c = new Combat('grumpy_muffin', { seed: 4, deck: d, title });
      c.start();
      return c;
    };
    expect(start('archmage').mana).toBe(start().mana + 1);
    expect(start('scholar').hand.length).toBe(start().hand.length + 1);
    expect(start('nightwalker').player.block).toBe(start().player.block + 3);
    expect(start('spiritbound').player.status.bond).toBe(2);
    const g = GRAND_SPELLS[0].id;
    const a = start('archivist', [g, g, g, g, g]);
    const card = a.hand[0];
    expect(a.costOf(card)).toBe(GRAND_SPELLS[0].cost - 1);
    a.mana = 10;
    a.play(card.uid);
    expect(a.costOf(a.hand[0])).toBe(GRAND_SPELLS[0].cost);
    expect(a.grandsCast.size).toBe(1);
  });

  it('hpTaken counts hits that cost HP, not Ritual costs', () => {
    const c = new Combat('grumpy_muffin', { seed: 4, deck: [...CONFIG.starting_deck] });
    c.start();
    for (let i = 0; i < 3 && !c.over; i++) c.endTurn();
    expect(c.hpTaken).toBe(CONFIG.start_hp - c.player.hp);
  });
});

describe('Milestones tab order and Claim all', () => {
  it('pins Completionist first, then highest tier, then closest to the next tier, ties in list order', async () => {
    const { sortedProgress, progressScore } = await import('../src/game/milestones');
    setStats({ runs: 3, wins: 0 });
    const list = sortedProgress();
    expect(list[0].def.id).toBe('completionist');
    for (let i = 2; i < list.length; i++) expect(progressScore(list[i - 1])).toBeGreaterThanOrEqual(progressScore(list[i]));
    // equal scores keep the original order
    const idx = (id: string): number => MILESTONES.findIndex((d) => d.id === id);
    for (let i = 2; i < list.length; i++) if (progressScore(list[i - 1]) === progressScore(list[i])) expect(idx(list[i - 1].def.id)).toBeLessThan(idx(list[i].def.id));
  });

  it('a higher tier outranks a closer bar on a lower tier', async () => {
    const { progressScore } = await import('../src/game/milestones');
    const base = progress('completionist');
    expect(progressScore({ ...base, reached: 2, frac: 0.05 })).toBeGreaterThan(progressScore({ ...base, reached: 1, frac: 0.95 }));
  });

  it('claims every waiting tier at once and keeps the order', async () => {
    const { claimAll, sortedProgress, unclaimedCoin } = await import('../src/game/milestones');
    expect(claimAll()).toBe(0);
    setStats({ runs: 1000, wins: 1000 });
    const order = sortedProgress().map((p) => p.def.id);
    const waiting = unclaimedCoin();
    expect(waiting).toBeGreaterThan(0);
    const coin0 = meta().coin;
    expect(claimAll()).toBe(waiting);
    expect(meta().coin).toBe(coin0 + waiting);
    expect(unclaimed()).toBe(0);
    expect(unclaimedCoin()).toBe(0);
    expect(sortedProgress().map((p) => p.def.id)).toEqual(order);
  });
});
