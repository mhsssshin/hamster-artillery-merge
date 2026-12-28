import {
  goldenSeedGain, PRESTIGE_MIN_WAVE, PRESTIGE_REPEAT_WAVE, TECH, techCost, TechId,
} from './balance';
import type { SimEvent } from './events';
import { createRun, GameState, maxShieldFor } from './state';

export function canPrestige(s: GameState): boolean {
  return s.meta.bestWave >= PRESTIGE_MIN_WAVE && s.cleared >= PRESTIGE_REPEAT_WAVE;
}

export function prestigeGain(s: GameState, double = false): number {
  return goldenSeedGain(s.cleared, s.bossKills, s.meta.tech.goldenTouch, double);
}

export function prestige(s: GameState, double: boolean, out: SimEvent[]): boolean {
  if (!canPrestige(s)) return false;
  const gain = prestigeGain(s, double);
  s.meta.goldenSeeds += gain;
  s.meta.totalReenlists++;
  const fresh = createRun(s.meta, (s.seed + s.meta.totalReenlists * 7919) | 0);
  // keep wall-clock style cooldowns meaningful by not rewinding the tick counter
  fresh.tick = s.tick;
  fresh.adShieldReadyAt = s.adShieldReadyAt;
  fresh.surgeReadyAt = Math.max(s.tick, s.surgeReadyAt);
  Object.assign(s, fresh);
  out.push({ type: 'prestige', gain });
  return true;
}

export function buyTech(s: GameState, id: TechId): boolean {
  const level = s.meta.tech[id];
  if (level >= TECH[id].max) return false;
  const cost = techCost(id, level);
  if (s.meta.goldenSeeds < cost) return false;
  s.meta.goldenSeeds -= cost;
  s.meta.tech[id] = level + 1;
  if (id === 'masonry') {
    const max = maxShieldFor(s.meta, s.cleared);
    s.shield += max - s.maxShield;
    s.maxShield = max;
  }
  return true;
}
