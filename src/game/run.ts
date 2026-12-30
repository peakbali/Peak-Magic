// One run through Act 1: the branching map, gold, deck, relics and what each
// node gives. Pure logic (no drawing), saved to localStorage between screens.
//
// Map rules (v6 design section 7): 13 steps per act (Year 1: 14). Year 1 steps 1-3 are
// gathering and events only; in Years 2 and 3 they can be anything (Khen 2026-12-12).
// Step 4 is always a battle, the last step the boss. The step right before the
// boss is only rest sites, merchants, familiar events or events. Node counts per
// map (Khen 2026-12-12, MAP_COUNTS): 3-4 rest sites, 2 merchants, 6-8 events,
// 6-8 gathering spots, elites 2 in Year 1 and 3-4 in Years 2-3, familiar dens 3
// in Year 1 only (every route passes one), the rest normal battles. Every path
// has at least one rest site, 2-3 gathering spots and as many events as battles
// (give or take 1). Elites: at most 1 on any single path (Year 1: both on step 10). Each act starts from exactly 2 points and every step holds
// at most 3 nodes (2-3, except the step before the boss can narrow to 1).

import { ALL_HOUSE_STARTERS, CARD_BY_ID, CONFIG, ENEMIES, EVENTS, FAMILIARS, FAMILIAR_BY_ID, GRAND_SPELLS, HOUSES, SPELLS, ORIGINS, ORIGIN_ORDER, QUIZ, RELIC_BY_ID, cardDef, originCards, originStartCards } from './data';
import { rng } from './engine';
import { DAILY, dailySeed } from './daily';
import { canHaveMastery, masteryId } from './mastery';
import {
  BASE_RUNES, GATHER, RUNES, MOONSILVER, RARE_MAIN, SPOTS, THREAD, rollRare, addMaterials, gatherYield, giveClue, giveMaterials, houseRune, knownSpells, materialPool, pickWeighted,
  rollMaterials, rollSeason, spellTraits, type ClueLevel, type Season,
} from './craft';
import type { EventChoice, EventDef, FamiliarStage, SpellFit } from './types';
import { evolveAtYear } from './familiarEvo';
import type { RunStory } from './story';
import type { PortalStrike } from './portalMath';
import { copiesOf, newCopy } from './copies';
import { evoTag, joinId, stepsFor, type Branch, type Evo } from './evolve';
import { addCounts, HOUSE_CARD_BY_ID, STARTER_WAND, TIERS, familiarUnlocked, gainFightXp, meta, noteFamiliar, tallyOf, tierUnlocked, wandMod, type Mode, type RunResult, type RunTally, type Tier, type XpGain } from './meta';
import { TITLE_BY_ID, titleMod } from './titles';
import type { FightStats } from './engine';
import { BASE_POTION_SLOTS, POTION_BY_ID, POTION_DROP, SHOP_POTIONS, potionPrice, rollPotion } from './potions';

export type NodeKind = 'fight' | 'elite' | 'event' | 'gather' | 'shop' | 'rest' | 'boss' | 'familiar';

export interface MapNode {
  id: number;
  row: number;
  col: number;
  kind: NodeKind;
  next: number[];
  /** Small random offset so the map does not look like a grid (in lane units). */
  jx: number;
  jy: number;
  enemy?: string;
  /** Gathering spot type (tree, ore, pond, bookshelf). */
  spot?: string;
}

export const ROWS = 13; // rows 0..11 are choices, row 12 is the boss (Years 2 and 3)
/** Year 1 is one step longer for the familiar event (Khen 2026-12-08). */
export const ROWS_Y1 = 14;
/** Year 1: the elite step (step 10). */
export const ELITE_ROW = 9;
/** How many of each node kind one year's map holds, [min, max] (Khen 2026-12-12). Battles fill the rest. */
export type CountedKind = 'rest' | 'shop' | 'elite' | 'familiar' | 'event' | 'gather';
export function mapCounts(act: number, daily = false): Record<CountedKind, [number, number]> {
  const y1 = act === 1;
  // Daily Challenge (Khen 2026-12-18): a short map with no gathering spots and no events
  if (daily)
    return {
      rest: [2, 3],
      shop: [1, 2],
      elite: y1 ? [2, 2] : [2, 3],
      familiar: y1 ? [2, 3] : [0, 0],
      event: [0, 0],
      gather: [0, 0],
    };
  return {
    rest: [3, 4],
    shop: [2, 2],
    elite: y1 ? [2, 2] : [3, 4],
    familiar: y1 ? [3, 3] : [0, 0],
    event: [6, 8],
    gather: [6, 8],
  };
}
const COUNTED: CountedKind[] = ['rest', 'shop', 'elite', 'familiar', 'event', 'gather'];
/** How far a map's node counts are outside mapCounts (0 = all in range). */
function countCost(nodes: MapNode[], act: number, daily = false): number {
  const want = mapCounts(act, daily);
  let c = 0;
  for (const k of COUNTED) {
    const n = nodes.filter((x) => x.kind === k).length;
    c += Math.max(0, want[k][0] - n) + Math.max(0, n - want[k][1]);
  }
  return c;
}
/** Steps on a year's map, boss included (Graduation has its own short map). */
export function rowsFor(act: number, daily = false): number {
  if (daily) return DAILY.rows;
  return act === 1 ? ROWS_Y1 : ROWS;
}
/** Daily Challenge Year 1: the step both elites sit on (a battle on every route before them). */
export const DAILY_ELITE_ROW = 4;
export const COLS = 5;
/** Most choices on one step of the map (Khen, 2026-12-01: 2 starts, 2-3 per step). */
export const MAX_PER_ROW = 3;
/** Steps 1-3: Year 1 gathering and events only (row index 0..2); Years 2-3 anything. */
export const OPENING_ROWS = 3;
const FIRST_FIGHT_ROW = OPENING_ROWS;

export interface ActDef {
  act: number;
  name: string;
  location: string;
  /** Normal foes for the first battles, then for the rest of the year. */
  easy: string[];
  hard: string[];
  elites: string[];
  boss: string;
  /** The boss's name on the map ("Bobby"). */
  bossShort: string;
  /** One line under the boss on the map. */
  bossLine: string;
}

/** The three school years and Graduation (design doc 7). Enemy stats stay base values: difficulty scales them in battle. */
export const ACTS: Record<number, ActDef> = {
  1: {
    act: 1,
    name: 'Year 1',
    location: 'Welcoming Hall',
    easy: ['grumpy_muffin', 'sour_lemon_tart', 'runaway_roast', 'chili_imp', 'gingerbread_brawler'],
    hard: ['runaway_roast', 'jelly_wobbler', 'sour_lemon_tart', 'chili_imp', 'gingerbread_brawler', 'sticky_toffee_pudding', 'salt_and_pepper'],
    elites: ['head_chef_golem', 'cake_of_many_tiers'],
    boss: 'bobby',
    bossShort: 'Bobby',
    bossLine: 'Beat him to finish Year 1.',
  },
  2: {
    act: 2,
    name: 'Year 2',
    location: 'Forbidden Wing',
    easy: ['weeping_book_ghost', 'floating_inkpot', 'homesick_letter', 'prankster_poltergeist'],
    hard: ['floating_inkpot', 'prankster_poltergeist', 'weeping_book_ghost', 'homesick_letter', 'brass_bookend_hound', 'detention_clock', 'chalk_and_duster'],
    elites: ['grey_lady_of_the_stacks', 'animated_armor'],
    boss: 'rick',
    bossShort: 'Rick',
    bossLine: 'The headless knight guards the Forbidden Wing.',
  },
  3: {
    act: 3,
    name: 'Year 3',
    location: 'Cursed Forest',
    easy: ['thornback_boar', 'whisper_moth_swarm', 'spiderling_brood'],
    hard: ['whisper_moth_swarm', 'mossy_grumblestump', 'thornback_boar', 'spiderling_brood', 'briar_weasel', 'witchcap_toadstool', 'fox_and_crow'],
    elites: ['moonhowl_wolf', 'thornqueen_spider'],
    boss: 'acro',
    bossShort: 'Acro',
    bossLine: 'The great spider guards the way to the headmaster.',
  },
  4: {
    act: 4,
    name: 'Graduation',
    location: "Headmaster's Office",
    easy: [],
    hard: [],
    elites: [],
    boss: 'cleverdore',
    bossShort: 'Cleverdore',
    bossLine: 'One last exam. The headmaster is not what he seems.',
  },
};
export const ACT1 = ACTS[1];
/** Graduation: the last act, a short climb to Cleverdore. */
export const FINAL_ACT = 4;

/** Boss bonus picks (design doc 7): each at most twice per run. */
export const BONUSES = {
  mana: { name: '+1 Mana', text: 'Gain 1 more mana at the start of every turn.', mod: 'extra_mana' },
  draw: { name: '+1 Draw', text: 'Draw 1 more card each turn.', mod: 'extra_draw' },
  hand: { name: '+1 Hand Size', text: 'Hold 1 more card in your hand.', mod: 'max_hand' },
} as const;
export type BonusId = keyof typeof BONUSES;

/** Relics whose effects the game can already run. The rest of the 48 come later. */
export const SUPPORTED_RELICS = [
  'chipped_teacup',
  'lucky_acorn',
  'stained_glass_shard',
  'pocket_hourglass',
  'woolly_scarf',
  'gold_button',
  'soft_slippers',
  'chalk_stub',
  'ember_charm',
  'toxic_thimble',
  'snakeskin_pouch',
  'gargoyle_bookend',
  'mirror_shard',
  'honey_jar',
  'sun_medallion',
  'owl_feather_pen',
  'roaring_medal',
  'lion_s_banner',
  'serpent_eye',
  'toad_charm',
];

/** Runes a crafted relic takes: 6, all different (design doc 9). */
export const RELIC_RUNES = 6;

/** Event outcome ops this build understands. Choices using others show as "coming soon". */
const EVENT_OPS = new Set([
  'heal',
  'lose_hp',
  'gold',
  'max_hp',
  'remove_choose',
  'add_card',
  'materials',
  'thread',
  'clue',
  'rune',
  'relic',
  'moonsilver',
  'potion',
]);

/** Materials per node in Act 1 (design doc 4.4). Elites also drop 1 rare material. */
export const DROPS = { combat: 2, elite: 3, eliteRare: 1, eventMin: 1, eventMax: 3 };

/** Materials by year (design doc 4.4): combat 2 / 3 / 3-4, elite 3 / 4 / 5, boss 4 / 5 / 6 plus 2 rare. */
export function dropsFor(act: number, kind: 'combat' | 'elite' | 'boss', r: () => number): number {
  const a = Math.max(1, Math.min(3, act));
  if (kind === 'combat') return a === 1 ? 2 : a === 2 ? 3 : 3 + (r() < 0.5 ? 1 : 0);
  if (kind === 'elite') return 2 + a;
  return 3 + a;
}

