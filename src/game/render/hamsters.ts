// Hamsters and weapons. Every family has its own ears, headwear, gear and gun outline, and each of the
// six tiers inside a family adds to it: rank (stage 0-1, 2-3, 4-5) changes the shape, odd stages add a kit piece.
import type { Family } from '../sim/balance';
import { ellipse, Expr, face, FAMILY_STYLE, INK, shape, sprite, star, sticker, stroke, YELLOW } from './art';

type Ctx = CanvasRenderingContext2D;

export const rankOf = (stage: number) => Math.min(2, Math.floor(stage / 2));

const STEEL = '#AEBBCB';
const GOLD = '#F4C542';
const LEATHER = '#8A5426';

const poly = (p: Path2D, pts: number[]) => {
  p.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]);
  p.closePath();
};

/** Capes, backpacks and flags: drawn first, so they widen the silhouette. */
function backGear(ctx: Ctx, family: Family, stage: number): void {
  const r = rankOf(stage);
  if (family === 'acorn') {
    if (r >= 1) {
      // bedroll across the shoulders
      shape(ctx, '#7C9A5A', (p) => p.roundRect(6, 61, 88, 17, 8), 3);
      stroke(ctx, LEATHER, 3.5, (p) => { p.moveTo(16, 61); p.lineTo(16, 78); p.moveTo(84, 61); p.lineTo(84, 78); });
    }
    if (r === 2) {
      stroke(ctx, INK, 3, (p) => { p.moveTo(86, 66); p.lineTo(91, 8); });
      shape(ctx, '#E5483C', (p) => poly(p, [91, 8, 70, 13, 90, 24]), 2.4);
    }
  } else if (family === 'popcorn' && r === 2) {
    // striped popcorn bucket on the back
    shape(ctx, '#FFF8E8', (p) => poly(p, [68, 42, 100, 42, 95, 84, 72, 84]), 3);
    stroke(ctx, '#E5483C', 5, (p) => { p.moveTo(89, 46); p.lineTo(87, 80); p.moveTo(96, 46); p.lineTo(93, 80); });
    shape(ctx, '#FFE9A8', (p) => { ellipse(p, 88, 38, 7, 7); ellipse(p, 97, 41, 6, 6); ellipse(p, 80, 41, 6, 6); }, 2.2);
  } else if (family === 'chestnut') {
    // miner's pack, taller and fuller with rank
    const top = 56 - r * 14;
    shape(ctx, '#5E7048', (p) => p.roundRect(1, top, 32, 86 - top, 9), 3.4);
    shape(ctx, '#46573A', (p) => p.roundRect(4, top + 10, 16, 16, 4), 2.4);
    shape(ctx, '#C9B48A', (p) => p.roundRect(0, top - 8, 34, 12, 6), 2.8);
    if (r >= 1) for (const x of [7, 17]) shape(ctx, '#C4493C', (p) => poly(p, [x - 5, top - 8, x, top - 20, x + 5, top - 8]), 2.2);
    if (r === 2) {
      stroke(ctx, INK, 3, (p) => { p.moveTo(29, top - 6); p.quadraticCurveTo(34, -2, 14, 8); });
      shape(ctx, '#FFE266', (p) => ellipse(p, 13, 10, 6, 7), 2.6);
    }
  } else if (family === 'sunflower') {
    const w = 38 + r * 8;
    // cape
    shape(ctx, r === 2 ? '#7A3FA8' : '#2FA6A0', (p) => {
      p.moveTo(28, 58);
      p.quadraticCurveTo(50 - w, 70, 50 - w - 4, 94);
      for (let i = 1; i <= 6; i++) {
        const x = 50 - w - 4 + ((w * 2 + 8) * i) / 6;
        p.quadraticCurveTo(x - (w * 2 + 8) / 12, r >= 1 ? 101 : 95, x, 94);
      }
      p.quadraticCurveTo(50 + w, 70, 72, 58);
      p.closePath();
    }, 3);
    // petal hood
    const petals = 11 + r * 3;
    for (let i = 0; i < petals; i++) {
      const a = Math.PI * 0.88 + (i * Math.PI * 1.24) / (petals - 1);
      const px = 50 + Math.cos(a) * 37;
      const py = 43 + Math.sin(a) * 33;
      // two-tone petals: deep base, bright tip
      shape(ctx, r === 2 ? '#D98A1F' : '#F0A62A', (p) => p.ellipse(px, py, 9 + r * 2.4, 5.5, a, 0, Math.PI * 2), 2.2);
      shape(ctx, r === 2 ? GOLD : '#FFE27A', (p) => p.ellipse(px + Math.cos(a) * 3, py + Math.sin(a) * 3, 6 + r * 1.6, 3.6, a, 0, Math.PI * 2), 0);
    }
    if (r === 2) stroke(ctx, '#FFF3A8', 3, (p) => { p.ellipse(50, 6, 24, 6, 0, 0, Math.PI * 2); });
  }
}

