// Canvas modals: start, pause, shop, academy, re-enlist, offline earnings and bunker breach.
import {
  PRESTIGE_MIN_WAVE, PRESTIGE_REPEAT_WAVE, REPAIR_COST, SHOP_MAX_TIER, TECH, TECH_IDS, techCost, TechId, tokenCost, WEAPON_NAMES,
} from '../sim/balance';
import { canPrestige, prestigeGain } from '../sim/prestige';
import {
  bonusClaimable, canClaimSupply, questClaimable, QuestId, RetentionState, SUPPLY_REWARDS, supplyReward,
} from '../sim/retention';
import type { GameState } from '../sim/state';
import type { SimInput } from '../sim/tick';
import { iconSprite } from './art';
import type { Rect } from './layout';
import { compact, drawGunner } from './scene';
import { button, L, panel, text } from './widgets';

export type Modal = null | 'pause' | 'shop' | 'academy' | 'prestige' | 'offline' | 'daily' | 'breach';

export interface ModalHost {
  state: GameState;
  frame: Rect;
  time: number;
  pressed: string;
  muted: boolean;
  offline: number;
  adLabel: string;
  dispatch(input: SimInput): void;
  open(modal: Modal): void;
  rewarded(then: () => void): void;
  claimOffline(multiplier: number): void;
  toggleMute(): void;
  retention: RetentionState;
  today: string;
  claimSupply(): void;
  claimQuest(index: number): void;
  claimBonus(): void;
}

export const QUEST_TEXT: Record<QuestId, [string, string]> = {
  kills: ['바위 부수기', 'Smash boulders'],
  merges: ['무기 머지하기', 'Merge weapons'],
  waves: ['웨이브 클리어', 'Clear waves'],
  buys: ['상점에서 구매', 'Buy from the shop'],
  supply: ['보급 탭하기', 'Tap supply'],
  boss: ['미니보스·보스 처치', 'Beat a mini/boss'],
};

const TECH_TEXT: Record<TechId, [string, string, string, string]> = {
  firepower: ['화력 훈련', 'Firepower', '데미지 +8%', 'Damage +8%'],
  rapid: ['속사 훈련', 'Rapid Drills', '공속 +4%', 'Fire rate +4%'],
  vault: ['씨앗 금고', 'Seed Vault', '씨앗 +10%', 'Seeds +10%'],
  masonry: ['벙커 보강', 'Masonry', '실드 +10%', 'Shield +10%'],
  fieldKit: ['야전 장비', 'Field Kit', '시작 씨앗 +40', 'Start seeds +40'],
  headStart: ['선발대', 'Head Start', '시작 티어 +1', 'Start tier +1'],
  autoChip: ['자동 머지 칩', 'Auto Chip', '상시 자동 머지', 'Always auto-merge'],
  supplyLine: ['보급선', 'Supply Line', '보급 주기 -5%', 'Supply time -5%'],
  goldenTouch: ['황금 손', 'Golden Touch', '황금 씨앗 +10%', 'Gold seeds +10%'],
  nightWatch: ['야간 경계', 'Night Watch', '오프라인 +15%', 'Offline +15%'],
};

/** Dim the screen and return a centred box that always fits inside the frame. */
function sheet(ctx: CanvasRenderingContext2D, host: ModalHost, width: number, height: number, title: string, close: boolean): Rect {
  const f = host.frame;
  ctx.fillStyle = 'rgba(30,20,12,.55)';
  ctx.fillRect(-2000, -2000, 6000, 6000);
  const w = Math.min(width, f.w - 16);
  const h = Math.min(height, f.h - 16);
  const box = { x: f.x + (f.w - w) / 2, y: f.y + (f.h - h) / 2, w, h };
  panel(ctx, box, '#FFF3D6', 22, 4);
  text(ctx, title, box.x + w / 2, box.y + 26, 21, { max: w - 110 });
  if (close) button(ctx, 'close', { x: box.x + w - 52, y: box.y + 6, w: 44, h: 44 }, { icon: iconSprite('close'), fill: '#fff', pressed: host.pressed }, () => host.open(null));
  return box;
}

