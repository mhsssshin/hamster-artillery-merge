# ARCHITECTURE — Hamster Artillery

**경량 웹 게임 아키텍처 (구현 전 설계 문서)**
**Stack:** TypeScript 5 · Vite 5 (`base: './'`) · HTML5 Canvas 2D · Web Audio API · 런타임 의존성 0 · CrazyGames HTML5 SDK v3 래퍼
**예산:** 초기 전송 ≤ **1.5 MB gzip** (하드 상한 2.0 MB) · 모바일 4G 콜드 스타트 ≤ **2.5초** (한도 3초) · 저가 모바일 60fps

---

## 1. 설계 원칙

1. **`sim`은 순수·결정론·DOM 없음.** 전투·경제·머지 규칙은 `src/game/sim/`에만 있고, `Math.random`·`Date.now`·`performance.now`·Canvas·DOM을 참조하지 않는다. 시드는 주입한다. 같은 (seed, 입력 시퀀스) → 같은 결과 → 리플레이·유닛 테스트·밸런스 봇이 가능하다.
2. **`render`는 상태를 읽기만 한다.** 렌더·사운드·UI는 `GameState`와 시뮬레이션 이벤트 큐를 구독해서 그린다. 렌더는 sim 상태를 바꾸지 않는다(시각 전용 값은 `RenderState`에 분리).
3. **광고·SDK·저장은 `platform/` 한 겹 뒤에 숨긴다.** 게임 코드는 `IPlatform` 인터페이스만 호출한다. SDK가 없어도 로컬 스텁으로 전체 플레이·리워드 보상이 동작한다.
4. **모든 조정 상수는 `src/game/sim/balance.ts` 한 파일.** 문서(`PRD.md` §3, `ECONOMY_AND_ADS.md` §4–§7)의 공식은 이 파일과 1:1로 대응한다.
5. **아트는 Haulerang 급 품질을 지키면서 예산 안에 넣는다.** 2단계 아틀라스(`artLite` → `artFull`) + 절차적 Canvas FX(`ART_DIRECTION.md` §10·§12).
6. **제로 의존성.** 런타임 패키지 0개. 개발 의존성은 `typescript`, `vite`, `vitest`, `@playwright/test` 정도로 최소화.

---

## 2. 스택·빌드·산출물

| 항목 | 결정 |
| --- | --- |
| 언어/번들러 | TypeScript 5 (strict) · Vite 5 · `base: './'` (상대 경로 자산) |
| 렌더 | HTML5 Canvas 2D 단일 캔버스 (배경 캐시 오프스크린 캔버스 + 동적 레이어) |
| 오디오 | Web Audio API 합성 SFX + (선택) 8마디 짧은 루프 — 오디오 파일 0~1개(≤ 60KB) |
| 상태관리 | 자체 경량 구조(`GameState` 평문 객체) — 프레임워크 없음 |
| 테스트 | Vitest(단위·결정론·밸런스 봇) · Playwright(e2e 3해상도) |
| 산출물 | `dist/` 정적 번들 + (폴백) 단일 `index.html` 인라인 빌드 스크립트(`npm run build:single`) |
| 브라우저 | 최신 Chrome/Edge/Firefox/Safari + iOS Safari 15+, Android Chrome (WebP 지원 전제) |

**빌드 스크립트(계획):**
- `npm run dev` · `npm run build` · `npm run preview`
- `npm run build:single` — `dist/` 자산을 단일 `index.html`로 인라인(포털이 `.zip` 거부 시 업로드용; Haulerang/Marbleworks 패턴)
- `npm run test` (vitest) · `npm run test:e2e` (playwright) · `npm run balance` (밸런스 봇) · `npm run budget` (번들·아틀라스 크기 게이트)

---

## 3. 디렉터리 구조

