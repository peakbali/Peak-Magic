import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('window', globalThis);
const FILES = new Set(Object.keys(import.meta.glob('../public/music/*.mp3')).map((f) => f.replace(/^.*\//, '').replace(/\.mp3$/, '')));
const { ALL_TRACKS, BOSS_TRACKS, YEAR_TRACKS, duelTrack, yearTrack } = await import('../src/audio/audio');

describe('music', () => {
  it('every track has its file', () => {
    for (const t of ALL_TRACKS) expect(FILES.has(t), t).toBe(true);
  });

  it('a run keeps its tune per year, and seeds reach the whole pool', () => {
    for (const year of [1, 2, 3]) {
      expect(yearTrack(year, 1234)).toBe(yearTrack(year, 1234));
      const seen = new Set(Array.from({ length: 200 }, (_, i) => yearTrack(year, i * 7919)));
      expect([...seen].sort()).toEqual([...YEAR_TRACKS[year]].sort());
    }
    const boss = new Set(Array.from({ length: 100 }, (_, i) => yearTrack(4, i)));
    expect([...boss].sort()).toEqual([...BOSS_TRACKS].sort());
  });

  it('Corrupted, Draft and Duel tunes', () => {
    expect([1, 2, 3, 4].map((y) => yearTrack(y, 5, { corrupted: true }))).toEqual(['corrupted_year1', 'corrupted_year2', 'corrupted_year3', 'corrupted_boss']);
    expect(yearTrack(2, 5, { draft: true })).toBe('draft');
    expect(['duel_a', 'duel_b']).toContain(duelTrack());
  });
});
