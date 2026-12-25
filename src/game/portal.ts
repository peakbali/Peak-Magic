// The Portal: the Hollow Door under Everpeak (story doc
// design/peak-magic-story-hollow-door-v1.docx). One per device, 500 HP (config portal.hp).
// Locked until a Nightmare win (Khen 2026-12-25): the wins after that one hit it.
// Every such winning run (Cleverdore beaten, Draft too, as Normal) cracks it by its biggest hit x
// difficulty. At 0 it breaks, and once every Achievements cell is
// cleared too, Corrupted mode opens. Logic only, no drawing.

import { HOUSES, ORIGINS } from './data';
import { TIER_ORDER, meta, modeOpen, updateMeta, type Meta, type PortalState, type Tier } from './meta';
import { PORTAL, portalDamage, type PortalStrike } from './portalMath';

export { PORTAL, CORRUPTED, CORRUPTED_LEVELS, corruptedLevel, corruptedMult, corruptedName, portalDamage, tierMult, type PortalStrike } from './portalMath';

/** What a run needs for its Portal blow. */
export interface PortalRun {
  maxHit?: number;
  tier?: Tier;
  corrupted?: boolean;
  /** A Draft run (its day). */
  daily?: string;
  portal?: PortalStrike;
}

/** Portal hints, newest (lowest HP) first. */
const MILESTONES = (): number[] => [...PORTAL.hints].sort((a, b) => a - b);

/**
 * The story scene a Portal now at `p.hp` plays after the Graduation scene,
 * and the hints to mark as seen. Only the newest milestone crossed plays;
 * older ones are skipped (doc section 3). The very first win plays the first
 * crack; reaching 0 plays the Door breaking instead of any hint.
 */
export function dueScene(p: PortalState): { scene?: string; seen: string[] } {
  if (p.hp <= 0) return p.broken ? { seen: [] } : { scene: 'door_break', seen: ['door_break', 'first', ...PORTAL.hints.map(String)] };
  const pct = (p.hp / PORTAL.hp) * 100;
  const due = MILESTONES().find((m) => pct <= m && !p.hints.includes(String(m)));
  if (due !== undefined) return { scene: String(due), seen: ['first', ...PORTAL.hints.filter((m) => m >= due).map(String)] };
  if (!p.hints.includes('first')) return { scene: 'first', seen: ['first'] };
  return { seen: [] };
}

/**
 * A normal win cracks the Portal (once per run: a second call returns the
 * same blow). Saves the new HP and the hints it plays. Corrupted runs don't
 * touch it, and nothing does while it is locked (the win that opens it doesn't
 * hit it either: this runs before that win is saved).
 */
export function strikePortal(run: PortalRun): PortalStrike | undefined {
  if (run.corrupted) return undefined;
  if (run.portal) return run.portal;
  const m = meta();
  if (!modeOpen('door', m)) return undefined;
  // a Draft win counts as Normal (Khen 2026-12-21)
  const d = portalDamage(run.maxHit ?? 0, run.daily ? 'normal' : run.tier);
  const before = m.portal.hp;
  const after = Math.max(0, before - d.dmg);
  const next: PortalState = { ...m.portal, hp: after };
  const due = dueScene(next);
  const hints = [...new Set([...next.hints, ...due.seen])];
  updateMeta((mm) => ({ ...mm, portal: { ...mm.portal, hp: after, hints, broken: mm.portal.broken || due.scene === 'door_break' } }));
  run.portal = { ...d, before, after, ...(due.scene ? { scene: due.scene } : {}) };
  return run.portal;
}

/** Achievements cells: every origin x house x difficulty (8 x 4 x 4 = 128). */
export function cellsTotal(): number {
  return Object.keys(ORIGINS).length * Object.keys(HOUSES).length * TIER_ORDER.length;
}

/** Achievements cells cleared (a win with that origin, house and difficulty). */
export function cellsCleared(m: Meta = meta()): number {
  let n = 0;
  for (const o of Object.keys(ORIGINS)) for (const h of Object.keys(HOUSES)) n += (m.wins[`${o}:${h}`] ?? []).filter((t) => TIER_ORDER.includes(t)).length;
  return n;
}

/** Portal at 0 HP. */
export function portalBroken(m: Meta = meta()): boolean {
  return m.portal.hp <= 0;
}

/** Corrupted mode is open: the Door is broken and every Achievements cell is cleared. */
export function corruptedOpen(m: Meta = meta()): boolean {
  return portalBroken(m) && cellsCleared(m) >= cellsTotal();
}

/** Which Door painting fits the Portal's HP. */
export function doorArt(hp: number = meta().portal.hp): 'sealed' | 'cracked' | 'nearly' | 'open' {
  if (hp <= 0) return 'open';
  const pct = (hp / PORTAL.hp) * 100;
  if (pct > 75) return 'sealed';
  if (pct > 25) return 'cracked';
  return 'nearly';
}

/** The Corrupted intro has played (it plays once, the first time Corrupted is opened). */
export function markCorruptedIntro(): void {
  updateMeta((m) => ({ ...m, portal: { ...m.portal, intro: true } }));
}

/** Remembers the ending picked after Dreaming Cleverdore (the title screen shows it). */
export function setEnding(ending: 'seal' | 'wake'): void {
  updateMeta((m) => ({ ...m, portal: { ...m.portal, ending } }));
}
