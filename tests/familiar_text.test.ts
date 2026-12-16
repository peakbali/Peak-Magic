import { describe, expect, it } from 'vitest';
import { FAMILIARS, familiarAt } from '../src/game/data';
import { familiarShort, familiarStageLine } from '../src/game/familiarText';

describe('short familiar text (Khen 2026-12-16)', () => {
  it('drops brackets and the cadence the page already shows', () => {
    expect(familiarStageLine(familiarAt('hex_newt', 1)!.text, 3, 3)).toBe('Apply 2 Cursed');
    expect(familiarStageLine(familiarAt('teacup_dragon', 2)!.text, 1, 1)).toBe('Apply 3 Burn');
    expect(familiarShort(familiarAt('prickle_hedgehog', 0)!.text)).toBe('Gain 1 Armor each turn.');
    expect(familiarShort(familiarAt('moon_tortoise', 1)!.text)).toMatch(/last turn, max 3\.$/);
  });
  it('keeps the cadence when a stage acts on a different one', () => {
    const d = familiarAt('thunder_hare', 1)!;
    expect(familiarStageLine(d.text, d.every, 4)).toBe('Every 3rd turn: Stun the enemy');
  });
  it('no stage line keeps a bracket', () => {
    for (const f of FAMILIARS)
      for (const st of [0, 1, 2] as const) {
        const d = familiarAt(f.id, st)!;
        const line = familiarStageLine(d.text, d.every, f.every);
        expect(line).not.toMatch(/[()]/);
        expect(line.length).toBeGreaterThan(3);
      }
  });
});
