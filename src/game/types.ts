// Shapes of the content in data/*.json (only the fields the game reads).

export interface Op {
  op: string;
  amount?: number | string;
  times?: number | string;
  /** The op runs only when this condition holds (e.g. "foe_has:burn"). */
  only?: string;
  /** cleanse: the statuses removed. */
  statuses?: string[];
  status?: string;
  if?: string;
  alt?: number;
  trigger?: string;
  every?: number;
  ops?: Op[];
  key?: string;
  value?: number;
  /** damage: ignores Block. */
  pierce?: boolean;
}

export interface CardDef {
  id: string;
  name: string;
  house: string;
  type: string;
  rarity: string;
  cost: number;
  hp_cost?: number;
  text: string;
  keywords: string[];
  effects: Op[];
  art_note?: string;
  sfx?: string;
  upgrade?: CardUpgrade | null;
  /** Set on the upgraded copy made by cardDef('001+'). */
  upgraded?: boolean;
  /** Spells: the two runes they are crafted from. */
  runes?: string[];
  /** A Grand Spell (3 runes). */
  grand?: boolean;
  /** Evolution stage (design doc 6), on evolved cards only. */
  evo?: { stage: number; branch?: 'a' | 'b' };
  /** Use another card's painting until this one has its own (Store house cards). */
  art_id?: string;
}

export interface CardUpgrade {
  text: string;
  effects?: Op[];
  cost?: number;
  hp_cost?: number;
  add_kw?: string[];
  drop_kw?: string[];
}

export interface RelicDef {
  id: string;
  name: string;
  rarity: string;
  pool: string;
  text: string;
  link?: string;
  /** Runes this relic is linked to (v6 relic crafting). */
  runes?: string[];
  effects: (Op & { turn?: number; once?: boolean })[];
}

export interface EventChoice {
  text: string;
  result: string;
  requires?: Record<string, string>;
  ops: (Op & { id?: string; rarity?: string; house?: string; count?: number; level?: string })[];
}

export interface EventDef {
  id: string;
  name: string;
  pool: string;
  acts: number[];
  text: string;
  placeholder?: boolean;
  /** v6 spell list (design doc 8): the very useful trait, the useful traits and their outcomes. */
  spells?: {
    very: string;
    useful: string[];
    best: EventChoice;
    good: EventChoice;
    /** Writers can move single spells to another row by id. */
    overrides?: Record<string, SpellFit>;
  };
  choices: EventChoice[];
}

export type SpellFit = 'very' | 'useful' | 'none';

export interface EnemyAction {
  name: string;
  ops: Op[];
}

export interface EnemyDef {
  name: string;
  act: number;
  tier: string;
  hp: number;
  anim: string;
  gimmick?: string;
  look?: string;
  pattern: EnemyAction[];
  passives?: { trigger: string; every?: number; ops: Op[] }[];
}

export interface StatusDef {
  name: string;
  kind: 'buff' | 'debuff';
  color: string;
  text: string;
}

export interface KeywordDef {
  name: string;
  text: string;
}

export interface GameConfig {
  start_hp: number;
  start_mana: number;
  mana_per_turn: number;
  start_hand: number;
  max_hand: number;
  draw_when_low: number;
  low_hand_threshold: number;
  draw_per_turn: number;
  starting_deck: string[];
  starting_random_commons: number;
  rest_heal_pct: number;
  house_starters: Record<string, string>;
  gold: { combat: [number, number]; elite: [number, number]; boss: [number, number]; start: number };
  prices: {
    card: Record<string, number>;
    potion: Record<string, number>;
    remove: number;
    remove_step: number;
    material: number;
    thread: number;
    moonsilver: number;
    rune: number;
    upgrade: number;
    upgrade_step: number;
  };
  reward_odds: Record<string, Record<string, number>>;
}
