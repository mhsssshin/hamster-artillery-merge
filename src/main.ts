import { TEST_HOOK } from './config';
import { muteForAd, setMuted, sfx, unlockAudio } from './game/audio/sfx';
import { boulderSprite, FAMILY_STYLE, iconSprite, INK, YELLOW } from './game/render/art';
import { burst, clearFx, drawFx, emit, floatText } from './game/render/fx';
import { hamsterSprite, weaponSprite } from './game/render/hamsters';
import { computeLayout, Layout } from './game/render/layout';
import { drawModal, Modal, ModalHost } from './game/render/modals';
import { compact, createView, Drag, drawBossBar, drawFace, drawField, drawGrid, drawHud, drawStrip, mapping } from './game/render/scene';
import { button, hits, inside, L, panel, text } from './game/render/widgets';
import { AIM_MAX_Y, biomeOf, BIOMES, FAMILIES, familyOf, GRID_COLS, GRID_ROWS, laneX, offlineSeeds, OFFLINE_MODAL_MIN, SLOTS, TECH, TECH_IDS, techCost, TPS, WEAPON_NAMES } from './game/sim/balance';
import type { SimEvent } from './game/sim/events';
import { canPrestige } from './game/sim/prestige';
import { createMeta, createRun, GameState } from './game/sim/state';
import { canAirstrike, canSurge, SimInput, stepRun, applyInput } from './game/sim/tick';
import { midgameAllowed } from './platform/adRules';
import { createPlatform } from './platform/crazygames';
import { loadSave, restore, serialize, writeSave } from './platform/storage';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const platform = createPlatform();
const store = {
  getItem: (k: string) => window.localStorage.getItem(k),
  setItem: (k: string, v: string) => window.localStorage.setItem(k, v),
};

const saved = loadSave(store);
const state: GameState = saved ? restore(saved) : createRun(createMeta(), (Date.now() % 2147483647) | 0);
const view = createView();
view.biome = view.prevBiome = biomeOf(state.wave);
let muted = saved?.settings.muted ?? false;
let tutorialDone = saved?.tutorialDone ?? false;
let pendingOffline = saved?.pendingOffline ?? 0;
setMuted(muted);

let layout: Layout;
let dpr = 1;
// below 360px in either direction (a small embed) the whole UI is drawn scaled down
let zoom = 1;
let modal: Modal = 'start';
let drag: Drag | null = null;
let selected = -1;
let pressed = '';
let adBusy = false;
let shownSeeds = state.seeds;
let shake = 0;
let hitstop = 0;
let slowmo = 0;
let banner: { title: string; sub: string; life: number; art: HTMLCanvasElement; color: string } | null = null;
let toast: { value: string; life: number } | null = null;
let dirty = 0;
let playing = false;
let lastRewardedAt: number | null = null;
const midgames: number[] = [];
const sessionStart = performance.now();
const sessionSeconds = () => (performance.now() - sessionStart) / 1000;

function addAwayEarnings(elapsedMs: number): void {
  const seeds = offlineSeeds(elapsedMs, state.cleared, state.meta.tech.nightWatch);
  if (seeds <= 0 || state.cleared < 1) return;
  if (elapsedMs >= OFFLINE_MODAL_MIN * 60000) pendingOffline += seeds;
  else state.seeds += seeds;
}
if (saved?.lastSeenAt) addAwayEarnings(Date.now() - saved.lastSeenAt);

let lastSeen = Date.now();
function save(): void {
  dirty = 0;
  lastSeen = Date.now();
  writeSave(store, serialize(state, { lastSeenAt: lastSeen, pendingOffline, settings: { muted }, tutorialDone }));
}
const markDirty = () => { if (!dirty) dirty = 2; };

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  zoom = Math.min(1, w / 360, h / 360);
  layout = computeLayout(w / zoom, h / zoom);
  drag = null;
  clearFx();
}

// ---------- events → feedback ----------

