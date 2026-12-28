import {
  biomeOf, COUNTDOWN_S, enemyCount, EnemyKind, GRID_COLS, isBossWave, isMiniWave, sec, spawnInterval, waveBonus,
} from './balance';
import { isBig, spawnEnemy } from './enemies';
import type { SimEvent } from './events';
import { nextRandom } from './rng';
import { GameState, maxShieldFor } from './state';

const BIOME_KIND: EnemyKind[] = ['splitter', 'iron', 'crimson', 'frost', 'star'];
const INTRO_WAVE: Partial<Record<EnemyKind, number>> = { splitter: 3, iron: 11, crimson: 21, frost: 31, star: 41 };

/** Kinds unlocked by this wave; Night Patrol (51+) keeps them all. */
export function kindPool(wave: number): EnemyKind[] {
  return ['roller', ...BIOME_KIND.filter((k) => wave >= INTRO_WAVE[k]!)];
}

export function buildWave(s: GameState): EnemyKind[] {
  const wave = s.wave;
  const pool = kindPool(wave);
  const featured = BIOME_KIND[biomeOf(wave)];
  const list: EnemyKind[] = [];
  for (let i = 0; i < enemyCount(wave); i++) {
    const r = nextRandom(s);
    if (r < 0.3 && pool.includes(featured)) list.push(featured);
    else if (r < 0.65) list.push('roller');
    else list.push(pool[Math.floor(nextRandom(s) * pool.length)]);
  }
  if (isBossWave(wave)) list.push('boss');
  if (isMiniWave(wave)) list.push('mini');
  return list;
}

function pickLane(s: GameState): number {
  const armed: number[] = [];
  for (let c = 0; c < GRID_COLS; c++) if (s.board.some((t, i) => t && i % GRID_COLS === c)) armed.push(c);
  // the first two waves only come down lanes that have a gun
  if (s.wave <= 2 && armed.length > 0) return armed[Math.floor(nextRandom(s) * armed.length)];
  return Math.floor(nextRandom(s) * GRID_COLS);
}

export function startWave(s: GameState, out: SimEvent[]): void {
  s.phase = 'fight';
  s.toSpawn = buildWave(s);
  s.spawnWait = 0;
  out.push({ type: 'waveStart', wave: s.wave });
}

export function updateWave(s: GameState, out: SimEvent[]): void {
  if (s.phase === 'countdown') {
    if (--s.phaseTicks <= 0) startWave(s, out);
    return;
  }
  if (s.toSpawn.length > 0 && --s.spawnWait <= 0) {
    const kind = s.toSpawn[0];
    // geodes enter already half on screen so the boss fight reads at once
    if (spawnEnemy(s, kind, pickLane(s), isBig(kind) ? 30 : -20)) {
      s.toSpawn.shift();
      s.spawnWait = sec(spawnInterval(s.wave));
      if (isBig(kind)) out.push({ type: 'bossSpawn', kind });
    }
    return;
  }
  if (s.toSpawn.length === 0 && !s.enemies.some((e) => e.active)) clearWave(s, out);
}

function clearWave(s: GameState, out: SimEvent[]): void {
  const wave = s.wave;
  s.cleared = Math.max(s.cleared, wave);
  s.meta.bestWave = Math.max(s.meta.bestWave, wave);
  s.seeds += Math.round(waveBonus(wave) * (1 + 0.1 * s.meta.tech.vault));
  s.maxShield = maxShieldFor(s.meta, s.cleared);
  s.shield = Math.min(s.maxShield, s.shield + Math.round(s.maxShield * (isBossWave(wave) ? 0.3 : 0.1)));
  out.push({ type: 'waveClear', wave });
  s.wave++;
  s.phase = 'countdown';
  s.phaseTicks = sec(COUNTDOWN_S);
}

/** Restart the current wave. Everything the player owns is kept. */
export function restartWave(s: GameState): void {
  for (const e of s.enemies) e.active = false;
  for (const p of s.shots) p.active = false;
  s.toSpawn = [];
  s.phase = 'countdown';
  s.phaseTicks = sec(COUNTDOWN_S);
}
