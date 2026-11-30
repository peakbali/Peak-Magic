import { Container, FillGradient, Graphics, Sprite, Text } from 'pixi.js';
import gsap from 'gsap';
import { STATUSES } from '../game/data';
import type { IntentPart } from '../game/engine';
import { T, iconFor } from './assets';
import { C, FONT_BODY, FONT_HEAD, bodyText, headText, hex, numText } from './theme';

// ------------------------------------------------------------------ shared bits

function vGrad(stops: [number, string][]): FillGradient {
  return new FillGradient({
    type: 'linear',
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    textureSpace: 'local',
    colorStops: stops.map(([offset, color]) => ({ offset, color })),
  });
}

/** Dark panel with a double gold border (the Dawncaster-style frame). */
export function panel(w: number, h: number, r = 10, alpha = 0.94): Graphics {
  const g = new Graphics();
  g.roundRect(0, 0, w, h, r).fill({ fill: vGrad([[0, '#241a14'], [1, '#100b08']]), alpha });
  g.roundRect(0, 0, w, h, r).stroke({ width: 3, color: 0x050302 });
  g.roundRect(3, 3, w - 6, h - 6, r - 2).stroke({ width: 1.5, color: C.gold, alpha: 0.75 });
  return g;
}

export type TipFn = (title: string, text: string, tag?: string, tagColor?: number) => void;

/** Square framed icon tile with an optional number, tappable for a tooltip. */
export class IconChip extends Container {
  private num: Text;
  private icon: Sprite;
  constructor(tex: string, size: number, frameColor: number, onTap?: () => void) {
    super();
    const g = new Graphics();
    g.roundRect(-size / 2, -size / 2, size, size, size * 0.18).fill({ fill: vGrad([[0, '#2a1f18'], [1, '#0e0a08']]) });
    g.roundRect(-size / 2, -size / 2, size, size, size * 0.18).stroke({ width: 2, color: frameColor });
    this.addChild(g);
    this.icon = new Sprite(iconFor(tex));
    this.icon.anchor.set(0.5);
    this.icon.width = this.icon.height = size * 0.78;
    this.addChild(this.icon);
    this.num = numText('', size * 0.52);
    this.num.anchor.set(1, 1);
    this.num.position.set(size * 0.58, size * 0.62);
    this.addChild(this.num);
    if (onTap) {
      this.eventMode = 'static';
      this.cursor = 'pointer';
      this.on('pointertap', (e) => {
        e.stopPropagation();
        onTap();
      });
    }
  }
  setValue(v: number | string | undefined): void {
    this.num.text = v === undefined || v === '' ? '' : String(v);
  }
}

/** Row of status chips; rebuilt when statuses change. */
export class StatusRow extends Container {
  private size: number;
  private tip: TipFn;
  private dir: 1 | -1;
  constructor(size: number, tip: TipFn, dir: 1 | -1 = 1) {
    super();
    this.size = size;
    this.tip = tip;
    this.dir = dir;
  }
  set(all: Record<string, number>, popKey?: string): void {
    this.removeChildren().forEach((c) => c.destroy({ children: true }));
    const keys = Object.keys(all).filter((k) => all[k] > 0);
    keys.forEach((k, i) => {
      const def = STATUSES[k];
      const color = def ? hex(def.color) : C.gold;
      const chip = new IconChip(k, this.size, color, () =>
        this.tip(def?.name ?? k, def?.text ?? '', def?.kind === 'debuff' ? 'DEBUFF' : 'BUFF', def?.kind === 'debuff' ? 0xff7a6a : 0x8ae08a),
      );
      chip.setValue(all[k]);
      chip.x = this.dir * i * (this.size + 6);
      this.addChild(chip);
      if (k === popKey) gsap.fromTo(chip.scale, { x: 1.8, y: 1.8 }, { x: 1, y: 1, duration: 0.45, ease: 'back.out(2.5)' });
    });
  }
}

// ------------------------------------------------------------------ enemy top bar

export class TopBar extends Container {
  private hpFill = new Graphics();
  private hpGhost = new Graphics();
  private hpText: Text;
  private badge: Sprite;
  private nameText: Text;
  private blockChip: IconChip;
  private armorChip: IconChip;
  readonly statuses: StatusRow;
  private barW: number;
  private shown = { hp: 0, ghost: 0 };
  private maxHp = 1;
  readonly badgePos: { x: number; y: number };

