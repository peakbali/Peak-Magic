// COIN leaderboard (Khen 2026-12-28): players ranked by all the COIN they ever
// earned by playing (stats.coinRank: spending never lowers it, ad COIN never
// raises it). Google Play Games keeps the scores and draws the ranking page.
// Play Store app only; the web build has no backend and no button.

import { signInCloud } from './cloud';
import { logError } from './crash';
import { meta } from './game/meta';

/** The leaderboard's ID in Play Console. Empty = no button, nothing is sent. */
export const LEADERBOARD_ID = 'CgkIi_mf9OESEAIQAw';

/** The Android side (LeaderboardPlugin.java), or a fake in tests. */
export interface BoardBackend {
  /** False when the player isn't signed in to Play Games. */
  submit(o: { id: string; score: number }): Promise<{ ok: boolean }>;
  /** Opens Google's ranking page. False when the player isn't signed in. */
  show(o: { id: string }): Promise<{ ok: boolean }>;
}

let backend: BoardBackend | null = null;
let board = '';
/** The best score Google took since the app started. */
let sent = 0;

/** Sets the Android side (null = none); tests use a fake. */
export function setBoardBackend(b: BoardBackend | null, id = LEADERBOARD_ID): void {
  backend = b;
  board = id;
  sent = 0;
}

/** The title shows the button. */
export function boardOpen(): boolean {
  return !!backend && !!board;
}

/** Sends the player's COIN if it grew. Google keeps the best one, so sending again is harmless. Never rejects. */
export async function sendScore(): Promise<void> {
  if (!backend || !board) return;
  const score = Math.floor(meta().stats.coinRank);
  if (score <= sent) return;
  try {
    if ((await backend.submit({ id: board, score })).ok) sent = Math.max(sent, score);
  } catch {
    // offline: the next title screen tries again
  }
}

/** The button: signs in first if needed. False when the page couldn't open. */
export async function openBoard(): Promise<boolean> {
  if (!backend || !board) return false;
  try {
    await sendScore();
    if ((await backend.show({ id: board })).ok) return true;
    if (!(await signInCloud())) return false;
    await sendScore();
    return (await backend.show({ id: board })).ok;
  } catch (e) {
    logError('leaderboard not opened', e);
    return false;
  }
}

/** At startup: Google Play Games in the Android app; ?mockboard on the dev server shows the button. */
export function setupBoard(native: boolean): void {
  if (import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).has('mockboard')) {
    return setBoardBackend({ submit: async () => ({ ok: true }), show: async () => ({ ok: true }) }, 'mock');
  }
  if (!native) return;
  const plugin = import('@capacitor/core').then(({ registerPlugin }) => {
    const p = registerPlugin<BoardBackend>('Leaderboard');
    // wrapped: a plugin proxy answers to `then` too, so a promise can't carry it bare
    return { p };
  });
  setBoardBackend({
    submit: async (o) => (await plugin).p.submit(o),
    show: async (o) => (await plugin).p.show(o),
  });
}
