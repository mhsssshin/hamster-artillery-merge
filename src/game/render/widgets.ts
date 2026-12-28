// Small immediate-mode canvas widgets. Buttons register their hit box each frame.
import { CREAM, INK, YELLOW } from './art';
import type { Rect } from './layout';

export const KO = typeof navigator !== 'undefined' && navigator.language.startsWith('ko');
export const L = (ko: string, en: string) => (KO ? ko : en);

export interface Hit { id: string; rect: Rect; action: () => void }
export const hits: Hit[] = [];

export const inside = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

export const FONT = '"Trebuchet MS", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif';

export function text(
  ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number,
  opts: { color?: string; align?: CanvasTextAlign; max?: number; outline?: number } = {},
): void {
  ctx.font = `900 ${Math.round(size)}px ${FONT}`;
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = 'middle';
  if (opts.outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = opts.outline;
    ctx.strokeStyle = INK;
    ctx.strokeText(value, x, y, opts.max);
  }
  ctx.fillStyle = opts.color ?? INK;
  ctx.fillText(value, x, y, opts.max);
}

export function panel(ctx: CanvasRenderingContext2D, r: Rect, fill = CREAM, radius = 16, line = 3.5): void {
  ctx.fillStyle = 'rgba(43,33,24,.35)';
  ctx.beginPath(); ctx.roundRect(r.x, r.y + 4, r.w, r.h, radius); ctx.fill();
  ctx.fillStyle = fill;
  ctx.strokeStyle = INK;
  ctx.lineWidth = line;
  ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, radius); ctx.fill(); ctx.stroke();
}

export interface ButtonOpts {
  label?: string;
  sub?: string;
  icon?: HTMLCanvasElement;
  fill?: string;
  enabled?: boolean;
  pressed?: string;
  size?: number;
}

export function button(ctx: CanvasRenderingContext2D, id: string, r: Rect, opts: ButtonOpts, action: () => void): void {
  const enabled = opts.enabled ?? true;
  const down = opts.pressed === id;
  const box = down ? { ...r, y: r.y + 3 } : r;
  panel(ctx, box, enabled ? opts.fill ?? YELLOW : '#CFC4AE', Math.min(16, r.h / 3));
  const cx = box.x + box.w / 2;
  const size = opts.size ?? Math.min(16, r.h * 0.32);
  if (opts.icon && !opts.label) {
    const s = Math.min(r.w, r.h) * 0.62;
    ctx.drawImage(opts.icon, cx - s / 2, box.y + (box.h - s) / 2, s, s);
  } else if (opts.icon) {
    const s = Math.min(r.h * 0.5, r.w * 0.4);
    ctx.drawImage(opts.icon, cx - s / 2, box.y + 3, s, s);
    text(ctx, opts.label!, cx, box.y + box.h - size * 0.75 - 2, Math.min(size, 14), { max: box.w - 8 });
  } else if (opts.sub) {
    text(ctx, opts.label ?? '', cx, box.y + box.h * 0.35, size, { max: box.w - 12 });
    text(ctx, opts.sub, cx, box.y + box.h * 0.72, size * 0.8, { max: box.w - 12, color: '#6B5236' });
  } else {
    text(ctx, opts.label ?? '', cx, box.y + box.h / 2, size, { max: box.w - 12 });
  }
  if (enabled) hits.push({ id, rect: r, action });
}
