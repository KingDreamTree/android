// App-level auth decisions kept free of React Native so they are tested in Node.
import type { RestoredSession } from './api-client.ts';
import type { User } from '../../shared/contracts';

export type StartResult<C> =
  | { kind: 'signedOut' }
  | { kind: 'stale' } // a sign-out arrived while starting; the sign-out handler already owns the state
  | { kind: 'unavailable'; error: unknown } // login state unknown: show the error, restore nothing, keep tokens
  | { kind: 'signedIn'; cache: C; user: User | null; error: unknown };

/**
 * App start: restore the session, then read caches. Every await can race with a sign-out
 * (INVALID_REFRESH_TOKEN → epoch bump), so the result is only "signed in" if nothing changed meanwhile.
 */
export async function startSession<C>(deps: { restore(): Promise<RestoredSession>; loadCache(): Promise<C>; hasSession(): Promise<boolean>; epoch(): number }): Promise<StartResult<C>> {
  const start = deps.epoch();
  const restored = await deps.restore();
  if (restored.status === 'signedOut') return deps.epoch() === start ? { kind: 'signedOut' } : { kind: 'stale' };
  if (restored.status === 'unavailable') return { kind: 'unavailable', error: restored.error };
  const cache = await deps.loadCache();
  if (deps.epoch() !== start) return { kind: 'stale' };
  const stillSignedIn = await deps.hasSession();
  if (!stillSignedIn || deps.epoch() !== start) return { kind: 'stale' };
  return { kind: 'signedIn', cache, user: restored.status === 'signedIn' ? restored.user : null, error: restored.status === 'unverified' ? restored.error : null };
}

export const LOGOUT_FAILED = '로그아웃하지 못했어요. 다시 시도해주세요.';
/**
 * 'revoked' or 'pending' (server unreachable, revoke retried later) both mean the local logout is done.
 * A rejection means the revoke could not be recorded: tokens are kept and the user stays logged in.
 */
export async function logoutOrKeep(logout: () => Promise<'revoked' | 'pending'>): Promise<'revoked' | 'pending'> {
  try { return await logout(); } catch { throw new Error(LOGOUT_FAILED); }
}

/** Authenticated overlay image failed: renew once and retry; the second failure (or a failed renew) gives up. */
export async function overlayRetryToken(used: string, failures: number, renew: (used: string) => Promise<string>): Promise<string | null> {
  if (failures > 0) return null;
  try { return await renew(used); } catch { return null; }
}
