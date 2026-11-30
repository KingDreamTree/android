import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isConnectionFailure } from './api-error.ts';
import { networkMessage } from './api-error.ts';
import { ApiError, NetworkError, StorageError, createApi, type AuthTokens, type SecretStore } from './api-client.ts';
import { LOGOUT_FAILED, logoutOrKeep, startSession } from './auth-flows.ts';
import { analysisFinished, loadRoutineVersions, completionState, findAppliedRevision, restoreDraft } from './workflows.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const NOW = Date.parse('2026-11-29T00:00:00Z');
const later = (seconds: number) => new Date(NOW + seconds * 1000).toISOString();
function memory<T>(initial: T | null = null): SecretStore<T> & { value: T | null; writes: (T | null)[] } {
  const store = { value: initial, writes: [] as (T | null)[],
    get: async () => store.value, set: async (next: T) => { store.value = next; store.writes.push(next); }, clear: async () => { store.value = null; store.writes.push(null); } };
  return store;
}
const signedIn = (): AuthTokens => ({ access_token: 'access-1', refresh_token: 'refresh-1', expires_at: later(3600), pending_request_id: null });
const loginBody = (n: number, expiresIn = 3600) => ({ access_token: `access-${n}`, refresh_token: `refresh-${n}`, token_type: 'Bearer', expires_in: expiresIn, expires_at: later(expiresIn), user: { user_id: 'u', is_pro_user: false, created_at: later(0) } });
function client(handler: (path: string, init: RequestInit) => Response | Promise<Response>, config = {}) {
  return createApi({ baseUrl: 'http://test/api/v1', tokens: memory(signedIn()), now: () => NOW, wait: async () => {}, uuid: () => 'request-1',
    fetch: async (url, init = {}) => handler(new URL(String(url)).pathname, init), ...config });
}
const bearer = (init: RequestInit) => new Headers(init.headers).get('Authorization');

test('monthly history and detail are read-only and use existing Bearer authentication', async () => {
  const seen: string[] = [];
  const api = client((path, init) => {
    assert.equal(bearer(init), 'Bearer access-1');
    assert.equal(init.method || 'GET', 'GET');
    seen.push(path);
    return json(path.endsWith('/progress') ? { target_session_id: 'goal', items: [] } : { record_id: 'record' });
  });
  assert.deepEqual(await api.progressHistory(), { target_session_id: 'goal', items: [] });
  await api.progressRecord('record');
  assert.deepEqual(seen, ['/api/v1/progress', '/api/v1/progress/record']);
});