```
index.html
package.json
tsconfig.json
vite.config.ts
playwright.config.ts
public/
  favicon.svg
src/
  main.ts                    # 부팅: SDK init → artLite → 첫 프레임 → 루프 시작
  config.ts                  # GAME_ID 'hamster-artillery', TITLE, SAVE_KEY, 테스트 훅
  game/
    sim/                     # ★ 순수·결정론 (DOM/Canvas/타이머 금지)
      state.ts               # GameState, RunState, MetaState 타입
      balance.ts             # 모든 조정 상수 (문서 공식과 1:1)
      tick.ts                # step(state, dtTicks, input[]) → events[]
      merge.ts               # 머지 규칙·비용·자동 머지
      weapons.ts             # T1–T30 정의·타게팅·발사·탄 풀
      enemies.ts             # 적 종류·이동·HP·분열·장갑·보스 3페이즈
      waves.ts               # 5바이옴 × 10웨이브 표·스포너·Night Patrol
      economy.ts             # 씨앗 드롭·상점·오프라인 계산
      prestige.ts            # 재입대 공식·기술 나무·마일스톤
      squad.ts               # 특수 햄스터 12명·역할 효과·★
      quests.ts              # 일일 퀘스트 3종·7일 보급 스트릭
      rng.ts                 # 시드 PRNG (mulberry32) — sim 내 유일 난수원
      events.ts              # SimEvent 타입 (렌더·사운드·SDK 트리거용)
    render/                  # Canvas 2D — sim 상태 읽기 전용
      Renderer.ts            # 레이어 합성·카메라 셰이크·히트스톱(시각 스케일)
      Backdrop.ts            # 바이옴별 다층 패럴랙스 (캐시 오프스크린)
      Battlefield.ts         # 바위·보스·탄·파편 렌더
      HamsterActors.ts       # 햄스터 12명 스프라이트·표정·반동 스쿼시
      WeaponProps.ts         # 무기 30종 렌더(스프라이트 베이스 + 티어 배지/오라)
      Fx.ts                  # 파티클·총구 화염·데미지 숫자·임팩트 버스트 (풀)
      CutIns.ts              # Comic Reaction Cut-in (보스·티어업·위기·재입대)
      ui/
        Layout.ts            # portrait / landscape / desktop 레이아웃 계산·세이프 에어리어
        Hud.ts               # 웨이브·실드·씨앗·황금씨앗·일시정지
        MergeGrid.ts         # 4×3/4×4 그리드 드래그·머지 미리보기·토큰 렌더
        Modals.ts            # 상점·스쿼드·연구·재입대·오프라인·붕괴·일시정지·설정
        LoadingScreen.ts     # 연속 상승 로딩 바 + 팁
    audio/
      Sfx.ts                 # 합성 효과음(쿵·팝·차임·보스 경보 등)
      Music.ts               # 선택: 짧은 루프 (Web Audio 스케줄링)
    platform/
      IPlatform.ts           # 플랫폼 계약 (광고·라이프사이클·저장·리더보드)
      CrazyGames.ts          # SDK v3 래퍼 + 로컬 스텁 폴백
      Storage.ts             # localStorage 세이브·백업·마이그레이션
      Leaderboard.ts         # (선택) Supabase 익명 리더보드
    i18n/
      ko.ts · en.ts · index.ts   # 문자열 테이블 (기본 en, ko 자동)
  assets/
    boot/                    # 첫 프레임 필수 최소 아셋 (타이틀 마크·로고)
    artLite/                 # 첫 프레임용 경량 아틀라스 (sprites-lite.webp, backdrop-lite.webp …)
    artFull/                 # 백그라운드 지연 로드 고해상도 아틀라스 (sprites-full.webp, biome1..5.webp)
    fonts/                   # latin.woff2 (≤ 25KB) + 시스템 한글 폴백 (필요 시 서브셋 1개)
tests/
  sim/                       # vitest: merge, economy, prestige, waves, determinism …
  balance/                   # 밸런스 봇 시나리오
e2e/
  *.spec.ts                  # Playwright 3해상도
scripts/
  balance.ts                 # 봇 CLI (node --experimental-strip-types 또는 tsx 없이 esbuild)
  budget.ts                  # 번들·아틀라스 크기 게이트
  build-single.ts            # 단일 HTML 인라인
```

---

## 4. 시뮬레이션 (`src/game/sim/`)

### 4.1 고정 타임스텝

- 시뮬레이션 틱 = **60Hz (16.667ms)**. 렌더 프레임과 분리.
- 누적기(accumulator) 방식: `acc += min(frameDt, 100ms)` → `while (acc >= TICK && steps < 5) { step(); acc -= TICK; }` — 탭 복귀·프레임 드롭 시 최대 5스텝만 따라잡고 나머지는 버림(스파이럴 방지).
- 배속 기능 없음(리워드 자동머지는 "자동 합성 주기"로 처리). 광고로 인한 시간 스킵 없음.
- **결정론:** sim 안에서는 `rng.next()`(mulberry32, 시드 `seed ^ hash(runIndex)`)만 사용. 부동소수 연산 순서를 고정하고, 배열 순회 순서를 유지. 테스트에서 `hashState(state)` 스냅샷으로 리플레이 일치 확인.

