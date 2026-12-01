// The Act 1 map: a painted map with branching paths of node medallions.
// Start at the bottom, the boss waits at the top. Tap a glowing node to go there.

import { Container, Graphics, Sprite, Text } from 'pixi.js';
import gsap from 'gsap';
import { ACT1, COLS, ROWS, choices, currentNode, type MapNode, type NodeKind, type RunState } from '../../game/run';
import { T as artT, faceTex } from '../assets';
import { C, bodyText, headText } from '../theme';
import { Ctx, RT, RunBar, RunScreen, SCREEN_BG, TopTip, bgTexture, kill, panel } from './kit';
import { showDeck } from './overlays';
import { openSpellbook } from './Spellbook';
import { SPOTS } from '../../game/craft';

const KIND_INFO: Record<NodeKind, [string, string]> = {
  fight: ['Fight', 'Battle one Act 1 foe. Win gold and 2 materials for your runes.'],
  elite: ['Elite', 'A much tougher foe. Wins more gold, 3 materials, House Thread and a relic.'],
  gather: ['Gather', 'Tap fast for 5 seconds to gather materials. Each spot gives materials for its two runes.'],
  event: ['Event', 'Something odd is happening in the hall. Make a choice; some give materials.'],
  shop: ['Shop', 'Buy materials, sometimes a ready-made rune, or pay to remove a card.'],
  rest: ['Rest', 'Heal half your max HP before the boss.'],
  boss: ['Boss: Bobby', 'The Act 1 boss. Beat him to finish Year 1.'],
};

export class MapScene extends RunScreen {
  private run: RunState;
  private onEnter: (id: number) => void;
  private onMenu: () => void;
  private nodeViews = new Map<number, Container>();
  private pos = new Map<number, { x: number; y: number }>();
  private tip: TopTip;
  private busy = false;
  private bar: RunBar;
  private token!: Container;

  private onChange: () => void;
  constructor(ctx: Ctx, run: RunState, onEnter: (id: number) => void, onMenu: () => void, onChange: () => void = () => {}) {
    super(ctx);
    this.onChange = onChange;
    this.run = run;
    this.onEnter = onEnter;
    this.onMenu = onMenu;
    this.paintBg(bgTexture(SCREEN_BG.map), 0.12);
    this.vignette(150, 140);
    this.tip = new TopTip(this.W);
    this.layout();
    this.drawPaths();
    this.drawNodes();
    this.drawToken();
    this.drawHeader();
    this.drawLegend();
    this.bar = new RunBar(this.W, run, () => showDeck(this, run), (t, x) => this.showTip(t, x), () => this.onMenu(), () => {
      this.tip.hide();
      openSpellbook(this, run, () => {
        this.onChange();
        this.bar.refresh();
      });
    });
    this.bar.y = this.top;
    this.content.addChild(this.bar);
    this.tip.y = this.top + 52;
    this.overlay.addChild(this.tip);
    this.on('pointertap', () => this.tip.hide());
  }

  private showTip(title: string, text: string): void {
    this.tip.show(title, text);
  }

  /** Screen position for every node (boss at the top, row 0 at the bottom). */
  private layout(): void {
    const topY = this.top + 178;
    const botY = this.H - 110;
    const rowH = (botY - topY) / (ROWS - 1);
    const laneW = (this.W - 70) / (COLS - 1);
    for (const n of this.run.map) {
      const x = n.kind === 'boss' ? this.W / 2 : 35 + (n.col + n.jx) * laneW;
      const y = n.kind === 'boss' ? topY - 14 : botY - n.row * rowH + n.jy * rowH;
      this.pos.set(n.id, { x: Math.max(30, Math.min(this.W - 30, x)), y });
    }
  }

  private info(n: MapNode): [string, string] {
    if (n.kind === 'gather' && n.spot && SPOTS[n.spot]) {
      const sp = SPOTS[n.spot];
      return [sp.name, `${KIND_INFO.gather[1]} ${sp.flavor}`];
    }
    return KIND_INFO[n.kind];
  }

  private walked(a: number, b: number): boolean {
    const i = this.run.path.indexOf(a);
    return i >= 0 && this.run.path[i + 1] === b;
  }

  private drawPaths(): void {
    const dim: number[][] = [];
    const lit: number[][] = [];
    for (const n of this.run.map) {
      for (const nx of n.next) {
        const a = this.pos.get(n.id)!;
        const b = this.pos.get(nx)!;
        const target = this.walked(n.id, nx) ? lit : dim;
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        const ux = (b.x - a.x) / len;
        const uy = (b.y - a.y) / len;
        const end = len - (this.run.map[nx].kind === 'boss' ? 42 : 24);
        for (let d = 24; d < end; d += 11) {
          const e = Math.min(end, d + 6);
          target.push([a.x + ux * d, a.y + uy * d, a.x + ux * e, a.y + uy * e]);
        }
      }
    }
    const layer = (segs: number[][], width: number, color: number, alpha: number): Graphics => {
      const g = new Graphics();
      for (const [x1, y1, x2, y2] of segs) g.moveTo(x1, y1).lineTo(x2, y2);
      g.stroke({ width, color, alpha, cap: 'round' });
      return g;
    };
    // ink dashes with a light halo so they read on the painting; walked steps in gold
    this.content.addChild(
      layer(dim, 6, 0xf4e2b8, 0.55),
      layer(dim, 3, 0x2a1608, 0.95),
      layer(lit, 8, 0x000000, 0.5),
      layer(lit, 4.5, C.gold, 1),
    );
  }

