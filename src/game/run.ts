// One run through Act 1: the branching map, gold, deck, relics and what each
// node gives. Pure logic (no drawing), saved to localStorage between screens.
//
// Map rules (workbook v5 section 2): the act branches from the start and every
// path ends at the boss. 8 rows of choices + the boss = 9 nodes on any path.
// Elites: 2 on the map, at most 1 on any single path. A rest site is
// guaranteed right before the boss.

import { CARDS, CONFIG, ENEMIES, EVENTS, HOUSES, QUIZ, RELIC_BY_ID, canUpgrade, cardDef, isSupported } from './data';
import { Combat, rng } from './engine';
import type { CardDef, EventChoice, EventDef } from './types';

export type NodeKind = 'fight' | 'elite' | 'event' | 'shop' | 'rest' | 'boss';

export interface MapNode {
  id: number;
  row: number;
  col: number;
  kind: NodeKind;
  next: number[];
  /** Small random offset so the map does not look like a grid (in lane units). */
  jx: number;
  jy: number;
  enemy?: string;
}

export const ROWS = 9; // rows 0..7 are choices, row 8 is the boss
export const COLS = 4;
const REST_ROW = ROWS - 2;
const BOSS_ROW = ROWS - 1;

export const ACT1 = {
  name: 'Year 1',
  location: 'Welcoming Hall',
  easy: ['grumpy_muffin', 'sour_lemon_tart', 'runaway_roast'],
  hard: ['runaway_roast', 'jelly_wobbler', 'sour_lemon_tart', 'grumpy_muffin'],
  elites: ['head_chef_golem', 'cake_of_many_tiers'],
  boss: 'bobby',
};

/** Relics whose effects the game can already run. The rest of the 48 come later. */
export const SUPPORTED_RELICS = [
  'chipped_teacup',
  'lucky_acorn',
  'stained_glass_shard',
  'pocket_hourglass',
  'woolly_scarf',
  'gold_button',
  'soft_slippers',
  'chalk_stub',
];

/** Event outcome ops this build understands. Choices using others show as "coming soon". */
const EVENT_OPS = new Set([
  'heal',
  'lose_hp',
  'gold',
  'max_hp',
  'card',
  'card_random',
  'card_choice',
  'upgrade_choose',
  'upgrade_random',
  'remove_choose',
  'add_card',
]);

export type Screen =
  | { kind: 'quiz'; q: number; order: string[] }
  | { kind: 'map' }
  | { kind: 'fight'; node: number }
  | { kind: 'reward'; node: number; gold: number; cards: string[]; relic?: string; relicTaken?: boolean; cardTaken?: boolean }
  | { kind: 'event'; node: number; event: string; chosen?: number; pick?: Pick }
  | { kind: 'shop'; node: number; stock: ShopItem[]; removed?: boolean; upgraded?: boolean }
  | { kind: 'rest'; node: number; healed?: boolean; upgraded?: boolean }
  | { kind: 'won' }
  | { kind: 'lost'; node: number };

/** A follow-up choice an event or shop asks for (pick a card to add/remove/upgrade). */
export type Pick = { what: 'add'; cards: string[] } | { what: 'remove' } | { what: 'upgrade' };

export interface ShopItem {
  card: string;
  price: number;
  sold?: boolean;
}

export interface RunState {
  v: 1;
  seed: number;
  hp: number;
  maxHp: number;
  gold: number;
  deck: string[];
  relics: string[];
  map: MapNode[];
  /** Ids of nodes entered, in order. The last one is where you are. */
  path: number[];
  screen: Screen;
  seenEvents: string[];
  removes: number;
  upgrades: number;
  fights: number;
  /** Set by the sorting quiz at the start of the run. */
  house?: string;
}

// ------------------------------------------------------------------ map

