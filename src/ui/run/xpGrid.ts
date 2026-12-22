/** Smallest cell height (gap included) each column count may use, 1 column first. */
const MIN_H = [66, 50, 42, 38];
/** Tallest cell, so a few boxes don't stretch over the whole screen. */
const MAX_H = [68, 64, 58, 54];

/**
 * How `n` boxes share a space `viewH` tall without scrolling: the fewest
 * columns that keep the boxes readable. Past 4 columns' worth they get lower.
 */
export function xpGrid(n: number, viewH: number): { cols: number; cellH: number } {
  for (let i = 0; i < MIN_H.length; i++) {
    const cols = i + 1;
    const h = viewH / Math.ceil(n / cols);
    if (h >= MIN_H[i] || cols === MIN_H.length) return { cols, cellH: Math.min(MAX_H[i], h) };
  }
  return { cols: 1, cellH: MAX_H[0] };
}
