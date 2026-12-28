import { mergeCost, SLOTS, tokenCost } from '../../src/game/sim/balance';
import type { SimEvent } from '../../src/game/sim/events';
import { canMerge, freeSlot } from '../../src/game/sim/merge';
import { canPrestige } from '../../src/game/sim/prestige';
import { createMeta, createRun, GameState } from '../../src/game/sim/state';
import { canAirstrike, SimInput, stepRun } from '../../src/game/sim/tick';

export const newRun = (seed = 1) => createRun(createMeta(), seed);

/** A plain "reasonable" player acting twice a second: merge, cover bare lanes, buy. */
export function botInputs(s: GameState): SimInput[] {
  if (s.phase === 'breach') return [{ type: 'breach', choice: 'retreat' }];
  if (s.tick % 30 !== 0) return [];
  let best: SimInput | null = null;
  let tier = 99;
  for (let i = 0; i < SLOTS; i++) {
    for (let j = i + 1; j < SLOTS; j++) {
      const a = s.board[i];
      if (!a || a.tier >= tier || !canMerge(a, s.board[j]) || s.seeds < mergeCost(a.tier)) continue;
      // keep every lane armed: merge into the lane that would otherwise be left bare
      const lane = (k: number) => s.board.filter((t, n) => t && n % 4 === k % 4).length;
      tier = a.tier;
      best = lane(i) > lane(j) ? { type: 'move', from: i, to: j } : { type: 'move', from: j, to: i };
    }
  }
  if (best) return [best];
  if (s.tick >= s.tapReadyAt && freeSlot(s) >= 0) return [{ type: 'supplyTap' }];
  if (freeSlot(s) >= 0 && s.seeds >= tokenCost(3) * 2) return [{ type: 'buy', tier: 3 }];
  if (canAirstrike(s) && s.enemies.some((e) => e.active && e.kind === 'boss')) return [{ type: 'airstrike' }];
  return [];
}

export interface BotLog { clearedAt: Record<number, number>; breaches: number; seconds: number }

export function runBot(s: GameState, maxSeconds: number, untilCleared = 99): BotLog {
  const log: BotLog = { clearedAt: {}, breaches: 0, seconds: 0 };
  for (let t = 0; t < maxSeconds * 60; t++) {
    const events: SimEvent[] = stepRun(s, botInputs(s));
    for (const e of events) {
      if (e.type === 'waveClear') log.clearedAt[e.wave] = s.tick / 60;
      if (e.type === 'breach') log.breaches++;
    }
    log.seconds = s.tick / 60;
    if (s.cleared >= untilCleared && canPrestige(s)) break;
  }
  return log;
}
