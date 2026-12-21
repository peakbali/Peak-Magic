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
import { buyOrigin, meta, originOpen, originState, ORIGIN_PRICE, unlockProgress, unlockText } from '../../game/meta';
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
  /** Moves the "x3" tag to the shown portrait's own card (a normal run's card row). */
  private markOwn: ((face: string) => void) | null = null;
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

    // Duel: the panel holds only the 3 cards, with the portrait's story above it.
    // A normal run: no story; the origin's 3 cards in a row, then a compact
    // panel (stats, passive, relic). Everything is measured first so the
    // portrait takes the room left, and on short phones the text and cards
    // step down so it all fits on one screen.
    const pw = W - 32;
    const faces = o.faces;
    const top = tabs.y + tabs.height + 10;
    const nameH = 54;
    const wantR = Math.min(132, W * 0.32);
    const duel = !!this.look.portraitOnly;
    const stories = duel ? faces.map((f) => o.portraits?.[f]?.story ?? '') : [];
    let info!: Container;
    let ih = 0;
    let ss = 21;
    let storyH = 0;
    let row: Container | null = null;
    let bigR = 0;
    if (duel) {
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
      bigR = Math.max(56, Math.min(wantR, (info.y - 12 - storyH - top - nameH) / 2));
    } else {
      // the cards take up to about half the room the panel leaves, each at most a third of the row wide
      const gapC = 10;
      const maxCh = (((pw - gapC * 2) / 3) * CARD_SIZE.h) / CARD_SIZE.w;
      let free = 0;
      for (const fs of [15, 14, 13, 12]) {
        if (info) kill(info);
        ({ info, ih } = this.infoPanel(o, pw, fs));
        free = btnY - 40 - ih - 10 - 10 - top - nameH;
        if ((free - Math.min(maxCh, Math.max(110, free * 0.47))) / 2 >= Math.min(wantR, 70)) break;
      }
      let rowH = Math.min(maxCh, Math.max(110, free * 0.47));
      bigR = Math.max(44, Math.min(wantR, (free - rowH) / 2));
      rowH = Math.min(maxCh, free - bigR * 2);
      info.position.set(16, btnY - 40 - ih);
      row = this.cardRow(o, pw, rowH / CARD_SIZE.h, gapC);
      row.position.set(16, info.y - 10 - rowH);
    }
    this.dyn.addChild(info);
    if (row) this.dyn.addChild(row);

    // The portraits sit on a strip: the chosen one big in the middle, its
    // neighbours smaller and faded at the sides. Dragging moves the strip
    // with the finger, each portrait growing as it nears the centre; on
    // release it eases to the nearest one (a quick flick goes to the next).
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
      // a Nightmare-only origin shows its progress (1/2) instead of a price
      const u = o.unlock;
      let price: Container;
      if (u) {
        const t = bodyText(`${Math.min(unlockProgress(u, m), u.count)}/${u.count}`, 18, C.goldLight, { fontWeight: '700' });
        t.anchor.set(0.5);
        price = t;
      } else price = coinBadge(ORIGIN_PRICE[this.originId], 18);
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
      this.markOwn?.(faces[i]);
      story.text = duel ? who?.story ?? '' : '';
      story.visible = !!story.text;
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
      : o.unlock
        ? new Btn(unlockText(o.unlock), 270, 56, () => this.unlock())
        : new Btn(`Unlock · ${ORIGIN_PRICE[this.originId]} COIN`, 270, 56, () => this.unlock(), 'gold');
    go.position.set(W / 2, btnY);
    this.dyn.addChild(go);

    if (animate) {
      const mid = cards[faces.indexOf(this.face)] ?? cards[0];
      gsap.from(mid.scale, { x: 0.85, y: 0.85, duration: 0.35, ease: 'back.out(2)' });
      gsap.from([strip, name, story, info, ...(row ? [row] : [])], { alpha: 0, duration: 0.3, stagger: 0.05 });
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
        const u = o.unlock;
        const body = bodyText(
          u
            ? `${unlockText(u)} (${Math.min(unlockProgress(u), u.count)}/${u.count}).`
            : st === 'buy'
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
        ...(o.unlock
          ? []
          : [
              {
                label: `Unlock for ${price} COIN`,
                tone: 'gold' as const,
                enabled: st === 'buy',
                onTap: () => {
                  if (!buyOrigin(id)) return;
                  sfx('coin');
                  this.toast(`${o.name} unlocked!`);
                  this.build(true);
                },
              },
            ]),
        ...(o.unlock ? [] : this.onStore ? [{ label: 'Open the Store', onTap: () => this.onStore?.() }] : []),
        { label: 'Close' },
      ],
    );
  }

  /** Duel: the origin's 3 cards. A normal run: stats, passive and starting relic, compact, on a dark panel. */
  private infoPanel(o: (typeof ORIGINS)[string], pw: number, fs: number): { info: Container; ih: number } {
    const info = new Container();
    // Duel: the origin's 3 cards themselves, side by side (1 of each is the duel deck); tap one to see it big
    if (this.look.portraitOnly) {
      const sc = Math.min((pw - 20) / 3 / CARD_SIZE.w, (fs * 11) / CARD_SIZE.h);
      info.addChild(this.cardRow(o, pw, sc, 10, false));
      return { info, ih: CARD_SIZE.h * sc };
    }
    // one line per fact: a short gold tag (or the relic's icon) on the left, the text beside it
    const tagW = Math.round(fs * 5.2);
    const textW = pw - 16 - tagW - 14;
    const lh = Math.round(fs * 1.22);
    let y = 12;
    const line = (tag: Container, text: Container): void => {
      tag.position.set(16, y + (tag instanceof Sprite ? 0 : 2));
      text.position.set(16 + tagW, y);
      info.addChild(tag, text);
      y += Math.max(text.height, tag.height) + (fs >= 14 ? 9 : 7);
    };
    const tag = (s: string): Text => bodyText(s, fs - 3, C.gold, { fontWeight: '600', letterSpacing: 1.5 });
    line(tag('STATS'), richBody(o.stat_text, fs, C.text, { wordWrapWidth: textW, lineHeight: lh }));
    line(tag('PASSIVE'), richBody(o.passive_text, fs, C.text, { wordWrapWidth: textW, lineHeight: lh }));
    const relic = RELIC_BY_ID[o.relic];
    if (relic) {
      const icon = new Sprite(relicTex(relic.id));
      icon.width = icon.height = Math.round(fs * 2.4);
      const box = new Container();
      const nm = bodyText(relic.name, fs, C.goldLight, { fontWeight: '700' });
      const tx = richBody(relic.text, fs, C.text, { wordWrapWidth: textW, lineHeight: lh });
      tx.y = nm.height;
      box.addChild(nm, tx);
      line(icon, box);
    }
    const ih = y + 3;
    const frame = paintedPanel(pw, ih, 'dark', 22) ?? panel(pw, ih, 10, 0.92);
    info.addChildAt(frame, 0);
    return { info, ih };
  }

  /** The origin's 3 cards side by side across width pw; tap one to see it big.
   *  In a normal run the shown portrait's own card wears an "x3" tag (a run
   *  starts with 1 of each plus SIGNATURE_EXTRA more of that one). */
  private cardRow(o: (typeof ORIGINS)[string], pw: number, sc: number, gap: number, tagOwn = true): Container {
    const row = new Container();
    const ids = originCards(o.id).map((c) => c.id);
    const cw = CARD_SIZE.w * sc;
    const ch = CARD_SIZE.h * sc;
    const tags: Container[] = [];
    ids.forEach((id, i) => {
      const v = cardSprite(id, sc);
      v.label = `originCard${i}`;
      for (const ic of v.icons) ic.sprite.eventMode = 'none';
      const x = pw / 2 + (i - (ids.length - 1) / 2) * (cw + gap);
      v.position.set(x, ch / 2);
      v.eventMode = 'static';
      v.cursor = 'pointer';
      v.on('pointertap', (e) => {
        e.stopPropagation();
        inspectCard(this, id);
      });
      row.addChild(v);
      if (!tagOwn) return;
      const t = new Container();
      t.eventMode = 'none';
      const k = Math.max(0.75, Math.min(1, ch / 180));
      const lbl = headText(`x${1 + SIGNATURE_EXTRA}`, Math.round(17 * k), { fill: C.goldLight });
      const bw = Math.max(36 * k, lbl.width + 16 * k);
      const bh = Math.round(26 * k);
      t.addChild(new Graphics().roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2).fill({ color: 0x120a07, alpha: 0.94 }).stroke({ width: 2, color: C.gold }), lbl);
      t.position.set(x + cw / 2 - bw / 2 + 4, 4);
      t.visible = false;
      row.addChild(t);
      tags.push(t);
    });
    this.markOwn = tagOwn
      ? (face: string): void => {
          const own = o.portraits?.[face]?.card;
          ids.forEach((id, i) => (tags[i].visible = id === own));
        }
      : null;
    return row;
  }
}
