import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { EVENTS } from '../src/game/data';
import { POTIONS, POTION_BY_ID, rollPotion, scaledEffects } from '../src/game/potions';
import { rng } from '../src/game/engine';
import {
  addPotion, beltFull, buy, chooseEvent, enter, fightOver, newRun, potionSlots, potionsOf, removePotion, takeOfferedPotion, visibleChoices,
  type RunState,
} from '../src/game/run';

/** A fight with a hand of Wards only, so nothing random gets in the way. */
function fight(enemy = 'jelly_wobbler', opts: ConstructorParameters<typeof Combat>[1] = {}): Combat {
  const c = new Combat(enemy, { seed: 7, deck: ['002', '002', '002', '002', '002', '002', '002', '002'], ...opts });
  c.start();
  return c;
}

describe('potions: data', () => {
  it('has the 13 starter potions with snake_case ids from their names', () => {
    expect(POTIONS.length).toBe(13);
    for (const p of POTIONS) {
      expect(p.id).toBe(p.name.toLowerCase().replace(/'/g, '').replace(/ /g, '_'));
      expect(['drink', 'throw']).toContain(p.kind);
      expect(p.effects.length).toBeGreaterThan(0);
    }
    expect(POTION_BY_ID.phoenix_tonic.rarity).toBe('rare');
  });

  it('rolls mostly common potions and only known ids', () => {
    const r = rng(3);
    const n: Record<string, number> = {};
    for (let i = 0; i < 2000; i++) {
      const id = rollPotion(r);
      expect(POTION_BY_ID[id]).toBeTruthy();
      const k = POTION_BY_ID[id].rarity;
      n[k] = (n[k] ?? 0) + 1;
    }
    expect(n.common).toBeGreaterThan(n.uncommon);
    expect(n.uncommon).toBeGreaterThan(n.rare);
  });
});

describe('potions: effects in battle', () => {
  it('cost no mana and are not a card play', () => {
    const c = fight();
    const mana = c.mana;
    c.player.hp = 3;
    c.usePotion('healing_draught');
    expect(c.mana).toBe(mana);
    expect(c.playedThisTurn).toBe(0);
    expect(c.hand.length).toBe(3);
  });

  it('Healing Draught heals 5, Greater Healing 10, never above max HP', () => {
    const c = fight();
    c.player.hp = 2;
    c.usePotion('healing_draught');
    expect(c.player.hp).toBe(7);
    c.usePotion('greater_healing');
    expect(c.player.hp).toBe(c.player.maxHp);
    c.player.hp = 1;
    c.player.maxHp = 20;
    c.usePotion('greater_healing');
    expect(c.player.hp).toBe(11);
  });

  it('Antidote removes Poison', () => {
    const c = fight();
    c.player.status.poison = 4;
    c.player.status.burn = 2;
    c.usePotion('antidote');
    expect(c.st(c.player, 'poison')).toBe(0);
    expect(c.st(c.player, 'burn')).toBe(2);
  });

  it('Soothing Salve removes Burn and Bleed', () => {
    const c = fight();
    Object.assign(c.player.status, { burn: 3, bleed: 2, poison: 1 });
    c.usePotion('soothing_salve');
    expect(c.player.status).toEqual({ poison: 1 });
  });

  it('Clear Mind removes Weak, Frail, Exposed, Web, Paralyze and Stun', () => {
    const c = fight();
    Object.assign(c.player.status, { weak: 1, frail: 2, exposed: 1, web: 1, paralyze: 2, stun: 1, poison: 2, power: 1 });
    c.usePotion('clear_mind');
    expect(c.player.status).toEqual({ poison: 2, power: 1 });
  });

  it('Fire Flask deals 6 and applies 2 Burn', () => {
    const c = fight('jelly_wobbler');
    const hp = c.enemy.hp;
    c.usePotion('fire_flask');
    expect(c.enemy.hp).toBe(hp - 6);
    expect(c.st(c.enemy, 'burn')).toBe(2);
  });

  it('Acid Vial deals 8, through Block then Armor like any hit', () => {
    const c = fight('jelly_wobbler');
    c.enemy.hp = c.enemy.maxHp = 40;
    c.enemy.block = 3;
    c.enemy.armor = 2;
    c.usePotion('acid_vial');
    expect(c.enemy.block).toBe(0);
    expect(c.enemy.armor).toBe(0);
    expect(c.enemy.hp).toBe(40 - 3);
  });

  it('thrown potions are not attacks: Power does not add to them', () => {
    const c = fight('jelly_wobbler');
    c.enemy.hp = c.enemy.maxHp = 40;
    c.player.status.power = 3;
    c.usePotion('acid_vial');
    expect(c.enemy.hp).toBe(32);
  });

  it('Poison Vial applies 3 Poison', () => {
    const c = fight('gingerbread_brawler');
    c.usePotion('poison_vial');
    expect(c.st(c.enemy, 'poison')).toBe(3);
  });

  it('Swiftness gives 1 mana now', () => {
    const c = fight();
    const m = c.mana;
    c.usePotion('swiftness');
    expect(c.mana).toBe(m + 1);
  });

  it('Iron Skin gives 8 Block', () => {
    const c = fight();
    const b = c.player.block;
    c.usePotion('iron_skin');
    expect(c.player.block).toBe(b + 8);
  });

  it("Giant's Brew gives 2 Power for the fight", () => {
    const c = fight();
    c.usePotion('giants_brew');
    expect(c.st(c.player, 'power')).toBe(2);
    c.endTurn();
    expect(c.st(c.player, 'power')).toBe(2);
  });

  it('Clarity draws 2', () => {
    const c = fight();
    const n = c.hand.length;
    c.usePotion('clarity');
    expect(c.hand.length).toBe(n + 2);
  });

  it('Phoenix Tonic: the first fall to 0 HP comes back at half max HP, once', () => {
    const c = fight('jelly_wobbler');
    c.usePotion('phoenix_tonic');
    expect(c.st(c.player, 'phoenix')).toBe(5);
    c.player.hp = 1;
    c.player.block = 0;
    c.enemy.status.power = 50;
    const ev = c.endTurn();
    expect(ev.some((e) => e.t === 'revive')).toBe(true);
    expect(c.over).toBe(false);
    expect(c.player.hp).toBeGreaterThan(0);
    expect(c.st(c.player, 'phoenix')).toBe(0);
    // the second fall is the real one
    c.player.hp = 1;
    c.player.block = 0;
    c.endTurn();
    expect(c.over).toBe(true);
    expect(c.won).toBe(false);
  });

  it('Toad Charm gives 4 Block whenever you use a potion', () => {
    const c = fight('jelly_wobbler', { relics: ['toad_charm'] });
    const b = c.player.block;
    c.usePotion('clarity');
    expect(c.player.block).toBe(b + 4);
  });

  it('Birch Wand makes potions 50% stronger (rounded up)', () => {
    const c = fight('jelly_wobbler', { relics: ['birch'] });
    c.enemy.hp = c.enemy.maxHp = 40;
    c.usePotion('fire_flask');
    expect(c.enemy.hp).toBe(40 - 9);
    expect(c.st(c.enemy, 'burn')).toBe(3);
    const m = c.mana;
    c.usePotion('swiftness');
    expect(c.mana).toBe(m + 2);
    expect(scaledEffects(POTION_BY_ID.phoenix_tonic, 50)[0].amount).toBe(75);
  });

  it('a throw can win the fight', () => {
    const c = fight('grumpy_muffin');
    c.enemy.hp = 4;
    const ev = c.usePotion('fire_flask');
    expect(c.over).toBe(true);
    expect(c.won).toBe(true);
    expect(ev.at(-1)).toMatchObject({ t: 'end', win: true });
    expect(c.usePotion('acid_vial')).toEqual([]);
  });
});

describe('potions: the belt in a run', () => {
  const run = (): RunState => newRun(12345);

  it('holds 3, and a full belt needs a swap', () => {
    const r = run();
    expect(potionSlots(r)).toBe(3);
    expect(addPotion(r, 'clarity')).toBe(true);
    expect(addPotion(r, 'antidote')).toBe(true);
    expect(addPotion(r, 'iron_skin')).toBe(true);
    expect(beltFull(r)).toBe(true);
    expect(addPotion(r, 'fire_flask')).toBe(false);
    expect(addPotion(r, 'fire_flask', 1)).toBe(true);
    expect(potionsOf(r)).toEqual(['clarity', 'fire_flask', 'iron_skin']);
    expect(removePotion(r, 0)).toBe('clarity');
    expect(potionsOf(r)).toEqual(['fire_flask', 'iron_skin']);
    expect(addPotion(r, 'no_such_potion')).toBe(false);
  });

  it('Birch Wand starts the run with a common potion', () => {
    expect(potionsOf(newRun(5))).toEqual([]);
    const b = potionsOf(newRun(5, 'birch'));
    expect(b.length).toBe(1);
    expect(POTION_BY_ID[b[0]].rarity).toBe('common');
  });

  it('elites sometimes drop a potion, normal fights never', () => {
    let elite = 0;
    let normal = 0;
    for (let s = 1; s <= 60; s++) {
      for (const kind of ['elite', 'fight'] as const) {
        const r = newRun(s);
        const n = r.map.find((x) => x.kind === kind)!;
        r.path = [n.id];
        r.screen = { kind: 'fight', node: n.id };
        fightOver(r, true, r.hp);
        const sc = r.screen as RunState['screen'];
        if (sc.kind === 'reward' && sc.potion) {
          if (kind === 'elite') elite++;
          else normal++;
        }
      }
    }
    expect(normal).toBe(0);
    expect(elite).toBeGreaterThan(10);
    expect(elite).toBeLessThan(50);
  });

  it('takes an offered reward potion, or asks for a swap when full', () => {
    const r = run();
    r.screen = { kind: 'reward', node: 0, gold: 0, mats: [], potion: 'acid_vial' };
    for (const id of ['clarity', 'antidote', 'iron_skin']) addPotion(r, id);
    expect(takeOfferedPotion(r)).toBe(false);
    expect(takeOfferedPotion(r, 2)).toBe(true);
    expect(potionsOf(r)).toEqual(['clarity', 'antidote', 'acid_vial']);
    expect(takeOfferedPotion(r, 0)).toBe(false);
  });

  it('the shop sells 2 potions for cheap gold', () => {
    for (let s = 1; s <= 40; s++) {
      const r = newRun(s);
      const shop = r.map.find((n) => n.kind === 'shop');
      if (!shop) continue;
      r.path = [];
      r.map[shop.id].row = 0; // walk straight in
      enter(r, shop.id);
      if (r.screen.kind !== 'shop') throw new Error('no shop');
      const potions = r.screen.stock.filter((i) => i.kind === 'potion');
      expect(potions.length).toBe(2);
      for (const p of potions) expect(p.price).toBeLessThanOrEqual(50);
      r.gold = 500;
      const i = r.screen.stock.indexOf(potions[0]);
      expect(buy(r, i)).toBe(true);
      expect(potionsOf(r)).toEqual([potions[0].id]);
      // full belt: no sale without a swap, and no gold taken
      r.potions = ['clarity', 'antidote', 'iron_skin'];
      const j = r.screen.stock.indexOf(potions[1]);
      const gold = r.gold;
      expect(buy(r, j)).toBe(false);
      expect(r.gold).toBe(gold);
      expect(buy(r, j, 0)).toBe(true);
      expect(potionsOf(r)[0]).toBe(potions[1].id);
      return;
    }
    throw new Error('no seed with a shop');
  });

  it('event choices that give a potion now work', () => {
    const ev = EVENTS.find((e) => e.choices.some((c) => c.ops.some((o) => o.op === 'potion')))!;
    const idx = ev.choices.findIndex((c) => c.ops.some((o) => o.op === 'potion'));
    expect(visibleChoices(ev).find((c) => c.index === idx)?.ready).toBe(true);
    const r = run();
    r.screen = { kind: 'event', node: 0, event: ev.id };
    chooseEvent(r, idx);
    if (r.screen.kind !== 'event') throw new Error('left the event');
    expect(r.screen.potion).toBeTruthy();
    expect(r.screen.potionTaken).toBe(true);
    expect(potionsOf(r)).toEqual([r.screen.potion]);
  });
});
