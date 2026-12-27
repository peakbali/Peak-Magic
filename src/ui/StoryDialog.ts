// Story chat boxes (data/story.json via game/story.ts): a dimmed screen, a box
// at the bottom with the speaker's round portrait, tap to continue, and a
// small Skip button. A scene's pictures fill the whole screen behind the box and
// glide a little on every line (Khen 2026-12-26). Nothing here touches the run: it only shows text.

import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import gsap from 'gsap';
import { HOUSES } from '../game/data';
import type { StoryBox } from '../game/story';
import { T, faceTex, has } from './assets';
import { onBack } from './back';
import { Petals, hasPetals } from './petals';
import { C, FONT_STORY, bodyText, headText, hex } from './theme';
import { logError } from '../crash';

export interface DialogDims {
  W: number;
  H: number;
  top?: number;
  ext?: number;
  foot?: number;
}

const PR = 46; // portrait radius
const CHAR_S = 0.014; // typing speed, seconds per letter

function portraitTex(b: StoryBox): Texture | null {
  if (b.kind === 'player' || b.kind === 'cast') return faceTex(b.face);
  // Dreaming Cleverdore: his face from the dream painting, when it is loaded
  if (b.dream && has('portal_cleverdore_dream_face')) return T('portal_cleverdore_dream_face');
  // Oneiros: the Oneiroi's faceless head, when it is loaded
  if (b.kind === 'oneiros' && has('portal_oneiros_face')) return T('portal_oneiros_face');
  if (b.kind === 'head' && b.house && has(`crest_${b.house}`)) return T(`crest_${b.house}`);
  if (b.kind === 'enemy' && b.enemy && has(`enemy_${b.enemy}`)) return T(`enemy_${b.enemy}`);
  return null;
}

function nameColor(b: StoryBox): number {
  if (b.kind === 'player') return C.goldLight;
  if (b.dream || b.kind === 'oneiros') return 0xd6a8ff;
  if (b.kind === 'enemy') return 0xff9a8a;
  if (b.kind === 'head' && b.house && HOUSES[b.house]) return hex(HOUSES[b.house].color2 ?? '#ffffff');
  return 0xcfe6ff;
}

/** A round portrait with a gold ring. */
function portrait(b: StoryBox): Container {
  const c = new Container();
  c.eventMode = 'none';
  const tex = portraitTex(b);
  c.addChild(new Graphics().circle(0, 0, PR + 4).fill({ color: 0x0b0806 }));
  if (tex) {
    const s = new Sprite(tex);
    s.anchor.set(0.5, b.kind === 'enemy' && !b.dream ? 0.45 : 0.5);
    // the plain Cleverdore art stands in for his dream face, tinted purple
    if (b.dream && tex !== T('portal_cleverdore_dream_face')) s.tint = 0xb58cff;
    const k = (PR * 2) / Math.min(tex.width || 1, tex.height || 1);
    s.scale.set(b.kind === 'head' ? k * 0.9 : k);
    const mask = new Graphics().circle(0, 0, PR).fill(0xffffff);
    s.mask = mask;
    c.addChild(s, mask);
  } else {
    const t = headText(b.name.split(' ').map((w) => w[0]).join('').slice(0, 2), 40);
    t.anchor.set(0.5);
    c.addChild(t);
  }
  const ring = b.dream || b.kind === 'oneiros' ? 0xa070ff : C.gold;
  c.addChild(new Graphics().circle(0, 0, PR + 2).stroke({ width: 4, color: ring }).circle(0, 0, PR + 6).stroke({ width: 2, color: 0x050302 }));
  return c;
}

/**
 * Where the camera looks on each story picture (0..1 of its width / height). It
 * travels one way, left to right, an even step per line (Khen 2026-12-26: never back).
 */
