// Meta progression between runs (design doc 10): COIN earned at the end of
// each run buys wands in the upgrade shop on the title screen. You carry one
// wand into a run. Willow is free; the Store's Wands page opens with an Easy win.
// Pure logic plus localStorage, no drawing.

import wandsJson from '../../data/wands.json';
import houseCardsJson from '../../data/house_cards.json';
import grandJson from '../../data/grand_spells.json';
import originsJson from '../../data/origins.json';
import originCardsJson from '../../data/origin_cards.json';
import type { CardDef, FamiliarStage, Op } from './types';
import { CORRUPTED, PORTAL, corruptedMult, portalDamage } from './portalMath';
import { MASTERY, masteryCost, masteryId, masteryXpNeed, masteryXpPerUse, masteryXpPerWin } from './mastery';
import { FAMILIAR_EVO, FAMILIAR_MAX_STAGE, familiarEvoCost, familiarXpNeed, familiarXpPerFight, familiarXpPerWin } from './familiarEvo';
import { NO_DAILY, afterDaily, dailyCoinMult, type DailyState } from './daily';
import { afterDuel, buyBoost, buyCard, cleanRival, removeCard, freshRival, liveRival, upgradeCard, rivalDay, type BoostId, type RivalState } from './rival';

/** Difficulty tiers, easiest first. Normal is the base game. */
export type Tier = 'easy' | 'normal' | 'hard' | 'nightmare';
export const TIER_ORDER: Tier[] = ['easy', 'normal', 'hard', 'nightmare'];

export interface TierDef {
  id: Tier;
  name: string;
  /** Multipliers on every enemy's base HP and attack damage (elites and bosses too). */
  hp: number;
  dmg: number;
  /** COIN multiplier for the run (a full Normal win pays about 200). */
  coin: number;
  blurb: string;
}

/**
 * Difficulty (Khen, 2026-12-01): Easy is open from the start; winning a tier
 * opens the next one. Normal is the game as balanced, the others scale every
 * enemy's HP and damage, so new acts and enemies are covered automatically.
 */
export const TIERS: Record<Tier, TierDef> = {
  easy: { id: 'easy', name: 'Easy', hp: 0.8, dmg: 0.75, coin: 0.6, blurb: 'Gentler foes for learning the ropes.' },
  normal: { id: 'normal', name: 'Normal', hp: 1, dmg: 1, coin: 1, blurb: 'The school year as it was meant to be.' },
  hard: { id: 'hard', name: 'Hard', hp: 1.5, dmg: 1.5, coin: 1.5, blurb: 'Tougher foes that hit harder.' },
  nightmare: { id: 'nightmare', name: 'Nightmare', hp: 2, dmg: 2, coin: 2, blurb: 'Only the boldest wizards survive.' },
};

/** Enemy HP on a tier (never below 1). `k`: an extra multiplier on top (Corrupted mode). */
export function tierHp(base: number, tier: Tier = 'normal', k = 1): number {
  return Math.max(1, Math.round(base * TIERS[tier].hp * k));
}
/** Enemy Armor on a tier (starting Armor and Armor gains scale like HP). */
export function tierArmor(base: number, tier: Tier = 'normal', k = 1): number {
  return base <= 0 ? base : Math.max(1, Math.round(base * TIERS[tier].hp * k));
}
/** Enemy attack damage on a tier (an attack of 1 or more stays at least 1). */
export function tierDmg(base: number, tier: Tier = 'normal', k = 1): number {
  return base <= 0 ? base : Math.max(1, Math.round(base * TIERS[tier].dmg * k));
}

/**
 * Tiers you can pick with one origin and house (Khen, 2026-12-07): Easy is
 * always open, and winning a tier with that pairing opens the next tier for
 * that pairing only. Muggle Griffindale winning Hard opens Nightmare for
 * Muggle Griffindale; every other pairing stays as it was.
 */
export function tierUnlocked(t: Tier, origin: string | undefined, house: string | undefined, m: Meta = meta()): boolean {
  const i = TIER_ORDER.indexOf(t);
  if (i === 0) return true;
  if (i < 0 || !origin || !house) return false;
  // a win on the tier below, or on any harder tier (an old save could win Hard
  // with a pairing that never won Normal), opens it
  return (m.wins[winKey(origin, house)] ?? []).some((w) => TIER_ORDER.indexOf(w) >= i - 1);
}

/** The hardest tier one origin and house can pick right now. */
export function topTier(origin: string | undefined, house: string | undefined, m: Meta = meta()): Tier {
  let best: Tier = 'easy';
  for (const t of TIER_ORDER) if (tierUnlocked(t, origin, house, m)) best = t;
  return best;
}

/** Things opened by winning a run: the Store's Wands page, and the extra modes on the title screen. */
export type Mode = 'wands' | 'draft' | 'duel' | 'door';
/** The difficulty that opens each one (Khen, 2026-12-25): the Wands page = an Easy win, Draft = a Normal win, Duel = Hard, the Hollow Door = Nightmare. */
export const MODE_UNLOCK: Record<Mode, Tier> = { wands: 'easy', draft: 'normal', duel: 'hard', door: 'nightmare' };
export const MODE_NAME: Record<Mode, string> = { wands: 'Wand store', draft: 'Draft', duel: 'Duel', door: 'The Hollow Door' };

/** A mode is open: its difficulty, or a harder one, was won with any origin and house (wins from older saves count). */
export function modeOpen(mode: Mode, m: Pick<Meta, 'cleared' | 'wins'> = meta()): boolean {
  const enough = TIER_ORDER.slice(TIER_ORDER.indexOf(MODE_UNLOCK[mode]));
  return enough.some((t) => m.cleared[t] || Object.values(m.wins).some((w) => w.includes(t)));
}

/** Every mode open now. */
export function openModes(m: Pick<Meta, 'cleared' | 'wins'> = meta()): Mode[] {
  return (Object.keys(MODE_UNLOCK) as Mode[]).filter((x) => modeOpen(x, m));
}

/** Short lock line for a mode. */
export function modeLockText(mode: Mode): string {
  return `Win on ${TIERS[MODE_UNLOCK[mode]].name} to unlock`;
}

export interface WandDef {
  id: string;
  name: string;
  text: string;
  price: number;
  /** Set while the wand's feature isn't in the game yet (it can't be bought). */
  soon?: string;
  /** Placeholder colours (wood, tip glow) until wand art is in src/art/wands/wand_<id>.png. */
  wood: string;
  glow: string;
  effects: (Op & { turn?: number; once?: boolean })[];
  /** Active skill used from the map, once per Year (src/game/wandSkill.ts). */
  active?: WandActive;
}

export interface WandActive {
  name: string;
  text: string;
  kind: 'heal' | 'heal_pct' | 'gold' | 'potion' | 'mats' | 'remove' | 'rune' | 'fight';
  amount?: number;
  /** "Next fight" skills: fight-start effects. */
  ops?: Op[];
}

export const WANDS: WandDef[] = wandsJson as unknown as WandDef[];
export const WAND_BY_ID: Record<string, WandDef> = Object.fromEntries(WANDS.map((w) => [w.id, w]));
export const STARTER_WAND = 'willow';

/** Extra house starter cards sold in the Store (data/house_cards.json). */
export interface HouseCardDef extends CardDef {
  price: number;
  tier?: number;
  /** Why it beats the default (design notes, shown in the Store). */
  why?: string;
}
/**
 * Reads data/house_cards.json (made by the card design thread). Until a card
 * has its own painting (card_<id> in src/art/cards), it borrows its house's
 * default starter painting.
 */
function houseCardsFrom(json: unknown): HouseCardDef[] {
  const d = json as { defaults?: Record<string, string>; cards: HouseCardDef[] };
  return d.cards.map((c) => ({ ...c, art_id: c.art_id ?? d.defaults?.[c.house] }));
}
export const HOUSE_CARDS: HouseCardDef[] = houseCardsFrom(houseCardsJson);
export const HOUSE_CARD_BY_ID: Record<string, HouseCardDef> = Object.fromEntries(HOUSE_CARDS.map((c) => [c.id, c]));

/**
 * Origin unlock prices (the "price" field in data/origins.json; Khen,
 * 2026-12-21: Muggle open, Pure blood 100, Tideborn/Stormborn 300,
 * Gravewatch/Emberkin 600). Read straight from the JSON because data.ts
 * imports this file.
 */
export const ORIGIN_PRICE: Record<string, number> = Object.fromEntries(
  Object.entries(originsJson as unknown as Record<string, { price?: number }>).map(([id, o]) => [id, o.price ?? 0]),
);

