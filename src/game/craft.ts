// The v6 crafting loop (design doc sections 1, 3, 4 and 5):
// MATERIALS -> RUNES -> SPELLS. Materials drop from fights, events and the
// shop. 3 materials of a base rune craft that rune; your house rune takes 2
// House Thread + 1 of any base material. 2 runes combine into a spell, which
// joins your deck as a card. Runes, materials and spells reset each run; the
// spellbook (every recipe you have discovered) is kept forever.
//
// Pure logic, no drawing.

import runesJson from '../../data/runes.json';
import materialsJson from '../../data/materials.json';
import { SPELLS } from './data';
import type { CardDef } from './types';
import type { RunState } from './run';

export interface RuneDef {
  id: string;
  name: string;
  group: 'base' | 'house' | 'rare';
  house: string | null;
  color: string;
  trait: string;
  battle: string;
  event: string;
}

export interface MaterialDef {
  id: string;
  name: string;
  rune: string;
  look: string;
}

export const RUNES: RuneDef[] = runesJson as unknown as RuneDef[];
export const RUNE_BY_ID: Record<string, RuneDef> = Object.fromEntries(RUNES.map((r) => [r.id, r]));
export const MATERIALS: MaterialDef[] = materialsJson as unknown as MaterialDef[];
export const MAT_BY_ID: Record<string, MaterialDef> = Object.fromEntries(MATERIALS.map((m) => [m.id, m]));

/** Every two-rune spell in the design (section 5), including the ones not built yet. */
export const SPELL_TOTAL = 105;
export const THREAD = 'house_thread';
const RUNE_COST = 3;
const THREAD_COST = 2;

const order = (id: string): number => RUNES.findIndex((r) => r.id === id);
export function pairKey(a: string, b: string): string {
  return order(a) <= order(b) ? `${a}+${b}` : `${b}+${a}`;
}

export const SPELL_BY_PAIR: Record<string, CardDef> = Object.fromEntries(SPELLS.map((s) => [pairKey(s.runes![0], s.runes![1]), s]));

export function spellFor(a: string, b: string): CardDef | undefined {
  return SPELL_BY_PAIR[pairKey(a, b)];
}

export const BASE_RUNES = RUNES.filter((r) => r.group === 'base');

export function houseRune(house: string | undefined): RuneDef | undefined {
  return RUNES.find((r) => r.group === 'house' && r.house === house);
}

/** The runes you can craft this run: the 8 base runes and your own house rune. */
export function runRunes(run: RunState): RuneDef[] {
  const h = houseRune(run.house);
  return h ? [...BASE_RUNES, h] : [...BASE_RUNES];
}

export function materialsOf(rune: string): MaterialDef[] {
  return MATERIALS.filter((m) => m.rune === rune);
}

const count = (rec: Record<string, number>, k: string): number => rec[k] ?? 0;

/** How many materials of this rune you hold (both kinds together). */
export function runeMaterialCount(run: RunState, rune: string): number {
  if (RUNE_BY_ID[rune]?.group === 'house') return count(run.mats, THREAD);
  return materialsOf(rune).reduce((n, m) => n + count(run.mats, m.id), 0);
}

/** Materials still missing to craft one of this rune (0 = ready). */
export function runeMissing(run: RunState, rune: string): number {
  const r = RUNE_BY_ID[rune];
  if (!r) return Infinity;
  if (r.group === 'house') {
    const base = BASE_RUNES.some((b) => runeMaterialCount(run, b.id) > 0) ? 0 : 1;
    return Math.max(0, THREAD_COST - count(run.mats, THREAD)) + base;
  }
  if (r.group === 'base') return Math.max(0, RUNE_COST - runeMaterialCount(run, rune));
  return Infinity; // Time and Void come with the rare materials
}

export function canCraftRune(run: RunState, rune: string): boolean {
  return runRunes(run).some((r) => r.id === rune) && runeMissing(run, rune) === 0;
}

/**
 * The base material the house rune would use: one that is not part of a
 * finished set of 3, so crafting your house rune breaks no other rune.
 */
export function spareMaterial(run: RunState): string | undefined {
  let best: { id: string; score: number } | undefined;
  for (const r of BASE_RUNES) {
    const total = runeMaterialCount(run, r.id);
    if (!total) continue;
    const loose = total % RUNE_COST; // materials not part of a full set
    for (const m of materialsOf(r.id)) {
      const n = count(run.mats, m.id);
      if (!n) continue;
      const score = (loose === 1 ? 300 : loose === 2 ? 200 : 0) + n;
      if (!best || score > best.score) best = { id: m.id, score };
    }
  }
  return best?.id;
}

function take(run: RunState, id: string, n = 1): void {
  run.mats[id] = count(run.mats, id) - n;
  if (run.mats[id] <= 0) delete run.mats[id];
}

