import { afterEach, describe, expect, it } from 'vitest';
import { MAX_STEP, clockPause, clockResume, clockRunning, clockTick, formatPlayTime } from '../src/game/clock';
import { newRun } from '../src/game/run';

describe('run timer', () => {
  afterEach(() => clockPause(null));

  it('new runs start at zero', () => {
    expect(newRun(1).time).toBe(0);
  });

  it('counts only while running', () => {
    const run = newRun(1);
    clockTick(run, 5_000); // paused: nothing
    expect(run.time).toBe(0);
    clockResume(10_000);
    clockTick(run, 15_000);
    clockTick(run, 20_000);
    expect(run.time).toBe(10_000);
    clockPause(run, 25_000);
    expect(run.time).toBe(15_000);
    expect(clockRunning()).toBe(false);
    clockTick(run, 99_000); // app hidden / title screen: not counted
    expect(run.time).toBe(15_000);
    clockResume(100_000);
    clockPause(run, 101_000);
    expect(run.time).toBe(16_000);
  });

  it('caps a long gap (phone asleep without an event)', () => {
    const run = newRun(1);
    clockResume(0 + 1);
    clockTick(run, 1 + 3_600_000);
    expect(run.time).toBe(MAX_STEP);
  });

  it('formats as minutes or hours', () => {
    expect(formatPlayTime(0)).toBe('0m 00s');
    expect(formatPlayTime(42 * 60_000 + 7_500)).toBe('42m 07s');
    expect(formatPlayTime(3_600_000 + 5 * 60_000 + 30_000)).toBe('1h 05m 30s');
  });
});
