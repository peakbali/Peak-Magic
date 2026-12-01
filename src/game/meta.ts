// Meta progression between runs (design doc 10): COIN earned at the end of
// each run buys wands in the upgrade shop on the title screen. You carry one
// wand into a run. Willow is free; the strongest need a difficulty cleared.
// Pure logic plus localStorage, no drawing.

import wandsJson from '../../data/wands.json';
import houseCardsJson from '../../data/house_cards.json';
import grandJson from '../../data/grand_spells.json';
import type { CardDef, Op } from './types';

export type Tier = 'normal' | 'hard' | 'extreme';

export interface WandDef {
  id: string;
  name: string;
  text: string;
  price: number;
  /** Difficulty that must be cleared before it can be bought. */
  needs?: Tier;
  /** Set while the wand's feature isn't in the game yet (it can't be bought). */
  soon?: string;
  /** Placeholder colours (wood, tip glow) until wand art is in src/art/wands/wand_<id>.png. */
  wood: string;
  glow: string;
  effects: (Op & { turn?: number; once?: boolean })[];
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

/** Grand Spell recipe prices (the "price" field in data/grand_spells.json). */
export const RECIPE_PRICE: Record<string, number> = Object.fromEntries(
  (grandJson as unknown as { id: string; price?: number }[]).map((g) => [g.id, g.price ?? 300]),
);

/** Things met or found in any run: they unlock Bestiary and Library entries. */
export interface Found {
  mats: string[];
  runes: string[];
  relics: string[];
}

export interface Meta {
  coin: number;
  wands: string[];
  wand: string;
  cleared: Partial<Record<Tier, boolean>>;
  /** Finished runs, newest first (at most HISTORY_MAX). */
  history: RunRecord[];
  /** Extra house starter cards bought in the Store. */
  houseCards: string[];
  /** Grand Spell recipes bought in the Store (needed to craft them). */
  recipes: string[];
  /** Enemies fought at least once, and enemies beaten (Bestiary). */
  seen: string[];
  beaten: string[];
  /** Materials, runes and relics ever held (Library). */
  found: Found;
}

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
  relics: string[];
  deck: number;
  /** Enemy that ended a lost run. */
  killedBy?: string;
  /** Year reached (4 = Graduation; missing on runs from before Year 2 existed = 1). */
  act?: number;
}

export const HISTORY_MAX = 30;

const META_KEY = 'peak-magic-meta-v1';
const fresh = (): Meta => ({
  coin: 0,
  wands: [STARTER_WAND],
  wand: STARTER_WAND,
  cleared: {},
  history: [],
  houseCards: [],
  recipes: [],
  seen: [],
  beaten: [],
  found: { mats: [], runes: [], relics: [] },
});
let memoryMeta: Meta = fresh();

const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/**
 * Reads a saved meta and fills in anything an older save lacks. Older saves
 * keep their COIN, wands and history; fields added later start empty, and the
 * Bestiary learns the foes that ended past runs from the history.
 */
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
  return {
    coin: Math.max(0, Number(m.coin) || 0),
    wands,
    wand,
    cleared: m.cleared ?? {},
    history,
    houseCards: strs(m.houseCards).filter((id) => HOUSE_CARD_BY_ID[id]),
    recipes: strs(m.recipes).filter((id) => id in RECIPE_PRICE),
    seen,
    beaten: strs(m.beaten),
    found: { mats: strs(f.mats), runes: strs(f.runes), relics },
  };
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
    /* kept in memory only */
  }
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
  if (w.needs && !m.cleared[w.needs]) return 'locked';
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
}

/**
 * COIN rates (Khen, 2026-12-01): a full Normal win (3 years and Graduation,
 * about 41 floors) pays about 200 COIN, a run lost halfway about 80. Higher
 * difficulties multiply it.
 */
export const COIN = { floor: 2, fight: 3, elite: 5, recipe: 1, win: 45 };
export const TIER_COIN: Record<Tier, number> = { normal: 1, hard: 1.5, extreme: 2 };

export function coinFor(r: RunResult): number {
  const base = r.floors * COIN.floor + r.fights * COIN.fight + r.elites * COIN.elite + r.recipes * COIN.recipe + (r.won ? COIN.win : 0);
  return Math.round(base * TIER_COIN[r.tier ?? 'normal']);
}

/** Adds a finished run's COIN (and marks its difficulty cleared on a win). Returns the COIN gained. */
export function endRun(r: RunResult, rec?: Omit<RunRecord, 'won' | 'floors' | 'recipes' | 'coin' | 'fights'>): number {
  const m = meta();
  const coin = coinFor(r);
  const history = rec
    ? [{ ...rec, won: r.won, floors: r.floors, fights: r.fights, recipes: r.recipes, coin, act: r.act ?? rec.act }, ...m.history].slice(0, HISTORY_MAX)
    : m.history;
  saveMeta({ ...m, coin: m.coin + coin, cleared: r.won ? { ...m.cleared, [r.tier ?? 'normal']: true } : m.cleared, history });
  return coin;
}

// ------------------------------------------------------------------ store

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

export function buyRecipe(id: string): boolean {
  const m = meta();
  if (recipeState(id, false, m) !== 'buy') return false;
  saveMeta({ ...m, coin: m.coin - RECIPE_PRICE[id], recipes: [...m.recipes, id] });
  return true;
}

export function ownsRecipe(id: string): boolean {
  return meta().recipes.includes(id);
}

// ------------------------------------------------------------------ bestiary and library

/** Marks an enemy as met (and beaten). */
export function noteEnemy(id: string, beaten = false): void {
  const m = meta();
  const seen = m.seen.includes(id) ? m.seen : [...m.seen, id];
  const won = beaten && !m.beaten.includes(id) ? [...m.beaten, id] : m.beaten;
  if (seen === m.seen && won === m.beaten) return;
  saveMeta({ ...m, seen, beaten: won });
}

/** Adds materials, runes and relics a run holds to the Library. */
export function noteFound(mats: string[], runes: string[], relics: string[]): void {
  const m = meta();
  const add = (a: string[], b: string[]): string[] => {
    const extra = b.filter((x) => !a.includes(x));
    return extra.length ? [...a, ...extra] : a;
  };
  const found = { mats: add(m.found.mats, mats), runes: add(m.found.runes, runes), relics: add(m.found.relics, relics) };
  if (found.mats === m.found.mats && found.runes === m.found.runes && found.relics === m.found.relics) return;
  saveMeta({ ...m, found });
}

/** Sum of a wand's rule mod ("shop_discount", "gather_bonus" ...) for the wand a run carries. */
export function wandMod(run: { wand?: string }, key: string): number {
  let v = 0;
  for (const e of WAND_BY_ID[run.wand ?? '']?.effects ?? []) if (e.op === 'mod' && e.key === key) v += e.value ?? 0;
  return v;
}
