// The act map, Slay the Spire style: a tall parchment scroll with ink-stamp
// nodes and hand-inked dashed paths. Start at the bottom, the boss waits at the
// top. Drag to scroll. Tap a node to see what it is, then tap Go (or the node
// again) to travel there. The painted act map shows faintly through the paper.

import { stageColor } from '../../game/familiarEvo';
import { Container, Graphics, Sprite, Text } from 'pixi.js';
import { richBody } from '../richText';
import gsap from 'gsap';
import { ENEMIES, ORIGINS, familiarAt } from '../../game/data';
import type { FamiliarStage } from '../../game/types';
import { familiarBadge, stageSymbol } from '../familiarArt';
import { popup } from './widgets';
import { COLS, actDef, actOf, choices, currentNode, rowsOf, type MapNode, type NodeKind, type RunState } from '../../game/run';
import { T as artT, faceTex, has as artHas, loadEnemyArt } from '../assets';
import { C, FONT_BODY, FONT_HEAD, bodyText, headText } from '../theme';
import { Btn, Ctx, RunBar, RunScreen, SCREEN_BG, TopTip, bgTexture, kill, panel, runBg, storyIdOf } from './kit';
import { showDeck } from './overlays';
import { openSpellbook } from './Spellbook';
import { SPOTS, spotIn } from '../../game/craft';
import { isStoryArt, storyEnemy } from '../storyArt';
import { mapTint, spriteTint } from './storyTint';
import { INK, drawInkRing, drawRng, inkFor, mapIcon, parchmentTexture } from './mapIcons';
import { sfx } from '../../audio/audio';
import { buzz } from '../../haptics';
import { familiarShort } from '../../game/familiarText';
import { WAND_BY_ID, meta } from '../../game/meta';
import { TITLE_BY_ID } from '../../game/titles';
import { canMakeFirstSpell, craftGuideText, finishCraftGuide, needsCraftGuide } from '../../game/craftGuide';
import { BattleCoach } from '../BattleCoach';
import { useWandSkill, wandActive, wandBlocked, wandCharged } from '../../game/wandSkill';
import { wandIcon } from './WandShop';
import { pickFromDeck } from './overlays';

/** What each kind of node does, in the words of the year you are in. */
function kindInfo(run: RunState, k: NodeKind): [string, string] {
  const A = actDef(run);
  const act = actOf(run);
  const drops = act === 1 ? '2 materials' : act === 2 ? '3 materials' : '3-4 materials';
  const place = act === 1 ? 'hall' : act === 2 ? 'forbidden wing' : 'forest';
  const boss = ENEMIES[A.boss]?.name ?? 'the boss';
  switch (k) {
    case 'fight':
      return ['Enemy', `Battle one ${A.name} foe. Win gold and ${drops} for your runes.`];
    case 'elite':
      return ['Elite', `A much tougher foe. Wins more gold, ${2 + Math.min(3, act)} materials, a rare material and a relic.`];
    case 'gather':
      return ['Gather', 'Tap fast for 5 seconds to gather materials. Each spot gives materials for its two runes.'];
    case 'event':
      return ['Unknown', `Something odd is happening in the ${place}. Make a choice; your spells can help.`];
    case 'shop':
      return ['Merchant', 'Buy materials, potions, a familiar, sometimes a ready-made rune, or pay to remove a card.'];
    case 'familiar':
      return ['Familiar', 'Five familiars wait here. Take one home by paying one of two prices. A familiar helps you every turn.'];
    case 'rest':
      return ['Rest', 'Heal half your max HP, or craft a relic from 6 different runes.'];
    case 'boss':
      return [`Boss: ${boss}`, act >= 4 ? `${A.bossLine} Beat him to graduate.` : `${A.bossLine} Beat ${A.bossShort} to finish ${A.name}.`];
  }
}
const LEGEND: NodeKind[] = ['event', 'gather', 'familiar', 'shop', 'rest', 'fight', 'elite'];

// sheet layout (design px)
const ROW_H = 84;
const HEAD_H = 96;
const BOSS_H = 250;
const FOOT_H = 150;
const BAR_H = 46;
/** Your portrait on the map, across the ring: slightly bigger than the wand button (62). */
const TOKEN_D = 70;

/** The intro pan (boss down to the start) plays once per year of a run. */
let pannedSeed = "";

type NodeState = 'visited' | 'open' | 'ahead' | 'gone';

export class MapScene extends RunScreen {
  private run: RunState;
  private onEnter: (id: number) => void;
  /** The year's story scene, played before the opening pan (once per year, see main.ts). */
  private intro?: (host: Container) => Promise<void>;
  private onMenu: () => void;
  private onChange: () => void;
  private nodeViews = new Map<number, Container>();
  private pos = new Map<number, { x: number; y: number }>();
  private state = new Map<number, NodeState>();
  private tip: TopTip;
  private peek = new Container();
  private picked: number | null = null;
  private pickRing = new Graphics();
  private busy = false;
  private bar: RunBar;
  private token!: Container;
  private sheet = new Container();
  private sheetH: number;
  private viewTop: number;
  private viewH: number;
  private legend = new Container();
  private legendOpen: boolean;
  private parchment: Sprite;
  private drag: { y0: number; s0: number; last: number; t: number; v: number } | null = null;
  private moved = false;
  /** Steps on this year's map (13, or 2 for Graduation). */
  private rows: number;
  private mapBg: string[];
  private wandBtn = new Container();
  /** Right edge of the floor chip (the wand button sits beside it). */

