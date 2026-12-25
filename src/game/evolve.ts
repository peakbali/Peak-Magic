// Spell evolution (design doc section 6). Spells evolve through use: each
// play in battle and each cast in an event counts 1, and copies share one
// counter. Stage 2 is a straight upgrade, stage 3 is a choice between Power
// (A) and Flow (B), and stage 4 deepens that branch. Evolutions reset each run.
//
// Evolved cards are deck ids with a tag: "sp_inferno@2", "sp_inferno@3a",
// "001@4b". The run keeps plain ids in its deck and the stage in run.evo, so
// a card's evolution applies to every copy. Pure logic, no drawing.

import type { CardDef, Op } from './types';

export type Branch = 'a' | 'b';
export interface Evo {
  stage: 1 | 2 | 3 | 4;
  branch?: Branch;
}

/** Uses needed for stage 2, 3 and 4 (counts are totals). */
export const SPELL_STEPS = [4, 10, 20];
export const STARTER_STEPS = [20, 40, 60];

export function evoTag(e: Evo | undefined): string {
  if (!e || e.stage <= 1) return '';
  return e.stage === 2 ? '2' : `${e.stage}${e.branch ?? 'a'}`;
}

export function parseTag(tag: string): Evo {
  const stage = Number(tag[0]) as Evo['stage'];
  return { stage, branch: (tag[1] as Branch | undefined) ?? undefined };
}

const ROMAN = ['', 'I', 'II', 'III', 'IV'];

// ------------------------------------------------------------------ default rules (6.1)

type Named = (status: string) => string;

/** Text patterns for each kind of number on a card. */
function pattern(o: Op, name: Named): RegExp | null {
  switch (o.op) {
    case 'damage':
      return /Deal (\d+) damage/;
    case 'block':
      return /(\d+) Block/;
    case 'armor':
      return /(\d+) armor/;
    case 'draw':
      return /Draw (\d+) cards?/;
    case 'heal':
      return /Heal (\d+)/;
    case 'foresight':
      return /Foresight (\d+)/;
    case 'apply':
    case 'gain': {
      if (o.status === 'fury' || o.status === 'spirit_burn' || o.status === 'spirit_mend') return null;
      const n = name(o.status!);
      return o.status === 'bond' || o.status === 'mend' ? new RegExp(`${n} (\\d+)`) : new RegExp(`(\\d+) ${n}`);
    }
  }
  return null;
}

/** The card's main number: the first effect whose number shows in the text. */
function mainIndex(d: CardDef, name: Named): number {
  return d.effects.findIndex((o) => !o.only && typeof o.amount === 'number' && !!pattern(o, name)?.test(d.text));
}

function setNumber(d: CardDef, i: number, n: number, name: Named): CardDef {
  const o = d.effects[i];
  const re = pattern(o, name)!;
  const effects = d.effects.map((e, k) => (k === i ? { ...e, amount: n } : e));
  const text = d.text.replace(re, (m, old: string) => {
    const out = m.replace(old, String(n));
    return o.op === 'draw' ? out.replace(/cards?$/, n === 1 ? 'card' : 'cards') : out;
  });
  return { ...d, effects, text };
}

/** Adds `n` to every number in the card's "Brave: ..." sentence. */
function braveText(text: string, n: number): string {
  return text.replace(/Brave: [^.]*/, (s) => s.replace(/\d+/g, (x) => String(Number(x) + n)));
}

/** Raises an extra the card only gives while Brave ("Brave: heal 3") by `n`. */
function growBraveExtra(d: CardDef, n: number): CardDef {
  const grows = (o: Op): boolean => o.only === 'brave' && typeof o.amount === 'number' && o.status !== 'double_damage';
  if (!d.effects.some(grows)) return d;
  return { ...d, effects: d.effects.map((o) => (grows(o) ? { ...o, amount: Number(o.amount) + n } : o)), text: braveText(d.text, n) };
}

function addToMain(d: CardDef, k: number, name: Named): CardDef {
  const i = mainIndex(d, name);
  if (i < 0) return { ...d, text: `${d.text} (+${k})` };
  const up = setNumber(d, i, Number(d.effects[i].amount) + k, name);
  const o = up.effects[i];
  if (!o.if || o.alt === undefined) return up;
  // "Brave: gain 6 instead" grows with the main number, so meeting the condition always stays ahead
  // ("deal 2 more" already says it right)
  const alt = o.alt + k;
  const text = up.text.replace(new RegExp(`\\b${o.alt}(?= instead| if )`), String(alt));
  return { ...up, effects: up.effects.map((e, j) => (j === i ? { ...e, alt } : e)), text };
}

