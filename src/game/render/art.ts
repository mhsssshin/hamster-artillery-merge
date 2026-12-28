// Procedural cartoon art: ink outline, sticker rim, three-tone shading. Sprites are cached.
import type { EnemyKind, Family } from '../sim/balance';

export const INK = '#2B2118';
export const CREAM = '#FFF3D6';
export const YELLOW = '#FFC93C';
export type Expr = 'idle' | 'fire' | 'reload' | 'hyped' | 'panic' | 'victory';
type Ctx = CanvasRenderingContext2D;

export const FAMILY_STYLE: Record<Family, { fur: string; shade: string; light: string; accent: string; ring: string }> = {
  acorn: { fur: '#F6D98A', shade: '#E2B55C', light: '#FFF0BE', accent: '#A8672F', ring: '#C98A45' },
  popcorn: { fur: '#F2A65A', shade: '#D57F38', light: '#FFC98E', accent: '#FF6B4A', ring: '#FF8A5C' },
  walnut: { fur: '#C9D4E0', shade: '#97A9BF', light: '#EDF3F8', accent: '#7A4E2D', ring: '#9B6A44' },
  chestnut: { fur: '#C98F5F', shade: '#A06A40', light: '#E5B489', accent: '#B4382E', ring: '#C4493C' },
  sunflower: { fur: '#FFF1D6', shade: '#E8CFA0', light: '#FFFFFF', accent: '#2FA6A0', ring: '#FFC93C' },
};

const cache = new Map<string, HTMLCanvasElement>();
const SPRITE = 192;

export function sprite(key: string, draw: (ctx: Ctx) => void, size = SPRITE): HTMLCanvasElement {
  let c = cache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d')!;
    ctx.scale(size / 100, size / 100);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    draw(ctx);
    cache.set(key, c);
  }
  return c;
}

const ellipse = (p: Path2D, x: number, y: number, rx: number, ry: number) => {
  p.moveTo(x + rx, y);
  p.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
};

/** Outline-then-fill gives one clean contour around overlapping parts. */
function sticker(ctx: Ctx, parts: Path2D[], fill: string, rim = true): void {
  if (rim) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 11;
    for (const p of parts) ctx.stroke(p);
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  for (const p of parts) ctx.stroke(p);
  ctx.fillStyle = fill;
  for (const p of parts) ctx.fill(p);
}

function shape(ctx: Ctx, fill: string, build: (p: Path2D) => void, line = 2.6): void {
  const p = new Path2D();
  build(p);
  ctx.fillStyle = fill;
  ctx.fill(p);
  if (line > 0) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = line;
    ctx.stroke(p);
  }
}

function stroke(ctx: Ctx, color: string, width: number, build: (p: Path2D) => void): void {
  const p = new Path2D();
  build(p);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(p);
}

function star(p: Path2D, x: number, y: number, r: number, inner = 0.45, points = 5): void {
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2;
    const d = i % 2 ? r * inner : r;
    if (i) p.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    else p.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  p.closePath();
}

