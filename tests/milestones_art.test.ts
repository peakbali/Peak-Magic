import { describe, expect, it } from 'vitest';
import { MILESTONES } from '../src/game/milestones';

const names = (g: Record<string, unknown>): string[] => Object.keys(g).map((p) => p.split('/').pop()!.replace(/\.\w+$/, ''));
// every src/art painting by name, plus the enemy cut-outs in public/art/enemies
const ART = new Set([
  ...names(import.meta.glob(['../src/art/**/*.{webp,png,jpg,jpeg}', '!../src/art/thumbs/**'])),
  ...names(import.meta.glob('../public/art/enemies/*.webp')),
]);

describe('milestone box art', () => {
  it('every milestone has a painting that exists', () => {
    for (const m of MILESTONES) {
      expect(ART.has(m.art), `${m.id}: ${m.art}`).toBe(true);
      if (m.emblem) expect(ART.has(m.emblem), `${m.id}: ${m.emblem}`).toBe(true);
    }
  });

  it('no two milestones share a painting or an emblem', () => {
    const used = MILESTONES.flatMap((m) => [m.art, ...(m.emblem ? [m.emblem] : [])]);
    expect(new Set(used).size).toBe(used.length);
  });

  it('backgrounds are full paintings, not cut-out icons', () => {
    for (const m of MILESTONES) expect(m.art, m.id).toMatch(/^(spell|player|event)_/);
  });
});
