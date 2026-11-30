// Shapes of the content in data/*.json (only the fields the game reads).

export interface Op {
  op: string;
  amount?: number | string;
  times?: number;
  status?: string;
  if?: string;
  alt?: number;
  trigger?: string;
  every?: number;
  ops?: Op[];
  key?: string;
  value?: number;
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
}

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
}