test('a missing history API or unavailable database is not converted to sample data', async () => {
  for (const status of [404, 503]) {
    await assert.rejects(client(() => json({ error: { code: 'PROGRESS_UNAVAILABLE', message: 'retry' } }, status)).progressHistory(), (e: unknown) => e instanceof ApiError && e.status === status);
  }
});
test('original backend works without mobile/config; real outages are not swallowed', async () => {
  assert.equal((await client(() => json({}, 404)).config()).photo_pipeline, 'storage');
  assert.equal((await client(() => json({}, 404), { podUrl: 'http://pod' }).config()).photo_pipeline, 'pod');
  await assert.rejects(client(() => json({}, 503)).config(), (e: unknown) => e instanceof ApiError && e.status === 503);
});
test('protected APIs send only the RE:FIT Bearer token; public APIs send nothing', async () => {
  const seen: Record<string, string | null> = {};
  const api = client((path, init) => {
    const headers = new Headers(init.headers);
    assert.equal(headers.has('X-User-Id'), false);
    seen[path] = headers.get('Authorization');
    return path === '/api/v1/users/me' ? json(loginBody(1).user) : json({ items: [] });
  });
  await api.me(); await api.bodyParts(); await api.criteria(); await api.health(); await api.config();
  assert.equal(seen['/api/v1/users/me'], 'Bearer access-1');
  for (const path of ['/api/v1/body-parts', '/api/v1/pose-criteria', '/health', '/api/v1/mobile/config']) assert.equal(seen[path], null, path);
});
test('server field validation details survive the transport', async () => {
  const detail = { violations: [{ field: 'height', message: '키 범위를 확인해주세요' }] };
  await assert.rejects(client(() => json({ error: { code: 'INVALID_REQUEST', message: '수치 오류', detail } }, 400)).patchInbody('i', {}), (e: unknown) => e instanceof ApiError && JSON.stringify(e.detail) === JSON.stringify(detail));
});
test('all additional read APIs use the existing routes and Bearer ownership', async () => {
  const requests: string[] = [];
  const api = client((path, init) => {
    requests.push(`${init.method || 'GET'} ${path}`);
    assert.equal(new Headers(init.headers).has('X-User-Id'), false);
    if (!path.endsWith('/body-parts') && path !== '/health') assert.equal(bearer(init), 'Bearer access-1');
    return json({});
  });
  await api.today('s'); await api.versions('s'); await api.day('v', 3); await api.bodyParts(); await api.photoSegmentation('p'); await api.health(); await api.signedUrls([{ bucket: 'photos', path: 'guest/a.jpg' }]);
  assert.deepEqual(requests, ['GET /api/v1/sessions/s/routines/today','GET /api/v1/sessions/s/routines','GET /api/v1/routines/v/days/3','GET /api/v1/body-parts','GET /api/v1/photos/p/segmentation','GET /health','POST /api/v1/storage/signed-urls']);
});
test('routine selection is sent to the backend for payload-aware deduplication', async () => {
  const bodies: unknown[] = [];
  const api = client((path, init) => { assert.equal(path, '/api/v1/sessions/s/routines'); bodies.push(JSON.parse(init.body as string)); return json({ job_id: 'job' }, 202); });
  await api.createRoutine('s', 3); await api.createRoutine('s', 5);
  assert.deepEqual(bodies, [{ exercise_days_per_week: 3 }, { exercise_days_per_week: 5 }]);
});
test('a report can complete with failed individual parts', () => {
  assert.equal(analysisFinished({ part: { status: 'DONE', done: 8, failed: 1, total: 9 }, overall: { status: 'DONE' }, completed: true }), true);
  assert.equal(analysisFinished({ part: { status: 'DONE', done: 8, failed: 1, total: 9 }, overall: { status: 'PROCESSING' }, completed: false }), false);
  assert.throws(() => analysisFinished({ part: { status: 'FAILED', done: 0, failed: 9, total: 9 }, overall: { status: 'PENDING' }, completed: true }));
});
test('resume restores capture mode and latest inbody using server state', async () => {
  const api = client(path => path.endsWith('/jobs') ? json({ items: [{ job_id: 'j', kind: 'VLM_PART' }] }) : path.endsWith('/inbody') ? json([{ inbody_id: 'new' }, { inbody_id: 'old' }]) : json({ payload: { mode: 'quick' } }));
  const restored = await restoreDraft(api, { session_id: 's', steps: { reference_photo: { uploaded: true }, user_photo: { uploaded: true } } } as never, null);
  assert.equal(restored.mode, 'quick'); assert.equal(restored.started, true); assert.equal(restored.uploaded, true); assert.equal(restored.inbodyId, 'new');
});
test('completion response loss reconciles from existing logs without another write', async () => {
  const pending = { sessionId: 's', routineId: 'v1', body: { day_order: 1, cycle_no: 1 }, logIds: ['before'] };
  const api = client(path => path.endsWith('/workout-logs') ? json([{ workout_log_id: 'before' }, { workout_log_id: 'saved' }]) : json({ month_routine_id: 'v1', cycle_no: 1, day: { day_order: 2 }, progress: {} }));
  assert.equal(await completionState(api, pending), 'recorded');
});
test('changed routine or day requires refreshed confirmation; stable state can retry', async () => {
  const pending = { sessionId: 's', routineId: 'v1', body: { day_order: 1, cycle_no: 1 }, logIds: [] };
  for (const [version, day, expected] of [['v2', 1, 'changed'], ['v1', 2, 'changed'], ['v1', 1, 'retry']] as const) {
    const api = client(path => path.endsWith('/workout-logs') ? json([]) : json({ month_routine_id: version, cycle_no: 1, day: { day_order: day }, progress: {} }));
    assert.equal(await completionState(api, pending), expected);
  }
});
test('coach application reconciliation ignores old and unrelated revisions', () => {
  const pending = { sessionId: 's', routineId: 'v', revisionIds: ['old'], summary: '세트 조정', messages: [] };
  const revisions = [{ routine_revision_id: 'old', interpretation: '세트 조정' }, { routine_revision_id: 'other', interpretation: '다른 변경' }, { routine_revision_id: 'new', interpretation: '세트 조정' }] as never;
  assert.equal(findAppliedRevision(pending, revisions)?.routine_revision_id, 'new');
});
test('job failure preserves backend explanation', async () => {
  await assert.rejects(client(() => json({ status: 'FAILED', error: '사진에서 사람을 찾지 못했어요.' })).waitJob('j'), /사람을 찾지 못/);
});
test('native multipart upload uses the existing reference/user field names', async () => {
  const OriginalFormData = globalThis.FormData;
  const seen: { path: string; fields: Map<string, unknown> }[] = [];
  class NativeFormData { fields = new Map(); append(key: string, value: unknown) { this.fields.set(key, value); } }
  globalThis.FormData = NativeFormData as unknown as typeof FormData;
  try {
    const api = client((path, init) => { seen.push({ path, fields: (init.body as unknown as NativeFormData).fields }); return json({ photo_id: 'photo' }, 201); });
    const photo = { uri: 'file:///local.jpg', width: 100, height: 120, landmarks: Array.from({ length: 33 }, () => ({ x: .5, y: .5, visibility: 1 })), basis: 'TORSO' as const, area: .4, source: 'UPLOAD' as const };
    await api.photos('s', photo, { ...photo, basis: 'HIP_KNEE' as const }, { pose_similarity: 91, framing_score: .95, facing_delta: .1, oks: .9 }, 'full', { auth_mode: 'demo', photo_pipeline: 'storage', max_upload_bytes: 1e7, inbody_max_files: 5 });
    assert.equal(seen[0].path, '/api/v1/sessions/s/photos/reference');
    assert.equal(seen[1].path, '/api/v1/sessions/s/photos/user');
    assert.equal((seen[0].fields.get('file') as { uri: string }).uri, photo.uri);
    assert.equal(JSON.parse(seen[0].fields.get('pose_landmarks') as string).length, 33);
    assert.equal(seen[1].fields.get('capture_source'), 'UPLOAD');
    assert.equal(seen[1].fields.get('pose_oks'), '0.9');
    assert.equal(seen[1].fields.get('pipeline'), 'full');
    assert.equal(seen[0].fields.get('pose_scale_basis'), 'TORSO');
    assert.equal(seen[1].fields.get('pose_scale_basis'), 'HIP_KNEE', '[10] the user photo sends its own basis');
    await api.uploadInbody('s', [photo]);
    assert(seen[2].fields.has('files'));
  } finally { globalThis.FormData = OriginalFormData; }
});
test('POD upload gets a fresh token after an expired token without forwarding the Bearer token', async () => {
  let tokens = 0; let uploads = 0;
  const api = createApi({ baseUrl: 'http://api/api/v1', podUrl: 'http://pod', tokens: memory(signedIn()), now: () => NOW, fetch: async (url, init = {}) => {
    if (String(url).endsWith('/upload-token')) { tokens++; assert.equal(bearer(init), 'Bearer access-1'); return json({ token: `token-${tokens}` }); }
    uploads++; const headers = new Headers(init.headers);
    assert.equal(headers.has('X-User-Id'), false); assert.equal(headers.has('Authorization'), false); assert.equal(headers.get('X-Upload-Token'), `token-${uploads}`);
    return uploads === 1 ? json({ error: { code: 'EXPIRED' } }, 401) : json({ accepted: true, jobs: { VLM_PART: 'new-job' } }, 202);
  } });
  const photo = { uri: 'file:///local.jpg', width: 100, height: 120 } as never;
  const result = await api.pod('s', photo, photo, 'quick', new AbortController().signal);
  assert.equal(tokens, 2); assert.equal(result?.jobs?.VLM_PART, 'new-job');
});

