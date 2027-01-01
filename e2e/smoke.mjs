// Browser smoke test on the built game: 6 viewports, layout overlap/clip checks, 4×4 drag merge, field aiming,
// modals, reload and 12-slot save migration.
// Run `npm run build` first.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const OUT = 'e2e/out';
mkdirSync(OUT, { recursive: true });
const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'silent' });
const url = 'http://localhost:4179/';
const browser = await chromium.launch();
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };

const overlaps = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
for (const [width, height] of [[390, 844], [844, 390], [1280, 720], [360, 640], [667, 375], [370, 208]]) {
  const tag = `${width}x${height}`;
  const page = await browser.newPage({ viewport: { width, height } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(url);
  await page.waitForFunction(() => window.__ha && !document.getElementById('boot'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${tag}-start.png` });

  const l = await page.evaluate(() => window.__ha.layout());
  // layout rects are in game units; small embeds are drawn scaled down
  const zoom = await page.evaluate(() => window.__ha.zoom());
  const center = (r) => [(r.x + r.w / 2) * zoom, (r.y + r.h / 2) * zoom];
  const blocks = { pause: l.pause, title: l.title, shield: l.shield, mute: l.mute, field: l.field, strip: l.strip };
  l.cells.forEach((c, i) => (blocks[`cell${i}`] = c));
  l.controls.forEach((c, i) => (blocks[`control${i}`] = c));
  if (l.hint) blocks.hint = l.hint;
  const names = Object.keys(blocks);
  for (let i = 0; i < names.length; i++) {
    const a = blocks[names[i]];
    check(a.x >= 0 && a.y >= 0 && a.x + a.w <= width / zoom + 0.5 && a.y + a.h <= height / zoom + 0.5, `${tag}: ${names[i]} is clipped`);
    for (let j = i + 1; j < names.length; j++) check(!overlaps(a, blocks[names[j]]), `${tag}: ${names[i]} overlaps ${names[j]}`);
  }
  check(!overlaps(l.face, l.bomb), `${tag}: face overlaps bomb`);
  for (const i of [0, 1, 2, 3]) check(l.controls[i].h >= 48 && l.controls[i].w >= 48, `${tag}: control ${i} is under 48px`);
  check(l.cells.length === 16, `${tag}: ${l.cells.length} merge cells`);
  check(l.cells[0].w >= 44, `${tag}: cell is only ${l.cells[0].w} units`);
  const within = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
  for (const k of ['face', 'bomb', 'aimReset']) check(within(l[k], l.field), `${tag}: ${k} leaves the field`);
  check(!overlaps(l.bomb, l.aimReset) && !overlaps(l.face, l.aimReset), `${tag}: aim reset overlaps`);
  console.log(`${tag}: cell ${Math.round(l.cells[0].w * zoom)}px, field ${Math.round(l.field.w * zoom)}x${Math.round(l.field.h * zoom)}px`);

  const clickHit = async (id) => {
    const hit = await page.evaluate((x) => window.__ha.hits().find((h) => h.id === x), id);
    if (!hit) return check(false, `${tag}: button ${id} missing`);
    await page.mouse.click(...center(hit.rect));
    await page.waitForTimeout(150);
  };

  // no title screen: a first session is already playing, with no popup
  check(await page.evaluate(() => window.__ha.modal()) === null, `${tag}: first session opened a modal`);
  // drag the first twin onto the second
  const before = await page.evaluate(() => window.__ha.state().board.map((t) => t?.tier ?? 0));
  const [from, to] = [1, 2];
  check(before[from] === 1 && before[to] === 1, `${tag}: opening board is ${before}`);
  await page.mouse.move(...center(l.cells[from]));
  await page.mouse.down();
  await page.mouse.move(...center(l.cells[to]), { steps: 8 });
  await page.waitForTimeout(100);
  if (width === 390) await page.screenshot({ path: `${OUT}/${tag}-drag.png` });
  await page.mouse.up();
  check(await page.evaluate(() => window.__ha.state().board[2]?.tier === 2), `${tag}: drag merge failed`);

  // the last cell takes a dragged weapon too
  await page.mouse.move(...center(l.cells[2]));
  await page.mouse.down();
  await page.mouse.move(...center(l.cells[15]), { steps: 8 });
  await page.mouse.up();
  check(await page.evaluate(() => window.__ha.state().board[15]?.tier === 2), `${tag}: drag to cell 16 failed`);

  // tap and drag on the battlefield aim every gun; the button returns to straight ahead
  const at = (fx, fy) => [(l.field.x + l.field.w * fx) * zoom, (l.field.y + l.field.h * fy) * zoom];
  await page.mouse.click(...at(0.25, 0.55));
  const tapped = await page.evaluate(() => window.__ha.state().aim);
  check(tapped && Math.abs(tapped.x - 90) < 3, `${tag}: tap aim ${JSON.stringify(tapped)}`);
  await page.mouse.move(...at(0.3, 0.5));
  await page.mouse.down();
  await page.mouse.move(...at(0.8, 0.35), { steps: 6 });
  await page.mouse.up();
  const dragged = await page.evaluate(() => window.__ha.state().aim);
  check(dragged && Math.abs(dragged.x - 288) < 3, `${tag}: drag aim ${JSON.stringify(dragged)}`);
  await page.waitForTimeout(100);
  await clickHit('aimReset');
  check(await page.evaluate(() => window.__ha.state().aim === null), `${tag}: aim reset failed`);
  await page.mouse.click(...at(0.7, 0.45));

  // mid game: a richer board a few waves in
  await page.evaluate(() => {
    const s = window.__ha.state();
    [8, 14, 20, 26, 3, 5, 0, 2, 1, 0, 0, 1, 4, 10, 16, 0].forEach((tier, i) => (s.board[i] = tier ? { tier, cool: 0 } : null));
    s.wave = 10; s.cleared = 9; s.seeds = 2400; s.enemies.forEach((e) => (e.active = false)); s.toSpawn = ['boss']; s.phase = 'fight'; s.spawnWait = 1;
    s.board.forEach((t) => t && (t.tier = Math.min(t.tier, 5)));
  });
  await page.waitForTimeout(5200);
  await page.screenshot({ path: `${OUT}/${tag}-boss.png` });

  // HUD next-goal chip opens the daily supply/quest modal; claiming pays out once
  await clickHit('dailyChip');
  check(await page.evaluate(() => window.__ha.modal()) === 'daily', `${tag}: daily did not open from chip`);
  await page.screenshot({ path: `${OUT}/${tag}-daily.png` });
  const seedsBefore = await page.evaluate(() => window.__ha.state().seeds);
  await clickHit('claimSupply');
  check(await page.evaluate(() => window.__ha.state().seeds) === seedsBefore + 100, `${tag}: supply claim did not pay 100`);
  check(await page.evaluate(() => window.__ha.retention().supplyDay) === 2, `${tag}: supply cycle did not advance`);
  await clickHit('close');

  for (const [button, modal] of [['shop', 'shop'], ['academy', 'academy'], ['pause', 'pause']]) {
    await clickHit(button);
    check(await page.evaluate(() => window.__ha.modal()) === modal, `${tag}: ${modal} did not open`);
    await page.screenshot({ path: `${OUT}/${tag}-${modal}.png` });
    await clickHit('close');
  }

  // breach and free retreat
  await page.evaluate(() => { window.__ha.state().shield = 0; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/${tag}-breach.png` });
  await clickHit('retreat');
  check(await page.evaluate(() => window.__ha.state().phase !== 'breach' && window.__ha.state().shield > 0), `${tag}: retreat failed`);

  // ad stub revive, breached in the middle of a fight
  await page.waitForFunction(() => window.__ha.state().phase === 'fight');
  await page.evaluate(() => { window.__ha.state().shield = 0; });
  await page.waitForTimeout(300);
  await clickHit('adShield');
  await page.waitForTimeout(900);
  check(await page.evaluate(() => window.__ha.state().phase === 'fight' && window.__ha.state().shield > 0), `${tag}: ad stub revive failed`);

  // families evolved all the way, then reload keeps the board
  await page.evaluate(() => {
    const s = window.__ha.state();
    [1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 30].forEach((tier, i) => (s.board[i] = tier ? { tier, cool: 0 } : null));
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${tag}-arsenal.png` });
  const saved = await page.evaluate(() => { window.__ha.save(); return JSON.stringify(window.__ha.state().board.map((t) => t?.tier ?? 0)); });
  await page.reload();
  await page.waitForFunction(() => window.__ha && !document.getElementById('boot'));
  check(await page.evaluate(() => JSON.stringify(window.__ha.state().board.map((t) => t?.tier ?? 0))) === saved, `${tag}: board not restored`);

  // re-enlist through the UI (supply already claimed today, so no return modal)
  await page.waitForTimeout(200);
  check(await page.evaluate(() => window.__ha.modal()) === null, `${tag}: unexpected modal after reload`);
  await page.evaluate(() => { const s = window.__ha.state(); s.cleared = 20; s.meta.bestWave = 20; s.bossKills = 2; });
  await clickHit('academy');
  await clickHit('openPrestige');
  await page.screenshot({ path: `${OUT}/${tag}-prestige.png` });
  await clickHit('prestigePlain');
  check(await page.evaluate(() => window.__ha.state().meta.goldenSeeds === 12 && window.__ha.state().wave === 1), `${tag}: re-enlist failed`);
  await clickHit('tech_firepower');
  check(await page.evaluate(() => window.__ha.state().meta.tech.firepower === 1), `${tag}: tech purchase failed`);
  await clickHit('close');

  // offline earnings modal after 3 hours away
  await page.evaluate(() => {
    const key = 'hamster_artillery_save_v1';
    const data = JSON.parse(localStorage.getItem(key));
    data.lastSeenAt = Date.now() - 3 * 3600_000;
    data.run.cleared = 10;
    sessionStorage.setItem('seed', JSON.stringify(data));
    // stop the running page from overwriting the edit on unload
    Storage.prototype.setItem = () => {};
    localStorage.removeItem(`${key}_bak`);
    localStorage.removeItem(key);
  });
  await page.addInitScript(() => {
    const seed = sessionStorage.getItem('seed');
    if (seed) { localStorage.setItem('hamster_artillery_save_v1', seed); sessionStorage.removeItem('seed'); }
  });
  await page.reload();
  await page.waitForFunction(() => window.__ha && !document.getElementById('boot'));
  await page.waitForTimeout(200);
  check(await page.evaluate(() => window.__ha.modal()) === 'offline', `${tag}: offline modal missing`);
  await page.screenshot({ path: `${OUT}/${tag}-offline.png` });
  await clickHit('openDaily');
  check(await page.evaluate(() => window.__ha.modal()) === 'daily', `${tag}: daily did not open from return modal`);
  await clickHit('close');

  // a save from the 12-slot version loads into the 4×4 board
  const legacy = [1, 0, 7, 3, 0, 13, 0, 2, 19, 0, 25, 30];
  await page.evaluate((board) => {
    const data = { v: 1, meta: { tech: {} }, run: { seed: 5, wave: 1, cleared: 0, seeds: 0, board, belt: [] }, lastSeenAt: 0, settings: {}, tutorialDone: true };
    sessionStorage.setItem('seed', JSON.stringify(data));
    // the running page must not overwrite it while unloading
    Storage.prototype.setItem = () => {};
    localStorage.removeItem('hamster_artillery_save_v1_bak');
    localStorage.removeItem('hamster_artillery_save_v1');
  }, legacy);
  await page.reload();
  await page.waitForFunction(() => window.__ha && !document.getElementById('boot'));
  const migrated = await page.evaluate(() => window.__ha.state().board.map((t) => t?.tier ?? 0));
  check(JSON.stringify(migrated) === JSON.stringify([...legacy, 0, 0, 0, 0]), `${tag}: legacy save became ${migrated}`);

  check(errors.length === 0, `${tag}: console errors ${errors.join(' | ')}`);
  await page.close();
}

await browser.close();
await new Promise((r) => server.httpServer.close(r));
if (failures.length) {
  console.error(failures.join('\n'));
  process.exit(1);
}
console.log('smoke OK: 6 viewports');
