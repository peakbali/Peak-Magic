// Story layer (data/story.json, design/peak-magic-story-dialogue-v1.docx).
// Text only: picking a storyline or reading its lines never touches the run's
// own random numbers, deck, HP or rewards.

import storyJson from '../../data/story.json';
import { rng } from './engine';
import { ORIGINS } from './data';

export interface StoryLineDef {
  who: string;
  text: string;
  /** A picture shown above the chat box from this line on (public/art/backgrounds/<img>.webp). */
  img?: string;
  if?: { house?: string; origin?: string };
  else?: string;
}

interface Storyline {
  id: string;
  title: string;
  weight: number;
  affinity: string[];
  slots: Record<string, string[]>;
  head_y1: Record<string, string>;
  scenes: Record<string, StoryLineDef[]>;
  boss: Record<string, string[]>;
}

interface StoryData {
  school: string;
  characters: Record<string, { name: string; voice: string; quips: Record<string, string> }>;
  heads: Record<string, { name: string; proud: string }>;
  origin_lines: Record<string, { y1: string; end: string }>;
  storylines: Storyline[];
  monologues: Record<string, string[][]>;
  hollow_door: HollowDoor;
}

/** The Hollow Door story (design/peak-magic-story-hollow-door-v1.docx). */
interface HollowDoor {
  hints: Record<string, StoryLineDef[]>;
  door_break: StoryLineDef[];
  corrupted: {
    slots: Record<string, string[]>;
    intro: StoryLineDef[];
    year1: StoryLineDef[];
    year2: StoryLineDef[];
    year3: StoryLineDef[];
    finale_before: StoryLineDef[];
    finale_after: StoryLineDef[];
    choice: { seal: string; wake: string };
    end_seal: StoryLineDef[];
    end_wake: StoryLineDef[];
    end_dawn: StoryLineDef[];
    monologues: Record<string, string[][]>;
    boss: Record<string, string[]>;
  };
}

/** The storyline id of Corrupted runs (its scenes live in story.json hollow_door.corrupted). */
export const CORRUPTED_STORY = 'corrupted';

export const STORY = storyJson as unknown as StoryData;
export const HOUSE_IDS = ['griffindale', 'ravencrest', 'huffleball', 'slytherwyn'];

/** The storyline a run follows, saved in the run. */
export interface RunStory {
  id: string;
  /** Story role -> portrait face id. */
  cast: Record<string, string>;
  /** The three houses that are not the player's, shuffled ({otherHouse1..3}). */
  others: string[];
  /** Scenes already played this run (year1, year2, year3, finale_before, finale_after). */
  seen: string[];
}

/** Who a story needs to know about the player. */
export interface StoryPlayer {
  origin?: string;
  face?: string;
  house?: string;
}

export type SceneKey = 'year1' | 'year2' | 'year3' | 'finale_before' | 'finale_after';

/** One chat box, ready to draw. */
export interface StoryBox {
  /** oneiros: the voice from the Door (no portrait, a dark shimmering box). */
  kind: 'narrator' | 'player' | 'cast' | 'head' | 'enemy' | 'oneiros';
  name: string;
  /** Portrait face id (player and cast). */
  face?: string;
  /** House id (head: shows the crest). */
  house?: string;
  /** Enemy id (enemy art). */
  enemy?: string;
  /** Dreaming Cleverdore: his dream portrait with a purple glow. */
  dream?: boolean;
  /** A picture filling the screen behind the chat box from this box on. */
  img?: string;
  text: string;
}

const LAST_KEY = 'peakMagic.lastStory';

