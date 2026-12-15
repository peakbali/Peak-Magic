import {
  ColorMatrixFilter,
  Container,
  Graphics,
  Sprite,
  Texture,
} from "pixi.js";
import gsap from "gsap";
import { has, T } from "./assets";
import configJson from "../../data/config.json";

/** Pace of every enemy's idle loop (Khen 2026-12-15: slow and smooth). */
const IDLE_SPEED = Math.max(
  0.1,
  (configJson as { enemy_idle_speed?: number }).enemy_idle_speed ?? 1,
);

type Attack =
  | "hop"
  | "pucker"
  | "jiggle"
  | "charge"
  | "slam"
  | "swoop"
  | "pounce"
  | "cast"
  | "dash";
type Hurt = "squish" | "heavy" | "ghost" | "beast";

interface Look {
  /** Art height as a fraction of the enemy slot size. */
  h: number;
  /** Max art width as a fraction of the slot size (wide beasts get more). */
  w?: number;
  /** Floats this many px above its shadow. */
  hover?: number;
  attack: Attack;
  hurt: Hurt;
}

/** How each enemy sits and moves. Keyed by the enemy's `anim` in data/enemies.json. */
const LOOKS: Record<string, Look> = {
  hop: { h: 0.62, attack: "hop", hurt: "squish" }, // Grumpy Muffin
  pucker: { h: 0.62, attack: "pucker", hurt: "squish" }, // Sour Lemon Tart
  waddle: { h: 0.68, attack: "charge", hurt: "squish" }, // Runaway Roast
  jiggle: { h: 0.64, attack: "jiggle", hurt: "squish" }, // Jelly Wobbler
  clank_stir: { h: 0.9, w: 1.0, attack: "slam", hurt: "heavy" }, // Head Chef Golem
  tier_wobble: { h: 0.92, attack: "slam", hurt: "squish" }, // Cake of Many Tiers
  nervous_hop: { h: 0.84, attack: "dash", hurt: "squish" }, // Bobby
  float_weep: { h: 0.74, hover: 26, attack: "swoop", hurt: "ghost" }, // Weeping Book Ghost
  bob_spill: { h: 0.64, hover: 34, attack: "swoop", hurt: "heavy" }, // Floating Inkpot
  flicker: { h: 0.76, hover: 24, attack: "swoop", hurt: "ghost" }, // Prankster Poltergeist
  phase_fade: { h: 0.96, hover: 14, attack: "swoop", hurt: "ghost" }, // Grey Lady of the Stacks
  clank: { h: 0.96, attack: "slam", hurt: "heavy" }, // Animated Armor
  gallop: { h: 0.94, w: 1.12, hover: 8, attack: "charge", hurt: "ghost" }, // Holding Head Rick
  stomp: { h: 0.64, w: 1.1, attack: "charge", hurt: "beast" }, // Thornback Boar
  swarm: { h: 0.86, hover: 18, attack: "swoop", hurt: "ghost" }, // Whisper Moth Swarm
  creak: { h: 0.76, attack: "slam", hurt: "heavy" }, // Mossy Grumblestump
  prowl: { h: 0.72, w: 1.15, attack: "pounce", hurt: "beast" }, // Moonhowl Wolf
  skitter: { h: 0.72, w: 1.15, attack: "pounce", hurt: "beast" }, // Thornqueen Spider
  crawl: { h: 0.8, w: 1.22, attack: "pounce", hurt: "heavy" }, // Acro the Great Spider
  levitate: { h: 1.0, hover: 12, attack: "cast", hurt: "heavy" }, // Headmaster Cleverdore
};
const DEFAULT_LOOK: Look = { h: 0.7, attack: "hop", hurt: "squish" };

/**
 * The enemy illustration with its own idle loop and reactions.
 * Layers: this (position, lunges, hurt recoil) > body (idle motion, hover) > sprite.
 * The sprite's anchor is its bottom centre, so (x, y) is where its feet (or its
 * shadow, for floaters) touch the floor.
 */