/** Nightmare wins with `count` different origins, or in `count` different houses. */
export interface OriginUnlock {
  kind: 'nightmare_origins' | 'nightmare_houses';
  count: number;
}

/**
 * Origins opened by Nightmare wins, never COIN (the "unlock" field; Khen,
 * 2026-12-21): Runewright = Nightmare with 2 different origins, Starfallen =
 * Nightmare in all 4 houses.
 */
export const ORIGIN_UNLOCK: Record<string, OriginUnlock> = Object.fromEntries(
  Object.entries(originsJson as unknown as Record<string, { unlock?: OriginUnlock }>)
    .filter(([, o]) => o.unlock)
    .map(([id, o]) => [id, o.unlock as OriginUnlock]),
);

/** How far a save is toward a Nightmare unlock: distinct origins or houses with a Nightmare win. */
export function unlockProgress(u: OriginUnlock, m: Pick<Meta, 'wins'> = meta()): number {
  const seen = new Set<string>();
  for (const [k, tiers] of Object.entries(m.wins)) {
    if (!tiers.includes('nightmare')) continue;
    const [origin, house] = k.split(':');
    seen.add(u.kind === 'nightmare_origins' ? origin : house);
  }
  return seen.size;
}

/** Short lock line for a Nightmare-only origin. */
export function unlockText(u: OriginUnlock): string {
  return u.kind === 'nightmare_origins' ? `Win Nightmare with ${u.count} origins` : `Win Nightmare in all ${u.count} houses`;
}

/** Grand Spell recipe prices (the "price" field in data/grand_spells.json). */
export const RECIPE_PRICE: Record<string, number> = Object.fromEntries(
  (grandJson as unknown as { id: string; price?: number }[]).map((g) => [g.id, g.price ?? 300]),
);

/** Things met or found in any run: they unlock Bestiary and Library entries. */
export interface Found {
  mats: string[];
  runes: string[];
  relics: string[];
  /** Potions ever held (Library). */
  potions: string[];
}

export interface Meta {
  coin: number;
  wands: string[];
  wand: string;
  /**
   * Tiers won with ANY origin and house. Only win unlocks (modeOpen) and
   * the "hardest win" line read it; difficulty unlocks use wins per pairing.
   */
  cleared: Partial<Record<Tier, boolean>>;
  /** Every finished run, newest first (no limit). */
  history: RunRecord[];
  /** Extra house starter cards bought in the Store. */
  houseCards: string[];
  /** Grand Spell recipes bought in the Store (needed to craft them). */
  recipes: string[];
  /** Spell Mastery levels (1-10) bought in the Library, by card or spell id (missing = M0). Final, never refunded. */
  mastery: Record<string, number>;
  /** Mastery XP by card id (one shared bar per card), earned by each play and by the deck's cards when a run is won. */
  masteryXp: Record<string, number>;
  /** Familiar evolution unlocked in the Bestiary, by familiar id: 1 PRO, 2 MAX (missing = Base only). Final. */
  familiarEvo: Record<string, number>;
  /** The form (0-2) each familiar is shown in outside a run, once picked on its Bestiary page. */
  familiarForm: Record<string, number>;
  /** Familiar XP by id, earned by the familiar you hold for each fight won and for a won run. */
  familiarXp: Record<string, number>;
  /** XP number scale of masteryXp/familiarXp: missing = the old small numbers (before 2026-12-21), XP_SCALE = current. */
  xpScale?: number;
  /** Daily Challenge wins and streak (missing until the first daily ends). */
  daily?: DailyState;
  /** The Duel run in progress: Spirit, the bought deck, tiers beaten (missing when none). */
  rival?: RivalState;
  /** Days with a Duel win, for the Duel page's calendar and streak (missing until the first win). */
  duelDays?: DailyState;
  /** Enemies fought at least once, and how many times each enemy was beaten (Bestiary). */
  seen: string[];
  beaten: Record<string, number>;
  /** Familiars ever taken in a run (Bestiary). */
  familiars: string[];
  /** Times each familiar was picked in a run, Den or shop (Bestiary counts, title screen top 3). */
  picked: Record<string, number>;
  /** Familiars chosen for the title screen showcase (max 3, oldest first; the first stands in the middle), with the stage shown. null = the automatic most-picked top 3. */
  showcase: ShowcaseSlot[] | null;
  /** Materials, runes and relics ever held (Library). */
  found: Found;
  /** Tiers won with each origin and house, keyed "origin:house" (Achievements and difficulty unlocks). */
  wins: Record<string, Tier[]>;
  /** Origins bought in the Store (free ones, like Muggle, are always open and not listed). */
  origins: string[];
  /** Lifetime counters for the Milestones tab. */
  stats: Stats;
  /** Milestone tiers claimed so far (0-4), by milestone id. */
  claimed: Record<string, number>;
  /** The title held for the next run (milestone reward), if any. */
  title?: string;
  /** The first battle's tutorial was finished or skipped. */
  tutorialDone?: boolean;
  /** The first craft guide was finished or skipped. */
  craftGuideDone?: boolean;
  /**
   * Milestone tiers already shown on the end-of-run celebration, by milestone
   * id. Missing on saves from before it: set to what is reached at start-up.
   */
  celebrated?: Record<string, number>;
  /** The Hollow Door under Everpeak (one per device): cracked by every win, Corrupted mode once broken. */
  portal: PortalState;
}

/** Saved Portal state (Hollow Door doc section 9). */
export interface PortalState {
  /** HP left (config portal.hp at the start, 0 = broken). */
  hp: number;
  /** The Portal's full HP when this was saved (saves without it used 10,000). Lets a change of config portal.hp keep the damage already dealt. */
  max?: number;
  /** Cleverdore hints already played: 'first', '75', '50', '25', '10', 'door_break'. */
  hints: string[];
  /** The Door-breaking scene has played. */
  broken: boolean;
  /** The Corrupted intro has played (the first time Corrupted is opened). */
  intro: boolean;
  /** The latest ending picked after beating Dreaming Cleverdore. */
  ending?: 'seal' | 'wake';
  /** Corrupted runs won. */
  corruptedWins: number;
}

/**
 * Lifetime counters for milestones (2026-12-07). Old saves fill what they can
 * from the run history; counters the history can't tell (elites, runes
 * crafted, perfect gathers...) start at 0 and count from now on.
 */
export interface Stats {
  runs: number;
  wins: number;
  /** Wins per difficulty. */
  tierWins: Partial<Record<Tier, number>>;
  /** Wins per origin and per house. */
  originWins: Record<string, number>;
  houseWins: Record<string, number>;
  /** Wins per house on Normal or harder (the house milestones). */
  houseWinsNormal: Record<string, number>;
  /** Wins in a row on Normal or harder (Easy runs don't count either way), and the best run of them. */
  streak: number;
  bestStreak: number;
  /** Fastest win, play time in ms (0 = none yet). */
  bestTime: number;
  bosses: number;
  elites: number;
  /** Bosses beaten without losing any HP to them. */
  flawless: number;
  /** COIN earned from runs (milestone claims not included). */
  coinEarned: number;
  /** Leaderboard score: all COIN ever earned by playing (runs, Draft, Duel, milestones). Never goes down; ad COIN is left out. */
  coinRank: number;
  /** Runes crafted, and every kind ever crafted. */
  runes: number;
  runeKinds: string[];
  /** Gathering spots finished with a full bar. */
  perfect: number;
  /** Best single fight / single run: Bond reached, different Grand Spells cast, evolutions, different spells crafted. */
  bestBond: number;
  bestCombo: number;
  bestEvos: number;
  bestCrafts: number;
  /** House Cup (2026-12-11): wins per house and difficulty, keyed "house:tier". */
  houseTierWins: Record<string, number>;
  /** House Cup: COIN earned by runs of each house (won or lost), and each house's fastest win (ms). */
  houseCoin: Record<string, number>;
  houseBestTime: Record<string, number>;
}

export const freshStats = (): Stats => ({
  runs: 0, wins: 0, tierWins: {}, originWins: {}, houseWins: {}, houseWinsNormal: {}, streak: 0, bestStreak: 0, bestTime: 0, bosses: 0, elites: 0, flawless: 0,
  coinEarned: 0, coinRank: 0, runes: 0, runeKinds: [], perfect: 0, bestBond: 0, bestCombo: 0, bestEvos: 0, bestCrafts: 0,
  houseTierWins: {}, houseCoin: {}, houseBestTime: {},
});

