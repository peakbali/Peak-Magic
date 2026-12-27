// Shared pieces for the run screens (title, map, rewards, rest, shop, events).
// Kept separate from the combat HUD so the two can be restyled independently.

import { stageColor } from '../../game/familiarEvo';
import { Assets, Container, FederatedPointerEvent, FillGradient, Graphics, Sprite, Text, Texture } from 'pixi.js';
import { richBody } from '../richText';
import gsap from 'gsap';
import { cardDef, familiarAt, RELIC_BY_ID } from '../../game/data';
import type { FamiliarStage } from '../../game/types';
import { familiarUnlocked } from '../../game/meta';
import { familiarBadge, stageSymbol } from '../familiarArt';
import { actOf, potionSlots, type RunState } from '../../game/run';
import { ensureStory } from '../../game/story';
import { storyBg } from '../storyArt';
import { POTION_BY_ID } from '../../game/potions';
import { potionSlot } from '../potionArt';
import { canCraftAnything } from '../../game/craft';
import { RENDER_RES, T as artT, has as artHas } from '../assets';
import { CARD_H, CARD_W, CardView, TEXT_RES } from '../CardView';
import { C, FONT_BODY, bodyText, headText, numText } from '../theme';
import { face, hslice, paintedPanel, piece, strip } from '../uiArt';
import { onBack } from '../back';
import { sfx } from '../../audio/audio';
import { familiarShort } from '../../game/familiarText';

// ------------------------------------------------------------------ art

const BASE = `${import.meta.env.BASE_URL}art/`;
const RUN_ART = ['node_fight', 'node_elite', 'node_event', 'node_shop', 'node_rest', 'node_boss', 'icon_gold', 'icon_relic', 'icon_spellbook', 'node_gather', 'node_gather_tree', 'node_gather_ore', 'node_gather_pond', 'node_gather_bookshelf'];
const tex: Record<string, Texture> = {};

export async function loadRunArt(): Promise<void> {
  await Promise.all(
    RUN_ART.map(async (n) => {
      // one missing file must not stop the game from starting (it showed "Loading…" forever)
      try {
        tex[n] = await Assets.load<Texture>({ alias: n, src: `${BASE}${n}.svg`, data: { resolution: 2 } });
      } catch (err) {
        console.warn('missing art', n, err);
      }
    }),
  );
}

export function RT(name: string): Texture {
  return tex[name] ?? artT(name);
}

/** A relic's painted icon (src/art/relics/relic_<id>) or the generic relic icon. */
export function relicTex(id: string): Texture {
  return artHas(`relic_${id}`) ? artT(`relic_${id}`) : RT('icon_relic');
}

/**
 * The painting each run screen uses, best first. main.ts loads a screen's list
 * just before opening it and frees the rest afterwards. Ready for screens that
 * are not built yet: bg_new_run, bg_upgrade_shop, bg_forbidden, bg_lesson_<house|neutral>.
 */
export const SCREEN_BG = {
  title: ['bg_title', 'bg_map_act1'],
  quiz: ['bg_sorting', 'bg_title'],
  map: ['bg_map_act1'],
  rest: ['bg_rest', 'bg_act1'],
  shop: ['bg_shop', 'bg_act1'],
  event: ['bg_event', 'bg_act1'],
  gather: ['bg_gather_act1', 'bg_act1'],
  reward: ['bg_act1'],
  rewardBoss: ['bg_boss_act1', 'bg_act1'],
  won: ['bg_victory', 'bg_boss_act1'],
  lost: ['bg_defeat', 'bg_act1'],
  store: ['bg_upgrade_shop', 'bg_shop'],
  library: ['bg_lesson_ravencrest', 'bg_title'],
  bestiary: ['bg_forbidden', 'bg_title'],
  help: ['bg_lesson_neutral', 'bg_title'],
  newRun: ['bg_new_run', 'bg_title'],
} satisfies Record<string, string[]>;

