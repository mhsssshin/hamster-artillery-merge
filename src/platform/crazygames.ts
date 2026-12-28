// CrazyGames HTML5 SDK v3 wrapper. Off CrazyGames a local stub is used and no external script is loaded.
export type AdResult = { ok: boolean };

export interface Platform {
  env: 'crazygames' | 'local';
  init(): Promise<void>;
  loadingStart(): void;
  loadingStop(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  happytime(): void;
  requestAd(type: 'rewarded' | 'midgame'): Promise<AdResult>;
}

const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
const onCrazyGames = () => /(^|\.)crazygames\.|1001juegos/.test(location.hostname) || /[?&]useLocalSdk=true/.test(location.search);

function loadScript(src: string): Promise<void> {
  return new Promise((resolve) => {
    const el = document.createElement('script');
    el.src = src;
    el.onload = () => resolve();
    el.onerror = () => resolve();
    document.head.appendChild(el);
  });
}

export function createPlatform(): Platform {
  let sdk: any = null;
  let busy = false;
  const call = (fn: () => void) => { try { fn(); } catch { /* SDK errors must never stop the game */ } };
  const platform: Platform = {
    env: onCrazyGames() ? 'crazygames' : 'local',
    async init() {
      if (platform.env !== 'crazygames') return;
      const boot = (async () => {
        await loadScript(SDK_URL);
        const found = (window as any).CrazyGames?.SDK;
        await found?.init?.();
        sdk = found ?? null;
      })().catch(() => undefined);
      await Promise.race([boot, new Promise((r) => setTimeout(r, 800))]);
    },
    loadingStart: () => call(() => (sdk?.game?.sdkGameLoadingStart ?? sdk?.game?.loadingStart)?.call(sdk.game)),
    loadingStop: () => call(() => (sdk?.game?.sdkGameLoadingStop ?? sdk?.game?.loadingStop)?.call(sdk.game)),
    gameplayStart: () => call(() => sdk?.game?.gameplayStart?.()),
    gameplayStop: () => call(() => sdk?.game?.gameplayStop?.()),
    happytime: () => call(() => sdk?.game?.happytime?.()),
    requestAd(type) {
      if (busy) return Promise.resolve({ ok: false });
      busy = true;
      return new Promise<AdResult>((resolve) => {
        let done = false;
        const finish = (ok: boolean) => {
          if (done) return;
          done = true;
          busy = false;
          clearTimeout(timer);
          resolve({ ok });
        };
        let timer = setTimeout(() => finish(false), 8000);
        if (platform.env === 'local') {
          // stub: ?ads=fail simulates a blocked ad
          setTimeout(() => finish(!/[?&]ads=fail/.test(location.search)), 600);
          return;
        }
        if (!sdk?.ad?.requestAd) return finish(false);
        call(() => sdk.ad.requestAd(type, {
          adStarted: () => { clearTimeout(timer); timer = setTimeout(() => finish(false), 90000); },
          adFinished: () => finish(true),
          adError: () => finish(false),
        }));
      });
    },
  };
  return platform;
}
