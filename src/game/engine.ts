// Combat rules for one fight, following workbook v5 section 1:
// 2 mana on turn 1, then +1 each turn, unused mana carries over.
// Draw: hand of 2+ draws 1, fewer than 2 draws up to 3, a full hand (6) skips.
// Block is removed at the start of its owner's turn; armor stays.
//
// The engine is pure logic. Every change is pushed to `events`, and the UI
// plays those events back as animations.

import { CONFIG, ENEMIES, ORIGINS, RELIC_BY_ID, cardDef, randomCommonPool } from './data';
import type { CardDef, EnemyAction, EnemyDef, Op } from './types';
import { WAND_BY_ID, tierDmg, tierHp, type Tier } from './meta';

export type Side = 'player' | 'enemy';

export interface CardInst {
  uid: number;
  def: CardDef;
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
  | { t: 'spirit'; bond: number }
  /** Foresight: the player now looks at these top cards (top first) and picks any to discard. */
  | { t: 'foresight'; uids: number[] }
  | { t: 'end'; win: boolean };

export type HitSource = 'card' | 'attack' | 'status' | 'thorns' | 'spirit';

export interface IntentPart {
  kind: 'attack' | 'block' | 'armor' | 'debuff' | 'buff' | 'heal' | 'unknown';
  value?: number;
  times?: number;
  status?: string;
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

const DECAYING = new Set(['weak', 'exposed', 'frail', 'mend', 'burn', 'bleed']);
/** Buffs that last only for the turn they were gained in. */
const TURN_ONLY = ['fury', 'next_attack', 'battle_plan', 'discount'];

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
  over = false;
  won = false;
  playedThisTurn = 0;
  /** Times each card was played this fight, by card id without its evolution (for evolution). */
  plays: Record<string, number> = {};
  /** Relic powers that fire on events: foresight, familiar_summon (gaining Bond), lose_hp. */
  private triggers: Record<string, { ops: Op[]; once: boolean; used: boolean }[]> = {};
  private attackedThisTurn = false;
  private rebounded = new Set<number>();
  /** The last card played this turn (Paradox plays it again). */
  private lastPlayed: CardDef | null = null;
  private enemyStep = 0;
  private enemyTurns = 0;
  private uidSeq = 1;
  private powers: Op[] = [];
  private mods: Record<string, number> = {};
  private rand: () => number;

  private fightStartOps: Op[] = [];
  /** Foresight waiting on the player's pick: the top cards shown, top first. */
  peek: number[] | null = null;
  /** A card whose effects stopped at Foresight, finished by foresightPick. */
  private resume: { ops: Op[]; i: number; ctx: { card: CardDef; firstCast: boolean }; finish: () => void } | null = null;
  /** True while a Foresight may stop to ask the player (top-level card ops and turn-start powers). */
  private canPeek = false;
  private turnStartPeek = false;
  /** Foresight from turn-start powers, shown once the turn's cards are drawn. */
  private laterPeek = 0;

  /** Difficulty tier: scales the enemy's HP and attack damage (Normal = base). */
  readonly tier: Tier;
  /** Wing-dust Pouch: set once the first card that costs mana is played. */
  private firstSpellDone = false;
  /** Muggle origin: set once the first attack of the fight lands. */
  private firstAttackDone = false;

