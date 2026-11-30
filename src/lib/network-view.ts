// Offline presentation rules. Pure (node --test).
import { networkMessage } from './api-error.ts';

/** NetInfo state → offline. isInternetReachable can be null while unknown: only an explicit false counts. */
export function isOffline(state: { isConnected: boolean | null; isInternetReachable?: boolean | null } | null | undefined): boolean {
  return Boolean(state && (state.isConnected === false || state.isInternetReachable === false));
}

/** While the offline banner is up, a "could not reach the server" card says the same thing twice: hide it. */
export function shouldShowError(message: string | null | undefined, offline: boolean): boolean {
  if (!message) return false;
  return !(offline && message.startsWith(networkMessage.slice(0, 12)));
}

/** Refetch exactly on the offline → online edge (not on every connectivity event). */
export function cameBackOnline(previous: boolean | null, offline: boolean): boolean {
  return previous === true && !offline;
}