  constructor(width: number, enemyName: string, tip: TipFn, onInfo: () => void) {
    super();
    const W = width;
    const shade = new Graphics().rect(0, -60, W, 190).fill({ fill: vGrad([[0, '#000000'], [0.6, '#000000'], [1, '#00000000']]), alpha: 0.55 });
    this.addChild(shade);

    this.nameText = headText(enemyName, 22);
    this.nameText.anchor.set(0, 0.5);
    this.nameText.position.set(16, 20);
    this.addChild(this.nameText);

    const barX = 16;
    const barY = 46;
    this.barW = W - 32;
    const h = 16;
    const track = new Graphics();
    track.roundRect(barX - 3, barY - 3, this.barW + 6, h + 6, 5).fill(0x050202).stroke({ width: 1.5, color: C.goldDark });
    track.roundRect(barX, barY, this.barW, h, 3).fill(0x2a0606);
    this.addChild(track);
    this.hpGhost.position.set(barX, barY);
    this.hpFill.position.set(barX, barY);
    this.addChild(this.hpGhost, this.hpFill);
    const shine = new Graphics().roundRect(barX, barY + 2, this.barW, 4, 2).fill({ color: 0xffffff, alpha: 0.18 });
    this.addChild(shine);

    this.badge = new Sprite(T('hp_badge'));
    this.badge.anchor.set(0.5);
    this.badge.width = 60;
    this.badge.height = 62;
    this.badgePos = { x: W / 2, y: barY + h / 2 + 4 };
    this.badge.position.set(this.badgePos.x, this.badgePos.y);
    this.addChild(this.badge);
    this.hpText = numText('', 30);
    this.hpText.position.set(W / 2, barY + h / 2 + 2);
    this.addChild(this.hpText);

    this.blockChip = new IconChip('block', 30, C.block, () => tip('Block', STATUSES.block?.text ?? '', 'BUFF', 0x8ab8ff));
    this.blockChip.position.set(W / 2 + 50, barY + 36);
    this.blockChip.visible = false;
    this.addChild(this.blockChip);
    this.armorChip = new IconChip('armor', 30, C.armor, () => tip('Armor', STATUSES.armor?.text ?? '', 'BUFF', 0xc8d0dc));
    this.armorChip.position.set(W / 2 + 86, barY + 36);
    this.armorChip.visible = false;
    this.addChild(this.armorChip);

    this.statuses = new StatusRow(28, tip, 1);
    this.statuses.position.set(32, barY + 36);
    this.addChild(this.statuses);

    for (const o of [this.badge, this.nameText]) {
      o.eventMode = 'static';
      o.cursor = 'pointer';
      o.on('pointertap', (e) => {
        e.stopPropagation();
        onInfo();
      });
    }
  }

  private drawBar(g: Graphics, frac: number, color: FillGradient | number): void {
    g.clear();
    if (frac <= 0) return;
    g.roundRect(0, 0, Math.max(4, this.barW * frac), 16, 3).fill(color);
  }

  setHp(hp: number, max: number, animate = true): void {
    this.maxHp = max;
    const red = vGrad([[0, '#ff5a4a'], [0.5, '#d0202a'], [1, '#6a0a0e']]);
    const prev = this.shown.hp;
    this.shown.hp = hp;
    this.hpText.text = String(hp);
    this.drawBar(this.hpFill, hp / max, red);
    if (!animate || hp >= prev) {
      this.shown.ghost = hp;
      this.drawBar(this.hpGhost, hp / max, C.hpGhost);
      if (animate && hp > prev) gsap.fromTo(this.hpText.scale, { x: 1.4, y: 1.4 }, { x: 1, y: 1, duration: 0.4, ease: 'back.out(3)' });
      return;
    }
    gsap.killTweensOf(this.shown);
    gsap.to(this.shown, {
      ghost: hp,
      duration: 0.6,
      delay: 0.35,
      ease: 'power2.inOut',
      onUpdate: () => this.drawBar(this.hpGhost, this.shown.ghost / this.maxHp, C.hpGhost),
    });
    gsap.fromTo(this.hpText.scale, { x: 1.5, y: 1.5 }, { x: 1, y: 1, duration: 0.4, ease: 'back.out(3)' });
    gsap.fromTo(this.badge, { rotation: 0.25 }, { rotation: 0, duration: 0.5, ease: 'elastic.out(1.2, 0.3)' });
  }

