// Screen layout for portrait, landscape and desktop. All rects are CSS pixels and never overlap.
import { GRID_COLS, SLOTS } from '../sim/balance';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Layout {
  mode: 'portrait' | 'landscape' | 'desktop';
  frame: Rect;
  pause: Rect;
  title: Rect;
  shield: Rect;
  mute: Rect;
  field: Rect;
  strip: Rect;
  cells: Rect[];
  controls: Rect[]; // supply, shop, auto, academy
  hint: Rect | null;
  face: Rect;
  bomb: Rect;
  bossBar: Rect;
}

const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

function grid(x: number, y: number, size: number, gap: number): Rect[] {
  return Array.from({ length: SLOTS }, (_, i) =>
    rect(x + (i % GRID_COLS) * (size + gap), y + Math.floor(i / GRID_COLS) * (size + gap), size, size));
}

function buttons(x: number, y: number, w: number, h: number): Rect[] {
  const bw = (w - 18) / 4;
  return Array.from({ length: 4 }, (_, i) => rect(x + i * (bw + 6), y, bw, h));
}

function overlays(field: Rect, faceSize: number) {
  const face = rect(field.x + 8, field.y + 8, faceSize, faceSize);
  const bomb = rect(field.x + field.w - 56, field.y + 8, 48, 48);
  const bossBar = rect(face.x + face.w + 8, field.y + 12, Math.max(0, bomb.x - face.x - face.w - 16), 16);
  return { face, bomb, bossBar };
}

export function computeLayout(width: number, height: number): Layout {
  if (width >= 1000 && height >= 600) {
    const fw = Math.min(width, 1280);
    const fh = Math.min(height, 720);
    const frame = rect((width - fw) / 2, (height - fh) / 2, fw, fh);
    const { x, y } = frame;
    const panel = 384;
    const cell = Math.min(84, Math.floor((fh - 280) / 3));
    const gw = cell * 4 + 24;
    const px = x + fw - panel + (panel - gw) / 2;
    const field = rect(x + 8, y + 60, fw - panel - 16, fh - 68);
    return {
      mode: 'desktop', frame, pause: rect(x + 8, y + 6, 48, 48), title: rect(x + 66, y + 6, 280, 48),
      shield: rect(x + 360, y + 20, Math.max(120, field.w - 360), 20), mute: rect(x + fw - 56, y + 6, 48, 48),
      field, strip: rect(px, y + 64, gw, 36), cells: grid(px, y + 112, cell, 8),
      controls: buttons(px, y + fh - 108, gw, 64), hint: rect(px, y + fh - 36, gw, 24), ...overlays(field, 72),
    };
  }
  if (width > height) {
    const frame = rect(0, 0, width, height);
    const cell = Math.floor(Math.max(44, Math.min(80, (height - 160) / 3, (width * 0.42 - 34) / 4)));
    const gw = cell * 4 + 18;
    const px = width - gw - 8;
    const field = rect(8, 56, px - 16, height - 62);
    const cells = grid(px, 88, cell, 6);
    return {
      mode: 'landscape', frame, pause: rect(8, 4, 48, 48), title: rect(62, 4, 176, 48),
      shield: rect(246, 20, Math.max(80, width - 246 - 64), 16), mute: rect(width - 56, 4, 48, 48),
      field, strip: rect(px, 56, gw, 26), cells,
      controls: buttons(px, height - 58, gw, 52), hint: null, ...overlays(field, 48),
    };
  }
  const fw = Math.min(width, 540);
  const frame = rect((width - fw) / 2, 0, fw, height);
  const x = frame.x;
  const cell = Math.floor(Math.max(44, Math.min(86, (fw - 16 - 24) / 4, (height * 0.36 - 16) / 3)));
  const gw = cell * 4 + 24;
  const gx = x + (fw - gw) / 2;
  const controlsY = height - 66;
  const gridY = controlsY - 8 - (cell * 3 + 16);
  const strip = rect(x + 8, gridY - 38, fw - 16, 32);
  const field = rect(x + 6, 78, fw - 12, strip.y - 84);
  return {
    mode: 'portrait', frame, pause: rect(x + 8, 6, 48, 48), title: rect(x + 62, 6, fw - 124, 48),
    shield: rect(x + 12, 58, fw - 24, 14), mute: rect(x + fw - 56, 6, 48, 48),
    field, strip, cells: grid(gx, gridY, cell, 8),
    controls: buttons(x + 8, controlsY, fw - 16, 56), hint: null, ...overlays(field, 60),
  };
}
