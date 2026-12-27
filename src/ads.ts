// Optional rewarded ads (Android app only). The game never waits on an ad:
// a button shows only once an ad is loaded, and the reward is given only when
// the ad says it was earned. The web build has no ads at all.
//
// Placements:
//  - double_coin: on the win/lose report, doubles the run's COIN once.
//  - revive: once per run, after you fall in battle, back at half max HP.
//
// Test vs real ad units: every build uses Google's public test units unless it
// was built with VITE_ADMOB_REAL=1 (the Play Store release build). Real ads
// only start serving once the app is live on Google Play and linked in AdMob.

import { logError } from './crash';

export type Placement = 'double_coin' | 'revive';

export interface AdProvider {
  /** True when a rewarded ad for this placement is loaded and can be shown right now. */
  ready(p: Placement): boolean;
  /** Starts loading an ad for this placement (no-op when one is loaded or loading). */
  preload(p: Placement): void;
  /** Shows the ad. Resolves true only if the player earned the reward; never rejects. */
  show(p: Placement): Promise<boolean>;
  /** Called whenever an ad becomes ready or is used up. Returns an unsubscribe function. */
  onChange(fn: () => void): () => void;
  /** True where the law (EU, UK, Switzerland) lets this player change their ad consent later: Settings shows "Ad privacy". */
  privacyRequired(): boolean;
  /** Opens Google's ad privacy form and applies the new choice. Resolves false if it could not open; never rejects. */
  showPrivacy(): Promise<boolean>;
}

/** AdMob ids from Khen's AdMob account (public, not secret). */
export const ADMOB = {
  appId: 'ca-app-pub-1181346275201405~2447453832',
  real: {
    double_coin: 'ca-app-pub-1181346275201405/5199282242',
    revive: 'ca-app-pub-1181346275201405/1262751710',
  } as Record<Placement, string>,
  /** Google's public rewarded test unit: safe to tap, never earns money. */
  test: 'ca-app-pub-3940256099942544/5224354917',
};

/** The ad unit a placement uses in this build. */
export function adUnit(p: Placement, real = useRealAds()): string {
  return real ? ADMOB.real[p] : ADMOB.test;
}

function useRealAds(): boolean {
  try {
    return import.meta.env.VITE_ADMOB_REAL === '1';
  } catch {
    return false;
  }
}

/** Shared bookkeeping for ready state and listeners. */
abstract class BaseAds implements AdProvider {
  protected loaded = new Set<Placement>();
  protected loading = new Set<Placement>();
  private listeners = new Set<() => void>();
  ready(p: Placement): boolean {
    return this.loaded.has(p);
  }
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  privacyRequired(): boolean {
    return false;
  }
  async showPrivacy(): Promise<boolean> {
    return false;
  }
  protected changed(): void {
    for (const f of [...this.listeners]) {
      try {
        f();
      } catch {
        /* a closed screen's listener must not break the others */
      }
    }
  }
  abstract preload(p: Placement): void;
  abstract show(p: Placement): Promise<boolean>;
}

/** The web build: no ads, so no ad buttons ever appear. */
export class NoAds extends BaseAds {
  preload(): void {}
  async show(): Promise<boolean> {
    return false;
  }
}

/**
 * A fake provider for tests and screenshots: ads are "ready" at once and the
 * outcome is set by `result` ('reward', 'skip' = closed early, 'fail').
 */
export class MockAds extends BaseAds {
  result: 'reward' | 'skip' | 'fail' = 'reward';
  shown: Placement[] = [];
  /** `?mockads=1&adprivacy` plays a European player: Settings shows the "Ad privacy" button. */
  privacy = false;
  privacyShown = 0;
  constructor(readyNow = true) {
    super();
    if (readyNow) {
      this.loaded.add('double_coin');
      this.loaded.add('revive');
    }
  }
  privacyRequired(): boolean {
    return this.privacy;
  }
  async showPrivacy(): Promise<boolean> {
    this.privacyShown++;
    return true;
  }
  preload(p: Placement): void {
    if (this.loaded.has(p)) return;
    this.loaded.add(p);
    this.changed();
  }
  async show(p: Placement): Promise<boolean> {
    if (!this.loaded.has(p)) return false;
    this.shown.push(p);
    this.loaded.delete(p);
    this.changed();
    return this.result === 'reward';
  }
}

/** Time zones outside Europe/ where the EU, UK or Swiss consent rules still apply. */
const EU_ZONES = new Set([
  'Arctic/Longyearbyen', 'Atlantic/Azores', 'Atlantic/Canary', 'Atlantic/Faroe', 'Atlantic/Faeroe', 'Atlantic/Madeira', 'Atlantic/Reykjavik', 'Iceland',
  'Asia/Nicosia', 'Asia/Famagusta', 'Africa/Ceuta', 'America/Cayenne', 'America/Guadeloupe', 'America/Martinique', 'America/Marigot', 'Indian/Reunion', 'Indian/Mayotte',
]);

/** Could this phone be under the EU, UK or Swiss consent rules? Goes by its time zone; an unclear zone counts as yes. */
export function maybeInEurope(zone = phoneZone()): boolean {
  return !/^(Africa|America|Antarctica|Asia|Atlantic|Australia|Indian|Pacific)\//.test(zone) || EU_ZONES.has(zone);
}

function phoneZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? '';
  } catch {
    return '';
  }
}