export type Screen =
  | { kind: 'quiz'; q: number; order: string[] }
  /** Daily Challenge draft before the map: round (0-based) and its spell offers. */
  | { kind: 'draft'; round: number; offers: string[] }
  /** Difficulty pick, right after the house card (before the first map step). */
  | { kind: 'tier' }
  | { kind: 'map' }
  | { kind: 'fight'; node: number }
  | {
      kind: 'reward';
      node: number;
      gold: number;
      mats: string[];
      relic?: string;
      relicTaken?: boolean;
      potion?: string;
      potionTaken?: boolean;
    }
  | {
      kind: 'event';
      node: number;
      event: string;
      /** The plain choice taken, or -1 when a spell was cast. */
      chosen?: number;
      /** The spell cast, and how well it fit. */
      cast?: { spell: string; fit: 'very' | 'useful' };
      pick?: Pick;
      gained?: string[];
      toppedUp?: string;
      clue?: { id: string; level: ClueLevel };
      rune?: string;
      relic?: string;
      /** A potion the event gave, and whether it is on the belt (a full belt asks first). */
      potion?: string;
      potionTaken?: boolean;
    }
  | { kind: 'gather'; node: number; spot: string; done?: { fill: number; mats: string[]; toppedUp?: string } }
  /** Year 1 familiar event: 5 familiars to pick from, 2 ways to pay. */
  | { kind: 'familiar'; node: number; offers: string[]; costs: FamiliarCost[]; took?: string; paid?: number }
  | { kind: 'shop'; node: number; stock: ShopItem[]; /** Old saves only: removal used to be once per shop. */ removed?: boolean }
  | { kind: 'rest'; node: number; healed?: boolean; offers?: string[]; crafted?: string }
  | {
      /** After a year's boss: spoils, the bonus pick and 1 of 3 relics, then the next year. */
      kind: 'actEnd';
      node: number;
      gold: number;
      mats: string[];
      relics: string[];
      relic?: string;
      bonus?: BonusId;
      potion?: string;
      potionTaken?: boolean;
    }
  | { kind: 'won' }
  | { kind: 'lost'; node: number };

/** A follow-up choice an event asks for (pick a card to remove). */
export type Pick = { what: 'remove' };

/**
 * A way to pay for a familiar at the familiar event (Khen 2026-12-08): max HP,
 * 2 specific runes, your house rune, or one of your Grand Spells.
 */
export type FamiliarCost =
  | { kind: 'max_hp'; amount: number }
  | { kind: 'runes'; runes: string[] }
  | { kind: 'house_rune'; rune: string }
  | { kind: 'grand'; card: string };

/** The shop sells materials, potions, a ready-made base rune sometimes, and 2 familiars (no cards in v6). */
export interface ShopItem {
  kind: 'mat' | 'rune' | 'potion' | 'familiar';
  id: string;
  price: number;
  sold?: boolean;
}

/** One card in the deck: the uses and evolution of this copy only. */
export interface CardCopy {
  /** Copy number, unique in the run. */
  n: number;
  /** Times this copy was played in battle or cast in an event. */
  uses?: number;
  evo?: Evo;
  /** Crafted spells: the rune you put first, when it isn't the recipe's own first one (Rune Trail). */
  lead?: string;
  /** Damage it has grown by this run (Living Spell). */
  grow?: number;
}

export interface RunState {
  v: 2;
  seed: number;
  hp: number;
  maxHp: number;
  gold: number;
  deck: string[];
  relics: string[];
  map: MapNode[];
  /** Ids of nodes entered, in order. The last one is where you are. */
  path: number[];
  screen: Screen;
  seenEvents: string[];
  removes: number;
  fights: number;
  /** Materials in your pouch, by material id. */
  mats: Record<string, number>;
  /** Crafted runes waiting to be combined, by rune id. */
  runes: Record<string, number>;
  /** Spells crafted this run, and the ones that were new to the spellbook. */
  crafted?: number;
  discovered?: string[];
  /** Hidden season: which materials are common, scarce or missing this run. */
  season?: Season;
  /** Nodes in a row that left you unable to craft a base rune (bad-luck protection). */
  dry?: number;
  /** Set by the sorting quiz at the start of the run. */
  house?: string;
  /** Storyline and cast for the story scenes (text only, see story.ts). Picked the first time a scene plays. */
  story?: RunStory;
  /** Each card in the deck, in deck order: its own uses and evolution (copies don't share). */
  copies?: CardCopy[];
  /** Last copy number handed out (copies keep their number when the deck shifts). */
  copyN?: number;
  /** Old saves only (copies used to share uses and evolution by card id): moved into `copies` on load. */
  uses?: Record<string, number>;
  evo?: Record<string, Evo>;
  /** Old saves only (evolution used to be free): no longer read. */
  evoNew?: string[];
  evoChoice?: string[];
  /** Evolutions already offered ("sp_inferno#4@3": card, copy number, stage), and whether you could afford them then. */
  evoSeen?: Record<string, boolean>;
  /** The wand carried this run (meta unlock, design doc 10). */
  wand?: string;
  /** The Year the wand's active skill was last used in (one charge per Year). */
  wandUsed?: number;
  /** A "next fight" wand skill is waiting for the next battle. */
  wandBuff?: boolean;
  /** Set once a 3-rune combine was tried (Elm Wand). */
  triedTriple?: boolean;
  /** COIN this run earned, set when it ends. */
  coin?: number;
  /** Origins this run's end opened (Nightmare goals), named on the end report. */
  newOrigins?: string[];
  /** Modes this run's win opened (Draft, Duel), named on the end report. */
  newModes?: Mode[];
  /** Player portrait id (src/art/players/player_<face>). */
  face?: string;
  /** Origin picked before the wand (data/origins.json). */
  origin?: string;
  /** Gravewatch: the once-per-run save from 0 HP has been used. */
  deathSaveUsed?: boolean;
  /** The once-per-run rewarded-ad revive has been used (saved at once, so a reload can't grant another). */
  adReviveUsed?: boolean;
  /** The end report's "double COIN" ad reward was taken (in memory only: the run save is gone by then). */
  coinDoubled?: boolean;
  /** Difficulty picked after the house card. Older saves have none: Normal. */
  tier?: Tier;
  /** The year you are in: 1-3, then 4 for Graduation (missing on old saves = 1). */
  act?: number;
  /** Floors climbed in the years already finished. */
  done?: number;
  /** Elites beaten in the years already finished. */
  elites?: number;
  /** Boss bonus picks taken this run. */
  bonus?: Partial<Record<BonusId, number>>;
  /** Potions on the belt (single use, this run only). */
  potions?: string[];
  /** Play time so far in ms (game/clock.ts). Older saves have none. */
  time?: number;
  /** The title held this run (milestone reward). */
  title?: string;
  /** What milestones count in this run, and how much of it is already in the lifetime stats. */
  tally?: RunTally;
  sent?: RunTally;
  /** Different spells crafted this run (Alchemist's Day). */
  made?: string[];
  /** "Once per run" cards already cast (they left the deck and can't be crafted again). */
  spent?: string[];
  /** Your familiar (one at a time; a new one replaces it). */
  familiar?: string;
  /** Its evolution stage this run (0 Base; up one at each Year change if unlocked in the Bestiary). */
  familiarStage?: FamiliarStage;
  /** Set when the familiar just evolved at a Year change (the map shows it once, then clears it). */
  familiarEvolved?: FamiliarStage;
  /** XP each card and familiar got this run, for the XP screen after the end report (already saved to the meta). */
  xp?: XpGain;
  /** Biggest single damage dealt to an enemy this run (Portal damage on a win). Older saves have none. */
  maxHit?: number;
  /** The Portal damage this win did (set once, when Cleverdore falls), for the end report. */
  portal?: PortalStrike;
  /** A Corrupted run (after the Hollow Door broke): dream-twisted foes, its own story. */
  corrupted?: boolean;
  /** Corrupted level: 1 Corrupted, 2 Corrupted II, 3 Corrupted III (missing = 1). */
  corruptedLevel?: number;
  /** A Daily Challenge run: the date it is for ("2026-12-18"). */
  daily?: string;
  /** Daily: the spells drafted, in order. */
  drafted?: string[];
  /** Daily: every spell offered so far in the draft. */
  offered?: string[];
}

export function actOf(run: RunState): number {
  return run.act ?? 1;
}

export function actDef(run: RunState): ActDef {
  return ACTS[actOf(run)] ?? ACT1;
}

/** Steps on this year's map, boss included. */
export function rowsOf(run: RunState): number {
  return Math.max(...run.map.map((n) => n.row)) + 1;
}

/** Floors climbed this whole run. */
export function floorsClimbed(run: RunState): number {
  return (run.done ?? 0) + run.path.length;
}

/** Rule changes the boss bonus picks give in battle. */
export function combatMods(run: RunState): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [id, n] of Object.entries(run.bonus ?? {})) out[BONUSES[id as BonusId].mod] = n ?? 0;
  return out;
}

/** Player portraits (design/player-portrait-prompts.md): 3 Muggle-born, 3 pure-blood. */
export const FACES = ['muggle_1', 'muggle_2', 'muggle_3', 'pure_blood_1', 'pure_blood_2', 'pure_blood_3'];

// ------------------------------------------------------------------ map