export const winKey = (origin: string, house: string): string => `${origin}:${house}`;
/** Key of Stats.houseTierWins. */
export const houseTierKey = (house: string, tier: Tier): string => `${house}:${tier}`;

/** One finished run, for the history page. */
export interface RunRecord {
  /** When it ended (ms since 1970). */
  at: number;
  won: boolean;
  floors: number;
  fights: number;
  recipes: number;
  coin: number;
  house?: string;
  wand?: string;
  face?: string;
  origin?: string;
  tier?: Tier;
  relics: string[];
  deck: number;
  /** Enemy that ended a lost run. */
  killedBy?: string;
  /** A Daily Challenge run: the date it was for, and the streak a win made. */
  daily?: string;
  streak?: number;
  /** Play time of the run in ms (missing on runs before the timer). */
  time?: number;
  /** Year reached (4 = Graduation; missing on runs from before Year 2 existed = 1). */
  act?: number;
  /** Biggest single damage dealt that run (missing on runs from before the Portal). */
  hit?: number;
  /** Portal damage the win did. */
  portal?: number;
  /** A Corrupted run (after the Door broke). */
  corrupted?: boolean;
}

const META_KEY = 'peak-magic-meta-v1';

/**
 * XP numbers went from single digits to hundreds (Khen 2026-12-21): old
 * Mastery XP x50 (old max 20 -> 1000), old familiar XP x100 (old 2/10 -> 200/1000),
 * so every bar keeps the same fill.
 */
export const XP_SCALE = 2;
const OLD_XP_MULT = { mastery: 50, familiar: 100 };
const fresh = (): Meta => ({
  coin: 0,
  wands: [STARTER_WAND],
  wand: STARTER_WAND,
  cleared: {},
  history: [],
  houseCards: [],
  recipes: [],
  mastery: {},
  masteryXp: {},
  familiarEvo: {},
  familiarForm: {},
  familiarXp: {},
  xpScale: XP_SCALE,
  seen: [],
  beaten: {},
  familiars: [],
  picked: {},
  showcase: null,
  found: { mats: [], runes: [], relics: [], potions: [] },
  wins: {},
  origins: [],
  stats: freshStats(),
  claimed: {},
  portal: freshPortal(),
});
export const freshPortal = (): PortalState => ({ hp: PORTAL.hp, max: PORTAL.hp, hints: [], broken: false, intro: false, corruptedWins: 0 });
let memoryMeta: Meta = fresh();

const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/**
 * Reads a saved meta and fills in anything an older save lacks. Older saves
 * keep their COIN, wands and history; fields added later start empty, and the
 * Bestiary learns the foes that ended past runs from the history.
 */
/** A saved Daily Challenge record with bad or missing fields fixed. */
function cleanDaily(d: Partial<DailyState>): DailyState {
  const n = (v: unknown): number => (typeof v === 'number' && v >= 0 ? Math.floor(v) : 0);
  const s = (v: unknown): string | undefined => (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? v : undefined);
  const days = Array.isArray(d.days) ? d.days.filter((x): x is string => !!s(x)) : [];
  return { streak: n(d.streak), best: n(d.best), wins: n(d.wins), last: s(d.last), tries: n(d.tries), triedOn: s(d.triedOn), days };
}

export function migrateMeta(m: Partial<Meta>): Meta {
  const wands = strs(m.wands).filter((w) => WAND_BY_ID[w]);
  if (!wands.includes(STARTER_WAND)) wands.unshift(STARTER_WAND);
  const wand = m.wand && wands.includes(m.wand) ? m.wand : STARTER_WAND;
  const history = Array.isArray(m.history) ? m.history : [];
  const f = (m.found ?? {}) as Partial<Found>;
  const seen = strs(m.seen);
  for (const r of history) if (r.killedBy && !seen.includes(r.killedBy)) seen.push(r.killedBy);
  const relics = strs(f.relics);
  for (const r of history) for (const id of r.relics ?? []) if (!relics.includes(id)) relics.push(id);
  // the old top tier was called Extreme
  const old = (m.cleared ?? {}) as Partial<Record<Tier | 'extreme', boolean>>;
  const cleared: Partial<Record<Tier, boolean>> = {};
  for (const t of TIER_ORDER) if (old[t]) cleared[t] = true;
  if (old.extreme) cleared.nightmare = true;
  const wins: Record<string, Tier[]> = {};
  for (const [k, v] of Object.entries(m.wins ?? {})) {
    const list = strs(v).filter((t): t is Tier => (TIER_ORDER as string[]).includes(t));
    if (list.length) wins[k] = list;
  }
  // won runs in the history count for their pairing too (a save from before
  // wins were kept); a global clear alone never opens a pairing
  for (const r of history) {
    if (!r.won || !r.origin || !r.house) continue;
    const k = winKey(r.origin, r.house);
    const had = wins[k] ?? [];
    const t = r.tier ?? 'normal';
    if ((TIER_ORDER as string[]).includes(t) && !had.includes(t)) wins[k] = TIER_ORDER.filter((x) => x === t || had.includes(x));
  }
  const origins = migrateOrigins(m, history, wins);
  const base = {
    portal: m.portal && typeof m.portal === 'object' ? cleanPortal(m.portal) : portalFromHistory(history),
    origins,
    coin: Math.max(0, Number(m.coin) || 0),
    wands,
    wand,
    cleared,
    wins,
    history,
    houseCards: strs(m.houseCards).filter((id) => HOUSE_CARD_BY_ID[id]),
    recipes: strs(m.recipes).filter((id) => id in RECIPE_PRICE),
    mastery: cleanMastery(m.mastery),
    masteryXp: cleanXp(m.masteryXp, m.xpScale === XP_SCALE ? 1 : OLD_XP_MULT.mastery),
    familiarEvo: cleanFamiliarEvo(m.familiarEvo),
    familiarForm: cleanFamiliarForm(m.familiarForm),
    familiarXp: cleanXp(m.familiarXp, m.xpScale === XP_SCALE ? 1 : OLD_XP_MULT.familiar),
    xpScale: XP_SCALE,
    seen,
    beaten: migrateBeaten(m.beaten),
    familiars: strs(m.familiars),
    picked: migratePicked(m.picked, strs(m.familiars)),
    showcase: cleanShowcase(m.showcase),
    found: { mats: strs(f.mats), runes: strs(f.runes), relics, potions: strs(f.potions) },
  };
  const claimed: Record<string, number> = {};
  for (const [k, v] of Object.entries(m.claimed ?? {})) if (Number(v) > 0) claimed[k] = Math.min(4, Math.floor(Number(v)));
  let stats = m.stats ? cleanStats(m.stats) : statsFromHistory({ ...base, stats: freshStats(), claimed });
  // saves from before the house milestones: count Normal+ house wins from the history and the grid
  if (m.stats && !(m.stats as Partial<Stats>).houseWinsNormal) stats = { ...stats, houseWinsNormal: statsFromHistory({ ...base, stats: freshStats(), claimed }).houseWinsNormal };
  // saves from before the House Cup: per-house difficulty wins, COIN and fastest win from the history and the grid
  if (m.stats && !(m.stats as Partial<Stats>).houseTierWins) {
    const h = statsFromHistory({ ...base, stats: freshStats(), claimed });
    stats = { ...stats, houseTierWins: h.houseTierWins, houseCoin: h.houseCoin, houseBestTime: h.houseBestTime };
  }
  // saves from before the leaderboard: what is held plus what was spent, without the ads' part
  if (m.stats && (m.stats as Partial<Stats>).coinRank === undefined) {
    const all = statsFromHistory({ ...base, stats: freshStats(), claimed }).coinEarned;
    stats = { ...stats, coinRank: Math.max(0, Math.max(all, stats.coinEarned) - pastAdCoin(history)) };
  }
  const celebrated = m.celebrated && typeof m.celebrated === 'object' ? { celebrated: nums(m.celebrated) } : {};
  return { ...base, stats, claimed, ...celebrated, ...(typeof m.title === 'string' ? { title: m.title } : {}), ...(m.tutorialDone ? { tutorialDone: true } : {}), ...(m.craftGuideDone ? { craftGuideDone: true } : {}), ...(m.daily && typeof m.daily === 'object' ? { daily: cleanDaily(m.daily) } : {}), ...(cleanRival(m.rival) ? { rival: cleanRival(m.rival) } : {}), ...(m.duelDays && typeof m.duelDays === 'object' ? { duelDays: cleanDaily(m.duelDays) } : {}) };
}

