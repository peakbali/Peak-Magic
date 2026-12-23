import { describe, expect, it } from 'vitest';
import { Combat, GROW_PER_FIGHT } from '../src/game/engine';
import { CARD_BY_ID, GRAND_SPELLS, cardDef, nextLevelId } from '../src/game/data';
import { craftTriple, onceBlocked } from '../src/game/craft';
import { battleDeck, copiesOf, fightOver, newRun, type RunState } from '../src/game/run';
import { stepsFor } from '../src/game/evolve';
import { collection } from '../src/game/rivalDecks';

type Opts = ConstructorParameters<typeof Combat>[1];

/** A fight against a harmless-looking foe with 200 HP, 10 mana and exactly these cards in hand. */
function hold(ids: string[], opts: Opts & { draw?: string[]; enemy?: string } = {}): Combat {
  const c = new Combat(opts.enemy ?? 'grumpy_muffin', { seed: 7, playerHp: 20, playerMaxHp: 20, ...opts, deck: [...ids, ...(opts.draw ?? [])] });
  c.start();
  c.draw.push(...c.hand.splice(0));
  for (let slot = 0; slot < ids.length; slot++) {
    const i = c.draw.findIndex((d) => d.slot === slot);
    c.hand.push(...c.draw.splice(i, 1));
  }
  c.mana = 10;
  c.enemy.hp = c.enemy.maxHp = 200;
  return c;
}
const play = (c: Combat, id: string) => {
  const card = c.hand.find((h) => h.def.id.split('@')[0] === id)!;
  expect(card, id).toBeTruthy();
  return c.play(card.uid);
};
const lost = (c: Combat, fn: () => void): number => {
  const hp = c.enemy.hp;
  fn();
  return hp - c.enemy.hp;
};

describe('new card words', () => {
  it('Ready: always in the first hand', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const c = new Combat('grumpy_muffin', { seed, deck: ['gs_sunrise_bell', ...Array(12).fill('002')] });
      c.start();
      expect(c.hand.some((h) => h.def.id === 'gs_sunrise_bell')).toBe(true);
      expect(c.hand).toHaveLength(3);
    }
  });

  it('Channel: only a card kept from last turn gets the bigger effect', () => {
    const c = hold(['gs_patient_stone']);
    play(c, 'gs_patient_stone');
    expect(c.player.armor).toBe(4);
    const k = hold(['gs_patient_stone']);
    k.endTurn();
    const before = k.player.armor;
    k.mana = 10;
    play(k, 'gs_patient_stone');
    expect(k.player.armor - before).toBe(7);
  });

  it('Together: needs the Hearth Spirit', () => {
    const alone = hold(['gs_brave_little_badger']);
    expect(lost(alone, () => play(alone, 'gs_brave_little_badger'))).toBe(4);
    const c = hold(['gs_brave_little_badger']);
    c.player.status.bond = 2;
    expect(lost(c, () => play(c, 'gs_brave_little_badger'))).toBe(7);
  });

  it('Unstable: a Detention Slip goes to the discard pile, and Scapegoat turns Jinxes into damage', () => {
    const c = hold(['gs_overreach', 'gs_scapegoat', '014', '014']);
    play(c, 'gs_overreach');
    expect(c.discard.filter((d) => d.def.id === '014')).toHaveLength(1);
    expect(lost(c, () => play(c, 'gs_scapegoat'))).toBe(6);
    expect(c.vanished.filter((d) => d.def.id === '014')).toHaveLength(2);
  });

  it('Dueling Stance: next turn, the first attack only', () => {
    const c = hold(['gs_duelists_oath', '001', '001']);
    play(c, 'gs_duelists_oath');
    expect(lost(c, () => play(c, '001'))).toBe(2);
    c.endTurn();
    c.mana = 10;
    expect(c.st(c.player, 'next_attack')).toBe(5);
    expect(lost(c, () => play(c, '001'))).toBe(7);
  });

  it("Frail lowers the Block an enemy's move gives, and the intent shows it", () => {
    const c = hold(['001']);
    const op = { op: 'block', amount: 5 };
    (c as unknown as { enemyDef: unknown }).enemyDef = { ...c.enemyDef, pattern: [{ name: 'Guard', ops: [op] }], passives: [], resist: undefined, prone: undefined };
    c.enemy.status.frail = 2;
    expect(c.intentParts()[0].value).toBe(3);
    c.endTurn();
    expect(c.enemy.block).toBe(3);
  });
});