function ears(add: (fn: (p: Path2D) => void) => void, family: Family, flop: number): void {
  for (const side of [-1, 1]) {
    const x = (v: number) => 50 + side * v;
    if (family === 'popcorn') {
      // tall rabbit-like ears that tip outwards
      add((p) => p.ellipse(x(27 + flop * 3), 17 + flop * 4, 8.5, 18 - flop * 2, side * (0.38 + flop * 0.3), 0, Math.PI * 2));
    } else if (family === 'walnut') {
      add((p) => poly(p, [x(37), 29, x(36 + flop * 5), 1 + flop * 7, x(10), 27]));
    } else if (family === 'chestnut') {
      // long lop ears hanging beside the cheeks
      add((p) => p.ellipse(x(34 + flop * 2), 45 - flop * 3, 10, 22 - flop, -side * (0.42 + flop * 0.22), 0, Math.PI * 2));
    } else {
      add((p) => p.ellipse(x(28), 22 + flop * 2, 12, 12 - flop, side * (0.5 + flop * 0.18), 0, Math.PI * 2));
    }
  }
}

function headgear(ctx: Ctx, family: Family, stage: number): void {
  const r = rankOf(stage);
  if (family === 'acorn') {
    // steel helmet with goggles
    const metal = r === 2 ? GOLD : STEEL;
    if (r >= 1) shape(ctx, metal, (p) => { p.roundRect(15, 26, 10, 22, 4); p.roundRect(75, 26, 10, 22, 4); }, 2.6);
    shape(ctx, metal, (p) => { p.moveTo(19, 31); p.bezierCurveTo(18, -4, 82, -4, 81, 31); p.quadraticCurveTo(50, 22, 19, 31); }, 3);
    stroke(ctx, 'rgba(255,255,255,.75)', 3.5, (p) => { p.moveTo(29, 19); p.quadraticCurveTo(33, 9, 44, 7); });
    stroke(ctx, INK, 3, (p) => { p.moveTo(19, 25); p.quadraticCurveTo(50, 16, 81, 25); });
    for (const x of [39, 61]) {
      shape(ctx, LEATHER, (p) => ellipse(p, x, 21, 10, 8), 2.6);
      shape(ctx, '#9BE0FF', (p) => ellipse(p, x, 21, 6, 4.8), 1.4);
      shape(ctx, '#fff', (p) => ellipse(p, x + 2, 19.5, 1.8, 1.8), 0);
    }
    if (r >= 1) {
      shape(ctx, LEATHER, (p) => ellipse(p, 50, 3, 7, 5), 2.4);
      stroke(ctx, INK, 3, (p) => { p.moveTo(50, -1); p.lineTo(54, -5); });
    }
    if (r === 2) for (const s of [-1, 1]) shape(ctx, '#fff', (p) => poly(p, [50 + s * 29, 20, 50 + s * 52, 2, 50 + s * 45, 13, 50 + s * 51, 17, 50 + s * 31, 28]), 2.4);
    if (stage % 2) shape(ctx, '#E5483C', (p) => star(p, 50, 10, 6), 2);
  } else if (family === 'popcorn') {
    // feathers first, so the beret sits over their quills
    const feather = (x: number, y: number, len: number, angle: number, color: string) => {
      shape(ctx, color, (p) => p.ellipse(x + Math.sin(angle) * len * 0.5, y - Math.cos(angle) * len * 0.5, 5.5, len * 0.55, angle, 0, Math.PI * 2), 2.2);
      stroke(ctx, INK, 1.2, (p) => { p.moveTo(x, y); p.lineTo(x + Math.sin(angle) * len, y - Math.cos(angle) * len); });
    };
    feather(64, 21, 24 + r * 5, 0.85, '#FFF8E8');
    if (r >= 1) feather(58, 19, 21 + r * 3, 0.35, '#7FE3FF');
    if (r === 2) feather(52, 19, 24, -0.15, '#FF7BE5');
    shape(ctx, r === 2 ? '#B32D4A' : '#E5483C', (p) => p.ellipse(44, 19, 27 + r * 3, 12 + r, -0.16, 0, Math.PI * 2), 3);
    shape(ctx, '#8E2A22', (p) => p.roundRect(23, 25, 52, 7, 3.5), 2.4);
    stroke(ctx, INK, 3.5, (p) => { p.moveTo(40, 8); p.lineTo(36, 2); });
    if (stage % 2) shape(ctx, '#FFE9A8', (p) => { ellipse(p, 30, 27, 5, 5); ellipse(p, 37, 28, 4.5, 4.5); ellipse(p, 33, 22, 4.5, 4.5); }, 1.8);
  } else if (family === 'walnut') {
    const shell = r === 2 ? '#7A4E2D' : '#9B6A44';
    if (r === 2) for (const s of [-1, 1]) shape(ctx, '#F4E7C5', (p) => { p.moveTo(50 + s * 22, 15); p.quadraticCurveTo(50 + s * 50, 12, 50 + s * 46, -5); p.quadraticCurveTo(50 + s * 36, 7, 50 + s * 18, 6); }, 2.6);
    // walnut-shell helmet with a raised visor
    shape(ctx, shell, (p) => { p.moveTo(22, 30); p.bezierCurveTo(14, 6, 36, -1 - r * 2, 50, 8); p.bezierCurveTo(64, -1 - r * 2, 86, 6, 78, 30); p.quadraticCurveTo(50, 23, 22, 30); }, 3);
    stroke(ctx, 'rgba(43,33,24,.55)', 1.8, (p) => { p.moveTo(50, 8); p.quadraticCurveTo(46, 15, 50, 20); p.moveTo(31, 9); p.quadraticCurveTo(39, 15, 29, 21); p.moveTo(69, 9); p.quadraticCurveTo(61, 15, 71, 21); });
    shape(ctx, '#39445C', (p) => p.roundRect(21, 21, 58, 13, 6), 2.8);
    shape(ctx, r === 2 ? '#FFB347' : '#7FE3FF', (p) => p.roundRect(26, 24, 48, 6, 3), 0);
    shape(ctx, '#fff', (p) => p.rect(30, 24.5, 10, 2), 0);
    if (r >= 1) shape(ctx, STEEL, (p) => { p.roundRect(45, 1 - r * 2, 10, 20, 4); }, 2.4);
  } else if (family === 'chestnut') {
    // miner's helmet with a lamp
    shape(ctx, r === 2 ? '#E5483C' : '#F5B52E', (p) => { p.moveTo(22, 29); p.bezierCurveTo(22, -3, 78, -3, 78, 29); p.closePath(); }, 3);
    shape(ctx, '#B9791C', (p) => p.roundRect(15, 26, 70, 7, 3.5), 2.6);
    stroke(ctx, 'rgba(43,33,24,.5)', 2, (p) => { p.moveTo(36, 8); p.lineTo(34, 26); p.moveTo(64, 8); p.lineTo(66, 26); });
    const lamps = r === 2 ? [38, 62] : [50];
    for (const x of lamps) {
      ctx.globalAlpha = 0.45;
      shape(ctx, '#FFF3A8', (p) => poly(p, [x - 6, 14, x - 16, -6, x + 16, -6, x + 6, 14]), 0);
      ctx.globalAlpha = 1;
      shape(ctx, '#5B5E73', (p) => ellipse(p, x, 17, 9 + r, 9 + r), 2.6);
      shape(ctx, '#FFF7C2', (p) => ellipse(p, x, 17, 5 + r, 5 + r), 1.4);
      shape(ctx, '#fff', (p) => ellipse(p, x + 2, 15, 2, 2), 0);
    }
    if (r >= 1) shape(ctx, '#7A3B22', (p) => { for (const x of [28, 72]) poly(p, [x - 5, 14, x, 1, x + 5, 14]); }, 2);
    if (stage % 2) shape(ctx, '#fff', (p) => star(p, r === 2 ? 50 : 32, 18, 5.5), 1.8);
  } else {
    // hood rim with a seed-head crest
    const hood = r === 2 ? '#F0A62A' : '#FFC93C';
    shape(ctx, hood, (p) => { p.moveTo(17, 40); p.bezierCurveTo(14, -6, 86, -6, 83, 40); p.bezierCurveTo(74, 16, 26, 16, 17, 40); }, 3);
    shape(ctx, '#7A4E2D', (p) => ellipse(p, 50, 11, 10 + r * 2, 8 + r), 2.6);
    stroke(ctx, 'rgba(255,243,214,.7)', 1.3, (p) => { for (const x of [45, 50, 55]) { p.moveTo(x - 2, 7); p.lineTo(x + 2, 15); } });
    if (r >= 1) for (const s of [-1, 1]) shape(ctx, '#5DBB63', (p) => p.ellipse(50 + s * 25, 16, 12, 5.5, s * 0.6, 0, Math.PI * 2), 2.2);
    if (r === 2) shape(ctx, '#7FE3FF', (p) => poly(p, [50, -4, 56, 4, 50, 12, 44, 4]), 2.2);
  }
}