function face(ctx: Ctx, expr: Expr, blink: boolean): void {
  // muzzle
  shape(ctx, '#FFFBF0', (p) => ellipse(p, 50, 57, 17, 12), 0);
  // blush
  ctx.globalAlpha = expr === 'hyped' || expr === 'victory' ? 0.85 : 0.55;
  shape(ctx, '#FF8FA3', (p) => { ellipse(p, 23, 57, 7, 4.5); ellipse(p, 77, 57, 7, 4.5); }, 0);
  ctx.globalAlpha = 1;

  const eyes = [36, 64];
  eyes.forEach((x, i) => {
    if (blink || expr === 'victory') {
      stroke(ctx, INK, 3, (p) => { p.moveTo(x - 6, 47); p.quadraticCurveTo(x, blink ? 50 : 39, x + 6, 47); });
    } else if (expr === 'fire' && i === 0) {
      stroke(ctx, INK, 3, (p) => { p.moveTo(x - 6, 42); p.lineTo(x + 4, 46); p.lineTo(x - 6, 50); });
    } else if (expr === 'hyped') {
      shape(ctx, INK, (p) => ellipse(p, x, 45, 7.5, 8.5), 0);
      shape(ctx, '#FFE266', (p) => star(p, x, 45, 6), 0);
    } else if (expr === 'panic') {
      shape(ctx, '#fff', (p) => ellipse(p, x, 45, 7.5, 8.5));
      shape(ctx, INK, (p) => ellipse(p, x, 46, 2.6, 2.6), 0);
    } else {
      shape(ctx, INK, (p) => ellipse(p, x, 45, 6, 7.5), 0);
      shape(ctx, '#fff', (p) => { ellipse(p, x + 2, 42, 2.4, 2.6); ellipse(p, x - 2, 48.5, 1.2, 1.2); }, 0);
    }
  });

  // brows
  const brow: Record<Expr, [number, number]> = { idle: [34, 34], fire: [33, 38], reload: [31, 33], hyped: [29, 31], panic: [37, 32], victory: [31, 33] };
  const [inner, outer] = [brow[expr][1], brow[expr][0]];
  stroke(ctx, INK, 2.4, (p) => {
    p.moveTo(29, outer); p.lineTo(41, inner);
    p.moveTo(71, outer); p.lineTo(59, inner);
  });

  shape(ctx, '#E8788A', (p) => { p.moveTo(46.5, 52); p.lineTo(53.5, 52); p.lineTo(50, 56); p.closePath(); }, 1.6);

  if (expr === 'idle') {
    stroke(ctx, INK, 2.2, (p) => { p.moveTo(43, 59); p.quadraticCurveTo(46.5, 64, 50, 59); p.quadraticCurveTo(53.5, 64, 57, 59); });
  } else if (expr === 'panic') {
    shape(ctx, '#5A2430', (p) => ellipse(p, 50, 64, 6, 6));
    shape(ctx, '#8FD3FF', (p) => { p.moveTo(82, 28); p.quadraticCurveTo(90, 42, 82, 43); p.quadraticCurveTo(75, 42, 82, 28); });
  } else {
    shape(ctx, '#5A2430', (p) => { p.moveTo(42, 59); p.quadraticCurveTo(50, expr === 'fire' ? 70 : 75, 58, 59); p.closePath(); });
    shape(ctx, '#fff', (p) => p.rect(46, 59, 8, 4.5), 1.4);
  }
}