  constructor(ctx: Ctx, run: RunState, onEnter: (id: number) => void, onMenu: () => void, onChange: () => void = () => {}, intro?: (host: Container) => Promise<void>) {
    super(ctx);
    this.intro = intro;
    this.run = run;
    this.onEnter = onEnter;
    this.onMenu = onMenu;
    this.onChange = onChange;
    this.rows = rowsOf(run);
    this.mapBg = runBg(SCREEN_BG.map, run);
    const backdrop = this.paintBg(bgTexture(this.mapBg), 0.5);
    // a storyline's own map is painted straight onto the sheet, in its own colours
    const own = this.mapBg.find((n) => artHas(n));
    const painted = own && isStoryArt(own) ? artT(own) : null;
    const tint = painted ? null : mapTint(storyIdOf(run));
    if (tint && tint.bgStrength > 0) backdrop.tint = spriteTint(tint.color, tint.bgStrength);
    this.viewTop = this.top + BAR_H + RunBar.relicRow(run);
    // the parchment runs on behind the phone's bottom bar; its first step stays above it
    this.viewH = this.H + this.foot - this.viewTop;
    // Graduation's short map still fills the screen
    this.sheetH = Math.max(HEAD_H + BOSS_H + (this.rows - 2) * ROW_H + FOOT_H + this.foot, this.viewH);
    this.sheet.y = this.viewTop;
    this.content.addChild(this.sheet);

    // parchment with the painted map faintly showing through
    this.parchment = new Sprite(parchmentTexture(this.W, this.sheetH, run.seed, painted ? 2 : 1.5, tint, painted));
    this.sheet.addChild(this.parchment);
    const paint = bgTexture(this.mapBg);
    if (!painted && paint !== artT('bg_placeholder')) {
      const ghost = new Sprite(paint);
      const k = Math.max((this.W - 24) / paint.width, this.sheetH / paint.height);
      ghost.scale.set(k);
      ghost.anchor.set(0.5, 0);
      ghost.position.set(this.W / 2, 0);
      ghost.alpha = 0.11;
      ghost.blendMode = 'multiply';
      const m = new Graphics().rect(12, 0, this.W - 24, this.sheetH).fill(0xffffff);
      ghost.mask = m;
      this.sheet.addChild(ghost, m);
    }

    this.layout();
    this.markStates();
    this.drawHeader();
    this.drawPaths();
    this.drawBoss();
    this.drawNodes();
    this.drawStart();
    this.drawToken();
    this.pickRing.eventMode = 'none';
    this.sheet.addChild(this.pickRing);

    this.tip = new TopTip(this.W);
    this.bar = new RunBar(this.W, run, () => showDeck(this, run, () => { this.onChange(); this.bar.refresh(); }), (t, x, c) => this.showTip(t, x, c), () => this.onMenu(), () => {
      this.hidePeek();
      this.tip.hide();
      this.endGuide();
      openSpellbook(this, run, () => {
        this.onChange();
        this.bar.refresh();
      });
    });
    this.bar.y = this.top;
    this.content.addChild(this.bar);
    this.drawFloorChip();
    this.content.addChild(this.wandBtn);
    this.drawWandButton();
    this.legendOpen = false;
    this.content.addChild(this.legend);
    this.drawLegend();
    this.tip.y = this.top + 52 + RunBar.relicRow(run);
    this.peek.y = this.top + 52;
    this.overlay.addChild(this.peek, this.tip);

    this.setupScroll();
    this.on('pointertap', () => {
      if (this.moved) return;
      this.tip.hide();
      this.hidePeek();
    });
    this.focus();
    this.startGuide();
  }

  /** The first craft guide's coach over the book button (new players only). */
  private guide: BattleCoach | null = null;

  /** Points a new player at the Spellbook once their materials can make a first spell. */
  private startGuide(): void {
    if (!currentNode(this.run) || !needsCraftGuide(this.run, meta()) || !canMakeFirstSpell(this.run)) return;
    const coach = new BattleCoach(this.W, this.H, this.ext, this.top, () => undefined, () => {
      finishCraftGuide();
      this.endGuide();
    });
    // a press on the dimmed map must not start a scroll
    coach.eventMode = 'static';
    coach.on('pointerdown', (e) => e.stopPropagation());
    const b = this.bar.bookSpot;
    coach.show({ text: craftGuideText('open'), spots: [{ ...b, y: this.top + b.y }], tap: false });
    this.guide = coach;
    this.overlay.addChild(coach);
  }

  private endGuide(): void {
    this.guide?.clear();
    this.guide?.destroy({ children: true });
    this.guide = null;
  }

  // ---------------------------------------------------------------- layout

  private rowY(row: number): number {
    return this.sheetH - this.foot - FOOT_H - row * ROW_H;
  }

  private get bossY(): number {
    return HEAD_H + BOSS_H / 2 - 6;
  }

