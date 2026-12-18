// Rival Duel (Khen 2026-12-18): a weekly TCG-style duel against one house
// master. Pure rules here (weeks, Spirit, the shop's prices, tiers, rewards);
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
}

export interface RivalConfig {
  rotation: string[];
  tiers: RivalTier[];
  start_spirit: number;
  shop_size: number;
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

/** Basic Attack, Zap and Ward: always on sale, any number of copies. */
export const BASICS = ['000', '001', '002'];

/** A bought card: its id (no evolution tag) and level 1-4. */
export interface OwnedCard {
  id: string;
  lv: number;
}

/** What the device remembers about this week's Rival Duel. */
export interface RivalState {
  /** Monday of the week ("2026-12-14"). */
  week: string;
  spirit: number;
  /** The deck: only what was bought. */
  owned: OwnedCard[];
  /** Shop slots already bought (each of the week's cards sells once). */
  bought: number[];
  /** Tiers beaten this week, in order (0 = none, 4 = all). */
  cleared: number;
  /** Duel wins and losses this week. */
  wins: number;
  losses: number;
}

const p2 = (n: number): string => String(n).padStart(2, '0');
const key = (d: Date): string => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;

/** The Monday that starts the week of `d`, as "YYYY-MM-DD" in the phone's own time zone. */
export function weekKey(d: Date = new Date()): string {
  const back = (d.getDay() + 6) % 7;
  return key(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back, 12));
}

/** Weeks since Monday 2026-12-14 (the launch week: the first house in the rotation). */
export function weekIndex(week: string): number {
  const [y, m, d] = week.split('-').map(Number);
  const days = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(2026, 11, 14)) / 86400000);
  return Math.floor(days / 7);
}

/** This week's master: one house in a fixed rotation. */
export function weekHouse(week: string): string {
  const r = RIVAL.rotation;
  const i = weekIndex(week);
  return r[((i % r.length) + r.length) % r.length];
}

/** Days until the week resets (Monday), counting today: 1 on a Sunday. */
export function daysLeft(d: Date = new Date()): number {
  return 7 - ((d.getDay() + 6) % 7);
}

/** A seed for the week (and a salt), the same for every player. */
export function weekSeed(week: string, salt = ''): number {
  let h = 2166136261;
  for (const ch of `peak-rival-${week}-${salt}`) {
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

export function freshRival(week: string): RivalState {
  return { week, spirit: RIVAL.start_spirit, owned: [], bought: [], cleared: 0, wins: 0, losses: 0 };
}

/** The state for this week: last week's progress is gone on Monday. */
export function liveRival(s: RivalState | undefined, week: string): RivalState {
  return s && s.week === week ? s : freshRival(week);
}

/** Buys shop slot `slot` (the card `id`); a basic (slot -1) can be bought any number of times. Null when it can't. */
export function buyCard(s: RivalState, id: string, slot: number): RivalState | null {
  const price = priceOf(id);
  if (s.spirit < price) return null;
  if (slot >= 0 && s.bought.includes(slot)) return null;
  if (slot < 0 && kindOf(id) !== 'basic') return null;
  return { ...s, spirit: s.spirit - price, owned: [...s.owned, { id: id.split('@')[0], lv: 1 }], bought: slot >= 0 ? [...s.bought, slot] : s.bought };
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

/** Deck ids to fight with. */
export function deckOf(s: RivalState): string[] {
  return s.owned.map((c) => levelId(c.id, c.lv));
}

/** A tier can be fought once every tier before it is beaten this week. */
export function tierOpen(s: RivalState, i: number): boolean {
  return i >= 0 && i < RIVAL.tiers.length && i <= s.cleared;
}

/** The state after a duel at tier `i`, and the COIN it pays (every win pays, replays too; a loss pays nothing). */
export function afterDuel(s: RivalState, i: number, won: boolean): { state: RivalState; coin: number; spirit: number } {
  const t = RIVAL.tiers[i];
  if (!t || !tierOpen(s, i)) return { state: s, coin: 0, spirit: 0 };
  if (!won) return { state: { ...s, losses: s.losses + 1 }, coin: 0, spirit: 0 };
  return {
    state: { ...s, spirit: s.spirit + t.spirit, cleared: Math.max(s.cleared, i + 1), wins: s.wins + 1 },
    coin: t.coin,
    spirit: t.spirit,
  };
}

/** A saved state, checked (bad values dropped). */
export function cleanRival(v: unknown): RivalState | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const r = v as Partial<RivalState>;
  if (typeof r.week !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(r.week)) return undefined;
  const n = (x: unknown): number => (typeof x === 'number' && x >= 0 ? Math.floor(x) : 0);
  const owned = Array.isArray(r.owned)
    ? r.owned.filter((c): c is OwnedCard => !!c && typeof c.id === 'string').map((c) => ({ id: c.id, lv: Math.max(1, Math.min(4, n(c.lv) || 1)) }))
    : [];
  const bought = Array.isArray(r.bought) ? r.bought.filter((x): x is number => typeof x === 'number' && x >= 0) : [];
  return { week: r.week, spirit: n(r.spirit), owned, bought, cleared: Math.min(RIVAL.tiers.length, n(r.cleared)), wins: n(r.wins), losses: n(r.losses) };
}
