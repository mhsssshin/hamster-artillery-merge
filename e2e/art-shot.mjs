// Staged screenshots for art before/after comparison. Usage: node e2e/art-shot.mjs <prefix>
// Run `npm run build` first. Writes e2e/out/<prefix>-{portrait,desktop,arsenal}.png
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const prefix = process.argv[2] ?? 'art';
mkdirSync('e2e/out', { recursive: true });
const server = await preview({ preview: { port: 4181, strictPort: true }, logLevel: 'silent' });
const browser = await chromium.launch();

async function stage(page) {
  await page.goto('http://localhost:4181/');
  await page.waitForFunction(() => window.__ha && !document.getElementById('boot'));
  await page.waitForTimeout(250);
  // older builds gate play behind a start modal; dismiss it if present
  if (await page.evaluate(() => window.__ha.modal() === 'start')) await page.keyboard.press('Enter');
  await page.evaluate(() => window.__ha.dispatch({ type: 'move', from: 1, to: 2 })); // clear the merge hint
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    const s = window.__ha.state();
    [21, 27, 17, 11, 3, 7, 13, 2, 9, 1, 1, 4, 23, 29, 5, 15].forEach((tier, i) => (s.board[i] = tier ? { tier, cool: i * 2 } : null));
    s.wave = 15; s.cleared = 14; s.seeds = 3200; s.phase = 'fight'; s.toSpawn = []; s.shield = s.maxShield = 240;
    const rocks = [['mini', 215, 110], ['roller', 45, 200], ['splitter', 315, 215], ['iron', 120, 170], ['roller', 170, 255], ['roller', 70, 90]];
    s.enemies.forEach((e, i) => {
      const r = rocks[i];
      e.active = !!r;
      if (r) Object.assign(e, { id: 100 + i, kind: r[0], x: r[1], baseX: r[1], y: r[2], vx: 0, sway: 0, pace: 1, age: 0, hp: 1e12, maxHp: 1e12, phase: 0, slowUntil: 0, nextSummon: 1e9, lastHit: 0 });
    });
  });
  await page.waitForTimeout(500);
}

for (const [name, viewport] of [['portrait', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 720 }]]) {
  const page = await browser.newPage({ viewport, locale: 'ko-KR' });
  await stage(page);
  await page.screenshot({ path: `e2e/out/${prefix}-${name}.png` });
  await page.close();
}
// arsenal close-up: every family at three ranks on the desktop grid
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'ko-KR' });
  await stage(page);
  await page.evaluate(() => {
    const s = window.__ha.state();
    [1, 3, 6, 7, 9, 12, 13, 15, 18, 19, 21, 24, 25, 27, 30, 5].forEach((tier, i) => (s.board[i] = { tier, cool: 0 }));
    s.enemies.forEach((e) => (e.active = false));
  });
  await page.waitForTimeout(400);
  const l = await page.evaluate(() => window.__ha.layout());
  const x = Math.min(...l.cells.map((c) => c.x)) - 8;
  const y = Math.min(...l.cells.map((c) => c.y)) - 8;
  const w = Math.max(...l.cells.map((c) => c.x + c.w)) - x + 16;
  const h = Math.max(...l.cells.map((c) => c.y + c.h)) - y + 16;
  await page.screenshot({ path: `e2e/out/${prefix}-arsenal.png`, clip: { x, y, width: w, height: h } });
  await page.close();
}
await browser.close();
await new Promise((r) => server.httpServer.close(r));
console.log(`art shots written: ${prefix}`);