export class EnemyView extends Container {
  readonly body = new Container();
  readonly sprite: Sprite;
  private shadow = new Graphics();
  // Filters render offscreen at resolution 1 by default, which made the art look
  // pixelated on high-DPI phones: render at the screen's resolution instead, and only
  // switch the filter on while a flash is playing.
  private flashFilter = new ColorMatrixFilter({
    resolution: "inherit",
    antialias: "inherit",
  });
  private flashAmt = { v: 0 };
  private idle: gsap.core.Timeline | null = null;
  private angry = false;
  readonly anim: string;
  readonly size: number;
  readonly look: Look;
  readonly id: string;
  /** Height of the drawn art in px, after fitting. */
  readonly artH: number;
  readonly hover: number;

  constructor(id: string, anim: string, size: number, maxW = 370) {
    super();
    this.id = id;
    this.anim = anim;
    this.size = size;
    this.look = LOOKS[anim] ?? DEFAULT_LOOK;
    this.hover = this.look.hover ?? 0;

    this.sprite = new Sprite(T(`enemy_${id}`));
    this.sprite.anchor.set(0.5, 1);
    const tex = this.sprite.texture;
    // keep the head clear of the intent badge: art plus hover tops out at 86% of the slot
    const maxH = Math.min(size * this.look.h, size * 0.86 - this.hover);
    const s = Math.min(
      maxH / tex.height,
      Math.min(maxW, size * (this.look.w ?? 0.95)) / tex.width,
    );
    this.sprite.scale.set(s);
    this.artH = tex.height * s;

    const sw = Math.min(tex.width * s * 0.72, size * 0.75);
    this.shadow
      .ellipse(0, 0, sw / 2, sw * 0.09)
      .fill({ color: 0x000000, alpha: 0.42 });
    this.shadow.y = -4;
    this.addChild(this.shadow);

    this.body.addChild(this.sprite);
    this.addChild(this.body);
    this.body.filters = [this.flashFilter];
    this.setFlash(0);
    this.startIdle();
  }

  /** Point roughly at the enemy's chest, for hits and numbers. */
  get chest(): { x: number; y: number } {
    return { x: this.x, y: this.y - this.hover - this.artH * 0.5 };
  }

  /** Top of the art above the floor, in px. */
  get topOffset(): number {
    return this.hover + this.artH;
  }

  private setFlash(v: number): void {
    this.flashAmt.v = v;
    // Push every colour toward white by v (0..1).
    this.flashFilter.matrix = [
      1 - v,
      0,
      0,
      0,
      v,
      0,
      1 - v,
      0,
      0,
      v,
      0,
      0,
      1 - v,
      0,
      v,
      0,
      0,
      0,
      1,
      0,
    ];
    this.flashFilter.enabled = v > 0.001;
  }

  flash(color: "white" | "red" = "white"): void {
    gsap.killTweensOf(this.flashAmt);
    if (color === "red") {
      this.sprite.tint = 0xff7070;
      gsap.delayedCall(0.18, () => (this.sprite.tint = 0xffffff));
    }
    this.setFlash(0.85);
    gsap.to(this.flashAmt, {
      v: 0,
      duration: 0.22,
      ease: "power2.out",
      onUpdate: () => this.setFlash(this.flashAmt.v),
    });
  }

  /** Swap to the enemy's angry art (if it has one), e.g. at low HP. */
  enrage(): void {
    const name = `enemy_${this.id}_angry`;
    if (this.angry || !has(name)) return;
    this.angry = true;
    const t: Texture = T(name);
    const s = (this.sprite.texture.height * this.sprite.scale.y) / t.height;
    this.flash("red");
    this.sprite.texture = t;
    this.sprite.scale.set(s);
    gsap.fromTo(
      this.body.scale,
      { x: 1.15, y: 0.85 },
      { x: 1, y: 1, duration: 0.5, ease: "elastic.out(1, 0.4)" },
    );
  }

