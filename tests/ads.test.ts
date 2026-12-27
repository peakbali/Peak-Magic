import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMOB, AdMobAds, MockAds, NoAds, adUnit, ads, adsEnabled, maybeInEurope, setAdProvider, setupAds } from '../src/ads';
import { Combat } from '../src/game/engine';
import { addRunBonusCoin, endRun, meta, resetMeta } from '../src/game/meta';

const admob = vi.hoisted(() => ({
  initialize: vi.fn(async () => undefined),
  requestConsentInfo: vi.fn(),
  showConsentForm: vi.fn(),
  showPrivacyOptionsForm: vi.fn(async () => undefined),
  prepareRewardVideoAd: vi.fn(async () => undefined),
}));
vi.mock('@capacitor-community/admob', () => ({ AdMob: admob, AdmobConsentStatus: { REQUIRED: 'REQUIRED' } }));

describe('ad privacy choice', () => {
  const info = (privacy: string, canRequestAds = true) => ({ status: 'OBTAINED', isConsentFormAvailable: true, canRequestAds, privacyOptionsRequirementStatus: privacy });
  beforeEach(() => vi.clearAllMocks());

  it('is offered only where Google says it is required', async () => {
    admob.requestConsentInfo.mockResolvedValue(info('NOT_REQUIRED'));
    const a = new AdMobAds(false);
    await a.init();
    expect(a.privacyRequired()).toBe(false);
    expect(await a.showPrivacy()).toBe(false);
    expect(admob.showPrivacyOptionsForm).not.toHaveBeenCalled();
    expect(new NoAds().privacyRequired()).toBe(false);
  });

  it('opens the form and reloads ads under the new choice', async () => {
    admob.requestConsentInfo.mockResolvedValue(info('REQUIRED'));
    const a = new AdMobAds(false);
    a.preload('revive');
    await a.init();
    await vi.waitFor(() => expect(a.ready('revive')).toBe(true));
    await new Promise((r) => setTimeout(r));
    expect(a.privacyRequired()).toBe(true);
    expect(await a.showPrivacy()).toBe(true);
    expect(admob.showPrivacyOptionsForm).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(admob.prepareRewardVideoAd).toHaveBeenCalledTimes(2));
  });

  it('stops ads when the new choice does not allow them', async () => {
    admob.requestConsentInfo.mockResolvedValueOnce(info('REQUIRED')).mockResolvedValueOnce(info('REQUIRED', false));
    const a = new AdMobAds(false);
    a.preload('revive');
    await a.init();
    await vi.waitFor(() => expect(a.ready('revive')).toBe(true));
    await a.showPrivacy();
    expect(a.ready('revive')).toBe(false);
    expect(admob.prepareRewardVideoAd).toHaveBeenCalledTimes(1);
  });

  it('still offers the button when the first consent form fails, and survives a failing form', async () => {
    admob.requestConsentInfo.mockResolvedValue({ ...info('REQUIRED', false), status: 'REQUIRED' });
    admob.showConsentForm.mockRejectedValueOnce(new Error('no net'));
    const a = new AdMobAds(false);
    await a.init();
    expect(a.privacyRequired()).toBe(true);
    admob.showPrivacyOptionsForm.mockRejectedValueOnce(new Error('no net'));
    expect(await a.showPrivacy()).toBe(false);
  });
});

describe('ads when the consent check fails', () => {
  const noForm = new Error('Publisher misconfiguration: no form(s) configured for the input app ID.');
  const start = async (zone: string): Promise<AdMobAds> => {
    vi.clearAllMocks();
    admob.requestConsentInfo.mockRejectedValue(noForm);
    const spy = vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function () {
      return { resolvedOptions: () => ({ timeZone: zone }) } as Intl.DateTimeFormat;
    } as never);
    const a = new AdMobAds(false);
    a.preload('revive');
    await a.init();
    spy.mockRestore();
    return a;
  };

  it('still loads ads outside Europe', async () => {
    const a = await start('Asia/Manila');
    await vi.waitFor(() => expect(a.ready('revive')).toBe(true));
  });

  it('keeps ads off in Europe', async () => {
    await start('Europe/Paris');
    expect(admob.prepareRewardVideoAd).not.toHaveBeenCalled();
  });

  it('knows the zones; an unclear one counts as Europe', () => {
    for (const z of ['Europe/London', 'Atlantic/Canary', 'Asia/Nicosia', 'UTC', 'Etc/GMT-1', '']) expect(maybeInEurope(z), z).toBe(true);
    for (const z of ['Asia/Makassar', 'America/New_York', 'Australia/Sydney', 'Africa/Lagos']) expect(maybeInEurope(z), z).toBe(false);
  });
});

