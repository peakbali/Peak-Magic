// New run, step one: where your student comes from (origin) and which
// portrait they wear. The wand carousel comes next.

import { ColorMatrixFilter, Container, Graphics, Rectangle, Sprite, Text, type FederatedPointerEvent } from 'pixi.js';
import gsap from 'gsap';
import { ORIGINS, ORIGIN_ORDER, RELIC_BY_ID, originCards, SIGNATURE_EXTRA } from '../../game/data';
import { faceTex, has as artHas } from '../assets';
import { richBody } from '../richText';
import { C, FONT_STORY, bodyText, headText } from '../theme';
import { paintedPanel } from '../uiArt';
import { Btn, CARD_SIZE, SCREEN_BG, cardSprite, kill, panel, relicTex, type Ctx } from './kit';
import { inspectCard } from './overlays';
import { PageScreen, coinBadge, padlock, popup, tabRow } from './widgets';
import { buyOrigin, meta, originOpen, originState, ORIGIN_PRICE } from '../../game/meta';
import { sfx } from '../../audio/audio';

/** A round portrait with a gold ring, centred on (0, 0). */
export function facePortrait(face: string, r: number, ring = 3): Container {
  const c = new Container();
  const glow = new Graphics();
  for (let k = 0; k < 10; k++) glow.circle(0, 0, r + 4 + k * 3).fill({ color: 0xffd880, alpha: 0.03 });
  const m = new Graphics().circle(0, 0, r).fill(0xffffff);
  let s: Container;
  if (artHas(`player_${face}`)) {
    const sp = new Sprite(faceTex(face));
    sp.anchor.set(0.5);
    sp.width = sp.height = r * 2 + 2;
    s = sp;
  } else s = facePlaceholder(face, r);
  s.mask = m;
  const rim = new Graphics().circle(0, 0, r + ring / 2).stroke({ width: ring, color: C.gold }).circle(0, 0, r + ring + 1.5).stroke({ width: 1.5, color: 0x120a07 });
  c.addChild(glow, s, m, rim);
  return c;
}

/** Tints for portraits still waiting on their painting, by origin. */
const ORIGIN_TINT: Record<string, number> = {
  muggle: 0x8a6a3a, pure_blood: 0x5a3a6a, stormborn: 0x3a4a7a, tideborn: 0x2a6a6a,
  emberkin: 0x8a3a1a, gravewatch: 0x3a4a3a, runewright: 0x6a5a3a, starfallen: 0x3a2a6a,
};

/** No painting yet: the origin's colour, a soft silhouette and the portrait's initials. */
function facePlaceholder(face: string, r: number): Container {
  const oid = face.replace(/_\d+$/, '');
  const who = ORIGINS[oid]?.portraits?.[face]?.name ?? '';
  const c = new Container();
  const g = new Graphics().circle(0, 0, r + 1).fill(ORIGIN_TINT[oid] ?? 0x4a3a2a);
  // head and shoulders
  g.circle(0, -r * 0.18, r * 0.34).fill({ color: 0x000000, alpha: 0.28 });
  g.ellipse(0, r * 0.72, r * 0.7, r * 0.5).fill({ color: 0x000000, alpha: 0.28 });
  c.addChild(g);
  const initials = who.split(/\s+/).map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase();
  if (initials && r >= 24) {
    const t = headText(initials, Math.round(r * 0.55), { fill: C.goldLight });
    t.position.set(0, -r * 0.18);
    c.addChild(t);
  }
  return c;
}

/** A portrait's backstory: centred serif italic, light on dark, with a soft
 *  shadow so it reads over the painted background without a panel. */
function storyText(text: string, size: number, width: number): Text {
  const t = new Text({
    text,
    style: {
      fontFamily: FONT_STORY,
      fontStyle: 'italic',
      fontWeight: '600',
      fontSize: size,
      fill: 0xf6e7c8,
      align: 'center',
      wordWrap: true,
      wordWrapWidth: width,
      lineHeight: Math.round(size * 1.2),
      stroke: { color: 0x120a07, width: Math.max(2, size * 0.14), join: 'round' },
      dropShadow: { color: 0x000000, alpha: 0.85, blur: 6, distance: 0, angle: 0 },
    },
  });
  t.anchor.set(0.5, 0);
  return t;
}

