import { describe, expect, it } from 'vitest';
import { BACK_DEPTH, installBackKey } from '../src/backKey';

/**
 * A page's history as Chrome keeps it, with the history manipulation
 * intervention: an entry is skipped by the back button when the page pushed
 * another entry on top of it without a tap; a tap clears that again.
 */
class FakeTab {
  entries: { state: unknown; skip: boolean }[] = [{ state: null, skip: false }];
  index = 0;
  activated = false;
  left = false;
  private listeners: Record<string, ((e: { state: unknown }) => void)[]> = {};
  readonly history = {
    tab: this,
    get state(): unknown {
      return this.tab.entries[this.tab.index].state;
    },
    pushState(state: unknown): void {
      const t = this.tab;
      if (!t.activated) t.entries[t.index].skip = true;
      t.entries.splice(t.index + 1);
      t.entries.push({ state, skip: false });
      t.index++;
    },
  };
  addEventListener(type: string, fn: (e: { state: unknown }) => void): void {
    (this.listeners[type] ??= []).push(fn);
  }
  /** A tap: the page gets a user activation for the events it fires. */
  tap(): void {
    this.activated = true;
    for (const e of this.entries) e.skip = false;
    for (const ev of ['pointerup', 'touchend', 'click']) for (const fn of this.listeners[ev] ?? []) fn({ state: null });
    this.activated = false;
  }
  /** The browser's back button: skips skippable entries, may leave the page. */
  back(): void {
    let i = this.index - 1;
    while (i >= 0 && this.entries[i].skip) i--;
    if (i < 0) {
      this.left = true;
      return;
    }
    this.index = i;
    for (const fn of this.listeners.popstate ?? []) fn({ state: this.entries[i].state });
  }
}

const setup = () => {
  const tab = new FakeTab();
  let backs = 0;
  installBackKey(() => {
    backs++;
    return true;
  }, tab as unknown as Window);
  return { tab, backs: () => backs };
};

describe('phone back button', () => {
  it('stays in the game for many backs in a row after a tap', () => {
    const { tab, backs } = setup();
    tab.tap();
    for (let i = 0; i < BACK_DEPTH - 1; i++) tab.back();
    expect(tab.left).toBe(false);
    expect(backs()).toBe(BACK_DEPTH - 1);
  });

  it('refills after each tap, so back never runs out while playing', () => {
    const { tab, backs } = setup();
    for (let round = 0; round < 20; round++) {
      tab.tap();
      tab.back();
      tab.back();
      tab.back();
    }
    expect(tab.left).toBe(false);
    expect(backs()).toBe(60);
  });

  it('stays in the game on a back before any tap', () => {
    const { tab, backs } = setup();
    // the page itself was not pushed over by a tap, so Chrome may skip it;
    // the one entry pushed at start still catches the first back
    tab.entries.unshift({ state: null, skip: false }); // the page before the game
    tab.index++;
    tab.back();
    expect(tab.left).toBe(false);
    expect(backs()).toBe(1);
  });

  it('ignores the forward button', () => {
    const { tab, backs } = setup();
    tab.tap();
    tab.back();
    expect(backs()).toBe(1);
    tab.index++;
    // forward re-enters a deeper entry: not a back
    (tab as unknown as { listeners: Record<string, ((e: { state: unknown }) => void)[]> }).listeners.popstate[0]({ state: tab.entries[tab.index].state });
    expect(backs()).toBe(1);
  });
});
