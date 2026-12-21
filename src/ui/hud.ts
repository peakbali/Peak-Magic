import { Container, FillGradient, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import gsap from 'gsap';
import { STATUSES } from '../game/data';
import type { EnemyTrait } from '../game/traits';
import type { IntentPart } from '../game/engine';
import { T, has, iconFor, painted, paintedIcon } from './assets';
import { face, hslice, paintedPanel, piece } from './uiArt';
import { setGlossMaker } from './gloss';
import { sfx } from '../audio/audio';
import { glossary, richBody } from './richText';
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

/** Near-black panel with a dark rim and a thin bronze hairline (the Dawncaster-style frame). */
export function panel(w: number, h: number, r = 6, alpha = 0.95): Container {
  const art = paintedPanel(w, h, 'dark', 22);
  if (art) {
    art.alpha = Math.max(alpha, 0.92);
    return art;
  }
  const g = new Graphics();
  g.roundRect(0, 0, w, h, r).fill({ fill: vGrad([[0, '#1c1512'], [1, '#0c0907']]), alpha });
  g.roundRect(0, 0, w, h, r).stroke({ width: 3, color: 0x030202 });
  g.roundRect(3, 3, w - 6, h - 6, Math.max(1, r - 2)).stroke({ width: 1.5, color: 0x6a5440, alpha: 0.85 });
  return g;
}

export type TipFn = (title: string, text: string, tag?: string, tagColor?: number) => void;

/** Square framed icon tile with an optional number, tappable for a tooltip. */
export class IconChip extends Container {
  private num: Text;
  private icon: Sprite;
  /** skin: the painted chip frame to use (buff, debuff or enemy intent), when its art is in. */
  constructor(tex: string, size: number, frameColor: number, onTap?: () => void, skin: 'buff' | 'debuff' | 'intent' = 'buff') {
    super();
    const g = new Graphics();
    const hw = size * 0.44;
    const hh = size / 2;
    // painted icons are framed tiles already, so they skip the chip frame
    const tile = paintedIcon(tex);
    const frame = tile ? null : piece(`chip_${skin}`, size * 1.04, size * 1.04);
    if (tile) {
      /* no frame */
    } else if (frame) this.addChild(frame);
    else {
      g.roundRect(-hw, -hh, hw * 2, hh * 2, 3).fill({ fill: vGrad([[0, '#2a1a16'], [1, '#0a0605']]) }).stroke({ width: 2.5, color: 0x050302 });
      g.roundRect(-hw + 2, -hh + 2, hw * 2 - 4, hh * 2 - 4, 2).stroke({ width: 1.5, color: frameColor, alpha: 0.9 });
      this.addChild(g);
    }
    this.icon = new Sprite(iconFor(tex));
    this.icon.anchor.set(0.5);
    this.icon.width = this.icon.height = size * (tile ? 0.98 : 0.78);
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
        sfx('intent');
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
  private maxW: number;
  /** maxW squeezes the chips closer together (overlapping) when there are many. */
  constructor(size: number, tip: TipFn, dir: 1 | -1 = 1, maxW = Infinity) {
    super();
    this.size = size;
    this.tip = tip;
    this.dir = dir;
    this.maxW = maxW;
  }
  set(all: Record<string, number>, popKey?: string): void {
    this.removeChildren().forEach((c) => c.destroy({ children: true }));
    const keys = Object.keys(all).filter((k) => all[k] > 0);
    keys.forEach((k, i) => {
      const def = STATUSES[k];
      const color = def ? hex(def.color) : C.gold;
      const chip = new IconChip(
        k,
        this.size,
        color,
        () => this.tip(def?.name ?? k, def?.text ?? '', def?.kind === 'debuff' ? 'DEBUFF' : 'BUFF', def?.kind === 'debuff' ? 0xff7a6a : 0x8ae08a),
        def?.kind === 'debuff' ? 'debuff' : 'buff',
      );
      chip.setValue(all[k]);
      const step = keys.length > 1 ? Math.min(this.size + 6, (this.maxW - this.size) / (keys.length - 1)) : 0;
      chip.x = this.dir * i * step;
      this.addChild(chip);
      if (k === popKey) gsap.fromTo(chip.scale, { x: 1.8, y: 1.8 }, { x: 1, y: 1, duration: 0.45, ease: 'back.out(2.5)' });
    });
  }
}

// ------------------------------------------------------------------ enemy top bar

const BAR_H = 14;

/**
 * Enemy name, a long segmented red HP bar in an iron frame with spiked end
 * caps, and the iron skull crest in the middle that holds the HP number.
 * Statuses sit under the bar on the left, Block and Armor on the right.
 */
export class TopBar extends Container {
  private hpFill = new Graphics();
  private hpGhost = new Graphics();
  private hpText: Text;
  private badge: Sprite;
  private nameText: Text;
  private blockChip: IconChip;
  private armorChip: IconChip;
  readonly statuses: StatusRow;
  private barX: number;
  private barW: number;
  private shown = { hp: 0, ghost: 0 };
  private maxHp = 1;
  readonly badgePos: { x: number; y: number };
  private traitRow?: Container;

  constructor(width: number, enemyName: string, tip: TipFn, onInfo: () => void) {
    super();
    const W = width;
    const shade = new Graphics().rect(-200, -80, W + 400, 210).fill({ fill: vGrad([[0, '#000000'], [0.6, '#000000'], [1, '#00000000']]), alpha: 0.55 });
    // the shade fades out well below the bar, over the enemy's intent: it must
    // not catch taps, or the intent under it stops answering (tall enemies)
    shade.eventMode = 'none';
    this.addChild(shade);

    this.nameText = new Text({
      text: enemyName.toUpperCase(),
      style: { fontFamily: FONT_HEAD, fontSize: 21, fill: 0xd8a64a, letterSpacing: 1, stroke: { color: 0x120a06, width: 3, join: 'round' } },
    });
    this.nameText.anchor.set(0, 0.5);
    this.nameText.position.set(24, 18);
    // long names shrink to stay clear of the skull crest
    const room = W / 2 - 64 - 24;
    if (this.nameText.width > room) this.nameText.scale.set(room / this.nameText.width);
    this.addChild(this.nameText);

    const barY = 40;
    this.barX = 20;
    this.barW = W - 40;
    const bx = this.barX;
    const bw = this.barW;
    const h = BAR_H;

    // spiked iron end caps
    const caps = new Container();
    const capArt = has('bar_cap_left');
    for (const [x, d] of [[bx, -1], [bx + bw, 1]] as [number, number][]) {
      if (capArt) {
        // painted spiked cap, mirrored for the right end
        const cap = new Sprite(T('bar_cap_left'));
        cap.anchor.set(0.72, 0.5);
        cap.width = cap.height = h + 26;
        if (d > 0) cap.scale.x *= -1;
        cap.position.set(x + d * 2, barY + h / 2);
        caps.addChild(cap);
        continue;
      }
      caps.addChild(
        new Graphics()
          .poly([x, barY - 7, x + d * 12, barY - 3, x + d * 18, barY + h / 2, x + d * 12, barY + h + 3, x, barY + h + 7, x - d * 6, barY + h / 2])
          .fill({ fill: vGrad([[0, '#6a6664'], [0.5, '#3a3836'], [1, '#161514']]) })
          .stroke({ width: 2.5, color: 0x050403, join: 'round' }),
      );
    }
    // iron frame and dark track
    const track = new Container();
    // the painted frame's iron ends overlap the track by about 16 units each side
    const frame = hslice('bar_frame', bw + 36, h + 14);
    if (frame) {
      frame.position.set(bx - 18, barY - 7);
      track.addChild(new Graphics().rect(bx, barY, bw, h).fill(0x1a0404), frame);
    } else
      track.addChild(
        new Graphics()
          .roundRect(bx - 4, barY - 5, bw + 8, h + 10, 3)
          .fill({ fill: vGrad([[0, '#5a5654'], [0.5, '#2a2826'], [1, '#121110']]) })
          .stroke({ width: 2.5, color: 0x050403 })
          .rect(bx, barY, bw, h)
          .fill(0x1a0404),
      );
    this.addChild(track, caps);
    this.hpGhost.position.set(bx, barY);
    this.hpFill.position.set(bx, barY);
    this.addChild(this.hpGhost, this.hpFill);
    // shine, then segment dividers and rivets on the frame
    const deco = new Graphics();
    deco.rect(bx, barY + 2, bw, 3).fill({ color: 0xffffff, alpha: 0.2 });
    const seg = bw / 10;
    for (let i = 1; i < 10; i++) {
      const x = bx + i * seg;
      if (Math.abs(x - W / 2) < 40) continue;
      deco.rect(x - 1.5, barY, 3, h).fill({ color: 0x0a0202, alpha: 0.75 });
      deco.circle(x, barY - 3, 2.2).fill(0x8a8684).stroke({ width: 1, color: 0x050403 });
      deco.circle(x, barY + h + 3, 2.2).fill(0x8a8684).stroke({ width: 1, color: 0x050403 });
    }
    this.addChild(deco);

    // the skull crest, centred on the screen with the middle of its dark face
    // (measured on the art: 55% down) on the bar line, where the HP number goes
    const faceY = painted('hp_crest') ? 0.55 : 120 / 260;
    this.badge = new Sprite(T('hp_crest'));
    this.badge.anchor.set(0.5, faceY);
    this.badge.scale.set((painted('hp_crest') ? 120 : 108) / 300);
    this.badgePos = { x: W / 2, y: barY + h / 2 };
    this.badge.position.set(this.badgePos.x, this.badgePos.y);
    this.addChild(this.badge);
    this.hpText = numText('', 34);
    this.hpText.position.set(W / 2, barY + h / 2 + (painted('hp_crest') ? 0 : 10));
    this.addChild(this.hpText);

    // Block and Armor under the bar on the right, statuses on the left
    this.blockChip = new IconChip('block', 30, C.block, () => tip('Block', STATUSES.block?.text ?? '', 'BUFF', 0x8ab8ff));
    this.blockChip.position.set(W - 36, barY + 38);
    this.blockChip.visible = false;
    this.addChild(this.blockChip);
    this.armorChip = new IconChip('armor', 30, C.armor, () => tip('Armor', STATUSES.armor?.text ?? '', 'BUFF', 0xc8d0dc));
    this.armorChip.position.set(W - 68, barY + 38);
    this.armorChip.visible = false;
    this.addChild(this.armorChip);

    this.statuses = new StatusRow(30, tip, 1);
    this.statuses.position.set(36, barY + 38);
    this.addChild(this.statuses);

    for (const o of [this.badge, this.nameText]) {
      o.eventMode = 'static';
      o.cursor = 'pointer';
      o.on('pointertap', (e) => {
        e.stopPropagation();
        sfx('intent');
        onInfo();
      });
    }
  }

  /** Bottom edge of the skull crest (and its tap area), below the bar's top. */
  get crestBottom(): number {
    return this.badge.y + this.badge.height * (1 - this.badge.anchor.y);
  }

  private drawBar(g: Graphics, frac: number, color: FillGradient | number | Texture): void {
    g.clear();
    if (frac <= 0) return;
    g.rect(0, 0, Math.max(3, this.barW * frac), BAR_H).fill(color instanceof Texture ? { texture: color, textureSpace: 'local' } : color);
  }

  setHp(hp: number, max: number, animate = true): void {
    this.maxHp = max;
    const red = has('bar_fill_hp') ? T('bar_fill_hp') : vGrad([[0, '#ff4a3a'], [0.45, '#e01e24'], [1, '#7a0a0e']]);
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
    gsap.fromTo(this.badge, { rotation: 0.12 }, { rotation: 0, duration: 0.5, ease: 'elastic.out(1.2, 0.3)' });
  }

  /**
   * Resist / Prone / Fast Recovery tags centred right below the skull crest
   * that holds the HP number: the status icon in a green (Resist) or
   * red (Prone) ring with a small RESIST / PRONE label. Tap to read.
   */
  setTraits(traits: EnemyTrait[], tip: TipFn): void {
    this.traitRow?.destroy({ children: true });
    const row = new Container();
    this.traitRow = row;
    const size = 26;
    const rowY = this.crestBottom + size / 2 + 6;
    const gap = 46;
    traits.forEach((t, i) => {
      const color = t.kind === 'resist' ? 0x5ad06a : t.kind === 'prone' ? 0xff5a4a : C.gold;
      const chip = new Container();
      const ring = new Graphics().roundRect(-size / 2 - 3, -size / 2 - 3, size + 6, size + 6, 6).fill({ color: 0x0a0605, alpha: 0.85 }).stroke({ width: 2, color });
      const icon = new Sprite(iconFor(t.icon));
      icon.anchor.set(0.5);
      icon.width = icon.height = size;
      const lab = new Text({
        text: t.kind === 'resist' ? 'RESIST' : t.kind === 'prone' ? 'PRONE' : 'FAST REC.',
        style: { fontFamily: FONT_BODY, fontSize: 9, fontWeight: '800', fill: color, letterSpacing: 0.5, stroke: { color: 0x050302, width: 3, join: 'round' } },
      });
      lab.anchor.set(0.5, 0);
      lab.position.set(0, size / 2 + 2);
      chip.addChild(ring, icon, lab);
      chip.position.set(this.badgePos.x + (i - (traits.length - 1) / 2) * gap, rowY);
      chip.eventMode = 'static';
      chip.cursor = 'pointer';
      chip.hitArea = new Rectangle(-size / 2 - 4, -size / 2 - 4, size + 8, size + 18);
      chip.on('pointertap', (e) => {
        e.stopPropagation();
        sfx('intent');
        tip(t.title, t.text, t.kind === 'fast' ? 'PASSIVE' : t.kind === 'resist' ? 'RESIST' : 'PRONE', color);
      });
      row.addChild(chip);
    });
    this.addChild(row);
    this.traitsBottom = traits.length ? rowY + size / 2 + 16 : 0;
  }

  /** Bottom of the Resist / Prone tags under the crest (0 when there are none). */
  traitsBottom = 0;

  setBlock(block: number, armor: number): void {
    for (const [chip, v] of [[this.blockChip, block], [this.armorChip, armor]] as [IconChip, number][]) {
      const was = chip.visible;
      chip.visible = v > 0;
      chip.setValue(v);
      if (v > 0 && !was) gsap.fromTo(chip.scale, { x: 2, y: 2 }, { x: 1, y: 1, duration: 0.4, ease: 'back.out(2.5)' });
    }
  }
}

// ------------------------------------------------------------------ bottom dashboard pieces

const PILE_MID: Record<string, [number, number]> = { pile_draw: [0.45, 0.46], pile_discard: [0.5, 0.58] };

/** A card-shaped pile tile (draw or discard) with its count, tappable. */
export class PileTile extends Container {
  private num: Text;
  constructor(tex: string, w: number, onTap: () => void) {
    super();
    const s = new Sprite(T(tex));
    s.anchor.set(0.5);
    s.width = w;
    s.height = (w * 110) / 80;
    this.addChild(s);
    this.num = numText('', w * 0.62);
    // the middle of the painted pile's top card (measured on the art)
    const mid = painted(tex) ? PILE_MID[tex] ?? [0.5, 0.5] : [0.5, 0.5];
    this.num.position.set((mid[0] - 0.5) * w, (mid[1] - 0.5) * s.height + 1);
    this.addChild(this.num);
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointertap', (e) => {
      e.stopPropagation();
      sfx('intent');
      onTap();
    });
  }
  setValue(v: number): void {
    this.num.text = String(v);
  }
}