  /** Sheet position for every node: 5 lanes (7 on older saves), a little jitter so it looks hand-drawn. */
  private layout(): void {
    const margin = 48;
    const lanes = Math.max(COLS, ...this.run.map.map((n) => n.col + 1));
    const laneW = (this.W - margin * 2) / (lanes - 1);
    for (const n of this.run.map) {
      if (n.kind === 'boss') {
        this.pos.set(n.id, { x: this.W / 2, y: this.bossY });
        continue;
      }
      const x = margin + (n.col + n.jx * 0.6) * laneW;
      const y = this.rowY(n.row) + n.jy * ROW_H * 0.6;
      this.pos.set(n.id, { x: Math.max(28, Math.min(this.W - 28, x)), y });
    }
  }

  /** Visited, open (reachable now), ahead (reachable later) or gone (no longer reachable). */
  private markStates(): void {
    const visited = new Set(this.run.path);
    const open = new Set(choices(this.run).map((n) => n.id));
    const ahead = new Set<number>();
    const walk = (id: number): void => {
      if (ahead.has(id)) return;
      ahead.add(id);
      for (const nx of this.run.map[id].next) walk(nx);
    };
    for (const id of open) walk(id);
    for (const n of this.run.map) {
      this.state.set(n.id, visited.has(n.id) ? 'visited' : open.has(n.id) ? 'open' : ahead.has(n.id) ? 'ahead' : 'gone');
    }
  }

  private size(n: MapNode): number {
    return n.kind === 'elite' ? 44 : 38;
  }

  private radius(n: MapNode): number {
    return n.kind === 'boss' ? 74 : this.size(n) / 2 + 5;
  }

  // ---------------------------------------------------------------- drawing

  private inkText(text: string, size: number, color = INK.base, head = true): Text {
    const t = new Text({ text, style: { fontFamily: head ? FONT_HEAD : FONT_BODY, fontSize: size, fill: color, fontWeight: head ? 'normal' : '600', letterSpacing: head ? 1 : 0 } });
    t.anchor.set(0.5);
    return t;
  }

  private drawHeader(): void {
    const t = this.inkText(actDef(this.run).name.toUpperCase(), 36);
    t.position.set(this.W / 2, 40);
    const sub = this.inkText(actDef(this.run).location, 18, 0x5a3e26, false);
    sub.position.set(this.W / 2, 70);
    // ink flourishes either side of the title
    const g = new Graphics();
    for (const s of [-1, 1]) {
      const x0 = this.W / 2 + s * (t.width / 2 + 12);
      g.moveTo(x0, 40).bezierCurveTo(x0 + s * 30, 32, x0 + s * 50, 48, x0 + s * 86, 38).stroke({ width: 2, color: INK.base, alpha: 0.7, cap: 'round' });
      g.circle(x0 + s * 90, 37, 2.5).fill({ color: INK.base, alpha: 0.7 });
    }
    this.sheet.addChild(g, t, sub);
  }

  private walked(a: number, b: number): boolean {
    const i = this.run.path.indexOf(a);
    return i >= 0 && this.run.path[i + 1] === b;
  }

  /** Hand-inked dashed lines along a gentle curve between nodes. */
  private drawPaths(): void {
    const styles = {
      walked: { segs: [] as number[][], width: 3.4, alpha: 0.95, dash: 7, gap: 5 },
      open: { segs: [] as number[][], width: 2.8, alpha: 0.9, dash: 5, gap: 6 },
      ahead: { segs: [] as number[][], width: 2.4, alpha: 0.62, dash: 5, gap: 7 },
      gone: { segs: [] as number[][], width: 2.2, alpha: 0.2, dash: 5, gap: 7 },
    };
    const rnd = drawRng(this.run.seed + 3);
    const at = currentNode(this.run);
    for (const n of this.run.map) {
      for (const nx of n.next) {
        const sa = this.state.get(n.id)!;
        const sb = this.state.get(nx)!;
        const style = this.walked(n.id, nx)
          ? styles.walked
          : at?.id === n.id && sb === 'open'
            ? styles.open
            : (sa === 'open' || sa === 'ahead') && (sb === 'open' || sb === 'ahead')
              ? styles.ahead
              : styles.gone;
        const a = this.pos.get(n.id)!;
        const b = this.pos.get(nx)!;
        // quadratic curve, bowed a little to one side
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const len0 = Math.hypot(b.x - a.x, b.y - a.y);
        const bow = (rnd() - 0.5) * Math.min(14, len0 * 0.12);
        const cx = mx + (-(b.y - a.y) / len0) * bow;
        const cy = my + ((b.x - a.x) / len0) * bow;
        const pts: [number, number][] = [];
        for (let i = 0; i <= 40; i++) {
          const t = i / 40;
          pts.push([(1 - t) ** 2 * a.x + 2 * (1 - t) * t * cx + t * t * b.x, (1 - t) ** 2 * a.y + 2 * (1 - t) * t * cy + t * t * b.y]);
        }
        const acc = [0];
        for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
        const total = acc[acc.length - 1];
        const at_ = (d: number): [number, number] => {
          let i = 1;
          while (i < acc.length - 1 && acc[i] < d) i++;
          const f = (d - acc[i - 1]) / (acc[i] - acc[i - 1] || 1);
          return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
        };
        const start = this.radius(n) + 3;
        const end = total - this.radius(this.run.map[nx]) - 3;
        for (let d = start; d < end; d += style.dash + style.gap) {
          const [x1, y1] = at_(d);
          const [x2, y2] = at_(Math.min(end, d + style.dash));
          style.segs.push([x1, y1, x2, y2]);
        }
      }
    }
    for (const s of [styles.gone, styles.ahead, styles.open, styles.walked]) {
      const g = new Graphics();
      for (const [x1, y1, x2, y2] of s.segs) g.moveTo(x1, y1).lineTo(x2, y2);
      g.stroke({ width: s.width, color: INK.base, alpha: s.alpha, cap: 'round' });
      this.sheet.addChild(g);
    }
  }

