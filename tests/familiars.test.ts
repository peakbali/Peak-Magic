import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { FAMILIARS, FAMILIAR_BY_ID, STATUSES, KEYWORDS, cardDef } from '../src/game/data';
import { houseRune } from '../src/game/craft';
import {
  ELITE_ROW, FAMILIAR_HP_COST, mapCounts, ROWS, ROWS_Y1, buy, canPay, choices, enter, familiarOffer, generateMap, mapProblems, newRun,
  pathsThrough, sortInto, takeFamiliar, type RunState,
} from '../src/game/run';
import { rng } from '../src/game/engine';

/** A long fight: the enemy can't die and you can't either, so the familiar's turns can be counted. */
function fight(familiar: string, deck: string[] = ['002', '002', '002', '002', '002', '002', '002', '002'], enemy = 'grumpy_muffin'): Combat {
  const c = new Combat(enemy, { seed: 11, deck, playerMaxHp: 999, familiar });
  c.enemy.hp = c.enemy.maxHp = 999;
  return c;
}
/** Ends turns with lots of Block, so the enemy can't hurt you. */
function nextTurn(c: Combat): void {
  c.player.block = 999;
  c.endTurn();
}

describe('familiar list', () => {
  it('has 36 familiars with unique ids, one job each', () => {
    expect(FAMILIARS.length).toBe(36);
    expect(new Set(FAMILIARS.map((f) => f.id)).size).toBe(36);
    for (const f of FAMILIARS) {
      expect(f.text.length).toBeGreaterThan(5);
      expect(f.covers.length).toBeGreaterThan(0);
      expect(f.every).toBeGreaterThanOrEqual(0);
      expect(f.effects.length || f.hook || f.fight_start || f.mods).toBeTruthy();
    }
  });

  it('covers every player-usable status and keyword', () => {
    const covered = new Set(FAMILIARS.flatMap((f) => f.covers));
    // enemy-only statuses and keywords that don't fit "per turn"
    const skip = new Set(['intangible', 'ethereal', 'ready', 'echo_next', 'rebound_next', 'fury_next', 'discount_next', 'guardian', 'once_per_run']);
    const statuses = Object.keys(STATUSES).filter((s) => !skip.has(s));
    // heal is not a status, Mirror's id is thorns, Keep Block's is retain
    for (const s of statuses) expect(covered, `status ${s}`).toContain(s === 'next_turn_attack' ? 'next_turn_attack' : s);
    for (const k of Object.keys(KEYWORDS).filter((k) => !skip.has(k))) expect(covered, `keyword ${k}`).toContain(k);
  });
});

describe('random rest sites, merchants and familiar events', () => {
  it('Year 1: 14 steps, both elites on step 10, specials at random', () => {
    const famRows = new Set<number>();
    for (let s = 1; s <= 200; s++) {
      const m = generateMap(s);
      expect(mapProblems(m)).toEqual([]);
      expect(Math.max(...m.map((n) => n.row)) + 1).toBe(ROWS_Y1);
      const elites = m.filter((n) => n.kind === 'elite');
      expect(elites.length).toBe(2);
      for (const e of elites) expect(e.row).toBe(ELITE_ROW);
      for (const p of pathsThrough(m)) expect(p.length).toBe(ROWS_Y1);
      for (const n of m) if (n.kind === 'familiar') famRows.add(n.row);
    }
    // familiar events are no longer stuck on one step
    expect(famRows.size).toBeGreaterThan(4);
  });

  it('every year map has the node counts Khen set, and Year 1 dens sit on every route', () => {
    for (const act of [1, 2, 3])
      for (let s = 1; s <= 60; s++) {
        const m = generateMap(s, act);
        expect(mapProblems(m)).toEqual([]);
        const want = mapCounts(act);
        for (const k of ['rest', 'shop', 'elite', 'familiar', 'event', 'gather'] as const) {
          const n = m.filter((x) => x.kind === k).length;
          expect(n, `${k} in Year ${act}`).toBeGreaterThanOrEqual(want[k][0]);
          expect(n, `${k} in Year ${act}`).toBeLessThanOrEqual(want[k][1]);
        }
        for (const p of pathsThrough(m)) {
          // every route can rest somewhere, and in Year 1 meets a familiar den
          expect(p.some((id) => m[id].kind === 'rest')).toBe(true);
          if (act === 1) expect(p.some((id) => m[id].kind === 'familiar')).toBe(true);
        }
      }
  }, 30000);

  it('mapProblems flags a route without a den and a wrong count', () => {
    const m = generateMap(7, 1);
    for (const n of m) if (n.kind === 'familiar') n.kind = 'event';
    const p = mapProblems(m);
    expect(p).toContain('path without a familiar den');
    expect(p.some((x) => x.includes('familiar dens (want 3)'))).toBe(true);
    const y2 = generateMap(7, 2);
    y2.find((n) => n.kind === 'fight')!.kind = 'familiar';
    expect(mapProblems(y2).some((x) => x.includes('familiar dens (want 0)'))).toBe(true);
  });

  it('the step before the boss is no longer always a rest site', () => {
    const kinds = new Set<string>();
    for (const act of [1, 2, 3]) for (let s = 1; s <= 60; s++) for (const n of generateMap(s, act)) if (n.next.length === 1 && n.row === (act === 1 ? ROWS_Y1 : ROWS) - 2) kinds.add(n.kind);
    expect(kinds.size).toBeGreaterThan(2);
  });
});

