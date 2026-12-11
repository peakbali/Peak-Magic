// House Cup (Khen, 2026-12-11): the four houses ranked by the runs won on
// this device, all origins together. Ties on wins go to the house whose
// students earned more COIN. Easy..Nightmare wins are shown as a breakdown,
// and the page can rank by one difficulty only.

import { HOUSES } from './data';
import { TIER_ORDER, houseTierKey, meta, type Meta, type Tier } from './meta';

export interface HouseStanding {
  house: string;
  /** Wins counted for the ranking (all difficulties, or the one picked). */
  wins: number;
  /** Wins per difficulty. */
  tiers: Record<Tier, number>;
  /** COIN earned by this house's runs, won or lost. */
  coin: number;
  /** Fastest win in ms (0 = none yet). */
  best: number;
  /** 1-4; houses with the same wins and COIN share a place. */
  place: number;
}

/** The House Cup table, first place first. `tier` ranks by that difficulty's wins only. */
export function houseCup(m: Meta = meta(), tier?: Tier): HouseStanding[] {
  const s = m.stats;
  const rows = Object.keys(HOUSES).map((house) => {
    const tiers = Object.fromEntries(TIER_ORDER.map((t) => [t, s.houseTierWins[houseTierKey(house, t)] ?? 0])) as Record<Tier, number>;
    const sum = TIER_ORDER.reduce((n, t) => n + tiers[t], 0);
    // the lifetime house count can hold wins older than the per-difficulty one
    const all = Math.max(sum, s.houseWins[house] ?? 0);
    return { house, wins: tier ? tiers[tier] : all, tiers, coin: s.houseCoin[house] ?? 0, best: s.houseBestTime[house] ?? 0, place: 0 };
  });
  rows.sort((a, b) => b.wins - a.wins || b.coin - a.coin);
  rows.forEach((r, i) => {
    const prev = rows[i - 1];
    r.place = prev && prev.wins === r.wins && prev.coin === r.coin ? prev.place : i + 1;
  });
  return rows;
}