/** Armour and straps worn on the body. */
function outfit(ctx: Ctx, family: Family, stage: number): void {
  const r = rankOf(stage);
  const odd = stage % 2 === 1;
  if (family === 'walnut') {
    for (const s of [-1, 1]) {
      const x = 50 + s * (29 + r * 2);
      if (r === 2) shape(ctx, '#F4E7C5', (p) => poly(p, [x - 4, 64, x + s * 13, 53, x + 6, 72]), 2.2);
      shape(ctx, r === 2 ? GOLD : STEEL, (p) => { p.moveTo(x - 13 - r, 80); p.bezierCurveTo(x - 14 - r, 59 - r * 2, x + 14 + r, 59 - r * 2, x + 13 + r, 80); p.quadraticCurveTo(x, 73, x - 13 - r, 80); }, 3);
      shape(ctx, '#5B5E73', (p) => ellipse(p, x, 70, 2.6, 2.6), 0);
    }
    if (odd) shape(ctx, STEEL, (p) => poly(p, [39, 77, 61, 77, 58, 90, 50, 95, 42, 90]), 2.6);
  } else if (family === 'popcorn' && odd) {
    stroke(ctx, LEATHER, 7, (p) => { p.moveTo(28, 70); p.lineTo(72, 92); });
    for (const k of [0.2, 0.45, 0.7]) shape(ctx, '#FFE9A8', (p) => ellipse(p, 28 + 44 * k, 70 + 22 * k, 4, 4), 1.6);
  } else if (family === 'chestnut') {
    stroke(ctx, LEATHER, 6, (p) => { p.moveTo(32, 70); p.lineTo(38, 90); if (odd) { p.moveTo(68, 70); p.lineTo(62, 90); } });
    shape(ctx, GOLD, (p) => p.rect(32, 77, 8, 7), 1.6);
  } else if (family === 'acorn' && odd) {
    stroke(ctx, LEATHER, 5, (p) => { p.moveTo(30, 90); p.lineTo(70, 90); });
    shape(ctx, GOLD, (p) => p.rect(45, 86, 10, 9), 1.8);
  } else if (family === 'sunflower' && odd) {
    shape(ctx, GOLD, (p) => star(p, 50, 77, 9, 0.6, 8), 2.2);
  }
}