/**
 * The same list for another year: Year 1 paintings become Year 2/3 ones
 * (bg_act1 -> bg_act2, bg_map_act1 -> bg_map_act2...), Graduation uses the
 * finale paintings. The Year 1 painting stays as the fallback.
 */
export function actBg(chain: string[], act: number): string[] {
  if (act <= 1) return chain;
  const out: string[] = [];
  for (const n of chain) {
    if (n.includes('act1')) {
      const v = act >= 4 ? n.replace('bg_boss_act1', 'bg_finale').replace(/act1$/, 'finale') : n.replace('act1', `act${act}`);
      if (!out.includes(v)) out.push(v);
    }
    if (!out.includes(n)) out.push(n);
  }
  return out;
}

/** `actBg` for this run: its storyline's paintings for the year come first. */
export function runBg(chain: string[], run: RunState): string[] {
  const act = actOf(run);
  return storyBg(actBg(chain, act), act, storyIdOf(run));
}

/** The run's storyline id (picked now if no scene has yet). */
export function storyIdOf(run: RunState): string | undefined {
  try {
    return ensureStory(run).id;
  } catch {
    return undefined;
  }
}

/** First background in the list that has art, else the drawn hall. */
export function bgTexture(names: string[]): Texture {
  for (const n of names) if (artHas(n)) return artT(n);
  return artT('bg_placeholder');
}

// ------------------------------------------------------------------ helpers

export function vGrad(stops: [number, string][]): FillGradient {
  return new FillGradient({
    type: 'linear',
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    textureSpace: 'local',
    colorStops: stops.map(([offset, color]) => ({ offset, color })),
  });
}

export function kill(o: Container): void {
  if (o.destroyed) return;
  const walk = (x: Container): void => {
    gsap.killTweensOf(x);
    gsap.killTweensOf(x.scale);
    for (const ch of x.children) walk(ch as Container);
  };
  walk(o);
  o.destroy({ children: true });
}

/** Dark panel: the painted panel art (slim rows use the choice-row frame), else a drawn double gold border. */
export function panel(w: number, h: number, r = 10, alpha = 0.94): Container {
  const art = paintedPanel(w, h, 'dark', 24);
  if (art) {
    art.alpha = Math.max(alpha, 0.9);
    return art;
  }
  return drawnPanel(w, h, r, alpha);
}

export function drawnPanel(w: number, h: number, r = 10, alpha = 0.94): Graphics {
  const g = new Graphics();
  g.roundRect(0, 0, w, h, r).fill({ fill: vGrad([[0, '#241a14'], [1, '#100b08']]), alpha });
  g.roundRect(0, 0, w, h, r).stroke({ width: 3, color: 0x050302 });
  g.roundRect(3, 3, w - 6, h - 6, r - 2).stroke({ width: 1.5, color: C.gold, alpha: 0.75 });
  return g;
}

/** Thin gold rule with a diamond in the middle (section divider). */
export function divider(w: number): Container {
  const ow = Math.min(72, w * 0.3);
  const orn = piece('divider', ow, ow / 5.6);
  const g = new Graphics();
  const gap = orn ? ow / 2 - 4 : 10;
  g.moveTo(-w / 2, 0).lineTo(-gap, 0).stroke({ width: 1.5, color: C.gold, alpha: 0.6 });
  g.moveTo(gap, 0).lineTo(w / 2, 0).stroke({ width: 1.5, color: C.gold, alpha: 0.6 });
  if (!orn) {
    g.poly([0, -5, 6, 0, 0, 5, -6, 0]).fill(C.gold);
    return g;
  }
  const c = new Container();
  c.addChild(g, orn);
  return c;
}

/** The crimson title ribbon behind a heading, centred on (0, 0). Null without the art. */
/**
 * The crimson title ribbon sized around a heading: the heading is shrunk to fit
 * the ribbon's plank (at most maxW wide) and centred on it. The ribbon is placed
 * so the plank's middle is at (0, 0). Null without the art.
 */
