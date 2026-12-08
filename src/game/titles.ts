// Titles (Khen, 2026-12-07): the hardest milestones grant a title at Diamond.
// You hold one title at a time (picked on the title screen before a run);
// its small passive works like an origin passive. Titles never stack.
// Pure data, no imports beyond types, so the engine and the run can read it.

import type { Op } from './types';

export interface TitleDef {
  id: string;
  name: string;
  /** The milestone whose Diamond tier unlocks it. */
  milestone: string;
  /** The passive, worded like an origin passive. */
  text: string;
  /** Battle effects, read like an origin's (rule mods and fight-start powers). */
  effects: Op[];
  /** Run-start changes (read by newRun). */
  max_hp?: number;
  start_gold?: number;
  start_rune?: number;
}

export const TITLES: TitleDef[] = [
  {
    id: 'archmage',
    name: 'Archmage',
    milestone: 'completionist',
    text: 'Gain 1 extra mana on turn 1 of every fight.',
    effects: [{ op: 'mod', key: 'start_mana_bonus', value: 1 }],
  },
  {
    id: 'nightwalker',
    name: 'Nightwalker',
    milestone: 'nightmare_walker',
    text: 'Start each fight with 3 Block.',
    effects: [{ op: 'power', trigger: 'fight_start', ops: [{ op: 'block', amount: 3 }] }],
  },
  {
    id: 'devoted',
    name: 'The Devoted',
    milestone: 'dedicated',
    text: 'Max HP +2.',
    effects: [],
    max_hp: 2,
  },
  {
    id: 'polymath',
    name: 'Polymath',
    milestone: 'origin_perfected',
    text: 'Every gathering spot gives 1 more material.',
    effects: [{ op: 'mod', key: 'gather_bonus', value: 1 }],
  },
  {
    id: 'wanderer',
    name: 'Wanderer',
    milestone: 'grand_tour',
    text: 'Start each run with 20 more gold.',
    effects: [],
    start_gold: 20,
  },
  {
    id: 'scholar',
    name: 'Scholar',
    milestone: 'spellbook_scholar',
    text: 'Draw 1 extra card on turn 1 of every fight.',
    effects: [{ op: 'mod', key: 'extra_start_card', value: 1 }],
  },
  {
    id: 'archivist',
    name: 'Archivist',
    milestone: 'grand_archivist',
    text: 'The first Grand Spell you cast each fight costs 1 less mana.',
    effects: [{ op: 'mod', key: 'first_grand_discount', value: 1 }],
  },
  {
    id: 'runesmith',
    name: 'Runesmith',
    milestone: 'rune_savant',
    text: 'Start each run with 1 random base rune ready to combine.',
    effects: [],
    start_rune: 1,
  },
  {
    id: 'spiritbound',
    name: 'Spiritbound',
    milestone: 'bond_master',
    text: 'Start each fight with Bond 2: the Hearth Spirit joins you at once.',
    effects: [{ op: 'power', trigger: 'fight_start', ops: [{ op: 'gain', status: 'bond', amount: 2 }] }],
  },
  // House titles (Khen, 2026-12-08): Diamond of each house's win milestone (25 wins on Normal or harder)
  {
    id: 'lionheart',
    name: 'Lionheart',
    milestone: 'griffindale_glory',
    text: 'Start each fight with 1 Power and 2 Fury.',
    effects: [
      {
        op: 'power',
        trigger: 'fight_start',
        ops: [
          { op: 'gain', status: 'power', amount: 1 },
          { op: 'gain', status: 'fury', amount: 2 },
        ],
      },
    ],
  },
  {
    id: 'seer',
    name: 'Seer',
    milestone: 'ravencrest_glory',
    text: 'Foresight 3 at the start of each fight.',
    effects: [{ op: 'power', trigger: 'fight_start', ops: [{ op: 'foresight', amount: 3 }] }],
  },
  {
    id: 'hearthkeeper',
    name: 'Hearthkeeper',
    milestone: 'huffleball_glory',
    text: 'Start each fight with Bond 3: the Hearth Spirit joins you at once.',
    effects: [{ op: 'power', trigger: 'fight_start', ops: [{ op: 'gain', status: 'bond', amount: 3 }] }],
  },
  {
    id: 'serpent_heir',
    name: 'Serpent Heir',
    milestone: 'slytherwyn_glory',
    text: 'The first Ritual card you play each fight costs no HP.',
    effects: [{ op: 'mod', key: 'first_ritual_free', value: 1 }],
  },
];

export const TITLE_BY_ID: Record<string, TitleDef> = Object.fromEntries(TITLES.map((t) => [t.id, t]));

/** Rule mod a title gives (0 for no title). */
export function titleMod(title: string | undefined, key: string): number {
  let v = 0;
  for (const e of TITLE_BY_ID[title ?? '']?.effects ?? []) if (e.op === 'mod' && e.key === key) v += e.value ?? 0;
  return v;
}
