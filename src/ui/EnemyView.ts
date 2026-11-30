import { ColorMatrixFilter, Container, Sprite } from 'pixi.js';
import gsap from 'gsap';
import { T } from './assets';

/**
 * The enemy illustration with its own idle loop and reactions.
 * Layers: this (position, lunges) > body (idle squash and stretch) > sprite.
 */
export class EnemyView extends Container {
  readonly body = new Container();
  readonly sprite: Sprite;
  private flashFilter = new ColorMatrixFilter();
  private flashAmt = { v: 0 };
  private idle: gsap.core.Timeline | null = null;
  readonly anim: string;
  readonly size: number;

  constructor(id: string, anim: string, size: number) {
    super();
    this.anim = anim;
    this.size = size;
    this.sprite = new Sprite(T(`enemy_${id}`));
    this.sprite.anchor.set(0.5, 0.88);
    this.sprite.width = size;
    this.sprite.height = size;
    this.body.addChild(this.sprite);
    this.addChild(this.body);
    this.body.filters = [this.flashFilter];
    this.setFlash(0);
    this.startIdle();
  }

  /** Point in local space roughly at the enemy's chest, for hits and numbers. */
  get chest(): { x: number; y: number } {
    return { x: this.x, y: this.y - this.size * 0.42 };
  }

  private setFlash(v: number): void {
    this.flashAmt.v = v;
    // Push every colour toward white by v (0..1).
    this.flashFilter.matrix = [1 - v, 0, 0, 0, v, 0, 1 - v, 0, 0, v, 0, 0, 1 - v, 0, v, 0, 0, 0, 1, 0];
  }

  flash(color: 'white' | 'red' = 'white'): void {
    gsap.killTweensOf(this.flashAmt);
    if (color === 'red') {
      this.sprite.tint = 0xff7070;
      gsap.delayedCall(0.18, () => (this.sprite.tint = 0xffffff));
    }
    this.setFlash(0.85);
    gsap.to(this.flashAmt, { v: 0, duration: 0.22, ease: 'power2.out', onUpdate: () => this.setFlash(this.flashAmt.v) });
  }

  startIdle(): void {
    this.idle?.kill();
    const b = this.body;
    b.scale.set(1);
    b.y = 0;
    b.rotation = 0;
    const tl = gsap.timeline({ repeat: -1 });
    switch (this.anim) {
      case 'hop': // Grumpy Muffin: impatient little hops with squash on landing
        tl.to(b.scale, { x: 1.08, y: 0.9, duration: 0.18, ease: 'power2.out' })
          .to(b.scale, { x: 0.94, y: 1.08, duration: 0.16, ease: 'power2.out' })
          .to(b, { y: -36, duration: 0.26, ease: 'power2.out' }, '<')
          .to(b, { y: 0, duration: 0.22, ease: 'power2.in' })
          .to(b.scale, { x: 1.1, y: 0.88, duration: 0.08 }, '>-0.02')
          .to(b.scale, { x: 1, y: 1, duration: 0.3, ease: 'elastic.out(1, 0.5)' })
          .to(b, { rotation: 0.05, duration: 0.25, yoyo: true, repeat: 3, ease: 'sine.inOut' })
          .to(b, { rotation: 0, duration: 0.2 })
          .to({}, { duration: 0.5 });
        break;
      case 'pucker': // Sour Lemon Tart: sways, then squeezes up in a sour pucker
        tl.to(b, { rotation: 0.06, duration: 1.1, ease: 'sine.inOut' })
          .to(b, { rotation: -0.06, duration: 1.1, ease: 'sine.inOut' })
          .to(b.scale, { x: 0.86, y: 1.1, duration: 0.2, ease: 'power3.out' }, '-=0.6')
          .to(b.scale, { x: 1, y: 1, duration: 0.6, ease: 'elastic.out(1, 0.35)' })
          .to(b, { rotation: 0, duration: 0.9, ease: 'sine.inOut' });
        break;
      case 'jiggle': // Jelly Wobbler: continuous jelly wobble
      default:
        tl.to(b.scale, { x: 1.07, y: 0.94, duration: 0.45, ease: 'sine.inOut' })
          .to(b.scale, { x: 0.95, y: 1.06, duration: 0.45, ease: 'sine.inOut' })
          .to(b, { rotation: 0.035, duration: 0.3, ease: 'sine.inOut' }, '<')
          .to(b.scale, { x: 1.04, y: 0.97, duration: 0.4, ease: 'sine.inOut' })
          .to(b, { rotation: -0.035, duration: 0.4, ease: 'sine.inOut' }, '<')
          .to(b.scale, { x: 1, y: 1, duration: 0.4, ease: 'sine.inOut' })
          .to(b, { rotation: 0, duration: 0.4, ease: 'sine.inOut' }, '<');
    }
    this.idle = tl;
  }

