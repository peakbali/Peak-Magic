// Meta progression between runs (design doc 10): COIN earned at the end of
// each run buys wands in the upgrade shop on the title screen. You carry one
// wand into a run. Willow is free; the strongest need a difficulty cleared.
// Pure logic plus localStorage, no drawing.

import wandsJson from '../../data/wands.json';
import type { Op } from './types';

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

export interface Meta {
  coin: number;
  wands: string[];
  wand: string;
  cleared: Partial<Record<Tier, boolean>>;
  /** Finished runs, newest first (at most HISTORY_MAX). */
  history: RunRecord[];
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
}

export const HISTORY_MAX = 30;

const META_KEY = 'peak-magic-meta-v1';
const fresh = (): Meta => ({ coin: 0, wands: [STARTER_WAND], wand: STARTER_WAND, cleared: {}, history: [] });
let memoryMeta: Meta = fresh();

export function meta(): Meta {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (raw) {
      const m = JSON.parse(raw) as Partial<Meta>;
      const wands = Array.isArray(m.wands) ? m.wands.filter((w) => WAND_BY_ID[w]) : [];
      if (!wands.includes(STARTER_WAND)) wands.unshift(STARTER_WAND);
      const wand = m.wand && wands.includes(m.wand) ? m.wand : STARTER_WAND;
      return { coin: Math.max(0, Number(m.coin) || 0), wands, wand, cleared: m.cleared ?? {}, history: Array.isArray(m.history) ? m.history : [] };
    }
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

/** COIN for a finished run: 2 per floor climbed, 3 per new recipe, 25 for beating the boss. */
export function coinFor(floors: number, newRecipes: number, won: boolean): number {
  return floors * 2 + newRecipes * 3 + (won ? 25 : 0);
}

/** Adds a finished run's COIN (and marks Normal cleared on a win). Returns the COIN gained. */
export function endRun(floors: number, newRecipes: number, won: boolean, rec?: Omit<RunRecord, 'won' | 'floors' | 'recipes' | 'coin'>): number {
  const m = meta();
  const coin = coinFor(floors, newRecipes, won);
  const history = rec ? [{ ...rec, won, floors, recipes: newRecipes, coin }, ...m.history].slice(0, HISTORY_MAX) : m.history;
  saveMeta({ ...m, coin: m.coin + coin, cleared: won ? { ...m.cleared, normal: true } : m.cleared, history });
  return coin;
}

/** Sum of a wand's rule mod ("shop_discount", "gather_bonus" ...) for the wand a run carries. */
export function wandMod(run: { wand?: string }, key: string): number {
  let v = 0;
  for (const e of WAND_BY_ID[run.wand ?? '']?.effects ?? []) if (e.op === 'mod' && e.key === key) v += e.value ?? 0;
  return v;
}