test('demo-only missing version GET handles 405 while production errors remain visible', async () => {
  const api = client(() => json({ detail: 'Method Not Allowed' }, 405));
  assert.deepEqual(await loadRoutineVersions(api, 's', true), []);
  await assert.rejects(loadRoutineVersions(api, 's', false), (e: unknown) => e instanceof ApiError && e.status === 405);
});

// ---- Kakao login, refresh and logout (KingDreamTree-Backend docs/app-auth.md) ----
function authClient(tokens: ReturnType<typeof memory<AuthTokens>>, handler: (path: string, body: Record<string, unknown> | null, init: RequestInit) => Response | Promise<Response>, extra = {}) {
  return createApi({ baseUrl: 'http://test/api/v1', tokens, now: () => NOW, wait: async () => {}, uuid: (() => { let n = 0; return () => `request-${++n}`; })(),
    fetch: async (url, init = {}) => handler(new URL(String(url)).pathname, typeof init.body === 'string' ? JSON.parse(init.body) : null, init), ...extra });
}
test('Kakao login exchanges the SDK token and stores the RE:FIT pair as one secure object', async () => {
  const tokens = memory<AuthTokens>();
  const api = authClient(tokens, (path, body, init) => {
    assert.equal(path, '/api/v1/auth/kakao'); assert.deepEqual(body, { access_token: 'kakao-token' }); assert.equal(bearer(init), null);
    return json(loginBody(1));
  });
  assert.equal((await api.auth.login('kakao-token')).user_id, 'u');
  assert.deepEqual(tokens.value, { access_token: 'access-1', refresh_token: 'refresh-1', expires_at: later(3600), pending_request_id: null });
});
test('concurrent 401s share one refresh and each original request is retried once', async () => {
  const tokens = memory(signedIn()); let refreshes = 0; const calls: string[] = [];
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  const api = authClient(tokens, async (path, body, init) => {
    if (path === '/api/v1/auth/refresh') {
      refreshes++; assert.equal(bearer(init), null);
      assert.deepEqual(body, { refresh_token: 'refresh-1', request_id: 'request-1' });
      assert.equal(tokens.value?.pending_request_id, 'request-1', 'request_id is stored before sending');
      await gate; return json(loginBody(2));
    }
    calls.push(`${path} ${bearer(init)}`);
    return bearer(init) === 'Bearer access-1' ? json({ error: { code: 'INVALID_ACCESS_TOKEN', message: '만료' } }, 401) : json({ items: [] });
  });
  const pending = Promise.all([api.logs('s'), api.revisions('s'), api.inbodies('s')]);
  setTimeout(release, 10);
  await pending;
  assert.equal(refreshes, 1);
  assert.equal(calls.filter(c => c.endsWith('access-1')).length, 3);
  assert.equal(calls.filter(c => c.endsWith('access-2')).length, 3);
  assert.deepEqual(tokens.value, { access_token: 'access-2', refresh_token: 'refresh-2', expires_at: later(3600), pending_request_id: null });
});
test('a token near expires_at is refreshed before the request', async () => {
  const tokens = memory({ ...signedIn(), expires_at: later(5) }); const order: string[] = [];
  const api = authClient(tokens, (path, _body, init) => { order.push(path === '/api/v1/auth/refresh' ? 'refresh' : `${path} ${bearer(init)}`); return path === '/api/v1/auth/refresh' ? json(loginBody(2)) : json(loginBody(2).user); });
  await api.me();
  assert.deepEqual(order, ['refresh', '/api/v1/users/me Bearer access-2']);
});
test('the original request is retried only once after a refresh', async () => {
  let protectedCalls = 0;
  const api = authClient(memory(signedIn()), path => {
    if (path === '/api/v1/auth/refresh') return json(loginBody(2));
    protectedCalls++; return json({ error: { code: 'INVALID_ACCESS_TOKEN', message: '인증이 필요해요.' } }, 401);
  });
  await assert.rejects(api.me(), (e: unknown) => e instanceof ApiError && e.status === 401 && e.code === 'INVALID_ACCESS_TOKEN');
  assert.equal(protectedCalls, 2);
});
test('network errors, 429 and 503 retry with the same refresh_token and request_id and keep the tokens', async () => {
  const tokens = memory({ ...signedIn(), expires_at: later(-10) }); const sent: unknown[] = [];
  const replies: (() => Response)[] = [() => { throw new TypeError('offline'); }, () => json({ error: { code: 'TOO_MANY_REQUESTS', message: '잠시 후', detail: { retry_after_sec: 1 } } }, 429), () => json({ error: { code: 'AUTH_UNAVAILABLE', message: '일시 장애' } }, 503)];
  let waited: number[] = [];
  const api = authClient(tokens, (path, body) => { if (path === '/api/v1/auth/refresh') { sent.push(body); return (replies.shift() ?? (() => json(loginBody(2))))(); } return json(loginBody(2).user); }, { wait: async (ms: number) => { waited.push(ms); } });
  // Three transient failures exhaust one refresh: the login data and pending request_id survive.
  await assert.rejects(api.me(), (e: unknown) => e instanceof ApiError && e.status === 503);
  assert.deepEqual(tokens.value, { ...signedIn(), expires_at: later(-10), pending_request_id: 'request-1' });
  assert.deepEqual(waited, [500, 1000]);
  // The next attempt (or a restarted app) reuses the same pair and request_id, then stores the new pair.
  waited = [];
  assert.equal((await api.me()).user_id, 'u');
  assert.equal(sent.length, 4);
  for (const body of sent) assert.deepEqual(body, { refresh_token: 'refresh-1', request_id: 'request-1' });
  assert.deepEqual(tokens.value, { access_token: 'access-2', refresh_token: 'refresh-2', expires_at: later(3600), pending_request_id: null });
});
test('a pending request_id from a previous app run is reused before any API call', async () => {
  const tokens = memory({ ...signedIn(), pending_request_id: 'saved-request' }); const sent: unknown[] = [];
  const api = authClient(tokens, (path, body) => { if (path === '/api/v1/auth/refresh') { sent.push(body); return json(loginBody(2)); } return json(loginBody(2).user); });
  assert.deepEqual(await api.restoreSession(), { status: 'signedIn', user: loginBody(2).user });
  assert.deepEqual(sent, [{ refresh_token: 'refresh-1', request_id: 'saved-request' }]);
});
test('a recovered pair that is already expired is refreshed again with a new request_id', async () => {
  const tokens = memory({ ...signedIn(), expires_at: later(-10) }); const sent: unknown[] = [];
  const api = authClient(tokens, (path, body) => {
    if (path !== '/api/v1/auth/refresh') return json(loginBody(3).user);
    sent.push(body); return sent.length === 1 ? json({ ...loginBody(2), expires_in: 0, expires_at: later(-1) }) : json(loginBody(3));
  });
  await api.me();
  assert.deepEqual(sent, [{ refresh_token: 'refresh-1', request_id: 'request-1' }, { refresh_token: 'refresh-2', request_id: 'request-2' }]);
  assert.equal(tokens.value?.access_token, 'access-3');
});
test('only INVALID_REFRESH_TOKEN from /auth/refresh signs out', async () => {
  const tokens = memory({ ...signedIn(), expires_at: later(-10) }); let signedOut = 0;
  const api = authClient(tokens, path => path === '/api/v1/auth/refresh' ? json({ error: { code: 'INVALID_REFRESH_TOKEN', message: '다시 로그인' } }, 401) : json({}));
  api.auth.onSignedOut(() => { signedOut++; });
  await assert.rejects(api.me(), (e: unknown) => e instanceof ApiError && e.code === 'SESSION_EXPIRED');
  assert.equal(tokens.value, null); assert.equal(signedOut, 1);
  assert.deepEqual(await api.restoreSession(), { status: 'signedOut' });
});
test('a plain API 401 or an unreachable server never clears the stored login', async () => {
  const tokens = memory(signedIn());
  const api = authClient(tokens, path => { if (path === '/api/v1/auth/refresh') throw new TypeError('offline'); return json({ error: { code: 'INVALID_ACCESS_TOKEN', message: '만료' } }, 401); });
  await assert.rejects(api.me(), (e: unknown) => e instanceof NetworkError);
  assert.equal(tokens.value?.refresh_token, 'refresh-1');
  const restored = await api.restoreSession();
  assert.equal(restored.status, 'unverified');
});
test('logout posts the refresh_token body, then clears local tokens even when the server is unreachable', async () => {
  const tokens = memory(signedIn()); const pendingLogout = memory<string[]>(); let online = false; const bodies: unknown[] = [];
  const api = authClient(tokens, (path, body, init) => {
    assert.equal(path, '/api/v1/auth/logout'); assert.equal(bearer(init), null); bodies.push(body);
    if (!online) throw new TypeError('offline');
    return new Response(null, { status: 204 });
  }, { pendingLogout });
  assert.equal(await api.auth.logout(), 'pending');
  assert.equal(tokens.value, null); assert.deepEqual(pendingLogout.value, ['refresh-1']);
  await assert.rejects(api.me(), (e: unknown) => e instanceof ApiError && e.code === 'NOT_SIGNED_IN');
  online = true;
  assert.equal(await api.auth.retryPendingLogout(), true);
  assert.equal(pendingLogout.value, null);
  assert.deepEqual(bodies, [{ refresh_token: 'refresh-1' }, { refresh_token: 'refresh-1' }]);
});
test('logout waits for an in-flight refresh and revokes the newest refresh_token', async () => {
  const tokens = memory({ ...signedIn(), expires_at: later(-10) }); const order: string[] = [];
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  const api = authClient(tokens, async (path, body) => {
    if (path === '/api/v1/auth/refresh') { order.push('refresh'); await gate; return json(loginBody(2)); }
    if (path === '/api/v1/auth/logout') { order.push(`logout ${(body as { refresh_token: string }).refresh_token}`); return new Response(null, { status: 204 }); }
    return json(loginBody(2).user);
  });
  const request = api.me();
  await new Promise(resolve => setTimeout(resolve, 0));
  const logout = api.auth.logout();
  release();
  // The request that was waiting on the refresh is not sent once logout started.
  await assert.rejects(request, (e: unknown) => e instanceof ApiError && e.code === 'LOGGING_OUT');
  assert.equal(await logout, 'revoked');
  assert.deepEqual(order, ['refresh', 'logout refresh-2']);
  assert.equal(tokens.value, null);
});
test('account deletion uses Bearer only and clears local tokens after 204', async () => {
  const tokens = memory(signedIn());
  const api = authClient(tokens, (path, _body, init) => {
    assert.equal(path, '/api/v1/users/me'); assert.equal(init.method, 'DELETE'); assert.equal(bearer(init), 'Bearer access-1');
    assert.equal(new Headers(init.headers).has('X-User-Id'), false);
    return new Response(null, { status: 204 });
  });
  await api.deleteUser();
  assert.equal(tokens.value, null);
});

