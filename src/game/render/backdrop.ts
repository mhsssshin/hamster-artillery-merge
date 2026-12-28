// Layered battlefield backdrops: sky, far silhouettes, mid props, lane ground. Static layers are cached.
import { INK } from './art';

type Ctx = CanvasRenderingContext2D;
interface Theme { sky: [string, string]; far: string; far2: string; ground: [string, string]; path: string; wall: string; wall2: string }

const THEMES: Theme[] = [
  { sky: ['#6FC3FF', '#FFF1C8'], far: '#9CCF7A', far2: '#B9DD92', ground: ['#A8CF6B', '#7FAE4E'], path: '#D9C189', wall: '#D9A854', wall2: '#B98638' },
  { sky: ['#3F8EF5', '#CDEBFF'], far: '#D8D2C2', far2: '#B9C79A', ground: ['#B9C47C', '#8C9A58'], path: '#CDB794', wall: '#B87F49', wall2: '#8E5B30' },
  { sky: ['#7A3E8E', '#FFB26B'], far: '#B4533F', far2: '#CF7048', ground: ['#D98B55', '#B0643C'], path: '#E3AB76', wall: '#A8543A', wall2: '#80382A' },
  { sky: ['#8FB8FF', '#E9E2FF'], far: '#A9C1E3', far2: '#CBDDF4', ground: ['#E8F4FF', '#BCD6EE'], path: '#D3E6F8', wall: '#8FC4E8', wall2: '#5F93BE' },
  { sky: ['#14103A', '#4B3A8C'], far: '#2E2660', far2: '#3E3378', ground: ['#4A3F7E', '#2C2556'], path: '#62559C', wall: '#7C6BC4', wall2: '#52429A' },
];

interface Layers { key: string; back: HTMLCanvasElement; mid: HTMLCanvasElement }
const cached = new Map<number, Layers>();

function canvas(w: number, h: number, scale: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  const ctx = c.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  return [c, ctx];
}

function blob(ctx: Ctx, fill: string, line: number, path: () => void): void {
  ctx.beginPath();
  path();
  ctx.fillStyle = fill;
  ctx.fill();
  if (line) { ctx.strokeStyle = 'rgba(43,33,24,.55)'; ctx.lineWidth = line; ctx.stroke(); }
}
const circle = (ctx: Ctx, x: number, y: number, r: number, fill: string, line = 0) => blob(ctx, fill, line, () => ctx.arc(x, y, r, 0, Math.PI * 2));

