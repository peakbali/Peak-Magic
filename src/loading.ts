// The loading screen: the starry castle in index.html. It is plain HTML and CSS,
// so it shows before the game's own code has downloaded and its stars keep
// twinkling while that code is busy. Everything here does nothing if it is gone.

/** Fills the loading bar: `p` from 0 to 1. */
export function loadingProgress(p: number): void {
  const bar = document.getElementById('loadbar');
  // the first tenth is there from the start, while the game's code downloads
  if (bar) bar.style.transform = `scaleX(${0.1 + 0.9 * Math.min(1, Math.max(0, p))})`;
}

/** Fades the loading screen out once the first screen is up. Safe to call again. */
export function hideLoading(): void {
  const el = document.getElementById('loading');
  if (!el || el.classList.contains('done')) return;
  el.classList.add('done');
  // removed on a timer, not on transitionend, which never fires in a hidden tab
  setTimeout(() => el.remove(), 600);
}