function headgear(ctx: Ctx, family: Family): void {
  const c = FAMILY_STYLE[family].accent;
  if (family === 'acorn') {
    shape(ctx, c, (p) => { p.moveTo(24, 29); p.bezierCurveTo(24, 3, 76, 3, 76, 29); p.quadraticCurveTo(50, 22, 24, 29); }, 3);
    stroke(ctx, 'rgba(43,33,24,.45)', 1.4, (p) => { for (let x = 32; x <= 68; x += 9) { p.moveTo(x - 4, 14); p.lineTo(x + 4, 24); p.moveTo(x + 4, 14); p.lineTo(x - 4, 24); } });
    stroke(ctx, INK, 4, (p) => { p.moveTo(50, 10); p.quadraticCurveTo(52, 3, 59, 3); });
  } else if (family === 'popcorn') {
    shape(ctx, '#B8552F', (p) => { p.moveTo(17, 34); p.bezierCurveTo(19, 2, 81, 2, 83, 34); p.quadraticCurveTo(50, 20, 17, 34); }, 3);
    shape(ctx, '#B8552F', (p) => { ellipse(p, 16, 38, 7, 12); ellipse(p, 84, 38, 7, 12); });
    for (const x of [39, 61]) {
      shape(ctx, c, (p) => ellipse(p, x, 22, 10, 9), 2.6);
      shape(ctx, '#BFE6FF', (p) => ellipse(p, x, 22, 6, 5.5), 1.4);
      shape(ctx, '#fff', (p) => ellipse(p, x + 2, 20, 2, 2), 0);
    }
  } else if (family === 'walnut') {
    shape(ctx, c, (p) => { p.moveTo(20, 31); p.bezierCurveTo(14, 8, 36, 2, 50, 9); p.bezierCurveTo(64, 2, 86, 8, 80, 31); p.quadraticCurveTo(50, 24, 20, 31); }, 3);
    stroke(ctx, 'rgba(43,33,24,.55)', 1.8, (p) => { p.moveTo(50, 9); p.quadraticCurveTo(46, 17, 50, 26); p.moveTo(32, 13); p.quadraticCurveTo(39, 18, 31, 25); p.moveTo(68, 13); p.quadraticCurveTo(61, 18, 69, 25); });
  } else if (family === 'chestnut') {
    shape(ctx, '#7A3B22', (p) => { for (let i = 0; i < 7; i++) { const x = 25 + i * 8; p.moveTo(x - 4, 20); p.lineTo(x + 1, 3 + Math.abs(3 - i) * 2); p.lineTo(x + 5, 20); p.closePath(); } }, 2);
    shape(ctx, c, (p) => { p.moveTo(20, 30); p.bezierCurveTo(22, 6, 78, 4, 84, 24); p.quadraticCurveTo(52, 20, 20, 30); }, 3);
    shape(ctx, YELLOW, (p) => star(p, 36, 18, 6));
  } else {
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i * Math.PI) / 8;
      shape(ctx, YELLOW, (p) => p.ellipse(50 + Math.cos(a) * 30, 27 + Math.sin(a) * 19, 9, 4.6, a, 0, Math.PI * 2), 2);
    }
    shape(ctx, '#7A4E2D', (p) => ellipse(p, 50, 13, 9, 7));
    stroke(ctx, c, 4.5, (p) => { p.moveTo(22, 31); p.quadraticCurveTo(50, 19, 78, 31); });
  }
}

export function drawHamster(ctx: Ctx, family: Family, expr: Expr, earFlop: number, blink: boolean): void {
  const s = FAMILY_STYLE[family];
  const parts: Path2D[] = [];
  const add = (fn: (p: Path2D) => void) => { const p = new Path2D(); fn(p); parts.push(p); };
  add((p) => p.ellipse(22, 22 + earFlop * 2, 12, 12 - earFlop, -0.5 - earFlop * 0.18, 0, Math.PI * 2));
  add((p) => p.ellipse(78, 22 + earFlop * 2, 12, 12 - earFlop, 0.5 + earFlop * 0.18, 0, Math.PI * 2));
  add((p) => ellipse(p, 50, 73, 28, 21));
  add((p) => ellipse(p, 50, 44, 32, 27));
  add((p) => ellipse(p, 26, 55, 18, 15));
  add((p) => ellipse(p, 74, 55, 18, 15));
  sticker(ctx, parts, s.fur);

  const clip = new Path2D();
  for (const p of parts) clip.addPath(p);
  ctx.save();
  ctx.clip(clip);
  shape(ctx, s.shade, (p) => { p.moveTo(92, 30); p.bezierCurveTo(96, 75, 70, 98, 12, 92); p.lineTo(100, 100); p.closePath(); }, 0);
  shape(ctx, s.light, (p) => { p.ellipse(33, 31, 14, 8, -0.6, 0, Math.PI * 2); }, 0);
  shape(ctx, '#FFF8E8', (p) => ellipse(p, 50, 78, 17, 14), 0);
  stroke(ctx, s.shade, 2, (p) => { p.moveTo(45, 27); p.lineTo(47, 34); p.moveTo(50, 25); p.lineTo(50, 33); p.moveTo(55, 27); p.lineTo(53, 34); });
  ctx.restore();
  shape(ctx, '#FF9FB0', (p) => { ellipse(p, 20, 21 + earFlop * 2, 5, 5.5); ellipse(p, 80, 21 + earFlop * 2, 5, 5.5); }, 0);

  face(ctx, expr, blink);
  headgear(ctx, family);

  // scarf and paws
  shape(ctx, s.accent, (p) => { p.moveTo(28, 68); p.quadraticCurveTo(50, 80, 72, 68); p.lineTo(70, 75); p.quadraticCurveTo(50, 87, 30, 75); p.closePath(); });
  for (const x of [33, 67]) {
    shape(ctx, s.light, (p) => ellipse(p, x, 82, 8, 7), 2.8);
    stroke(ctx, INK, 1.4, (p) => { p.moveTo(x - 2.5, 84); p.lineTo(x - 2.5, 88); p.moveTo(x + 2.5, 84); p.lineTo(x + 2.5, 88); });
  }
  shape(ctx, s.fur, (p) => { ellipse(p, 36, 93, 9, 5); ellipse(p, 64, 93, 9, 5); }, 2.8);
}