describe('numbers that follow the foe', () => {
  it('Toxic Reckoning: 2 per Poison, 12 at most', () => {
    for (const [poison, dmg] of [[0, 0], [3, 6], [9, 12]]) {
      const c = hold(['gs_toxic_reckoning']);
      c.enemy.status.poison = poison;
      expect(lost(c, () => play(c, 'gs_toxic_reckoning'))).toBe(dmg);
    }
  });

  it('Brittle Bones, Frozen Moment and Last Word read the status before they act', () => {
    const b = hold(['gs_brittle_bones']);
    b.enemy.status.frail = 1;
    expect(lost(b, () => play(b, 'gs_brittle_bones'))).toBe(8);
    const f = hold(['gs_frozen_moment']);
    f.enemy.status.stun = 1;
    expect(lost(f, () => play(f, 'gs_frozen_moment'))).toBe(10);
    const l = hold(['gs_last_word']);
    play(l, 'gs_last_word');
    expect(l.st(l.enemy, 'stun')).toBe(0);
    expect(l.st(l.enemy, 'cursed')).toBeGreaterThan(0);
  });
});

describe('cards about the next spell', () => {
  it('Second Reading doubles the next spell, not itself', () => {
    const c = hold(['gs_second_reading', '001']);
    play(c, 'gs_second_reading');
    expect(c.st(c.player, 'echo_next')).toBe(1);
    expect(lost(c, () => play(c, '001'))).toBe(4);
  });

  it('Boomerang Charm returns the next spell, not itself', () => {
    const c = hold(['gs_boomerang_charm', '001']);
    play(c, 'gs_boomerang_charm');
    expect(c.hand.some((h) => h.def.id === 'gs_boomerang_charm')).toBe(false);
    play(c, '001');
    expect(c.hand.some((h) => h.def.id === '001')).toBe(true);
    play(c, '001');
    expect(c.hand.some((h) => h.def.id === '001')).toBe(false);
  });

  it('Spark Swarm fills the hand with Fireflies, never past the hand size', () => {
    const c = hold(['gs_spark_swarm', '002', '002', '002', '002']);
    play(c, 'gs_spark_swarm');
    expect(c.hand).toHaveLength(c.maxHand());
    expect(c.hand.filter((h) => h.def.id === 'fam_firefly')).toHaveLength(2);
  });
});

