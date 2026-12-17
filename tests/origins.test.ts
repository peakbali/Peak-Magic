import { beforeEach, describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { ORIGINS, ORIGIN_ORDER, RELIC_BY_ID } from '../src/game/data';
import { resetMeta } from '../src/game/meta';
import { deathSaveOf, fightOver, newRun, restHealAmount } from '../src/game/run';
import { addMaterials, canCraftRune, craftRune, runeCost } from '../src/game/craft';
import { CONFIG } from '../src/game/data';

beforeEach(() => resetMeta());

const attacks = ['000', '000', '000', '000', '000', '000'];

describe('the 8 origins', () => {
  it('every origin has 3 portraits with a name and backstory, and a starting relic', () => {
    expect(ORIGIN_ORDER).toHaveLength(8);
    for (const id of ORIGIN_ORDER) {
      const o = ORIGINS[id];
      expect(o.faces).toHaveLength(3);
      for (const f of o.faces) {
        expect(o.portraits?.[f]?.name).toBeTruthy();
        expect(o.portraits?.[f]?.story.length).toBeGreaterThan(20);
      }
      expect(RELIC_BY_ID[o.relic], o.relic).toBeTruthy();
      const run = newRun(5, 'willow', id, o.faces[1]);
      expect(run.relics).toContain(o.relic);
      expect(run.maxHp).toBe(CONFIG.start_hp + o.max_hp);
    }
  });

  it('Stormborn: 3 mana on turn 1 unless the starting Paralyze bites', () => {
    let three = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const c = new Combat('grumpy_muffin', { seed, deck: attacks, origin: 'stormborn' });
      expect(c.player.status.paralyze).toBe(1);
      c.start();
      expect([2, 3]).toContain(c.mana);
      if (c.mana === 3) three++;
      expect(c.player.status.paralyze ?? 0).toBe(0);
    }
    // 75% keep the bonus
    expect(three).toBeGreaterThan(20);
    expect(three).toBeLessThan(40);
  });

  it('Thunder Jar deals 3 the first time you play 3 cards in a turn', () => {
    const hpAfter = (relics: string[]): number => {
      const c = new Combat('runaway_roast', { seed: 4, deck: attacks, relics });
      c.start();
      for (let i = 0; i < 3; i++) c.play(c.hand[0].uid);
      return c.enemy.hp;
    };
    expect(hpAfter([]) - hpAfter(['thunder_jar'])).toBe(3);
  });

  it('Tideborn starts each fight with 2 Armor; Drowned Bell gives 1 Focus', () => {
    const c = new Combat('grumpy_muffin', { seed: 1, deck: attacks, origin: 'tideborn', relics: ['drowned_bell'] });
    c.start();
    expect(c.player.armor).toBe(2);
    expect(c.player.status.focus).toBe(1);
  });

  it('Emberkin: the first attack each fight applies 2 Burn; rest sites heal 30%', () => {
    const c = new Combat('sour_lemon_tart', { seed: 1, deck: attacks, origin: 'emberkin' });
    c.start();
    c.play(c.hand[0].uid);
    expect(c.enemy.status.burn).toBe(2);
    c.play(c.hand[0].uid);
    expect(c.enemy.status.burn).toBe(2);
    const run = newRun(5, 'willow', 'emberkin');
    expect(restHealAmount(run)).toBe(Math.ceil((run.maxHp * 30) / 100));
    expect(run.mats.ember_coal).toBe(2);
    expect(run.mats.dragon_pepper).toBe(1);
  });

  it('Gravewatch: once per run, 0 HP heals to 3 instead', () => {
    const run = newRun(5, 'willow', 'gravewatch');
    expect(run.maxHp).toBe(CONFIG.start_hp - 2);
    expect(deathSaveOf(run)).toBe(3);
    const c = new Combat('grumpy_muffin', { seed: 1, deck: attacks, playerHp: 1, playerMaxHp: 8, deathSave: deathSaveOf(run) });
    c.start();
    let turns = 0;
    while (!c.deathSaved && !c.over && turns++ < 10) c.endTurn();
    expect(c.deathSaved).toBe(true);
    expect(c.over).toBe(false);
    expect(c.player.hp).toBeGreaterThan(0);
    run.screen = { kind: 'fight', node: run.map.findIndex((n) => n.kind === 'fight') };
    fightOver(run, true, c.player.hp, {}, c.deathSaved);
    expect(run.deathSaveUsed).toBe(true);
    expect(deathSaveOf(run)).toBe(0);
  });

  it("Keeper's Lantern makes Ritual cards cost 1 less HP", () => {
    const c = new Combat('grumpy_muffin', { seed: 1, deck: ['405', '405', '405'], playerHp: 10, relics: ['keepers_lantern'] });
    c.start();
    expect(c.hpCostOf(c.hand[0])).toBe(1);
  });

  it('Runewright: no gold, a base rune, and base runes from 2 materials', () => {
    const run = newRun(5, 'willow', 'runewright');
    expect(run.gold).toBe(0);
    expect(Object.values(run.runes).reduce((a, b) => a + b, 0)).toBe(1);
    expect(runeCost(run)).toBe(2);
    expect(runeCost(newRun(5, 'willow', 'muggle'))).toBe(3);
    addMaterials(run, ['ember_coal', 'dragon_pepper']);
    expect(canCraftRune(run, 'fire')).toBe(true);
    expect(craftRune(run, 'fire')).toHaveLength(2);
  });

  it('Starfallen: 2 cards in the opening hand, Foresight 2, and Comet Shard draws 1 more on turn 2', () => {
    const c = new Combat('grumpy_muffin', { seed: 1, deck: attacks, origin: 'starfallen', relics: ['comet_shard'] });
    c.start();
    expect(c.hand.length).toBe(2);
    expect(c.peek?.length).toBe(2);
    c.foresightPick([]);
    c.endTurn();
    // 2 left in hand: the normal 1 card plus Comet Shard's 1
    expect(c.hand.length).toBe(4);
  });
});