/** Crafts one rune. Returns the materials it used, or null if you can't. */
export function craftRune(run: RunState, rune: string): string[] | null {
  if (!canCraftRune(run, rune)) return null;
  const used: string[] = [];
  if (RUNE_BY_ID[rune].group === 'house') {
    const spare = spareMaterial(run)!;
    take(run, THREAD, THREAD_COST);
    take(run, spare);
    used.push(THREAD, THREAD, spare);
  } else {
    for (let i = 0; i < RUNE_COST; i++) {
      // use the kind you have more of first
      const m = materialsOf(rune).sort((a, b) => count(run.mats, b.id) - count(run.mats, a.id))[0];
      take(run, m.id);
      used.push(m.id);
    }
  }
  run.runes[rune] = count(run.runes, rune) + 1;
  return used;
}

export function canCombine(run: RunState, a: string, b: string): boolean {
  if (!spellFor(a, b)) return false;
  if (a === b) return count(run.runes, a) >= 2;
  return count(run.runes, a) >= 1 && count(run.runes, b) >= 1;
}

/** Combines 2 runes into a spell: the runes are used up and the spell joins your deck. */
export function craftSpell(run: RunState, a: string, b: string): { spell: CardDef; isNew: boolean } | null {
  if (!canCombine(run, a, b)) return null;
  const spell = spellFor(a, b)!;
  for (const r of [a, b]) {
    run.runes[r] -= 1;
    if (run.runes[r] <= 0) delete run.runes[r];
  }
  run.deck.push(spell.id);
  run.crafted = (run.crafted ?? 0) + 1;
  const isNew = discover(spell.id);
  if (isNew) run.discovered = [...(run.discovered ?? []), spell.id];
  return { spell, isNew };
}

/** True if any rune can be crafted or any two held runes can be combined. */
export function canCraftAnything(run: RunState): boolean {
  if (runRunes(run).some((r) => canCraftRune(run, r.id))) return true;
  const held = Object.keys(run.runes);
  return held.some((a) => held.some((b) => canCombine(run, a, b)));
}

export function addMaterials(run: RunState, ids: string[]): void {
  for (const id of ids) run.mats[id] = count(run.mats, id) + 1;
}

// ------------------------------------------------------------------ drops

/**
 * Rolls n materials. Each drop has a small chance to be House Thread (once you
 * have a house); otherwise it is a base material. Half the base drops go to the
 * rune you are closest to finishing, so a few fights always add up to a rune
 * (bad-luck protection, section 4.4).
 */
export function rollMaterials(run: RunState, n: number, r: () => number): string[] {
  const out: string[] = [];
  const pending: Record<string, number> = {};
  const total = (rune: string): number => runeMaterialCount(run, rune) + (pending[rune] ?? 0);
  for (let i = 0; i < n; i++) {
    if (run.house && r() < 0.12) {
      out.push(THREAD);
      continue;
    }
    let rune: string;
    const started = BASE_RUNES.filter((b) => total(b.id) % RUNE_COST !== 0).sort((a, b) => (total(b.id) % RUNE_COST) - (total(a.id) % RUNE_COST));
    if (started.length && r() < 0.5) rune = started[0].id;
    else rune = BASE_RUNES[Math.floor(r() * BASE_RUNES.length)].id;
    const kinds = materialsOf(rune);
    const m = kinds[Math.floor(r() * kinds.length)].id;
    pending[rune] = (pending[rune] ?? 0) + 1;
    out.push(m);
  }
  return out;
}

// ------------------------------------------------------------------ spellbook

const BOOK_KEY = 'peak-magic-spellbook-v1';
let memoryBook: string[] = [];

/** Every spell id you have ever crafted, across all runs. */
export function spellbook(): string[] {
  try {
    const raw = localStorage.getItem(BOOK_KEY);
    if (raw) {
      const b = JSON.parse(raw) as { spells?: string[] };
      if (Array.isArray(b.spells)) return b.spells;
    }
  } catch {
    /* no storage (tests, private mode): keep it in memory */
  }
  return memoryBook;
}

/** Adds a recipe to the spellbook. Returns true the first time. */
export function discover(id: string): boolean {
  const book = spellbook();
  if (book.includes(id)) return false;
  const next = [...book, id];
  memoryBook = next;
  try {
    localStorage.setItem(BOOK_KEY, JSON.stringify({ spells: next }));
  } catch {
    /* kept in memory only */
  }
  return true;
}

export function isDiscovered(id: string): boolean {
  return spellbook().includes(id);
}

/** For tests: forget every recipe. */
export function resetSpellbook(): void {
  memoryBook = [];
  try {
    localStorage.removeItem(BOOK_KEY);
  } catch {
    /* nothing stored */
  }
}