const noted = new Set<string>();
/** Writes an ad problem to the Settings problem log, each one once per start. */
function adProblem(what: string, e: unknown): void {
  const msg = `[ads] ${what}: ${e instanceof Error ? e.message : String((e as { message?: unknown } | null)?.message ?? e)}`;
  if (noted.has(msg)) return;
  noted.add(msg);
  logError(msg);
}

type AdMobModule = typeof import('@capacitor-community/admob');
type AdmobConsentInfo = import('@capacitor-community/admob').AdmobConsentInfo;

/** The Android app: Google AdMob through @capacitor-community/admob, with the EU consent (UMP) form first. */
export class AdMobAds extends BaseAds {
  private mod: AdMobModule | null = null;
  private canRequest = false;
  private privacyNeeded = false;
  private showing = false;
  private retries: Partial<Record<Placement, number>> = {};
  private want = new Set<Placement>();

  constructor(private real = useRealAds()) {
    super();
  }

  /**
   * Loads the SDK, asks for consent where the law needs it, then loads any ads asked for. Never throws.
   * The consent check itself fails for every player, everywhere, while AdMob has no published consent
   * message for the app (or the phone is offline). That must not switch ads off outside Europe.
   */
  async init(): Promise<void> {
    try {
      const mod = await import('@capacitor-community/admob');
      const { AdMob, AdmobConsentStatus } = mod;
      await AdMob.initialize({ initializeForTesting: !this.real });
      this.mod = mod;
      try {
        // UMP: EU/UK players see Google's consent form once; elsewhere it is skipped
        let info = await AdMob.requestConsentInfo();
        this.applyConsent(info);
        if (info.status === AdmobConsentStatus.REQUIRED && info.isConsentFormAvailable) info = await AdMob.showConsentForm();
        this.applyConsent(info);
      } catch (e) {
        adProblem('consent check failed', e);
        // no answer about consent: ads only where no consent is needed
        if (!this.privacyNeeded && !maybeInEurope()) this.canRequest = true;
      }
      for (const p of this.want) this.preload(p);
    } catch (e) {
      adProblem('AdMob did not start', e);
    }
  }

  private applyConsent(info: AdmobConsentInfo): void {
    this.canRequest = info.canRequestAds !== false;
    this.privacyNeeded = info.privacyOptionsRequirementStatus === 'REQUIRED';
  }

  privacyRequired(): boolean {
    return this.privacyNeeded;
  }

  async showPrivacy(): Promise<boolean> {
    if (!this.mod || !this.privacyNeeded) return false;
    try {
      await this.mod.AdMob.showPrivacyOptionsForm();
      this.applyConsent(await this.mod.AdMob.requestConsentInfo());
    } catch (e) {
      adProblem('privacy form failed', e);
      return false;
    }
    // ads loaded under the old choice are dropped; new ones follow the new choice
    this.loaded.clear();
    this.changed();
    for (const p of this.want) this.preload(p);
    return true;
  }

  preload(p: Placement): void {
    this.want.add(p);
    if (!this.mod || !this.canRequest || this.loaded.has(p) || this.loading.has(p)) return;
    this.loading.add(p);
    this.mod.AdMob.prepareRewardVideoAd({ adId: adUnit(p, this.real), isTesting: !this.real })
      .then(() => {
        this.retries[p] = 0;
        this.loaded.add(p);
        this.changed();
      })
      .catch((e: unknown) => {
        adProblem(`${p} did not load`, e);
        // try again later (30s, 60s, 120s ... capped), never in a tight loop
        const n = (this.retries[p] = (this.retries[p] ?? 0) + 1);
        if (n <= 5) setTimeout(() => this.preload(p), Math.min(240, 15 * 2 ** n) * 1000);
      })
      .finally(() => this.loading.delete(p));
  }

  async show(p: Placement): Promise<boolean> {
    if (!this.mod || !this.loaded.has(p) || this.showing) return false;
    this.showing = true;
    this.loaded.delete(p);
    this.changed();
    try {
      // resolves when the reward is earned; rejects when closed early or it fails to show
      await this.mod.AdMob.showRewardVideoAd({ adId: adUnit(p, this.real) });
      return true;
    } catch (e) {
      console.warn('[ads] no reward', p, e);
      return false;
    } finally {
      this.showing = false;
      // the next one loads in the background, ready for next time
      this.preload(p);
    }
  }
}

let provider: AdProvider = new NoAds();

export function ads(): AdProvider {
  return provider;
}

/** False on the web build (no ad buttons, no space kept for them). */
export function adsEnabled(): boolean {
  return !(provider instanceof NoAds);
}

/** Swaps the ad provider (tests, and the ?mockads=1 screenshot mode). */
export function setAdProvider(p: AdProvider): void {
  provider = p;
}

/** Picks the provider at startup: AdMob in the Android app, a mock with ?mockads=1, otherwise none. */
export function setupAds(opts: { native: boolean; search: string }): void {
  const q = new URLSearchParams(opts.search);
  if (q.has('mockads')) {
    const m = new MockAds();
    const r = q.get('mockads');
    if (r === 'skip' || r === 'fail') m.result = r;
    m.privacy = q.has('adprivacy');
    setAdProvider(m);
    return;
  }
  if (!opts.native) return;
  const a = new AdMobAds();
  setAdProvider(a);
  void a.init();
}
