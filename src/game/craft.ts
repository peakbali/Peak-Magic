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
import { GRAND_SPELLS, ORIGINS, SPELLS } from './data';
import type { CardDef } from './types';
import { copiesOf } from './copies';
import type { RunState } from './run';
import { buyRecipe, meta, ownsRecipe, recipeState, tallyOf, wandMod, type BuyState, type Meta } from './meta';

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

/** Materials a base rune takes for this run: 3, or 2 for a Runewright (origin mod rune_discount). */
export function runeCost(run: RunState): number {
  let off = 0;
  for (const e of ORIGINS[run.origin ?? '']?.effects ?? []) if (e.op === 'mod' && e.key === 'rune_discount') off += e.value ?? 0;
  return Math.max(1, RUNE_COST - off);
}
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
export const RARE_RUNES = RUNES.filter((r) => r.group === 'rare');

/** Rare runes (design doc 3.1): 2 of their own rare material + 1 Moonsilver. */
export const MOONSILVER = 'moonsilver';
export const RARE_MAIN: Record<string, string> = { time: 'hourglass_sand', void: 'starless_shard' };
export const RARE_MATS = ['hourglass_sand', 'starless_shard', MOONSILVER];

export function houseRune(house: string | undefined): RuneDef | undefined {
  return RUNES.find((r) => r.group === 'house' && r.house === house);
}

/** True for a house rune that is not your own house's (one The Borrowed Crest gave you). */
export function isBorrowed(run: RunState, rune: string): boolean {
  const r = RUNE_BY_ID[rune];
  return r?.group === 'house' && r.house !== run.house;
}

/** Other houses' runes you hold (The Borrowed Crest), in the order you got them. Each is good for one craft. */
export function borrowedRunes(run: RunState): RuneDef[] {
  return Object.keys(run.runes)
    .filter((id) => (run.runes[id] ?? 0) > 0 && isBorrowed(run, id))
    .map((id) => RUNE_BY_ID[id]);
}

/**
 * The runes of this run: the 8 base runes, your own house rune, Time and Void,
 * then any other house's rune you gained. Borrowed runes can be combined but
 * never crafted (House Thread only makes your own house's rune).
 */
export function runRunes(run: RunState): RuneDef[] {
  const h = houseRune(run.house);
  return [...BASE_RUNES, ...(h ? [h] : []), ...RARE_RUNES, ...borrowedRunes(run)];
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
  if (r.group === 'base') return Math.max(0, runeCost(run) - runeMaterialCount(run, rune));
  return Math.max(0, 2 - count(run.mats, RARE_MAIN[rune])) + Math.max(0, 1 - count(run.mats, MOONSILVER));
}

export function canCraftRune(run: RunState, rune: string): boolean {
  return !isBorrowed(run, rune) && runRunes(run).some((r) => r.id === rune) && runeMissing(run, rune) === 0;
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
    const loose = total % runeCost(run); // materials not part of a full set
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
  if (RUNE_BY_ID[rune].group === 'rare') {
    take(run, RARE_MAIN[rune], 2);
    take(run, MOONSILVER);
    used.push(RARE_MAIN[rune], RARE_MAIN[rune], MOONSILVER);
  } else if (RUNE_BY_ID[rune].group === 'house') {
    const spare = spareMaterial(run)!;
    take(run, THREAD, THREAD_COST);
    take(run, spare);
    used.push(THREAD, THREAD, spare);
  } else {
    for (let i = 0, n = runeCost(run); i < n; i++) {
      // use the kind you have more of first
      const m = materialsOf(rune).sort((a, b) => count(run.mats, b.id) - count(run.mats, a.id))[0];
      take(run, m.id);
      used.push(m.id);
    }
  }
  run.runes[rune] = count(run.runes, rune) + 1;
  const t = tallyOf(run);
  t.runes++;
  if (!t.kinds.includes(rune)) t.kinds.push(rune);
  return used;
}

export function canCombine(run: RunState, a: string, b: string): boolean {
  if (!spellFor(a, b)) return false;
  if (a === b) return count(run.runes, a) >= 2;
  return count(run.runes, a) >= 1 && count(run.runes, b) >= 1;
}

