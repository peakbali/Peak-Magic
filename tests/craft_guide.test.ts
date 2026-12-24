import { beforeEach, describe, expect, it } from 'vitest';
import { BASE_RUNES, addMaterials, craftRune, craftSpell, materialsOf, resetSpellbook } from '../src/game/craft';
import { canMakeFirstSpell, craftGuideText, needsCraftGuide, nextCraftStep, type CraftGuideStep } from '../src/game/craftGuide';
import { migrateMeta } from '../src/game/meta';
import { enter, finishGather, newRun, sortInto, type RunState } from '../src/game/run';

const mats = (rune: string, n = 3): string[] => Array.from({ length: n }, () => materialsOf(rune)[0].id);
const sorted = (seed = 5): RunState => {
  const r = newRun(seed);
  sortInto(r, 'griffindale');
  return r;
};

describe('first craft guide', () => {
  beforeEach(() => resetSpellbook());

  it('waits until a first spell can be made', () => {
    const r = sorted();
    expect(canMakeFirstSpell(r)).toBe(false);
    addMaterials(r, mats('fire', 2));
    expect(canMakeFirstSpell(r)).toBe(false);
    addMaterials(r, mats('fire', 1));
    const before = JSON.stringify(r);
    expect(canMakeFirstSpell(r)).toBe(true);
    expect(JSON.stringify(r)).toBe(before);
  });

  it('leads from materials to a spell in the deck', () => {
    const r = sorted();
    addMaterials(r, mats('fire'));
    const seen: CraftGuideStep[] = [];
    const slots: string[] = [];
    let made = false;
    for (let i = 0; i < 10 && seen.at(-1) !== 'finish'; i++) {
      const s = nextCraftStep(r, slots, made)!;
      seen.push(s.step);
      if (s.step === 'rune') craftRune(r, s.rune!);
      if (s.step === 'first') slots.push('fire');
      if (s.step === 'second') slots.push('courage');
      if (s.step === 'combine') made = !!craftSpell(r, slots[0], slots[1]);
    }
    expect(seen).toEqual(['rune', 'first', 'second', 'combine', 'finish']);
    expect(needsCraftGuide(r, migrateMeta({}))).toBe(false);
  });

  it('goes straight to mixing when two runes are held', () => {
    const r = sorted();
    r.runes[BASE_RUNES[0].id] = 1;
    expect(nextCraftStep(r, [], false)?.step).toBe('first');
  });

  it('can always start after gathering on the last opening step', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const r = sorted(seed);
      const last = r.map.find((n) => n.row === 2 && n.kind === 'gather');
      if (!last) continue;
      const mid = r.map.find((n) => n.next.includes(last.id))!;
      r.path = [r.map.find((n) => n.next.includes(mid.id))!.id, mid.id];
      enter(r, last.id);
      finishGather(r, 0);
      expect(canMakeFirstSpell(r)).toBe(true);
    }
  });

  it('is only for players who never crafted, in a normal run', () => {
    const r = sorted();
    const m = migrateMeta({});
    expect(needsCraftGuide(r, m)).toBe(true);
    expect(needsCraftGuide(r, migrateMeta({ craftGuideDone: true }))).toBe(false);
    expect(needsCraftGuide({ ...r, daily: '2026-12-24' }, m)).toBe(false);
    expect(needsCraftGuide({ ...r, corrupted: true }, m)).toBe(false);
    r.runes.fire = 1;
    craftSpell(r, 'fire', 'courage');
    expect(needsCraftGuide(r, m)).toBe(false);
  });

  it('keeps its words short', () => {
    for (const s of ['open', 'rune', 'first', 'second', 'combine', 'finish'] as CraftGuideStep[])
      expect(craftGuideText(s, { rune: 'fire' }).length).toBeLessThanOrEqual(60);
  });
});