export class OriginScene extends PageScreen {
  private originId: string;
  private face: string;
  private dyn = new Container();
  private headY: number;
  private onPick: (origin: string, face: string) => void;
  private onStore?: () => void;
  /** The STARTING CARDS line, rewritten for each portrait. */
  private cardsLine: { text: string } | null = null;
  /** Duel's character pick: own header and button; the panel lists only the origin's cards (a duel has no passive or relic). */
  private look: { header?: string; button?: string; portraitOnly?: boolean };

  constructor(
    ctx: Ctx,
    onExit: () => void,
    onPick: (origin: string, face: string) => void,
    last: { origin: string; face: string } | null,
    onStore?: () => void,
    look: { header?: string; button?: string; portraitOnly?: boolean } = {},
  ) {
    super(ctx, SCREEN_BG.newRun, onExit, 0.35);
    this.look = look;
    this.onPick = onPick;
    this.onStore = onStore;
    this.originId = last && ORIGINS[last.origin] ? last.origin : ORIGIN_ORDER[0];
    this.face = last && ORIGINS[this.originId].faces.includes(last.face) ? last.face : ORIGINS[this.originId].faces[0];
    this.headY = this.header(look.header ?? 'Choose your origin');
    this.body.addChild(this.dyn);
    this.build(true);
  }

