import { describe, expect, it } from 'vitest';
import names from '../data/story_art.json';
import { enemyFaces, storyBg, storyEnemy } from '../src/ui/storyArt';

const FILES = Object.keys(import.meta.glob(['../public/art/enemies/*.webp', '../public/art/backgrounds/*.webp'])).map((p) => p.split('/').pop()!.replace('.webp', ''));

describe('storyline art', () => {
  it('has a picture for every listed name, and lists every storyline picture', () => {
    expect(FILES.filter((f) => /_(exam|star|ghosts|crests)(_angry2?)?$/.test(f)).sort()).toEqual([...names].sort());
  });

  it('uses the storyline boss, with its own angry faces', () => {
    expect(storyEnemy('bobby', 'star')).toBe('bobby_star');
    expect(enemyFaces('cleverdore_ghosts')).toEqual(['cleverdore_ghosts_angry', 'cleverdore_ghosts_angry2']);
    expect(enemyFaces('rick_star')).toEqual([]);
  });

  it('keeps the original art for The Stolen Crests, Corrupted and unpainted foes', () => {
    for (const s of ['crests', 'corrupted', undefined]) {
      expect(storyEnemy('bobby', s)).toBe('bobby');
      expect(storyBg(['bg_boss_act1', 'bg_act1'], 1, s)).toEqual(['bg_boss_act1', 'bg_act1']);
    }
    expect(storyEnemy('animated_armor', 'star')).toBe('animated_armor');
  });

  it('puts the storyline painting of the same year first', () => {
    expect(storyBg(['bg_boss_act1', 'bg_act1'], 1, 'exam')[0]).toBe('bg_boss_act1_exam');
    expect(storyBg(['bg_finale'], 4, 'star')[0]).toBe('bg_finale_star');
    // no star arena in Year 3: its forest, not the original arena
    expect(storyBg(['bg_boss_act3', 'bg_act3'], 3, 'star')[0]).toBe('bg_act3_star');
    // no exam map for Year 2: the original Year 2 map, not the exam's Year 1 map
    expect(storyBg(['bg_map_act2', 'bg_map_act1'], 2, 'exam')[0]).toBe('bg_map_act2');
    // shared rooms keep their painting
    expect(storyBg(['bg_rest', 'bg_act1'], 1, 'exam')[0]).toBe('bg_rest');
  });
});