  setBlock(block: number, armor: number): void {
    for (const [chip, v] of [[this.blockChip, block], [this.armorChip, armor]] as [IconChip, number][]) {
      const was = chip.visible;
      chip.visible = v > 0;
      chip.setValue(v);
      if (v > 0 && !was) gsap.fromTo(chip.scale, { x: 2, y: 2 }, { x: 1, y: 1, duration: 0.4, ease: 'back.out(2.5)' });
    }
  }
}

// ------------------------------------------------------------------ intent tile

const INTENT_ICON: Record<IntentPart['kind'], string> = {
  attack: 'attack',
  block: 'block',
  armor: 'armor',
  debuff: 'debuff',
  buff: 'buff',
  heal: 'heal',
  unknown: 'buff',
};

export function intentDescription(parts: IntentPart[], actionName: string): string {
  const lines = parts.map((p) => {
    const st = p.status ? STATUSES[p.status]?.name ?? p.status : '';
    switch (p.kind) {
      case 'attack':
        return p.times && p.times > 1 ? `Attack for ${p.value} damage, ${p.times} times.` : `Attack for ${p.value} damage.`;
      case 'block':
        return `Gain ${p.value} Block.`;
      case 'armor':
        return `Gain ${p.value} Armor.`;
      case 'debuff':
        return `Give you ${p.value} ${st}.`;
      case 'buff':
        return `Gain ${p.value} ${st}.`;
      case 'heal':
        return `Heal ${p.value} HP.`;
      default:
        return 'Something unexpected.';
    }
  });
  return `${actionName}: ${lines.join(' ')}`;
}

export class IntentView extends Container {
  private tiles = new Container();
  private labelText: Text;
  constructor(onTap: () => void) {
    super();
    this.addChild(this.tiles);
    this.labelText = new Text({
      text: '',
      style: {
        fontFamily: FONT_HEAD,
        fontSize: 15,
        fill: 0xf0d8a8,
        letterSpacing: 1.5,
        stroke: { color: 0x000000, width: 3 },
      },
    });
    this.labelText.anchor.set(0.5, 0);
    this.labelText.y = 32;
    this.addChild(this.labelText);
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointertap', (e) => {
      e.stopPropagation();
      onTap();
    });
    gsap.to(this.tiles, { y: -4, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  set(parts: IntentPart[], name: string, animate = true): void {
    this.tiles.removeChildren().forEach((c) => c.destroy({ children: true }));
    const size = 48;
    const n = parts.length;
    parts.forEach((p, i) => {
      const color = p.kind === 'attack' ? 0xe0383a : p.kind === 'debuff' ? 0x9ad050 : p.kind === 'heal' ? 0x6ee07a : p.kind === 'block' ? C.block : C.gold;
      const chip = new IconChip(INTENT_ICON[p.kind], size, color);
      chip.setValue(p.kind === 'attack' && p.times && p.times > 1 ? `${p.value}x${p.times}` : p.value);
      chip.x = (i - (n - 1) / 2) * (size + 8);
      this.tiles.addChild(chip);
      if (p.kind === 'attack') {
        const glow = new Graphics().roundRect(-size / 2 - 3, -size / 2 - 3, size + 6, size + 6, 10).stroke({ width: 3, color: 0xff3a2a, alpha: 0.7 });
        chip.addChildAt(glow, 0);
        gsap.to(glow, { alpha: 0.15, duration: 0.6, yoyo: true, repeat: -1 });
      }
    });
    this.labelText.text = name.toUpperCase();
    if (animate) {
      gsap.fromTo(this.scale, { x: 0.2, y: 0.2 }, { x: 1, y: 1, duration: 0.45, ease: 'back.out(2.2)' });
      gsap.fromTo(this, { alpha: 0 }, { alpha: 1, duration: 0.2 });
    }
  }
}

// ------------------------------------------------------------------ tooltip

export class Tooltip extends Container {
  private bg: Graphics | null = null;
  private w: number;
  private hideCall: gsap.core.Tween | null = null;
  constructor(width: number) {
    super();
    this.w = width;
    this.visible = false;
  }
  show(title: string, text: string, tag = '', tagColor = 0x8ae08a): void {
    this.removeChildren().forEach((c) => c.destroy({ children: true }));
    const pad = 12;
    const t = headText(title, 19, { dropShadow: false });
    t.anchor.set(0, 0);
    t.position.set(pad, pad - 2);
    const body = bodyText(text, 16, C.text, { wordWrap: true, wordWrapWidth: this.w - pad * 2 });
    body.position.set(pad, pad + 22);
    const h = body.y + body.height + pad;
    this.bg = panel(this.w, h, 6, 0.96);
    this.addChild(this.bg, t, body);
    if (tag) {
      const tg = new Text({ text: tag, style: { fontFamily: FONT_HEAD, fontSize: 13, fill: tagColor, letterSpacing: 1.5 } });
      tg.anchor.set(1, 0);
      tg.position.set(this.w - pad, pad);
      this.addChild(tg);
    }
    this.visible = true;
    gsap.killTweensOf(this);
    gsap.fromTo(this, { alpha: 0, y: this.baseY - 12 }, { alpha: 1, y: this.baseY, duration: 0.22, ease: 'power2.out' });
    this.hideCall?.kill();
    this.hideCall = gsap.delayedCall(5, () => this.hide());
  }
  baseY = 0;
  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    this.hideCall?.kill();
    gsap.killTweensOf(this);
    super.destroy(options);
  }
  hide(): void {
    if (this.destroyed || !this.visible) return;
    gsap.to(this, { alpha: 0, duration: 0.18, onComplete: () => (this.visible = false) });
  }
}

