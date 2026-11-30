/* oxlint-disable react/only-export-components -- The provider and its context hook form one module. */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { storage } from '../lib/storage';
import { createOnboardingFlag } from '../lib/onboarding';

const flag = createOnboardingFlag(storage);

type OnboardingState = {
  /** false until the device flag has been read (the native splash stays up meanwhile) */
  loaded: boolean;
  /** onboarding already completed on this device */
  seen: boolean;
  /** seen at launch: decides the short (returning) or full (first run) brand intro */
  seenAtLaunch: boolean;
  /** bumps on reset: the app replays the full brand intro before the onboarding (rehearsal) */
  replay: number;
  complete(): Promise<void>;
  /** rehearsal: show the onboarding again right away */
  reset(): Promise<void>;
};
const Context = createContext<OnboardingState | null>(null);
export const useOnboarding = () => { const value = useContext(Context); if (!value) throw new Error('Missing OnboardingProvider'); return value; };

export function OnboardingProvider({ children }: React.PropsWithChildren) {
  const [state, setState] = useState({ loaded: false, seen: true, seenAtLaunch: true, replay: 0 });
  useEffect(() => {
    let alive = true;
    void flag.seen().then(seen => { if (alive) setState(s => ({ ...s, loaded: true, seen, seenAtLaunch: seen })); });
    return () => { alive = false; };
  }, []);
  // The screen moves on even if the write fails; the worst case is seeing onboarding once more.
  const complete = useCallback(async () => { setState(s => ({ ...s, seen: true })); await flag.complete().catch(() => undefined); }, []);
  const reset = useCallback(async () => { await flag.reset().catch(() => undefined); setState(s => ({ ...s, seen: false, seenAtLaunch: false, replay: s.replay + 1 })); }, []);
  const value = useMemo(() => ({ ...state, complete, reset }), [state, complete, reset]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