  startIdle(): void {
    this.idle?.kill();
    gsap.killTweensOf([this.body, this.body.scale, this.shadow.scale]);
    const b = this.body;
    const sh = this.shadow;
    const hv = this.hover;
    b.scale.set(1);
    b.y = -hv;
    b.x = 0;
    b.rotation = 0;
    b.alpha = 1;
    sh.scale.set(1);
    const tl = gsap.timeline({ repeat: -1 });
    // floaters: the shadow breathes with the bob
    const bob = (up: number, dur: number): void => {
      tl.to(b, { y: -hv - up, duration: dur, ease: "sine.inOut" }).to(
        sh.scale,
        { x: 0.85, y: 0.85, duration: dur, ease: "sine.inOut" },
        "<",
      );
      tl.to(b, { y: -hv, duration: dur, ease: "sine.inOut" }).to(
        sh.scale,
        { x: 1, y: 1, duration: dur, ease: "sine.inOut" },
        "<",
      );
    };
    // Khen 2026-12-15: every idle is slow and smooth. Only sine easing, no
    // segment shorter than ~0.25s, no elastic snaps, steps or instant jumps.
    switch (this.anim) {
      case "hop": // Grumpy Muffin: a slow, springy hop with a soft squash on landing
        tl.to(b.scale, { x: 1.05, y: 0.94, duration: 0.5, ease: "sine.inOut" })
          .to(b.scale, { x: 0.97, y: 1.04, duration: 0.6, ease: "sine.out" })
          .to(b, { y: -18, duration: 0.6, ease: "sine.out" }, "<")
          .to(
            sh.scale,
            { x: 0.82, y: 0.82, duration: 0.6, ease: "sine.out" },
            "<",
          )
          .to(b, { y: 0, duration: 0.55, ease: "sine.in" })
          .to(sh.scale, { x: 1, y: 1, duration: 0.55, ease: "sine.in" }, "<")
          .to(b.scale, { x: 1.05, y: 0.95, duration: 0.3, ease: "sine.out" })
          .to(b.scale, { x: 1, y: 1, duration: 0.6, ease: "sine.inOut" })
          .to(b, {
            rotation: 0.035,
            duration: 0.9,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          })
          .to({}, { duration: 0.8 });
        break;
      case "pucker": // Sour Lemon Tart: sways, then slowly squeezes up in a sour pucker
        tl.to(b, { rotation: 0.05, duration: 1.6, ease: "sine.inOut" })
          .to(b, { rotation: -0.05, duration: 1.6, ease: "sine.inOut" })
          .to(
            b.scale,
            { x: 0.92, y: 1.06, duration: 0.7, ease: "sine.inOut" },
            "-=0.8",
          )
          .to(b.scale, { x: 1, y: 1, duration: 1.0, ease: "sine.inOut" })
          .to(b, { rotation: 0, duration: 1.2, ease: "sine.inOut" }, "<");
        break;
      case "waddle": // Runaway Roast: a slow rocking waddle from foot to foot
        for (const dir of [1, -1]) {
          tl.to(b, {
            rotation: 0.045 * dir,
            x: 4 * dir,
            duration: 0.8,
            ease: "sine.inOut",
          })
            .to(b, { y: -6, duration: 0.4, ease: "sine.out" }, "<")
            .to(b, { y: 0, duration: 0.4, ease: "sine.in" }, ">")
            .to(
              b.scale,
              {
                x: 1.025,
                y: 0.975,
                duration: 0.3,
                yoyo: true,
                repeat: 1,
                ease: "sine.inOut",
              },
              ">-0.1",
            );
        }
        break;
      case "clank_stir": // Head Chef Golem: heavy breathing, then a slow stirring twist
        tl.to(b.scale, { x: 1.02, y: 1.03, duration: 1.4, ease: "sine.inOut" })
          .to(b.scale, { x: 1, y: 1, duration: 1.4, ease: "sine.inOut" })
          .to(b, { rotation: -0.035, duration: 0.9, ease: "sine.inOut" })
          .to(b, { rotation: 0.035, duration: 1.2, ease: "sine.inOut" })
          .to(b, { rotation: 0, duration: 0.9, ease: "sine.inOut" })
          .to(b, {
            y: 2,
            duration: 0.35,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          });
        break;
      case "tier_wobble": // Cake of Many Tiers: top-heavy lean that almost tips over
        tl.to(b, { rotation: 0.04, duration: 1.4, ease: "sine.inOut" })
          .to(
            b.scale,
            {
              x: 1.025,
              y: 0.975,
              duration: 0.7,
              yoyo: true,
              repeat: 1,
              ease: "sine.inOut",
            },
            "<",
          )
          .to(b, { rotation: -0.05, duration: 1.5, ease: "sine.inOut" })
          .to(b, { rotation: -0.06, duration: 0.6, ease: "sine.inOut" })
          .to(b, { rotation: 0, duration: 1.4, ease: "sine.inOut" });
        break;
      case "nervous_hop": // Bobby: soft fidgety bounces and anxious glances
        tl.to(b, {
          y: -7,
          duration: 0.4,
          yoyo: true,
          repeat: 3,
          ease: "sine.inOut",
        })
          .to(
            b.scale,
            {
              x: 0.98,
              y: 1.02,
              duration: 0.4,
              yoyo: true,
              repeat: 3,
              ease: "sine.inOut",
            },
            "<",
          )
          .to(b, { rotation: -0.04, duration: 0.6, ease: "sine.inOut" })
          .to({}, { duration: 0.6 })
          .to(b, { rotation: 0.035, duration: 0.7, ease: "sine.inOut" })
          .to({}, { duration: 0.5 })
          .to(b, { rotation: 0, duration: 0.6, ease: "sine.inOut" })
          .to(b, {
            x: 2,
            duration: 0.3,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          })
          .to({}, { duration: 0.8 });
        break;
      case "float_weep": // Weeping Book Ghost: slow float with gentle sobbing shudders
        bob(14, 1.8);
        tl.to(
          b.scale,
          {
            x: 1.015,
            y: 0.98,
            duration: 0.35,
            yoyo: true,
            repeat: 3,
            ease: "sine.inOut",
          },
          1.4,
        ).to(
          b,
          {
            rotation: -0.03,
            duration: 0.9,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          },
          0,
        );
        break;
      case "bob_spill": // Floating Inkpot: bobs and slowly tips forward as if about to spill
        bob(14, 1.6);
        tl.to(
          b,
          { rotation: -0.12, duration: 0.9, ease: "sine.inOut" },
          1.0,
        ).to(b, { rotation: 0, duration: 1.2, ease: "sine.inOut" }, ">");
        break;
      case "flicker": // Prankster Poltergeist: floats, fades out, drifts aside and fades back
        bob(12, 1.3);
        tl.to(b, { alpha: 0.2, duration: 0.5, ease: "sine.inOut" }, 1.4)
          .to(b, { x: 18, duration: 0.6, ease: "sine.inOut" })
          .to(b, { alpha: 1, duration: 0.5, ease: "sine.inOut" })
          .to(b, {
            rotation: 0.05,
            duration: 0.5,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          })
          .to(b, { alpha: 0.2, duration: 0.5, ease: "sine.inOut" }, "+=0.4")
          .to(b, { x: 0, duration: 0.6, ease: "sine.inOut" })
          .to(b, { alpha: 1, duration: 0.5, ease: "sine.inOut" });
        break;
      case "phase_fade": // Grey Lady: drifts and fades half out of the world
        bob(10, 2.0);
        tl.to(
          b,
          {
            alpha: 0.6,
            duration: 1.6,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          },
          0.3,
        ).to(
          b,
          {
            rotation: 0.02,
            duration: 2.0,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          },
          0,
        );
        break;
      case "clank": // Animated Armor: heavy, slow shifting of weight, foot to foot
        tl.to(b, { rotation: -0.03, duration: 1.2, ease: "sine.inOut" })
          .to(b, {
            y: 2,
            duration: 0.3,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          })
          .to(b, { rotation: 0.03, duration: 1.2, ease: "sine.inOut" }, "+=0.3")
          .to(b, {
            y: 2,
            duration: 0.3,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          })
          .to({}, { duration: 0.4 });
        break;
      case "gallop": // Holding Head Rick: ghost horse rocking in a slow gallop
        tl.to(b, {
          rotation: -0.04,
          y: -hv - 10,
          duration: 0.85,
          ease: "sine.inOut",
        })
          .to(
            sh.scale,
            { x: 0.88, y: 0.88, duration: 0.85, ease: "sine.inOut" },
            "<",
          )
          .to(b, { rotation: 0.03, y: -hv, duration: 0.85, ease: "sine.inOut" })
          .to(
            sh.scale,
            { x: 1, y: 1, duration: 0.85, ease: "sine.inOut" },
            "<",
          );
        break;
      case "stomp": // Thornback Boar: lowers its head and slowly scrapes a hoof, snorting
        tl.to(b, { rotation: -0.04, duration: 0.7, ease: "sine.inOut" })
          .to(b, {
            x: -4,
            duration: 0.35,
            yoyo: true,
            repeat: 3,
            ease: "sine.inOut",
          })
          .to(b.scale, {
            x: 1.03,
            y: 0.98,
            duration: 0.3,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          })
          .to(b, { rotation: 0, duration: 0.8, ease: "sine.inOut" })
          .to(b.scale, {
            x: 1.015,
            y: 1.025,
            duration: 0.9,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          });
        break;
      case "swarm": // Whisper Moth Swarm: the cloud slowly churns and breathes
        bob(10, 1.5);
        tl.to(
          b.scale,
          { x: 1.04, y: 0.975, duration: 0.75, ease: "sine.inOut" },
          0,
        )
          .to(
            b.scale,
            { x: 0.975, y: 1.03, duration: 0.75, ease: "sine.inOut" },
            0.75,
          )
          .to(
            b.scale,
            { x: 1.02, y: 0.985, duration: 0.75, ease: "sine.inOut" },
            1.5,
          )
          .to(b.scale, { x: 1, y: 1, duration: 0.75, ease: "sine.inOut" }, 2.25)
          .to(
            b,
            {
              rotation: 0.02,
              duration: 0.75,
              yoyo: true,
              repeat: 3,
              ease: "sine.inOut",
            },
            0,
          );
        break;
      case "creak": // Mossy Grumblestump: slow grumpy creak from side to side
        tl.to(b, { rotation: 0.035, duration: 1.8, ease: "sine.inOut" })
          .to(
            b.scale,
            {
              x: 1.025,
              y: 0.975,
              duration: 0.6,
              yoyo: true,
              repeat: 1,
              ease: "sine.inOut",
            },
            "-=0.5",
          )
          .to(b, { rotation: -0.03, duration: 1.8, ease: "sine.inOut" })
          .to(b, { rotation: 0, duration: 1.1, ease: "sine.inOut" });
        break;
      case "prowl": // Moonhowl Wolf: low, slow stalking breaths, edging forward
        tl.to(b, { x: -6, duration: 1.4, ease: "sine.inOut" })
          .to(
            b.scale,
            { x: 1.02, y: 0.975, duration: 1.4, ease: "sine.inOut" },
            "<",
          )
          .to(b, { x: 3, duration: 1.4, ease: "sine.inOut" })
          .to(
            b.scale,
            { x: 1, y: 1.02, duration: 1.4, ease: "sine.inOut" },
            "<",
          )
          .to(b, { x: 0, duration: 0.9, ease: "sine.inOut" })
          .to(b.scale, { x: 1, y: 1, duration: 0.9, ease: "sine.inOut" }, "<");
        break;
      case "skitter": // Thornqueen Spider: a few careful steps, then perfectly still
        tl.to(b, { x: -6, duration: 0.35, ease: "sine.inOut" })
          .to(b, { x: 4, duration: 0.4, ease: "sine.inOut" })
          .to(b, { x: -2, duration: 0.35, ease: "sine.inOut" })
          .to(b, { x: 0, duration: 0.35, ease: "sine.inOut" })
          .to(
            b.scale,
            {
              x: 1.015,
              y: 0.985,
              duration: 0.36,
              yoyo: true,
              repeat: 3,
              ease: "sine.inOut",
            },
            0,
          )
          .to({}, { duration: 1.6 })
          .to(b, {
            rotation: -0.025,
            duration: 0.8,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          });
        break;
      case "crawl": // Acro: huge slow rise and settle, front legs testing the air
        tl.to(b.scale, { x: 0.98, y: 1.045, duration: 1.5, ease: "sine.inOut" })
          .to(b, { rotation: -0.03, duration: 1.5, ease: "sine.inOut" }, "<")
          .to(b.scale, { x: 1.02, y: 0.975, duration: 1.4, ease: "sine.inOut" })
          .to(b, { rotation: 0, duration: 1.4, ease: "sine.inOut" }, "<")
          .to(b, {
            x: 2,
            duration: 0.35,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          });
        break;
      case "levitate": // Cleverdore: serene levitation, robes drifting
        bob(12, 2.2);
        tl.to(
          b,
          {
            rotation: 0.02,
            duration: 2.2,
            yoyo: true,
            repeat: 1,
            ease: "sine.inOut",
          },
          0,
        );
        break;
      case "jiggle": // Jelly Wobbler: slow, continuous jelly wobble
      default:
        tl.to(b.scale, { x: 1.05, y: 0.955, duration: 0.8, ease: "sine.inOut" })
          .to(b.scale, {
            x: 0.965,
            y: 1.045,
            duration: 0.8,
            ease: "sine.inOut",
          })
          .to(b, { rotation: 0.03, duration: 0.6, ease: "sine.inOut" }, "<")
          .to(b.scale, { x: 1.03, y: 0.975, duration: 0.7, ease: "sine.inOut" })
          .to(b, { rotation: -0.03, duration: 0.7, ease: "sine.inOut" }, "<")
          .to(b.scale, { x: 1, y: 1, duration: 0.7, ease: "sine.inOut" })
          .to(b, { rotation: 0, duration: 0.7, ease: "sine.inOut" }, "<");
    }
    // One central dial for every enemy's idle pace (data/config.json, 1 = as written, lower = slower).
    tl.timeScale(IDLE_SPEED);
    this.idle = tl;
  }