/** Round sprite button (end turn, settings) that squashes when pressed. */
export function roundButton(tex: string, size: number, onTap: () => void, sound = 'tap'): Container {
  const c = new Container();
  const s = new Sprite(T(tex));
  s.anchor.set(0.5);
  s.width = s.height = size;
  c.addChild(s);
  c.eventMode = 'static';
  c.cursor = 'pointer';
  c.on('pointertap', (e) => {
    e.stopPropagation();
    sfx(sound);
    onTap();
  });
  return c;
}

// ------------------------------------------------------------------ intent tile

/** Painted intent icons (src/art/ui/intent_*); iconFor falls back to the status icon of the same name. */
const INTENT_ICON: Record<IntentPart['kind'], string> = {
  attack: 'intent_attack',
  block: 'intent_block',
  armor: 'intent_armor',
  debuff: 'intent_debuff',
  buff: 'intent_buff',
  heal: 'intent_heal',
  steal: 'intent_steal',
  unknown: 'intent_unknown',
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
        if (p.status === 'stun') return 'Stun you: you skip your next draw.';
        if (p.cap !== undefined && !p.value) return `No more ${st}: you are at its limit of ${p.cap}.`;
        return `Give you ${p.value} ${st}${p.cap !== undefined ? ` (up to ${p.cap})` : ''}.`;
      case 'buff':
        if (p.cap !== undefined && !p.value) return `No more ${st}: it is at its limit of +${p.cap}.`;
        return `Gain ${p.value} ${st}${p.cap !== undefined ? ` (up to +${p.cap})` : ''}.`;
      case 'heal':
        return `Heal ${p.value} HP.`;
      case 'steal':
        return `Steal up to ${p.value} of your saved mana.`;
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
      sfx('intent');
      onTap();
    });
    gsap.to(this.tiles, { y: -4, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  set(parts: IntentPart[], name: string, animate = true): void {
    this.tiles.removeChildren().forEach((c) => c.destroy({ children: true }));
    const size = 48;
    const n = parts.length;
    parts.forEach((p, i) => {
      const color = p.kind === 'attack' ? 0xe0383a : p.kind === 'steal' ? C.mana : p.kind === 'debuff' ? 0x9ad050 : p.kind === 'heal' ? 0x6ee07a : p.kind === 'block' ? C.block : C.gold;
      const multi = p.kind === 'attack' && !!p.times && p.times > 1;
      // a status move shows that status's own icon (Stun, Burn, Bleed...) so it reads at a glance
      const statusIcon = (p.kind === 'debuff' || p.kind === 'buff') && p.status && has(`icon_${p.status}`) ? p.status : null;
      const chip = new IconChip(multi ? 'intent_attack_multi' : statusIcon ?? INTENT_ICON[p.kind], size, color, undefined, 'intent');
      chip.setValue(multi ? `${p.value}x${p.times}` : p.value);
      chip.x = (i - (n - 1) / 2) * (size + 8);
      this.tiles.addChild(chip);
      if (p.kind === 'attack') {
        const glow = new Graphics().roundRect(-size / 2 - 3, -size / 2 - 3, size + 6, size + 6, 10).stroke({ width: 3, color: 0xff3a2a, alpha: 0.7 });
        chip.addChildAt(glow, 0);
        gsap.to(glow, { alpha: 0.15, duration: 0.6, yoyo: true, repeat: -1 });
      }
    });
    this.labelText.text = name.toUpperCase();
    // one tap area over every tile and the label, so the gaps between tiles
    // (block + debuff, attack + debuff, ...) answer a tap too
    const w = Math.max(n * size + (n - 1) * 8, this.labelText.width) + 12;
    this.hitArea = new Rectangle(-w / 2, -size / 2 - 10, w, size / 2 + 10 + this.labelText.y + this.labelText.height + 4);
    if (animate) {
      gsap.fromTo(this.scale, { x: 0.2, y: 0.2 }, { x: 1, y: 1, duration: 0.45, ease: 'back.out(2.2)' });
      gsap.fromTo(this, { alpha: 0 }, { alpha: 1, duration: 0.2 });
    }
  }
}

// ------------------------------------------------------------------ tooltip

export class Tooltip extends Container {
  private bg: Container | null = null;
  private w: number;
  private hideCall: gsap.core.Tween | null = null;
  constructor(width: number) {
    super();
    this.w = width;
    this.visible = false;
  }
  show(title: string, text: string, tag = '', tagColor = 0x8ae08a, icon?: string, titleColor?: number): void {
    this.removeChildren().forEach((c) => c.destroy({ children: true }));
    const pad = 12;
    const t = headText(title, 19, { dropShadow: false, ...(titleColor !== undefined ? { fill: titleColor } : {}) });
    t.anchor.set(0, 0);
    t.position.set(pad + (icon ? 28 : 0), pad - 2);
    const body = richBody(text, 16, C.text, { wordWrapWidth: this.w - pad * 2 });
    body.position.set(pad, pad + 22);
    const h = body.y + body.height + pad;
    this.bg = panel(this.w, h, 6, 0.96);
    this.addChild(this.bg, t, body);
    if (icon) {
      const ic = new Sprite(iconFor(icon));
      ic.anchor.set(0.5);
      ic.width = ic.height = 24;
      ic.position.set(pad + 11, pad + 9);
      this.addChild(ic);
    }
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
    const art = hslice(`btn_${tone}`, w, h);
    if (art) art.position.set(-w / 2, -h / 2);
    const g = new Graphics();
    const fill = tone === 'green' ? vGrad([[0, '#2f6a3a'], [1, '#0e2a14']]) : vGrad([[0, '#7a1e1e'], [1, '#2a0606']]);
    if (art) this.addChild(art);
    else {
      g.roundRect(-w / 2, -h / 2, w, h, 8).fill(fill).stroke({ width: 3, color: 0x050302 });
      g.roundRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 6).stroke({ width: 2, color: C.gold });
      g.roundRect(-w / 2 + 6, -h / 2 + 5, w - 12, h * 0.35, 4).fill({ color: 0xffffff, alpha: 0.08 });
      this.addChild(g);
    }
    const t = headText(label, h * 0.5);
    t.y = 1;
    const room = art ? w - face(`btn_${tone}`, h).cap * 2 - 6 : w - 20;
    if (t.width > room) t.scale.set(room / t.width);
    this.addChild(t);
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointerdown', () => gsap.to(this.scale, { x: 0.94, y: 0.94, duration: 0.08 }));
    this.on('pointerup', () => gsap.to(this.scale, { x: 1, y: 1, duration: 0.2, ease: 'back.out(3)' }));
    this.on('pointerupoutside', () => gsap.to(this.scale, { x: 1, y: 1, duration: 0.2 }));
    this.on('pointertap', (e) => {
      e.stopPropagation();
      sfx('tap');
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

/** The panel the tap-an-icon popup shows (see gloss.ts): icon, name, kind, description. */
export function glossPanel(key: string, w: number, hint = true): Container {
  const g = glossary(key);
  const c = new Container();
  const pad = 14;
  const ic = new Sprite(iconFor(key));
  ic.anchor.set(0.5);
  ic.width = ic.height = 34;
  ic.position.set(pad + 16, pad + 15);
  const t = headText(g.name, 24, { dropShadow: false });
  t.anchor.set(0, 0.5);
  t.position.set(pad + 42, pad + 15);
  const tag = new Text({
    text: g.kind.toUpperCase(),
    style: { fontFamily: FONT_HEAD, fontSize: 14, fill: g.kind === 'debuff' ? 0xff7a6a : g.kind === 'buff' ? 0x8ae08a : C.gold, letterSpacing: 1.5 },
  });
  tag.anchor.set(1, 0.5);
  tag.position.set(w - pad, pad + 15);
  const body = richBody(g.text, 18, C.text, { wordWrapWidth: w - pad * 2 });
  body.position.set(pad, pad + 38);
  const tip = bodyText(hint ? 'Tap anywhere to close' : '', 13, C.textDim);
  tip.anchor.set(1, 0);
  tip.position.set(w - pad, body.y + body.height + (hint ? 6 : 0));
  c.addChild(panel(w, (hint ? tip.y + tip.height : body.y + body.height) + pad - 4, 8, 0.97), ic, t, tag, body, tip);
  c.eventMode = 'static';
  return c;
}
setGlossMaker(glossPanel);
