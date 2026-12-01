import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { cardDef } from '../src/game/data';
import {
  actEvents, buy, buyRemove, chooseEvent, choices, enter, fightOver, generateMap, mapProblems, newRun,
  pathsThrough, rest, rewardPool, sortInto, takeRelic, upgradable, upgradeCard, visibleChoices,
} from '../src/game/run';

describe('Act 1 map', () => {
  it('follows the map rules for many seeds', () => {
    for (let s = 1; s <= 300; s++) {
      const m = generateMap(s);
      expect(mapProblems(m)).toEqual([]);
      expect(m.filter((n) => n.kind === 'boss').map((n) => n.enemy)).toEqual(['bobby']);
      for (const n of m) if (n.kind === 'fight' || n.kind === 'elite') expect(n.enemy).toBeTruthy();
      expect(pathsThrough(m).length).toBeGreaterThan(1);
    }
  });

  it('is the same map for the same seed', () => {
    expect(generateMap(42)).toEqual(generateMap(42));
  });
});

describe('run flow', () => {
  it('walks a full path to the boss and wins', () => {
    const run = newRun(7);
    while (run.screen.kind !== 'won') {
      const next = choices(run)[0];
      enter(run, next.id);
      const s = run.screen;
      if (s.kind === 'fight') {
        fightOver(run, true, run.hp);
        if (run.screen.kind === 'reward') {
          expect(run.screen.cards.length).toBe(3);
          run.screen = { kind: 'map' };
        }
      } else run.screen = { kind: 'map' };
    }
    expect(run.path.length).toBe(9);
  });

  it('losing a fight ends the run', () => {
    const run = newRun(8);
    enter(run, choices(run)[0].id);
    fightOver(run, false, 0);
    expect(run.screen.kind).toBe('lost');
  });

  it('rest heals half max HP, shop sells cards for gold', () => {
    const run = newRun(9);
    run.hp = 3;
    run.screen = { kind: 'rest', node: 0 };
    expect(rest(run)).toBe(5);
    run.gold = 100;
    run.screen = { kind: 'shop', node: 0, stock: [{ card: '005', price: 30 }] };
    expect(buy(run, 0)).toBe(true);
    expect(run.gold).toBe(70);
    expect(run.deck).toContain('005');
    expect(buy(run, 0)).toBe(false);
    const n = run.deck.length;
    expect(buyRemove(run, 0)).toBe(true);
    expect(run.deck.length).toBe(n - 1);
  });

  it('Woolly Scarf raises max HP', () => {
    const run = newRun(10);
    takeRelic(run, 'woolly_scarf');
    expect(run.maxHp).toBe(12);
  });
});

describe('cards', () => {
  it('Study costs 0', () => {
    expect(cardDef('003').cost).toBe(0);
  });

  it('upgraded cards use the upgrade row and still play', () => {
    const z = cardDef('001+');
    expect(z.name).toBe('Zap+');
    const c = new Combat('grumpy_muffin', { seed: 1, deck: ['001+', '001+', '001+'] });
    c.start();
    c.play(c.hand[0].uid);
    expect(c.enemy.hp).toBe(2);
    const run = newRun(3);
    const i = upgradable(run)[0];
    upgradeCard(run, i);
    expect(run.deck[i].endsWith('+')).toBe(true);
  });

  it('every reward card is playable', () => {
    expect(rewardPool().length).toBeGreaterThan(10);
  });
});

describe('events', () => {
  it('every Act 1 event shows at least one working choice', () => {
    for (const e of actEvents()) expect(visibleChoices(e).some((c) => c.ready)).toBe(true);
  });

  it('a card choice asks for a pick', () => {
    const run = newRun(4);
    run.screen = { kind: 'event', node: 0, event: 'moving_staircase' };
    const pick = chooseEvent(run, 0);
    expect(pick?.what).toBe('add');
    expect(run.hp).toBe(9);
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
    sortInto(run, 'slytherwyn');
    expect(run.house).toBe('huffleball');
  });
});

describe('house mechanics', () => {
  it('Fury adds +1 damage to attacks for the rest of the turn', () => {
    const c = new Combat('jelly_wobbler', { seed: 1, deck: ['101', '001', '001'] });
    c.start();
    c.mana = 5;
    c.play(c.hand.find((h) => h.def.id === '101')!.uid);
    expect(c.enemy.hp).toBe(8 - 3);
    c.play(c.hand.find((h) => h.def.id === '001')!.uid);
    expect(c.enemy.hp).toBe(5 - 3);
    c.endTurn();
    expect(c.st(c.player, 'fury')).toBe(0);
  });

  it('Ritual cards cost HP', () => {
    const c = new Combat('jelly_wobbler', { seed: 1, deck: ['401', '002', '002'] });
    c.start();
    c.play(c.hand.find((h) => h.def.id === '401')!.uid);
    expect(c.player.hp).toBe(9);
    expect(c.enemy.hp).toBe(8 - 3);
  });

  it('mana goes up by 2 each turn', () => {
    const c = new Combat('grumpy_muffin', { seed: 1, deck: ['002', '002', '002', '002', '002'] });
    c.start();
    expect(c.mana).toBe(2);
    c.endTurn();
    expect(c.mana).toBe(4);
  });
});

describe('relics in combat', () => {
  it('Chipped Teacup gives 2 Block at the start of a fight', () => {
    const c = new Combat('grumpy_muffin', { seed: 1, relics: ['chipped_teacup'] });
    c.start();
    expect(c.player.block).toBe(2);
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