```ts
// src/game/sim/tick.ts (시그니처 초안)
export interface SimInput {
  type: 'merge' | 'swap' | 'buyToken' | 'tapSupply' | 'prestige' | 'techBuy'
      | 'openCapsule' | 'claimQuest' | 'claimSupply' | 'useAdReward' | 'setPause';
  a?: number; b?: number; tier?: number; id?: string;
}
export function createRun(meta: MetaState, seed: number): GameState;
export function stepRun(state: GameState, tick: number, inputs: SimInput[]): SimEvent[];
// 반환 events(예: 'enemyKilled', 'bossPhase', 'waveCleared', 'breach', 'tierUp', 'prestigeReady')
// 는 render / audio / platform 이 소비한다.
```

### 4.2 상태 모델 (초안)

```ts
interface GameState {
  seed: number;
  tick: number;                 // 60Hz 누적
  run: {
    wave: number;               // 현재 웨이브 (1..∞)
    waveTick: number;
    enemies: Enemy[];           // 풀에서 재사용
    projectiles: Projectile[];  // 풀
    drops: SeedDrop[];          // 풀
    shield: number; maxShield: number;
    board: (Token | null)[];    // 4×cols*rows (열 우선 정렬: lane = col)
    belt: Token[];              // 대기 벨트 (최대 3)
    seeds: number;
    bossKills: number;          // 이번 판 바이옴 보스 격파 수
    maxWaveThisRun: number;
    autoMergeUntilTick: number; // 리워드 자동머지 만료
    airstrikeWaveLock: number;  // 보급 폭격 쿨다운(웨이브 단위)
    breached: boolean;
    paused: boolean;
  };
  meta: MetaState;              // — 아래 —
}

interface MetaState {
  version: number;
  goldenSeeds: number;
  totalReenlists: number;
  bestWaveEver: number;
  tech: Record<TechId, number>;         // 해바라기 사관학교 Lv
  squad: Record<HamsterId, { owned: boolean; stars: number }>;
  streak: { cycle: number; day: number; lastClaimDate: string | null };
  quests: { date: string; chosen: QuestId[]; progress: Record<QuestId, number>; claimed: QuestId[] };
  daily: { lastSeenAt: number; lastOfflineClaimAt: number };
  ads: { sessionStartedAt: number; lastMidgameAt: number; lastRewardedAt: number; midgameTimes: number[] };
  settings: { lang: 'en' | 'ko' | 'auto'; muted: boolean; sfx: boolean; music: boolean; shake: boolean; haptics: boolean };
  flags: { tutorialDone: boolean; leaderboardOptIn: boolean; playerId: string; nickname: string };
}
```

### 4.3 성능 규칙 (sim)

- **오브젝트 풀:** `Enemy`, `Projectile`, `SeedDrop`, `Particle`, `DamageNumber` 각각 고정 용량 풀(권장 상한: 적 64 · 탄 160 · 파티클 300 · 데미지 숫자 40). 풀 소진 시 새 객체 할당 금지(가장 오래된 것 재사용).
- **할당 0 목표:** 틱 루프 내에서 배열/객체 리터럴 생성 금지(이벤트는 사전 할당 링 버퍼에 기록).
- **타게팅 비용:** 레인별 적 인덱스 목록을 2틱마다 갱신(O(n)), 무기는 틱당 최대 1회 발사 판정.
- **밸런스 상수 분리:** 공식·표·배율은 전부 `balance.ts`. 밸런스 봇은 sim만 import해서 Node에서 실행.

---

## 5. 렌더링 · 입력 · 레이아웃 (`src/game/render/`)

### 5.1 캔버스 레이어

1. **정적 배경 캐시 (오프스크린):** 바이옴별 하늘 그라데이션·원경 실루엣·벙커 텍스처를 바이옴 진입 시 1회 렌더해 캐시(매 프레임 전체 채우기 금지).
2. **패럴랙스 3층:** 원경(느린 스크롤) → 중경 소품(해바라기·울타리·바위) → 전경 벙커 텍스처. 바이옴 전환 시 크로스페이드.
3. **동적 레이어:** 적·탄·햄스터·무기·파티클·데미지 숫자·컷인.
4. **UI 레이어:** HUD·그리드·모달 (Canvas 2D로 일관 렌더, 히트 테스트는 `Layout` 좌표계 사용).

- **DPR:** `min(devicePixelRatio, 2)` 상한. 저사양 감지(`hardwareConcurrency ≤ 4` 또는 평균 프레임 24ms 초과 2초 지속) 시 **자동 저품질 모드**: DPR 1.5, 파티클 50%, 패럴랙스 2층, 히트스톱 축소, 아트는 `artLite` 유지.
- **폰트:** 라틴 전용 라운드 폰트(≤ 25KB woff2, 예: Fredoka/Jua 계열 — OFL 확인) + 한글은 시스템 폰트 폴백. 첫 프레임 뒤 로드.

### 5.2 레이아웃 3모드 (`Layout.ts`)

