import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { ENEMIES, cardDef, originStartCards } from '../src/game/data';
import { houseRune, isBorrowed } from '../src/game/craft';
import {
  ACTS, FINAL_ACT, actOf, bonusChoices, combatMods, floorsClimbed, nextAct, pickBonus, pickBossRelic, runResult,
  actEvents, buy, buyRemove, removePrice, chooseEvent, choices, enter, fightOver, generateMap, mapProblems, newRun,
  pathsThrough, rest, ROWS, ROWS_Y1, rowsFor, sortInto, takeRelic, visibleChoices,
} from '../src/game/run';

describe('Act 1 map', () => {
  it('follows the map rules for many seeds', () => {
    for (let s = 1; s <= 300; s++) {
      const m = generateMap(s);
      expect(mapProblems(m)).toEqual([]);
      expect(m.filter((n) => n.kind === 'boss').map((n) => n.enemy)).toEqual(['bobby']);
      for (const n of m) if (n.kind === 'fight' || n.kind === 'elite') expect(n.enemy).toBeTruthy();
      expect(pathsThrough(m).length).toBeGreaterThan(1);
      expect(m.filter((n) => n.row === 0).length).toBe(2);
      for (let row = 0; row < ROWS; row++) expect(m.filter((n) => n.row === row).length).toBeLessThanOrEqual(3);
    }
  });

  it('Year 1 opens with gathering and events, and the first fight is step 4', () => {
    for (let s = 1; s <= 50; s++) {
      const m = generateMap(s);
      for (const n of m.filter((x) => x.row < 3)) expect(['gather', 'event']).toContain(n.kind);
      for (const n of m.filter((x) => x.row === 3)) expect(n.kind).toBe('fight');
      for (const n of m.filter((x) => x.kind === 'gather')) expect(n.spot).toBeTruthy();
    }
  });

  it('is the same map for the same seed', () => {
    expect(generateMap(42)).toEqual(generateMap(42));
  });
});

