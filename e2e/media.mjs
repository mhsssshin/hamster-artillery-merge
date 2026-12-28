// Hub thumbnails captured from the built game: e2e/out/media/{thumb,wide}.webp
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const OUT = 'e2e/out/media';
mkdirSync(OUT, { recursive: true });
const server = await preview({ preview: { port: 4179, strictPort: true }, logLevel: 'silent' });
const browser = await chromium.launch();

async function capture(viewport, clip, size, name) {
  const page = await browser.newPage({ viewport, locale: 'ko-KR' });
  await page.goto('http://localhost:4179/');
  await page.waitForFunction(() => window.__ha && !document.getElementById('boot'));
  await page.waitForTimeout(200);
  await page.keyboard.press('Enter');
  // finish the tutorial hint, then let the merge toast fade before staging the scene
  await page.evaluate(() => window.__ha.dispatch({ type: 'move', from: 1, to: 2 }));
  await page.waitForTimeout(1600);
  await page.evaluate(() => {
    const s = window.__ha.state();
    [21, 27, 15, 9, 3, 7, 13, 2, 0, 1, 1, 4].forEach((tier, i) => (s.board[i] = tier ? { tier, cool: i * 3 } : null));
    s.wave = 15; s.cleared = 14; s.seeds = 3200; s.phase = 'fight'; s.toSpawn = []; s.shield = s.maxShield = 240;
    const rocks = [['mini', 1, 180, 95], ['roller', 0, 45, 200], ['splitter', 3, 315, 215], ['iron', 2, 225, 250], ['roller', 1, 135, 275]];
    s.enemies.forEach((e, i) => {
      const r = rocks[i];
      e.active = !!r;
      if (r) Object.assign(e, { id: 100 + i, kind: r[0], lane: r[1], x: r[2], y: r[3], hp: 1e12, maxHp: 1e12, phase: 0, slowUntil: 0, nextSummon: 1e9, lastHit: 0 });
    });
  });
  await page.waitForTimeout(330);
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

await capture({ width: 860, height: 560 }, { x: 10, y: 62, width: 480, height: 480 }, [480, 480], 'thumb');
await capture({ width: 1280, height: 720 }, { x: 0, y: 0, width: 1280, height: 720 }, [1280, 720], 'wide');
await browser.close();
await new Promise((r) => server.httpServer.close(r));
console.log('media written');
