import { Container, Graphics } from 'pixi.js';
import type { CardDef } from '../game/types';
import { MASTERY, MASTERY_BLUE, canHaveMastery, masteryText, masteryXpBar, masteryXpNeed } from '../game/mastery';
import { bodyText } from './theme';
import { richBody } from './richText';
import { familiarXpBar } from '../game/familiarEvo';
import { C } from './theme';

/**
 * The Mastery box under a zoomed-in card: only what the current level does
 * ("Start of turn: 15% chance to …"; the card itself shows "M3"), on a dark
 * plate. Null at M0, where there is nothing to show yet; the next level and the
 * XP bar live in the Library. Centred on x = 0, top at y = 0. Ignores taps.
 */
export function masteryBox(def: CardDef, level: number, width: number): Container | null {
  if (level <= 0 || !canHaveMastery(def)) return null;
  const box = new Container();
  box.eventMode = 'none';
  const line = richBody(masteryText(def, level), 15, MASTERY_BLUE, { wordWrapWidth: width, align: 'center', lineHeight: 20 });
  line.pivot.x = width / 2;
  // a dark plate so the line reads over the hand behind it
  const plate = new Graphics()
    .roundRect(-width / 2 - 10, -6, width + 20, line.height + 12, 10)
    .fill({ color: 0x120c08, alpha: 0.9 })
    .stroke({ width: 1.5, color: C.gold, alpha: 0.6 });
  box.addChild(plate, line);
  return box;
}

/** Gold while filling, green when full. */
const XP_FILL = 0xe8b64a;
const XP_FULL = 0x7fd67a;

/**
 * The Mastery XP bar toward the next level: a rounded tube that fills within
 * this level's step, "XP 3 / 4" beside it ("XP ready" once full). Centred on
 * x = 0, top at y = 0. Ignores taps.
 */
export function masteryXpBarView(xp: number, level: number, width: number): Container {
  const b = masteryXpBar(xp, level);
  let ready = 0;
  while (level + ready < MASTERY.max_level && xp >= masteryXpNeed(level + ready)) ready++;
  return xpTube(b, ready > 1 ? `XP ${b.have} · ${ready} levels ready` : b.full ? `XP ${b.have} / ${b.need} · ready` : `XP ${b.have} / ${b.need}`, width);
}

/** A familiar's evolution XP bar toward its next stage (Bestiary), same look as the Mastery bar. */
export function familiarXpBarView(xp: number, unlocked: number, width: number): Container {
  const b = familiarXpBar(xp, unlocked);
  return xpTube(b, b.full ? `XP ${b.have} / ${b.need} · ready` : `XP ${b.have} / ${b.need}`, width);
}

/** The tube and its label for an XP bar (fill 0-1, full turns it green). */
function xpTube(b: { fill: number; full: boolean }, text: string, width: number): Container {
  const c = new Container();
  c.eventMode = 'none';
  const label = bodyText(text, 13, b.full ? XP_FULL : C.text, { fontWeight: '600' });
  const tubeW = Math.max(60, width - label.width - 12);
  const h = 12;
  const left = -(tubeW + 12 + label.width) / 2;
  const tube = new Graphics().roundRect(left, 2, tubeW, h, h / 2).fill({ color: 0x000000, alpha: 0.55 }).stroke({ width: 1.5, color: C.gold, alpha: 0.7 });
  c.addChild(tube);
  if (b.fill > 0) {
    const fw = Math.max(h, tubeW * b.fill);
    c.addChild(new Graphics().roundRect(left, 2, fw, h, h / 2).fill({ color: b.full ? XP_FULL : XP_FILL }));
  }
  label.position.set(left + tubeW + 12, (h + 4 - label.height) / 2);
  c.addChild(label);
  return c;
}
