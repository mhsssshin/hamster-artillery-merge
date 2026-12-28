import { describe, expect, it } from 'vitest';
import {
  dropSeeds, familyOf, goldenSeedGain, mergeCost, offlineSeeds, seedsPerWave, techCost, tokenCost, WEAPON_NAMES, weaponDamage,
} from '../../src/game/sim/balance';
import { buyTech, canPrestige, prestige } from '../../src/game/sim/prestige';
import { midgameAllowed } from '../../src/platform/adRules';
import { newRun } from './helpers';

describe('economy', () => {
  it('matches the documented cost tables', () => {
    expect([1, 2, 3, 4, 5].map(tokenCost)).toEqual([18, 50, 141, 395, 1106]);
    expect([1, 2, 3, 4, 5, 6, 7].map(mergeCost)).toEqual([10, 18, 31, 54, 94, 164, 287]);
  });
  it('matches the documented weapon table', () => {
    expect([1, 3, 5, 6].map(weaponDamage)).toEqual([12, 30, 75, 118]);
    expect(weaponDamage(7)).toBe(233);
    expect([1, 6, 7, 13, 19, 25, 30].map(familyOf)).toEqual(['acorn', 'acorn', 'popcorn', 'walnut', 'chestnut', 'sunflower', 'sunflower']);
  });
  it('names all thirty weapons uniquely', () => {
    expect(WEAPON_NAMES).toHaveLength(30);
    expect(new Set(WEAPON_NAMES.map(([en]) => en)).size).toBe(30);
    expect([WEAPON_NAMES[6][0], WEAPON_NAMES[24][0]]).toEqual(['Dual Popcorn SMG', 'Plasma Sunflower Cannon']);
  });
  it('computes drops and wave income', () => {
    expect(dropSeeds('roller', 10)).toBe(7);
    expect(dropSeeds('boss', 20)).toBe(350);
    expect(seedsPerWave(20)).toBeGreaterThan(seedsPerWave(19));
  });
  it('caps offline earnings at 8 hours and ignores clock rollback', () => {
    expect(offlineSeeds(-5000, 10)).toBe(0);
    expect(offlineSeeds(3600_000 * 8, 20)).toBe(offlineSeeds(3600_000 * 30, 20));
    expect(offlineSeeds(60_000 * 100, 10, 2)).toBeGreaterThan(offlineSeeds(60_000 * 100, 10, 0));
  });
});

describe('prestige', () => {
  it('reproduces the documented golden seed examples', () => {
    expect([[20, 2], [30, 3], [40, 4], [50, 5], [60, 6]].map(([w, b]) => goldenSeedGain(w, b))).toEqual([12, 20, 30, 41, 53]);
    expect(goldenSeedGain(20, 2, 0, true)).toBe(24);
  });
  it('unlocks at wave 20, resets the run and keeps permanent progress', () => {
    const s = newRun();
    s.cleared = 19;
    s.meta.bestWave = 19;
    expect(canPrestige(s)).toBe(false);
    s.cleared = 20;
    s.meta.bestWave = 20;
    s.bossKills = 2;
    s.wave = 21;
    s.seeds = 999;
    expect(prestige(s, false, [])).toBe(true);
    expect(s).toMatchObject({ wave: 1, cleared: 0, bossKills: 0, seeds: 20 });
    expect(s.meta).toMatchObject({ goldenSeeds: 12, totalReenlists: 1, bestWave: 20 });
  });
  it('sells tech with rising cost and applies head start and field kit', () => {
    const s = newRun();
    s.meta.goldenSeeds = 100;
    expect(techCost('firepower', 0)).toBe(2);
    expect(buyTech(s, 'headStart')).toBe(true);
    expect(buyTech(s, 'fieldKit')).toBe(true);
    expect(s.meta.goldenSeeds).toBe(100 - 8 - 1);
    s.cleared = 20;
    s.meta.bestWave = 20;
    prestige(s, false, []);
    expect(s.board[1]!.tier).toBe(2);
    expect(s.seeds).toBe(60);
  });
  it('refuses tech that is maxed or unaffordable', () => {
    const s = newRun();
    expect(buyTech(s, 'autoChip')).toBe(false);
    s.meta.goldenSeeds = 1000;
    expect(buyTech(s, 'autoChip')).toBe(true);
    expect(buyTech(s, 'autoChip')).toBe(false);
  });
});

describe('interstitial rules', () => {
  const base = { now: 400, history: [] as number[], lastRewardedAt: null, clearedWave: 10 };
  it('allows only a biome boss boundary after five minutes', () => {
    expect(midgameAllowed(base)).toBe(true);
    expect(midgameAllowed({ ...base, now: 299 })).toBe(false);
    expect(midgameAllowed({ ...base, clearedWave: 5 })).toBe(false);
  });
  it('honours cooldown, rewarded spacing and the 15 minute cap', () => {
    expect(midgameAllowed({ ...base, history: [300] })).toBe(false);
    expect(midgameAllowed({ ...base, lastRewardedAt: 380 })).toBe(false);
    expect(midgameAllowed({ ...base, now: 1500, history: [700, 880, 1060, 1100, 1120, 1200] })).toBe(false);
  });
});
