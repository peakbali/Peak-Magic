// Titles (Khen, 2026-12-07): milestones grant a title at Diamond (every one of
// them since 2026-12-17).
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
  effects: (Op & { once?: boolean })[];
  /** Run-start changes (read by newRun). */
  max_hp?: number;
  start_gold?: number;
  start_rune?: number;
  /** Random materials to start the run with (Forager). */
  start_mats?: number;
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
  // One title for every other milestone (Khen, 2026-12-17): small passives built
  // from existing relic / wand rule mods and fight-start powers.
  {
    id: 'champion',
    name: 'Champion',
    milestone: 'victor',
    text: 'Heal 1 HP after each fight you win.',
    effects: [{ op: 'mod', key: 'fight_heal', value: 1 }],
  },
  {
    id: 'stalwart',
    name: 'Stalwart',
    milestone: 'hard_hero',
    text: 'Start each fight with 2 Armor.',
    effects: [{ op: 'power', trigger: 'fight_start', ops: [{ op: 'armor', amount: 2 }] }],
  },
  {
    id: 'unstoppable',
    name: 'Unstoppable',
    milestone: 'on_a_roll',
    text: 'The first time each fight you play 3 cards in one turn, draw 1 card.',
    effects: [{ op: 'power', trigger: 'third_card', once: true, ops: [{ op: 'draw', amount: 1 }] }],
  },
  {
    id: 'giantslayer',
    name: 'Giantslayer',
    milestone: 'boss_slayer',
    text: 'Your first attack each fight deals 1 more damage.',
    effects: [{ op: 'mod', key: 'first_attack_fight_bonus', value: 1 }],
  },
  {
    id: 'huntmaster',
    name: 'Huntmaster',
    milestone: 'elite_hunter',
    text: 'Elites drop 1 more material.',
    effects: [{ op: 'mod', key: 'elite_mats', value: 1 }],
  },
  {
    id: 'quicksilver',
    name: 'Quicksilver',
    milestone: 'swift_mage',
    text: 'The first card that costs mana each fight costs 1 less.',
    effects: [{ op: 'mod', key: 'first_spell_discount', value: 1 }],
  },
  {
    id: 'untouched',
    name: 'Untouched',
    milestone: 'flawless_boss',
    text: 'The first time you lose HP each fight, gain 3 Block.',
    effects: [{ op: 'power', trigger: 'lose_hp', once: true, ops: [{ op: 'block', amount: 3 }] }],
  },
  {
    id: 'shapeshifter',
    name: 'Shapeshifter',
    milestone: 'many_faces',
    text: 'Carry 1 more potion.',
    effects: [{ op: 'mod', key: 'potion_slots', value: 1 }],
  },
  {
    id: 'loyalist',
    name: 'Loyalist',
    milestone: 'origin_loyalty',
    text: 'Rest sites heal 2 more HP.',
    effects: [{ op: 'mod', key: 'rest_heal', value: 2 }],
  },
  {
    id: 'prefect',
    name: 'Prefect',
    milestone: 'house_pride',
    text: 'Start each fight with Mend 2.',
    effects: [{ op: 'power', trigger: 'fight_start', ops: [{ op: 'gain', status: 'mend', amount: 2 }] }],
  },
  {
    id: 'quartermaster',
    name: 'Quartermaster',
    milestone: 'arsenal',
    text: 'Shop prices are 10% lower.',
    effects: [{ op: 'mod', key: 'shop_discount', value: 10 }],
  },
  {
    id: 'curator',
    name: 'Curator',
    milestone: 'relic_hunter',
    text: 'Relic rewards show 1 more choice.',
    effects: [{ op: 'mod', key: 'relic_choices', value: 1 }],
  },
  {
    id: 'housemaster',
    name: 'Housemaster',
    milestone: 'house_collector',
    text: 'Start each fight with 1 Focus.',
    effects: [{ op: 'power', trigger: 'fight_start', ops: [{ op: 'gain', status: 'focus', amount: 1 }] }],
  },
  {
    id: 'tycoon',
    name: 'Tycoon',
    milestone: 'nest_egg',
    text: 'Battles give 5 more gold.',
    effects: [{ op: 'mod', key: 'gold_bonus', value: 5 }],
  },
  {
    id: 'spellweaver',
    name: 'Spellweaver',
    milestone: 'grand_combo',
    text: 'Gain 1 extra mana on turn 2 of every fight.',
    effects: [{ op: 'power', trigger: 'fight_start', ops: [{ op: 'gain', status: 'mana_next', amount: 1 }] }],
  },
  {
    id: 'transmuter',
    name: 'Transmuter',
    milestone: 'spell_evolver',
    text: 'Spells need 10% fewer uses to evolve.',
    effects: [{ op: 'mod', key: 'evo_discount', value: 10 }],
  },
  {
    id: 'alchemist',
    name: 'Alchemist',
    milestone: 'alchemists_day',
    text: 'Battles drop 1 more material.',
    effects: [{ op: 'mod', key: 'battle_mats', value: 1 }],
  },
  {
    id: 'forager',
    name: 'Forager',
    milestone: 'perfect_gatherer',
    text: 'Start each run with 3 random materials.',
    effects: [],
    start_mats: 3,
  },
];

export const TITLE_BY_ID: Record<string, TitleDef> = Object.fromEntries(TITLES.map((t) => [t.id, t]));

/** Rule mod a title gives (0 for no title). */
export function titleMod(title: string | undefined, key: string): number {
  let v = 0;
  for (const e of TITLE_BY_ID[title ?? '']?.effects ?? []) if (e.op === 'mod' && e.key === key) v += e.value ?? 0;
  return v;
}
