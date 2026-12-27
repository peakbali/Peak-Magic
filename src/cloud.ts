// Cloud save (Khen 2026-12-27): the player's progress is also kept in their
// Google Play Games account, so it comes back after a reinstall or on a new
// phone. Play Store app only; the web build has no backend and does nothing.
//
// The phone's own save (localStorage) stays the one the game plays from. The
// cloud holds one copy of it, stamped with a random `rev`. The phone remembers
// the rev it last wrote or read (the marker), which tells who moved on since:
//  - only the phone changed: upload;
//  - only the cloud changed (another phone): bring it here;
//  - both changed: the player picks, nothing is overwritten before that.

import { logError } from './crash';

/** The saves that make up a player's progress, copied as they are. */
export const SAVE_KEYS = ['peak-magic-meta-v1', 'peak-magic-spellbook-v1', 'peak-magic-run-v2'] as const;
const [META, BOOK, RUN] = SAVE_KEYS;
const MARK_KEY = 'peak-magic-cloud-v1';

/** While the game is open, changes go up this often (and whenever it is hidden or the title opens). */
const EVERY_MS = 120_000;

export type SaveData = Partial<Record<(typeof SAVE_KEYS)[number], string>>;

export interface CloudCopy {
  v: 1;
  rev: string;
  at: number;
  /** The app version that wrote it: an older app must not read it (it would drop what it doesn't know). */
  build: number;
  data: SaveData;
}

interface Stamp {
  rev: string;
  /** Hash of the whole save, and of only what counts as progress. */
  full: string;
  fp: string;
}

/** What this phone last synced; `next` is an upload that may or may not have arrived. */
export interface Marker extends Stamp {
  player: string;
  next?: Stamp;
}

export interface CloudStatus {
  signedIn: boolean;
  player?: string;
  build?: number;
}

/** The Android side (CloudSavePlugin.java), or a fake in tests. */
export interface CloudBackend {
  status(): Promise<CloudStatus>;
  signIn(): Promise<CloudStatus>;
  /** For the problem log: what Google checks the app by (its signing keys) and what is installed. */
  about(): Promise<{ text: string }>;
  /** What Google's own code wrote to the phone's log about it: the only place the real reason shows. */
  trail(): Promise<{ text: string }>;
  /** `mine`: revs this phone wrote. On a conflict Google holds two copies: the one that isn't ours is returned. */
  load(o: { mine: string[] }): Promise<{ data?: string | null; conflict?: boolean }>;
  save(o: { data: string; about: string }): Promise<void>;
}

export type Pick = 'phone' | 'cloud' | 'later';

/** What the game lends the sync: only the title screen may swap the progress or ask. */
export interface CloudHost {
  atTitle(): boolean;
  ask(phone: Summary, cloud: Summary): Promise<Pick>;
  reload(): void;
}

// ------------------------------------------------------------------ pure parts