describe('run flow', () => {
  it('walks all three years and Graduation and wins', () => {
    const run = newRun(7);
    const bosses: string[] = [];
    while (run.screen.kind !== 'won') {
      const next = choices(run)[0];
      enter(run, next.id);
      const s = run.screen;
      if (s.kind === 'fight') {
        if (run.map[s.node].kind === 'boss') bosses.push(run.map[s.node].enemy!);
        run.hp = 3;
        fightOver(run, true, run.hp);
        const r = run.screen;
        if (r.kind === 'reward') {
          expect(r.mats.length).toBeGreaterThanOrEqual(2);
          run.screen = { kind: 'map' };
        } else if (r.kind === 'actEnd') {
          expect(run.path.length).toBe(rowsFor(actOf(run)));
          expect(r.relics.length).toBe(3);
          expect(r.mats.length).toBeGreaterThanOrEqual(5 + actOf(run));
          const want = bonusChoices(run).includes('mana') ? 'mana' : 'hand';
          expect(pickBonus(run, want)).toBe(true);
          expect(pickBonus(run, 'draw')).toBe(false);
          expect(pickBossRelic(run, r.relics[1])).toBe(true);
          expect(run.relics).toContain(r.relics[1]);
          const act = actOf(run);
          nextAct(run);
          expect(actOf(run)).toBe(act + 1);
          expect(run.hp).toBe(run.maxHp);
          expect(run.path.length).toBe(0);
          expect(mapProblems(run.map).length === 0 || act + 1 === FINAL_ACT).toBe(true);
        }
      } else run.screen = { kind: 'map' };
    }
    expect(bosses).toEqual(['bobby', 'rick', 'acro', 'cleverdore']);
    expect(run.bonus?.mana).toBe(2);
    expect(combatMods(run)).toEqual({ extra_mana: 2, max_hand: 1 });
    expect(bonusChoices(run)).toEqual(['draw', 'hand']);
    expect(floorsClimbed(run)).toBe(ROWS_Y1 + ROWS * 2 + 2);
    expect(runResult(run, true)).toMatchObject({ act: 4, floors: ROWS_Y1 + ROWS * 2 + 2, won: true });
  });

  it('Years 2 and 3 can open with any node (not only gathering)', () => {
    const open = new Set<string>();
    for (const act of [2, 3]) for (let seed = 1; seed < 60; seed++) for (const n of generateMap(seed, act)) if (n.row < 3) open.add(n.kind);
    for (const k of ['gather', 'event', 'fight', 'rest', 'shop']) expect(open).toContain(k);
    expect(open).not.toContain('familiar');
  });

  it('Year 2 and 3 maps use their own foes and the same map rules', () => {
    for (const act of [2, 3]) {
      for (let seed = 1; seed < 30; seed++) {
        const m = generateMap(seed, act);
        expect(mapProblems(m)).toEqual([]);
        for (const n of m.filter((x) => x.row === 3)) expect(n.kind).toBe('fight');
        const A = ACTS[act];
        for (const n of m) {
          if (n.kind === 'fight') expect([...A.easy, ...A.hard]).toContain(n.enemy);
          if (n.kind === 'elite') expect(A.elites).toContain(n.enemy);
          if (n.kind === 'boss') expect(n.enemy).toBe(A.boss);
          if (n.enemy) expect(ENEMIES[n.enemy].act).toBe(act);
        }
      }
    }
  });

  it('the step before the boss is never a battle or elite, in every year', () => {
    const ok = ['rest', 'shop', 'familiar', 'event'];
    for (const act of [1, 2, 3, FINAL_ACT]) {
      for (let seed = 1; seed < 40; seed++) {
        const m = generateMap(seed, act);
        const bossRow = Math.max(...m.map((n) => n.row));
        const pre = m.filter((n) => n.row === bossRow - 1);
        expect(pre.length).toBeGreaterThan(0);
        for (const n of pre) expect(ok).toContain(n.kind);
      }
    }
    // mapProblems flags a battle there
    const m = generateMap(5, 2);
    const n = m.find((x) => x.row === Math.max(...m.map((y) => y.row)) - 1)!;
    n.kind = 'fight';
    expect(mapProblems(m)).toContain('step before the boss is not a rest site, merchant, familiar or event');
  });

  it('Graduation is one choice (shop or rest) and Cleverdore', () => {
    const m = generateMap(3, FINAL_ACT);
    expect(m.filter((n) => n.row === 0).map((n) => n.kind).sort()).toEqual(['rest', 'shop']);
    expect(m.find((n) => n.kind === 'boss')?.enemy).toBe('cleverdore');
  });

  it('later years give more materials and their own events', () => {
    const run = newRun(11);
    sortInto(run, 'ravencrest');
    run.act = 2;
    const ev = actEvents(run);
    expect(ev.length).toBeGreaterThanOrEqual(8);
    expect(ev.every((e) => e.acts.includes(2))).toBe(true);
    expect(ev.some((e) => e.pool === 'house:ravencrest')).toBe(true);
    expect(ev.some((e) => e.pool === 'house:griffindale')).toBe(false);
    run.act = 3;
    expect(actEvents(run).length).toBeGreaterThanOrEqual(8);
  });

  it('losing a fight ends the run', () => {
    const run = newRun(8);
    for (;;) {
      enter(run, choices(run)[0].id);
      if (run.screen.kind === 'fight') break;
      run.screen = { kind: 'map' };
    }
    fightOver(run, false, 0);
    expect(run.screen.kind).toBe('lost');
  });

  it('rest heals half max HP, shop sells materials and runes for gold', () => {
    const run = newRun(9);
    run.hp = 3;
    run.deck.push('or_pocket_torch', 'or_patch_job');
    run.screen = { kind: 'rest', node: 0 };
    expect(rest(run)).toBe(5);
    run.gold = 100;
    run.screen = { kind: 'shop', node: 0, stock: [{ kind: 'mat', id: 'ember_coal', price: 15 }, { kind: 'rune', id: 'water', price: 45 }] };
    expect(buy(run, 0)).toBe(true);
    expect(run.gold).toBe(85);
    expect(run.mats.ember_coal).toBe(1);
    expect(buy(run, 0)).toBe(false);
    expect(buy(run, 1)).toBe(true);
    expect(run.runes.water).toBe(1);
    const n = run.deck.length;
    expect(buyRemove(run, 0)).toBe(true);
    expect(run.deck.length).toBe(n - 1);
  });

  it('card removal can be bought again and again, +10 gold each time across the run', () => {
    const run = newRun(9, undefined, 'muggle');
    run.gold = 1000;
    run.screen = { kind: 'shop', node: 0, stock: [] };
    const n = run.deck.length;
    const prices: number[] = [];
    for (let k = 0; k < 3; k++) {
      prices.push(removePrice(run));
      expect(buyRemove(run, 0)).toBe(true);
    }
    expect(prices).toEqual([40, 50, 60]);
    expect(run.deck.length).toBe(n - 3);
    expect(run.gold).toBe(1000 - 150);
    // a later shop keeps the raised price
    run.screen = { kind: 'shop', node: 1, stock: [] };
    expect(removePrice(run)).toBe(70);
    // never below one card
    run.deck = ['000'];
    expect(buyRemove(run, 0)).toBe(false);
  });

  it('the shop always offers the 3 other houses\' runes for 90 gold', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const run = newRun(seed);
      sortInto(run, ['griffindale', 'ravencrest', 'huffleball', 'slytherwyn'][seed % 4]);
      const shop = run.map.find((n) => n.kind === 'shop');
      if (!shop) continue;
      shop.row = 0;
      enter(run, shop.id);
      if (run.screen.kind !== 'shop') throw new Error('no shop');
      const own = houseRune(run.house)!.id;
      const hr = run.screen.stock.filter((i) => i.kind === 'rune' && isBorrowed(run, i.id));
      expect(hr).toHaveLength(3);
      expect(new Set(hr.map((i) => i.id)).size).toBe(3);
      expect(hr.every((i) => i.price === 90 && i.id !== own)).toBe(true);
      run.gold = 90;
      const at = run.screen.stock.indexOf(hr[0]);
      expect(buy(run, at)).toBe(true);
      expect(run.runes[hr[0].id]).toBe(1);
      expect(run.gold).toBe(0);
    }
  });

  it('every shop sells 1 Starless Shard and 1 Hourglass Sand for 30 gold and 1 Moonsilver for 45', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const run = newRun(seed);
      const shop = run.map.find((n) => n.kind === 'shop')!;
      shop.row = 0;
      enter(run, shop.id);
      if (run.screen.kind !== 'shop') throw new Error('no shop');
      const prices = (id: string): number[] => run.screen.kind === 'shop' ? run.screen.stock.filter((i) => i.id === id).map((i) => i.price) : [];
      expect(prices('starless_shard')).toEqual([30]);
      expect(prices('hourglass_sand')).toEqual([30]);
      expect(prices('moonsilver')).toEqual([45]);
    }
  });

  it('an event that promises Moonsilver gives Moonsilver', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const run = newRun(seed);
      run.screen = { kind: 'event', node: 0, event: 'fairy_ring' };
      chooseEvent(run, 0);
      expect(run.mats.moonsilver).toBe(1);
      expect(run.mats.hourglass_sand ?? 0).toBe(0);
      expect(run.mats.starless_shard ?? 0).toBe(0);
    }
  });

  it('Woolly Scarf raises max HP', () => {
    const run = newRun(10);
    takeRelic(run, 'woolly_scarf');
    expect(run.maxHp).toBe(14);
  });
});

