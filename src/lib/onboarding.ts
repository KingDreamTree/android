// First-run flag. Device-scoped (not account-scoped): logout and account deletion never clear it.
// Pure apart from the injected store so it runs under `node --test`.

/** Bump when the onboarding content changes enough that everyone should see it again. */
export const ONBOARDING_VERSION = 1;
export const ONBOARDING_KEY = 'onboardingVersion';

export type FlagStore = {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
  remove(key: string): Promise<void>;
};

/** Seen when the stored version is at least the current one. Anything else (missing, garbage, older) shows it again. */
export function onboardingSeen(stored: unknown, current = ONBOARDING_VERSION): boolean {
  return typeof stored === 'number' && Number.isFinite(stored) && stored >= current;
}

export function createOnboardingFlag(store: FlagStore, current = ONBOARDING_VERSION) {
  return {
    /** A storage failure counts as "seen": a broken disk must not trap the user in onboarding on every launch. */
    async seen(): Promise<boolean> {
      try { return onboardingSeen(await store.get<unknown>(ONBOARDING_KEY), current); } catch { return true; }
    },
    async complete(): Promise<void> { await store.set(ONBOARDING_KEY, current); },
    async reset(): Promise<void> { await store.remove(ONBOARDING_KEY); },
  };
}

/**
 * Hidden rehearsal gesture: `taps` presses within `windowMs` (e.g. 5 taps on the version text).
 * Returns a press handler; `onTrigger` fires once per completed sequence.
 */
export function createTapCounter(taps: number, windowMs: number, onTrigger: () => void, now: () => number = Date.now) {
  let stamps: number[] = [];
  return () => {
    const t = now();
    stamps = [...stamps.filter(s => t - s <= windowMs), t];
    if (stamps.length >= taps) { stamps = []; onTrigger(); }
  };
}