function drawMore(d: CardDef, name: Named): CardDef {
  const i = d.effects.findIndex((o) => o.op === 'draw' && !o.only && typeof o.amount === 'number' && /Draw (\d+) cards?/.test(d.text));
  if (i >= 0) return setNumber(d, i, Number(d.effects[i].amount) + 1, name);
  return { ...d, effects: [...d.effects, { op: 'draw', amount: 1 }], text: `${d.text.replace(/\s*Vanish\.$/, '')} Draw 1 card.${/Vanish\.$/.test(d.text) ? ' Vanish.' : ''}` };
}

/** A sentence for doing an effect again at half strength. */
function againText(o: Op, n: number, name: Named): string {
  switch (o.op) {
    case 'damage':
      return `Deal ${n} damage again.`;
    case 'block':
      return `Gain ${n} more Block.`;
    case 'armor':
      return `Gain ${n} more armor.`;
    case 'draw':
      return `Draw ${n} more.`;
    case 'heal':
      return `Heal ${n} more.`;
    case 'foresight':
      return `Foresight ${n} more.`;
    case 'apply':
      return `Apply ${n} more ${name(o.status!)}.`;
    default:
      return `Gain ${n} more ${name(o.status!)}.`;
  }
}

function stage2(d: CardDef, name: Named): CardDef {
  return growBraveExtra(d.cost === 0 && !d.hp_cost ? drawMore(d, name) : addToMain(d, 1, name), 1);
}

function stage3(d: CardDef, b: Branch, name: Named): CardDef {
  if (b === 'a') return growBraveExtra(addToMain(d, 2, name), 1);
  if (d.cost > 0) return { ...d, cost: d.cost - 1 };
  if (d.hp_cost) return { ...d, hp_cost: d.hp_cost - 1, keywords: d.hp_cost - 1 > 0 ? d.keywords : d.keywords.filter((k) => k !== 'ritual'), text: d.hp_cost - 1 > 0 ? d.text : d.text.replace(/^Ritual\.\s*/, '') };
  if (d.keywords.includes('vanish')) return { ...d, keywords: d.keywords.filter((k) => k !== 'vanish'), text: d.text.replace(/\s*Vanish\.?/, '') };
  return drawMore(d, name);
}

function stage4(d: CardDef, b: Branch, name: Named): CardDef {
  if (b === 'b') return { ...d, keywords: [...d.keywords, 'rebound'], text: `${d.text} Rebound.` };
  const i = mainIndex(d, name);
  if (i < 0) return addToMain(d, 1, name);
  const o = d.effects[i];
  const half = Math.max(1, Math.ceil(Number(o.amount) / 2));
  const again: Op = { ...o, amount: half };
  // the "instead" number already counts in the first part; this part adds the same either way
  delete again.if;
  delete again.alt;
  const up = growBraveExtra(d, 1);
  return { ...up, effects: [...up.effects, again], text: `${up.text} ${againText(o, half, name)}` };
}

// ------------------------------------------------------------------ starter cards (6.3)

type Tree = Record<string, Partial<CardDef>>;
const dmg = (n: number, times?: number): Op => (times ? { op: 'damage', amount: n, times } : { op: 'damage', amount: n });
const blk = (n: number): Op => ({ op: 'block', amount: n });

const STARTER_TREES: Record<string, Tree> = {
  // Basic Attack
  '000': {
    '2': { text: 'Deal 2 damage.', effects: [dmg(2)] },
    '3a': { name: 'Strike', text: 'Deal 3 damage.', effects: [dmg(3)] },
    '3b': { name: 'Jab', text: 'Deal 1 damage twice.', effects: [dmg(1, 2)] },
    '4a': { name: 'Strike', text: 'Deal 4 damage.', effects: [dmg(4)] },
    '4b': { name: 'Jab', text: 'Deal 1 damage three times.', effects: [dmg(1, 3)] },
  },
  // Zap
  '001': {
    '2': { text: 'Deal 3 damage.', effects: [dmg(3)] },
    '3a': { name: 'Bolt', text: 'Deal 5 damage.', effects: [dmg(5)] },
    '3b': { name: 'Spark', cost: 0, text: 'Deal 2 damage.', effects: [dmg(2)] },
    '4a': { name: 'Bolt', text: 'Deal 6 damage. Apply 1 Exposed.', effects: [dmg(6), { op: 'apply', status: 'exposed', amount: 1 }] },
    '4b': { name: 'Spark', cost: 0, text: 'Deal 3 damage.', effects: [dmg(3)] },
  },
  // Ward
  '002': {
    '2': { text: 'Gain 3 Block.', effects: [blk(3)] },
    '3a': { name: 'Bulwark', text: 'Gain 5 Block.', effects: [blk(5)] },
    '3b': { name: 'Quick Ward', cost: 0, text: 'Gain 2 Block.', effects: [blk(2)] },
    '4a': { name: 'Bulwark', text: 'Gain 6 Block. Gain 1 armor.', effects: [blk(6), { op: 'armor', amount: 1 }] },
    '4b': { name: 'Quick Ward', cost: 0, text: 'Gain 3 Block.', effects: [blk(3)] },
  },
};