const GRAND_IDS = new Set((grandJson as unknown as { id: string }[]).map((g) => g.id));

/** COIN a card's Mastery level cost in all (for the COIN-earned stat). */
function masterySpent(id: string, level: number): number {
  const def = { id, grand: GRAND_IDS.has(id) } as CardDef;
  let n = 0;
  for (let l = 0; l < level; l++) n += masteryCost(def, l);
  return n;
}

/** Saved Mastery levels, whole numbers 1-10 only. */
function cleanMastery(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    const l = Math.min(MASTERY.max_level, Math.floor(Number(n)));
    if (l > 0) out[k] = l;
  }
  return out;
}

/** Saved XP, whole numbers above 0 only (times `mult` for saves on the old small scale). */
function cleanXp(v: unknown, mult = 1): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    const x = Math.floor(Number(n) * mult);
    if (x > 0) out[k] = x;
  }
  return out;
}

/** XP given out: Mastery XP by card id (Mastery ids), familiar XP by familiar id. */
export interface XpGain {
  cards: Record<string, number>;
  familiars: Record<string, number>;
}

/** Two sets of numbers added together, key by key. */
export function addCounts(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out = { ...a };
  for (const [k, n] of Object.entries(b)) out[k] = (out[k] ?? 0) + n;
  return out;
}

/** The XP a won run gives at its end: every distinct card in the deck once, and the familiar you held. A loss gives none. */
export function winXp(r: RunResult): XpGain {
  const out: XpGain = { cards: {}, familiars: {} };
  if (!r.won) return out;
  const tier = r.tier ?? 'normal';
  const card = masteryXpPerWin(tier, !!r.corrupted);
  if (card > 0) for (const id of r.cards ?? []) out.cards[masteryId(id)] = card;
  const fam = familiarXpPerWin(tier, !!r.corrupted);
  if (fam > 0 && r.familiar) out.familiars[r.familiar] = fam;
  return out;
}

/** The saved XP with `g` added. */
function withXp(m: Meta, g: XpGain): Pick<Meta, 'masteryXp' | 'familiarXp'> {
  return { masteryXp: addCounts(m.masteryXp, g.cards), familiarXp: addCounts(m.familiarXp ?? {}, g.familiars) };
}

/** Saved familiar evolution stages, 1 or 2 only. */
function cleanFamiliarEvo(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    const x = Math.floor(Number(n));
    if (x >= 1) out[k] = Math.min(FAMILIAR_MAX_STAGE, x);
  }
  return out;
}

/**
 * XP from one fight (saved at once, won or lost): each card play gives its
 * card xp_per_use Mastery XP, and a won fight gives the familiar you hold
 * xp_per_fight. `cards` are Mastery ids with their play counts. Returns what it gave.
 */
export function gainFightXp(cards: Record<string, number>, familiar: string | undefined, won: boolean, tier: string = 'normal', corrupted = false): XpGain {
  const g: XpGain = { cards: {}, familiars: {} };
  const use = masteryXpPerUse(tier, corrupted);
  for (const [id, n] of Object.entries(cards)) if (n > 0 && use > 0) g.cards[id] = n * use;
  const fam = won && familiar ? familiarXpPerFight(tier, corrupted) : 0;
  if (familiar && fam > 0) g.familiars[familiar] = fam;
  if (Object.keys(g.cards).length || Object.keys(g.familiars).length) {
    const m = meta();
    saveMeta({ ...m, ...withXp(m, g) });
  }
  return g;
}

/** A saved Portal with every field sane. */
/** Full Portal HP of saves made before PortalState.max existed. */
const OLD_PORTAL_HP = 10000;

function cleanPortal(p: Partial<PortalState>): PortalState {
  const hp = Number(p.hp);
  // Keep the damage already dealt when the Portal's full HP changes (10,000 -> 5,000 Khen 2026-12-16, -> 2,000 Khen 2026-12-17, -> 1,000 Khen 2026-12-21, -> 500 Khen 2026-12-25).
  const max = Number(p.max) > 0 ? Number(p.max) : OLD_PORTAL_HP;
  const dealt = Number.isFinite(hp) ? Math.max(0, max - hp) : 0;
  // a Door still standing keeps 1 HP, so the next win breaks it with its story scene
  const least = hp > 0 && !p.broken ? 1 : 0;
  return {
    hp: Math.max(least, Math.min(PORTAL.hp, Math.round(PORTAL.hp - dealt))),
    max: PORTAL.hp,
    hints: strs(p.hints),
    broken: !!p.broken,
    intro: !!p.intro,
    corruptedWins: num(p.corruptedWins),
    ...(p.ending === 'seal' || p.ending === 'wake' ? { ending: p.ending } : {}),
  };
}

/**
 * A save from before the Portal (Khen 2026-12-14: past wins count). Old run
 * records never kept their biggest hit, so each stands in at config
 * portal.old_win_hit, scaled by its difficulty. No hints are marked as seen:
 * the newest milestone already passed plays after the next win.
 */
export function portalFromHistory(history: RunRecord[]): PortalState {
  let dmg = 0;
  for (const r of history) if (r.won && !r.corrupted && (!r.daily || r.portal)) dmg += r.portal ?? portalDamage(r.hit ?? PORTAL.old_win_hit, r.tier).dmg;
  return { ...freshPortal(), hp: Math.max(0, PORTAL.hp - dmg) };
}

const num = (v: unknown): number => Math.max(0, Number(v) || 0);
const nums = (v: unknown): Record<string, number> =>
  Object.fromEntries(Object.entries((v ?? {}) as Record<string, unknown>).map(([k, x]) => [k, num(x)]).filter(([, x]) => (x as number) > 0));

/** A saved Stats with every field present and sane. */
function cleanStats(s: Partial<Stats>): Stats {
  const f = freshStats();
  const out = { ...f } as Record<string, unknown>;
  for (const k of Object.keys(f) as (keyof Stats)[]) {
    const fv = f[k];
    if (typeof fv === 'number') out[k] = num(s[k]);
  }
  return { ...(out as unknown as Stats), tierWins: nums(s.tierWins), originWins: nums(s.originWins), houseWins: nums(s.houseWins), houseWinsNormal: nums(s.houseWinsNormal), runeKinds: strs(s.runeKinds), houseTierWins: nums(s.houseTierWins), houseCoin: nums(s.houseCoin), houseBestTime: nums(s.houseBestTime) };
}

/**
 * COIN that rewarded ads added to past runs. Records never kept it apart, but
 * a run's COIN follows from its floors, fights, recipes and up to 6 elites (the
 * one number missing from the record): a total no such run could pay, whose
 * half fits, was doubled. A short run that fits both ways counts as played.
 */
export function pastAdCoin(history: RunRecord[]): number {
  const fits = (r: RunRecord, coin: number): boolean => {
    const run = { floors: r.floors, fights: r.fights, recipes: r.recipes, won: r.won, tier: r.tier, corrupted: r.corrupted, daily: r.daily };
    for (const corruptedLevel of r.corrupted ? CORRUPTED.levels.map((_, i) => i + 1) : [1])
      for (let elites = 0; elites <= Math.min(6, r.fights); elites++) if (coinFor({ ...run, elites, corruptedLevel }, r.streak) === coin) return true;
    return false;
  };
  return history.reduce((n, r) => n + (r.coin > 0 && r.coin % 2 === 0 && !fits(r, r.coin) && fits(r, r.coin / 2) ? r.coin / 2 : 0), 0);
}

/**
 * Stats for a save from before milestones: what the run history (saves from
 * before 2026-12-14 kept only their last 30 runs), the Achievements grid and the Store purchases can tell.
 */
