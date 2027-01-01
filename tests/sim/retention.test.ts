import { describe, expect, it } from 'vitest';
import {
  bonusClaimable, canClaimSupply, claimBonus, claimQuest, claimSupply, createRetention,
  dayKeyOf, ensureQuests, generateQuests, nextGoal, previousDayKey, questClaimable,
  recordQuestEvent, SUPPLY_REWARDS,
} from '../../src/game/sim/retention';

describe('7-day sunflower supply', () => {
  it('claims once per day and advances the cycle', () => {
    const r = createRetention();
    expect(canClaimSupply(r, '2027-01-01')).toBe(true);
    expect(claimSupply(r, '2027-01-01')).toEqual(SUPPLY_REWARDS[0]);
    expect(claimSupply(r, '2027-01-01')).toBeNull();
    expect(r).toMatchObject({ supplyDay: 2, streak: 1, totalClaimDays: 1 });
    expect(claimSupply(r, '2027-01-02')).toEqual(SUPPLY_REWARDS[1]);
    expect(r.streak).toBe(2);
  });
  it('never penalises skipping days: the cycle position is kept', () => {
    const r = createRetention();
    claimSupply(r, '2027-01-01');
    claimSupply(r, '2027-01-02');
    // a week away: next claim is still D3, only the display streak restarts
    expect(claimSupply(r, '2027-01-10')).toEqual(SUPPLY_REWARDS[2]);
    expect(r).toMatchObject({ supplyDay: 4, streak: 1, totalClaimDays: 3 });
  });
  it('wraps after D7 with its golden payout', () => {
    const r = createRetention();
    for (let d = 1; d <= 7; d++) claimSupply(r, `2027-01-0${d}`);
    expect(r.supplyDay).toBe(1);
    expect(SUPPLY_REWARDS[6].golden).toBeGreaterThan(0);
    expect(claimSupply(r, '2027-01-08')).toEqual(SUPPLY_REWARDS[0]);
  });
  it('handles month boundaries for the streak', () => {
    expect(previousDayKey('2027-02-01')).toBe('2027-01-31');
    expect(previousDayKey('2027-01-01')).toBe('2026-12-31');
    expect(dayKeyOf(new Date(2027, 0, 5))).toBe('2027-01-05');
    const r = createRetention();
    claimSupply(r, '2027-01-31');
    claimSupply(r, '2027-02-01');
    expect(r.streak).toBe(2);
  });
});

describe('daily quests', () => {
  it('generates the same 3 quests for the same date', () => {
    expect(generateQuests('2027-01-01', 10)).toEqual(generateQuests('2027-01-01', 10));
    const ids = generateQuests('2027-01-01', 10).map((q) => q.id);
    expect(new Set(ids).size).toBe(3);
  });
  it('never gives a first-session player the boss quest', () => {
    for (let d = 1; d <= 28; d++) {
      const day = `2027-02-${String(d).padStart(2, '0')}`;
      expect(generateQuests(day, 0).map((q) => q.id)).not.toContain('boss');
    }
  });
  it('rolls over on a new day and keeps progress within a day', () => {
    const r = createRetention();
    expect(ensureQuests(r, '2027-01-01', 0)).toBe(true);
    r.quests[0].progress = 5;
    expect(ensureQuests(r, '2027-01-01', 0)).toBe(false);
    expect(r.quests[0].progress).toBe(5);
    expect(ensureQuests(r, '2027-01-02', 0)).toBe(true);
    expect(r.quests.every((q) => q.progress === 0 && !q.claimed)).toBe(true);
    expect(r.bonusClaimed).toBe(false);
  });
  it('tracks progress, claims once, and pays the all-3 bonus', () => {
    const r = createRetention();
    ensureQuests(r, '2027-01-01', 10);
    const eventOf = { kills: 'kill', merges: 'merge', waves: 'waveClear', buys: 'buy', supply: 'supplyTap', boss: 'bossKill' } as const;
    for (const q of r.quests) {
      const done = recordQuestEvent(r, eventOf[q.id], q.target);
      expect(done).toContain(q);
      expect(questClaimable(q)).toBe(true);
    }
    expect(bonusClaimable(r)).toBe(false); // rewards must be claimed first
    const rewards = r.quests.map((_, i) => claimQuest(r, i));
    expect(rewards.every((v) => v > 0)).toBe(true);
    expect(claimQuest(r, 0)).toBe(0); // no double claim
    expect(bonusClaimable(r)).toBe(true);
    expect(claimBonus(r, 10)).toBeGreaterThan(0);
    expect(claimBonus(r, 10)).toBe(0);
  });
  it('does not count progress past the target or after claiming', () => {
    const r = createRetention();
    ensureQuests(r, '2027-01-01', 0);
    const q = r.quests[0];
    const eventOf = { kills: 'kill', merges: 'merge', waves: 'waveClear', buys: 'buy', supply: 'supplyTap', boss: 'bossKill' } as const;
    recordQuestEvent(r, eventOf[q.id], q.target + 50);
    expect(q.progress).toBe(q.target);
    claimQuest(r, 0);
    expect(recordQuestEvent(r, eventOf[q.id], 10)).toEqual([]);
  });
});

describe('next-goal chip', () => {
  it('points at supply, then quest rewards, then progress, then the boss', () => {
    const r = createRetention();
    ensureQuests(r, '2027-01-01', 0);
    expect(nextGoal(r, '2027-01-01', 3)).toEqual({ kind: 'supply' });
    claimSupply(r, '2027-01-01');
    expect(nextGoal(r, '2027-01-01', 3).kind).toBe('quest');
    r.quests[1].progress = r.quests[1].target;
    expect(nextGoal(r, '2027-01-01', 3)).toEqual({ kind: 'questClaim', index: 1 });
    r.quests.forEach((q, i) => { q.progress = q.target; claimQuest(r, i); });
    expect(nextGoal(r, '2027-01-01', 3)).toEqual({ kind: 'bonus' });
    claimBonus(r, 0);
    expect(nextGoal(r, '2027-01-01', 3)).toEqual({ kind: 'boss', wave: 5 });
  });
});
