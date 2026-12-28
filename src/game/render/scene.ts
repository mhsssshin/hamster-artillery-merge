// Battlefield, merge grid and HUD. Reads the simulation state, never changes it.
import { BIOMES, biomeOf, ENEMIES, Family, familyOf, FIELD_H, FIELD_W, GRID_COLS, laneX, mergeCost } from '../sim/balance';
import { isBig } from '../sim/enemies';
import { canMerge } from '../sim/merge';
import type { GameState } from '../sim/state';
import { boulderSprite, Expr, FAMILY_STYLE, hamsterSprite, iconSprite, INK, weaponSprite, YELLOW } from './art';
import { drawBackdrop, drawBunker } from './backdrop';
import type { Layout, Rect } from './layout';
import { L, panel, text } from './widgets';

type Ctx = CanvasRenderingContext2D;

/** Purely visual timers, in seconds. */
export interface View {
  time: number;
  recoil: number[]; // per grid slot
  laneKick: number[];
  pop: number[];
  beams: { x: number; life: number }[];
  face: { expr: Expr; until: number };
  biome: number;
  prevBiome: number;
  fade: number;
  hurt: number;
}

export const createView = (): View => ({
  time: 0, recoil: new Array(12).fill(0), laneKick: new Array(4).fill(0), pop: new Array(12).fill(0), beams: [],
  face: { expr: 'idle', until: 0 }, biome: 0, prevBiome: 0, fade: 0, hurt: 0,
});

export interface Mapping { x(simX: number): number; y(simY: number): number; u: number; wallH: number }

export function mapping(field: Rect): Mapping {
  const wallH = Math.max(44, Math.min(78, field.h * 0.17));
  const playH = field.h - wallH;
  return {
    x: (v) => field.x + (v / FIELD_W) * field.w,
    y: (v) => field.y + (v / FIELD_H) * playH,
    u: Math.max(0.6, Math.min(1.7, Math.min(field.w / FIELD_W, playH / 300))),
    wallH,
  };
}

export const bestToken = (s: GameState) => s.board.reduce((best, t) => (t && t.tier > best ? t.tier : best), 1);

function image(ctx: Ctx, img: HTMLCanvasElement, cx: number, cy: number, size: number, sx = 1, sy = 1, rot = 0): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (rot) ctx.rotate(rot);
  ctx.scale(sx, sy);
  ctx.drawImage(img, -size / 2, -size / 2, size, size);
  ctx.restore();
}

const stageOf = (tier: number) => (tier - 1) % 6;

/** A hamster manning its weapon; used on the wall, in the grid and while dragging. */
export function drawGunner(ctx: Ctx, tier: number, cx: number, cy: number, size: number, expr: Expr, time: number, kick: number, phase: number): void {
  const family: Family = familyOf(tier);
  const t = time + phase * 1.7;
  const flop = t % 3.1 < 0.14 ? 2 : t % 3.1 < 0.3 ? 1 : 0;
  const blink = expr === 'idle' && (t + 1) % 4.3 < 0.12;
  const k = Math.min(1, kick / 0.12);
  const breathe = Math.sin(t * 2.6) * 0.012;
  image(ctx, hamsterSprite(family, expr, flop, blink), cx - size * 0.08, cy + size * 0.04 * k, size, 1 + 0.08 * k, 1 - 0.08 * k + breathe);
  image(ctx, weaponSprite(family, stageOf(tier)), cx + size * 0.26, cy + size * (0.1 + 0.09 * k), size * 0.68, 1, 1 - 0.1 * k, 0.16);
}

function drawEnemies(ctx: Ctx, s: GameState, view: View, m: Mapping): void {
  const list = s.enemies.filter((e) => e.active).sort((a, b) => a.y - b.y);
  for (const e of list) {
    const def = ENEMIES[e.kind];
    const size = def.radius * 2.4 * m.u;
    const x = m.x(e.x);
    const y = m.y(e.y);
    ctx.fillStyle = 'rgba(43,33,24,.25)';
    ctx.beginPath(); ctx.ellipse(x, y + size * 0.38, size * 0.38, size * 0.12, 0, 0, Math.PI * 2); ctx.fill();
    const roll = isBig(e.kind) ? Math.sin(view.time * 1.6) * 0.07 : Math.sin(e.y / 11 + e.id) * 0.3;
    const squash = 1 + Math.sin(view.time * 9 + e.id) * 0.025;
    image(ctx, boulderSprite(e.kind, e.id % 3, e.phase), x, y, size, squash, 2 - squash, roll);
    if (s.tick < e.slowUntil) { ctx.fillStyle = 'rgba(155,106,68,.8)'; ctx.fillRect(x - size * 0.2, y + size * 0.44, size * 0.4, 3); }
    if (!isBig(e.kind) && e.hp < e.maxHp) {
      const w = size * 0.62;
      ctx.fillStyle = INK; ctx.fillRect(x - w / 2 - 1.5, y - size * 0.5 - 1.5, w + 3, 7);
      ctx.fillStyle = '#FF5A4E'; ctx.fillRect(x - w / 2, y - size * 0.5, w * Math.max(0, e.hp / e.maxHp), 4);
    }
  }
}

