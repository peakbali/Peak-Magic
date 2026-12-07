// Keeps the phone's back button inside the game.
//
// Browser / installed web app: the game is one page, so a plain back would
// leave it (a blank page, or the app closes). A small stack of extra history
// entries sits on top of the page, and every back pops one of them and runs
// `onBack` instead.
//
// Chrome skips history entries a page adds without a tap ("history
// manipulation intervention"), so entries pushed right after a back are
// skipped by the next back and a second back in a row left the game. Entries
// are now only added on a real tap or key press, several at a time, so
// several backs in a row all stay in the game. Only when the stack is empty
// (no tap since the page opened) is one entry added without a tap.
//
// Android app (Capacitor): the system back button never touches web history,
// it closed the app. The App plugin's backButton event runs `onBack` instead.

/** Extra history entries kept above the page: this many backs in a row stay in the game. */
export const BACK_DEPTH = 6;

interface HistoryLike {
  readonly state: unknown;
  pushState(data: unknown, unused: string): void;
}

/** How many of our extra entries are below (and including) the current one. */
export function depthOf(state: unknown): number {
  const d = (state as { peakMagic?: unknown } | null)?.peakMagic;
  return typeof d === 'number' && d > 0 ? d : 0;
}

/** Pushes entries until the current one is `BACK_DEPTH` deep. */
export function topUp(h: HistoryLike, depth = BACK_DEPTH): void {
  for (let d = depthOf(h.state) + 1; d <= depth; d++) h.pushState({ peakMagic: d }, '');
}

/**
 * Wires the browser's back (popstate) and the Android app's back button to
 * `onBack`, which returns false when nothing on screen took the back (the
 * title screen): the Android app then goes to the background, like other
 * apps. Returns the popstate handler (for tests).
 */
export function installBackKey(onBack: () => boolean, win: Window = window): (e: { state: unknown }) => void {
  const h = win.history;
  let depth = depthOf(h.state);
  // first entry: no tap yet, so the browser may skip it, but it is all we can do
  if (depth === 0) {
    h.pushState({ peakMagic: 1 }, '');
    depth = 1;
  }
  // refill on every tap or key: these entries are never skipped
  const refill = (): void => {
    if (depthOf(h.state) >= BACK_DEPTH) return;
    topUp(h);
    depth = BACK_DEPTH;
  };
  for (const ev of ['pointerup', 'touchend', 'click', 'keydown']) win.addEventListener(ev, refill, true);

  const onPop = (e: { state: unknown }): void => {
    const now = depthOf(e.state);
    const forward = now > depth;
    depth = now;
    if (depth === 0) {
      // back to the page itself: put one entry back so the next back stays too
      h.pushState({ peakMagic: 1 }, '');
      depth = 1;
    }
    // the browser's forward button is not a back
    if (!forward) onBack();
  };
  win.addEventListener('popstate', (e) => onPop(e));

  // the Android app: its back button never reaches web history
  const cap = (win as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) {
    void import('@capacitor/app')
      .then(({ App }) => App.addListener('backButton', () => {
          if (!onBack()) void App.minimizeApp();
        }))
      .catch((err) => console.error('back button hookup failed', err));
  }
  return onPop;
}
