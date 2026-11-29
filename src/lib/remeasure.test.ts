import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError } from './api-error.ts';
import { REPLACE_DRAFT_RESET, measureOptions, resolveReference, startNewSession, uploadKinds } from './remeasure.ts';

const base = { hasSession: true, hasRoutine: false, analysisDone: false, analysisFailed: false, photosUploaded: false };
test('replace is offered only before a routine; afterwards only a new measurement', () => {
  assert.deepEqual(measureOptions({ ...base, analysisDone: true, photosUploaded: true }), { replacePhotos: true, newMeasurement: true });
  assert.deepEqual(measureOptions({ ...base, analysisFailed: true, photosUploaded: true }), { replacePhotos: true, newMeasurement: false });
  assert.deepEqual(measureOptions({ ...base, photosUploaded: true }), { replacePhotos: true, newMeasurement: false }, 'rejected/unfinished analysis');
  assert.deepEqual(measureOptions({ ...base, hasRoutine: true, analysisDone: true, photosUploaded: true }), { replacePhotos: false, newMeasurement: true });
  assert.deepEqual(measureOptions(base), { replacePhotos: false, newMeasurement: false }, 'nothing uploaded yet');
  assert.deepEqual(measureOptions({ ...base, hasSession: false }), { replacePhotos: false, newMeasurement: false });
});

function sessions(initial: string | null, createReplies: (() => Promise<{ session_id: string }>)[]) {
  const log: string[] = []; let active = initial;
  return {
    log,
    deps: (fromSessionId: string | null) => ({
      fromSessionId,
      active: async () => { log.push('active'); return active ? { session_id: active } : null; },
      archive: async (id: string) => { log.push(`archive:${id}`); if (active === id) active = null; },
      create: async () => { log.push('create'); const reply = createReplies.shift()!; const s = await reply(); active = s.session_id; return s; },
    }),
    setActive: (id: string | null) => { active = id; },
  };
}
test('new measurement: archive the current session, then create', async () => {
  const s = sessions('S1', [async () => ({ session_id: 'S2' })]);
  const result = await startNewSession(s.deps('S1'));
  assert.deepEqual(s.log, ['active', 'archive:S1', 'create']);
  assert.deepEqual(result, { session: { session_id: 'S2' }, resumed: false });
});
test('retry after archive succeeded but create failed: no second archive, create again', async () => {
  const s = sessions('S1', [async () => { throw new TypeError('offline'); }, async () => ({ session_id: 'S2' })]);
  await assert.rejects(startNewSession(s.deps('S1')));
  const result = await startNewSession(s.deps('S1'));
  assert.deepEqual(s.log, ['active', 'archive:S1', 'create', 'active', 'create']);
  assert.equal(result.session.session_id, 'S2');
});
test('retry when the lost create had succeeded: the new active session is reused (not archived)', async () => {
  const s = sessions('S1', [async () => ({ session_id: 'S2' })]);
  await startNewSession(s.deps('S1'));
  const again = await startNewSession(s.deps('S1'));
  assert.deepEqual(again, { session: { session_id: 'S2' }, resumed: true });
  assert.equal(s.log.filter(l => l.startsWith('archive')).length, 1);
});
test('409 continues with detail.session_id', async () => {
  const s = sessions('S1', [async () => { s.setActive('S3'); throw new ApiError(409, 'ACTIVE_SESSION_EXISTS', '진행 중', { session_id: 'S3' }); }]);
  const result = await startNewSession(s.deps('S1'));
  assert.deepEqual(result, { session: { session_id: 'S3' }, resumed: true });
  const other = sessions(null, [async () => { throw new ApiError(409, 'ACTIVE_SESSION_EXISTS', 'x', {}); }]);
  await assert.rejects(startNewSession(other.deps(null)), (e: unknown) => e instanceof ApiError && e.status === 409, 'no session_id: surface the error');
});

test('reference reuse: storage server photo, pod/unavailable → local original, nothing → pick', async () => {
  const local = { uri: 'file:///ref.jpg' };
  const yes = async () => true; const no = async () => false;
  assert.deepEqual(await resolveReference({ pipeline: 'storage', fromServer: async () => ({ uri: 'file:///downloaded.jpg' }), local, localExists: yes }), { source: 'server', photo: { uri: 'file:///downloaded.jpg' } });
  let serverCalls = 0;
  assert.deepEqual(await resolveReference({ pipeline: 'pod', fromServer: async () => { serverCalls++; return { uri: 'x' }; }, local, localExists: yes }), { source: 'local', photo: local });
  assert.equal(serverCalls, 0, 'pod keeps no server original');
  assert.deepEqual(await resolveReference({ pipeline: 'storage', fromServer: async () => { throw new Error('expired'); }, local, localExists: yes }), { source: 'local', photo: local });
  assert.deepEqual(await resolveReference({ pipeline: 'pod', fromServer: async () => null, local, localExists: no }), { source: 'pick' });
  assert.deepEqual(await resolveReference({ pipeline: 'storage', fromServer: async () => null, local: null, localExists: yes }), { source: 'pick' });
});

test('replacement uploads only the photos chosen again (plus any the server lacks) and resets the analysis state', () => {
  assert.deepEqual(uploadKinds(['user'], { reference: true, user: true }), ['user']);
  assert.deepEqual(uploadKinds(['reference'], { reference: true, user: true }), ['reference']);
  assert.deepEqual(uploadKinds(['reference', 'user'], { reference: true, user: true }), ['reference', 'user']);
  assert.deepEqual(uploadKinds(undefined, {}), ['reference', 'user'], 'new session: everything');
  assert.deepEqual(uploadKinds(['user'], { reference: false, user: true }), ['reference', 'user']);
  assert.deepEqual(REPLACE_DRAFT_RESET, { uploaded: false, started: false, modeUnknown: false });
});