  private build(animate = false): void {
    for (const ch of this.dyn.removeChildren()) kill(ch as Container);
    const { W, H } = this;
    const o = ORIGINS[this.originId];
    const btnY = H - 48;
    const m = meta();
    const open = originOpen(this.originId, m);

    // origins as tabs, 4 to a row (8 origins make two rows on a phone)
    const perRow = 4;
    const tabs = new Container();
    const at = ORIGIN_ORDER.indexOf(this.originId);
    for (let r = 0; r * perRow < ORIGIN_ORDER.length; r++) {
      const ids = ORIGIN_ORDER.slice(r * perRow, r * perRow + perRow);
      const row = tabRow(ids.map((id) => ORIGINS[id].name), at - r * perRow, ((W - 48) * ids.length) / perRow, (i) => {
        this.originId = ids[i];
        this.face = ORIGINS[this.originId].faces[0];
        this.build(true);
      }, ids.map((id) => !originOpen(id, m)));
      row.position.set(0, r * 44);
      tabs.addChild(row);
    }
    tabs.position.set(24, this.headY + 10);
    this.dyn.addChild(tabs);

    // The info panel and the portrait's story are measured first so the
    // portrait can take the room left. On short phones their text steps
    // down a size or two so the portrait stays big. The story room is sized
    // for the origin's longest story, so swiping portraits never re-lays out.
    const pw = W - 32;
    const faces = o.faces;
    const stories = faces.map((f) => o.portraits?.[f]?.story ?? '');
    const top = tabs.y + tabs.height + 10;
    const nameH = 54;
    const wantR = Math.min(132, W * 0.32);
    let info!: Container;
    let ih = 0;
    let ss = 21;
    let storyH = 0;
    for (const [fs, s2] of [[16, 21], [15, 20], [14, 19], [13, 18]]) {
      if (info) kill(info);
      ({ info, ih } = this.infoPanel(o, pw, fs));
      ss = s2;
      storyH = 0;
      for (const st of stories) {
        if (!st) continue;
        const t = storyText(st, ss, W - 56);
        storyH = Math.max(storyH, t.height + 14);
        t.destroy();
      }
      if ((btnY - 40 - ih - 12 - storyH - top - nameH) / 2 >= wantR) break;
    }
    info.position.set(16, btnY - 40 - ih);
    this.dyn.addChild(info);

    // The portraits sit on a strip: the chosen one big in the middle, its
    // neighbours smaller and faded at the sides. Dragging moves the strip
    // with the finger, each portrait growing as it nears the centre; on
    // release it eases to the nearest one (a quick flick goes to the next).
    const room = info.y - 12 - storyH - top;
    const bigR = Math.max(56, Math.min(wantR, (room - nameH) / 2));
    const cy = top + bigR + 4;
    const n = faces.length;
    const wrap = n > 2;
    const sideR = Math.round(bigR * 0.62);
    const sideDx = bigR + sideR * 0.55;
    const strip = new Container();
    strip.sortableChildren = true;
    strip.eventMode = 'none';
    const cards = faces.map((f) => {
      const c = facePortrait(f, bigR, 4);
      c.eventMode = 'none';
      strip.addChild(c);
      return c;
    });
    this.dyn.addChild(strip);
    // a locked origin: the portraits greyed, a padlock and its price below them
    if (!open) {
      const grey = new ColorMatrixFilter();
      grey.desaturate();
      grey.brightness(0.7, true);
      strip.filters = [grey];
      const badge = new Container();
      badge.eventMode = 'none';
      const price = coinBadge(ORIGIN_PRICE[this.originId], 18);
      const bw = price.width + 54;
      badge.addChild(new Graphics().roundRect(-bw / 2, -19, bw, 38, 19).fill({ color: 0x120a07, alpha: 0.92 }).stroke({ width: 2, color: C.gold }));
      const lock = padlock(1.05, C.goldLight);
      lock.position.set(-bw / 2 + 20, 0);
      price.position.set(12, 0);
      badge.addChild(lock, price);
      badge.position.set(W / 2, cy + bigR - 14);
      this.dyn.addChild(badge);
    }

    const name = headText('', 34);
    name.position.set(W / 2, cy + bigR + 22);
    this.dyn.addChild(name);
    // one dot per portrait, the chosen one lit
    const dots = new Graphics();
    this.dyn.addChild(dots);
    // the portrait's own story, told straight over the gate, no panel,
    // centred in the gap between the dots and the info panel
    const story = storyText('', ss, W - 56);
    this.dyn.addChild(story);
    const gapTop = name.y + 30;

    let shown = -1;
    const label = (i: number): void => {
      if (i === shown) return;
      shown = i;
      this.face = faces[i];
      const who = o.portraits?.[faces[i]];
      name.text = who?.name ?? o.name;
      name.scale.set(1);
      if (name.width > W - 40) name.scale.set((W - 40) / name.width);
      dots.clear();
      faces.forEach((_, k) => {
        const x = W / 2 + (k - (n - 1) / 2) * 16;
        dots.circle(x, name.y + 24, k === i ? 4.5 : 3.5).fill({ color: k === i ? C.gold : 0xffffff, alpha: k === i ? 1 : 0.35 });
      });
      if (this.cardsLine) this.cardsLine.text = this.cardsText(o, faces[i]);
      story.text = who?.story ?? '';
      story.visible = !!who?.story;
      story.position.set(W / 2, Math.round((gapTop + info.y - story.height) / 2));
    };

    const mod = (v: number): number => ((v % n) + n) % n;
    const relOf = (i: number, p: number): number => {
      if (!wrap) return i - p;
      let r = mod(i - p);
      if (r >= n / 2) r -= n;
      return r;
    };
    const minScale = sideR / bigR;
    let pos = Math.max(0, faces.indexOf(this.face));
    const layout = (): void => {
      cards.forEach((c, i) => {
        const r = relOf(i, pos);
        const t = Math.min(Math.abs(r), 1);
        c.x = W / 2 + r * sideDx;
        c.y = cy + t * bigR * 0.08;
        c.scale.set(1 - t * (1 - minScale));
        const far = Math.abs(r) - 1;
        c.alpha = far <= 0 ? 1 - t * 0.45 : Math.max(0, 0.55 * (1 - far / 0.5));
        c.zIndex = -Math.round(Math.abs(r) * 100);
      });
      label(wrap ? mod(Math.round(pos)) : Math.max(0, Math.min(n - 1, Math.round(pos))));
    };
    layout();

    let tween: gsap.core.Tween | null = null;
    let from = this.face;
    const settle = (target: number, dur = 0.35): void => {
      tween?.kill();
      const o2 = { p: pos };
      tween = gsap.to(o2, {
        p: target,
        duration: dur,
        ease: 'power3.out',
        onUpdate: () => { pos = o2.p; layout(); },
        onComplete: () => {
          tween = null;
          pos = wrap ? mod(target) : target;
          layout();
          if (this.face !== from) sfx('tap');
          from = this.face;
        },
      });
    };

    // the swipe zone: the whole portrait band, edge to edge
    const zone = new Container();
    zone.eventMode = 'static';
    zone.cursor = 'pointer';
    zone.hitArea = new Rectangle(0, top, W, bigR * 2 + 12);
    let downX: number | null = null;
    let startPos = 0;
    let moved = false;
    let lastX = 0;
    let lastT = 0;
    let vel = 0; // px per ms, smoothed
    // the browser's own event time, steadier than the clock when frames are slow
    const stamp = (e: FederatedPointerEvent): number => (e.nativeEvent as Event | undefined)?.timeStamp ?? performance.now();
    zone.on('pointerdown', (e) => {
      if (n < 2) return;
      tween?.kill();
      tween = null;
      downX = lastX = e.global.x;
      lastT = stamp(e);
      startPos = pos;
      moved = false;
      vel = 0;
    });
    zone.on('globalpointermove', (e) => {
      if (downX === null) return;
      const x = e.global.x;
      const now = stamp(e);
      const dt = Math.max(1, now - lastT);
      vel = vel * 0.6 + ((x - lastX) / dt) * 0.4;
      lastX = x;
      lastT = now;
      const dx = x - downX;
      if (Math.abs(dx) > 6) moved = true;
      if (!moved) return;
      let p = startPos - dx / sideDx;
      // no wrap: resist past the ends
      if (!wrap && p < 0) p = p * 0.3;
      if (!wrap && p > n - 1) p = n - 1 + (p - (n - 1)) * 0.3;
      pos = p;
      layout();
    });
    const up = (e: FederatedPointerEvent): void => {
      if (downX === null) return;
      downX = null;
      const base = Math.round(startPos);
      let target: number;
      if (!moved) {
        // a tap on a side portrait brings it to the middle
        const lx = zone.toLocal(e.global).x - W / 2;
        target = Math.abs(lx) > bigR * 0.8 ? base + (lx > 0 ? 1 : -1) : base;
      } else {
        if (stamp(e) - lastT > 80) vel = 0; // held still before letting go
        const proj = pos - (vel * 140) / sideDx;
        target = Math.max(base - 1, Math.min(base + 1, Math.round(proj)));
      }
      if (!wrap) target = Math.max(0, Math.min(n - 1, target));
      settle(target, moved ? 0.35 : 0.3);
    };
    zone.on('pointerup', up);
    zone.on('pointerupoutside', up);
    this.dyn.addChild(zone);

    const go = open
      ? new Btn(this.look.button ?? 'Next: choose wand', 270, 56, () => this.onPick(this.originId, this.face), 'green')
      : new Btn(`Unlock · ${ORIGIN_PRICE[this.originId]} COIN`, 270, 56, () => this.unlock(), 'gold');
    go.position.set(W / 2, btnY);
    this.dyn.addChild(go);

    if (animate) {
      const mid = cards[faces.indexOf(this.face)] ?? cards[0];
      gsap.from(mid.scale, { x: 0.85, y: 0.85, duration: 0.35, ease: 'back.out(2)' });
      gsap.from([strip, name, story, info], { alpha: 0, duration: 0.3, stagger: 0.05 });
    }
  }

