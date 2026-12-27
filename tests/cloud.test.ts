import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bootCloud, cloudAtTitle, cloudState, hasProgress, setCloudBackend, signInCloud, syncCloud, type CloudBackend, type CloudHost, type Pick } from '../src/cloud';
import { logText } from '../src/crash';
import { freshStats, meta, resetMeta, updateMeta } from '../src/game/meta';

const META = 'peak-magic-meta-v1';
const RUN = 'peak-magic-run-v2';

/** A phone: its own storage. */
type Phone = Map<string, string>;
let phone: Phone;
/** Google's side: one saved text. */
let cloud: { data: string | null; conflict: boolean };
let account: { signedIn: boolean; player: string; build: number };
let offline = false;
let pick: Pick;
let atTitle = true;
const ask = vi.fn(async () => pick);
const reload = vi.fn();
const host: CloudHost = { atTitle: () => atTitle, ask, reload };
const save = vi.fn(async (o: { data: string }) => {
  if (offline) throw new Error('offline');
  cloud.data = o.data;
});
const backend: CloudBackend = {
  status: async () => account,
  signIn: async () => ((account.signedIn = true), account),
  about: async () => ({ text: 'SHA-1 AA:BB' }),
  trail: async () => ({ text: `${'x'.repeat(700)} ApiException: 10` }),
  load: async () => {
    if (offline) throw new Error('offline');
    const r = { ...cloud };
    cloud.conflict = false;
    return r;
  },
  save,
};

const coins = (n: number): string => JSON.stringify({ coin: n });
const coinOf = (raw: string | null | undefined): number => (raw ? (JSON.parse(raw) as { coin: number }).coin : 0);
const cloudCoin = (): number => (cloud.data ? coinOf(JSON.parse(cloud.data).data[META]) : 0);
/** Lets everything already started finish. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 60; i++) await Promise.resolve();
};
/** The app starts on this phone. */
const start = async (p: Phone): Promise<boolean> => {
  phone = p;
  setCloudBackend(backend);
  const back = await bootCloud(host);
  cloudAtTitle();
  await settle();
  return back;
};