  override destroy(options?: Parameters<Container["destroy"]>[0]): void {
    this.idle?.kill();
    gsap.killTweensOf([
      this,
      this.scale,
      this.body,
      this.body.scale,
      this.sprite,
      this.shadow.scale,
      this.flashAmt,
    ]);
    super.destroy(options);
  }

  /** Recoil from a hit. */
  hurt(strength = 1): void {
    this.flash();
    const ox = this.x;
    gsap.killTweensOf(this, "x,rotation");
    switch (this.look.hurt) {
      case "heavy": // metal, wood, glass: barely budges, sharp rattle
        gsap.fromTo(
          this,
          { x: ox + 7 * strength },
          { x: ox, duration: 0.35, ease: "elastic.out(2, 0.2)" },
        );
        gsap.fromTo(
          this.scale,
          { x: 1.025, y: 0.975 },
          { x: 1, y: 1, duration: 0.3, ease: "elastic.out(1, 0.3)" },
        );
        break;
      case "ghost": // the blow passes half through: blink and drift back
        gsap.fromTo(
          this,
          { x: ox + 26 * strength, rotation: 0.05 * strength },
          { x: ox, rotation: 0, duration: 0.6, ease: "power3.out" },
        );
        gsap.fromTo(
          this.sprite,
          { alpha: 0.35 },
          { alpha: 1, duration: 0.6, ease: "power2.out" },
        );
        gsap.fromTo(
          this.scale,
          { x: 0.9, y: 1.1 },
          { x: 1, y: 1, duration: 0.5, ease: "elastic.out(1, 0.4)" },
        );
        break;
      case "beast": // rears back, head up
        gsap.fromTo(
          this,
          { x: ox + 14 * strength, rotation: 0.09 * strength },
          { x: ox, rotation: 0, duration: 0.5, ease: "elastic.out(1, 0.45)" },
        );
        gsap.fromTo(
          this.scale,
          { x: 0.96, y: 1.04 },
          { x: 1, y: 1, duration: 0.4, ease: "power2.out" },
        );
        break;
      case "squish": // soft food: squashes like dough
      default:
        gsap.fromTo(
          this,
          { x: ox + 18 * strength, rotation: 0.06 * strength },
          { x: ox, rotation: 0, duration: 0.45, ease: "elastic.out(1.2, 0.4)" },
        );
        gsap.fromTo(
          this.scale,
          { x: 1.1, y: 0.88 },
          { x: 1, y: 1, duration: 0.45, ease: "elastic.out(1, 0.35)" },
        );
    }
  }

