import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { clearLog, guardTicker, logError, logText, readLog, startFailed, started } from '../src/crash';
import type { Ticker } from 'pixi.js';

// a tiny localStorage for node
const store: Record<string, string> = {};
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store[k] ?? null,
  setItem: (k: string, v: string) => void (store[k] = v),
  removeItem: (k: string) => void delete store[k],
} as Storage;

describe('problem log', () => {
  beforeEach(() => clearLog());

  it('keeps errors with the screen name, once per repeat', () => {
    logError('screen failed to open', new Error('boom'));
    logError('screen failed to open', new Error('boom'));
    logError('frame failed', new Error('other'));
    const log = readLog();
    expect(log.length).toBe(2);
    expect(log[0].msg).toContain('boom');
    expect(logText()).toContain('frame failed');
  });

  it('keeps only the last 40', () => {
    for (let i = 0; i < 50; i++) logError(`e${i}`);
    expect(readLog().length).toBe(40);
    expect(readLog()[39].msg).toBe('e49');
  });
});

describe('guardTicker', () => {
  it('keeps the ticker alive when a frame throws, and counts failures in a row', () => {
    let calls = 0;
    const fake = {
      update: () => {
        calls++;
        if (calls <= 3) throw new Error('bad frame');
      },
    } as unknown as Ticker;
    const seen: number[] = [];
    guardTicker(fake, (n) => seen.push(n));
    for (let i = 0; i < 5; i++) expect(() => fake.update()).not.toThrow();
    expect(seen).toEqual([1, 2, 3]);
    expect(calls).toBe(5);
  });
});

describe('a failed start', () => {
  const g = globalThis as unknown as Record<string, unknown>;
  const session: Record<string, string> = {};
  let reloads = 0;
  let shown = 0;
  let online = true;
  const el = () => ({ style: {}, appendChild: () => undefined });
  beforeEach(() => {
    clearLog();
    for (const k of Object.keys(session)) delete session[k];
    reloads = shown = 0;
    online = true;
    g.sessionStorage = {
      getItem: (k: string) => session[k] ?? null,
      setItem: (k: string, v: string) => void (session[k] = v),
      removeItem: (k: string) => void delete session[k],
    };
    g.location = { href: 'http://game/', reload: () => void reloads++ };
    g.document = { createElement: el, body: { appendChild: () => void shown++ } };
    g.fetch = async () => {
      if (!online) throw new TypeError('offline');
      return { ok: true };
    };
  });
  afterAll(() => {
    for (const k of ['sessionStorage', 'location', 'document']) delete g[k];
  });

  it('reloads once, then shows the error screen', async () => {
    await startFailed(new Error('dropped'));
    expect([reloads, shown]).toEqual([1, 0]);
    await startFailed(new Error('dropped'));
    expect([reloads, shown]).toEqual([1, 1]);
    expect(logText()).toContain('reloading once');
    expect(logText()).toContain('game failed to start');
  });

  it('may reload again after a start that worked', async () => {
    await startFailed(new Error('dropped'));
    started();
    await startFailed(new Error('dropped'));
    expect([reloads, shown]).toEqual([2, 0]);
  });

  it('shows the error screen at once when the site cannot be reached or storage is blocked', async () => {
    online = false;
    await startFailed(new Error('dropped'));
    expect([reloads, shown]).toEqual([0, 1]);
    online = true;
    g.sessionStorage = undefined;
    await startFailed(new Error('dropped'));
    expect([reloads, shown]).toEqual([0, 2]);
  });
});
