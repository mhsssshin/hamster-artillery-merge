// Balance bots: 3 player models x N seeds against the pure sim (no DOM, no ads).
// Usage: npm run balance [-- --seeds=50 --cap=1500 --json]
// Targets (IMPROVEMENTS P0-3 / P1-10): first re-enlist (W20 clear) 8-12 min for the
// aiming bot, W5 mini boss around 2:20-2:50, no impossible wave (repeated breaches).
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('=');
  return [k, v ?? true];
}));
const SEEDS = Number(args.seeds ?? 50);
const CAP_S = Number(args.cap ?? 1500); // 25 min hard cap per run

// Compile the sim with the declared typescript devDependency (CJS so extensionless imports resolve).
const buildDir = join(root, 'scripts', '.balance-build');
rmSync(buildDir, { recursive: true, force: true });
mkdirSync(buildDir, { recursive: true });
execFileSync(process.execPath, [
  join(root, 'node_modules', 'typescript', 'bin', 'tsc'),
  '--module', 'commonjs', '--target', 'es2020', '--moduleResolution', 'node',
  '--outDir', buildDir, '--rootDir', join(root, 'src'),
  join(root, 'src', 'game', 'sim', 'tick.ts'),
], { stdio: 'inherit' });
writeFileSync(join(buildDir, 'package.json'), '{"type":"commonjs"}\n'); // repo root is type:module
const require = createRequire(import.meta.url);
const { createMeta, createRun } = require(join(buildDir, 'game', 'sim', 'state.js'));
const { stepRun } = require(join(buildDir, 'game', 'sim', 'tick.js'));
const { canMerge, freeSlot } = require(join(buildDir, 'game', 'sim', 'merge.js'));
const { mergeCost, tokenCost, SLOTS } = require(join(buildDir, 'game', 'sim', 'balance.js'));

const lowest = (s) => s.enemies.filter((e) => e.active && e.y >= 0).sort((a, b) => b.y - a.y)[0];
const laneCount = (s, k) => s.board.filter((t, n) => t && n % 4 === k % 4).length;

/** Lowest affordable merge pair, keeping every lane armed. Returns a move input or null. */
function mergeInput(s) {
  let best = null;
  let tier = 99;
  for (let i = 0; i < SLOTS; i++) {
    for (let j = i + 1; j < SLOTS; j++) {
      const a = s.board[i];
      if (!a || a.tier >= tier || !canMerge(a, s.board[j]) || s.seeds < mergeCost(a.tier)) continue;
      tier = a.tier;
      best = laneCount(s, i) > laneCount(s, j) ? { type: 'move', from: i, to: j } : { type: 'move', from: j, to: i };
    }
  }
  return best;
}

// Bot models. None of them uses ad-gated actions (airstrike/surge/ad shield): pacing must
// hold for a player who never watches an ad. Breach = free retreat, like a real player.
const BOTS = {
  // Reasonable player: aims at the most urgent boulder ~1/s, merges, taps supply, buys T3.
  aim(s) {
    if (s.phase === 'breach') return [{ type: 'breach', choice: 'retreat' }];
    const threat = lowest(s);
    if (threat && s.tick % 60 === 15) return [{ type: 'aim', x: threat.x, y: threat.y }];
    if (s.tick % 30 !== 0) return [];
    const merge = mergeInput(s);
    if (merge) return [merge];
    if (s.tick >= s.tapReadyAt && freeSlot(s) >= 0) return [{ type: 'supplyTap' }];
    if (freeSlot(s) >= 0 && s.seeds >= tokenCost(3) * 2) return [{ type: 'buy', tier: 3 }];
    return [];
  },
  // Idle player: never touches anything (auto supply only). Measures the floor.
  idle(s) {
    return s.phase === 'breach' ? [{ type: 'breach', choice: 'retreat' }] : [];
  },
  // Active player: aims 2/s, merges every affordable pair, taps supply on cooldown,
  // buys the best affordable tier while keeping a merge reserve.
  active(s) {
    if (s.phase === 'breach') return [{ type: 'breach', choice: 'retreat' }];
    const out = [];
    const threat = lowest(s);
    if (threat && s.tick % 30 === 7) out.push({ type: 'aim', x: threat.x, y: threat.y });
    if (s.tick % 30 !== 0) return out;
    const merge = mergeInput(s);
    if (merge) { out.push(merge); return out; }
    if (s.tick >= s.tapReadyAt && freeSlot(s) >= 0) { out.push({ type: 'supplyTap' }); return out; }
    if (freeSlot(s) >= 0) {
      for (let tier = 5; tier >= 1; tier--) {
        if (s.seeds >= tokenCost(tier) + 60) { out.push({ type: 'buy', tier }); break; }
      }
    }
    return out;
  },
};