function react(expr: typeof view.face.expr, seconds: number): void {
  const rank = { idle: 0, reload: 1, fire: 2, hyped: 3, panic: 4, victory: 5 };
  if (view.face.until > view.time && rank[view.face.expr] > rank[expr]) return;
  view.face = { expr, until: view.time + seconds };
}

function announce(title: string, sub: string, art: HTMLCanvasElement, color = YELLOW, life = 1.3): void {
  banner = { title, sub, art, color, life };
}

function handle(events: SimEvent[]): void {
  const m = mapping(layout.field);
  const f = layout.field;
  for (const e of events) {
    switch (e.type) {
      case 'fire': {
        view.recoil[e.slot] = 0.12;
        view.colKick[e.col] = 0.12;
        const x = m.x(laneX(e.col)) + Math.min(24, f.w * 0.05);
        const y = f.y + f.h - m.wallH - 6;
        emit('flash', x, y, FAMILY_STYLE[e.family].ring, (e.family === 'chestnut' ? 16 : 9) * m.u, 0, 0.09);
        if (e.family === 'chestnut' || Math.random() < 0.25) emit('smoke', x, y - 6, '#EDE6D6', 7 * m.u, 30, 0.45);
        if (e.family === 'chestnut') shake = Math.max(shake, 1.5);
        sfx.shot(e.family);
        react('fire', 0.18);
        break;
      }
      case 'beam':
        view.beams.push({ x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, life: 0.18 });
        break;
      case 'hit': {
        const x = m.x(e.x) + (Math.random() - 0.5) * 20;
        // keep numbers inside the battlefield while a boulder is still rolling in
        const y = Math.max(f.y + 44, m.y(e.y) - 10);
        floatText(x, y, compact(e.dmg), e.weak ? YELLOW : '#fff', e.weak ? 19 : 14);
        if (Math.random() < 0.5) emit('flash', x, y + 8, '#FFF3C4', 10 * m.u, 0, 0.1);
        break;
      }
      case 'explode':
        burst('spark', m.x(e.x), m.y(e.y), '#FF8A3D', 14, 7, 220, 0.4);
        emit('ring', m.x(e.x), m.y(e.y), '#FFD166', 90 * m.u, 0, 0.35);
        emit('flash', m.x(e.x), m.y(e.y), '#FF8A3D', 34 * m.u, 0, 0.16);
        sfx.boom();
        shake = Math.max(shake, 3);
        break;
      case 'kill': {
        const x = m.x(e.x);
        const y = Math.max(f.y + 44, m.y(e.y));
        const big = e.kind === 'boss' || e.kind === 'mini';
        burst('debris', x, y, big ? '#7F76AE' : '#9497AA', big ? 40 : 9, big ? 11 : 6, big ? 360 : 210, 0.8);
        burst('smoke', x, y, '#E6DFD0', big ? 12 : 3, 12, 60, 0.6);
        burst('seed', x, y, '#6B5236', big ? 18 : 2, 5, 150, 0.7);
        floatText(x, y - 20, `+${compact(e.seeds)}`, '#FFE266', big ? 24 : 15);
        sfx.crack();
        if (big) {
          slowmo = 0.35;
          shake = 4;
          burst('confetti', x, y, YELLOW, 40, 9, 340, 1.1);
          announce('SHATTERED!', L('지오드 파쇄!', 'Geode smashed!'), hamsterSprite(familyOf(1), 'victory'));
          sfx.boom();
          platform.happytime();
          react('victory', 1.6);
        }
        break;
      }
      case 'bossSpawn':
        announce('BOSS!', e.kind === 'boss' ? L('바이옴 지오드가 굴러온다', 'A biome geode is rolling in') : L('미니보스 등장', 'Mini boss'), boulderSprite(e.kind, 0), '#FF8A5C');
        sfx.alarm();
        shake = 4;
        break;
      case 'bossPhase':
        burst('debris', m.x(e.x), m.y(e.y), '#4C4574', 24, 10, 320, 0.8);
        announce(L('코어 노출!', 'CORE EXPOSED!'), L('받는 피해 +50%', 'Takes +50% damage'), boulderSprite('boss', 0, 1), '#C9A3FF', 1);
        sfx.boom();
        break;
      case 'merge': {
        const c = layout.cells[e.slot];
        const x = c.x + c.w / 2;
        const y = c.y + c.h / 2;
        const color = FAMILY_STYLE[familyOf(e.tier)].ring;
        view.pop[e.slot] = 0.3;
        emit('ring', x, y, YELLOW, c.w * 0.75, 0, 0.35);
        burst('confetti', x, y, color, 12, 7, 200, 0.6);
        floatText(x, y - c.h * 0.35, `T${e.tier}!`, YELLOW, 22);
        toast = { value: `T${e.tier} ${L(WEAPON_NAMES[e.tier - 1][1], WEAPON_NAMES[e.tier - 1][0])}`, life: 1 };
        sfx.merge(e.tier);
        navigator.vibrate?.(10);
        react('hyped', 0.9);
        if (!tutorialDone) tutorialDone = true;
        if (e.evolved) {
          const family = familyOf(e.tier);
          announce(`${family.toUpperCase()}!`, L('계열 진화!', 'Weapon evolved!'), weaponSprite(family, 2), color);
          burst('confetti', f.x + f.w / 2, f.y + f.h * 0.35, color, 40, 9, 340, 1);
          hitstop = 0.05;
          sfx.fanfare();
        }
        markDirty();
        break;
      }
      case 'place':
        view.pop[e.slot] = 0.18;
        react('reload', 0.4);
        markDirty();
        break;
      case 'waveStart':
        if (e.wave <= 3 && !state.aim) toast = { value: L('전장을 탭·드래그하면 조준!', 'Tap or drag the field to aim!'), life: 2.6 };
        if (biomeOf(e.wave) !== view.biome) {
          view.prevBiome = view.biome;
          view.biome = biomeOf(e.wave);
          view.fade = 1.2;
          announce('WELCOME TO', BIOMES[view.biome], hamsterSprite('acorn', 'victory'), '#BFE6FF', 1.6);
        }
        break;
      case 'waveClear':
        if (!banner) announce('WAVE CLEAR!', `WAVE ${e.wave}`, hamsterSprite(familyOf(1), 'victory'), '#4FD1A5', 0.9);
        sfx.coin();
        react('victory', 1);
        view.cheer = 1.4;
        save();
        maybeMidgame(e.wave);
        break;
      case 'shieldHit': {
        const x = m.x(e.x);
        const y = f.y + f.h - m.wallH;
        view.hurt = 0.35;
        shake = Math.max(shake, 3);
        burst('debris', x, y, '#9497AA', 8, 6, 200, 0.6);
        floatText(x, y - 12, `-${e.damage}`, '#FF5A4E', 20);
        sfx.hurt();
        react('panic', 0.7);
        break;
      }
      case 'breach':
        drag = null;
        modal = 'breach';
        sfx.alarm();
        navigator.vibrate?.(30);
        save();
        break;
      case 'revive':
        modal = null;
        save();
        break;
      case 'airstrike':
        shake = 4;
        slowmo = 0.3;
        for (let i = 0; i < 6; i++) emit('flash', f.x + Math.random() * f.w, f.y + Math.random() * f.h * 0.6, '#FF8A3D', 40, 0, 0.35);
        announce('BOOM!', L('보급 폭격 + T2 지급', 'Airstrike + free T2'), iconSprite('bomb'), '#FF8A5C', 1);
        sfx.boom();
        break;
      case 'prestige':
        clearFx();
        view.prevBiome = view.biome = 0;
        shownSeeds = state.seeds;
        burst('confetti', f.x + f.w / 2, f.y + f.h / 2, YELLOW, 80, 10, 420, 1.3);
        announce('RE-ENLIST!', L(`황금 씨앗 +${e.gain}`, `+${e.gain} golden seeds`), iconSprite('gold'), YELLOW, 2);
        sfx.fanfare();
        platform.happytime();
        save();
        break;
      case 'tech':
        sfx.merge(8);
        save();
        break;
      case 'deny':
        toast = {
          value: e.reason === 'seeds' ? L(`씨앗 부족 (필요 ${e.need})`, `Need ${e.need} seeds`)
            : e.reason === 'full' ? L('칸과 대기 벨트가 가득 찼어요', 'Board and belt are full') : L('잠시 후 다시', 'Not ready yet'),
          life: 1.2,
        };
        sfx.deny();
        break;
    }
  }
}