describe('special cards', () => {
  it('Perfect Recall waits for a pick from the draw pile', () => {
    const c = hold(['gs_perfect_recall'], { draw: ['001', '002', '000', '000'] });
    play(c, 'gs_perfect_recall');
    expect(c.choose?.uids).toHaveLength(4);
    expect(c.canPlay(c.hand[0] ?? c.draw[0])).toBe(false);
    const want = c.draw.find((d) => d.def.id === '002')!;
    c.recallPick([want.uid]);
    expect(c.choose).toBeNull();
    expect(c.hand.map((h) => h.uid)).toEqual([want.uid]);
    expect(c.discard.map((h) => h.def.id)).toEqual(['gs_perfect_recall']);
  });

  it('Midas Hex: damage equal to gold (max 20), takes all of it, once', () => {
    const c = hold(['gs_midas_hex', 'gs_midas_hex'], { gold: 90 });
    expect(lost(c, () => play(c, 'gs_midas_hex'))).toBe(20);
    expect(c.stats().goldDelta).toBe(-90);
    expect(c.stats().spent).toEqual(['gs_midas_hex']);
    c.gold = 50;
    expect(c.canPlay(c.hand[0])).toBe(false);
    const poor = hold(['gs_midas_hex'], { gold: 0 });
    expect(poor.canPlay(poor.hand[0])).toBe(false);
  });

  it('Midas Hex: the damage shown on the card is the damage it deals', () => {
    const cases: [Opts, Record<string, number>, Record<string, number>][] = [
      [{ gold: 14 }, {}, {}],
      [{ gold: 90 }, {}, {}],
      [{ gold: 14 }, { power: 2, fury: 1, next_attack: 3 }, { exposed: 1 }],
      [{ gold: 14, origin: 'muggle', relics: ['sun_medallion'] }, { weak: 2 }, {}],
      [{ gold: 14, familiar: 'hummingbird' }, { double_damage: 1 }, {}],
      [{ gold: 14 }, {}, { intangible: 1, ethereal: 1 }],
    ];
    for (const [opts, mine, foe] of cases) {
      const c = hold(['gs_midas_hex'], opts);
      Object.assign(c.player.status, mine);
      Object.assign(c.enemy.status, foe);
      const shown = c.goldDamage(c.hand[0].def);
      expect(lost(c, () => play(c, 'gs_midas_hex')), JSON.stringify([opts, mine, foe])).toBe(shown);
    }
    const c = hold(['gs_midas_hex', 'gs_fools_gold'], { gold: 3 });
    expect(c.goldDamage(c.hand[0].def)).toBe(3);
    play(c, 'gs_fools_gold');
    expect(c.goldDamage(c.hand[0].def)).toBe(18);
    expect(c.goldDamage(cardDef('gs_fools_gold'))).toBeNull();
  });

  it("Fool's Gold pays once per fight, even with Paradox and a second copy", () => {
    const c = hold(['gs_fools_gold', 'gs_fools_gold']);
    play(c, 'gs_fools_gold');
    play(c, 'gs_fools_gold');
    expect(c.gold).toBe(15);
  });

  it('once per run cards ignore Echo and Paradox', () => {
    const c = hold(['gs_heartwood_rite', 'sp_paradox']);
    expect(CARD_BY_ID.sp_paradox.effects[0].op).toBe('replay');
    c.player.status.echo_next = 1;
    play(c, 'gs_heartwood_rite');
    expect(c.player.maxHp).toBe(24);
    play(c, 'sp_paradox');
    expect(c.player.maxHp).toBe(24);
    expect(c.stats().maxHpDelta).toBe(4);
  });

  it('Out of the Void brings back Vanished cards once per fight, never itself or used-up cards', () => {
    const c = hold(['gs_out_of_the_void', 'gs_out_of_the_void', 'gs_fools_gold', 'gs_heartwood_rite']);
    play(c, 'gs_fools_gold');
    play(c, 'gs_heartwood_rite');
    play(c, 'gs_out_of_the_void');
    expect(c.draw.map((d) => d.def.id)).toEqual(['gs_fools_gold']);
    play(c, 'gs_out_of_the_void');
    expect(c.vanished.map((d) => d.def.id).sort()).toEqual(['gs_heartwood_rite', 'gs_out_of_the_void', 'gs_out_of_the_void']);
  });

  it('Living Spell grows by 1 per cast, at most 3 a fight', () => {
    const c = hold(['gs_living_spell']);
    const seen: number[] = [];
    for (let i = 0; i < 6; i++) {
      seen.push(lost(c, () => play(c, 'gs_living_spell')));
      c.hand.push(c.discard.pop()!);
    }
    expect(seen).toEqual([2, 3, 4, 5, 5, 5]);
    expect(c.hand[0].def.text).toContain('Deal 5 damage');
    expect(c.stats().grown).toEqual({ 0: GROW_PER_FIGHT });
  });

  it('Flash of Genius evolves the hand for this fight, taking Power at Lv 3', () => {
    expect(nextLevelId('sp_inferno')).toBe('sp_inferno@2');
    expect(nextLevelId('sp_inferno@2')).toBe('sp_inferno@3a');
    expect(nextLevelId('sp_inferno@3b')).toBe('sp_inferno@4b');
    expect(nextLevelId('sp_inferno@4a')).toBeNull();
    expect(nextLevelId('014')).toBeNull();
    expect(nextLevelId('gs_living_spell@1^2')).toBe('gs_living_spell@2^2');
    const c = hold(['gs_flash_of_genius', '001', 'sp_inferno@2', '014', 'gs_midas_hex']);
    play(c, 'gs_flash_of_genius');
    expect(c.hand.map((h) => h.def.id)).toEqual(['001@2', 'sp_inferno@3a', '014', 'gs_midas_hex']);
  });

  it('a card keeps its leading rune (Rune Trail) when it grows or evolves in a fight', () => {
    const c = hold(['gs_living_spell~void', 'gs_flash_of_genius']);
    play(c, 'gs_living_spell');
    c.hand.push(c.discard.pop()!);
    play(c, 'gs_flash_of_genius');
    expect(c.hand[0].def.id).toBe('gs_living_spell@2^1');
    expect(c.hand[0].def.runes?.[0]).toBe('void');
  });

  it('Call Familiar: one extra action until the familiar acts by itself again', () => {
    const c = hold(['gs_call_familiar', 'gs_call_familiar'], { familiar: 'thunder_hare' });
    play(c, 'gs_call_familiar');
    expect(c.st(c.enemy, 'stun')).toBe(1);
    delete c.enemy.status.stun;
    play(c, 'gs_call_familiar');
    expect(c.st(c.enemy, 'stun')).toBe(0);
    expect(c.player.block).toBe(8);
    const every = hold(['gs_call_familiar'], { familiar: 'pebble_golem' });
    const b = every.player.block;
    play(every, 'gs_call_familiar');
    expect(every.player.block - b).toBe(5);
  });

  it('Call Familiar works with every familiar', () => {
    for (const f of ['dust_bunny', 'hummingbird', 'shadow_cat', 'grove_fawn', 'phoenix_chick', 'firefly_swarm', 'moon_tortoise', 'crumb_mouse', 'blood_bat']) {
      const c = hold(['gs_call_familiar'], { familiar: f });
      expect(() => play(c, 'gs_call_familiar'), f).not.toThrow();
    }
    // Ink Owlet: the Foresight asks at once, then the card finishes
    const o = hold(['gs_call_familiar'], { familiar: 'ink_owlet', draw: ['001', '002', '000'] });
    if (o.peek) o.foresightPick([]);
    o.mana = 10;
    play(o, 'gs_call_familiar');
    expect(o.peek).toHaveLength(2);
    o.foresightPick([]);
    expect(o.player.block).toBe(4);
  });

  it('Metamorphosis moves the familiar up a form at once; at the top form it cannot be cast', () => {
    const c = hold(['gs_metamorphosis'], { familiar: 'mana_wisp' });
    play(c, 'gs_metamorphosis');
    expect(c.familiar?.stage).toBe(1);
    expect(c.stats().familiar).toEqual({ id: 'mana_wisp', stage: 1 });
    const top = hold(['gs_metamorphosis'], { familiar: 'mana_wisp', familiarStage: 2 });
    expect(top.canPlay(top.hand[0])).toBe(false);
    const none = hold(['gs_metamorphosis']);
    expect(none.canPlay(none.hand[0])).toBe(false);
  });

  it('Loyal Guardian: takes one hit, then the familiar drops a form or leaves', () => {
    for (const [stage, left] of [[1, { id: 'pebble_golem', stage: 0 }], [0, null]] as const) {
      const c = hold(['gs_loyal_guardian'], { familiar: 'pebble_golem', familiarStage: stage });
      (c as unknown as { enemyDef: unknown }).enemyDef = { ...c.enemyDef, pattern: [{ name: 'Bite', ops: [{ op: 'attack', amount: 9 }] }], passives: [] };
      play(c, 'gs_loyal_guardian');
      const hp = c.player.hp;
      c.endTurn();
      expect(c.player.hp).toBe(hp);
      expect(c.stats().familiar).toEqual(left);
      c.endTurn();
      expect(c.player.hp).toBeLessThan(hp);
    }
    const none = hold(['gs_loyal_guardian']);
    expect(none.canPlay(none.hand[0])).toBe(false);
  });
});