export function drawHamster(ctx: Ctx, family: Family, expr: Expr, earFlop: number, blink: boolean, stage = 0): void {
  const s = FAMILY_STYLE[family];
  backGear(ctx, family, stage);

  const parts: Path2D[] = [];
  const add = (fn: (p: Path2D) => void) => { const p = new Path2D(); fn(p); parts.push(p); };
  if (family !== 'chestnut') ears(add, family, earFlop);
  add((p) => ellipse(p, 50, 73, 28, 21));
  add((p) => ellipse(p, 50, 44, 32, 27));
  add((p) => ellipse(p, 26, 55, 18, 15));
  add((p) => ellipse(p, 74, 55, 18, 15));
  // tail puff peeking out behind the body widens the silhouette
  shape(ctx, s.light, (p) => ellipse(p, 84, 86, 9, 8), 3);
  sticker(ctx, parts, s.fur, true, true);

  const clip = new Path2D();
  for (const p of parts) clip.addPath(p);
  ctx.save();
  ctx.clip(clip);
  // three shading bands: light crown, mid shade sweep, deep base
  shape(ctx, s.shade, (p) => { p.moveTo(92, 30); p.bezierCurveTo(96, 75, 70, 98, 12, 92); p.lineTo(100, 100); p.closePath(); }, 0);
  shape(ctx, s.deep, (p) => { p.moveTo(100, 66); p.bezierCurveTo(92, 92, 66, 100, 30, 97); p.lineTo(100, 100); p.closePath(); }, 0);
  shape(ctx, s.light, (p) => { p.ellipse(33, 31, 14, 8, -0.6, 0, Math.PI * 2); }, 0);
  shape(ctx, '#FFF8E8', (p) => ellipse(p, 50, 78, 17, 14), 0);
  shape(ctx, s.shade, (p) => { p.ellipse(50, 93, 17, 6, 0, 0, Math.PI * 2); }, 0);
  stroke(ctx, s.shade, 2, (p) => { p.moveTo(45, 27); p.lineTo(47, 34); p.moveTo(50, 25); p.lineTo(50, 33); p.moveTo(55, 27); p.lineTo(53, 34); });
  // cheek fur tufts
  stroke(ctx, s.deep, 2.2, (p) => {
    p.moveTo(12, 52); p.lineTo(19, 56); p.lineTo(12, 60);
    p.moveTo(88, 52); p.lineTo(81, 56); p.lineTo(88, 60);
  });
  // rim light along the top-left contour
  ctx.globalAlpha = 0.85;
  stroke(ctx, '#fff', 3.5, (p) => { p.moveTo(24, 34); p.quadraticCurveTo(30, 18, 48, 16); });
  ctx.globalAlpha = 1;
  ctx.restore();

  // family cheek props: each silhouette keeps a signature detail up close
  if (family === 'acorn') {
    // stuffed cheek pouch with a seed poking out
    shape(ctx, '#5A4632', (p) => ellipse(p, 79, 60, 4, 5.5), 1.8);
    stroke(ctx, '#FFF3D6', 1.2, (p) => { p.moveTo(79, 56); p.lineTo(79, 64); });
  } else if (family === 'popcorn') {
    // butter drip running down the forehead
    shape(ctx, '#FFE9A8', (p) => { p.moveTo(62, 24); p.quadraticCurveTo(68, 24, 67, 32); p.quadraticCurveTo(66, 38, 63.5, 38); p.quadraticCurveTo(61, 38, 61, 31); p.closePath(); }, 1.8);
  } else if (family === 'walnut') {
    // stitched battle scar
    stroke(ctx, s.deep, 2, (p) => { p.moveTo(76, 58); p.lineTo(84, 66); });
    stroke(ctx, INK, 1.4, (p) => { p.moveTo(77, 63); p.lineTo(80, 60); p.moveTo(80, 66); p.lineTo(83, 63); });
  } else if (family === 'chestnut') {
    // soot smudge from the mortar
    ctx.globalAlpha = 0.4;
    shape(ctx, '#3A2A20', (p) => ellipse(p, 24, 62, 7, 4.5), 0);
    ctx.globalAlpha = 1;
  }

  if (family === 'chestnut') {
    // lop ears hang in front of the cheeks
    const lop: Path2D[] = [];
    ears((fn) => { const p = new Path2D(); fn(p); lop.push(p); }, family, earFlop);
    sticker(ctx, lop, s.shade, false);
  } else {
    shape(ctx, '#FF9FB0', (p) => {
      if (family === 'popcorn') { p.ellipse(23, 15 + earFlop * 4, 4, 11, -0.38, 0, Math.PI * 2); p.moveTo(81, 15); p.ellipse(77, 15 + earFlop * 4, 4, 11, 0.38, 0, Math.PI * 2); }
      else if (family === 'walnut') { poly(p, [20, 24, 18, 9 + earFlop * 6, 30, 22]); poly(p, [80, 24, 82, 9 + earFlop * 6, 70, 22]); }
      else { ellipse(p, 20, 21 + earFlop * 2, 5, 5.5); ellipse(p, 80, 21 + earFlop * 2, 5, 5.5); }
    }, 0);
  }

  face(ctx, expr, blink, s.iris);
  headgear(ctx, family, stage);

  // scarf with knot and fringe, then paws
  shape(ctx, s.accent, (p) => { p.moveTo(28, 68); p.quadraticCurveTo(50, 80, 72, 68); p.lineTo(70, 75); p.quadraticCurveTo(50, 87, 30, 75); p.closePath(); });
  shape(ctx, s.accent, (p) => ellipse(p, 66, 76, 6, 5.5), 2.4);
  shape(ctx, s.accent, (p) => poly(p, [62, 79, 72, 79, 70, 92, 64, 92]), 2.4);
  stroke(ctx, INK, 1.3, (p) => { p.moveTo(65, 92); p.lineTo(65, 88); p.moveTo(68.5, 92); p.lineTo(68.5, 88); });
  outfit(ctx, family, stage);
  for (const x of [33, 67]) {
    shape(ctx, s.light, (p) => ellipse(p, x, 82, 8, 7), 2.8);
    shape(ctx, '#FFB4C4', (p) => ellipse(p, x, 84.5, 3, 2.4), 0);
    stroke(ctx, INK, 1.4, (p) => { p.moveTo(x - 2.5, 84); p.lineTo(x - 2.5, 88); p.moveTo(x + 2.5, 84); p.lineTo(x + 2.5, 88); });
  }
  shape(ctx, s.fur, (p) => { ellipse(p, 36, 93, 9, 5); ellipse(p, 64, 93, 9, 5); }, 2.8);
}