/** Walks a fresh run to its familiar event. */
function atDen(seed: number): RunState {
  const run = newRun(seed);
  sortInto(run, 'griffindale');
  run.screen = { kind: 'map' };
  // follow a path that reaches a familiar event
  const path = pathsThrough(run.map).find((p) => p.some((id) => run.map[id].kind === 'familiar'))!;
  for (const id of path) {
    if (run.map[id].kind === 'familiar') {
      expect(choices(run).map((n) => n.id)).toContain(id);
      enter(run, id);
      return run;
    }
    run.path.push(id);
  }
  throw new Error('no familiar event');
}

describe('familiar event', () => {
  it('offers 5 different familiars and 2 ways to pay', () => {
    const run = atDen(3);
    const s = run.screen;
    expect(s.kind).toBe('familiar');
    if (s.kind !== 'familiar') return;
    expect(s.offers.length).toBe(5);
    expect(new Set(s.offers).size).toBe(5);
    for (const id of s.offers) expect(FAMILIAR_BY_ID[id]).toBeTruthy();
    expect(s.costs.length).toBe(2);
    expect(s.costs[0].kind).not.toBe(s.costs[1].kind);
    // a new run can always pay at least one (max HP, or its house rune)
    expect(s.costs.some((c) => canPay(run, c))).toBe(true);
  });

  it('never offers the familiar you already have', () => {
    const run = atDen(4);
    run.familiar = 'teacup_dragon';
    for (let i = 0; i < 40; i++) expect(familiarOffer(run, rng(i)).offers).not.toContain('teacup_dragon');
  });

  it('pays with max HP, and a second familiar replaces the first', () => {
    const run = atDen(5);
    const s = run.screen;
    if (s.kind !== 'familiar') throw new Error('no den');
    s.costs = [{ kind: 'max_hp', amount: FAMILIAR_HP_COST }, { kind: 'grand', card: 'nope' }];
    const max = run.maxHp;
    expect(takeFamiliar(run, s.offers[0], 1)).toBe(false);
    expect(takeFamiliar(run, 'not_offered', 0)).toBe(false);
    expect(takeFamiliar(run, s.offers[0], 0)).toBe(true);
    expect(run.maxHp).toBe(max - FAMILIAR_HP_COST);
    expect(run.familiar).toBe(s.offers[0]);
    expect(takeFamiliar(run, s.offers[1], 0)).toBe(false);
  });

  it('pays with runes, your house rune or a Grand Spell', () => {
    const run = atDen(6);
    const s = run.screen;
    if (s.kind !== 'familiar') throw new Error('no den');
    const home = houseRune('griffindale')!.id;
    run.runes = { fire: 1, water: 1, [home]: 1 };
    s.costs = [{ kind: 'runes', runes: ['fire', 'water'] }, { kind: 'house_rune', rune: home }];
    expect(takeFamiliar(run, s.offers[0], 0)).toBe(true);
    expect(run.runes.fire).toBeUndefined();
    expect(run.runes.water).toBeUndefined();
    const run2 = atDen(6);
    const s2 = run2.screen;
    if (s2.kind !== 'familiar') throw new Error('no den');
    run2.deck.push('gs_forbidden_pact');
    s2.costs = [{ kind: 'grand', card: 'gs_forbidden_pact' }, { kind: 'max_hp', amount: 3 }];
    expect(takeFamiliar(run2, s2.offers[2], 0)).toBe(true);
    expect(run2.deck).not.toContain('gs_forbidden_pact');
  });
});

