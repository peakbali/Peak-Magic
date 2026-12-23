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
