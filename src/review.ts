// Google Play's own rating card, asked for once, after the player's first won
// run (Android app only; Khen 2026-12-27: once, then never again).
//
// Google's rules (developer.android.com/guide/playcore/in-app-review):
//  - nothing may be asked before the card ("Do you like the game?"), and no
//    button may open it: the game just asks Google, on its own, at a good moment;
//  - nothing may cover the card, and rating is never rewarded;
//  - Google decides whether the card really shows, and never tells the app
//    whether it did or whether the player rated.
// So nothing in the game may depend on it, and the game never mentions it.

const KEY = 'peak-magic-review-asked';

/** Time for the House Cup to settle before the card slides up. */
const DELAY_MS = 1500;

/** Asks Google for the card. Rejects when Play can't (offline, or not installed from Play). */
type Asker = () => Promise<void>;

let asker: Asker | null = null;

/** Sets how the card is asked for (null = never); tests use a fake. */
export function setReviewAsker(a: Asker | null): void {
  asker = a;
}

/** At startup: the real card in the Android app, nothing on the web. */
export function setupReview(native: boolean): void {
  if (!native) return;
  setReviewAsker(async () => {
    const { InAppReview } = await import('@capacitor-community/in-app-review');
    await InAppReview.requestReview();
  });
}

/** True until the card has been asked for once on this device. */
export function reviewDue(): boolean {
  try {
    return localStorage.getItem(KEY) === null;
  } catch {
    // nothing can be remembered here, so never ask rather than ask every time
    return false;
  }
}

/**
 * Call when the last screen after a won run is open. `stillThere` is checked
 * after the short wait, so the card never lands on a player who moved on.
 * Never rejects.
 */
export async function askForReview(stillThere: () => boolean): Promise<void> {
  if (!asker || !reviewDue()) return;
  await new Promise((r) => setTimeout(r, DELAY_MS));
  if (!stillThere()) return;
  try {
    await asker();
    localStorage.setItem(KEY, String(Date.now()));
  } catch (e) {
    // not saved as asked, so the next win tries again
    console.warn('[review] not available', e);
  }
}