function dispatch(input: SimInput): void {
  const out: SimEvent[] = [];
  applyInput(state, input, out);
  if (input.type === 'buy' && out.some((e) => e.type !== 'deny')) sfx.coin();
  markDirty();
  handle(out);
}

// ---------- ads ----------

async function withAd(type: 'rewarded' | 'midgame'): Promise<boolean> {
  adBusy = true;
  muteForAd(true);
  platform.gameplayStop();
  const result = await platform.requestAd(type);
  muteForAd(false);
  adBusy = false;
  if (playing) platform.gameplayStart();
  return result.ok;
}

function rewarded(then: () => void): void {
  if (adBusy) return;
  void withAd('rewarded').then((ok) => {
    if (!ok) { toast = { value: L('광고를 불러올 수 없어요', 'Ad unavailable'), life: 1.5 }; return; }
    lastRewardedAt = sessionSeconds();
    then();
    save();
  });
}

function maybeMidgame(clearedWave: number): void {
  if (platform.env !== 'crazygames' || adBusy) return;
  if (!midgameAllowed({ now: sessionSeconds(), history: midgames, lastRewardedAt, clearedWave })) return;
  midgames.push(sessionSeconds());
  void withAd('midgame');
}

// ---------- modals ----------

function open(next: Modal): void {
  if (modal === 'start' && next === null) {
    unlockAudio();
    playing = true;
    platform.gameplayStart();
    next = pendingOffline > 0 ? 'offline' : state.phase === 'breach' ? 'breach' : null;
  }
  modal = next;
  drag = null;
  selected = -1;
}

