// D1 retention loop (P1-11): 7-day sunflower supply + 3 daily quests.
// Pure: the caller passes local day keys ('YYYY-MM-DD'); no Date access here.
// Skipping days never resets the supply cycle and never removes progress (no penalty).

export type QuestId = 'kills' | 'merges' | 'waves' | 'buys' | 'supply' | 'boss';
export type QuestEvent = 'kill' | 'merge' | 'waveClear' | 'buy' | 'supplyTap' | 'bossKill';

export interface QuestInstance {
  id: QuestId;
  target: number;
  progress: number;
  reward: number; // seeds, fixed at generation so the claim value never drifts
  claimed: boolean;
}

export interface RetentionState {
  /** Next supply position in the 7-day cycle, 1..7. Advances only when claimed. */
  supplyDay: number;
  lastClaimDay: string; // '' = never claimed
  streak: number; // consecutive claim days, display only; a gap never costs rewards
  totalClaimDays: number;
  questsDay: string; // day the current quest set was generated for
  quests: QuestInstance[];
  bonusClaimed: boolean;
}

export function createRetention(): RetentionState {
  return { supplyDay: 1, lastClaimDay: '', streak: 0, totalClaimDays: 0, questsDay: '', quests: [], bonusClaimed: false };
}

/** Local calendar day key, e.g. '2027-01-01'. The only Date touchpoint, kept at the edge. */
export function dayKeyOf(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

export function previousDayKey(today: string): string {
  const [y, m, d] = today.split('-').map(Number);
  return dayKeyOf(new Date(y, m - 1, d - 1));
}

// ---- 7-day sunflower supply ----

export interface SupplyReward { seeds: number; golden: number }
/** D7 stands in for the squad unlock (P1-6, not built yet): a golden-seed payout instead. */
export const SUPPLY_REWARDS: readonly SupplyReward[] = [
  { seeds: 100, golden: 0 }, { seeds: 150, golden: 0 }, { seeds: 200, golden: 0 },
  { seeds: 300, golden: 0 }, { seeds: 400, golden: 0 }, { seeds: 600, golden: 0 },
  { seeds: 1000, golden: 3 },
];

export const canClaimSupply = (r: RetentionState, today: string) => r.lastClaimDay !== today;
export const supplyReward = (r: RetentionState): SupplyReward => SUPPLY_REWARDS[(r.supplyDay - 1) % 7];

/** Claim today's supply. Returns the reward, or null if already claimed today. */
export function claimSupply(r: RetentionState, today: string): SupplyReward | null {
  if (!canClaimSupply(r, today)) return null;
  const reward = supplyReward(r);
  r.streak = r.lastClaimDay === previousDayKey(today) ? r.streak + 1 : 1;
  r.lastClaimDay = today;
  r.totalClaimDays++;
  r.supplyDay = (r.supplyDay % 7) + 1;
  return reward;
}

// ---- daily quests ----

interface QuestDef { id: QuestId; event: QuestEvent; target: number; reward: number; minBestWave: number }
export const QUEST_POOL: readonly QuestDef[] = [
  { id: 'kills', event: 'kill', target: 60, reward: 120, minBestWave: 0 },
  { id: 'merges', event: 'merge', target: 8, reward: 100, minBestWave: 0 },
  { id: 'waves', event: 'waveClear', target: 3, reward: 100, minBestWave: 0 },
  { id: 'buys', event: 'buy', target: 3, reward: 80, minBestWave: 0 },
  { id: 'supply', event: 'supplyTap', target: 8, reward: 80, minBestWave: 0 },
  { id: 'boss', event: 'bossKill', target: 1, reward: 200, minBestWave: 5 },
];
export const QUEST_BONUS_SEEDS = 250;

/** Deterministic per-day pick: same date + same unlock pool always yields the same 3 quests. */
function hashDay(day: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < day.length; i++) h = Math.imul(h ^ day.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export function generateQuests(today: string, bestWave: number): QuestInstance[] {
  // first-session filter: a brand-new player never gets a quest they cannot finish today
  const pool = QUEST_POOL.filter((q) => bestWave >= q.minBestWave);
  let seed = hashDay(today);
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const picked: QuestDef[] = [];
  const rest = [...pool];
  while (picked.length < 3 && rest.length > 0) picked.push(rest.splice(Math.floor(rand() * rest.length), 1)[0]);
  const scale = 1 + Math.min(20, bestWave) * 0.05; // rewards grow with progress, targets stay daily-sized
  return picked.map((q) => ({
    id: q.id, target: q.target, progress: 0, reward: Math.round(q.reward * scale), claimed: false,
  }));
}

/** Roll the quest set over when the calendar day changes. Returns true if a new set was made. */
export function ensureQuests(r: RetentionState, today: string, bestWave: number): boolean {
  if (r.questsDay === today && r.quests.length === 3) return false;
  r.questsDay = today;
  r.quests = generateQuests(today, bestWave);
  r.bonusClaimed = false;
  return true;
}

const EVENT_OF: Record<QuestId, QuestEvent> = {
  kills: 'kill', merges: 'merge', waves: 'waveClear', buys: 'buy', supply: 'supplyTap', boss: 'bossKill',
};

/** Feed one gameplay event. Returns quests that reached their target with this event. */
export function recordQuestEvent(r: RetentionState, event: QuestEvent, amount = 1): QuestInstance[] {
  const done: QuestInstance[] = [];
  for (const q of r.quests) {
    if (q.claimed || EVENT_OF[q.id] !== event || q.progress >= q.target) continue;
    q.progress = Math.min(q.target, q.progress + amount);
    if (q.progress >= q.target) done.push(q);
  }
  return done;
}

export const questClaimable = (q: QuestInstance) => !q.claimed && q.progress >= q.target;

/** Claim one finished quest. Returns seed reward, or 0 if not claimable. */
export function claimQuest(r: RetentionState, index: number): number {
  const q = r.quests[index];
  if (!q || !questClaimable(q)) return 0;
  q.claimed = true;
  return q.reward;
}

export const bonusClaimable = (r: RetentionState) =>
  !r.bonusClaimed && r.quests.length === 3 && r.quests.every((q) => q.claimed);

/** Claim the all-3 bonus. Returns seed reward, or 0 if not claimable. */
export function claimBonus(r: RetentionState, bestWave: number): number {
  if (!bonusClaimable(r)) return 0;
  r.bonusClaimed = true;
  return Math.round(QUEST_BONUS_SEEDS * (1 + Math.min(20, bestWave) * 0.05));
}

/** HUD next-goal chip: the single most useful thing to point at right now. */
export type NextGoal =
  | { kind: 'supply' }
  | { kind: 'questClaim'; index: number }
  | { kind: 'bonus' }
  | { kind: 'quest'; index: number }
  | { kind: 'boss'; wave: number };

export function nextGoal(r: RetentionState, today: string, wave: number): NextGoal {
  if (canClaimSupply(r, today)) return { kind: 'supply' };
  const claimable = r.quests.findIndex(questClaimable);
  if (claimable >= 0) return { kind: 'questClaim', index: claimable };
  if (bonusClaimable(r)) return { kind: 'bonus' };
  let best = -1;
  let bestRatio = -1;
  r.quests.forEach((q, i) => {
    if (!q.claimed && q.progress / q.target > bestRatio) { bestRatio = q.progress / q.target; best = i; }
  });
  if (best >= 0) return { kind: 'quest', index: best };
  return { kind: 'boss', wave: Math.ceil(wave / 5) * 5 };
}
