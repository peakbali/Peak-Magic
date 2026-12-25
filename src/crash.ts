// Keeps the game on screen when something goes wrong, instead of a black or
// frozen screen, and keeps a small log testers can copy from Settings.
//
// - Every uncaught error and promise rejection is written to a log in
//   localStorage (last 40 entries), with the build and the open screen.
// - A crash inside one frame (Pixi's ticker or a GSAP tween) is caught, so the
//   next frame still draws. Pixi's ticker stops for good on an uncaught error,
//   which froze the picture while taps still worked.
// - A GSAP tween whose target was destroyed is killed instead of throwing on
//   every frame (that stopped every later tween, such as the fade back in).
// - Lost graphics (the phone takes back the GPU memory, often after the app
//   sat in the background): if the browser does not hand it back within a few
//   seconds, the page reloads. The run is saved after every step.
// - A start that fails (usually a dropped download) reloads the page once by
//   itself before showing the error screen.

import { WebGLRenderer, type Application, type Ticker } from 'pixi.js';
import gsap from 'gsap';

declare const __BUILD__: string;

const KEY = 'peakMagic.errors';
const MAX = 40;

export interface LogEntry {
  at: number;
  build: string;
  screen: string;
  msg: string;
}

let screenName = 'start';
/** Names the open screen in later log entries. */
export function noteScreen(name: string): void {
  screenName = name;
}

function build(): string {
  return typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';
}

export function readLog(): LogEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function clearLog(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}

let lastMsg = '';
let lastAt = 0;
/** Adds a line to the log (the same message twice within 5 s is written once). */
export function logError(what: string, err?: unknown): void {
  const detail = err instanceof Error ? `${err.message}${err.stack ? `\n${err.stack.split('\n').slice(1, 4).join('\n')}` : ''}` : err === undefined ? '' : String(err);
  const msg = `${what}${detail ? `: ${detail}` : ''}`.slice(0, 600);
  console.error(what, err);
  const now = Date.now();
  // the same failure on every frame is written once (compared without the stack)
  const key = `${what}|${err instanceof Error ? err.message : String(err)}`;
  if (key === lastMsg && now - lastAt < 5000) return;
  lastMsg = key;
  lastAt = now;
  try {
    const log = readLog();
    log.push({ at: now, build: build(), screen: screenName, msg });
    localStorage.setItem(KEY, JSON.stringify(log.slice(-MAX)));
  } catch {
    /* storage full or blocked: the console still has it */
  }
}

/** The log as plain text, for the Settings "copy" button. */
export function logText(): string {
  const log = readLog();
  if (!log.length) return 'No problems logged.';
  return log.map((e) => `[${new Date(e.at).toISOString()}] build ${e.build}, ${e.screen}: ${e.msg}`).join('\n\n');
}