  override destroy(options?: Parameters<Container['destroy']>[0]): void {
    this.idle?.kill();
    gsap.killTweensOf([this, this.scale, this.body, this.body.scale, this.flashAmt]);
    super.destroy(options);
  }

  /** Recoil from a hit. */
  hurt(strength = 1): void {
    this.flash();
    const ox = this.x;
    gsap.killTweensOf(this, 'x,rotation');
    gsap.fromTo(this, { x: ox + 18 * strength, rotation: 0.06 * strength }, { x: ox, rotation: 0, duration: 0.45, ease: 'elastic.out(1.2, 0.4)' });
    gsap.fromTo(this.scale, { x: 1.06, y: 0.92 }, { x: 1, y: 1, duration: 0.4, ease: 'elastic.out(1, 0.4)' });
  }

  /** Attack wind-up and lunge toward the player. Resolves at impact. */
  lunge(): Promise<void> {
    return new Promise((resolve) => {
      const oy = this.y;
      const tl = gsap.timeline();
      const b = this.body;
      if (this.anim === 'jiggle') {
        tl.to(b.scale, { x: 1.25, y: 0.75, duration: 0.25, ease: 'power2.out' })
          .to(b.scale, { x: 0.85, y: 1.25, duration: 0.12, ease: 'power3.in' })
          .to(this, { y: oy + 70, duration: 0.12, ease: 'power3.in' }, '<')
          .to(this.scale, { x: 1.22, y: 1.22, duration: 0.12, ease: 'power3.in' }, '<');
      } else if (this.anim === 'pucker') {
        tl.to(b, { rotation: -0.25, duration: 0.25, ease: 'power2.out' })
          .to(b, { rotation: 0.35, duration: 0.1, ease: 'power3.in' })
          .to(this, { y: oy + 60, duration: 0.1, ease: 'power3.in' }, '<')
          .to(this.scale, { x: 1.18, y: 1.18, duration: 0.1, ease: 'power3.in' }, '<');
      } else {
        tl.to(this, { y: oy - 30, duration: 0.22, ease: 'power2.out' })
          .to(b.scale, { x: 0.9, y: 1.1, duration: 0.22 }, '<')
          .to(this, { y: oy + 80, duration: 0.12, ease: 'power3.in' })
          .to(this.scale, { x: 1.25, y: 1.25, duration: 0.12, ease: 'power3.in' }, '<');
      }
      tl.call(() => resolve())
        .to(this, { y: oy, duration: 0.45, ease: 'power2.out' }, '+=0.06')
        .to(this.scale, { x: 1, y: 1, duration: 0.45, ease: 'power2.out' }, '<')
        .to(b, { rotation: 0, duration: 0.3 }, '<')
        .to(b.scale, { x: 1, y: 1, duration: 0.3 }, '<');
    });
  }

  /** Puff up / defensive pose (block, buffs, heals). */
  pulse(): void {
    gsap.fromTo(this.scale, { x: 1, y: 1 }, { x: 1.1, y: 1.1, duration: 0.18, yoyo: true, repeat: 1, ease: 'power2.out' });
  }

  die(): Promise<void> {
    this.idle?.kill();
    return new Promise((resolve) => {
      const tl = gsap.timeline({ onComplete: () => resolve() });
      tl.call(() => this.flash())
        .to(this, { x: this.x + 10, duration: 0.05, repeat: 7, yoyo: true })
        .to(this.body.scale, { x: 1.3, y: 0.1, duration: 0.35, ease: 'power3.in' })
        .to(this, { alpha: 0, duration: 0.3 }, '-=0.15');
    });
  }
}
