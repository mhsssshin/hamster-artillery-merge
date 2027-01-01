// Record real-gameplay preview clips: e2e/out/preview/{landscape,portrait}.webm
// Run `npm run build` first. scripts/make_previews.sh turns these into store MP4s.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const OUT = 'e2e/out/preview';
mkdirSync(OUT, { recursive: true });
const server = await preview({ preview: { port: 4181, strictPort: true }, logLevel: 'silent' });
const browser = await chromium.launch();

async function record(viewport, name) {
  const ctx = await browser.newContext({
    viewport,
    recordVideo: { dir: OUT, size: viewport },
  });
  const page = await ctx.newPage();
  await page.goto('http://localhost:4181/');
  await page.waitForFunction(() => window.__ha && !document.getElementById('boot'));
  await page.waitForTimeout(400);
  // first merge on camera (onboarding twin), then stage a mid-game board
  const layout = await page.evaluate(() => window.__ha.layout());
  const zoom = await page.evaluate(() => window.__ha.zoom());
  const center = (r) => [(r.x + r.w / 2) * zoom, (r.y + r.h / 2) * zoom];
  await page.mouse.move(...center(layout.cells[1]));
  await page.mouse.down();
  await page.mouse.move(...center(layout.cells[2]), { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(900);
  await page.evaluate(() => {
    const s = window.__ha.state();
    [21, 27, 17, 11, 3, 7, 13, 2, 9, 1, 1, 4, 23, 29, 5, 15].forEach((tier, i) => (s.board[i] = tier ? { tier, cool: i * 2 } : null));
    s.wave = 15; s.cleared = 14; s.seeds = 3200; s.phase = 'fight'; s.toSpawn = [];
    s.shield = s.maxShield = 240;
    const rocks = [['mini', 215, 90], ['roller', 45, 180], ['splitter', 315, 200], ['iron', 120, 150], ['roller', 170, 240], ['roller', 70, 70], ['crimson', 270, 120]];
    s.enemies.forEach((e, i) => {
      const r = rocks[i];
      e.active = !!r;
      if (r) Object.assign(e, { id: 100 + i, kind: r[0], x: r[1], baseX: r[1], y: r[2], vx: 0, sway: 0, pace: 0.55, age: 0, hp: 2600, maxHp: 2600, phase: 0, slowUntil: 0, nextSummon: 1e9, lastHit: 0 });
    });
  });
  // aim sweep across the field while guns fire
  const f = layout.field;
  const at = (fx, fy) => [(f.x + f.w * fx) * zoom, (f.y + f.h * fy) * zoom];
  await page.mouse.move(...at(0.2, 0.45));
  await page.mouse.down();
  await page.mouse.move(...at(0.85, 0.3), { steps: 40 });
  await page.waitForTimeout(2600);
  await page.mouse.move(...at(0.3, 0.6), { steps: 30 });
  await page.mouse.up();
  // one more merge on camera
  await page.mouse.move(...center(layout.cells[9]));
  await page.mouse.down();
  await page.mouse.move(...center(layout.cells[10]), { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(4200);
  const video = page.video();
  await ctx.close();
  await video.saveAs(`${OUT}/${name}.webm`);
  console.log(name, 'recorded');
}

await record({ width: 1280, height: 720 }, 'landscape');
await record({ width: 540, height: 810 }, 'portrait');
await browser.close();
await new Promise((r) => server.httpServer.close(r));