function prop(ctx: Ctx, biome: number, x: number, y: number, s: number, i: number): void {
  if (biome === 0) {
    blob(ctx, '#4E9A45', 0, () => ctx.rect(x - s * 0.06, y - s, s * 0.12, s));
    circle(ctx, x - s * 0.2, y - s * 0.4, s * 0.15, '#5DBB63', 1);
    for (let k = 0; k < 10; k++) {
      const a = (k * Math.PI) / 5;
      blob(ctx, '#FFC93C', 1, () => ctx.ellipse(x + Math.cos(a) * s * 0.28, y - s + Math.sin(a) * s * 0.28, s * 0.17, s * 0.09, a, 0, Math.PI * 2));
    }
    circle(ctx, x, y - s, s * 0.19, '#8A5A2E', 1.5);
  } else if (biome === 1) {
    blob(ctx, '#8A5A2E', 1, () => ctx.rect(x - s * 0.08, y - s * 0.55, s * 0.16, s * 0.55));
    circle(ctx, x, y - s * 0.8, s * 0.4, '#5C9E45', 1.5);
    circle(ctx, x - s * 0.1, y - s * 0.92, s * 0.22, '#78BB58');
    for (const [dx, dy] of [[-0.2, -0.75], [0.18, -0.68], [0.06, -0.98]]) circle(ctx, x + dx * s, y + dy * s, s * 0.07, '#E5483C', 1);
  } else if (biome === 2) {
    const h = s * (0.9 + (i % 3) * 0.15);
    blob(ctx, '#3F7D4E', 1.5, () => { ctx.roundRect(x - s * 0.11, y - h, s * 0.22, h, s * 0.11); });
    blob(ctx, '#3F7D4E', 1.5, () => { ctx.roundRect(x + s * 0.1, y - h * 0.7, s * 0.24, s * 0.13, s * 0.06); });
    blob(ctx, '#3F7D4E', 1.5, () => { ctx.roundRect(x + s * 0.24, y - h * 0.95, s * 0.12, h * 0.34, s * 0.06); });
  } else if (biome === 3) {
    for (let k = 0; k < 3; k++) {
      const top = y - s * (1.15 - k * 0.25);
      blob(ctx, k % 2 ? '#3E7F78' : '#4C9389', 1.2, () => { ctx.moveTo(x, top); ctx.lineTo(x + s * (0.2 + k * 0.1), top + s * 0.42); ctx.lineTo(x - s * (0.2 + k * 0.1), top + s * 0.42); ctx.closePath(); });
    }
    circle(ctx, x, y - s * 1.12, s * 0.07, '#fff');
  } else {
    const col = i % 2 ? '#7FE3FF' : '#C9A3FF';
    blob(ctx, col, 1.5, () => { ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.18, y - s * 0.6); ctx.lineTo(x + s * 0.12, y); ctx.lineTo(x - s * 0.12, y); ctx.lineTo(x - s * 0.18, y - s * 0.6); ctx.closePath(); });
    blob(ctx, 'rgba(255,255,255,.5)', 0, () => { ctx.moveTo(x, y - s * 0.92); ctx.lineTo(x - s * 0.1, y - s * 0.6); ctx.lineTo(x - s * 0.05, y - s * 0.1); ctx.closePath(); });
  }
}

function build(biome: number, w: number, h: number, scale: number): Layers {
  const t = THEMES[biome];
  const horizon = h * 0.34;
  const [back, b] = canvas(w, h, scale);
  const sky = b.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, t.sky[0]); sky.addColorStop(1, t.sky[1]);
  b.fillStyle = sky;
  b.fillRect(0, 0, w, horizon + 2);
  if (biome === 4) for (let i = 0; i < 60; i++) circle(b, (i * 137.5) % w, (i * 53.3) % horizon, 0.6 + (i % 3) * 0.5, '#FFF7C2');
  else circle(b, w * 0.78, horizon * 0.42, Math.min(w, h) * 0.06, biome === 2 ? '#FFD98A' : '#FFF4B8');
  // far silhouettes, two ridges
  for (const [color, lift, step, phase] of [[t.far2, 0.34, 0.31, 0.4], [t.far, 0.2, 0.23, 2]] as const) {
    blob(b, color, 1, () => {
      b.moveTo(-10, horizon + 4);
      for (let x = -10; x <= w + w * step; x += w * step) {
        const peak = horizon - horizon * lift * (1 + 0.45 * Math.sin((x / w) * 9 + phase));
        if (biome === 2) { b.lineTo(x, peak); b.lineTo(x + w * step * 0.55, peak); b.lineTo(x + w * step * 0.7, horizon); }
        else if (biome === 3 || biome === 1) { b.lineTo(x, peak - 6); b.lineTo(x + w * step * 0.5, horizon - 4); }
        else b.quadraticCurveTo(x + w * step * 0.5, peak - 14, x + w * step, horizon - 6);
      }
      b.lineTo(w + 10, horizon + 4);
    });
  }
  // lane ground
  const ground = b.createLinearGradient(0, horizon, 0, h);
  ground.addColorStop(0, t.ground[0]); ground.addColorStop(1, t.ground[1]);
  b.fillStyle = ground;
  b.fillRect(0, horizon, w, h - horizon);
  // one open trampled field: rocks come from anywhere, so there are no lanes
  b.globalAlpha = 0.75;
  blob(b, t.path, 0, () => { b.moveTo(w * 0.22, horizon); b.lineTo(w * 0.78, horizon); b.lineTo(w * 1.06, h); b.lineTo(-w * 0.06, h); b.closePath(); });
  b.globalAlpha = 0.35;
  for (let i = 0; i < 9; i++) {
    const y = horizon + (h - horizon) * (0.12 + ((i * 0.37) % 0.8));
    blob(b, t.ground[1], 0, () => b.ellipse(w * (0.12 + ((i * 0.23) % 0.76)), y, w * 0.09, h * 0.018, 0, 0, Math.PI * 2));
  }
  b.globalAlpha = 1;
  for (let i = 0; i < 45; i++) {
    const x = (i * 89.7) % w;
    const y = horizon + 8 + ((i * 47.3) % (h - horizon - 16));
    circle(b, x, y, 1.5 + (i % 3), 'rgba(43,33,24,.14)');
  }

  // mid props live along the horizon and the two side edges
  const [mid, m] = canvas(w + 24, h, scale);
  const s = Math.max(18, Math.min(52, w * 0.11));
  for (let i = 0; i < 8; i++) prop(m, biome, 12 + (w * (i + 0.5)) / 8 + Math.sin(i * 5) * 12, horizon + 8 + Math.cos(i * 3) * 6, s * (0.7 + (i % 3) * 0.16), i);
  for (let i = 0; i < 3; i++) {
    const y = horizon + (h - horizon) * (0.3 + i * 0.26);
    prop(m, biome, 8, y, s * 0.8, i);
    prop(m, biome, w + 16, y + 18, s * 0.8, i + 1);
  }
  return { key: `${w}x${h}@${scale}`, back, mid };
}