| 모드 | 기준 뷰포트 | 배치 |
| --- | --- | --- |
| **Portrait** | `390×844` (모바일 세로) | 상단 HUD 48px → 실드 바 10px → 전장(약 330px) → 그리드 4×3 (셀 78px, 간격 8px) → 하단 컨트롤 바 (보급 탭·상점·자동머지) 56px · 세이프 에어리어(노치·홈 인디케이터) 반영 |
| **Landscape** | `844×390` (모바일 가로) | 좌측 전장(~520px) + 우측 패널(~300px: HUD 압축 + 그리드 4×3 셀 64px + 컨트롤) · 좌우 노치 패딩 |
| **Desktop** | `1280×720` (16:9) | 중앙 16:9 플레이 프레임. 좌 전장(~840px) · 우 그리드 사이드바(~360px) · 상단 HUD · 하단 단축키 힌트 |

- **터치 우선:** 모든 탭 타깃 ≥ 48×48 CSS px. 호버 전용 UI 금지(데스크톱은 호버가 보너스). `touch-action: none`, `pointerdown/move/up` 단일 포인터 처리(드래그 머지는 첫 포인터만).
- **겹침 금지 규칙:** 컷인·토스트·배너는 `Layout`의 "안전 박스"(그리드·컨트롤·HUD 제외 영역) 안에서만 그린다. 컷인은 전장 영역 위에만 표시하고 그리드/컨트롤을 가리지 않는다. 모달은 세이프 에어리어 안에서 스크롤 가능.
- **리사이즈 대응:** `resize`/`orientationchange` 시 레이아웃 재계산(디바운스 100ms). 진행 중 드래그는 취소.
- **e2e 검수:** 3해상도 스크린샷 + HUD/컨트롤/모달 경계 박스 교차 검사(겹침 0).

### 5.3 입력 매핑

| 동작 | 터치 | 데스크톱 |
| --- | --- | --- |
| 토큰 머지/이동 | 드래그(홀드 후 이동) | 마우스 드래그 |
| 보급 탭 | 씨앗 통 버튼 탭 | 클릭 / `Space` |
| 상점 | 상점 버튼 탭 | 클릭 / `B` |
| 자동 머지(보유 시) 토글 | 버튼 탭 | 클릭 / `A` |
| 일시정지 | `II` 버튼 | 클릭 / `Esc`·`P` |
| 모달 닫기 | 모달 X / 바깥 탭 | `Esc` |

### 5.4 컷인(Comic Reaction Cut-in) 렌더 규칙 (`CutIns.ts`)

- **트리거 4종:** ① 바이옴 보스 등장(`BOSS!`) ② 대형 계열 진화(T7/T13/T19/T25) & T30 ③ 벙커 위기(`BREACH!` 경고/붕괴) ④ 재입대(`RE-ENLIST!`).
- 프레임 없는 버스트(방사형 잉크 스트로크 + 캐릭터 일러스트 절반 + 큰 콜아웃), **전장 영역 한정**으로 표시(최대 화면 높이 32%, 세로 390폭에서 폭 88% 이내), 0.9~1.4초 후 빠짐.
- 동시 1개만, 우선순위: 재입대 > 보스 > 위기 > 진화. 겹치면 낮은 우선순위는 큐잉 없이 스킵.
- 컷인 데이터는 `src/game/render/cutins/`의 선언 표(이미지 키·문구 키·지속 틱·사운드 키). 아트 스펙은 `ART_DIRECTION.md` §4.

---

## 6. 플랫폼 레이어 — CrazyGames SDK v3 래퍼 (`src/platform/CrazyGames.ts`)

### 6.1 계약 (`IPlatform.ts`)

```ts
export interface IPlatform {
  init(): Promise<void>;
  loadingStart(): void;      // SDK.game.sdkGameLoadingStart() (v3)
  loadingStop(): void;       // SDK.game.sdkGameLoadingStop()
  gameplayStart(): void;     // SDK.game.gameplayStart()
  gameplayStop(): void;      // SDK.game.gameplayStop()
  happytime(): void;         // SDK.game.happytime() — 첫 보스·첫 재입대·D7 등
  requestRewarded(placement: RewardedPlacement): Promise<AdResult>;
  requestMidgame(): Promise<AdResult>;
  loadSave(key: string): Promise<string | null>;
  storeSave(key: string, value: string): Promise<void>;
  env(): 'crazygames' | 'local';
}
export type RewardedPlacement =
  | 'offline_double' | 'auto_merge_surge' | 'supply_drop' | 'emergency_shield' | 'prestige_double';
export type AdResult = { ok: boolean; reason?: 'dismissed' | 'error' | 'unavailable' | 'blocked' | 'timeout' };
```

