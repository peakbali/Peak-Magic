// The phone's back button (Android back, browser back, back swipe).
//
// The game is one page, so a plain back would leave it and show a blank page.
// main.ts keeps one extra history entry in place and calls handleBack() on
// every back instead: the newest open overlay that registered a handler with
// onBack() closes, or, with none open, the screen's own back runs (the map
// opens the pause menu). Back never leaves the game.

import type { Container } from 'pixi.js';

interface Entry {
  owner: Container;
  fn: () => void;
}

const stack: Entry[] = [];

/**
 * Back closes this overlay while it is on screen. The entry goes away by
 * itself once `owner` is destroyed, detached or stops taking taps (closing).
 * Pass a no-op for a choice back must not skip, so back does nothing there.
 */
export function onBack(owner: Container, fn: () => void): void {
  stack.push({ owner, fn });
}

function live(o: Container): boolean {
  if (o.destroyed || o.eventMode === 'none') return false;
  let p: Container | null = o;
  while (p) {
    if (p.destroyed || !p.visible) return false;
    if (!p.parent) return p.label === 'stage';
    p = p.parent;
  }
  return false;
}

/** Runs the newest live overlay's back; false when no overlay is open. */
export function closeTopOverlay(): boolean {
  for (let i = stack.length - 1; i >= 0; i--) {
    const e = stack[i];
    if (!live(e.owner)) {
      stack.splice(i, 1);
      continue;
    }
    e.fn();
    return true;
  }
  return false;
}
