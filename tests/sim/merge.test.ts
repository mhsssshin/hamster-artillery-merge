import { describe, expect, it } from 'vitest';
import { GRID_COLS, GRID_ROWS, MAX_TIER, mergeCost, SLOTS, tokenCost } from '../../src/game/sim/balance';
import type { SimEvent } from '../../src/game/sim/events';
import { autoMergeOnce, buyToken, giveToken, moveToken } from '../../src/game/sim/merge';
import { newRun } from './helpers';

const token = (tier: number) => ({ tier, cool: 0 });

describe('merge', () => {
  it('plays on a 4×4 board of 16 slots', () => {
    const s = newRun();
    expect([GRID_COLS, GRID_ROWS, SLOTS, s.board.length]).toEqual([4, 4, 16, 16]);
    s.board.fill(null);
    for (let i = 0; i < 16; i++) giveToken(s, 1, []);
    expect(s.board.every(Boolean)).toBe(true);
    expect(s.belt).toHaveLength(0);
    s.seeds = 100;
    expect(moveToken(s, 0, 15, [])).toBe(true);
    expect(s.board[15]!.tier).toBe(2);
    expect(s.board[0]).toBeNull();
    expect(moveToken(s, 15, 16, [])).toBe(false);
  });
  it('merges two equal tiers and charges mergeCost', () => {
    const s = newRun();
    s.seeds = 100;
    const out: SimEvent[] = [];
    expect(moveToken(s, 1, 2, out)).toBe(true);
    expect(s.board[1]).toBeNull();
    expect(s.board[2]!.tier).toBe(2);
    expect(s.seeds).toBe(100 - mergeCost(1));
    expect(out[0]).toMatchObject({ type: 'merge', tier: 2, evolved: false });
  });
  it('rejects a merge without enough seeds and leaves the board alone', () => {
    const s = newRun();
    s.seeds = 0;
    const out: SimEvent[] = [];
    expect(moveToken(s, 1, 2, out)).toBe(false);
    expect(s.board[1]!.tier).toBe(1);
    expect(out[0]).toMatchObject({ type: 'deny', reason: 'seeds', need: 10 });
  });
  it('swaps different tiers and moves into empty slots for free', () => {
    const s = newRun();
    s.board[2] = token(3);
    moveToken(s, 1, 2, []);
    expect([s.board[1]!.tier, s.board[2]!.tier]).toEqual([3, 1]);
    moveToken(s, 1, 8, []);
    expect(s.board[1]).toBeNull();
    expect(s.board[8]!.tier).toBe(3);
  });
  it('never goes past the last tier and flags family evolution', () => {
    const s = newRun();
    s.seeds = 1e15;
    s.board[1] = token(MAX_TIER);
    s.board[2] = token(MAX_TIER);
    moveToken(s, 1, 2, []);
    expect(s.board[1]!.tier).toBe(MAX_TIER);
    s.board[1] = token(6);
    s.board[2] = token(6);
    const out: SimEvent[] = [];
    moveToken(s, 1, 2, out);
    expect(out[0]).toMatchObject({ type: 'merge', tier: 7, evolved: true });
  });
  it('sends overflow to the belt, then to seeds, and refills from the belt', () => {
    const s = newRun();
    for (let i = 0; i < SLOTS; i++) s.board[i] = token(1);
    for (let i = 0; i < 3; i++) giveToken(s, 1, []);
    expect(s.belt).toHaveLength(3);
    const seeds = s.seeds;
    giveToken(s, 1, []);
    expect(s.seeds).toBe(seeds + 9);
    s.seeds = 100;
    moveToken(s, 0, 1, []);
    expect(s.board[0]).not.toBeNull();
    expect(s.belt).toHaveLength(2);
  });
  it('sells only T1–T5 in the shop', () => {
    const s = newRun();
    s.seeds = 100000;
    expect(buyToken(s, 6, [])).toBe(false);
    expect(buyToken(s, 5, [])).toBe(true);
    expect(s.seeds).toBe(100000 - tokenCost(5));
  });
  it('auto-merges the lowest pair first', () => {
    const s = newRun();
    s.seeds = 1000;
    s.board[4] = token(4);
    s.board[5] = token(3);
    s.board[6] = token(3);
    s.board[7] = token(5);
    autoMergeOnce(s, []);
    expect(s.board.filter((t) => t?.tier === 2)).toHaveLength(1);
    expect(s.board.filter((t) => t?.tier === 3)).toHaveLength(2);
  });
  it('supply covers bare lanes first and compacts against the wall', () => {
    const s = newRun(); // tokens in lanes 1 and 2, top row
    giveToken(s, 1, []);
    giveToken(s, 1, []);
    expect(s.board[0]?.tier).toBe(1); // bare lane 0, top row — not a bottom corner
    expect(s.board[3]?.tier).toBe(1); // bare lane 3 next
    expect(s.board.slice(4).every((t) => t === null)).toBe(true);
  });
  it('auto-merge spreads spare guns over bare lanes instead of stacking one lane', () => {
    const s = newRun();
    s.board.fill(null);
    s.board[1] = token(6);
    s.board[9] = token(5); // lane 1 stacked, lanes 0 and 2 bare
    s.board[11] = token(4);
    autoMergeOnce(s, []);
    expect(s.board[0]?.tier).toBe(5); // weakest spare covers lane 0
    expect(s.board[9]).toBeNull();
    expect([0, 1, 3].every((c) => s.board.some((t, i) => t && i % 4 === c))).toBe(true);
  });
  it('auto-merge never merges the board below one gun per lane', () => {
    const s = newRun();
    s.seeds = 100000;
    s.board.fill(null);
    s.board[0] = token(1);
    s.board[1] = token(1);
    s.board[2] = token(2);
    s.board[3] = token(3);
    expect(autoMergeOnce(s, [])).toBe(false);
    expect(s.board.filter(Boolean)).toHaveLength(4);
  });
  it('auto-merge prefers a pair that leaves no lane bare over a lower pair', () => {
    const s = newRun();
    s.seeds = 100000;
    s.board.fill(null);
    s.board[0] = token(1); // sole gun of lane 0
    s.board[1] = token(1); // sole gun of lane 1 — merging these bares a lane
    s.board[2] = token(2); // same-lane pair in lane 2, which keeps a spare
    s.board[6] = token(2);
    s.board[10] = token(5);
    s.board[3] = token(4);
    expect(autoMergeOnce(s, [])).toBe(true);
    expect(s.board.filter((t) => t?.tier === 1)).toHaveLength(2); // low pair untouched
    expect(s.board.filter((t) => t?.tier === 3)).toHaveLength(1); // same-lane pair merged
    expect([0, 1, 2, 3].every((c) => s.board.some((t, i) => t && i % 4 === c))).toBe(true);
  });
});
