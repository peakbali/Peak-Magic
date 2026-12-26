import cardsJson from '../../data/cards.json';
import enemiesJson from '../../data/enemies.json';
import statusesJson from '../../data/statuses.json';
import keywordsJson from '../../data/keywords.json';
import configJson from '../../data/config.json';
import relicsJson from '../../data/relics.json';
import eventsJson from '../../data/events.json';
import quizJson from '../../data/quiz.json';
import housesJson from '../../data/houses.json';
import spellsJson from '../../data/spells.json';
import grandJson from '../../data/grand_spells.json';
import originsJson from '../../data/origins.json';
import familiarsJson from '../../data/familiars.json';
import originCardsJson from '../../data/origin_cards.json';
import cardNumbersJson from '../../data/card_numbers.json';
import familiarNumbersJson from '../../data/familiar_numbers.json';
import { HOUSE_CARDS, type OriginUnlock } from './meta';
import { evolveCard, growCard, joinId, nextTag, splitId, stepsFor } from './evolve';
import type { CardDef, EnemyDef, EventDef, FamiliarDef, FamiliarStage, GameConfig, KeywordDef, Op, RelicDef, StatusDef } from './types';

/** The 36 familiars (data/familiars.json), in list order. */
export const FAMILIARS: FamiliarDef[] = (familiarsJson as unknown as { familiars: FamiliarDef[] }).familiars;
export const FAMILIAR_BY_ID: Record<string, FamiliarDef> = Object.fromEntries(FAMILIARS.map((f) => [f.id, f]));

/**
 * A familiar at an evolution stage: the base def with PRO (stage 1) and then
 * MAX (stage 2) merged over it. Unknown ids give null.
 */
export function familiarAt(id: string, stage: FamiliarStage = 0): FamiliarDef | null {
  const f = FAMILIAR_BY_ID[id];
  if (!f) return null;
  let d: FamiliarDef = { ...f, stage: 0 };
  if (stage >= 1 && f.pro) d = { ...d, ...f.pro, stage: 1 };
  if (stage >= 2 && f.max) d = { ...d, ...f.max, stage: 2 };
  return d;
}

const FAMILIAR_NO: Record<string, number> = Object.fromEntries(familiarNumbersJson.forms.map((f) => [`${f.id}:${f.stage}`, f.no]));
/** The serial number of a familiar's form ("F001"), each form has its own; empty if it has none yet. */
export function familiarSerial(id: string, stage: number = 0): string {
  const no = FAMILIAR_NO[`${id}:${stage}`];
  return no ? `F${String(no).padStart(3, '0')}` : '';
}

export const CARDS: CardDef[] = cardsJson as unknown as CardDef[];
/** Crafted spells (v6): cards made from 2 runes. Not in CARDS, so they never show up as random rewards. */
export const SPELLS: CardDef[] = (spellsJson as unknown as CardDef[]).map((s) => ({ ...s, rarity: 'spell' }));
/** Grand Spells (v6 5.4): cards made from 3 runes. */
export const GRAND_SPELLS: CardDef[] = (grandJson as unknown as CardDef[]).map((s) => ({ ...s, rarity: 'spell' }));
// Extra house starter cards from the Store (meta.ts). Not in CARDS, so they never show up as random rewards.
export { HOUSE_CARDS };
/** Origin cards: 3 per origin, in the starting deck (run.ts). Not in CARDS, so never random rewards. */
export const ORIGIN_CARDS: CardDef[] = (originCardsJson as unknown as { cards: CardDef[] }).cards;
/** The 3 cards of an origin, in list order. */
export function originCards(origin: string | undefined): CardDef[] {
  return origin ? ORIGIN_CARDS.filter((c) => c.origin === origin) : [];
}
/** Extra copies of the portrait's own card in the starting deck (3 in all). */
export const SIGNATURE_EXTRA = 2;
/** The origin cards a run starts with: 1 of each, plus SIGNATURE_EXTRA more of the portrait's own card. */
export function originStartCards(origin: string | undefined, face: string | undefined): string[] {
  const ids = originCards(origin).map((c) => c.id);
  const own = face ? ORIGINS[origin ?? '']?.portraits?.[face]?.card : undefined;
  return own && ids.includes(own) ? [...ids, ...Array(SIGNATURE_EXTRA).fill(own)] : ids;
}
export const CARD_BY_ID: Record<string, CardDef> = Object.fromEntries([...CARDS, ...SPELLS, ...GRAND_SPELLS, ...HOUSE_CARDS, ...ORIGIN_CARDS].map((c) => [c.id, c]));