export function hamsterSprite(family: Family, expr: Expr, earFlop = 0, blink = false, stage = 0): HTMLCanvasElement {
  return sprite(`h|${family}|${stage}|${expr}|${earFlop}|${blink}`, (ctx) => {
    // the margin leaves room for feathers, horns and capes
    ctx.translate(50, 52); ctx.scale(0.83, 0.83); ctx.translate(-50, -50);
    drawHamster(ctx, family, expr, earFlop, blink, stage);
  });
}

/** Weapon pointing up, grip at the bottom centre. `stage` 0..5 changes shape and grows inside a family. */
export function weaponSprite(family: Family, stage: number): HTMLCanvasElement {
  return sprite(`w|${family}|${stage}`, (ctx) => {
    const r = rankOf(stage);
    const odd = stage % 2 === 1;
    const top = 39 - r * 11 - (odd ? 3 : 0);
    // grounding shadow, plus a warm glow behind top-stage weapons
    ctx.fillStyle = 'rgba(43,33,24,.22)';
    ctx.beginPath(); ctx.ellipse(50, 95, 30, 6, 0, 0, Math.PI * 2); ctx.fill();
    if (stage >= 3) {
      const glow = ctx.createRadialGradient(50, 52, 6, 50, 52, 52);
      glow.addColorStop(0, 'rgba(255,201,60,.5)');
      glow.addColorStop(1, 'rgba(255,201,60,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(50, 52, 52, 0, Math.PI * 2); ctx.fill();
    }
    const barrel = (x: number, width: number, color: string, shine: string, from = top, to = 80) => {
      shape(ctx, color, (p) => p.roundRect(x - width / 2, from, width, to - from, 5), 4.6);
      shape(ctx, shine, (p) => p.rect(x - width / 2 + 3, from + 4, width * 0.2, to - from - 12), 0);
    };
    const petals = (y: number, radius: number, n: number, color: string) => {
      for (let i = 0; i < n; i++) {
        const a = (i * Math.PI * 2) / n;
        shape(ctx, color, (p) => p.ellipse(50 + Math.cos(a) * radius, y + Math.sin(a) * radius, radius * 0.55, radius * 0.27, a, 0, Math.PI * 2), 2.4);
      }
    };

    if (family === 'acorn') {
      if (r === 0) {
        // slingshot
        stroke(ctx, INK, 17, (p) => { p.moveTo(50, 90); p.lineTo(50, 62); p.moveTo(26, top); p.quadraticCurveTo(28, 62, 50, 62); p.quadraticCurveTo(72, 62, 74, top); });
        stroke(ctx, '#C98A45', 10, (p) => { p.moveTo(50, 90); p.lineTo(50, 62); p.moveTo(26, top); p.quadraticCurveTo(28, 62, 50, 62); p.quadraticCurveTo(72, 62, 74, top); });
        stroke(ctx, odd ? '#E5483C' : '#5B5E73', 6, (p) => { p.moveTo(26, top + 3); p.quadraticCurveTo(50, top + 30, 74, top + 3); });
        shape(ctx, '#E8B45E', (p) => ellipse(p, 50, top + 17, 11, 12), 3.4);
        shape(ctx, LEATHER, (p) => p.roundRect(38, top + 4, 24, 9, 4), 2.8);
      } else {
        // bolt rifle, then a long scoped rifle with a bayonet
        shape(ctx, '#8A5426', (p) => poly(p, [42, 54, 58, 54, 68, 94, 40, 94]), 4);
        barrel(50, 15, '#5B5E73', '#AEBBCB', top, 66);
        shape(ctx, '#C98A45', (p) => p.roundRect(39, 50, 22, 24, 6), 3.4);
        shape(ctx, '#E8B45E', (p) => { p.moveTo(42, top); p.quadraticCurveTo(50, top - 18, 58, top); p.closePath(); }, 3.4);
        if (odd) shape(ctx, '#5B5E73', (p) => p.roundRect(58, 58, 14, 24, 3), 3);
        if (r === 2) {
          shape(ctx, '#39445C', (p) => p.roundRect(25, 26, 14, 34, 5), 3);
          shape(ctx, '#9BE0FF', (p) => ellipse(p, 32, 30, 5, 4), 1.6);
          shape(ctx, '#E9EEF5', (p) => poly(p, [58, 40, 72, 14, 66, 44]), 2.6);
        }
      }
    } else if (family === 'popcorn') {
      const kernels = (x: number, y: number) => shape(ctx, '#FFE9A8', (p) => { ellipse(p, x - 6, y, 7, 7); ellipse(p, x + 6, y + 1, 7, 7); ellipse(p, x, y - 6, 8, 8); }, 2.4);
      if (r === 0) {
        // flared scatter gun
        barrel(50, 20, '#FFF8E8', '#fff', top + 14);
        shape(ctx, '#E5483C', (p) => poly(p, [26, top, 74, top, 61, top + 20, 39, top + 20]), 3.6);
        kernels(50, top);
        if (odd) shape(ctx, GOLD, (p) => p.roundRect(36, 58, 28, 9, 3), 2.4);
      } else {
        // twin SMG, then a three-barrel fan
        const barrels = r === 1 ? [[31, 0], [69, 0]] : [[22, -0.38], [50, 0], [78, 0.38]];
        for (const [x, a] of barrels) {
          ctx.save();
          ctx.translate(50, 80); ctx.rotate(a); ctx.translate(-50, -80);
          const bx = a ? 50 : x;
          barrel(bx, 17, '#FFF8E8', '#fff');
          stroke(ctx, '#E5483C', 4, (p) => { p.moveTo(bx + 2, top + 10); p.lineTo(bx + 2, 74); });
          kernels(bx, top);
          ctx.restore();
        }
        shape(ctx, r === 2 ? GOLD : '#E5483C', (p) => p.roundRect(27, 62, 46, 18, 7), 3.6);
        if (odd) shape(ctx, '#fff', (p) => star(p, 50, 71, 7), 2.2);
      }
    } else if (family === 'walnut') {
      const xs = r === 0 ? [39, 61] : r === 1 ? [35, 50, 65] : [22, 36, 64, 78, 50];
      for (const x of xs) barrel(x, r === 2 ? 12 : 14, '#8D97A8', '#D5DCE8', x === 50 && r === 2 ? top - 6 : top);
      shape(ctx, '#9B6A44', (p) => ellipse(p, 50, 68, 22 + r * 8, 15 + r * 2), 4);
      stroke(ctx, INK, 2, (p) => { p.moveTo(50, 54); p.quadraticCurveTo(44, 68, 50, 82); });
      for (let i = 0; i <= r; i++) shape(ctx, i % 2 ? GOLD : '#5B5E73', (p) => p.roundRect(31 - r * 7, top + 7 + i * 12, 38 + r * 14, 7, 3), 3);
      if (odd) for (let i = 0; i < 4; i++) shape(ctx, GOLD, (p) => p.ellipse(78 + i * 4, 70 + i * 7, 4.5, 7, -0.7, 0, Math.PI * 2), 2);
    } else if (family === 'chestnut') {
      const w = 26 + r * 12;
      const mouth = top + 8;
      stroke(ctx, INK, 8, (p) => { p.moveTo(40, 62); p.lineTo(24 - r * 6, 94); p.moveTo(60, 62); p.lineTo(76 + r * 6, 94); });
      if (r === 2) shape(ctx, '#5B5E73', (p) => { poly(p, [34, 56, 6, 88, 36, 80]); poly(p, [66, 56, 94, 88, 64, 80]); }, 3);
      shape(ctx, r === 2 ? '#5E2630' : '#8E3B2B', (p) => poly(p, [50 - w * 0.62, mouth, 50 + w * 0.62, mouth, 50 + w * 0.42, 82, 50 - w * 0.42, 82]), 4);
      shape(ctx, '#C46652', (p) => p.rect(50 - w * 0.42, mouth + 6, w * 0.16, 56 - mouth * 0.4), 0);
      for (let i = 0; i <= r; i++) shape(ctx, i === 1 ? GOLD : '#5B5E73', (p) => p.roundRect(50 - w * 0.58, mouth + 16 + i * 13, w * 1.16, 7, 3), 2.4);
      shape(ctx, '#2A1710', (p) => ellipse(p, 50, mouth, w * 0.66, 8 + r), 4);
      // the loaded chestnut peeking out, spikier with rank
      shape(ctx, '#C4493C', (p) => star(p, 50, mouth - 4 - r * 2, 9 + r * 3, 0.62, 7 + r * 2), 2.6);
      if (odd) shape(ctx, '#FF8A3D', (p) => star(p, 66 + r * 5, mouth - 12, 7), 2);
    } else {
      if (r === 0) {
        barrel(50, 22, '#2FA6A0', '#8FE6E0');
        petals(top + 4, 19, odd ? 10 : 7, YELLOW);
        shape(ctx, '#7A4E2D', (p) => ellipse(p, 50, top + 4, 13, 13), 3.4);
        shape(ctx, '#FF7BE5', (p) => ellipse(p, 50, top + 4, 6, 6), 0);
      } else if (r === 1) {
        // plasma coils
        barrel(50, 24, '#3D3960', '#9089B8');
        for (let i = 0; i < (odd ? 4 : 3); i++) shape(ctx, '#7FE3FF', (p) => p.ellipse(50, top + 18 + i * 10, 21 - i, 4.5, 0, 0, Math.PI * 2), 2.6);
        petals(top + 4, 22, 10, YELLOW);
        shape(ctx, '#FF7BE5', (p) => ellipse(p, 50, top + 4, 13, 13), 3.4);
        shape(ctx, '#fff', (p) => ellipse(p, 53, top, 4, 4), 0);
      } else {
        // twin-prong rail cannon with a floating sun
        for (const s of [-1, 1]) shape(ctx, GOLD, (p) => poly(p, [50 + s * 14, 74, 50 + s * 30, 50, 50 + s * 19, top - 6, 50 + s * 9, top + 22, 50 + s * 6, 70]), 4);
        barrel(50, 20, '#3D3960', '#9089B8', top + 26);
        petals(64, 26, odd ? 14 : 11, '#FF8A3D');
        shape(ctx, '#7A4E2D', (p) => ellipse(p, 50, 66, 17, 17), 3.6);
        stroke(ctx, '#7FE3FF', 4, (p) => { p.moveTo(34, top + 6); p.lineTo(46, top + 14); p.lineTo(54, top + 6); p.lineTo(66, top + 12); });
        shape(ctx, '#FF7BE5', (p) => ellipse(p, 50, top, 13, 13), 3);
        shape(ctx, '#fff', (p) => ellipse(p, 53, top - 3, 5, 5), 0);
      }
    }
    // glints mark the top tiers of a family
    if (stage >= 3) shape(ctx, '#fff', (p) => star(p, 16, 30, 7, 0.3, 4), 1.6);
    if (stage >= 4) shape(ctx, '#FFF3A8', (p) => star(p, 86, 48, 9, 0.3, 4), 1.6);
    if (stage === 5) shape(ctx, '#fff', (p) => star(p, 78, 12, 7, 0.3, 4), 1.6);
  });
}