const host: ModalHost = {
  get state() { return state; },
  get frame() { return layout.frame; },
  get time() { return view.time; },
  get pressed() { return pressed; },
  get muted() { return muted; },
  get offline() { return pendingOffline; },
  get adLabel() { return platform.env === 'crazygames' ? '▶ AD' : L('▶ 체험(광고 없음)', '▶ Demo (no ad)'); },
  dispatch,
  open,
  rewarded,
  claimOffline(multiplier) {
    const amount = pendingOffline * multiplier;
    pendingOffline = 0;
    dispatch({ type: 'grantSeeds', amount });
    sfx.coin();
    open(null);
    save();
  },
  toggleMute() {
    muted = !muted;
    setMuted(muted);
    save();
  },
};

// ---------- drawing ----------

function drawControls(): void {
  const [supply, shop, auto, school] = layout.controls;
  button(ctx, 'supply', supply, { icon: iconSprite('supply'), label: L('보급', 'Supply'), pressed }, () => dispatch({ type: 'supplyTap' }));
  const cool = Math.max(0, state.tapReadyAt - state.tick) / (2.5 * TPS);
  if (cool > 0) { ctx.fillStyle = 'rgba(43,33,24,.35)'; ctx.fillRect(supply.x + 3, supply.y + supply.h - 3 - (supply.h - 6) * cool, supply.w - 6, (supply.h - 6) * cool); }
  button(ctx, 'shop', shop, { icon: iconSprite('shop'), label: L('상점', 'Shop'), pressed }, () => open(modal === 'shop' ? null : 'shop'));

  const chip = state.meta.tech.autoChip > 0;
  const surge = Math.ceil((state.surgeUntil - state.tick) / TPS);
  const wait = Math.ceil((state.surgeReadyAt - state.tick) / TPS);
  const label = chip ? L('자동 ON', 'Auto ON') : surge > 0 ? `${surge}s` : wait > 0 ? L(`대기 ${wait}s`, `Wait ${wait}s`)
    : platform.env === 'crazygames' ? '▶AD 120s' : L('▶체험 120s', '▶Demo 120s');
  button(ctx, 'auto', auto, { icon: iconSprite('auto'), label, enabled: !chip && canSurge(state) && state.wave >= 4, fill: '#BFE6FF', pressed }, () => rewarded(() => dispatch({ type: 'surge' })));
  if (chip || surge > 0) { ctx.strokeStyle = '#4FD1A5'; ctx.lineWidth = 4; ctx.beginPath(); ctx.roundRect(auto.x, auto.y, auto.w, auto.h, 14); ctx.stroke(); }

  const ready = canPrestige(state);
  const affordable = TECH_IDS.some((id) => state.meta.tech[id] < TECH[id].max && state.meta.goldenSeeds >= techCost(id, state.meta.tech[id]));
  button(ctx, 'academy', school, { icon: iconSprite('school'), label: ready ? L('재입대!', 'Re-Enlist!') : L('사관학교', 'Academy'), fill: ready ? '#4FD1A5' : YELLOW, pressed }, () => open('academy'));
  if (ready || affordable) {
    ctx.fillStyle = '#FF5A4E'; ctx.strokeStyle = INK; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(school.x + school.w - 6, school.y + 6, 7 + Math.sin(view.time * 5), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

function drawBanner(dt: number): void {
  if (!banner) return;
  banner.life -= dt;
  if (banner.life <= 0) { banner = null; return; }
  const f = layout.field;
  const w = Math.min(f.w * 0.88, 340);
  const h = Math.min(96, f.h * 0.3);
  const pop = Math.min(1, banner.life * 6);
  ctx.save();
  ctx.translate(f.x + f.w / 2, f.y + Math.max(h * 0.8 + 56, f.h * 0.34));
  ctx.rotate(-0.04);
  ctx.scale(pop, pop);
  ctx.fillStyle = banner.color; ctx.strokeStyle = INK; ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18;
    const d = i % 2 ? 0.86 : 1.02;
    ctx.lineTo(Math.cos(a) * (w / 2) * d, Math.sin(a) * (h / 2) * d);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.drawImage(banner.art, -w / 2 + 6, -h * 0.42, h * 0.84, h * 0.84);
  const tx = h * 0.3;
  text(ctx, banner.title, tx, -h * 0.13, Math.min(26, h * 0.3), { color: '#fff', outline: 6, max: w - h - 24 });
  text(ctx, banner.sub, tx, h * 0.2, Math.min(13, h * 0.17), { max: w - h - 30 });
  ctx.restore();
}

function drawHint(): void {
  if (tutorialDone || modal || drag) return;
  for (let i = 0; i < SLOTS; i++) {
    for (let j = i + 1; j < SLOTS; j++) {
      const a = state.board[i];
      if (!a || a.tier !== state.board[j]?.tier) continue;
      const from = layout.cells[i];
      const to = layout.cells[j];
      const k = Math.min(1, ((view.time % 1.6) / 1.6) * 1.35);
      const x = from.x + from.w / 2 + (to.x - from.x) * k;
      const y = from.y + from.h * 0.7 + (to.y - from.y) * k;
      ctx.fillStyle = '#FFF8E8'; ctx.strokeStyle = INK; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect(x - 8, y - 6, 16, 34, 8); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(x - 16, y + 16, 34, 26, 12); ctx.fill(); ctx.stroke();
      // put the caption on a row that holds neither of the two twins
      const row = Array.from({ length: GRID_ROWS }, (_, r) => r).find((r) => r > 0 && r !== Math.floor(i / GRID_COLS) && r !== Math.floor(j / GRID_COLS))!;
      const first = layout.cells[row * GRID_COLS];
      const last = layout.cells[GRID_COLS - 1];
      const label = { x: first.x, y: first.y + first.h / 2 - 12, w: last.x + last.w - first.x, h: 24 };
      panel(ctx, label, '#FFE27A', 12, 2.5);
      text(ctx, L('같은 무기를 끌어서 합치기!', 'Drag to merge twins!'), label.x + label.w / 2, label.y + 13, 13, { max: label.w - 10 });
      return;
    }
  }
}

function render(dt: number): void {
  hits.length = 0;
  const w = canvas.width / dpr / zoom;
  const h = canvas.height / dpr / zoom;
  ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, 0, 0);
  ctx.fillStyle = '#5A3F2A';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#6E4F34';
  for (let x = -h; x < w; x += 56) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 24, 0); ctx.lineTo(x + h + 24, h); ctx.lineTo(x + h, h); ctx.fill(); }

  const sx = shake > 0 ? (Math.random() - 0.5) * shake * 2 : 0;
  const sy = shake > 0 ? (Math.random() - 0.5) * shake * 2 : 0;
  ctx.save();
  ctx.translate(sx, sy);
  drawField(ctx, state, view, layout.field, dpr * zoom);
  ctx.restore();

  drawHud(ctx, state, layout);
  button(ctx, 'pause', layout.pause, { icon: iconSprite('pause'), pressed }, () => open('pause'));
  button(ctx, 'mute', layout.mute, { icon: iconSprite(muted ? 'mute' : 'sound'), fill: '#BFE6FF', pressed }, () => host.toggleMute());
  drawBossBar(ctx, state, layout.bossBar);
  drawFace(ctx, state, view, layout.face);
  const bombReady = canAirstrike(state);
  const lock = state.airstrikeWave - state.wave;
  button(ctx, 'bomb', layout.bomb, { icon: iconSprite('bomb'), enabled: bombReady, fill: '#FF8A5C', pressed }, () => rewarded(() => dispatch({ type: 'airstrike' })));
  text(ctx, bombReady ? (platform.env === 'crazygames' ? '▶AD' : L('▶체험', '▶Demo')) : lock > 0 ? `W+${lock}` : '', layout.bomb.x + layout.bomb.w / 2, layout.bomb.y + layout.bomb.h + 9, 11, { color: '#fff', outline: 3.5 });
  if (state.aim) button(ctx, 'aimReset', layout.aimReset, { label: L('정면', 'Ahead'), fill: '#fff', size: 12, pressed }, () => dispatch({ type: 'aimReset' }));

  shownSeeds += (state.seeds - shownSeeds) * Math.min(1, dt * 12);
  if (Math.abs(state.seeds - shownSeeds) < 1) shownSeeds = state.seeds;
  drawStrip(ctx, state, layout.strip, shownSeeds);
  drawGrid(ctx, state, view, layout, drag, selected);
  drawControls();
  if (layout.hint) text(ctx, L('전장 탭 조준 · Space 보급 · B 상점 · C 정면', 'Click field to aim · Space supply · B shop · C ahead'), layout.hint.x + layout.hint.w / 2, layout.hint.y + 12, 12, { color: '#FFF3D6', max: layout.hint.w });

  drawFx(ctx, modal && modal !== 'shop' ? 0 : dt);
  drawBanner(dt);
  drawHint();

  if (toast) {
    toast.life -= dt;
    const f = layout.field;
    const tw = Math.min(f.w - 20, 280);
    panel(ctx, { x: f.x + (f.w - tw) / 2, y: f.y + f.h * 0.62, w: tw, h: 34 }, '#FFF3D6', 17, 3);
    text(ctx, toast.value, f.x + f.w / 2, f.y + f.h * 0.62 + 18, 14, { max: tw - 16 });
    if (toast.life <= 0) toast = null;
  }
  if (modal) {
    hits.length = 0;
    drawModal(ctx, modal, host);
  }
  if (adBusy) {
    hits.length = 0;
    ctx.fillStyle = 'rgba(20,14,8,.7)';
    ctx.fillRect(0, 0, w, h);
    text(ctx, L('불러오는 중…', 'Loading…'), w / 2, h / 2, 20, { color: '#fff' });
  }
}