  /** Attack wind-up and lunge toward the player. Resolves at impact. */
  lunge(): Promise<void> {
    return new Promise((resolve) => {
      const oy = this.y;
      const ox = this.x;
      const tl = gsap.timeline();
      const b = this.body;
      switch (this.look.attack) {
        case "jiggle": // gathers itself into a puddle, then springs
          tl.to(b.scale, {
            x: 1.25,
            y: 0.75,
            duration: 0.25,
            ease: "power2.out",
          })
            .to(b.scale, {
              x: 0.85,
              y: 1.25,
              duration: 0.12,
              ease: "power3.in",
            })
            .to(this, { y: oy + 70, duration: 0.12, ease: "power3.in" }, "<")
            .to(
              this.scale,
              { x: 1.22, y: 1.22, duration: 0.12, ease: "power3.in" },
              "<",
            );
          break;
        case "pucker": // spins up a slap
          tl.to(b, { rotation: -0.25, duration: 0.25, ease: "power2.out" })
            .to(b, { rotation: 0.35, duration: 0.1, ease: "power3.in" })
            .to(this, { y: oy + 60, duration: 0.1, ease: "power3.in" }, "<")
            .to(
              this.scale,
              { x: 1.18, y: 1.18, duration: 0.1, ease: "power3.in" },
              "<",
            );
          break;
        case "charge": // lowers its head, then rushes at you
          tl.to(this, { x: ox + 20, duration: 0.25, ease: "power2.out" })
            .to(b, { rotation: -0.1, duration: 0.25, ease: "power2.out" }, "<")
            .to(this, {
              x: ox - 30,
              y: oy + 70,
              duration: 0.14,
              ease: "power3.in",
            })
            .to(
              this.scale,
              { x: 1.28, y: 1.28, duration: 0.14, ease: "power3.in" },
              "<",
            );
          break;
        case "slam": // rears up tall, then crashes down
          tl.to(b.scale, {
            x: 0.94,
            y: 1.08,
            duration: 0.3,
            ease: "power2.out",
          })
            .to(this, { y: oy - 24, duration: 0.3, ease: "power2.out" }, "<")
            .to(b, { rotation: 0.06, duration: 0.3 }, "<")
            .to(this, { y: oy + 50, duration: 0.13, ease: "power4.in" })
            .to(b, { rotation: -0.08, duration: 0.13, ease: "power4.in" }, "<")
            .to(b.scale, { x: 1.1, y: 0.92, duration: 0.13 }, "<")
            .to(
              this.scale,
              { x: 1.14, y: 1.14, duration: 0.13, ease: "power3.in" },
              "<",
            );
          break;
        case "swoop": // floats up and back, then dives through you
          tl.to(this, {
            y: oy - 34,
            x: ox + 16,
            duration: 0.3,
            ease: "sine.out",
          })
            .to(b.scale, { x: 0.92, y: 1.1, duration: 0.3 }, "<")
            .to(this, {
              y: oy + 90,
              x: ox - 10,
              duration: 0.15,
              ease: "power3.in",
            })
            .to(
              this.scale,
              { x: 1.3, y: 1.3, duration: 0.15, ease: "power3.in" },
              "<",
            )
            .to(b.scale, { x: 1, y: 1, duration: 0.15 }, "<");
          break;
        case "pounce": // crouches low, leaps
          tl.to(b.scale, {
            x: 1.08,
            y: 0.86,
            duration: 0.28,
            ease: "power2.out",
          })
            .to(this, { y: oy + 6, duration: 0.28 }, "<")
            .to(this, { y: oy - 40, duration: 0.1, ease: "power2.out" })
            .to(b.scale, { x: 0.95, y: 1.08, duration: 0.1 }, "<")
            .to(this, { y: oy + 85, duration: 0.12, ease: "power3.in" })
            .to(
              this.scale,
              { x: 1.3, y: 1.3, duration: 0.12, ease: "power3.in" },
              "<",
            );
          break;
        case "cast": // gathers power with a glow, then thrusts the staff
          tl.to(this, { y: oy - 20, duration: 0.35, ease: "sine.out" })
            .call(() => this.flash())
            .to(b, { rotation: 0.05, duration: 0.3 }, "<")
            .to(b, { rotation: -0.1, duration: 0.1, ease: "power3.in" })
            .to(this, { y: oy + 40, duration: 0.1, ease: "power3.in" }, "<")
            .to(
              this.scale,
              { x: 1.12, y: 1.12, duration: 0.1, ease: "power3.in" },
              "<",
            );
          break;
        case "dash": // dithers, then darts in with a swing
          tl.to(this, { x: ox + 10, duration: 0.08, yoyo: true, repeat: 3 })
            .to(this, {
              x: ox - 20,
              y: oy + 75,
              duration: 0.12,
              ease: "power3.in",
            })
            .to(b, { rotation: -0.14, duration: 0.12 }, "<")
            .to(
              this.scale,
              { x: 1.25, y: 1.25, duration: 0.12, ease: "power3.in" },
              "<",
            );
          break;
        case "hop":
        default:
          tl.to(this, { y: oy - 30, duration: 0.22, ease: "power2.out" })
            .to(b.scale, { x: 0.9, y: 1.1, duration: 0.22 }, "<")
            .to(this, { y: oy + 80, duration: 0.12, ease: "power3.in" })
            .to(
              this.scale,
              { x: 1.25, y: 1.25, duration: 0.12, ease: "power3.in" },
              "<",
            );
      }
      tl.call(() => resolve())
        .to(
          this,
          { x: ox, y: oy, duration: 0.45, ease: "power2.out" },
          "+=0.06",
        )
        .to(this.scale, { x: 1, y: 1, duration: 0.45, ease: "power2.out" }, "<")
        .to(b, { rotation: 0, duration: 0.3 }, "<")
        .to(b.scale, { x: 1, y: 1, duration: 0.3 }, "<");
    });
  }