### 6.2 SDK v3 호출 매핑 (방어적 래퍼)

```ts
// window.CrazyGames?.SDK 가 있으면 사용, 없으면 LocalStub (100% 동일 동작)
const sdk = (window as any).CrazyGames?.SDK;
await sdk?.init?.();
sdk?.game?.sdkGameLoadingStart?.() ?? sdk?.game?.loadingStart?.();   // v3 / 구버전 메서드명 모두 허용
sdk?.game?.sdkGameLoadingStop?.() ?? sdk?.game?.loadingStop?.();
sdk?.game?.gameplayStart?.();  sdk?.game?.gameplayStop?.();  sdk?.game?.happytime?.();
sdk?.ad?.requestAd?.('rewarded', { adFinished, adError, adStarted? });  // 'midgame' 동일 패턴
```

- **v3/구버전 메서드명 차이를 흡수**한다(`sdkGameLoadingStart` 우선, 없으면 `loadingStart`). SDK가 없으면 `LocalStub`이 0.6초 가짜 대기 후 `{ok:true}`를 반환(개발·e2e용, `localStorage` 플래그로 실패 시뮬레이션).
- **광고 상태 머신(전역 1개):** `idle → requesting → playing → done|failed` — 동시 요청 불가, 3초 내 콜백 없으면 `timeout` 처리 후 `idle` 복귀. 광고 시작 시 오디오 전부 뮤트 + 입력 차단 스피너, 종료 시 복구.
- **호출 지점은 `AdRules.ts`(sim 외부, 메타 레이어)에서만:** 세션 300초·180초 쿨다운·보스 경계·15분 6회 상한 등을 검사한 뒤에만 `requestMidgame()`. 규칙은 `ECONOMY_AND_ADS.md` §8–§9가 단일 기준.
- **보상 지급은 광고 결과가 `ok`일 때만.** 실패·차단·타임아웃이어도 게임 흐름은 막히지 않고 무료 대안 버튼이 남는다.
- **라이프사이클:** `visibilitychange`(숨김 → `gameplayStop` + 저장, 복귀 → `gameplayStart`). `pagehide`/`beforeunload`에서 즉시 저장.

### 6.3 부팅 시퀀스 (콜드 스타트 ≤ 2.5초 목표)

```
0.0s  index.html 인라인 CSS: 로딩 화면 즉시 페인트 (연속 상승 로딩 바 — 멈춘 듯 보이지 않게)
      └ 로딩 바는 실제 진행(artLite 디코드·폰트·sim 초기화·저장 복원)에 연동 + 최소 0.8초 표시
0.1s  SDK.init() (타임아웃 800ms; 실패해도 진행)
      artLite 아틀라스 프리디코드(WebP) + boot 자산
0.4s  세이브 복원(localStorage) → 오프라인 계산 → 첫 프레임(전장·HUD) 그리기 → loadingStop
      "탭하여 배치" 1탭 → 게임 시작 → gameplayStart()
      (백그라운드) artFull 아틀라스·바이옴 배경 지연 로드 + 현재 바이옴 고해상도 스왑
```

- 로딩 바는 **1.2초 이상 진행이 없으면 계속 올라가게 보정**(가짜 진행 금지 — 실제 작업 완료율을 부드럽게 보간). `loadingStop`은 첫 플레이 가능 프레임 이후.

---

## 7. 저장 (`src/platform/Storage.ts`)

### 7.1 키·정책

- 키: `hamster_artillery_save_v1` (+ 백업 `hamster_artillery_save_v1_bak`).
- 저장 시점: 웨이브 클리어·머지·구매·연구·재입대·퀘스트·보급 수령·설정 변경 시 **2초 디바운스**, 그리고 `visibilitychange`(hidden)·`pagehide` 즉시.
- **크기 상한 32KB.** JSON 평문. 로드 실패(파싱 오류) 시 `_bak` 복구 → 둘 다 실패하면 새 세이브 + "저장 데이터를 복구하지 못했어요" 토스트.
- `meta.version`으로 마이그레이션(`migrate(raw)` 체인). 알 수 없는 키는 버린다.

### 7.2 스키마 (예시)

