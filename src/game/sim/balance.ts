// All tuning constants and formulas (docs/PRD.md §3, docs/ECONOMY_AND_ADS.md §4–§7).
// Pure: no DOM, no Canvas, no Date.

export const TPS = 60;
export const sec = (s: number) => Math.round(s * TPS);

export const GRID_COLS = 4;
export const GRID_ROWS = 4;
export const SLOTS = GRID_COLS * GRID_ROWS;
export const BELT_SIZE = 3;
export const MAX_TIER = 30;
export const SHOP_MAX_TIER = 5;

/** Battlefield in sim units. Boulders roll from y<0 to the bunker wall at FIELD_H. */
export const FIELD_W = 360;
export const FIELD_H = 400;
export const LANE_W = FIELD_W / GRID_COLS;
export const laneX = (lane: number) => LANE_W * (lane + 0.5);

export const SUPPLY_INTERVAL_S = 5.5;
export const SUPPLY_MIN_S = 2.5;
export const FIRST_SUPPLY_S = 1.5;
export const SUPPLY_TAP_COOLDOWN_S = 2.5;

export const FAMILIES = ['acorn', 'popcorn', 'walnut', 'chestnut', 'sunflower'] as const;
export type Family = (typeof FAMILIES)[number] ;
export const FAMILY_MUL: Record<Family, number> = { acorn: 1, popcorn: 1.25, walnut: 1.55, chestnut: 1.9, sunflower: 2.35 };
export const RATE: Record<Family, number> = { acorn: 2, popcorn: 3.2, walnut: 6, chestnut: 0.8, sunflower: 1.6 };

/** PRD §3.3.2: [English, Korean] for T1..T30. */
export const WEAPON_NAMES: readonly [string, string][] = [
  ['Acorn Peashooter', '도토리 콩알총'], ['Acorn Twin-Shot', '쌍알 도토리총'], ['Acorn Repeater', '연발 도토리총'],
  ['Acorn Burst Rifle', '점사 도토리 소총'], ['Acorn Gatling', '도토리 개틀링'], ['Acorn Storm Rifle', '도토리 스톰 라이플'],
  ['Dual Popcorn SMG', '듀얼 팝콘 기관단총'], ['Butter Burst SMG', '버터 팝콘 SMG'], ['Caramel Twin SMG', '캐러멜 트윈 SMG'],
  ['Salted Popcorn Storm', '솔티드 팝콘 스톰'], ['Kettle Corn Blaster', '케틀콘 블래스터'], ['Mega Popcorn Repeater', '메가 팝콘 리피터'],
  ['Walnut Minigun', '호두 미니건'], ['Hard-Shell Walnut Minigun', '딱딱 호두 미니건'], ['Twin-Shell Walnut Cannon', '쌍껍질 호두 캐논'],
  ['Walnut Vulcan', '호두 발칸'], ['Armor-Cracker Walnut Gatling', '철갑 호두 개틀링'], ['Walnut Thunder', '호두 썬더'],
  ['Chestnut Mortar', '밤톨 박격포'], ['Roasted Chestnut Mortar', '군밤 박격포'], ['Chestnut Cluster Mortar', '밤톨 집속 박격포'],
  ['Spiny Chestnut Bombard', '가시밤 폭격포'], ['Chestnut Meteor Mortar', '밤톨 유성 박격포'], ['Chestnut Thunder-Vault', '밤톨 천둥포'],
  ['Plasma Sunflower Cannon', '플라즈마 해바라기 캐논'], ['Sunbeam Cannon', '햇살 빔 캐논'], ['Twin Sunflower Plasma', '쌍둥이 해바라기 플라즈마'],
  ['Solar Seed Railgun', '태양씨 레일건'], ['Supernova Sunflower', '초신성 해바라기'], ['Golden Sunflower Zenith', '황금 해바라기 제니스'],
];

