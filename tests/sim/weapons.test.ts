import { describe, expect, it } from 'vitest';
import { laneX, LOB_DEPTHS, MUZZLE_Y, weaponDamage } from '../../src/game/sim/balance';
import { spawnEnemy } from '../../src/game/sim/enemies';
import type { SimEvent } from '../../src/game/sim/events';
import { applyInput } from '../../src/game/sim/tick';
import { aimAngle, fireWeapons, moveShots, sweep } from '../../src/game/sim/weapons';
import { newRun } from './helpers';

/** One weapon of `tier` in slot 5 (column 1, no row offset worth noting), with sturdy targets. */
function range(tier: number) {
  const s = newRun();
  s.wave = 3; // past the opening waves that keep spawns central
  s.board.fill(null);
  s.board[5] = { tier, cool: 0 };
  const gunX = laneX(1) - 3.5;
  const add = (x: number, y: number) => {
    const e = spawnEnemy(s, 'roller', x, y)!;
    e.hp = e.maxHp = 1e9;
    return e;
  };
  const volley = () => {
    const out: SimEvent[] = [];
    fireWeapons(s, out);
    for (let i = 0; i < 120; i++) moveShots(s, out);
    return out;
  };
  const aim = (x: number, y: number) => applyInput(s, { type: 'aim', x, y }, []);
  return { s, gunX, add, volley, aim };
}
const lost = (e: { hp: number; maxHp: number }) => e.maxHp - e.hp;

describe('free-aim weapons', () => {
  it('fires straight ahead without locking on', () => {
    const { gunX, add, volley } = range(1);
    const ahead = add(gunX, 80);
    const aside = add(gunX + 120, 300); // closer to the wall, but not in the line of fire
    volley();
    expect([lost(ahead), lost(aside)]).toEqual([weaponDamage(1), 0]);
  });
  it('stops a bullet at the first boulder it meets', () => {
    const { gunX, add, volley } = range(1);
    const far = add(gunX, 80);
    const near = add(gunX, 250);
    volley();
    expect([lost(far), lost(near)]).toEqual([0, weaponDamage(1)]);
  });
  it('flies past everything when nothing is in the way', () => {
    const { s, gunX, add, volley } = range(1);
    const aside = add(gunX + 150, 200);
    volley();
    expect(lost(aside)).toBe(0);
    expect(s.shots.filter((p) => p.active)).toHaveLength(0);
  });
  it('turns every gun towards the aim point and remembers it', () => {
    const { s, gunX, add, volley, aim } = range(1);
    const target = add(300, 120);
    aim(300, 120);
    expect(aimAngle(s, gunX)).toBeCloseTo(Math.atan2(300 - gunX, MUZZLE_Y - 120));
    volley();
    s.board[5]!.cool = 0;
    volley();
    expect(lost(target)).toBe(2 * weaponDamage(1));
    applyInput(s, { type: 'aimReset' }, []);
    expect(aimAngle(s, gunX)).toBe(0);
  });
  it('clamps the aim inside the battlefield', () => {
    const { s, aim } = range(1);
    aim(-50, 999);
    expect(s.aim).toEqual({ x: 0, y: 320 });
    aim(999, -10);
    expect(s.aim).toEqual({ x: 360, y: 20 });
  });
  it('holds fire while the field is empty', () => {
    const { volley } = range(1);
    expect(volley()).toEqual([]);
  });
  it('sweeps the whole flight segment so fast rounds cannot tunnel', () => {
    const { gunX, add } = range(1);
    const e = add(gunX, 200);
    expect(sweep(e, gunX, 300, gunX, 100, 0)).toBeGreaterThanOrEqual(0);
    expect(sweep(e, gunX + 40, 300, gunX + 40, 100, 0)).toBe(-1);
  });
  it('sprays popcorn in a fan of three pellets', () => {
    const { s, gunX, add } = range(7);
    add(gunX, 100);
    fireWeapons(s, []);
    const pellets = s.shots.filter((p) => p.active);
    expect(pellets).toHaveLength(3);
    expect(pellets.map((p) => Math.sign(Math.round(p.vx)))).toEqual([-1, 0, 1]);
    const side = add(gunX - 50, 200);
    for (let i = 0; i < 120; i++) moveShots(s, []);
    expect(lost(side)).toBeGreaterThan(0);
  });
  it('slows and knocks back with walnut rounds', () => {
    const { s, gunX, add, volley } = range(13);
    const e = add(gunX, 200);
    volley();
    expect(e.slowUntil).toBeGreaterThan(s.tick);
    expect(e.y).toBeLessThan(200);
  });
  it('lobs chestnut shells straight ahead and splashes around the landing spot', () => {
    const { gunX, add, volley } = range(19);
    const main = add(gunX, LOB_DEPTHS[0]);
    const beside = add(gunX + 70, LOB_DEPTHS[0]);
    const distant = add(gunX + 200, LOB_DEPTHS[0]);
    volley();
    expect(lost(main)).toBe(weaponDamage(19));
    expect(lost(beside)).toBe(Math.round(weaponDamage(19) * 0.5));
    expect(lost(distant)).toBe(0);
  });
  it('lobs chestnut shells onto the aimed spot', () => {
    const { add, volley, aim } = range(19);
    const corner = add(320, 90);
    aim(320, 90);
    volley();
    expect(lost(corner)).toBe(weaponDamage(19));
  });
  it('pierces everything along the sunflower ray and nothing beside it', () => {
    const { gunX, add, volley } = range(25);
    const a = add(gunX, 60);
    const b = add(gunX, 300);
    const other = add(gunX + 90, 300);
    volley();
    expect([lost(a), lost(b), lost(other)]).toEqual([weaponDamage(25), weaponDamage(25), 0]);
  });
});