describe('cards', () => {
  it('a run starts with the origin cards, no basics (Basic Attack, Zap, Ward stay for Duel)', () => {
    const run = newRun(3, undefined, 'muggle', 'muggle_1');
    expect(run.deck).toEqual(originStartCards('muggle', 'muggle_1'));
    expect(run.deck.some((id) => ['000', '001', '002'].includes(id))).toBe(false);
    expect(cardDef('000').cost).toBe(0);
    expect(cardDef('002').name).toBe('Ward');
  });

  it('Peek Beyond now also gains 1 mana', () => {
    const c = new Combat('grumpy_muffin', { seed: 1, deck: ['201', '002', '002', '002'] });
    c.start();
    const before = c.mana;
    c.play(c.hand.find((h) => h.def.id === '201')!.uid);
    // Foresight waits for the player's pick before the rest of the card
    expect(c.peek).not.toBeNull();
    c.foresightPick([]);
    expect(c.mana).toBe(before + 1);
  });

  it('Foresight shows the top cards and discards the ones you pick, then draws', () => {
    const c = new Combat('grumpy_muffin', { seed: 3, deck: ['201', '000', '001', '002', '002', '002', '000', '001', '002', '000'] });
    c.start();
    // Peek Beyond into hand
    if (!c.hand.some((h) => h.def.id === '201')) c.hand.push(c.draw.splice(c.draw.findIndex((d) => d.def.id === '201'), 1)[0]);
    const pile = c.draw.length;
    const top = c.topCards(2).map((x) => x.uid);
    const hand = c.hand.length;
    c.play(c.hand.find((h) => h.def.id === '201')!.uid);
    expect(c.peek).toEqual(top);
    expect(c.canPlay(c.hand[0])).toBe(false);
    c.foresightPick([top[0]]);
    expect(c.peek).toBeNull();
    expect(c.discard.map((x) => x.uid)).toContain(top[0]);
    // drew the card that was second from the top
    expect(c.hand.map((x) => x.uid)).toContain(top[1]);
    expect(c.hand.length).toBe(hand);
    expect(c.draw.length).toBe(pile - 2);
  });

  it('a turn-start Foresight shows the pile after the turn draw', () => {
    const c = new Combat('grumpy_muffin', { seed: 5, deck: ['212', ...Array(12).fill('002')] });
    c.start();
    if (!c.hand.some((h) => h.def.id === '212')) c.hand.push(c.draw.splice(c.draw.findIndex((d) => d.def.id === '212'), 1)[0]);
    c.mana = 5;
    c.play(c.hand.find((h) => h.def.id === '212')!.uid);
    c.endTurn();
    expect(c.peek).toHaveLength(2);
    for (const uid of c.peek!) expect(c.draw.some((d) => d.uid === uid)).toBe(true);
    expect(c.endTurn()).toEqual([]);
    c.foresightPick(c.peek!);
    expect(c.peek).toBeNull();
  });
});

