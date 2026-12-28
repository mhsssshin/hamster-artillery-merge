// Synthesised sound effects (Web Audio), no audio files.
import type { Family } from '../sim/balance';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let suspendedForAd = false;
const lastPlayed: Record<string, number> = {};

export function unlockAudio(): void {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    void ctx.resume();
  } catch {
    ctx = null;
  }
}

export function setMuted(value: boolean): void { muted = value; }
export function muteForAd(value: boolean): void { suspendedForAd = value; }

function ready(key: string, gap: number): boolean {
  if (!ctx || muted || suspendedForAd) return false;
  if (ctx.currentTime - (lastPlayed[key] ?? -1) < gap) return false;
  lastPlayed[key] = ctx.currentTime;
  return true;
}

function tone(freq: number, to: number, duration: number, type: OscillatorType, volume: number, delay = 0): void {
  const t = ctx!.currentTime + delay;
  const osc = ctx!.createOscillator();
  const gain = ctx!.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + duration);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain).connect(master!);
  osc.start(t);
  osc.stop(t + duration);
}

const SHOT: Record<Family, [number, number, number, OscillatorType, number]> = {
  acorn: [520, 180, 0.06, 'triangle', 0.12],
  popcorn: [760, 300, 0.05, 'square', 0.05],
  walnut: [200, 90, 0.05, 'sawtooth', 0.07],
  chestnut: [150, 45, 0.25, 'sine', 0.3],
  sunflower: [900, 220, 0.18, 'sawtooth', 0.08],
};

export const sfx = {
  shot(family: Family): void { if (ready(`s${family}`, 0.09)) tone(...SHOT[family]); },
  crack(): void { if (ready('crack', 0.07)) { tone(180, 50, 0.12, 'square', 0.1); tone(90, 40, 0.16, 'sine', 0.2); } },
  boom(): void { if (ready('boom', 0.15)) { tone(130, 30, 0.45, 'sine', 0.5); tone(260, 40, 0.3, 'sawtooth', 0.12); } },
  merge(tier: number): void { if (ready('merge', 0.05)) { const f = 320 + tier * 26; tone(f, f * 1.5, 0.1, 'triangle', 0.25); tone(f * 1.5, f * 2, 0.16, 'triangle', 0.2, 0.08); } },
  coin(): void { if (ready('coin', 0.08)) { tone(1050, 1050, 0.05, 'square', 0.05); tone(1500, 1500, 0.09, 'square', 0.05, 0.05); } },
  tap(): void { if (ready('tap', 0.04)) tone(430, 320, 0.05, 'triangle', 0.18); },
  deny(): void { if (ready('deny', 0.2)) tone(200, 130, 0.16, 'square', 0.09); },
  hurt(): void { if (ready('hurt', 0.2)) tone(120, 60, 0.2, 'sawtooth', 0.2); },
  alarm(): void { if (ready('alarm', 0.8)) for (let i = 0; i < 3; i++) tone(620, 420, 0.18, 'square', 0.09, i * 0.22); },
  fanfare(): void { if (ready('fanfare', 0.6)) [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.22, i * 0.1)); },
};