export function titleRibbon(title: Text, maxW: number, h = 54): Container | null {
  const f = face('title_banner', h);
  if (!artHas('title_banner')) return null;
  const pad = 14;
  const room = maxW - f.cap * 2 - pad * 2;
  if (title.width > room) title.scale.set((title.scale.x * room) / title.width);
  const w = Math.min(maxW, title.width + f.cap * 2 + pad * 2);
  const r = hslice('title_banner', w, h)!;
  r.position.set(-w / 2, -f.cy);
  return r;
}

export type Tone = 'green' | 'red' | 'dark' | 'gold';

/** Framed button. `setEnabled(false)` greys it out. */
export class Btn extends Container {
  private g = new Graphics();
  private art: Container | null = null;
  private labelText: Text;
  private sub?: Text;
  private enabled = true;
  private w: number;
  private h: number;
  private tone: Tone;
  /** Width the label may use. */
  private room: number;
  constructor(text: string, w: number, h: number, onTap: () => void, tone: Tone = 'dark', subText?: string) {
    super();
    this.w = w;
    this.h = h;
    this.tone = tone;
    this.addChild(this.g);
    // painted buttons: text goes on the plain face between the end caps
    const painted = artHas(`btn_${tone}`);
    const f = face(`btn_${tone}`, h);
    this.room = painted ? w - f.cap * 2 - 6 : w - 20;
    const dark = painted && tone === 'gold';
    const ink = dark ? { fill: 0x2a1404, stroke: { width: 0, color: 0 }, dropShadow: false } : {};
    this.labelText = headText(text, subText ? Math.min(h * (painted ? 0.36 : 0.46), 26) : Math.min(h * 0.46, 30), ink);
    this.addChild(this.labelText);
    if (subText) {
      this.sub = bodyText(subText, painted ? Math.min(13, h * 0.22) : 14, dark ? 0x4a2a0c : C.textDim, { align: 'center' });
      this.sub.anchor.set(0.5);
      this.addChild(this.sub);
      this.labelText.y = -h * (painted ? 0.12 : 0.14);
      this.sub.y = h * (painted ? 0.2 : 0.24);
      if (this.sub.width > this.room) this.sub.scale.set(this.room / this.sub.width);
    } else this.labelText.y = 1;
    this.fit();
    this.draw();
    this.eventMode = 'static';
    this.cursor = 'pointer';
    this.on('pointerdown', () => this.enabled && gsap.to(this.scale, { x: 0.95, y: 0.95, duration: 0.08 }));
    this.on('pointerup', () => gsap.to(this.scale, { x: 1, y: 1, duration: 0.2, ease: 'back.out(3)' }));
    this.on('pointerupoutside', () => gsap.to(this.scale, { x: 1, y: 1, duration: 0.2 }));
    this.on('pointertap', (e) => {
      e.stopPropagation();
      if (this.enabled) {
        sfx('tap');
        onTap();
      } else sfx('deny', 0.5, 0.6);
    });
  }
  private draw(): void {
    const { w, h, g } = this;
    const fills: Record<Tone, [number, string][]> = {
      green: [[0, '#2f6a3a'], [1, '#0e2a14']],
      red: [[0, '#7a1e1e'], [1, '#2a0606']],
      dark: [[0, '#2a2018'], [1, '#100b08']],
      gold: [[0, '#6a4a18'], [1, '#2a1a06']],
    };
    g.clear();
    this.art?.destroy();
    this.art = hslice(this.enabled ? `btn_${this.tone}` : 'btn_disabled', w, h);
    if (this.art) {
      this.art.position.set(-w / 2, -h / 2);
      this.addChildAt(this.art, 0);
      this.labelText.alpha = this.enabled ? 1 : 0.45;
      if (this.sub) this.sub.alpha = this.enabled ? 1 : 0.5;
      return;
    }
    g.roundRect(-w / 2, -h / 2, w, h, 8).fill(vGrad(this.enabled ? fills[this.tone] : [[0, '#2a2622'], [1, '#141210']])).stroke({ width: 3, color: 0x050302 });
    g.roundRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6, 6).stroke({ width: 1.5, color: this.enabled ? C.gold : 0x5a5048 });
    g.roundRect(-w / 2 + 6, -h / 2 + 5, w - 12, h * 0.35, 4).fill({ color: 0xffffff, alpha: 0.06 });
    this.labelText.alpha = this.enabled ? 1 : 0.45;
    if (this.sub) this.sub.alpha = this.enabled ? 1 : 0.5;
  }
  setEnabled(v: boolean): void {
    this.enabled = v;
    this.cursor = v ? 'pointer' : 'default';
    this.draw();
  }
  setLabel(t: string): void {
    this.labelText.text = t.toUpperCase();
    this.fit();
  }
  private fit(): void {
    this.labelText.scale.set(1);
    if (this.labelText.width > this.room) this.labelText.scale.set(this.room / this.labelText.width);
  }
  setSub(t: string): void {
    if (this.sub) this.sub.text = t;
  }
}

