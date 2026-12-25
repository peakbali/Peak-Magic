// The "End turn?" and "Leave rewards behind?" warnings, switched in Settings
// (Khen, 2026-12-25). On unless switched off; saved in localStorage.

const KEY = 'peak-magic-warnings';

let on = load();

function load(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

export const warningsOn = (): boolean => on;

export function setWarnings(value: boolean): void {
  on = value;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    /* not saved, still applied */
  }
}