function drawShots(ctx: Ctx, s: GameState, view: View, m: Mapping, field: Rect): void {
  for (const p of s.shots) {
    if (!p.active) continue;
    const x = m.x(p.x);
    let y = m.y(p.y);
    const style = FAMILY_STYLE[p.family];
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    if (p.family === 'chestnut') {
      y -= Math.sin((p.t / p.dur) * Math.PI) * 60 * m.u;
      const r = 9 * m.u;
      for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8 + view.time * 9; const d = i % 2 ? r : r * 1.45; ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); }
      ctx.closePath(); ctx.fillStyle = '#C4493C';
    } else if (p.family === 'popcorn') {
      for (const [dx, dy] of [[-3, 0], [3, 1], [0, -4]]) { ctx.moveTo(x + dx + 4, y + dy); ctx.arc(x + dx * m.u, y + dy * m.u, 4 * m.u, 0, Math.PI * 2); }
      ctx.fillStyle = '#FFF3C4';
    } else {
      const r = (p.family === 'walnut' ? 4 : 5.5) * m.u;
      ctx.ellipse(x, y, r, r * 1.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = p.family === 'walnut' ? '#D9B48A' : style.ring;
    }
    ctx.stroke(); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,170,.55)';
    if (p.family !== 'chestnut') ctx.fillRect(x - 1.5, y + 7 * m.u, 3, 14 * m.u);
  }
  for (const b of view.beams) {
    const x = m.x(b.x);
    const a = Math.min(1, b.life / 0.18);
    for (const [w, color] of [[26, 'rgba(255,123,229,.5)'], [14, 'rgba(127,227,255,.85)'], [5, '#fff']] as const) {
      ctx.fillStyle = color;
      ctx.fillRect(x - (w * a * m.u) / 2, field.y, w * a * m.u, field.h - m.wallH * 0.7);
    }
  }
}

export function drawField(ctx: Ctx, s: GameState, view: View, field: Rect, scale: number): void {
  const m = mapping(field);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(field.x, field.y, field.w, field.h, 18); ctx.clip();
  if (view.fade > 0) drawBackdrop(ctx, view.prevBiome, field.x, field.y, field.w, field.h, view.time, scale);
  ctx.globalAlpha = 1 - Math.min(1, view.fade / 1.2);
  drawBackdrop(ctx, view.biome, field.x, field.y, field.w, field.h, view.time, scale);
  ctx.globalAlpha = 1;
  drawEnemies(ctx, s, view, m);

  const wallTop = field.y + field.h - m.wallH;
  const size = Math.min((field.w / GRID_COLS) * 0.94, m.wallH * 1.55);
  const lanes = Array.from({ length: GRID_COLS }, (_, c) =>
    s.board.reduce((best, t, i) => (t && i % GRID_COLS === c && t.tier > best ? t.tier : best), 0));
  lanes.forEach((tier, c) => {
    if (!tier) return;
    const expr: Expr = view.laneKick[c] > 0.05 ? 'fire' : s.shield < s.maxShield * 0.3 ? 'panic' : 'idle';
    drawGunner(ctx, tier, m.x(laneX(c)), wallTop + size * 0.05, size, expr, view.time, view.laneKick[c], c);
  });
  drawBunker(ctx, view.biome, field.x, wallTop, field.w, m.wallH);
  lanes.forEach((tier, c) => {
    if (tier) return;
    text(ctx, L('빈 레인!', 'EMPTY!'), m.x(laneX(c)), wallTop - 10 + Math.sin(view.time * 6) * 2, 12, { color: '#FF5A4E', outline: 3.5 });
  });
  drawShots(ctx, s, view, m, field);

  if (view.hurt > 0 || s.shield < s.maxShield * 0.3) {
    const pulse = Math.max(view.hurt, s.shield < s.maxShield * 0.3 ? 0.22 + Math.sin(view.time * 6) * 0.12 : 0);
    const g = ctx.createRadialGradient(field.x + field.w / 2, field.y + field.h / 2, field.w * 0.3, field.x + field.w / 2, field.y + field.h / 2, Math.max(field.w, field.h) * 0.7);
    g.addColorStop(0, 'rgba(255,60,50,0)'); g.addColorStop(1, `rgba(255,60,50,${Math.min(0.7, pulse)})`);
    ctx.fillStyle = g; ctx.fillRect(field.x, field.y, field.w, field.h);
  }
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(field.x, field.y, field.w, field.h, 18); ctx.stroke();
}