export function hamsterSprite(family: Family, expr: Expr, earFlop = 0, blink = false): HTMLCanvasElement {
  return sprite(`h|${family}|${expr}|${earFlop}|${blink}`, (ctx) => {
    ctx.translate(50, 50); ctx.scale(0.9, 0.9); ctx.translate(-50, -50);
    drawHamster(ctx, family, expr, earFlop, blink);
  });
}

/** Weapon pointing up, grip at the bottom centre. `stage` 0..5 grows with tier inside a family. */
export function weaponSprite(family: Family, stage: number): HTMLCanvasElement {
  return sprite(`w|${family}|${stage}`, (ctx) => {
    const w = 1 + stage * 0.07;
    const top = 34 - stage * 4;
    const barrel = (x: number, width: number, color: string, shine: string) => {
      shape(ctx, color, (p) => p.roundRect(x - width / 2, top, width, 78 - top, 5), 4);
      shape(ctx, shine, (p) => p.rect(x - width / 2 + 3, top + 4, width * 0.2, 66 - top), 0);
    };
    if (family === 'acorn') {
      barrel(50, 17 * w, '#C98A45', '#F0BE7C');
      shape(ctx, '#E8B45E', (p) => { p.moveTo(40, top); p.quadraticCurveTo(50, top - 26, 60, top); p.closePath(); }, 4);
      shape(ctx, '#8A5426', (p) => p.roundRect(38, top - 2, 24, 8, 4), 3);
    } else if (family === 'popcorn') {
      for (const x of [33, 67]) {
        barrel(x, 16 * w, '#FFF8E8', '#fff');
        stroke(ctx, '#FF5A4E', 4, (p) => { p.moveTo(x + 2, top + 10); p.lineTo(x + 2, 74); });
        shape(ctx, '#FFE9A8', (p) => { ellipse(p, x - 6, top, 7, 7); ellipse(p, x + 6, top + 1, 7, 7); ellipse(p, x, top - 6, 8, 8); }, 2.4);
      }
    } else if (family === 'walnut') {
      for (const x of [38, 62, 50]) barrel(x, 11 * w, '#8D97A8', '#D5DCE8');
      shape(ctx, '#9B6A44', (p) => ellipse(p, 50, 64, 22 * w, 15), 4);
      stroke(ctx, INK, 2, (p) => { p.moveTo(50, 50); p.quadraticCurveTo(44, 64, 50, 78); });
      shape(ctx, '#5B5E73', (p) => p.roundRect(31, top + 8, 38, 7, 3), 3);
    } else if (family === 'chestnut') {
      barrel(50, 30 * w, '#8E3B2B', '#C46652');
      for (let i = 0; i < 5; i++) {
        const y = top + 10 + i * 9;
        shape(ctx, '#C4493C', (p) => { p.moveTo(36, y); p.lineTo(24, y + 3); p.lineTo(36, y + 7); p.closePath(); p.moveTo(64, y); p.lineTo(76, y + 3); p.lineTo(64, y + 7); p.closePath(); }, 2.4);
      }
      shape(ctx, '#3A2218', (p) => ellipse(p, 50, top + 2, 18 * w, 7), 4);
    } else {
      barrel(50, 22 * w, '#2FA6A0', '#8FE6E0');
      for (let i = 0; i < 6 + stage; i++) {
        const a = (i * Math.PI * 2) / (6 + stage);
        shape(ctx, YELLOW, (p) => p.ellipse(50 + Math.cos(a) * 19, top + Math.sin(a) * 19, 10, 5, a, 0, Math.PI * 2), 2.4);
      }
      shape(ctx, '#7A4E2D', (p) => ellipse(p, 50, top, 14, 14), 3.4);
      shape(ctx, '#FF7BE5', (p) => ellipse(p, 50, top, 7, 7), 0);
      shape(ctx, '#fff', (p) => ellipse(p, 52, top - 2, 3, 3), 0);
    }
    if (stage >= 2) shape(ctx, YELLOW, (p) => p.roundRect(37, 56, 26, 6, 3), 2.4);
    if (stage >= 4) shape(ctx, '#fff', (p) => star(p, 50, 71, 7), 2.4);
  });
}

