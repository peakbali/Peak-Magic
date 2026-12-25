// Familiar evolution (Khen 2026-12-15): Base -> PRO evolution -> MAX evolution.
//
// Unlocked forever in the Bestiary, one stage at a time: the familiar's XP bar
// (fights and won runs while holding it) must be full, then COIN buys the stage. In a run
// a familiar always starts Base and moves up one stage at each Year change, up
// to the highest stage unlocked. Numbers in data/config.json
// "familiar_evolution"; stage effects in data/familiars.json pro/max.
// Pure rules only: saving lives in meta.ts.

import configJson from '../../data/config.json';
import type { FamiliarStage } from './types';

interface FamiliarEvoConfig {
  /** COIN for PRO, then MAX. */
  cost: number[];
  /** Total XP needed before PRO, then MAX, can be bought. */
  xp_total: number[];
  /** XP the familiar you hold gets for each fight won, by difficulty (and "corrupted"). */
  xp_per_fight: Record<string, number>;
  /** XP the familiar you hold gets for a won run, by difficulty (and "corrupted"). */
  xp_per_win: Record<string, number>;
}

export const FAMILIAR_EVO = (configJson as unknown as { familiar_evolution: FamiliarEvoConfig }).familiar_evolution;

/** The highest stage (MAX). */
export const FAMILIAR_MAX_STAGE: FamiliarStage = 2;

/**
 * Stage colours (Khen 2026-12-21): Base yellow, PRO blue, MAX red. Each form has its
 * own name (data/familiars.json pro.name / max.name) and the stage shows as the
 * colour of that name plus its painted emblem (stageSymbol in ui/familiarArt.ts,
 * Khen 2026-12-25): no "PRO" / "MAX" labels, no stars.
 */
export const STAGE_COLOR = [0xffd447, 0x5cb8ff, 0xff5c4d] as const;

/** The name colour for a familiar stage. */
export function stageColor(stage: number): number {
  return STAGE_COLOR[Math.max(0, Math.min(2, stage))];
}

/** COIN for the stage after `unlocked` (Infinity at MAX). */
export function familiarEvoCost(unlocked: number): number {
  return FAMILIAR_EVO.cost[unlocked] ?? Infinity;
}

/** Total XP needed before the stage after `unlocked` can be bought (Infinity at MAX). */
export function familiarXpNeed(unlocked: number): number {
  return FAMILIAR_EVO.xp_total[unlocked] ?? Infinity;
}

/** XP for each fight won with your familiar, by difficulty. */
export function familiarXpPerFight(tier: string = 'normal', corrupted = false): number {
  return (corrupted ? FAMILIAR_EVO.xp_per_fight.corrupted : FAMILIAR_EVO.xp_per_fight[tier]) ?? 0;
}

/** XP for a won run with your familiar, by difficulty. */
export function familiarXpPerWin(tier: string = 'normal', corrupted = false): number {
  return (corrupted ? FAMILIAR_EVO.xp_per_win.corrupted : FAMILIAR_EVO.xp_per_win[tier]) ?? 0;
}

/** The XP bar toward the next stage: XP so far (total), XP needed (total), fill 0-1 within this step, and full. */
export function familiarXpBar(xp: number, unlocked: number): { have: number; need: number; fill: number; full: boolean } {
  const need = familiarXpNeed(unlocked);
  if (!Number.isFinite(need)) return { have: xp, need: xp, fill: 1, full: true };
  const prev = unlocked > 0 ? familiarXpNeed(unlocked - 1) : 0;
  const fill = need > prev ? Math.max(0, Math.min(1, (xp - prev) / (need - prev))) : 1;
  return { have: xp, need, fill, full: xp >= need };
}

/** At a Year change: one stage up, never past the highest unlocked. */
export function evolveAtYear(stage: number, unlocked: number): FamiliarStage {
  return Math.max(stage, Math.min(stage + 1, unlocked, FAMILIAR_MAX_STAGE)) as FamiliarStage;
}