export function drawFace(ctx: Ctx, s: GameState, view: View, r: Rect): void {
  const family = familyOf(bestToken(s));
  let expr: Expr = view.face.until > view.time ? view.face.expr : 'idle';
  if (expr !== 'victory' && (s.shield < s.maxShield * 0.3 || s.phase === 'breach')) expr = 'panic';
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r.w / 2, 0, Math.PI * 2);
  ctx.fillStyle = expr === 'panic' ? '#FFB4A8' : expr === 'victory' || expr === 'hyped' ? '#FFE27A' : '#BFE6FF';
  ctx.fill(); ctx.clip();
  const shake = expr === 'panic' ? Math.sin(view.time * 40) * 1.5 : 0;
  const hop = expr === 'victory' ? -Math.abs(Math.sin(view.time * 9)) * 4 : 0;
  image(ctx, hamsterSprite(family, expr, view.time % 3.1 < 0.2 ? 1 : 0, expr === 'idle' && view.time % 4.3 < 0.12), cx + shake, cy + r.h * 0.12 + hop, r.w * 1.28);
  ctx.restore();
  ctx.lineWidth = 6; ctx.strokeStyle = '#fff';
  ctx.beginPath(); ctx.arc(cx, cy, r.w / 2 - 2, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = INK;
  ctx.beginPath(); ctx.arc(cx, cy, r.w / 2 + 1, 0, Math.PI * 2); ctx.stroke();
}

export interface Drag { from: number; x: number; y: number; moved: boolean }

function badge(ctx: Ctx, tier: number, x: number, y: number, size: number): void {
  ctx.fillStyle = FAMILY_STYLE[familyOf(tier)].ring;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  text(ctx, String(tier), x, y + 1, size * 1.15, { color: '#fff', outline: 3 });
}

export function drawGrid(ctx: Ctx, s: GameState, view: View, layout: Layout, drag: Drag | null, selected: number): void {
  const source = drag?.moved ? drag.from : selected;
  const held = source >= 0 ? s.board[source] : null;
  layout.cells.forEach((c, i) => {
    const token = s.board[i];
    const mergeable = !!held && i !== source && canMerge(held, token);
    panel(ctx, c, token ? '#FFF8E3' : '#E9DBB8', 14, 2.5);
    if (token) {
      ctx.strokeStyle = FAMILY_STYLE[familyOf(token.tier)].ring;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(c.x + 4, c.y + 4, c.w - 8, c.h - 8, 10); ctx.stroke();
    } else {
      ctx.drawImage(iconSprite('seed'), c.x + c.w * 0.36, c.y + c.h * 0.36, c.w * 0.28, c.w * 0.28);
      ctx.fillStyle = 'rgba(233,219,184,.75)';
      ctx.fillRect(c.x + c.w * 0.34, c.y + c.h * 0.34, c.w * 0.32, c.w * 0.32);
    }
    if (mergeable || i === selected) {
      ctx.strokeStyle = mergeable ? YELLOW : '#2F80ED';
      ctx.lineWidth = 5 + Math.sin(view.time * 8) * 1.5;
      ctx.beginPath(); ctx.roundRect(c.x, c.y, c.w, c.h, 14); ctx.stroke();
    }
    if (token && !(drag?.moved && drag.from === i)) {
      const pop = 1 + Math.sin(Math.min(1, view.pop[i] / 0.3) * Math.PI) * 0.22;
      const expr: Expr = view.pop[i] > 0 ? 'hyped' : view.recoil[i] > 0.05 ? 'fire' : 'idle';
      drawGunner(ctx, token.tier, c.x + c.w / 2, c.y + c.h / 2 + 2, c.w * 0.86 * pop, expr, view.time, view.recoil[i], i);
      badge(ctx, token.tier, c.x + c.w * 0.18, c.y + c.h * 0.18, c.w * 0.14);
    }
    if (mergeable && token) {
      text(ctx, `${L('합치기', 'MERGE')} ${mergeCost(token.tier)}`, c.x + c.w / 2, c.y + c.h - 10, 12, { color: s.seeds >= mergeCost(token.tier) ? YELLOW : '#FF8A80', outline: 4, max: c.w - 4 });
    }
  });
  if (drag?.moved && s.board[drag.from]) {
    const c = layout.cells[0];
    const tier = s.board[drag.from]!.tier;
    ctx.fillStyle = 'rgba(43,33,24,.25)';
    ctx.beginPath(); ctx.ellipse(drag.x, drag.y + c.h * 0.2, c.w * 0.36, c.w * 0.12, 0, 0, Math.PI * 2); ctx.fill();
    drawGunner(ctx, tier, drag.x, drag.y - c.h * 0.3, c.w * 1.0, 'reload', view.time, 0, 0);
    badge(ctx, tier, drag.x - c.w * 0.3, drag.y - c.h * 0.65, c.w * 0.14);
  }
}

