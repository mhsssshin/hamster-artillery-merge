// Hub thumbnails captured from the built game: e2e/out/media/{thumb,wide}.webp
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const OUT = 'e2e/out/media';
mkdirSync(OUT, { recursive: true });
const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'silent' });
const browser = await chromium.launch();

async function capture(viewport, pickClip, size, name) {
  const page = await browser.newPage({ viewport, locale: 'ko-KR' });
  await page.goto('http://localhost:4179/');
  await page.waitForFunction(() => window.__ha && !document.getElementById('boot'));
  await page.waitForTimeout(200);
  await page.keyboard.press('Enter');
  // finish the tutorial hint, then let the toasts fade before staging the scene
  await page.evaluate(() => window.__ha.dispatch({ type: 'move', from: 1, to: 2 }));
  await page.waitForTimeout(3200);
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
  await page.waitForTimeout(420);
  const clip = pickClip(await page.evaluate(() => window.__ha.layout()));
  const shot = await page.screenshot({ clip });
  const data = await page.evaluate(async ([src, w, h]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${src}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0, w, h);
    if (w === h) {
      // title on the square tile, like the other hub games
      g.font = '900 58px "Trebuchet MS", system-ui, sans-serif';
      g.textAlign = 'center';
      g.lineJoin = 'round';
      g.lineWidth = 12;
      g.strokeStyle = '#2B2118';
      g.fillStyle = '#FFC93C';
      ['HAMSTER', 'ARTILLERY'].forEach((word, i) => {
        g.strokeText(word, w / 2, 100 + i * 60, w - 30);
        g.fillText(word, w / 2, 100 + i * 60, w - 30);
      });
    }
    return c.toDataURL('image/webp', 0.86).split(',')[1];
  }, [shot.toString('base64'), ...size]);
  writeFileSync(`${OUT}/${name}.webp`, Buffer.from(data, 'base64'));
  await page.close();
}

// the square tile is cut from the bottom of the battlefield, so the gunners stay in frame
const square = ({ field }) => {
  const side = Math.floor(Math.min(field.w, field.h));
  return { x: field.x + (field.w - side) / 2, y: field.y + field.h - side, width: side, height: side };
};
await capture({ width: 860, height: 560 }, square, [480, 480], 'thumb');
await capture({ width: 1280, height: 720 }, () => ({ x: 0, y: 0, width: 1280, height: 720 }), [1280, 720], 'wide');
await browser.close();
await new Promise((r) => server.httpServer.close(r));
console.log('media written');