const ROCK: Record<EnemyKind, [string, string, string]> = {
  roller: ['#8C8FA3', '#62657B', '#B9BCCB'],
  pebble: ['#A29C97', '#77716D', '#CDC8C2'],
  splitter: ['#848F86', '#5C6760', '#B2BCB3'],
  iron: ['#6F7891', '#474E66', '#B4BDD6'],
  crimson: ['#9A6B72', '#6D454E', '#C79AA0'],
  frost: ['#A9C4D8', '#7594AE', '#E4F3FF'],
  star: ['#6B6496', '#453F6C', '#A49CD4'],
  mini: ['#5F5A86', '#3D3960', '#9089B8'],
  boss: ['#4C4574', '#2E2950', '#7F76AE'],
};

export function boulderSprite(kind: EnemyKind, variant: number, phase = 0): HTMLCanvasElement {
  return sprite(`r|${kind}|${variant}|${phase}`, (ctx) => {
    const [base, dark, light] = ROCK[kind];
    let seed = variant * 977 + kind.length * 131 + 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const n = kind === 'boss' ? 12 : kind === 'pebble' ? 7 : 9;
    const pts: [number, number][] = Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const r = 38 + rand() * 8;
      return [50 + Math.cos(a) * r, 50 + Math.sin(a) * r];
    });
    const outline = new Path2D();
    pts.forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)));
    outline.closePath();
    sticker(ctx, [outline], base, false);
    ctx.save();
    ctx.clip(outline);
    shape(ctx, dark, (p) => { p.moveTo(100, 20); p.lineTo(62, 56); p.lineTo(50, 74); p.lineTo(14, 80); p.lineTo(10, 100); p.lineTo(100, 100); p.closePath(); }, 0);
    shape(ctx, light, (p) => { p.moveTo(16, 34); p.lineTo(38, 12); p.lineTo(62, 14); p.lineTo(48, 32); p.lineTo(28, 42); p.closePath(); }, 0);
    stroke(ctx, 'rgba(43,33,24,.5)', 1.6, (p) => { p.moveTo(48, 32); p.lineTo(62, 56); p.lineTo(88, 52); p.moveTo(28, 42); p.lineTo(30, 66); p.lineTo(50, 74); });
    ctx.restore();

    const crack = (x: number, y: number) => stroke(ctx, INK, 2.2, (p) => { p.moveTo(x, y); p.lineTo(x + 7, y + 9); p.lineTo(x + 3, y + 16); p.lineTo(x + 11, y + 25); });
    crack(58 + variant * 3, 16);
    if (kind === 'splitter') {
      shape(ctx, '#5DBB63', (p) => { ellipse(p, 34, 18, 16, 8); ellipse(p, 52, 13, 13, 7); ellipse(p, 68, 22, 9, 6); }, 2.4);
      shape(ctx, '#8EDC8A', (p) => ellipse(p, 36, 15, 7, 3), 0);
    } else if (kind === 'iron') {
      shape(ctx, '#C9D4E0', (p) => p.roundRect(8, 44, 84, 13, 4), 3);
      shape(ctx, '#474E66', (p) => { for (const x of [20, 40, 60, 80]) ellipse(p, x, 50.5, 3, 3); }, 0);
    } else if (kind === 'crimson') {
      stroke(ctx, '#FF5A4E', 4, (p) => { p.moveTo(24, 26); p.lineTo(44, 48); p.lineTo(38, 70); p.moveTo(44, 48); p.lineTo(70, 62); });
    } else if (kind === 'frost') {
      shape(ctx, '#fff', (p) => { p.moveTo(14, 36); p.quadraticCurveTo(50, -6, 86, 36); for (let x = 76; x >= 24; x -= 13) { p.lineTo(x, 44); p.lineTo(x - 6, 30); } p.closePath(); }, 2.6);
    } else if (kind === 'star') {
      shape(ctx, '#FFE266', (p) => star(p, 36, 34, 10), 2.4);
      shape(ctx, '#C9B8FF', (p) => star(p, 66, 62, 7), 2);
    } else if (kind === 'mini' || kind === 'boss') {
      const r = phase ? 22 : 13;
      const glow = ctx.createRadialGradient(50, 50, 2, 50, 50, r + 14);
      glow.addColorStop(0, '#E9DDFF'); glow.addColorStop(0.5, 'rgba(139,92,246,.95)'); glow.addColorStop(1, 'rgba(139,92,246,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(50, 50, r + 14, 0, Math.PI * 2); ctx.fill();
      shape(ctx, '#B794FF', (p) => { p.moveTo(50, 50 - r); p.lineTo(50 + r * 0.8, 50); p.lineTo(50, 50 + r); p.lineTo(50 - r * 0.8, 50); p.closePath(); }, 3);
      shape(ctx, '#fff', (p) => ellipse(p, 46, 44, 3, 5), 0);
      if (phase) { crack(20, 30); crack(70, 58); crack(34, 66); }
    }
    // grumpy eyes make the threat readable
    if (kind !== 'pebble') {
      const y = kind === 'mini' || kind === 'boss' ? 28 : 47;
      for (const x of [37, 63]) {
        shape(ctx, '#fff', (p) => ellipse(p, x, y, 6.5, 6), 2.2);
        shape(ctx, INK, (p) => ellipse(p, x + (x < 50 ? 1.5 : -1.5), y + 1, 2.8, 3.2), 0);
      }
      stroke(ctx, INK, 3.6, (p) => { p.moveTo(28, y - 10); p.lineTo(44, y - 5); p.moveTo(72, y - 10); p.lineTo(56, y - 5); });
    }
  });
}

