// RE:FIT Bearer session manager. Contract: KingDreamTree-Backend docs/app-auth.md.
// Platform-independent (no React Native imports) so the refresh rules are tested in Node.
import { ApiError, NetworkError, networkMessage, toApiError } from './api-error.ts';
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
  const signedOutListeners = new Set<() => void>();

  const notSignedIn = () => new ApiError(401, 'NOT_SIGNED_IN', '로그인이 필요해요.');
  const blocked = () => new ApiError(401, 'LOGGING_OUT', '로그아웃하는 중이에요.');

  async function load() {
    if (cache === undefined) {
      const loaded = await store.get();
      if (cache === undefined) cache = loaded && loaded.access_token && loaded.refresh_token ? loaded : null;
    }
    return cache;
  }
  async function save(gen: number, next: AuthTokens) {
    if (gen !== generation) throw notSignedIn();
    await store.set(next); cache = next;
  }
  async function clear() { generation++; cache = null; await store.clear(); }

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
  function retryDelay(error: ApiError | null, attempt: number) {
    const after = Number((error?.detail as { retry_after_sec?: unknown } | undefined)?.retry_after_sec);
    if (Number.isFinite(after) && after > 0) return Math.min(after, 30) * 1000;
    return 500 * 2 ** (attempt - 1);
  }

  /** POST /auth/refresh with the stored refresh_token + request_id, retrying transient failures with the same pair. */
  async function sendRefresh(tokens: AuthTokens): Promise<LoginResponse> {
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
      if (attempt >= attempts) throw failure;
      await wait(retryDelay(failure instanceof ApiError ? failure : null, attempt));
    }
  }

  async function runRefresh(): Promise<AuthTokens> {
    const gen = generation;
    let current = await load();
    if (!current) throw notSignedIn();
    // A recovered pair can already be expired (expires_in=0): refresh again with the new refresh_token.
    for (let round = 0; round < 3; round++) {
      if (!current.pending_request_id) {
        current = { ...current, pending_request_id: uuid() };
        await save(gen, current); // Persist the request_id before sending so a retry after app exit reuses it.
      }
      const data = await sendRefresh(current);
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

  async function accessToken(): Promise<string> {
    if (loggingOut) throw blocked();
    const tokens = await load();
    if (!tokens) throw notSignedIn();
    if (refreshing || tokens.pending_request_id || expiresSoon(tokens)) return (await refresh()).access_token;
    return tokens.access_token;
  }

  /** After a 401 for `used`: return a newer token, refreshing only if nobody else already did. */
  async function renew(used: string): Promise<string> {
    if (loggingOut) throw blocked();
    const tokens = await load();
    if (!tokens) throw notSignedIn();
    if (!refreshing && !tokens.pending_request_id && tokens.access_token !== used) return tokens.access_token;
    return (await refresh()).access_token;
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
    if (remaining.length) await revokeStore.set(remaining); else if (list.length) await revokeStore.clear();
    return remaining.length === 0;
  });

  async function runLogout(): Promise<'revoked' | 'pending'> {
    // Never overlap a refresh: wait for its outcome so the newest refresh_token is revoked.
    if (refreshing) await refreshing.catch(() => undefined);
    const tokens = await load();
    if (tokens) {
      await queueRevoke(tokens.refresh_token); // Keep what the server revoke needs before local cleanup.
      await clear();
    }
    return await flushRevokes() ? 'revoked' : 'pending';
  }

  return {
    accessToken,
    renew,
    refresh,
    async hasSession() { return Boolean(await load()); },
    /** Exchange a Kakao SDK access token for a RE:FIT token pair. */
    async login(kakaoAccessToken: string): Promise<User> {
      if (loggingOut) await loggingOut.catch(() => undefined);
      const response = await post('/auth/kakao', { access_token: kakaoAccessToken });
      if (!response.ok) throw await toApiError(response);
      const data = await response.json() as LoginResponse;
      const previous = await load();
      if (previous) await queueRevoke(previous.refresh_token);
      generation++;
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
