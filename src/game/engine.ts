// Combat rules for one fight, following workbook v5 section 1:
// 2 mana on turn 1, then +1 each turn, unused mana carries over.
// Draw: hand of 2+ draws 1, fewer than 2 draws up to 3, a full hand (6) skips.
// Block is removed at the start of its owner's turn; armor stays.
//
// The engine is pure logic. Every change is pushed to `events`, and the UI
// plays those events back as animations.

import { CONFIG, ENEMIES, ORIGINS, familiarAt, RELIC_BY_ID, STATUSES, cardDef, nextLevelId, randomCommonPool } from './data';
import { grownId } from './evolve';
import { FAMILIAR_MAX_STAGE } from './familiarEvo';
import type { CardDef, EnemyAction, EnemyDef, EnemyPhase, FamiliarDef, FamiliarStage, Op } from './types';
import { WAND_BY_ID, tierArmor, tierDmg, tierHp, type Tier } from './meta';
import { POTION_BY_ID, scaledEffects } from './potions';
import { TITLE_BY_ID } from './titles';
import { CORRUPTED, corruptedMult } from './portalMath';
import { bleedPerStack, fastRecover, FAST_RECOVERY, resistStacks } from './traits';
import { masteryChance, masteryId, masteryProc, masteryBand, type MasteryPassive } from './mastery';
import { RIVAL } from './rival';
import { pushRune, trailFires, trailOps, trailRune, type TrailMatch } from './trail';

/** What a fight did, for milestones: HP lost to the enemy, the highest Bond, different Grand Spells cast. */
export interface FightStats {
  hpTaken: number;
  maxBond: number;
  grands: number;
  /** Biggest single damage dealt to the enemy (any source: cards, Poison/Burn/Bleed ticks, the spirit...). For the Portal. */
  maxHit?: number;
  /** What the run keeps from this fight (Grand Spells that reach outside the battle). Only set when it happened. */
  goldDelta?: number;
  maxHpDelta?: number;
  /** Your familiar as the fight left it, when a card changed it (null = it is gone). */
  familiar?: { id: string; stage: FamiliarStage } | null;
  /** "Once per run" cards cast, by card id. */
  spent?: string[];
  /** Damage each deck copy grew by (Living Spell), by its index in the deck you brought. */
  grown?: Record<number, number>;
}

/** What the running card knows about itself (null: a potion, relic or familiar). */
interface CardCtx {
  card: CardDef;
  firstCast: boolean;
  /** Channel: it stayed in hand from last turn. */
  held?: boolean;
  /** The card itself (missing when it is only being replayed). */
  inst?: CardInst;
}

export type Side = 'player' | 'enemy';

export interface CardInst {
  uid: number;
  def: CardDef;
  /** Index in the run's deck, for cards that came from it (each copy evolves on its own). */
  slot?: number;
}

export interface Fighter {
  hp: number;
  maxHp: number;
  block: number;
  armor: number;
  status: Record<string, number>;
}

export type FxEvent =
  | { t: 'turn'; who: Side; n: number }
  | { t: 'mana'; amount: number; total: number }
  | { t: 'draw'; uid: number }
  | { t: 'reshuffle'; count: number }
  | { t: 'discard'; uid: number }
  | { t: 'vanish'; uid: number }
  | { t: 'play'; uid: number }
  | { t: 'hit'; target: Side; dmg: number; blocked: number; armorHit: number; hpLoss: number; source: HitSource; status?: string; hp: number; block: number; armor: number }
  | { t: 'block'; target: Side; amount: number; total: number }
  | { t: 'armor'; target: Side; amount: number; total: number }
  | { t: 'blockClear'; target: Side }
  | { t: 'status'; target: Side; status: string; amount: number; all: Record<string, number> }
  | { t: 'statusSync'; target: Side; all: Record<string, number> }
  | { t: 'heal'; target: Side; amount: number; hp: number }
  | { t: 'enemyAction'; action: EnemyAction }
  | { t: 'intent' }
  | { t: 'spirit'; bond: number; who?: Side }
  /** Duel: the master plays a card from its hand (its effects follow). */
  | { t: 'masterPlay'; id: string; name: string }
  /** Your familiar acts (start of your turn, or its hook fires). */
  | { t: 'familiar'; id: string }
  /** A boss enters a new phase (new name, sometimes new moves). */
  | { t: 'phase'; name: string; text?: string }
  /** Cleverdore borrows one of your spells (and gives the last one back). */
  | { t: 'borrow'; card?: string; back?: string }
  /** A potion from the belt is drunk or thrown (before its effects). */
  | { t: 'potion'; id: string }
  /** Phoenix: you dropped to 0 HP and came back with this much. */
  | { t: 'revive'; hp: number; by?: 'ad' }
  /** Spell Mastery: this card in hand fired its passive at the start of your turn (its effects follow). */
  | { t: 'mastery'; uid: number; level: number; fx: { op: string; status?: string; amount: number }[] }
  /** Foresight: the player now looks at these top cards (top first) and picks any to discard. */
  | { t: 'foresight'; uids: number[] }
  /** Rune Trail: `who`'s trail now (a card just added a rune, or it was emptied). */
  | { t: 'trail'; who: Side; runes: string[] }
  /** Rune Trail: it fires as the turn ends (its effects follow). */
  | { t: 'trailFire'; who: Side; match: TrailMatch }
  /** Perfect Recall: the player picks `n` of these draw pile cards to draw. */
  | { t: 'recall'; uids: number[]; n: number }
  /** Cards in hand changed (Flash of Genius evolved them). */
  | { t: 'evolve'; uids: number[] }
  /** Gold won or lost in the fight. */
  | { t: 'gold'; amount: number; total: number }
  /** A card joins a pile without being drawn (Unstable's Detention Slip). */
  | { t: 'addCard'; name: string }
  /** Your familiar changed form for the run (stage -1: it left). */
  | { t: 'familiarChange'; id: string; stage: number }
  | { t: 'end'; win: boolean };

export type HitSource = 'card' | 'attack' | 'status' | 'thorns' | 'spirit' | 'potion' | 'familiar' | 'mastery' | 'trail';

/**
 * Where damage came from, for the battle history: 'spell' (your cards),
 * 'attack' (the enemy's moves), a status ('poison', 'burn', 'bleed', 'cursed'),
 * 'ritual' (HP paid for a card), 'spirit', 'thorns' or 'potion'.
 */
export type DmgKind = string;
/** Damage by kind: the full amount, and how much of it Block or Armor soaked. */
export type DmgTally = Record<DmgKind, { dmg: number; blocked: number }>;

/** One round for the battle history: your turn N and the enemy turn after it. */
export interface RoundLog {
  turn: number;
  /** Cards you played, in order. */
  cards: string[];
  /** Potions you drank or threw. */
  potions: string[];
  /** The enemy's move ('Stunned' when it lost the turn). */
  enemy: string[];
  toEnemy: DmgTally;
  toPlayer: DmgTally;
}

export interface IntentPart {
  kind: 'attack' | 'block' | 'armor' | 'debuff' | 'buff' | 'heal' | 'steal' | 'unknown';
  value?: number;
  times?: number;
  status?: string;
  /** The most stacks this move can build up (capped statuses). */
  cap?: number;
}

/** Small seeded RNG (mulberry32) so fights can be replayed in tests. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DECAYING = new Set(['weak', 'exposed', 'frail', 'burn', 'bleed', 'web']);

/**
 * Cleverdore's "Your Own Spell": a spell of your house turned against you
 * (design doc 12). Without a house he uses the Griffindale one.
 */
export const HOUSE_SPELLS: Record<string, EnemyAction> = {
  griffindale: { name: 'Stolen Griffin Roar', ops: [{ op: 'attack', amount: 4 }, { op: 'gain', status: 'power', amount: 1 }] },
  ravencrest: { name: 'Stolen Raven Hex', ops: [{ op: 'apply', status: 'frail', amount: 2 }, { op: 'apply', status: 'burn', amount: 2 }] },
  huffleball: { name: 'Stolen Badger Wall', ops: [{ op: 'block', amount: 6 }, { op: 'heal', amount: 3 }] },
  slytherwyn: { name: 'Stolen Serpent Bite', ops: [{ op: 'attack', amount: 2 }, { op: 'apply', status: 'poison', amount: 2 }] },
};
/** Buffs that last only for the turn they were gained in. */
const TURN_ONLY = ['fury', 'next_attack', 'battle_plan', 'discount', 'double_damage', 'echo_next', 'rebound_next'];
/** Most Paralyze stacks at once, on you or the enemy (25% each, so 75% at most). */
export const PARALYZE_MAX = 3;
/** The Jinx an Unstable card leaves in your discard pile. */
const UNSTABLE_CARD = '014';
/** Most a Living Spell copy can grow in one fight. */
export const GROW_PER_FIGHT = 3;
/** Dust Bunny: the debuffs it cleans off you, one stack a turn, first match first. */
const BUNNY_ORDER = ['stun', 'web', 'paralyze', 'frail', 'weak', 'exposed', 'bleed', 'burn', 'poison'];

export class Combat {
  readonly player: Fighter;
  readonly enemy: Fighter;
  readonly enemyId: string;
  readonly enemyDef: EnemyDef;
  mana = 0;
  turn = 0;
  draw: CardInst[] = [];
  hand: CardInst[] = [];
  discard: CardInst[] = [];
  vanished: CardInst[] = [];
  events: FxEvent[] = [];
  /** Battle history, one entry per round (your turn and the enemy turn after it), oldest first. */
  log: RoundLog[] = [];
  over = false;
  won = false;
  /** True from End Turn until your next turn starts (a revive then starts a fresh turn). */
  private turnEnding = false;
  get turnEndingNow(): boolean {
    return this.turnEnding;
  }
  playedThisTurn = 0;
  /** Cards played by hand this turn that count toward the play limit (Fleeting cards don't). */
  handPlays = 0;
  /** Times each card was played this fight, by card id without its evolution (for evolution). */
  plays: Record<string, number> = {};
  /** Times each deck copy was played this fight, by its index in the deck you brought (for evolution). */
  slotPlays: Record<number, number> = {};
  /** Relic powers that fire on events: foresight, familiar_summon (gaining Bond), lose_hp. */
  private triggers: Record<string, { ops: Op[]; once: boolean; used: boolean }[]> = {};
  private attackedThisTurn = false;
  private rebounded = new Set<number>();
  /** The last card played this turn (Paradox plays it again). */
  private lastPlayed: CardDef | null = null;
  private enemyStep = 0;
  private enemyTurns = 0;
  /** Boss phases entered so far (0 = none). */
  phase = 0;
  /** Cake of Many Tiers: Power already gained from lost HP. */
  private tiers = 0;
  /** The spell Cleverdore holds right now. */
  borrowed: CardInst | null = null;
  private seed: number;
  private house?: string;
  private uidSeq = 1;
  private powers: Op[] = [];
  private mods: Record<string, number> = {};
  private rand: () => number;

  private fightStartOps: Op[] = [];
  /** Foresight waiting on the player's pick: the top cards shown, top first. */
  peek: number[] | null = null;
  /** A card whose effects stopped at Foresight, finished by foresightPick. */
  private resume: { ops: Op[]; i: number; ctx: CardCtx; finish: () => void } | null = null;
  /** Perfect Recall waiting on the player's pick: draw pile cards, and how many to take. */
  choose: { uids: number[]; n: number } | null = null;
  /** True while a Foresight may stop to ask the player (top-level card ops and turn-start powers). */
  private canPeek = false;
  private turnStartPeek = false;
  /** Foresight from turn-start powers, shown once the turn's cards are drawn. */
  private laterPeek = 0;

  /** Difficulty tier: scales the enemy's HP and attack damage (Normal = base). */
  readonly tier: Tier;
  /** Corrupted mode: extra multipliers on top of the tier (HP, Armor, attack damage). */
  readonly corrupted: boolean = false;
  private readonly boostHp: number = 1;
  private readonly boostArmor: number = 1;
  private readonly boostDmg: number = 1;
  /** Wing-dust Pouch: set once the first card that costs mana is played. */
  private firstSpellDone = false;
  /** Archivist title: set once the first Grand Spell is played. */
  private firstGrandDone = false;
  /** Serpent Heir title: the first Ritual card each fight costs no HP. */
  private firstRitualDone = false;
  /** For milestones: HP lost to the enemy (not Ritual costs), the highest Bond, and the Grand Spells cast. */
  hpTaken = 0;
  maxBond = 0;
  /** Biggest single damage dealt to the enemy this fight (the Portal counts the run's biggest). */
  maxHit = 0;
  grandsCast = new Set<string>();
  /** Muggle origin: set once the first attack of the fight lands. */
  private firstAttackDone = false;
  /** Gravewatch origin: HP you come back with the first time you fall this run (0 = used up). */
  private deathSave = 0;
  /** Gravewatch origin: true once the once-per-run save happened in this fight. */
  deathSaved = false;
  /** Your familiar this run (data/familiars.json), if you have one. */
  familiar: FamiliarDef | null;
  /** A card changed the familiar this fight (the run keeps the change). */
  private familiarChanged = false;
  /** Call Familiar was used since the familiar last acted by itself. */
  private familiarCalled = false;
  /** Your gold (Midas Hex, Fool's Gold); the run takes over the difference. */
  gold = 0;
  private goldStart = 0;
  /** Card ids put on top of the first draw, in order. */
  private readonly opening: string[];
  /** Max HP gained for the rest of the run this fight. */
  private maxHpGained = 0;
  /** "Once per run" cards cast this fight, by card id. */
  readonly spent = new Set<string>();
  /** Effects that work once per fight, counted over all copies ("player:gold"). */
  private oncePerFight = new Set<string>();
  /** Living Spell: damage grown this fight, by card uid. */
  private grown = new Map<number, number>();
  /** Channel: cards that were already in hand when the turn began, by uid. */
  private held = new Set<number>();
  /** Shadow Cat: already struck this turn. */
  private catDone = false;
  /** Rune Trail: the runes of the latest cards played this turn, oldest first (the master has its own in a Duel). */
  readonly trail: Record<Side, string[]> = { player: [], enemy: [] };
  /** Runes whose once-per-fight trail effect is spent. */
  private readonly trailUsed: Record<Side, Set<string>> = { player: new Set(), enemy: new Set() };
  /** True while the trail's own ops run (their damage counts as the trail's). */
  private trailRuns = false;
  /** True while the familiar's own ops run (their thrown damage counts as the familiar's). */
  private famOps = false;
  /** Blood Bat: a Ritual card was already played this turn. */
  private ritualThisTurn = false;
  /** Moon Tortoise: cards still in hand when this turn began. */
  private kept = 0;
  /** Spell Mastery levels by card id (meta.mastery), M1-M10. */
  private readonly mastery: Record<string, number>;
  /** Passives fired this fight (tests and the battle history). */
  masteryProcs = 0;
  /**
   * Duel (Khen 2026-12-18): the foe is a house master playing its own
   * cards with the same rules as you (mana, draw, hand size, play limit).
   * Null in every other fight.
   */
  readonly duel: { house: string } | null = null;
  /** The master's piles, mana and turn-start powers (Duel only). */
  readonly master = { draw: [] as CardInst[], hand: [] as CardInst[], discard: [] as CardInst[], vanished: [] as CardInst[], mana: 0, powers: [] as Op[], lastPlayed: null as CardDef | null, played: 0, handPlays: 0, rebounded: new Set<number>(), held: new Set<number>(), plan: [] as CardInst[] };
  /** Whose card is running right now (card numbers like "Brave" and "Overflow" read that side). */
  private acting: Side = 'player';

