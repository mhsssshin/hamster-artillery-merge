// Interstitial gate (docs/ECONOMY_AND_ADS.md §9). Times are seconds since session start.
export interface MidgameContext {
  now: number;
  history: number[]; // times of earlier interstitials
  lastRewardedAt: number | null;
  clearedWave: number;
}

export function midgameAllowed({ now, history, lastRewardedAt, clearedWave }: MidgameContext): boolean {
  if (clearedWave <= 0 || clearedWave % 10 !== 0) return false; // biome boss boundary only
  if (now < 300) return false;
  const last = history[history.length - 1];
  if (last !== undefined && now - last < 180) return false;
  if (lastRewardedAt !== null && now - lastRewardedAt < 60) return false;
  return history.filter((t) => now - t < 900).length < 6;
}
