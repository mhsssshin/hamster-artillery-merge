import {
  BELT_SIZE, familyOf, GRID_COLS, MAX_TIER, mergeCost, OVERFLOW_SEEDS, SHOP_MAX_TIER, SLOTS, tokenCost,
} from './balance';
import type { SimEvent } from './events';
import type { GameState, Token } from './state';

export function canMerge(a: Token | null, b: Token | null): boolean {
  return !!a && !!b && a.tier === b.tier && a.tier < MAX_TIER;
}

const laneOf = (slot: number) => slot % GRID_COLS;

function laneCounts(s: GameState): number[] {
  const counts = new Array(GRID_COLS).fill(0);
  s.board.forEach((t, i) => { if (t) counts[laneOf(i)]++; });
  return counts;
}

/**
 * Empty slot in the lane with the fewest weapons, so free supply covers bare
 * lanes first. Ties go to the topmost slot: supply compacts against the wall
 * instead of scattering tokens into the bottom corners.
 */
export function freeSlot(s: GameState): number {
  const counts = laneCounts(s);
  let best = -1;
  let bestCount = 99;
  for (let i = 0; i < SLOTS; i++) {
    if (s.board[i]) continue;
    if (counts[laneOf(i)] < bestCount) { bestCount = counts[laneOf(i)]; best = i; }
  }
  return best;
}

/**
 * A lane with no token is a bare battlefield position ("빈 자리!"). While any
 * lane is bare and another lane holds a spare gun, move that lane's weakest
 * token over so every position stays armed.
 */
function coverBareLanes(s: GameState, out: SimEvent[]): void {
  for (;;) {
    const counts = laneCounts(s);
    const bare = counts.indexOf(0);
    if (bare < 0) return;
    const donor = counts.indexOf(Math.max(...counts));
    if (counts[donor] < 2) return;
    let from = -1;
    for (let i = donor; i < SLOTS; i += GRID_COLS) {
      if (s.board[i] && (from < 0 || s.board[i]!.tier < s.board[from]!.tier)) from = i;
    }
    const to = bare; // top row of the bare lane
    s.board[to] = s.board[from];
    s.board[from] = null;
    out.push({ type: 'place', slot: to, tier: s.board[to]!.tier });
  }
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

/**
 * Auto-merge must never weaken the wall: it first spreads spare guns over bare
 * lanes, refuses to merge the board below one gun per lane (belt refills
 * count), and among affordable pairs prefers one that leaves no lane bare,
 * then the lowest tier. The result lands in the sparser lane.
 */
export function autoMergeOnce(s: GameState, out: SimEvent[]): boolean {
  coverBareLanes(s, out);
  const tokens = s.board.filter(Boolean).length;
  if (tokens + Math.min(s.belt.length, SLOTS - tokens) <= GRID_COLS) return false;
  const counts = laneCounts(s);
  let from = -1;
  let to = -1;
  let best: number[] | null = null;
  for (let i = 0; i < SLOTS; i++) {
    for (let j = i + 1; j < SLOTS; j++) {
      const a = s.board[i];
      if (!a || !canMerge(a, s.board[j]) || s.seeds < mergeCost(a.tier)) continue;
      const dest = counts[laneOf(i)] <= counts[laneOf(j)] ? i : j;
      const src = dest === i ? j : i;
      const after = [...counts];
      after[laneOf(src)]--;
      // belt tokens drain into the sparsest lanes right after the merge
      const bare = Math.max(0, after.filter((c) => c === 0).length - s.belt.length);
      const score = [bare, a.tier, counts[laneOf(dest)], dest, src];
      const better = !best || score.some((v, k) => v < best![k] && score.slice(0, k).every((u, m) => u === best![m]));
      if (better) { best = score; from = src; to = dest; }
    }
  }
  if (from < 0 || !moveToken(s, from, to, out)) return false;
  coverBareLanes(s, out);
  return true;
}
