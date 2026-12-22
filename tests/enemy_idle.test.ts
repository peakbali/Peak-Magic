import { describe, expect, it } from 'vitest';
import { startEnemyIdle } from '../src/ui/enemyIdle';
import { ENEMIES } from '../src/game/data';

const anims = [...new Set(Object.values(ENEMIES).map((e) => e.anim)), 'master'];

describe('enemy idle loops', () => {
  it.each(anims)('%s plays back and forth without jumping', (anim) => {
    const pose = { x: 0, y: 0, rotation: 0, alpha: 1, scale: { x: 1, y: 1 } };
    const shadow = { x: 1, y: 1 };
    const loops = startEnemyIdle(anim, pose, shadow, 10);
    const read = () => [pose.x, pose.y, pose.rotation, pose.alpha, pose.scale.x, pose.scale.y, shadow.x, shadow.y];
    // most each value may change in one 60 fps frame
    const max = [1.2, 1.2, 0.004, 0.03, 0.01, 0.01, 0.01, 0.01];
    let last = read();
    const lo = [...last];
    const hi = [...last];
    for (let f = 1; f <= 60 * 40; f++) {
      for (const tl of loops) tl.totalTime(f / 60);
      const now = read();
      now.forEach((v, i) => {
        expect(Math.abs(v - last[i]), `value ${i} at ${(f / 60).toFixed(2)}s`).toBeLessThan(max[i]);
        lo[i] = Math.min(lo[i], v);
        hi[i] = Math.max(hi[i], v);
      });
      last = now;
    }
    expect(hi.some((v, i) => v - lo[i] > 0.01)).toBe(true);
    for (const tl of loops) tl.kill();
  });
});