  /** Puff up / defensive pose (block, buffs, heals). */
  pulse(): void {
    gsap.fromTo(
      this.scale,
      { x: 1, y: 1 },
      {
        x: 1.1,
        y: 1.1,
        duration: 0.18,
        yoyo: true,
        repeat: 1,
        ease: "power2.out",
      },
    );
  }

  die(): Promise<void> {
    this.idle?.kill();
    return new Promise((resolve) => {
      const tl = gsap.timeline({ onComplete: () => resolve() });
      tl.call(() => this.flash()).to(this, {
        x: this.x + 10,
        duration: 0.05,
        repeat: 7,
        yoyo: true,
      });
      if (this.look.hurt === "ghost" || this.hover > 0) {
        // spirits and floaters dissolve upward
        tl.to(this.body, {
          y: this.body.y - 80,
          duration: 0.6,
          ease: "power2.in",
        })
          .to(
            this.body.scale,
            { x: 0.6, y: 1.4, duration: 0.6, ease: "power2.in" },
            "<",
          )
          .to(this, { alpha: 0, duration: 0.5 }, "-=0.45");
      } else {
        tl.to(this.body.scale, {
          x: 1.3,
          y: 0.1,
          duration: 0.35,
          ease: "power3.in",
        }).to(this, { alpha: 0, duration: 0.3 }, "-=0.15");
      }
    });
  }
}
