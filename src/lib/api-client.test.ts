import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, createApi } from './api-client.ts';
import { analysisFinished, loadRoutineVersions, completionState, findAppliedRevision, restoreDraft } from './workflows.ts';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
function client(handler: (path: string, init: RequestInit) => Response | Promise<Response>, config = {}) {
  let id: string | null = 'guest';
  return createApi({ baseUrl: 'http://test/api/v1', identity: { get: async () => id, set: async value => { id = value; }, clear: async () => { id = null; } },
    fetch: async (url, init = {}) => handler(new URL(String(url)).pathname, init), ...config });
}
test('original backend works without mobile/config; real outages are not swallowed', async () => {
  assert.equal((await client(() => json({}, 404)).config()).photo_pipeline, 'storage');
  assert.equal((await client(() => json({}, 404), { podUrl: 'http://pod' }).config()).photo_pipeline, 'pod');
  await assert.rejects(client(() => json({}, 503)).config(), (e: unknown) => e instanceof ApiError && e.status === 503);
});
test('identity recovery creates only one guest for concurrent requests', async () => {
  let creates = 0;
  const api = client((path, init) => {
    if (path.endsWith('/me')) return json({ error: { code: 'NOT_FOUND' } }, 404);
    creates++; assert.equal(new Headers(init.headers).has('X-User-Id'), false);
    return json({ user_id: 'replacement' }, 201);
  });
  const [a, b] = await Promise.all([api.ensureUser(), api.ensureUser()]);
  assert.equal(creates, 1); assert.equal(a.user_id, b.user_id);
});
test('server field validation details survive the transport', async () => {
  const detail = { violations: [{ field: 'height', message: '키 범위를 확인해주세요' }] };
  await assert.rejects(client(() => json({ error: { code: 'INVALID_REQUEST', message: '수치 오류', detail } }, 400)).patchInbody('i', {}), (e: unknown) => e instanceof ApiError && JSON.stringify(e.detail) === JSON.stringify(detail));
});
test('all additional read APIs use the existing routes and ownership header', async () => {
  const requests: string[] = [];
  const api = client((path, init) => {
    requests.push(`${init.method || 'GET'} ${path}`);
    if (!path.endsWith('/body-parts') && path !== '/health') assert.equal(new Headers(init.headers).get('X-User-Id'), 'guest');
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
  const pending = { sessionId: 's', body: { month_routine_id: 'v1', day_order: 1, cycle_no: 1 }, logIds: ['before'] };
  const api = client(path => path.endsWith('/workout-logs') ? json([{ workout_log_id: 'before' }, { workout_log_id: 'saved' }]) : json({ month_routine_id: 'v1', cycle_no: 1, day: { day_order: 2 }, progress: {} }));
  assert.equal(await completionState(api, pending), 'recorded');
});
test('changed routine or day requires refreshed confirmation; stable state can retry', async () => {
  const pending = { sessionId: 's', body: { month_routine_id: 'v1', day_order: 1, cycle_no: 1 }, logIds: [] };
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
    await api.photos('s', photo, photo, { pose_similarity: 91, framing_score: .95, facing_delta: .1, oks: .9 }, 'full', { auth_mode: 'demo', photo_pipeline: 'storage', max_upload_bytes: 1e7, inbody_max_files: 5 });
    assert.equal(seen[0].path, '/api/v1/sessions/s/photos/reference');
    assert.equal(seen[1].path, '/api/v1/sessions/s/photos/user');
    assert.equal((seen[0].fields.get('file') as { uri: string }).uri, photo.uri);
    assert.equal(JSON.parse(seen[0].fields.get('pose_landmarks') as string).length, 33);
    assert.equal(seen[1].fields.get('capture_source'), 'UPLOAD');
    assert.equal(seen[1].fields.get('pose_oks'), '0.9');
    assert.equal(seen[1].fields.get('pipeline'), 'full');
    await api.uploadInbody('s', [photo]);
    assert(seen[2].fields.has('files'));
  } finally { globalThis.FormData = OriginalFormData; }
});
test('POD upload gets a fresh token after an expired token without forwarding guest headers', async () => {
  let tokens = 0; let uploads = 0;
  const api = createApi({ baseUrl: 'http://api/api/v1', podUrl: 'http://pod', identity: { get: async () => 'guest', set: async () => {}, clear: async () => {} }, fetch: async (url, init = {}) => {
    if (String(url).endsWith('/upload-token')) { tokens++; return json({ token: `token-${tokens}` }); }
    uploads++; const headers = new Headers(init.headers);
    assert.equal(headers.has('X-User-Id'), false); assert.equal(headers.get('X-Upload-Token'), `token-${uploads}`);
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
