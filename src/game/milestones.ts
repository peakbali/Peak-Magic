// Milestones (Khen, 2026-12-07): 31 goals (4 house ones added 2026-12-08), each with Bronze, Silver, Gold and
// Diamond tiers. Each reached tier is claimed for COIN (10 / 20 / 30 / 40, so
// 100 per milestone and 3100 in all). Every one grants a title at Diamond.
// Progress is worked out from the saved meta (stats, wins, Store, Library) and
// the spellbook, so it never drifts from what the player really has.

import { GRAND_SPELLS, HOUSES, ORIGINS, ORIGIN_ORDER, SPELLS } from './data';
import { RUNES, spellbook } from './craft';
import { HOUSE_CARDS, TIER_ORDER, WANDS, meta, updateMeta, winKey, type Meta, type Tier } from './meta';
import { SUPPORTED_RELICS } from './run';
import { TITLES, TITLE_BY_ID, type TitleDef } from './titles';

export type Group = 'top' | 'clearing' | 'origins' | 'collection' | 'battle';
export const GROUP_NAME: Record<Group, string> = {
  top: 'The summit',
  clearing: 'Clearing',
  origins: 'Origins and houses',
  collection: 'Collection',
  battle: 'Battle and crafting',
};

export const TIER_NAMES = ['Bronze', 'Silver', 'Gold', 'Diamond'] as const;
/** COIN for claiming each tier. */
export const TIER_COIN = [10, 20, 30, 40];

/** What the progress counters read: the meta and the spellbook. */
export interface Ctx {
  m: Meta;
  book: string[];
}

export interface MilestoneDef {
  id: string;
  name: string;
  group: Group;
  /** Bronze, Silver, Gold, Diamond. */
  goals: [number, number, number, number];
  /** The goal for a tier, in words ("Win 5 runs"). */
  goal: (n: number) => string;
  value: (c: Ctx) => number;
  /** Lower is better (Swift Mage: minutes). 0 means "not yet". */
  lower?: boolean;
  /** Shown instead of the plain number ("52:10"). */
  show?: (v: number) => string;
  /** An extra check for a tier, beyond the number. */
  extra?: (tier: number, c: Ctx) => boolean;
  /**
   * The box's background painting. Every milestone has its own, never shared
   * (tests/milestones_art.test.ts). Spell paintings load lazily; enemy_ and
   * event_ art loads when the box is shown.
   */
  art: string;
  /** A cut-out (trophy, enemy, crest, relic...) drawn over the right of the painting. */
  emblem?: string;
}

const pct = (total: number, ps: number[]): [number, number, number, number] => ps.map((p) => Math.ceil((total * p) / 100)) as [number, number, number, number];
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

const houses = (): string[] => Object.keys(HOUSES);
const cellsOf = (m: Meta, origin: string): number => houses().reduce((n, h) => n + (m.wins[winKey(origin, h)] ?? []).length, 0);
const allCells = (m: Meta): number => ORIGIN_ORDER.reduce((n, o) => n + cellsOf(m, o), 0);
const originsWon = (m: Meta, from: Tier = 'easy'): number =>
  ORIGIN_ORDER.filter((o) => houses().some((h) => (m.wins[winKey(o, h)] ?? []).some((t) => TIER_ORDER.indexOf(t) >= TIER_ORDER.indexOf(from)))).length;
const maxOf = (r: Record<string, number>): number => Math.max(0, ...Object.values(r));

/** House Glory backdrops: each house's animal in a painting (the crest sits on top). */
const GLORY_ART: Record<string, string> = { griffindale: 'spell_brave_blaze', ravencrest: 'spell_starfire', huffleball: 'spell_kept_secret', slytherwyn: 'spell_cobra_strike' };

/** Relics a run can actually find: the reward pool and every origin's starting relic. */
export function findableRelics(): string[] {
  return [...new Set([...SUPPORTED_RELICS, ...Object.values(ORIGINS).map((o) => o.relic)])];
}
const spellIds = new Set(SPELLS.map((s) => s.id));
const grandIds = new Set(GRAND_SPELLS.map((s) => s.id));

