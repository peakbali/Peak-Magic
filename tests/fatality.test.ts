import { describe, expect, it } from 'vitest';
import { ENEMIES } from '../src/game/data';
import { enemyLooks } from '../src/ui/storyArt';

const INK = Object.keys(import.meta.glob('../public/art/ink/ink_*.webp', { query: '?url' }));

describe('ink fatality', () => {
  it('every elite and boss painting has its ink picture (tools/art/make_ink_fatality.py <painting>)', () => {
    const foes = Object.entries(ENEMIES).filter(([, d]) => ['elite', 'boss'].includes(d.tier));
    expect(foes.length).toBeGreaterThanOrEqual(10);
    const missing = foes.flatMap(([id]) => enemyLooks(id).map((l) => l.art)).filter((art) => !INK.includes(`../public/art/ink/ink_${art}.webp`));
    expect(missing).toEqual([]);
  });
});