function hash(...n: number[]): number {
  let h = 2166136261;
  for (const x of n) {
    h ^= x;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Builds the Act 1 map. Retries a different layout until every rule holds. */
export function generateMap(seed: number): MapNode[] {
  for (let attempt = 0; attempt < 200; attempt++) {
    const m = tryMap(hash(seed, attempt, 77));
    if (m && mapProblems(m).length === 0) return m;
  }
  throw new Error('map generation failed');
}

function tryMap(seed: number): MapNode[] | null {
  const r = rng(seed);
  const pick = <T>(a: T[]): T => a[Math.floor(r() * a.length)];
  // grid[row][col] -> node id
  const grid: (number | undefined)[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(undefined));
  const nodes: MapNode[] = [];
  const node = (row: number, col: number): MapNode => {
    let id = grid[row][col];
    if (id === undefined) {
      id = nodes.length;
      grid[row][col] = id;
      nodes.push({ id, row, col, kind: 'fight', next: [], jx: (r() - 0.5) * 0.4, jy: (r() - 0.5) * 0.3 });
    }
    return nodes[id];
  };
  const edges = new Set<string>();
  const crosses = (row: number, a: number, b: number): boolean =>
    // an edge row:a -> row+1:b crosses row:(a+d) -> row+1:(b-d)
    (b > a && edges.has(`${row}:${a + 1}>${b - 1}`)) || (b < a && edges.has(`${row}:${a - 1}>${b + 1}`));

  // 4 walkers; the first two start apart so the opening is a real choice
  const starts = [0, 3, pick([1, 2]), pick([0, 1, 2, 3])];
  for (const s of starts) {
    let col = s;
    for (let row = 0; row < BOSS_ROW - 1; row++) {
      const from = node(row, col);
      const options = [col - 1, col, col + 1].filter((c) => c >= 0 && c < COLS && !crosses(row, col, c));
      const to = pick(options);
      edges.add(`${row}:${col}>${to}`);
      const n = node(row + 1, to);
      if (!from.next.includes(n.id)) from.next.push(n.id);
      col = to;
    }
  }
  const boss = node(BOSS_ROW, 1);
  boss.jx = 0.5;
  boss.jy = 0;
  boss.kind = 'boss';
  for (const n of nodes) if (n.row === REST_ROW) n.next = [boss.id];

  // node types
  const kinds = (row: number): NodeKind[] => {
    if (row === 0) return ['fight'];
    if (row === REST_ROW) return ['rest'];
    if (row === 1) return ['fight', 'fight', 'event'];
    if (row === 2) return ['fight', 'event', 'event', 'shop'];
    return ['fight', 'fight', 'event', 'event', 'shop'];
  };
  for (const n of nodes) if (n.kind !== 'boss') n.kind = pick(kinds(n.row));
  // exactly 2 elites, rows 3..6, on different paths where possible
  const eliteSpots = nodes.filter((n) => n.row >= 3 && n.row <= 6);
  const shuffled = eliteSpots.sort(() => r() - 0.5);
  let placed = 0;
  for (const n of shuffled) {
    if (placed === 2) break;
    n.kind = 'elite';
    if (pathsThrough(nodes).some((p) => p.filter((id) => nodes[id].kind === 'elite').length > 1)) n.kind = 'fight';
    else placed++;
  }
  if (placed < 2) return null;
  // enemies: easy foes early, the harder Act 1 normals later, never the same one twice in a row
  let lastEnemy = '';
  const elites = [...ACT1.elites].sort(() => r() - 0.5);
  for (const n of [...nodes].sort((a, b) => a.row - b.row || a.col - b.col)) {
    if (n.kind === 'fight') {
      const pool = (n.row <= 2 ? ACT1.easy : ACT1.hard).filter((e) => e !== lastEnemy);
      n.enemy = pick(pool);
      lastEnemy = n.enemy;
    } else if (n.kind === 'elite') n.enemy = elites.shift();
    else if (n.kind === 'boss') n.enemy = ACT1.boss;
  }
  return nodes;
}

/** Every start-to-boss path, as node ids. */
export function pathsThrough(nodes: MapNode[]): number[][] {
  const out: number[][] = [];
  const walk = (id: number, acc: number[]): void => {
    const n = nodes[id];
    const p = [...acc, id];
    if (n.next.length === 0) out.push(p);
    else for (const nx of n.next) walk(nx, p);
  };
  for (const n of nodes) if (n.row === 0) walk(n.id, []);
  return out;
}

/** Rule check used by the generator and the tests. Empty list = a good map. */
export function mapProblems(nodes: MapNode[]): string[] {
  const p: string[] = [];
  const paths = pathsThrough(nodes);
  if (nodes.filter((n) => n.row === 0).length < 2) p.push('fewer than 2 starting choices');
  if (nodes.filter((n) => n.kind === 'elite').length !== 2) p.push('not exactly 2 elites');
  if (!nodes.some((n) => n.kind === 'shop')) p.push('no shop');
  for (const path of paths) {
    const k = path.map((id) => nodes[id].kind);
    if (k.length !== ROWS) p.push('path length');
    if (k[ROWS - 1] !== 'boss' || k[ROWS - 2] !== 'rest') p.push('no rest before boss');
    if (k.filter((x) => x === 'elite').length > 1) p.push('2 elites on one path');
    if (k.filter((x) => x === 'fight').length < 2) p.push('path with fewer than 2 fights');
    if (k.filter((x) => x === 'shop').length > 2) p.push('path with 3 shops');
  }
  return p;
}

// ------------------------------------------------------------------ run

export function newRun(seed: number): RunState {
  return {
    v: 1,
    seed,
    hp: CONFIG.start_hp,
    maxHp: CONFIG.start_hp,
    gold: CONFIG.gold.start,
    deck: Combat.startingDeck(rng(hash(seed, 1))),
    relics: [],
    map: generateMap(seed),
    path: [],
    screen: sortingQuestion(seed),
    seenEvents: [],
    removes: 0,
    upgrades: 0,
    fights: 0,
  };
}

// ------------------------------------------------------------------ sorting

/** One quiz question (picked by seed) with its 4 answers in a shuffled order. */
export function sortingQuestion(seed: number): Screen {
  const r = rng(hash(seed, 11));
  const q = Math.floor(r() * QUIZ.length);
  const order = Object.keys(QUIZ[q].a).sort(() => r() - 0.5);
  return { kind: 'quiz', q, order };
}

/** The quiz answer sorts you: you join that house and its starter card joins your deck. */
export function sortInto(run: RunState, house: string): void {
  if (run.house || !HOUSES[house]) return;
  run.house = house;
  const starter = CONFIG.house_starters[house];
  if (starter) run.deck.push(starter);
}

export function currentNode(run: RunState): MapNode | undefined {
  return run.path.length ? run.map[run.path[run.path.length - 1]] : undefined;
}

/** Nodes you can walk to next. */
export function choices(run: RunState): MapNode[] {
  const at = currentNode(run);
  if (!at) return run.map.filter((n) => n.row === 0);
  return at.next.map((id) => run.map[id]);
}

function mod(run: RunState, key: string): number {
  let v = 0;
  for (const id of run.relics) for (const e of RELIC_BY_ID[id]?.effects ?? []) if (e.op === 'mod' && e.key === key) v += e.value ?? 0;
  return v;
}

/** Walk to a node and open its screen. */
export function enter(run: RunState, id: number): void {
  if (!choices(run).some((n) => n.id === id)) throw new Error(`node ${id} is not reachable`);
  run.path.push(id);
  const n = run.map[id];
  const r = rng(hash(run.seed, id, 3));
  switch (n.kind) {
    case 'fight':
    case 'elite':
    case 'boss':
      run.screen = { kind: 'fight', node: id };
      break;
    case 'rest':
      run.screen = { kind: 'rest', node: id };
      break;
    case 'shop':
      run.screen = { kind: 'shop', node: id, stock: shopStock(run, r) };
      break;
    case 'event': {
      const pool = actEvents();
      const fresh = pool.filter((e) => !run.seenEvents.includes(e.id));
      const ev = (fresh.length ? fresh : pool)[Math.floor(r() * (fresh.length || pool.length))];
      run.seenEvents.push(ev.id);
      run.screen = { kind: 'event', node: id, event: ev.id };
      break;
    }
  }
}

/** Called when a fight ends. */
export function fightOver(run: RunState, win: boolean, hp: number): void {
  const s = run.screen;
  if (s.kind !== 'fight') return;
  const n = run.map[s.node];
  if (!win) {
    run.hp = 0;
    run.screen = { kind: 'lost', node: s.node };
    return;
  }
  run.hp = hp;
  run.fights++;
  if (n.kind === 'boss') {
    run.screen = { kind: 'won' };
    return;
  }
  const r = rng(hash(run.seed, s.node, 5));
  const [lo, hi] = n.kind === 'elite' ? CONFIG.gold.elite : CONFIG.gold.combat;
  const gold = lo + Math.floor(r() * (hi - lo + 1)) + mod(run, 'gold_bonus');
  run.gold += gold;
  const cards = rewardCards(n.kind === 'elite' ? 'elite' : 'combat', 3, r);
  const relic = n.kind === 'elite' ? relicReward(run, r) : undefined;
  run.screen = { kind: 'reward', node: s.node, gold, cards, relic };
}

export function backToMap(run: RunState): void {
  run.screen = { kind: 'map' };
}

// ------------------------------------------------------------------ cards

/** Neutral cards the game can play, by rarity (house cards come with the sorting quiz). */
export function rewardPool(): CardDef[] {
  return CARDS.filter(
    (c) => c.house === 'neutral' && c.type !== 'jinx' && c.rarity !== 'mythic' && isSupported(c) && !CONFIG.starting_deck.includes(c.id),
  );
}

function rollRarity(odds: Record<string, number>, r: () => number): string {
  const total = Object.values(odds).reduce((a, b) => a + b, 0);
  let x = r() * total;
  for (const [k, v] of Object.entries(odds)) {
    x -= v;
    if (x < 0) return k;
  }
  return Object.keys(odds)[0];
}

export function rewardCards(kind: 'combat' | 'elite' | 'boss', count: number, r: () => number): string[] {
  const pool = rewardPool();
  const out: string[] = [];
  for (let guard = 0; out.length < count && guard < 100; guard++) {
    const rarity = rollRarity(CONFIG.reward_odds[kind], r);
    const options = pool.filter((c) => c.rarity === rarity && !out.includes(c.id));
    const any = pool.filter((c) => !out.includes(c.id));
    const from = options.length ? options : any;
    if (!from.length) break;
    out.push(from[Math.floor(r() * from.length)].id);
  }
  return out;
}

function relicReward(run: RunState, r: () => number): string | undefined {
  const left = SUPPORTED_RELICS.filter((id) => !run.relics.includes(id) && RELIC_BY_ID[id]);
  return left.length ? left[Math.floor(r() * left.length)] : undefined;
}

export function takeCard(run: RunState, id: string): void {
  run.deck.push(id);
  const s = run.screen;
  if (s.kind === 'reward') s.cardTaken = true;
}

export function takeRelic(run: RunState, id: string): void {
  if (run.relics.includes(id)) return;
  run.relics.push(id);
  for (const e of RELIC_BY_ID[id]?.effects ?? []) {
    if (e.op === 'max_hp') {
      run.maxHp += Number(e.amount);
      run.hp += Number(e.amount);
    }
  }
  const s = run.screen;
  if (s.kind === 'reward') s.relicTaken = true;
}

export function removeCard(run: RunState, index: number): void {
  run.deck.splice(index, 1);
}

export function upgradeCard(run: RunState, index: number): void {
  if (canUpgrade(run.deck[index])) run.deck[index] = `${run.deck[index]}+`;
}

/** Deck positions that can still be upgraded. */
export function upgradable(run: RunState): number[] {
  return run.deck.map((id, i) => (canUpgrade(id) ? i : -1)).filter((i) => i >= 0);
}

// ------------------------------------------------------------------ rest

export function restHealAmount(run: RunState): number {
  return Math.ceil((run.maxHp * CONFIG.rest_heal_pct) / 100) + mod(run, 'rest_heal');
}

export function rest(run: RunState): number {
  const before = run.hp;
  run.hp = Math.min(run.maxHp, run.hp + restHealAmount(run));
  const s = run.screen;
  if (s.kind === 'rest') s.healed = true;
  return run.hp - before;
}

// ------------------------------------------------------------------ shop

function shopStock(run: RunState, r: () => number): ShopItem[] {
  const pool = rewardPool();
  const want = ['common', 'common', 'common', 'uncommon', 'uncommon', 'rare'];
  const items: ShopItem[] = [];
  for (const rarity of want) {
    const options = pool.filter((c) => c.rarity === rarity && !items.some((i) => i.card === c.id));
    if (!options.length) continue;
    const c = options[Math.floor(r() * options.length)];
    const base = CONFIG.prices.card[rarity] ?? 50;
    items.push({ card: c.id, price: Math.round((base * (0.9 + r() * 0.2)) / 5) * 5 });
  }
  void run;
  return items;
}

export function removePrice(run: RunState): number {
  return CONFIG.prices.remove + CONFIG.prices.remove_step * run.removes;
}

export function upgradePrice(run: RunState): number {
  return CONFIG.prices.upgrade + CONFIG.prices.upgrade_step * run.upgrades;
}

export function buy(run: RunState, i: number): boolean {
  const s = run.screen;
  if (s.kind !== 'shop') return false;
  const item = s.stock[i];
  if (!item || item.sold || run.gold < item.price) return false;
  run.gold -= item.price;
  item.sold = true;
  run.deck.push(item.card);
  return true;
}

export function buyRemove(run: RunState, index: number): boolean {
  const s = run.screen;
  const price = removePrice(run);
  if (s.kind !== 'shop' || s.removed || run.gold < price || run.deck.length <= 1) return false;
  run.gold -= price;
  run.removes++;
  s.removed = true;
  removeCard(run, index);
  return true;
}

export function buyUpgrade(run: RunState, index: number): boolean {
  const s = run.screen;
  const price = upgradePrice(run);
  if (s.kind !== 'shop' || s.upgraded || run.gold < price || !canUpgrade(run.deck[index])) return false;
  run.gold -= price;
  run.upgrades++;
  s.upgraded = true;
  upgradeCard(run, index);
  return true;
}

// ------------------------------------------------------------------ events

/** Act 1 events open to everyone (house and origin events need the sorting quiz and origins first). */
export function actEvents(): EventDef[] {
  return EVENTS.filter((e) => e.pool === 'neutral' && e.acts.includes(1));
}

export function eventById(id: string): EventDef {
  return EVENTS.find((e) => e.id === id)!;
}

/** Choices shown for an event: requirement-locked ones are hidden; unsupported ones show as coming soon. */
export function visibleChoices(ev: EventDef): { choice: EventChoice; index: number; ready: boolean }[] {
  return ev.choices
    .map((choice, index) => ({ choice, index, ready: choice.ops.every((o) => EVENT_OPS.has(o.op)) }))
    .filter((c) => !c.choice.requires);
}

/** Applies an event choice. Returns a follow-up pick if the choice needs one. */
export function chooseEvent(run: RunState, index: number): Pick | undefined {
  const s = run.screen;
  if (s.kind !== 'event' || s.chosen !== undefined) return undefined;
  const ev = eventById(s.event);
  const ch = ev.choices[index];
  s.chosen = index;
  const r = rng(hash(run.seed, s.node, 9));
  let pick: Pick | undefined;
  for (const o of ch.ops) {
    const n = Number(o.amount ?? 0);
    switch (o.op) {
      case 'heal':
        run.hp = Math.min(run.maxHp, run.hp + n);
        break;
      case 'lose_hp':
        run.hp = Math.max(1, run.hp - n);
        break;
      case 'gold':
        run.gold += n;
        break;
      case 'max_hp':
        run.maxHp = Math.max(1, run.maxHp + n);
        run.hp = Math.min(run.maxHp, Math.max(1, run.hp + Math.max(0, n)));
        break;
      case 'card':
      case 'add_card':
        run.deck.push(o.id!);
        break;
      case 'card_random': {
        const pool = rewardPool().filter((c) => !o.rarity || c.rarity === o.rarity);
        if (pool.length) run.deck.push(pool[Math.floor(r() * pool.length)].id);
        break;
      }
      case 'card_choice':
        pick = { what: 'add', cards: rewardCards('combat', o.count ?? 3, r) };
        break;
      case 'upgrade_random': {
        const up = upgradable(run);
        if (up.length) upgradeCard(run, up[Math.floor(r() * up.length)]);
        break;
      }
      case 'upgrade_choose':
        if (upgradable(run).length) pick = { what: 'upgrade' };
        break;
      case 'remove_choose':
        if (run.deck.length > 1) pick = { what: 'remove' };
        break;
    }
  }
  s.pick = pick;
  return pick;
}

// ------------------------------------------------------------------ save

const KEY = 'peak-magic-run-v1';

export function save(run: RunState | null): void {
  try {
    if (run) localStorage.setItem(KEY, JSON.stringify(run));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode: the run just isn't kept */
  }
}

export function load(): RunState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const run = JSON.parse(raw) as RunState;
    if (run.v !== 1 || !Array.isArray(run.map) || !Array.isArray(run.deck)) return null;
    if (run.screen.kind === 'won' || run.screen.kind === 'lost') return null;
    // drop cards that no longer exist in the data
    run.deck = run.deck.filter((id) => !!cardDef(id));
    return run;
  } catch {
    return null;
  }
}

export function enemyName(id: string | undefined): string {
  return (id && ENEMIES[id]?.name) || '';
}