describe('shop familiars', () => {
  it('sells 2 familiars at 100 gold; buying one replaces your familiar', () => {
    const run = newRun(9);
    sortInto(run, 'ravencrest');
    run.screen = { kind: 'map' };
    const shop = run.map.find((n) => n.kind === 'shop')!;
    const from = run.map.find((n) => n.next.includes(shop.id))!;
    run.path = [from.id];
    run.familiar = 'lantern_moth';
    enter(run, shop.id);
    const s = run.screen as RunState['screen'];
    if (s.kind !== 'shop') throw new Error('no shop');
    const fams = s.stock.filter((i) => i.kind === 'familiar');
    expect(fams.length).toBe(2);
    expect(fams.every((i) => i.price === 100)).toBe(true);
    expect(fams.map((i) => i.id)).not.toContain('lantern_moth');
    run.gold = 250;
    expect(buy(run, s.stock.indexOf(fams[0]))).toBe(true);
    expect(run.familiar).toBe(fams[0].id);
    expect(run.gold).toBe(150);
    expect(buy(run, s.stock.indexOf(fams[1]))).toBe(true);
    expect(run.familiar).toBe(fams[1].id);
  });
});

describe('familiars in battle', () => {
  it('every familiar can fight 8 turns without breaking', () => {
    for (const f of FAMILIARS) {
      const c = fight(f.id);
      c.start();
      for (let i = 0; i < 8 && !c.over; i++) {
        if (c.peek) c.foresightPick([]);
        nextTurn(c);
      }
      expect(c.turn).toBeGreaterThan(1);
    }
  });

  it('Teacup Dragon applies 1 Burn every turn', () => {
    // a foe with no Burn trait (Grumpy Muffin is Prone to Burn)
    const c = fight('teacup_dragon', undefined, 'sour_lemon_tart');
    c.start();
    expect(c.st(c.enemy, 'burn')).toBe(1);
    nextTurn(c);
    expect(c.st(c.enemy, 'burn')).toBe(1);
  });

  it('Mist Toad acts on turns 2 and 4 only', () => {
    const c = fight('mist_toad');
    c.start();
    expect(c.st(c.enemy, 'poison')).toBe(0);
    expect(c.familiarIn()).toBe(1);
    nextTurn(c);
    expect(c.st(c.enemy, 'poison')).toBe(1);
    nextTurn(c); // the Poison hit once and is gone
    expect(c.st(c.enemy, 'poison')).toBe(0);
    nextTurn(c);
    expect(c.st(c.enemy, 'poison')).toBe(1);
  });

  it('Thunder Hare stuns on turn 4', () => {
    const c = fight('thunder_hare');
    c.start();
    for (let i = 0; i < 3; i++) nextTurn(c);
    expect(c.turn).toBe(4);
    expect(c.st(c.enemy, 'stun')).toBe(1);
  });

  it('Pebble Golem, Prickle Hedgehog and Lantern Moth give Block, Armor and healing', () => {
    const g = fight('pebble_golem');
    g.start();
    expect(g.player.block).toBe(1);
    const h = fight('prickle_hedgehog');
    h.start();
    nextTurn(h);
    expect(h.player.armor).toBeGreaterThanOrEqual(1);
    const m = new Combat('grumpy_muffin', { seed: 1, playerHp: 5, playerMaxHp: 20, familiar: 'lantern_moth', deck: ['002', '002', '002'] });
    m.start();
    expect(m.player.hp).toBe(6);
  });

  it('Badger Pup keeps the Hearth Spirit with you', () => {
    const c = fight('badger_pup');
    c.start();
    expect(c.st(c.player, 'bond')).toBe(1);
    const hp = c.enemy.hp;
    nextTurn(c);
    expect(c.enemy.hp).toBeLessThan(hp);
    expect(c.st(c.player, 'bond')).toBe(1);
  });

  it('Grove Fawn gives the spirit Hearthfire and Ancient Grove', () => {
    const c = fight('grove_fawn');
    c.start();
    c.player.status.bond = 2;
    c.player.hp = 500;
    c.player.block = 999;
    const ev = c.endTurn();
    expect(ev.some((e) => e.t === 'status' && e.target === 'enemy' && e.status === 'burn')).toBe(true);
    expect(ev.some((e) => e.t === 'heal' && e.target === 'player')).toBe(true);
  });

  it('Phoenix Chick brings you back once', () => {
    const c = new Combat('grumpy_muffin', { seed: 1, familiar: 'phoenix_chick', deck: ['002', '002', '002'] });
    c.start();
    expect(c.st(c.player, 'phoenix')).toBe(3);
  });

  it('Rage Imp doubles attacks on turn 4', () => {
    const c = fight('rage_imp', ['000', '000', '000', '000', '000', '000', '000', '000', '000', '000', '000', '000']);
    c.start();
    for (let i = 0; i < 3; i++) nextTurn(c);
    expect(c.st(c.player, 'double_damage')).toBe(1);
    c.enemy.block = 0;
    const hp = c.enemy.hp;
    c.play(c.hand[0].uid);
    expect(hp - c.enemy.hp).toBe(2);
  });

  it('Hummingbird: +1 damage on the first attack each turn', () => {
    const c = fight('hummingbird', ['000', '000', '000', '000', '000', '000']);
    c.start();
    const hp = c.enemy.hp;
    c.play(c.hand[0].uid);
    expect(hp - c.enemy.hp).toBe(2);
    const hp2 = c.enemy.hp;
    c.play(c.hand[0].uid);
    expect(hp2 - c.enemy.hp).toBe(1);
  });

  it('Firefly Swarm adds a Firefly that vanishes when played', () => {
    const c = fight('firefly_swarm');
    c.start();
    const ff = c.hand.find((x) => x.def.id === 'fam_firefly');
    expect(ff).toBeTruthy();
    c.play(ff!.uid);
    expect(c.vanished.some((x) => x.def.id === 'fam_firefly')).toBe(true);
    expect(cardDef('fam_firefly').keywords).toContain('fleeting');
  });

  it('Shadow Cat strikes once a turn when a card vanishes', () => {
    const c = fight('shadow_cat', ['000', '000', '000']);
    c.start();
    c.hand.push({ uid: 900, def: cardDef('fam_firefly') }, { uid: 901, def: cardDef('fam_firefly') });
    const hp = c.enemy.hp;
    c.play(900);
    expect(hp - c.enemy.hp).toBe(1 + 2);
    const hp2 = c.enemy.hp;
    c.play(901);
    expect(hp2 - c.enemy.hp).toBe(1);
  });

  it('Crumb Mouse eats a Jinx and gives 2 Block', () => {
    const c = fight('crumb_mouse');
    c.start();
    // on top of the draw pile, so it is drawn next turn
    c.draw.push({ uid: 950, def: cardDef('014') });
    nextTurn(c);
    expect(c.hand.some((x) => x.uid === 950)).toBe(false);
    expect(c.vanished.some((x) => x.uid === 950)).toBe(true);
  });

  it('Dust Bunny takes a Stun off you before it lands', () => {
    const c = fight('dust_bunny');
    c.start();
    const n = c.hand.length;
    c.player.status.stun = 1;
    nextTurn(c);
    expect(c.st(c.player, 'stun')).toBe(0);
    expect(c.hand.length).toBeGreaterThan(n);
  });

  it('Moon Tortoise gives Block for cards kept in hand', () => {
    const c = fight('moon_tortoise');
    c.start();
    expect(c.player.block).toBe(0);
    const kept = Math.min(3, c.hand.length);
    c.endTurn();
    expect(c.player.block).toBeGreaterThanOrEqual(kept);
  });

  it('Blood Bat makes the first Ritual card each turn cost 1 less HP', () => {
    const c = fight('blood_bat', ['sp_grand_ambition', 'sp_grand_ambition', 'sp_grand_ambition']);
    c.start();
    const card = c.hand[0];
    expect(c.hpCostOf(card)).toBe((card.def.hp_cost ?? 0) - 1);
    c.play(card.uid);
    expect(c.hpCostOf(c.hand[0])).toBe(card.def.hp_cost);
  });

  it('Echo Bat makes the next spell on turn 4 play twice', () => {
    const c = fight('echo_bat', Array(14).fill('000'));
    c.start();
    for (let i = 0; i < 3; i++) nextTurn(c);
    expect(c.st(c.player, 'echo_next')).toBe(1);
    c.enemy.block = 0;
    const hp = c.enemy.hp;
    c.play(c.hand[0].uid);
    expect(hp - c.enemy.hp).toBe(2);
  });

  it('Bounce Frog sends the next spell on turn 3 back to your hand', () => {
    const c = fight('bounce_frog', Array(14).fill('000'));
    c.start();
    nextTurn(c);
    nextTurn(c);
    expect(c.st(c.player, 'rebound_next')).toBe(1);
    const card = c.hand[0];
    c.play(card.uid);
    expect(c.hand).toContain(card);
  });

  it('Scrappy Mongoose guards only at half HP or less', () => {
    const c = new Combat('grumpy_muffin', { seed: 1, playerHp: 10, playerMaxHp: 10, familiar: 'scrappy_mongoose', deck: ['002', '002', '002'] });
    c.start();
    expect(c.player.block).toBe(0);
    const d = new Combat('grumpy_muffin', { seed: 1, playerHp: 4, playerMaxHp: 10, familiar: 'scrappy_mongoose', deck: ['002', '002', '002'] });
    d.start();
    expect(d.player.block).toBe(3);
  });
});