export function drawBackdrop(ctx: Ctx, biome: number, x: number, y: number, w: number, h: number, time: number, scale: number): void {
  let layers = cached.get(biome);
  if (!layers || layers.key !== `${w}x${h}@${scale}`) cached.set(biome, (layers = build(biome, w, h, scale)));
  ctx.drawImage(layers.back, x, y, w, h);
  // drifting clouds / snow
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * (biome === 4 ? 0.25 : 0.85);
  for (let i = 0; i < 3; i++) {
    const cx = x + (((i * w) / 3 + time * (6 + i * 3)) % (w + 120)) - 60;
    const cy = y + h * (0.06 + i * 0.05);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 30, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 12, cy - 7, 15, 11, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 12, cy - 4, 13, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = alpha;
  ctx.drawImage(layers.mid, x - 12 + Math.sin(time * 0.35) * 5, y, w + 24, h);
  if (biome === 3 || biome === 2) {
    ctx.fillStyle = biome === 3 ? 'rgba(255,255,255,.85)' : 'rgba(255,214,150,.6)';
    for (let i = 0; i < 24; i++) {
      const px = x + ((i * 61 + time * (biome === 3 ? 18 : 70)) % w);
      const py = y + ((i * 97 + time * (biome === 3 ? 34 : 6)) % h);
      ctx.beginPath(); ctx.arc(px, py, 1 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** Foreground bunker: planks and sandbags along the bottom of the field. */
export function drawBunker(ctx: Ctx, biome: number, x: number, y: number, w: number, h: number): void {
  const t = THEMES[biome];
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  ctx.fillStyle = t.wall2;
  ctx.fillRect(x, y + h * 0.35, w, h * 0.65);
  ctx.strokeRect(x, y + h * 0.35, w, h * 0.65);
  const bag = Math.max(34, w / 9);
  for (let i = 0; i <= w / bag; i++) {
    const bw = Math.min(bag, w - i * bag);
    if (bw < 8) break;
    ctx.fillStyle = t.wall;
    ctx.beginPath();
    ctx.roundRect(x + i * bag, y + h * 0.22, bw, h * 0.42, h * 0.2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.35)';
    ctx.fillRect(x + i * bag + 6, y + h * 0.28, Math.max(0, bw - 14), 3);
  }
}
