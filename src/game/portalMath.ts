// Portal damage math (Hollow Door doc section 10, Khen 2026-12-14). Pure:
// no saves, no drawing. Numbers live in data/config.json "portal".

import configJson from '../../data/config.json';
import type { Tier } from './meta';

interface PortalConfig {
  hp: number;
  time: [number, number][];
  slow: number;
  tier: Record<Tier, number>;
  old_win_hit: number;
  hints: number[];
}

export const PORTAL = (configJson as unknown as { portal: PortalConfig }).portal;

/** Corrupted mode numbers: foes get Nightmare stats x hp / armor / dmg, Cleverdore x boss_*; COIN x coin. */
export const CORRUPTED = (configJson as unknown as { corrupted: { hp: number; armor: number; dmg: number; boss_hp: number; boss_armor: number; boss_dmg: number; coin: number } }).corrupted;

/** One win's blow to the Portal, with its parts (shown on the end report). */
export interface PortalStrike {
  /** Biggest single damage dealt that run. */
  hit: number;
  /** Run-time multiplier (x3 under 15 minutes ... x0.5 at 30 or more). */
  timeMult: number;
  /** Difficulty multiplier (Easy 0.5 ... Nightmare 2). */
  tierMult: number;
  /** Portal damage: hit x time x difficulty, rounded. */
  dmg: number;
  /** Portal HP before and after this win. */
  before: number;
  after: number;
  /** Story scene this win plays after the Graduation scene (hollow_door key), if any. */
  scene?: string;
}

/** Time multiplier for a run's play time in ms. No time (an old record) counts as x1. */
export function timeMult(ms: number | undefined): number {
  if (!ms || ms <= 0) return 1;
  const min = ms / 60000;
  for (const [under, k] of PORTAL.time) if (min < under) return k;
  return PORTAL.slow;
}

export function tierMult(tier: Tier | undefined): number {
  return PORTAL.tier[tier ?? 'normal'] ?? 1;
}

/** Portal damage of one win. */
export function portalDamage(hit: number, tier: Tier | undefined, ms: number | undefined): { hit: number; timeMult: number; tierMult: number; dmg: number } {
  const h = Math.max(0, Math.round(hit || 0));
  const t = timeMult(ms);
  const d = tierMult(tier);
  return { hit: h, timeMult: t, tierMult: d, dmg: Math.round(h * t * d) };
}
