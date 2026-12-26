// Every sound effect in the game, made from scratch with WebAudio oscillators
// and filtered noise (no sample files, nothing to license, nothing to download).
//
// Style: soft bells, plucks and whooshes, a little cartoony. Each recipe adds
// a few short-lived nodes to `out` starting at time `t`; `k` is a small random
// pitch factor so repeated sounds (hits, taps) never feel like a stuck loop.

export interface Voice {
  ctx: BaseAudioContext;
  out: AudioNode;
  t: number;
  /** pitch multiplier, about 0.96 to 1.04 */
  k: number;
  /** 0..1 strength or progress, used by a few recipes (hit size, gathering) */
  p: number;
}

const noiseBufs = new WeakMap<BaseAudioContext, AudioBuffer>();
function noiseBuf(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseBufs.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBufs.set(ctx, b);
  }
  return b;
}

interface ToneOpts {
  f: number;
  /** glide to this frequency over the sound */
  f2?: number;
  type?: OscillatorType;
  at?: number;
  dur: number;
  vol: number;
  attack?: number;
  /** lowpass cutoff (softens square and saw waves) */
  lp?: number;
  /** vibrato: [rate Hz, depth Hz] */
  vib?: [number, number];
}

function envelope(ctx: BaseAudioContext, t0: number, attack: number, dur: number, vol: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  return g;
}

export function tone(v: Voice, o: ToneOpts): void {
  const { ctx } = v;
  const t0 = v.t + (o.at ?? 0);
  const osc = ctx.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.f * v.k, t0);
  if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2 * v.k, t0 + o.dur);
  if (o.vib) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = o.vib[0];
    depth.gain.value = o.vib[1];
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(t0);
    lfo.stop(t0 + o.dur + 0.05);
  }
  const g = envelope(ctx, t0, o.attack ?? 0.005, o.dur, o.vol);
  let node: AudioNode = osc.connect(g);
  if (o.lp) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = o.lp;
    node = node.connect(f);
  }
  node.connect(v.out);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.05);
}

interface NoiseOpts {
  at?: number;
  dur: number;
  vol: number;
  filter: BiquadFilterType;
  f: number;
  f2?: number;
  q?: number;
  attack?: number;
}

export function noise(v: Voice, o: NoiseOpts): void {
  const { ctx } = v;
  const t0 = v.t + (o.at ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf(ctx);
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = o.filter;
  f.Q.value = o.q ?? 1;
  f.frequency.setValueAtTime(o.f * v.k, t0);
  if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2 * v.k, t0 + o.dur);
  const g = envelope(ctx, t0, o.attack ?? 0.004, o.dur, o.vol);
  src.connect(f).connect(g).connect(v.out);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + o.dur + 0.05);
}

/** Bell: a sine plus two quiet inharmonic partials. */
export function bell(v: Voice, f: number, at: number, dur: number, vol: number): void {
  tone(v, { f, at, dur, vol });
  tone(v, { f: f * 2.76, at, dur: dur * 0.5, vol: vol * 0.3 });
  tone(v, { f: f * 5.4, at, dur: dur * 0.25, vol: vol * 0.12 });
}

function sparkles(v: Voice, at: number, n: number, span: number, vol: number): void {
  const notes = [1568, 1760, 2093, 2349, 2637, 3136];
  for (let i = 0; i < n; i++) bell(v, notes[Math.floor(Math.random() * notes.length)], at + (span * i) / n + Math.random() * 0.02, 0.18, vol);
}

// note names, so the little tunes read like music
const N = { G3: 196, C4: 262, E4: 330, F4: 349, Fs4: 370, G4: 392, A4: 440, B4: 494, C5: 523, D5: 587, E5: 659, G5: 784, A5: 880, B5: 988, C6: 1047, E6: 1319, G6: 1568, A6: 1760, C7: 2093, E7: 2637 };

export type Recipe = (v: Voice) => void;

