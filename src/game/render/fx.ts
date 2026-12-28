// Pooled screen-space effects. Visual only; never touches the simulation.
import { INK } from './art';

type Kind = 'debris' | 'spark' | 'smoke' | 'flash' | 'ring' | 'seed' | 'confetti';
interface Particle { on: boolean; kind: Kind; x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; rot: number; spin: number }
interface Floater { on: boolean; x: number; y: number; life: number; text: string; color: string; size: number }

const particles: Particle[] = Array.from({ length: 300 }, () => ({ on: false, kind: 'spark', x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, color: '', rot: 0, spin: 0 }));
const floaters: Floater[] = Array.from({ length: 40 }, () => ({ on: false, x: 0, y: 0, life: 0, text: '', color: '', size: 14 }));
let nextParticle = 0;
let nextFloater = 0;

export function emit(kind: Kind, x: number, y: number, color: string, size: number, speed = 0, life = 0.4, angle?: number): void {
  const p = particles[(nextParticle = (nextParticle + 1) % particles.length)];
  const a = angle ?? Math.random() * Math.PI * 2;
  const v = speed * (0.4 + Math.random() * 0.8);
  Object.assign(p, { on: true, kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, size, color, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 12 });
}

export function burst(kind: Kind, x: number, y: number, color: string, count: number, size: number, speed: number, life = 0.6): void {
  for (let i = 0; i < count; i++) emit(kind, x, y, color, size * (0.6 + Math.random() * 0.8), speed, life);
}

export function floatText(x: number, y: number, text: string, color: string, size: number): void {
  const f = floaters[(nextFloater = (nextFloater + 1) % floaters.length)];
  Object.assign(f, { on: true, x: x + (Math.random() - 0.5) * 24, y, life: 0.8, text, color, size });
}

export function clearFx(): void {
  for (const p of particles) p.on = false;
  for (const f of floaters) f.on = false;
}

export function drawFx(ctx: CanvasRenderingContext2D, dt: number): void {
  for (const p of particles) {
    if (!p.on) continue;
    p.life -= dt;
    if (p.life <= 0) { p.on = false; continue; }
    const k = p.life / p.max;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;
    if (p.kind === 'debris' || p.kind === 'confetti') p.vy += 520 * dt;
    if (p.kind === 'smoke') p.vy -= 40 * dt;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = Math.min(1, k * 2);
    ctx.fillStyle = p.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const s = p.size;
    if (p.kind === 'debris') {
      ctx.moveTo(-s, -s * 0.6); ctx.lineTo(s * 0.7, -s); ctx.lineTo(s, s * 0.6); ctx.lineTo(-s * 0.4, s); ctx.closePath();
      ctx.fill(); ctx.stroke();
    } else if (p.kind === 'flash') {
      const r = s * (1.3 - k * 0.5);
      for (let i = 0; i < 14; i++) {
        const a = (i * Math.PI) / 7;
        const d = i % 2 ? r * 0.45 : r;
        ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 6 * k + 1;
      ctx.arc(0, 0, s * (1 - k * 0.8), 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'smoke') {
      ctx.globalAlpha = k * 0.6;
      ctx.arc(0, 0, s * (1.6 - k), 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'seed') {
      ctx.ellipse(0, 0, s * 0.65, s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.rect(-s / 2, -s / 2, s, p.kind === 'confetti' ? s * 0.6 : s); ctx.fill();
    }
    ctx.restore();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const f of floaters) {
    if (!f.on) continue;
    f.life -= dt;
    if (f.life <= 0) { f.on = false; continue; }
    f.y -= 34 * dt;
    ctx.globalAlpha = Math.min(1, f.life * 2.5);
    const pop = 1 + Math.max(0, f.life - 0.65) * 3;
    ctx.font = `900 ${Math.round(f.size * pop)}px "Trebuchet MS", system-ui, sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = INK;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  }
}
