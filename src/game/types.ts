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
  /** Enemy apply/gain: the status never goes above this many stacks from this op (Thornqueen Spider's Poison, Rick's Rally). */
  cap?: number;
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
  /** Never in a Duel (it needs the run's gold, familiar or max HP). */
  no_duel?: boolean;
  /** A Grand Spell (3 runes). */
  grand?: boolean;
  /** Evolution stage (design doc 6), on evolved cards only. */
  evo?: { stage: number; branch?: 'a' | 'b' };
  /** Ops run on you the moment the card is drawn (Homesick: lose 1 mana). */
  on_draw?: Op[];
  /** Use another card's painting until this one has its own (Store house cards). */
  art_id?: string;
  /** Origin cards: the origin they belong to. */
  origin?: string;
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
  /** A big move shown one turn early (Thornback Boar's charge). */
  telegraph?: boolean;
}

export interface EnemyDef {
  name: string;
  act: number;
  tier: string;
  hp: number;
  anim: string;
  gimmick?: string;
  /** The status this elite or boss is built around (shown in the Bestiary). */
  signature?: string;
  look?: string;
  pattern: EnemyAction[];
  passives?: { trigger: string; every?: number; ops: Op[] }[];
  /** 'random': picks its next action at random (seeded) instead of in order. */
  pattern_mode?: 'random';
  /** Each hit it takes is this much smaller (Weeping Book Ghost). */
  hit_reduction?: number;
  /** Every other turn it takes half damage (Grey Lady of the Stacks). */
  half_damage_alternate?: boolean;
  /** Armor at the start of the fight (Animated Armor). */
  start_armor?: number;
  /** Its attacks hit twice while you hold this many cards or more (Moonhowl Wolf). */
  double_attack_if_hand?: number;
  /** Gains 1 Power for every this much HP it has lost (Cake of Many Tiers). */
  power_per_hp_lost?: number;
  /** Borrows one of your spells each phase so it can't be drawn (Cleverdore). */
  borrows_spell?: boolean;
  /** Resist: this status lands at half the stacks (rounded up); Bleed instead deals 1 per stack, not 2. */
  resist?: string;
  /** Prone: this status lands at double the stacks; Bleed instead deals 4 per stack, not 2. */
  prone?: string;
  /** Fast Recovery (Cleverdore): Burn, Poison and Bleed on it lose a third (rounded up) at the end of each of its turns. */
  fast_recovery?: boolean;
  /** Boss phases, entered when HP drops below `below` of max HP. */
  phases?: EnemyPhase[];
  intro?: string;
}

export interface EnemyPhase {
  below: number;
  name: string;
  enter_text?: string;
  /** Replaces the pattern from here on (kept as is when left out). */
  pattern?: EnemyAction[];
  /** Added on top of the passives it already has. */
  passives?: { trigger: string; every?: number; ops: Op[] }[];
}

export interface StatusDef {
  name: string;
  kind: 'buff' | 'debuff';
  color: string;
  text: string;
}

/** A familiar (data/familiars.json): one per run, acts at the start of your turn. */
export interface FamiliarDef {
  id: string;
  name: string;
  /** What it looks like (art prompt hook). */
  look: string;
  text: string;
  /** Acts on turns where turn % every == 0 (1 = every turn, 0 = never per turn). */
  every: number;
  effects: Op[];
  /** Runs once at the start of each fight (Phoenix Chick). */
  fight_start?: Op[];
  /** Rule changes for the whole fight (Grove Fawn, Mana Wisp). */
  mods?: Record<string, number>;
  /** Special code in the engine (cleanse, first_card, held_block, vanish_hit, firefly, eat_jinx, ritual_discount). */
  hook?: string;
  /** Statuses and keywords this familiar stands for. */
  covers: string[];
  /** Status/keyword icon shown until it has its own painting. */
  glyph: string;
  color: string;
  /** Numbers for hook familiars (n = the hook's amount; unlimited = no once-per-turn limit). */
  vals?: Record<string, number>;
  /** 2nd form: its own name, bigger numbers (merges over the base). */
  pro?: FamiliarStageDef;
  /** 3rd form: its own name, bigger again (merges over the 2nd). */
  max?: FamiliarStageDef;
  /** Which stage this def is (familiarAt fills it in): 0 Base, 1 PRO, 2 MAX. */
  stage?: FamiliarStage;
  /** The MAX bonus in a few words (on the MAX stage only). */
  bonus?: string;
}

/** Familiar evolution stage (Khen 2026-12-15): 0 Base, 1 PRO evolution, 2 MAX evolution. */
export type FamiliarStage = 0 | 1 | 2;

/** What an evolution stage changes; anything left out stays as the stage before. */
export type FamiliarStageDef = Partial<Pick<FamiliarDef, 'name' | 'text' | 'every' | 'effects' | 'fight_start' | 'mods' | 'vals' | 'bonus'>>;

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
  /** Cards the player may play by hand each turn (Fleeting cards and Echo's second cast don't count). */
  max_plays_per_turn: number;
  /** Nightmare nerf: an enemy move dealing this much or more at Normal (amount x times) hits at Hard's multiplier on Nightmare. */
  nightmare_hard_dmg_from?: number;
  draw_when_low: number;
  low_hand_threshold: number;
  draw_per_turn: number;
  starting_deck: string[];
  starting_random_commons: number;
  rest_heal_pct: number;
  /** Gold to evolve a card to stage 2, 3 and 4 (keys "2", "3", "4"). */
  evolve_cost: Record<string, number>;
  /** Extra runes a Grand Spell spends to evolve, by stage (any rune in its recipe). */
  evolve_grand_runes: Record<string, number>;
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
    /** Hourglass Sand and Starless Shard. */
    rare_material: number;
    rune: number;
    /** Another house's rune in the shop (3 always on offer). */
    house_rune: number;
    upgrade: number;
    upgrade_step: number;
  };
  reward_odds: Record<string, Record<string, number>>;
}
