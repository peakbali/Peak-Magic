import gsap from 'gsap';

interface Vec {
  x: number;
  y: number;
}

/** What an idle loop moves: the art's pose layer (its hover height is y = -hover). */
export interface IdlePose extends Vec {
  rotation: number;
  alpha: number;
  scale: Vec;
}

const ease = 'sine.inOut';

/**
 * Starts an enemy's idle loop on `b` and its shadow scale `sh`. Returns the loops to kill.
 *
 * Every loop plays forward and then rewinds (yoyo), so it can never jump back to its
 * first frame (Khen 2026-12-22). Sways start at one end of the swing and stop at the
 * other: the rewind is the swing back. Khen 2026-12-15: every idle is slow and smooth,
 * so only sine easing, no move shorter than ~0.25s, no snaps.
 *
 * Nothing else may tween `b`: attacks and hits move the layers around it.
 */
export function startEnemyIdle(anim: string, b: IdlePose, sh: Vec, hover: number, speed = 1): gsap.core.Timeline[] {
  const loops: gsap.core.Timeline[] = [];
  const loop = (): gsap.core.Timeline => {
    const tl = gsap.timeline({ repeat: -1, yoyo: true });
    loops.push(tl);
    return tl;
  };
  const size = (x: number, y: number): void => {
    b.scale.x = x;
    b.scale.y = y;
  };
  size(1, 1);
  sh.x = sh.y = 1;
  b.x = b.rotation = 0;
  b.y = -hover;
  b.alpha = 1;

  // floaters: rise on a loop of their own while the shadow shrinks
  const bob = (up: number, duration: number): void => {
    loop().to(b, { y: -hover - up, duration, ease }).to(sh, { x: 0.85, y: 0.85, duration, ease }, '<');
  };
  const tl = loop();

  switch (anim) {
    case 'hop': // Grumpy Muffin: a slow, springy hop with a soft squash on landing
      tl.to(b.scale, { x: 1.05, y: 0.94, duration: 0.5, ease })
        .to(b.scale, { x: 0.97, y: 1.04, duration: 0.6, ease: 'sine.out' })
        .to(b, { y: -18, duration: 0.6, ease: 'sine.out' }, '<')
        .to(sh, { x: 0.82, y: 0.82, duration: 0.6, ease: 'sine.out' }, '<')
        .to(b, { y: 0, duration: 0.55, ease: 'sine.in' })
        .to(sh, { x: 1, y: 1, duration: 0.55, ease: 'sine.in' }, '<')
        .to(b.scale, { x: 1.05, y: 0.95, duration: 0.3, ease: 'sine.out' })
        .to(b.scale, { x: 1, y: 1, duration: 0.6, ease })
        .to(b, { rotation: 0.035, duration: 0.9, ease });
      break;
    case 'pucker': // Sour Lemon Tart: sways, slowly squeezing up in a sour pucker on the way
      b.rotation = 0.05;
      tl.to(b, { rotation: -0.05, duration: 1.8, ease })
        .to(b.scale, { x: 0.92, y: 1.06, duration: 0.8, ease }, 0.8)
        .to(b.scale, { x: 1, y: 1, duration: 0.9, ease });
      break;
    case 'waddle': // Runaway Roast: a slow rocking waddle from foot to foot
      b.rotation = -0.045;
      b.x = -4;
      size(1.025, 0.975);
      tl.to(b.scale, { x: 1, y: 1, duration: 0.35, ease })
        .to(b, { rotation: 0.045, x: 4, duration: 0.8, ease }, '-=0.1')
        .to(b, { y: -6, duration: 0.4, yoyo: true, repeat: 1, ease }, '<')
        .to(b.scale, { x: 1.025, y: 0.975, duration: 0.35, ease }, '-=0.1');
      break;
    case 'clank_stir': // Head Chef Golem: heavy breathing, then a slow stirring twist
      tl.to(b.scale, { x: 1.02, y: 1.03, duration: 1.4, ease })
        .to(b.scale, { x: 1, y: 1, duration: 1.4, ease })
        .to(b, { rotation: -0.035, duration: 0.9, ease })
        .to(b, { rotation: 0.035, duration: 1.2, ease })
        .to(b, { y: 2, duration: 0.35, ease });
      break;
    case 'tier_wobble': // Cake of Many Tiers: top-heavy lean that almost tips over
      b.rotation = 0.04;
      tl.to(b, { rotation: -0.06, duration: 2.2, ease }).to(b.scale, { x: 1.025, y: 0.975, duration: 0.8, yoyo: true, repeat: 1, ease }, 0.3);
      break;
    case 'nervous_hop': // Bobby: soft fidgety bounces and anxious glances
      tl.to(b, { y: -7, duration: 0.4, yoyo: true, repeat: 3, ease })
        .to(b.scale, { x: 0.98, y: 1.02, duration: 0.4, yoyo: true, repeat: 3, ease }, '<')
        .to(b, { rotation: -0.04, duration: 0.6, ease })
        .to({}, { duration: 0.6 })
        .to(b, { rotation: 0.035, duration: 0.7, ease })
        .to({}, { duration: 0.3 });
      break;
    case 'float_weep': // Weeping Book Ghost: slow float with gentle sobbing shudders
      bob(14, 1.8);
      b.rotation = 0.01;
      tl.to(b, { rotation: -0.03, duration: 1.8, ease }).to(b.scale, { x: 1.015, y: 0.98, duration: 0.35, yoyo: true, repeat: 1, ease }, 1.4);
      break;
    case 'bob_spill': // Floating Inkpot: bobs and slowly tips forward as if about to spill
      bob(14, 1.6);
      tl.to({}, { duration: 0.6 }).to(b, { rotation: -0.12, duration: 1.2, ease });
      break;
    case 'flicker': // Prankster Poltergeist: floats, fades out, drifts aside and fades back
      bob(12, 1.3);
      tl.to({}, { duration: 0.7 })
        .to(b, { alpha: 0.2, duration: 0.8, ease })
        .to(b, { x: 18, duration: 0.6, ease })
        .to(b, { alpha: 1, duration: 0.8, ease })
        .to(b, { rotation: 0.05, duration: 0.7, ease });
      break;
    case 'phase_fade': // Grey Lady: drifts and fades half out of the world
      bob(10, 2.0);
      b.rotation = -0.01;
      tl.to(b, { rotation: 0.02, duration: 2.2, ease }).to(b, { alpha: 0.6, duration: 1.7, ease }, 0.4);
      break;
    case 'clank': // Animated Armor: heavy, slow shifting of weight, foot to foot
      b.rotation = -0.03;
      b.y = 2;
      tl.to(b, { y: 0, duration: 0.4, ease }).to(b, { rotation: 0.03, duration: 1.2, ease }).to(b, { y: 2, duration: 0.4, ease });
      break;
    case 'gallop': // Holding Head Rick: ghost horse rocking in a slow gallop
      b.rotation = 0.03;
      tl.to(b, { rotation: -0.04, y: -hover - 10, duration: 0.95, ease }).to(sh, { x: 0.88, y: 0.88, duration: 0.95, ease }, '<');
      break;
    case 'stomp': // Thornback Boar: breathes, lowers its head and slowly scrapes a hoof
      tl.to(b.scale, { x: 1.015, y: 1.025, duration: 0.9, yoyo: true, repeat: 1, ease })
        .to(b, { rotation: -0.04, duration: 0.8, ease })
        .to(b, { x: -4, duration: 0.35, yoyo: true, repeat: 1, ease })
        .to(b.scale, { x: 1.03, y: 0.98, duration: 0.35, ease });
      break;
    case 'swarm': // Whisper Moth Swarm: the cloud slowly churns and breathes
      bob(10, 1.5);
      size(1.04, 0.975);
      b.rotation = -0.01;
      tl.to(b.scale, { x: 0.975, y: 1.03, duration: 0.9, ease })
        .to(b.scale, { x: 1.02, y: 0.985, duration: 0.9, ease })
        .to(b, { rotation: 0.02, duration: 1.8, ease }, 0);
      break;
    case 'creak': // Mossy Grumblestump: slow grumpy creak from side to side
      b.rotation = 0.035;
      tl.to(b, { rotation: -0.03, duration: 2.0, ease }).to(b.scale, { x: 1.025, y: 0.975, duration: 0.7, yoyo: true, repeat: 1, ease }, 0.3);
      break;
    case 'prowl': // Moonhowl Wolf: low, slow stalking breaths, edging forward
      b.x = 3;
      size(1, 1.02);
      tl.to(b, { x: -6, duration: 1.5, ease }).to(b.scale, { x: 1.02, y: 0.975, duration: 1.5, ease }, '<');
      break;
    case 'skitter': // Thornqueen Spider: perfectly still, then a few careful steps
      tl.to({}, { duration: 0.7 })
        .to(b, { x: -6, duration: 0.35, ease })
        .to(b.scale, { x: 1.015, y: 0.985, duration: 0.36, yoyo: true, repeat: 3, ease }, '<')
        .to(b, { x: 4, duration: 0.4, ease }, 1.05)
        .to(b, { x: -2, duration: 0.35, ease })
        .to(b, { x: 0, duration: 0.35, ease })
        .to(b, { rotation: -0.025, duration: 0.8, ease });
      break;
    case 'crawl': // Acro: huge slow rise and settle, front legs testing the air
      size(1.02, 0.975);
      tl.to(b.scale, { x: 0.98, y: 1.045, duration: 1.5, ease })
        .to(b, { rotation: -0.03, duration: 1.5, ease }, '<')
        .to(b, { x: 2, duration: 0.35, ease });
      break;
    case 'levitate': // Cleverdore: serene levitation, robes drifting
      bob(12, 2.2);
      b.rotation = -0.01;
      tl.to(b, { rotation: 0.02, duration: 2.6, ease });
      break;
    case 'jiggle': // Jelly Wobbler: slow, continuous jelly wobble
    default:
      size(1.05, 0.955);
      b.rotation = -0.03;
      tl.to(b.scale, { x: 0.965, y: 1.045, duration: 0.8, ease })
        .to(b, { rotation: 0.03, duration: 0.8, ease }, '<')
        .to(b.scale, { x: 1.03, y: 0.975, duration: 0.75, ease })
        .to(b, { rotation: -0.02, duration: 0.75, ease }, '<')
        .to(b.scale, { x: 0.98, y: 1.03, duration: 0.75, ease })
        .to(b, { rotation: 0.02, duration: 0.75, ease }, '<');
  }
  for (const l of loops) l.timeScale(speed);
  return loops;
}
