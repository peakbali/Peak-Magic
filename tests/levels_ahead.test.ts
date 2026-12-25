import { describe, expect, it } from 'vitest';
import { GRAND_SPELLS, levelsAhead } from '../src/game/data';

const tags = (id: string): string[] => levelsAhead(id).map(([d]) => d.slice(d.indexOf('@') + 1));

describe('levels a card can still reach', () => {
  it('lists every level ahead, both paths, and none already reached', () => {
    expect(tags('sp_inferno')).toEqual(['2', '3a', '4a', '3b', '4b']);
    expect(tags('sp_inferno@2')).toEqual(['3a', '4a', '3b', '4b']);
  });
  it('stays on the path picked at Lv III', () => {
    expect(tags('sp_inferno@3a')).toEqual(['4a']);
    expect(tags('sp_inferno@3b')).toEqual(['4b']);
    expect(tags('sp_inferno@4b')).toEqual([]);
  });
  it('keeps the growth of a growing card', () => {
    expect(tags('gs_living_spell@3a^2')).toEqual(['4a^2']);
  });
  it('keeps the lead rune of a crafted copy', () => {
    expect(tags('sp_steam_burst~water')[0]).toBe('2~water');
    expect(tags('sp_steam_burst@3b~water')).toEqual(['4b~water']);
  });
  it('is empty for cards without levels', () => {
    const once = GRAND_SPELLS.find((s) => s.keywords.includes('once_per_run'))!;
    expect(levelsAhead(once.id)).toEqual([]);
    expect(levelsAhead('no_such_card')).toEqual([]);
  });
});
