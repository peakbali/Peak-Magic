// Khen 2026-12-22: every card, spell and Grand Spell is unique. Two cards may
// not do the same kinds of things and differ only in their numbers.
import { describe, expect, it } from 'vitest';
import { Combat } from '../src/game/engine';
import { CARD_BY_ID, CONFIG, GRAND_SPELLS, HOUSE_CARDS, ORIGIN_CARDS, SPELLS, cardDef } from '../src/game/data';
import type { CardDef, Op } from '../src/game/types';

const BASICS = ['000', '001', '002'];
const ALL: CardDef[] = [...[...BASICS, ...Object.values(CONFIG.house_starters)].map((id) => CARD_BY_ID[id]), ...HOUSE_CARDS, ...ORIGIN_CARDS, ...SPELLS, ...GRAND_SPELLS];

/** An effect without its plain numbers: "2 damage" is "3 damage", but "damage equal to your Block" is its own thing. */
function kind(o: Op): string {
  const scale = (v: unknown): string => (typeof v === 'string' ? v.replace(/\d+/g, '#') : '');
  const when = (v?: string): string => (v ?? '').replace(/\d+/g, '#');
  return [o.op, o.status, o.pierce, (o.statuses ?? []).join('+'), scale(o.amount), scale(o.times), when(o.only), when(o.if)].join('|');
}
const signature = (d: CardDef): string => `${[...new Set(d.effects.map(kind))].sort().join(' ')} :: ${[...d.keywords].sort().join(' ')}`;

const PAD = ['002', '002', '002', '002'];
function fight(id: string, deck: string[] = PAD, enemy = 'moonhowl_wolf'): Combat {
  const c = new Combat(enemy, { seed: 3, deck: [id, ...deck], playerHp: 30, playerMaxHp: 30 });
  c.start();
  c.mana = 20;
  const all = [...c.hand, ...c.draw];
  const i = c.draw.findIndex((x) => x.def.id === id);
  if (i >= 0) c.hand.push(...c.draw.splice(i, 1));
  expect(all.length).toBe(deck.length + 1);
  return c;
}
function play(c: Combat, id: string): void {
  c.play(c.hand.find((x) => x.def.id === id)!.uid);
  if (c.peek) c.foresightPick([]);
  if (c.choose) c.recallPick(c.choose.uids);
}

describe('every card is unique', () => {
  it('no two cards share the same effects', () => {
    const seen = new Map<string, string>();
    const twins: string[] = [];
    for (const d of ALL) {
      const s = signature(d);
      if (seen.has(s)) twins.push(`${seen.get(s)} = ${d.name}`);
      else seen.set(s, d.name);
    }
    expect(twins).toEqual([]);
  });

  it('no two cards share a name or a text', () => {
    expect(new Set(ALL.map((d) => d.name)).size).toBe(ALL.length);
    expect(new Set(ALL.map((d) => d.text)).size).toBe(ALL.length);
  });
});

describe('the new rules behind them', () => {
  it('Thunderstorm hits once per card played this turn', () => {
    const c = fight('gs_thunderstorm');
    const hp = c.enemy.hp;
    play(c, '002');
    play(c, '002');
    play(c, 'gs_thunderstorm');
    expect(hp - c.enemy.hp).toBe(6);
  });

  it('Event Horizon eats the rest of the hand', () => {
    const c = fight('gs_event_horizon');
    const n = c.hand.length - 1;
    const hp = c.enemy.hp;
    c.enemy.block = 50;
    play(c, 'gs_event_horizon');
    expect(n).toBeGreaterThan(0);
    expect(hp - c.enemy.hp).toBe(8 + 2 * n);
    expect(c.hand.length).toBe(0);
    expect(c.vanished.length).toBe(n + 1);
  });

  it('Unbreakable Bond stops Bond from going down', () => {
    const c = fight('gs_unbreakable_bond');
    play(c, 'gs_unbreakable_bond');
    c.endTurn();
    expect(c.st(c.player, 'bond')).toBe(4);
  });

  it('Twilight heals as the first card and bleeds after that', () => {
    const a = fight('sp_twilight');
    a.player.hp = 10;
    play(a, 'sp_twilight');
    expect([a.player.hp, a.st(a.enemy, 'bleed')]).toEqual([12, 0]);
    const b = fight('sp_twilight', PAD, 'jelly_wobbler');
    b.player.hp = 10;
    play(b, '002');
    play(b, 'sp_twilight');
    expect(b.player.hp).toBe(10);
    expect(b.st(b.enemy, 'bleed')).toBeGreaterThan(0);
  });

  it('Regrowth doubles Mend and Dewfall turns it into Block', () => {
    const c = fight('sp_regrowth', ['sp_dewfall', '002', '002']);
    c.player.status.mend = 2;
    play(c, 'sp_regrowth');
    expect(c.st(c.player, 'mend')).toBe(6);
    if (!c.hand.some((x) => x.def.id === 'sp_dewfall')) c.hand.push(...c.draw.splice(c.draw.findIndex((x) => x.def.id === 'sp_dewfall'), 1));
    play(c, 'sp_dewfall');
    expect(c.st(c.player, 'mend')).toBe(8);
    expect(c.player.block).toBe(8);
  });

  it('Zap hits a paralyzed enemy harder, Bonfire follows its Burn', () => {
    const c = fight('001', PAD, 'jelly_wobbler');
    c.enemy.status.paralyze = 1;
    let hp = c.enemy.hp;
    play(c, '001');
    expect(hp - c.enemy.hp).toBe(4);
    const b = fight('or_bonfire', PAD, 'moonhowl_wolf');
    b.enemy.armor = 0;
    b.enemy.block = 0;
    hp = b.enemy.hp;
    play(b, 'or_bonfire');
    expect(hp - b.enemy.hp).toBe(Math.min(8, b.st(b.enemy, 'burn')));
  });

  it('Omniscience draws 2, then you pick 2', () => {
    const c = fight('gs_omniscience', Array(12).fill('002'));
    const n = c.hand.length;
    play(c, 'gs_omniscience');
    expect(c.hand.length).toBe(n - 1 + 4);
  });

  it('every level of every card has a clean text', () => {
    for (const d of [...SPELLS, ...GRAND_SPELLS, ...ORIGIN_CARDS].filter((x) => !x.keywords.includes('once_per_run'))) {
      for (const tag of ['2', '3a', '3b', '4a', '4b']) expect(cardDef(`${d.id}@${tag}`).text, `${d.id}@${tag}`).not.toMatch(/undefined|NaN/);
    }
  });
});
