import { beforeEach, describe, expect, it } from 'vitest';
import { familiarKnown, meta, migrateMeta, noteFamiliar, resetMeta, timesPicked, topFamiliars } from '../src/game/meta';
import { FAMILIARS } from '../src/game/data';
import { showMoves } from '../src/ui/familiarArt';

beforeEach(() => resetMeta());

describe('familiar pick counts (Bestiary, title screen top 3)', () => {
  it('counts every pick, also of a familiar taken before', () => {
    expect(timesPicked('griffin_chick')).toBe(0);
    noteFamiliar('griffin_chick');
    noteFamiliar('griffin_chick');
    noteFamiliar('mist_toad');
    expect(timesPicked('griffin_chick')).toBe(2);
    expect(timesPicked('mist_toad')).toBe(1);
    expect(meta().familiars).toEqual(['griffin_chick', 'mist_toad']);
  });

  it('old saves: familiars already taken start at 1, others at 0', () => {
    const m = migrateMeta({ coin: 0, familiars: ['dust_bunny'] } as never);
    expect(m.picked).toEqual({ dust_bunny: 1 });
    expect(migrateMeta({ coin: 0 } as never).picked).toEqual({});
    expect(migrateMeta({ coin: 0, picked: { lion_cub: 4, x: 'bad', y: 0 } } as never).picked).toEqual({ lion_cub: 4 });
  });

  it('a familiar is known (Bestiary shows it, gold dot) only once picked', () => {
    expect(familiarKnown('griffin_chick')).toBe(false);
    noteFamiliar('griffin_chick');
    expect(familiarKnown('griffin_chick')).toBe(true);
    expect(familiarKnown('mist_toad')).toBe(false);
  });

  it('top 3 is most picked first and leaves out unpicked familiars', () => {
    expect(topFamiliars()).toEqual([]);
    for (const [id, n] of [['a', 1], ['b', 5], ['c', 3], ['d', 2]] as const) for (let i = 0; i < n; i++) noteFamiliar(id);
    expect(topFamiliars()).toEqual(['b', 'c', 'd']);
  });

  it('gives each of the 36 familiars its own title-screen idle', () => {
    const seen = new Set<string>();
    for (const f of FAMILIARS) {
      const key = JSON.stringify(showMoves(f.id));
      expect(seen.has(key), f.id).toBe(false);
      seen.add(key);
    }
    expect(seen.size).toBe(36);
  });
});