/** The storyline of the previous run (never picked twice in a row). */
export function lastStory(): string | undefined {
  try {
    return localStorage.getItem(LAST_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function rememberStory(id: string): void {
  try {
    localStorage.setItem(LAST_KEY, id);
  } catch {
    /* storage blocked */
  }
}

export function storyline(id: string): Storyline | undefined {
  return STORY.storylines.find((s) => s.id === id);
}

/** Every portrait face id in the game, in origin order. */
function allFaces(): string[] {
  return Object.values(ORIGINS).flatMap((o) => o.faces);
}

function originOfFace(face: string): string | undefined {
  return Object.entries(ORIGINS).find(([, o]) => o.faces.includes(face))?.[0];
}

/**
 * Picks this run's storyline and cast. Uses its own random numbers from the
 * seed, so the run's map, fights and rewards come out the same either way.
 */
export function pickStory(seed: number, p: StoryPlayer, last?: string): RunStory {
  const r = rng((seed ^ 0x5701e7) >>> 0);
  const pool = STORY.storylines.filter((s) => s.id !== last);
  const weightOf = (s: Storyline): number => s.weight * (p.origin && s.affinity.includes(p.origin) ? 2 : 1);
  let roll = r() * pool.reduce((a, s) => a + weightOf(s), 0);
  let pick = pool[pool.length - 1];
  for (const s of pool) {
    roll -= weightOf(s);
    if (roll < 0) {
      pick = s;
      break;
    }
  }
  const { cast, others } = pickCast(r, pick.slots, p);
  return { id: pick.id, cast, others, seen: [] };
}

/** A cast for these story slots (never the player's own face) and the other three houses, shuffled. */
function pickCast(r: () => number, slots: Record<string, string[]>, p: StoryPlayer): { cast: Record<string, string>; others: string[] } {
  const used = new Set<string>(p.face ? [p.face] : []);
  const cast: Record<string, string> = {};
  for (const [slot, cands] of Object.entries(slots)) {
    let free = cands.filter((f) => !used.has(f));
    // nobody left for this role: any unused face from another origin
    if (!free.length) free = allFaces().filter((f) => !used.has(f) && originOfFace(f) !== p.origin);
    const face = free[Math.floor(r() * free.length)];
    cast[slot] = face;
    used.add(face);
  }
  const others = HOUSE_IDS.filter((h) => h !== p.house);
  for (let i = others.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [others[i], others[j]] = [others[j], others[i]];
  }
  return { cast, others };
}

/** A Corrupted run's story: its own cast (friend, seer, ghostwise), from the seed. */
export function pickCorruptedStory(seed: number, p: StoryPlayer): RunStory {
  const r = rng((seed ^ 0x0de105) >>> 0);
  return { id: CORRUPTED_STORY, ...pickCast(r, STORY.hollow_door.corrupted.slots, p), seen: [] };
}

/** The run's story, picked (and remembered for the next run) the first time it is needed. */
export function ensureStory(run: StoryPlayer & { seed: number; story?: RunStory; corrupted?: boolean }): RunStory {
  if (run.corrupted) {
    if (run.story?.id !== CORRUPTED_STORY) run.story = pickCorruptedStory(run.seed, run);
    return run.story;
  }
  if (!run.story || !storyline(run.story.id)) {
    run.story = pickStory(run.seed, run, lastStory());
    rememberStory(run.story.id);
  }
  return run.story;
}

export function houseName(id?: string): string {
  return id ? id.charAt(0).toUpperCase() + id.slice(1) : '';
}

function playerName(p: StoryPlayer): string {
  const o = p.origin ? ORIGINS[p.origin] : undefined;
  const n = p.face ? o?.portraits?.[p.face]?.name : undefined;
  return n ?? 'You';
}

/** Fills the tokens in one line for this speaker. */
export function fillText(text: string, story: RunStory, p: StoryPlayer, speakerFace?: string): string {
  const s = storyline(story.id);
  const full = playerName(p);
  const head = p.house ? STORY.heads[p.house] : undefined;
  const lines = p.origin ? STORY.origin_lines[p.origin] : undefined;
  const map: Record<string, string> = {
    player: full,
    playerFirst: full.split(' ')[0],
    house: houseName(p.house),
    head_y1: (p.house && s?.head_y1[p.house]) || '',
    head_proud: head?.proud ?? '',
    origin_y1: lines?.y1 ?? '',
    origin_end: lines?.end ?? '',
    otherHouse1: houseName(story.others[0]),
    otherHouse2: houseName(story.others[1]),
    otherHouse3: houseName(story.others[2]),
  };
  // the tokens a token brings in ({head_y1} can say {house}) are filled too
  for (let pass = 0; pass < 2; pass++) {
    text = text.replace(/\{(quip:)?([a-zA-Z0-9_]+)\}/g, (all, quip: string | undefined, key: string) => {
      if (quip) return (speakerFace && STORY.characters[speakerFace]?.quips[key]) || '';
      return map[key] ?? all;
    });
  }
  return text.replace(/\s+/g, ' ').trim();
}

function pickText(l: StoryLineDef, p: StoryPlayer): string {
  if (!l.if) return l.text;
  const ok = (!l.if.house || l.if.house === p.house) && (!l.if.origin || l.if.origin === p.origin);
  return ok ? l.text : (l.else ?? '');
}

/** One storyline line as a chat box. */
function toBox(l: StoryLineDef, story: RunStory, p: StoryPlayer): StoryBox | null {
  const raw = pickText(l, p);
  if (!raw) return null;
  const who = l.who;
  let box: StoryBox;
  if (who === 'narrator') box = { kind: 'narrator', name: '', text: '' };
  else if (who === 'player') box = { kind: 'player', name: playerName(p), face: p.face, text: '' };
  else if (who === 'head') box = { kind: 'head', name: (p.house && STORY.heads[p.house]?.name) || 'Professor', house: p.house, text: '' };
  else if (who === 'oneiros') box = { kind: 'oneiros', name: 'Oneiros', text: '' };
  else if (who === 'cleverdore_dream') box = { kind: 'enemy', name: 'Dreaming Cleverdore', enemy: 'cleverdore', dream: true, text: '' };
  else if (story.cast[who]) box = { kind: 'cast', name: STORY.characters[story.cast[who]]?.name ?? who, face: story.cast[who], text: '' };
  else box = { kind: 'enemy', name: who === 'cleverdore' ? 'Headmaster Cleverdore' : who, enemy: who, text: '' };
  box.text = fillText(raw, story, p, box.face);
  if (l.img) box.img = l.img;
  return box.text ? box : null;
}

function linesToBoxes(lines: StoryLineDef[] | undefined, story: RunStory, p: StoryPlayer): StoryBox[] {
  return (lines ?? []).map((l) => toBox(l, story, p)).filter((b): b is StoryBox => !!b);
}

/** A Portal scene after a normal win: 'first', '75', '50', '25', '10' (hints) or 'door_break'. */
export function portalBoxes(key: string, story: RunStory, p: StoryPlayer): StoryBox[] {
  const hd = STORY.hollow_door;
  return linesToBoxes(key === 'door_break' ? hd.door_break : hd.hints[key], story, p);
}

export type CorruptedKey = 'intro' | 'end_seal' | 'end_wake' | 'end_dawn';

/** One of the Corrupted scenes that are not year or Graduation scenes (intro, endings). */
export function corruptedBoxes(key: CorruptedKey, story: RunStory, p: StoryPlayer): StoryBox[] {
  return linesToBoxes(STORY.hollow_door.corrupted[key], story, p);
}

/** The two buttons after Dreaming Cleverdore. */
export function endingChoice(): { seal: string; wake: string } {
  return STORY.hollow_door.corrupted.choice;
}

/** Every picture a list of boxes shows. */
export function boxImages(boxes: StoryBox[]): string[] {
  return [...new Set(boxes.map((b) => b.img).filter((x): x is string => !!x))];
}

/** A scene of the run's storyline, ready to draw (empty if the storyline has none). */
export function sceneBoxes(story: RunStory, key: SceneKey, p: StoryPlayer): StoryBox[] {
  if (story.id === CORRUPTED_STORY) return linesToBoxes(STORY.hollow_door.corrupted[key], story, p);
  const s = storyline(story.id);
  return (s?.scenes[key] ?? []).map((l) => toBox(l, story, p)).filter((b): b is StoryBox => !!b);
}

/** The scene that opens a year (Graduation has none: its scene plays at Cleverdore). */
export function yearScene(act: number): SceneKey | null {
  return act >= 1 && act <= 3 ? (`year${act}` as SceneKey) : null;
}

/** Lines in (brackets) are told by the narrator. */
function monoBoxes(lines: string[], enemyId: string, enemyName: string, story: RunStory | undefined, p: StoryPlayer): StoryBox[] {
  return lines.map((t) => {
    const text = story ? fillText(t, story, p) : t;
    return /^\(.*\)$/.test(t.trim())
      ? { kind: 'narrator' as const, name: '', text: text.replace(/^\(|\)$/g, '') }
      : { kind: 'enemy' as const, name: enemyName, enemy: enemyId, text };
  });
}

/**
 * After beating an elite or a Year boss: a boss says the storyline's line for
 * it (else its default); an elite says one of its lines at random.
 */
export function afterFight(enemyId: string, enemyName: string, story: RunStory | undefined, p: StoryPlayer, seed: number): StoryBox[] {
  const dream = story?.id === CORRUPTED_STORY ? STORY.hollow_door.corrupted : undefined;
  const own = dream ? dream.boss[enemyId] : story ? storyline(story.id)?.boss[enemyId] : undefined;
  if (own?.length) return monoBoxes(own, enemyId, enemyName, story, p);
  const opts = (dream ? dream.monologues : STORY.monologues)[enemyId];
  if (!opts?.length) return [];
  const r = rng((seed ^ 0x3a11) >>> 0);
  return monoBoxes(opts[Math.floor(r() * opts.length)], enemyId, enemyName, story, p);
}