const VIEWS: Record<string, { from: number; to: number; y: number }> = {
  portal_door_shut: { from: 0.54, to: 0.54, y: 0.5 },
  portal_door_eye: { from: 0.54, to: 0.6, y: 0.5 },
  // the Oneiroi stands still in the middle: its petals move instead (petals.ts)
  portal_oneiros: { from: 0.4, to: 0.4, y: 0.3 },
  portal_oneiros_tall: { from: 0.48, to: 0.48, y: 0.25 },
  portal_cleverdore_dream: { from: 0.38, to: 0.6, y: 0.25 },
  portal_dawn: { from: 0.3, to: 0.66, y: 0.5 },
};
const VIEW = { from: 0.38, to: 0.62, y: 0.5 };
/** A little bigger than the screen, so there is always room to glide. */
const ZOOM = 1.1;
const GLIDE_S = 1.1;
/**
 * The eye in the Door: portal_door_shut and portal_door_eye are the same painting
 * but for the eye, so going from one to the other opens it in place. Its corners and
 * the middle (curve control) heights of the shut lid line and the open lids, 0..1.
 */
const EYE = { l: [0.385, 0.535], r: [0.7, 0.495], midX: 0.55, shut: 0.558, top: 0.4, bottom: 0.572 };

/** A story picture filling `w` x `h`, no frame. `lines` is how many lines it stays up for; glide() moves on one line. */
class StageArt extends Container {
  private art: Sprite;
  private stop = 0;
  private lid = { p: 0 };
  private eyeTl?: gsap.core.Timeline;

  constructor(public picture: string, private w: number, h: number, private lines: number) {
    super();
    const tex = T(picture);
    this.art = new Sprite(tex);
    const k = Math.max(w / (tex.width || 1), h / (tex.height || 1)) * ZOOM;
    this.art.scale.set(k);
    const view = VIEWS[picture] ?? VIEW;
    this.art.position.set(this.lookAt(lines > 1 ? view.from : (view.from + view.to) / 2), Math.min(0, Math.max(h - tex.height * k, h / 2 - tex.height * k * view.y)));
    const mask = new Graphics().rect(0, 0, w, h).fill(0xffffff);
    this.art.mask = mask;
    if (hasPetals(picture)) this.art.addChild(new Petals(picture, tex.width, tex.height));
    this.addChild(this.art, mask);
  }

  private lookAt(fx: number): number {
    return Math.min(0, Math.max(this.w - this.art.width, this.w / 2 - this.art.width * fx));
  }

  glide(): void {
    const view = VIEWS[this.picture] ?? VIEW;
    if (this.stop >= this.lines - 1) return;
    this.stop++;
    const to = view.from + ((view.to - view.from) * this.stop) / (this.lines - 1);
    gsap.to(this.art, { x: this.lookAt(to), duration: GLIDE_S, ease: 'sine.inOut', overwrite: true });
  }

  /** The eye flutters, then opens: the lids part along the shut line, and the open painting takes over. */
  openEye(): void {
    this.picture = 'portal_door_eye';
    const tex = T(this.picture);
    const { width: w, height: h } = this.art.texture;
    const full = new Sprite(tex);
    const slit = new Sprite(tex);
    for (const s of [full, slit]) s.setSize(w, h);
    full.alpha = 0;
    const lids = new Graphics();
    slit.mask = lids;
    this.art.addChild(full, slit, lids);
    const e = EYE;
    const draw = (): void => {
      const top = e.shut + (e.top - e.shut) * this.lid.p;
      const bottom = e.shut + (e.bottom - e.shut) * this.lid.p;
      lids.clear().moveTo(e.l[0] * w, e.l[1] * h).quadraticCurveTo(e.midX * w, top * h, e.r[0] * w, e.r[1] * h).quadraticCurveTo(e.midX * w, bottom * h, e.l[0] * w, e.l[1] * h).fill(0xffffff);
    };
    draw();
    this.eyeTl = gsap.timeline({ onUpdate: draw })
      .to(this.lid, { p: 0.22, duration: 0.3, ease: 'sine.out' }, 0.3)
      .to(this.lid, { p: 0.06, duration: 0.2, ease: 'sine.in' })
      .to(this.lid, { p: 1, duration: 0.8, ease: 'power2.inOut' }, '+=0.15')
      .to(full, { alpha: 1, duration: 0.6 }, '-=0.5');
  }

