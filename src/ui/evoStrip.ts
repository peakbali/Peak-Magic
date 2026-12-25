// The levels a card can still reach, as real cards side by side in a strip that
// scrolls sideways (Khen 2026-12-23 in the Library, 2026-12-25 in battle).

import { CARD_SIZE, cardSprite } from './run/kit';
import { HScrollBox } from './run/widgets';
import { C, bodyText } from './theme';

const GAP = 12;
/** Room under the cards for the level name and the scroll bar. */
const FOOT = 36;

/** How tall a strip of cards `cw` wide is. */
export const evoStripHeight = (cw: number): number => (CARD_SIZE.h * cw) / CARD_SIZE.w + FOOT;

/**
 * How far down the explanations above a close-up card may reach before the card
 * would get too small to read. The ones past it are left out: an icon on the card
 * still explains itself when tapped, and the rest is spelled out in the card's text.
 */
export const evoPanelsEnd = (H: number, under: number): number => H - 8 - evoStripHeight(90) - under - 14 - CARD_SIZE.h * 0.42;

/**
 * Fits a close-up card and the strip under it on one screen: the card gets what
 * is left between `top` and the strip, less `under` for the lines below the card.
 * On a short screen the strip's cards shrink first, then the big one.
 * `y` is the big card's centre.
 */
export function evoDock(H: number, top: number, under: number, maxScale: number): { cw: number; scale: number; y: number; stripY: number } {
  const room = (cw: number): number => H - 8 - evoStripHeight(cw) - under - top;
  const cw = [128, 104, 90].find((w) => room(w) >= CARD_SIZE.h * 0.5) ?? 90;
  const scale = Math.max(0.36, Math.min(maxScale, room(cw) / CARD_SIZE.h));
  const stripY = H - 8 - evoStripHeight(cw);
  const half = (CARD_SIZE.h * scale) / 2;
  return { cw, scale, stripY, y: Math.min(Math.max(top + half, H * 0.4), stripY - under - half) };
}

/**
 * `levels`: [deck id, label] pairs (see levelsAhead). `cw`: card width.
 * `mastery`: the level printed on the cards (default: the saved one).
 * Too few cards to fill the strip sit in its middle when `center` is set.
 */
export function evoStrip(levels: [string, string][], w: number, cw: number, onTap: (id: string) => void, opts: { mastery?: number; center?: boolean } = {}): HScrollBox {
  const sc = cw / CARD_SIZE.w;
  const ch = CARD_SIZE.h * sc;
  const strip = new HScrollBox(w, ch + FOOT, 8);
  strip.label = 'evoStrip';
  // the end of a swipe is not a tap on what is behind the strip
  strip.on('pointertap', (e) => e.stopPropagation());
  const total = levels.length * (cw + GAP) - GAP;
  const x0 = opts.center ? Math.max(0, (w - total) / 2) : 0;
  levels.forEach(([id, label], i) => {
    const v = cardSprite(id, sc, opts.mastery);
    v.position.set(x0 + i * (cw + GAP) + cw / 2, ch / 2);
    v.eventMode = 'static';
    v.cursor = 'pointer';
    v.on('pointertap', (e) => {
      e.stopPropagation();
      if (!strip.dragged()) onTap(id);
    });
    const t = bodyText(label, 14, C.gold, { fontWeight: '600' });
    t.eventMode = 'none';
    t.anchor.set(0.5, 0);
    t.position.set(v.x, ch + 6);
    strip.inner.addChild(v, t);
  });
  strip.setContentWidth(total);
  return strip;
}
