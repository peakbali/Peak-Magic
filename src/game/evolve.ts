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

function addToMain(d: CardDef, k: number, name: Named): CardDef {
  const i = mainIndex(d, name);
  if (i < 0) return { ...d, text: `${d.text} (+${k})` };
  return setNumber(d, i, Number(d.effects[i].amount) + k, name);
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
  return d.cost === 0 && !d.hp_cost ? drawMore(d, name) : addToMain(d, 1, name);
}

function stage3(d: CardDef, b: Branch, name: Named): CardDef {
  if (b === 'a') return addToMain(d, 2, name);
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
  return { ...d, effects: [...d.effects, { ...o, amount: half }], text: `${d.text} ${againText(o, half, name)}` };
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

/** The card at an evolution stage. `name` turns a status id into its display name. */
export function evolveCard(base: CardDef, tag: string, name: Named): CardDef {
  const e = parseTag(tag);
  const b = e.branch ?? 'a';
  let d: CardDef;
  const tree = STARTER_TREES[base.id]?.[tag];
  if (tree) d = { ...base, ...tree };
  else {
    d = stage2(base, name);
    if (e.stage >= 3) d = stage3(d, b, name);
    if (e.stage >= 4) d = stage4(d, b, name);
  }
  return { ...d, id: `${base.id}@${tag}`, name: `${d.name} ${ROMAN[e.stage]}`, evo: { stage: e.stage, branch: e.branch } };
}

/** Uses needed per stage for this card, or null if it never evolves. */
export function stepsFor(d: CardDef, houseStarters: string[]): number[] | null {
  // origin cards evolve like crafted spells
  if (d.runes || d.rarity === 'origin') return SPELL_STEPS;
  if (d.rarity === 'starter' || houseStarters.includes(d.id)) return STARTER_STEPS;
  return null;
}