describe('what the run keeps', () => {
  const inFight = (deck: string[]): RunState => {
    const run = newRun(5);
    run.deck = deck;
    run.gold = 50;
    run.familiar = 'pebble_golem';
    run.familiarStage = 1;
    run.screen = { kind: 'fight', node: run.map.find((n) => n.kind === 'fight')!.id } as RunState['screen'];
    return run;
  };
  const base = { hpTaken: 0, maxBond: 0, grands: 0 };

  it('gold, max HP, the familiar, growth and used-up cards are saved after a win', () => {
    const run = inFight(['001', 'gs_midas_hex', 'gs_living_spell', 'gs_midas_hex']);
    const max = run.maxHp;
    copiesOf(run)[2].evo = { stage: 2 };
    fightOver(run, true, 5, { 2: 3 }, false, { ...base, goldDelta: -50, maxHpDelta: 4, familiar: null, spent: ['gs_midas_hex'], grown: { 2: 3 } });
    expect(run.deck).toEqual(['001', 'gs_living_spell']);
    expect(battleDeck(run)).toEqual(['001', 'gs_living_spell@2^3']);
    expect(cardDef('gs_living_spell@2^3').text).toContain('Deal 6 damage');
    expect(copiesOf(run)[1].uses).toBe(3);
    expect(run.maxHp).toBe(max + 4);
    expect(run.familiar).toBeUndefined();
    expect(run.gold).toBe((run.screen as { gold: number }).gold);
  });

  it('a used "once per run" spell cannot be crafted again, and the runes are not taken', () => {
    const run = newRun(6);
    run.runes = { ambition: 2, earth: 2, light: 2 };
    const g = GRAND_SPELLS.find((x) => x.id === 'gs_midas_hex')!;
    expect(craftTriple(run, g.runes!)).toBeTruthy();
    expect(onceBlocked(run, g)).toBe('owned');
    run.deck = [];
    run.spent = [g.id];
    expect(onceBlocked(run, g)).toBe('used');
    expect(craftTriple(run, g.runes!)).toBeNull();
    expect(run.runes).toEqual({ ambition: 1, earth: 1, light: 1 });
  });
});

