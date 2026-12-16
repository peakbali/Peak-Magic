// The small gold "ready to upgrade" chevron (Khen 2026-12-16): sits on the bottom
// right of a Library card / top right of a Bestiary familiar tile when its next
// Mastery level / evolution stage has enough XP and the COIN is there.
// Art: src/art/ui/icon_upgrade.webp (Khen's chevron, magenta keyed out).

import { Container, Sprite } from 'pixi.js';
import { T, has } from './assets';

/** The chevron, centred on (0, 0), `size` units across. Never takes taps. */
export function upgradeArrow(size: number): Container {
  const c = new Container();
  c.eventMode = 'none';
  c.label = 'upgrade-arrow';
  if (has('icon_upgrade')) {
    const s = new Sprite(T('icon_upgrade'));
    s.anchor.set(0.5);
    s.width = s.height = size;
    c.addChild(s);
  }
  return c;
}
