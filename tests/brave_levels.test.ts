// Every Brave number grows when its card levels up (Khen 2026-12-23).
import { describe, expect, it } from 'vitest';
import { GRAND_SPELLS, HOUSE_CARDS, ORIGIN_CARDS, SPELLS, cardDef } from '../src/game/data';
import { Combat } from '../src/game/engine';
import type { CardDef } from '../src/game/types';

const BRAVE = [...HOUSE_CARDS, ...SPELLS, ...GRAND_SPELLS, ...ORIGIN_CARDS].filter((c) => /Brave:/.test(c.text));
const at = (c: CardDef, tag: string): CardDef => cardDef(tag ? `${c.id}@${tag}` : c.id);
const sentence = (d: CardDef): number[] => (d.text.match(/Brave: [^.]*/)![0].match(/\d+/g) ?? []).map(Number);
/** The Brave numbers in the effects, in card order. */
const numbers = (d: CardDef): number[] =>
  d.effects.flatMap((o) => (o.if === 'brave' ? [o.alt!] : o.only === 'brave' && o.status !== 'double_damage' ? [Number(o.amount)] : []));

describe('Brave grows with the card', () => {
  it('finds the Brave cards', () => expect(BRAVE.length).toBeGreaterThanOrEqual(10));

  for (const c of BRAVE)
    it(c.name, () => {
      for (const tag of ['', '2', '3a', '3b', '4a', '4b']) {
        const d = at(c, tag);
        expect(sentence(d), `${d.id} text`).toEqual(numbers(d));
        for (const o of d.effects) if (o.if === 'brave') expect(o.alt!).toBeGreaterThan(Number(o.amount));
      }
      // no number to grow: Embers Rising doubles its own damage, which grows
      if (!numbers(c).length) return;
      const min = (tag: string): number => Math.min(...numbers(at(c, tag)));
      expect(min('2')).toBeGreaterThan(min(''));
      expect(min('3a')).toBeGreaterThan(min('2'));
      const total = (tag: string): number => {
        const d = at(c, tag);
        return d.effects.reduce((n, o) => n + (o.if === 'brave' ? o.alt! : Number(o.amount) || 0), 0);
      };
      expect(total('4a')).toBeGreaterThan(total('3a'));
      expect(min('3b')).toBe(min('2'));
      expect(min('4b')).toBe(min('2'));
    });

  // "If the enemy is Bleeding, deal 6 instead", "Overflow 3: gain 2 mana instead" and the like
  for (const c of [...HOUSE_CARDS, ...SPELLS, ...GRAND_SPELLS, ...ORIGIN_CARDS].filter((x) => x.effects.some((o) => o.if)))
    it(`${c.name}: meeting the condition is always better, and the text says so`, () => {
      const main = c.effects.findIndex((o) => o.if);
      const gap = c.effects[main].alt! - Number(c.effects[main].amount);
      for (const tag of ['', '2', '3a', '3b', '4a', '4b']) {
        const d = at(c, tag);
        const conds = d.effects.filter((o) => o.if);
        expect(conds.length, d.id).toBe(1);
        const o = conds[0];
        expect(o.alt! - Number(o.amount), d.id).toBeGreaterThanOrEqual(Math.min(gap, 1));
        const says = d.text.match(/(\d+)(?: \w+)? instead/);
        if (says) expect(Number(says[1]), d.id).toBe(o.alt);
        else expect(d.text, d.id).toContain(`${o.alt! - Number(o.amount)} more`);
      }
    });

  it('Lantern Light gives more Block in battle while Brave', () => {
    const block = (tag: string, hp: number): number => {
      const c = new Combat('jelly_wobbler', { seed: 7, deck: Array(6).fill(`or_lantern_light${tag}`) });
      c.start();
      c.player.hp = hp;
      const was = c.player.block;
      c.mana = 9;
      c.play(c.hand[0].uid);
      return c.player.block - was;
    };
    expect([block('@3a', 10), block('@3a', 5)]).toEqual([6, 9]);
    expect([block('@4a', 10), block('@4a', 5)]).toEqual([9, 12]);
  });
});