const gain = (status: string, amount: number): Op => ({ op: 'gain', status, amount });
const cards = (n: number): string => `${n} card${n === 1 ? '' : 's'}`;
const guardian = (n: number): Partial<CardDef> => ({
  text: `Your familiar takes the next hit for you, then drops one stage for the rest of the run. At its base form, you lose it. Gain ${n} Block.`,
  effects: [gain('guardian', 1), blk(n)],
});
const genius = (n: number): Partial<CardDef> => ({ text: `Draw ${cards(n)}. Every card in your hand evolves one level for this battle. Vanish.`, effects: [{ op: 'draw', amount: n }, { op: 'evolve_hand' }] });
const mist = (mana: number, power: number): Partial<CardDef> => ({
  text: `Your attacks deal double damage this turn. Brave: gain ${mana} mana.${power ? ` Gain ${power} Power.` : ''} Vanish.`,
  effects: [gain('double_damage', 1), { op: 'mana', amount: mana, only: 'brave' }, ...(power ? [gain('power', power)] : [])],
});
const oath = (n: number): Partial<CardDef> => ({ text: `Next turn, your first attack deals +${n} damage. Draw 1 card. Ready.`, effects: [gain('next_turn_attack', n), { op: 'draw', amount: 1 }] });
const lion = (n: number, brave: number): Partial<CardDef> => ({ text: `Gain ${n} Power. Brave: gain ${brave} instead.`, effects: [{ ...gain('power', n), if: 'brave', alt: brave }] });
const library = (n: number, mana: number): Partial<CardDef> => ({
  text: `Draw ${n} cards. Channel: draw ${n + 1} instead and gain ${mana} mana.`,
  effects: [{ op: 'draw', amount: n, if: 'channeled', alt: n + 1 }, { op: 'mana', amount: mana, only: 'channeled' }],
});
const eclipse = (n: number): Partial<CardDef> => ({
  text: `Apply ${n} Cursed. Next turn, draw 1 extra card. First Cast: draw 1 card.`,
  effects: [{ op: 'apply', status: 'cursed', amount: n }, gain('draw_next', 1), { op: 'draw', amount: 1, only: 'first_cast' }],
});
const stay = (n: number): Partial<CardDef> => ({ text: `Gain ${n} Block. The enemy's next attack misses. Together: gain 6 more Block. Vanish.`, effects: [blk(n), gain('evade', 1), { ...blk(6), only: 'together' }] });
const toxic = (poison: number, max: number): Partial<CardDef> => ({
  text: `${poison ? `Apply ${poison} Poison. ` : ''}Deal 2 damage for each Poison on the enemy (max ${max} damage).`,
  effects: [...(poison ? [{ op: 'apply', status: 'poison', amount: poison }] : []), { op: 'damage', amount: `foe:poison*2 max ${max}` }],
});
const doom = (n: number, max: number): Partial<CardDef> => ({
  text: `Ritual. Apply ${n} Cursed. Deal 1 damage for each Cursed on the enemy (max ${max} damage).`,
  effects: [{ op: 'apply', status: 'cursed', amount: n }, { op: 'damage', amount: `foe:cursed max ${max}` }],
});
const goat = (n: number, draw: number): Partial<CardDef> => ({ text: `Vanish every Jinx in your hand. Deal ${n} damage for each. Draw ${cards(draw)}.`, effects: [{ op: 'purge_jinx', amount: n }, { op: 'draw', amount: draw }] });
const hourglass = (mana: number): Partial<CardDef> => ({ text: `Next turn, gain ${mana} mana and draw 2 extra cards. Vanish.`, effects: [gain('mana_next', mana), gain('draw_next', 2)] });
const ashes = (n: number, heal: number): Partial<CardDef> => ({
  text: `Phoenix ${n}: the next time you would drop to 0 HP this fight, heal to ${n} HP instead. Brave: heal ${heal}. Vanish.`,
  effects: [gain('phoenix', n), { op: 'heal', amount: heal, only: 'brave' }],
});
const stone = (n: number, held: number): Partial<CardDef> => ({ text: `Gain ${n} armor. Channel: gain ${held} instead.`, effects: [{ op: 'armor', amount: n, if: 'channeled', alt: held }] });
const swarm = (n: number): Partial<CardDef> => ({ text: `Add ${n} Fireflies to your hand (0 mana, deal 1 damage, Fleeting).`, effects: [{ op: 'firefly', amount: n }] });