const CARD_NO: Record<string, number> = Object.fromEntries(cardNumbersJson.cards.map((c) => [c.id, c.no]));
/** A card's serial number ("#001"), the same at every level; empty for cards that are not in the game yet. */
export function cardSerial(id: string): string {
  const no = CARD_NO[id.split(/[@~+]/)[0]];
  return no ? `#${String(no).padStart(3, '0')}` : '';
}

/** Every house starter card: the four defaults and the Store's extras (they evolve like starters). */
export const ALL_HOUSE_STARTERS: string[] = [...Object.values((configJson as unknown as GameConfig).house_starters), ...HOUSE_CARDS.map((c) => c.id)];

/**
 * A card by deck id. "001+" is the upgraded Zap: the upgrade row's text,
 * effects, cost and keyword changes applied over the base card.
 */
const upgradedCache: Record<string, CardDef> = {};
export function cardDef(id: string): CardDef {
  if (id.includes('~')) {
    // a crafted copy led by another of its runes ("sp_steam_burst@2~water"): that rune moves to the left
    if (upgradedCache[id]) return upgradedCache[id];
    const [plain, lead] = id.split('~');
    const d = cardDef(plain);
    const at = d?.runes?.indexOf(lead) ?? -1;
    if (at <= 0) return d;
    return (upgradedCache[id] = { ...d, runes: [lead, ...d.runes!.filter((_, i) => i !== at)] });
  }
  if (id.includes('@')) {
    // an evolved card: "sp_inferno@3a" (see evolve.ts)
    if (upgradedCache[id]) return upgradedCache[id];
    const { base: baseId, tag, grow } = splitId(id);
    const base = CARD_BY_ID[baseId];
    if (!base) return base;
    const name = (s: string): string => STATUSES[s]?.name ?? s;
    const d = tag ? evolveCard(base, tag, name) : base;
    return (upgradedCache[id] = grow ? { ...growCard(d, grow, name), id } : d);
  }
  if (!id.endsWith('+')) return CARD_BY_ID[id];
  if (upgradedCache[id]) return upgradedCache[id];
  const base = CARD_BY_ID[id.slice(0, -1)];
  const u = base?.upgrade;
  if (!u) return base;
  let keywords = [...base.keywords, ...(u.add_kw ?? [])];
  if (u.drop_kw) keywords = keywords.filter((k) => !u.drop_kw!.includes(k));
  const def: CardDef = {
    ...base,
    name: `${base.name}+`,
    text: u.text.replace(/\s*\(Costs? \d+\)\s*$/i, ''),
    effects: u.effects ?? base.effects,
    cost: u.cost ?? base.cost,
    hp_cost: u.hp_cost ?? base.hp_cost,
    keywords,
    upgraded: true,
  };
  upgradedCache[id] = def;
  return def;
}

/** The deck id one level up ("sp_inferno" -> "sp_inferno@2"), or null for a card that has no next level. */
export function nextLevelId(id: string): string | null {
  const p = splitId(id);
  const base = CARD_BY_ID[p.base];
  const tag = nextTag(p.tag);
  return base && tag && stepsFor(base, ALL_HOUSE_STARTERS) ? joinId(p.base, tag, p.grow) : null;
}

/** Every level still ahead of a deck id, Power path then Flow path: [deck id, label]. A Lv III card only has its own path's Lv IV. */
export function levelsAhead(id: string): [string, string][] {
  // a crafted copy keeps its lead rune ("~water") at every level
  const [plain, lead] = id.split('~');
  const p = splitId(plain);
  const base = CARD_BY_ID[p.base];
  if (!base || !stepsFor(base, ALL_HOUSE_STARTERS)) return [];
  const all: [string, string][] = [
    ['2', 'Lv II'],
    ['3a', 'Lv III Power'],
    ['4a', 'Lv IV Power'],
    ['3b', 'Lv III Flow'],
    ['4b', 'Lv IV Flow'],
  ];
  const stage = Number(p.tag[0] ?? 1);
  return all.filter(([t]) => Number(t[0]) > stage && (stage < 3 || t[1] === p.tag[1])).map(([t, label]) => [joinId(p.base, t, p.grow) + (lead ? `~${lead}` : ''), label]);
}

export function canUpgrade(id: string): boolean {
  return !id.endsWith('+') && !!CARD_BY_ID[id]?.upgrade && isSupported(cardDef(`${id}+`));
}

