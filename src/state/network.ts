/**
 * Shared connectivity state (one NetInfo subscription for the banner, error cards and reconnect refresh).
 * NetInfo is loaded lazily: a build without the native module just reports "online".
 */
import { useSyncExternalStore } from 'react';
import { isOffline } from '../lib/network-view';

type NetInfoModule = typeof import('@react-native-community/netinfo');
function loadNetInfo(): NetInfoModule | null {
  try { return require('@react-native-community/netinfo') as NetInfoModule; } catch { return null; }
}

let offline = false;
const listeners = new Set<() => void>();
let unsubscribe: (() => void) | null = null;
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!unsubscribe) {
    const netinfo = loadNetInfo();
    unsubscribe = netinfo ? netinfo.default.addEventListener(state => {
      const next = isOffline(state);
      if (next !== offline) { offline = next; listeners.forEach(l => l()); }
    }) : () => undefined;
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size && unsubscribe) { unsubscribe(); unsubscribe = null; }
  };
}

export function useOffline(): boolean {
  return useSyncExternalStore(subscribe, () => offline, () => false);
}