// ---- Review fixes: races between refresh, login, logout and app start ----
const deferred = () => { let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; }); return { gate, release }; };
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('[1] app start does not enter signed-in state when a sign-out arrives during restore', async () => {
  let epoch = 0; let session = true;
  const result = await startSession({
    restore: async () => ({ status: 'signedIn', user: loginBody(1).user }),
    loadCache: async () => { epoch++; session = false; return 'cache'; }, // INVALID_REFRESH_TOKEN handler ran meanwhile
    hasSession: async () => session, epoch: () => epoch,
  });
  assert.deepEqual(result, { kind: 'stale' });
  // Tokens gone without an epoch bump is also not signed in.
  assert.deepEqual(await startSession({ restore: async () => ({ status: 'unverified', error: new Error('x') }), loadCache: async () => 1, hasSession: async () => false, epoch: () => 0 }), { kind: 'stale' });
  const ok = await startSession({ restore: async () => ({ status: 'unverified', error: 'offline' }), loadCache: async () => 1, hasSession: async () => true, epoch: () => 0 });
  assert.deepEqual(ok, { kind: 'signedIn', cache: 1, user: null, error: 'offline' });
});
test('[2] a stored refresh_token already queued for logout means the app exited mid-logout', async () => {
  const tokens = memory(signedIn()); const pendingLogout = memory<string[]>(['refresh-1']); const calls: string[] = [];
  const api = authClient(tokens, (path, body) => { calls.push(`${path} ${JSON.stringify(body)}`); return new Response(null, { status: 204 }); }, { pendingLogout });
  assert.deepEqual(await api.restoreSession(), { status: 'signedOut' });
  assert.equal(tokens.value, null);
  await tick();
  assert.deepEqual(calls, ['/api/v1/auth/logout {"refresh_token":"refresh-1"}'], 'no /users/me or refresh; only the revoke retry');
  assert.equal(pendingLogout.value, null);
});
test('[3] a late INVALID_REFRESH_TOKEN for an old session does not sign out a newer login', async () => {
  const tokens = memory({ ...signedIn(), expires_at: later(-10) }); const { gate, release } = deferred(); let signedOut = 0;
  const api = authClient(tokens, async path => {
    if (path === '/api/v1/auth/refresh') { await gate; return json({ error: { code: 'INVALID_REFRESH_TOKEN', message: '폐기' } }, 401); }
    if (path === '/api/v1/auth/kakao') return json(loginBody(9));
    return new Response(null, { status: 204 });
  });
  api.auth.onSignedOut(() => { signedOut++; });
  const stale = api.me(); await tick();
  await api.auth.login('kakao');
  release();
  await assert.rejects(stale, (e: unknown) => e instanceof ApiError && e.code === 'NOT_SIGNED_IN');
  assert.equal(signedOut, 0);
  assert.equal(tokens.value?.access_token, 'access-9');
});
test('[3] a late refresh success for an old session neither overwrites a new login nor resurrects a logout', async () => {
  for (const next of ['login', 'logout'] as const) {
    const tokens = memory({ ...signedIn(), expires_at: later(-10) }); const { gate, release } = deferred();
    const api = authClient(tokens, async path => {
      if (path === '/api/v1/auth/refresh') { await gate; return json(loginBody(2)); }
      if (path === '/api/v1/auth/kakao') return json(loginBody(9));
      return new Response(null, { status: 204 });
    });
    const stale = api.me().catch(e => e); await tick();
    if (next === 'login') await api.auth.login('kakao'); else await api.auth.clear();
    release(); await stale; await tick();
    assert.equal(tokens.value?.access_token ?? null, next === 'login' ? 'access-9' : null, next);
    assert.equal(await api.auth.hasSession(), next === 'login', next);
  }
});
test('[3] a save whose write finishes after a newer login restores the newer session in storage', async () => {
  const value: { current: AuthTokens | null } = { current: { ...signedIn(), expires_at: later(-10) } }; const { gate, release } = deferred(); let slow = true;
  const tokens: SecretStore<AuthTokens> = { get: async () => value.current, clear: async () => { value.current = null; },
    set: async next => { if (slow && next.pending_request_id) { slow = false; await gate; } value.current = next; } };
  const api = createApi({ baseUrl: 'http://test/api/v1', tokens, now: () => NOW, wait: async () => {}, uuid: () => 'request-1',
    fetch: async url => new URL(String(url)).pathname === '/api/v1/auth/kakao' ? json(loginBody(9)) : json(loginBody(2)) });
  const stale = api.me().catch(e => e); await tick();
  const login = api.auth.login('kakao'); await tick();
  release(); await stale; await login; await tick();
  assert.equal(value.current?.access_token, 'access-9');
  assert.equal(value.current?.pending_request_id, null);
});
test('[4] a request waiting on renew after a 401 is not sent once logout starts', async () => {
  const tokens = memory(signedIn()); const { gate, release } = deferred(); let protectedCalls = 0;
  const api = authClient(tokens, async path => {
    if (path === '/api/v1/auth/refresh') { await gate; return json(loginBody(2)); }
    if (path === '/api/v1/auth/logout') return new Response(null, { status: 204 });
    protectedCalls++; return json({ error: { code: 'INVALID_ACCESS_TOKEN', message: '만료' } }, 401);
  });
  const request = api.me(); await tick();
  const logout = api.auth.logout(); release();
  await assert.rejects(request, (e: unknown) => e instanceof ApiError && e.code === 'LOGGING_OUT');
  assert.equal(await logout, 'revoked');
  assert.equal(protectedCalls, 1, 'the original request is not retried after logout started');
});
test('[5] if the revoke cannot be recorded, logout fails and the login is kept', async () => {
  const tokens = memory(signedIn()); const calls: string[] = [];
  const pendingLogout: SecretStore<string[]> = { get: async () => null, set: async () => { throw new Error('keystore'); }, clear: async () => {} };
  const api = authClient(tokens, path => { calls.push(path); return json(loginBody(1).user); }, { pendingLogout });
  await assert.rejects(logoutOrKeep(api.auth.logout), (e: unknown) => e instanceof Error && e.message === LOGOUT_FAILED);
  assert.equal(tokens.value?.refresh_token, 'refresh-1');
  assert.equal((await api.me()).user_id, 'u', 'still signed in after the failed logout');
  assert.deepEqual(calls, ['/api/v1/users/me']);
  // Server unreachable is still a completed local logout.
  const offline = authClient(memory(signedIn()), () => { throw new TypeError('offline'); }, { pendingLogout: memory<string[]>() });
  assert.equal(await logoutOrKeep(offline.auth.logout), 'pending');
  assert.equal(await offline.auth.hasSession(), false);
});
test('[7] retry_after_sec above 30s fails immediately and keeps tokens; up to 30s is waited exactly', async () => {
  const tokens = memory({ ...signedIn(), expires_at: later(-10) }); const waited: number[] = []; let refreshes = 0; let clock = NOW;
  const api = authClient(tokens, path => {
    if (path !== '/api/v1/auth/refresh') return json(loginBody(2).user);
    refreshes++;
    return refreshes === 1 ? json({ error: { code: 'TOO_MANY_REQUESTS', message: '잠시 후', detail: { retry_after_sec: 60 } } }, 429)
      : refreshes === 2 ? json({ error: { code: 'TOO_MANY_REQUESTS', message: '잠시 후', detail: { retry_after_sec: 30 } } }, 429) : json(loginBody(2));
  }, { wait: async (ms: number) => { waited.push(ms); }, now: () => clock });
  await assert.rejects(api.me(), (e: unknown) => e instanceof ApiError && e.status === 429);
  assert.equal(refreshes, 1); assert.deepEqual(waited, []);
  assert.deepEqual(tokens.value, { ...signedIn(), expires_at: later(-10), pending_request_id: 'request-1' });
  // [C] Calls before retry_after_sec elapses return the same 429 without touching /auth/refresh.
  for (let i = 0; i < 3; i++) await assert.rejects(api.me(), (e: unknown) => e instanceof ApiError && e.status === 429);
  clock = NOW + 59_000;
  await assert.rejects(api.me(), (e: unknown) => e instanceof ApiError && e.status === 429);
  assert.equal(refreshes, 1);
  clock = NOW + 60_000;
  await api.me();
  assert.deepEqual(waited, [30_000]);
  assert.equal(refreshes, 3);
  assert.equal(tokens.value?.access_token, 'access-2');
});
test('[A] a failed request_id write is not sent and the next refresh persists it first', async () => {
  const value: { current: AuthTokens | null } = { current: { ...signedIn(), expires_at: later(-10) } }; let failWrites = 1; const sent: unknown[] = [];
  const tokens: SecretStore<AuthTokens> = { get: async () => value.current, clear: async () => { value.current = null; },
    set: async next => { if (failWrites > 0) { failWrites--; throw new Error('keystore busy'); } value.current = next; } };
  const api = createApi({ baseUrl: 'http://test/api/v1', tokens, now: () => NOW, wait: async () => {}, uuid: (() => { let n = 0; return () => `request-${++n}`; })(),
    fetch: async (url, init = {}) => { const path = new URL(String(url)).pathname; if (path === '/api/v1/auth/refresh') { sent.push(JSON.parse(init.body as string)); assert.equal(value.current?.pending_request_id, (sent.at(-1) as { request_id: string }).request_id, 'request_id is on disk before sending'); return json(loginBody(2)); } return json(loginBody(2).user); } });
  await assert.rejects(api.me(), (e: unknown) => e instanceof StorageError);
  assert.deepEqual(sent, [], 'nothing sent while the request_id is not persisted');
  assert.equal(value.current?.pending_request_id, null);
  await api.me();
  assert.deepEqual(sent, [{ refresh_token: 'refresh-1', request_id: 'request-2' }]);
  assert.equal(value.current?.access_token, 'access-2');
});
test('[A] a failed write of the refreshed pair keeps the persisted request_id for an identical retry', async () => {
  const value: { current: AuthTokens | null } = { current: { ...signedIn(), expires_at: later(-10) } }; const sent: unknown[] = [];
  const tokens: SecretStore<AuthTokens> = { get: async () => value.current, clear: async () => { value.current = null; },
    set: async next => { if (next.access_token === 'access-2' && sent.length === 1) throw new Error('keystore busy'); value.current = next; } };
  const api = createApi({ baseUrl: 'http://test/api/v1', tokens, now: () => NOW, wait: async () => {}, uuid: (() => { let n = 0; return () => `request-${++n}`; })(),
    fetch: async (url, init = {}) => { const path = new URL(String(url)).pathname; if (path === '/api/v1/auth/refresh') { sent.push(JSON.parse(init.body as string)); return json(loginBody(2)); } return json(loginBody(2).user); } });
  await assert.rejects(api.me(), (e: unknown) => e instanceof StorageError);
  await api.me();
  assert.deepEqual(sent, [{ refresh_token: 'refresh-1', request_id: 'request-1' }, { refresh_token: 'refresh-1', request_id: 'request-1' }]);
  assert.equal(value.current?.access_token, 'access-2');
});
test('[A] if secure storage cannot delete the tokens, logout still ends the local session', async () => {
  const value: { current: AuthTokens | null } = { current: signedIn() }; const pendingLogout = memory<string[]>();
  const tokens: SecretStore<AuthTokens> = { get: async () => value.current, set: async next => { value.current = next; }, clear: async () => { throw new Error('keystore'); } };
  const api = createApi({ baseUrl: 'http://test/api/v1', tokens, pendingLogout, now: () => NOW, wait: async () => {}, fetch: async () => { throw new TypeError('offline'); } });
  assert.equal(await logoutOrKeep(api.auth.logout), 'pending');
  assert.equal(await api.auth.hasSession(), false);
  await assert.rejects(api.me(), (e: unknown) => e instanceof ApiError && e.code === 'NOT_SIGNED_IN');
  // The undeleted token is in the logout queue, so the next app start treats it as an interrupted logout.
  const restarted = createApi({ baseUrl: 'http://test/api/v1', tokens: memory(value.current), pendingLogout, now: () => NOW, wait: async () => {}, fetch: async () => { throw new TypeError('offline'); } });
  assert.deepEqual(await restarted.restoreSession(), { status: 'signedOut' });
});
test('[B] unreadable secure storage at start restores nothing and keeps the tokens', async () => {
  const tokens = memory(signedIn()); const calls: string[] = [];
  const pendingLogout: SecretStore<string[]> = { get: async () => { throw new Error('keystore locked'); }, set: async () => {}, clear: async () => {} };
  const api = authClient(tokens, path => { calls.push(path); return json(loginBody(1).user); }, { pendingLogout });
  const restored = await api.restoreSession();
  assert.equal(restored.status, 'unavailable');
  assert.equal(tokens.value?.refresh_token, 'refresh-1');
  assert.equal(calls.filter(p => p !== '/api/v1/auth/logout').length, 0, 'no /users/me or /auth/refresh');
  const started = await startSession({ restore: async () => restored, loadCache: async () => { throw new Error('cache must not load'); }, hasSession: async () => true, epoch: () => 0 });
  assert.equal(started.kind, 'unavailable');
  // Token store unreadable is handled the same way.
  const broken = createApi({ baseUrl: 'http://test/api/v1', tokens: { get: async () => { throw new Error('keystore'); }, set: async () => {}, clear: async () => {} }, now: () => NOW, fetch: async () => json({}) });
  assert.equal((await broken.restoreSession()).status, 'unavailable');
});
test('[logout marker] a failed local delete keeps the pendingLogout entry even after the server 204', async () => {
  const value: { current: AuthTokens | null } = { current: signedIn() }; let clearFails = true;
  const tokens: SecretStore<AuthTokens> = { get: async () => value.current, set: async next => { value.current = next; }, clear: async () => { if (clearFails) throw new Error('keystore'); value.current = null; } };
  const pendingLogout = memory<string[]>(); let online = true; const posted: string[] = [];
  const fetchFn = async (url: string | URL | Request, init: RequestInit = {}) => {
    if (!online) throw new TypeError('offline');
    posted.push(new URL(String(url)).pathname + ' ' + init.body);
    return new URL(String(url)).pathname === '/api/v1/auth/logout' ? new Response(null, { status: 204 }) : json(loginBody(1).user);
  };
  const api = createApi({ baseUrl: 'http://test/api/v1', tokens, pendingLogout, now: () => NOW, wait: async () => {}, fetch: fetchFn as typeof fetch });
  assert.equal(await api.auth.logout(), 'revoked', 'the server revoke itself succeeded');
  assert.deepEqual(pendingLogout.value, ['refresh-1'], 'marker kept: the token is still on disk');
  // Offline restart: the leftover token must not restore a signed-in session.
  online = false; clearFails = false;
  const restarted = createApi({ baseUrl: 'http://test/api/v1', tokens, pendingLogout, now: () => NOW, wait: async () => {}, fetch: fetchFn as typeof fetch });
  assert.deepEqual(await restarted.restoreSession(), { status: 'signedOut' });
  assert.equal(value.current, null, 'the local delete was retried at start');
  await tick();
  assert.deepEqual(pendingLogout.value, ['refresh-1'], 'still queued while the server cannot be reached');
  online = true;
  assert.equal(await restarted.auth.retryPendingLogout(), true);
  assert.equal(pendingLogout.value, null, 'cleaned up once the token is gone locally and revoked');
});
test('[last 429] a 429 on the final attempt also blocks refresh until retry_after_sec', async () => {
  const tokens = memory({ ...signedIn(), expires_at: later(-10) }); let refreshes = 0; let clock = NOW;
  const api = authClient(tokens, path => {
    if (path !== '/api/v1/auth/refresh') return json(loginBody(2).user);
    refreshes++;
    return refreshes <= 2 ? json({ error: { code: 'AUTH_UNAVAILABLE', message: '장애' } }, 503)
      : refreshes === 3 ? json({ error: { code: 'TOO_MANY_REQUESTS', message: '잠시 후', detail: { retry_after_sec: 10 } } }, 429) : json(loginBody(2));
  }, { now: () => clock });
  await assert.rejects(api.me(), (e: unknown) => e instanceof ApiError && e.status === 429);
  assert.equal(refreshes, 3);
  await assert.rejects(api.me(), (e: unknown) => e instanceof ApiError && e.status === 429);
  assert.equal(refreshes, 3, 'no request before retry_after_sec');
  clock = NOW + 10_000;
  assert.equal((await api.me()).user_id, 'u');
  assert.equal(refreshes, 4);
});
test('[15] the completion request follows the contract: no month_routine_id, even from an old saved entry', async () => {
  const bodies: unknown[] = [];
  const api = client((_path, init) => { bodies.push(JSON.parse(init.body as string)); return json({ workout_log_id: 'w' }, 201); });
  await api.complete('s', { day_order: 2, cycle_no: 1, feedback_text: null });
  await api.complete('s', { month_routine_id: 'v1', day_order: 2, cycle_no: 1 } as never);
  assert.deepEqual(bodies, [{ day_order: 2, cycle_no: 1, feedback_text: null }, { day_order: 2, cycle_no: 1, feedback_text: null }]);
});
test('[15] an old pending entry (routine id inside body) still gets the local version check', async () => {
  const old = { sessionId: 's', body: { month_routine_id: 'v1', day_order: 1, cycle_no: 1 }, logIds: [] };
  const api = client(path => path.endsWith('/workout-logs') ? json([]) : json({ month_routine_id: 'v2', cycle_no: 1, day: { day_order: 1 }, progress: {} }));
  assert.equal(await completionState(api, old), 'changed');
});
test('[23] without a local draft, a quick analysis is restored as quick', async () => {
  const active = { session_id: 's', steps: { reference_photo: { uploaded: true }, user_photo: { uploaded: true } } } as never;
  // Only a VLM_OVERALL job (no VLM_PART): its payload decides.
  const overallOnly = client(path => path.endsWith('/jobs') ? json({ items: [{ job_id: 'o', kind: 'VLM_OVERALL' }] }) : path.endsWith('/inbody') ? json([]) : json({ payload: { mode: 'quick' } }));
  assert.equal((await restoreDraft(overallOnly, active, null)).mode, 'quick');
  // [R6] No analysis job yet: GET photos is a ReferencePhotoResponse without capture_source, so the mode is unknown.
  const photo = { photo_id: 'p', kind: 'USER', width: 750, height: 1000, pose_scale_basis: 'TORSO', was_mirrored: false, crop_box: null, created_at: 'now', job_id: null, pose_landmarks: [], signed_url: null, signed_url_expires_at: null, segmented: false };
  const noJobs = client(path => path.endsWith('/jobs') ? json({ items: [] }) : path.endsWith('/inbody') ? json([]) : json(photo));
  const restored = await restoreDraft(noJobs, active, null);
  assert.equal(restored.modeUnknown, true, 'not guessed as full');
  const notUploaded = { session_id: 's', steps: { reference_photo: { uploaded: true }, user_photo: { uploaded: false } } } as never;
  assert.equal((await restoreDraft(noJobs, notUploaded, null)).modeUnknown, undefined, 'photos still to come: the mode is set on upload');
});
test('[re-upload] replacing only the current photo posts only photos/user', async () => {
  const OriginalFormData = globalThis.FormData;
  class NativeFormData { fields = new Map(); append(key: string, value: unknown) { this.fields.set(key, value); } }
  globalThis.FormData = NativeFormData as unknown as typeof FormData;
  try {
    const paths: string[] = [];
    const api = client(path => { paths.push(path); return json({ photo_id: 'p' }, 201); });
    const photo = { uri: 'file:///local.jpg', width: 100, height: 120, landmarks: [], basis: 'TORSO' as const, area: .4, source: 'UPLOAD' as const };
    await api.photos('s', photo, photo, { pose_similarity: 90, framing_score: 1, facing_delta: 0, oks: .9 }, 'full', { auth_mode: 'bearer', photo_pipeline: 'storage', max_upload_bytes: 1e7, inbody_max_files: 5 }, undefined, ['user']);
    assert.deepEqual(paths, ['/api/v1/sessions/s/photos/user']);
  } finally { globalThis.FormData = OriginalFormData; }
});
test('only a rejected fetch (TypeError) becomes the network error; other exceptions keep their cause', async () => {
  const offline = client(() => { throw new TypeError('Network request failed'); });
  await assert.rejects(offline.me(), (e: unknown) => e instanceof NetworkError);
  const badBody = client(() => { throw new RangeError('Invalid FormData part'); });
  await assert.rejects(badBody.me(), (e: unknown) => !(e instanceof NetworkError) && e instanceof Error && /RangeError: Invalid FormData part/.test(e.message));
  const notJson = client(() => new Response('<html>proxy</html>', { status: 200 }));
  await assert.rejects(notJson.me(), (e: unknown) => !(e instanceof NetworkError) && e instanceof Error && /SyntaxError/.test(e.message));
});
test('expo/fetch connection failures (plain Error "fetch failed: java.net...") become the friendly network error without raw Java text', async () => {
  const raw = 'fetch failed: java.net.ConnectException: Failed to connect to api.refit.live/1.2.3.4:443';
  for (const message of [raw, 'fetch failed: java.net.UnknownHostException: Unable to resolve host', 'java.net.SocketTimeoutException: timeout', 'javax.net.ssl.SSLHandshakeException: failed']) {
    await assert.rejects(client(() => { throw new Error(message); }).me(), (e: unknown) => e instanceof NetworkError && e.message === networkMessage && !/java|fetch failed/.test(e.message));
  }
  // Pod upload: the token request succeeds, then the direct upload to the pod fails to connect.
  const photo = { uri: 'file:///a.jpg' } as never;
  const pod = createApi({ baseUrl: 'http://api/api/v1', podUrl: 'http://pod', tokens: memory(signedIn()), now: () => NOW, wait: async () => {}, uuid: () => 'request-1',
    filePart: file => ({ name: 'photo.jpg', type: 'image/jpeg', uri: file.uri }) as never,
    fetch: async url => { if (String(url).endsWith('/upload-token')) return json({ token: 't' }); throw new Error(raw); } });
  const realFormData = globalThis.FormData;
  globalThis.FormData = class { append() {} } as unknown as typeof FormData;
  try { await assert.rejects(pod.pod('s', photo, photo, 'full', new AbortController().signal), (e: unknown) => e instanceof NetworkError && e.message === networkMessage); }
  finally { globalThis.FormData = realFormData; }
  // A real bug that merely mentions fetch is not a connection failure.
  assert.equal(isConnectionFailure(new Error('Unexpected token in prefetch cache')), false);
  assert.equal(isConnectionFailure(new RangeError('Invalid FormData part')), false);
});
test('photo parts come from the injected builder in all three uploads (Expo fetch needs name/type/bytes())', async () => {
  const OriginalFormData = globalThis.FormData;
  const parts: { key: string; value: unknown }[] = [];
  class NativeFormData { append(key: string, value: unknown) { parts.push({ key, value }); } }
  globalThis.FormData = NativeFormData as unknown as typeof FormData;
  try {
    const built: string[] = [];
    // Same shape api.ts builds from expo-file-system File; Expo's convertFormData accepts objects with bytes().
    const filePart = (file: { uri: string }) => { built.push(file.uri); return { name: 'photo.jpg', type: 'image/jpeg', bytes: async () => new Uint8Array([0xff, 0xd8]) }; };
    const api = createApi({ baseUrl: 'http://api/api/v1', podUrl: 'http://pod', tokens: memory(signedIn()), now: () => NOW, filePart,
      fetch: async url => String(url).endsWith('/upload-token') ? json({ token: 't' }) : String(url).endsWith('/upload') ? json({ accepted: true }, 202) : json({ photo_id: 'p', inbody_id: 'i', job_id: 'j' }, 201) });
    const ref = { uri: 'file:///ref.jpg', width: 1, height: 1, landmarks: [], basis: 'TORSO' as const, area: .4, source: 'UPLOAD' as const };
    const user = { ...ref, uri: 'file:///user.jpg' };
    await api.photos('s', ref, user, { pose_similarity: 90, framing_score: 1, facing_delta: 0, oks: .9 }, 'full', { auth_mode: 'bearer', photo_pipeline: 'storage', max_upload_bytes: 1e7, inbody_max_files: 5 });
    await api.pod('s', ref, user, 'full', new AbortController().signal);
    await api.uploadInbody('s', [{ uri: 'file:///inbody.jpg', width: 1, height: 1 }]);
    assert.deepEqual(built, ['file:///ref.jpg', 'file:///user.jpg', 'file:///ref.jpg', 'file:///user.jpg', 'file:///inbody.jpg']);
    const fileParts = parts.filter(p => ['file', 'reference', 'user', 'files'].includes(p.key));
    assert.equal(fileParts.length, 5);
    for (const { value } of fileParts) {
      const part = value as { name?: unknown; type?: unknown; bytes?: unknown; uri?: unknown };
      assert.equal(part.name, 'photo.jpg'); assert.equal(part.type, 'image/jpeg');
      assert.equal(typeof part.bytes, 'function', 'Expo convertFormData path: object with bytes()');
      assert.equal(part.uri, undefined, 'no React Native {uri} part (rejected by Expo fetch)');
    }
  } finally { globalThis.FormData = OriginalFormData; }
});
