// Run history filters (Khen 2026-12-14): the History page's Runs tab shows
// every finished run and can narrow them to one house, one origin, or both.

import { HOUSES, ORIGINS } from './data';
import type { RunRecord } from './meta';

/** Which runs the Runs tab shows: null = every house / every origin. */
export interface RunFilter {
  house: string | null;
  origin: string | null;
}

/** The runs that match a filter, newest first. */
export function filterRuns(runs: RunRecord[], f: RunFilter): RunRecord[] {
  return runs.filter((r) => (!f.house || r.house === f.house) && (!f.origin || r.origin === f.origin));
}

/** The line above the list: how many runs the filter shows and how they went. */
export function runSummary(runs: RunRecord[], all: number, f: RunFilter, coin: number): string {
  if (!all) return 'No finished runs yet. Your runs show up here when they end.';
  const who = [f.origin ? ORIGINS[f.origin]?.name : '', f.house ? HOUSES[f.house]?.name : ''].filter(Boolean).join(' ');
  if (!runs.length) return `No runs as ${who} yet.`;
  const wins = runs.filter((r) => r.won).length;
  const best = runs.reduce((b, r) => Math.max(b, r.floors), 0);
  const line = `${runs.length} run${runs.length === 1 ? '' : 's'} · ${wins} won · best ${best} floors`;
  return who ? `${who}: ${line}` : `${line} · ${coin} COIN to spend`;
}