/** Window-level errors and rejected promises go to the log. */
export function installErrorLog(): void {
  window.addEventListener('error', (e) => logError('error', e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => logError('unhandled rejection', e.reason));
}

/**
 * A ticker that keeps running after a listener throws. `onError` is told how
 * many frames in a row have failed, so the caller can rebuild the screen.
 */
export function guardTicker(ticker: Ticker, onError?: (inARow: number) => void): void {
  const update = ticker.update.bind(ticker);
  let failed = 0;
  ticker.update = (time?: number): void => {
    try {
      update(time);
      failed = 0;
    } catch (err) {
      failed++;
      logError('frame failed', err);
      onError?.(failed);
    }
  };
}

/** True for a Pixi object (or one of its points) that has been destroyed. */
function dead(t: unknown): boolean {
  const o = t as { destroyed?: boolean; _observer?: { destroyed?: boolean } } | null;
  return !!o && (o.destroyed === true || o._observer?.destroyed === true);
}

/** GSAP keeps animating when one tween throws: tweens on destroyed objects are killed. */
export function guardGsap(): void {
  const root = gsap.updateRoot;
  gsap.ticker.remove(root);
  let failed = 0;
  gsap.ticker.add((time: number) => {
    try {
      root(time);
      failed = 0;
    } catch (err) {
      failed++;
      logError('animation failed', err);
      let killed = 0;
      for (const tw of gsap.globalTimeline.getChildren(true, true, false)) {
        if (tw.targets().some(dead)) {
          tw.kill();
          killed++;
        }
      }
      // nothing to blame and still failing: stop every animation rather than freeze
      if (!killed && failed > 10) {
        gsap.globalTimeline.clear();
        failed = 0;
      }
    }
  });
}

/**
 * Lost graphics. Pixi rebuilds everything when the browser gives the GPU back
 * (webglcontextrestored). Phones do not always give it back: then the page
 * reloads once it is on screen again, after `beforeReload` saves.
 */
export function guardContext(app: Application, beforeReload: () => void, onRestored: () => void): void {
  const canvas = app.canvas;
  let lost = false;
  let timer = 0;
  const reload = (): void => {
    if (!lost) return;
    try {
      beforeReload();
    } catch (err) {
      logError('save before reload failed', err);
    }
    location.reload();
  };
  const arm = (): void => {
    clearTimeout(timer);
    // only count while the game is on screen: a phone may wait until then
    if (lost && !document.hidden) timer = window.setTimeout(reload, 4000);
  };
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    logError('graphics lost (webglcontextlost)');
    arm();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    clearTimeout(timer);
    logError('graphics restored');
    onRestored();
  });
  document.addEventListener('visibilitychange', arm);
  // back/forward cache: a page shown again may have lost its graphics meanwhile
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && app.renderer instanceof WebGLRenderer && app.renderer.gl.isContextLost()) {
      lost = true;
      arm();
    }
  });
}

/** A short message at the bottom of the screen (plain HTML, so it shows even without graphics). */
export function toast(text: string): void {
  const d = document.createElement('div');
  d.textContent = text;
  d.style.cssText =
    'position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom));transform:translateX(-50%);max-width:80vw;' +
    'background:rgba(20,14,8,.92);color:#f0d9a0;border:1px solid #8a6a2a;border-radius:10px;padding:10px 16px;' +
    'font:600 15px sans-serif;text-align:center;z-index:10;pointer-events:none;transition:opacity .4s';
  document.body.appendChild(d);
  setTimeout(() => (d.style.opacity = '0'), 3200);
  setTimeout(() => d.remove(), 3700);
}

/** Set while the page is on its one automatic reload after a failed start. */
const RETRY_KEY = 'peakMagic.startRetry';

/** The game started: a later failed start may reload by itself again. */
export function started(): void {
  try {
    sessionStorage.removeItem(RETRY_KEY);
  } catch {
    /* storage blocked */
  }
}

/** True when the game's site answers. Not cached and not answered by the service worker, which only handles GET. */
async function siteAnswers(): Promise<boolean> {
  try {
    const res = await fetch(location.href, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(4000) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * The game failed to start. The first time, the page reloads by itself, which
 * also picks up a new version. The error screen shows if that fails too, or
 * when the site can't be reached (a reload could then lose even this page).
 */
export async function startFailed(err: unknown): Promise<void> {
  try {
    if (!sessionStorage.getItem(RETRY_KEY) && (await siteAnswers())) {
      // written before the reload: without it there is no reload, so it can never loop
      sessionStorage.setItem(RETRY_KEY, '1');
      logError('start failed, reloading once', err);
      location.reload();
      return;
    }
  } catch {
    /* storage blocked: no automatic reload */
  }
  started();
  fatal(err);
}

/** Shown when the game cannot start at all: a message and a reload button. */
export function fatal(err: unknown): void {
  logError('game failed to start', err);
  const d = document.createElement('div');
  d.style.cssText =
    'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;' +
    'background:#0b0806;color:#f0d9a0;font:600 17px sans-serif;text-align:center;padding:24px;z-index:20';
  d.innerHTML = '<div>Peak Magic could not start.<br>Your saved run is safe.</div>';
  const b = document.createElement('button');
  b.textContent = 'Reload';
  b.style.cssText = 'font:700 18px sans-serif;padding:12px 32px;border-radius:10px;border:2px solid #c9a24a;background:#2a1c0c;color:#f0d9a0';
  b.onclick = () => location.reload();
  d.appendChild(b);
  document.body.appendChild(d);
}