export function statsFromHistory(m: Meta): Stats {
  const s = freshStats();
  const old = [...m.history].reverse();
  for (const r of old) {
    s.runs++;
    s.coinEarned += r.coin ?? 0;
    if (r.house) s.houseCoin[r.house] = (s.houseCoin[r.house] ?? 0) + (r.coin ?? 0);
    // a won run beat all 4 bosses; a lost one every boss before its year
    s.bosses += r.won ? 4 : Math.max(0, (r.act ?? 1) - 1);
    const tier = r.tier ?? 'normal';
    if (tier !== 'easy') {
      s.streak = r.won ? s.streak + 1 : 0;
      s.bestStreak = Math.max(s.bestStreak, s.streak);
    }
    if (!r.won) continue;
    s.wins++;
    s.tierWins[tier] = (s.tierWins[tier] ?? 0) + 1;
    if (r.origin) s.originWins[r.origin] = (s.originWins[r.origin] ?? 0) + 1;
    if (r.house) s.houseWins[r.house] = (s.houseWins[r.house] ?? 0) + 1;
    if (r.house && tier !== 'easy') s.houseWinsNormal[r.house] = (s.houseWinsNormal[r.house] ?? 0) + 1;
    if (r.house) s.houseTierWins[houseTierKey(r.house, tier)] = (s.houseTierWins[houseTierKey(r.house, tier)] ?? 0) + 1;
    if (r.time && (!s.bestTime || r.time < s.bestTime)) s.bestTime = r.time;
    if (r.house && r.time && (!s.houseBestTime[r.house] || r.time < s.houseBestTime[r.house])) s.houseBestTime[r.house] = r.time;
  }
  // older saves kept only 30 runs: the Achievements grid can show more wins
  let cells = 0;
  for (const [k, tiers] of Object.entries(m.wins)) {
    const [o, h] = k.split(':');
    cells += tiers.length;
    s.originWins[o] = Math.max(s.originWins[o] ?? 0, Object.entries(m.wins).filter(([kk]) => kk.startsWith(`${o}:`)).reduce((n, [, t]) => n + t.length, 0));
    s.houseWins[h] = Math.max(s.houseWins[h] ?? 0, Object.entries(m.wins).filter(([kk]) => kk.endsWith(`:${h}`)).reduce((n, [, t]) => n + t.length, 0));
    s.houseWinsNormal[h] = Math.max(
      s.houseWinsNormal[h] ?? 0,
      Object.entries(m.wins).filter(([kk]) => kk.endsWith(`:${h}`)).reduce((n, [, t]) => n + t.filter((x) => x !== 'easy').length, 0),
    );
    for (const t of tiers) s.tierWins[t] = Math.max(s.tierWins[t] ?? 0, Object.values(m.wins).filter((x) => x.includes(t)).length);
    for (const t of tiers) {
      const hk = houseTierKey(h, t);
      s.houseTierWins[hk] = Math.max(s.houseTierWins[hk] ?? 0, Object.entries(m.wins).filter(([kk, x]) => kk.endsWith(`:${h}`) && x.includes(t)).length);
    }
  }
  s.wins = Math.max(s.wins, cells);
  s.runs = Math.max(s.runs, s.wins);
  // COIN earned is at least what you hold plus what the Store took
  const spent =
    m.wands.reduce((n, id) => n + (id === STARTER_WAND ? 0 : WAND_BY_ID[id]?.price ?? 0), 0) +
    m.houseCards.reduce((n, id) => n + (HOUSE_CARD_BY_ID[id]?.price ?? 0), 0) +
    m.recipes.reduce((n, id) => n + (RECIPE_PRICE[id] ?? 0), 0) +
    m.origins.reduce((n, id) => n + (ORIGIN_PRICE[id] ?? 0), 0) +
    Object.entries(m.mastery ?? {}).reduce((n, [id, l]) => n + masterySpent(id, l), 0) +
    Object.values(m.familiarEvo ?? {}).reduce((n, l) => n + FAMILIAR_EVO.cost.slice(0, l).reduce((a, b) => a + b, 0), 0);
  s.coinEarned = Math.max(s.coinEarned, m.coin + spent);
  s.coinRank = Math.max(0, s.coinEarned - pastAdCoin(m.history));
  // runes held in any run (the Library) stand in for runes crafted
  s.runeKinds = [...m.found.runes];
  return s;
}

/**
 * Origins became COIN unlocks on 2026-12-07; before that all were open. A
 * save from before then (no `origins` field) keeps every origin it already
 * played or won with, and Pure blood, which was free from the start.
 */
function migrateOrigins(m: Partial<Meta>, history: RunRecord[], wins: Record<string, Tier[]>): string[] {
  const paid = (id: string): boolean => (ORIGIN_PRICE[id] ?? 0) > 0 || id in ORIGIN_UNLOCK;
  if (Array.isArray(m.origins)) return [...new Set(strs(m.origins).filter(paid))];
  const old = new Set<string>();
  for (const r of history) if (r.origin) old.add(r.origin);
  for (const k of Object.keys(wins)) old.add(k.split(':')[0]);
  if (history.length) old.add('pure_blood');
  return Object.keys(ORIGIN_PRICE).filter((id) => paid(id) && old.has(id));
}

export function meta(): Meta {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (raw) return migrateMeta(JSON.parse(raw) as Partial<Meta>);
  } catch {
    /* no storage (tests, private mode): keep it in memory */
  }
  return memoryMeta;
}

function saveMeta(m: Meta): void {
  memoryMeta = m;
  try {
    localStorage.setItem(META_KEY, JSON.stringify(m));
  } catch {
    // storage full: every run is still kept, but the oldest half lose their relic lists
    try {
      localStorage.setItem(META_KEY, JSON.stringify(slimHistory(m)));
    } catch {
      /* kept in memory only */
    }
  }
}

/** The save with the relic lists dropped from the older half of the history (the rows just show fewer icons). */
export function slimHistory(m: Meta): Meta {
  const keep = Math.ceil(m.history.length / 2);
  return { ...m, history: m.history.map((r, i) => (i < keep || !r.relics.length ? r : { ...r, relics: [] })) };
}

/** For tests: back to a brand new player. */
export function resetMeta(): void {
  memoryMeta = fresh();
  try {
    localStorage.removeItem(META_KEY);
  } catch {
    /* nothing stored */
  }
}

export type WandState = 'owned' | 'buy' | 'poor' | 'locked' | 'soon';

/** Whether a wand is yours, can be bought now, or why not. */
export function wandState(id: string, m: Meta = meta()): WandState {
  const w = WAND_BY_ID[id];
  if (m.wands.includes(id)) return 'owned';
  if (!w || w.soon) return 'soon';
  if (!modeOpen('wands', m)) return 'locked';
  return m.coin >= w.price ? 'buy' : 'poor';
}

export function buyWand(id: string): boolean {
  const m = meta();
  if (wandState(id, m) !== 'buy') return false;
  saveMeta({ ...m, coin: m.coin - WAND_BY_ID[id].price, wands: [...m.wands, id], wand: id });
  return true;
}

export function selectWand(id: string): boolean {
  const m = meta();
  if (!m.wands.includes(id)) return false;
  saveMeta({ ...m, wand: id });
  return true;
}

/** What a finished run earns COIN for. */
export interface RunResult {
  floors: number;
  /** Fights won, elites and the boss included. */
  fights: number;
  elites: number;
  /** Recipes discovered for the first time this run. */
  recipes: number;
  won: boolean;
  tier?: Tier;
  /** Year reached (4 = Graduation). */
  act?: number;
  /** A Corrupted run: COIN at config corrupted.coin instead of the tier's rate. */
  corrupted?: boolean;
  /** Corrupted level (1-3): the COIN rate is x config corrupted.levels too. */
  corruptedLevel?: number;
  /** Ids of the deck's cards that can have Mastery (they get Mastery XP on a win). */
  cards?: string[];
  /** The familiar you held at the end (it gets familiar XP on a win). */
  familiar?: string;
  /** A Daily Challenge run: the date it was for. */
  daily?: string;
}

/**
 * COIN rates (Khen, 2026-12-01): a full Normal win (3 years and Graduation,
 * about 41 floors) pays about 200 COIN, a run lost halfway about 80. Higher
 * difficulties multiply it.
 */
export const COIN = { floor: 2, fight: 3, elite: 5, recipe: 1, win: 45 };

export function coinFor(r: RunResult, dailyStreak = 0): number {
  const base = r.floors * COIN.floor + r.fights * COIN.fight + r.elites * COIN.elite + r.recipes * COIN.recipe + (r.won ? COIN.win : 0);
  // Daily Challenge: a win pays double plus the streak bonus (losses the plain Normal rate)
  if (r.daily) return Math.round(base * TIERS.normal.coin * dailyCoinMult(r.won, dailyStreak));
  return Math.round(base * (r.corrupted ? CORRUPTED.coin * corruptedMult(r.corruptedLevel) : TIERS[r.tier ?? 'normal'].coin));
}

/** The device's Daily Challenge record (wins, streak). */
export function dailyState(m: Meta = meta()): DailyState {
  return m.daily ?? NO_DAILY;
}

/**
 * A finished Daily Challenge: its COIN and history row, and the streak. It
 * skips the Achievements grid, "hardest win" and the lifetime
 * win/run counters (a short, drafted run is not a regular win). Returns the COIN.
 */
