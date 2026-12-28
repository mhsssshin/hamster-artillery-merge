import { describe, expect, it } from 'vitest';
import { hashState } from '../../src/game/sim/state';
import { newRun, runBot } from './helpers';

describe('determinism', () => {
  it('replays the same seed and inputs to the same hash', () => {
    const a = newRun(20261227);
    const b = newRun(20261227);
    runBot(a, 90);
    runBot(b, 90);
    expect(a.tick).toBe(5400);
    expect(hashState(a)).toBe(hashState(b));
  });
  it('diverges for another seed', () => {
    const a = newRun(1);
    const b = newRun(2);
    runBot(a, 60);
    runBot(b, 60);
    expect(hashState(a)).not.toBe(hashState(b));
  });
});

describe('progression', () => {
  it('lets a simple bot reach the first re-enlist without walls', () => {
    const results = [1, 2, 3, 4, 5].map((seed) => {
      const s = newRun(seed);
      const log = runBot(s, 1500, 20);
      return { cleared: s.cleared, w5: Math.round(log.clearedAt[5]), w20: Math.round(log.clearedAt[20]), breaches: log.breaches };
    });
    console.table(results);
    for (const r of results) {
      expect(r.cleared).toBeGreaterThanOrEqual(20);
      expect(r.w20).toBeLessThanOrEqual(15 * 60);
    }
  });
  it('still progresses when the player never aims (idle play)', () => {
    const results = [1, 2, 3, 4, 5].map((seed) => {
      const s = newRun(seed);
      const log = runBot(s, 1500, 20, false);
      return { cleared: s.cleared, w5: Math.round(log.clearedAt[5]), w10: Math.round(log.clearedAt[10]), w20: Math.round(log.clearedAt[20]), breaches: log.breaches };
    });
    console.table(results);
    for (const r of results) expect(r.cleared).toBeGreaterThanOrEqual(15);
  });
});