/** A freshly crafted spell joins the deck, led by the rune you put first (it goes on the Rune Trail). */
function addCrafted(run: RunState, spell: CardDef, lead: string): void {
  run.deck.push(spell.id);
  if (lead !== spell.runes![0]) copiesOf(run)[run.deck.length - 1].lead = lead;
}

/** Combines 2 runes into a spell led by `a`: the runes are used up and the spell joins your deck. */
export function craftSpell(run: RunState, a: string, b: string): { spell: CardDef; isNew: boolean } | null {
  if (!canCombine(run, a, b)) return null;
  const spell = spellFor(a, b)!;
  for (const r of [a, b]) {
    run.runes[r] -= 1;
    if (run.runes[r] <= 0) delete run.runes[r];
  }
  addCrafted(run, spell, a);
  run.crafted = (run.crafted ?? 0) + 1;
  noteMade(run, spell.id);
  const isNew = discover(spell.id);
  if (isNew) run.discovered = [...(run.discovered ?? []), spell.id];
  return { spell, isNew };
}

/** Different spells crafted this run (Alchemist's Day milestone). */
function noteMade(run: RunState, id: string): void {
  if (!(run.made ??= []).includes(id)) run.made.push(id);
  tallyOf(run).crafts = run.made.length;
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

// ------------------------------------------------------------------ season (4.2)

/**
 * Each run rolls a hidden season from its seed: 2 base runes are plentiful
 * (2.5x as likely to drop), 2 are scarce (0.4x) and 1 material never drops and
 * is never sold. The other material of that rune still works, so no rune is
 * ever locked. House Thread and the rare materials are never affected.
 */
export interface Season {
  plenty: string[];
  scarce: string[];
  missing: string;
}

export const SEASON = { plenty: 2.5, scarce: 0.4 };

export function rollSeason(r: () => number): Season {
  const runes = BASE_RUNES.map((b) => b.id).sort(() => r() - 0.5);
  const missingRune = runes[4 + Math.floor(r() * 4)]; // one of the normal runes
  const kinds = materialsOf(missingRune);
  return { plenty: runes.slice(0, 2), scarce: runes.slice(2, 4), missing: kinds[Math.floor(r() * kinds.length)].id };
}

/** How likely a base material is to drop this run (0 = never). */
export function matWeight(run: RunState, mat: string): number {
  const s = run.season;
  const m = MAT_BY_ID[mat];
  if (!s || !m) return 1;
  if (mat === s.missing) return 0;
  if (s.plenty.includes(m.rune)) return SEASON.plenty;
  if (s.scarce.includes(m.rune)) return SEASON.scarce;
  return 1;
}

/** Base materials that can drop this run (from the given runes), with their weights. */
export function materialPool(run: RunState, runes: string[] = BASE_RUNES.map((b) => b.id)): [string, number][] {
  const out: [string, number][] = [];
  for (const rune of runes) for (const m of materialsOf(rune)) {
    const w = matWeight(run, m.id);
    if (w > 0) out.push([m.id, w]);
  }
  return out;
}

export function pickWeighted<T>(items: [T, number][], r: () => number): T {
  const total = items.reduce((n, [, w]) => n + w, 0);
  let x = r() * total;
  for (const [it, w] of items) {
    x -= w;
    if (x < 0) return it;
  }
  return items[items.length - 1][0];
}

// ------------------------------------------------------------------ drops

/**
 * Rolls n materials, weighted by the season. Each drop has a small chance to be
 * House Thread (once you have a house). `runes` limits the drops to those runes
 * (a gathering spot gives the materials of its 2 runes).
 */
export function rollMaterials(run: RunState, n: number, r: () => number, runes?: string[]): string[] {
  const out: string[] = [];
  const pool = materialPool(run, runes);
  for (let i = 0; i < n; i++) {
    if (!runes && run.house && r() < 0.12) out.push(THREAD);
    else if (pool.length) out.push(pickWeighted(pool, r));
  }
  return out;
}

/**
 * A rare material from an elite or boss: Moonsilver once you have 2 of a rare
 * kind but none, otherwise Hourglass Sand or Starless Shard (Moonsilver less often).
 */
export function rollRare(run: RunState, r: () => number): string {
  const moon = count(run.mats, MOONSILVER);
  if (!moon && Object.values(RARE_MAIN).some((m) => count(run.mats, m) >= 2)) return MOONSILVER;
  // lean toward the kind you already started
  const w = (m: string): number => 2 + count(run.mats, m);
  return pickWeighted([[RARE_MAIN.time, w(RARE_MAIN.time)], [RARE_MAIN.void, w(RARE_MAIN.void)], [MOONSILVER, moon ? 0.5 : 1.5]], r);
}

/** The base rune you are closest to finishing (most materials toward the next one). */
export function closestRune(run: RunState, extra: string[] = []): string {
  const cost = runeCost(run);
  const tally = (rune: string): number => runeMaterialCount(run, rune) + extra.filter((m) => MAT_BY_ID[m]?.rune === rune).length;
  let best = BASE_RUNES[0].id;
  let bestN = -1;
  for (const b of BASE_RUNES) {
    const n = tally(b.id) % cost;
    // ties go to the more plentiful rune this season
    const score = n * 10 + (run.season?.plenty.includes(b.id) ? 1 : 0);
    if (score > bestN) {
      bestN = score;
      best = b.id;
    }
  }
  return best;
}

/** Materials that would finish the given rune, avoiding this season's missing one. */
export function topUp(run: RunState, rune: string, extra: string[] = []): string[] {
  const have = runeMaterialCount(run, rune) + extra.filter((m) => MAT_BY_ID[m]?.rune === rune).length;
  const cost = runeCost(run);
  const need = (cost - (have % cost)) % cost || cost;
  const kind = materialsOf(rune).find((m) => matWeight(run, m.id) > 0) ?? materialsOf(rune)[0];
  return Array.from({ length: need }, () => kind.id);
}

function canMakeBaseRune(run: RunState, extra: string[]): boolean {
  return BASE_RUNES.some((b) => runeMaterialCount(run, b.id) + extra.filter((m) => MAT_BY_ID[m]?.rune === b.id).length >= runeCost(run));
}

/**
 * Gives materials from a node and applies the safety nets of section 4.4.
 * - Dry streak: after 3 nodes in a row that left you unable to craft a base
 *   rune, this drop also finishes the rune you are closest to.
 * - Opening guarantee: at the end of step 3 (`opening`), you can always craft
 *   at least 1 base rune (or already hold one).
 * Returns every material given, and the rune a top-up went to (if any).
 */
export function giveMaterials(run: RunState, mats: string[], opening = false): { mats: string[]; toppedUp?: string } {
  const out = [...mats];
  let toppedUp: string | undefined;
  const holdsBase = BASE_RUNES.some((b) => (run.runes[b.id] ?? 0) > 0);
  if (!canMakeBaseRune(run, out) && ((run.dry ?? 0) >= 3 || (opening && !holdsBase))) {
    toppedUp = closestRune(run, out);
    out.push(...topUp(run, toppedUp, out));
  }
  addMaterials(run, out);
  run.dry = canMakeBaseRune(run, []) ? 0 : (run.dry ?? 0) + 1;
  return { mats: out, toppedUp };
}

// ------------------------------------------------------------------ gathering (4.3)

export interface SpotDef {
  id: string;
  runes: [string, string];
  verb: string;
  /** Act 1 (kitchen) skin. */
  name: string;
  flavor: string;
}

export const SPOTS: Record<string, SpotDef> = {
  tree: { id: 'tree', runes: ['life', 'air'], verb: 'Chop', name: 'Kitchen Apple Tree', flavor: 'An old apple tree grows right up through the kitchen floor.' },
  ore: { id: 'ore', runes: ['earth', 'fire'], verb: 'Mine', name: 'Coal Hearth', flavor: 'Glowing coal and iron seams poke out of the sooty bricks.' },
  pond: { id: 'pond', runes: ['water', 'shadow'], verb: 'Fish', name: 'Washing-up Sink', flavor: 'Something splashes in the dark, soapy water.' },
  bookshelf: { id: 'bookshelf', runes: ['mind', 'light'], verb: 'Search', name: 'Recipe Shelf', flavor: 'Old recipe books, jars and a honey pot that glows.' },
};

/**
 * Each year reskins the 4 spots (design doc 4.3): Year 1 kitchen, Year 2
 * library (Forbidden Wing), Year 3 forest. Same runes, new name and look.
 */
export const SPOT_SKINS: Record<number, Record<string, { name: string; flavor: string }>> = {
  2: {
    tree: { name: 'Pressed-Flower Atlas', flavor: 'A giant herbarium whose dried leaves still rustle in a breeze nobody feels.' },
    ore: { name: 'Sealing-Wax Furnace', flavor: 'A little stove for melting wax seals, its bricks crusted with glowing drips.' },
    pond: { name: 'Spilled Inkwell', flavor: 'A pool of ink as deep as a well. Something blinks back from inside.' },
    bookshelf: { name: 'Restricted Shelf', flavor: 'Chained books mutter in their sleep. Some of them glow.' },
  },
  3: {
    tree: { name: 'Whispering Oak', flavor: 'An ancient oak with a face in its bark. Acorns fall when you knock.' },
    ore: { name: 'Glowstone Outcrop', flavor: 'Warm red stones push up through the moss, humming softly.' },
    pond: { name: 'Moonlit Pool', flavor: 'A still forest pool. Shadows swim under the reflection of the moon.' },
    bookshelf: { name: 'Hermit\'s Hollow Log', flavor: 'A fallen log stuffed with mouldy books and candle stubs.' },
  },
};

/** A spot as it looks in a given year. */
export function spotIn(id: string, act = 1): SpotDef {
  const base = SPOTS[id] ?? SPOTS.tree;
  return { ...base, ...(SPOT_SKINS[act]?.[id] ?? {}) };
}

/** Gathering yield: Year 1 2 to 4, Year 2 3 to 5, Year 3 4 to 6. Half a bar adds 1, a full bar adds 2. */
export const GATHER = { base: 2, taps: 24, seconds: 5, sparkle: 3 };

export function gatherYield(fill: number, act = 1): number {
  return GATHER.base + Math.max(0, Math.min(3, act) - 1) + (fill >= 0.5 ? 1 : 0) + (fill >= 1 ? 1 : 0);
}

// ------------------------------------------------------------------ spellbook

const BOOK_KEY = 'peak-magic-spellbook-v1';

/** Clue levels for a Grand Spell (5.4): hint names 1 rune, riddle gives all 3 traits, recipe is the full answer. */
export type ClueLevel = 'hint' | 'riddle' | 'recipe';
const CLUE_RANK: Record<ClueLevel, number> = { hint: 1, riddle: 2, recipe: 3 };

/** What the spellbook keeps forever: discovered spells, Grand Spell clues and known duds. */
export interface Book {
  spells: string[];
  clues: Record<string, ClueLevel>;
  duds: string[];
}

let memoryBook: Book = { spells: [], clues: {}, duds: [] };

/** Practice (the ?craft test page): an empty spellbook kept in memory, so the player's own is neither read nor changed. */
let practice = false;
export function practiceBook(): void {
  practice = true;
  memoryBook = { spells: [], clues: {}, duds: [] };
}

export function practicing(): boolean {
  return practice;
}

export function book(): Book {
  try {
    const raw = practice ? null : localStorage.getItem(BOOK_KEY);
    if (raw) {
      const b = JSON.parse(raw) as Partial<Book>;
      if (Array.isArray(b.spells)) return { spells: b.spells, clues: b.clues ?? {}, duds: liveDuds(b.duds ?? []) };
    }
  } catch {
    /* no storage (tests, private mode): keep it in memory */
  }
  return { ...memoryBook, duds: liveDuds(memoryBook.duds) };
}

/**
 * Saved duds are only trusted while they are still duds. A mix tried before an
 * update that later made it a Grand Spell recipe must be tryable again, so any
 * stored dud that is now a real recipe is dropped when the book is read.
 */
function liveDuds(duds: string[]): string[] {
  return duds.filter((k) => !GRAND_BY_KEY[k]);
}

function saveBook(b: Book): void {
  memoryBook = b;
  if (practice) return;
  try {
    localStorage.setItem(BOOK_KEY, JSON.stringify(b));
  } catch {
    /* kept in memory only */
  }
}

/** Every spell id you have ever crafted, across all runs. */
export function spellbook(): string[] {
  return book().spells;
}

/** Adds a recipe to the spellbook. Returns true the first time. */
export function discover(id: string): boolean {
  const b = book();
  if (b.spells.includes(id)) return false;
  saveBook({ ...b, spells: [...b.spells, id] });
  return true;
}

export function isDiscovered(id: string): boolean {
  return spellbook().includes(id);
}

/** For tests: forget every recipe. */
export function resetSpellbook(): void {
  memoryBook = { spells: [], clues: {}, duds: [] };
  try {
    localStorage.removeItem(BOOK_KEY);
  } catch {
    /* nothing stored */
  }
}

// ------------------------------------------------------------------ Grand Spells, duds and clues (5.4)

export function tripleKey(rs: string[]): string {
  return [...rs].sort((x, y) => order(x) - order(y)).join('+');
}

export const GRAND_BY_KEY: Record<string, CardDef> = Object.fromEntries(GRAND_SPELLS.map((g) => [tripleKey(g.runes!), g]));

export function grandFor(rs: string[]): CardDef | undefined {
  return GRAND_BY_KEY[tripleKey(rs)];
}

export function isKnownDud(rs: string[]): boolean {
  if (grandFor(rs)) return false;
  return book().duds.includes(tripleKey(rs));
}

/** True if you hold the 3 runes (counting repeats). */
export function canCombine3(run: RunState, rs: string[]): boolean {
  if (rs.length !== 3) return false;
  const need: Record<string, number> = {};
  for (const r of rs) need[r] = (need[r] ?? 0) + 1;
  return Object.entries(need).every(([r, n]) => count(run.runes, r) >= n);
}

/** Why a "once per run" Grand Spell can't be crafted now: it was cast this run, or one is already in the deck. */
export function onceBlocked(run: RunState, g: CardDef | undefined): 'used' | 'owned' | null {
  if (!g?.keywords.includes('once_per_run')) return null;
  return run.spent?.includes(g.id) ? 'used' : run.deck.includes(g.id) ? 'owned' : null;
}

export type TripleResult = { spell: CardDef; isNew: boolean } | { dud: true; back: string; refund?: boolean };

/**
 * You know a Grand Spell's recipe (its 3 runes) once you have crafted it,
 * bought it in the Store, or been given the full answer by a clue. A known
 * recipe is never sold to you again: the Store recipe is only a shortcut to
 * skip guessing duds.
 */
export function knowsRecipe(id: string): boolean {
  return ownsRecipe(id) || isDiscovered(id) || clueFor(id) === 'recipe';
}

/** Every spell you know: the ones you have crafted, plus Grand Spells whose recipe you bought or got from a clue. */
export function knownSpells(): string[] {
  const b = book(); // read each save once, not once per spell
  const bought = meta().recipes;
  return [...new Set([...b.spells, ...GRAND_SPELLS.map((g) => g.id).filter((id) => bought.includes(id) || b.clues[id] === 'recipe')])];
}

/** Store state of a Grand Spell recipe: 'owned' (shown as Known) once you know it by any route. */
export function grandRecipeState(id: string, m: Meta = meta()): BuyState {
  return recipeState(id, knowsRecipe(id), m);
}

/** Buys a Grand Spell recipe. Refused (and no COIN taken) when you already know it. */
export function buyGrandRecipe(id: string): boolean {
  return buyRecipe(id, knowsRecipe(id));
}

/**
 * Combines 3 runes. A real recipe makes a Grand Spell (all 3 runes used),
 * whether or not you bought it: finding the mix yourself is the long way round.
 * Anything else is a dud: two runes are used up and one comes back (your
 * house rune if it was in the mix, else the last one), and the mix is saved as
 * a known dud so it is never wasted twice.
 */
export function craftTriple(run: RunState, rs: string[]): TripleResult | null {
  if (!canCombine3(run, rs)) return null;
  const g = grandFor(rs);
  if (onceBlocked(run, g)) return null;
  const use = (r: string): void => {
    run.runes[r] -= 1;
    if (run.runes[r] <= 0) delete run.runes[r];
  };
  if (g) {
    run.triedTriple = true;
    for (const r of rs) use(r);
    addCrafted(run, g, rs[0]);
    run.crafted = (run.crafted ?? 0) + 1;
    noteMade(run, g.id);
    const isNew = discover(g.id);
    if (isNew) run.discovered = [...(run.discovered ?? []), g.id];
    // the full recipe is now known
    addClue(g.id, 'recipe');
    return { spell: g, isNew };
  }
  const b = book();
  const key = tripleKey(rs);
  if (!b.duds.includes(key)) saveBook({ ...b, duds: [...b.duds, key] });
  // Elm Wand: the first 3-rune attempt of the run gives every rune back
  if (wandMod(run, 'dud_refund') && !run.triedTriple) {
    run.triedTriple = true;
    return { dud: true, back: rs[2], refund: true };
  }
  run.triedTriple = true;
  const back = rs.find((r) => RUNE_BY_ID[r]?.group === 'house') ?? rs[2];
  const gone = [...rs];
  gone.splice(gone.indexOf(back), 1);
  for (const r of gone) use(r);
  return { dud: true, back };
}

export function clueFor(id: string): ClueLevel | undefined {
  return book().clues[id];
}

/** Raises the clue you hold for a Grand Spell (never lowers it). Returns true if it went up. */
export function addClue(id: string, level: ClueLevel): boolean {
  const b = book();
  const cur = b.clues[id];
  if (cur && CLUE_RANK[cur] >= CLUE_RANK[level]) return false;
  saveBook({ ...b, clues: { ...b.clues, [id]: level } });
  return true;
}

/** Grand Spells this run's runes can make (base runes plus your house rune). */
export function reachableGrands(run: RunState): CardDef[] {
  const ok = new Set(runRunes(run).map((r) => r.id));
  return GRAND_SPELLS.filter((g) => g.runes!.every((r) => ok.has(r)));
}

/**
 * An event gives a clue: picks a Grand Spell you can reach this run whose clue
 * is below `level`, preferring ones you know least about. Returns it, or
 * undefined when you already know them all.
 */
export function giveClue(run: RunState, level: ClueLevel, r: () => number): { id: string; level: ClueLevel } | undefined {
  const rank = (id: string): number => {
    const c = clueFor(id);
    return c ? CLUE_RANK[c] : 0;
  };
  const pool = reachableGrands(run).filter((g) => !knowsRecipe(g.id) && rank(g.id) < CLUE_RANK[level]);
  if (!pool.length) return undefined;
  const low = Math.min(...pool.map((g) => rank(g.id)));
  const best = pool.filter((g) => rank(g.id) === low);
  const g = best[Math.floor(r() * best.length)];
  addClue(g.id, level);
  return { id: g.id, level };
}

/** The words a clue shows in the spellbook. */
export function clueText(id: string, level: ClueLevel | undefined = clueFor(id)): string {
  const g = GRAND_SPELLS.find((x) => x.id === id);
  if (!g || !level) return '';
  const rs = g.runes!.map((r) => RUNE_BY_ID[r]);
  if (level === 'recipe') return rs.map((r) => r.name).join(' + ');
  if (level === 'riddle' && new Set(g.runes).size === 1) return `Pure ${rs[0].trait}, three times over`;
  if (level === 'riddle') return `Something of ${rs.map((r) => r.trait).join(', ').replace(/, ([^,]*)$/, ' and $1')}`;
  return `Needs ${rs[0].name}, and two runes more`;
}

// ------------------------------------------------------------------ event traits (8)

/** Event traits a spell carries: the traits of its runes (a self-pair carries one, strong). */
export function spellTraits(spell: CardDef): string[] {
  return [...new Set((spell.runes ?? []).map((r) => RUNE_BY_ID[r]?.trait).filter((t): t is string => !!t))];
}

/**
 * Crafts every rune you have materials for, until nothing more can be made.
 * Order: base runes first (each uses only its own materials), then Time and
 * Void taking turns (they share Moonsilver), then your house rune last, so its
 * spare base material only ever comes from leftovers and breaks no base set.
 * Returns how many of each rune were made, in crafting order.
 */
export function craftAllRunes(run: RunState): Record<string, number> {
  const made: Record<string, number> = {};
  const add = (id: string): boolean => {
    if (!craftRune(run, id)) return false;
    made[id] = (made[id] ?? 0) + 1;
    return true;
  };
  for (const r of BASE_RUNES) while (canCraftRune(run, r.id)) add(r.id);
  let more = true;
  while (more) {
    more = false;
    for (const r of RARE_RUNES) if (canCraftRune(run, r.id)) more = add(r.id) || more;
  }
  const h = houseRune(run.house);
  if (h) while (canCraftRune(run, h.id)) add(h.id);
  return made;
}

/** True when at least one rune can be crafted now (Craft all shows only then). */
export function anyRuneReady(run: RunState): boolean {
  return runRunes(run).some((r) => canCraftRune(run, r.id));
}