// ---------- loop ----------

let last = performance.now();
let acc = 0;
let saveClock = 0;
const paused = () => adBusy || document.hidden || (modal !== null && modal !== 'shop' && modal !== 'breach');

function update(dt: number): void {
  view.time += dt;
  if (!paused()) {
    if (hitstop > 0) hitstop -= dt;
    else {
      acc += Math.min(dt, 0.1) * (slowmo > 0 ? 0.35 : 1);
      slowmo = Math.max(0, slowmo - dt);
      let steps = 0;
      while (acc >= 1 / TPS && steps < 6) {
        handle(stepRun(state));
        acc -= 1 / TPS;
        steps++;
      }
      if (steps === 6) acc = 0;
    }
  }
  for (let i = 0; i < SLOTS; i++) {
    view.recoil[i] = Math.max(0, view.recoil[i] - dt);
    view.pop[i] = Math.max(0, view.pop[i] - dt);
  }
  for (let i = 0; i < GRID_COLS; i++) view.colKick[i] = Math.max(0, view.colKick[i] - dt);
  view.cheer = Math.max(0, view.cheer - dt);
  for (const b of view.beams) b.life -= dt;
  view.beams = view.beams.filter((b) => b.life > 0);
  view.fade = Math.max(0, view.fade - dt);
  view.hurt = Math.max(0, view.hurt - dt);
  shake = Math.max(0, shake - dt * 14);
  saveClock += dt;
  if (dirty) { dirty -= dt; if (dirty <= 0) save(); }
  if (saveClock > 5) { saveClock = 0; if (!document.hidden) save(); }
}

