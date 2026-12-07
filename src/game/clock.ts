// Run timer: how long a run has been played, for the end-of-run report.
//
// Counts play time, not wall-clock time: the clock only runs while a run
// screen is open and the app is visible. It is added into run.time in small
// steps (every few seconds and on every save), and a step longer than
// MAX_STEP is cut short, so a phone that slept or a tab left in the
// background without a visibility event barely adds anything.

import type { RunState } from './run';

/** Longest gap between two ticks that still counts in full (ms). */
export const MAX_STEP = 30_000;

/** When the clock last counted, or 0 while it is paused. */
let mark = 0;

/** Starts (or restarts) counting from now. */
export function clockResume(now = Date.now()): void {
  mark = now;
}

/** Adds the time since the last tick to the run, then stops counting. */
export function clockPause(run: RunState | null, now = Date.now()): void {
  clockTick(run, now);
  mark = 0;
}

/** Adds the time since the last tick to the run's play time. */
export function clockTick(run: RunState | null, now = Date.now()): void {
  if (!mark) return;
  if (run) run.time = (run.time ?? 0) + Math.max(0, Math.min(now - mark, MAX_STEP));
  mark = now;
}

export function clockRunning(): boolean {
  return mark !== 0;
}

/** Play time as "42m 07s" or "1h 05m 30s". */
export function formatPlayTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}h ${String(m).padStart(2, '0')}m ${sec}s` : `${m}m ${sec}s`;
}
