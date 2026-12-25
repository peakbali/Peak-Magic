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
 * `levels`: [deck id, label] pairs (see levelsAhead). `cw`: card width.
 * `mastery`: the level printed on the cards (default: the saved one).
 * Too few cards to fill the strip sit in its middle when `center` is set.
 */
export function evoStrip(levels: [string, string][], w: number, cw: number, onTap: (id: string) => void, opts: { mastery?: number; center?: boolean } = {}): HScrollBox {
  const sc = cw / CARD_SIZE.w;
  const ch = CARD_SIZE.h * sc;
  const strip = new HScrollBox(w, ch + FOOT, 8);
  strip.label = 'evoStrip';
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