  constructor(enemyId: string, opts: { seed?: number; deck?: string[]; playerHp?: number; playerMaxHp?: number; relics?: string[]; tier?: Tier; origin?: string } = {}) {
    this.rand = rng(opts.seed ?? Date.now());
    this.enemyId = enemyId;
    this.enemyDef = ENEMIES[enemyId];
    if (!this.enemyDef) throw new Error(`Unknown enemy ${enemyId}`);
    const maxHp = opts.playerMaxHp ?? CONFIG.start_hp;
    this.player = { hp: opts.playerHp ?? maxHp, maxHp, block: 0, armor: 0, status: {} };
    this.tier = opts.tier ?? 'normal';
    const ehp = tierHp(this.enemyDef.hp, this.tier);
    this.enemy = { hp: ehp, maxHp: ehp, block: 0, armor: 0, status: {} };
    const deck = opts.deck ?? Combat.startingDeck(this.rand);
    this.draw = deck.map((id) => ({ uid: this.uidSeq++, def: cardDef(id) }));
    this.shuffle(this.draw);
    // Relics (and the wand, passed in the same list): fight-start effects,
    // start-of-turn powers and rule mods (max hand).
    // the origin's passive works like a relic's rule mod (Muggle, Pure blood)
    for (const e of ORIGINS[opts.origin ?? '']?.effects ?? []) if (e.op === 'mod' && e.key) this.mods[e.key] = (this.mods[e.key] ?? 0) + (e.value ?? 0);
    for (const rid of opts.relics ?? []) {
      for (const e of (RELIC_BY_ID[rid] ?? WAND_BY_ID[rid])?.effects ?? []) {
        if (e.op === 'mod') this.mods[e.key!] = (this.mods[e.key!] ?? 0) + (e.value ?? 0);
        else if (e.op === 'power' && e.trigger === 'fight_start') this.fightStartOps.push(...(e.ops ?? []));
        else if (e.op === 'power' && e.trigger === 'turn_start') this.powers.push(e);
        else if (e.op === 'power' && e.trigger) (this.triggers[e.trigger] ??= []).push({ ops: e.ops ?? [], once: !!e.once, used: false });
      }
    }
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
  private emit(e: FxEvent): void {
    this.events.push(e);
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
    return CONFIG.max_hand + (this.mods.max_hand ?? 0);
  }

  /** Mana a card costs right now (Tailwind makes the next spell 1 cheaper). */
  costOf(c: CardInst): number {
    if (c.def.cost <= 0) return c.def.cost;
    // Wing-dust Pouch: the first card that costs mana each fight is 1 cheaper
    const pouch = this.firstSpellDone ? 0 : this.mods.first_spell_discount ?? 0;
    return Math.max(0, c.def.cost - this.st(this.player, 'discount') - pouch);
  }

  canPlay(c: CardInst): boolean {
    const hp = c.def.hp_cost ?? 0;
    return !this.over && !this.peek && c.def.cost >= 0 && !c.def.keywords.includes('jinx') && this.costOf(c) <= this.mana && (hp === 0 || this.player.hp > hp);
  }

  // ------------------------------------------------------------ flow
  start(): FxEvent[] {
    this.playerTurnStart();
    // after the turn starts, so relic Block is not cleared straight away
    this.runOps(this.fightStartOps, this.player, null);
    return this.flush();
  }

  private playerTurnStart(): void {
    this.turn++;
    this.playedThisTurn = 0;
    this.attackedThisTurn = false;
    this.lastPlayed = null;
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
    const gain = this.turn === 1 ? CONFIG.start_mana : CONFIG.mana_per_turn;
    const extra = this.st(this.player, 'mana_next');
    if (extra) {
      delete this.player.status.mana_next;
      this.emit({ t: 'statusSync', target: 'player', all: { ...this.player.status } });
    }
    this.mana += gain + extra;
    this.emit({ t: 'mana', amount: gain + extra, total: this.mana });
    this.hearthSpirit();
    if (this.over) return;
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
    if (this.turn === 1) this.drawCards(CONFIG.start_hand + (this.mods.extra_start_card ?? 0));
    else if (this.hand.length >= this.maxHand()) {
      /* full hand skips the draw */
    } else if (this.hand.length < CONFIG.low_hand_threshold) this.drawCards(CONFIG.draw_when_low - this.hand.length);
    else this.drawCards(CONFIG.draw_per_turn + (this.mods.extra_draw ?? 0));
    // Prophecy: draw extra next turn
    const more = this.st(this.player, 'draw_next');
    if (more) {
      delete this.player.status.draw_next;
      this.emit({ t: 'statusSync', target: 'player', all: { ...this.player.status } });
      this.drawCards(more);
    }
    // a turn-start Foresight looks at the pile after this turn's draw
    if (this.laterPeek > 0 && !this.over) {
      const n = this.laterPeek;
      this.laterPeek = 0;
      this.canPeek = true;
      this.foresight(n);
      this.canPeek = false;
    }
    this.emit({ t: 'intent' });
  }

  /**
   * Bond (Huffleball): the Hearth Spirit stays for Bond turns. At the start of
   * each of your turns it deals 1 damage and gives you 1 Block (Hearthfire:
   * it also applies 1 Burn), then Bond goes down by 1.
   */
  private hearthSpirit(): void {
    const p = this.player;
    const b = this.st(p, 'bond');
    if (b <= 0) return;
    this.emit({ t: 'spirit', bond: b });
    this.hit(this.enemy, 1, 'spirit');
    if (this.over) return;
    this.gainBlock(p, 1);
    if (this.st(p, 'spirit_burn') > 0) this.applyStatus(this.enemy, 'burn', 1);
    if (this.st(p, 'spirit_mend') > 0) this.heal(p, 1);
    p.status.bond = b - 1;
    if (p.status.bond <= 0) {
      delete p.status.bond;
      delete p.status.spirit_burn;
      delete p.status.spirit_mend;
    }
    this.emit({ t: 'statusSync', target: 'player', all: { ...p.status } });
  }

  endTurn(): FxEvent[] {
    if (this.over || this.peek) return this.flush();
    // Fleeting cards vanish, jinxes are discarded; everything else stays in hand.
    for (const c of [...this.hand]) {
      if (c.def.keywords.includes('fleeting')) this.moveOut(c, 'vanish');
      else if (c.def.keywords.includes('jinx')) this.moveOut(c, 'discard');
    }
    this.endOfTurnStatus(this.player);
    if (!this.over) this.enemyTurn();
    if (!this.over) this.playerTurnStart();
    return this.flush();
  }

  private enemyTurn(): void {
    this.enemyTurns++;
    this.emit({ t: 'turn', who: 'enemy', n: this.enemyTurns });
    if (this.enemy.block > 0) {
      this.enemy.block = 0;
      this.emit({ t: 'blockClear', target: 'enemy' });
    }
    this.startOfTurnStatus(this.enemy);
    if (this.over) return;
    for (const p of this.enemyDef.passives ?? []) {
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

  nextAction(): EnemyAction {
    const p = this.enemyDef.pattern;
    return p[this.enemyStep % p.length];
  }

  private startOfTurnStatus(who: Fighter): void {
    const poison = this.st(who, 'poison');
    if (poison > 0) this.hit(who, poison, 'status', 'poison');
    const mend = this.st(who, 'mend');
    if (mend > 0) this.heal(who, mend);
  }

  private endOfTurnStatus(who: Fighter): void {
    for (const s of TURN_ONLY) delete who.status[s];
    const burn = this.st(who, 'burn');
    if (burn > 0) this.hit(who, burn, 'status', 'burn');
    const bleed = this.st(who, 'bleed');
    if (bleed > 0 && !this.over) this.hit(who, bleed * 2, 'status', 'bleed');
    for (const s of Object.keys(who.status)) {
      if (DECAYING.has(s)) {
        who.status[s] -= 1;
        if (who.status[s] <= 0) delete who.status[s];
      }
    }
    this.emit({ t: 'statusSync', target: this.side(who), all: { ...who.status } });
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
    if (c.def.cost > 0) this.firstSpellDone = true;
    if (c.def.cost > 0 && this.st(this.player, 'discount') > 0) {
      delete this.player.status.discount;
      this.emit({ t: 'statusSync', target: 'player', all: { ...this.player.status } });
    }
    this.mana -= cost;
    this.hand.splice(this.hand.indexOf(c), 1);
    this.emit({ t: 'play', uid });
    if (cost) this.emit({ t: 'mana', amount: -cost, total: this.mana });
    // Ritual (Slytherwyn): the card also costs HP
    if (c.def.hp_cost) this.hit(this.player, c.def.hp_cost, 'status', 'ritual');
    const times = c.def.keywords.includes('echo') ? 2 : 1;
    const ops: Op[] = [];
    for (let i = 0; i < times; i++) ops.push(...c.def.effects);
    this.resume = { ops, i: 0, ctx: { card: c.def, firstCast }, finish: () => this.afterPlay(c) };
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
      if (this.peek) return this.flush();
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

  /** Top X cards of the draw pile, top first (what Foresight shows). */
  topCards(n: number): CardInst[] {
    return this.draw.slice(Math.max(0, this.draw.length - n)).reverse();
  }

  private afterPlay(c: CardInst): void {
    const uid = c.uid;
    if (!c.def.effects.some((o) => o.op === 'replay')) this.lastPlayed = c.def;
    // Fury (Griffindale): each Fury card played adds +1 damage to your attacks this turn
    const attacks = c.def.effects.some((o) => o.op === 'damage');
    if ((c.def.keywords.includes('fury') || (attacks && this.st(this.player, 'battle_plan') > 0)) && !this.over) this.applyStatus(this.player, 'fury', 1);
    this.playedThisTurn++;
    const base = c.def.id.split('@')[0];
    this.plays[base] = (this.plays[base] ?? 0) + 1;
    if (this.over) {
      this.discard.push(c);
      this.emit({ t: 'discard', uid });
    } else if (c.def.keywords.includes('rebound') && !this.rebounded.has(uid)) {
      // Rebound (evolution 4B): the first time each fight, it comes back to your hand
      this.rebounded.add(uid);
      this.emit({ t: 'discard', uid });
      this.hand.push(c);
      this.emit({ t: 'draw', uid });
    } else if (c.def.keywords.includes('vanish')) {
      this.vanished.push(c);
      this.emit({ t: 'vanish', uid });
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
    if (this.draw.length === 0 && this.discard.length > 0) {
      this.draw = this.discard;
      this.discard = [];
      this.shuffle(this.draw);
      this.emit({ t: 'reshuffle', count: this.draw.length });
    }
    if (this.canPeek && !this.peek && this.draw.length > 0) {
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
    if (v === 'block') return this.player.block;
    if (v === 'hand') return this.hand.length;
    if (v === 'hand_max4') return Math.min(4, this.hand.length);
    if (v === 'hand_x2') return 2 * this.hand.length;
    const m = /^rnd\((\d+),(\d+)\)$/.exec(v);
    if (m) return Number(m[1]) + Math.floor(this.rand() * (Number(m[2]) - Number(m[1]) + 1));
    return Number(v) || 0;
  }

  private cond(c: string | undefined, ctx: { firstCast: boolean } | null, foe?: Fighter): boolean {
    if (!c || !ctx) return false;
    if (c.startsWith('foe_has:')) return !!foe && this.st(foe, c.slice(8)) > 0;
    if (c === 'first_cast') return ctx.firstCast;
    // Brave: at or below half your max HP
    if (c === 'brave') return this.player.hp * 2 <= this.player.maxHp;
    if (c.startsWith('overflow:')) return this.mana >= Number(c.split(':')[1]);
    return false;
  }

  private runOps(ops: Op[], self: Fighter, ctx: { card: CardDef; firstCast: boolean } | null): void {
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
        case 'replay':
          // Paradox: play the last card of this turn again, for free
          if (this.lastPlayed && ctx) this.runOps(this.lastPlayed.effects, self, { card: this.lastPlayed, firstCast: false });
          break;
        case 'cleanse':
          for (const s of o.statuses ?? []) delete self.status[s];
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
          this.drawCards(amount);
          break;
        case 'apply':
          this.applyStatus(foe, o.status!, amount);
          break;
        case 'gain':
          this.applyStatus(self, o.status!, amount);
          break;
        case 'mana':
          this.mana = Math.max(0, this.mana + amount);
          this.emit({ t: 'mana', amount, total: this.mana });
          break;
        case 'heal':
          this.heal(self, amount);
          break;
        case 'power':
          this.powers.push(o);
          break;
        case 'mod':
          this.mods[o.key!] = (this.mods[o.key!] ?? 0) + (o.value ?? 0);
          break;
        case 'foresight':
          this.foresight(amount);
          break;
      }
    }
  }

  private enemyOps(ops: Op[]): void {
    for (const o of ops) {
      if (this.over) return;
      const amount = this.num(o.amount);
      switch (o.op) {
        case 'attack':
          for (let i = 0; i < this.num(o.times ?? 1) && !this.over; i++) this.attack(this.enemy, this.player, tierDmg(amount, this.tier), 'attack');
          break;
        case 'block':
          this.gainBlock(this.enemy, amount);
          break;
        case 'armor':
          this.enemy.armor += amount;
          this.emit({ t: 'armor', target: 'enemy', amount, total: this.enemy.armor });
          break;
        case 'apply':
          this.applyStatus(this.player, o.status!, amount);
          break;
        case 'gain':
          this.applyStatus(this.enemy, o.status!, amount);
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

  /** Damage an attack from `from` would deal to `to` before Block (used for intents too). */
  attackValue(from: Fighter, to: Fighter, base: number): number {
    return Math.max(0, base + this.st(from, 'power') + this.st(from, 'fury') - this.st(from, 'weak') + this.st(to, 'exposed'));
  }

  private attack(from: Fighter, to: Fighter, base: number, source: 'card' | 'attack', pierce = false): void {
    // Phantom Step: the enemy's next attack misses
    if (to === this.player && from === this.enemy && this.st(to, 'evade') > 0) {
      delete to.status.evade;
      this.emit({ t: 'statusSync', target: 'player', all: { ...to.status } });
      this.emit({ t: 'hit', target: 'player', dmg: 0, blocked: 0, armorHit: 0, hpLoss: 0, source, status: 'evade', hp: to.hp, block: to.block, armor: to.armor });
      return;
    }
    // Battle Cry / Second Wind: the next attack this turn hits harder, once
    const bonus = this.st(from, 'next_attack');
    if (bonus) {
      delete from.status.next_attack;
      this.emit({ t: 'statusSync', target: this.side(from), all: { ...from.status } });
    }
    // Sun Medallion: the first attack you play each turn deals +1
    let medal = 0;
    if (from === this.player && source === 'card' && !this.attackedThisTurn) {
      this.attackedThisTurn = true;
      medal = this.mods.first_attack_turn_bonus ?? 0;
    }
    // Muggle origin: the first attack you play each fight deals +1
    if (from === this.player && source === 'card' && !this.firstAttackDone) {
      this.firstAttackDone = true;
      medal += this.mods.first_attack_fight_bonus ?? 0;
    }
    if (pierce) {
      // ignores Block: set it aside for this hit
      const kept = to.block;
      to.block = 0;
      this.hit(to, this.attackValue(from, to, base) + bonus + medal, source);
      to.block = kept;
    } else this.hit(to, this.attackValue(from, to, base) + bonus + medal, source);
    const thorns = this.st(to, 'thorns');
    if (thorns > 0 && !this.over && to === this.player) {
      delete to.status.thorns;
      this.emit({ t: 'statusSync', target: 'player', all: { ...to.status } });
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
    who.status[s] = (who.status[s] ?? 0) + n;
    if (s === 'stun') who.status[s] = 1;
    if (s === 'paralyze') who.status[s] = Math.min(2, who.status[s]);
    if (s === 'spirit_burn' || s === 'spirit_mend') who.status[s] = 1;
    // Cursed: lose 1 max HP per stack (comes back after the fight)
    if (s === 'cursed') {
      who.maxHp = Math.max(1, who.maxHp - n);
      if (who.hp > who.maxHp) who.hp = who.maxHp;
    }
    this.emit({ t: 'status', target: this.side(who), status: s, amount: n, all: { ...who.status } });
    if (who === this.player) {
      // Roaring Medal: each Fury also gives Block
      if (s === 'fury' && this.mods.fury_block) this.gainBlock(who, n * this.mods.fury_block);
      if (s === 'bond') this.fire('familiar_summon');
    }
  }

  private heal(who: Fighter, n: number): void {
    const before = who.hp;
    who.hp = Math.min(who.maxHp, who.hp + n);
    if (who.hp > before) this.emit({ t: 'heal', target: this.side(who), amount: who.hp - before, hp: who.hp });
  }

  private hit(who: Fighter, dmg: number, source: HitSource, status?: string): void {
    let left = dmg;
    let blocked = 0;
    let armorHit = 0;
    if (source !== 'status') {
      blocked = Math.min(who.block, left);
      who.block -= blocked;
      left -= blocked;
      armorHit = Math.min(who.armor, left);
      who.armor -= armorHit;
      left -= armorHit;
    }
    who.hp = Math.max(0, who.hp - left);
    const hurt = left > 0 && who === this.player;
    this.emit({ t: 'hit', target: this.side(who), dmg, blocked, armorHit, hpLoss: left, source, status, hp: who.hp, block: who.block, armor: who.armor });
    if (who.hp <= 0) {
      this.over = true;
      this.won = who === this.enemy;
      this.emit({ t: 'end', win: this.won });
    }
    if (hurt && !this.over) this.fire('lose_hp');
  }

  // ------------------------------------------------------------ intents
  intentParts(action: EnemyAction = this.nextAction()): IntentPart[] {
    const parts: IntentPart[] = [];
    for (const o of action.ops) {
      const v = this.num(o.amount);
      switch (o.op) {
        case 'attack':
          parts.push({ kind: 'attack', value: this.attackValue(this.enemy, this.player, tierDmg(v, this.tier)), times: this.num(o.times ?? 1) });
          break;
        case 'block':
          parts.push({ kind: 'block', value: v });
          break;
        case 'armor':
          parts.push({ kind: 'armor', value: v });
          break;
        case 'apply':
          parts.push({ kind: 'debuff', value: v, status: o.status });
          break;
        case 'gain':
          parts.push({ kind: 'buff', value: v, status: o.status });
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