function endDaily(r: RunResult, rec?: Omit<RunRecord, 'won' | 'floors' | 'recipes' | 'coin' | 'fights' | 'tier'>): number {
  const m = meta();
  const day = r.daily!;
  const daily = afterDaily(dailyState(m), day, r.won);
  const coin = coinFor(r, daily.streak);
  const history = rec
    ? [{ ...rec, won: r.won, floors: r.floors, fights: r.fights, recipes: r.recipes, coin, tier: 'normal' as Tier, act: r.act ?? rec.act, daily: day, ...(r.won ? { streak: daily.streak } : {}) }, ...m.history]
    : m.history;
  const houseCoin = rec?.house ? { ...m.stats.houseCoin, [rec.house]: (m.stats.houseCoin[rec.house] ?? 0) + coin } : m.stats.houseCoin;
  saveMeta({ ...m, coin: m.coin + coin, history, daily, stats: { ...m.stats, coinEarned: m.stats.coinEarned + coin, coinRank: m.stats.coinRank + coin, houseCoin }, ...withXp(m, winXp(r)) });
  return coin;
}

// ------------------------------------------------------------------ Duel

/** The Duel run in progress, else a fresh one for `day` (not saved). */
export function rivalState(day: string = rivalDay(), m: Meta = meta()): RivalState {
  return liveRival(m.rival, day);
}

/** Days with a Duel win (calendar dots and streak; same shape as the Draft record). */
export function duelDays(m: Meta = meta()): DailyState {
  return m.duelDays ?? NO_DAILY;
}

/** A Duel run is saved (the Duel page offers Continue). */
export function rivalActive(m: Meta = meta()): boolean {
  return !!m.rival;
}

/** A new day (Khen 2026-12-21): a Duel run from an earlier day is thrown away (COIN and calendar stay). True when one was. */
export function dropOldDuel(today: string = rivalDay()): boolean {
  const m = meta();
  if (!m.rival || m.rival.day === today) return false;
  const { rival: _old, ...rest } = m;
  saveMeta(rest);
  return true;
}

/** Starts a new Duel run (any run in progress is gone): start Spirit, the starter deck (the character's 3 origin cards), a new shop. */
export function rivalStart(day: string = rivalDay(), seed: number = Math.floor(Math.random() * 1e9), who?: { origin: string; face: string }): RivalState {
  const starter = who ? (originCardsJson as { cards: { id: string; origin: string }[] }).cards.filter((c) => c.origin === who.origin).map((c) => c.id) : [];
  const s = freshRival(day, seed, who && { ...who, starter });
  saveMeta({ ...meta(), rival: s });
  return s;
}

/** Buys a card in the Rival shop with Spirit (slot -1 = a basic). False when it can't. */
export function rivalBuy(id: string, slot: number, day: string = rivalDay()): boolean {
  const m = meta();
  const next = buyCard(rivalState(day, m), id, slot);
  if (!next) return false;
  saveMeta({ ...m, rival: next });
  return true;
}

/** Buys a Rival shop boost for today. */
export function rivalBoost(id: BoostId, day: string = rivalDay()): boolean {
  const m = meta();
  const next = buyBoost(rivalState(day, m), id);
  if (!next) return false;
  saveMeta({ ...m, rival: next });
  return true;
}

/** Removes the Rival deck's card at `i` for Spirit. False when it can't. */
export function rivalRemove(i: number, day: string = rivalDay()): boolean {
  const m = meta();
  const next = removeCard(rivalState(day, m), i);
  if (!next) return false;
  saveMeta({ ...m, rival: next });
  return true;
}

/** Upgrades the Rival deck's card at `i` one level with Spirit. False when it can't. */
export function rivalUpgrade(i: number, day: string = rivalDay()): boolean {
  const m = meta();
  const next = upgradeCard(rivalState(day, m), i);
  if (!next) return false;
  saveMeta({ ...m, rival: next });
  return true;
}

/**
 * A Duel ended: Spirit and tiers for the run, COIN to spend. Beating the last
 * tier (Nightmare) closes the run (`done`), so the next visit starts a new one.
 * Besides the leaderboard's COIN, nothing else counts it (no history, Achievements, Portal, House Cup or milestones).
 */
export function endRival(tier: number, won: boolean, day: string = rivalDay()): { coin: number; spirit: number; done: boolean } {
  const m = meta();
  const r = afterDuel(rivalState(day, m), tier, won);
  const { rival: _old, ...rest } = m;
  // any Duel win (any tier, replays too) marks the day for the calendar and streak (Claude's rule, 2026-12-19)
  const days = won ? { duelDays: afterDaily(duelDays(m), day, true) } : {};
  const paid = { ...days, coin: m.coin + r.coin, stats: { ...m.stats, coinRank: m.stats.coinRank + r.coin } };
  saveMeta(r.done ? { ...rest, ...paid } : { ...m, ...paid, rival: r.state });
  return { coin: r.coin, spirit: r.spirit, done: r.done };
}

/** A daily run given up (abandoned or started over): counts as a loss (the streak stays). */
export function abandonDaily(day: string): void {
  const m = meta();
  saveMeta({ ...m, daily: afterDaily(dailyState(m), day, false) });
}

/** Adds a finished run's COIN (and marks its difficulty cleared on a win). Returns the COIN gained. */
export function endRun(r: RunResult, rec?: Omit<RunRecord, 'won' | 'floors' | 'recipes' | 'coin' | 'fights' | 'tier'>): number {
  if (r.daily) return endDaily(r, rec);
  const m = meta();
  const coin = coinFor(r);
  const history = rec
    ? [{ ...rec, won: r.won, floors: r.floors, fights: r.fights, recipes: r.recipes, coin, tier: r.tier ?? 'normal', act: r.act ?? rec.act }, ...m.history]
    : m.history;
  const tier = r.tier ?? 'normal';
  let wins = m.wins;
  if (r.won && rec?.origin && rec.house) {
    const k = winKey(rec.origin, rec.house);
    const had = wins[k] ?? [];
    if (!had.includes(tier)) wins = { ...wins, [k]: TIER_ORDER.filter((t) => t === tier || had.includes(t)) };
  }
  const portal = r.won && r.corrupted ? { ...m.portal, corruptedWins: m.portal.corruptedWins + 1 } : m.portal;
  saveMeta({ ...m, coin: m.coin + coin, cleared: r.won ? { ...m.cleared, [tier]: true } : m.cleared, history, wins, stats: runStats(m.stats, r, coin, rec), portal, ...withXp(m, winXp(r)) });
  return coin;
}

/**
 * Rewarded ad on the end report: the run's COIN is paid a second time.
 * Updates the wallet, the newest history record and the lifetime COIN count,
 * but not the leaderboard score (Khen 2026-12-28: ads never raise a rank).
 * Returns the COIN added.
 */
export function addRunBonusCoin(extra: number): number {
  const add = Math.max(0, Math.round(extra));
  if (!add) return 0;
  const m = meta();
  const [last, ...rest] = m.history;
  const history = last ? [{ ...last, coin: (last.coin ?? 0) + add }, ...rest] : m.history;
  const houseCoin = last?.house ? { ...m.stats.houseCoin, [last.house]: (m.stats.houseCoin[last.house] ?? 0) + add } : m.stats.houseCoin;
  saveMeta({ ...m, coin: m.coin + add, history, stats: { ...m.stats, coinEarned: m.stats.coinEarned + add, houseCoin } });
  return add;
}

/** Lifetime counters after a finished run. */
function runStats(old: Stats, r: RunResult, coin: number, rec?: { origin?: string; house?: string; time?: number }): Stats {
  const s: Stats = {
    ...old,
    tierWins: { ...old.tierWins },
    originWins: { ...old.originWins },
    houseWins: { ...old.houseWins },
    houseWinsNormal: { ...old.houseWinsNormal },
    houseTierWins: { ...old.houseTierWins },
    houseCoin: { ...old.houseCoin },
    houseBestTime: { ...old.houseBestTime },
  };
  const tier = r.tier ?? 'normal';
  s.runs++;
  s.coinEarned += coin;
  s.coinRank += coin;
  if (rec?.house) s.houseCoin[rec.house] = (s.houseCoin[rec.house] ?? 0) + coin;
  if (tier !== 'easy') {
    s.streak = r.won ? s.streak + 1 : 0;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
  }
  if (r.won) {
    s.wins++;
    s.tierWins[tier] = (s.tierWins[tier] ?? 0) + 1;
    if (rec?.origin) s.originWins[rec.origin] = (s.originWins[rec.origin] ?? 0) + 1;
    if (rec?.house) s.houseWins[rec.house] = (s.houseWins[rec.house] ?? 0) + 1;
    if (rec?.house && tier !== 'easy') s.houseWinsNormal[rec.house] = (s.houseWinsNormal[rec.house] ?? 0) + 1;
    if (rec?.house) s.houseTierWins[houseTierKey(rec.house, tier)] = (s.houseTierWins[houseTierKey(rec.house, tier)] ?? 0) + 1;
    if (rec?.time && (!s.bestTime || rec.time < s.bestTime)) s.bestTime = rec.time;
    if (rec?.house && rec.time && (!s.houseBestTime[rec.house] || rec.time < s.houseBestTime[rec.house])) s.houseBestTime[rec.house] = rec.time;
  }
  return s;
}

