import {
  CHESTNUT_RADIUS, CHESTNUT_SPLASH, ENEMIES, familyOf, FIELD_H, GRID_COLS, laneX, RATE, sec, TPS, weaponDamage,
} from './balance';
import { damageEnemy, findEnemy, isBig, targetFor } from './enemies';
import type { SimEvent } from './events';
import { Enemy, GameState, Shot } from './state';

const SHOT_SPEED = { acorn: 520, popcorn: 560, walnut: 640, chestnut: 0, sunflower: 0 };

function launch(s: GameState, p: Partial<Shot>): void {
  const shot = s.shots.find((x) => !x.active);
  if (shot) Object.assign(shot, p, { active: true, t: 0 });
}

export function fireWeapons(s: GameState, out: SimEvent[]): void {
  const power = 1 + 0.08 * s.meta.tech.firepower;
  const haste = 1 + 0.04 * s.meta.tech.rapid;
  for (let slot = 0; slot < s.board.length; slot++) {
    const token = s.board[slot];
    if (!token) continue;
    if (token.cool > 0) { token.cool--; continue; }
    const lane = slot % GRID_COLS;
    const target = targetFor(s, lane);
    if (!target) continue;
    const family = familyOf(token.tier);
    const dmg = weaponDamage(token.tier) * power;
    token.cool = Math.max(1, Math.round(TPS / (RATE[family] * haste)));
    const x = laneX(lane);
    const y = FIELD_H - 12;
    out.push({ type: 'fire', lane, slot, family });
    if (family === 'sunflower') {
      out.push({ type: 'beam', lane, x });
      for (const e of s.enemies) {
        if (e.active && e.y >= 0 && (e.lane === lane || isBig(e.kind))) damageEnemy(s, e, dmg, family, out);
      }
    } else if (family === 'chestnut') {
      launch(s, { family, lane, x, y, sx: x, sy: y, tx: isBig(target.kind) ? x : target.x, ty: target.y, dur: sec(0.6), dmg, target: target.id });
    } else if (family === 'popcorn') {
      // two streams that share the damage of one shot
      for (const off of [-9, 9]) launch(s, { family, lane, x: x + off, y, dmg: dmg / 2, target: target.id });
    } else {
      launch(s, { family, lane, x, y, dmg, target: target.id });
    }
  }
}

function explode(s: GameState, shot: Shot, out: SimEvent[]): void {
  out.push({ type: 'explode', x: shot.tx, y: shot.ty });
  const primary = findEnemy(s, shot.target) ?? targetFor(s, shot.lane);
  const hits: [Enemy, number][] = [];
  for (const e of s.enemies) {
    if (!e.active || e.y < 0) continue;
    const dx = isBig(e.kind) ? 0 : e.x - shot.tx;
    const reach = CHESTNUT_RADIUS + ENEMIES[e.kind].radius * 0.5;
    const dy = e.y - shot.ty;
    if (dx * dx + dy * dy <= reach * reach) hits.push([e, e === primary ? 1 : CHESTNUT_SPLASH]);
  }
  for (const [e, share] of hits) damageEnemy(s, e, shot.dmg * share, 'chestnut', out);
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
    p.y -= SHOT_SPEED[p.family] / TPS;
    let target = findEnemy(s, p.target);
    if (!target) {
      target = targetFor(s, p.lane);
      if (target) p.target = target.id;
    }
    if (target && p.y <= target.y + ENEMIES[target.kind].radius * 0.6) {
      p.active = false;
      damageEnemy(s, target, p.dmg, p.family, out);
    } else if (p.y < -30) {
      p.active = false;
    }
  }
}
