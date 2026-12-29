// Duel cards: the collection the shop draws from, the day's shop and
// the master's deck. Seeded, and limited to cards the player has found
// (Khen 2026-12-29: undiscovered spells gave their recipes away).

import { CONFIG, GRAND_SPELLS, HOUSES, HOUSE_CARDS, SPELLS, cardDef } from './data';
import { houseRune, knownSpells } from './craft';
import { rng } from './engine';
import { meta, rivalActive, rivalState, updateMeta } from './meta';
import { BASICS, RIVAL, houseRank, kindOf, levelId, dayHouse, daySeed, type CardKind, type RivalState } from './rival';

/** Grand Spells a Duel can use: the ones about gold, familiars or max HP need a run. */
const DUEL_GRANDS = GRAND_SPELLS.filter((s) => !s.no_duel);

/** Every card a Duel can use: the basics, the 4 default house cards, the Store's 20, the 105 spells and the Grand Spells. */
export function collection(): string[] {
  return [...new Set([...BASICS, ...Object.values(CONFIG.house_starters), ...HOUSE_CARDS.map((c) => c.id), ...SPELLS.map((s) => s.id), ...DUEL_GRANDS.map((s) => s.id)])].filter((id) => !!cardDef(id));
}

/** The Duel cards the player has unlocked: basics, default house cards, bought Store house cards and every spell they know. */
export function duelCards(): Set<string> {
  const own = new Set([...BASICS, ...Object.values(CONFIG.house_starters), ...meta().houseCards, ...knownSpells()]);
  return new Set(collection().filter((id) => own.has(id)));
}

function take<T>(pool: T[], n: number, r: () => number): T[] {
  const p = [...pool];
  const out: T[] = [];
  while (out.length < n && p.length) out.push(p.splice(Math.floor(r() * p.length), 1)[0]);
  return out;
}

/**
 * A run's random shop cards: shop_size in all minus the 3 basics (always on
 * sale), from the whole collection, plus shop_per_win more for each win.
 * More wins only add cards at the end (the earlier slots stay the same).
 */
export function runShop(seed: number, wins = 0): string[] {
  const pool = collection().filter((id) => kindOf(id) !== 'basic');
  return take(pool, Math.max(0, RIVAL.shop_size - BASICS.length) + Math.max(0, wins) * RIVAL.shop_per_win, rng(seed));
}

/**
 * Fills the run's shop up to its size (more after each win) with cards from
 * `known`. Earlier slots never move, so `bought` stays right. With too few
 * known cards the shop is short, and cards found later fill it up. A run from
 * before the shop was saved keeps its old cards, minus the unknown ones.
 */
export function fillShop(s: RivalState, known: Set<string>): RivalState {
  let { shop, bought } = s;
  if (!shop) {
    const old = runShop(s.seed, s.wins).map((id, slot) => ({ id, sold: bought.includes(slot) })).filter((c) => known.has(c.id));
    shop = old.map((c) => c.id);
    bought = old.flatMap((c, i) => (c.sold ? [i] : []));
  }
  const size = Math.max(0, RIVAL.shop_size - BASICS.length) + s.wins * RIVAL.shop_per_win;
  const have = new Set(shop);
  const pool = collection().filter((id) => known.has(id) && kindOf(id) !== 'basic' && !have.has(id));
  const more = take(pool, Math.max(0, size - shop.length), rng(s.seed + shop.length));
  if (s.shop && !more.length) return s;
  return { ...s, shop: [...shop, ...more], bought };
}

/** The Duel run with its shop filled from the player's own cards (saved, so the slots stay put). */
export function shopState(day: string): RivalState {
  const s = rivalState(day);
  const next = fillShop(s, duelCards());
  if (next !== s && rivalActive()) updateMeta((m) => ({ ...m, rival: next }));
  return next;
}

/** The shop a run started on `day` with the day's own seed gets. */
export function dayShop(day: string): string[] {
  return runShop(daySeed(day, 'shop'));
}

/** A house's cards: its default starter plus the Store's five. */
export function houseCardsOf(house: string): string[] {
  const starter = CONFIG.house_starters[house];
  return [...(starter ? [starter] : []), ...HOUSE_CARDS.filter((c) => c.house === house).map((c) => c.id)];
}

/** The master's name: the house's head (data/houses.json), e.g. "Professor Ignatius Brassmane". */
export function masterName(house: string): string {
  return HOUSES[house]?.head?.split(':')[0].trim() ?? `${HOUSES[house]?.name ?? 'House'} Master`;
}

/**
 * The master's deck for a day and tier: 2 house cards from the tier's rank
 * range (Easy 1-3 ... Nightmare 4-6), 1 Grand Spell and 1 spell that use the
 * house rune, and 3 basics (config master_deck), all at the tier's level.
 * The same all day for that tier. With `known`, spells the player hasn't found
 * are skipped (they would show their runes); a missing spell becomes another
 * house card of the tier, else a basic.
 */
export function masterDeck(day: string, tier: number, known?: Set<string>): string[] {
  const house = dayHouse(day);
  const level = RIVAL.tiers[tier]?.level ?? 1;
  const r = rng(daySeed(day, `master${tier}`));
  const rune = houseRune(house)?.id ?? '';
  const pools: Record<CardKind, string[]> = {
    house: houseCardsOf(house).filter((id) => {
      const [lo, hi] = RIVAL.tiers[tier]?.house_ranks ?? [1, 6];
      const n = houseRank(id);
      return n >= lo && n <= hi;
    }),
    grand: DUEL_GRANDS.filter((s) => s.runes?.includes(rune)).map((s) => s.id),
    spell: SPELLS.filter((s) => s.runes?.includes(rune)).map((s) => s.id),
    basic: BASICS,
  };
  const out: string[] = [];
  for (const k of ['house', 'grand', 'spell', 'basic'] as CardKind[]) {
    const n = RIVAL.master_deck[k] ?? 0;
    // basics may repeat; the rest are different cards
    if (k === 'basic') for (let i = 0; i < n; i++) out.push(pools.basic[Math.floor(r() * pools.basic.length)]);
    else {
      // the whole pool in the day's order, so a player who knows them all meets the same master
      const first = take(pools[k], n, r);
      const rest = pools[k].filter((id) => !first.includes(id));
      const order = [...first, ...take(rest, rest.length, rng(daySeed(day, `master${tier}${k}`)))];
      const got = (k === 'house' || !known ? order : order.filter((id) => known.has(id))).slice(0, n);
      out.push(...got);
      const spare = pools.house.filter((id) => !out.includes(id));
      for (let i = got.length; i < n; i++) out.push(spare.shift() ?? pools.basic[Math.floor(r() * pools.basic.length)]);
    }
  }
  return out.map((id) => levelId(id, level));
}
