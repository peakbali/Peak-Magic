// Phone vibration: a short buzz on big hits, spell crafting and familiar evolution (Khen, 2026-12-25).
//
// - Uses the browser's navigator.vibrate, which also works inside the Android app
//   (its manifest needs the VIBRATE permission). iPhones have no such API, so
//   there nothing buzzes and Settings leaves the switch out.
// - On unless switched off in Settings; saved in localStorage.

const KEY = 'peak-magic-vibration';

/** Milliseconds on, off, on... Much under 25 ms is not felt on many phones. */
const PATTERNS = {
  /** A big hit on the enemy. */
  hit: [35],
  /** A big hit on you: longer, so it feels different. */
  hurt: [80],
  spell: [25, 50, 45],
  grand: [30, 50, 30, 50, 110],
  evolve: [40, 60, 140],
} as const;
export type Buzz = keyof typeof PATTERNS;

let on = load();

function load(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export const canVibrate = (): boolean => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export const vibrationOn = (): boolean => on;

export function setVibration(value: boolean): void {
  on = value;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* not saved, still applied */
  }
  // stops a buzz that is still running
  if (!on && canVibrate()) navigator.vibrate(0);
}

export function buzz(kind: Buzz): void {
  if (on && canVibrate()) navigator.vibrate([...PATTERNS[kind]]);
}

/** Big enough to feel: 12+ damage, or 3+ that takes a quarter of the target's full HP. */
export function isBigHit(hpLoss: number, maxHp: number): boolean {
  return hpLoss >= 12 || (hpLoss >= 3 && hpLoss >= maxHp / 4);
}
