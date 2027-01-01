import {
  AD_SHIELD_COOLDOWN_S, AD_SHIELD_FRACTION, AD_SHIELD_INVULN_S, AIM_MAX_Y, AIM_MIN_Y, AIRSTRIKE_BOSS_CAP, AIRSTRIKE_MIN_WAVE, FIELD_W,
  AIRSTRIKE_WAVE_LOCK, enemyHp, REPAIR_COST, REPAIR_FRACTION, sec, SUPPLY_INTERVAL_S, SUPPLY_MIN_S,
  SUPPLY_TAP_COOLDOWN_S, SURGE_COOLDOWN_S, SURGE_S, TechId,
} from './balance';
import { damageEnemy, moveEnemies } from './enemies';
import type { SimEvent } from './events';
import { autoMergeOnce, buyToken, drainBelt, giveToken, moveToken } from './merge';
import { buyTech, prestige } from './prestige';
import { GameState } from './state';
import { fireWeapons, moveShots } from './weapons';
import { restartWave, updateWave } from './waves';

export type SimInput =
  | { type: 'move'; from: number; to: number }
  | { type: 'aim'; x: number; y: number }
  | { type: 'aimReset' }
  | { type: 'buy'; tier: number }
  | { type: 'supplyTap' }
  | { type: 'breach'; choice: 'ad' | 'repair' | 'retreat' }
  | { type: 'surge' }
  | { type: 'airstrike' }
  | { type: 'tech'; id: TechId }
  | { type: 'prestige'; double: boolean }
  | { type: 'grantSeeds'; amount: number }
  | { type: 'grantToken'; tier: number };

export function supplyTicks(s: GameState): number {
  let seconds = SUPPLY_INTERVAL_S * (1 - 0.05 * s.meta.tech.supplyLine);
  if (s.tick < s.surgeUntil) seconds *= 0.75;
  return sec(Math.max(SUPPLY_MIN_S, seconds));
}

export const canAirstrike = (s: GameState) => s.phase !== 'breach' && s.wave >= AIRSTRIKE_MIN_WAVE && s.wave >= s.airstrikeWave;
export const canSurge = (s: GameState) => s.tick >= s.surgeReadyAt && s.meta.tech.autoChip === 0;

/** Apply one player action. Ad-gated actions must only be sent after the ad succeeded. */
export function applyInput(s: GameState, input: SimInput, out: SimEvent[]): void {
  switch (input.type) {
    case 'move':
      if (s.phase !== 'breach') moveToken(s, input.from, input.to, out);
      break;
    case 'aim':
      s.aim = { x: Math.min(FIELD_W, Math.max(0, input.x)), y: Math.min(AIM_MAX_Y, Math.max(AIM_MIN_Y, input.y)) };
      break;
    case 'aimReset':
      s.aim = null;
      break;
    case 'buy':
      buyToken(s, input.tier, out);
      break;
    case 'supplyTap':
      if (s.tick < s.tapReadyAt) { out.push({ type: 'deny', reason: 'cooldown' }); break; }
      s.tapReadyAt = s.tick + sec(SUPPLY_TAP_COOLDOWN_S);
      giveToken(s, 1, out);
      break;
    case 'breach':
      resolveBreach(s, input.choice, out);
      break;
    case 'surge':
      if (!canSurge(s)) break;
      s.surgeUntil = s.tick + sec(SURGE_S);
      s.surgeReadyAt = s.surgeUntil + sec(SURGE_COOLDOWN_S);
      break;
    case 'airstrike':
      if (!canAirstrike(s)) break;
      s.airstrikeWave = s.wave + AIRSTRIKE_WAVE_LOCK;
      out.push({ type: 'airstrike' });
      for (const e of s.enemies.filter((x) => x.active)) {
        const full = enemyHp('roller', s.wave) * 20;
        const big = e.kind === 'boss' || e.kind === 'mini';
        damageEnemy(s, e, big ? Math.min(full, e.maxHp * AIRSTRIKE_BOSS_CAP) : full, 'sunflower', out);
      }
      giveToken(s, 2, out);
      break;
    case 'tech':
      if (buyTech(s, input.id)) out.push({ type: 'tech' });
      break;
    case 'prestige':
      prestige(s, input.double, out);
      break;
    case 'grantSeeds':
      s.seeds += Math.max(0, Math.floor(input.amount));
      break;
    case 'grantToken':
      giveToken(s, Math.min(30, Math.max(1, Math.floor(input.tier))), out);
      break;
  }
}

function resolveBreach(s: GameState, choice: 'ad' | 'repair' | 'retreat', out: SimEvent[]): void {
  if (s.phase !== 'breach') return;
  if (choice === 'retreat') {
    restartWave(s);
    s.shield = s.maxShield;
  } else if (choice === 'repair') {
    if (s.seeds < REPAIR_COST) { out.push({ type: 'deny', reason: 'seeds', need: REPAIR_COST }); return; }
    s.seeds -= REPAIR_COST;
    s.shield = Math.round(s.maxShield * REPAIR_FRACTION);
    s.phase = 'fight';
  } else {
    if (s.tick < s.adShieldReadyAt) { out.push({ type: 'deny', reason: 'cooldown' }); return; }
    s.shield = Math.round(s.maxShield * AD_SHIELD_FRACTION);
    s.invulnUntil = s.tick + sec(AD_SHIELD_INVULN_S);
    s.adShieldReadyAt = s.tick + sec(AD_SHIELD_COOLDOWN_S);
    s.phase = 'fight';
  }
  out.push({ type: 'revive' });
}

/** Advance one 60 Hz tick. While breached, time stands still. */
export function stepRun(s: GameState, inputs: readonly SimInput[] = []): SimEvent[] {
  const out: SimEvent[] = [];
  for (const input of inputs) applyInput(s, input, out);
  if (s.phase === 'breach') return out;
  s.tick++;
  if (--s.supplyWait <= 0) {
    s.supplyWait = supplyTicks(s);
    giveToken(s, 1, out);
  }
  drainBelt(s, out);
  if ((s.meta.tech.autoChip > 0 || s.tick < s.surgeUntil) && s.tick % 30 === 0) autoMergeOnce(s, out);
  updateWave(s, out);
  fireWeapons(s, out);
  moveShots(s, out);
  moveEnemies(s, out);
  if (s.shield <= 0) {
    s.phase = 'breach';
    out.push({ type: 'breach' });
  }
  return out;
}