/** Icon + number pair used in the run bar. */
function stat(icon: Texture, value: string, color: number): Container {
  const c = new Container();
  const s = new Sprite(icon);
  s.anchor.set(0.5);
  s.width = s.height = 28;
  c.addChild(s);
  const t = numText(value, 22, color);
  t.anchor.set(0, 0.5);
  t.position.set(18, 1);
  c.addChild(t);
  return c;
}

/** A card for display outside combat. */
export function cardSprite(id: string, scale: number, mastery?: number): CardView {
  // text only as sharp as this card is drawn (1.5x headroom for bigger screens),
  // never more than a close-up's: a 105-card grid then makes ~1/10 of the text pixels
  const textRes = Math.min(TEXT_RES, Math.max(0.6, scale * RENDER_RES * 1.5));
  const v = new CardView({ uid: -1, def: cardDef(id) }, true, textRes, mastery);
  v.scale.set(scale);
  return v;
}

export const CARD_SIZE = { w: CARD_W, h: CARD_H };

// ------------------------------------------------------------------ scene base

export interface Ctx {
  W: number;
  H: number;
  top: number;
  ext: number;
  /** The strip below H, behind the phone's back / home buttons: backgrounds fill it, nothing tappable goes there. */
  foot: number;
}

/** Base for every run screen: background, content and overlay layers. */
export class RunScreen extends Container {
  readonly W: number;
  readonly H: number;
  readonly top: number;
  readonly ext: number;
  readonly foot: number;
  readonly bg = new Container();
  readonly content = new Container();
  readonly overlay = new Container();
  constructor(ctx: Ctx) {
    super();
    this.W = ctx.W;
    this.H = ctx.H;
    this.top = ctx.top;
    this.ext = Math.max(0, ctx.ext);
    this.foot = ctx.foot;
    this.addChild(this.bg, this.content, this.overlay);
    this.eventMode = 'static';
    this.hitArea = { contains: () => true };
  }

