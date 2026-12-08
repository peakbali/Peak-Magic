import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { ENEMIES } from '../src/game/data';
import { ACTS, generateMap, pathsThrough } from '../src/game/run';
import bestiary from '../data/bestiary.json';

// The 12 normal enemies added on 8 Dec 2026 (design draft "New normal enemies").
const NEW = [
  'chili_imp', 'gingerbread_brawler', 'sticky_toffee_pudding', 'salt_and_pepper',
  'brass_bookend_hound', 'homesick_letter', 'detention_clock', 'chalk_and_duster',
  'briar_weasel', 'witchcap_toadstool', 'spiderling_brood', 'fox_and_crow',
];

describe('new normal enemies', () => {
  it('are normals in a Year pool, with Bestiary lore', () => {
    for (const id of NEW) {
      const e = ENEMIES[id];
      expect(e, id).toBeTruthy();
      expect(e.tier).toBe('normal');
      const A = ACTS[e.act];
      expect([...A.easy, ...A.hard], id).toContain(id);
      expect((bestiary as Record<string, unknown>)[id], id).toBeTruthy();
    }
  });

  it('every pooled enemy exists and belongs to its Year', () => {
    for (const A of Object.values(ACTS)) for (const id of [...A.easy, ...A.hard]) expect(ENEMIES[id]?.act, id).toBe(A.act);
  });

  it('each one can be fought to the end', () => {
    for (const id of NEW) {
      const c = new Combat(id, { seed: 3, deck: ['001', '001', '002', '000', '101'], house: 'griffindale', playerHp: 40, playerMaxHp: 40 });
      c.start();
      for (let t = 0; t < 60 && !c.over; t++) {
        for (const h of [...c.hand]) if (!c.over && c.canPlay(h)) c.play(h.uid);
        if (!c.over) c.endTurn();
      }
      expect(c.over, id).toBe(true);
    }
  });

  it('Brass Bookend Hound starts behind 4 Armor', () => {
    const c = new Combat('brass_bookend_hound', { seed: 1, deck: ['001'] });
    c.start();
    expect(c.enemy.armor).toBe(4);
  });

  it('Salt & Pepper turn angry below half HP', () => {
    const c = new Combat('salt_and_pepper', { seed: 1, deck: Array(8).fill('001'), playerHp: 40, playerMaxHp: 40 });
    c.start();
    expect(c.pattern()[0].name).toBe('Salt Shake');
    for (let t = 0; t < 10 && c.enemy.hp >= 5; t++) {
      for (const h of [...c.hand]) if (c.enemy.hp >= 5 && c.canPlay(h)) c.play(h.uid);
      if (c.enemy.hp >= 5) c.endTurn();
    }
    expect(c.enemy.hp).toBeLessThan(5);
    expect(c.pattern().map((a) => a.name)).toEqual(['Sneeze Fit', 'Pepper Storm']);
  });

  it('Homesick costs 1 mana when drawn', () => {
    const c = new Combat('homesick_letter', { seed: 1, deck: ['039', '039', '039', '039', '039'] });
    c.start();
    // turn 1: 2 mana, then three Homesick drawn: never below 0
    expect(c.hand.length).toBe(3);
    expect(c.mana).toBe(0);
    const d = new Combat('homesick_letter', { seed: 1, deck: ['039', '001', '001', '001', '001'] });
    d.start();
    const drew = d.hand.filter((h) => h.def.id === '039').length;
    expect(d.mana).toBe(Math.max(0, 2 - drew));
  });
});

describe('enemy variety on the map', () => {
  it('no normal enemy repeats on any path', () => {
    let paths = 0;
    let repeats = 0;
    for (const act of [1, 2, 3]) {
      for (let seed = 1; seed <= 60; seed++) {
        const m = generateMap(seed, act);
        for (const p of pathsThrough(m)) {
          paths++;
          const foes = p.map((id) => m[id]).filter((n) => n.kind === 'fight').map((n) => n.enemy);
          if (new Set(foes).size !== foes.length) repeats++;
        }
      }
    }
    expect(paths).toBeGreaterThan(100);
    expect(repeats).toBe(0);
  });

  it('every new enemy shows up on some map', () => {
    const seen = new Set<string>();
    for (const act of [1, 2, 3]) for (let seed = 1; seed <= 40; seed++) for (const n of generateMap(seed, act)) if (n.enemy) seen.add(n.enemy);
    for (const id of NEW) expect(seen.has(id), id).toBe(true);
  });
});