export function drawModal(ctx: CanvasRenderingContext2D, modal: Modal, host: ModalHost): void {
  const s = host.state;
  const p = host.pressed;
  if (modal === 'pause') {
    const b = sheet(ctx, host, 320, 250, L('잠시 멈춤', 'Paused'), true);
    button(ctx, 'resume', { x: b.x + 24, y: b.y + 60, w: b.w - 48, h: 52 }, { label: L('계속하기', 'Resume'), pressed: p }, () => host.open(null));
    button(ctx, 'sound', { x: b.x + 24, y: b.y + 122, w: b.w - 48, h: 48 }, { label: host.muted ? L('소리 켜기', 'Unmute') : L('소리 끄기', 'Mute'), fill: '#BFE6FF', pressed: p }, () => host.toggleMute());
    text(ctx, L('전장을 탭·드래그해 조준 (C 정면)', 'Tap or drag the field to aim (C: straight)'), b.x + b.w / 2, b.y + 196, 12, { color: '#6B5236', max: b.w - 24 });
    text(ctx, L('Space 보급 · B 상점 · A 자동머지 · Esc 일시정지', 'Space supply · B shop · A auto · Esc pause'), b.x + b.w / 2, b.y + 218, 11, { color: '#8A6A3C', max: b.w - 24 });
    return;
  }
  if (modal === 'shop') {
    const b = sheet(ctx, host, 420, 60 + 3 * 82 + 16, L('씨앗 상점', 'Seed Shop'), true);
    const cw = (b.w - 36) / 2;
    const ch = (b.h - 72) / 3 - 8;
    for (let tier = 1; tier <= SHOP_MAX_TIER; tier++) {
      const r = { x: b.x + 14 + ((tier - 1) % 2) * (cw + 8), y: b.y + 58 + Math.floor((tier - 1) / 2) * (ch + 8), w: cw, h: ch };
      const cost = tokenCost(tier);
      button(ctx, `buy${tier}`, r, { label: '', fill: s.seeds >= cost ? '#FFE27A' : '#E9DBB8', pressed: p }, () => host.dispatch({ type: 'buy', tier }));
      drawGunner(ctx, tier, r.x + ch * 0.5, r.y + ch / 2, ch * 0.92, 'idle', host.time, 0, tier);
      const [en, ko] = WEAPON_NAMES[tier - 1];
      text(ctx, `T${tier} ${L(ko, en)}`, r.x + ch + 2, r.y + ch * 0.34, 14, { align: 'left', max: cw - ch - 8 });
      ctx.drawImage(iconSprite('seed'), r.x + ch + 2, r.y + ch * 0.54, 18, 18);
      text(ctx, compact(cost), r.x + ch + 23, r.y + ch * 0.54 + 10, 15, { align: 'left', max: cw - ch - 30 });
    }
    text(ctx, `${L('보유 씨앗', 'Seeds')} ${compact(s.seeds)}`, b.x + 14 + cw + 8 + cw / 2, b.y + 58 + 2 * (ch + 8) + ch / 2, 14, { max: cw });
    return;
  }
  if (modal === 'academy') {
    const wide = host.frame.w > 620;
    const b = sheet(ctx, host, wide ? 620 : 420, 60 + 5 * 74 + 64, L('해바라기 사관학교', 'Sunflower Academy'), true);
    ctx.drawImage(iconSprite('gold'), b.x + 12, b.y + 14, 22, 22);
    text(ctx, compact(s.meta.goldenSeeds), b.x + 36, b.y + 27, 16, { align: 'left', max: 50 });
    const cw = (b.w - 30) / 2;
    const ch = (b.h - 52 - 60) / 5 - 5;
    TECH_IDS.forEach((id, i) => {
      const level = s.meta.tech[id];
      const max = level >= TECH[id].max;
      const cost = max ? 0 : techCost(id, level);
      const [ko, en, koFx, enFx] = TECH_TEXT[id];
      const r = { x: b.x + 12 + (i % 2) * (cw + 6), y: b.y + 52 + Math.floor(i / 2) * (ch + 5), w: cw, h: ch };
      const can = !max && s.meta.goldenSeeds >= cost;
      button(ctx, `tech_${id}`, r, { label: '', fill: can ? '#FFE27A' : '#F4E7C5', pressed: p }, () => host.dispatch({ type: 'tech', id }));
      text(ctx, `${L(ko, en)} ${level}/${TECH[id].max}`, r.x + cw / 2, r.y + ch * 0.3, 13, { max: cw - 10 });
      text(ctx, `${L(koFx, enFx)} · ${max ? 'MAX' : `${L('황금', 'Gold')} ${cost}`}`, r.x + cw / 2, r.y + ch * 0.7, 11, { color: '#6B5236', max: cw - 10 });
    });
    const unlocked = canPrestige(s);
    button(ctx, 'openPrestige', { x: b.x + 12, y: b.y + b.h - 56, w: b.w - 24, h: 46 }, {
      label: unlocked ? L(`재입대하기 (+${prestigeGain(s)} 황금 씨앗)`, `Re-Enlist (+${prestigeGain(s)} gold)`)
        : s.meta.bestWave >= PRESTIGE_MIN_WAVE ? L(`재입대: 이번 판 W${PRESTIGE_REPEAT_WAVE} 클리어 필요`, `Re-Enlist: clear W${PRESTIGE_REPEAT_WAVE} this run`)
          : L(`재입대: W${PRESTIGE_MIN_WAVE} 클리어 시 해금`, `Re-Enlist unlocks at wave ${PRESTIGE_MIN_WAVE}`),
      enabled: unlocked, fill: '#4FD1A5', pressed: p,
    }, () => host.open('prestige'));
    return;
  }
  if (modal === 'prestige') {
    const b = sheet(ctx, host, 340, 320, 'RE-ENLIST!', true);
    ctx.drawImage(iconSprite('gold'), b.x + b.w / 2 - 34, b.y + 48, 68, 68);
    text(ctx, L(`황금 씨앗 +${prestigeGain(s)}`, `+${prestigeGain(s)} golden seeds`), b.x + b.w / 2, b.y + 134, 20, { max: b.w - 20 });
    text(ctx, L('웨이브·무기·씨앗은 초기화, 연구는 유지', 'Run resets; research stays'), b.x + b.w / 2, b.y + 160, 12, { color: '#6B5236', max: b.w - 20 });
    const go = (double: boolean) => { host.dispatch({ type: 'prestige', double }); host.open('academy'); };
    button(ctx, 'prestigePlain', { x: b.x + 20, y: b.y + 184, w: b.w - 40, h: 54 }, { label: L(`그냥 재입대 (+${prestigeGain(s)})`, `Re-Enlist (+${prestigeGain(s)})`), pressed: p }, () => go(false));
    button(ctx, 'prestigeDouble', { x: b.x + 20, y: b.y + 248, w: b.w - 40, h: 54 }, { label: `${host.adLabel} ${L('2배', '2×')} (+${prestigeGain(s, true)})`, fill: '#BFE6FF', pressed: p }, () => host.rewarded(() => go(true)));
    return;
  }
  if (modal === 'offline') {
    // Return modal: offline earnings + today's supply + quest status in one place.
    // closing keeps every reward; they are offered again on the next visit
    const r = host.retention;
    const b = sheet(ctx, host, 360, 400, L('돌아왔군요!', 'Welcome back!'), false);
    button(ctx, 'offlineLater', { x: b.x + b.w - 68, y: b.y + 8, w: 60, h: 40 }, { label: L('나중에', 'Later'), fill: '#fff', size: 12, pressed: p }, () => host.open(null));
    ctx.drawImage(iconSprite('seed'), b.x + 24, b.y + 52, 44, 44);
    text(ctx, `+${compact(host.offline)}`, b.x + 78, b.y + 68, 24, { align: 'left' });
    text(ctx, L('자리를 비운 동안 모은 씨앗 (8시간 최대)', 'Seeds gathered while away (8h max)'), b.x + 78, b.y + 90, 11, { align: 'left', color: '#6B5236', max: b.w - 90 });
    const supplyReady = canClaimSupply(r, host.today);
    const reward = supplyReward(r);
    text(ctx, supplyReady
      ? L(`오늘의 해바라기 보급 D${r.supplyDay}: 씨앗 ${reward.seeds}${reward.golden ? ` + 황금 ${reward.golden}` : ''}`,
          `Today's supply D${r.supplyDay}: ${reward.seeds} seeds${reward.golden ? ` + ${reward.golden} gold` : ''}`)
      : L('오늘의 보급은 이미 받았어요', "Today's supply already claimed"),
      b.x + b.w / 2, b.y + 122, 13, { color: supplyReady ? '#B9791C' : '#8A6A3C', max: b.w - 24 });
    const doneCount = r.quests.filter((q) => q.claimed).length;
    const readyCount = r.quests.filter(questClaimable).length;
    text(ctx, L(`일일 퀘스트 ${doneCount}/3 완료${readyCount ? ` · 보상 ${readyCount}개 대기` : ''}`,
        `Daily quests ${doneCount}/3 done${readyCount ? ` · ${readyCount} reward(s) waiting` : ''}`),
      b.x + b.w / 2, b.y + 144, 13, { color: '#6B5236', max: b.w - 24 });
    button(ctx, 'offlinePlain', { x: b.x + 20, y: b.y + 166, w: b.w - 40, h: 48 }, { label: L('그냥 받기', 'Collect'), pressed: p }, () => host.claimOffline(1));
    button(ctx, 'offlineDouble', { x: b.x + 20, y: b.y + 222, w: b.w - 40, h: 48 }, { label: `${host.adLabel} ${L('2배 받기', 'Collect 2×')} (+${compact(host.offline * 2)})`, fill: '#BFE6FF', pressed: p }, () => host.rewarded(() => host.claimOffline(2)));
    button(ctx, 'openDaily', { x: b.x + 20, y: b.y + 278, w: b.w - 40, h: 48 }, {
      label: L('해바라기 보급 · 일일 퀘스트', 'Daily supply & quests'), fill: '#FFE27A', pressed: p,
    }, () => host.open('daily'));
    text(ctx, L('보급은 건너뛰어도 사라지지 않아요', 'Supply never expires if you skip a day'), b.x + b.w / 2, b.y + 348, 11, { color: '#8A6A3C', max: b.w - 24 });
    return;
  }
  if (modal === 'daily') {
    const r = host.retention;
    const b = sheet(ctx, host, 400, 520, L('해바라기 보급', 'Sunflower Supply'), true);
    const supplyReady = canClaimSupply(r, host.today);
    const compactMode = b.h < 470; // landscape / small embeds: shrink every row to fit
    if (!compactMode) {
      text(ctx, r.streak > 1
        ? L(`${r.streak}일 연속 출석 중! 건너뛰어도 보급은 유지돼요`, `${r.streak}-day streak! Skipping never loses supply`)
        : L('매일 접속하면 보급이 커져요. 건너뛰어도 유지돼요', 'Come back daily for bigger supply. Skipping is fine'),
        b.x + b.w / 2, b.y + 52, 12, { color: '#6B5236', max: b.w - 120 });
    }
    // 7-day track: claimed days behind, today pulsing, future days dimmed
    const gap = 6;
    const boxW = (b.w - 28 - gap * 6) / 7;
    const boxH = compactMode ? 54 : 78;
    const supplyY = b.y + (compactMode ? 46 : 66);
    for (let i = 0; i < 7; i++) {
      const day = i + 1;
      const x = b.x + 14 + i * (boxW + gap);
      const isToday = day === r.supplyDay && supplyReady;
      const claimed = !supplyReady && day === ((r.supplyDay + 5) % 7) + 1;
      const pulse = isToday ? Math.sin(host.time * 6) * 2 : 0;
      ctx.save();
      ctx.translate(x + boxW / 2, supplyY + boxH / 2);
      ctx.scale(1 + pulse / 200, 1 + pulse / 200);
      ctx.translate(-boxW / 2, -boxH / 2);
      panel(ctx, { x: 0, y: 0, w: boxW, h: boxH }, isToday ? '#FFE27A' : claimed ? '#CDEBCB' : '#F4E7C5', 10, isToday ? 3.5 : 2.5);
      ctx.restore();
      const icon = SUPPLY_REWARDS[i].golden ? 'gold' : 'seed';
      const iconSize = compactMode ? 18 : 26;
      ctx.globalAlpha = isToday || claimed ? 1 : 0.55;
      ctx.drawImage(iconSprite(icon), x + boxW / 2 - iconSize / 2, supplyY + (compactMode ? 13 : 16), iconSize, iconSize);
      ctx.globalAlpha = 1;
      text(ctx, `D${day}`, x + boxW / 2, supplyY + 9, 11, { color: '#8A6A3C' });
      if (SUPPLY_REWARDS[i].golden && !compactMode) {
        text(ctx, `+${SUPPLY_REWARDS[i].golden}★`, x + boxW / 2, supplyY + boxH - 24, 10, { color: '#B9791C' });
      }
      text(ctx, claimed ? '✓' : compact(SUPPLY_REWARDS[i].seeds), x + boxW / 2, supplyY + boxH - 10, 12, { max: boxW - 4 });
    }
    const claimY = supplyY + boxH + 10;
    const claimH = compactMode ? 40 : 50;
    button(ctx, 'claimSupply', { x: b.x + 20, y: claimY, w: b.w - 40, h: claimH }, {
      label: supplyReady
        ? L(`D${r.supplyDay} 보급 받기 (+${supplyReward(r).seeds} 씨앗)`, `Claim D${r.supplyDay} (+${supplyReward(r).seeds} seeds)`)
        : L('오늘 보급 완료 — 내일 또 와요!', 'Claimed today — see you tomorrow!'),
      enabled: supplyReady, fill: '#4FD1A5', pressed: p,
    }, () => host.claimSupply());
    // daily quests
    const questTitleY = claimY + claimH + (compactMode ? 16 : 24);
    text(ctx, L('일일 퀘스트', 'Daily Quests'), b.x + 16, questTitleY, 16, { align: 'left' });
    const rowH = compactMode ? 40 : 54;
    const rowGap = compactMode ? 6 : 8;
    r.quests.forEach((q, i) => {
      const y = questTitleY + 10 + i * (rowH + rowGap);
      const ready = questClaimable(q);
      panel(ctx, { x: b.x + 14, y, w: b.w - 28, h: rowH }, q.claimed ? '#EDE4CC' : ready ? '#FFF0BE' : '#FFF8E3', 12, 2.5);
      const [ko, en] = QUEST_TEXT[q.id];
      text(ctx, `${L(ko, en)} ${q.progress}/${q.target}`, b.x + 26, y + rowH * 0.32, 14, { align: 'left', max: b.w - 150 });
      const barW = b.w - 170;
      ctx.fillStyle = '#E3D3AC';
      ctx.beginPath(); ctx.roundRect(b.x + 26, y + rowH * 0.62, barW, 9, 5); ctx.fill();
      ctx.fillStyle = q.claimed ? '#B9A87E' : '#4FD1A5';
      if (q.progress > 0) {
        ctx.beginPath(); ctx.roundRect(b.x + 26, y + rowH * 0.62, Math.max(10, barW * (q.progress / q.target)), 9, 5); ctx.fill();
      }
      button(ctx, `claimQuest${i}`, { x: b.x + b.w - 122, y: y + 5, w: 108, h: rowH - 10 }, {
        label: q.claimed ? L('완료 ✓', 'Done ✓') : `+${compact(q.reward)}`,
        enabled: ready, fill: '#FFE27A', size: 14, pressed: p,
      }, () => host.claimQuest(i));
    });
    const bonusY = questTitleY + 10 + 3 * (rowH + rowGap) + 2;
    button(ctx, 'claimBonus', { x: b.x + 20, y: bonusY, w: b.w - 40, h: compactMode ? 38 : 48 }, {
      label: r.bonusClaimed ? L('3종 완료 보너스 수령 완료 ✓', 'All-3 bonus claimed ✓')
        : L('퀘스트 3종 완료 보너스', 'Complete all 3 for a bonus'),
      enabled: bonusClaimable(r), fill: '#FFC93C', pressed: p,
    }, () => host.claimBonus());
    return;
  }
  if (modal === 'breach') {
    const b = sheet(ctx, host, 340, 330, 'BUNKER BREACH!', false);
    drawGunner(ctx, 1, b.x + b.w / 2, b.y + 86, 84, 'panic', host.time, 0, 0);
    const row = (i: number) => ({ x: b.x + 20, y: b.y + 136 + i * 62, w: b.w - 40, h: 52 });
    // the free option comes first and every option has the same size
    button(ctx, 'retreat', row(0), { label: L('웨이브 시작으로 후퇴', 'Retry this wave'), sub: L('무료 · 무기와 씨앗 유지', 'Free · keep everything'), fill: '#4FD1A5', pressed: p }, () => host.dispatch({ type: 'breach', choice: 'retreat' }));
    button(ctx, 'repair', row(1), { label: L('긴급 수리', 'Repair'), sub: L(`씨앗 ${REPAIR_COST} → 실드 30%`, `${REPAIR_COST} seeds → 30% shield`), enabled: s.seeds >= REPAIR_COST, pressed: p }, () => host.dispatch({ type: 'breach', choice: 'repair' }));
    const wait = Math.ceil((s.adShieldReadyAt - s.tick) / 60);
    button(ctx, 'adShield', row(2), { label: `${host.adLabel} ${L('긴급 실드', 'Second wind')}`, sub: wait > 0 ? L(`${wait}초 후 가능`, `ready in ${wait}s`) : L('실드 50% + 5초 무적', '50% shield + 5s guard'), enabled: wait <= 0, fill: '#BFE6FF', pressed: p }, () => host.rewarded(() => host.dispatch({ type: 'breach', choice: 'ad' })));
  }
}