  /** The boss as a big ink silhouette (its painting, inked over), with its name. */
  private drawBoss(): void {
    const boss = this.run.map.find((n) => n.kind === 'boss')!;
    const bossArt = storyEnemy(boss.enemy ?? actDef(this.run).boss, storyIdOf(this.run));
    const p = this.pos.get(boss.id)!;
    const v = new Container();
    v.position.set(p.x, p.y);
    const ring = new Graphics();
    ring.circle(0, 4, 78).fill({ color: 0x5a3a1c, alpha: 0.08 });
    drawDoubleRing(ring, 78);
    v.addChild(ring);
    const holder = new Container();
    v.addChild(holder);
    const fallback = mapIcon('boss', 96);
    holder.addChild(fallback);
    const ink = (): void => {
      if (this.destroyed || !artHas(`enemy_${bossArt}`)) return;
      const s = new Sprite(artT(`enemy_${bossArt}`));
      s.anchor.set(0.5);
      const k = Math.min(150 / s.texture.width, 150 / s.texture.height);
      s.scale.set(k);
      s.y = 2;
      s.tint = 0x2b1d14;
      holder.removeChildren().forEach((c) => c.destroy({ children: true }));
      holder.addChild(s);
    };
    if (artHas(`enemy_${bossArt}`)) ink();
    else void loadEnemyArt([bossArt]).then(ink);
    const name = this.inkText(`BOSS · ${actDef(this.run).bossShort.toUpperCase()}`, 26, INK.elite);
    name.y = -98;
    v.addChild(name);
    this.hookTap(v, boss, 80);
    this.nodeViews.set(boss.id, v);
    this.sheet.addChild(v);
  }

  private drawNodes(): void {
    for (const n of this.run.map) {
      if (n.kind === 'boss') continue;
      const p = this.pos.get(n.id)!;
      const st = this.state.get(n.id)!;
      const size = this.size(n);
      const v = new Container();
      v.position.set(p.x, p.y);
      if (st === 'open') {
        // soft light pool behind reachable nodes (no particles)
        const pool = new Graphics();
        for (let i = 0; i < 5; i++) pool.circle(0, 0, size * 0.55 + i * 4).fill({ color: 0xfff6dc, alpha: 0.16 });
        v.addChild(pool);
        gsap.to(pool, { alpha: 0.35, duration: 0.8, yoyo: true, repeat: -1, ease: 'sine.inOut' });
      }
      const icon = mapIcon(n.kind, size, n.spot);
      v.addChild(icon);
      if (st === 'visited') {
        icon.alpha = 0.7;
        const ring = new Graphics();
        drawInkRing(ring, size * 0.62, 1, n.id * 97 + 13, INK.base, 2.2);
        v.addChild(ring);
      } else if (st === 'gone') {
        v.alpha = 0.3;
      } else if (st === 'ahead') {
        v.alpha = 0.85;
      } else {
        gsap.to(icon.scale, { x: 1.16, y: 1.16, duration: 0.75, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: (n.col % 3) * 0.2 });
      }
      this.hookTap(v, n, size / 2 + 10);
      this.nodeViews.set(n.id, v);
      this.sheet.addChild(v);
    }
  }

  private hookTap(v: Container, n: MapNode, r: number): void {
    v.eventMode = 'static';
    v.cursor = 'pointer';
    v.hitArea = { contains: (x: number, y: number) => x * x + y * y < r * r };
    v.on('pointertap', (e) => {
      e.stopPropagation();
      if (this.moved || this.busy) return;
      sfx('tap');
      if (this.picked === n.id && this.state.get(n.id) === 'open') this.go(n);
      else this.showPeek(n);
    });
  }

  /** A small ink "start" mark below the first row. */
  private drawStart(): void {
    const y = this.rowY(0) + 88;
    const t = this.inkText('START', 20, INK.base);
    t.position.set(this.W / 2, y + 34);
    const g = new Graphics();
    g.moveTo(this.W / 2 - 60, y + 52).bezierCurveTo(this.W / 2 - 20, y + 46, this.W / 2 + 20, y + 58, this.W / 2 + 60, y + 50).stroke({ width: 2, color: INK.base, alpha: 0.6, cap: 'round' });
    this.sheet.addChild(g, t);
  }