  private drawNodes(): void {
    const open = new Set(choices(this.run).map((n) => n.id));
    const visited = new Set(this.run.path);
    for (const n of this.run.map) {
      const p = this.pos.get(n.id)!;
      const v = new Container();
      v.position.set(p.x, p.y);
      const size = n.kind === 'boss' ? 80 : n.kind === 'elite' ? 46 : 40;
      if (open.has(n.id)) {
        const glow = new Graphics();
        for (let i = 0; i < 6; i++) glow.circle(0, 0, size / 2 + 3 + i * 3).stroke({ width: 3, color: 0xffe08a, alpha: 0.5 * (1 - i / 6) });
        v.addChild(glow);
        gsap.to(glow, { alpha: 0.35, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' });
        gsap.to(v.scale, { x: 1.1, y: 1.1, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: (n.col % 2) * 0.3 });
      }
      const s = new Sprite(RT(n.kind === 'gather' && n.spot ? `node_gather_${n.spot}` : `node_${n.kind}`));
      s.anchor.set(0.5);
      s.width = s.height = size;
      v.addChild(s);
      if (n.kind === 'boss') {
        const label = headText('Bobby', 22);
        label.position.set(0, size / 2 + 8);
        v.addChild(label);
      }
      if (visited.has(n.id)) {
        s.tint = 0x8a7a6a;
        const tick = new Graphics().circle(0, 0, 10).fill(0x2a6a3a).stroke({ width: 2.5, color: 0x0a0604 });
        tick.moveTo(-4.5, 0).lineTo(-1, 4).lineTo(5, -4).stroke({ width: 3, color: 0xffffff, cap: 'round', join: 'round' });
        tick.position.set(size * 0.32, -size * 0.32);
        v.addChild(tick);
      } else if (!open.has(n.id)) {
        s.alpha = 0.92;
      }
      v.eventMode = 'static';
      v.cursor = 'pointer';
      v.hitArea = { contains: (x: number, y: number) => x * x + y * y < (size / 2 + 10) ** 2 };
      v.on('pointertap', (e) => {
        e.stopPropagation();
        if (open.has(n.id)) this.go(n);
        else {
          const [t, d] = this.info(n);
          this.showTip(t, visited.has(n.id) ? `${d} (already visited)` : d);
        }
      });
      this.nodeViews.set(n.id, v);
      this.content.addChild(v);
    }
  }

  /** The player's wizard-hat token sits on the current node (or below the map at the start). */
  private drawToken(): void {
    const t = new Container();
    // portrait.svg is a square bust (masked to a circle) inside ring_portrait.svg
    const face = new Sprite(faceTex(this.run.face));
    face.anchor.set(0.5);
    face.width = face.height = 34;
    const mask = new Graphics().circle(0, 0, 15).fill(0xffffff);
    face.mask = mask;
    const ring = new Sprite(artT('ring_portrait'));
    ring.anchor.set(0.5);
    ring.width = ring.height = 40;
    t.addChild(face, mask, ring);
    const at = currentNode(this.run);
    const p = at ? this.pos.get(at.id)! : { x: this.W / 2, y: this.H - 52 };
    t.position.set(p.x + (at ? 26 : 0), p.y + (at ? 18 : 0));
    this.token = t;
    this.content.addChild(t);
    gsap.to(t, { y: t.y - 4, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' });
  }

  private drawHeader(): void {
    const c = new Container();
    const w = 250;
    c.addChild(panel(w, 50, 8, 0.9));
    const t = headText(`${ACT1.name} · ${ACT1.location}`, 24);
    t.position.set(w / 2, 19);
    if (t.width > w - 20) t.scale.set((w - 20) / t.width);
    c.addChild(t);
    const sub = bodyText(this.run.path.length ? `Floor ${this.run.path.length} of ${ROWS}` : 'Choose where to start', 14, C.textDim);
    sub.anchor.set(0.5);
    sub.position.set(w / 2, 38);
    c.addChild(sub);
    c.position.set((this.W - w) / 2, this.top + 54);
    this.content.addChild(c);
  }

  private drawLegend(): void {
    const kinds: NodeKind[] = ['gather', 'fight', 'elite', 'event', 'shop', 'rest'];
    const c = new Container();
    const step = (this.W - 20) / kinds.length;
    kinds.forEach((k, i) => {
      const s = new Sprite(RT(`node_${k}`));
      s.anchor.set(0.5);
      s.width = s.height = 20;
      s.position.set(8 + step * i + 11, 0);
      const t: Text = bodyText(KIND_INFO[k][0], 13, C.text);
      t.anchor.set(0, 0.5);
      t.position.set(s.x + 13, 0);
      c.addChild(s, t);
    });
    c.position.set(0, this.H - 22);
    this.content.addChild(c);
  }

  private go(n: MapNode): void {
    if (this.busy) return;
    this.busy = true;
    this.tip.hide();
    const p = this.pos.get(n.id)!;
    const v = this.nodeViews.get(n.id)!;
    gsap.killTweensOf(this.token);
    gsap.killTweensOf(v.scale);
    gsap
      .timeline({ onComplete: () => this.onEnter(n.id) })
      .to(this.token, { x: p.x + 26, y: p.y + 18, duration: 0.45, ease: 'power2.inOut' })
      .to(v.scale, { x: 1.35, y: 1.35, duration: 0.18, ease: 'back.out(3)' }, '-=0.1')
      .to(v.scale, { x: 1.15, y: 1.15, duration: 0.15 });
  }

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    for (const v of this.nodeViews.values()) kill(v);
    super.destroy(options);
  }
}