  /** Stop every running tween and delayed call on this screen before tearing it down. */
  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    const walk = (x: Container): void => {
      gsap.killTweensOf(x);
      gsap.killTweensOf(x.scale);
      for (const ch of x.children) walk(ch as Container);
    };
    walk(this);
    super.destroy(options);
  }

  /** Paints a background that covers the whole screen (including side bleed), with a dark wash. */
  paintBg(t: Texture, dim = 0.35, align: 'top' | 'center' | 'bottom' = 'center'): Sprite {
    const s = new Sprite(t);
    const fullW = this.W + this.ext * 2;
    const fullH = this.H + this.foot;
    const k = Math.max(fullW / t.width, fullH / t.height);
    s.scale.set(k);
    s.x = this.W / 2 - (t.width * k) / 2;
    s.y = align === 'top' ? 0 : align === 'bottom' ? fullH - t.height * k : (fullH - t.height * k) / 2;
    this.bg.addChild(s);
    if (dim > 0) this.bg.addChild(new Graphics().rect(-this.ext - 2, 0, fullW + 4, fullH).fill({ color: 0x000000, alpha: dim }));
    return s;
  }

  /** Soft dark fade at the top and bottom so text and buttons read over art. */
  vignette(topH = 160, bottomH = 220): void {
    const fullW = this.W + this.ext * 2 + 4;
    const g = new Graphics();
    g.rect(-this.ext - 2, 0, fullW, topH).fill({ fill: vGrad([[0, '#0b0806f0'], [1, '#0b080600']]) });
    g.rect(-this.ext - 2, this.H - bottomH, fullW, bottomH).fill({ fill: vGrad([[0, '#0b080600'], [0.6, '#0b0806d0'], [1, '#0b0806f8']]) });
    if (this.foot) g.rect(-this.ext - 2, this.H, fullW, this.foot).fill({ color: 0x0b0806, alpha: 0.97 });
    this.bg.addChild(g);
  }

  /**
   * Dark modal panel with a title, body and buttons. Resolves when a button is tapped.
   * The phone's back picks `back`: by default the last button (the "cancel" one),
   * or the first when the last is a red, destructive one.
   */
  modal(title: string, body: string, buttons: { label: string; tone?: Tone }[], back?: number): Promise<number> {
    return new Promise((resolve) => {
      const layer = new Container();
      layer.eventMode = 'static';
      const dim = new Graphics().rect(-this.ext - 2, 0, this.W + this.ext * 2 + 4, this.H + this.foot).fill({ color: 0x000000, alpha: 0.7 });
      dim.eventMode = 'static';
      layer.addChild(dim);
      const pw = this.W - 40;
      const text = richBody(body, 18, C.text, { wordWrapWidth: pw - 40, align: 'center' });
      text.pivot.x = (pw - 40) / 2;
      const ph = 90 + text.height + buttons.length * 62 + 10;
      const box = new Container();
      box.position.set(20, (this.H - ph) / 2);
      box.addChild(panel(pw, ph, 12, 0.97));
      const t = headText(title, 32);
      t.position.set(pw / 2, 36);
      box.addChild(t);
      text.position.set(pw / 2, 64);
      box.addChild(text);
      const pick = (i: number): void => {
        layer.eventMode = 'none';
        gsap.to(layer, { alpha: 0, duration: 0.15, onComplete: () => kill(layer) });
        resolve(i);
      };
      onBack(layer, () => pick(back ?? (buttons[buttons.length - 1].tone === 'red' ? 0 : buttons.length - 1)));
      buttons.forEach((b, i) => {
        const btn = new Btn(b.label, pw - 60, 50, () => pick(i), b.tone ?? 'dark');
        btn.position.set(pw / 2, 64 + text.height + 40 + i * 62);
        box.addChild(btn);
      });
      layer.addChild(box);
      this.overlay.addChild(layer);
      gsap.from(layer, { alpha: 0, duration: 0.18 });
      gsap.from(box.scale, { x: 0.9, y: 0.9, duration: 0.25, ease: 'back.out(2)' });
      box.pivot.set(0, 0);
    });
  }

  /** Short floating message near the top. */
  toast(msg: string, color: number = C.goldLight): void {
    const t = headText(msg, 26, { fill: color });
    t.position.set(this.W / 2, this.H * 0.6);
    this.overlay.addChild(t);
    gsap.fromTo(t, { alpha: 0, y: t.y + 12 }, { alpha: 1, y: t.y, duration: 0.25 });
    gsap.to(t, { alpha: 0, y: t.y - 20, delay: 1.3, duration: 0.4, onComplete: () => kill(t) });
  }
}

// ------------------------------------------------------------------ run bar

const RELIC_ROW_H = 36;

