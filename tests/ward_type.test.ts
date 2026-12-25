import { describe, expect, it } from 'vitest';
import { CARD_BY_ID, cardDef } from '../src/game/data';
import { gainsBlock } from '../src/game/evolve';
import { frameName } from '../src/ui/CardView';

const TAGS = ['', '@2', '@3a', '@3b', '@4a', '@4b'];

describe('cards that gain Block are Wards (Khen 2026-12-25)', () => {
  it('holds for every card at every level', () => {
    const wrong = Object.keys(CARD_BY_ID)
      .flatMap((id) => TAGS.map((t) => cardDef(id + t)))
      .filter((d) => gainsBlock(d) && d.type !== 'ward')
      .map((d) => `${d.name} (${d.type})`);
    expect(wrong).toEqual([]);
  });

  it('turns a card into a Ward at the level where it learns to gain Block', () => {
    expect(cardDef('gs_perfect_recall').type).not.toBe('ward');
    expect(cardDef('gs_perfect_recall@3a').type).toBe('ward');
    expect(frameName(cardDef('gs_perfect_recall@3a'))).toBe('frame_grand_ward_3');
  });

  it('leaves attacks that only use Block, and lasting powers, as they were', () => {
    expect(cardDef('or_tidal_slam').type).toBe('spell');
    expect(cardDef('011').type).toBe('growth');
  });
});
