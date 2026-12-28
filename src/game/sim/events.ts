import type { EnemyKind, Family } from './balance';

export type SimEvent =
  | { type: 'fire'; col: number; slot: number; family: Family }
  | { type: 'beam'; x0: number; y0: number; x1: number; y1: number }
  | { type: 'hit'; x: number; y: number; dmg: number; family: Family; weak: boolean }
  | { type: 'explode'; x: number; y: number }
  | { type: 'kill'; x: number; y: number; kind: EnemyKind; seeds: number }
  | { type: 'bossSpawn'; kind: EnemyKind }
  | { type: 'bossPhase'; x: number; y: number }
  | { type: 'merge'; slot: number; tier: number; evolved: boolean }
  | { type: 'place'; slot: number; tier: number }
  | { type: 'waveStart'; wave: number }
  | { type: 'waveClear'; wave: number }
  | { type: 'shieldHit'; x: number; damage: number }
  | { type: 'breach' }
  | { type: 'revive' }
  | { type: 'airstrike' }
  | { type: 'prestige'; gain: number }
  | { type: 'tech' }
  | { type: 'deny'; reason: 'seeds' | 'full' | 'cooldown'; need?: number };