describe('events', () => {
  it('every Act 1 event shows at least one working choice', () => {
    for (const e of actEvents()) expect(visibleChoices(e).some((c) => c.ready)).toBe(true);
  });

  it('events give materials instead of cards', () => {
    const run = newRun(4);
    run.screen = { kind: 'event', node: 0, event: 'moving_staircase' };
    const pick = chooseEvent(run, 0);
    expect(pick).toBeUndefined();
    expect(run.hp).toBe(9);
    expect(Object.values(run.mats).reduce((a, b) => a + b, 0)).toBe(3);
    if (run.screen.kind === 'event') expect(run.screen.gained?.length).toBe(3);
  });
});

describe('sorting quiz', () => {
  it('a new run starts with the quiz, and the answer adds the house starter', () => {
    const run = newRun(12);
    expect(run.screen.kind).toBe('quiz');
    if (run.screen.kind === 'quiz') expect(run.screen.order.length).toBe(4);
    const n = run.deck.length;
    sortInto(run, 'huffleball');
    expect(run.house).toBe('huffleball');
    expect(run.deck.length).toBe(n + 1);
    expect(run.deck).toContain('301');
    expect(run.runes.loyalty).toBe(1);
    sortInto(run, 'slytherwyn');
    expect(run.house).toBe('huffleball');
  });
});