/** Evolutions the default rules can't write. Stages left out follow the default rules from the stage before. */
const GRAND_TREES: Record<string, Tree> = {
  gs_perfect_recall: {
    '2': { text: 'Choose any card in your draw pile and draw it. Gain 2 Block.', effects: [{ op: 'recall', amount: 1 }, blk(2)] },
    '3a': { text: 'Choose any 2 cards in your draw pile and draw them. Gain 2 Block.', effects: [{ op: 'recall', amount: 2 }, blk(2)] },
    '4a': { text: 'Choose any 2 cards in your draw pile and draw them. Gain 5 Block.', effects: [{ op: 'recall', amount: 2 }, blk(5)] },
  },
  gs_loyal_guardian: {
    '2': guardian(2),
    '3a': guardian(4),
    '4a': guardian(6),
  },
  gs_flash_of_genius: {
    '2': genius(1),
    '3a': genius(2),
    '4a': genius(3),
  },
  // pays once per fight, so it draws instead of rebounding
  gs_fools_gold: {
    '2': { text: 'Gain 18 gold. Vanish.', effects: [{ op: 'gold', amount: 18 }] },
    '3a': { text: 'Gain 24 gold. Vanish.', effects: [{ op: 'gold', amount: 24 }] },
    '4a': { text: 'Gain 30 gold. Vanish.', effects: [{ op: 'gold', amount: 30 }] },
    '4b': { text: 'Gain 18 gold. Draw 1 card. Vanish.', effects: [{ op: 'gold', amount: 18 }, { op: 'draw', amount: 1 }] },
  },
  // works once per fight, so it draws instead of rebounding
  gs_out_of_the_void: {
    '4b': { text: 'Return all your Vanished cards to your draw pile. Gain 3 Block. Draw 1 card. Vanish.', effects: [{ op: 'return_vanished' }, blk(3), { op: 'draw', amount: 1 }] },
  },
  gs_red_mist: {
    '2': mist(3, 0),
    '3a': mist(4, 1),
    '4a': mist(5, 2),
  },
  // already has Rebound
  gs_victory_lap: {
    '4b': { text: 'Deal 5 damage. Your next attack this turn deals +6 damage. Rebound.', effects: [dmg(5), gain('next_attack', 6)] },
  },
  gs_duelists_oath: {
    '2': oath(6),
    '3a': oath(8),
    '4a': oath(12),
  },
  gs_cornered_lion: {
    '2': lion(2, 3),
    '3a': lion(3, 4),
    '4a': lion(4, 6),
  },
  gs_living_library: {
    '2': library(3, 1),
    '3a': library(3, 2),
    '4a': library(4, 2),
  },
  gs_eclipse_chart: {
    '3a': eclipse(4),
    '4a': eclipse(5),
  },
  gs_stay_close: {
    '2': { text: "The enemy's next attack misses. Together: gain 6 Block. Vanish.", effects: [gain('evade', 1), { ...blk(6), only: 'together' }] },
    '3a': stay(4),
    '4a': stay(7),
  },
  gs_toxic_reckoning: {
    '2': toxic(0, 14),
    '3a': toxic(0, 18),
    '4a': toxic(2, 18),
  },
  gs_doom_contract: {
    '3a': doom(4, 8),
    '4a': doom(5, 10),
  },
  gs_dirty_shortcut: {
    '2': { text: 'Ritual. Gain 3 mana. Your next spell this turn costs 1 less. Unstable.', effects: [{ op: 'mana', amount: 3 }, gain('discount', 1)] },
    '3a': { text: 'Ritual. Gain 3 mana. Your next spell this turn costs 2 less. Unstable.', effects: [{ op: 'mana', amount: 3 }, gain('discount', 2)] },
    '4a': { text: 'Ritual. Gain 3 mana. Your next spell this turn costs 2 less. Draw 1 card. Unstable.', effects: [{ op: 'mana', amount: 3 }, gain('discount', 2), { op: 'draw', amount: 1 }] },
  },
  gs_scapegoat: {
    '2': goat(4, 1),
    '3a': goat(6, 1),
    '4a': goat(6, 2),
  },
  gs_turned_hourglass: {
    '2': hourglass(3),
    '3a': hourglass(4),
    '4a': hourglass(5),
  },
  gs_ghost_walk: {
    '2': { text: "The enemy's next attack misses. Next turn, draw 3 extra cards.", effects: [gain('evade', 1), gain('draw_next', 3)] },
    '3a': { text: "Gain 4 Block. The enemy's next attack misses. Next turn, draw 3 extra cards.", effects: [blk(4), gain('evade', 1), gain('draw_next', 3)] },
    '4a': { text: "Gain 7 Block. The enemy's next attack misses. Next turn, draw 3 extra cards.", effects: [blk(7), gain('evade', 1), gain('draw_next', 3)] },
  },
  gs_ashes_to_wings: {
    '2': ashes(5, 5),
    '3a': ashes(7, 6),
    '4a': ashes(10, 7),
  },
  gs_patient_stone: {
    '2': stone(5, 8),
    '3a': stone(7, 11),
    '4a': stone(9, 14),
  },
  gs_spark_swarm: {
    '2': swarm(4),
    '3a': swarm(5),
    '4a': { text: `Your attacks this turn gain Fury. ${swarm(5).text}`, effects: [gain('battle_plan', 1), { op: 'firefly', amount: 5 }] },
  },
};

