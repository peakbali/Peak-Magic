// Google Play's own rating card, asked for after a won run (Android app only).
//
// Google's rules (developer.android.com/guide/playcore/in-app-review):
//  - nothing may be asked before the card ("Do you like the game?"), and no
//    button may open it: the game just asks Google, on its own, at a good moment;
//  - nothing may cover the card, and rating is never rewarded;
//  - Google decides whether the card really shows (it limits how often, and
//    skips players who already rated) and never tells the app.
// So nothing in the game may depend on it, and the game never mentions it.

const KEY = 'peak-magic-review-asked';

/** Google limits the card to about once a month, so asking more often is pointless. */
export const REVIEW_GAP_DAYS = 30;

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

function askedAt(): number {
  try {
    return Number(localStorage.getItem(KEY)) || 0;
  } catch {
    return 0;
  }
}

/** True when this device was not asked in the last REVIEW_GAP_DAYS days. */
export function reviewDue(now = Date.now()): boolean {
  const at = askedAt();
  // a date in the future means the phone's clock was changed: ask again
  return at > now || now - at >= REVIEW_GAP_DAYS * 86_400_000;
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