function runBot(bot, seed) {
  const s = createRun(createMeta(), seed);
  const clearedAt = {};
  const breachesByWave = {};
  let breaches = 0;
  let kills = 0;
  for (let t = 0; t < CAP_S * 60; t++) {
    for (const e of stepRun(s, bot(s))) {
      if (e.type === 'waveClear') clearedAt[e.wave] = s.tick / 60;
      if (e.type === 'kill') kills++;
      if (e.type === 'breach') {
        breaches++;
        breachesByWave[s.wave] = (breachesByWave[s.wave] ?? 0) + 1;
      }
    }
    if (s.cleared >= 20) break;
  }
  return { seed, clearedAt, breaches, breachesByWave, cleared: s.cleared, seconds: s.tick / 60, kills };
}

const pct = (sorted, q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : null);
const fmt = (sec) => (sec == null ? '  --:--' : `${String(Math.floor(sec / 60)).padStart(3)}:${String(Math.round(sec % 60)).padStart(2, '0')}`);

const report = {};
for (const [name, bot] of Object.entries(BOTS)) {
  const runs = Array.from({ length: SEEDS }, (_, i) => runBot(bot, 1000 + i * 7919));
  const times = (wave) => runs.map((r) => r.clearedAt[wave]).filter((v) => v != null).sort((a, b) => a - b);
  const stuck = {};
  for (const r of runs) {
    for (const [wave, n] of Object.entries(r.breachesByWave)) {
      if (n >= 3) stuck[wave] = (stuck[wave] ?? 0) + 1; // same wave breached 3+ times = wall
    }
  }
  report[name] = {
    seeds: SEEDS,
    w5: { reached: times(5).length, p10: pct(times(5), 0.1), median: pct(times(5), 0.5), p90: pct(times(5), 0.9) },
    w10: { reached: times(10).length, p10: pct(times(10), 0.1), median: pct(times(10), 0.5), p90: pct(times(10), 0.9) },
    w20: { reached: times(20).length, p10: pct(times(20), 0.1), median: pct(times(20), 0.5), p90: pct(times(20), 0.9) },
    breachesMedian: pct(runs.map((r) => r.breaches).sort((a, b) => a - b), 0.5),
    breachesMax: Math.max(...runs.map((r) => r.breaches)),
    clearedMedian: pct(runs.map((r) => r.cleared).sort((a, b) => a - b), 0.5),
    wallWaves: stuck,
  };
  const r = report[name];
  console.log(
    `${name.padEnd(6)} W5 ${fmt(r.w5.median)} (p10 ${fmt(r.w5.p10)} p90 ${fmt(r.w5.p90)}, ${r.w5.reached}/${SEEDS})` +
    ` | W10 ${fmt(r.w10.median)} (${r.w10.reached}/${SEEDS})` +
    ` | W20 ${fmt(r.w20.median)} (p10 ${fmt(r.w20.p10)} p90 ${fmt(r.w20.p90)}, ${r.w20.reached}/${SEEDS})` +
    ` | breaches med ${r.breachesMedian} max ${r.breachesMax}` +
    ` | wall waves ${JSON.stringify(r.wallWaves)}`,
  );
}
if (args.json) console.log(JSON.stringify(report, null, 2));
rmSync(buildDir, { recursive: true, force: true });