/** Cards that gain Block or Armor, now or through a lasting power, are always Wards (Khen 2026-12-25). */
export function gainsGuard(ops: Op[]): boolean {
  return ops.some((e) => e.op === 'block' || e.op === 'armor' || gainsGuard((e.ops as Op[] | undefined) ?? []));
}

/** The card at an evolution stage. `name` turns a status id into its display name. */
export function evolveCard(base: CardDef, tag: string, name: Named): CardDef {
  const e = parseTag(tag);
  const b = e.branch ?? 'a';
  const tree = STARTER_TREES[base.id] ?? GRAND_TREES[base.id] ?? {};
  let d: CardDef = tree['2'] ? { ...base, ...tree['2'] } : stage2(base, name);
  if (e.stage >= 3) d = tree[`3${b}`] ? { ...d, ...tree[`3${b}`] } : stage3(d, b, name);
  if (e.stage >= 4) d = tree[`4${b}`] ? { ...d, ...tree[`4${b}`] } : stage4(d, b, name);
  // a card can learn to gain Block or Armor as it evolves (Perfect Recall)
  const type = gainsGuard(d.effects) ? 'ward' : d.type;
  return { ...d, type, id: `${base.id}@${tag}`, name: `${d.name} ${ROMAN[e.stage]}`, evo: { stage: e.stage, branch: e.branch } };
}

/** Uses needed per stage for this card, or null if it never evolves. */
export function stepsFor(d: CardDef, houseStarters: string[]): number[] | null {
  // a "once per run" card is gone after one cast, so it has no levels
  if (d.keywords.includes('once_per_run')) return null;
  // origin cards evolve like crafted spells
  if (d.runes || d.rarity === 'origin') return SPELL_STEPS;
  if (d.rarity === 'starter' || houseStarters.includes(d.id)) return STARTER_STEPS;
  return null;
}

// ------------------------------------------------------------------ growing cards (Living Spell)
// Growth sits behind the level tag: "gs_living_spell@3a^2" is Lv 3 with +2
// damage, "gs_living_spell@1^2" a Lv 1 one.

/** Splits a deck id into its card, level tag ('' at Lv 1) and growth. */
export function splitId(id: string): { base: string; tag: string; grow: number } {
  const [base, rest = ''] = id.split('@');
  const [tag, grow] = rest.split('^');
  return { base, tag: tag === '1' ? '' : tag, grow: Number(grow) || 0 };
}

export function joinId(base: string, tag: string, grow: number): string {
  if (grow > 0) return `${base}@${tag || '1'}^${grow}`;
  return tag ? `${base}@${tag}` : base;
}

/** The same card, grown by `n` more. */
export function grownId(id: string, n: number): string {
  const p = splitId(id);
  return joinId(p.base, p.tag, p.grow + n);
}

/** Adds growth to a card's main number. */
export function growCard(d: CardDef, grow: number, name: Named): CardDef {
  return addToMain(d, grow, name);
}

/** The level tag after this one (Power at the Lv 3 choice), or null at Lv 4. */
export function nextTag(tag: string): string | null {
  return tag === '' ? '2' : tag === '2' ? '3a' : tag.startsWith('3') ? `4${tag[1] ?? 'a'}` : null;
}
