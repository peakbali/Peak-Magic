import { describe, expect, it } from 'vitest';
import { Combat, PARALYZE_MAX } from '../src/game/engine';
import { STATUSES } from '../src/game/data';
import type { Fighter } from '../src/game/engine';

type Internals = { applyStatus(who: Fighter, s: string, n: number): void };

describe('Paralyze cap (Khen 2026-12-22)', () => {
  it('stops at 3 stacks, on you and on the enemy', () => {
    const c = new Combat('jelly_wobbler', { seed: 1 });
    c.start();
    const add = (c as unknown as Internals).applyStatus.bind(c);
    for (const who of [c.player, c.enemy]) {
      delete who.status.paralyze;
      for (let i = 0; i < 5; i++) add(who, 'paralyze', 1);
      expect(who.status.paralyze).toBe(3);
    }
    expect(STATUSES.paralyze.text).toContain(`max ${PARALYZE_MAX} stacks`);
  });
});
