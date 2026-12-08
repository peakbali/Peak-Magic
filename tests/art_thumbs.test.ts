import { describe, expect, test } from 'vitest';

// Spell and starter-card paintings each need a small copy in src/art/thumbs
// (tools/art/make_art_thumbs.py): lists and the hand load those instead.
const names = (files: Record<string, unknown>): string[] => Object.keys(files).map((p) => p.split('/').pop()!.replace(/\.\w+$/, ''));
const SPELLS = names(import.meta.glob('../src/art/spells/*.{webp,png,jpg,jpeg}'));
const CARDS = names(import.meta.glob('../src/art/cards/*.{webp,png,jpg,jpeg}'));
const THUMBS = new Set(names(import.meta.glob('../src/art/thumbs/*.webp')));

describe('art thumbnails', () => {
  test('there are paintings to check', () => {
    expect(SPELLS.length).toBeGreaterThan(100);
    expect(CARDS.length).toBeGreaterThan(10);
  });
  test('every spell and card painting has a small copy (run python3 tools/art/make_art_thumbs.py)', () => {
    expect([...SPELLS, ...CARDS].filter((n) => !THUMBS.has(n))).toEqual([]);
  });
  test('no small copy without its painting', () => {
    const all = new Set([...SPELLS, ...CARDS]);
    expect([...THUMBS].filter((n) => !all.has(n))).toEqual([]);
  });
});
