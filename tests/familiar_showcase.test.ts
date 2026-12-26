import { beforeEach, describe, expect, it } from 'vitest';
import { familiarForm, migrateMeta, noteFamiliar, resetMeta, setFamiliarForm, setShowcase, showcase, updateMeta } from '../src/game/meta';

beforeEach(() => resetMeta());

const pick = (id: string, n = 1): void => {
  for (let i = 0; i < n; i++) noteFamiliar(id);
};

describe('title screen familiar showcase', () => {
  it('defaults to the 3 most picked at Base until one is chosen', () => {
    pick('griffin_chick', 3);
    pick('mist_toad', 2);
    pick('dust_bunny', 1);
    pick('lion_cub', 1);
    expect(showcase().map((s) => s.id)).toEqual(['griffin_chick', 'mist_toad', 'dust_bunny']);
    expect(showcase().every((s) => s.stage === 0)).toBe(true);
  });

  it('the first choice starts from the top 3; a 4th replaces the oldest', () => {
    pick('griffin_chick', 3);
    pick('mist_toad', 2);
    pick('dust_bunny', 1);
    pick('lion_cub', 1);
    setShowcase('lion_cub', 0);
    expect(showcase().map((s) => s.id)).toEqual(['mist_toad', 'dust_bunny', 'lion_cub']);
  });

  it('can take one off, and move one to another stage only if unlocked', () => {
    pick('griffin_chick', 2);
    pick('mist_toad');
    setShowcase('mist_toad', null);
    expect(showcase().map((s) => s.id)).toEqual(['griffin_chick']);
    setShowcase('griffin_chick', 2);
    expect(showcase()[0].stage).toBe(0); // only Base unlocked
    updateMeta((m) => ({ ...m, familiarEvo: { griffin_chick: 2 } }));
    setShowcase('griffin_chick', 1);
    expect(showcase()).toEqual([{ id: 'griffin_chick', stage: 1 }]);
    // stays in its slot when its stage changes
    setShowcase('mist_toad', 0);
    setShowcase('griffin_chick', 2);
    expect(showcase().map((s) => s.id)).toEqual(['griffin_chick', 'mist_toad']);
  });

  it('saves keep the choice; bad entries are dropped', () => {
    expect(migrateMeta({ coin: 0 } as never).showcase).toBe(null);
    const m = migrateMeta({ coin: 0, showcase: [{ id: 'a', stage: 9 }, { id: 'a', stage: 0 }, { x: 1 }, { id: 'b' }] } as never);
    expect(m.showcase).toEqual([{ id: 'a', stage: 2 }, { id: 'b', stage: 0 }]);
  });

  it('the form picked in the Bestiary is kept, on and off the title screen', () => {
    pick('griffin_chick', 2);
    pick('mist_toad');
    updateMeta((m) => ({ ...m, familiarEvo: { griffin_chick: 1 } }));
    expect(familiarForm('griffin_chick')).toBe(1); // highest unlocked until one is picked
    setFamiliarForm('griffin_chick', 0);
    expect(familiarForm('griffin_chick')).toBe(0);
    expect(showcase()[0]).toEqual({ id: 'griffin_chick', stage: 0 });
    setShowcase('griffin_chick', null);
    expect(familiarForm('griffin_chick')).toBe(0);
    setFamiliarForm('griffin_chick', 2); // not unlocked: stops at the highest that is
    expect(familiarForm('griffin_chick')).toBe(1);
    expect(showcase().map((s) => s.id)).toEqual(['mist_toad']); // picking a form does not add it
    setShowcase('griffin_chick', 0);
    setFamiliarForm('griffin_chick', 1);
    expect(showcase()).toContainEqual({ id: 'griffin_chick', stage: 1 });
  });

  it('an older save shows the form its Showcase slot already had', () => {
    const m = migrateMeta({ coin: 0, familiarEvo: { lion_cub: 1 }, showcase: [{ id: 'lion_cub', stage: 0 }] } as never);
    expect(familiarForm('lion_cub', m)).toBe(0);
    expect(migrateMeta({ ...m, familiarForm: { lion_cub: 1, x: 'bad' } } as never).familiarForm).toEqual({ lion_cub: 1 });
  });
});
