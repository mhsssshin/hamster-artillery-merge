import { SAVE_BACKUP_KEY, SAVE_KEY } from '../config';
import { MAX_TIER, SLOTS, TECH, TECH_IDS } from '../game/sim/balance';
import { createRetention, QUEST_POOL, RetentionState } from '../game/sim/retention';
import { createMeta, createRun, GameState, maxShieldFor, Meta, Token } from '../game/sim/state';

export const SAVE_VERSION = 2;

export interface SaveData {
  v: number;
  meta: Meta;
  run: {
    seed: number; wave: number; cleared: number; bossKills: number; seeds: number; shield: number;
    board: (number | 0)[]; belt: number[]; airstrikeWave: number;
  };
  lastSeenAt: number;
  pendingOffline: number;
  settings: { muted: boolean };
  tutorialDone: boolean;
  retention: RetentionState;
}

export interface KeyValueStore { getItem(key: string): string | null; setItem(key: string, value: string): void }

export function serialize(s: GameState, extra: Pick<SaveData, 'lastSeenAt' | 'pendingOffline' | 'settings' | 'tutorialDone' | 'retention'>): SaveData {
  return {
    v: SAVE_VERSION,
    meta: s.meta,
    run: {
      seed: s.seed, wave: s.wave, cleared: s.cleared, bossKills: s.bossKills, seeds: s.seeds, shield: s.shield,
      board: s.board.map((t) => t?.tier ?? 0), belt: s.belt.map((t) => t.tier), airstrikeWave: s.airstrikeWave,
    },
    ...extra,
  };
}

const num = (v: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

const dayKey = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

/** Retention arrived in save v2; older saves get a fresh loop, damaged fields are clamped. */
function migrateRetention(raw: unknown): RetentionState {
  const r = createRetention();
  if (!raw || typeof raw !== 'object') return r;
  const d = raw as Record<string, any>;
  r.supplyDay = Math.floor(num(d.supplyDay, 1, 1, 7));
  r.lastClaimDay = dayKey(d.lastClaimDay);
  r.streak = Math.floor(num(d.streak, 0));
  r.totalClaimDays = Math.floor(num(d.totalClaimDays, 0));
  r.questsDay = dayKey(d.questsDay);
  r.bonusClaimed = !!d.bonusClaimed;
  if (Array.isArray(d.quests)) {
    r.quests = d.quests.slice(0, 3).flatMap((q: any) => {
      const def = QUEST_POOL.find((x) => x.id === q?.id);
      if (!def) return [];
      const target = Math.floor(num(q.target, def.target, 1, 100000));
      return [{
        id: def.id, target,
        progress: Math.floor(num(q.progress, 0, 0, target)),
        reward: Math.floor(num(q.reward, def.reward, 0, 1000000)),
        claimed: !!q.claimed,
      }];
    });
  }
  return r;
}

/** Accept any older or damaged shape and return a valid save, or null if unusable. */
export function migrate(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, any>;
  if (num(data.v, 0) > SAVE_VERSION) return null;
  // v0 kept meta fields at the top level
  const m = data.meta ?? data;
  const meta = createMeta();
  meta.goldenSeeds = num(m.goldenSeeds, 0);
  meta.totalReenlists = num(m.totalReenlists, 0);
  meta.bestWave = num(m.bestWave ?? m.bestWaveEver, 0);
  for (const id of TECH_IDS) meta.tech[id] = Math.floor(num(m.tech?.[id], 0, 0, TECH[id].max));
  const r = data.run ?? {};
  const wave = Math.floor(num(r.wave, 1, 1));
  const cleared = Math.floor(num(r.cleared, wave - 1, 0));
  const tier = (v: unknown) => Math.floor(num(v, 0, 0, MAX_TIER));
  const fresh = createRun(meta, 1);
  return {
    v: SAVE_VERSION,
    meta,
    run: {
      seed: num(r.seed, 1, -0x80000000), wave, cleared,
      bossKills: Math.floor(num(r.bossKills, 0)),
      seeds: Math.floor(num(r.seeds, fresh.seeds)),
      shield: num(r.shield, maxShieldFor(meta, cleared)),
      board: Array.from({ length: SLOTS }, (_, i) => (Array.isArray(r.board) ? tier(r.board[i]) : fresh.board[i]?.tier ?? 0)),
      belt: Array.isArray(r.belt) ? r.belt.map(tier).filter(Boolean).slice(0, 3) : [],
      airstrikeWave: Math.floor(num(r.airstrikeWave, 3)),
    },
    lastSeenAt: num(data.lastSeenAt, 0),
    pendingOffline: Math.floor(num(data.pendingOffline, 0)),
    settings: { muted: !!data.settings?.muted },
    tutorialDone: !!data.tutorialDone,
    retention: migrateRetention(data.retention),
  };
}

export function restore(save: SaveData): GameState {
  const s = createRun(save.meta, (save.run.seed + save.run.wave) | 0);
  s.seed = save.run.seed;
  s.wave = save.run.wave;
  s.cleared = save.run.cleared;
  s.bossKills = save.run.bossKills;
  s.seeds = save.run.seeds;
  s.maxShield = maxShieldFor(save.meta, s.cleared);
  s.shield = save.run.shield > 0 ? Math.min(s.maxShield, save.run.shield) : s.maxShield;
  s.board = save.run.board.map((t): Token | null => (t ? { tier: t, cool: 0 } : null));
  s.belt = save.run.belt.map((t) => ({ tier: t, cool: 0 }));
  s.airstrikeWave = save.run.airstrikeWave;
  return s;
}

export function loadSave(store: KeyValueStore): SaveData | null {
  for (const key of [SAVE_KEY, SAVE_BACKUP_KEY]) {
    try {
      const text = store.getItem(key);
      const save = text ? migrate(JSON.parse(text)) : null;
      if (save) return save;
    } catch {
      // corrupt or unavailable: try the backup
    }
  }
  return null;
}

export function writeSave(store: KeyValueStore, save: SaveData): boolean {
  try {
    const previous = store.getItem(SAVE_KEY);
    if (previous) store.setItem(SAVE_BACKUP_KEY, previous);
    store.setItem(SAVE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}
