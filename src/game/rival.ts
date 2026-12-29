// Duel (Khen 2026-12-18): a daily TCG-style duel against one house
// master. Pure rules here (days, Spirit, the shop's prices, tiers, rewards);
// numbers live in data/config.json "rival". No card data and no saves:
// rivalDecks.ts builds the shop and the master's deck, meta.ts keeps the state.

import configJson from '../../data/config.json';

export interface RivalTier {
  id: 'easy' | 'normal' | 'hard' | 'nightmare';
  name: string;
  /** Level of the master's cards (1 = base, 2-4 = evolution forms). */
  level: number;
  spirit: number;
  coin: number;
  /** The master's house cards come from these ranks, lowest and highest (1 = weakest, 6 = strongest). */
  house_ranks: [number, number];
}

export interface RivalConfig {
  rotation: string[];
  tiers: RivalTier[];
  /** Shop boosts and their Spirit price: +1 mana each turn, +1 draw each turn, +1 max hand size. */
  boosts: Record<BoostId, number>;
  /** Each house's house cards, weakest first: rank = position + 1. */
  house_rank: Record<string, string[]>;
  start_spirit: number;
  /** Every run starts with these cards at Lv1 (Basic Attack, Zap, Ward). */
  starter_deck: string[];
  /** Spirit to remove one card from the deck (flat, any number of times). */
  remove: number;
  shop_size: number;
  /** More random shop cards after each duel win. */
  shop_per_win: number;
  prices: Record<CardKind, number>;
  upgrade: Record<string, number>;
  master_deck: Record<CardKind, number>;
  hp: number;
  start_mana: number;
  mana_per_turn: number;
  start_hand: number;
  draw_per_turn: number;
  max_hand: number;
  max_plays: number;
}

export const RIVAL = (configJson as unknown as { rival: RivalConfig }).rival;

export type CardKind = 'basic' | 'spell' | 'grand' | 'house';

export type BoostId = 'mana' | 'draw' | 'hand';
export const BOOSTS: BoostId[] = ['mana', 'draw', 'hand'];

/** A house card's strength rank, 1 (weakest) to 6, or 0 if it isn't a ranked house card. */
export function houseRank(id: string): number {
  const base = id.split('@')[0];
  for (const list of Object.values(RIVAL.house_rank)) {
    const i = list.indexOf(base);
    if (i >= 0) return i + 1;
  }
  return 0;
}

/** Basic Attack, Zap and Ward: always on sale, any number of copies. */
export const BASICS = ['000', '001', '002'];

/** A bought card: its id (no evolution tag) and level 1-4. */
export interface OwnedCard {
  id: string;
  lv: number;
}

/**
 * The Duel run in progress (Khen 2026-12-18): it lasts until Nightmare is
 * beaten or the player starts a new one; only the master changes at midnight.
 */
export interface RivalState {
  /** The day the run started, local date ("2026-12-18"). */
  day: string;
  /** The run's shop seed (a new run gets new shop cards). */
  seed: number;
  spirit: number;
  /** The deck: only what was bought. */
  owned: OwnedCard[];
  /** The run's shop cards by slot, only ones the player had found (rivalDecks.ts fillShop). Missing on a run from before 2026-12-29. */
  shop?: string[];
  /** Shop slots already bought (each of the day's cards sells once). */
  bought: number[];
  /** Shop boosts bought today (each once). */
  boosts: BoostId[];
  /** Tiers beaten today, in order (0 = none, 4 = all). */
  cleared: number;
  /** Duel wins and losses this run. */
  wins: number;
  losses: number;
  /** The character picked at Start new (portrait only, no origin passive in a duel). */
  origin?: string;
  face?: string;
}

const p2 = (n: number): string => String(n).padStart(2, '0');
const key = (d: Date): string => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

/** Today's date as "YYYY-MM-DD" in the phone's own time zone: the Rival day. */
export function rivalDay(d: Date = new Date()): string {
  return key(d);
}

/** Days since 2026-12-14 (the launch day: the first house in the rotation). */
export function dayIndex(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 11, 14)) / 86400000);
}

/** Today's master: one house in a fixed rotation, a new one every day. */
export function dayHouse(day: string): string {
  const r = RIVAL.rotation;
  const i = dayIndex(day);
  return r[((i % r.length) + r.length) % r.length];
}