function hash(...n: number[]): number {
  let h = 2166136261;
  for (const x of n) {
    h ^= x;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Builds a year's map. Retries a different layout until every rule holds. */
export function generateMap(seed: number, act = 1, daily = false): MapNode[] {
  if (act >= FINAL_ACT) return finaleMap(seed);
  for (let attempt = 0; attempt < 3000; attempt++) {
    if (daily) {
      const m = tryMap(hash(seed, attempt, 79, act), act, true);
      if (m && dailyMapProblems(m, act).length === 0) return m;
      continue;
    }
    // Year 1 keeps its old seeds so saved and shared runs look the same
    const m = tryMap(act === 1 ? hash(seed, attempt, 77) : hash(seed, attempt, 77, act), act);
    if (m && mapProblems(m).length === 0) return m;
  }
  throw new Error('map generation failed');
}

/**
 * Graduation: a short walk to the headmaster's office. One last choice
 * (the merchant or a rest site to craft and get ready), then Cleverdore.
 */
export function finaleMap(seed: number): MapNode[] {
  const r = rng(hash(seed, 4, 91));
  const shopLeft = r() < 0.5;
  return [
    { id: 0, row: 0, col: 1, kind: shopLeft ? 'shop' : 'rest', next: [2], jx: 0, jy: 0 },
    { id: 1, row: 0, col: 3, kind: shopLeft ? 'rest' : 'shop', next: [2], jx: 0, jy: 0 },
    { id: 2, row: 1, col: 2, kind: 'boss', next: [], jx: 0, jy: 0, enemy: ACTS[FINAL_ACT].boss },
  ];
}

export function tryMap(seed: number, act = 1, daily = false): MapNode[] | null {
  const A = ACTS[act] ?? ACT1;
  const ROWS = rowsFor(act, daily);
  const LAST_ROW = ROWS - 2;
  const BOSS_ROW = ROWS - 1;
  const year1 = act === 1;
  const eliteRow = act === 1 ? (daily ? DAILY_ELITE_ROW : ELITE_ROW) : -1;
  // the Daily Challenge has no gathering opening: the first step is already a battle
  const firstFight = daily ? 0 : OPENING_ROWS;
  const r = rng(seed);
  const pick = <T>(a: T[]): T => a[Math.floor(r() * a.length)];
  // grid[row][col] -> node id
  const grid: (number | undefined)[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(undefined));
  const nodes: MapNode[] = [];
  const node = (row: number, col: number): MapNode => {
    let id = grid[row][col];
    if (id === undefined) {
      id = nodes.length;
      grid[row][col] = id;
      nodes.push({ id, row, col, kind: 'fight', next: [], jx: (r() - 0.5) * 0.4, jy: (r() - 0.5) * 0.3 });
    }
    return nodes[id];
  };
  const edges = new Set<string>();
  const crosses = (row: number, a: number, b: number): boolean =>
    // an edge row:a -> row+1:b crosses row:(a+d) -> row+1:(b-d)
    (b > a && edges.has(`${row}:${a + 1}>${b - 1}`)) || (b < a && edges.has(`${row}:${a - 1}>${b + 1}`));

  // 4 walkers across 5 lanes from exactly 2 starting points, far enough apart
  // that the opening is a real choice. Each step holds at most 3 nodes.
  const a = Math.floor(r() * 2);
  const b = a + 2 + Math.floor(r() * (COLS - 2 - a));
  const starts = [a, b, pick([a, b]), pick([a, b])];
  const rowCols = (row: number): number[] => grid[row].flatMap((id, c) => (id === undefined ? [] : [c]));
  for (const s of starts) {
    let col = s;
    node(0, col);
    for (let row = 0; row < BOSS_ROW - 1; row++) {
      const from = node(row, col);
      const taken = rowCols(row + 1);
      const options = [col - 1, col, col + 1].filter(
        (c) => c >= 0 && c < COLS && !crosses(row, col, c) && (taken.includes(c) || taken.length < MAX_PER_ROW),
      );
      if (!options.length) return null;
      // later walkers prefer fresh lanes so steps rarely shrink to a single node
      const fresh = options.filter((c) => !taken.includes(c));
      const to = pick(fresh.length && taken.length < 2 ? fresh : options);
      edges.add(`${row}:${col}>${to}`);
      const n = node(row + 1, to);
      if (!from.next.includes(n.id)) from.next.push(n.id);
      col = to;
    }
  }
  const boss = node(BOSS_ROW, Math.floor(COLS / 2));
  boss.jx = 0;
  boss.jy = 0;
  boss.kind = 'boss';
  for (const n of nodes) if (n.row === LAST_ROW) n.next = [boss.id];

  // elites first: Year 1 both on step 10; later years 3-4 in steps 6..10, never
  // two on one path (no elite can reach another)
  const paths = pathsThrough(nodes);
  const want = mapCounts(act, daily);
  const eliteSpots = nodes.filter((n) => (eliteRow >= 0 ? n.row === eliteRow : n.row >= firstFight + 2 && n.row <= LAST_ROW - 2));
  const eliteTarget = want.elite[0] + Math.floor(r() * (want.elite[1] - want.elite[0] + 1));
  let placed = 0;
  for (const n of eliteSpots.sort(() => r() - 0.5)) {
    if (placed === eliteTarget) break;
    n.kind = 'elite';
    if (paths.some((p) => p.filter((id) => nodes[id].kind === 'elite').length > 1)) n.kind = 'fight';
    else placed++;
  }
  if (placed < want.elite[0]) return null;

  // other node types: rest sites, merchants and (Year 1) familiar dens can be on any free step
  const den = want.familiar[1] > 0;
  const MIXED: NodeKind[] = daily
    ? ['fight', 'fight', 'fight', 'shop', 'rest', ...(den ? ['familiar' as const] : [])]
    : ['fight', 'fight', 'event', 'event', 'gather', 'gather', 'shop', 'rest', ...(den ? ['familiar' as const] : [])];
  const preBoss = (daily ? DAILY_PRE_BOSS : PRE_BOSS).filter((k) => den || k !== 'familiar');
  const kinds = (row: number): NodeKind[] => {
    if (row === firstFight || row === eliteRow) return ['fight'];
    if (row < OPENING_ROWS && year1 && !daily) return ['gather', 'event'];
    if (row === LAST_ROW) return preBoss;
    return MIXED;
  };
  for (const n of nodes) if (n.kind !== 'boss' && n.kind !== 'elite') n.kind = pick(kinds(n.row));
  // Random kinds rarely meet the rules on every path, so repair them:
  // change one node at a time and keep changes that don't make things worse.
  const cost = (): number => 2 * countCost(nodes, act, daily) + (daily ? dailyPathCost(nodes, paths, den) : pathCost(nodes, paths, year1, den));
  const free = nodes.filter((n) => n.kind !== 'boss' && n.kind !== 'elite' && n.row !== firstFight && n.row !== eliteRow);
  let c = cost();
  // give up on a layout that stops improving (a fresh one is quicker than grinding)
  for (let it = 0, best = 0; it < 6000 && c > 0 && it - best < STUCK; it++) {
    const n = pick(free);
    const was = n.kind;
    n.kind = pick(kinds(n.row));
    const c2 = cost();
    if (c2 < c) best = it;
    if (c2 <= c) c = c2;
    else n.kind = was;
  }
  if (c > 0) return null;
  // enemies: picked at random from the Year's pools, easy foes early and the
  // harder ones later, and never the same foe twice on any one path. Paths
  // merge, so a foe must be new to every path through its node; a few random
  // tries almost always find such a layout (else only back-to-back repeats are avoided).
  // only 2 elite foes per Year: with 3-4 elites each shows up more than once, but
  // never twice on one route (no route has 2 elites)
  const elites = [...A.elites].sort(() => r() - 0.5);
  let eliteNo = 0;
  const ordered = [...nodes].sort((a, b) => a.row - b.row || a.col - b.col);
  const parents = new Map<number, MapNode[]>();
  for (const n of nodes) for (const nx of n.next) parents.set(nx, [...(parents.get(nx) ?? []), n]);
  const assignFoes = (): boolean => {
    let clean = true;
    const met = new Map<number, Set<string>>(); // normals already fought on some path into a node
    for (const n of ordered) {
      const before = met.get(n.id) ?? new Set<string>();
      if (n.kind === 'fight') {
        const pool = n.row <= firstFight + 2 ? A.easy : A.hard;
        // early fights can come before step 4 in Years 2-3: borrow a harder foe rather than repeat one
        let fresh = pool.filter((e) => !before.has(e));
        if (!fresh.length) fresh = [...A.easy, ...A.hard].filter((e) => !before.has(e));
        if (fresh.length) n.enemy = pick(fresh);
        else {
          clean = false;
          const prev = new Set((parents.get(n.id) ?? []).map((p) => p.enemy));
          const notPrev = pool.filter((e) => !prev.has(e));
          n.enemy = pick(notPrev.length ? notPrev : pool);
        }
      }
      const after = n.kind === 'fight' && n.enemy ? new Set([...before, n.enemy]) : before;
      for (const nx of n.next) met.set(nx, new Set([...(met.get(nx) ?? []), ...after]));
    }
    return clean;
  };
  for (let t = 0; t < 40 && !assignFoes(); t++) {
    /* try another random layout */
  }
  for (const n of ordered) {
    if (n.kind === 'elite') n.enemy = elites[eliteNo++ % elites.length];
    else if (n.kind === 'boss') n.enemy = A.boss;
    else if (n.kind === 'gather') n.spot = pick(Object.keys(SPOTS));
  }
  return nodes;
}

/** Repair steps without a better score before a map layout is dropped. */
const STUCK = 200;

/** The rest site, merchant and familiar node kinds (placed at random, never twice in a row on a path). */
const SPECIAL: NodeKind[] = ['rest', 'shop', 'familiar'];
/** The step right before the boss: never a battle or elite (Khen 2026-12-12). */
const PRE_BOSS: NodeKind[] = ['event', 'event', 'rest', 'shop', 'familiar'];
/** Daily Challenge: the step before the boss is a rest site, merchant or familiar den. */
const DAILY_PRE_BOSS: NodeKind[] = ['rest', 'rest', 'shop', 'familiar'];

/** Daily Challenge per-path rules: a rest site, 3+ battles, at most 1 merchant, a den in Year 1. */
function dailyPathCost(nodes: MapNode[], paths: number[][], den: boolean): number {
  let c = 0;
  for (const path of paths) {
    const k = path.map((id) => nodes[id].kind);
    const n = (x: NodeKind): number => k.filter((y) => y === x).length;
    for (let i = 1; i < k.length; i++) if (SPECIAL.includes(k[i]) && k[i - 1] === k[i]) c++;
    if (!n('rest')) c++;
    if (den && !n('familiar')) c++;
    c += Math.max(0, n('shop') - 1) + Math.max(0, 3 - n('fight') - n('elite')) + Math.max(0, n('rest') - 2);
  }
  return c;
}

/** How badly the per-path rules are broken (0 = all hold). */
function pathCost(nodes: MapNode[], paths: number[][], year1: boolean, den: boolean): number {
  let c = 0;
  for (const path of paths) {
    let g = 0, b = 0, ev = 0, shop = 0, rest = 0, fam = 0, openG = false, openE = false;
    for (let i = 0; i < path.length; i++) {
      const k = nodes[path[i]].kind;
      if (i > 0 && SPECIAL.includes(k) && nodes[path[i - 1]].kind === k) c++;
      if (k === 'gather') {
        g++;
        if (i < OPENING_ROWS) openG = true;
      } else if (k === 'event') {
        ev++;
        if (i < OPENING_ROWS) openE = true;
      } else if (k === 'familiar') {
        ev++;
        fam++;
      } else if (k === 'fight' || k === 'elite') b++;
      else if (k === 'shop') shop++;
      else if (k === 'rest') rest++;
    }
    if (year1 && !openG) c++;
    if (year1 && !openE) c++;
    if (!rest) c++;
    if (den && !fam) c++;
    c += Math.max(0, 2 - g) + Math.max(0, g - 3);
    c += Math.max(0, Math.abs(ev - b) - 1) + Math.max(0, 4 - b) + Math.max(0, shop - 2) + Math.max(0, rest - 3);
  }
  return c;
}

/** Every start-to-boss path, as node ids. */
export function pathsThrough(nodes: MapNode[]): number[][] {
  const out: number[][] = [];
  const walk = (id: number, acc: number[]): void => {
    const n = nodes[id];
    const p = [...acc, id];
    if (n.next.length === 0) out.push(p);
    else for (const nx of n.next) walk(nx, p);
  };
  for (const n of nodes) if (n.row === 0) walk(n.id, []);
  return out;
}

/** Rule check used by the generator and the tests. Empty list = a good map. */
export function mapProblems(nodes: MapNode[]): string[] {
  const p: string[] = [];
  const paths = pathsThrough(nodes);
  // Year 1 maps are one step longer, with both elites on step 10
  const ROWS = Math.max(...nodes.map((n) => n.row)) + 1;
  const year1 = ROWS === ROWS_Y1;
  if (year1 && nodes.some((n) => n.kind === 'elite' && n.row !== ELITE_ROW)) p.push('elite not on step 10');
  const want = mapCounts(year1 ? 1 : 2);
  const names: Record<CountedKind, string> = { rest: 'rest sites', shop: 'merchants', elite: 'elites', familiar: 'familiar dens', event: 'events', gather: 'gathering spots' };
  for (const k of COUNTED) {
    const n = nodes.filter((x) => x.kind === k).length;
    const [lo, hi] = want[k];
    if (n < lo || n > hi) p.push(`${n} ${names[k]} (want ${lo === hi ? lo : `${lo}-${hi}`})`);
  }
  if (nodes.filter((n) => n.row === 0).length !== 2) p.push('not exactly 2 starting points');
  for (let row = 1; row < ROWS - 1; row++) {
    const count = nodes.filter((n) => n.row === row).length;
    if (count > MAX_PER_ROW) p.push(`step ${row + 1} has more than ${MAX_PER_ROW} nodes`);
    if (count < 2 && row !== ROWS - 2) p.push(`step ${row + 1} has only one node`);
  }
  if (nodes.some((n) => n.row === ROWS - 2 && !PRE_BOSS.includes(n.kind))) p.push('step before the boss is not a rest site, merchant, familiar or event');
  for (const path of paths) {
    const k = path.map((id) => nodes[id].kind);
    const count = (x: NodeKind): number => k.filter((y) => y === x).length;
    if (k.length !== ROWS) p.push('path length');
    if (k[ROWS - 1] !== 'boss') p.push('path does not end at the boss');
    if (!k.includes('rest')) p.push('path without a rest site');
    if (want.familiar[0] > 0 && !k.includes('familiar')) p.push('path without a familiar den');
    if (k.some((x, i) => i > 0 && SPECIAL.includes(x) && k[i - 1] === x)) p.push('same special node twice in a row');
    const open = k.slice(0, OPENING_ROWS);
    if (year1 && (!open.includes('gather') || !open.includes('event'))) p.push('opening needs a gathering spot and an event');
    if (k[FIRST_FIGHT_ROW] !== 'fight') p.push('step 4 is not a battle');
    if (count('elite') > 1) p.push('2 elites on one path');
    if (count('gather') < 2 || count('gather') > 3) p.push('path without 2-3 gathering spots');
    const battles = count('fight') + count('elite');
    if (Math.abs(count('event') + count('familiar') - battles) > 1) p.push('events and battles out of balance');
    if (battles < 3) p.push('path with fewer than 3 battles');
    if (count('shop') > 2) p.push('path with 3 shops');
  }
  return p;
}

/** Rule check for a Daily Challenge year's map (see dailyPathCost). Empty list = a good map. */
export function dailyMapProblems(nodes: MapNode[], act: number): string[] {
  const p: string[] = [];
  const ROWS = Math.max(...nodes.map((n) => n.row)) + 1;
  if (ROWS !== DAILY.rows) p.push('wrong number of steps');
  const want = mapCounts(act, true);
  for (const k of COUNTED) {
    const n = nodes.filter((x) => x.kind === k).length;
    if (n < want[k][0] || n > want[k][1]) p.push(`${n} ${k} (want ${want[k][0]}-${want[k][1]})`);
  }
  if (nodes.filter((n) => n.row === 0).length !== 2) p.push('not exactly 2 starting points');
  for (let row = 1; row < ROWS - 1; row++) {
    const count = nodes.filter((n) => n.row === row).length;
    if (count > MAX_PER_ROW) p.push(`step ${row + 1} has more than ${MAX_PER_ROW} nodes`);
    if (count < 2 && row !== ROWS - 2) p.push(`step ${row + 1} has only one node`);
  }
  if (act === 1 && nodes.some((n) => n.kind === 'elite' && n.row !== DAILY_ELITE_ROW)) p.push('elite not on its step');
  if (nodes.some((n) => n.row === ROWS - 2 && !DAILY_PRE_BOSS.includes(n.kind))) p.push('step before the boss is not a rest site, merchant or den');
  for (const path of pathsThrough(nodes)) {
    const k = path.map((id) => nodes[id].kind);
    const count = (x: NodeKind): number => k.filter((y) => y === x).length;
    if (k.length !== ROWS || k[ROWS - 1] !== 'boss') p.push('path does not end at the boss');
    if (k[0] !== 'fight') p.push('first step is not a battle');
    if (!k.includes('rest')) p.push('path without a rest site');
    if (act === 1 && !k.includes('familiar')) p.push('path without a familiar den');
    if (k.some((x, i) => i > 0 && SPECIAL.includes(x) && k[i - 1] === x)) p.push('same special node twice in a row');
    if (count('elite') > 1) p.push('2 elites on one path');
    if (count('fight') + count('elite') < 3) p.push('path with fewer than 3 battles');
    if (count('shop') > 1) p.push('path with 2 shops');
  }
  return p;
}

// ------------------------------------------------------------------ run

export function newRun(seed: number, wand: string = STARTER_WAND, origin?: string, face?: string, title?: string): RunState {
  const o = origin ? ORIGINS[origin] : undefined;
  const run: RunState = {
    v: 2,
    time: 0,
    seed,
    hp: CONFIG.start_hp,
    maxHp: CONFIG.start_hp,
    gold: CONFIG.gold.start,
    // no basics (Khen 2026-12-21): the origin cards below, the house card after the sorting quiz
    deck: [],
    relics: [],
    map: generateMap(seed),
    path: [],
    screen: sortingQuestion(seed),
    seenEvents: [],
    removes: 0,
    fights: 0,
    mats: {},
    runes: {},
    season: rollSeason(rng(hash(seed, 21))),
    wand,
    face: face ?? (o ? o.faces[Math.floor(rng(hash(seed, 29))() * o.faces.length)] : FACES[Math.floor(rng(hash(seed, 29))() * FACES.length)]),
    act: 1,
    done: 0,
  };
  // the origin's HP tweak and starting relic
  if (o) {
    run.origin = o.id;
    run.maxHp = Math.max(1, run.maxHp + o.max_hp);
    run.hp = run.maxHp;
    if (RELIC_BY_ID[o.relic]) takeRelic(run, o.relic);
    // Runewright: no gold, but a base rune to start with
    if (o.start_gold !== undefined) run.gold = o.start_gold;
    const or = rng(hash(seed, 37));
    for (let i = 0; i < (o.start_rune ?? 0); i++) {
      const rune = BASE_RUNES[Math.floor(or() * BASE_RUNES.length)].id;
      run.runes[rune] = (run.runes[rune] ?? 0) + 1;
    }
    // the origin's 3 cards, plus 2 more of the portrait's own card
    run.deck.push(...originStartCards(o.id, run.face));
    // Ember Satchel (Emberkin): fire materials to start with
    if (mod(run, 'start_satchel')) addMaterials(run, ['ember_coal', 'ember_coal', 'dragon_pepper']);
  }
  // the title held (milestone reward): its run-start passive
  const t = TITLE_BY_ID[title ?? ''];
  if (t) {
    run.title = t.id;
    run.maxHp += t.max_hp ?? 0;
    run.hp = run.maxHp;
    run.gold += t.start_gold ?? 0;
    const tr = rng(hash(seed, 39));
    for (let i = 0; i < (t.start_rune ?? 0); i++) {
      const rune = BASE_RUNES[Math.floor(tr() * BASE_RUNES.length)].id;
      run.runes[rune] = (run.runes[rune] ?? 0) + 1;
    }
    // Forager: a few random materials to start with
    if (t.start_mats) addMaterials(run, rollMaterials(run, t.start_mats, rng(hash(seed, 41))));
  }
  const r = rng(hash(seed, 23));
  // Ash Wand: a few materials to start with; Ebony Wand: a base rune ready
  const mats = wandMod(run, 'start_mats');
  if (mats) addMaterials(run, rollMaterials(run, mats, r));
  if (wandMod(run, 'start_rune')) {
    const rune = BASE_RUNES[Math.floor(r() * BASE_RUNES.length)].id;
    run.runes[rune] = (run.runes[rune] ?? 0) + 1;
  }
  // Birch Wand: a common potion to start with
  for (let i = 0; i < wandMod(run, 'start_potions'); i++) addPotion(run, rollPotion(rng(hash(seed, 31, i)), 'common'));
  return run;
}

// ------------------------------------------------------------------ daily challenge

/** The Daily Challenge's house for a date (everyone is sorted into the same one). */
export function dailyHouse(day: string): string {
  const houses = Object.keys(HOUSES);
  return houses[Math.floor(rng(hash(dailySeed(day), 61))() * houses.length)];
}

/** The day's order of all spells and Grand Spells, the same for everyone; each player is offered the first ones they know. */
function draftOrder(day: string): Record<'normal' | 'grand', string[]> {
  const r = rng(hash(dailySeed(day), 53));
  const mix = (list: { id: string }[]): string[] => {
    const pool = list.map((c) => c.id);
    const out: string[] = [];
    while (pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    return out;
  };
  return { normal: mix(SPELLS), grand: mix(GRAND_SPELLS) };
}

/**
 * One draft round's offers (config daily.draft: a spell or a Grand Spell round),
 * only from spells the player knows (Khen 2026-12-29: unknown ones gave their
 * recipes away). `seen` = offered in an earlier round, `drafted` = taken. When
 * new ones run out: seen but not taken ones come back, a Grand Spell round
 * falls back to spells, and last to the basic cards, so there are always enough.
 */
export function draftRound(day: string, round: number, known: string[], drafted: string[] = [], seen: string[] = []): string[] {
  const order = draftOrder(day);
  const knows = new Set(known);
  const out: string[] = [];
  const add = (ids: string[]): void => {
    for (const id of ids) if (out.length < DAILY.offers && !out.includes(id)) out.push(id);
  };
  for (const kind of DAILY.draft[round] === 'grand' ? (['grand', 'normal'] as const) : (['normal'] as const)) {
    const mine = order[kind].filter((id) => knows.has(id) && !drafted.includes(id));
    add(mine.filter((id) => !seen.includes(id)));
    add(mine);
  }
  add([...new Set(CONFIG.starting_deck)]);
  return out;
}

/**
 * The Daily Challenge's character for a date (Khen 2026-12-22): a random origin
 * and one of its portraits, the same for everyone that day, owned or not.
 */
export function dailyCharacter(day: string): { origin: string; face: string } {
  const r = rng(hash(dailySeed(day), 67));
  const origin = ORIGIN_ORDER[Math.floor(r() * ORIGIN_ORDER.length)];
  const faces = ORIGINS[origin].faces;
  return { origin, face: faces[Math.floor(r() * faces.length)] };
}

/**
 * A Daily Challenge run (Khen 2026-12-18): Normal, the day's character, the
 * starter wand, the day's house (its rune, no house card), no title passive,
 * and a short map with no gathering or events. It opens on the spell draft.
 */
export function newDailyRun(day: string): RunState {
  const seed = dailySeed(day);
  const { origin, face } = dailyCharacter(day);
  const run = newRun(seed, STARTER_WAND, origin, face);
  run.daily = day;
  // 1 of each of the origin's 3 cards; the 5 drafted spells make it 8 (Khen 2026-12-22)
  run.deck = originCards(origin).map((c) => c.id);
  run.tier = 'normal';
  run.house = dailyHouse(day);
  const rune = houseRune(run.house);
  if (rune) run.runes[rune.id] = (run.runes[rune.id] ?? 0) + 1;
  run.map = generateMap(seed, 1, true);
  run.drafted = [];
  const offers = draftRound(day, 0, knownSpells());
  run.offered = [...offers];
  run.screen = { kind: 'draft', round: 0, offers };
  return run;
}

/** Takes one of the draft round's spells into the deck; after the last round the map opens. */
export function pickDraft(run: RunState, id: string): boolean {
  const s = run.screen;
  if (s.kind !== 'draft' || !run.daily || !s.offers.includes(id)) return false;
  run.deck.push(id);
  (run.drafted ??= []).push(id);
  const next = s.round + 1;
  if (next < DAILY.draft.length) {
    const seen = run.offered ?? [...run.drafted, ...s.offers];
    const offers = draftRound(run.daily, next, knownSpells(), run.drafted, seen);
    run.offered = [...new Set([...seen, ...offers])];
    run.screen = { kind: 'draft', round: next, offers };
  } else run.screen = { kind: 'map' };
  return true;
}

// ------------------------------------------------------------------ potions

/** Belt size: 3, plus relics that add slots. */
export function potionSlots(run: RunState): number {
  return BASE_POTION_SLOTS + mod(run, 'potion_slots');
}

export function potionsOf(run: RunState): string[] {
  return (run.potions ??= []);
}

export function beltFull(run: RunState): boolean {
  return potionsOf(run).length >= potionSlots(run);
}

/**
 * Puts a potion on the belt. With a full belt it needs `replace`: the slot of
 * the potion to throw away for it. Returns false when it did not fit.
 */
export function addPotion(run: RunState, id: string, replace?: number): boolean {
  if (!POTION_BY_ID[id]) return false;
  const belt = potionsOf(run);
  if (replace !== undefined && replace >= 0 && replace < belt.length) {
    belt[replace] = id;
    return true;
  }
  if (belt.length >= potionSlots(run)) return false;
  belt.push(id);
  return true;
}

/** Takes the potion in this slot off the belt (drunk in battle, or thrown away). */
export function removePotion(run: RunState, slot: number): string | undefined {
  const belt = potionsOf(run);
  if (slot < 0 || slot >= belt.length) return undefined;
  return belt.splice(slot, 1)[0];
}

/** The offered relic and potion still lying on a spoils screen (a boss relic pick has its own check). */
export function uncollected(s: RunState['screen']): { kind: 'relic' | 'potion'; id: string }[] {
  const out: { kind: 'relic' | 'potion'; id: string }[] = [];
  if (s.kind === 'reward' && s.relic && !s.relicTaken) out.push({ kind: 'relic', id: s.relic });
  if ((s.kind === 'reward' || s.kind === 'actEnd') && s.potion && !s.potionTaken && POTION_BY_ID[s.potion]) out.push({ kind: 'potion', id: s.potion });
  return out;
}

/** Takes the potion a reward, event or boss offered (`replace`: a slot to swap out when the belt is full). */
export function takeOfferedPotion(run: RunState, replace?: number): boolean {
  const s = run.screen;
  if ((s.kind !== 'reward' && s.kind !== 'event' && s.kind !== 'actEnd') || !s.potion || s.potionTaken) return false;
  if (!addPotion(run, s.potion, replace)) return false;
  s.potionTaken = true;
  return true;
}

// ------------------------------------------------------------------ sorting

/** One quiz question (picked by seed) with its 4 answers in a shuffled order. */
export function sortingQuestion(seed: number): Screen {
  const r = rng(hash(seed, 11));
  const q = Math.floor(r() * QUIZ.length);
  const order = Object.keys(QUIZ[q].a).sort(() => r() - 0.5);
  return { kind: 'quiz', q, order };
}

/** The quiz answer sorts you: you join that house, its starter card joins your deck and you get its rune. */
export function sortInto(run: RunState, house: string): void {
  if (run.house || !HOUSES[house]) return;
  run.house = house;
  const starter = CONFIG.house_starters[house];
  if (starter) run.deck.push(starter);
  const rune = houseRune(house);
  if (rune) run.runes[rune.id] = (run.runes[rune.id] ?? 0) + 1;
}

/**
 * Swaps the house card the sorting quiz added for another one you own (bought
 * in the Store), or back to the default. Only before the first step of the map.
 */
export function chooseStarter(run: RunState, id: string): boolean {
  if (!run.house || run.path.length) return false;
  const def = CONFIG.house_starters[run.house];
  const ok = id === def || (HOUSE_CARD_BY_ID[id]?.house === run.house && meta().houseCards.includes(id));
  if (!ok) return false;
  const at = run.deck.findIndex((c) => c === def || HOUSE_CARD_BY_ID[c]?.house === run.house);
  if (at < 0) run.deck.push(id);
  else {
    copiesOf(run)[at] = newCopy(run);
    run.deck[at] = id;
  }
  return true;
}

/** The house card in the deck (default or bought). */
export function starterOf(run: RunState): string | undefined {
  if (!run.house) return undefined;
  const def = CONFIG.house_starters[run.house];
  return run.deck.find((c) => c === def || HOUSE_CARD_BY_ID[c]?.house === run.house);
}

/** What a finished run earns COIN for (see coinFor in meta.ts). */
export function runResult(run: RunState, won: boolean): RunResult {
  // an elite you entered and lost to does not count
  const last = won ? -1 : run.path.length - 1;
  const elites = run.path.filter((id, i) => run.map[id]?.kind === 'elite' && i !== last).length;
  return { floors: floorsClimbed(run), fights: run.fights, elites: (run.elites ?? 0) + elites, recipes: run.discovered?.length ?? 0, won, tier: tierOf(run), act: actOf(run), ...(run.corrupted ? { corrupted: true, corruptedLevel: run.corruptedLevel ?? 1 } : {}), cards: run.deck.filter((id) => canHaveMastery(CARD_BY_ID[masteryId(id)])), ...(run.familiar ? { familiar: run.familiar } : {}), ...(run.daily ? { daily: run.daily } : {}) };
}

/** The run's difficulty (Normal for runs started before tiers existed). */
export function tierOf(run: RunState): Tier {
  return run.tier ?? 'normal';
}

/** After the house card: the difficulty pick comes next (once). */
export function toTierPick(run: RunState): void {
  run.screen = run.tier ? { kind: 'map' } : { kind: 'tier' };
}

/** Sets the run's difficulty (only tiers unlocked for this origin and house) and opens the map. */
export function chooseTier(run: RunState, t: Tier): boolean {
  if (run.tier || run.path.length || !TIERS[t] || !tierUnlocked(t, originOf(run), run.house)) return false;
  run.tier = t;
  run.screen = { kind: 'map' };
  return true;
}

export function currentNode(run: RunState): MapNode | undefined {
  return run.path.length ? run.map[run.path[run.path.length - 1]] : undefined;
}

/** Nodes you can walk to next. */
export function choices(run: RunState): MapNode[] {
  const at = currentNode(run);
  if (!at) return run.map.filter((n) => n.row === 0);
  return at.next.map((id) => run.map[id]);
}

function mod(run: RunState, key: string): number {
  let v = 0;
  for (const id of run.relics) for (const e of RELIC_BY_ID[id]?.effects ?? []) if (e.op === 'mod' && e.key === key) v += e.value ?? 0;
  return v + wandMod(run, key) + titleMod(run.title, key);
}

/** Gravewatch: HP the once-per-run save brings you back with (0 when used or not your origin). */
export function deathSaveOf(run: RunState): number {
  return run.deathSaveUsed ? 0 : ORIGINS[run.origin ?? '']?.death_save ?? 0;
}

/** A rule mod from the run's origin (data/origins.json). */
export function originMod(run: RunState, key: string): number {
  let v = 0;
  for (const e of ORIGINS[run.origin ?? '']?.effects ?? []) if (e.op === 'mod' && e.key === key) v += e.value ?? 0;
  return v;
}

/** Walk to a node and open its screen. */
export function enter(run: RunState, id: number): void {
  if (!choices(run).some((n) => n.id === id)) throw new Error(`node ${id} is not reachable`);
  run.path.push(id);
  const n = run.map[id];
  const r = rng(hash(run.seed, id, 3));
  switch (n.kind) {
    case 'fight':
    case 'elite':
    case 'boss':
      run.screen = { kind: 'fight', node: id };
      break;
    case 'rest':
      run.screen = { kind: 'rest', node: id };
      break;
    case 'shop':
      run.screen = { kind: 'shop', node: id, stock: shopStock(run, r) };
      break;
    case 'gather':
      run.screen = { kind: 'gather', node: id, spot: n.spot ?? 'tree' };
      break;
    case 'familiar':
      run.screen = { kind: 'familiar', node: id, ...familiarOffer(run, rng(hash(run.seed, id, 61))) };
      break;
    case 'event': {
      const pool = actEvents(run);
      const fresh = pool.filter((e) => !run.seenEvents.includes(e.id));
      const ev = (fresh.length ? fresh : pool)[Math.floor(r() * (fresh.length || pool.length))];
      run.seenEvents.push(ev.id);
      run.screen = { kind: 'event', node: id, event: ev.id };
      break;
    }
  }
}

/** Adds XP just given to the run's own count. */
export function noteXp(run: RunState, g: XpGain): void {
  run.xp = { cards: addCounts(run.xp?.cards ?? {}, g.cards), familiars: addCounts(run.xp?.familiars ?? {}, g.familiars) };
}

/** Grand Spells that reach outside the battle: grown cards, gold, max HP, the familiar's form, cards that are used up. */
function keepFromFight(run: RunState, stats: FightStats): void {
  const copies = copiesOf(run);
  for (const [at, n] of Object.entries(stats.grown ?? {})) {
    const c = copies[Number(at)];
    if (c) c.grow = (c.grow ?? 0) + n;
  }
  run.gold = Math.max(0, run.gold + (stats.goldDelta ?? 0));
  run.maxHp += stats.maxHpDelta ?? 0;
  if (stats.familiar) run.familiarStage = stats.familiar.stage;
  else if (stats.familiar === null) {
    delete run.familiar;
    delete run.familiarStage;
  }
  // last, because it shifts the deck
  for (const id of stats.spent ?? []) {
    run.spent = [...new Set([...(run.spent ?? []), id])];
    for (let at = run.deck.indexOf(id); at >= 0; at = run.deck.indexOf(id)) removeCard(run, at);
  }
}

/** Called when a fight ends. */
export function fightOver(run: RunState, win: boolean, hp: number, plays: Record<number, number> = {}, deathSaved = false, stats?: FightStats): void {
  const s = run.screen;
  if (s.kind !== 'fight') return;
  if (deathSaved) run.deathSaveUsed = true;
  // a "next fight" wand skill is spent on this battle
  delete run.wandBuff;
  if (win) recordPlays(run, plays);
  // Mastery XP for every play (won or lost) and familiar XP for a won fight (Khen 2026-12-21)
  noteXp(run, gainFightXp(masteryPlays(run, plays), run.familiar, win, tierOf(run), !!run.corrupted));
  if (win && stats) keepFromFight(run, stats);
  const n = run.map[s.node];
  // milestones: elites and bosses beaten, flawless bosses, best Bond and Grand Spell combo
  const t = tallyOf(run);
  if (stats) {
    run.maxHit = Math.max(run.maxHit ?? 0, stats.maxHit ?? 0);
    t.bond = Math.max(t.bond, stats.maxBond);
    if (win) t.combo = Math.max(t.combo, stats.grands);
  }
  if (win && n.kind === 'elite') t.elites++;
  if (win && n.kind === 'boss') {
    t.bosses++;
    if (stats && stats.hpTaken === 0) t.flawless++;
  }
  if (!win) {
    run.hp = 0;
    run.screen = { kind: 'lost', node: s.node };
    return;
  }
  // Hazel Wand heals a little after each fight
  run.hp = Math.min(run.maxHp, hp + (hp > 0 ? mod(run, 'fight_heal') : 0));
  run.fights++;
  const act = actOf(run);
  if (n.kind === 'boss' && act >= FINAL_ACT) {
    run.screen = { kind: 'won' };
    return;
  }
  const r = rng(hash(run.seed, s.node, 5, act));
  if (n.kind === 'boss') {
    bossSpoils(run, s.node, r);
    return;
  }
  const [lo, hi] = n.kind === 'elite' ? CONFIG.gold.elite : CONFIG.gold.combat;
  const gold = lo + Math.floor(r() * (hi - lo + 1)) + mod(run, 'gold_bonus');
  run.gold += gold;
  // monsters drop materials, not cards (design doc 4.4)
  const rolled = rollMaterials(run, dropsFor(act, n.kind === 'elite' ? 'elite' : 'combat', r) + mod(run, 'battle_mats'), r);
  if (n.kind === 'elite') for (let i = 0; i < DROPS.eliteRare; i++) rolled.push(rollRare(run, r));
  // Apprentice's Chisel (Runewright): an extra material from elites
  if (n.kind === 'elite' && mod(run, 'elite_mats')) rolled.push(...rollMaterials(run, mod(run, 'elite_mats'), r));
  // Daily Challenge: no material drops (Khen 2026-12-18); the rolls still happen so the day's other drops stay the same
  const { mats } = run.daily ? { mats: [] as string[] } : giveMaterials(run, rolled);
  const relic = n.kind === 'elite' ? relicReward(run, r) : undefined;
  // elites sometimes drop a potion (own roll, so the other drops stay as they were)
  const pr = rng(hash(run.seed, s.node, 41, act));
  const potion = n.kind === 'elite' && pr() * 100 < POTION_DROP.elite ? rollPotion(pr) : undefined;
  run.screen = { kind: 'reward', node: s.node, gold, mats, relic, ...(potion ? { potion } : {}) };
}

export function backToMap(run: RunState): void {
  run.screen = { kind: 'map' };
}

// ------------------------------------------------------------------ end of a year

/** Year boss beaten: gold, materials plus 2 rare, and 3 relics to pick from (design doc 4.4 and 7). */
function bossSpoils(run: RunState, node: number, r: () => number): void {
  const act = actOf(run);
  const [lo, hi] = CONFIG.gold.boss;
  const gold = lo + Math.floor(r() * (hi - lo + 1)) + mod(run, 'gold_bonus');
  run.gold += gold;
  const rolled = rollMaterials(run, dropsFor(act, 'boss', r) + mod(run, 'battle_mats'), r);
  // rare floor: reaching the Year 2 boss with no rare material gives 1 extra
  const rares = act === 2 && !Object.keys(run.mats).some((m) => isRare(m)) ? 3 : 2;
  for (let i = 0; i < rares; i++) rolled.push(rollRare(run, r));
  const { mats } = run.daily ? { mats: [] as string[] } : giveMaterials(run, rolled);
  const relics: string[] = [];
  for (let i = 0; i < 3; i++) {
    const left = SUPPORTED_RELICS.filter((id) => !run.relics.includes(id) && !relics.includes(id) && RELIC_BY_ID[id]);
    if (!left.length) break;
    relics.push(left[Math.floor(r() * left.length)]);
  }
  const pr = rng(hash(run.seed, node, 43, act));
  const potion = pr() * 100 < POTION_DROP.boss ? rollPotion(pr) : undefined;
  run.screen = { kind: 'actEnd', node, gold, mats, relics, ...(potion ? { potion } : {}) };
}

function isRare(mat: string): boolean {
  return mat === MOONSILVER || Object.values(RARE_MAIN).includes(mat);
}

/** Bonus picks you can still take (each at most CONFIG.boss_bonus_max times). */
export function bonusChoices(run: RunState): BonusId[] {
  const max = (CONFIG as { boss_bonus_max?: number }).boss_bonus_max ?? 2;
  return (Object.keys(BONUSES) as BonusId[]).filter((id) => (run.bonus?.[id] ?? 0) < max);
}

export function pickBonus(run: RunState, id: BonusId): boolean {
  const s = run.screen;
  if (s.kind !== 'actEnd' || s.bonus || !bonusChoices(run).includes(id)) return false;
  s.bonus = id;
  run.bonus = { ...(run.bonus ?? {}), [id]: (run.bonus?.[id] ?? 0) + 1 };
  return true;
}

export function pickBossRelic(run: RunState, id: string): boolean {
  const s = run.screen;
  if (s.kind !== 'actEnd' || s.relic || !s.relics.includes(id)) return false;
  s.relic = id;
  takeRelic(run, id);
  return true;
}

/** On to the next year: full heal, a fresh map, back to the map screen. */
export function nextAct(run: RunState): void {
  const s = run.screen;
  if (s.kind !== 'actEnd') return;
  const act = actOf(run) + 1;
  run.done = floorsClimbed(run);
  run.elites = (run.elites ?? 0) + run.path.filter((id) => run.map[id]?.kind === 'elite').length;
  run.act = act;
  // your familiar evolves one stage at the Year change, if that stage is unlocked in the Bestiary
  if (run.familiar) {
    const was = run.familiarStage ?? 0;
    run.familiarStage = evolveAtYear(was, familiarUnlocked(run.familiar));
    if (run.familiarStage > was) run.familiarEvolved = run.familiarStage;
  }
  run.map = generateMap(run.seed, act, !!run.daily);
  run.path = [];
  run.hp = run.maxHp;
  run.screen = { kind: 'map' };
}

// ------------------------------------------------------------------ relics

function relicReward(run: RunState, r: () => number): string | undefined {
  const left = SUPPORTED_RELICS.filter((id) => !run.relics.includes(id) && RELIC_BY_ID[id]);
  return left.length ? left[Math.floor(r() * left.length)] : undefined;
}

export function takeRelic(run: RunState, id: string): void {
  if (run.relics.includes(id)) return;
  run.relics.push(id);
  for (const e of RELIC_BY_ID[id]?.effects ?? []) {
    if (e.op === 'max_hp') {
      run.maxHp += Number(e.amount);
      run.hp += Number(e.amount);
    }
  }
  const s = run.screen;
  if (s.kind === 'reward') s.relicTaken = true;
}

export function removeCard(run: RunState, index: number): void {
  copiesOf(run).splice(index, 1);
  run.deck.splice(index, 1);
}

// ------------------------------------------------------------------ rest

export function restHealAmount(run: RunState): number {
  // Emberkin: rest sites heal less
  const pct = Math.max(0, CONFIG.rest_heal_pct + originMod(run, 'rest_heal_pct'));
  return Math.ceil((run.maxHp * pct) / 100) + mod(run, 'rest_heal');
}

/** Rune kinds you hold (each counts once). */
export function heldRuneKinds(run: RunState): string[] {
  return Object.keys(run.runes).filter((r) => (run.runes[r] ?? 0) > 0);
}

export function canCraftRelic(run: RunState): boolean {
  const s = run.screen;
  return s.kind === 'rest' && !s.healed && !s.offers && heldRuneKinds(run).length >= RELIC_RUNES;
}

/**
 * The 3 relics offered for 6 runes: relics linked to your runes, a relic
 * linked to 2 of them twice as likely. Common and uncommon only (a rare rune
 * would allow rare); your house relic can come up too.
 */
export function relicOffers(run: RunState, runes: string[], r: () => number): string[] {
  const owned = new Set(run.relics);
  const house = houseRune(run.house)?.id;
  const pool = SUPPORTED_RELICS.map((id) => RELIC_BY_ID[id]).filter(
    (d) => d && !owned.has(d.id) && (d.rarity === 'common' || d.rarity === 'uncommon' || (d.rarity === 'house' && d.runes?.includes(house ?? ''))),
  );
  const weighted = pool.map((d): [string, number] => [d.id, (d.runes ?? []).filter((x) => runes.includes(x)).length]);
  const out: string[] = [];
  const n = 3 + mod(run, 'relic_choices');
  for (const need of [true, false]) {
    while (out.length < n) {
      const left = weighted.filter(([id, w]) => !out.includes(id) && (need ? w > 0 : true));
      if (!left.length) break;
      out.push(pickWeighted(left.map(([id, w]): [string, number] => [id, need ? w : 1]), r));
    }
  }
  return out;
}

/** Rest site, second choice: spend 6 different runes for 1 of 3 linked relics. */
export function craftRelic(run: RunState, runes: string[]): string[] | null {
  const s = run.screen;
  const kinds = new Set(runes);
  if (s.kind !== 'rest' || !canCraftRelic(run) || runes.length !== RELIC_RUNES || kinds.size !== RELIC_RUNES) return null;
  if (runes.some((x) => (run.runes[x] ?? 0) < 1)) return null;
  for (const x of runes) {
    run.runes[x] -= 1;
    if (run.runes[x] <= 0) delete run.runes[x];
  }
  s.offers = relicOffers(run, runes, rng(hash(run.seed, s.node, 17)));
  return s.offers;
}

export function pickCraftedRelic(run: RunState, id: string): boolean {
  const s = run.screen;
  if (s.kind !== 'rest' || !s.offers?.includes(id) || s.crafted) return false;
  s.crafted = id;
  takeRelic(run, id);
  return true;
}

export function rest(run: RunState): number {
  const s0 = run.screen;
  if (s0.kind === 'rest' && s0.offers) return 0;
  const before = run.hp;
  run.hp = Math.min(run.maxHp, run.hp + restHealAmount(run));
  const s = run.screen;
  if (s.kind === 'rest') s.healed = true;
  return run.hp - before;
}

// ------------------------------------------------------------------ familiars

/** Familiars at the Year 1 familiar event, and in each shop (Khen 2026-12-08). */
export const FAMILIAR_EVENT_PICKS = 5;
export const SHOP_FAMILIARS = 2;
/** Max HP a familiar costs when that is one of the two ways to pay. */
export const FAMILIAR_HP_COST = 3;

/** Shop price of a familiar (config prices.familiar, 100 gold; shop discounts don't apply). */
export function familiarPrice(): number {
  return (CONFIG.prices as { familiar?: number }).familiar ?? 100;
}

/** `n` different familiars, never the one you already have. */
export function rollFamiliars(run: RunState, n: number, r: () => number): string[] {
  const pool = FAMILIARS.map((f) => f.id).filter((id) => id !== run.familiar);
  const out: string[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  return out;
}

/** Base runes you hold, one entry per rune (2 Fire = ['fire', 'fire']). */
function heldBaseRunes(run: RunState): string[] {
  return BASE_RUNES.flatMap((b) => Array<string>(Math.max(0, run.runes[b.id] ?? 0)).fill(b.id));
}

/** Grand Spells in your deck (one entry per kind). */
function grandsIn(run: RunState): string[] {
  return [...new Set(run.deck.filter((id) => !!cardDef(id)?.grand))];
}

/** Can you pay this cost right now? */
export function canPay(run: RunState, c: FamiliarCost): boolean {
  switch (c.kind) {
    case 'max_hp':
      return run.maxHp > c.amount;
    case 'runes': {
      const need: Record<string, number> = {};
      for (const x of c.runes) need[x] = (need[x] ?? 0) + 1;
      return Object.entries(need).every(([x, k]) => (run.runes[x] ?? 0) >= k);
    }
    case 'house_rune':
      return (run.runes[c.rune] ?? 0) >= 1;
    case 'grand':
      return run.deck.includes(c.card);
  }
}

/**
 * The familiar event's offer: 5 random familiars and 2 of the 4 ways to pay,
 * picked at random. Ways you can pay come first; only when fewer than 2 fit
 * does one you can't pay show up (greyed out).
 */
export function familiarOffer(run: RunState, r: () => number): { offers: string[]; costs: FamiliarCost[] } {
  const offers = rollFamiliars(run, FAMILIAR_EVENT_PICKS, r);
  const held = heldBaseRunes(run).sort(() => r() - 0.5);
  const anyBase = (): string => BASE_RUNES[Math.floor(r() * BASE_RUNES.length)].id;
  const grands = grandsIn(run);
  const home = houseRune(run.house)?.id ?? 'courage';
  const all: FamiliarCost[] = [
    { kind: 'max_hp', amount: FAMILIAR_HP_COST },
    { kind: 'runes', runes: held.length >= 2 ? [held[0], held[1]].sort() : [anyBase(), anyBase()].sort() },
    { kind: 'house_rune', rune: home },
    { kind: 'grand', card: grands.length ? grands[Math.floor(r() * grands.length)] : '' },
  ].sort(() => r() - 0.5) as FamiliarCost[];
  const usable = all.filter((c) => (c.kind !== 'grand' || c.card) && canPay(run, c));
  const rest = all.filter((c) => !usable.includes(c) && (c.kind !== 'grand' || c.card));
  return { offers, costs: [...usable, ...rest].slice(0, 2) };
}

/** Pays a familiar cost (checked first). */
function pay(run: RunState, c: FamiliarCost): boolean {
  if (!canPay(run, c)) return false;
  const take = (x: string): void => {
    run.runes[x] -= 1;
    if (run.runes[x] <= 0) delete run.runes[x];
  };
  switch (c.kind) {
    case 'max_hp':
      run.maxHp -= c.amount;
      run.hp = Math.min(run.hp, run.maxHp);
      break;
    case 'runes':
      c.runes.forEach(take);
      break;
    case 'house_rune':
      take(c.rune);
      break;
    case 'grand':
      // the copy with the least progress goes
      removeCard(run, weakestCopy(run, c.card));
      break;
  }
  return true;
}

/** Your familiar is now this one (the old one, if any, leaves). */
export function setFamiliar(run: RunState, id: string): void {
  if (!FAMILIAR_BY_ID[id]) return;
  run.familiar = id;
  // a new familiar always starts Base, wherever it came from (Khen 2026-12-15)
  run.familiarStage = 0;
  delete run.familiarEvolved;
  noteFamiliar(id);
}

/** Familiar event: take one of the offered familiars, paying with cost `costIndex`. */
export function takeFamiliar(run: RunState, id: string, costIndex: number): boolean {
  const s = run.screen;
  if (s.kind !== 'familiar' || s.took || !s.offers.includes(id)) return false;
  const c = s.costs[costIndex];
  if (!c || !pay(run, c)) return false;
  s.took = id;
  s.paid = costIndex;
  setFamiliar(run, id);
  return true;
}

// ------------------------------------------------------------------ shop

/**
 * 4 season materials (~15 gold), House Thread (20), Hourglass Sand and Starless
 * Shard (30 each), Moonsilver (45), sometimes a ready-made base rune (45), the
 * 3 other houses' runes (90 each, Khen 2026-12-07) and potions.
 */
function shopStock(run: RunState, r: () => number): ShopItem[] {
  const P = CONFIG.prices;
  const off = 1 - mod(run, 'shop_discount') / 100;
  const jitter = (base: number): number => Math.round(base * (0.9 + r() * 0.2) * off);
  const items: ShopItem[] = [];
  // 4 different materials from this season's pool (plentiful ones show up more)
  let pool = materialPool(run);
  for (let i = 0; i < 4 && pool.length; i++) {
    const id = pickWeighted(pool, r);
    pool = pool.filter(([m]) => m !== id);
    items.push({ kind: 'mat', id, price: jitter(P.material) });
  }
  const runes = [...BASE_RUNES].sort(() => r() - 0.5);
  if (run.house) items.push({ kind: 'mat', id: THREAD, price: Math.round(P.thread * off) });
  // everything a Time or Void rune takes, always (Khen 2026-12-22)
  for (const id of Object.values(RARE_MAIN)) items.push({ kind: 'mat', id, price: Math.round(P.rare_material * off) });
  items.push({ kind: 'mat', id: MOONSILVER, price: Math.round(P.moonsilver * off) });
  if (r() < 0.5) items.push({ kind: 'rune', id: runes[4].id, price: Math.round(P.rune * off) });
  // the other 3 houses' runes, always, in a random order (their own roll, so the rest stays as it was)
  if (run.house) {
    const hr = rng(hash(run.seed, run.path[run.path.length - 1] ?? 0, 53));
    const others = RUNES.filter((x) => x.group === 'house' && x.house !== run.house).sort(() => hr() - 0.5);
    for (const o of others.slice(0, 3)) items.push({ kind: 'rune', id: o.id, price: Math.round(P.house_rune * off) });
  }
  // potions: their own roll, so the rest of the stock stays as it was
  const pr = rng(hash(run.seed, run.path[run.path.length - 1] ?? 0, 47));
  const seen: string[] = [];
  for (let i = 0; i < SHOP_POTIONS; i++) {
    let id = rollPotion(pr);
    for (let k = 0; k < 4 && seen.includes(id); k++) id = rollPotion(pr);
    seen.push(id);
    items.push({ kind: 'potion', id, price: Math.round(potionPrice(id) * off) });
  }
  // 2 familiars at 100 gold (their own roll too)
  const fr = rng(hash(run.seed, run.path[run.path.length - 1] ?? 0, 59));
  // shown first so they are seen without scrolling
  items.unshift(...rollFamiliars(run, SHOP_FAMILIARS, fr).map((id): ShopItem => ({ kind: 'familiar', id, price: familiarPrice() })));
  return items;
}

/** Removing a card costs 40 gold, +10 for every card removed in a shop this run (no limit per visit). */
export function removePrice(run: RunState): number {
  return Math.round((CONFIG.prices.remove + CONFIG.prices.remove_step * run.removes) * (1 - mod(run, 'shop_discount') / 100));
}

/** Buys a shop item. A potion with a full belt needs `replace`: the slot to swap out. */
export function buy(run: RunState, i: number, replace?: number): boolean {
  const s = run.screen;
  if (s.kind !== 'shop') return false;
  const item = s.stock[i];
  if (!item || item.sold || run.gold < item.price) return false;
  if (item.kind === 'potion' && !addPotion(run, item.id, beltFull(run) ? replace : undefined)) return false;
  run.gold -= item.price;
  item.sold = true;
  if (item.kind === 'potion') {
    /* already on the belt */
  } else if (item.kind === 'familiar') {
    // one familiar at a time: the new one replaces the old
    setFamiliar(run, item.id);
  } else if (item.kind === 'mat') addMaterials(run, [item.id]);
  else run.runes[item.id] = (run.runes[item.id] ?? 0) + 1;
  return true;
}

export function buyRemove(run: RunState, index: number): boolean {
  const s = run.screen;
  const price = removePrice(run);
  if (s.kind !== 'shop' || run.gold < price || run.deck.length <= 1) return false;
  run.gold -= price;
  run.removes++;
  removeCard(run, index);
  return true;
}

// ------------------------------------------------------------------ gathering

/**
 * Ends the 5-second gathering minigame. `fill` is how full the bar got (0..1).
 * Gives 2-4 materials of the spot's 2 runes (season-weighted). The last opening
 * step also makes sure you can craft a base rune (opening guarantee).
 */
export function finishGather(run: RunState, fill: number): string[] {
  const s = run.screen;
  if (s.kind !== 'gather' || s.done) return s.kind === 'gather' ? s.done?.mats ?? [] : [];
  const spot = SPOTS[s.spot];
  const r = rng(hash(run.seed, s.node, 13));
  const f = Math.max(0, Math.min(1, fill));
  // Muggle origin: +1 at every gathering spot in Year 1
  const year = actOf(run);
  const bonus = mod(run, 'gather_bonus') + (year === 1 ? originMod(run, 'gather_bonus_year1') : 0);
  const rolled = rollMaterials(run, gatherYield(f, year) + bonus, r, spot.runes);
  const g = giveMaterials(run, rolled, run.map[s.node]?.row === OPENING_ROWS - 1);
  s.done = { fill: f, mats: g.mats, toppedUp: g.toppedUp };
  // a full bar is a perfect gather (milestones)
  if (f >= 1) tallyOf(run).perfect++;
  return g.mats;
}

export { GATHER };

// ------------------------------------------------------------------ events

/**
 * Events for this year: neutral and lesson events, your own house's events,
 * your origin's events and (Years 2 and 3) forbidden magic.
 */
export function actEvents(run?: RunState): EventDef[] {
  const act = run ? actOf(run) : 1;
  const origin = run ? originOf(run) : undefined;
  return EVENTS.filter((e) => {
    if (!e.acts.includes(act)) return false;
    if (e.pool === 'neutral' || e.pool === 'lesson' || e.pool === 'forbidden') return true;
    if (e.pool.startsWith('house:')) return !!run?.house && e.pool === `house:${run.house}`;
    if (e.pool.startsWith('origin:')) return !!origin && e.pool === `origin:${origin}`;
    return false;
  });
}

/** The run's origin: set by the new-run setup, else read from the portrait (muggle_2 -> muggle). */
export function originOf(run: RunState): string | undefined {
  const o = (run as RunState & { origin?: string }).origin;
  if (o) return o;
  const f = run.face ?? '';
  return f.startsWith('muggle') ? 'muggle' : f.startsWith('pure_blood') ? 'pure_blood' : undefined;
}

export function eventById(id: string): EventDef {
  return EVENTS.find((e) => e.id === id)!;
}

/** Choices shown for an event: ones for another house or origin are hidden; unsupported ones show as coming soon. */
export function visibleChoices(ev: EventDef, run?: RunState): { choice: EventChoice; index: number; ready: boolean }[] {
  const meets = (req: Record<string, string> | undefined): boolean =>
    !req || (!!run && (!req.house || req.house === run.house) && (!req.origin || req.origin === originOf(run)));
  return ev.choices
    .map((choice, index) => ({ choice, index, ready: choice.ops.every((o) => EVENT_OPS.has(o.op)) }))
    .filter((c) => meets(c.choice.requires));
}

/** Applies an event choice. Returns a follow-up pick if the choice needs one. */
export function chooseEvent(run: RunState, index: number): Pick | undefined {
  const s = run.screen;
  if (s.kind !== 'event' || s.chosen !== undefined) return undefined;
  const ev = eventById(s.event);
  s.chosen = index;
  return applyOutcome(run, ev.choices[index].ops);
}

/** How well a spell fits an event: very useful, useful or no effect (design doc 8). */
export function spellFit(ev: EventDef, spellId: string): SpellFit {
  const sp = ev.spells;
  if (!sp) return 'none';
  const o = sp.overrides?.[spellId];
  if (o) return o;
  const traits = spellTraits(cardDef(spellId));
  if (traits.includes(sp.very)) return 'very';
  if (traits.some((t) => sp.useful.includes(t))) return 'useful';
  return 'none';
}

/** Your crafted spells (one entry per kind) sorted into the event's three rows. */
export function eventSpells(run: RunState, ev: EventDef): { very: string[]; useful: string[]; none: string[] } {
  const out = { very: [] as string[], useful: [] as string[], none: [] as string[] };
  const ids = [...new Set(run.deck.filter((id) => !!cardDef(id)?.runes))];
  for (const id of ids) out[spellFit(ev, id)].push(id);
  return out;
}

/**
 * Casts a spell in an event. A very useful spell gets the best outcome and a
 * useful one the good outcome; a spell with no effect can't be cast. The spell
 * is not used up, and it counts 1 use toward its evolution. One spell per event.
 */
export function castInEvent(run: RunState, spellId: string): Pick | undefined {
  const s = run.screen;
  if (s.kind !== 'event' || s.chosen !== undefined || !run.deck.includes(spellId)) return undefined;
  const ev = eventById(s.event);
  const fit = spellFit(ev, spellId);
  if (fit === 'none' || !ev.spells) return undefined;
  s.chosen = -1;
  s.cast = { spell: spellId, fit };
  addUse(run, castCopy(run, spellId));
  if (canHaveMastery(CARD_BY_ID[masteryId(spellId)])) noteXp(run, gainFightXp({ [masteryId(spellId)]: 1 }, undefined, false, tierOf(run), !!run.corrupted));
  // Glass Wand: a useful spell gets the best outcome too
  const best = fit === 'very' || mod(run, 'glass') > 0;
  return applyOutcome(run, (best ? ev.spells.best : ev.spells.good).ops);
}

// ------------------------------------------------------------------ card copies (copies.ts)

export { copiesOf, newCopy };

/** Adds uses to one copy (by deck index). */
export function addUse(run: RunState, at: number, n = 1): void {
  const c = copiesOf(run)[at];
  if (c && run.deck[at]) c.uses = (c.uses ?? 0) + n;
}

/** Uses of the copy at a deck index. */
export function usesAt(run: RunState, at: number): number {
  return copiesOf(run)[at]?.uses ?? 0;
}

/** Evolution of the copy at a deck index. */
export function evoAt(run: RunState, at: number): Evo | undefined {
  return copiesOf(run)[at]?.evo;
}

const progress = (run: RunState, i: number): number => (evoAt(run, i)?.stage ?? 1) * 10000 + usesAt(run, i);

/** Deck indexes of every copy of a card. */
function indexesOf(run: RunState, id: string): number[] {
  return run.deck.flatMap((d, i) => (d === id ? [i] : []));
}

/** The copy an event cast counts for: the one furthest along that can still evolve. */
function castCopy(run: RunState, id: string): number {
  const at = indexesOf(run, id);
  const open = at.filter((i) => (evoAt(run, i)?.stage ?? 1) < 4);
  return (open.length ? open : at).reduce((a, b) => (progress(run, b) > progress(run, a) ? b : a), at[0]);
}

/** The copy with the least progress (the one to give up when a card is spent). */
function weakestCopy(run: RunState, id: string): number {
  const at = indexesOf(run, id);
  return at.reduce((a, b) => (progress(run, b) < progress(run, a) ? b : a), at[0]);
}

// ------------------------------------------------------------------ evolution (design doc 6)

/** The deck id of one copy at an evolution tag, with its own leading rune ("sp_steam_burst@3a~water"), by deck index. */
export function taggedAt(run: RunState, at: number, tag: string): string {
  const c = copiesOf(run)[at];
  return `${joinId(run.deck[at], tag, c?.grow ?? 0)}${c?.lead ? `~${c.lead}` : ''}`;
}

/** The deck id of one copy as it is now ("sp_inferno@3a"), by deck index. */
export function evolvedAt(run: RunState, at: number): string {
  return taggedAt(run, at, evoTag(evoAt(run, at)));
}

/** Your deck as it plays in battle, each copy with its own evolution. */
export function battleDeck(run: RunState): string[] {
  return run.deck.map((_, i) => evolvedAt(run, i));
}

/** Uses each stage needs. With a run, the Cherry Wand cuts them by 20%. */
export function evoSteps(id: string, run?: RunState): number[] | null {
  const d = cardDef(id);
  const steps = d ? stepsFor(d, ALL_HOUSE_STARTERS) : null;
  const cut = run ? mod(run, 'evo_discount') : 0;
  return steps && cut ? steps.map((n) => Math.max(1, Math.ceil((n * (100 - cut)) / 100))) : steps;
}

/** Gold to evolve a card to a stage (config evolve_cost: Lv2 50, Lv3 75, Lv4 100). */
export function evolveCost(stage: number): number {
  return CONFIG.evolve_cost?.[String(stage)] ?? 0;
}

/**
 * Runes a Grand Spell also needs to evolve to a stage (config
 * evolve_grand_runes: Lv2 1, Lv3 2, Lv4 3). Other cards need none.
 */
export function evolveRuneCost(id: string, stage: number): number {
  return cardDef(id)?.grand ? (CONFIG.evolve_grand_runes?.[String(stage)] ?? 0) : 0;
}

export interface ReadyEvo {
  /** Deck index of the copy. */
  at: number;
  /** Its copy number (stays the same when the deck shifts). */
  copy: number;
  id: string;
  /** The stage it can move up to. */
  stage: 2 | 3 | 4;
  /** Gold. */
  cost: number;
  /** Runes to spend (Grand Spells only), any of `runeIds`. */
  runes: number;
  /** The runes that count: the ones in the Grand Spell's recipe. */
  runeIds: string[];
}

/** How many of the runes that count you hold. */
export function evoRunesOwned(run: RunState, r: ReadyEvo): number {
  return r.runeIds.reduce((n, x) => n + (run.runes[x] ?? 0), 0);
}

/** Enough gold, and enough matching runes for a Grand Spell. */
export function canPayEvo(run: RunState, r: ReadyEvo): boolean {
  return run.gold >= r.cost && evoRunesOwned(run, r) >= r.runes;
}

/**
 * Copies whose uses reached their next stage. Uses earn the right to evolve;
 * gold pays for it (evolve()). One stage at a time: a copy that is two stages
 * behind shows the next one only, and the one after once that is paid.
 */
export function readyEvolutions(run: RunState): ReadyEvo[] {
  const out: ReadyEvo[] = [];
  const copies = copiesOf(run);
  run.deck.forEach((id, at) => {
    const steps = evoSteps(id, run);
    if (!steps) return;
    const cur = copies[at].evo?.stage ?? 1;
    if (cur >= 4 || (copies[at].uses ?? 0) < steps[cur - 1]) return;
    const stage = (cur + 1) as ReadyEvo['stage'];
    const runes = evolveRuneCost(id, stage);
    const runeIds = runes ? [...new Set(cardDef(id)?.runes ?? [])] : [];
    out.push({ at, copy: copies[at].n, id, stage, cost: evolveCost(stage), runes, runeIds });
  });
  return out;
}

/** The ready evolution of the copy at a deck index, if any. */
export function readyEvo(run: RunState, at: number): ReadyEvo | undefined {
  return readyEvolutions(run).find((r) => r.at === at);
}

/** How many copies of a card the deck holds. */
export function copyCount(run: RunState, id: string): number {
  return run.deck.filter((d) => d === id).length;
}

/**
 * Pays gold (and runes, for a Grand Spell) and moves one ready copy (by deck
 * index) up one stage. Stage 3 needs the Power (a) or Flow (b) choice. False
 * (and nothing changes) if the copy isn't ready or you can't pay.
 */
export function evolve(run: RunState, at: number, branch?: Branch): boolean {
  const r = readyEvo(run, at);
  if (!r || !canPayEvo(run, r)) return false;
  const copy = copiesOf(run)[at];
  const b = r.stage === 3 ? branch : copy.evo?.branch;
  if (r.stage === 3 && !b) return false;
  run.gold -= r.cost;
  // runes: take from whichever matching rune you hold most of
  for (let i = 0; i < r.runes; i++) {
    const x = [...r.runeIds].sort((p, q) => (run.runes[q] ?? 0) - (run.runes[p] ?? 0))[0];
    run.runes[x] = (run.runes[x] ?? 0) - 1;
    if (run.runes[x] <= 0) delete run.runes[x];
  }
  copy.evo = { stage: r.stage, ...(b ? { branch: b } : {}) };
  tallyOf(run).evos += 1;
  return true;
}

/** Key for "this copy was offered this stage" in run.evoSeen. */
const seenKey = (r: ReadyEvo): string => `${r.id}#${r.copy}@${r.stage}`;

/**
 * Evolutions worth popping up after a fight or event: ones not offered yet,
 * and ones you couldn't afford before but can now. Anything you skip stays
 * ready, and the deck view lets you evolve it any time.
 */
export function evolutionsToOffer(run: RunState): ReadyEvo[] {
  return readyEvolutions(run).filter((r) => {
    const seen = run.evoSeen?.[seenKey(r)];
    return seen === undefined || (seen === false && canPayEvo(run, r));
  });
}

/** Notes that an evolution was offered (and whether you could afford it then). */
export function markEvoOffered(run: RunState, r: ReadyEvo): void {
  run.evoSeen = { ...(run.evoSeen ?? {}), [seenKey(r)]: canPayEvo(run, r) };
}

/** Counts a fight's plays toward evolution, by deck index (each copy counts its own). */
/** A fight's plays (by deck index) as play counts by Mastery id, only cards that can have Mastery. */
export function masteryPlays(run: RunState, plays: Record<number, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [at, n] of Object.entries(plays)) {
    const id = run.deck[Number(at)];
    if (!id || !(n > 0) || !canHaveMastery(CARD_BY_ID[masteryId(id)])) continue;
    const k = masteryId(id);
    out[k] = (out[k] ?? 0) + n;
  }
  return out;
}

export function recordPlays(run: RunState, plays: Record<number, number>): void {
  for (const [at, n] of Object.entries(plays)) addUse(run, Number(at), n);
}

function applyOutcome(run: RunState, ops: EventChoice['ops']): Pick | undefined {
  const s = run.screen;
  if (s.kind !== 'event') return undefined;
  const r = rng(hash(run.seed, s.node, 9));
  let pick: Pick | undefined;
  const gained: string[] = [];
  for (const o of ops) {
    const n = Number(o.amount ?? 0);
    switch (o.op) {
      case 'heal':
        run.hp = Math.min(run.maxHp, run.hp + n);
        break;
      case 'lose_hp':
        run.hp = Math.max(1, run.hp - n);
        break;
      case 'gold':
        run.gold = Math.max(0, run.gold + n);
        break;
      case 'max_hp':
        run.maxHp = Math.max(1, run.maxHp + n);
        run.hp = Math.min(run.maxHp, Math.max(1, run.hp + Math.max(0, n)));
        break;
      case 'card':
      case 'add_card':
        run.deck.push(o.id!);
        break;
      case 'materials':
        // later years give a little more (design doc 4.4: 1-3, 2-3, 2-4)
        gained.push(...rollMaterials(run, (n || 1) + (actOf(run) >= 2 ? 1 : 0), r));
        break;
      case 'thread':
        for (let i = 0; i < (n || 1); i++) gained.push(THREAD);
        break;
      case 'clue': {
        const c = giveClue(run, (o.level as ClueLevel) ?? 'hint', r);
        if (c) s.clue = c;
        // every Grand Spell already known: a House Thread instead
        else gained.push(THREAD);
        break;
      }
      case 'relic': {
        const id = relicReward(run, r);
        if (id) {
          takeRelic(run, id);
          s.relic = id;
        } else gained.push(THREAD);
        break;
      }
      case 'moonsilver':
        for (let i = 0; i < (n || 1); i++) gained.push(MOONSILVER);
        break;
      case 'potion': {
        // a random potion (or the one named); a full belt asks what to swap on the event screen
        const id = o.id && POTION_BY_ID[o.id] ? o.id : rollPotion(rng(hash(run.seed, s.node, 49)));
        s.potion = id;
        s.potionTaken = addPotion(run, id);
        break;
      }
      case 'rune': {
        // a finished base rune, leaning to this season's plentiful ones;
        // The Borrowed Crest gives another house's rune instead
        const pool = BASE_RUNES.map((b): [string, number] => [b.id, run.season?.plenty.includes(b.id) ? 2 : 1]);
        const others = Object.keys(HOUSES).filter((h) => h !== run.house).map((h) => houseRune(h)?.id).filter((x): x is string => !!x);
        const id = (o as { other_house?: boolean }).other_house && others.length ? others[Math.floor(r() * others.length)] : o.id ?? pickWeighted(pool, r);
        run.runes[id] = (run.runes[id] ?? 0) + 1;
        s.rune = id;
        break;
      }
      case 'remove_choose':
        if (run.deck.length > 1) pick = { what: 'remove' };
        break;
    }
  }
  if (gained.length || run.map[s.node]?.row === OPENING_ROWS - 1) {
    const g = giveMaterials(run, gained, run.map[s.node]?.row === OPENING_ROWS - 1);
    if (g.mats.length) s.gained = g.mats;
    s.toppedUp = g.toppedUp;
  }
  s.pick = pick;
  return pick;
}

// ------------------------------------------------------------------ save

const KEY = 'peak-magic-run-v2';

/** Writes only the play time into the saved run (for when the app is hidden mid-screen). */
export function saveTime(time: number): void {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const run = JSON.parse(raw) as RunState;
    run.time = Math.max(run.time ?? 0, time);
    localStorage.setItem(KEY, JSON.stringify(run));
  } catch {
    /* nothing saved */
  }
}

export function save(run: RunState | null): void {
  try {
    if (run) localStorage.setItem(KEY, JSON.stringify(run));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: the run just isn't kept */
  }
}

export function load(): RunState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const run = JSON.parse(raw) as RunState;
    if (run.v !== 2 || !Array.isArray(run.map) || !Array.isArray(run.deck)) return null;
    if (run.screen.kind === 'won' || run.screen.kind === 'lost') return null;
    // older saves: give each copy the level and uses its card had
    const copies = copiesOf(run);
    // drop cards that no longer exist in the data
    run.copies = copies.filter((_, i) => !!cardDef(run.deck[i]));
    run.deck = run.deck.filter((id) => !!cardDef(id));
    return run;
  } catch {
    return null;
  }
}

export function enemyName(id: string | undefined): string {
  return (id && ENEMIES[id]?.name) || '';
}
