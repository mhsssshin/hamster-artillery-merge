import { describe, expect, it } from 'vitest';
import { biomeOf, enemyCount, enemyHp, isBossWave, isMiniWave, spawnInterval } from '../../src/game/sim/balance';
import { damageEnemy, damageMultiplier, moveEnemies, spawnEnemy, targetFor } from '../../src/game/sim/enemies';
import type { SimEvent } from '../../src/game/sim/events';
import { stepRun } from '../../src/game/sim/tick';
import { buildWave, kindPool } from '../../src/game/sim/waves';
import { newRun } from './helpers';

describe('waves', () => {
  it('places bosses every 10 and mini bosses every 5', () => {
    expect([10, 20, 50, 60].every(isBossWave)).toBe(true);
    expect([5, 15, 45, 55].every(isMiniWave)).toBe(true);
    const s = newRun();
    s.wave = 10;
    expect(buildWave(s).filter((k) => k === 'boss')).toHaveLength(1);
    s.wave = 5;
    expect(buildWave(s)).toContain('mini');
  });
  it('follows the count, interval, HP and biome formulas', () => {
    expect([1, 8, 22].map(enemyCount)).toEqual([5, 7, 12]);
    expect(spawnInterval(1)).toBeCloseTo(1.58);
    expect(spawnInterval(60)).toBe(0.8);
    expect([1, 10, 20].map((w) => enemyHp('roller', w))).toEqual([40, 120, 408]);
    expect(enemyHp('boss', 10)).toBe(2400);
    expect([1, 11, 21, 31, 41, 51].map(biomeOf)).toEqual([0, 1, 2, 3, 4, 0]);
  });
  it('introduces all seven kinds in order', () => {
    expect(kindPool(1)).toEqual(['roller']);
    expect(kindPool(3)).toContain('splitter');
    expect(kindPool(41)).toEqual(['roller', 'splitter', 'iron', 'crimson', 'frost', 'star']);
    expect(kindPool(75)).toHaveLength(6); // plus pebbles from splits = 7
  });
});

describe('enemies', () => {
  it('splits moss and star boulders into pebbles', () => {
    const s = newRun();
    damageEnemy(s, spawnEnemy(s, 'splitter', 0, 100)!, 1e9, 'acorn', []);
    expect(s.enemies.filter((e) => e.active && e.kind === 'pebble')).toHaveLength(2);
    damageEnemy(s, spawnEnemy(s, 'star', 1, 100)!, 1e9, 'acorn', []);
    expect(s.enemies.filter((e) => e.active && e.kind === 'pebble')).toHaveLength(5);
  });
  it('applies armor to iron acorns', () => {
    const s = newRun();
    const e = spawnEnemy(s, 'iron', 0, 100)!;
    expect(damageMultiplier(e, 'acorn')).toBe(0.5);
    expect(damageMultiplier(e, 'chestnut')).toBe(1.3);
    expect(damageMultiplier(e, 'walnut')).toBe(1);
  });
  it('moves a boss through shell, core and shatter', () => {
    const s = newRun();
    s.wave = 10;
    const boss = spawnEnemy(s, 'boss', 0, 100)!;
    const out: SimEvent[] = [];
    damageEnemy(s, boss, boss.maxHp * 0.45, 'walnut', out);
    expect(boss.phase).toBe(1);
    expect(damageMultiplier(boss, 'walnut')).toBe(1.5);
    expect(out.some((e) => e.type === 'bossPhase')).toBe(true);
    damageEnemy(s, boss, boss.maxHp, 'walnut', out);
    expect(boss.active).toBe(false);
    expect(s.bossKills).toBe(1);
  });
  it('lets every lane shoot a boss, and bounces it off the wall', () => {
    const s = newRun();
    const boss = spawnEnemy(s, 'boss', 0, 100)!;
    expect(targetFor(s, 3)).toBe(boss);
    boss.y = 399;
    const before = s.shield;
    moveEnemies(s, []);
    expect(s.shield).toBe(before - 40);
    expect(boss.active).toBe(true);
    expect(boss.y).toBe(60);
  });
});

describe('breach', () => {
  const breached = () => {
    const s = newRun();
    s.shield = 0;
    stepRun(s);
    expect(s.phase).toBe('breach');
    return s;
  };
  it('freezes time until a choice is made', () => {
    const s = breached();
    const tick = s.tick;
    stepRun(s);
    expect(s.tick).toBe(tick);
  });
  it('retreats for free, keeping seeds and weapons', () => {
    const s = breached();
    s.seeds = 55;
    const board = JSON.stringify(s.board.map((t) => t?.tier));
    stepRun(s, [{ type: 'breach', choice: 'retreat' }]);
    expect(s).toMatchObject({ phase: 'countdown', seeds: 55, shield: s.maxShield, wave: 1 });
    expect(JSON.stringify(s.board.map((t) => t?.tier))).toBe(board);
  });
  it('repairs for 80 seeds only when affordable', () => {
    const s = breached();
    s.seeds = 10;
    stepRun(s, [{ type: 'breach', choice: 'repair' }]);
    expect(s.phase).toBe('breach');
    s.seeds = 90;
    stepRun(s, [{ type: 'breach', choice: 'repair' }]);
    expect(s).toMatchObject({ phase: 'fight', seeds: 10, shield: 30 });
  });
  it('gives half shield and invulnerability after the ad, then cools down', () => {
    const s = breached();
    stepRun(s, [{ type: 'breach', choice: 'ad' }]);
    expect(s.shield).toBe(50);
    expect(s.invulnUntil).toBeGreaterThan(s.tick);
    s.shield = 0;
    s.invulnUntil = 0;
    stepRun(s);
    stepRun(s, [{ type: 'breach', choice: 'ad' }]);
    expect(s.phase).toBe('breach');
  });
});