/** Top strip on run screens: HP, gold, the spellbook and deck buttons, and a row of relics below. */
export class RunBar extends Container {
  private run: RunState;
  private W: number;
  private onDeck: () => void;
  private onMenu?: () => void;
  private tipFn: (title: string, text: string, titleColor?: number) => void;
  /** Opens the spellbook (crafting). Set by the screen after construction. */
  onBook?: () => void;
  constructor(W: number, run: RunState, onDeck: () => void, tip: (title: string, text: string, titleColor?: number) => void, onMenu?: () => void, onBook?: () => void) {
    super();
    this.W = W;
    this.run = run;
    this.onDeck = onDeck;
    this.onMenu = onMenu;
    this.onBook = onBook;
    this.tipFn = tip;
    this.refresh();
  }
  /** The spellbook button, for the first craft guide to light. */
  get bookSpot(): { x: number; y: number; w: number; h: number } {
    return { x: this.W - 118, y: 22, w: 48, h: 44 };
  }
  /** Height of the relic row under the main strip. Screens push their content down by it. It is
   *  always there, so a relic picked up mid-screen never shifts the layout. */
  static relicRow(_run?: RunState): number {
    return RELIC_ROW_H;
  }
  refresh(): void {
    for (const ch of this.removeChildren()) kill(ch as Container);
    const W = this.W;
    const g = new Graphics();
    const rowH = RunBar.relicRow(this.run);
    g.rect(-40, 0, W + 80, 46 + rowH).fill({ fill: vGrad([[0, '#1a120ef0'], [1, '#0e0a08e8']]) });
    if (rowH) g.rect(-40, 46, W + 80, 1).fill({ color: C.gold, alpha: 0.25 });
    g.rect(-40, 45 + rowH, W + 80, 1.5).fill({ color: C.gold, alpha: 0.7 });
    this.addChild(g);
    // the painted carved-wood strip behind HP, gold and the buttons
    const wood = strip('top_bar', W + 80, 48);
    if (wood) {
      wood.position.set(-40, 0);
      this.addChild(wood);
    }
    const run = this.run;
    const hp = stat(artT('hud_heart'), `${run.hp}/${run.maxHp}`, run.hp <= run.maxHp * 0.3 ? 0xff6a5a : 0xffffff);
    hp.position.set(22, 23);
    this.tap(hp, 74, () => this.tipFn('Health', `You have ${run.hp} of ${run.maxHp} HP. It carries over between fights. Rest sites heal half your max HP.`));
    const gold = stat(artT('hud_coin'), String(run.gold), 0xffd86a);
    gold.position.set(112, 23);
    this.tap(gold, 64, () => this.tipFn('Gold', 'Earned from fights and events. Spend it in the shop.'));
    // potion belt: small slots between gold and the spellbook (used in battle)
    const slots = potionSlots(run);
    const belt = run.potions ?? [];
    const right = this.onBook ? W - 146 : W - 104;
    const step = Math.min(30, (right - 180) / Math.max(1, slots - 1 + 0.8));
    for (let i = 0; i < slots; i++) {
      const id = belt[i];
      const def = id ? POTION_BY_ID[id] : undefined;
      const ps = potionSlot(id, Math.min(13, step * 0.46));
      ps.position.set(188 + i * step, 23);
      this.tap(ps, 24, () =>
        def ? this.tipFn(def.name, `${def.text} Use it in battle: tap it on the left of the fight screen. Free, one use.`) : this.tipFn('Potion belt', `Holds ${slots} potions for this run. Elites, bosses, shops and events give them.`),
      );
    }
    // relics: their own row under HP and gold
    let x = 22;
    // your familiar sits at the right end of the relic row
    const fam = run.familiar ? familiarAt(run.familiar, run.familiarStage ?? 0) : null;
    if (fam) {
      const stage = fam.stage ?? 0;
      const fb = familiarBadge(fam.id, 30, stage);
      fb.position.set(W - 22, 46 + RELIC_ROW_H / 2);
      const sym = stageSymbol(stage, 17);
      sym.position.set(12, 10);
      fb.addChild(sym);
      const next = stage < 2 && stage < familiarUnlocked(fam.id) ? ` It evolves into ${familiarAt(fam.id, (stage + 1) as FamiliarStage)!.name} at the next Year.` : '';
      this.tap(fb, 32, () =>
        this.tipFn(`Familiar: ${fam.name}`, `${familiarShort(fam.text)} It acts at the start of your turn, costs no mana and can't be hit. A new familiar replaces it.${next}`, stageColor(stage)),
      );
    }
    const maxRelics = Math.floor((W - 60 - (fam ? 40 : 0)) / 34);
    for (const id of run.relics.slice(0, maxRelics)) {
      const r = RELIC_BY_ID[id];
      const s = new Container();
      const ring = new Graphics().circle(0, 0, 15).fill(0x1a120e).stroke({ width: 2, color: C.gold });
      const ic = new Sprite(relicTex(id));
      ic.anchor.set(0.5);
      ic.width = ic.height = artHas(`relic_${id}`) ? 30 : 24;
      s.addChild(ring, ic);
      s.position.set(x, 46 + RELIC_ROW_H / 2);
      this.tap(s, 30, () => this.tipFn(r?.name ?? id, r?.text ?? ''));
      x += 34;
    }
    if (!run.relics.length) {
      const none = bodyText('No relics yet', 14, C.textDim, { fontStyle: 'italic' });
      none.anchor.set(0, 0.5);
      none.position.set(16, 46 + RELIC_ROW_H / 2);
      none.alpha = 0.7;
      this.addChild(none);
    }
    if (run.relics.length > maxRelics) {
      const more = numText(`+${run.relics.length - maxRelics}`, 16, C.gold);
      more.anchor.set(0, 0.5);
      more.position.set(x - 14, 46 + RELIC_ROW_H / 2 + 1);
      this.addChild(more);
    }
    // spellbook: glows when a rune or spell can be crafted
    if (this.onBook) {
      const book = new Container();
      const ready = canCraftAnything(run);
      if (ready) {
        const glow = new Graphics();
        for (let i = 0; i < 5; i++) glow.circle(0, 0, 17 + i * 3).stroke({ width: 3, color: 0xffd060, alpha: 0.45 * (1 - i / 5) });
        book.addChild(glow);
        gsap.to(glow, { alpha: 0.3, duration: 0.6, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      }
      const bi = new Sprite(artT('hud_book'));
      bi.anchor.set(0.5);
      bi.width = bi.height = 34;
      book.addChild(bi);
      if (ready) {
        const dot = new Graphics().circle(0, 0, 8).fill(0xff3a2a).stroke({ width: 2, color: C.ink });
        dot.position.set(13, -11);
        const ex = numText('!', 13);
        ex.position.set(13, -10);
        book.addChild(dot, ex);
      }
      book.position.set(this.bookSpot.x, this.bookSpot.y);
      this.tap(book, 40, this.onBook);
    }
    // deck
    const deck = new Container();
    const di = new Sprite(artT('hud_deck'));
    di.anchor.set(0.5);
    di.width = di.height = 30;
    deck.addChild(di);
    const n = numText(String(run.deck.length), 18);
    n.position.set(14, 8);
    deck.addChild(n);
    deck.position.set(this.onMenu ? W - 72 : W - 28, 22);
    this.tap(deck, 40, this.onDeck);
    if (this.onMenu) {
      const m = new Sprite(artT('hud_pause'));
      m.anchor.set(0.5);
      m.width = m.height = 30;
      const mc = new Container();
      mc.addChild(m);
      mc.position.set(W - 26, 22);
      this.tap(mc, 40, this.onMenu);
    }
  }
  private tap(o: Container, w: number, fn: () => void): void {
    o.eventMode = 'static';
    o.cursor = 'pointer';
    o.hitArea = { contains: (x: number, y: number) => x > -w / 2 - 6 && x < w + 6 && y > -22 && y < 22 };
    o.on('pointertap', (e) => {
      e.stopPropagation();
      sfx('intent');
      fn();
    });
    this.addChild(o);
  }
}

/** Dark bar tooltip at the top (Dawncaster style). Tap anywhere to close. */
export class TopTip extends Container {
  private W: number;
  constructor(W: number) {
    super();
    this.W = W;
  }
  show(title: string, text: string, titleColor?: number): void {
    this.hide();
    const body = richBody(text, 17, C.text, { wordWrapWidth: this.W - 40 });
    const h = body.height + 46;
    const c = new Container();
    c.addChild(panel(this.W - 16, h, 8, 0.97));
    const t = headText(title, 20, titleColor !== undefined ? { fill: titleColor } : {});
    t.anchor.set(0, 0.5);
    t.position.set(14, 18);
    c.addChild(t);
    body.position.set(14, 32);
    c.addChild(body);
    c.x = 8;
    this.addChild(c);
    gsap.from(c, { alpha: 0, y: -10, duration: 0.15 });
  }
  hide(): void {
    for (const ch of this.removeChildren()) kill(ch as Container);
  }
}

// ------------------------------------------------------------------ card grids

/**
 * Scrollable grid of cards. Tap a card to call onPick(index). Used for the
 * deck view and for choosing a card to remove or upgrade.
 */
export class CardGrid extends Container {
  private inner = new Container();
  private maskG = new Graphics();
  private scrollY = 0;
  private maxScroll = 0;
  private drag: { y: number; s: number; moved: boolean } | null = null;
  readonly views: CardView[] = [];
  constructor(ids: string[], w: number, h: number, onPick: ((i: number) => void) | null, dimmed: (i: number) => boolean = () => false) {
    super();
    const cols = 3;
    const gap = 10;
    const cw = (w - gap * (cols - 1)) / cols;
    const scale = cw / CARD_W;
    const ch = CARD_H * scale;
    ids.forEach((id, i) => {
      const v = cardSprite(id, scale);
      v.position.set((i % cols) * (cw + gap) + cw / 2, Math.floor(i / cols) * (ch + gap) + ch / 2 + 4);
      if (dimmed(i)) v.alpha = 0.35;
      else if (onPick) {
        v.eventMode = 'static';
        v.cursor = 'pointer';
        v.on('pointertap', (e) => {
          e.stopPropagation();
          if (this.drag?.moved) return;
          sfx('tap');
          onPick(i);
        });
      }
      this.views.push(v);
      this.inner.addChild(v);
    });
    const total = Math.ceil(ids.length / cols) * (ch + gap) + 10;
    this.maxScroll = Math.max(0, total - h);
    this.maskG.rect(-10, 0, w + 20, h).fill(0xffffff);
    this.addChild(this.maskG, this.inner);
    this.inner.mask = this.maskG;
    this.eventMode = 'static';
    this.hitArea = { contains: (x: number, y: number) => x > -10 && x < w + 10 && y > 0 && y < h };
    this.on('pointerdown', (e: FederatedPointerEvent) => (this.drag = { y: e.global.y, s: this.scrollY, moved: false }));
    this.on('globalpointermove', (e: FederatedPointerEvent) => {
      if (!this.drag) return;
      const dy = (e.global.y - this.drag.y) / (this.worldTransform.d || 1);
      if (Math.abs(dy) > 6) this.drag.moved = true;
      this.setScroll(this.drag.s - dy);
    });
    const end = (): void => {
      const d = this.drag;
      setTimeout(() => {
        if (this.drag === d) this.drag = null;
      }, 0);
    };
    this.on('pointerup', end);
    this.on('pointerupoutside', end);
    this.on('wheel', (e) => this.setScroll(this.scrollY + e.deltaY * 0.6));
  }
  private setScroll(v: number): void {
    this.scrollY = Math.max(0, Math.min(this.maxScroll, v));
    this.inner.y = -this.scrollY;
  }
}

export { FONT_BODY };