// ------------------------------------------------------------------ buttons and banners

export class Button extends Container {
  constructor(label: string, w: number, h: number, onTap: () => void, tone: 'green' | 'red' = 'green') {
    super();
    const g = new Graphics();
    const fill = tone === 'green' ? vGrad([[0, '#2f6a3a'], [1, '#0e2a14']]) : vGrad([[0, '#7a1e1e'], [1, '#2a0606']]);
    g.roundRect(-w / 2, -h / 2, w, h, 8).fill(fill).stroke({ width: 3, color: 0x050302 });
    g.roundRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 6).stroke({ width: 2, color: C.gold });
    g.roundRect(-w / 2 + 6, -h / 2 + 5, w - 12, h * 0.35, 4).fill({ color: 0xffffff, alpha: 0.08 });
    this.addChild(g);
    const t = headText(label, h * 0.5);
    t.y = 1;
    this.addChild(t);
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointerdown', () => gsap.to(this.scale, { x: 0.94, y: 0.94, duration: 0.08 }));
    this.on('pointerup', () => gsap.to(this.scale, { x: 1, y: 1, duration: 0.2, ease: 'back.out(3)' }));
    this.on('pointerupoutside', () => gsap.to(this.scale, { x: 1, y: 1, duration: 0.2 }));
    this.on('pointertap', (e) => {
      e.stopPropagation();
      onTap();
    });
  }
}

/** "YOUR TURN" sweep across the middle of the screen. */
export function turnBanner(layer: Container, W: number, y: number, text: string, color: 'gold' | 'red'): Promise<void> {
  return new Promise((resolve) => {
    const c = new Container();
    c.position.set(W / 2, y);
    const band = new Graphics();
    band.rect(-W, -34, W * 2, 68).fill({ fill: new FillGradient({
      type: 'linear', start: { x: 0, y: 0 }, end: { x: 1, y: 0 }, textureSpace: 'local',
      colorStops: [
        { offset: 0, color: '#00000000' },
        { offset: 0.3, color: color === 'red' ? '#3a0606e0' : '#120c08e8' },
        { offset: 0.7, color: color === 'red' ? '#3a0606e0' : '#120c08e8' },
        { offset: 1, color: '#00000000' },
      ],
    }) });
    band.rect(-W * 0.7, -34, W * 1.4, 2).fill({ color: C.gold, alpha: 0.7 });
    band.rect(-W * 0.7, 32, W * 1.4, 2).fill({ color: C.gold, alpha: 0.7 });
    c.addChild(band);
    const t = headText(text, 46, color === 'red' ? { fill: 0xff5a4a } : {});
    c.addChild(t);
    layer.addChild(c);
    band.scale.y = 0;
    t.x = -W;
    t.alpha = 0;
    const tl = gsap.timeline({ onComplete: () => { c.destroy({ children: true }); } });
    tl.to(band.scale, { y: 1, duration: 0.16, ease: 'power2.out' })
      .to(t, { x: 0, alpha: 1, duration: 0.28, ease: 'power3.out' }, '<')
      .call(() => resolve(), [], '+=0.35')
      .to(t, { x: W, alpha: 0, duration: 0.25, ease: 'power3.in' }, '+=0.05')
      .to(band.scale, { y: 0, duration: 0.16 }, '-=0.1');
  });
}

export { FONT_BODY };