/** What a run did so far that milestones count (kept in the run, sent to meta as it grows). */
export interface RunTally {
  runes: number;
  perfect: number;
  elites: number;
  bosses: number;
  flawless: number;
  kinds: string[];
  /** Best in this run (sent as a best, not added up). */
  bond: number;
  combo: number;
  evos: number;
  crafts: number;
}

/** The run's tally, made on first use (older saves have none). */
export function tallyOf(run: { tally?: RunTally }): RunTally {
  return (run.tally ??= freshTally());
}

export const freshTally = (): RunTally => ({ runes: 0, perfect: 0, elites: 0, bosses: 0, flawless: 0, kinds: [], bond: 0, combo: 0, evos: 0, crafts: 0 });

/**
 * Adds what a run counted since the last call (`sent`) to the lifetime stats.
 * Returns the tally to remember as sent. Called each time the run is saved.
 */
export function noteRun(now: RunTally, sent: RunTally = freshTally()): RunTally {
  const m = meta();
  const s = { ...m.stats };
  const add = (k: 'runes' | 'perfect' | 'elites' | 'bosses' | 'flawless'): number => Math.max(0, now[k] - sent[k]);
  const d = { runes: add('runes'), perfect: add('perfect'), elites: add('elites'), bosses: add('bosses'), flawless: add('flawless') };
  s.runes += d.runes;
  s.perfect += d.perfect;
  s.elites += d.elites;
  s.bosses += d.bosses;
  s.flawless += d.flawless;
  const kinds = now.kinds.filter((k) => !s.runeKinds.includes(k));
  if (kinds.length) s.runeKinds = [...s.runeKinds, ...kinds];
  s.bestBond = Math.max(s.bestBond, now.bond);
  s.bestCombo = Math.max(s.bestCombo, now.combo);
  s.bestEvos = Math.max(s.bestEvos, now.evos);
  s.bestCrafts = Math.max(s.bestCrafts, now.crafts);
  const changed = Object.values(d).some((x) => x > 0) || kinds.length || (Object.keys(s) as (keyof Stats)[]).some((k) => s[k] !== m.stats[k]);
  if (changed) saveMeta({ ...m, stats: s });
  return { ...now, kinds: [...now.kinds] };
}

/** Saves a changed meta (milestone claims and the held title live in milestones.ts). */
export function updateMeta(change: (m: Meta) => Meta): Meta {
  const next = change(meta());
  saveMeta(next);
  return next;
}

// ------------------------------------------------------------------ store

/**
 * Whether an origin can be picked for a new run: open from the start, bought
 * (kept from any older price too), or its Nightmare goal met.
 */
export function originOpen(id: string, m: Meta = meta()): boolean {
  if (!(id in ORIGIN_PRICE)) return false;
  if (m.origins.includes(id)) return true;
  const u = ORIGIN_UNLOCK[id];
  if (u) return unlockProgress(u, m) >= u.count;
  return !ORIGIN_PRICE[id];
}

/** Nightmare-only origins never show 'buy' (no price): 'poor' until their goal is met. */
export function originState(id: string, m: Meta = meta()): BuyState {
  if (ORIGIN_UNLOCK[id] && !originOpen(id, m)) return 'poor';
  return buyState(originOpen(id, m), ORIGIN_PRICE[id] ?? Infinity, m);
}

/** Origins open now, to tell which ones a run's end just opened. */
export function openOrigins(m: Meta = meta()): string[] {
  return Object.keys(ORIGIN_PRICE).filter((id) => originOpen(id, m));
}

export function buyOrigin(id: string): boolean {
  const m = meta();
  if (originState(id, m) !== 'buy') return false;
  saveMeta({ ...m, coin: m.coin - ORIGIN_PRICE[id], origins: [...m.origins, id] });
  return true;
}

export type BuyState = 'owned' | 'buy' | 'poor';

function buyState(owned: boolean, price: number, m: Meta): BuyState {
  return owned ? 'owned' : m.coin >= price ? 'buy' : 'poor';
}

export function houseCardState(id: string, m: Meta = meta()): BuyState {
  return buyState(m.houseCards.includes(id), HOUSE_CARD_BY_ID[id]?.price ?? Infinity, m);
}

export function buyHouseCard(id: string): boolean {
  const m = meta();
  if (houseCardState(id, m) !== 'buy') return false;
  saveMeta({ ...m, coin: m.coin - HOUSE_CARD_BY_ID[id].price, houseCards: [...m.houseCards, id] });
  return true;
}

/** Extra starter cards you own for a house, cheapest first. */
export function ownedHouseCards(house: string, m: Meta = meta()): HouseCardDef[] {
  return HOUSE_CARDS.filter((c) => c.house === house && m.houseCards.includes(c.id));
}

/** `known` is true when the recipe was learned before the Store (a Grand Spell crafted in an older save). */
export function recipeState(id: string, known = false, m: Meta = meta()): BuyState {
  return buyState(known || m.recipes.includes(id), RECIPE_PRICE[id] ?? Infinity, m);
}

/** `known`: the recipe is already known another way (crafted, or a full clue), so it is not for sale. */
export function buyRecipe(id: string, known = false): boolean {
  const m = meta();
  if (recipeState(id, known, m) !== 'buy') return false;
  saveMeta({ ...m, coin: m.coin - RECIPE_PRICE[id], recipes: [...m.recipes, id] });
  return true;
}

// ------------------------------------------------------------------ Spell Mastery

/** A card's Mastery level (0 = none). Evolved and upgraded copies share their base card's level. */
export function masteryLevel(id: string, m: Meta = meta()): number {
  return m.mastery[masteryId(id)] ?? 0;
}

/** A card's Mastery XP (shared by all its copies, evolved or not). */
export function masteryXp(id: string, m: Meta = meta()): number {
  return m.masteryXp[masteryId(id)] ?? 0;
}

/** max: M10. xp: the XP bar is not full yet. poor: bar full, not enough COIN. buy: ready. */
export type MasteryState = 'max' | 'xp' | 'buy' | 'poor';

/** Whether the next Mastery level can be bought: the card's XP bar must be full, then COIN pays for it. */
export function masteryState(def: CardDef, m: Meta = meta()): MasteryState {
  const l = masteryLevel(def.id, m);
  if (l >= MASTERY.max_level) return 'max';
  if (masteryXp(def.id, m) < masteryXpNeed(l)) return 'xp';
  return m.coin >= masteryCost(def, l) ? 'buy' : 'poor';
}

/** Buys the next Mastery level with COIN (final: never refunded). */
export function buyMastery(def: CardDef): boolean {
  const m = meta();
  if (masteryState(def, m) !== 'buy') return false;
  const l = masteryLevel(def.id, m);
  saveMeta({ ...m, coin: m.coin - masteryCost(def, l), mastery: { ...m.mastery, [masteryId(def.id)]: l + 1 } });
  return true;
}

// ------------------------------------------------------------------ familiar evolution

/** The highest evolution stage unlocked for a familiar (0 Base, 1 PRO, 2 MAX). */
export function familiarUnlocked(id: string, m: Meta = meta()): FamiliarStage {
  return Math.min(FAMILIAR_MAX_STAGE, m.familiarEvo?.[id] ?? 0) as FamiliarStage;
}

/**
 * The form a familiar is shown in on the Bestiary and the title screen: the one
 * picked on its page (or its saved Showcase stage), else the highest unlocked.
 * Looks only; a run still starts at Base.
 */
export function familiarForm(id: string, m: Meta = meta()): FamiliarStage {
  const top = familiarUnlocked(id, m);
  return Math.min(top, m.familiarForm?.[id] ?? m.showcase?.find((s) => s.id === id)?.stage ?? top) as FamiliarStage;
}