function frame(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  update(dt);
  render(dt);
  requestAnimationFrame(frame);
}

// ---------- input ----------

const cellAt = (x: number, y: number) => layout.cells.findIndex((c) => inside(c, x, y));
let pointer: number | null = null;
let aiming = false;

/** Tap or drag on the battlefield to point every gun there. */
function aimAt(x: number, y: number): void {
  const m = mapping(layout.field);
  applyInput(state, { type: 'aim', x: m.simX(x), y: Math.min(AIM_MAX_Y, m.simY(y)) }, []);
}

canvas.addEventListener('pointerdown', (ev) => {
  if (pointer !== null) return;
  pointer = ev.pointerId;
  canvas.setPointerCapture(ev.pointerId);
  unlockAudio();
  const x = ev.clientX / zoom;
  const y = ev.clientY / zoom;
  const hit = [...hits].reverse().find((h) => inside(h.rect, x, y));
  if (hit) { pressed = hit.id; sfx.tap(); return; }
  if (modal) return;
  if (inside(layout.field, x, y)) {
    aiming = true;
    selected = -1;
    aimAt(x, y);
    return;
  }
  const cell = cellAt(x, y);
  if (cell >= 0 && state.board[cell]) drag = { from: cell, x, y, moved: false };
  else if (cell >= 0 && selected >= 0) { dispatch({ type: 'move', from: selected, to: cell }); selected = -1; }
  else selected = -1;
});