export const SOUNDS: Record<string, { label: string; group: string; play: Recipe }> = {
  // ---------------------------------------------------------------- UI
  tap: {
    label: 'Button tap',
    group: 'Menus',
    play: (v) => {
      tone(v, { f: 620, f2: 980, dur: 0.07, vol: 0.16 });
      tone(v, { f: 1480, dur: 0.035, vol: 0.04, type: 'triangle' });
    },
  },
  deny: {
    label: 'Not enough mana',
    group: 'Menus',
    play: (v) => {
      tone(v, { f: 170, dur: 0.08, vol: 0.09, type: 'square', lp: 900 });
      tone(v, { f: 150, at: 0.1, dur: 0.12, vol: 0.09, type: 'square', lp: 800 });
    },
  },
  coin: {
    label: 'Coins / gold',
    group: 'Menus',
    play: (v) => {
      bell(v, N.B5, 0, 0.09, 0.1);
      bell(v, N.E6, 0.07, 0.4, 0.11);
      tone(v, { f: N.E6, at: 0.07, dur: 0.2, vol: 0.03, type: 'triangle' });
    },
  },
  relic: {
    label: 'Relic found',
    group: 'Menus',
    play: (v) => {
      noise(v, { dur: 0.5, vol: 0.05, filter: 'highpass', f: 5000, attack: 0.25 });
      tone(v, { f: N.A4, dur: 0.8, vol: 0.06, attack: 0.05 });
      bell(v, N.E6, 0.05, 0.6, 0.08);
      bell(v, N.A6, 0.14, 0.6, 0.07);
      bell(v, 2217, 0.23, 0.8, 0.07);
      sparkles(v, 0.3, 4, 0.4, 0.03);
    },
  },

  // ---------------------------------------------------------------- battle
  card: {
    label: 'Play a card',
    group: 'Battle',
    play: (v) => {
      noise(v, { dur: 0.22, vol: 0.3, filter: 'bandpass', f: 500, f2: 3200, q: 1.4, attack: 0.03 });
      bell(v, N.G6, 0.07, 0.3, 0.09);
      bell(v, N.C7, 0.11, 0.3, 0.06);
    },
  },
  draw: {
    label: 'Draw a card',
    group: 'Battle',
    play: (v) => noise(v, { dur: 0.06, vol: 0.05, filter: 'bandpass', f: 3500, f2: 2000, q: 0.8 }),
  },
  reshuffle: {
    label: 'Reshuffle',
    group: 'Battle',
    play: (v) => {
      for (let i = 0; i < 6; i++) noise(v, { at: i * 0.035, dur: 0.05, vol: 0.05, filter: 'bandpass', f: 2500 + i * 200, q: 1 });
    },
  },
  hit: {
    label: 'Hit the enemy',
    group: 'Battle',
    play: (v) => {
      const s = 0.7 + v.p * 0.5;
      tone(v, { f: 190, f2: 48, dur: 0.16 + v.p * 0.12, vol: 0.5 * s });
      noise(v, { dur: 0.12, vol: 0.28 * s, filter: 'lowpass', f: 3000, f2: 400 });
      tone(v, { f: 95, f2: 40, dur: 0.09, vol: 0.06, type: 'square', lp: 700 });
    },
  },
  hurt: {
    label: 'You take damage',
    group: 'Battle',
    play: (v) => {
      const s = 0.75 + v.p * 0.4;
      tone(v, { f: 150, f2: 42, dur: 0.28, vol: 0.55 * s });
      noise(v, { dur: 0.2, vol: 0.22 * s, filter: 'lowpass', f: 1400, f2: 300 });
      tone(v, { f: 240, f2: 120, dur: 0.18, vol: 0.08, type: 'sawtooth', lp: 900 });
    },
  },
  blocked: {
    label: 'Hit blocked',
    group: 'Battle',
    play: (v) => {
      bell(v, 1100, 0, 0.18, 0.08);
      noise(v, { dur: 0.06, vol: 0.12, filter: 'highpass', f: 4000 });
      tone(v, { f: 180, f2: 90, dur: 0.08, vol: 0.2 });
    },
  },
  block: {
    label: 'Gain Block / Ward',
    group: 'Battle',
    play: (v) => {
      tone(v, { f: 380, f2: 620, dur: 0.12, vol: 0.08, type: 'triangle' });
      bell(v, 1320, 0.04, 0.4, 0.09);
      bell(v, 1980, 0.08, 0.35, 0.05);
      noise(v, { at: 0.03, dur: 0.25, vol: 0.05, filter: 'highpass', f: 6000, attack: 0.08 });
    },
  },
  armor: {
    label: 'Gain Armor',
    group: 'Battle',
    play: (v) => {
      tone(v, { f: 210, dur: 0.12, vol: 0.09, type: 'square', lp: 1400 });
      noise(v, { dur: 0.09, vol: 0.12, filter: 'bandpass', f: 2200, q: 3 });
      bell(v, 880, 0.02, 0.45, 0.08);
      bell(v, 1175, 0.02, 0.4, 0.05);
    },
  },
  heal: {
    label: 'Heal',
    group: 'Battle',
    play: (v) => {
      tone(v, { f: 400, f2: 800, dur: 0.45, vol: 0.04, attack: 0.1 });
      [N.C5, N.E5, N.G5, N.C6].forEach((f, i) => bell(v, f, i * 0.07, 0.55, 0.08));
    },
  },
  intent: {
    label: 'Tap enemy / intent',
    group: 'Battle',
    play: (v) => {
      bell(v, N.C7, 0, 0.14, 0.06);
      bell(v, N.E7, 0.04, 0.12, 0.04);
    },
  },
  enemyAct: {
    label: 'Enemy uses a move',
    group: 'Battle',
    play: (v) => {
      noise(v, { dur: 0.28, vol: 0.16, filter: 'bandpass', f: 280, f2: 1000, q: 1.2, attack: 0.05 });
      tone(v, { f: 140, f2: 220, dur: 0.22, vol: 0.06, type: 'triangle' });
    },
  },
  turn: {
    label: 'Your turn',
    group: 'Battle',
    play: (v) => {
      tone(v, { f: N.E4, dur: 0.6, vol: 0.05, attack: 0.02 });
      bell(v, N.E5, 0, 0.5, 0.08);
      bell(v, N.B5, 0.1, 0.6, 0.08);
    },
  },
  enemyTurn: {
    label: 'Enemy turn',
    group: 'Battle',
    play: (v) => {
      tone(v, { f: 110, dur: 0.5, vol: 0.1, type: 'triangle', lp: 600 });
      bell(v, N.E4, 0, 0.45, 0.07);
      bell(v, 247, 0.12, 0.55, 0.08);
    },
  },
  endTurn: {
    label: 'End turn button',
    group: 'Battle',
    play: (v) => {
      noise(v, { dur: 0.2, vol: 0.15, filter: 'bandpass', f: 1400, f2: 400, q: 1.5 });
      tone(v, { f: 520, f2: 300, dur: 0.15, vol: 0.06, type: 'triangle' });
    },
  },
  boom: {
    label: 'Enemy lands / boss phase',
    group: 'Battle',
    play: (v) => {
      tone(v, { f: 95, f2: 34, dur: 0.6, vol: 0.5 });
      noise(v, { dur: 0.45, vol: 0.22, filter: 'lowpass', f: 700, f2: 90 });
    },
  },
  inkCut: {
    label: 'Fatality: the blade passes',
    group: 'Battle',
    play: (v) => {
      // a fast swish, then thin steel ringing on
      noise(v, { dur: 0.16, vol: 0.34, filter: 'bandpass', f: 1200, f2: 7000, q: 0.8, attack: 0.02 });
      for (const [f, vol] of [[2350, 0.05], [3520, 0.035], [5270, 0.02]]) tone(v, { f, f2: f * 0.985, at: 0.07, dur: 0.95, vol });
      tone(v, { f: 70, f2: 32, dur: 0.4, vol: 0.4 });
    },
  },
  inkSplit: {
    label: 'Fatality: it falls apart',
    group: 'Battle',
    play: (v) => {
      // a taiko-like thump with wet ink thrown over it
      tone(v, { f: 120, f2: 42, dur: 0.75, vol: 0.55 });
      noise(v, { dur: 0.09, vol: 0.3, filter: 'lowpass', f: 1400, f2: 300 });
      noise(v, { at: 0.03, dur: 0.4, vol: 0.2, filter: 'bandpass', f: 2200, f2: 350, q: 0.7, attack: 0.03 });
      for (let i = 0; i < 6; i++) {
        const f = 380 + Math.random() * 500;
        tone(v, { f, f2: f * 0.5, at: 0.14 + i * 0.06 + Math.random() * 0.03, dur: 0.06, vol: 0.05 });
      }
    },
  },
  // ---------------------------------------------------------------- portal
  thunder: {
    label: 'Lightning strikes the Portal',
    group: 'Portal',
    play: (v) => {
      // a sharp crack (bright noise and a falling buzz), then the low boom rolling after it
      noise(v, { dur: 0.18, vol: 0.32, filter: 'highpass', f: 2500 });
      tone(v, { f: 1800, f2: 120, dur: 0.22, vol: 0.08, type: 'sawtooth', lp: 4000 });
      noise(v, { at: 0.04, dur: 1.3, vol: 0.3, filter: 'lowpass', f: 900, f2: 60, attack: 0.02 });
      tone(v, { f: 70, f2: 30, at: 0.04, dur: 1.1, vol: 0.4 });
    },
  },
  quake: {
    label: 'Earthquake rumble',
    group: 'Portal',
    play: (v) => {
      // a long, shaking low rumble that fades away, with a few stone cracks in it
      noise(v, { dur: 1.8, vol: 0.34, filter: 'lowpass', f: 220, f2: 70, attack: 0.08 });
      tone(v, { f: 44, f2: 32, dur: 1.7, vol: 0.32, vib: [9, 5], attack: 0.06 });
      [0.15, 0.45, 0.8].forEach((at, i) => noise(v, { at, dur: 0.09, vol: 0.12 - i * 0.03, filter: 'bandpass', f: 1600, f2: 500, q: 3 }));
    },
  },
  // ---------------------------------------------------------------- potions
  uncork: {
    label: 'Potion uncorked',
    group: 'Potions',
    play: (v) => {
      // a cork pop: a quick falling blip and a puff of air
      tone(v, { f: 900, f2: 300, dur: 0.07, vol: 0.14, type: 'triangle' });
      noise(v, { dur: 0.08, vol: 0.08, filter: 'bandpass', f: 1800, q: 2 });
    },
  },
  drink: {
    label: 'Potion drunk',
    group: 'Potions',
    play: (v) => {
      // three gulps (low bubbly glides), then a little sparkle
      for (let i = 0; i < 3; i++) {
        tone(v, { f: 180, f2: 340, at: i * 0.13, dur: 0.1, vol: 0.12, type: 'sine' });
        noise(v, { at: i * 0.13, dur: 0.08, vol: 0.05, filter: 'bandpass', f: 500, f2: 900, q: 4 });
      }
      [N.E5, N.G5, N.C6].forEach((f, i) => bell(v, f, 0.42 + i * 0.05, 0.4, 0.05));
    },
  },
  throwPotion: {
    label: 'Potion thrown',
    group: 'Potions',
    play: (v) => noise(v, { dur: 0.25, vol: 0.12, filter: 'bandpass', f: 500, f2: 2200, q: 1.5, attack: 0.05 }),
  },
  shatter: {
    label: 'Potion shatters',
    group: 'Potions',
    play: (v) => {
      // glass: a burst of bright noise and a few high clinks, then the splash
      noise(v, { dur: 0.22, vol: 0.2, filter: 'highpass', f: 3500 });
      [3136, 3951, 2637, 4699].forEach((f, i) => bell(v, f * (0.95 + Math.random() * 0.1), 0.01 + i * 0.035, 0.22, 0.05));
      noise(v, { at: 0.05, dur: 0.35, vol: 0.12, filter: 'lowpass', f: 1400, f2: 300 });
    },
  },
  cleanse: {
    label: 'Statuses cleansed',
    group: 'Potions',
    play: (v) => {
      // a cool rising wash with soft chimes
      noise(v, { dur: 0.5, vol: 0.07, filter: 'bandpass', f: 600, f2: 4000, q: 1.2, attack: 0.15 });
      [N.G5, N.B5, N.E6, N.G6].forEach((f, i) => bell(v, f, 0.12 + i * 0.06, 0.5, 0.05));
    },
  },
  revive: {
    label: 'Phoenix revive',
    group: 'Potions',
    play: (v) => {
      tone(v, { f: 220, f2: 880, dur: 0.6, vol: 0.08, type: 'sawtooth', lp: 1800, attack: 0.2 });
      noise(v, { dur: 0.6, vol: 0.1, filter: 'bandpass', f: 400, f2: 3000, attack: 0.25 });
      [N.C5, N.E5, N.G5, N.C6, N.E6].forEach((f, i) => bell(v, f, 0.4 + i * 0.06, 0.8, 0.07));
    },
  },
  spirit: {
    label: 'Hearth Spirit acts',
    group: 'Battle',
    play: (v) => {
      noise(v, { dur: 0.3, vol: 0.08, filter: 'bandpass', f: 600, f2: 1600, q: 2 });
      bell(v, N.G5, 0.05, 0.4, 0.07);
      bell(v, N.D5 * 2, 0.12, 0.4, 0.05);
    },
  },
  evolvePulse: {
    label: 'Familiar changing shape',
    group: 'Menus',
    // p climbs with every swap, so the pitch does too
    play: (v) => {
      const f = N.C5 * 2 ** (v.p * 1.5);
      tone(v, { f, f2: f * 1.3, dur: 0.16, vol: 0.06, type: 'triangle' });
      bell(v, f * 2, 0, 0.18, 0.025);
    },
  },
  evolved: {
    label: 'Familiar evolved',
    group: 'Menus',
    play: (v) => {
      noise(v, { dur: 0.6, vol: 0.09, filter: 'bandpass', f: 3000, f2: 500 });
      [N.G4, N.C5, N.E5, N.G5].forEach((f, i) => tone(v, { f, at: 0.1 + i * 0.09, dur: 0.14, vol: 0.08, type: 'square', lp: 2600 }));
      tone(v, { f: N.C6, at: 0.5, dur: 1, vol: 0.08, type: 'square', lp: 2600, vib: [6, 6] });
      [N.C5, N.E5, N.G5, N.C6].forEach((f) => bell(v, f, 0.5, 1.2, 0.05));
      sparkles(v, 0.6, 6, 0.7, 0.03);
    },
  },
  victory: {
    label: 'Victory',
    group: 'Battle',
    play: (v) => {
      [N.C5, N.E5, N.G5].forEach((f, i) => {
        tone(v, { f, at: i * 0.12, dur: 0.16, vol: 0.09, type: 'square', lp: 2600 });
        bell(v, f, i * 0.12, 0.25, 0.05);
      });
      tone(v, { f: N.C6, at: 0.36, dur: 0.9, vol: 0.09, type: 'square', lp: 2600, vib: [6, 6] });
      [N.C5, N.E5, N.G5, N.C6].forEach((f) => bell(v, f, 0.36, 1.1, 0.05));
      sparkles(v, 0.4, 6, 0.6, 0.03);
    },
  },
  defeat: {
    label: 'Defeat',
    group: 'Battle',
    play: (v) => {
      [N.G4, N.Fs4, N.F4].forEach((f, i) => tone(v, { f, at: i * 0.24, dur: 0.26, vol: 0.12, type: 'triangle', lp: 1500 }));
      tone(v, { f: N.E4, f2: N.E4 * 0.94, at: 0.72, dur: 1.0, vol: 0.13, type: 'triangle', lp: 1200, vib: [5, 7] });
      tone(v, { f: 82, at: 0.72, dur: 1.0, vol: 0.12 });
    },
  },

  // ---------------------------------------------------------------- statuses
  st_burn: {
    label: 'Burn',
    group: 'Statuses',
    play: (v) => {
      noise(v, { dur: 0.38, vol: 0.34, filter: 'bandpass', f: 400, f2: 1800, q: 0.9, attack: 0.04 });
      for (let i = 0; i < 5; i++) noise(v, { at: 0.04 + Math.random() * 0.3, dur: 0.025, vol: 0.08, filter: 'highpass', f: 3000 });
      tone(v, { f: 110, f2: 190, dur: 0.3, vol: 0.05, type: 'sawtooth', lp: 500 });
    },
  },
  st_poison: {
    label: 'Poison',
    group: 'Statuses',
    play: (v) => {
      tone(v, { f: 220, f2: 120, dur: 0.32, vol: 0.08 });
      for (let i = 0; i < 4; i++) {
        const f = 300 + Math.random() * 300;
        tone(v, { f, f2: f * 1.7, at: 0.03 + i * 0.07, dur: 0.06, vol: 0.12 });
      }
    },
  },
  st_bleed: {
    label: 'Bleed',
    group: 'Statuses',
    play: (v) => {
      noise(v, { dur: 0.14, vol: 0.15, filter: 'bandpass', f: 1600, f2: 500, q: 2 });
      tone(v, { f: 620, f2: 150, dur: 0.22, vol: 0.1, type: 'sawtooth', lp: 1400 });
      tone(v, { f: 1300, f2: 600, at: 0.22, dur: 0.08, vol: 0.08 });
    },
  },
  st_stun: {
    label: 'Stun',
    group: 'Statuses',
    play: (v) => {
      tone(v, { f: 300, f2: 140, dur: 0.12, vol: 0.25 });
      tone(v, { f: 900, dur: 0.55, vol: 0.06, attack: 0.05, vib: [14, 70] });
      [N.A6, 2349, N.A6, 2349].forEach((f, i) => bell(v, f, 0.08 + i * 0.1, 0.12, 0.035));
    },
  },
  st_paralyze: {
    label: 'Paralyze',
    group: 'Statuses',
    play: (v) => {
      tone(v, { f: 55, dur: 0.38, vol: 0.06, type: 'sawtooth', lp: 2200 });
      tone(v, { f: 110, dur: 0.38, vol: 0.04, type: 'square', lp: 2600, vib: [30, 20] });
      for (let i = 0; i < 4; i++) noise(v, { at: i * 0.08, dur: 0.04, vol: 0.09, filter: 'highpass', f: 3500 });
    },
  },
  st_cursed: {
    label: 'Cursed',
    group: 'Statuses',
    play: (v) => {
      [110, 116.5, 155.6].forEach((f) => tone(v, { f, dur: 0.65, vol: 0.045, type: 'sawtooth', lp: 700, attack: 0.08 }));
      tone(v, { f: 220, f2: 105, dur: 0.55, vol: 0.09 });
      noise(v, { dur: 0.5, vol: 0.06, filter: 'lowpass', f: 400, attack: 0.2 });
    },
  },
  st_weak: {
    label: 'Weak',
    group: 'Statuses',
    play: (v) => {
      tone(v, { f: N.G4, dur: 0.18, vol: 0.12, type: 'triangle', lp: 1200 });
      tone(v, { f: N.E4, f2: 311, at: 0.18, dur: 0.34, vol: 0.12, type: 'triangle', lp: 1100, vib: [7, 8] });
    },
  },
  st_frail: {
    label: 'Frail',
    group: 'Statuses',
    play: (v) => {
      noise(v, { dur: 0.06, vol: 0.16, filter: 'highpass', f: 3000 });
      bell(v, 2637, 0.01, 0.14, 0.05);
      bell(v, 3136, 0.05, 0.12, 0.04);
      tone(v, { f: 800, f2: 380, dur: 0.12, vol: 0.06, type: 'triangle' });
    },
  },
  st_exposed: {
    label: 'Exposed',
    group: 'Statuses',
    play: (v) => {
      tone(v, { f: 1000, dur: 0.05, vol: 0.1 });
      tone(v, { f: 1500, at: 0.07, dur: 0.1, vol: 0.1 });
      noise(v, { dur: 0.1, vol: 0.06, filter: 'bandpass', f: 2000, q: 3 });
    },
  },
  st_web: {
    label: 'Web',
    group: 'Statuses',
    play: (v) => {
      noise(v, { dur: 0.12, vol: 0.2, filter: 'bandpass', f: 3000, f2: 700, q: 2 });
      tone(v, { f: 1200, f2: 280, dur: 0.13, vol: 0.09 });
    },
  },
  st_buff: {
    label: 'Buff (Power, Focus, ...)',
    group: 'Statuses',
    play: (v) => {
      tone(v, { f: 300, f2: 900, dur: 0.25, vol: 0.09, type: 'triangle' });
      bell(v, N.C6, 0.14, 0.35, 0.06);
      bell(v, N.E6, 0.2, 0.35, 0.05);
    },
  },
  st_debuff: {
    label: 'Other debuff',
    group: 'Statuses',
    play: (v) => {
      tone(v, { f: 700, f2: 240, dur: 0.3, vol: 0.09, type: 'triangle' });
      noise(v, { dur: 0.2, vol: 0.06, filter: 'lowpass', f: 900 });
    },
  },

  // ---------------------------------------------------------------- crafting
  gather: {
    label: 'Gathering tap',
    group: 'Crafting',
    play: (v) => {
      tone(v, { f: 480 + v.p * 700, dur: 0.08, vol: 0.12, type: 'triangle' });
      noise(v, { dur: 0.03, vol: 0.05, filter: 'bandpass', f: 2500, q: 2 });
    },
  },
  sparkle: {
    label: 'Gathering sparkle (+3)',
    group: 'Crafting',
    play: (v) => [N.G6, N.C7, N.E7].forEach((f, i) => bell(v, f, i * 0.035, 0.2, 0.06)),
  },
  gatherDone: {
    label: 'Gathering finished',
    group: 'Crafting',
    play: (v) => [N.G5, N.C6, N.E6, N.G6].forEach((f, i) => bell(v, f, i * 0.07, 0.4, 0.07)),
  },
  rune: {
    label: 'Rune crafted',
    group: 'Crafting',
    play: (v) => {
      noise(v, { dur: 0.45, vol: 0.05, filter: 'highpass', f: 6000, attack: 0.2 });
      tone(v, { f: N.G3 * 2, dur: 0.6, vol: 0.06, attack: 0.03 });
      [N.G5, 1175, N.G6].forEach((f, i) => bell(v, f, i * 0.08, 0.6, 0.08));
    },
  },
  spell: {
    label: 'Spell combined',
    group: 'Crafting',
    play: (v) => {
      tone(v, { f: 200, f2: 800, dur: 0.45, vol: 0.06, type: 'sawtooth', lp: 2000, attack: 0.3 });
      noise(v, { dur: 0.45, vol: 0.05, filter: 'bandpass', f: 800, f2: 5000, attack: 0.35 });
      [N.C5, N.E5, N.G5, N.C6].forEach((f) => bell(v, f, 0.42, 1.2, 0.07));
      sparkles(v, 0.45, 7, 0.5, 0.03);
    },
  },
};

/** The sound for a status landing on someone. */
export function statusSound(id: string, kind: string | undefined): string {
  if (SOUNDS[`st_${id}`]) return `st_${id}`;
  return kind === 'debuff' ? 'st_debuff' : 'st_buff';
}
