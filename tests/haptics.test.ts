import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, string>();
const vibrate = vi.fn();
const load = async () => {
  vi.resetModules();
  return import('../src/haptics');
};

beforeEach(() => {
  store.clear();
  vibrate.mockClear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) });
  vi.stubGlobal('navigator', { vibrate });
});

describe('vibration', () => {
  it('is on for a new player', async () => {
    const h = await load();
    expect(h.vibrationOn()).toBe(true);
    h.buzz('hit');
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('switched off it stays silent, also after a restart', async () => {
    (await load()).setVibration(false);
    vibrate.mockClear();
    const h = await load();
    expect(h.vibrationOn()).toBe(false);
    h.buzz('evolve');
    expect(vibrate).not.toHaveBeenCalled();
    h.setVibration(true);
    h.buzz('evolve');
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('does nothing on phones without vibration', async () => {
    vi.stubGlobal('navigator', {});
    const h = await load();
    expect(h.canVibrate()).toBe(false);
    expect(() => { h.buzz('spell'); h.setVibration(false); }).not.toThrow();
  });

  it('only big hits count', async () => {
    const { isBigHit } = await load();
    expect(isBigHit(2, 7)).toBe(false);
    expect(isBigHit(3, 10)).toBe(true);
    expect(isBigHit(8, 100)).toBe(false);
    expect(isBigHit(12, 100)).toBe(true);
    expect(isBigHit(0, 0)).toBe(false);
  });
});
