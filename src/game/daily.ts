// Daily Challenge (Khen 2026-12-18): one shared run a day. Pure rules here
// (dates, seed, streak, COIN); numbers live in data/config.json "daily".
// No saves and no drawing: meta.ts keeps the DailyState, run.ts builds the run.

import configJson from '../../data/config.json';

export interface DailyConfig {
  /** One draft round per entry: a 2-rune spell or a Grand Spell. */
  draft: ('normal' | 'grand')[];
  offers: number;
  /** Steps on each year's map, boss included. */
  rows: number;
  coin_mult: number;
  streak_pct: number;
  streak_max_pct: number;
}

export const DAILY = (configJson as unknown as { daily: DailyConfig }).daily;

/** What the device remembers about Daily Challenges. */
export interface DailyState {
  /** Date of the last daily win ("2026-12-18"). */
  last?: string;
  /** Daily wins on days in a row, ending on `last` (0 after a loss). */
  streak: number;
  best: number;
  wins: number;
  /** Tries (wins and losses) on `triedOn`, for the panel's "try 2" line. */
  tries?: number;
  triedOn?: string;
}

export const NO_DAILY: DailyState = { streak: 0, best: 0, wins: 0 };

/** A date as "YYYY-MM-DD" in the phone's own time zone (the challenge changes at local midnight). */
export function dayKey(d: Date = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The day before a "YYYY-MM-DD" key. */
export function dayBefore(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1, 12));
}

/** The run seed for a date: the same number for every player. */
export function dailySeed(key: string): number {
  let h = 2166136261;
  for (const ch of `peak-daily-${key}`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 1e9;
}

/** Today's challenge is already won (the Daily button is locked until tomorrow). */
export function wonOn(s: DailyState, today: string): boolean {
  return s.last === today;
}

/** The streak as it stands today: gone once a day was missed. */
export function liveStreak(s: DailyState, today: string): number {
  return s.last === today || s.last === dayBefore(today) ? s.streak : 0;
}

/** The streak a win on `day` makes. */
export function streakAfterWin(s: DailyState, day: string): number {
  if (s.last === day) return s.streak;
  return s.last === dayBefore(day) ? s.streak + 1 : 1;
}

/** Extra COIN % a win with this streak (today counted) gets. */
export function streakBonusPct(streak: number): number {
  return Math.min(DAILY.streak_max_pct, Math.max(0, streak) * DAILY.streak_pct);
}

/** COIN multiplier for a finished daily run (losses pay the plain Normal rate). */
export function dailyCoinMult(won: boolean, streak: number): number {
  return won ? DAILY.coin_mult * (1 + streakBonusPct(streak) / 100) : 1;
}

/** The state after a daily run on `day` ends. */
export function afterDaily(s: DailyState, day: string, won: boolean): DailyState {
  const tries = (s.triedOn === day ? s.tries ?? 0 : 0) + 1;
  if (!won) return { ...s, streak: 0, tries, triedOn: day };
  const streak = streakAfterWin(s, day);
  return { ...s, last: day, streak, best: Math.max(s.best, streak), wins: s.wins + (s.last === day ? 0 : 1), tries, triedOn: day };
}