```json
{
  "v": 1,
  "goldenSeeds": 12,
  "totalReenlists": 1,
  "bestWaveEver": 20,
  "tech": { "firepower": 2, "fieldKit": 1, "headStart": 0 },
  "squad": { "pip": { "owned": true, "stars": 1 }, "sack": { "owned": true, "stars": 0 } },
  "run": {
    "wave": 1, "maxWaveThisRun": 1, "seeds": 0, "shield": 100,
    "board": [ { "family": "acorn", "tier": 1, "lane": 0, "row": 0 }, null ],
    "belt": []
  },
  "streak": { "cycle": 1, "day": 2, "lastClaimDate": "2026-12-27" },
  "quests": { "date": "2026-12-27", "chosen": ["rocks40","merges12","wave10"], "progress": {"rocks40": 12}, "claimed": [] },
  "meta": {
    "lastSeenAt": 1798000000000,
    "lastOfflineClaimAt": 1797900000000,
    "playerId": "ha_7f3c…",
    "nickname": "Hamster-4821",
    "lang": "auto", "muted": false, "settings": { "shake": true, "haptics": true }
  }
}
```

### 7.3 오프라인 경과 계산

```
elapsedMin    = clamp((now − lastSeenAt) / 60000, 0, 480)       // 최대 8시간
offlineRate   = seedsPerWave(lastClearedWave) × 0.35 × (1 + 0.15 × nightWatchLv)   // 씨앗/분
offlineSeeds  = floor(offlineRate × elapsedMin)
```

- 10분 이상 이탈 후 복귀 시 오프라인 모달(기본 수령 / `▶ 2배` R1 / 닫기 후 나중에 수령).
- `lastSeenAt`은 5초 주기 + `visibilitychange`에서 갱신. 시계 되돌림(now < lastSeenAt)이면 경과 0.

---

## 8. (선택) 익명 리더보드 — Supabase 공용 테이블

- **목적:** 도달 웨이브(최고 기록) 순위 + (선택) 오늘의 씨앗런. CrazyGames `submitScore`는 Full Launch 전용이므로, 기본은 **개인 최고 기록 로컬 표시**, 리더보드는 선택 기능.
- **패턴:** MH의 `rodangdong-games` 공용 `public.leaderboards` 테이블(SELECT·INSERT만 허용, RLS) 재사용. 새 테이블을 만들지 않는다.
- **레코드 계약:**

```json
{
  "game_id": "hamster-artillery",
  "mode": "default",
  "player_id": "ha_7f3c…",          // 로컬 랜덤 UUID (로그인 없음)
  "name": "Hamster-4821",            // 익명 닉네임(사용자 입력 아님, 랜덤 생성)
  "score": 42,
  "payload": { "wave": 42, "goldenSeeds": 120, "reenlists": 3, "ts": "2026-12-27T12:00:00Z" }
}
```

- **원칙:** 외부 로그인·이메일·실명 없음. 상위 20 + 내 순위 1줄. 오프라인·요청 실패 시 조용히 로컬 기록만 표시(에러 팝업 금지). 익명 닉네임만 공개되며, 개인정보 안내 1줄을 순위 패널 하단에 표시.
- **온오프:** 미결 결정(MH). `Leaderboard.ts`는 인터페이스만 두고 `flags.leaderboardEnabled=false`면 비활성.

---

## 9. 오디오 (`src/game/audio/`)

- **SFX 100% Web Audio 합성** (파일 0개): 머지 팝(티어별 피치 상승), 총발사(계열별: 도토리-짧은 틱, 팝콘-빠른 펑펑, 호두-낮은 브르르, 밤-쿵!, 해바라기-에너지 빔), 바위 파쇄, 데미지 팝, 보스 경보, 컷인 스팅, 코인 차임, UI 탭.
- **음량 규칙:** 동시 같은 효과음 8회 이상 시 합성·감쇠(연사 폭주 방지). 마스터 리미터. 광고 시작 → 전음 뮤트, 종료 → 복구.
- **음악(선택):** 8마디 짧은 루프(Web Audio 스케줄러로 코드 진행 합성) 또는 무음. 토글(`music` 설정). 미결 결정.
- **잠금 해제:** 첫 사용자 제스처에서 `AudioContext.resume()`. iOS Safari 대응.
- **모바일 진동:** `navigator.vibrate?.()` — 머지·보스 격파·붕괴에만(설정으로 끄기 가능, 10ms 내외).

---

## 10. 번들·성능 예산과 아트 파이프라인

### 10.1 예산표 (게이트: `npm run budget`)

| 구분 | 예산 (gzip) | 비고 |
| --- | --- | --- |
| 엔트리 JS | ≤ 450 KB | ts+vite+canvas2d 게임 로직·UI |
| `artLite` 아틀라스 (첫 프레임) | ≤ 180 KB | sprites-lite.webp + backdrop-lite.webp (Haulerang `lite/` 패턴) |
| `boot` 자산 (로고·타이틀 마크) | ≤ 40 KB | |
| 폰트 (latin woff2 서브셋) | ≤ 25 KB | 한글은 시스템 폴백 |
| **첫 화면 합계 (초기 전송)** | **≤ 1.5 MB gzip** (하드 2.0 MB) | JS + artLite + boot + 폰트 + index.html |
| `artFull` (백그라운드 지연) | ≤ 1.2 MB | sprites-full.webp(≤ 550 KB) + 바이옴 배경 5종×3층(파일당 15~70 KB) — Haulerang 실측 패턴(far/mid/ground) 참조 |
| 오디오 파일 | 0~60 KB | 기본 0 (합성) |

