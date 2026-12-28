import {
  CHESTNUT_ARMOR_BONUS, dropSeeds, ENEMIES, enemyHp, EnemyKind, Family, FIELD_H, FIELD_W,
  sec, speedMul, TPS, WALNUT_KNOCK, WALNUT_KNOCK_COOLDOWN_S, WALNUT_SLOW, WALNUT_SLOW_S,
} from './balance';
import type { SimEvent } from './events';
import { nextRandom } from './rng';
import { Enemy, GameState } from './state';

export const isBig = (kind: EnemyKind) => kind === 'boss' || kind === 'mini';

/** Room a boulder's centre may use without poking out of the field. */
export const xRange = (kind: EnemyKind): [number, number] => [ENEMIES[kind].radius + 4, FIELD_W - ENEMIES[kind].radius - 4];
const clampX = (kind: EnemyKind, x: number) => {
  const [lo, hi] = xRange(kind);
  return Math.min(hi, Math.max(lo, x));
};

/** Spawn at `x`, or anywhere across the field when it is left out. */
export function spawnEnemy(s: GameState, kind: EnemyKind, x?: number, y = -20): Enemy | null {
  const e = s.enemies.find((n) => !n.active);
  if (!e) return null;
  const hp = enemyHp(kind, s.wave);
  let [lo, hi] = xRange(kind);
  // the first two waves stay near the middle, where the starting guns stand
  if (s.wave <= 2) { lo = 90; hi = FIELD_W - 90; }
  e.active = true; e.id = s.nextEnemyId++; e.kind = kind;
  e.x = e.baseX = x === undefined ? lo + nextRandom(s) * (hi - lo) : clampX(kind, x);
  e.y = y; e.hp = hp; e.maxHp = hp; e.slowUntil = 0; e.lastHit = s.tick; e.enraged = false;
  e.phase = 0; e.nextSummon = s.tick + sec(4); e.age = 0; e.knockAt = 0;
  // diagonal drift, zigzag and pace differ from rock to rock
  e.vx = isBig(kind) ? 0 : (nextRandom(s) - 0.5) * (s.wave <= 2 ? 14 : 34);
  e.sway = isBig(kind) ? 50 + nextRandom(s) * 30 : kind === 'frost' ? 30 : 6 + nextRandom(s) * 16;
  e.swayRate = isBig(kind) ? 0.5 + nextRandom(s) * 0.25 : 1.2 + nextRandom(s) * 1.6;
  // starts at a zero crossing, so a boulder appears exactly where it was placed
  e.swayPhase = nextRandom(s) < 0.5 ? 0 : Math.PI;
  e.pace = isBig(kind) ? 1 : 0.82 + nextRandom(s) * 0.36;
  return e;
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
  if (family === 'walnut') {
    e.slowUntil = s.tick + sec(WALNUT_SLOW_S);
    if (s.tick >= e.knockAt) {
      e.knockAt = s.tick + sec(WALNUT_KNOCK_COOLDOWN_S);
      // never shoved back out of sight
      e.y = Math.max(Math.min(e.y, 0), e.y - (isBig(e.kind) ? WALNUT_KNOCK / 4 : WALNUT_KNOCK));
    }
  }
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
  for (let i = 0; i < pieces; i++) spawnEnemy(s, 'pebble', e.x + (i - (pieces - 1) / 2) * 30, e.y - i * 24);
}

export function moveEnemies(s: GameState, out: SimEvent[]): void {
  for (const e of s.enemies) {
    if (!e.active) continue;
    const def = ENEMIES[e.kind];
    let speed = def.speed * speedMul(s.wave) * e.pace;
    if (e.enraged) speed *= 1.15;
    if (isBig(e.kind) && e.phase === 1) speed *= 1.4;
    if (s.tick < e.slowUntil) speed *= 1 - (isBig(e.kind) ? WALNUT_SLOW / 2 : WALNUT_SLOW);
    e.y += speed / TPS;

    // drift sideways (bouncing off the edges) and zigzag around that centre line
    e.age++;
    e.baseX += e.vx / TPS;
    const [lo, hi] = xRange(e.kind);
    if (e.baseX < lo) { e.baseX = lo; e.vx = Math.abs(e.vx); }
    if (e.baseX > hi) { e.baseX = hi; e.vx = -Math.abs(e.vx); }
    e.x = clampX(e.kind, e.baseX + Math.sin((e.age / TPS) * e.swayRate + e.swayPhase) * e.sway);

    if (e.kind === 'frost' && s.tick - e.lastHit > sec(3)) e.hp = Math.min(e.maxHp, e.hp + (e.maxHp * 0.1) / TPS);
    if (isBig(e.kind) && s.tick >= e.nextSummon && e.y > 0) {
      e.nextSummon = s.tick + sec(e.phase === 0 ? 4 : 3);
      const count = e.kind === 'boss' && e.phase === 1 ? 1 : 2;
      for (let i = 0; i < count; i++) {
        const x = e.x + (nextRandom(s) - 0.5) * 220;
        spawnEnemy(s, e.kind === 'boss' && e.phase === 1 && s.wave >= 30 ? 'crimson' : 'pebble', x, Math.max(0, e.y - 40));
      }
    }
    if (e.y >= FIELD_H - def.radius * 0.5) {
      if (s.tick >= s.invulnUntil) {
        s.shield = Math.max(0, s.shield - def.damage);
        out.push({ type: 'shieldHit', x: e.x, damage: def.damage });
      }
      // a boss bounces off the wall and comes again from elsewhere, so it has to be beaten
      if (isBig(e.kind)) { e.y = 60; e.baseX = lo + nextRandom(s) * (hi - lo); }
      else e.active = false;
    }
  }
}