describe('house mechanics', () => {
  it('Fury adds +1.5 damage per stack, rounded up', () => {
    const c = new Combat('jelly_wobbler', { seed: 1 });
    c.start();
    const hits = (fury: number) => {
      c.player.status = { fury };
      return [1, 2, 3].map((b) => c.attackValue(c.player, c.enemy, b));
    };
    expect(hits(1)).toEqual([3, 4, 5]); // +1.5
    expect(hits(2)).toEqual([4, 5, 6]); // +3
    expect(hits(3)).toEqual([6, 7, 8]); // +4.5
    expect(hits(4)).toEqual([7, 8, 9]); // +6
    // Power and Weak count before rounding: 3 + 1 Power - 1 Weak + 1.5 = 4.5 -> 5
    c.player.status = { fury: 1, power: 1, weak: 1 };
    expect(c.attackValue(c.player, c.enemy, 3)).toBe(5);
  });

  it('Fury from a Fury card boosts the next attacks this turn', () => {
    const c = new Combat('jelly_wobbler', { seed: 1, deck: ['101', '001', '001'] });
    c.start();
    c.mana = 5;
    c.play(c.hand.find((h) => h.def.id === '101')!.uid);
    expect(c.enemy.hp).toBe(9 - 3);
    c.play(c.hand.find((h) => h.def.id === '001')!.uid);
    expect(c.enemy.hp).toBe(6 - 4); // 2 + 1.5 Fury = 3.5, rounded up
    c.endTurn();
    expect(c.st(c.player, 'fury')).toBe(0);
  });

  it('Ritual cards cost HP', () => {
    const c = new Combat('jelly_wobbler', { seed: 1, deck: ['401', '002', '002'] });
    c.start();
    c.play(c.hand.find((h) => h.def.id === '401')!.uid);
    expect(c.player.hp).toBe(9);
    expect(c.enemy.hp).toBe(9 - 3);
  });

  it('mana goes up by 1 each turn', () => {
    const c = new Combat('grumpy_muffin', { seed: 1, deck: ['002', '002', '002', '002', '002'] });
    c.start();
    expect(c.mana).toBe(2);
    c.endTurn();
    expect(c.mana).toBe(3);
  });
});

describe('relics in combat', () => {
  it('Chipped Teacup gives 4 Block at the start of a fight', () => {
    const c = new Combat('grumpy_muffin', { seed: 1, relics: ['chipped_teacup'] });
    c.start();
    expect(c.player.block).toBe(4);
  });

  it('Bobby shuffles a Dust Bunny into the draw pile', () => {
    const c = new Combat('bobby', { seed: 1, deck: ['002', '002', '002', '002', '002', '002', '002', '002'] });
    c.start();
    c.endTurn();
    c.endTurn();
    c.endTurn();
    expect([...c.draw, ...c.hand, ...c.discard].some((x) => x.def.id === '038')).toBe(true);
  });
});

describe('run start', () => {
  it('a new run starts with at most a rune or two, whatever the origin and title', async () => {
    const { ORIGINS } = await import('../src/game/data');
    const { TITLE_BY_ID } = await import('../src/game/titles');
    for (const o of [undefined, ...Object.keys(ORIGINS)])
      for (const t of [undefined, ...Object.keys(TITLE_BY_ID)]) {
        const run = newRun(11, undefined, o, undefined, t);
        const held = Object.values(run.runes).reduce((a, b) => a + b, 0);
        expect(held, `origin ${o} title ${t}`).toBeLessThanOrEqual(2);
      }
    // 9 origins x 28 titles = 252 new runs: over vitest's 5s default on CI since #187 added titles
  }, 30000);
});
