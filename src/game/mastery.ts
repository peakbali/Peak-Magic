// Spell Mastery (Khen 2026-12-15, design/spell-mastery-passives.md).
//
// A permanent COIN level, M1-M10, per spell, Grand Spell, house card or
// starter. At the start of your turn each card in hand rolls 5% per level; a
// hit fires its passive (Fire: Burn, Water: Block...). The effect grows at M6
// and M10. Pure rules only: buying and saving live in masteryShop.ts.

import configJson from '../../data/config.json';
import runesJson from '../../data/runes.json';
import houseCardsJson from '../../data/house_cards.json';
import type { CardDef } from './types';

export interface MasteryPassive {
  /** apply (on the enemy), gain (on you), block, armor, heal, draw, mana, hit (plain damage), strip_armor. */
  op: string;
  status?: string;
  /** hit: ignores Block (Zap). */
  pierce?: boolean;
  /** Per band: M1-5, M6-9, M10. */
  amount: [number, number, number];
}

interface MasteryConfig {
  chance_per_level: number;
  max_level: number;
  band_b: number;
  band_c: number;
  cost: number[];
  grand_mult: number;
  /** XP a card gets each time it is played (battle or event cast), by difficulty (and "corrupted"). */
  xp_per_use: Record<string, number>;
  /** XP each card in the deck gets for a won run, by difficulty (and "corrupted"). */
  xp_per_win: Record<string, number>;
  /** Total XP a card needs before M(L+1) can be bought, indexed by L. */
  xp_total: number[];
  runes: Record<string, MasteryPassive>;
  cards: Record<string, MasteryPassive>;
}

export const MASTERY = (configJson as unknown as { mastery: MasteryConfig }).mastery;

const HOUSE_RUNE: Record<string, string> = Object.fromEntries(
  (runesJson as unknown as { id: string; house: string | null }[]).filter((r) => r.house).map((r) => [r.house as string, r.id]),
);
const HC = houseCardsJson as unknown as { defaults: Record<string, string>; cards: { id: string; house: string }[] };
/** House cards that can be mastered: the 4 defaults and the 20 store cards. */
const HOUSE_CARD_HOUSE: Record<string, string> = {
  ...Object.fromEntries(Object.entries(HC.defaults).map(([h, id]) => [id, h])),
  ...Object.fromEntries(HC.cards.map((c) => [c.id, c.house])),
};

/** The id Mastery is kept under: evolved ("sp_inferno@3a") and upgraded ("001+") copies share their base card's level. */
export function masteryId(id: string): string {
  return id.split(/[@~]/)[0].replace(/\+$/, '');
}

/** True for a house card that can be mastered (default or store). */
export function isMasteryHouseCard(id: string): boolean {
  return masteryId(id) in HOUSE_CARD_HOUSE;
}

/** The runes whose passives a card uses (a house card uses its house rune; starters have their own). */
export function masteryRunes(def: CardDef): string[] {
  const id = masteryId(def.id);
  if (MASTERY.cards[id]) return [];
  if (def.runes?.length) return def.runes;
  const h = HOUSE_CARD_HOUSE[id];
  return h && HOUSE_RUNE[h] ? [HOUSE_RUNE[h]] : [];
}

/** Whether this card can have Mastery at all (spells, Grand Spells, house cards, starters). */
export function canHaveMastery(def: CardDef | undefined): boolean {
  if (!def) return false;
  return !!MASTERY.cards[masteryId(def.id)] || masteryRunes(def).length > 0;
}

/** Effect band: 0 for M1-5, 1 for M6-9, 2 for M10. */
export function masteryBand(level: number): 0 | 1 | 2 {
  return level >= MASTERY.band_c ? 2 : level >= MASTERY.band_b ? 1 : 0;
}

/** Chance (0-1) a card at this level fires at turn start. */
export function masteryChance(level: number): number {
  return Math.max(0, Math.min(MASTERY.max_level, level)) * (MASTERY.chance_per_level / 100);
}

/** COIN to go from `level` to `level + 1` (Infinity at the top). Grand Spells cost grand_mult more, rounded to 25. */
export function masteryCost(def: CardDef, level: number): number {
  if (level >= MASTERY.max_level) return Infinity;
  const base = MASTERY.cost[level] ?? Infinity;
  return def.grand ? Math.round((base * MASTERY.grand_mult) / 25) * 25 : base;
}

/** Mastery XP a card gets each time it is played, by difficulty. */
export function masteryXpPerUse(tier: string = 'normal', corrupted = false): number {
  return (corrupted ? MASTERY.xp_per_use.corrupted : MASTERY.xp_per_use[tier]) ?? 0;
}

/** Mastery XP a won run gives every card in the deck, by difficulty. */
export function masteryXpPerWin(tier: string = 'normal', corrupted = false): number {
  return (corrupted ? MASTERY.xp_per_win.corrupted : MASTERY.xp_per_win[tier]) ?? 0;
}