  /** A locked origin's button: buy it here, or open the Store's Origins tab. */
  private unlock(): void {
    const id = this.originId;
    const o = ORIGINS[id];
    const price = ORIGIN_PRICE[id];
    const st = originState(id);
    popup(
      this,
      (box, w) => {
        const t = headText(`${o.name} is locked`, 26);
        t.anchor.set(0.5, 0);
        t.position.set(w / 2, 0);
        box.addChild(t);
        const have = meta().coin;
        const body = bodyText(
          st === 'buy'
            ? `Unlock it for ${price} COIN to play it in every run from now on. You have ${have} COIN.`
            : `It costs ${price} COIN and you have ${have}. Finish runs to earn the other ${price - have}.`,
          16,
          C.text,
          { align: 'center', wordWrap: true, wordWrapWidth: w, lineHeight: 21 },
        );
        body.anchor.set(0.5, 0);
        body.position.set(w / 2, 40);
        box.addChild(body);
        return body.y + body.height;
      },
      [
        {
          label: `Unlock for ${price} COIN`,
          tone: 'gold',
          enabled: st === 'buy',
          onTap: () => {
            if (!buyOrigin(id)) return;
            sfx('coin');
            this.toast(`${o.name} unlocked!`);
            this.build(true);
          },
        },
        ...(this.onStore ? [{ label: 'Open the Store', onTap: () => this.onStore?.() }] : []),
        { label: 'Close' },
      ],
    );
  }