canvas.addEventListener('pointermove', (ev) => {
  if (ev.pointerId !== pointer) return;
  if (aiming) {
    if (!modal) aimAt(ev.clientX / zoom, ev.clientY / zoom);
    return;
  }
  if (!drag) return;
  if (!drag.moved) {
    const c = layout.cells[drag.from];
    if (Math.hypot(ev.clientX / zoom - drag.x, ev.clientY / zoom - drag.y) < Math.min(12, c.w * 0.2)) return;
    drag.moved = true;
    selected = -1;
  }
  drag.x = ev.clientX / zoom;
  drag.y = ev.clientY / zoom;
});

function release(ev: PointerEvent, cancelled: boolean): void {
  if (ev.pointerId !== pointer) return;
  pointer = null;
  aiming = false;
  const x = ev.clientX / zoom;
  const y = ev.clientY / zoom;
  if (pressed) {
    const hit = [...hits].reverse().find((h) => h.id === pressed && inside(h.rect, x, y));
    pressed = '';
    if (hit && !cancelled) hit.action();
    return;
  }
  if (!drag) return;
  const { from, moved } = drag;
  drag = null;
  if (cancelled) return;
  const to = cellAt(x, y);
  if (moved) {
    if (to >= 0) dispatch({ type: 'move', from, to });
  } else if (selected >= 0 && selected !== from) {
    dispatch({ type: 'move', from: selected, to: from });
    selected = -1;
  } else {
    selected = selected === from ? -1 : from;
  }
}
canvas.addEventListener('pointerup', (ev) => release(ev, false));
canvas.addEventListener('pointercancel', (ev) => release(ev, true));
canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());

