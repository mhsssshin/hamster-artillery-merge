import {
  BELT_SIZE, familyOf, GRID_COLS, MAX_TIER, mergeCost, OVERFLOW_SEEDS, SHOP_MAX_TIER, SLOTS, tokenCost,
} from './balance';
import type { SimEvent } from './events';
import type { GameState, Token } from './state';

export function canMerge(a: Token | null, b: Token | null): boolean {
  return !!a && !!b && a.tier === b.tier && a.tier < MAX_TIER;
}

/** Empty slot in the lane with the fewest weapons, so free supply covers bare lanes first. */
export function freeSlot(s: GameState): number {
  let best = -1;
  let bestCount = 99;
  for (let i = SLOTS - 1; i >= 0; i--) {
    if (s.board[i]) continue;
    let count = 0;
    for (let j = i % GRID_COLS; j < SLOTS; j += GRID_COLS) if (s.board[j]) count++;
    if (count < bestCount) { bestCount = count; best = i; }
  }
  return best;
}

/** Board first, then the belt, then exchanged for seeds. */
export function giveToken(s: GameState, tier: number, out: SimEvent[]): void {
  const slot = freeSlot(s);
  if (slot >= 0) {
    s.board[slot] = { tier, cool: 0 };
    out.push({ type: 'place', slot, tier });
  } else if (s.belt.length < BELT_SIZE) {
    s.belt.push({ tier, cool: 0 });
  } else {
    s.seeds += tier === 1 ? OVERFLOW_SEEDS : Math.floor(tokenCost(tier) / 2);
  }
}

export function drainBelt(s: GameState, out: SimEvent[]): void {
  while (s.belt.length > 0) {
    const slot = freeSlot(s);
    if (slot < 0) return;
    const token = s.belt.shift()!;
    s.board[slot] = token;
    out.push({ type: 'place', slot, tier: token.tier });
  }
}

/** Drag `from` onto `to`: merge equal tiers, otherwise move or swap. */
export function moveToken(s: GameState, from: number, to: number, out: SimEvent[]): boolean {
  if (from === to || from < 0 || to < 0 || from >= SLOTS || to >= SLOTS) return false;
  const a = s.board[from];
  const b = s.board[to];
  if (!a) return false;
  if (canMerge(a, b)) {
    const cost = mergeCost(a.tier);
    if (s.seeds < cost) {
      out.push({ type: 'deny', reason: 'seeds', need: cost });
      return false;
    }
    s.seeds -= cost;
    const tier = a.tier + 1;
    s.board[to] = { tier, cool: 0 };
    s.board[from] = null;
    out.push({ type: 'merge', slot: to, tier, evolved: familyOf(tier) !== familyOf(tier - 1) });
    drainBelt(s, out);
    return true;
  }
  s.board[to] = a;
  s.board[from] = b;
  return true;
}

export function buyToken(s: GameState, tier: number, out: SimEvent[]): boolean {
  if (tier < 1 || tier > SHOP_MAX_TIER) return false;
  const cost = tokenCost(tier);
  if (s.seeds < cost) { out.push({ type: 'deny', reason: 'seeds', need: cost }); return false; }
  if (freeSlot(s) < 0 && s.belt.length >= BELT_SIZE) { out.push({ type: 'deny', reason: 'full' }); return false; }
  s.seeds -= cost;
  giveToken(s, tier, out);
  return true;
}

/** Merge the lowest affordable pair. Deterministic: lowest tier, then lowest slot index. */
export function autoMergeOnce(s: GameState, out: SimEvent[]): boolean {
  let from = -1;
  let to = -1;
  let tier = 99;
  for (let i = 0; i < SLOTS; i++) {
    for (let j = i + 1; j < SLOTS; j++) {
      const a = s.board[i];
      if (a && a.tier < tier && canMerge(a, s.board[j]) && s.seeds >= mergeCost(a.tier)) {
        tier = a.tier; from = j; to = i;
      }
    }
  }
  return from >= 0 && moveToken(s, from, to, out);
}
