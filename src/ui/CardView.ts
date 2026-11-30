import { Container, Graphics, Sprite, Text } from 'pixi.js';
import type { CardInst } from '../game/engine';
import { T, cardArt } from './assets';
import { C, FONT_BODY, FONT_HEAD, numText } from './theme';

export const CARD_W = 440;
export const CARD_H = 632;
const TEXT_RES = 2.2;

const TYPE_LABEL: Record<string, string> = { spell: 'Spell', ward: 'Ward', growth: 'Growth', jinx: 'Jinx' };

/** A card drawn at 440x632 "card units", pivot in the centre. Scale it to size. */
export class CardView extends Container {
  readonly inst: CardInst;
  readonly glow: Graphics;
  readonly dim: Graphics;
  private costText: Text;
  /** Where the hand layout wants this card (the card tweens toward it). */
  home = { x: 0, y: 0, rot: 0, scale: 0.3 };

  constructor(inst: CardInst) {
    super();
    this.inst = inst;
    const d = inst.def;
    const kind = TYPE_LABEL[d.type] ? d.type : 'spell';
    this.pivot.set(CARD_W / 2, CARD_H / 2);

    // soft outer glow made of stacked strokes (cheaper and crisper than a blur filter)
    this.glow = new Graphics();
    for (let i = 0; i < 7; i++) {
      const e = 2 + i * 6;
      this.glow.roundRect(-e, -e, CARD_W + e * 2, CARD_H + e * 2, 30 + e).stroke({ width: 7, color: 0xffffff, alpha: 0.5 * (1 - i / 7) ** 1.5 });
    }
    this.glow.tint = 0x7af6ff;
    this.glow.alpha = 0;
    this.addChild(this.glow);

    const art = new Sprite(cardArt(d.id, kind));
    art.position.set(36, 36);
    art.width = 368;
    art.height = 308;
    this.addChild(art);

    this.addChild(new Sprite(T(`card_frame_${kind}`)));

    const title = new Text({
      text: d.name.toUpperCase(),
      style: {
        fontFamily: FONT_HEAD,
        fontSize: 50,
        fill: 0xfff4d8,
        stroke: { color: 0x1a0806, width: 6, join: 'round' },
        dropShadow: { color: 0x000000, alpha: 0.6, blur: 2, distance: 3, angle: Math.PI / 2 },
        letterSpacing: 1,
      },
      resolution: TEXT_RES,
    });
    title.anchor.set(0.5);
    title.position.set(CARD_W / 2, 336);
    if (title.width > 370) title.scale.set(370 / title.width);
    this.addChild(title);

    const body = new Text({
      text: d.text,
      style: {
        fontFamily: FONT_BODY,
        fontSize: 40,
        fontWeight: '600',
        fill: 0x2a1a0c,
        align: 'center',
        wordWrap: true,
        wordWrapWidth: 300,
        lineHeight: 44,
      },
      resolution: TEXT_RES,
    });
    body.anchor.set(0.5);
    // nudged left: in the hand, the next card overlaps this one's right edge
    body.position.set(CARD_W / 2 - 14, 470);
    if (body.height > 180) body.scale.set(180 / body.height);
    this.addChild(body);

    const type = new Text({
      text: (TYPE_LABEL[d.type] ?? d.type).toUpperCase(),
      style: { fontFamily: FONT_HEAD, fontSize: 28, fill: 0xe0c48a, letterSpacing: 3 },
      resolution: TEXT_RES,
    });
    type.anchor.set(0.5);
    type.position.set(CARD_W / 2, CARD_H - 29);
    this.addChild(type);

    if (d.cost >= 0) {
      const orb = new Sprite(T('cost_orb'));
      orb.anchor.set(0.5);
      orb.position.set(40, 40);
      orb.scale.set(0.95);
      this.addChild(orb);
      this.costText = numText(d.cost, 64);
      this.costText.resolution = TEXT_RES;
      this.costText.position.set(40, 42);
      this.addChild(this.costText);
    } else {
      this.costText = new Text({ text: '' });
    }

    this.dim = new Graphics().roundRect(6, 6, CARD_W - 12, CARD_H - 12, 28).fill({ color: 0x000000, alpha: 0.45 });
    this.dim.visible = false;
    this.addChild(this.dim);
  }

  /** Playable cards glow cyan; unaffordable ones are dimmed and their cost turns red. */
  setPlayable(ok: boolean): void {
    this.glow.alpha = ok ? 0.85 : 0;
    this.dim.visible = !ok;
    this.costText.style.fill = ok ? 0xffffff : 0xff6a6a;
  }
}

export { C };