  constructor(
    enemyId: string,
    opts: {
      seed?: number;
      deck?: string[];
      playerHp?: number;
      playerMaxHp?: number;
      relics?: string[];
      tier?: Tier;
      origin?: string;
      /** Rule changes from the run (boss bonus picks: extra_mana, extra_draw, max_hand). */
      mods?: Record<string, number>;
      /** Your house (Cleverdore turns its spells against you). */
      house?: string;
      /** Gravewatch: once per run, fall to 0 HP and come back with this much (0 once used). */
      deathSave?: number;
      /** The title you hold (milestone reward): its passive works like the origin's. */
      title?: string;
      /** Your familiar (data/familiars.json). */
      familiar?: string;
      /** Its evolution stage this run (0 Base, 1 PRO, 2 MAX). */
      familiarStage?: FamiliarStage;
      /** Corrupted mode: Nightmare stats x config corrupted.hp / dmg (Cleverdore x corrupted.boss). */
      corrupted?: boolean;
      /** Corrupted level (1-3): every Corrupted boost x config corrupted.levels. */
      corruptedLevel?: number;
      /** Spell Mastery levels by card id (meta.mastery). */
      mastery?: Record<string, number>;
      /** Duel: the master's house, name and deck (deck ids with their level tags). */
      duel?: { house: string; name: string; deck: string[]; intro?: string };
      /** A wand's "next fight" active skill: extra fight-start effects. */
      buff?: Op[];
      /** Your gold when the fight starts. */
      gold?: number;
      /** The first hand, by card id in draw order (the tutorial fight). Cards the deck lacks are passed over. */
      opening?: string[];
    } = {},
  ) {
    this.seed = opts.seed ?? Date.now();
    this.rand = rng(this.seed);
    this.house = opts.house;
    this.enemyId = enemyId;
    this.enemyDef = opts.duel ? Combat.masterDef(opts.duel.name, opts.duel.intro) : ENEMIES[enemyId];
    if (!this.enemyDef) throw new Error(`Unknown enemy ${enemyId}`);
    const maxHp = opts.playerMaxHp ?? CONFIG.start_hp;
    this.player = { hp: opts.playerHp ?? maxHp, maxHp, block: 0, armor: 0, status: {} };
    this.tier = opts.tier ?? 'normal';
    if (opts.corrupted) {
      this.corrupted = true;
      const boss = enemyId === 'cleverdore';
      const k = corruptedMult(opts.corruptedLevel);
      this.boostHp = (boss ? CORRUPTED.boss_hp : CORRUPTED.hp) * k;
      this.boostArmor = (boss ? CORRUPTED.boss_armor : CORRUPTED.armor) * k;
      this.boostDmg = (boss ? CORRUPTED.boss_dmg : CORRUPTED.dmg) * k;
    }
    const ehp = tierHp(this.enemyDef.hp, this.tier, this.boostHp);
    this.enemy = { hp: ehp, maxHp: ehp, block: 0, armor: 0, status: {} };
    this.enemy.armor = tierArmor(this.enemyDef.start_armor ?? 0, this.tier, this.boostArmor);
    // Weeping Book Ghost: shown as a status so the player can read it
    if (this.enemyDef.hit_reduction) this.enemy.status.intangible = this.enemyDef.hit_reduction;
    for (const [k, v] of Object.entries(opts.mods ?? {})) this.mods[k] = (this.mods[k] ?? 0) + v;
    const deck = opts.deck ?? Combat.startingDeck(this.rand);
    this.draw = deck.map((id, slot) => ({ uid: this.uidSeq++, def: cardDef(id), slot }));
    this.shuffle(this.draw);
    // Relics (and the wand, passed in the same list): fight-start effects,
    // start-of-turn powers and rule mods (max hand).
    // the origin's passive works like a relic: rule mods and powers
    const originFx = (ORIGINS[opts.origin ?? '']?.effects ?? []) as Op[];
    const titleFx = TITLE_BY_ID[opts.title ?? '']?.effects ?? [];
    for (const effects of [originFx, titleFx, ...(opts.relics ?? []).map((rid) => (RELIC_BY_ID[rid] ?? WAND_BY_ID[rid])?.effects ?? [])]) {
      for (const e of effects) {
        if (e.op === 'mod') this.mods[e.key!] = (this.mods[e.key!] ?? 0) + (e.value ?? 0);
        else if (e.op === 'power' && e.trigger === 'fight_start') this.fightStartOps.push(...(e.ops ?? []));
        else if (e.op === 'power' && e.trigger === 'turn_start') this.powers.push(e);
        else if (e.op === 'power' && e.trigger) (this.triggers[e.trigger] ??= []).push({ ops: e.ops ?? [], once: !!(e as Op & { once?: boolean }).once, used: false });
      }
    }
    // the familiar: rule changes (Grove Fawn, Mana Wisp) and fight-start effects (Phoenix Chick)
    // at its evolution stage (PRO / MAX numbers and bonuses, Khen 2026-12-15)
    this.familiar = familiarAt(opts.familiar ?? '', opts.familiarStage ?? 0);
    for (const [k, v] of Object.entries(this.familiar?.mods ?? {})) this.mods[k] = (this.mods[k] ?? 0) + v;
    if (this.familiar?.fight_start) this.fightStartOps.push(...this.familiar.fight_start);
    if (opts.buff?.length) this.fightStartOps.push(...opts.buff);
    // Stormborn: start each fight with Paralyze (checked when turn 1's mana comes in)
    if (this.mods.start_paralyze) this.player.status.paralyze = this.mods.start_paralyze;
    this.deathSave = opts.deathSave ?? 0;
    this.gold = this.goldStart = opts.gold ?? 0;
    this.opening = opts.opening ?? [];
    this.mastery = opts.mastery ?? {};
    if (opts.duel) {
      this.duel = { house: opts.duel.house };
      this.enemy.hp = this.enemy.maxHp = RIVAL.hp;
      this.master.draw = opts.duel.deck.map((id) => ({ uid: this.uidSeq++, def: cardDef(id) }));
      this.shuffle(this.master.draw);
      this.readyFirst(this.master.draw);
      // the master's hand is drawn ahead (now its first, later at the end of
      // each of its turns), so its next move can be shown as an intent
      this.masterDraw(RIVAL.start_hand);
      this.planMaster();
    }
  }

  /** The stand-in enemy entry for a house master (Duel): no moves of its own, it plays cards. */
  static masterDef(name: string, intro?: string): EnemyDef {
    return { name, act: 1, tier: 'boss', hp: RIVAL.hp, anim: 'master', pattern: [{ name: 'Cards', ops: [] }], ...(intro ? { intro } : {}) };
  }

  /**
   * v6 starter kit: Basic Attack, Zap, 2 Ward (config starting_deck). With a
   * house, its starter card joins; without one (quick test fights) a random house's.
   */
  static startingDeck(rand: () => number, house?: string): string[] {
    const ids = [...CONFIG.starting_deck];
    const pool = randomCommonPool();
    for (let i = 0; i < CONFIG.starting_random_commons && pool.length; i++) ids.push(pool[Math.floor(rand() * pool.length)].id);
    const houses = Object.keys(CONFIG.house_starters);
    const h = house ?? houses[Math.floor(rand() * houses.length)];
    if (CONFIG.house_starters[h]) ids.push(CONFIG.house_starters[h]);
    return ids;
  }

  // ------------------------------------------------------------ helpers
  private shuffle<T>(a: T[]): void {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
  }
  /** Ready: these cards go on top of a fresh draw pile, so they are in the first hand. */
  private readyFirst(pile: CardInst[]): void {
    const ready = pile.filter((c) => c.def.keywords.includes('ready'));
    if (!ready.length) return;
    const rest = pile.filter((c) => !ready.includes(c));
    pile.splice(0, pile.length, ...rest, ...ready);
  }
  /** Puts one copy of each of these cards (any level) on top of the draw pile, the first id on top. */
  private openWith(ids: string[]): void {
    const top: CardInst[] = [];
    for (const id of ids) {
      const i = this.draw.findIndex((c) => c.def.id.split('@')[0] === id);
      if (i >= 0) top.unshift(...this.draw.splice(i, 1));
    }
    this.draw.push(...top);
  }
  private emit(e: FxEvent): void {
    this.events.push(e);
    this.record(e);
  }

  /** Keeps the battle history (log) up to date from the events. */
  private record(e: FxEvent): void {
    if (e.t === 'turn' && e.who === 'player') {
      this.log.push({ turn: e.n, cards: [], potions: [], enemy: [], toEnemy: {}, toPlayer: {} });
      return;
    }
    const r = this.log[this.log.length - 1];
    if (!r) return;
    if (e.t === 'enemyAction') r.enemy.push(e.action.name);
    else if (e.t === 'masterPlay') r.enemy.push(e.name);
    else if (e.t === 'potion') r.potions.push(POTION_BY_ID[e.id]?.name ?? e.id);
    else if (e.t === 'hit') {
      const kind = e.status ?? (e.source === 'card' ? 'spell' : e.source);
      const tally = e.target === 'enemy' ? r.toEnemy : r.toPlayer;
      const t = (tally[kind] ??= { dmg: 0, blocked: 0 });
      t.dmg += e.dmg;
      t.blocked += e.blocked + e.armorHit;
    }
  }

