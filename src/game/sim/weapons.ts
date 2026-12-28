// Free-aim guns: nothing locks on. Every projectile flies where it was pointed and hits what it meets.
import {
  BEAM_HALF_WIDTH, BULLET_RADIUS, CHESTNUT_RADIUS, CHESTNUT_SPLASH, ENEMIES, Family, familyOf, FIELD_W,
  GRID_COLS, laneX, LOB_DEPTHS, MUZZLE_Y, POPCORN_PELLET, POPCORN_SPREAD, RATE, sec, TPS, weaponDamage,
} from './balance';
import { damageEnemy } from './enemies';
import type { SimEvent } from './events';
import { Enemy, GameState, Shot } from './state';

export const SHOT_SPEED: Record<Family, number> = { acorn: 520, popcorn: 500, walnut: 700, chestnut: 0, sunflower: 0 };

/** Angle from straight up (positive = right) for a gun standing at `x`. */
export function aimAngle(s: GameState, x: number): number {
  return s.aim ? Math.atan2(s.aim.x - x, MUZZLE_Y - s.aim.y) : 0;
}

function launch(s: GameState, p: Partial<Shot>): void {
  const shot = s.shots.find((x) => !x.active);
  if (shot) Object.assign(shot, p, { active: true, t: 0 });
}

/**
 * Distance along the segment (ax,ay)->(bx,by) at which it first comes within `pad` of the boulder,
 * as a 0..1 fraction, or -1 for a miss.
 */
export function sweep(e: Enemy, ax: number, ay: number, bx: number, by: number, pad: number): number {
  const reach = ENEMIES[e.kind].radius + pad;
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const k = len ? Math.min(1, Math.max(0, ((e.x - ax) * dx + (e.y - ay) * dy) / len)) : 0;
  const ox = ax + dx * k - e.x;
  const oy = ay + dy * k - e.y;
  return ox * ox + oy * oy <= reach * reach ? k : -1;
}

export function fireWeapons(s: GameState, out: SimEvent[]): void {
  // guns hold fire until something has rolled into view
  if (!s.enemies.some((e) => e.active && e.y >= 0)) {
    for (const t of s.board) if (t && t.cool > 0) t.cool--;
    return;
  }
  const power = 1 + 0.08 * s.meta.tech.firepower;
  const haste = 1 + 0.04 * s.meta.tech.rapid;
  for (let slot = 0; slot < s.board.length; slot++) {
    const token = s.board[slot];
    if (!token) continue;
    if (token.cool > 0) { token.cool--; continue; }
    const col = slot % GRID_COLS;
    const family = familyOf(token.tier);
    const dmg = weaponDamage(token.tier) * power;
    token.cool = Math.max(1, Math.round(TPS / (RATE[family] * haste)));
    // rows stand a little apart so their streams do not overlap exactly
    const x = laneX(col) + (Math.floor(slot / GRID_COLS) - 1.5) * 7;
    const y = MUZZLE_Y;
    const angle = aimAngle(s, x);
    out.push({ type: 'fire', col, slot, family });
    if (family === 'sunflower') {
      // a piercing ray all the way to the edge of the field
      const x1 = x + Math.sin(angle) * 520;
      const y1 = y - Math.cos(angle) * 520;
      out.push({ type: 'beam', x0: x, y0: y, x1, y1 });
      for (const e of s.enemies) {
        if (e.active && e.y >= 0 && sweep(e, x, y, x1, y1, BEAM_HALF_WIDTH) >= 0) damageEnemy(s, e, dmg, family, out);
      }
    } else if (family === 'chestnut') {
      const depth = LOB_DEPTHS[s.volley++ % LOB_DEPTHS.length];
      // aimed shells group around the aim point; unaimed ones drop straight ahead
      const tx = s.aim ? Math.min(FIELD_W, Math.max(0, s.aim.x + (col - 1.5) * 16)) : x;
      const ty = s.aim ? s.aim.y : depth;
      launch(s, { family, x, y, sx: x, sy: y, tx, ty, dur: sec(0.6), dmg });
    } else {
      const speed = SHOT_SPEED[family];
      const fan = family === 'popcorn' ? [-POPCORN_SPREAD, 0, POPCORN_SPREAD] : [0];
      for (const off of fan) {
        launch(s, {
          family, x, y, vx: Math.sin(angle + off) * speed, vy: -Math.cos(angle + off) * speed,
          dmg: family === 'popcorn' ? dmg * POPCORN_PELLET : dmg,
        });
      }
    }
  }
}

/** Mortar blast: full damage to the boulder nearest the centre, splash to the rest. */
function explode(s: GameState, shot: Shot, out: SimEvent[]): void {
  out.push({ type: 'explode', x: shot.tx, y: shot.ty });
  const hits: [Enemy, number][] = [];
  for (const e of s.enemies) {
    if (!e.active || e.y < 0) continue;
    const dist = Math.hypot(e.x - shot.tx, e.y - shot.ty);
    const radius = ENEMIES[e.kind].radius;
    if (dist <= CHESTNUT_RADIUS + radius * 0.5) hits.push([e, Math.max(0, dist - radius)]);
  }
  hits.sort((a, b) => a[1] - b[1]);
  hits.forEach(([e], i) => damageEnemy(s, e, shot.dmg * (i === 0 ? 1 : CHESTNUT_SPLASH), 'chestnut', out));
}

export function moveShots(s: GameState, out: SimEvent[]): void {
  for (const p of s.shots) {
    if (!p.active) continue;
    if (p.family === 'chestnut') {
      p.t++;
      const k = p.t / p.dur;
      p.x = p.sx + (p.tx - p.sx) * k;
      p.y = p.sy + (p.ty - p.sy) * k;
      if (p.t >= p.dur) { p.active = false; explode(s, p, out); }
      continue;
    }
    const nx = p.x + p.vx / TPS;
    const ny = p.y + p.vy / TPS;
    let first: Enemy | null = null;
    let at = 2;
    for (const e of s.enemies) {
      if (!e.active || e.y < 0) continue;
      const k = sweep(e, p.x, p.y, nx, ny, BULLET_RADIUS);
      if (k >= 0 && k < at) { at = k; first = e; }
    }
    p.x = nx;
    p.y = ny;
    if (first) {
      p.active = false;
      damageEnemy(s, first, p.dmg, p.family, out);
    } else if (p.y < -30 || p.y > MUZZLE_Y + 10 || p.x < -20 || p.x > FIELD_W + 20) {
      p.active = false;
    }
  }
}
