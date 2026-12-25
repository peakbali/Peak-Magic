import { describe, expect, it } from 'vitest';
import { RELIC_BY_ID } from '../src/game/data';
import { POTION_BY_ID } from '../src/game/potions';
import { uncollected, type RunState } from '../src/game/run';

const relic = Object.keys(RELIC_BY_ID)[0];
const potion = Object.keys(POTION_BY_ID)[0];
const reward = (o: object): RunState['screen'] => ({ kind: 'reward', node: 0, gold: 10, mats: [], ...o }) as RunState['screen'];

describe('uncollected rewards', () => {
  it('lists the relic and potion still on the spoils screen', () => {
    expect(uncollected(reward({ relic, potion })).map((r) => r.id)).toEqual([relic, potion]);
    expect(uncollected(reward({ relic, potion, relicTaken: true })).map((r) => r.kind)).toEqual(['potion']);
  });
  it('is empty once all is taken, or when only gold and materials dropped', () => {
    expect(uncollected(reward({ relic, potion, relicTaken: true, potionTaken: true }))).toEqual([]);
    expect(uncollected(reward({}))).toEqual([]);
    expect(uncollected({ kind: 'map' } as RunState['screen'])).toEqual([]);
  });
  it('checks the end-of-Year potion too', () => {
    const s = { kind: 'actEnd', gold: 1, mats: [], relics: [], potion } as unknown as RunState['screen'];
    expect(uncollected(s)).toEqual([{ kind: 'potion', id: potion }]);
  });
});
