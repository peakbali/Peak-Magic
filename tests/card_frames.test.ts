import { describe, expect, test } from 'vitest';
import { cardDef, GRAND_SPELLS, SPELLS } from '../src/game/data';
import { frameName, nameColor } from '../src/ui/CardView';

const FRAMES = new Set(Object.keys(import.meta.glob('../src/art/frames/*.webp')).map((p) => p.split('/').pop()!.replace('.webp', '')));

describe('card frames', () => {
  test('basic cards wear the basic frame until they evolve', () => {
    expect(['000', '001', '002', '001@2', '002@4b'].map((id) => frameName(cardDef(id)))).toEqual(['frame_basic', 'frame_basic', 'frame_basic', 'frame_spell_2', 'frame_ward_4']);
  });
  test('Power and Flow names have their own colour from level 3', () => {
    const [plain, two, a3, a4, b3, b4] = ['', '@2', '@3a', '@4a', '@3b', '@4b'].map((t) => nameColor(cardDef('sp_inferno' + t)));
    expect(two).toBe(plain);
    expect(a3).toBe(a4);
    expect(b3).toBe(b4);
    expect(new Set([plain, a3, b3]).size).toBe(3);
  });
  test('a Jinx has its own frame', () => {
    expect(frameName(cardDef('014'))).toBe('frame_jinx');
  });
  test('every spell has a painted frame for its type and level', () => {
    const used = new Set<string>();
    for (const { id } of [...SPELLS, ...GRAND_SPELLS]) for (const tag of ['', '@2', '@3a', '@3b', '@4a', '@4b']) used.add(frameName(cardDef(id + tag)));
    expect([...used].filter((n) => !FRAMES.has(n))).toEqual([]);
    expect(used.size).toBe(24);
  });
});