window.addEventListener('keydown', (ev) => {
  if (ev.repeat || adBusy) return;
  if (ev.code === 'Space') ev.preventDefault();
  if (modal === 'start') { if (ev.code === 'Space' || ev.code === 'Enter') open(null); return; }
  if (modal === 'breach' || modal === 'offline') return;
  if (ev.code === 'Escape') open(modal ? null : 'pause');
  else if (ev.code === 'KeyP') open(modal === 'pause' ? null : 'pause');
  else if (ev.code === 'KeyB') open(modal === 'shop' ? null : 'shop');
  else if (modal) return;
  else if (ev.code === 'Space') dispatch({ type: 'supplyTap' });
  else if (ev.code === 'KeyC') dispatch({ type: 'aimReset' });
  else if (ev.code === 'KeyA' && canSurge(state) && state.wave >= 4) rewarded(() => dispatch({ type: 'surge' }));
});

window.addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    save();
    platform.gameplayStop();
  } else {
    last = performance.now();
    addAwayEarnings(Date.now() - lastSeen);
    if (pendingOffline > 0 && modal !== 'start' && state.phase !== 'breach') open('offline');
    save();
    if (playing) platform.gameplayStart();
  }
});
window.addEventListener('pagehide', save);

// ---------- boot ----------

const bar = document.getElementById('bar')!;
const progress = (v: number) => { bar.style.width = `${Math.round(v * 100)}%`; };
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

async function boot(): Promise<void> {
  progress(0.15);
  await platform.init();
  platform.loadingStart();
  progress(0.35);
  const jobs: (() => unknown)[] = [
    ...FAMILIES.map((f) => () => [hamsterSprite(f, 'idle'), hamsterSprite(f, 'fire'), weaponSprite(f, 0)]),
    () => (['roller', 'splitter', 'mini', 'boss'] as const).map((k) => boulderSprite(k, 0)),
  ];
  for (let i = 0; i < jobs.length; i++) {
    jobs[i]();
    progress(0.35 + (0.65 * (i + 1)) / jobs.length);
    await nextFrame();
  }
  resize();
  last = performance.now();
  requestAnimationFrame(frame);
  document.getElementById('boot')!.remove();
  platform.loadingStop();
}

/** Debug and end-to-end test hook. */
(window as unknown as Record<string, unknown>)[TEST_HOOK] = {
  state: () => state,
  layout: () => layout,
  zoom: () => zoom,
  modal: () => modal,
  hits: () => hits.map((h) => ({ id: h.id, rect: h.rect })),
  open,
  dispatch,
  save,
  advance(seconds: number) {
    for (let i = 0; i < seconds * TPS && state.phase !== 'breach'; i++) handle(stepRun(state));
  },
};

void boot();