### 10.2 두 단계 아트 로딩 (Haulerang `artLite`/`artFull` 패턴)

1. **boot:** 로딩 화면에 필요한 최소 자산(로고 마크).
2. **artLite:** 첫 프레임에 필요한 최소 해상도의 스프라이트 아틀라스 + 첫 바이옴 배경. 0.4초 안에 표시.
3. **artFull:** 첫 플레이 가능 상태가 된 뒤 `requestIdleCallback`/`setTimeout`로 백그라운드 로드. 완료되면 현재 화면의 아틀라스 핸들을 교체(깜빡임 없는 스왑), 다음 바이옴 배경은 바이옴 진입 5초 전 프리로드.
4. 저사양/저속망(네트워크 `effectiveType` slow-2g·2g)에서는 `artFull` 로드를 건너뛰고 `artLite` 유지.

### 10.3 콜드 스타트 측정 (`scripts/budget.ts` + 수동 QA)

- 4G 스로틀(1.6 Mbps, RTT 150ms) + 4× CPU 스로틀에서 `firstFrame` ≤ 1.2s, `playable` ≤ 2.5s (한도 3.0s).
- 측정 지표: `navigationStart → firstContentfulPaint → firstFrame(캔버스 첫 그리기) → playable(탭 가능) → artFullReady`.
- 실패 시 조치 순서: artLite 축소 → JS 코드 스플릿 → 폰트 제거 → 배경 캐시 해상도 하향.

---

## 11. 테스트 계획

### 11.1 단위 테스트 (Vitest, `tests/sim/`)

| 대상 | 검증 |
| --- | --- |
| `merge.ts` | 같은 티어만 합성, T30 상한, 비용 부족 시 거부, 자동 머지 결정론, 교환(swap) |
| `economy.ts` | `tokenCost`, `mergeCost`, `seedsPerWave`, 드롭 표, 오프라인 공식·8h 상한·시계 되돌림 |
| `prestige.ts` | 황금 씨앗 공식(웨이브 20/30/40/50/60 예시 값 12/20/30/41/53), 마일스톤 해금, 기술 비용 |
| `waves.ts` | 바이옴 5×10 구성, W5/W10 보스 배치, 적 수·스폰 간격 공식, Night Patrol 연속 |
| `enemies.ts` | HP 스케일, 분열, 장갑 배율(철 도토리·보스 껍질), 보스 3페이즈 전이 |
| `squad.ts` | 12명 해금 조건, ★ 중복, 역할 효과 중첩 상한 |
| `quests.ts` | 일일 3종 선택(첫 세션 필터 포함), 스트릭 7일 순환·건너뛰기, 날짜 경계 |
| `determinism.test.ts` | 같은 시드·입력 시퀀스 → `hashState` 동일/틱 3,600(60초) 스냅샷 리플레이 일치 |

### 11.2 밸런스 봇 (`npm run balance`, `scripts/balance.ts`)

- sim만 import하여 헤드리스로 봇 3종(casual / reasonable / skilled)의 플레이를 시뮬레이션.
- 봇 규칙: 머지 가능한 쌍 우선 머지 → 빈 레인 방지 위해 토큰 구매 → 상점 T1/T2 구매 → 웨이브 20 이후 재입대.
- **합격 기준(설계 목표, 50시드 중위값):**
  - 첫 재입대 도달 웨이브 18~22, 시간 **8~12분** (reasonable)
  - 첫 보스(W5) 격파 시각 **2:00~2:50**
  - 웨이브 20 바이옴 보스 격파 **~5:00 (±1분)**
  - 어떤 웨이브도 "불가능(0% 클리어)"이 아님 · casual 봇도 10분 안에 첫 재입대
  - 첫 5분 리워드 광고 기회 노출 ≥ 2회, 강제 광고 0회
  - 출력: 마크다운 표 + 해시(회귀 감지)

### 11.3 e2e (Playwright, `e2e/`) — 3해상도 `390×844` / `844×390` / `1280×720`