beforeEach(() => {
  phone = new Map();
  cloud = { data: null, conflict: false };
  account = { signedIn: true, player: 'khen', build: 5 };
  offline = false;
  atTitle = true;
  pick = 'later';
  ask.mockClear();
  reload.mockClear();
  save.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => phone.get(k) ?? null,
    setItem: (k: string, v: string) => void phone.set(k, v),
    removeItem: (k: string) => void phone.delete(k),
  });
});
afterEach(() => {
  setCloudBackend(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('cloud save', () => {
  it('sends up the progress an existing player already has', async () => {
    await start(new Map([[META, coins(300)]]));
    expect(cloudCoin()).toBe(300);
    expect(ask).not.toHaveBeenCalled();
  });

  it('brings everything back after a reinstall, before the first screen', async () => {
    await start(new Map([[META, coins(300)], [RUN, '{"v":2}'], ['peak-magic-spellbook-v1', '{"spells":["a"]}']]));
    const old = new Map(phone);
    expect(await start(new Map())).toBe(true);
    for (const k of [META, RUN, 'peak-magic-spellbook-v1']) expect(phone.get(k)).toBe(old.get(k));
    expect(ask).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('a new player with nothing saved is left alone and nothing goes up', async () => {
    expect(await start(new Map())).toBe(false);
    expect(save).not.toHaveBeenCalled();
  });

  it('a save the game wrote for a brand new player is not progress', () => {
    resetMeta();
    updateMeta((m) => m);
    expect(hasProgress({ [META]: phone.get(META) })).toBe(false);
    expect(meta().stats).toEqual(freshStats());
  });

  it('sends later changes up, and nothing when nothing changed', async () => {
    await start(new Map([[META, coins(300)]]));
    atTitle = false;
    await syncCloud();
    expect(save).toHaveBeenCalledTimes(1);
    phone.set(META, coins(350));
    await syncCloud();
    expect(cloudCoin()).toBe(350);
    expect(ask).not.toHaveBeenCalled();
  });

  it('another phone played on: its progress comes in, with a reload, only on the title', async () => {
    const a: Phone = new Map([[META, coins(300)]]);
    await start(a);
    const b: Phone = new Map();
    await start(b);
    b.set(META, coins(500));
    await syncCloud();
    phone = a;
    setCloudBackend(backend);
    await bootCloud(host);
    atTitle = false;
    await syncCloud();
    // hidden or mid-run: nothing is swapped and the newer cloud copy survives
    expect(coinOf(a.get(META))).toBe(300);
    atTitle = true;
    cloudAtTitle();
    await settle();
    expect(coinOf(a.get(META))).toBe(500);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(ask).not.toHaveBeenCalled();
    expect(cloudCoin()).toBe(500);
  });

  describe('both changed', () => {
    const a: Phone = new Map();
    beforeEach(async () => {
      a.clear();
      a.set(META, coins(300));
      await start(a);
      const b: Phone = new Map();
      await start(b);
      b.set(META, coins(500));
      await syncCloud();
      a.set(META, coins(310));
    });

    it('asks, and "later" erases neither and is not asked again until the next start', async () => {
      await start(a);
      expect(ask).toHaveBeenCalledTimes(1);
      cloudAtTitle();
      await settle();
      expect(ask).toHaveBeenCalledTimes(1);
      expect([coinOf(a.get(META)), cloudCoin()]).toEqual([310, 500]);
      await start(a);
      expect(ask).toHaveBeenCalledTimes(2);
    });

    it('keeps the phone when picked', async () => {
      pick = 'phone';
      await start(a);
      expect([coinOf(a.get(META)), cloudCoin()]).toEqual([310, 310]);
    });

    it('keeps the cloud when picked', async () => {
      pick = 'cloud';
      await start(a);
      expect([coinOf(a.get(META)), cloudCoin()]).toEqual([500, 500]);
      expect(reload).toHaveBeenCalledTimes(1);
    });
  });

  it('a conflict on Google\'s side always asks, also on the next start', async () => {
    const a: Phone = new Map([[META, coins(300)]]);
    await start(a);
    // the other phone's copy is the one Google kept
    const theirs = JSON.parse(cloud.data!) as { rev: string; data: Record<string, string> };
    cloud = { data: JSON.stringify({ ...theirs, rev: 'other', data: { [META]: coins(900) } }), conflict: true };
    await start(a);
    expect(ask).toHaveBeenCalledTimes(1);
    await start(a);
    expect(ask).toHaveBeenCalledTimes(2);
    expect(coinOf(a.get(META))).toBe(300);
  });

  it('knows its own upload even when the app closed before hearing back', async () => {
    const a: Phone = new Map([[META, coins(300)]]);
    await start(a);
    a.set(META, coins(320));
    save.mockImplementationOnce(async (o) => {
      cloud.data = o.data;
      throw new Error('app closed');
    });
    await syncCloud();
    a.set(META, coins(330));
    await start(a);
    expect(ask).not.toHaveBeenCalled();
    expect(cloudCoin()).toBe(330);
  });

  it('offline changes nothing and catches up later', async () => {
    offline = true;
    const a: Phone = new Map([[META, coins(300)]]);
    await start(a);
    expect(cloud.data).toBeNull();
    offline = false;
    await syncCloud();
    expect(cloudCoin()).toBe(300);
  });

  it('an older app neither reads nor overwrites a newer app\'s save', async () => {
    await start(new Map([[META, coins(300)]]));
    account.build = 4;
    await start(new Map([[META, coins(10)]]));
    expect(cloudState()).toBe('update');
    expect(cloudCoin()).toBe(300);
    expect(await start(new Map())).toBe(false);
  });

  it('never overwrites a cloud save it cannot read', async () => {
    cloud.data = 'garbage';
    await start(new Map([[META, coins(300)]]));
    expect(cloud.data).toBe('garbage');
  });

  it('another Google account\'s progress is asked about, not swapped', async () => {
    const a: Phone = new Map([[META, coins(300)]]);
    await start(a);
    account.player = 'someone';
    cloud.data = JSON.stringify({ v: 1, rev: 'x', at: 0, build: 5, data: { [META]: coins(50) } });
    await start(a);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('works without signing in, and syncs once the player signs in from Settings', async () => {
    account.signedIn = false;
    await start(new Map([[META, coins(300)]]));
    expect(cloudState()).toBe('out');
    expect(cloud.data).toBeNull();
    expect(await signInCloud()).toBe(true);
    await settle();
    expect(cloudCoin()).toBe(300);
  });

  it('writes a refused sign-in to the problem log, with the signing key', async () => {
    account.signedIn = false;
    setCloudBackend({ ...backend, signIn: async () => account });
    expect(await signInCloud()).toBe(false);
    await settle();
    expect(logText()).toContain('cloud save sign-in failed (SHA-1 AA:BB)');
    // Google's own lines too, to the last character
    expect(logText()).toContain('ApiException: 10');
  });

  it('logs being offline once, not on every try', async () => {
    offline = true;
    await start(new Map([[META, coins(300)]]));
    await syncCloud();
    await syncCloud();
    await settle();
    expect(logText().match(/not synced/g)).toHaveLength(1);
  });

  it('opens the game without the cloud when Google is slow', async () => {
    vi.useFakeTimers();
    phone = new Map();
    setCloudBackend({ ...backend, status: () => new Promise(() => {}) });
    const p = bootCloud(host, 6000);
    await vi.advanceTimersByTimeAsync(6000);
    expect(await p).toBe(false);
    vi.useRealTimers();
  });

  it('is absent on the web', () => {
    setCloudBackend(null);
    expect(cloudState()).toBeNull();
  });
});
