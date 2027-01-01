import { describe, expect, it } from 'vitest';
import { SAVE_BACKUP_KEY, SAVE_KEY } from '../../src/config';
import { createRetention } from '../../src/game/sim/retention';
import { loadSave, migrate, restore, serialize, writeSave } from '../../src/platform/storage';
import { newRun } from './helpers';

const memory = () => {
  const map = new Map<string, string>();
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), map };
};
const extra = { lastSeenAt: 123, pendingOffline: 0, settings: { muted: true }, tutorialDone: true, retention: createRetention() };

describe('save', () => {
  it('round-trips a run', () => {
    const s = newRun();
    s.wave = 8; s.cleared = 7; s.seeds = 345; s.belt = [{ tier: 2, cool: 0 }];
    s.meta.tech.firepower = 3;
    const store = memory();
    writeSave(store, serialize(s, extra));
    const loaded = loadSave(store)!;
    const back = restore(loaded);
    expect(back).toMatchObject({ wave: 8, cleared: 7, seeds: 345, maxShield: 170 });
    expect(back.board.map((t) => t?.tier ?? 0)).toEqual(s.board.map((t) => t?.tier ?? 0));
    expect(back.belt).toHaveLength(1);
    expect(back.meta.tech.firepower).toBe(3);
    expect(loaded.settings.muted).toBe(true);
  });
  it('falls back to the backup when the save is corrupt', () => {
    const store = memory();
    writeSave(store, serialize(newRun(), extra));
    writeSave(store, serialize(newRun(), extra));
    store.map.set(SAVE_KEY, '{oops');
    expect(store.map.has(SAVE_BACKUP_KEY)).toBe(true);
    expect(loadSave(store)).not.toBeNull();
  });
  it('migrates the flat v0 shape and clamps bad values', () => {
    const save = migrate({ goldenSeeds: 12, bestWaveEver: 20, tech: { headStart: 99 }, run: { wave: -4, board: [500, 'x'] } })!;
    expect(save.meta).toMatchObject({ goldenSeeds: 12, bestWave: 20 });
    expect(save.meta.tech.headStart).toBe(3);
    expect(save.run.wave).toBe(1);
    expect(save.run.board.slice(0, 2)).toEqual([30, 0]);
  });
  it('grows a 12-slot save to 16 slots, keeping every weapon in place', () => {
    const old = [1, 0, 7, 3, 0, 13, 0, 2, 19, 0, 25, 30];
    const store = memory();
    store.map.set(SAVE_KEY, JSON.stringify({
      v: 1, meta: { goldenSeeds: 4, tech: {} }, run: { seed: 9, wave: 12, cleared: 11, seeds: 77, board: old, belt: [2] }, ...extra,
    }));
    const save = loadSave(store)!;
    expect(save.run.board).toEqual([...old, 0, 0, 0, 0]);
    const s = restore(save);
    expect(s.board).toHaveLength(16);
    expect(s.board.slice(12)).toEqual([null, null, null, null]);
    expect(s.board.map((t) => t?.tier ?? 0).slice(0, 12)).toEqual(old);
    expect(s).toMatchObject({ wave: 12, seeds: 77, aim: null });
    writeSave(store, serialize(s, extra));
    expect(loadSave(store)!.run.board).toHaveLength(16);
  });
  it('gives a v1 save a fresh retention loop and keeps a v2 one', () => {
    const v1 = migrate({ v: 1, meta: {}, run: { wave: 5, board: [] } })!;
    expect(v1.v).toBe(2);
    expect(v1.retention).toMatchObject({ supplyDay: 1, lastClaimDay: '', quests: [] });
    const retention = createRetention();
    retention.supplyDay = 4;
    retention.lastClaimDay = '2027-01-01';
    retention.streak = 3;
    const store = memory();
    writeSave(store, serialize(newRun(), { ...extra, retention }));
    expect(loadSave(store)!.retention).toMatchObject({ supplyDay: 4, lastClaimDay: '2027-01-01', streak: 3 });
    const damaged = migrate({ v: 2, retention: { supplyDay: 99, lastClaimDay: 'x', quests: [{ id: 'nope' }, { id: 'kills', progress: 999, target: 60 }] } })!;
    expect(damaged.retention.supplyDay).toBe(7);
    expect(damaged.retention.lastClaimDay).toBe('');
    expect(damaged.retention.quests).toEqual([{ id: 'kills', target: 60, progress: 60, reward: 120, claimed: false }]);
  });
  it('rejects saves from a newer version and non-objects', () => {
    expect(migrate({ v: 99 })).toBeNull();
    expect(migrate(null)).toBeNull();
    expect(loadSave(memory())).toBeNull();
  });
});