export function mmss(ms: number): string {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
const MIN = 60_000;

export const MILESTONES: MilestoneDef[] = [
  {
    id: 'completionist',
    name: 'Completionist',
    group: 'top',
    goals: [16, 48, 96, 128],
    goal: (n) => `Tick ${n} of the 128 Achievements boxes`,
    value: (c) => allCells(c.m),
    art: 'spell_omniscience',
  },
  // ------------------------------------------------------------ clearing
  { id: 'victor', name: 'Victor', group: 'clearing', goals: [1, 5, 15, 30], goal: (n) => `Win ${plural(n, 'run')}`, value: (c) => c.m.stats.wins, art: 'spell_radiance', emblem: 'trophy_gold' },
  {
    id: 'hard_hero',
    name: 'Hard Hero',
    group: 'clearing',
    goals: [1, 3, 8, 15],
    goal: (n) => `Win ${plural(n, 'run')} on Hard or Nightmare`,
    value: (c) => (c.m.stats.tierWins.hard ?? 0) + (c.m.stats.tierWins.nightmare ?? 0),
    art: 'spell_lionheart',
  },
  {
    id: 'nightmare_walker',
    name: 'Nightmare Walker',
    group: 'clearing',
    goals: [1, 3, 6, 12],
    goal: (n) => `Win ${plural(n, 'run')} on Nightmare`,
    value: (c) => c.m.stats.tierWins.nightmare ?? 0,
    art: 'spell_nightmare_realm',
  },
  {
    id: 'on_a_roll',
    name: 'On a Roll',
    group: 'clearing',
    goals: [2, 3, 5, 8],
    goal: (n) => `Win ${n} runs in a row on Normal or harder`,
    value: (c) => c.m.stats.bestStreak,
    art: 'spell_haste',
  },
  { id: 'boss_slayer', name: 'Boss Slayer', group: 'clearing', goals: [10, 30, 80, 200], goal: (n) => `Beat ${n} bosses`, value: (c) => c.m.stats.bosses, art: 'spell_doomsday_clock', emblem: 'enemy_cleverdore' },
  { id: 'elite_hunter', name: 'Elite Hunter', group: 'clearing', goals: [20, 60, 120, 200], goal: (n) => `Beat ${n} elites`, value: (c) => c.m.stats.elites, art: 'spell_nightfall', emblem: 'enemy_moonhowl_wolf' },
  {
    id: 'swift_mage',
    name: 'Swift Mage',
    group: 'clearing',
    goals: [60 * MIN, 45 * MIN, 35 * MIN, 25 * MIN],
    goal: (n) => `Win a run in under ${n / MIN} minutes`,
    value: (c) => c.m.stats.bestTime,
    lower: true,
    show: (v) => (v ? mmss(v) : 'no win yet'),
    art: 'spell_borrowed_time',
  },
  {
    id: 'flawless_boss',
    name: 'Flawless Boss',
    group: 'clearing',
    goals: [1, 3, 6, 10],
    goal: (n) => `Beat ${plural(n, 'boss', 'bosses')} without losing any HP`,
    value: (c) => c.m.stats.flawless,
    art: 'spell_crystal_shield',
  },
  { id: 'dedicated', name: 'Dedicated', group: 'clearing', goals: [10, 30, 75, 200], goal: (n) => `Finish ${n} runs, won or lost`, value: (c) => c.m.stats.runs, art: 'spell_last_stand' },
  // ------------------------------------------------------------ origins and houses
  { id: 'many_faces', name: 'Many Faces', group: 'origins', goals: [2, 4, 6, 8], goal: (n) => `Win with ${n} different origins`, value: (c) => originsWon(c.m), art: 'player_stormborn_1' },
  {
    id: 'origin_perfected',
    name: 'Origin Perfected',
    group: 'origins',
    goals: [4, 8, 12, 16],
    goal: (n) => `Tick ${n} of 16 boxes with one origin`,
    value: (c) => Math.max(0, ...ORIGIN_ORDER.map((o) => cellsOf(c.m, o))),
    art: 'player_runewright_1',
  },
  {
    id: 'grand_tour',
    name: 'Grand Tour',
    group: 'origins',
    goals: [2, 4, 6, 8],
    goal: (n) => `Win on Hard or harder with ${n} origins`,
    value: (c) => originsWon(c.m, 'hard'),
    art: 'player_starfallen_1',
  },
  { id: 'origin_loyalty', name: 'Origin Loyalty', group: 'origins', goals: [3, 8, 15, 25], goal: (n) => `Win ${n} runs with the same origin`, value: (c) => maxOf(c.m.stats.originWins), art: 'player_muggle_1' },
  { id: 'house_pride', name: 'House Pride', group: 'origins', goals: [3, 10, 20, 40], goal: (n) => `Win ${n} runs with the same house`, value: (c) => maxOf(c.m.stats.houseWins), art: 'spell_glory_hound' },
  // one per house (Khen, 2026-12-08): wins on Normal or harder; Diamond grants the house's title
  ...(
    [
      ['griffindale', 'Griffindale Glory'],
      ['ravencrest', 'Ravencrest Glory'],
      ['huffleball', 'Huffleball Glory'],
      ['slytherwyn', 'Slytherwyn Glory'],
    ] as const
  ).map(
    ([h, name]): MilestoneDef => ({
      id: `${h}_glory`,
      name,
      group: 'origins',
      goals: [3, 8, 15, 25],
      goal: (n) => `Win ${plural(n, 'run')} as ${HOUSES[h]?.name ?? h} on Normal or harder`,
      value: (c) => c.m.stats.houseWinsNormal[h] ?? 0,
      art: GLORY_ART[h],
      emblem: `crest_${h}`,
    }),
  ),
  // ------------------------------------------------------------ collection
  {
    id: 'arsenal',
    name: 'Arsenal',
    group: 'collection',
    goals: pct(WANDS.length, [25, 50, 75, 100]),
    goal: (n) => `Own ${n} of ${WANDS.length} wands`,
    value: (c) => c.m.wands.length,
    art: 'spell_focused_flare', emblem: 'wand_sunwood',
  },
  {
    id: 'spellbook_scholar',
    name: 'Spellbook Scholar',
    group: 'collection',
    goals: pct(SPELLS.length, [25, 50, 75, 100]),
    goal: (n) => `Discover ${n} of ${SPELLS.length} spells`,
    value: (c) => c.book.filter((id) => spellIds.has(id)).length,
    art: 'spell_grand_library',
  },
  {
    id: 'grand_archivist',
    name: 'Grand Archivist',
    group: 'collection',
    goals: [15, 30, 45, 60].map((p) => Math.ceil((GRAND_SPELLS.length * p) / 60)) as [number, number, number, number],
    goal: (n) => `Discover ${n} of ${GRAND_SPELLS.length} Grand Spells`,
    value: (c) => c.book.filter((id) => grandIds.has(id)).length,
    art: 'spell_oracles_codex',
  },
  {
    id: 'relic_hunter',
    name: 'Relic Hunter',
    group: 'collection',
    goals: pct(findableRelics().length, [25, 50, 75, 100]),
    goal: (n) => `Find ${n} of ${findableRelics().length} relics`,
    value: (c) => {
      const all = new Set(findableRelics());
      return c.m.found.relics.filter((id) => all.has(id)).length;
    },
    art: 'spell_forbidden_text', emblem: 'relic_prism_of_four_houses',
  },
  {
    id: 'rune_savant',
    name: 'Rune Savant',
    group: 'collection',
    goals: [30, 100, 250, 600],
    goal: (n) => (n >= 600 ? `Craft ${n} runes, all ${RUNES.length} kinds` : `Craft ${n} runes`),
    value: (c) => c.m.stats.runes,
    // Diamond also needs every kind of rune crafted at least once
    extra: (tier, c) => tier < 3 || RUNES.every((r) => c.m.stats.runeKinds.includes(r.id)),
    art: 'spell_rune_wall', emblem: 'rune_time',
  },
  {
    id: 'house_collector',
    name: 'House Collector',
    group: 'collection',
    goals: pct(HOUSE_CARDS.length, [25, 50, 75, 100]),
    goal: (n) => `Own ${n} of ${HOUSE_CARDS.length} Store house cards`,
    value: (c) => c.m.houseCards.length,
    art: 'spell_friendly_rivalry',
  },
  { id: 'nest_egg', name: 'Nest Egg', group: 'collection', goals: [1000, 5000, 15000, 40000], goal: (n) => `Earn ${n.toLocaleString('en')} COIN from runs`, value: (c) => c.m.stats.coinEarned, art: 'spell_grand_ambition', emblem: 'relic_gold_button' },
  // ------------------------------------------------------------ battle and crafting
  { id: 'bond_master', name: 'Bond Master', group: 'battle', goals: [5, 10, 15, 20], goal: (n) => `Reach Bond ${n} in a fight`, value: (c) => c.m.stats.bestBond, art: 'spell_hearth_haven', emblem: 'spirit_hearth' },
  {
    id: 'grand_combo',
    name: 'Grand Combo',
    group: 'battle',
    goals: [2, 3, 4, 5],
    goal: (n) => `Cast ${n} different Grand Spells in one fight`,
    value: (c) => c.m.stats.bestCombo,
    art: 'spell_cataclysm',
  },
  { id: 'spell_evolver', name: 'Spell Evolver', group: 'battle', goals: [3, 6, 10, 15], goal: (n) => `Evolve cards ${n} times in one run`, value: (c) => c.m.stats.bestEvos, art: 'spell_paragon' },
  {
    id: 'alchemists_day',
    name: "Alchemist's Day",
    group: 'battle',
    goals: [5, 10, 15, 20],
    goal: (n) => `Craft ${n} different spells in one run`,
    value: (c) => c.m.stats.bestCrafts,
    art: 'spell_eureka',
  },
  {
    id: 'perfect_gatherer',
    name: 'Perfect Gatherer',
    group: 'battle',
    goals: [20, 60, 150, 300],
    goal: (n) => `Fill the gathering bar to the top ${n} times`,
    value: (c) => c.m.stats.perfect,
    art: 'spell_herbology', emblem: 'gather_tree_act2',
  },
];

export const MILESTONE_BY_ID: Record<string, MilestoneDef> = Object.fromEntries(MILESTONES.map((d) => [d.id, d]));

export interface Progress {
  def: MilestoneDef;
  value: number;
  /** Tiers reached (0-4) and claimed (0-4). */
  reached: number;
  claimed: number;
  /** 0..1: the value over the next tier's goal (1 once Diamond is reached). */
  frac: number;
  /** Goal of the next tier (or Diamond's when done). */
  next: number;
  title?: TitleDef;
}

function meets(d: MilestoneDef, v: number, i: number, c: Ctx): boolean {
  const g = d.goals[i];
  const ok = d.lower ? v > 0 && v <= g : v >= g;
  return ok && (!d.extra || d.extra(i, c));
}

export function ctxNow(m: Meta = meta()): Ctx {
  return { m, book: spellbook() };
}

export function progressOf(d: MilestoneDef, c: Ctx = ctxNow()): Progress {
  const v = d.value(c);
  let reached = 0;
  while (reached < 4 && meets(d, v, reached, c)) reached++;
  const next = d.goals[Math.min(3, reached)];
  // the tube matches the "3/8" beside it: value over the next goal
  let frac = 1;
  if (reached < 4) {
    if (d.lower) frac = v <= 0 ? 0 : Math.min(1, next / v);
    else frac = Math.max(0, Math.min(1, v / next));
    // the number is there but an extra check is missing (Rune Savant's 14 kinds)
    if (frac >= 1) frac = 0.97;
  }
  return { def: d, value: v, reached, claimed: Math.min(reached, c.m.claimed[d.id] ?? 0), frac, next, title: TITLES.find((t) => t.milestone === d.id) };
}

export function allProgress(c: Ctx = ctxNow()): Progress[] {
  return MILESTONES.map((d) => progressOf(d, c));
}

/** Tiers reached but not claimed yet, over all milestones (for a badge). */
export function unclaimed(c: Ctx = ctxNow()): number {
  return allProgress(c).reduce((n, p) => n + p.reached - p.claimed, 0);
}

/** Claims the next reached tier of a milestone. Returns the COIN gained (0 if nothing to claim). */
export function claim(id: string): number {
  const d = MILESTONE_BY_ID[id];
  if (!d) return 0;
  const p = progressOf(d);
  if (p.claimed >= p.reached) return 0;
  const coin = TIER_COIN[p.claimed];
  updateMeta((m) => ({ ...m, coin: m.coin + coin, stats: { ...m.stats, coinTotal: m.stats.coinTotal + coin }, claimed: { ...m.claimed, [id]: p.claimed + 1 } }));
  return coin;
}

/** COIN waiting in reached but unclaimed tiers, over all milestones. */
export function unclaimedCoin(c: Ctx = ctxNow()): number {
  return allProgress(c).reduce((n, p) => n + TIER_COIN.slice(p.claimed, p.reached).reduce((a, b) => a + b, 0), 0);
}

/** Claims every reached tier of every milestone. Returns the COIN gained. */
export function claimAll(): number {
  let coin = 0;
  for (const d of MILESTONES) for (let got = claim(d.id); got; got = claim(d.id)) coin += got;
  return coin;
}

/**
 * How far along a milestone is, for sorting: tiers reached plus the share of
 * the way to the next one (Gold at 90% = 3.9, Diamond done = 5).
 */
export function progressScore(p: Progress): number {
  return p.reached + p.frac;
}

/**
 * The list order on the Milestones tab: Completionist pinned first, then the
 * highest tier reached, then the closest to its next tier. Ties keep the
 * list's own order. Claiming never changes it (claims don't move the score).
 */
export function sortedProgress(c: Ctx = ctxNow()): Progress[] {
  const all = allProgress(c);
  const rank = (p: Progress): number => (p.def.id === 'completionist' ? Infinity : progressScore(p));
  return all.map((p, i) => ({ p, i })).sort((a, b) => rank(b.p) - rank(a.p) || a.i - b.i).map((x) => x.p);
}

// ------------------------------------------------------------------ titles

/** Titles you have earned (their milestone reached Diamond). */
export function unlockedTitles(c: Ctx = ctxNow()): TitleDef[] {
  return TITLES.filter((t) => MILESTONE_BY_ID[t.milestone] && progressOf(MILESTONE_BY_ID[t.milestone], c).reached >= 4);
}

/** The title held for the next run (only one that is still earned). */
export function heldTitle(c: Ctx = ctxNow()): TitleDef | undefined {
  const t = TITLE_BY_ID[c.m.title ?? ''];
  return t && unlockedTitles(c).includes(t) ? t : undefined;
}

/** Holds a title for the next runs (undefined = none). Returns false for a title not earned. */
export function holdTitle(id: string | undefined): boolean {
  if (id && !unlockedTitles().some((t) => t.id === id)) return false;
  updateMeta((m) => {
    const { title: _old, ...rest } = m;
    return id ? { ...rest, title: id } : rest;
  });
  return true;
}

// ------------------------------------------------------------------ end-of-run celebration

/** One milestone tier reached since the last celebration. */
export interface NewTier {
  def: MilestoneDef;
  /** 0 = Bronze ... 3 = Diamond. */
  tier: number;
  coin: number;
  /** The title this tier unlocks (Diamond only). */
  title?: TitleDef;
}

/**
 * A save from before the celebration screen starts counting from now: what is
 * already reached is marked shown (called at start-up).
 */
export function initCelebrated(c: Ctx = ctxNow()): void {
  if (c.m.celebrated) return;
  const done: Record<string, number> = {};
  for (const p of allProgress(c)) if (p.reached) done[p.def.id] = p.reached;
  updateMeta((m) => ({ ...m, celebrated: done }));
}

/** Milestone tiers reached but not celebrated yet, in list order. */
export function newTiers(c: Ctx = ctxNow()): NewTier[] {
  const seen = c.m.celebrated ?? {};
  const out: NewTier[] = [];
  for (const p of sortedProgress(c)) {
    for (let t = seen[p.def.id] ?? 0; t < p.reached; t++) out.push({ def: p.def, tier: t, coin: TIER_COIN[t], title: t === 3 ? p.title : undefined });
  }
  return out;
}

/** Marks every reached tier as celebrated. */
export function markCelebrated(c: Ctx = ctxNow()): void {
  const done: Record<string, number> = { ...(c.m.celebrated ?? {}) };
  for (const p of allProgress(c)) if (p.reached > (done[p.def.id] ?? 0)) done[p.def.id] = p.reached;
  updateMeta((m) => ({ ...m, celebrated: done }));
}
