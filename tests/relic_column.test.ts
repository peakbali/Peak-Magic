import { describe, expect, it } from 'vitest';
import { relicColumn } from '../src/ui/relicColumn';

// a tall phone: column from y 164 down to 475, icons 40 apart
const PHONE = [164, 475, 40] as const;

describe('battle relic column', () => {
  it('shows nothing with no relics', () => {
    expect(relicColumn(0, ...PHONE)).toEqual({ slots: 8, shown: 0, more: 0 });
  });
  it('shows every relic when they fit', () => {
    expect(relicColumn(3, ...PHONE)).toMatchObject({ shown: 3, more: 0 });
    expect(relicColumn(8, ...PHONE)).toMatchObject({ shown: 8, more: 0 });
  });
  it('turns the last slot into +N when they do not fit', () => {
    expect(relicColumn(9, ...PHONE)).toMatchObject({ shown: 7, more: 2 });
    expect(relicColumn(48, ...PHONE)).toMatchObject({ shown: 7, more: 41 });
  });
  it('keeps at least two slots on a short screen', () => {
    expect(relicColumn(5, 164, 150, 40)).toEqual({ slots: 2, shown: 1, more: 4 });
  });
});