describe('ad provider', () => {
  beforeEach(() => setAdProvider(new NoAds()));

  it('the web build has no ads, so no ad buttons appear', async () => {
    setupAds({ native: false, search: '' });
    expect(adsEnabled()).toBe(false);
    expect(ads().ready('double_coin')).toBe(false);
    expect(ads().ready('revive')).toBe(false);
    expect(await ads().show('revive')).toBe(false);
  });

  it('?mockads=1 fakes ready ads for tests and screenshots', () => {
    setupAds({ native: false, search: '?mockads=1' });
    expect(adsEnabled()).toBe(true);
    expect(ads().ready('revive')).toBe(true);
  });

  it('the Android app gets AdMob', () => {
    setupAds({ native: true, search: '' });
    expect(ads()).toBeInstanceOf(AdMobAds);
    // nothing is ready until the SDK has loaded an ad
    expect(ads().ready('revive')).toBe(false);
  });

  it('a finished ad rewards and is used up; a new one has to load', async () => {
    const m = new MockAds();
    let changes = 0;
    m.onChange(() => changes++);
    expect(await m.show('double_coin')).toBe(true);
    expect(m.ready('double_coin')).toBe(false);
    expect(await m.show('double_coin')).toBe(false);
    m.preload('double_coin');
    expect(m.ready('double_coin')).toBe(true);
    expect(changes).toBe(2);
  });

  it('an ad closed early or failing gives no reward', async () => {
    const m = new MockAds();
    m.result = 'skip';
    expect(await m.show('revive')).toBe(false);
    m.preload('revive');
    m.result = 'fail';
    expect(await m.show('revive')).toBe(false);
  });

  it('uses Google test units unless built for release', () => {
    expect(adUnit('double_coin', false)).toBe(ADMOB.test);
    expect(adUnit('revive', false)).toBe(ADMOB.test);
    expect(adUnit('double_coin', true)).toBe('ca-app-pub-1181346275201405/5199282242');
    expect(adUnit('revive', true)).toBe('ca-app-pub-1181346275201405/1262751710');
    // tests and dev builds never get the real units
    expect(adUnit('revive')).toBe(ADMOB.test);
  });
});

/** Ends turns until the player falls (1 HP, no Block). */
function dieOnEnemyTurn(): Combat {
  const c = new Combat('grumpy_muffin', { seed: 3, deck: ['002', '002', '002', '002', '002'], playerHp: 1, playerMaxHp: 30 });
  c.start();
  for (let i = 0; i < 10 && !c.over; i++) c.endTurn();
  expect(c.over).toBe(true);
  expect(c.won).toBe(false);
  return c;
}

describe('ad revive in battle', () => {
  it('brings you back at half max HP; the enemy stays as it was', () => {
    const c = dieOnEnemyTurn();
    const enemy = { hp: c.enemy.hp, block: c.enemy.block, status: { ...c.enemy.status } };
    const turn = c.turn;
    const ev = c.revive(15);
    expect(ev.some((e) => e.t === 'revive' && e.by === 'ad')).toBe(true);
    expect(c.over).toBe(false);
    expect(c.player.hp).toBe(15);
    expect(c.enemy.hp).toBe(enemy.hp);
    expect(c.enemy.status).toEqual(enemy.status);
    // you fell on the enemy's turn, so a fresh turn of yours starts
    expect(c.turn).toBe(turn + 1);
    expect(c.hand.length).toBeGreaterThan(0);
    // and the fight carries on as normal
    c.player.block = 99;
    c.endTurn();
    expect(c.over).toBe(false);
  });

  it('does nothing in a fight that is still going or was won', () => {
    const c = new Combat('grumpy_muffin', { seed: 3, deck: ['002', '002', '002'] });
    c.start();
    const hp = c.player.hp;
    c.revive(5);
    expect(c.player.hp).toBe(hp);
    c.enemy.hp = 0;
    c.over = true;
    c.won = true;
    c.revive(5);
    expect(c.won).toBe(true);
    expect(c.over).toBe(true);
  });

  it('never revives above max HP or at 0', () => {
    const c = dieOnEnemyTurn();
    c.revive(0);
    expect(c.player.hp).toBe(1);
    const d = dieOnEnemyTurn();
    d.revive(999);
    expect(d.player.hp).toBe(d.player.maxHp);
  });
});

describe('ad double COIN', () => {
  beforeEach(() => resetMeta());

  it('pays the run COIN again and updates history and lifetime COIN', () => {
    const coin = endRun({ floors: 10, fights: 5, elites: 1, recipes: 2, won: false }, { at: 1, act: 1, deck: 10, relics: [] });
    expect(coin).toBeGreaterThan(0);
    const before = meta();
    expect(addRunBonusCoin(coin)).toBe(coin);
    const after = meta();
    expect(after.coin).toBe(before.coin + coin);
    expect(after.history[0].coin).toBe(coin * 2);
    expect(after.stats.coinEarned).toBe(before.stats.coinEarned + coin);
  });

  it('adds nothing for 0', () => {
    const c = meta().coin;
    expect(addRunBonusCoin(0)).toBe(0);
    expect(meta().coin).toBe(c);
  });
});