/** A seed for the day (and a salt), the same for every player. */
export function daySeed(day: string, salt = ''): number {
  let h = 2166136261;
  for (const ch of `peak-rival-${day}-${salt}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1e9;
}

/** What kind of card an id is (its Spirit price comes from this). */
export function kindOf(id: string): CardKind {
  const base = id.split('@')[0];
  if (BASICS.includes(base)) return 'basic';
  if (base.startsWith('gs_')) return 'grand';
  if (base.startsWith('sp_')) return 'spell';
  return 'house';
}

export function priceOf(id: string): number {
  return RIVAL.prices[kindOf(id)];
}

/** Spirit to take a card from `lv` to `lv + 1` (null at Lv4). */
export function upgradeCost(lv: number): number | null {
  return lv >= 4 ? null : RIVAL.upgrade[String(lv + 1)] ?? null;
}

/** The deck id of a card at a level: Lv1 base, Lv2 "@2", Lv3 "@3a", Lv4 "@4a" (the Power branch). */
export function levelId(id: string, lv: number): string {
  const base = id.split('@')[0];
  if (lv <= 1) return base;
  if (lv === 2) return `${base}@2`;
  return `${base}@${Math.min(4, lv)}a`;
}

/**
 * A new Duel run: start Spirit, the starter deck, a shop from `seed` (the day's seed if none).
 * With a character (Khen 2026-12-21) the deck is its origin's cards (`starter`, 1 of each) instead of config rival.starter_deck.
 */
export function freshRival(day: string, seed: number = daySeed(day, 'shop'), who?: { origin: string; face: string; starter: string[] }): RivalState {
  const deck = who?.starter.length ? who.starter : RIVAL.starter_deck;
  return { ...(who ? { origin: who.origin, face: who.face } : {}), day, seed, spirit: RIVAL.start_spirit, owned: deck.map((id) => ({ id, lv: 1 })), bought: [], boosts: [], cleared: 0, wins: 0, losses: 0 };
}

/** The run to show: the saved one, else a fresh one for `day` (not saved until Start new). */
export function liveRival(s: RivalState | undefined, day: string): RivalState {
  return s ?? freshRival(day);
}

/** Buys shop slot `slot` (the card `id`); a basic (slot -1) can be bought any number of times. Null when it can't. */
export function buyCard(s: RivalState, id: string, slot: number): RivalState | null {
  const price = priceOf(id);
  if (s.spirit < price) return null;
  if (slot >= 0 && s.bought.includes(slot)) return null;
  if (slot < 0 && kindOf(id) !== 'basic') return null;
  return { ...s, spirit: s.spirit - price, owned: [...s.owned, { id: id.split('@')[0], lv: 1 }], bought: slot >= 0 ? [...s.bought, slot] : s.bought };
}

/** Buys a shop boost (once per day). Null when it can't. */
export function buyBoost(s: RivalState, id: BoostId): RivalState | null {
  const price = RIVAL.boosts[id];
  if (price === undefined || s.boosts.includes(id) || s.spirit < price) return null;
  return { ...s, spirit: s.spirit - price, boosts: [...s.boosts, id] };
}

/** The battle mods the bought boosts give (engine keys extra_mana, extra_draw, max_hand). */
export function boostMods(s: RivalState): Record<string, number> {
  const m: Record<string, number> = {};
  if (s.boosts.includes('mana')) m.extra_mana = 1;
  if (s.boosts.includes('draw')) m.extra_draw = 1;
  if (s.boosts.includes('hand')) m.max_hand = 1;
  return m;
}

/** Upgrades the deck's card at `i` one level. Null when it can't. */
export function upgradeCard(s: RivalState, i: number): RivalState | null {
  const c = s.owned[i];
  if (!c) return null;
  const cost = upgradeCost(c.lv);
  if (cost === null || s.spirit < cost) return null;
  const owned = s.owned.map((o, k) => (k === i ? { ...o, lv: o.lv + 1 } : o));
  return { ...s, spirit: s.spirit - cost, owned };
}

/** Removes the deck's card at `i` for RIVAL.remove Spirit (the deck keeps at least 1 card). Null when it can't. */
export function removeCard(s: RivalState, i: number): RivalState | null {
  if (!s.owned[i] || s.owned.length <= 1 || s.spirit < RIVAL.remove) return null;
  return { ...s, spirit: s.spirit - RIVAL.remove, owned: s.owned.filter((_, k) => k !== i) };
}

/** Deck ids to fight with. */
export function deckOf(s: RivalState): string[] {
  return s.owned.map((c) => levelId(c.id, c.lv));
}

/** A tier can be fought once every tier before it is beaten today. */
export function tierOpen(s: RivalState, i: number): boolean {
  return i >= 0 && i < RIVAL.tiers.length && i <= s.cleared;
}

/**
 * The state after a duel at tier `i`, and the COIN it pays (every win pays,
 * replays too; a loss pays nothing). `done`: the last tier is beaten, the run is over.
 */
export function afterDuel(s: RivalState, i: number, won: boolean): { state: RivalState; coin: number; spirit: number; done: boolean } {
  const t = RIVAL.tiers[i];
  if (!t || !tierOpen(s, i)) return { state: s, coin: 0, spirit: 0, done: false };
  if (!won) return { state: { ...s, losses: s.losses + 1 }, coin: 0, spirit: 0, done: false };
  return {
    state: { ...s, spirit: s.spirit + t.spirit, cleared: Math.max(s.cleared, i + 1), wins: s.wins + 1 },
    coin: t.coin,
    spirit: t.spirit,
    done: i === RIVAL.tiers.length - 1,
  };
}

/** A saved run, checked (bad values dropped). A finished run (all tiers beaten, from before runs closed) is dropped too. */
export function cleanRival(v: unknown): RivalState | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const r = v as Partial<RivalState>;
  if (typeof r.day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(r.day)) return undefined;
  const n = (x: unknown): number => (typeof x === 'number' && x >= 0 ? Math.floor(x) : 0);
  const owned = Array.isArray(r.owned)
    ? r.owned.filter((c): c is OwnedCard => !!c && typeof c.id === 'string').map((c) => ({ id: c.id, lv: Math.max(1, Math.min(4, n(c.lv) || 1)) }))
    : [];
  const bought = Array.isArray(r.bought) ? r.bought.filter((x): x is number => typeof x === 'number' && x >= 0) : [];
  const boosts = Array.isArray(r.boosts) ? BOOSTS.filter((b) => r.boosts!.includes(b)) : [];
  if (n(r.cleared) >= RIVAL.tiers.length) return undefined;
  const seed = typeof r.seed === 'number' && r.seed >= 0 ? Math.floor(r.seed) : daySeed(r.day, 'shop');
  const who = typeof r.origin === 'string' && typeof r.face === 'string' ? { origin: r.origin, face: r.face } : {};
  const shop = Array.isArray(r.shop) ? { shop: r.shop.filter((x): x is string => typeof x === 'string') } : {};
  return { ...who, ...shop, day: r.day, seed, spirit: n(r.spirit), owned, bought, boosts, cleared: n(r.cleared), wins: n(r.wins), losses: n(r.losses) };
}
