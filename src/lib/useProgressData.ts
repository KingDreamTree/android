import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { errorMessage } from './api-client';

/** Focus-scoped reads, independent of AppState's current analysis/routine. */
export function useProgressData<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [value, setValue] = useState<{ load: typeof load; data: T } | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  const refresh = useCallback(() => {
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    setBusy(true); setError(null);
    void load(controller.signal).then(data => {
      if (!controller.signal.aborted) setValue({ load, data });
    }).catch(err => {
      if (!controller.signal.aborted) setError(errorMessage(err));
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
  }, [load]);
  useFocusEffect(useCallback(() => {
    refresh();
    return () => { active.current?.abort(); };
  }, [refresh]));
  return { data: value?.load === load ? value.data : null, busy, error, refresh };
}