/** A short text hash (cyrb53). */
export function hash(s: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

function parse(s: string | undefined): Record<string, unknown> {
  try {
    const v = JSON.parse(s ?? '{}') as unknown;
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const fullHash = (d: SaveData): string => hash(SAVE_KEYS.map((k) => d[k] ?? '').join('\n'));

/**
 * Hash of what a player would miss. Leaves out what the game changes by
 * itself when it opens on a new day (old Draft and Duel runs), so a phone that
 * was only opened doesn't look played.
 */
function progressHash(d: SaveData): string {
  const { daily: _daily, rival: _rival, duelDays: _days, celebrated: _seen, ...m } = parse(d[META]);
  const { time: _time, ...run } = parse(d[RUN]);
  return hash(JSON.stringify([m, parse(d[BOOK]), run]));
}

const stampOf = (rev: string, d: SaveData): Stamp => ({ rev, full: fullHash(d), fp: progressHash(d) });

export interface Summary {
  wins: number;
  runs: number;
  coin: number;
  spells: number;
  /** A run is waiting under Continue. */
  run: boolean;
}

const num = (v: unknown): number => (typeof v === 'number' && v > 0 ? v : 0);
const len = (v: unknown): number => (Array.isArray(v) ? v.length : v && typeof v === 'object' ? Object.keys(v).length : 0);

export function summaryOf(d: SaveData): Summary {
  const m = parse(d[META]);
  const stats = (m.stats ?? {}) as Record<string, unknown>;
  return {
    wins: num(stats.wins),
    runs: Math.max(num(stats.runs), len(m.history)),
    coin: num(m.coin),
    spells: len(parse(d[BOOK]).spells),
    run: len(parse(d[RUN])) > 0,
  };
}

/** False only for a save a new player could have: nothing would be lost by replacing it. */
export function hasProgress(d: SaveData): boolean {
  const m = parse(d[META]);
  const s = summaryOf(d);
  if (s.run || s.wins || s.runs || s.coin || s.spells) return true;
  const stats = (m.stats ?? {}) as Record<string, unknown>;
  // COIN already spent, or won in Draft and Duel
  return num(stats.coinEarned) > 0 || len(m.wands) > 1 || ['houseCards', 'recipes', 'origins', 'mastery', 'familiarEvo', 'claimed'].some((k) => len(m[k]) > 0);
}

export type Verdict = 'nothing' | 'same' | 'upload' | 'restore' | 'ask' | 'newer';

/** Who moved on since the last sync, and so what to do. */
export function decide(o: { local: SaveData; cloud: CloudCopy | null; marker: Marker | null; player: string; conflict: boolean; build: number }): Verdict {
  const { local, cloud, player, conflict, build } = o;
  if (!cloud) return hasProgress(local) ? 'upload' : 'nothing';
  if (cloud.v !== 1 || cloud.build > build) return 'newer';
  const full = fullHash(local);
  if (full === fullHash(cloud.data)) return 'same';
  if (!hasProgress(local)) return hasProgress(cloud.data) ? 'restore' : 'nothing';
  if (!hasProgress(cloud.data)) return 'upload';
  const mark = o.marker?.player === player ? o.marker : null;
  if (!mark || conflict) return 'ask';
  // our own last copy (or an upload that arrived without us hearing back)
  if (cloud.rev === mark.rev || cloud.rev === mark.next?.rev) return 'upload';
  return progressHash(local) === mark.fp ? 'restore' : 'ask';
}

export function readCopy(raw: string | null | undefined): CloudCopy | null {
  if (!raw) return null;
  // unreadable: throws, so the sync stops and never overwrites it
  const c = JSON.parse(raw) as CloudCopy;
  if (!c || typeof c.rev !== 'string' || !c.data || typeof c.data !== 'object') throw new Error('cloud save not readable');
  return c;
}

// ------------------------------------------------------------------ the phone's side

function readLocal(): SaveData {
  const d: SaveData = {};
  for (const k of SAVE_KEYS) {
    const v = localStorage.getItem(k);
    if (v !== null) d[k] = v;
  }
  return d;
}

/** All or nothing: a full storage puts the old save back. */
function writeLocal(d: SaveData): void {
  const old = readLocal();
  const put = (x: SaveData): void => {
    for (const k of SAVE_KEYS) localStorage.removeItem(k);
    for (const k of SAVE_KEYS) if (typeof x[k] === 'string') localStorage.setItem(k, x[k]!);
  };
  try {
    put(d);
  } catch (e) {
    put(old);
    throw e;
  }
}

function readMarker(): Marker | null {
  const m = parse(localStorage.getItem(MARK_KEY) ?? undefined) as Partial<Marker>;
  return typeof m.player === 'string' && typeof m.rev === 'string' ? (m as Marker) : null;
}
const writeMarker = (m: Marker): void => localStorage.setItem(MARK_KEY, JSON.stringify(m));

// ------------------------------------------------------------------ syncing

let backend: CloudBackend | null = null;
let host: CloudHost | null = null;
let status: CloudStatus = { signedIn: false };
let newer = false;
/** Before the first screen: the progress can be swapped without a reload. */
let booting = false;
let busy: Promise<void> | null = null;
let again = false;
/** The question is on screen, or was put off until the next start. */
let asking = false;
let snoozed = false;
/** A swap is done and the page is reloading: touch nothing. */
let leaving = false;

/** For Settings: null where there is no cloud save (the web). */
export function cloudState(): 'on' | 'out' | 'update' | null {
  if (!backend) return null;
  if (!status.signedIn) return 'out';
  return newer ? 'update' : 'on';
}

/** Sets the Android side (null = none); tests use a fake. */
export function setCloudBackend(b: CloudBackend | null): void {
  backend = b;
  host = null;
  status = { signedIn: false };
  newer = booting = again = asking = snoozed = leaving = false;
  busy = null;
  logged = new Set();
}

/** Failures already in the problem log since the start: being offline for an hour is one line, not thirty. */
let logged = new Set<string>();

/** Puts a failure in the problem log (Settings), with what is needed to find its cause. */
async function report(what: string, e: unknown): Promise<void> {
  const key = `${what}|${e instanceof Error ? e.message : String(e)}`;
  if (logged.has(key)) return;
  logged.add(key);
  const about = await backend?.about().then((a) => a.text).catch(() => '');
  logError(`${what}${about ? ` (${about})` : ''}`, e instanceof Error ? e.message : e);
  const trail = (await backend?.trail().then((t) => t.text).catch((x) => `not readable: ${x}`)) ?? '';
  // a log entry holds 600 characters
  for (let i = 0; i < trail.length; i += 540) logError(`cloud save, Google's log ${i / 540 + 1}`, trail.slice(i, i + 540));
}

const newRev = (): string => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

async function upload(player: string, build: number): Promise<void> {
  const data = readLocal();
  const copy: CloudCopy = { v: 1, rev: newRev(), at: Date.now(), build, data };
  const next = stampOf(copy.rev, data);
  const had = readMarker();
  // noted before it is sent: if the app closes meanwhile, the copy is still known as ours
  if (had?.player === player) writeMarker({ ...had, next });
  const s = summaryOf(data);
  await backend!.save({ data: JSON.stringify(copy), about: `${s.wins} wins, ${s.coin} COIN` });
  writeMarker({ player, ...next });
}

function restore(player: string, copy: CloudCopy): void {
  writeLocal(copy.data);
  writeMarker({ player, ...stampOf(copy.rev, copy.data) });
  if (booting) return;
  leaving = true;
  host?.reload();
}

async function once(): Promise<void> {
  const b = backend;
  if (!b || leaving || asking) return;
  status = await b.status();
  if (!status.signedIn || !status.player) return;
  const player = status.player;
  const build = status.build ?? 0;
  const mark = readMarker();
  // nothing new here and not on the title, where another phone's progress could be brought in
  const canSwap = (): boolean => booting || !!host?.atTitle();
  if (!canSwap() && mark?.player === player && !mark.next && mark.full === fullHash(readLocal())) return;

  const mine = mark ? [mark.rev, ...(mark.next ? [mark.next.rev] : [])] : [];
  const got = await b.load({ mine });
  // loading settled the conflict for the other phone's copy; forgetting ours keeps
  // the next sync (or the next start) asking too, instead of quietly bringing it in
  if (got.conflict) localStorage.removeItem(MARK_KEY);
  const cloud = readCopy(got.data);
  const local = readLocal();
  const verdict = decide({ local, cloud, marker: mark, player, conflict: !!got.conflict, build });
  newer = verdict === 'newer';
  if (verdict === 'upload') return upload(player, build);
  if (!cloud) return;
  if (verdict === 'same') return writeMarker({ player, ...stampOf(cloud.rev, local) });
  if (verdict === 'restore' && canSwap()) return restore(player, cloud);
  if (verdict === 'ask' && !snoozed && !booting && host?.atTitle()) {
    asking = true;
    // not awaited: the sync must not hang if the title closes under the question
    void host.ask(summaryOf(local), summaryOf(cloud.data)).then((p) => {
      if (!asking) return;
      asking = false;
      if (p === 'later') snoozed = true;
      else void locked(async () => (p === 'cloud' ? restore(player, cloud) : upload(player, build)));
    });
  }
}

/** One at a time. Never rejects: offline, the next try catches up. */
async function locked(job: () => Promise<void>): Promise<void> {
  while (busy) await busy;
  busy = job()
    .catch((e) => void report('cloud save not synced', e))
    .finally(() => (busy = null));
  await busy;
}

/** Brings phone and cloud together. Safe to call at any time. */
export async function syncCloud(): Promise<void> {
  if (!backend) return;
  if (busy) {
    again = true;
    return busy;
  }
  await locked(once);
  if (again) {
    again = false;
    await locked(once);
  }
}

/** The title opened: a question that was on an older title is asked again. */
export function cloudAtTitle(): void {
  asking = false;
  void syncCloud();
}

/** Settings' Sign in button. False when it didn't work. */
export async function signInCloud(): Promise<boolean> {
  if (!backend) return false;
  try {
    status = await backend.signIn();
  } catch (e) {
    void report('cloud save sign-in failed', e);
    return false;
  }
  if (status.signedIn) void syncCloud();
  else void report('cloud save sign-in failed', 'Google Play Games said no, without a reason');
  return status.signedIn;
}

/**
 * Called once before the first screen. A phone with no progress (a fresh
 * install) waits up to `waitMs` for the cloud's, so the title opens with it
 * already there. Resolves true if progress was brought back.
 */
export async function bootCloud(h: CloudHost, waitMs = 6000): Promise<boolean> {
  if (!backend) return false;
  host = h;
  const before = readLocal();
  if (hasProgress(before)) return false;
  booting = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([syncCloud(), new Promise((r) => (timer = setTimeout(r, waitMs)))]);
  clearTimeout(timer);
  booting = false;
  return hasProgress(readLocal());
}

/** From here on, changes go up by themselves. */
export function keepSynced(): void {
  if (!backend) return;
  setInterval(() => {
    if (!document.hidden) void syncCloud();
  }, EVERY_MS);
  document.addEventListener('visibilitychange', () => void syncCloud());
}

/** At startup: Google Play Games in the Android app; ?mockcloud on the dev server fakes it (?mockcloud=out: signed out). */
export function setupCloud(native: boolean): void {
  if (import.meta.env.DEV && typeof location !== 'undefined') {
    const q = new URLSearchParams(location.search);
    if (q.has('mockcloud')) return setCloudBackend(mockBackend(q.get('mockcloud') !== 'out'));
  }
  if (!native) return;
  const plugin = import('@capacitor/core').then(({ registerPlugin }) => {
    const p = registerPlugin<CloudBackend>('CloudSave');
    // wrapped: a plugin proxy answers to `then` too, so a promise can't carry it bare
    return { p };
  });
  setCloudBackend({
    status: async () => (await plugin).p.status(),
    signIn: async () => (await plugin).p.signIn(),
    about: async () => (await plugin).p.about(),
    trail: async () => (await plugin).p.trail(),
    load: async (o) => (await plugin).p.load(o),
    save: async (o) => (await plugin).p.save(o),
  });
}

/** Keeps the "cloud" in localStorage under mock-cloud. */
function mockBackend(signedIn: boolean): CloudBackend {
  const st = (): CloudStatus => ({ signedIn, player: 'mock', build: 1 });
  return {
    status: async () => st(),
    signIn: async () => ((signedIn = true), st()),
    about: async () => ({ text: 'mock' }),
    trail: async () => ({ text: '' }),
    load: async () => ({ data: localStorage.getItem('mock-cloud') }),
    save: async (o) => localStorage.setItem('mock-cloud', o.data),
  };
}