export function drawHud(ctx: Ctx, s: GameState, layout: Layout): void {
  const t = layout.title;
  const cx = t.x + t.w / 2;
  panel(ctx, { x: t.x, y: t.y + 3, w: t.w, h: t.h - 8 }, '#FFF3D6', 14, 3);
  text(ctx, `WAVE ${s.wave}`, cx, t.y + 16, 18, { max: t.w - 10 });
  text(ctx, s.wave > 50 ? 'Night Patrol' : BIOMES[biomeOf(s.wave)], cx, t.y + 33, 11, { color: '#8A6A3C', max: t.w - 10 });

  const b = layout.shield;
  const k = Math.max(0, s.shield / s.maxShield);
  ctx.fillStyle = '#5B4A36';
  ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, b.h / 2); ctx.fill();
  if (k > 0) {
    ctx.fillStyle = k < 0.3 ? '#FF5A4E' : s.tick < s.invulnUntil ? '#7FE3FF' : '#4FD1A5';
    ctx.beginPath(); ctx.roundRect(b.x, b.y, Math.max(b.h, b.w * k), b.h, b.h / 2); ctx.fill();
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, b.h / 2); ctx.stroke();
  text(ctx, `${Math.ceil(s.shield)} / ${s.maxShield}`, b.x + b.w / 2, b.y + b.h / 2 + 1, Math.max(10, b.h * 0.72), { color: '#fff', outline: 3 });
  ctx.drawImage(iconSprite('shield'), b.x - 6, b.y - 4, b.h + 8, b.h + 8);
}

export const compact = (n: number) => (n < 10000 ? String(Math.floor(n)) : n < 1e6 ? `${(n / 1e3).toFixed(1)}K` : n < 1e9 ? `${(n / 1e6).toFixed(1)}M` : `${(n / 1e9).toFixed(1)}B`);

export function drawStrip(ctx: Ctx, s: GameState, r: Rect, seeds: number): void {
  panel(ctx, r, '#FFF3D6', 12, 3);
  const cy = r.y + r.h / 2 + 1;
  const icon = r.h - 8;
  ctx.drawImage(iconSprite('seed'), r.x + 6, r.y + 4, icon, icon);
  text(ctx, compact(seeds), r.x + icon + 10, cy, 16, { align: 'left', max: r.w * 0.24 });
  ctx.drawImage(iconSprite('gold'), r.x + r.w * 0.36, r.y + 4, icon, icon);
  text(ctx, compact(s.meta.goldenSeeds), r.x + r.w * 0.36 + icon + 4, cy, 16, { align: 'left', max: r.w * 0.18 });
  const goal = s.belt.length ? L(`대기 ${s.belt.length}/3`, `Belt ${s.belt.length}/3`)
    : L(`보스 W${Math.ceil(s.wave / 5) * 5}`, `Boss W${Math.ceil(s.wave / 5) * 5}`);
  text(ctx, goal, r.x + r.w - 10, cy, 13, { align: 'right', color: '#8A6A3C', max: r.w * 0.32 });
}

export function drawBossBar(ctx: Ctx, s: GameState, r: Rect): void {
  const boss = s.enemies.find((e) => e.active && isBig(e.kind));
  if (!boss || r.w < 60) return;
  panel(ctx, r, '#5B4A36', r.h / 2, 2.5);
  const k = Math.max(0, boss.hp / boss.maxHp);
  ctx.fillStyle = boss.phase ? '#B794FF' : '#FF8A5C';
  if (k > 0) { ctx.beginPath(); ctx.roundRect(r.x, r.y, Math.max(r.h, r.w * k), r.h, r.h / 2); ctx.fill(); }
  ctx.fillStyle = INK;
  ctx.fillRect(r.x + r.w * (boss.kind === 'boss' ? 0.6 : 0.5), r.y, 2, r.h);
  text(ctx, boss.phase ? L('코어 노출!', 'CORE!') : boss.kind === 'boss' ? L('지오드 보스', 'GEODE BOSS') : L('미니보스', 'MINI BOSS'), r.x + r.w / 2, r.y + r.h / 2 + 1, 11, { color: '#fff', outline: 3, max: r.w - 6 });
}