  /** "Lucky Penny x3, Pocket Torch, Patch Job": the portrait's own card first. */
  private cardsText(o: (typeof ORIGINS)[string], face: string): string {
    const own = o.portraits?.[face]?.card;
    const cards = originCards(o.id);
    return [...cards.filter((c) => c.id === own).map((c) => `${c.name} x${1 + SIGNATURE_EXTRA}`), ...cards.filter((c) => c.id !== own).map((c) => c.name)].join(', ');
  }

  /** Stats, passive and starting relic on a dark panel. */
  private infoPanel(o: (typeof ORIGINS)[string], pw: number, fs: number): { info: Container; ih: number } {
    const info = new Container();
    let y = 16;
    const gap = fs >= 16 ? 8 : 5;
    const line = (label: string, text: string, icon?: Sprite, plain = false): void => {
      const tag = bodyText(label, fs - 3, C.gold, { fontWeight: '600', letterSpacing: 2 });
      tag.position.set(16, y);
      info.addChild(tag);
      y += tag.height + 1;
      const x = icon ? 54 : 16;
      if (icon) {
        icon.anchor.set(0.5);
        icon.width = icon.height = 30;
        icon.position.set(32, y + 13);
        info.addChild(icon);
      }
      // plain text can be rewritten later (the STARTING CARDS line changes with the portrait)
      const t = plain
        ? bodyText(text, fs, C.text, { wordWrap: true, wordWrapWidth: pw - x - 16, lineHeight: Math.round(fs * 1.25) })
        : richBody(text, fs, C.text, { wordWrapWidth: pw - x - 16, lineHeight: Math.round(fs * 1.25) });
      t.position.set(x, y);
      info.addChild(t);
      y += Math.max(t.height, icon ? 28 : 0) + gap;
    };
    // Duel: the origin's 3 cards themselves, side by side (1 of each is the duel deck); tap one to see it big
    if (this.look.portraitOnly) {
      this.cardsLine = null;
      const ids = originCards(o.id).map((c) => c.id);
      const gap = 10;
      const sc = Math.min((pw - gap * 2) / 3 / CARD_SIZE.w, (fs * 11) / CARD_SIZE.h);
      const cw = CARD_SIZE.w * sc;
      const ch = CARD_SIZE.h * sc;
      ids.forEach((id, i) => {
        const v = cardSprite(id, sc);
        v.label = `originCard${i}`;
        for (const ic of v.icons) ic.sprite.eventMode = 'none';
        v.position.set(pw / 2 + (i - (ids.length - 1) / 2) * (cw + gap), ch / 2);
        v.eventMode = 'static';
        v.cursor = 'pointer';
        v.on('pointertap', (e) => {
          e.stopPropagation();
          inspectCard(this, id);
        });
        info.addChild(v);
      });
      return { info, ih: ch };
    }
    line('STATS', o.stat_text);
    line('PASSIVE', o.passive_text);
    const relic = RELIC_BY_ID[o.relic];
    if (relic) line(`STARTING RELIC · ${relic.name.toUpperCase()}`, relic.text, new Sprite(relicTex(relic.id)));
    if (originCards(o.id).length) {
      line('STARTING CARDS', this.cardsText(o, this.face), undefined, true);
      this.cardsLine = info.children[info.children.length - 1] as unknown as { text: string };
    } else this.cardsLine = null;
    const ih = y + 4;
    const frame = paintedPanel(pw, ih, 'dark', 22) ?? panel(pw, ih, 10, 0.92);
    info.addChildAt(frame, 0);
    return { info, ih };
  }
}
