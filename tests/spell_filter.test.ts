import { describe, expect, it } from 'vitest';
import { GRAND_SPELLS, SPELLS, cardDef } from '../src/game/data';
import { emptyFilter, filterSpells, matchSpell, spellStatuses, STATUS_FILTERS } from '../src/game/spellFilter';

const ids = SPELLS.map((s) => s.id);
const all = new Set(ids);

describe('library spell filter', () => {
  it('reads statuses from effects, Block and Armor included', () => {
    expect([...spellStatuses(cardDef('sp_inferno'))]).toEqual(['burn']);
    expect(spellStatuses(cardDef('sp_tidal_wall')).has('block')).toBe(true);
    expect(spellStatuses(cardDef('sp_bedrock')).has('armor')).toBe(true);
  });

  it('every status filter matches at least one spell or Grand Spell', () => {
    for (const st of STATUS_FILTERS) {
      const f = { ...emptyFilter(), statuses: [st] };
      expect([...SPELLS, ...GRAND_SPELLS].some((d) => matchSpell(d, f)), st).toBe(true);
    }
  });

  it('runes: shows spells with every picked rune', () => {
    const out = filterSpells(ids, all, { ...emptyFilter(), runes: ['fire', 'water'] }, 'found', cardDef);
    expect(out.length).toBeGreaterThan(0);
    for (const id of out) expect(cardDef(id).runes).toEqual(expect.arrayContaining(['fire', 'water']));
    const fire = filterSpells(ids, all, { ...emptyFilter(), runes: ['fire'] }, 'found', cardDef);
    expect(fire.length).toBeGreaterThan(out.length);
  });

  it('house: any picked house', () => {
    const out = filterSpells(ids, all, { ...emptyFilter(), houses: ['griffindale', 'neutral'] }, 'found', cardDef);
    expect(out.length).toBeGreaterThan(0);
    for (const id of out) expect(['griffindale', 'neutral']).toContain(cardDef(id).house);
  });

  it('with no filter, unknown spells stay at the end as before; with a filter they are left out', () => {
    const found = new Set(ids.slice(5, 10));
    const plain = filterSpells(ids, found, emptyFilter(), 'name', cardDef);
    expect(plain.length).toBe(ids.length);
    expect(new Set(plain.slice(0, 5))).toEqual(found);
    const names = plain.slice(0, 5).map((id) => cardDef(id).name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    const filtered = filterSpells(ids, found, { ...emptyFilter(), statuses: STATUS_FILTERS }, 'found', cardDef);
    for (const id of filtered) expect(found.has(id)).toBe(true);
  });

  it('sorts by cost and by house', () => {
    const byCost = filterSpells(ids, all, emptyFilter(), 'cost', cardDef).map((id) => cardDef(id).cost);
    expect(byCost).toEqual([...byCost].sort((a, b) => a - b));
    const order = ['griffindale', 'ravencrest', 'huffleball', 'slytherwyn', 'neutral'];
    const byHouse = filterSpells(ids, all, emptyFilter(), 'house', cardDef).map((id) => order.indexOf(cardDef(id).house));
    expect(byHouse).toEqual([...byHouse].sort((a, b) => a - b));
  });

  it('sorts by Mastery level, highest first', () => {
    const lv = (id: string): number => (id.length * 7) % 11;
    const out = filterSpells(ids, all, emptyFilter(), 'mastery', cardDef, lv).map(lv);
    expect(out).toEqual([...out].sort((a, b) => b - a));
  });

  it('breaks Mastery level ties by XP, highest first', () => {
    const xp = (id: string): number => id.length;
    const out = filterSpells(ids, all, emptyFilter(), 'mastery', cardDef, () => 3, xp).map(xp);
    expect(out).toEqual([...out].sort((a, b) => b - a));
  });
});
