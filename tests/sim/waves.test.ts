import { describe, expect, it } from 'vitest';
import { biomeOf, enemyCount, enemyHp, isBossWave, isMiniWave, spawnInterval } from '../../src/game/sim/balance';
import { damageEnemy, damageMultiplier, moveEnemies, spawnEnemy, xRange } from '../../src/game/sim/enemies';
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
    expect([1, 8, 22].map(enemyCount)).toEqual([8, 12, 21]);
    expect(spawnInterval(1)).toBeCloseTo(2.272);
    expect(spawnInterval(60)).toBe(1.1);
    expect([1, 10, 20].map((w) => enemyHp('roller', w))).toEqual([44, 149, 576]);
    expect(enemyHp('boss', 10)).toBe(2533);
    expect([1, 11, 21, 31, 41, 51].map(biomeOf)).toEqual([0, 1, 2, 3, 4, 0]);
  });
  it('spawns at unpredictable continuous x inside the field', () => {
    for (const kind of ['pebble', 'roller', 'boss'] as const) {
      const s = newRun(7);
      s.wave = 10;
      const [lo, hi] = xRange(kind);
      const xs = Array.from({ length: 60 }, () => spawnEnemy(s, kind)!.x);
      expect(xs.every((x) => x >= lo && x <= hi)).toBe(true);
      expect(new Set(xs.map((x) => x.toFixed(2))).size).toBe(60); // not a handful of lanes
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan((hi - lo) * 0.8);
    }
  });
  it('keeps the first two waves near the starting guns', () => {
    const s = newRun(3);
    const xs = Array.from({ length: 40 }, () => spawnEnemy(s, 'roller')!.x);
    expect(xs.every((x) => x >= 90 && x <= 270)).toBe(true);
  });
  it('zigzags and drifts on the way down without leaving the field', () => {
    const s = newRun(11);
    s.wave = 5;
    const rocks = Array.from({ length: 20 }, () => spawnEnemy(s, 'roller')!);
    const start = rocks.map((e) => e.x);
    const [lo, hi] = xRange('roller');
    let widest = 0;
    for (let i = 0; i < 600; i++) {
      moveEnemies(s, []);
      rocks.forEach((e, n) => {
        widest = Math.max(widest, Math.abs(e.x - start[n]));
        expect(e.x >= lo && e.x <= hi).toBe(true);
      });
    }
    expect(widest).toBeGreaterThan(20);
    expect(new Set(rocks.map((e) => e.y.toFixed(1))).size).toBeGreaterThan(10); // different paces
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
    damageEnemy(s, spawnEnemy(s, 'splitter', 60, 100)!, 1e9, 'acorn', []);
    expect(s.enemies.filter((e) => e.active && e.kind === 'pebble')).toHaveLength(2);
    damageEnemy(s, spawnEnemy(s, 'star', 200, 100)!, 1e9, 'acorn', []);
    expect(s.enemies.filter((e) => e.active && e.kind === 'pebble')).toHaveLength(5);
  });
  it('applies armor to iron acorns', () => {
    const s = newRun();
    const e = spawnEnemy(s, 'iron', 45, 100)!;
    expect(damageMultiplier(e, 'acorn')).toBe(0.5);
    expect(damageMultiplier(e, 'chestnut')).toBe(1.3);
    expect(damageMultiplier(e, 'walnut')).toBe(1);
  });
  it('moves a boss through shell, core and shatter', () => {
    const s = newRun();
    s.wave = 10;
    const boss = spawnEnemy(s, 'boss', 180, 100)!;
    const out: SimEvent[] = [];
    damageEnemy(s, boss, boss.maxHp * 0.45, 'walnut', out);
    expect(boss.phase).toBe(1);
    expect(damageMultiplier(boss, 'walnut')).toBe(1.5);
    expect(out.some((e) => e.type === 'bossPhase')).toBe(true);
    damageEnemy(s, boss, boss.maxHp, 'walnut', out);
    expect(boss.active).toBe(false);
    expect(s.bossKills).toBe(1);
  });
  it('bounces a boss off the wall and sends it down from somewhere else', () => {
    const s = newRun();
    const boss = spawnEnemy(s, 'boss', 180, 100)!;
    const seen = new Set<number>();
    for (let i = 0; i < 5; i++) {
      boss.y = 399;
      const before = s.shield;
      moveEnemies(s, []);
      expect(s.shield).toBe(Math.max(0, before - 40));
      expect(boss.active).toBe(true);
      expect(boss.y).toBe(60);
      seen.add(Math.round(boss.baseX));
      s.shield = s.maxShield;
    }
    expect(seen.size).toBeGreaterThan(2);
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