1. E01 부팅: 로딩 바 연속 상승 → 첫 프레임 → 1탭 시작 (≤ 3초 로컬)
2. E02 첫 8초: 토큰 2개 표시 → 드래그 머지 → T2 생성·비용 차감·연출 이벤트
3. E03 첫 25초: 각본 보급 폭격 연출 → 2:30 전후 미니보스 등장·격파
4. E04 3해상도 레이아웃: HUD·그리드·컨트롤·모달 경계 겹침 0, 잘림 0
5. E05 드래그 앤 드롭: 터치(CDP)와 마우스 모두, 취소 시 원위치
6. E06 상점 구매·연구 구매·스쿼드 화면·일시정지·설정
7. E07 리로드 복원: 세이브 유지, 오프라인 모달 표시(시간 모킹)
8. E08 광고 스텁: 리워드별 보상 지급·실패 시 대안 유지·중간광고 규칙(300s 전 0회, 180s 쿨다운, 보스 경계만)
9. E09 붕괴(Breach): 3선택지 동작, 후퇴 시 무기·씨앗 유지
10. E10 재입대: 웨이브 20 모킹 상태에서 재입대 → 황금 씨앗·리셋 범위·연구 투자
11. E11 컷인: 보스·계열 진화(T7)·위기·재입대 컷인이 그리드·컨트롤과 겹치지 않음
12. E12 저사양 모드: 프레임 저하 감지 시 품질 강하(파티클·DPR)
13. E13 스트릭·일일 퀘스트 수령

### 11.4 실기기 QA (제출 전, MH 검수)

- 안드로이드 중급기·아이폰 Safari에서 390×844 세로 15분 실플레이: 프레임·발열·배터리·오디오 잠금 해제·터치 정확도.
- 844×390 가로 10분: 노치·홈 인디케이터·오른손 엄지 영역 겹침 확인(스크린샷).
- 새로고침·탭 닫기 후 재방문 세이브/오프라인 확인.

---

## 12. 위험과 대응

| 위험 | 영향 | 대응 |
| --- | --- | --- |
| 모바일 콜드 스타트 초과 | 방문→로딩 이탈(전환율 하락) | artLite/artFull 분리, 엔트리 JS ≤ 450KB, `npm run budget` CI 게이트 |
| 저사양 프레임 드롭 | 이탈·리뷰 악화 | 풀링·캐시 배경·파티클 상한·자동 저품질 모드 |
| iOS Safari 오디오/터치 | 첫 소리 지연·드래그 스크롤 | 첫 제스처 `AudioContext.resume`, `touch-action:none`, `pointer` 이벤트 통일 |
| 백그라운드 탭 스로틀 | 오프라인/시간 왜곡 | `visibilitychange`에서 저장·일시정지, 복귀 시 delta 클램프, 오프라인은 벽시계 기반 |
| 광고 차단·SDK 미로드 | 보상 못 받음 | `LocalStub`/실패 상태 모두 무료 대안 유지, 진행 불가 상태 없음 |
| 밸런스 붕괴(무한 루프/벽 웨이브) | 플레이타임↓ | 밸런스 봇 50시드 합격 기준 + `balance.ts` 단일 튜닝 지점 |
| 화면 겹침(컷인·모달·가로) | 심사 반려·리뷰 | e2e 경계 교차 검사 + 실기기 스크린샷 검수 |
| 아트 품질 미달 | CTR·심사 반려 | `IMPROVEMENTS.md` `[P1-A] Haulerang 급 아트 QA 게이트`로 제출 차단 |
| 로컬 세이브 손상 | 진행 소실 | `_bak` 이중 저장 · 버전 마이그레이션 |
| 번역 누락 | 가독성 | `i18n` 키 누락 시 en 폴백 + 빌드 시 키 검사 |

---

## 13. 기록할 결정(ADR 예정, `docs/adr/`)

| ID | 결정 | 상태 |
| --- | --- | --- |
| ADR-0001 | Canvas 2D + 제로 의존성, 3D/물리 엔진 미사용 | 확정(이 문서) |
| ADR-0002 | `sim`/`render` 분리 + 60Hz 고정 틱 + 시드 PRNG | 확정(이 문서) |
| ADR-0003 | 광고·SDK·저장은 `IPlatform` 뒤로, 로컬 스텁 100% 동일 동작 | 확정(이 문서) |
| ADR-0004 | 익명 Supabase 리더보드(선택, 외부 로그인 없음) | **미결(MH)** |
| ADR-0005 | 8:1 머지 사다리 선형(5계열 × 6티어) vs 분기형 | 확정(이 문서, 선형) |
| ADR-0006 | 음악 루프 포함 여부(합성 루프 vs 무음) | **미결(MH)** |
| ADR-0007 | 한국어 지원 범위(UI 전체 ko+en vs en만) | **미결(MH)** |