  override destroy(): void {
    this.eyeTl?.kill();
    gsap.killTweensOf(this);
    gsap.killTweensOf(this.art);
    super.destroy({ children: true });
  }
}

/**
 * Plays a scene over `host` and resolves when the last box is closed or Skip
 * is tapped. Always resolves, even if something goes wrong while drawing.
 */
export function playStory(host: Container, d: DialogDims, boxes: StoryBox[]): Promise<void> {
  if (!boxes.length || host.destroyed) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const { W, H } = d;
    const ext = d.ext ?? 0;
    const layer = new Container();
    layer.label = 'storyDialog';
    layer.eventMode = 'static';
    layer.cursor = 'pointer';
    // a scene with pictures gets a nearly black stage, until the first one fills it
    const dim = new Graphics().rect(-ext - 10, -100, W + ext * 2 + 20, H + 200).fill({ color: 0x07030f, alpha: boxes.some((b) => b.img) ? 0.92 : 0.55 });
    layer.addChild(dim);
    layer.hitArea = { contains: () => true };

    const boxW = W - 24;
    const boxH = 172;
    const boxY = H - boxH - 24;
    const frame = new Container();
    frame.eventMode = 'none';
    frame.position.set(12, boxY);
    const g = new Graphics();
    g.roundRect(0, 0, boxW, boxH, 14).fill({ color: 0x140e0b, alpha: 0.96 }).stroke({ width: 3, color: 0x050302 });
    g.roundRect(4, 4, boxW - 8, boxH - 8, 11).stroke({ width: 1.5, color: C.gold, alpha: 0.8 });
    frame.addChild(g);
    const text = new Text({ text: '', style: { fontFamily: 'Barlow Condensed', fontSize: 20, fontWeight: '500', fill: C.text, lineHeight: 24, wordWrap: true, wordWrapWidth: boxW - 36 } });
    text.position.set(18, 40);
    frame.addChild(text);
    const more = bodyText('▼', 16, C.gold);
    more.anchor.set(0.5, 1);
    more.position.set(boxW / 2, boxH - 8);
    frame.addChild(more);
    gsap.to(more, { alpha: 0.2, duration: 0.5, yoyo: true, repeat: -1 });
    const count = bodyText('', 13, C.textDim);
    count.anchor.set(0, 1);
    count.position.set(14, boxH - 8);
    frame.addChild(count);
    layer.addChild(frame);

    // the scene's picture (if any) fills the screen behind the box
    const stage = new Container();
    stage.eventMode = 'none';
    stage.position.set(-ext - 2, 0);
    layer.addChildAt(stage, 1);
    const stageW = W + ext * 2 + 4;
    let current: StageArt | null = null;
    /** How many lines, from this one on, keep showing `name`. */
    const linesLeft = (name: string): number => {
      const end = boxes.findIndex((b, k) => k > i && !!b.img && b.img !== name);
      return (end < 0 ? boxes.length : end) - i;
    };
    /** Same picture: the camera glides on. New picture: it slides in and pushes the old one out. */
    const showPicture = (name?: string): void => {
      if (!name || name === current?.picture || !has(name)) return current?.glide();
      if (name === 'portal_door_eye' && current?.picture === 'portal_door_shut') return current.openEye();
      const old = current;
      const art = new StageArt(name, stageW, H + (d.foot ?? 0), linesLeft(name));
      current = art;
      stage.addChild(art);
      if (!old) return;
      art.x = stageW;
      gsap.to(art, { x: 0, duration: 0.8, ease: 'power2.inOut' });
      gsap.to(old, { x: -stageW, duration: 0.8, ease: 'power2.inOut', overwrite: true, onComplete: () => old.destroy() });
    };

    // name plate and portrait sit on the box's top edge
    const head = new Container();
    head.eventMode = 'none';
    layer.addChild(head);

    // small Skip button in the box's bottom-right corner
    const skip = new Container();
    skip.label = 'storySkip';
    skip.eventMode = 'static';
    skip.cursor = 'pointer';
    const st = bodyText('SKIP  ›', 15, C.goldLight, { fontWeight: '600', letterSpacing: 1 });
    st.anchor.set(0.5);
    const sw = st.width + 22;
    skip.addChild(new Graphics().roundRect(-sw / 2, -15, sw, 30, 15).fill({ color: 0x000000, alpha: 0.55 }).stroke({ width: 1.5, color: C.gold, alpha: 0.7 }), st);
    skip.hitArea = { contains: (x: number, y: number) => Math.abs(x) <= sw / 2 + 10 && Math.abs(y) <= 24 };
    skip.position.set(12 + boxW - sw / 2 - 10, boxY + boxH - 24);
    layer.addChild(skip);

    let i = -1;
    let full = '';
    let typing: gsap.core.Tween | null = null;
    let finished = false;

    const close = (): void => {
      if (finished) return;
      finished = true;
      typing?.kill();
      shimmer?.kill();
      gsap.killTweensOf(more);
      layer.eventMode = 'none';
      gsap.to(layer, {
        alpha: 0,
        duration: 0.2,
        onComplete: () => {
          if (!layer.destroyed) layer.destroy({ children: true });
          resolve();
        },
      });
      // never wait on a stuck animation
      setTimeout(resolve, 600);
    };

    // Oneiros (the voice from the Door) speaks from a dark box with shimmering purple text
    const dreamBox = new Graphics();
    dreamBox.roundRect(0, 0, boxW, boxH, 14).fill({ color: 0x0c0618, alpha: 0.97 }).stroke({ width: 3, color: 0x050302 });
    dreamBox.roundRect(4, 4, boxW - 8, boxH - 8, 11).stroke({ width: 1.5, color: 0xa070ff, alpha: 0.9 });
    dreamBox.visible = false;
    frame.addChildAt(dreamBox, 1);
    let shimmer: gsap.core.Tween | null = null;

    const show = (b: StoryBox): void => {
      head.removeChildren().forEach((c) => c.destroy({ children: true }));
      showPicture(b.img);
      const oneiros = b.kind === 'oneiros';
      dreamBox.visible = oneiros;
      shimmer?.kill();
      shimmer = null;
      text.alpha = 1;
      text.style.fill = oneiros ? 0xe2c8ff : C.text;
      if (oneiros) shimmer = gsap.to(text, { alpha: 0.55, duration: 1.1, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      const narrator = b.kind === 'narrator' || oneiros;
      const right = b.kind === 'player';
      const style = text.style;
      style.fontFamily = narrator ? FONT_STORY : 'Barlow Condensed';
      style.fontStyle = narrator ? 'italic' : 'normal';
      style.fontWeight = narrator ? '600' : '500';
      style.fontSize = narrator ? 21 : 20;
      style.align = narrator ? 'center' : 'left';
      text.anchor.set(narrator ? 0.5 : 0, 0);
      const godFace = oneiros && has('portal_oneiros_face');
      text.position.set(narrator ? boxW / 2 : 18, narrator ? (oneiros ? (godFace ? 40 : 30) : 20) : 40);
      if (godFace) {
        // the Oneiroi's head in a purple ring, its name beside it
        const p = portrait(b);
        const px = 12 + PR + 14;
        p.position.set(px, boxY - 14);
        const name = headText('ONEIROS', 22, { fill: nameColor(b) });
        name.anchor.set(0, 1);
        name.position.set(px + PR + 12, boxY - 4);
        head.addChild(name, p);
        gsap.from(p.scale, { x: 0.8, y: 0.8, duration: 0.25, ease: 'back.out(2)' });
      } else if (oneiros) {
        const name = headText('ONEIROS', 22, { fill: nameColor(b) });
        name.anchor.set(0.5, 1);
        name.position.set(W / 2, boxY - 4);
        head.addChild(name);
      } else if (!narrator) {
        const p = portrait(b);
        const px = right ? W - 12 - PR - 14 : 12 + PR + 14;
        p.position.set(px, boxY - 14);
        const name = headText(b.name.toUpperCase(), 22, { fill: nameColor(b) });
        name.anchor.set(right ? 1 : 0, 1);
        name.position.set(right ? px - PR - 12 : px + PR + 12, boxY - 4);
        head.addChild(name, p);
        gsap.from(p.scale, { x: 0.8, y: 0.8, duration: 0.25, ease: 'back.out(2)' });
      }
      full = b.text;
      text.text = '';
      const prog = { n: 0 };
      typing?.kill();
      typing = gsap.to(prog, {
        n: full.length,
        // the dream god talks slowly
        duration: Math.min(oneiros ? 3.2 : 2.2, full.length * CHAR_S * (oneiros ? 2.2 : 1)),
        ease: 'none',
        onUpdate: () => {
          if (!text.destroyed) text.text = full.slice(0, Math.round(prog.n));
        },
        onComplete: () => {
          typing = null;
          if (!text.destroyed) text.text = full;
        },
      });
      count.text = `${i + 1} / ${boxes.length}`;
    };

    const next = (): void => {
      if (finished) return;
      try {
        // a tap while the line is still typing shows all of it
        if (typing) {
          typing.kill();
          typing = null;
          text.text = full;
          return;
        }
        i++;
        if (i >= boxes.length) return close();
        show(boxes[i]);
      } catch (err) {
        logError('story box failed', err);
        close();
      }
    };

    layer.on('pointertap', next);
    skip.on('pointertap', (e) => {
      e.stopPropagation();
      close();
    });
    onBack(layer, close);
    layer.on('destroyed', () => resolve());

    host.addChild(layer);
    layer.alpha = 0;
    gsap.to(layer, { alpha: 1, duration: 0.25 });
    next();
  });
}