  /** Damage over the whole fight so far, by kind. */
  logTotals(): { toEnemy: DmgTally; toPlayer: DmgTally } {
    const sum = (pick: (r: RoundLog) => DmgTally): DmgTally => {
      const out: DmgTally = {};
      for (const r of this.log)
        for (const [k, v] of Object.entries(pick(r))) {
          const t = (out[k] ??= { dmg: 0, blocked: 0 });
          t.dmg += v.dmg;
          t.blocked += v.blocked;
        }
      return out;
    };
    return { toEnemy: sum((r) => r.toEnemy), toPlayer: sum((r) => r.toPlayer) };
  }
  /** Takes the events produced since the last call. */
  flush(): FxEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }
  st(who: Fighter, s: string): number {
    return who.status[s] ?? 0;
  }
  private side(who: Fighter): Side {
    return who === this.player ? 'player' : 'enemy';
  }
  maxHand(): number {
    // Web (Thornqueen Spider, Acro): 1 less for a turn
    return Math.max(1, (this.duel ? RIVAL.max_hand : CONFIG.max_hand) + (this.mods.max_hand ?? 0) - this.st(this.player, 'web'));
  }

  /**
   * Steady per-turn gain from powers that fire at every turn start (no
   * every/turn/condition), e.g. Lion's Banner style relics or Growth cards.
   */
  private everyTurn(op: string): number {
    let n = 0;
    for (const p of this.powers) {
      if (p.every && p.every > 1) continue;
      if ((p as Op & { turn?: number }).turn) continue;
      for (const o of p.ops ?? []) if (o.op === op && !o.only && !o.if && typeof o.amount === 'number') n += o.amount;
    }
    return n;
  }
  /** Mana gained at the start of each turn after turn 1 (battle stats row). */
  manaPerTurn(): number {
    if (this.duel) return RIVAL.mana_per_turn + (this.mods.extra_mana ?? 0);
    return CONFIG.mana_per_turn + (this.mods.extra_mana ?? 0) + this.everyTurn('mana');
  }
  /** Cards drawn at the start of each turn after turn 1, with a normal hand (battle stats row). */
  drawPerTurn(): number {
    if (this.duel) return RIVAL.draw_per_turn + (this.mods.extra_draw ?? 0);
    return CONFIG.draw_per_turn + (this.mods.extra_draw ?? 0) + this.everyTurn('draw');
  }
  /** Low-hand refill: with fewer than low_hand_threshold cards, draw up to this many (Ever-full Inkwell: +1). */
  drawWhenLow(): number {
    return CONFIG.draw_when_low + (this.mods.low_hand_draw ?? 0);
  }

  /** Mana a card costs right now (Tailwind makes the next spell 1 cheaper). */
  costOf(c: CardInst): number {
    if (c.def.cost <= 0) return c.def.cost;
    // Wing-dust Pouch: the first card that costs mana each fight is 1 cheaper
    const pouch = this.firstSpellDone ? 0 : this.mods.first_spell_discount ?? 0;
    // Archivist title: the first Grand Spell each fight is 1 cheaper
    const grand = c.def.grand && !this.firstGrandDone ? this.mods.first_grand_discount ?? 0 : 0;
    return Math.max(0, c.def.cost - this.st(this.player, 'discount') - pouch - grand);
  }

  /** HP a Ritual card costs right now (Keeper's Lantern: 1 less, never below 1; Serpent Heir: the first one each fight is free). */
  hpCostOf(c: CardInst): number {
    const hp = c.def.hp_cost ?? 0;
    if (hp > 0 && !this.firstRitualDone && (this.mods.first_ritual_free ?? 0) > 0) return 0;
    const n = hp > 0 ? Math.max(1, hp - (this.mods.ritual_discount ?? 0)) : 0;
    // Blood Bat: the first Ritual card each turn costs 1 less HP (can be free)
    // Blood Bat: the first Ritual each turn costs 1 less HP (PRO/MAX 2), never below 0
    return n > 0 && this.hook('ritual_discount') && !this.ritualThisTurn ? Math.max(0, n - this.famVal('n', 1)) : n;
  }

  /** Most cards you may play by hand in one turn (config max_plays_per_turn). */
  playLimit(): number {
    if (this.duel) return RIVAL.max_plays;
    return CONFIG.max_plays_per_turn ?? Infinity;
  }

  /** Whether playing this card uses one of the turn's plays (Fleeting cards are free). */
  countsAsPlay(c: CardInst): boolean {
    return !c.def.keywords.includes('fleeting');
  }

  /** True when the play limit stops this card (it would be playable otherwise). */
  limitReached(c: CardInst): boolean {
    return this.countsAsPlay(c) && this.handPlays >= this.playLimit();
  }

  /** True while a card waits for the player to pick cards (Foresight, Perfect Recall). */
  get waiting(): boolean {
    return !!this.peek || !!this.choose;
  }

  /** A "once per run" card (each works a single time in a whole run). */
  private isOnce(c: CardInst): boolean {
    return c.def.keywords.includes('once_per_run');
  }

  /** True when playing this card now would do nothing at all, so it can't be played. */
  private pointless(c: CardInst): boolean {
    if (this.isOnce(c) && this.spent.has(c.def.id.split('@')[0])) return true;
    return c.def.effects.some(
      (o) =>
        (o.op === 'lose_gold' && this.gold <= 0) ||
        (o.op === 'evolve_familiar' && (!this.familiar || (this.familiar.stage ?? 0) >= FAMILIAR_MAX_STAGE)) ||
        (o.op === 'gain' && o.status === 'guardian' && (!this.familiar || this.st(this.player, 'guardian') > 0)),
    );
  }

  canPlay(c: CardInst): boolean {
    const hp = this.hpCostOf(c);
    return !this.over && !this.limitReached(c) && !this.waiting && !this.pointless(c) && c.def.cost >= 0 && !c.def.keywords.includes('jinx') && this.costOf(c) <= this.mana && (hp === 0 || this.player.hp > hp);
  }

  // ------------------------------------------------------------ flow
  start(): FxEvent[] {
    if (this.enemyDef.borrows_spell) this.borrow();
    this.playerTurnStart();
    // after the turn starts, so relic Block is not cleared straight away
    this.turnStartPeek = true;
    this.runOps(this.fightStartOps, this.player, null);
    this.turnStartPeek = false;
    // fight-start Foresight (Seer, Star Chart, Starfallen) adds up into one pick the player makes
    if (this.laterPeek > 0 && !this.over) {
      const n = this.laterPeek;
      this.laterPeek = 0;
      this.canPeek = true;
      this.foresight(n);
      this.canPeek = false;
    }
    return this.flush();
  }

  private playerTurnStart(): void {
    this.turn++;
    this.playedThisTurn = 0;
    this.handPlays = 0;
    this.attackedThisTurn = false;
    this.lastPlayed = null;
    this.catDone = false;
    this.ritualThisTurn = false;
    this.kept = this.hand.length;
    this.held = new Set(this.hand.map((c) => c.uid));
    this.emit({ t: 'turn', who: 'player', n: this.turn });
    // Fossil Ward / Unbreakable keep Block for one turn, Tide of Ages for the fight
    if (this.st(this.player, 'retain') > 0 && this.st(this.player, 'barricade') <= 0) {
      delete this.player.status.retain;
      this.emit({ t: 'statusSync', target: 'player', all: { ...this.player.status } });
    } else if (this.player.block > 0 && this.st(this.player, 'barricade') <= 0) {
      this.player.block = 0;
      this.emit({ t: 'blockClear', target: 'player' });
    }
    if (this.player.status.thorns) {
      delete this.player.status.thorns;
      this.emit({ t: 'statusSync', target: 'player', all: { ...this.player.status } });
    }
    this.startOfTurnStatus(this.player);
    if (this.over) return;
    this.stanceReady(this.player);
    // Dust Bunny cleans before the turn's Stun, Web and Paralyze checks
    if (this.hook('cleanse') && this.familiarTurn()) this.bunny();
    // Grey Lady: half damage on every other one of your turns (2nd, 4th, ...)
    if (this.enemyDef.half_damage_alternate) {
      if (this.turn % 2 === 0) this.enemy.status.ethereal = 1;
      else delete this.enemy.status.ethereal;
      this.emit({ t: 'statusSync', target: 'enemy', all: { ...this.enemy.status } });
    }
    // Stormborn: 1 more mana on turn 1
    let gain = this.duel
      ? (this.turn === 1 ? RIVAL.start_mana : RIVAL.mana_per_turn) + (this.mods.extra_mana ?? 0)
      : (this.turn === 1 ? CONFIG.start_mana + (this.mods.start_mana_bonus ?? 0) : CONFIG.mana_per_turn) + (this.mods.extra_mana ?? 0);
    // Paralyze on you: 25% per stack to get 1 less mana this turn, loses 1 stack per check
    if (this.st(this.player, 'paralyze') > 0) {
      if (this.rand() < 0.25 * this.st(this.player, 'paralyze')) gain = Math.max(0, gain - 1);
      this.player.status.paralyze -= 1;
      if (this.player.status.paralyze <= 0) delete this.player.status.paralyze;
      this.emit({ t: 'statusSync', target: 'player', all: { ...this.player.status } });
    }
    const extra = this.st(this.player, 'mana_next');
    if (extra) {
      delete this.player.status.mana_next;
      this.emit({ t: 'statusSync', target: 'player', all: { ...this.player.status } });
    }
    this.mana += gain + extra;
    this.emit({ t: 'mana', amount: gain + extra, total: this.mana });
    this.bondFade();
    this.trailArrives(this.player);
    // Ember Clock: the delayed Burn lands now
    const clock = this.st(this.player, 'ember_clock');
    if (clock) {
      delete this.player.status.ember_clock;
      this.applyStatus(this.enemy, 'burn', clock);
    }
    for (const p of this.powers) {
      if (p.trigger !== 'turn_start') continue;
      if (p.every && (this.turn - 1) % p.every !== 0) continue;
      if ((p as Op & { turn?: number }).turn && (p as Op & { turn?: number }).turn !== this.turn) continue;
      this.turnStartPeek = true;
      this.runOps(p.ops ?? [], this.player, null);
      this.turnStartPeek = false;
    }
    if (this.over) return; // Serpent Eye's Cursed can finish the enemy
    // Stun on you (Cleverdore's Pop Quiz, Detention): this turn's draw is skipped
    const stunned = this.turn > 1 && this.st(this.player, 'stun') > 0;
    if (this.st(this.player, 'stun') > 0) {
      delete this.player.status.stun;
      this.emit({ t: 'statusSync', target: 'player', all: { ...this.player.status } });
    }
    if (this.turn === 1) {
      this.readyFirst(this.draw);
      this.openWith(this.opening);
    }
    if (this.turn === 1) this.drawCards((this.duel ? RIVAL.start_hand : CONFIG.start_hand) + (this.mods.extra_start_card ?? 0));
    else if (stunned) {
      /* stunned: no draw this turn */
    } else if (this.hand.length >= this.maxHand()) {
      /* full hand skips the draw */
    } else if (this.hand.length < CONFIG.low_hand_threshold) this.drawCards(this.drawWhenLow() - this.hand.length);
    else this.drawCards((this.duel ? RIVAL.draw_per_turn : CONFIG.draw_per_turn) + (this.mods.extra_draw ?? 0));
    // Prophecy: draw extra next turn
    const more = this.st(this.player, 'draw_next');
    if (more) {
      delete this.player.status.draw_next;
      this.emit({ t: 'statusSync', target: 'player', all: { ...this.player.status } });
      this.drawCards(more);
    }
    // the familiar acts once the turn's cards are drawn
    this.familiarActs();
    if (this.over) return;
    // Spell Mastery: each card in hand may fire its passive
    this.masteryTurn();
    if (this.over) return;
    // a turn-start Foresight looks at the pile after this turn's draw
    // (on turn 1, start() adds the fight-start Foresight and shows them as one pick)
    if (this.laterPeek > 0 && !this.over && this.turn > 1) {
      const n = this.laterPeek;
      this.laterPeek = 0;
      this.canPeek = true;
      this.foresight(n);
      this.canPeek = false;
    }
    this.emit({ t: 'intent' });
  }

  /**
   * Spell Mastery (design/spell-mastery-passives.md): every card in your hand
   * when the turn's draw is done rolls 5% per Mastery level. Cards drawn by a
   * passive wait for next turn. A proc is not a play: no mana, no play limit,
   * no "when you play" effects.
   */
  /** This fight's Mastery level for a card (0 = none). */
  masteryOf(def: CardDef): number {
    return this.mastery[masteryId(def.id)] ?? 0;
  }

  private masteryTurn(): void {
    if (!Object.keys(this.mastery).length) return;
    for (const c of [...this.hand]) {
      if (this.over) return;
      if (!this.hand.includes(c)) continue;
      const level = this.mastery[masteryId(c.def.id)] ?? 0;
      if (level <= 0) continue;
      if (this.rand() >= masteryChance(level)) continue;
      const ps = masteryProc(c.def, level, this.rand);
      if (!ps.length) continue;
      this.masteryProcs++;
      const band = masteryBand(level);
      this.emit({ t: 'mastery', uid: c.uid, level, fx: ps.map((p) => ({ op: p.op, status: p.status, amount: p.amount[band] })) });
      for (const p of ps) this.masteryOp(p, p.amount[band]);
    }
  }

  private masteryOp(p: MasteryPassive, n: number): void {
    if (this.over || n <= 0) return;
    const foe = this.enemy;
    switch (p.op) {
      case 'hit':
        // a proc's own damage never counts toward the Portal's biggest hit (hit() skips 'mastery')
        if (p.pierce) {
          const kept = foe.block;
          foe.block = 0;
          this.hit(foe, n, 'mastery');
          foe.block = kept;
        } else this.hit(foe, n, 'mastery');
        break;
      case 'strip_armor': {
        // Void: remove Armor, or Block when it has no Armor
        if (foe.armor > 0) {
          foe.armor = Math.max(0, foe.armor - n);
          this.emit({ t: 'armor', target: 'enemy', amount: -n, total: foe.armor });
        } else if (foe.block > 0) {
          foe.block = Math.max(0, foe.block - n);
          this.emit({ t: 'block', target: 'enemy', amount: -n, total: foe.block });
        }
        break;
      }
      case 'block':
        this.gainBlock(this.player, n);
        break;
      default:
        this.runOps([{ op: p.op, status: p.status, amount: n }], this.player, null);
    }
  }

  /**
   * Bond (Huffleball): the Hearth Spirit stays while you have Bond. At the end
   * of each of your turns it deals half X damage and gives you half X Block,
   * where X is your Bond, rounded up (Hearthfire: it also applies half X Burn;
   * Ancient Grove: it heals half X).
   */
  private hearthSpirit(p: Fighter = this.player): void {
    const foe = p === this.player ? this.enemy : this.player;
    const x = this.st(p, 'bond');
    if (x <= 0) return;
    const half = Math.ceil(x / 2);
    this.emit({ t: 'spirit', bond: x, who: this.side(p) });
    this.hit(foe, half, 'spirit');
    if (this.over) return;
    this.gainBlock(p, half);
    // Grove Fawn: Hearthfire and Ancient Grove always on (your relics and familiar only)
    const mine = p === this.player;
    if (this.st(p, 'spirit_burn') > 0 || (mine && this.mods.spirit_burn_always)) this.applyStatus(foe, 'burn', half);
    if (this.st(p, 'spirit_mend') > 0 || (mine && this.mods.spirit_mend_always)) this.heal(p, half);
  }

  /** Bond goes down by 1 at the start of each of its owner's turns; at 0 the spirit leaves. */
  private bondFade(p: Fighter = this.player): void {
    const b = this.st(p, 'bond');
    if (b <= 0) return;
    p.status.bond = b - 1;
    if (p.status.bond <= 0) {
      delete p.status.bond;
      delete p.status.spirit_burn;
      delete p.status.spirit_mend;
    }
    this.emit({ t: 'statusSync', target: this.side(p), all: { ...p.status } });
  }

  /** Rune Trail: a played card adds its left rune; past the last slot the oldest drops off. */
  private addToTrail(who: Side, def: CardDef): void {
    const rune = trailRune(def);
    if (!rune) return;
    this.trail[who] = pushRune(this.trail[who], rune);
    this.emit({ t: 'trail', who, runes: this.trail[who] });
  }

  /** What `who`'s trail would do if the turn ended now. */
  trailNow(who: Side = 'player'): TrailMatch | null {
    return this.trailMatchOf(who, this.trail[who]);
  }

  /** What these runes would do on `who`'s trail (the screen plays events back later than they happen). */
  trailMatchOf(who: Side, runes: string[]): TrailMatch | null {
    return trailFires(runes, this.trailUsed[who]);
  }

  /** The turn ends: the trail fires (a pair small, three of a kind big), then empties. */
  private fireTrail(who: Side): void {
    if (this.over || !this.trail[who].length) return;
    const match = this.trailNow(who);
    if (match) {
      if (match.size === 'big') this.trailUsed[who].add(match.rune);
      this.emit({ t: 'trailFire', who, match });
      this.trailRuns = true;
      this.runOps(trailOps(match), who === 'player' ? this.player : this.enemy, null);
      this.trailRuns = false;
    }
    this.trail[who] = [];
    this.emit({ t: 'trail', who, runes: [] });
  }

  /** Trail effects that waited for this turn: Fury, and the first card's discount. */
  private trailArrives(p: Fighter): void {
    for (const [from, to] of [['fury_next', 'fury'], ['discount_next', 'discount']]) {
      const n = this.st(p, from);
      if (!n) continue;
      delete p.status[from];
      this.applyStatus(p, to, n);
    }
  }

  endTurn(): FxEvent[] {
    if (this.over || this.waiting) return this.flush();
    // Fleeting cards vanish, jinxes are discarded; everything else stays in hand.
    for (const c of [...this.hand]) {
      if (c.def.keywords.includes('fleeting')) {
        this.moveOut(c, 'vanish');
        this.onVanish();
      }
      else if (c.def.keywords.includes('jinx')) this.moveOut(c, 'discard');
    }
    // the Hearth Spirit acts as your turn ends, so its Block guards the enemy's turn
    this.turnEnding = true;
    // the Rune Trail first, so Bond it gives already counts for the spirit
    this.fireTrail('player');
    if (!this.over) this.hearthSpirit();
    if (!this.over) this.endOfTurnStatus(this.player);
    if (!this.over) this.enemyTurn();
    if (!this.over) this.playerTurnStart();
    if (!this.over) this.turnEnding = false;
    return this.flush();
  }

  /**
   * Rewarded-ad revive: after you fall, back on your feet at `hp`. The enemy
   * keeps its HP, Block and statuses. If you fell while your turn was ending
   * (end-of-turn effects or the enemy's turn), a fresh turn of yours starts;
   * if you fell during your own turn, that turn simply goes on.
   */
  revive(hp: number): FxEvent[] {
    if (!this.over || this.won || this.player.hp > 0) return this.flush();
    this.over = false;
    this.player.hp = Math.max(1, Math.min(this.player.maxHp, Math.round(hp)));
    this.emit({ t: 'revive', hp: this.player.hp, by: 'ad' });
    if (this.turnEnding) {
      this.playerTurnStart();
      if (!this.over) this.turnEnding = false;
    }
    return this.flush();
  }

  private enemyTurn(): void {
    if (this.duel) return this.masterTurn();
    this.enemyTurns++;
    this.emit({ t: 'turn', who: 'enemy', n: this.enemyTurns });
    if (this.enemy.block > 0) {
      this.enemy.block = 0;
      this.emit({ t: 'blockClear', target: 'enemy' });
    }
    this.startOfTurnStatus(this.enemy);
    if (this.over) return;
    for (const p of this.enemyPassives()) {
      if (p.trigger !== 'turn_start') continue;
      if (p.every && this.enemyTurns % p.every !== 0) continue;
      this.enemyOps(p.ops);
    }
    let skip = false;
    if (this.st(this.enemy, 'stun') > 0) {
      delete this.enemy.status.stun;
      skip = true;
    } else if (this.st(this.enemy, 'paralyze') > 0) {
      // 25% per stack to skip the action; loses 1 stack each check
      skip = this.rand() < 0.25 * this.st(this.enemy, 'paralyze');
      this.enemy.status.paralyze -= 1;
      if (this.enemy.status.paralyze <= 0) delete this.enemy.status.paralyze;
      this.emit({ t: 'statusSync', target: 'enemy', all: { ...this.enemy.status } });
    }
    if (skip) {
      // the skipped action is not lost: it comes next turn
      this.emit({ t: 'enemyAction', action: { name: 'Stunned', ops: [] } });
    } else {
      const action = this.nextAction();
      this.enemyStep++;
      this.emit({ t: 'enemyAction', action });
      this.enemyOps(action.ops);
    }
    if (this.over) return;
    this.endOfTurnStatus(this.enemy);
  }

  // ------------------------------------------------------------ Duel master

  /**
   * The house master's turn (Duel): the same rules as yours. Block goes,
   * statuses tick, it gains mana (start_mana on its first turn, then
   * mana_per_turn; unspent mana carries over), draws, then plays cards from its
   * hand (masterPick) until it can't or hits the play limit.
   */
  private masterTurn(): void {
    const e = this.enemy;
    const m = this.master;
    this.enemyTurns++;
    m.played = 0;
    m.handPlays = 0;
    m.lastPlayed = null;
    this.emit({ t: 'turn', who: 'enemy', n: this.enemyTurns });
    if (this.st(e, 'retain') > 0 && this.st(e, 'barricade') <= 0) {
      delete e.status.retain;
      this.emit({ t: 'statusSync', target: 'enemy', all: { ...e.status } });
    } else if (e.block > 0 && this.st(e, 'barricade') <= 0) {
      e.block = 0;
      this.emit({ t: 'blockClear', target: 'enemy' });
    }
    if (e.status.thorns) {
      delete e.status.thorns;
      this.emit({ t: 'statusSync', target: 'enemy', all: { ...e.status } });
    }
    this.startOfTurnStatus(e);
    if (this.over) return;
    this.stanceReady(e);
    let gain = this.enemyTurns === 1 ? RIVAL.start_mana : RIVAL.mana_per_turn;
    if (this.st(e, 'paralyze') > 0) {
      if (this.rand() < 0.25 * this.st(e, 'paralyze')) gain = Math.max(0, gain - 1);
      e.status.paralyze -= 1;
      if (e.status.paralyze <= 0) delete e.status.paralyze;
    }
    const extra = this.st(e, 'mana_next');
    delete e.status.mana_next;
    m.mana += gain + extra;
    this.bondFade(e);
    this.trailArrives(e);
    const clock = this.st(e, 'ember_clock');
    if (clock) {
      delete e.status.ember_clock;
      this.applyStatus(this.player, 'burn', clock);
    }
    this.acting = 'enemy';
    for (const p of m.powers) {
      if (this.over) break;
      if (p.trigger !== 'turn_start') continue;
      if (p.every && (this.enemyTurns - 1) % p.every !== 0) continue;
      this.runOps(p.ops ?? [], e, null);
    }
    this.acting = 'player';
    if (this.over) return;
    // Stun: no draw at the end of this turn
    const stunned = this.st(e, 'stun') > 0;
    delete e.status.stun;
    this.emit({ t: 'statusSync', target: 'enemy', all: { ...e.status } });
    this.emit({ t: 'intent' });
    // the shown plan first (cards still in hand it can still pay for), then anything else worth it
    for (const c of m.plan) {
      if (this.over) break;
      if (m.hand.includes(c) && this.masterCanPlay(c)) this.masterPlay(c);
    }
    m.plan = [];
    for (let guard = 0; guard < 40 && !this.over; guard++) {
      const c = this.masterPick();
      if (!c) break;
      this.masterPlay(c);
    }
    if (this.over) return;
    for (const c of [...m.hand]) {
      if (!c.def.keywords.includes('fleeting')) continue;
      m.hand.splice(m.hand.indexOf(c), 1);
      m.vanished.push(c);
    }
    this.fireTrail('enemy');
    if (this.over) return;
    for (const c of m.hand.filter((x) => x.def.keywords.includes('jinx'))) {
      m.hand.splice(m.hand.indexOf(c), 1);
      m.discard.push(c);
    }
    m.held = new Set(m.hand.map((c) => c.uid));
    this.hearthSpirit(e);
    if (this.over) return;
    this.endOfTurnStatus(e);
    if (this.over) return;
    // next turn's hand comes in now, so you see what it will do
    if (stunned) {
      /* stunned: no draw this turn */
    } else if (m.hand.length >= this.masterMaxHand()) {
      /* full hand skips the draw */
    } else if (m.hand.length < CONFIG.low_hand_threshold) this.masterDraw(CONFIG.draw_when_low - m.hand.length);
    else this.masterDraw(RIVAL.draw_per_turn);
    const more = this.st(e, 'draw_next');
    if (more) {
      delete e.status.draw_next;
      this.masterDraw(more);
    }
    this.emit({ t: 'statusSync', target: 'enemy', all: { ...e.status } });
    this.planMaster();
    this.emit({ t: 'intent' });
  }

  /**
   * The cards the master means to play next turn (its intent): the same greedy
   * pick as its turn, on its current hand with next turn's mana.
   */
  private planMaster(): void {
    const m = this.master;
    const saved = { mana: m.mana, handPlays: m.handPlays, hand: m.hand };
    const gain = this.enemyTurns === 0 ? RIVAL.start_mana : RIVAL.mana_per_turn;
    m.mana += gain + this.st(this.enemy, 'mana_next');
    m.handPlays = 0;
    m.hand = [...m.hand];
    const plan: CardInst[] = [];
    for (let guard = 0; guard < 40; guard++) {
      const c = this.masterPick();
      if (!c) break;
      plan.push(c);
      m.mana -= this.masterCost(c);
      if (!c.def.keywords.includes('fleeting')) m.handPlays++;
      m.hand.splice(m.hand.indexOf(c), 1);
    }
    Object.assign(m, saved);
    m.plan = plan;
  }

  /** What the master's planned cards add up to, as intent tiles (Duel). */
  private masterIntent(): IntentPart[] {
    const e = this.enemy;
    const p = this.player;
    let dmg = 0;
    let hits = 0;
    let one = 0;
    let block = 0;
    let armor = 0;
    let heal = 0;
    const debuffs: Record<string, number> = {};
    const buffs: Record<string, number> = {};
    let other = false;
    this.acting = 'enemy';
    for (const c of this.master.plan) {
      const times = c.def.keywords.includes('echo') ? 2 : 1;
      const ctx: CardCtx = { card: c.def, firstCast: false, held: this.master.held.has(c.uid) };
      for (const o of c.def.effects) {
        if (o.only && !this.cond(o.only, ctx, p)) continue;
        let a = this.num(o.amount);
        if (o.if && o.alt !== undefined && this.cond(o.if, ctx, p)) a = o.alt;
        for (let k = 0; k < times; k++)
          switch (o.op) {
            case 'damage': {
              const n = o.times === undefined ? 1 : this.num(o.times);
              const v = this.attackValue(e, p, a);
              dmg += v * n;
              hits += n;
              one = v;
              break;
            }
            case 'hit':
              dmg += a;
              hits++;
              one = a;
              break;
            case 'block':
              block += a;
              break;
            case 'armor':
              armor += a;
              break;
            case 'heal':
              heal += a;
              break;
            case 'apply':
              debuffs[o.status!] = (debuffs[o.status!] ?? 0) + a;
              break;
            case 'gain':
              buffs[o.status!] = (buffs[o.status!] ?? 0) + a;
              break;
            default:
              other = true;
          }
      }
    }
    this.acting = 'player';
    // the trail its planned cards leave fires at the end of its turn
    const runes = this.master.plan.map((c) => trailRune(c.def)).filter((r): r is string => !!r);
    const match = trailFires(runes.reduce(pushRune, [] as string[]), this.trailUsed.enemy);
    let trailHit = 0;
    for (const o of match ? trailOps(match) : []) {
      const n = Number(o.amount ?? 0);
      if (o.op === 'hit') trailHit += n;
      else if (o.op === 'block') block += n;
      else if (o.op === 'armor') armor += n;
      else if (o.op === 'heal') heal += n;
      else if (o.op === 'apply') debuffs[o.status!] = (debuffs[o.status!] ?? 0) + n;
      else if (o.op === 'gain') buffs[o.status!] = (buffs[o.status!] ?? 0) + n;
    }
    if (trailHit > 0) {
      dmg += trailHit;
      hits++;
    }
    const parts: IntentPart[] = [];
    // one attack tile: "6x3" when every hit is the same, else the total
    if (hits > 0) parts.push(dmg === one * hits && hits > 1 ? { kind: 'attack', value: one, times: hits } : { kind: 'attack', value: dmg });
    if (block > 0) parts.push({ kind: 'block', value: block });
    if (armor > 0) parts.push({ kind: 'armor', value: armor });
    for (const [st, v] of Object.entries(debuffs)) parts.push({ kind: 'debuff', value: v, status: st });
    for (const [st, v] of Object.entries(buffs)) parts.push({ kind: 'buff', value: v, status: st });
    if (heal > 0) parts.push({ kind: 'heal', value: heal });
    if (!parts.length && other) parts.push({ kind: 'unknown' });
    return parts.slice(0, 5);
  }

  private masterMaxHand(): number {
    return Math.max(1, RIVAL.max_hand - this.st(this.enemy, 'web'));
  }

  /** The master draws (its piles are hidden: no draw events). */
  private masterDraw(n: number): void {
    const m = this.master;
    for (let i = 0; i < n; i++) {
      if (m.hand.length >= this.masterMaxHand()) return;
      if (m.draw.length === 0) {
        if (m.discard.length === 0) return;
        m.draw = m.discard;
        m.discard = [];
        this.shuffle(m.draw);
      }
      m.hand.push(m.draw.pop()!);
    }
  }

  /** Mana a master card costs now (Tailwind-style discounts work for it too). */
  masterCost(c: CardInst): number {
    return c.def.cost <= 0 ? c.def.cost : Math.max(0, c.def.cost - this.st(this.enemy, 'discount'));
  }

  private masterCanPlay(c: CardInst): boolean {
    const hp = c.def.hp_cost ?? 0;
    const counts = !c.def.keywords.includes('fleeting');
    return (
      !this.over && c.def.cost >= 0 && !c.def.keywords.includes('jinx') && this.masterCost(c) <= this.master.mana &&
      (!counts || this.master.handPlays < RIVAL.max_plays) &&
      // a Ritual card is only worth it while the master stays well clear of 0
      (hp === 0 || this.enemy.hp > hp + 2)
    );
  }

  /**
   * The master's choice (Claude's default AI, Khen may change): the playable
   * card with the best rough value (masterValue); cards that finish you come
   * first. Nothing worth playing ends its turn.
   */
  private masterPick(): CardInst | null {
    let best: CardInst | null = null;
    let bestV = 0;
    for (const c of this.master.hand) {
      if (!this.masterCanPlay(c)) continue;
      const v = this.masterValue(c);
      if (v > bestV || (v === bestV && best && c.def.cost > best.def.cost)) {
        best = c;
        bestV = v;
      }
    }
    return best;
  }

  /** A rough worth for one master card right now (damage, defence, statuses, cards and mana). */
  masterValue(c: CardInst): number {
    const e = this.enemy;
    const p = this.player;
    const times = c.def.keywords.includes('echo') ? 2 : 1;
    let dmg = 0;
    let v = 0;
    this.acting = 'enemy';
    const ctx: CardCtx = { card: c.def, firstCast: this.master.played === 0, held: this.master.held.has(c.uid) };
    for (const o of c.def.effects) {
      if (o.only && !this.cond(o.only, ctx, p)) continue;
      let a = typeof o.amount === 'number' ? o.amount : o.amount === undefined ? 0 : o.amount.startsWith('foe:') ? this.num(o.amount) : 2;
      if (o.if && o.alt !== undefined && this.cond(o.if, ctx, p)) a = o.alt;
      switch (o.op) {
        case 'damage': {
          const n = o.times === undefined ? 1 : typeof o.times === 'number' ? o.times : 2;
          dmg += this.attackValue(e, p, a) * n;
          break;
        }
        case 'hit':
          dmg += a;
          break;
        case 'block':
          // Block is worth less once it already has plenty
          v += a * (e.block >= 10 ? 0.4 : 0.9);
          break;
        case 'armor':
          v += a * 1.1;
          break;
        case 'heal':
          v += Math.min(a, e.maxHp - e.hp) * 1.1;
          break;
        case 'apply':
          v += a * (['burn', 'poison', 'bleed'].includes(o.status ?? '') ? 1.3 : o.status === 'stun' ? 4 : 1);
          break;
        case 'gain':
          v += a * (o.status === 'power' ? 2.5 : o.status === 'bond' ? 1.5 : 1);
          break;
        case 'draw':
          v += Math.min(a, this.masterMaxHand() - this.master.hand.length + 1) * 1.5;
          break;
        case 'mana':
          v += a * 1.2;
          break;
        case 'power':
          v += 4;
          break;
        case 'foresight':
          v += 0.3;
          break;
        default:
          v += 1;
      }
    }
    this.acting = 'player';
    dmg *= times;
    v *= times;
    // a hit that finishes you beats everything
    if (dmg > 0 && dmg >= p.hp + p.block + p.armor) return 1000 + dmg;
    v += dmg;
    // Ritual cards cost the master HP
    v -= (c.def.hp_cost ?? 0) * 0.8;
    return v;
  }

  private masterPlay(c: CardInst): void {
    const m = this.master;
    const e = this.enemy;
    const cost = this.masterCost(c);
    if (!c.def.keywords.includes('fleeting')) m.handPlays++;
    if (c.def.cost > 0 && this.st(e, 'discount') > 0) delete e.status.discount;
    m.mana -= cost;
    m.hand.splice(m.hand.indexOf(c), 1);
    this.emit({ t: 'masterPlay', id: c.def.id, name: c.def.name });
    this.addToTrail('enemy', c.def);
    if (c.def.hp_cost) this.hit(e, c.def.hp_cost, 'status', 'ritual');
    const ctx: CardCtx = { card: c.def, firstCast: m.played === 0, held: m.held.has(c.uid), inst: c };
    let times = c.def.keywords.includes('echo') ? 2 : 1;
    if (this.st(e, 'echo_next') > 0) {
      delete e.status.echo_next;
      times = 2;
    }
    const bounce = this.st(e, 'rebound_next') > 0 && !c.def.keywords.includes('vanish');
    if (bounce) delete e.status.rebound_next;
    this.acting = 'enemy';
    for (let i = 0; i < times && !this.over; i++) this.runOps(c.def.effects, e, ctx);
    this.acting = 'player';
    if (!c.def.effects.some((o) => o.op === 'replay')) m.lastPlayed = c.def;
    const attacks = c.def.effects.some((o) => o.op === 'damage');
    if ((c.def.keywords.includes('fury') || (attacks && this.st(e, 'battle_plan') > 0)) && !this.over) this.applyStatus(e, 'fury', 1);
    if (c.def.keywords.includes('unstable') && !this.over) m.discard.push({ uid: this.uidSeq++, def: cardDef(UNSTABLE_CARD) });
    m.played++;
    if (bounce && !this.over) m.hand.push(c);
    else if (c.def.keywords.includes('rebound') && !m.rebounded.has(c.uid) && !this.over) {
      m.rebounded.add(c.uid);
      m.hand.push(c);
    } else if (c.def.keywords.includes('vanish')) m.vanished.push(c);
    else m.discard.push(c);
    this.emit({ t: 'intent' });
  }

  /** The phases entered so far, oldest first. */
  private phasesIn(): EnemyPhase[] {
    return (this.enemyDef.phases ?? []).slice(0, this.phase);
  }

  private enemyPassives(): { trigger: string; every?: number; ops: Op[] }[] {
    return [...(this.enemyDef.passives ?? []), ...this.phasesIn().flatMap((p) => p.passives ?? [])];
  }

  /** The moves the enemy uses now (its latest phase's, if that phase has any). */
  pattern(): EnemyAction[] {
    let p = this.enemyDef.pattern;
    for (const ph of this.phasesIn()) if (ph.pattern?.length) p = ph.pattern;
    return p;
  }

  /** The action `ahead` steps from now, with Cleverdore's stolen house spell filled in. */
  actionAt(ahead = 0): EnemyAction {
    const p = this.pattern();
    const step = this.enemyStep + ahead;
    let i = step % p.length;
    if (this.enemyDef.pattern_mode === 'random') {
      // seeded, so the intent shown is the move that comes; never the same move 3 times running
      const pickAt = (n: number): number => Math.floor(rng(this.seed * 31 + n * 7919 + this.phase * 101)() * p.length);
      i = pickAt(step);
      if (step >= 2 && i === pickAt(step - 1) && i === pickAt(step - 2)) i = (i + 1) % p.length;
    }
    const a = p[i];
    if (!a.ops.some((o) => o.op === 'house_spell')) return a;
    const spell = HOUSE_SPELLS[this.house ?? ''] ?? HOUSE_SPELLS.griffindale;
    return { name: spell.name, ops: a.ops.flatMap((o) => (o.op === 'house_spell' ? spell.ops : [o])) };
  }

  nextAction(): EnemyAction {
    if (this.duel) {
      const plan = this.master.plan;
      const names = plan.map((c) => c.def.name).join(' + ');
      // a long plan reads as a count (tap the intent for the cards)
      return { name: !plan.length ? 'Pass' : names.length > 40 ? `${plan.length} cards` : names, ops: [] };
    }
    return this.actionAt(0);
  }

  /** A telegraphed big move coming the turn after next (shown early), or null. */
  upcoming(): EnemyAction | null {
    if (this.duel) return null;
    const a = this.actionAt(1);
    return a.telegraph ? a : null;
  }

  /** Times an enemy attack hits (Moonhowl Wolf hits twice while your hand is full enough). */
  private attackTimes(times: number): number {
    const need = this.enemyDef.double_attack_if_hand;
    return need && this.hand.length >= need ? times * 2 : times;
  }

  /** After the enemy loses HP: boss phases and Cake of Many Tiers. */
  private enemyHurt(): void {
    const e = this.enemy;
    if (this.over) return;
    const per = this.enemyDef.power_per_hp_lost;
    if (per) {
      const tiers = Math.floor((e.maxHp - e.hp) / per);
      if (tiers > this.tiers) {
        const n = tiers - this.tiers;
        this.tiers = tiers;
        this.applyStatus(e, 'power', n);
      }
    }
    const phases = this.enemyDef.phases ?? [];
    while (this.phase < phases.length && e.hp < e.maxHp * phases[this.phase].below) {
      const ph = phases[this.phase];
      this.phase++;
      if (ph.pattern?.length) this.enemyStep = 0;
      this.emit({ t: 'phase', name: ph.name, text: ph.enter_text });
      if (this.enemyDef.borrows_spell) this.borrow();
      this.emit({ t: 'intent' });
    }
  }

  /**
   * Cleverdore borrows one of your spells (a crafted one if you have any in
   * your piles) so it can't be drawn, and gives back the one he held.
   */
  private borrow(): void {
    const back = this.borrowed;
    if (back) this.discard.push(back);
    this.borrowed = null;
    const piles = [...this.draw, ...this.discard].filter((c) => !c.def.keywords.includes('jinx') && c !== back);
    const spells = piles.filter((c) => !!c.def.runes);
    const pool = spells.length ? spells : piles;
    // keep at least 3 cards to play with
    if (pool.length && this.draw.length + this.discard.length + this.hand.length > 3) {
      const c = pool[Math.floor(this.rand() * pool.length)];
      for (const pile of [this.draw, this.discard]) {
        const i = pile.indexOf(c);
        if (i >= 0) pile.splice(i, 1);
      }
      this.borrowed = c;
    }
    if (this.borrowed || back) this.emit({ t: 'borrow', card: this.borrowed?.def.name, back: back?.def.name });
  }

  private startOfTurnStatus(who: Fighter): void {
    const poison = this.st(who, 'poison');
    if (poison > 0) {
      this.hit(who, poison, 'status', 'poison');
      // Poison drops by 1 once it has hit; Cleverdore's Fast Recovery takes its own share at the end of his turn
      if (!(who === this.enemy && this.enemyDef.fast_recovery)) {
        who.status.poison -= 1;
        if (who.status.poison <= 0) delete who.status.poison;
        this.emit({ t: 'statusSync', target: this.side(who), all: { ...who.status } });
      }
    }
    const mend = this.st(who, 'mend');
    if (mend > 0) {
    this.heal(who, mend);
    who.status.mend -= 1;
    if (who.status.mend <= 0) delete who.status.mend;
    this.emit({ t: 'statusSync', target: this.side(who), all: { ...who.status } });
  }
  }

  /** Dueling Stance: last turn's stance becomes this turn's first-attack bonus. */
  private stanceReady(who: Fighter): void {
    const n = this.st(who, 'next_turn_attack');
    if (n <= 0) return;
    delete who.status.next_turn_attack;
    who.status.next_attack = this.st(who, 'next_attack') + n;
    this.emit({ t: 'statusSync', target: this.side(who), all: { ...who.status } });
  }

  private endOfTurnStatus(who: Fighter): void {
    for (const s of TURN_ONLY) delete who.status[s];
    const burn = this.st(who, 'burn');
    if (burn > 0) this.hit(who, burn, 'status', 'burn');
    const bleed = this.st(who, 'bleed');
    const foe = who === this.enemy;
    if (bleed > 0 && !this.over) this.hit(who, bleed * (foe ? bleedPerStack(this.enemyDef) : 2), 'status', 'bleed');
    // Fast Recovery (Cleverdore): Burn, Poison and Bleed lose a third, rounded up
    const fast = foe && !!this.enemyDef.fast_recovery;
    if (fast) {
      for (const s of FAST_RECOVERY) {
        const n = who.status[s] ?? 0;
        if (n <= 0) continue;
        const left = fastRecover(n);
        if (left > 0) who.status[s] = left;
        else delete who.status[s];
      }
    }
    for (const s of Object.keys(who.status)) {
      if (fast && FAST_RECOVERY.includes(s)) continue;
      if (DECAYING.has(s)) {
        who.status[s] -= 1;
        if (who.status[s] <= 0) delete who.status[s];
      }
    }
    this.emit({ t: 'statusSync', target: this.side(who), all: { ...who.status } });
  }

  // ------------------------------------------------------------ familiar
  private hook(h: string): boolean {
    return this.familiar?.hook === h;
  }

  /** True on the turns the familiar acts (every Nth turn; never when every is 0). */
  familiarTurn(turn = this.turn): boolean {
    const every = this.familiar?.every ?? 0;
    return every > 0 && turn % every === 0;
  }

  /** Turns until the familiar acts again (0 = it acts this turn), or -1 if it never acts on a turn. */
  familiarIn(): number {
    const every = this.familiar?.every ?? 0;
    if (every <= 0) return -1;
    return (every - (this.turn % every)) % every;
  }

  /** Start of your turn, after the draw: the familiar's per-turn effect. */
  private familiarActs(): void {
    // Call Familiar: one call between the familiar's own turns (each turn when it never acts on one)
    if (this.familiarTurn() || !this.familiar?.every) this.familiarCalled = false;
    if (this.familiar && this.familiarTurn() && !this.over) this.familiarAct(this.familiar, false);
  }

  /** Call Familiar: it does its action right now, even off its turn. */
  private callFamiliar(): void {
    const f = this.familiar;
    if (!f || this.familiarCalled || this.over) return;
    this.familiarCalled = true;
    const shout = (): void => this.emit({ t: 'familiar', id: f.id });
    switch (f.hook) {
      case 'cleanse':
        return this.bunny();
      case 'first_card':
        shout();
        return this.applyStatus(this.player, 'next_attack', this.famVal('n', 1));
      case 'vanish_hit':
        shout();
        return this.hit(this.enemy, this.famVal('n', 2), 'familiar');
      case 'ritual_discount':
        shout();
        this.ritualThisTurn = false;
        return;
      default:
        return this.familiarAct(f, true);
    }
  }

  /** Your familiar takes another form for the run (-1: it leaves). Its rule changes swap over at once. */
  private changeFamiliar(stage: number): void {
    const old = this.familiar;
    if (!old) return;
    this.familiar = stage < 0 ? null : familiarAt(old.id, stage as FamiliarStage);
    for (const [k, v] of Object.entries(old.mods ?? {})) this.mods[k] = (this.mods[k] ?? 0) - v;
    for (const [k, v] of Object.entries(this.familiar?.mods ?? {})) this.mods[k] = (this.mods[k] ?? 0) + v;
    this.familiarChanged = true;
    this.emit({ t: 'familiarChange', id: old.id, stage });
  }

  /** The familiar's effect. `called`: by a card mid-turn, so a Foresight can ask right away. */
  private familiarAct(f: FamiliarDef, called: boolean): void {
    // hook familiars do their own thing first (Dust Bunny already cleaned before the turn's checks)
    let acted = false;
    if (f.hook === 'held_block') {
      // Moon Tortoise: 1 Block (PRO/MAX 2) per card kept from last turn (max 3 cards)
      const n = Math.min(3, this.kept);
      if (n > 0) {
        this.emit({ t: 'familiar', id: f.id });
        acted = true;
        this.gainBlock(this.player, n * this.famVal('n', 1));
      }
    } else if (f.hook === 'firefly') {
      // Firefly Swarm: 1 Firefly (PRO/MAX 2) while the hand has room
      for (let i = 0; i < this.famVal('n', 1) && this.hand.length < this.maxHand(); i++) {
        if (!acted) this.emit({ t: 'familiar', id: f.id });
        acted = true;
        this.addFirefly();
      }
    } else if (f.hook === 'eat_jinx') {
      // Crumb Mouse: one Jinx from your hand vanishes, and you gain 2 Block (PRO/MAX 4)
      const j = this.hand.find((c) => c.def.keywords.includes('jinx'));
      if (j) {
        this.emit({ t: 'familiar', id: f.id });
        acted = true;
        this.moveOut(j, 'vanish');
        this.gainBlock(this.player, this.famVal('n', 2));
        this.onVanish();
      }
    }
    if (this.over) return;
    // plain ops (also a MAX hook familiar's bonus); a Scrappy Mongoose turn above half HP does nothing
    const ops = f.effects.filter((o) => !o.only || this.cond(o.only, null, this.enemy));
    if (!ops.length) return;
    if (!acted) this.emit({ t: 'familiar', id: f.id });
    this.turnStartPeek = !called;
    this.famOps = true;
    this.runOps(ops, this.player, null);
    this.famOps = false;
    this.turnStartPeek = false;
  }

  private addFirefly(): void {
    const c = { uid: this.uidSeq++, def: cardDef('fam_firefly') };
    this.hand.push(c);
    this.emit({ t: 'draw', uid: c.uid });
  }

  /** Dust Bunny: 1 stack (PRO and MAX: 2) of debuffs comes off you (Stun and Web first). */
  private bunny(): void {
    const p = this.player;
    let left = this.famVal('n', 1);
    let acted = false;
    while (left > 0) {
      const s = BUNNY_ORDER.find((k) => this.st(p, k) > 0);
      if (!s) break;
      if (!acted) this.emit({ t: 'familiar', id: this.familiar!.id });
      acted = true;
      p.status[s] -= 1;
      if (p.status[s] <= 0) delete p.status[s];
      left--;
    }
    if (acted) this.emit({ t: 'statusSync', target: 'player', all: { ...p.status } });
  }

  /** A number of the familiar's hook at its stage (data/familiars.json vals), or `def`. */
  private famVal(k: string, def: number): number {
    return this.familiar?.vals?.[k] ?? def;
  }

  /** Shadow Cat: once per turn, a card of yours vanishing deals 2 damage. */
  private onVanish(): void {
    if (!this.hook('vanish_hit') || this.over) return;
    // MAX: every Vanish, not only once per turn
    if (this.catDone && !this.famVal('unlimited', 0)) return;
    this.catDone = true;
    this.emit({ t: 'familiar', id: this.familiar!.id });
    this.hit(this.enemy, this.famVal('n', 2), 'familiar');
  }

  // ------------------------------------------------------------ potions
  /** A potion can be used whenever a card could be: your turn, no Foresight waiting. Free, and not a card play. */
  canUsePotion(): boolean {
    return !this.over && !this.waiting;
  }

  /**
   * Drinks or throws a potion. It costs no mana and does not count as a card
   * played (First Cast, Fury and the like ignore it). Birch Wand makes it 50% stronger.
   */
  usePotion(id: string): FxEvent[] {
    const def = POTION_BY_ID[id];
    if (!def || !this.canUsePotion()) return [];
    this.emit({ t: 'potion', id });
    this.runOps(scaledEffects(def, this.mods.potion_power ?? 0), this.player, null);
    // Toad Charm: drinking a potion also gives Block
    if (!this.over) this.fire('potion');
    return this.flush();
  }

  // ------------------------------------------------------------ cards
  drawCards(n: number): void {
    for (let i = 0; i < n; i++) {
      if (this.hand.length >= this.maxHand()) return;
      if (this.draw.length === 0) {
        if (this.discard.length === 0) return;
        this.draw = this.discard;
        this.discard = [];
        this.shuffle(this.draw);
        this.emit({ t: 'reshuffle', count: this.draw.length });
      }
      const c = this.draw.pop()!;
      this.hand.push(c);
      this.emit({ t: 'draw', uid: c.uid });
      // Jinx cards with a sting when drawn (Homesick: lose 1 mana)
      if (c.def.on_draw?.length && !this.over) this.runOps(c.def.on_draw, this.player, null);
    }
  }

  private moveOut(c: CardInst, where: 'discard' | 'vanish'): void {
    const i = this.hand.indexOf(c);
    if (i >= 0) this.hand.splice(i, 1);
    if (where === 'vanish') this.vanished.push(c);
    else this.discard.push(c);
    this.emit({ t: where, uid: c.uid });
  }

  play(uid: number): FxEvent[] {
    const c = this.hand.find((h) => h.uid === uid);
    if (!c || !this.canPlay(c)) return [];
    const firstCast = this.playedThisTurn === 0;
    const cost = this.costOf(c);
    if (this.countsAsPlay(c)) this.handPlays++;
    if (c.def.cost > 0) this.firstSpellDone = true;
    if (c.def.grand) {
      this.firstGrandDone = true;
      this.grandsCast.add(c.def.id.split('@')[0]);
    }
    if (c.def.cost > 0 && this.st(this.player, 'discount') > 0) {
      delete this.player.status.discount;
      this.emit({ t: 'statusSync', target: 'player', all: { ...this.player.status } });
    }
    this.mana -= cost;
    this.hand.splice(this.hand.indexOf(c), 1);
    this.emit({ t: 'play', uid });
    this.log[this.log.length - 1]?.cards.push(c.def.name);
    this.addToTrail('player', c.def);
    if (cost) this.emit({ t: 'mana', amount: -cost, total: this.mana });
    // Ritual (Slytherwyn): the card also costs HP
    if (c.def.hp_cost) {
      const hp = this.hpCostOf(c);
      this.firstRitualDone = true;
      this.ritualThisTurn = true;
      if (hp > 0) this.hit(this.player, hp, 'status', 'ritual');
    }
    let times = c.def.keywords.includes('echo') ? 2 : 1;
    // Echo Bat: the next spell this turn plays twice
    const once = this.isOnce(c);
    if (once) this.spent.add(c.def.id.split('@')[0]);
    if (this.st(this.player, 'echo_next') > 0 && !once) {
      delete this.player.status.echo_next;
      this.emit({ t: 'statusSync', target: 'player', all: { ...this.player.status } });
      if (this.familiar?.effects.some((o) => o.status === 'echo_next')) this.emit({ t: 'familiar', id: this.familiar.id });
      times = 2;
    }
    // Bounce Frog, Boomerang Charm: this spell comes back to your hand. Taken now, so a card that gives Bounce doesn't use it on itself.
    const bounce = this.st(this.player, 'rebound_next') > 0 && !c.def.keywords.includes('vanish') && !once;
    if (bounce) {
      delete this.player.status.rebound_next;
      this.emit({ t: 'statusSync', target: 'player', all: { ...this.player.status } });
    }
    // Hummingbird: the first card each turn gets +1 damage if it attacks, else 1 Block
    let birdBlock = false;
    if (firstCast && this.hook('first_card')) {
      this.emit({ t: 'familiar', id: this.familiar!.id });
      if (c.def.effects.some((o) => o.op === 'damage')) this.applyStatus(this.player, 'next_attack', this.famVal('n', 1));
      else birdBlock = true;
    }
    if (birdBlock) this.gainBlock(this.player, this.famVal('n', 1));
    const ops: Op[] = [];
    for (let i = 0; i < times; i++) ops.push(...c.def.effects);
    this.resume = { ops, i: 0, ctx: { card: c.def, firstCast, held: this.held.has(c.uid), inst: c }, finish: () => this.afterPlay(c, bounce) };
    return this.proceed();
  }

  /** Runs the rest of the card being played; stops early when a Foresight waits on the player. */
  private proceed(): FxEvent[] {
    const r = this.resume;
    while (r && r.i < r.ops.length && !this.over) {
      const o = r.ops[r.i++];
      this.canPeek = true;
      this.runOps([o], this.player, r.ctx);
      this.canPeek = false;
      if (this.waiting) return this.flush();
    }
    this.resume = null;
    r?.finish();
    return this.flush();
  }

  /**
   * The player's Foresight pick: these of the shown cards go to the discard
   * pile, the rest stay on top in the same order. Then the card finishes.
   */
  foresightPick(discard: number[]): FxEvent[] {
    if (!this.peek) return [];
    const shown = this.peek;
    this.peek = null;
    for (const uid of discard) {
      if (!shown.includes(uid)) continue;
      const i = this.draw.findIndex((d) => d.uid === uid);
      if (i < 0) continue;
      this.discard.push(...this.draw.splice(i, 1));
    }
    return this.proceed();
  }

  /** The player's Perfect Recall pick: these draw pile cards go to the hand (as many as asked for and fit). Then the card finishes. */
  recallPick(uids: number[]): FxEvent[] {
    const want = this.choose;
    if (!want) return [];
    this.choose = null;
    for (const uid of [...new Set(uids)].filter((u) => want.uids.includes(u)).slice(0, want.n)) {
      const i = this.draw.findIndex((d) => d.uid === uid);
      if (i < 0 || this.hand.length >= this.maxHand()) continue;
      // through the normal draw, so cards with a sting when drawn still sting
      this.draw.push(...this.draw.splice(i, 1));
      this.drawCards(1);
    }
    return this.proceed();
  }

  /** Perfect Recall: any card in the draw pile. When the player can't be asked (a second card is already asking), it draws the top one. */
  private recall(n: number): void {
    this.refillDraw();
    const room = this.maxHand() - this.hand.length;
    if (n <= 0 || room <= 0 || !this.draw.length) return;
    if (!this.canPeek || this.waiting) return this.drawCards(n);
    // by name, so the list doesn't give the draw order away
    const cards = [...this.draw].sort((a, b) => a.def.name.localeCompare(b.def.name) || a.uid - b.uid);
    this.choose = { uids: cards.map((c) => c.uid), n: Math.min(n, room, cards.length) };
    this.emit({ t: 'recall', uids: this.choose.uids, n: this.choose.n });
  }

  /** An empty draw pile takes the shuffled discard pile. */
  private refillDraw(): void {
    if (this.draw.length > 0 || this.discard.length === 0) return;
    this.draw = this.discard;
    this.discard = [];
    this.shuffle(this.draw);
    this.emit({ t: 'reshuffle', count: this.draw.length });
  }

  /** Top X cards of the draw pile, top first (what Foresight shows). */
  topCards(n: number): CardInst[] {
    return this.draw.slice(Math.max(0, this.draw.length - n)).reverse();
  }

  private afterPlay(c: CardInst, bounce: boolean): void {
    const uid = c.uid;
    // a "once per run" card can't be played again by Paradox either
    if (!this.isOnce(c) && !c.def.effects.some((o) => o.op === 'replay')) this.lastPlayed = c.def;
    // Fury (Griffindale): each Fury card played adds +1.5 damage to your attacks this turn (rounded up)
    const attacks = c.def.effects.some((o) => o.op === 'damage');
    if ((c.def.keywords.includes('fury') || (attacks && this.st(this.player, 'battle_plan') > 0)) && !this.over) this.applyStatus(this.player, 'fury', 1);
    if (c.def.keywords.includes('unstable') && !this.over) {
      const slip = { uid: this.uidSeq++, def: cardDef(UNSTABLE_CARD) };
      this.discard.push(slip);
      this.emit({ t: 'addCard', name: slip.def.name });
    }
    this.playedThisTurn++;
    // Thunder Jar: the third card in one turn
    if (this.playedThisTurn === 3 && !this.over) this.fire('third_card');
    const base = c.def.id.split('@')[0];
    this.plays[base] = (this.plays[base] ?? 0) + 1;
    if (c.slot !== undefined) this.slotPlays[c.slot] = (this.slotPlays[c.slot] ?? 0) + 1;
    if (this.over) {
      this.discard.push(c);
      this.emit({ t: 'discard', uid });
    } else if (this.isOnce(c)) {
      // gone for the whole run
      this.vanished.push(c);
      this.emit({ t: 'vanish', uid });
      this.onVanish();
    } else if (bounce) {
      this.emit({ t: 'discard', uid });
      this.hand.push(c);
      this.emit({ t: 'draw', uid });
    } else if (c.def.keywords.includes('rebound') && !this.rebounded.has(uid)) {
      // Rebound (evolution 4B): the first time each fight, it comes back to your hand
      this.rebounded.add(uid);
      this.emit({ t: 'discard', uid });
      this.hand.push(c);
      this.emit({ t: 'draw', uid });
    } else if (c.def.keywords.includes('vanish')) {
      this.vanished.push(c);
      this.emit({ t: 'vanish', uid });
      this.onVanish();
    } else {
      this.discard.push(c);
      this.emit({ t: 'discard', uid });
    }
  }

  /**
   * Foresight X (Ravencrest): look at the top X cards of your draw pile and
   * discard any of them. When the player can't be asked (a replayed card, a
   * relic), it sends any Jinx among them to the bottom instead.
   */
  private foresight(n: number): void {
    if (n <= 0) return;
    if (this.turnStartPeek) {
      this.laterPeek += n;
      return;
    }
    this.refillDraw();
    if (this.canPeek && !this.waiting && this.draw.length > 0) {
      this.canPeek = false;
      this.peek = this.topCards(n).map((c) => c.uid);
      this.emit({ t: 'foresight', uids: this.peek });
      this.fire('foresight');
      return;
    }
    const top = this.draw.splice(Math.max(0, this.draw.length - n));
    const jinx = top.filter((c) => c.def.keywords.includes('jinx'));
    const keep = top.filter((c) => !c.def.keywords.includes('jinx'));
    this.draw.unshift(...jinx);
    this.draw.push(...keep);
    this.fire('foresight');
  }

  /** Runs relic powers listening for this event. */
  private fire(trigger: string): void {
    for (const t of this.triggers[trigger] ?? []) {
      if (t.once && t.used) continue;
      t.used = true;
      this.runOps(t.ops, this.player, null);
    }
  }

  // ------------------------------------------------------------ ops
  private num(v: number | string | undefined): number {
    if (typeof v === 'number') return v;
    if (v === undefined) return 0;
    const master = this.acting === 'enemy';
    const hand = master ? this.master.hand.length : this.hand.length;
    if (v === 'block') return master ? this.enemy.block : this.player.block;
    if (v === 'hand') return hand;
    if (v === 'hand_max4') return Math.min(4, hand);
    if (v === 'hand_x2') return 2 * hand;
    // "gold max 20", "foe:poison*2 max 12": your gold, or the foe's stacks, up to a limit
    const scaled = /^(gold|foe:(\w+))(?:\*(\d+))?(?: max (\d+))?$/.exec(v);
    if (scaled) {
      const n = scaled[2] ? this.st(master ? this.player : this.enemy, scaled[2]) : master ? 0 : this.gold;
      return Math.min(n * Number(scaled[3] ?? 1), Number(scaled[4] ?? Infinity));
    }
    const m = /^rnd\((\d+),(\d+)\)$/.exec(v);
    if (m) return Number(m[1]) + Math.floor(this.rand() * (Number(m[2]) - Number(m[1]) + 1));
    return Number(v) || 0;
  }

  private cond(c: string | undefined, ctx: { firstCast: boolean; held?: boolean } | null, foe?: Fighter): boolean {
    if (!c) return false;
    // Brave: at or below half your max HP (also asked by Scrappy Mongoose, outside a card)
    const me = this.acting === 'enemy' ? this.enemy : this.player;
    if (c === 'brave') return me.hp * 2 <= me.maxHp;
    if (!ctx) return false;
    if (c.startsWith('foe_has:')) return !!foe && this.st(foe, c.slice(8)) > 0;
    if (c === 'first_cast') return ctx.firstCast;
    if (c === 'channeled') return !!ctx.held;
    if (c === 'together') return this.st(me, 'bond') > 0;
    // Mana Wisp: Overflow counts 1 more mana
    if (c.startsWith('overflow:')) return this.acting === 'enemy' ? this.master.mana >= Number(c.split(':')[1]) : this.mana + (this.mods.overflow_bonus ?? 0) >= Number(c.split(':')[1]);
    return false;
  }

  private runOps(ops: Op[], self: Fighter, ctx: CardCtx | null): void {
    const foe = self === this.player ? this.enemy : this.player;
    for (const o of ops) {
      if (this.over) return;
      if (o.only && !this.cond(o.only, ctx, foe)) continue;
      let amount = this.num(o.amount);
      if (o.if && o.alt !== undefined && this.cond(o.if, ctx, foe)) amount = o.alt;
      switch (o.op) {
        case 'damage': {
          const times = o.times === undefined ? 1 : this.num(o.times);
          for (let i = 0; i < times && !this.over; i++) this.attack(self, foe, amount, 'card', !!o.pierce);
          break;
        }
        case 'strip':
          // Sinkhole / Vacuum: remove all enemy Block (and armor)
          if (foe.block > 0) {
            foe.block = 0;
            this.emit({ t: 'blockClear', target: this.side(foe) });
          }
          if (o.status === 'armor' && foe.armor > 0) {
            foe.armor = 0;
            this.emit({ t: 'blockClear', target: this.side(foe) });
          }
          break;
        case 'remove':
          if (foe.status[o.status!]) {
            delete foe.status[o.status!];
            this.emit({ t: 'statusSync', target: this.side(foe), all: { ...foe.status } });
          }
          break;
        case 'spirit':
          // Spirit Storm: the Hearth Spirit acts right now, not only at the end of your turn
          this.hearthSpirit(self);
          break;
        case 'replay': {
          // Paradox: play the last card of this turn again, for free
          const last = self === this.enemy ? this.master.lastPlayed : this.lastPlayed;
          if (last && ctx) this.runOps(last.effects, self, { card: last, firstCast: false });
          break;
        }
        case 'cleanse':
          for (const s of o.statuses ?? []) {
            // Molt: every debuff at once
            if (s === 'all_negative') {
              for (const k of Object.keys(self.status)) if (STATUSES[k]?.kind === 'debuff') delete self.status[k];
            } else delete self.status[s];
          }
          this.emit({ t: 'statusSync', target: this.side(self), all: { ...self.status } });
          break;
        case 'block':
          this.gainBlock(self, amount, ctx?.card);
          break;
        case 'armor':
          if (self === this.player) amount += this.mods.extra_armor ?? 0;
          self.armor += amount;
          this.emit({ t: 'armor', target: this.side(self), amount, total: self.armor });
          break;
        case 'draw':
          if (self === this.enemy) this.masterDraw(amount);
          else this.drawCards(amount);
          break;
        case 'apply':
          this.applyStatus(foe, o.status!, amount);
          break;
        case 'gain':
          this.applyStatus(self, o.status!, amount);
          break;
        case 'mana':
          if (self === this.enemy) {
            this.master.mana = Math.max(0, this.master.mana + amount);
            break;
          }
          this.mana = Math.max(0, this.mana + amount);
          this.emit({ t: 'mana', amount, total: this.mana });
          break;
        case 'heal':
          this.heal(self, amount);
          break;
        case 'power':
          if (self === this.enemy) this.master.powers.push(o);
          else this.powers.push(o);
          break;
        case 'mod':
          // the master has no rule changes (the player's mods are the player's)
          if (self === this.player) this.mods[o.key!] = (this.mods[o.key!] ?? 0) + (o.value ?? 0);
          break;
        case 'foresight':
          // the master looks and keeps its order (its deck has no Jinx to send away)
          if (self === this.player) this.foresight(amount);
          break;
        case 'hit':
          // a thrown potion: plain damage, not an attack (no Power, Weak or Exposed), through Block then Armor
          this.hit(foe, amount, this.famOps ? 'familiar' : this.trailRuns ? 'trail' : 'potion');
          break;
        case 'phoenix':
          // Phoenix Tonic: revive once this fight at this % of max HP
          this.applyStatus(self, 'phoenix', Math.max(1, Math.ceil((self.maxHp * amount) / 100)));
          break;
        case 'grow': {
          // Living Spell: this copy deals more from its next cast on
          const c = ctx?.inst;
          const done = c ? (this.grown.get(c.uid) ?? 0) : 0;
          const n = Math.min(amount, GROW_PER_FIGHT - done);
          if (!c || n <= 0) break;
          this.grown.set(c.uid, done + n);
          c.def = { ...cardDef(grownId(c.def.id, n)), runes: c.def.runes };
          break;
        }
        case 'purge_jinx': {
          // Scapegoat: every Jinx in hand vanishes, each one deals this much
          const mine = self === this.player;
          const jinxes = (mine ? this.hand : this.master.hand).filter((c) => c.def.keywords.includes('jinx'));
          for (const c of jinxes) {
            if (mine) {
              this.moveOut(c, 'vanish');
              this.onVanish();
            } else this.master.vanished.push(...this.master.hand.splice(this.master.hand.indexOf(c), 1));
          }
          for (let i = 0; i < jinxes.length && !this.over; i++) this.attack(self, foe, amount, 'card');
          break;
        }
        case 'firefly':
          for (let i = 0; i < amount; i++) {
            if (self === this.enemy) {
              if (this.master.hand.length < this.masterMaxHand()) this.master.hand.push({ uid: this.uidSeq++, def: cardDef('fam_firefly') });
            } else if (this.hand.length < this.maxHand()) this.addFirefly();
          }
          break;
        case 'recall':
          if (self === this.enemy) this.masterDraw(amount);
          else this.recall(amount);
          break;
        case 'return_vanished': {
          // Out of the Void: once per fight over all copies. Itself, "once per run" cards, Jinxes and Fireflies stay gone.
          if (!this.firstTime(self, 'return_vanished')) break;
          const side = self === this.player ? this : this.master;
          const back = side.vanished.filter((c) => !this.isOnce(c) && !c.def.keywords.includes('jinx') && c.def.id !== 'fam_firefly' && !c.def.effects.some((e) => e.op === 'return_vanished'));
          if (!back.length) break;
          side.vanished = side.vanished.filter((c) => !back.includes(c));
          side.draw.push(...back);
          this.shuffle(side.draw);
          if (self === this.player) this.emit({ t: 'reshuffle', count: back.length });
          break;
        }
        case 'evolve_hand': {
          // Flash of Genius: each card in hand is one level up for this battle (Power at the Lv 3 choice)
          const up: number[] = [];
          for (const c of self === this.player ? this.hand : this.master.hand) {
            const id = nextLevelId(c.def.id);
            if (!id) continue;
            // its leading rune (Rune Trail) stays
            c.def = { ...cardDef(id), runes: c.def.runes };
            up.push(c.uid);
          }
          if (self === this.player && up.length) this.emit({ t: 'evolve', uids: up });
          break;
        }
        case 'gold':
          // Fool's Gold: pays once per fight over all copies
          if (self === this.player && this.firstTime(self, 'gold')) this.changeGold(amount);
          break;
        case 'lose_gold':
          if (self === this.player) this.changeGold(-this.gold);
          break;
        case 'max_hp':
          self.maxHp += amount;
          if (self === this.player) this.maxHpGained += amount;
          break;
        case 'call_familiar':
          if (self === this.player) this.callFamiliar();
          break;
        case 'evolve_familiar':
          if (self === this.player && this.familiar) this.changeFamiliar(Math.min(FAMILIAR_MAX_STAGE, (this.familiar.stage ?? 0) + 1));
          break;
      }
    }
  }

  /** True the first time this effect runs for this side in the fight. */
  private firstTime(who: Fighter, key: string): boolean {
    const k = `${this.side(who)}:${key}`;
    if (this.oncePerFight.has(k)) return false;
    this.oncePerFight.add(k);
    return true;
  }

  private changeGold(n: number): void {
    if (!n) return;
    this.gold += n;
    this.emit({ t: 'gold', amount: n, total: this.gold });
  }

  /** What the fight did, for the run and the milestones. */
  stats(): FightStats {
    const grown: Record<number, number> = {};
    for (const c of [...this.draw, ...this.hand, ...this.discard, ...this.vanished]) {
      const n = this.grown.get(c.uid);
      if (n && c.slot !== undefined) grown[c.slot] = n;
    }
    const f = this.familiar;
    return {
      hpTaken: this.hpTaken,
      maxBond: this.maxBond,
      grands: this.grandsCast.size,
      maxHit: this.maxHit,
      ...(this.gold !== this.goldStart ? { goldDelta: this.gold - this.goldStart } : {}),
      ...(this.maxHpGained ? { maxHpDelta: this.maxHpGained } : {}),
      ...(this.familiarChanged ? { familiar: f ? { id: f.id, stage: f.stage ?? 0 } : null } : {}),
      ...(this.spent.size ? { spent: [...this.spent] } : {}),
      ...(Object.keys(grown).length ? { grown } : {}),
    };
  }

  private enemyOps(ops: Op[]): void {
    for (const o of ops) {
      if (this.over) return;
      const amount = this.num(o.amount);
      switch (o.op) {
        case 'attack':
          for (let i = 0, n = this.attackTimes(this.num(o.times ?? 1)); i < n && !this.over; i++) this.attack(this.enemy, this.player, this.enemyDmg(amount, this.num(o.times ?? 1)), 'attack');
          break;
        case 'steal_mana': {
          // Prankster Poltergeist, Cleverdore: takes mana you saved up
          const n = Math.min(this.mana, amount);
          if (n > 0) {
            this.mana -= n;
            this.emit({ t: 'mana', amount: -n, total: this.mana });
          }
          break;
        }
        case 'block':
          this.gainBlock(this.enemy, this.moveBlock(amount));
          break;
        case 'armor': {
          const n = tierArmor(amount, this.tier, this.boostArmor);
          this.enemy.armor += n;
          this.emit({ t: 'armor', target: 'enemy', amount: n, total: this.enemy.armor });
          break;
        }
        case 'apply':
          this.applyStatus(this.player, o.status!, this.capped(o, this.player, amount));
          break;
        case 'gain':
          this.applyStatus(this.enemy, o.status!, this.capped(o, this.enemy, amount));
          break;
        case 'heal':
          this.heal(this.enemy, amount);
          break;
        case 'add_card': {
          // shuffled into the draw pile (Bobby's Dust Bunny)
          const ao = o as Op & { card?: string; count?: number };
          for (let i = 0; i < (ao.count ?? 1); i++) {
            const c = { uid: this.uidSeq++, def: cardDef(ao.card!) };
            this.draw.splice(Math.floor(this.rand() * (this.draw.length + 1)), 0, c);
          }
          break;
        }
      }
    }
  }

  /** Block an enemy move gives: Frail takes 1 off per stack, like it does on your cards. */
  private moveBlock(n: number): number {
    return Math.max(0, n - this.st(this.enemy, 'frail'));
  }

  /** An enemy status op with a cap adds only up to the cap (Spider's Poison stops at 6, Rick's Rally at +4 Power). */
  private capped(o: Op, who: Fighter, amount: number): number {
    return o.cap === undefined ? amount : Math.max(0, Math.min(amount, o.cap - this.st(who, o.status!)));
  }

  /**
   * Damage an attack from `from` would deal to `to` before Block (used for intents too).
   * Each Fury adds +1.5 damage on top of Power, Weak, Exposed and `extra`; the total is rounded up.
   */
  /**
   * One enemy hit on this tier. Nightmare nerf (Khen 2026-12-21): a move whose
   * Normal damage in all (amount x times) is config nightmare_hard_dmg_from or
   * more hits at Hard's multiplier on Nightmare. Corrupted keeps its own scaling.
   */
  enemyDmg(amount: number, times = 1): number {
    const from = CONFIG.nightmare_hard_dmg_from;
    const tier = this.tier === 'nightmare' && this.boostDmg === 1 && from !== undefined && amount * times >= from ? 'hard' : this.tier;
    return tierDmg(amount, tier, this.boostDmg);
  }

  attackValue(from: Fighter, to: Fighter, base: number, extra = 0): number {
    const raw = base + this.st(from, 'power') + 1.5 * this.st(from, 'fury') - this.st(from, 'weak') + this.st(to, 'exposed') + extra;
    // Wrath (Rage Imp): attacks deal double damage this turn
    return Math.max(0, Math.ceil(raw) * (this.st(from, 'double_damage') > 0 ? 2 : 1));
  }

  /** Bonus damage your next attack card gets as the first attack of the turn (Sun Medallion) or of the fight (Muggle). */
  private firstAttackBonus(): number {
    return (this.attackedThisTurn ? 0 : this.mods.first_attack_turn_bonus ?? 0) + (this.firstAttackDone ? 0 : this.mods.first_attack_fight_bonus ?? 0);
  }

  /** What the enemy's Intangible and Ethereal leave of a hit. */
  private softened(dmg: number): number {
    // Weeping Book Ghost: each hit is smaller; Grey Lady: half damage while Ethereal
    const left = Math.max(0, dmg - this.st(this.enemy, 'intangible'));
    return this.st(this.enemy, 'ethereal') > 0 ? Math.ceil(left / 2) : left;
  }

  /** Damage a card that scales with your gold (Midas Hex) would deal if played now, before Block and Armor; null for other cards. */
  goldDamage(d: CardDef): number | null {
    const o = d.effects.find((e) => e.op === 'damage' && typeof e.amount === 'string' && e.amount.startsWith('gold'));
    if (!o) return null;
    // Hummingbird: the first card each turn gets more damage if it attacks
    const bird = this.playedThisTurn === 0 && this.hook('first_card') ? this.famVal('n', 1) : 0;
    const extra = this.st(this.player, 'next_attack') + bird + this.firstAttackBonus();
    return this.softened(this.attackValue(this.player, this.enemy, this.num(o.amount), extra));
  }

  private attack(from: Fighter, to: Fighter, base: number, source: 'card' | 'attack', pierce = false): void {
    // Phantom Step: the enemy's next attack misses
    if (((to === this.player && from === this.enemy) || (this.duel && to === this.enemy && from === this.player)) && this.st(to, 'evade') > 0) {
      delete to.status.evade;
      this.emit({ t: 'statusSync', target: this.side(to), all: { ...to.status } });
      this.emit({ t: 'hit', target: this.side(to), dmg: 0, blocked: 0, armorHit: 0, hpLoss: 0, source, status: 'evade', hp: to.hp, block: to.block, armor: to.armor });
      return;
    }
    // Loyal Guardian: your familiar takes this hit, then drops a form (from its first form it leaves)
    if (to === this.player && from === this.enemy && this.st(to, 'guardian') > 0) {
      delete to.status.guardian;
      this.emit({ t: 'statusSync', target: 'player', all: { ...to.status } });
      if (this.familiar) {
        this.emit({ t: 'familiar', id: this.familiar.id });
        this.emit({ t: 'hit', target: 'player', dmg: 0, blocked: 0, armorHit: 0, hpLoss: 0, source, status: 'guardian', hp: to.hp, block: to.block, armor: to.armor });
        this.changeFamiliar((this.familiar.stage ?? 0) - 1);
        return;
      }
    }
    // Battle Cry / Second Wind: the next attack this turn hits harder, once
    const bonus = this.st(from, 'next_attack');
    if (bonus) {
      delete from.status.next_attack;
      this.emit({ t: 'statusSync', target: this.side(from), all: { ...from.status } });
    }
    // Sun Medallion: the first attack you play each turn deals +1
    // Muggle origin: the first attack you play each fight deals +1 (Emberkin: it also Burns)
    let medal = 0;
    let firstBurn = 0;
    if (from === this.player && source === 'card') {
      medal = this.firstAttackBonus();
      if (!this.firstAttackDone) firstBurn = this.mods.first_attack_fight_burn ?? 0;
      this.attackedThisTurn = this.firstAttackDone = true;
    }
    if (pierce) {
      // ignores Block: set it aside for this hit
      const kept = to.block;
      to.block = 0;
      this.hit(to, this.attackValue(from, to, base, bonus + medal), source);
      to.block = kept;
    } else this.hit(to, this.attackValue(from, to, base, bonus + medal), source);
    if (firstBurn > 0 && !this.over) this.applyStatus(to, 'burn', firstBurn);
    const thorns = this.st(to, 'thorns');
    if (thorns > 0 && !this.over && (to === this.player || this.duel)) {
      delete to.status.thorns;
      this.emit({ t: 'statusSync', target: this.side(to), all: { ...to.status } });
      this.hit(from, thorns, 'thorns');
    }
  }

  private gainBlock(who: Fighter, n: number, card?: CardDef): void {
    if (card) {
      if (card.type === 'ward') n += this.st(who, 'focus');
      n -= this.st(who, 'frail');
    }
    n = Math.max(0, n);
    if (n <= 0) return;
    who.block += n;
    this.emit({ t: 'block', target: this.side(who), amount: n, total: who.block });
  }

  private applyStatus(who: Fighter, s: string, n: number): void {
    if (n <= 0) return;
    // Ember Charm, Toxic Thimble, Snakeskin Pouch: apply 1 more
    if (who === this.enemy && (s === 'burn' || s === 'poison' || s === 'bleed')) n += this.mods[`extra_${s}`] ?? 0;
    // Resist (half, rounded up) / Prone (double), after relic bonuses
    if (who === this.enemy) n = resistStacks(this.enemyDef, s, n);
    who.status[s] = (who.status[s] ?? 0) + n;
    if (s === 'stun' || s === 'guardian') who.status[s] = 1;
    if (s === 'paralyze') who.status[s] = Math.min(PARALYZE_MAX, who.status[s]);
    if (s === 'spirit_burn' || s === 'spirit_mend') who.status[s] = 1;
    // Cursed: 2 max HP per stack (yours comes back after the fight)
    const curse = s === 'cursed' ? 2 * n : 0;
    if (curse) {
      who.maxHp = Math.max(1, who.maxHp - curse);
      if (who === this.player && who.hp > who.maxHp) who.hp = who.maxHp;
    }
    this.emit({ t: 'status', target: this.side(who), status: s, amount: n, all: { ...who.status } });
    // On an enemy it takes the same off its HP right away, past Block and Armor (Khen 2026-12-25)
    if (curse && who === this.enemy && !this.over) this.hit(who, curse, 'status', 'cursed');
    if (who === this.player) {
      // Roaring Medal: each Fury also gives Block
      if (s === 'fury' && this.mods.fury_block) this.gainBlock(who, n * this.mods.fury_block);
      if (s === 'bond') {
        this.maxBond = Math.max(this.maxBond, this.st(who, 'bond'));
        this.fire('familiar_summon');
      }
    }
  }

  private heal(who: Fighter, n: number): void {
    const before = who.hp;
    who.hp = Math.min(who.maxHp, who.hp + n);
    if (who.hp > before) this.emit({ t: 'heal', target: this.side(who), amount: who.hp - before, hp: who.hp });
  }

  private hit(who: Fighter, dmg: number, source: HitSource, status?: string): void {
    if (who === this.enemy && source !== 'status' && dmg > 0) dmg = this.softened(dmg);
    let left = dmg;
    let blocked = 0;
    let armorHit = 0;
    // Every hit, including Poison, Burn and Bleed, goes through Block, then Armor. Only HP costs (Ritual) and Cursed go straight to HP.
    if (status !== 'ritual' && status !== 'cursed') {
      blocked = Math.min(who.block, left);
      who.block -= blocked;
      left -= blocked;
      armorHit = Math.min(who.armor, left);
      who.armor -= armorHit;
      left -= armorHit;
    }
    who.hp = Math.max(0, who.hp - left);
    const hurt = left > 0 && who === this.player;
    if (hurt && status !== 'ritual') this.hpTaken += left;
    if (who === this.enemy && source !== 'mastery' && dmg > this.maxHit) this.maxHit = dmg;
    this.emit({ t: 'hit', target: this.side(who), dmg, blocked, armorHit, hpLoss: left, source, status, hp: who.hp, block: who.block, armor: who.armor });
    // Phoenix (Phoenix Tonic, Rebirth): the first fall to 0 HP this fight heals you instead
    if (who.hp <= 0 && who === this.player && this.st(who, 'phoenix') > 0) {
      who.hp = Math.min(who.maxHp, this.st(who, 'phoenix'));
      delete who.status.phoenix;
      this.emit({ t: 'revive', hp: who.hp });
      this.emit({ t: 'statusSync', target: 'player', all: { ...who.status } });
    }
    // Gravewatch: once per run, the ghosts pull you back
    if (who.hp <= 0 && who === this.player && this.deathSave > 0) {
      who.hp = Math.min(who.maxHp, this.deathSave);
      this.deathSave = 0;
      this.deathSaved = true;
      this.emit({ t: 'revive', hp: who.hp });
    }
    if (who.hp <= 0) {
      this.over = true;
      this.won = who === this.enemy;
      if (this.borrowed) this.discard.push(this.borrowed);
      this.borrowed = null;
      this.emit({ t: 'end', win: this.won });
    }
    if (hurt && !this.over) this.fire('lose_hp');
    if (who === this.enemy && left > 0) this.enemyHurt();
  }

  // ------------------------------------------------------------ intents
  intentParts(action: EnemyAction = this.nextAction()): IntentPart[] {
    if (this.duel) return this.masterIntent();
    const parts: IntentPart[] = [];
    for (const o of action.ops) {
      const v = this.num(o.amount);
      switch (o.op) {
        case 'attack':
          parts.push({ kind: 'attack', value: this.attackValue(this.enemy, this.player, this.enemyDmg(v, this.num(o.times ?? 1))), times: this.attackTimes(this.num(o.times ?? 1)) });
          break;
        case 'steal_mana':
          parts.push({ kind: 'steal', value: v });
          break;
        case 'block':
          parts.push({ kind: 'block', value: this.moveBlock(v) });
          break;
        case 'armor':
          parts.push({ kind: 'armor', value: tierArmor(v, this.tier, this.boostArmor) });
          break;
        case 'apply':
          parts.push({ kind: 'debuff', value: this.capped(o, this.player, v), status: o.status, ...(o.cap !== undefined ? { cap: o.cap } : {}) });
          break;
        case 'gain':
          parts.push({ kind: 'buff', value: this.capped(o, this.enemy, v), status: o.status, ...(o.cap !== undefined ? { cap: o.cap } : {}) });
          break;
        case 'heal':
          parts.push({ kind: 'heal', value: v });
          break;
        default:
          parts.push({ kind: 'unknown' });
      }
    }
    return parts;
  }
}
