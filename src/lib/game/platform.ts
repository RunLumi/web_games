export type AdType = 'interstitial' | 'rewarded';

/** Host-side hooks supplied by a platform-specific build before game code runs. */
export type PlatformImplementation = {
  gameReady?: () => void | Promise<void>;
  gameplayStart?: () => void | Promise<void>;
  gameplayStop?: () => void | Promise<void>;
  showAd?: (type: AdType) => boolean | Promise<boolean>;
};

export type PlatformAdapter = {
  gameReady: () => Promise<void>;
  gameplayStart: () => Promise<void>;
  gameplayStop: () => Promise<void>;
  showAd: (type: AdType) => Promise<boolean>;
};

type PlatformHost = typeof globalThis & {
  __LUMI_GAME_PLATFORM__?: PlatformImplementation;
};

function hostImplementation(): PlatformImplementation | undefined {
  return (globalThis as PlatformHost).__LUMI_GAME_PLATFORM__;
}

/**
 * Wrap an optional host bridge. Missing hooks and host failures become no-ops
 * so a platform integration cannot break a round. Pass null to force the
 * self-hosted behavior, even if a host global is present.
 */
export function createPlatformAdapter(
  implementation: PlatformImplementation | null | undefined = hostImplementation(),
): PlatformAdapter {
  async function lifecycle(method: 'gameReady' | 'gameplayStart' | 'gameplayStop'): Promise<void> {
    try {
      await implementation?.[method]?.call(implementation);
    } catch {
      // Host lifecycle hooks must not interrupt game play.
    }
  }

  return Object.freeze({
    gameReady: () => lifecycle('gameReady'),
    gameplayStart: () => lifecycle('gameplayStart'),
    gameplayStop: () => lifecycle('gameplayStop'),
    async showAd(type: AdType): Promise<boolean> {
      if (type !== 'interstitial' && type !== 'rewarded') return false;
      try {
        return (await implementation?.showAd?.call(implementation, type)) === true;
      } catch {
        return false;
      }
    },
  });
}

/** The self-hosted site has no ad or portal SDK unless a build injects one. */
export const platform = createPlatformAdapter();
