// Music and sound effects.
//
// - Music: one looping mp3 per part of the game (public/music/), streamed, and
//   crossfaded when the part changes. Nothing loads while music is muted.
// - Sound effects: synthesized on the fly (see synth.ts).
// - Phones only allow sound after a tap, so the audio starts on the first tap;
//   until then playMusic() just remembers what should be playing.
// - Volumes and mutes are saved in localStorage.

import { SOUNDS } from './synth';

export type Track = 'menu' | 'year1' | 'year2' | 'year3' | 'boss';

export interface AudioSettings {
  music: number;
  sfx: number;
  musicOn: boolean;
  sfxOn: boolean;
}

const KEY = 'peak-magic-audio';
const DEFAULTS: AudioSettings = { music: 0.6, sfx: 0.8, musicOn: true, sfxOn: true };
const FADE = 1.4;

let settings: AudioSettings = load();

function load(): AudioSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULTS, ...(JSON.parse(raw) as Partial<AudioSettings>) };
  } catch {
    /* private mode or bad data: defaults */
  }
  return { ...DEFAULTS };
}

export function audioSettings(): AudioSettings {
  return { ...settings };
}

export function setAudio(patch: Partial<AudioSettings>): void {
  settings = { ...settings, ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* not saved, still applied */
  }
  applyVolumes();
  if (musicLevel() > 0) startWanted();
  else stopMusic();
}

// perceived loudness is closer to the square of the gain
const musicLevel = (): number => (settings.musicOn ? settings.music * settings.music : 0);
const sfxLevel = (): number => (settings.sfxOn ? settings.sfx * settings.sfx : 0);

let ctx: AudioContext | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;

function applyVolumes(): void {
  if (!ctx || !musicBus || !sfxBus) return;
  const now = ctx.currentTime;
  musicBus.gain.setTargetAtTime(musicLevel() * 0.55, now, 0.05);
  sfxBus.gain.setTargetAtTime(sfxLevel(), now, 0.05);
}

function makeContext(): void {
  if (ctx) return;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  // a gentle limiter so stacked effects never clip
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.ratio.value = 6;
  comp.connect(ctx.destination);
  musicBus = ctx.createGain();
  sfxBus = ctx.createGain();
  musicBus.gain.value = 0;
  sfxBus.gain.value = 0;
  musicBus.connect(comp);
  sfxBus.connect(comp);
  applyVolumes();
}

/** Called on every tap: makes, wakes or retries audio (browsers allow it only here). */
function unlock(): void {
  makeContext();
  if (!ctx) return;
  if (ctx.state !== 'running' && !document.hidden) void ctx.resume().catch(() => {});
  if (cur && cur.el.paused && !document.hidden) void cur.el.play().catch(() => {});
  startWanted();
}

let hooked = false;
/** Listens for the first taps (call once at start-up). */
export function initAudio(): void {
  if (hooked) return;
  hooked = true;
  for (const ev of ['pointerdown', 'touchend', 'click', 'keydown'])
    window.addEventListener(ev, unlock, { capture: true, passive: true });
  // no music in a background tab or with the phone locked
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) {
      cur?.el.pause();
      void ctx.suspend().catch(() => {});
    } else {
      void ctx.resume().catch(() => {});
      if (cur && musicLevel() > 0) void cur.el.play().catch(() => {});
    }
  });
}

// ---------------------------------------------------------------- music

interface Playing {
  name: Track;
  el: HTMLAudioElement;
  gain: GainNode;
}

let wanted: Track | null = null;
let cur: Playing | null = null;

/** Sets the music for the screen now showing; crossfades if it differs. */
export function playMusic(name: Track): void {
  wanted = name;
  startWanted();
}

/** The music for a year of the run (the final Graduation year is the headmaster's). */
export function yearTrack(act: number): Track {
  return act >= 4 ? 'boss' : act === 3 ? 'year3' : act === 2 ? 'year2' : 'year1';
}

function startWanted(): void {
  if (!ctx || !musicBus || !wanted || musicLevel() <= 0) return;
  if (cur?.name === wanted) return;
  const el = new Audio(`./music/${wanted}.mp3`);
  el.loop = true;
  el.preload = 'auto';
  let src: MediaElementAudioSourceNode;
  try {
    src = ctx.createMediaElementSource(el);
  } catch {
    return;
  }
  const gain = ctx.createGain();
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(1, now + FADE);
  src.connect(gain).connect(musicBus);
  fadeOut(cur);
  cur = { name: wanted, el, gain };
  if (!document.hidden) void el.play().catch(() => {});
}

function fadeOut(p: Playing | null): void {
  if (!p || !ctx) return;
  const now = ctx.currentTime;
  p.gain.gain.cancelScheduledValues(now);
  p.gain.gain.setValueAtTime(Math.max(0.0001, p.gain.gain.value), now);
  p.gain.gain.exponentialRampToValueAtTime(0.0001, now + FADE);
  window.setTimeout(() => {
    p.el.pause();
    p.el.removeAttribute('src');
    p.el.load();
    p.gain.disconnect();
  }, FADE * 1000 + 100);
}

function stopMusic(): void {
  fadeOut(cur);
  cur = null;
}

// ---------------------------------------------------------------- sound effects

const lastPlayed = new Map<string, number>();

/**
 * Plays a sound effect by name (see SOUNDS in synth.ts).
 * `p` is a 0..1 strength or progress; `vol` scales it down for quieter repeats.
 */
export function sfx(name: string, p = 0.5, vol = 1): void {
  if (!ctx || !sfxBus || sfxLevel() <= 0 || ctx.state !== 'running') return;
  const s = SOUNDS[name];
  if (!s) return;
  // the same sound twice within 40 ms would only be louder, not clearer
  const now = performance.now();
  if (now - (lastPlayed.get(name) ?? -1e9) < 40) return;
  lastPlayed.set(name, now);
  let out: AudioNode = sfxBus;
  if (vol !== 1) {
    const g = ctx.createGain();
    g.gain.value = vol;
    g.connect(sfxBus);
    out = g;
  }
  s.play({ ctx, out, t: ctx.currentTime + 0.005, k: 0.96 + Math.random() * 0.08, p: Math.max(0, Math.min(1, p)) });
}

// for test scripts: what the audio is doing right now
(window as unknown as { __audio: () => object }).__audio = () => ({ state: ctx?.state ?? 'none', track: cur?.name ?? null, playing: !!cur && !cur.el.paused, time: cur?.el.currentTime ?? 0 });
