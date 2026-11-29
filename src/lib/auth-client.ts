// RE:FIT Bearer session manager. Contract: KingDreamTree-Backend docs/app-auth.md.
// Platform-independent (no React Native imports) so the refresh rules are tested in Node.
import { ApiError, NetworkError, StorageError, networkMessage, storageMessage, toApiError } from './api-error.ts';
import type { LoginResponse, User } from '../../shared/contracts';

/** One secure-storage object: the token pair, its expiry and the refresh request awaiting a response. */
export type AuthTokens = { access_token: string; refresh_token: string; expires_at: string; pending_request_id?: string | null };
export type SecretStore<T> = { get(): Promise<T | null>; set(value: T): Promise<void>; clear(): Promise<void> };
export type AuthOptions = {
  baseUrl: string;
  fetch: typeof fetch;
  tokens: SecretStore<AuthTokens>;
  /** Refresh tokens whose server-side logout has not been confirmed (204) yet. */
  pendingLogout?: SecretStore<string[]>;
  uuid?: () => string;
  now?: () => number;
  wait?: (ms: number) => Promise<void>;
  /** Refresh this long before expires_at. */
  refreshSkewMs?: number;
  /** Attempts per refresh for network errors, 429 and 503 (same refresh_token + request_id). */
  refreshAttempts?: number;
  timeoutMs?: number;
};

export const SESSION_EXPIRED = 'SESSION_EXPIRED';

function memoryStore<T>(): SecretStore<T> {
  let value: T | null = null;
  return { get: async () => value, set: async next => { value = next; }, clear: async () => { value = null; } };
}

