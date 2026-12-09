// Story chat boxes (data/story.json via game/story.ts): a dimmed screen, a box
// at the bottom with the speaker's round portrait, tap to continue, and a
// small Skip button. Nothing here touches the run: it only shows text.

import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import gsap from 'gsap';
import { HOUSES } from '../game/data';
import type { StoryBox } from '../game/story';
import { T, faceTex, has } from './assets';
import { onBack } from './back';
import { C, FONT_STORY, bodyText, headText, hex } from './theme';
import { logError } from '../crash';

export interface DialogDims {
  W: number;
  H: number;
  top?: number;
  ext?: number;
}

const PR = 46; // portrait radius
const CHAR_S = 0.014; // typing speed, seconds per letter

function portraitTex(b: StoryBox): Texture | null {
  if (b.kind === 'player' || b.kind === 'cast') return faceTex(b.face);
  if (b.kind === 'head' && b.house && has(`crest_${b.house}`)) return T(`crest_${b.house}`);
  if (b.kind === 'enemy' && b.enemy && has(`enemy_${b.enemy}`)) return T(`enemy_${b.enemy}`);
  return null;
}

function nameColor(b: StoryBox): number {
  if (b.kind === 'player') return C.goldLight;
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
    s.anchor.set(0.5, b.kind === 'enemy' ? 0.45 : 0.5);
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
  c.addChild(new Graphics().circle(0, 0, PR + 2).stroke({ width: 4, color: C.gold }).circle(0, 0, PR + 6).stroke({ width: 2, color: 0x050302 }));
  return c;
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
    const dim = new Graphics().rect(-ext - 10, -100, W + ext * 2 + 20, H + 200).fill({ color: 0x000000, alpha: 0.55 });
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

    const show = (b: StoryBox): void => {
      head.removeChildren().forEach((c) => c.destroy({ children: true }));
      const narrator = b.kind === 'narrator';
      const right = b.kind === 'player';
      const style = text.style;
      style.fontFamily = narrator ? FONT_STORY : 'Barlow Condensed';
      style.fontStyle = narrator ? 'italic' : 'normal';
      style.fontWeight = narrator ? '600' : '500';
      style.fontSize = narrator ? 21 : 20;
      style.align = narrator ? 'center' : 'left';
      text.anchor.set(narrator ? 0.5 : 0, 0);
      text.position.set(narrator ? boxW / 2 : 18, narrator ? 20 : 40);
      if (!narrator) {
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
        duration: Math.min(2.2, full.length * CHAR_S),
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