export type IconName = 'seed' | 'gold' | 'pause' | 'sound' | 'mute' | 'shop' | 'supply' | 'auto' | 'school' | 'bomb' | 'shield' | 'close';

export function iconSprite(name: IconName): HTMLCanvasElement {
  return sprite(`i|${name}`, (ctx) => {
    const seed = (fill: string, stripe: string) => {
      shape(ctx, fill, (p) => { p.moveTo(50, 6); p.bezierCurveTo(92, 38, 88, 92, 50, 94); p.bezierCurveTo(12, 92, 8, 38, 50, 6); }, 8);
      stroke(ctx, stripe, 7, (p) => { p.moveTo(50, 24); p.lineTo(50, 80); p.moveTo(33, 42); p.quadraticCurveTo(30, 60, 36, 76); p.moveTo(67, 42); p.quadraticCurveTo(70, 60, 64, 76); });
    };
    if (name === 'seed') seed('#5A4632', '#FFF3D6');
    else if (name === 'gold') seed('#FFC93C', '#FFF7C2');
    else if (name === 'pause') shape(ctx, INK, (p) => { p.roundRect(24, 18, 18, 64, 6); p.roundRect(58, 18, 18, 64, 6); }, 0);
    else if (name === 'sound' || name === 'mute') {
      shape(ctx, INK, (p) => { p.moveTo(12, 36); p.lineTo(30, 36); p.lineTo(52, 16); p.lineTo(52, 84); p.lineTo(30, 64); p.lineTo(12, 64); p.closePath(); }, 0);
      stroke(ctx, INK, 8, (p) => {
        if (name === 'sound') { p.moveTo(64, 34); p.quadraticCurveTo(76, 50, 64, 66); p.moveTo(76, 22); p.quadraticCurveTo(98, 50, 76, 78); }
        else { p.moveTo(64, 36); p.lineTo(90, 64); p.moveTo(90, 36); p.lineTo(64, 64); }
      });
    } else if (name === 'shop') {
      shape(ctx, '#FFF8E8', (p) => p.roundRect(20, 46, 60, 42, 6), 7);
      shape(ctx, '#FF5A4E', (p) => { p.moveTo(10, 44); p.lineTo(22, 16); p.lineTo(78, 16); p.lineTo(90, 44); p.closePath(); }, 7);
      shape(ctx, '#8A5426', (p) => p.rect(40, 60, 20, 28), 5);
    } else if (name === 'supply') {
      shape(ctx, '#C98A45', (p) => p.roundRect(18, 32, 64, 58, 10), 7);
      shape(ctx, '#8A5426', (p) => p.roundRect(14, 24, 72, 16, 7), 7);
      shape(ctx, YELLOW, (p) => ellipse(p, 50, 64, 13, 17), 5);
    } else if (name === 'auto') {
      stroke(ctx, INK, 12, (p) => { p.arc(50, 50, 30, 0.35, Math.PI - 0.1); p.moveTo(22, 38); p.arc(50, 50, 30, Math.PI + 0.45, -0.15); });
      shape(ctx, INK, (p) => { p.moveTo(66, 40); p.lineTo(94, 36); p.lineTo(80, 62); p.closePath(); p.moveTo(34, 60); p.lineTo(6, 64); p.lineTo(20, 38); p.closePath(); }, 0);
    } else if (name === 'school') {
      for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5; shape(ctx, YELLOW, (p) => p.ellipse(50 + Math.cos(a) * 30, 50 + Math.sin(a) * 30, 16, 9, a, 0, Math.PI * 2), 5); }
      shape(ctx, '#7A4E2D', (p) => ellipse(p, 50, 50, 22, 22), 6);
    } else if (name === 'bomb') {
      shape(ctx, '#3D3960', (p) => ellipse(p, 46, 60, 30, 30), 7);
      shape(ctx, '#8C8FA3', (p) => p.roundRect(56, 22, 20, 16, 4), 6);
      stroke(ctx, INK, 6, (p) => { p.moveTo(70, 22); p.quadraticCurveTo(78, 6, 90, 14); });
      shape(ctx, '#FF8A3D', (p) => star(p, 90, 14, 12), 3);
      shape(ctx, '#fff', (p) => ellipse(p, 36, 50, 7, 9), 0);
    } else if (name === 'shield') {
      shape(ctx, '#4FD1A5', (p) => { p.moveTo(50, 8); p.lineTo(88, 22); p.bezierCurveTo(86, 66, 70, 84, 50, 94); p.bezierCurveTo(30, 84, 14, 66, 12, 22); p.closePath(); }, 8);
    } else {
      stroke(ctx, INK, 12, (p) => { p.moveTo(26, 26); p.lineTo(74, 74); p.moveTo(74, 26); p.lineTo(26, 74); });
    }
  }, 96);
}