describe('levels and the Duel', () => {
  it('every new level reads and changes properly', () => {
    for (const g of GRAND_SPELLS.slice(60)) {
      if (!stepsFor(g, [])) {
        expect(g.keywords, g.id).toContain('once_per_run');
        continue;
      }
      let prev = g;
      for (const tag of ['2', '3a', '4a']) {
        const d = cardDef(`${g.id}@${tag}`);
        expect(d.text, d.id).not.toMatch(/\(\+\d/);
        expect(d.text, d.id).not.toBe(prev.text);
        expect(JSON.stringify(d.effects), d.id).not.toBe(JSON.stringify(prev.effects));
        prev = d;
      }
      const b = cardDef(`${g.id}@4b`);
      expect(b.text.match(/Rebound/g)?.length ?? 0, b.id).toBeLessThanOrEqual(1);
    }
  });

  it('a Duel never offers cards about gold, familiars or max HP', () => {
    const all = collection();
    for (const id of ['gs_midas_hex', 'gs_fools_gold', 'gs_heartwood_rite', 'gs_call_familiar', 'gs_metamorphosis', 'gs_loyal_guardian']) expect(all).not.toContain(id);
    expect(all).toContain('gs_living_spell');
  });

  it('a master can play every Duel Grand Spell', () => {
    for (const id of collection().filter((x) => x.startsWith('gs_'))) {
      const c = new Combat('rival_ravencrest', { seed: 3, deck: ['002', '002', '002', '002'], playerHp: 20, playerMaxHp: 20, duel: { house: 'ravencrest', name: 'Test', deck: [id, id, id, id, id] } });
      c.start();
      expect(() => { for (let i = 0; i < 6 && !c.over; i++) c.endTurn(); }, id).not.toThrow();
    }
  });
});