/** Picks the form a familiar is shown in (only unlocked ones); its title screen slot, if any, follows. */
export function setFamiliarForm(id: string, stage: FamiliarStage): void {
  const m = meta();
  const st = Math.min(stage, familiarUnlocked(id, m)) as FamiliarStage;
  saveMeta({ ...m, familiarForm: { ...m.familiarForm, [id]: st }, showcase: m.showcase?.map((s) => (s.id === id ? { id, stage: st } : s)) ?? null });
}

/** A familiar's XP (won runs while holding it). */
export function familiarXp(id: string, m: Meta = meta()): number {
  return m.familiarXp?.[id] ?? 0;
}

/** max: MAX unlocked. xp: the XP bar is not full yet. poor: bar full, not enough COIN. buy: ready. */
export function familiarEvoState(id: string, m: Meta = meta()): MasteryState {
  const l = familiarUnlocked(id, m);
  if (l >= FAMILIAR_MAX_STAGE) return 'max';
  if (familiarXp(id, m) < familiarXpNeed(l)) return 'xp';
  return m.coin >= familiarEvoCost(l) ? 'buy' : 'poor';
}

/** Buys the next evolution stage with COIN (final: never refunded). */
export function buyFamiliarEvo(id: string): boolean {
  const m = meta();
  if (familiarEvoState(id, m) !== 'buy') return false;
  const l = familiarUnlocked(id, m);
  saveMeta({ ...m, coin: m.coin - familiarEvoCost(l), familiarEvo: { ...m.familiarEvo, [id]: l + 1 } });
  // the new form is shown at once
  setFamiliarForm(id, (l + 1) as FamiliarStage);
  return true;
}

export function ownsRecipe(id: string): boolean {
  return meta().recipes.includes(id);
}

// ------------------------------------------------------------------ bestiary and library

/**
 * Old saves kept beaten foes as a list of ids; each becomes a count of 1
 * (the real number of wins was never recorded). New saves keep id -> count.
 */
function migrateBeaten(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (Array.isArray(v)) {
    for (const id of strs(v)) out[id] = 1;
  } else if (v && typeof v === 'object') {
    for (const [id, n] of Object.entries(v as Record<string, unknown>)) {
      const c = Math.floor(Number(n));
      if (c > 0) out[id] = c;
    }
  }
  return out;
}

/** Times an enemy has been beaten (0 if never). */
export function timesBeaten(id: string, m: Meta = meta()): number {
  return m.beaten[id] ?? 0;
}

/** Marks an enemy as met, and counts one more win against it when beaten. */
export function noteEnemy(id: string, beaten = false): void {
  const m = meta();
  const seen = m.seen.includes(id) ? m.seen : [...m.seen, id];
  if (!beaten && seen === m.seen) return;
  saveMeta({ ...m, seen, beaten: beaten ? { ...m.beaten, [id]: (m.beaten[id] ?? 0) + 1 } : m.beaten });
}

/**
 * Pick counts. Saves from before the counts only knew which familiars were
 * ever taken: each of those starts at 1, every other familiar at 0.
 */
function migratePicked(v: unknown, taken: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    for (const [id, n] of Object.entries(v as Record<string, unknown>)) {
      const c = Math.floor(Number(n));
      if (c > 0) out[id] = c;
    }
  }
  for (const id of taken) if (!out[id]) out[id] = 1;
  return out;
}

/** Times a familiar has been picked in a run (0 if never). */
export function timesPicked(id: string, m: Meta = meta()): number {
  return m.picked[id] ?? 0;
}

/** Whether a familiar was ever picked in a run, so it shows in the Bestiary. */
export function familiarKnown(id: string, m: Meta = meta()): boolean {
  return timesPicked(id, m) > 0 || m.familiars.includes(id);
}

/** The most picked familiars, most first (ties by id), only those picked at least once. */
export function topFamiliars(n = 3, m: Meta = meta()): string[] {
  return Object.entries(m.picked)
    .filter(([, c]) => c > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([id]) => id);
}

// ------------------------------------------------------------------ title screen showcase

/** One familiar on the title screen, and which evolution stage it shows. */
export interface ShowcaseSlot {
  id: string;
  stage: FamiliarStage;
}

/** Most familiars the title screen shows. */
export const SHOWCASE_MAX = 3;

/** Saved familiar forms, stages 0-2 only. */
function cleanFamiliarForm(v: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== 'object') return out;
  for (const [id, n] of Object.entries(v)) if (typeof n === 'number' && n >= 0) out[id] = Math.min(FAMILIAR_MAX_STAGE, Math.floor(n));
  return out;
}

function cleanShowcase(v: unknown): ShowcaseSlot[] | null {
  if (!Array.isArray(v)) return null;
  const out: ShowcaseSlot[] = [];
  for (const x of v) {
    const id = (x as Partial<ShowcaseSlot>)?.id;
    if (typeof id !== 'string' || out.some((o) => o.id === id)) continue;
    const st = Math.floor(Number((x as Partial<ShowcaseSlot>).stage) || 0);
    out.push({ id, stage: Math.max(0, Math.min(FAMILIAR_MAX_STAGE, st)) as FamiliarStage });
  }
  return out.slice(-SHOWCASE_MAX);
}

/**
 * The familiars on the title screen: the ones chosen with Showcase in the
 * Bestiary (each at its chosen stage, never above what is unlocked), or until
 * then the 3 most picked, each in the form its Bestiary page shows.
 */
export function showcase(m: Meta = meta()): ShowcaseSlot[] {
  if (!m.showcase) return topFamiliars(SHOWCASE_MAX, m).map((id) => ({ id, stage: familiarForm(id, m) }));
  return m.showcase.filter((s) => familiarKnown(s.id, m)).map((s) => ({ id: s.id, stage: Math.min(s.stage, familiarUnlocked(s.id, m)) as FamiliarStage }));
}

/** Whether a familiar stands on the title screen now. */
export function inShowcase(id: string, m: Meta = meta()): boolean {
  return showcase(m).some((s) => s.id === id);
}

/**
 * Puts a familiar on the title screen at a stage (or moves it to that stage),
 * or takes it off with `stage` null. The first choice starts from today's
 * automatic top 3; a 4th familiar replaces the oldest one.
 */
export function setShowcase(id: string, stage: FamiliarStage | null): void {
  const m = meta();
  let list = showcase(m).filter((s) => s.id !== id || stage !== null);
  if (stage !== null) {
    const st = Math.min(stage, familiarUnlocked(id, m)) as FamiliarStage;
    const at = list.findIndex((s) => s.id === id);
    if (at >= 0) list = list.map((s, i) => (i === at ? { id, stage: st } : s));
    else list = [...list, { id, stage: st }].slice(-SHOWCASE_MAX);
  }
  // off the title screen, it keeps its form in the Bestiary
  const form = stage === null ? familiarForm(id, m) : Math.min(stage, familiarUnlocked(id, m));
  saveMeta({ ...m, showcase: list, familiarForm: { ...m.familiarForm, [id]: form } });
}

/** Marks a familiar as taken in a run and counts one more pick (Bestiary). */
export function noteFamiliar(id: string): void {
  const m = meta();
  const familiars = m.familiars.includes(id) ? m.familiars : [...m.familiars, id];
  saveMeta({ ...m, familiars, picked: { ...m.picked, [id]: (m.picked[id] ?? 0) + 1 } });
}

/** Adds materials, runes and relics a run holds to the Library. */
export function noteFound(mats: string[], runes: string[], relics: string[], potions: string[] = []): void {
  const m = meta();
  const add = (a: string[], b: string[]): string[] => {
    const extra = b.filter((x) => !a.includes(x));
    return extra.length ? [...a, ...extra] : a;
  };
  const found = { mats: add(m.found.mats, mats), runes: add(m.found.runes, runes), relics: add(m.found.relics, relics), potions: add(m.found.potions ?? [], potions) };
  if (found.mats === m.found.mats && found.runes === m.found.runes && found.relics === m.found.relics && found.potions === m.found.potions) return;
  saveMeta({ ...m, found });
}

/** Sum of a wand's rule mod ("shop_discount", "gather_bonus" ...) for the wand a run carries. */
export function wandMod(run: { wand?: string }, key: string): number {
  let v = 0;
  for (const e of WAND_BY_ID[run.wand ?? '']?.effects ?? []) if (e.op === 'mod' && e.key === key) v += e.value ?? 0;
  return v;
}