export function randomUuid(): string {
  const cryptoApi = (globalThis as { crypto?: { randomUUID?: () => string; getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (cryptoApi?.randomUUID) return cryptoApi.randomUUID();
  const bytes = new Uint8Array(16);
  if (cryptoApi?.getRandomValues) cryptoApi.getRandomValues(bytes);
  else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  bytes[6] = (bytes[6] & 0x0f) | 0x40; bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function createAuth(options: AuthOptions) {
  const base = options.baseUrl.replace(/\/$/, '');
  const fetch = options.fetch;
  const store = options.tokens;
  const revokeStore = options.pendingLogout ?? memoryStore<string[]>();
  const uuid = options.uuid ?? randomUuid;
  const now = options.now ?? Date.now;
  const wait = options.wait ?? ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));
  const skew = options.refreshSkewMs ?? 30_000;
  const attempts = Math.max(1, options.refreshAttempts ?? 3);
  const timeoutMs = options.timeoutMs ?? 15_000;

  let cache: AuthTokens | null | undefined; // undefined: not read from secure storage yet
  let generation = 0; // bumps on login/clear so a stale refresh never resurrects a cleared session
  let refreshing: Promise<AuthTokens> | null = null;
  let loggingOut: Promise<'revoked' | 'pending'> | null = null;
  let revokeQueue: Promise<unknown> = Promise.resolve();
  let writes: Promise<unknown> = Promise.resolve(); // secure-store writes run in order
  // What the newest generation wants on disk. Differs from `cache` only while its write is in flight.
  let desired: AuthTokens | null = null;
  // 429 with retry_after_sec > 30: no refresh request before this time (same error is returned).
  let retryNotBefore = 0; let retryLater: ApiError | null = null;
  const signedOutListeners = new Set<() => void>();
  // Refresh tokens whose local deletion failed: their pendingLogout entry is the "local delete not done" marker,
  // so it stays even after the server revoke succeeded (finishInterruptedLogout retries the delete at next start).
  const localDeletePending = new Set<string>();

  const notSignedIn = () => new ApiError(401, 'NOT_SIGNED_IN', '로그인이 필요해요.');
  const blocked = () => new ApiError(401, 'LOGGING_OUT', '로그아웃하는 중이에요.');

  async function load() {
    if (cache === undefined) {
      const loaded = await store.get();
      if (cache === undefined) { cache = loaded && loaded.access_token && loaded.refresh_token ? loaded : null; desired = cache; }
    }
    return cache;
  }
  function write(op: () => Promise<void>): Promise<void> {
    const next = writes.then(op, op);
    writes = next.catch(() => undefined);
    return next;
  }
  // Rewrites the newest generation's session when the write runs (used to undo a stale write).
  const persistCurrent = () => write(() => desired ? store.set(desired) : store.clear());
  /**
   * Saves `next` only while `gen` is still the current session; a stale refresh never overwrites a newer login or logout.
   * The in-memory session changes only after the secure store confirmed the write, so a request_id is never
   * sent before it is persisted. On failure the previous session stays and the error is thrown.
   */
  async function save(gen: number, next: AuthTokens) {
    if (gen !== generation) throw notSignedIn();
    desired = next;
    try { await write(() => store.set(next)); }
    catch {
      if (gen === generation && desired === next) desired = cache ?? null;
      throw new StorageError(storageMessage);
    }
    if (gen !== generation) { await persistCurrent().catch(() => undefined); throw notSignedIn(); }
    cache = next;
  }
  /** Starts a new session generation: in-flight refreshes of the old one can no longer save or sign out. */
  function nextGeneration() { generation++; refreshing = null; retryNotBefore = 0; retryLater = null; }
  /**
   * Ends the local session. This always succeeds in memory (API and UI agree: signed out). If the secure store
   * cannot delete the tokens it returns false; a later start removes them (interrupted logout) or the server rejects them.
   */
  async function clear(): Promise<boolean> {
    nextGeneration(); cache = null; desired = null;
    try { await write(() => store.clear()); return true; } catch { return false; }
  }

  async function post(path: string, body: unknown): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal });
    } catch { throw new NetworkError(networkMessage); }
    finally { clearTimeout(timer); }
  }
  const pair = (data: LoginResponse): AuthTokens => ({ access_token: data.access_token, refresh_token: data.refresh_token, expires_at: data.expires_at, pending_request_id: null });
  const expiresSoon = (tokens: AuthTokens) => {
    const at = Date.parse(tokens.expires_at);
    return !Number.isFinite(at) || at - now() <= skew;
  };
  /** Milliseconds before the next attempt, or null when the server asks for more than 30s (give up, keep tokens). */
  function retryDelay(error: ApiError | null, attempt: number): number | null {
    const after = Number((error?.detail as { retry_after_sec?: unknown } | undefined)?.retry_after_sec);
    if (Number.isFinite(after) && after > 0) return after > 30 ? null : after * 1000;
    return 500 * 2 ** (attempt - 1);
  }

  /** POST /auth/refresh with the stored refresh_token + request_id, retrying transient failures with the same pair. */
  async function sendRefresh(gen: number, tokens: AuthTokens): Promise<LoginResponse> {
    for (let attempt = 1; ; attempt++) {
      let failure: ApiError | NetworkError;
      try {
        const response = await post('/auth/refresh', { refresh_token: tokens.refresh_token, request_id: tokens.pending_request_id });
        if (response.ok) {
          try { return await response.json() as LoginResponse; }
          catch { failure = new NetworkError(networkMessage); } // Body lost: the same request_id recovers the same pair.
        } else {
          const error = await toApiError(response);
          if (response.status === 401 && error.code === 'INVALID_REFRESH_TOKEN') {
            // A late answer for an older session must not sign out a newer login.
            if (gen !== generation) throw notSignedIn();
            await signOut();
            throw new ApiError(401, SESSION_EXPIRED, '로그인이 만료됐어요. 카카오로 다시 로그인해주세요.', error.detail);
          }
          if (response.status !== 429 && response.status !== 503) throw error; // Tokens and request_id stay stored.
          failure = error;
        }
      } catch (error) {
        if (!(error instanceof NetworkError)) throw error;
        failure = error;
      }
      const delay = retryDelay(failure instanceof ApiError ? failure : null, attempt);
      const giveUp = attempt >= attempts || delay === null;
      const after = failure instanceof ApiError ? Number((failure.detail as { retry_after_sec?: unknown } | undefined)?.retry_after_sec) : NaN;
      if (giveUp && failure instanceof ApiError && Number.isFinite(after) && after > 0) {
        // Giving up while the server asked for a pause (long, or on the last attempt): following calls must not
        // hit /auth/refresh before it ends.
        retryNotBefore = now() + after * 1000;
        retryLater = failure;
      }
      if (giveUp) throw failure;
      await wait(delay);
      if (gen !== generation) throw notSignedIn();
    }
  }

  async function runRefresh(): Promise<AuthTokens> {
    const gen = generation;
    if (retryLater && now() < retryNotBefore) throw retryLater;
    let current = await load();
    if (!current) throw notSignedIn();
    // A recovered pair can already be expired (expires_in=0): refresh again with the new refresh_token.
    for (let round = 0; round < 3; round++) {
      if (!current.pending_request_id) {
        current = { ...current, pending_request_id: uuid() };
        await save(gen, current); // Persist the request_id before sending so a retry after app exit reuses it.
      }
      const data = await sendRefresh(gen, current);
      current = pair(data);
      await save(gen, current);
      if (data.expires_in > 0) return current;
    }
    throw new ApiError(503, 'AUTH_UNAVAILABLE', '로그인 상태를 갱신하지 못했어요. 잠시 후 다시 시도해주세요.');
  }

  /** Single-flight refresh: concurrent callers share one /auth/refresh. */
  function refresh(): Promise<AuthTokens> {
    if (refreshing) return refreshing;
    const work: Promise<AuthTokens> = runRefresh().finally(() => { if (refreshing === work) refreshing = null; });
    refreshing = work;
    return work;
  }

  /** Throws when a logout started or the session changed since `gen` was read. */
  function assertActive(gen: number) {
    if (loggingOut) throw blocked();
    if (gen !== generation) throw notSignedIn();
  }
  async function accessToken(): Promise<string> {
    const gen = generation;
    assertActive(gen);
    const tokens = await load();
    if (!tokens) throw notSignedIn();
    let token = tokens.access_token;
    if (refreshing || tokens.pending_request_id || expiresSoon(tokens)) token = (await refresh()).access_token;
    assertActive(gen);
    return token;
  }

  /** After a 401 for `used`: return a newer token, refreshing only if nobody else already did. */
  async function renew(used: string): Promise<string> {
    const gen = generation;
    assertActive(gen);
    const tokens = await load();
    if (!tokens) throw notSignedIn();
    let token = tokens.access_token;
    if (refreshing || tokens.pending_request_id || token === used) token = (await refresh()).access_token;
    assertActive(gen);
    return token;
  }

  async function signOut() {
    await clear();
    for (const listener of signedOutListeners) { try { listener(); } catch { /* listeners must not block cleanup */ } }
  }

  // Server-side logout. 204 (also for an already revoked token), 400 and 401 leave nothing to retry.
  function serialRevoke<T>(task: () => Promise<T>): Promise<T> {
    const next = revokeQueue.then(task, task);
    revokeQueue = next.catch(() => undefined);
    return next;
  }
  const queueRevoke = (refreshToken: string) => serialRevoke(async () => {
    const list = (await revokeStore.get()) ?? [];
    if (!list.includes(refreshToken)) await revokeStore.set([...list, refreshToken]);
  });
  const flushRevokes = () => serialRevoke(async () => {
    const list = (await revokeStore.get()) ?? [];
    const remaining: string[] = [];
    for (const refreshToken of list) {
      try {
        const response = await post('/auth/logout', { refresh_token: refreshToken });
        if (!(response.ok || response.status === 400 || response.status === 401)) remaining.push(refreshToken);
      } catch { remaining.push(refreshToken); }
    }
    const revoked = remaining.length === 0;
    for (const refreshToken of list) if (localDeletePending.has(refreshToken) && !remaining.includes(refreshToken)) remaining.push(refreshToken);
    if (remaining.length) await revokeStore.set(remaining); else if (list.length) await revokeStore.clear();
    return revoked;
  });

  async function runLogout(): Promise<'revoked' | 'pending'> {
    // Never overlap a refresh: wait for its outcome so the newest refresh_token is revoked.
    if (refreshing) await refreshing.catch(() => undefined);
    const tokens = await load();
    if (tokens) {
      // Keep what the server revoke needs before local cleanup. If that cannot be recorded, stay logged in.
      await queueRevoke(tokens.refresh_token);
      if (!(await clear())) localDeletePending.add(tokens.refresh_token);
    }
    return await flushRevokes().catch(() => false) ? 'revoked' : 'pending';
  }

  return {
    accessToken,
    renew,
    refresh,
    async hasSession() { return Boolean(await load()); },
    /** Current session generation; pass it to assertActive right before sending a request. */
    generation: () => generation,
    assertActive,
    /**
     * App start: a stored refresh_token that is also queued for server logout means the app exited mid-logout.
     * Finish the logout locally (the server revoke is retried separately). Returns true when it did.
     */
    async finishInterruptedLogout(): Promise<boolean> {
      const tokens = await load();
      if (!tokens) return false;
      const queued = (await revokeStore.get()) ?? [];
      if (!queued.includes(tokens.refresh_token)) return false;
      // Retry the local delete. On success the entry is cleaned up by the revoke retry that follows (idempotent 204).
      if (await clear()) localDeletePending.delete(tokens.refresh_token); else localDeletePending.add(tokens.refresh_token);
      return true;
    },
    /** Exchange a Kakao SDK access token for a RE:FIT token pair. */
    async login(kakaoAccessToken: string): Promise<User> {
      if (loggingOut) await loggingOut.catch(() => undefined);
      const response = await post('/auth/kakao', { access_token: kakaoAccessToken });
      if (!response.ok) throw await toApiError(response);
      const data = await response.json() as LoginResponse;
      const previous = await load();
      if (previous) await queueRevoke(previous.refresh_token);
      nextGeneration();
      await save(generation, pair(data));
      void flushRevokes().catch(() => undefined);
      return data.user;
    },
    /** POST /auth/logout with the refresh_token body, then local cleanup even if the server is unreachable. */
    logout(): Promise<'revoked' | 'pending'> {
      if (loggingOut) return loggingOut;
      const work: Promise<'revoked' | 'pending'> = runLogout().finally(() => { if (loggingOut === work) loggingOut = null; });
      loggingOut = work;
      return work;
    },
    /** Local cleanup only, e.g. after DELETE /users/me removed every server session. */
    clear,
    /** Retry server logouts that were not confirmed earlier. */
    retryPendingLogout: () => flushRevokes().catch(() => false),
    onSignedOut(listener: () => void) { signedOutListeners.add(listener); return () => { signedOutListeners.delete(listener); }; },
  };
}
export type Auth = ReturnType<typeof createAuth>;