export const RELICS: RelicDef[] = relicsJson as unknown as RelicDef[];
export const RELIC_BY_ID: Record<string, RelicDef> = Object.fromEntries(RELICS.map((r) => [r.id, r]));
export const QUIZ: { q: string; a: Record<string, string> }[] = (quizJson as unknown as { questions: { q: string; a: Record<string, string> }[] }).questions;
export interface HouseDef {
  name: string;
  motto?: string;
  color: string;
  color2: string;
  emblem: string;
  mechanic?: string;
  head?: string;
  difficulty?: string;
}
export const HOUSES: Record<string, HouseDef> = Object.fromEntries(
  Object.entries(housesJson as unknown as Record<string, HouseDef>).filter(([k]) => k !== 'neutral' && !k.startsWith('_')),
);
/** Where the student comes from (picked before the wand): a stat tweak, a passive and a starting relic. */
export interface OriginDef {
  id: string;
  name: string;
  alt_name_idea?: string;
  concept: string;
  max_hp: number;
  stat_text: string;
  passive_text: string;
  /** Rule mods (read by Combat and the run) and powers (fight_start / turn_start, like a relic's). */
  effects: Op[];
  relic: string;
  /** Portrait ids (src/art/players/player_<face>). */
  faces: string[];
  /** Each portrait's name and backstory. */
  portraits?: Record<string, { name: string; story: string; /** this portrait's own origin card (3 copies in the starting deck) */ card?: string }>;
  /** Gravewatch: once per run, falling to 0 HP heals you to this instead. */
  death_save?: number;
  /** Runewright: gold the run starts with (instead of config gold.start). */
  start_gold?: number;
  /** Runewright: random base runes the run starts with. */
  start_rune?: number;
  /** COIN to unlock it in the Store. No price and no unlock = open from the start (Muggle). */
  price?: number;
  /** Opened by Nightmare wins instead of COIN (Khen, 2026-12-21). */
  unlock?: OriginUnlock;
}
export const ORIGINS: Record<string, OriginDef> = Object.fromEntries(
  Object.entries(originsJson as unknown as Record<string, Omit<OriginDef, 'id'>>).map(([id, o]) => [id, { ...o, id }]),
);
export const ORIGIN_ORDER = Object.keys(ORIGINS);

export const EVENTS: EventDef[] = (eventsJson as unknown as { events: EventDef[] }).events;

export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(
  Object.entries(enemiesJson as Record<string, unknown>).filter(([k]) => !k.startsWith('_')),
) as Record<string, EnemyDef>;

export const STATUSES: Record<string, StatusDef> = statusesJson as unknown as Record<string, StatusDef>;
export const KEYWORDS: Record<string, KeywordDef> = keywordsJson as unknown as Record<string, KeywordDef>;
export const CONFIG: GameConfig = configJson as unknown as GameConfig;

/** The three Act 1 enemies in this combat slice, in fight order. */
export const SLICE_ENEMIES = ['grumpy_muffin', 'sour_lemon_tart', 'jelly_wobbler'];

/** Ops the slice engine understands. Cards using anything else are left out of random picks. */
const SUPPORTED_OPS = new Set(['damage', 'block', 'armor', 'draw', 'apply', 'gain', 'mana', 'heal', 'power', 'foresight', 'cleanse', 'strip', 'remove', 'replay', 'spirit',
  'grow', 'purge_jinx', 'firefly', 'recall', 'return_vanished', 'evolve_hand', 'gold', 'lose_gold', 'max_hp', 'call_familiar', 'evolve_familiar']);

export function isSupported(card: CardDef): boolean {
  const ok = (ops: { op: string; ops?: unknown[] }[]): boolean =>
    ops.every((o) => SUPPORTED_OPS.has(o.op) && (!o.ops || ok(o.ops as { op: string }[])));
  return card.effects.length > 0 && ok(card.effects);
}

/**
 * Commons that can fill the 2 random slots of the starting deck. The slice
 * only uses commons that already have finished card art; widen this list as
 * more art lands.
 */
export const SLICE_COMMONS = ['005', '006', '007', '016', '020'];

export function randomCommonPool(): CardDef[] {
  return CARDS.filter(
    (c) =>
      SLICE_COMMONS.includes(c.id) &&
      c.house === 'neutral' &&
      c.rarity === 'common' &&
      !CONFIG.starting_deck.includes(c.id) &&
      isSupported(c),
  );
}
