import { Container, Graphics, Sprite, Text } from 'pixi.js';
import gsap from 'gsap';
import { ENEMIES } from '../game/data';
import { combatBg, combatBgChain, loadBackgrounds, loadEnemyArt } from './assets';
import { EnemyView } from './EnemyView';
import { burst, shake, slash } from './fx';
import { Button } from './hud';
import { C, FONT_HEAD, headText } from './theme';

/** Every enemy in data/enemies.json, ordered by act then tier. */
export const ENEMY_ORDER = Object.entries(ENEMIES)
  .sort(([, a], [, b]) => a.act - b.act || tierRank(a.tier) - tierRank(b.tier))
  .map(([id]) => id);

function tierRank(t: string): number {
  return t === 'normal' ? 0 : t === 'elite' ? 1 : 2;
}

/**
 * Enemy gallery (open with ?gallery): flip through every enemy and trigger its
 * idle, attack and hurt animations on the real combat background.
 */
export class GalleryScene extends Container {
  private enemy: EnemyView | null = null;
  private title: Text;
  private tier: Text;
  private index: number;
  private stage = new Container();
  private footY: number;
  private top: number;
  private bg: Sprite;
  private ext: number;

  constructor(
    private W: number,
    private H: number,
    top: number,
    ext: number,
    start = 0,
  ) {
    super();
    this.index = start;
    this.footY = H - 300;
    this.top = top;
    const bg = new Sprite();
    bg.anchor.set(0.5, 0.62);
    bg.tint = 0xc4c4c4; // dim the painting a touch so the enemy pops
    bg.position.set(W / 2, this.footY);
    this.bg = bg;
    this.ext = ext;
    // the combat hand normally covers the bottom of the room
    const floor = new Graphics().rect(-ext, H - 250, W + ext * 2, 250).fill({ color: 0x0b0806, alpha: 0.85 });
    this.addChild(bg, floor, this.stage);

    this.title = headText('', 38);
    this.title.position.set(W / 2, top + 44);
    this.tier = new Text({ text: '', style: { fontFamily: FONT_HEAD, fontSize: 18, fill: 0x8ae08a, letterSpacing: 2 } });
    this.tier.anchor.set(0.5);
    this.tier.position.set(W / 2, top + 76);
    this.addChild(this.title, this.tier);

    const by = H - 190;
    const prev = new Button('◀', 64, 52, () => void this.show(this.index - 1));
    prev.position.set(44, by);
    const next = new Button('▶', 64, 52, () => void this.show(this.index + 1));
    next.position.set(W - 44, by);
    const atk = new Button('ATTACK', 110, 52, () => void this.attack(), 'red');
    atk.position.set(W / 2 - 62, by);
    const hurt = new Button('HURT', 110, 52, () => this.hit());
    hurt.position.set(W / 2 + 62, by);
    this.addChild(prev, next, atk, hurt);
  }

  get current(): string {
    return ENEMY_ORDER[this.index];
  }

  async show(i: number): Promise<void> {
    this.index = (i + ENEMY_ORDER.length) % ENEMY_ORDER.length;
    const id = this.current;
    const def = ENEMIES[id];
    await Promise.all([loadEnemyArt([id]), loadBackgrounds(combatBgChain(def.act, def.tier))]);
    if (id !== this.current) return;
    this.bg.texture = combatBg(def.act, def.tier);
    this.bg.scale.set(Math.max((this.W + this.ext * 2) / this.bg.texture.width, this.H / this.bg.texture.height) * 1.04);
    this.enemy?.destroy({ children: true });
    const size = Math.min(330, Math.max(240, this.footY - this.top - 150));
    const e = new EnemyView(id, def.anim, size, this.W - 20);
    e.position.set(this.W / 2, this.footY);
    e.eventMode = 'static';
    e.cursor = 'pointer';
    e.on('pointertap', () => this.hit());
    this.stage.addChild(e);
    this.enemy = e;
    this.title.text = def.name;
    this.tier.text = `ACT ${def.act} · ${def.tier.toUpperCase()} · ${this.index + 1}/${ENEMY_ORDER.length}`;
    gsap.fromTo(e, { alpha: 0 }, { alpha: 1, duration: 0.25 });
    const u = new URL(location.href);
    u.searchParams.set('gallery', id);
    history.replaceState(null, '', u);
  }

  private hit(): void {
    const e = this.enemy;
    if (!e) return;
    const p = e.chest;
    e.hurt(1.4);
    slash(this.stage, p.x, p.y);
    burst(this.stage, p.x, p.y, 0xffb060, 20, 160, 0.24);
    shake(this.stage, 9, 0.3);
  }

  private async attack(): Promise<void> {
    const e = this.enemy;
    if (!e) return;
    await e.lunge();
    shake(this, 12, 0.35);
    burst(this.stage, this.W / 2, this.H - 120, C.red, 16, 160, 0.25);
  }
}
