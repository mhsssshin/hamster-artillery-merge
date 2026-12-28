import {
  EnemyKind, Family, FIRST_SUPPLY_S, sec, SHIELD_BASE, SHIELD_PER_WAVE, SLOTS, TECH_IDS, TechId,
} from './balance';

export interface Token { tier: number; cool: number }

export interface Enemy {
  active: boolean; id: number; kind: EnemyKind; x: number; y: number;
  // free movement: drifting centre line, zigzag around it and a personal pace
  baseX: number; vx: number; sway: number; swayRate: number; swayPhase: number; pace: number; age: number; knockAt: number;
  hp: number; maxHp: number; slowUntil: number; lastHit: number; enraged: boolean;
  phase: number; nextSummon: number;
}

export interface Shot {
  active: boolean; family: Family; x: number; y: number; vx: number; vy: number; dmg: number;
  // chestnut lob
  sx: number; sy: number; tx: number; ty: number; t: number; dur: number;
}

export interface Meta {
  goldenSeeds: number;
  totalReenlists: number;
  bestWave: number; // highest wave ever cleared
  tech: Record<TechId, number>;
}

export type Phase = 'fight' | 'countdown' | 'breach';

export interface GameState {
  seed: number;
  rng: number;
  tick: number;
  meta: Meta;
  wave: number;
  cleared: number; // highest wave cleared this run
  bossKills: number;
  phase: Phase;
  phaseTicks: number;
  toSpawn: EnemyKind[];
  spawnWait: number;
  enemies: Enemy[];
  shots: Shot[];
  nextEnemyId: number;
  /** Point every gun fires towards; null = straight ahead. */
  aim: { x: number; y: number } | null;
  volley: number; // counts mortar shells, to cycle their landing depth
  board: (Token | null)[]; // index = row * 4 + col; the gun stands in column col
  belt: Token[];
  seeds: number;
  shield: number;
  maxShield: number;
  supplyWait: number;
  tapReadyAt: number;
  invulnUntil: number;
  adShieldReadyAt: number;
  surgeUntil: number;
  surgeReadyAt: number;
  airstrikeWave: number; // first wave at which airstrike is usable again
}

export const ENEMY_POOL = 64;
export const SHOT_POOL = 320;

export function createMeta(): Meta {
  const tech = {} as Record<TechId, number>;
  for (const id of TECH_IDS) tech[id] = 0;
  return { goldenSeeds: 0, totalReenlists: 0, bestWave: 0, tech };
}

export function maxShieldFor(meta: Meta, cleared: number): number {
  return Math.round((SHIELD_BASE + SHIELD_PER_WAVE * cleared) * (1 + 0.1 * meta.tech.masonry));
}

export function blankEnemy(): Enemy {
  return { active: false, id: 0, kind: 'roller', x: 0, y: 0, baseX: 0, vx: 0, sway: 0, swayRate: 0, swayPhase: 0, pace: 1, age: 0, knockAt: 0,hp: 0, maxHp: 1, slowUntil: 0, lastHit: 0, enraged: false, phase: 0, nextSummon: 0 };
}
function blankShot(): Shot {
  return { active: false, family: 'acorn', x: 0, y: 0, vx: 0, vy: 0, dmg: 0,sx: 0, sy: 0, tx: 0, ty: 0, t: 0, dur: 1 };
}

export function createRun(meta: Meta, seed: number): GameState {
  const board: (Token | null)[] = new Array(SLOTS).fill(null);
  const startTier = 1 + meta.tech.headStart;
  board[1] = { tier: startTier, cool: 0 };
  board[2] = { tier: startTier, cool: 0 };
  const shield = maxShieldFor(meta, 0);
  return {
    seed, rng: seed | 0, tick: 0, meta, wave: 1, cleared: 0, bossKills: 0,
    phase: 'countdown', phaseTicks: 1, toSpawn: [], spawnWait: 0,
    enemies: Array.from({ length: ENEMY_POOL }, blankEnemy),
    shots: Array.from({ length: SHOT_POOL }, blankShot),
    nextEnemyId: 1, aim: null, volley: 0, board, belt: [],
    seeds: 20 + 40 * meta.tech.fieldKit,
    shield, maxShield: shield,
    supplyWait: sec(FIRST_SUPPLY_S), tapReadyAt: 0, invulnUntil: 0, adShieldReadyAt: 0,
    surgeUntil: 0, surgeReadyAt: 0, airstrikeWave: 3,
  };
}

/** FNV-1a over everything that affects the outcome; used by determinism tests. */
export function hashState(s: GameState): string {
  const data = JSON.stringify([
    s.rng, s.tick, s.aim, s.volley, s.wave, s.cleared, s.seeds, s.shield, s.phase, s.belt, s.board,
    s.enemies.filter((e) => e.active), s.shots.filter((p) => p.active), s.meta,
  ]);
  let h = 0x811c9dc5;
  for (let i = 0; i < data.length; i++) h = Math.imul(h ^ data.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16);
}