export const familyOf =(tier: number): Family => FAMILIES[Math.min(4, Math.floor((tier - 1) / 6))];
export const weaponDamage = (tier: number) => Math.round(12 * Math.pow(1.58, tier - 1) * FAMILY_MUL[familyOf(tier)]);
export const tokenCost = (tier: number) => Math.round(18 * Math.pow(2.8, tier - 1));
export const mergeCost = (tier: number) => Math.round(10 * Math.pow(1.75, tier - 1));
export const OVERFLOW_SEEDS = Math.floor(tokenCost(1) / 2);

export const CHESTNUT_RADIUS = 88;
export const CHESTNUT_SPLASH = 0.5;
export const CHESTNUT_ARMOR_BONUS = 1.3;
export const WALNUT_SLOW = 0.2;
export const WALNUT_SLOW_S = 1.5;
/** Sim units a walnut round shoves a boulder back, at most once per cooldown. */
export const WALNUT_KNOCK = 6;
export const WALNUT_KNOCK_COOLDOWN_S = 0.4;

/** Free-aim ballistics. Guns stand at their column, MUZZLE_Y, and never lock on. */
export const MUZZLE_Y = FIELD_H - 12;
export const AIM_MIN_Y = 20;
export const AIM_MAX_Y = 320;
export const BULLET_RADIUS = 7;
export const POPCORN_SPREAD = 0.23; // radians between neighbouring pellets
export const POPCORN_PELLET = 0.45; // damage share of each of the three pellets
export const BEAM_HALF_WIDTH = 12;
/** Where mortar shells land while the player has not aimed: straight ahead, cycling depths. */
export const LOB_DEPTHS = [250, 190, 290, 130] as const;

export type EnemyKind = 'roller' | 'pebble' | 'splitter' | 'iron' | 'crimson' | 'frost' | 'star' | 'mini' | 'boss';
export interface EnemyDef { hp: number; speed: number; damage: number; radius: number; drop: number }
export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  roller: { hp: 44, speed: 24, damage: 8, radius: 26, drop: 1 },
  pebble: { hp: 18, speed: 40, damage: 3, radius: 16, drop: 0 },
  splitter: { hp: 56, speed: 22, damage: 10, radius: 29, drop: 1.6 },
  iron: { hp: 26, speed: 52, damage: 5, radius: 21, drop: 0.8 },
  crimson: { hp: 76, speed: 34, damage: 11, radius: 28, drop: 1.3 },
  frost: { hp: 96, speed: 30, damage: 12, radius: 30, drop: 1.5 },
  star: { hp: 122, speed: 28, damage: 13, radius: 29, drop: 1.8 },
  mini: { hp: 400, speed: 18, damage: 25, radius: 56, drop: 0 },
  boss: { hp: 800, speed: 14, damage: 40, radius: 80, drop: 0 },
};

export const HP_GROWTH = 1.145;
export const MINIBOSS_MULT = 9;
export const BOSS_MULT = 17;

export function enemyHp(kind: EnemyKind, wave: number): number {
  const scale = Math.pow(HP_GROWTH, wave - 1);
  if (kind === 'mini') return Math.round(ENEMIES.roller.hp * scale) * MINIBOSS_MULT;
  if (kind === 'boss') return Math.round(ENEMIES.roller.hp * scale) * BOSS_MULT;
  return Math.round(ENEMIES[kind].hp * scale);
}

export const speedMul = (wave: number) => 1 + 0.004 * Math.min(wave, 80);
export const isBossWave = (wave: number) => wave % 10 === 0;
export const isMiniWave = (wave: number) => wave % 10 === 5;
export const enemyCount = (wave: number) => (isBossWave(wave) ? 7 : isMiniWave(wave) ? 8 : 8 + Math.floor(0.6 * wave));
export const spawnInterval = (wave: number) => Math.max(1.1, 2.3 - 0.028 * wave);
export const biomeOf = (wave: number) => Math.floor((wave - 1) / 10) % 5;
export const BIOMES = ['Meadow', 'Orchard Quarry', 'Sunset Canyon', 'Frost Ridge', 'Starlight Crater'] as const;

