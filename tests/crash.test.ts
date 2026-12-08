import { beforeEach, describe, expect, it } from 'vitest';
import { clearLog, guardTicker, logError, logText, readLog } from '../src/crash';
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