  /** The player's portrait sits on the current node (or on the start mark). Tap it for your passive. */
  private drawToken(): void {
    const t = new Container();
    const face = new Sprite(faceTex(this.run.face));
    face.anchor.set(0.5);
    face.width = face.height = (TOKEN_D * 30) / 36;
    const mask = new Graphics().circle(0, 0, (TOKEN_D * 13.5) / 36).fill(0xffffff);
    face.mask = mask;
    const ring = new Sprite(artT('ring_portrait'));
    ring.anchor.set(0.5);
    ring.width = ring.height = TOKEN_D;
    t.addChild(face, mask, ring);
    const at = currentNode(this.run);
    const p = at ? this.tokenSpot(at) : { x: this.W / 2, y: this.rowY(0) + 70 };
    t.position.set(p.x, p.y);
    t.eventMode = 'static';
    t.interactiveChildren = false;
    t.cursor = 'pointer';
    t.hitArea = { contains: (x: number, y: number) => x * x + y * y <= (TOKEN_D / 2) ** 2 };
    t.label = 'mapPortrait';
    t.on('pointertap', (e) => {
      e.stopPropagation();
      if (this.moved || this.busy) return;
      this.tip.hide();
      this.hidePeek();
      this.openPassive();
    });
    this.token = t;
    this.sheet.addChild(t);
    gsap.to(t, { y: t.y - 3, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  /** Where the portrait stands on a node: over it, kept on the sheet; at the foot of the boss emblem. */
  private tokenSpot(n: MapNode): { x: number; y: number } {
    const p = this.pos.get(n.id)!;
    const edge = TOKEN_D / 2 + 4;
    return { x: Math.max(edge, Math.min(this.W - edge, p.x)), y: p.y + (n.kind === 'boss' ? 46 : 0) };
  }

  /** Portrait tap: who you are and the passive you have (plus your title's, if you hold one). */
  private openPassive(): void {
    const o = ORIGINS[this.run.origin ?? ''];
    if (!o) return;
    const held = TITLE_BY_ID[this.run.title ?? ''];
    popup(
      this,
      (box, w) => {
        const face = new Sprite(faceTex(this.run.face));
        face.anchor.set(0.5);
        face.width = face.height = 54;
        face.position.set(32, 32);
        const mask = new Graphics().circle(32, 32, 24).fill(0xffffff);
        face.mask = mask;
        const ring = new Sprite(artT('ring_portrait'));
        ring.anchor.set(0.5);
        ring.width = ring.height = 64;
        ring.position.set(32, 32);
        const nm = headText(o.portraits?.[this.run.face ?? '']?.name ?? 'You', 26);
        nm.anchor.set(0, 0.5);
        nm.position.set(76, 18);
        if (nm.width > w - 76) nm.scale.set((w - 76) / nm.width);
        const sub = bodyText(o.name, 14, C.textDim, { fontWeight: '600' });
        sub.anchor.set(0, 0.5);
        sub.position.set(76, 46);
        box.addChild(face, mask, ring, nm, sub);
        let y = 78;
        const line = (label: string, text: string): void => {
          const tag = bodyText(label, 13, C.gold, { fontWeight: '600', letterSpacing: 2 });
          tag.position.set(0, y);
          const tx = richBody(text, 17, C.text, { wordWrapWidth: w });
          tx.position.set(0, y + tag.height + 2);
          box.addChild(tag, tx);
          y += tag.height + 2 + tx.height + 10;
        };
        line('PASSIVE', o.passive_text);
        if (held) line(`TITLE · ${held.name.toUpperCase()}`, held.text);
        return y - 10;
      },
      [{ label: 'Close' }],
    );
  }

  private drawFloorChip(): void {
    // the wand skill button owns the bottom-left corner when the wand has one
    if (wandActive(this.run)) return;
    const c = new Container();
    const label = this.run.path.length ? `Floor ${this.run.path.length} of ${this.rows}` : 'Choose a path';
    const t = bodyText(label, 15, C.text);
    t.anchor.set(0, 0.5);
    const w = t.width + 24;
    c.addChild(panel(w, 30, 15, 0.88));
    t.position.set(12, 15);
    c.addChild(t);
    c.position.set(10, this.H - 44);
    this.content.addChild(c);
  }

  // ---------------------------------------------------------------- wand skill

  /** Round wand button in the bottom-left corner: the wand's active skill, once per Year. */
  private drawWandButton(): void {
    for (const ch of this.wandBtn.removeChildren()) kill(ch as Container);
    const w = WAND_BY_ID[this.run.wand ?? ''];
    const a = wandActive(this.run);
    if (!w || !a) return;
    const framed = artHas('wand_skill_frame');
    const R = framed ? 31 : 27;
    const charged = wandCharged(this.run);
    const ready = !!this.run.wandBuff;
    const g = new Graphics();
    if (charged) for (let k = 4; k > 0; k--) g.circle(0, 0, R + k * 3).fill({ color: 0xffd860, alpha: framed ? 0.1 : 0.08 });
    if (!framed) {
      g.circle(0, 0, R).fill(0xe6d4ad).stroke({ width: 3, color: ready ? 0x3a8a3a : 0x5a3a1c });
      g.circle(0, 0, R - 5).stroke({ width: 1, color: 0x5a3a1c, alpha: 0.45 });
    }
    g.eventMode = 'none';
    this.wandBtn.addChild(g);
    if (framed) {
      const fr = wandFrame(R * 2);
      if (!charged && !ready) fr.tint = 0x8a8080;
      this.wandBtn.addChild(fr);
    }
    const ic = wandIcon(w, framed ? R * 1.45 : R * 1.55);
    ic.eventMode = 'none';
    if (!charged && !ready) ic.alpha = 0.35;
    this.wandBtn.addChild(ic);
    if (ready || !charged) {
      const tag = this.inkText(ready ? 'READY' : 'USED', 11, ready ? 0x2a6a2a : 0x5a3e26);
      const bg = new Graphics().roundRect(-tag.width / 2 - 5, -8, tag.width + 10, 16, 6).fill(0xe6d4ad).stroke({ width: 1.5, color: 0x5a3a1c });
      const badge = new Container();
      badge.addChild(bg, tag);
      badge.position.set(0, -R - 4);
      badge.eventMode = 'none';
      this.wandBtn.addChild(badge);
    }
    // bottom-left corner (in place of the floor chip), level with the legend's bottom edge
    this.wandBtn.position.set(12 + R, this.H - 12 - R);
    this.wandBtn.eventMode = 'static';
    this.wandBtn.cursor = 'pointer';
    this.wandBtn.hitArea = { contains: (x: number, y: number) => x * x + y * y <= (R + 6) * (R + 6) };
    this.wandBtn.removeAllListeners();
    this.wandBtn.on('pointertap', (e) => {
      e.stopPropagation();
      if (this.moved || this.busy) return;
      this.tip.hide();
      this.hidePeek();
      this.openWandSkill();
    });
    this.wandBtn.label = 'wandSkill';
  }

  private openWandSkill(): void {
    const w = WAND_BY_ID[this.run.wand ?? ''];
    const a = wandActive(this.run);
    if (!w || !a) return;
    const why = this.run.wandBuff ? 'Ready for the next fight' : wandBlocked(this.run);
    popup(
      this,
      (box, bw) => {
        const ic = wandIcon(w, artHas('wand_skill_frame') ? 50 : 64);
        ic.position.set(32, 32);
        if (artHas('wand_skill_frame')) {
          const fr = wandFrame(64);
          fr.position.set(32, 32);
          box.addChild(fr);
        }
        const nm = headText(a.name, 26);
        nm.anchor.set(0, 0.5);
        nm.position.set(76, 18);
        const sub = bodyText(`${w.name} · 1 per Year`, 13, C.textDim, { fontWeight: '600' });
        sub.anchor.set(0, 0.5);
        sub.position.set(76, 46);
        const tx = richBody(a.text, 17, C.text, { wordWrapWidth: bw });
        tx.position.set(0, 76);
        box.addChild(ic, nm, sub, tx);
        let h = 76 + tx.height;
        if (why) {
          const wy = bodyText(why, 14, 0xc8a070, { fontWeight: '600' });
          wy.position.set(0, h + 8);
          box.addChild(wy);
          h += 8 + wy.height;
        }
        return h;
      },
      [
        { label: 'Use', tone: 'gold', enabled: !why, onTap: () => void this.castWandSkill() },
        { label: 'Close' },
      ],
    );
  }

  private async castWandSkill(): Promise<void> {
    const a = wandActive(this.run);
    if (!a) return;
    let index: number | undefined;
    if (a.kind === 'remove') {
      const i = await pickFromDeck(this, this.run, 'remove', a.name);
      if (i === null) return;
      index = i;
    }
    const res = useWandSkill(this.run, index);
    if (!res) return;
    sfx(a.kind === 'gold' ? 'coin' : 'heal');
    this.onChange();
    this.bar.refresh();
    this.drawWandButton();
    gsap.from(this.wandBtn.scale, { x: 1.25, y: 1.25, duration: 0.35, ease: 'back.out(2)' });
    this.toast(res.text);
  }

  // ---------------------------------------------------------------- legend

  private drawLegend(): void {
    for (const ch of this.legend.removeChildren()) kill(ch as Container);
    const w = this.legendOpen ? 150 : 96;
    const rowH = 30;
    const h = this.legendOpen ? 46 + LEGEND.length * rowH + 6 : 34;
    const c = new Container();
    const g = new Graphics();
    g.roundRect(0, 0, w, h, 8).fill(0xe6d4ad).stroke({ width: 2.5, color: 0x5a3a1c });
    g.roundRect(4, 4, w - 8, h - 8, 6).stroke({ width: 1, color: 0x5a3a1c, alpha: 0.45 });
    c.addChild(g);
    const title = this.inkText(this.legendOpen ? 'LEGEND  ▾' : 'LEGEND  ▴', this.legendOpen ? 24 : 19);
    title.position.set(w / 2, this.legendOpen ? 22 : h / 2 + 1);
    c.addChild(title);
    c.eventMode = 'static';
    c.cursor = 'pointer';
    c.on('pointertap', (e) => {
      e.stopPropagation();
      if (this.moved) return;
      this.legendOpen = !this.legendOpen;
      this.drawLegend();
    });
    if (this.legendOpen) {
      LEGEND.forEach((k, i) => {
        const row = new Container();
        row.position.set(0, 46 + i * rowH);
        const ic = mapIcon(k, 22);
        ic.position.set(22, rowH / 2);
        const t = this.inkText(kindInfo(this.run, k)[0], 18, inkFor(k) === INK.base ? 0x3a2818 : inkFor(k), false);
        t.anchor.set(0, 0.5);
        t.position.set(42, rowH / 2);
        row.addChild(ic, t);
        row.eventMode = 'static';
        row.cursor = 'pointer';
        row.hitArea = { contains: (x: number, y: number) => x > 0 && x < w && y > 0 && y < rowH };
        row.on('pointertap', (e) => {
          e.stopPropagation();
          if (!this.moved) this.flashKind(k);
        });
        c.addChild(row);
      });
    }
    this.legend.addChild(c);
    this.legend.position.set(this.W - w - 8, this.H - h - 12);
  }

  /** Legend tap: ring every node of that kind for a moment. */
  private flashKind(kind: NodeKind): void {
    for (const n of this.run.map) {
      if (n.kind !== kind) continue;
      const v = this.nodeViews.get(n.id)!;
      const g = new Graphics();
      const prog = { t: 0 };
      v.addChild(g);
      gsap.to(prog, {
        t: 1,
        duration: 0.35,
        ease: 'power1.out',
        onUpdate: () => !g.destroyed && drawInkRing(g, this.size(n) * 0.74, prog.t, n.id * 31, 0x9a6a10, 3),
      });
      gsap.to(g, { alpha: 0, delay: 1.3, duration: 0.4, onComplete: () => kill(g) });
    }
  }

  // ---------------------------------------------------------------- tap preview

  private showTip(title: string, text: string, titleColor?: number): void {
    this.hidePeek();
    this.tip.show(title, text, titleColor);
  }

  private info(n: MapNode): [string, string] {
    if (n.kind === 'gather' && n.spot && SPOTS[n.spot]) {
      const sp = spotIn(n.spot, actOf(this.run));
      return [sp.name, `${kindInfo(this.run, 'gather')[1]} ${sp.flavor}`];
    }
    return kindInfo(this.run, n.kind);
  }

  private showPeek(n: MapNode): void {
    this.tip.hide();
    this.hidePeek();
    const st = this.state.get(n.id)!;
    const [title, text] = this.info(n);
    const note = st === 'visited' ? 'Already visited.' : st === 'gone' ? 'You can no longer reach this.' : st === 'ahead' ? 'Not reachable yet.' : '';
    const canGo = st === 'open';
    const pw = this.W - 16;
    const btnW = 84;
    const textW = pw - 74 - (canGo ? btnW + 14 : 14);
    const body = richBody(note ? `${text}\n${note}` : text, 16, C.text, { wordWrapWidth: textW });
    const h = Math.max(78, body.height + 44);
    const c = new Container();
    c.x = 8;
    c.addChild(panel(pw, h, 8, 0.97));
    const disc = new Graphics().circle(34, h / 2, 26).fill(0xe6d4ad).stroke({ width: 2, color: C.gold });
    const ic = mapIcon(n.kind, n.kind === 'boss' ? 34 : 32, n.spot);
    ic.position.set(34, h / 2);
    c.addChild(disc, ic);
    const t = headText(title, 22);
    t.anchor.set(0, 0.5);
    t.position.set(70, 18);
    body.position.set(70, 32);
    c.addChild(t, body);
    if (canGo) {
      const b = new Btn('GO', btnW, 46, () => this.go(n), 'green');
      b.position.set(pw - btnW / 2 - 10, h / 2);
      c.addChild(b);
    }
    c.eventMode = 'static';
    c.on('pointertap', (e) => e.stopPropagation());
    this.peek.addChild(c);
    gsap.from(c, { alpha: 0, y: -8, duration: 0.15 });
    // mark the picked node with a gold ring
    this.picked = n.id;
    const p = this.pos.get(n.id)!;
    this.pickRing.position.set(p.x, p.y);
    const r = n.kind === 'boss' ? 84 : this.size(n) * 0.78;
    const prog = { t: 0 };
    gsap.killTweensOf(this.pickRing);
    this.pickRing.alpha = 1;
    gsap.to(prog, { t: 1, duration: 0.3, onUpdate: () => drawInkRing(this.pickRing, r, prog.t, 5, 0xb07a10, 3) });
  }

  private hidePeek(): void {
    for (const ch of this.peek.removeChildren()) kill(ch as Container);
    this.picked = null;
    this.pickRing.clear();
  }

  // ---------------------------------------------------------------- scrolling

  private get minY(): number {
    return this.viewTop + Math.min(0, this.viewH - this.sheetH);
  }

  private clampY(y: number): number {
    return Math.max(this.minY, Math.min(this.viewTop, y));
  }

  private setupScroll(): void {
    const localY = (e: { global: { x: number; y: number } }): number => this.toLocal(e.global).y;
    this.on('pointerdown', (e) => {
      gsap.killTweensOf(this.sheet);
      const y = localY(e);
      this.drag = { y0: y, s0: this.sheet.y, last: y, t: performance.now(), v: 0 };
      this.moved = false;
    });
    this.on('globalpointermove', (e) => {
      const d = this.drag;
      if (!d) return;
      const y = localY(e);
      if (Math.abs(y - d.y0) > 8) this.moved = true;
      if (!this.moved) return;
      const now = performance.now();
      const dt = Math.max(1, now - d.t);
      d.v = 0.8 * ((y - d.last) / dt) + 0.2 * d.v;
      d.last = y;
      d.t = now;
      let ny = d.s0 + (y - d.y0);
      // rubber band past the ends
      if (ny > this.viewTop) ny = this.viewTop + (ny - this.viewTop) * 0.35;
      if (ny < this.minY) ny = this.minY + (ny - this.minY) * 0.35;
      this.sheet.y = ny;
    });
    const release = (): void => {
      const d = this.drag;
      this.drag = null;
      if (!d || !this.moved) return;
      const target = this.clampY(this.sheet.y + d.v * 260);
      gsap.to(this.sheet, { y: target, duration: 0.7, ease: 'power3.out' });
      // let the tap that ends a drag be ignored, then accept taps again
      setTimeout(() => (this.moved = false), 0);
    };
    this.on('pointerup', release);
    this.on('pointerupoutside', release);
    this.on('wheel', (e) => {
      gsap.killTweensOf(this.sheet);
      this.sheet.y = this.clampY(this.sheet.y - e.deltaY * 0.6);
    });
  }

  /** Scroll so the current floor sits low on screen; on a new run, pan down from the boss first. */
  private focus(): void {
    const at = currentNode(this.run);
    if (!at) {
      const intro = this.intro;
      this.intro = undefined;
      if (pannedSeed !== `${this.run.seed}:${actOf(this.run)}`) {
        pannedSeed = `${this.run.seed}:${actOf(this.run)}`;
        this.sheet.y = this.viewTop;
        const pan = (): void => {
          if (!this.destroyed) gsap.to(this.sheet, { y: this.minY, duration: 2.4, delay: 0.5, ease: 'power2.inOut' });
        };
        // the year's story scene first, then the pan down from the boss (and a familiar that just evolved)
        const after = (): void => {
          pan();
          this.showEvolved();
        };
        if (intro) void intro(this).then(after, after);
        else after();
      } else {
        this.sheet.y = this.minY;
        if (intro) void intro(this).then(() => this.showEvolved(), () => this.showEvolved());
        else this.showEvolved();
      }
      return;
    }
    const y = this.pos.get(at.id)!.y;
    this.sheet.y = this.clampY(this.viewTop + this.viewH * 0.66 - y);
  }

  /** Once, on the new Year's map: your familiar evolved into its next form at the Year change. */
  private showEvolved(): void {
    const stage = this.run.familiarEvolved;
    const f = this.run.familiar ? familiarAt(this.run.familiar, stage ?? 0) : null;
    if (this.destroyed || !stage || !f) return;
    delete this.run.familiarEvolved;
    this.onChange();
    sfx('coin');
    buzz('evolve');
    popup(
      this,
      (box, w) => {
        const b = familiarBadge(f.id, 140, stage);
        b.position.set(w / 2, 72);
        box.addChild(b);
        // the old name in its stage colour, then the new form's name in its own
        const n = headText(`${familiarAt(f.id, (stage - 1) as FamiliarStage)!.name} evolved!`, 28, { fill: stageColor(stage - 1) });
        n.position.set(w / 2, 162);
        if (n.width > w) n.scale.set(w / n.width);
        box.addChild(n);
        const nn = headText(f.name, 26, { fill: stageColor(stage) });
        nn.position.set(w / 2, 192);
        if (nn.width > w - 36) nn.scale.set((w - 36) / nn.width);
        nn.x += 18;
        const sym = stageSymbol(stage, 32);
        sym.position.set(nn.x - nn.width / 2 - 20, 192);
        box.addChild(nn, sym);
        const t = richBody(familiarShort(f.text), 16, C.text, { wordWrapWidth: w, align: 'center', lineHeight: 21 });
        t.position.set(0, 210);
        box.addChild(t);
        return 210 + t.height;
      },
      [{ label: 'Onward', tone: 'gold' }],
    );
  }

  // ---------------------------------------------------------------- travel

  private go(n: MapNode): void {
    if (this.busy) return;
    this.busy = true;
    this.hidePeek();
    this.tip.hide();
    const p = this.pos.get(n.id)!;
    const spot = this.tokenSpot(n);
    const v = this.nodeViews.get(n.id)!;
    for (const ch of v.children) gsap.killTweensOf((ch as Container).scale);
    gsap.killTweensOf(this.token);
    const ring = new Graphics();
    v.addChild(ring);
    const prog = { t: 0 };
    const r = n.kind === 'boss' ? 82 : this.size(n) * 0.62;
    // keep the chosen node in view
    const want = this.clampY(this.viewTop + this.viewH * 0.55 - p.y);
    if (Math.abs(want - this.sheet.y) > this.viewH * 0.3) gsap.to(this.sheet, { y: want, duration: 0.4, ease: 'power2.inOut' });
    gsap
      .timeline({ onComplete: () => this.onEnter(n.id) })
      .to(this.token, { x: spot.x, y: spot.y, duration: 0.45, ease: 'power2.inOut' })
      .to(prog, { t: 1, duration: 0.4, ease: 'power1.inOut', onUpdate: () => drawInkRing(ring, r, prog.t, n.id * 97 + 13, INK.base, 2.2) }, '-=0.1')
      .to({}, { duration: 0.15 });
  }

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    for (const v of this.nodeViews.values()) kill(v);
    const tex = this.parchment.texture;
    super.destroy(options);
    tex.destroy(true);
  }
}

/** Two thin ink circles around the boss emblem. */
function drawDoubleRing(g: Graphics, r: number): void {
  g.circle(0, 4, r).stroke({ width: 2.5, color: INK.base, alpha: 0.55 });
  g.circle(0, 4, r - 6).stroke({ width: 1, color: INK.base, alpha: 0.4 });
}

/** Khen's painted round wand-skill frame (src/art/ui/wand_skill_frame), centred, d px wide. */
function wandFrame(d: number): Sprite {
  const s = new Sprite(artT('wand_skill_frame'));
  s.anchor.set(0.5);
  s.width = s.height = d;
  s.eventMode = 'none';
  return s;
}
