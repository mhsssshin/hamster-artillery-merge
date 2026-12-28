import { describe, expect, it } from 'vitest';
import { weaponDamage } from '../../src/game/sim/balance';
import { spawnEnemy, targetFor } from '../../src/game/sim/enemies';
import type { SimEvent } from '../../src/game/sim/events';
import { fireWeapons, moveShots } from '../../src/game/sim/weapons';
import { newRun } from './helpers';

/** One weapon of `tier` in lane 1, with sturdy targets. */
function range(tier: number) {
  const s = newRun();
  s.board.fill(null);
  s.board[1] = { tier, cool: 0 };
  const add = (lane: number, y: number) => {
    const e = spawnEnemy(s, 'roller', lane, y)!;
    e.hp = e.maxHp = 1e9;
    return e;
  };
  const volley = () => {
    const out: SimEvent[] = [];
    fireWeapons(s, out);
    for (let i = 0; i < 120; i++) moveShots(s, out);
    return out;
  };
  return { s, add, volley };
}
const lost = (e: { hp: number; maxHp: number }) => e.maxHp - e.hp;

describe('weapons', () => {
  it('shoots the boulder closest to the bunker in its own lane only', () => {
    const { s, add, volley } = range(1);
    const far = add(1, 80);
    const near = add(1, 250);
    const other = add(0, 390);
    expect(targetFor(s, 1)).toBe(near);
    volley();
    expect([lost(far), lost(near), lost(other)]).toEqual([0, weaponDamage(1), 0]);
  });
  it('splits popcorn damage over two streams', () => {
    const { add, volley } = range(7);
    const e = add(1, 200);
    const hits = volley().filter((x) => x.type === 'hit');
    expect(hits).toHaveLength(2);
    expect(Math.abs(lost(e) - weaponDamage(7))).toBeLessThanOrEqual(1);
  });
  it('slows with walnut hits', () => {
    const { s, add, volley } = range(13);
    const e = add(1, 200);
    volley();
    expect(e.slowUntil).toBeGreaterThan(s.tick);
  });
  it('splashes neighbouring lanes with chestnut shells', () => {
    const { add, volley } = range(19);
    const main = add(1, 200);
    const beside = add(2, 195);
    const distant = add(3, 195);
    volley();
    expect(lost(main)).toBe(weaponDamage(19));
    expect(lost(beside)).toBe(Math.round(weaponDamage(19) * 0.5));
    expect(lost(distant)).toBe(0);
  });
  it('pierces the whole lane with sunflower beams', () => {
    const { add, volley } = range(25);
    const a = add(1, 60);
    const b = add(1, 300);
    const other = add(2, 300);
    volley();
    expect([lost(a), lost(b), lost(other)]).toEqual([weaponDamage(25), weaponDamage(25), 0]);
  });
});
