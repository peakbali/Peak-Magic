// Portal damage math (Hollow Door doc section 10, Khen 2026-12-14). Pure:
// no saves, no drawing. Numbers live in data/config.json "portal".

import configJson from '../../data/config.json';
import type { Tier } from './meta';

interface PortalConfig {
  hp: number;
  tier: Record<Tier, number>;
  old_win_hit: number;
  hints: number[];
}

export const PORTAL = (configJson as unknown as { portal: PortalConfig }).portal;

/** Corrupted mode numbers: foes get Nightmare stats x hp / armor / dmg, Cleverdore x boss_*; COIN x coin. */
export const CORRUPTED = (configJson as unknown as { corrupted: { hp: number; armor: number; dmg: number; boss_hp: number; boss_armor: number; boss_dmg: number; coin: number; levels: number[] } }).corrupted;

/** Corrupted levels (Khen 2026-12-17): 1 Corrupted, 2 Corrupted II, 3 Corrupted III. */
export const CORRUPTED_LEVELS = CORRUPTED.levels.length;

/** A Corrupted level, clamped to 1..CORRUPTED_LEVELS (missing = 1, old saves). */
export function corruptedLevel(level: number | undefined): number {
  const n = Math.floor(Number(level) || 1);
  return Math.max(1, Math.min(CORRUPTED_LEVELS, n));
}

/** How much harder a Corrupted level is than Corrupted I (config corrupted.levels: 1, 1.2, 1.5). */
export function corruptedMult(level: number | undefined): number {
  return CORRUPTED.levels[corruptedLevel(level) - 1] ?? 1;
}

/** "Corrupted", "Corrupted II", "Corrupted III". */
export function corruptedName(level: number | undefined): string {
  const l = corruptedLevel(level);
  return l === 1 ? 'Corrupted' : `Corrupted ${'I'.repeat(l)}`;
}

/** One win's blow to the Portal, with its parts (shown on the end report). */
export interface PortalStrike {
  /** Biggest single damage dealt that run. */
  hit: number;
  /** Difficulty multiplier (Easy 0.5 ... Nightmare 2). */
  tierMult: number;
  /** Portal damage: hit x difficulty, rounded. */
  dmg: number;
  /** Portal HP before and after this win. */
  before: number;
  after: number;
  /** Story scene this win plays after the Graduation scene (hollow_door key), if any. */
  scene?: string;
}

export function tierMult(tier: Tier | undefined): number {
  return PORTAL.tier[tier ?? 'normal'] ?? 1;
}

/** Portal damage of one win: biggest hit x difficulty (run time doesn't count, Khen 2026-12-23). */
export function portalDamage(hit: number, tier: Tier | undefined): { hit: number; tierMult: number; dmg: number } {
  const h = Math.max(0, Math.round(hit || 0));
  const d = tierMult(tier);
  return { hit: h, tierMult: d, dmg: Math.round(h * d) };
}
