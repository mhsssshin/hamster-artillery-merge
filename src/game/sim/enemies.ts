import {
  CHESTNUT_ARMOR_BONUS, dropSeeds, ENEMIES, enemyHp, EnemyKind, Family, FIELD_H, FIELD_W, GRID_COLS, laneX,
  sec, speedMul, TPS, WALNUT_SLOW, WALNUT_SLOW_S,
} from './balance';
import type { SimEvent } from './events';
import { nextRandom } from './rng';
import { Enemy, GameState } from './state';

export const isBig = (kind: EnemyKind) => kind === 'boss' || kind === 'mini';

export function spawnEnemy(s: GameState, kind: EnemyKind, lane: number, y = -20): Enemy | null {
  const e = s.enemies.find((x) => !x.active);
  if (!e) return null;
  const hp = enemyHp(kind, s.wave);
  e.active = true; e.id = s.nextEnemyId++; e.kind = kind; e.lane = lane;
  e.x = isBig(kind) ? FIELD_W / 2 : laneX(lane);
  e.y = y; e.hp = hp; e.maxHp = hp; e.slowUntil = 0; e.lastHit = s.tick; e.enraged = false;
  e.phase = 0; e.nextSummon = s.tick + sec(4);
  return e;
}

/** Front-most enemy reachable from a lane. Bosses are wide enough to be hit from every lane. */
export function targetFor(s: GameState, lane: number): Enemy | null {
  let best: Enemy | null = null;
  for (const e of s.enemies) {
    if (!e.active || e.y < 0) continue;
    if (e.lane !== lane && !isBig(e.kind)) continue;
    if (!best || e.y > best.y) best = e;
  }
  return best;
}

export function findEnemy(s: GameState, id: number): Enemy | null {
  for (const e of s.enemies) if (e.active && e.id === id) return e;
  return null;
}

export function damageMultiplier(e: Enemy, family: Family): number {
  let m = 1;
  const shell = isBig(e.kind) && e.phase === 0;
  if (e.kind === 'iron' || shell) {
    if (family === 'acorn') m *= 0.5;
    if (family === 'chestnut') m *= CHESTNUT_ARMOR_BONUS;
  }
  if (isBig(e.kind) && e.phase === 1) {
    m *= 1.5;
    if (family === 'sunflower') m *= 1.25;
  }
  return m;
}

export function damageEnemy(s: GameState, e: Enemy, base: number, family: Family, out: SimEvent[]): void {
  if (!e.active) return;
  const mult = damageMultiplier(e, family);
  const dmg = Math.max(1, Math.round(base * mult));
  e.hp -= dmg;
  e.lastHit = s.tick;
  if (family === 'walnut') e.slowUntil = s.tick + sec(WALNUT_SLOW_S);
  if (e.kind === 'crimson') e.enraged = true;
  out.push({ type: 'hit', x: e.x, y: e.y, dmg, family, weak: mult > 1 });
  const coreAt = e.kind === 'boss' ? 0.6 : 0.5;
  if (isBig(e.kind) && e.phase === 0 && e.hp <= e.maxHp * coreAt) {
    e.phase = 1;
    out.push({ type: 'bossPhase', x: e.x, y: e.y });
  }
  if (e.hp <= 0) killEnemy(s, e, out);
}

export function killEnemy(s: GameState, e: Enemy, out: SimEvent[]): void {
  e.active = false;
  const seeds = Math.round(dropSeeds(e.kind, s.wave) * (1 + 0.1 * s.meta.tech.vault));
  s.seeds += seeds;
  if (e.kind === 'boss') s.bossKills++;
  out.push({ type: 'kill', x: e.x, y: e.y, kind: e.kind, seeds });
  const pieces = e.kind === 'splitter' ? 2 : e.kind === 'star' ? 3 : 0;
  for (let i = 0; i < pieces; i++) spawnEnemy(s, 'pebble', e.lane, e.y - i * 24);
}

export function moveEnemies(s: GameState, out: SimEvent[]): void {
  for (const e of s.enemies) {
    if (!e.active) continue;
    const def = ENEMIES[e.kind];
    let speed = def.speed * speedMul(s.wave);
    if (e.enraged) speed *= 1.15;
    if (isBig(e.kind) && e.phase === 1) speed *= 1.4;
    if (s.tick < e.slowUntil) speed *= 1 - (isBig(e.kind) ? WALNUT_SLOW / 2 : WALNUT_SLOW);
    e.y += speed / TPS;
    // frost boulders skate from side to side within their lane
    if (e.kind === 'frost') e.x = laneX(e.lane) + Math.sin(e.y / 28) * 20;
    if (e.kind === 'frost' && s.tick - e.lastHit > sec(3)) e.hp = Math.min(e.maxHp, e.hp + (e.maxHp * 0.1) / TPS);
    if (isBig(e.kind) && s.tick >= e.nextSummon && e.y > 0) {
      e.nextSummon = s.tick + sec(e.phase === 0 ? 4 : 3);
      const count = e.kind === 'boss' && e.phase === 1 ? 1 : 2;
      for (let i = 0; i < count; i++) {
        const lane = Math.floor(nextRandom(s) * GRID_COLS);
        spawnEnemy(s, e.kind === 'boss' && e.phase === 1 && s.wave >= 30 ? 'crimson' : 'pebble', lane, Math.max(0, e.y - 40));
      }
    }
    if (e.y >= FIELD_H - def.radius * 0.5) {
      if (s.tick >= s.invulnUntil) {
        s.shield = Math.max(0, s.shield - def.damage);
        out.push({ type: 'shieldHit', x: e.x, damage: def.damage });
      }
      // a boss bounces off the wall and comes again, so it has to be beaten
      if (isBig(e.kind)) e.y = 60;
      else e.active = false;
    }
  }
}
