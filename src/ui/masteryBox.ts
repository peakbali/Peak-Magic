import { Container, Graphics } from 'pixi.js';
import type { CardDef } from '../game/types';
import { MASTERY_BLUE, masteryCardText, masteryPips } from '../game/mastery';
import { richBody } from './richText';
import { C } from './theme';

/**
 * The Mastery box under a zoomed-in card: "Mastery M3 ●●●○○…" then the passive
 * in the Library's blue wording ("M3 - 15% chance to …", or "Next: M1 - …" at M0),
 * on a dark plate. Centred on x = 0, top at y = 0. Ignores taps.
 */
export function masteryBox(def: CardDef, level: number, width: number): Container {
  const box = new Container();
  box.eventMode = 'none';
  const head = richBody(`Mastery M${level}  ${masteryPips(level)}`, 15, C.text, { wordWrapWidth: width, align: 'center', lineHeight: 20 });
  head.pivot.x = width / 2;
  const line = richBody(masteryCardText(def, level), 15, MASTERY_BLUE, { wordWrapWidth: width, align: 'center', lineHeight: 20 });
  line.pivot.x = width / 2;
  line.y = head.height + 2;
  // a dark plate so the lines read over the hand behind them
  const plate = new Graphics()
    .roundRect(-width / 2 - 10, -6, width + 20, line.y + line.height + 12, 10)
    .fill({ color: 0x120c08, alpha: 0.9 })
    .stroke({ width: 1.5, color: C.gold, alpha: 0.6 });
  box.addChild(plate, head, line);
  return box;
}