export function dropSeeds(kind: EnemyKind, wave: number): number {
  const base = 1.7 + 0.38 * wave;
  if (kind === 'pebble') return Math.round(1 + 0.17 * wave);
  if (kind === 'mini') return 60 + 4 * wave;
  if (kind === 'boss') return 150 + 10 * wave;
  return Math.round(ENEMIES[kind].drop * base);
}
export const waveBonus = (wave: number) => 10 + 2 * wave;

/** Expected seed income of one wave; drives offline earnings. */
export function seedsPerWave(wave: number): number {
  if (wave < 1) return dropSeeds('roller', 1) * enemyCount(1) + waveBonus(1);
  let total = dropSeeds('roller', wave) * enemyCount(wave) + waveBonus(wave);
  if (isBossWave(wave)) total += dropSeeds('boss', wave);
  if (isMiniWave(wave)) total += dropSeeds('mini', wave);
  return total;
}

export const COUNTDOWN_S = 3;
export const SHIELD_BASE = 100;
export const SHIELD_PER_WAVE = 10;
export const REPAIR_COST = 80;
export const REPAIR_FRACTION = 0.3;
export const AD_SHIELD_FRACTION = 0.5;
export const AD_SHIELD_INVULN_S = 5;
export const AD_SHIELD_COOLDOWN_S = 300;
export const SURGE_S = 120;
export const SURGE_COOLDOWN_S = 180;
export const AIRSTRIKE_WAVE_LOCK = 3;
export const AIRSTRIKE_MIN_WAVE = 3;
export const AIRSTRIKE_BOSS_CAP = 0.12;

export const PRESTIGE_MIN_WAVE = 20;
export const PRESTIGE_REPEAT_WAVE = 15;
export function goldenSeedGain(runMaxWave: number, bossKills: number, goldenTouch = 0, double = false): number {
  const base = Math.floor((Math.pow(runMaxWave / 5, 1.5) + bossKills * 2) * (1 + 0.1 * goldenTouch));
  return double ? base * 2 : base;
}

export const TECH_IDS = [
  'firepower', 'rapid', 'vault', 'masonry', 'fieldKit', 'headStart', 'autoChip', 'supplyLine', 'goldenTouch', 'nightWatch',
] as const;
export type TechId = (typeof TECH_IDS)[number];
export const TECH: Record<TechId, { max: number; base: number; growth: number; fixed?: number[] }> = {
  firepower: { max: 20, base: 2, growth: 1.35 },
  rapid: { max: 15, base: 2, growth: 1.4 },
  vault: { max: 15, base: 2, growth: 1.38 },
  masonry: { max: 15, base: 2, growth: 1.35 },
  fieldKit: { max: 10, base: 1, growth: 1.3 },
  headStart: { max: 3, base: 8, growth: 1, fixed: [8, 25, 60] },
  autoChip: { max: 1, base: 20, growth: 1, fixed: [20] },
  supplyLine: { max: 8, base: 3, growth: 1.45 },
  goldenTouch: { max: 10, base: 5, growth: 1.6 },
  nightWatch: { max: 6, base: 3, growth: 1.45 },
};
export function techCost(id: TechId, level: number): number {
  const t = TECH[id];
  return t.fixed ? t.fixed[level] : Math.round(t.base * Math.pow(t.growth, level));
}

export const OFFLINE_CAP_MIN = 480;
export const OFFLINE_RATE = 0.35;
export const OFFLINE_MODAL_MIN = 10;
export function offlineSeeds(elapsedMs: number, lastClearedWave: number, nightWatch = 0): number {
  const minutes = Math.min(OFFLINE_CAP_MIN, Math.max(0, elapsedMs / 60000));
  return Math.floor(seedsPerWave(lastClearedWave) * OFFLINE_RATE * (1 + 0.15 * nightWatch) * minutes);
}
