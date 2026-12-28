// Browser smoke test on the built game: 3 viewports, layout overlap/clip checks, drag merge, modals, reload.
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

  const clickHit = async (id) => {
    const hit = await page.evaluate((x) => window.__ha.hits().find((h) => h.id === x), id);
    if (!hit) return check(false, `${tag}: button ${id} missing`);
    await page.mouse.click(...center(hit.rect));
    await page.waitForTimeout(150);
  };

  await clickHit('start');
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

  // mid game: a richer board a few waves in
  await page.evaluate(() => {
    const s = window.__ha.state();
    [8, 14, 20, 26, 3, 5, 0, 2, 1, 0, 0, 1].forEach((tier, i) => (s.board[i] = tier ? { tier, cool: 0 } : null));
    s.wave = 10; s.cleared = 9; s.seeds = 2400; s.enemies.forEach((e) => (e.active = false)); s.toSpawn = []; s.phase = 'countdown'; s.phaseTicks = 1;
    s.board.forEach((t) => t && (t.tier = Math.min(t.tier, 5)));
  });
  await page.waitForTimeout(5200);
  await page.screenshot({ path: `${OUT}/${tag}-boss.png` });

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
    [1, 7, 13, 19, 25, 30, 9, 16, 0, 0, 22, 28].forEach((tier, i) => (s.board[i] = tier ? { tier, cool: 0 } : null));
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${tag}-arsenal.png` });
  const saved = await page.evaluate(() => { window.__ha.save(); return JSON.stringify(window.__ha.state().board.map((t) => t?.tier ?? 0)); });
  await page.reload();
  await page.waitForFunction(() => window.__ha && !document.getElementById('boot'));
  check(await page.evaluate(() => JSON.stringify(window.__ha.state().board.map((t) => t?.tier ?? 0))) === saved, `${tag}: board not restored`);

  // re-enlist through the UI
  await page.waitForTimeout(200);
  await clickHit('start');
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
  await clickHit('start');
  check(await page.evaluate(() => window.__ha.modal()) === 'offline', `${tag}: offline modal missing`);
  await page.screenshot({ path: `${OUT}/${tag}-offline.png` });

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