/** Total XP a card needs before the level after `level` can be bought (Infinity at the top). */
export function masteryXpNeed(level: number): number {
  if (level >= MASTERY.max_level) return Infinity;
  return MASTERY.xp_total[Math.max(0, level)] ?? Infinity;
}

/** The XP bar toward the next level: XP so far (total), XP needed (total), fill 0-1 within this level's step, and full. */
export function masteryXpBar(xp: number, level: number): { have: number; need: number; fill: number; full: boolean } {
  const need = masteryXpNeed(level);
  if (!Number.isFinite(need)) return { have: xp, need: xp, fill: 1, full: true };
  const prev = level > 0 ? masteryXpNeed(level - 1) : 0;
  const fill = need > prev ? Math.max(0, Math.min(1, (xp - prev) / (need - prev))) : 1;
  return { have: xp, need, fill, full: xp >= need };
}

/** COIN to take a card from M0 to M10. */
export function masteryTotal(def: CardDef): number {
  let n = 0;
  for (let l = 0; l < MASTERY.max_level; l++) n += masteryCost(def, l);
  return n;
}

/** The passives a card can fire (one per distinct rune, or its own for starters). */
export function masteryPassives(def: CardDef): MasteryPassive[] {
  const own = MASTERY.cards[masteryId(def.id)];
  if (own) return [own];
  return [...new Set(masteryRunes(def))].map((r) => MASTERY.runes[r]).filter((p): p is MasteryPassive => !!p);
}

/**
 * What one proc does: a mixed spell picks one of its runes at random (a
 * same-rune spell always has the one); a Grand Spell at M10 fires all three
 * (Resonance).
 */
export function masteryProc(def: CardDef, level: number, rand: () => number): MasteryPassive[] {
  const own = MASTERY.cards[masteryId(def.id)];
  if (own) return [own];
  const runes = masteryRunes(def);
  if (!runes.length) return [];
  if (def.grand && level >= MASTERY.band_c) return runes.map((r) => MASTERY.runes[r]).filter(Boolean);
  const r = runes[Math.floor(rand() * runes.length)];
  return MASTERY.runes[r] ? [MASTERY.runes[r]] : [];
}

const STATUS_NAME: Record<string, string> = {
  burn: 'Burn',
  exposed: 'Exposed',
  bleed: 'Bleed',
  poison: 'Poison',
  paralyze: 'Paralyze',
  cursed: 'Cursed',
  fury: 'Fury',
  bond: 'Bond',
};

/** One passive in words at a level, e.g. "apply 2 Burn". */
export function passiveWords(p: MasteryPassive, level: number): string {
  const n = p.amount[masteryBand(level)];
  const s = STATUS_NAME[p.status ?? ''] ?? p.status ?? '';
  switch (p.op) {
    case 'apply':
      return `apply ${n} ${s}`;
    case 'gain':
      return `gain ${n} ${s}`;
    case 'block':
      return `gain ${n} Block`;
    case 'armor':
      return `gain ${n} Armor`;
    case 'heal':
      return `heal ${n}`;
    case 'draw':
      return `draw ${n} card${n === 1 ? '' : 's'}`;
    case 'mana':
      return `gain ${n} mana`;
    case 'hit':
      return `deal ${n} damage${p.pierce ? ' that ignores Block' : ''}`;
    case 'strip_armor':
      return `remove ${n} enemy Armor (Block if it has no Armor)`;
    default:
      return p.op;
  }
}

/** A level's passive in the Library's wording, e.g. "M3 - 15% chance to apply 1 Burn or apply 1 Bleed each turn it starts in your hand." */
export function masteryText(def: CardDef, level: number): string {
  const ps = masteryPassives(def);
  if (!ps.length) return '';
  const pct = Math.round(masteryChance(level) * 100);
  const words = ps.map((p) => passiveWords(p, level));
  const resonance = def.grand && level >= MASTERY.band_c;
  const what = resonance ? `${words.join(', ')} (all at once)` : words.join(' or ');
  return `M${level} - ${pct}% chance to ${what} each turn it starts in your hand.`;
}

/** The Library's next-level line, e.g. "Next: M1 - 5% chance to apply 1 Burn or heal 1 each turn it starts in your hand." */
export function masteryNextText(def: CardDef, level: number): string {
  const line = masteryText(def, level);
  if (!line) return '';
  const jump = level === MASTERY.band_b || level === MASTERY.band_c ? ' Power jump!' : '';
  return `Next: ${line}${jump}`;
}

/** The zoomed card's passive line: the current level's wording, or the next level (like the Library) at M0. */
export function masteryCardText(def: CardDef, level: number): string {
  return level > 0 ? masteryText(def, level) : masteryNextText(def, 1);
}

/** Blue used for Mastery passive lines (Library and zoomed cards). */
export const MASTERY_BLUE = 0x9ad0ff;

/** The 10-pip bar as text: filled pips for the level, hollow for the rest. */
export function masteryPips(level: number): string {
  const l = Math.max(0, Math.min(MASTERY.max_level, level));
  return '●'.repeat(l) + '○'.repeat(MASTERY.max_level - l);
}