/**
 * A choice over `host` (the ending after Dreaming Cleverdore): a dimmed
 * screen, a question, and one button per option. Resolves with the index
 * picked. No Skip: the story waits for an answer (Back picks the first).
 */
export function pickChoice(host: Container, d: DialogDims, question: string, options: string[]): Promise<number> {
  if (host.destroyed || !options.length) return Promise.resolve(0);
  return new Promise<number>((resolve) => {
    const { W, H } = d;
    const ext = d.ext ?? 0;
    const layer = new Container();
    layer.label = 'storyChoice';
    layer.eventMode = 'static';
    layer.addChild(new Graphics().rect(-ext - 10, -100, W + ext * 2 + 20, H + 200).fill({ color: 0x07030f, alpha: 0.78 }));
    layer.hitArea = { contains: () => true };
    const q = new Text({ text: question, style: { fontFamily: FONT_STORY, fontStyle: 'italic', fontWeight: '600', fontSize: 24, fill: 0xe2c8ff, align: 'center', wordWrap: true, wordWrapWidth: W - 60 } });
    q.anchor.set(0.5);
    q.position.set(W / 2, H * 0.42 - options.length * 40);
    layer.addChild(q);
    let done = false;
    const pick = (i: number): void => {
      if (done) return;
      done = true;
      gsap.to(layer, { alpha: 0, duration: 0.25, onComplete: () => !layer.destroyed && layer.destroy({ children: true }) });
      resolve(i);
    };
    options.forEach((label, i) => {
      const b = new Container();
      b.label = `storyChoice${i}`;
      b.eventMode = 'static';
      b.cursor = 'pointer';
      const t = headText(label.toUpperCase(), 26, { fill: 0xfff0d0 });
      t.anchor.set(0.5);
      const bw = Math.max(240, t.width + 40);
      b.addChild(new Graphics().roundRect(-bw / 2, -30, bw, 60, 14).fill({ color: i ? 0x2a1240 : 0x14203a }).stroke({ width: 3, color: i ? 0xb07cff : 0x8ab8ff }), t);
      b.position.set(W / 2, H * 0.5 + i * 84);
      b.on('pointertap', (e) => {
        e.stopPropagation();
        pick(i);
      });
      layer.addChild(b);
      gsap.from(b, { alpha: 0, y: b.y + 20, duration: 0.4, delay: 0.2 + i * 0.12 });
    });
    onBack(layer, () => pick(0));
    layer.on('destroyed', () => pick(0));
    host.addChild(layer);
    layer.alpha = 0;
    gsap.to(layer, { alpha: 1, duration: 0.3 });
  });
}
