import { beforeEach, describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { CARD_BY_ID, KEYWORDS, ORIGINS, ORIGIN_CARDS, ORIGIN_ORDER, isSupported, originCards, originStartCards } from '../src/game/data';
import { resetMeta } from '../src/game/meta';
import { fightOver, newDailyRun, newRun } from '../src/game/run';
import { stepsFor, SPELL_STEPS } from '../src/game/evolve';

beforeEach(() => resetMeta());

describe('origin cards', () => {
  it('3 per origin, 24 in all, unique ids, only known ops and keywords', () => {
    expect(ORIGIN_CARDS).toHaveLength(24);
    expect(new Set(ORIGIN_CARDS.map((c) => c.id)).size).toBe(24);
    for (const o of ORIGIN_ORDER) expect(originCards(o), o).toHaveLength(3);
    for (const c of ORIGIN_CARDS) {
      expect(CARD_BY_ID[c.id]).toBe(c);
      expect(isSupported(c), c.id).toBe(true);
      for (const k of c.keywords) expect(KEYWORDS[k], `${c.id} ${k}`).toBeTruthy();
      expect(c.cost).toBeGreaterThanOrEqual(0);
      expect(c.cost).toBeLessThanOrEqual(2);
      expect(stepsFor(c, [])).toEqual(SPELL_STEPS);
    }
  });

  it('every origin card plays in a fight and does something', () => {
    for (const c of ORIGIN_CARDS) {
      const deck = [c.id, '002', '002', '002', '002', '002'];
      const fight = new Combat('grumpy_muffin', { seed: 3, deck });
      fight.start();
      fight.mana = 5;
      const card = fight.hand.find((h) => h.def.id === c.id) ?? fight.draw.find((h) => h.def.id === c.id);
      expect(card, c.id).toBeTruthy();
      if (!fight.hand.includes(card!)) {
        fight.draw.splice(fight.draw.indexOf(card!), 1);
        fight.hand.push(card!);
      }
      const before = JSON.stringify([fight.enemy.hp, fight.enemy.status, fight.player.block, fight.player.armor, fight.player.status, fight.hand.length]);
      fight.play(card!.uid);
      const after = JSON.stringify([fight.enemy.hp, fight.enemy.status, fight.player.block, fight.player.armor, fight.player.status, fight.hand.length]);
      expect(after, c.id).not.toBe(before);
    }
  });

  it('Tidal Slam hits for your Block; Grave Toll doubles when Brave', () => {
    const f = new Combat('runaway_roast', { seed: 1, deck: ['or_tidal_slam', '002', '002', '002', '002'] });
    f.start();
    f.player.block = 5;
    const hp = f.enemy.hp + f.enemy.block + f.enemy.armor;
    const slam = [...f.hand, ...f.draw].find((h) => h.def.id === 'or_tidal_slam')!;
    if (!f.hand.includes(slam)) f.hand.push(f.draw.splice(f.draw.indexOf(slam), 1)[0]);
    f.mana = 3;
    f.play(slam.uid);
    expect(hp - (f.enemy.hp + f.enemy.block + f.enemy.armor)).toBeGreaterThanOrEqual(5);

    const bleed = (low: boolean): number => {
      const g = new Combat('runaway_roast', { seed: 1, deck: ['or_grave_toll', '002', '002', '002', '002'] });
      g.start();
      if (low) g.player.hp = 1;
      const t = [...g.hand, ...g.draw].find((h) => h.def.id === 'or_grave_toll')!;
      if (!g.hand.includes(t)) g.hand.push(g.draw.splice(g.draw.indexOf(t), 1)[0]);
      g.mana = 3;
      g.play(t.uid);
      return g.enemy.status.bleed ?? 0;
    };
    expect(bleed(true)).toBeGreaterThan(bleed(false));
  });

  it('a run starts with its origin cards: 1 of each plus 2 more of the portrait card', () => {
    for (const o of ORIGIN_ORDER) {
      const faces = ORIGINS[o].faces;
      const owns = new Set<string>();
      for (const face of faces) {
        const own = ORIGINS[o].portraits?.[face]?.card;
        expect(originCards(o).map((c) => c.id), face).toContain(own);
        owns.add(own!);
        const run = newRun(7, 'willow', o, face);
        const oc = run.deck.filter((id) => CARD_BY_ID[id]?.origin);
        expect(oc).toHaveLength(5);
        expect(oc.filter((id) => id === own)).toHaveLength(3);
        for (const c of originCards(o)) expect(oc).toContain(c.id);
      }
      // each portrait of an origin has a different card
      expect(owns.size).toBe(3);
    }
    expect(originStartCards('muggle', 'muggle_1')).toEqual(['or_pocket_torch', 'or_patch_job', 'or_lucky_penny', 'or_lucky_penny', 'or_lucky_penny']);
  });

  it('elites give no origin card; the Daily Challenge starts without them', () => {
    const run = newRun(7, 'willow', 'emberkin', 'emberkin_1');
    run.house = 'griffindale';
    const elite = run.map.findIndex((n) => n.kind === 'elite');
    const before = run.deck.length;
    run.screen = { kind: 'fight', node: elite };
    fightOver(run, true, run.hp);
    expect(run.screen.kind).toBe('reward');
    expect(run.deck.length).toBe(before);
    const daily = newDailyRun('2026-12-21');
    expect(daily.deck.some((id) => CARD_BY_ID[id]?.origin)).toBe(false);
  });
});
